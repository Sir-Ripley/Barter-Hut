'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiJson } from '@/lib/client';
import type { Listing, Profile } from '@/lib/types';

export default function ProposeTrade({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [giveKind, setGiveKind] = useState<'listing' | 'service' | 'fee'>('service');
  const [giveListingId, setGiveListingId] = useState('');
  const [giveDescription, setGiveDescription] = useState('');
  const [feeUsd, setFeeUsd] = useState(listing.fee_usd ? String(listing.fee_usd) : '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    apiJson<{ profile: Profile | null }>('/api/auth/me')
      .then(async ({ profile }) => {
        setMe(profile);
        if (profile) {
          const { listings } = await apiJson<{ listings: Listing[] }>(`/api/listings?owner=${profile.id}`);
          setMyListings(listings.filter((l) => l.status === 'active'));
        }
      })
      .catch(() => setMe(null));
  }, []);

  if (!me) {
    return (
      <div className="panel">
        <h3>Propose a swap</h3>
        <p>Sign in to offer a trade — with Google, an email link, or your wallet.</p>
        <button className="btn btn-gold" onClick={() => router.push('/signin')}>Sign in to trade</button>
      </div>
    );
  }
  if (me.id === listing.owner_id) {
    return (
      <div className="panel">
        <h3>This is your listing</h3>
        <p>Proposals from other traders will land in your Hut dashboard.</p>
        <button className="btn btn-ghost" onClick={() => router.push('/dashboard')}>Open dashboard</button>
      </div>
    );
  }
  if (done) {
    return (
      <div className="panel">
        <h3>Proposal sent 🌿</h3>
        <p>The other trader will see it in their dashboard. If they accept, a trade room opens for the two of you.</p>
      </div>
    );
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await apiJson('/api/proposals', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: listing.id,
          give_kind: giveKind,
          give_listing_id: giveKind === 'listing' ? giveListingId : undefined,
          give_description: giveDescription,
          fee_usd: giveKind === 'fee' ? Number(feeUsd) : undefined,
          message,
        }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send proposal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <h3>Propose a swap</h3>
      <label className="field">
        <span>What will you give?</span>
        <select value={giveKind} onChange={(e) => setGiveKind(e.target.value as typeof giveKind)}>
          <option value="service">A skill or service</option>
          <option value="listing">One of my listings</option>
          <option value="fee">Pay a fee (USDC)</option>
        </select>
      </label>
      {giveKind === 'listing' && (
        <label className="field">
          <span>Your listing</span>
          <select value={giveListingId} onChange={(e) => setGiveListingId(e.target.value)}>
            <option value="">Choose…</option>
            {myListings.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        </label>
      )}
      {giveKind === 'service' && (
        <label className="field">
          <span>Describe your offer</span>
          <textarea rows={3} value={giveDescription} onChange={(e) => setGiveDescription(e.target.value)} placeholder="e.g. A tarot reading for your creative block, or a knitted pair of socks in your colors" />
        </label>
      )}
      {giveKind === 'fee' && (
        <label className="field">
          <span>Fee (USD, paid in USDC on Base)</span>
          <input type="number" min="0" step="0.01" value={feeUsd} onChange={(e) => setFeeUsd(e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>Message</span>
        <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Say hello and what you're imagining…" />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-gold" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Send proposal'}</button>
    </div>
  );
}
