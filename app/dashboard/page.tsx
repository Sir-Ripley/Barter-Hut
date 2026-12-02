'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import MatchPanel from '@/components/MatchPanel';
import NftPanel from '@/components/NftPanel';
import PortfolioPanel from '@/components/PortfolioPanel';
import SettingsPanel from '@/components/SettingsPanel';
import { apiFetch, apiJson } from '@/lib/client';
import type { Listing, Profile, Proposal, Trade } from '@/lib/types';

export default function DashboardPage() {
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [skills, setSkills] = useState('');
  const [wants, setWants] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [feed, setFeed] = useState<Listing[]>([]);
  const [basename, setBasename] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const { profile } = await apiJson<{ profile: Profile | null }>('/api/auth/me');
      setMe(profile);
      if (!profile) return;
      setDisplayName(profile.display_name);
      setHandle(profile.handle);
      setHeadline(profile.headline ?? '');
      setBio(profile.bio);
      setLocation(profile.location);
      setSkills(profile.skills.join(', '));
      setWants(profile.wants.join(', '));
      setCoverUrl(profile.cover_url ?? '');
      setAvatarUrl(profile.avatar_url ?? '');
      setBasename(profile.basename ?? '');
      const [{ listings: mine }, { proposals: props }, { trades: myTrades }] = await Promise.all([
        apiJson<{ listings: Listing[] }>(`/api/listings?owner=${profile.id}`),
        apiJson<{ proposals: Proposal[] }>('/api/proposals'),
        apiJson<{ trades: Trade[] }>('/api/trades'),
      ]);
      setListings(mine);
      setProposals(props);
      setTrades(myTrades);
      // Social feed: fresh swaps from traders you follow.
      try {
        const { following } = await apiJson<{ following: string[] }>('/api/follows');
        const batches = await Promise.all(
          following.slice(0, 10).map((id) =>
            apiJson<{ listings: Listing[] }>(`/api/listings?owner=${id}`).then((r) => r.listings).catch(() => [] as Listing[]),
          ),
        );
        setFeed(batches.flat().filter((l) => l.status === 'active').slice(0, 8));
      } catch {
        setFeed([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your Hut');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!me) {
    return (
      <div className="panel narrow">
        <h2>My Hut</h2>
        <p>Sign in to see your listings, proposals, and trades.</p>
        <button className="btn btn-gold" onClick={() => router.push('/signin')}>Sign in</button>
      </div>
    );
  }

  async function saveProfile() {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await apiJson('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: displayName,
          handle,
          headline,
          bio,
          location,
          skills: skills.split(',').map((s) => s.trim()).filter(Boolean),
          wants: wants.split(',').map((s) => s.trim()).filter(Boolean),
          cover_url: coverUrl,
          avatar_url: avatarUrl,
        }),
      });
      setSaved(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  async function claimBasename() {
    setBusy(true);
    setError('');
    try {
      await apiJson('/api/profile/basename', { method: 'POST', body: JSON.stringify({ basename }) });
      setSaved(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Basename verification failed');
    } finally {
      setBusy(false);
    }
  }

  async function uploadCover(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setCoverUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function uploadAvatar(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setAvatarUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function respond(proposal: Proposal, action: 'accept' | 'decline' | 'withdraw') {
    setBusy(true);
    try {
      const data = await apiJson<{ trade?: Trade }>(`/api/proposals/${proposal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      if (data.trade) router.push(`/trade/${data.trade.id}`);
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function feature(listing: Listing) {
    setBusy(true);
    try {
      await apiJson('/api/featured', { method: 'POST', body: JSON.stringify({ listing_id: listing.id }) });
      setError('');
      alert('Featured request sent — the Hut keeper reviews these by hand.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request featuring');
    } finally {
      setBusy(false);
    }
  }

  const incoming = proposals.filter((p) => p.to_profile === me.id && p.status === 'pending');
  const outgoing = proposals.filter((p) => p.from_profile === me.id);

  return (
    <>
      <h1>My Hut</h1>
      {error && <p className="form-error">{error}</p>}
      <div className="two-col">
        <div>
          <section className="panel">
            <h2>Your Hut page</h2>
            <label className="field"><span>Display name</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></label>
            <label className="field"><span>Handle</span><input value={handle} onChange={(e) => setHandle(e.target.value)} /></label>
            <label className="field"><span>Headline (one line under your name)</span><input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Knits, poems, and pixel art for trade" /></label>
            <label className="field"><span>Bio</span><textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} /></label>
            <label className="field"><span>Location</span><input value={location} onChange={(e) => setLocation(e.target.value)} /></label>
            <label className="field"><span>Skills you offer (comma separated)</span><input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="logo design, poetry, knitting" /></label>
            <label className="field"><span>Things you seek (comma separated)</span><input value={wants} onChange={(e) => setWants(e.target.value)} placeholder="background music, website help" /></label>
            <label className="field"><span>Avatar</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} /></label>
            <label className="field"><span>Cover banner</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => e.target.files?.[0] && uploadCover(e.target.files[0])} /></label>
            {saved && <p className="form-ok">Saved 🌿</p>}
            <div className="button-row">
              <button className="btn btn-gold" onClick={saveProfile} disabled={busy}>Save page</button>
              <Link href={`/profile/${me.handle}`} className="btn btn-ghost">View public page</Link>
            </div>
            <p className="panel-note">
              Your wallet is your Hut identity — fee trades can pay you in USDC.
            </p>
            {me.wallet_address && (
              <>
                <label className="field"><span>Basename (your *.base.eth name)</span><input value={basename} onChange={(e) => setBasename(e.target.value)} placeholder="e.g. crazyfox" /></label>
                <div className="button-row">
                  <button className="btn btn-teal btn-small" onClick={claimBasename} disabled={busy || !basename.trim()}>{me.basename_verified ? 'Re-verify Basename' : 'Verify & claim Basename'}</button>
                  {me.basename_verified && <span className="badge badge-wallet">✓ {me.basename}</span>}
                </div>
                <p className="panel-note">Verified on-chain: the name must resolve to your linked wallet. A verified Basename shows on your public page so traders know they have the right person.</p>
              </>
            )}
          </section>

          <section className="panel" style={{ marginTop: '1rem' }}>
            <h2>Proposals for you ({incoming.length})</h2>
            {incoming.length ? (
              <ul className="list-plain">
                {incoming.map((p) => (
                  <li key={p.id}>
                    <p>
                      <strong>{p.give_kind === 'fee' ? `Fee offer $${p.fee_usd ?? ''}` : p.give_kind === 'listing' ? 'Offers one of their listings' : 'Offers a skill'}</strong>
                      {p.give_description ? ` — ${p.give_description}` : ''}
                    </p>
                    {p.message && <p className="panel-note">“{p.message}”</p>}
                    <div className="button-row">
                      <button className="btn btn-teal btn-small" onClick={() => respond(p, 'accept')} disabled={busy}>Accept &amp; open trade room</button>
                      <button className="btn btn-ghost btn-small" onClick={() => respond(p, 'decline')} disabled={busy}>Decline</button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-note">No pending proposals. The Catalyst below may know who to meet.</p>
            )}
            {outgoing.length > 0 && (
              <>
                <h3>Your proposals</h3>
                <ul className="list-plain">
                  {outgoing.map((p) => (
                    <li key={p.id}>
                      <span>{p.status} · {p.give_kind}{p.fee_usd ? ` $${p.fee_usd}` : ''}</span>
                      {p.status === 'pending' && (
                        <button className="btn btn-ghost btn-small" onClick={() => respond(p, 'withdraw')} disabled={busy}>Withdraw</button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <div style={{ height: '1rem' }} />
          <SettingsPanel me={me} />
          <div style={{ height: '1rem' }} />
          <PortfolioPanel me={me} />
          <div style={{ height: '1rem' }} />
          <NftPanel me={me} />
        </div>

        <div>
          <section className="panel">
            <h2>Your listings</h2>
            {listings.length ? (
              <ul className="list-plain">
                {listings.map((l) => (
                  <li key={l.id}>
                    <Link href={`/listing/${l.id}`}>{l.title}</Link>
                    <span className="panel-note"> · {l.status}{l.featured ? ' · featured' : ''}</span>
                    <div className="button-row">
                      <Link href={`/listing/new?edit=${l.id}`} className="btn btn-ghost btn-small">Edit</Link>
                      {!l.featured && l.status === 'active' && (
                        <button className="btn btn-ghost btn-small" onClick={() => feature(l)} disabled={busy}>Request featuring</button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-note">Nothing posted yet.</p>
            )}
            <Link href="/listing/new" className="btn btn-gold btn-small">Post a swap</Link>
          </section>

          <section className="panel" style={{ marginTop: '1rem' }}>
            <h2>Your trades</h2>
            {trades.length ? (
              <ul className="list-plain">
                {trades.map((t) => (
                  <li key={t.id}>
                    <Link href={`/trade/${t.id}`}>Trade room</Link>
                    <span className="panel-note"> · {t.status.replace('_', ' ')}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-note">No trades yet — accept a proposal to open your first room.</p>
            )}
          </section>

          <div style={{ height: '1rem' }} />
          <section className="panel glass">
            <h2>From traders you follow</h2>
            {feed.length ? (
              <ul className="list-plain">
                {feed.map((l) => (
                  <li key={l.id}>
                    <Link href={`/listing/${l.id}`}>{l.title}</Link>
                    <span className="panel-note"> · {l.kind} · {l.category}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-note">Follow traders in the <Link href="/traders">directory</Link> and their fresh swaps will gather here.</p>
            )}
          </section>
          <div style={{ height: '1rem' }} />
          <MatchPanel />
        </div>
      </div>
    </>
  );
}
