import Link from 'next/link';
import { notFound } from 'next/navigation';
import ListingCard from '@/components/ListingCard';
import FollowButton from '@/components/FollowButton';
import { supabaseServer } from '@/lib/supabase';
import type { Listing, NftAsset, PortfolioItem, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface Review {
  id: string;
  stars: number;
  body: string;
  created_at: string;
}

const NFT_STATUS: Record<NftAsset['status'], string> = {
  wallet_verified: 'Wallet-verified',
  escrow_pending: 'Escrow pending',
  escrowed: 'Held by the Hut',
  released: 'Released',
  returned: 'Returned',
};

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  let profile: Profile | null = null;
  let listings: Listing[] = [];
  let reviews: Review[] = [];
  let portfolio: PortfolioItem[] = [];
  let nfts: NftAsset[] = [];
  let followerCount = 0;
  let followingCount = 0;
  try {
    const db = supabaseServer();
    const { data } = await db.from('barter_profiles').select('*').eq('handle', handle).maybeSingle();
    profile = (data as Profile) ?? null;
    if (profile) {
      const [{ data: mine }, { data: revs }, { data: items }, { data: assets }] = await Promise.all([
        db.from('barter_listings').select('*').eq('owner_id', profile.id).eq('status', 'active').order('created_at', { ascending: false }),
        db.from('barter_reviews').select('*').eq('reviewee_id', profile.id).order('created_at', { ascending: false }).limit(30),
        db.from('barter_portfolio_items').select('*').eq('profile_id', profile.id).order('created_at', { ascending: false }),
        db.from('barter_nft_assets').select('*').eq('owner_profile', profile.id).order('created_at', { ascending: false }),
      ]);
      listings = (mine ?? []) as Listing[];
      reviews = (revs ?? []) as Review[];
      portfolio = (items ?? []) as PortfolioItem[];
      nfts = (assets ?? []) as NftAsset[];
      const [{ count: fc }, { count: gc }] = await Promise.all([
        db.from('barter_follows').select('*', { head: true, count: 'exact' }).eq('following_id', profile.id),
        db.from('barter_follows').select('*', { head: true, count: 'exact' }).eq('follower_id', profile.id),
      ]);
      followerCount = fc ?? 0;
      followingCount = gc ?? 0;
      for (const l of listings) l.owner = { id: profile.id, handle: profile.handle, display_name: profile.display_name, avatar_url: profile.avatar_url, reputation: profile.reputation, trades_completed: profile.trades_completed };
    }
  } catch {
    profile = null;
  }
  if (!profile) notFound();

  const offers = listings.filter((l) => l.kind === 'offer');
  const needs = listings.filter((l) => l.kind === 'need');

  return (
    <>
      <section className="panel profile-panel">
        <div className="profile-cover" style={profile.cover_url ? { backgroundImage: `url(${profile.cover_url})` } : undefined} />
        <div className="profile-head">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt="" className="avatar" />
          ) : (
            <div className="avatar avatar-fallback">🍄</div>
          )}
          <div className="profile-head-text">
            <h1>{profile.display_name}</h1>
            <p className="panel-note">@{profile.handle}{profile.location ? ` · ${profile.location}` : ''}</p>
            {profile.headline && <p className="profile-headline">{profile.headline}</p>}
            <div className="tag-row">
              <span className="badge badge-offer">{profile.reputation > 0 ? `★ ${profile.reputation.toFixed(1)}` : 'New trader'}</span>
              <span className="badge badge-need">{profile.trades_completed} completed trades</span>
              {profile.wallet_address && <span className="badge badge-wallet">Wallet linked</span>}
              {profile.basename_verified && profile.basename && <span className="badge badge-wallet">✓ {profile.basename}</span>}
              {nfts.length > 0 && <span className="badge badge-offer">{nfts.length} NFT{nfts.length === 1 ? '' : 's'} attached</span>}
              <span className="badge badge-need">{followerCount} follower{followerCount === 1 ? '' : 's'}</span>
              <span className="badge badge-need">{followingCount} following</span>
            </div>
            <div className="button-row">
              <FollowButton profileId={profile.id} />
            </div>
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
      </section>

      {offers.length > 0 && (
        <section className="section">
          <h2>Services &amp; goods offered</h2>
          <div className="grid">
            {offers.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      {portfolio.length > 0 && (
        <section className="section">
          <h2>Things {profile.display_name.split(' ')[0]} can make</h2>
          <div className="grid">
            {portfolio.map((item) => (
              <article key={item.id} className="card">
                {item.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image_url} alt="" className="card-image" />
                ) : (
                  <div className="card-image card-image-empty">🛠️</div>
                )}
                <div className="card-body">
                  <h3>{item.title}</h3>
                  <p className="card-meta">{item.category}{item.fee_usd ? ` · $${item.fee_usd}` : ''} · {item.trade_mode === 'barter' ? 'Barter' : item.trade_mode === 'fee' ? 'Fee' : 'Barter or fee'}</p>
                  {item.description && <p>{item.description}</p>}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {nfts.length > 0 && (
        <section className="section">
          <h2>NFT showcase</h2>
          <div className="nft-grid">
            {nfts.map((nft) => (
              <article key={nft.id} className="nft-card">
                {nft.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={nft.image_url} alt="" className="nft-image" />
                ) : (
                  <div className="nft-image nft-image-empty">🎴</div>
                )}
                <h3>{nft.name}</h3>
                <p className="panel-note">#{nft.token_id} · {NFT_STATUS[nft.status]}</p>
                {nft.listing_id && <Link className="card-link" href={`/listing/${nft.listing_id}`}>Open for swap →</Link>}
              </article>
            ))}
          </div>
        </section>
      )}

      {needs.length > 0 && (
        <section className="section">
          <h2>Looking for</h2>
          <div className="grid">
            {needs.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      {listings.length === 0 && portfolio.length === 0 && nfts.length === 0 && (
        <section className="section">
          <p className="panel-note">No active swaps right now. The fire is patient. 🔥</p>
        </section>
      )}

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
