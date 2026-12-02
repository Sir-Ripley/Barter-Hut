import { notFound } from 'next/navigation';
import ListingCard from '@/components/ListingCard';
import { supabaseServer } from '@/lib/supabase';
import type { Listing, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface Review {
  id: string;
  stars: number;
  body: string;
  created_at: string;
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  let profile: Profile | null = null;
  let listings: Listing[] = [];
  let reviews: Review[] = [];
  try {
    const db = supabaseServer();
    const { data } = await db.from('barter_profiles').select('*').eq('handle', handle).maybeSingle();
    profile = (data as Profile) ?? null;
    if (profile) {
      const [{ data: mine }, { data: revs }] = await Promise.all([
        db.from('barter_listings').select('*').eq('owner_id', profile.id).eq('status', 'active').order('created_at', { ascending: false }),
        db.from('barter_reviews').select('*').eq('reviewee_id', profile.id).order('created_at', { ascending: false }).limit(30),
      ]);
      listings = (mine ?? []) as Listing[];
      reviews = (revs ?? []) as Review[];
      for (const l of listings) l.owner = { id: profile.id, handle: profile.handle, display_name: profile.display_name, avatar_url: profile.avatar_url, reputation: profile.reputation, trades_completed: profile.trades_completed };
    }
  } catch {
    profile = null;
  }
  if (!profile) notFound();

  return (
    <>
      <section className="panel">
        <div className="profile-head">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt="" className="avatar" />
          ) : (
            <div className="avatar avatar-fallback">🍄</div>
          )}
          <div>
            <h1>{profile.display_name}</h1>
            <p className="panel-note">
              @{profile.handle}
              {profile.reputation > 0 ? ` · ★ ${profile.reputation.toFixed(1)}` : ' · No reviews yet'} · {profile.trades_completed} completed trades
              {profile.location ? ` · ${profile.location}` : ''}
            </p>
          </div>
        </div>
        {profile.bio && <p>{profile.bio}</p>}
        {profile.skills.length > 0 && (
          <>
            <h3>Offers</h3>
            <div className="tag-row">{profile.skills.map((s) => <span key={s} className="badge badge-offer">{s}</span>)}</div>
          </>
        )}
        {profile.wants.length > 0 && (
          <>
            <h3>Seeking</h3>
            <div className="tag-row">{profile.wants.map((s) => <span key={s} className="badge badge-need">{s}</span>)}</div>
          </>
        )}
        {profile.wallet_address && <p className="panel-note">Wallet linked — can receive USDC fee payments on Base.</p>}
      </section>

      <section className="section">
        <h2>Swaps from @{profile.handle}</h2>
        {listings.length ? (
          <div className="grid">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        ) : (
          <p className="panel-note">No active swaps right now.</p>
        )}
      </section>

      {reviews.length > 0 && (
        <section className="section">
          <h2>Reviews</h2>
          <ul className="list-plain">
            {reviews.map((r) => (
              <li key={r.id}>
                <strong>{'★'.repeat(r.stars)}</strong>
                <p>{r.body || 'A good trade around the fire.'}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
