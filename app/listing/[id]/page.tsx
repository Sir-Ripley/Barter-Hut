import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProposeTrade from '@/components/ProposeTrade';
import MatchPanel from '@/components/MatchPanel';
import ReportButton from '@/components/ReportButton';
import { supabaseServer } from '@/lib/supabase';
import type { Listing, NftAsset, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let listing: Listing | null = null;
  let owner: Profile | null = null;
  let nft: NftAsset | null = null;
  try {
    const db = supabaseServer();
    const { data } = await db.from('barter_listings').select('*').eq('id', id).maybeSingle();
    listing = (data as Listing) ?? null;
    if (listing) {
      const { data: profile } = await db.from('barter_profiles').select('*').eq('id', listing.owner_id).maybeSingle();
      owner = (profile as Profile) ?? null;
      if (listing.nft_asset_id) {
        const { data: asset } = await db.from('barter_nft_assets').select('*').eq('id', listing.nft_asset_id).maybeSingle();
        nft = (asset as NftAsset) ?? null;
      }
    }
  } catch {
    listing = null;
  }
  if (!listing) notFound();

  return (
    <div className="two-col">
      <article className="panel">
        {listing.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={listing.image_url} alt="" className="detail-image" />
        )}
        <div className="listing-meta">
          <span className={`badge ${listing.kind === 'offer' ? 'badge-offer' : 'badge-need'}`}>
            {listing.kind === 'offer' ? 'Offering' : 'Seeking'}
          </span>
          <span className="badge badge-soft">{listing.category}</span>
          {listing.featured && <span className="badge badge-gold">Featured</span>}
          {listing.is_example && <span className="badge badge-soft">Example listing</span>}
          {nft && <span className="badge badge-gold">🎴 NFT attached</span>}
        </div>
        <h1>{listing.title}</h1>
        <p>{listing.description}</p>
        {listing.tags.length > 0 && (
          <div className="tag-row">
            {listing.tags.map((t) => (
              <span key={t} className="badge badge-soft">#{t}</span>
            ))}
          </div>
        )}
        <p className="panel-note">
          Terms: {listing.trade_mode === 'barter' ? 'Barter only' : listing.trade_mode === 'fee' ? 'Fee' : 'Barter or fee'}
          {listing.fee_usd ? ` · $${listing.fee_usd}` : ''}
          {listing.remote ? ' · Remote / shipped trades welcome' : ''}
          {listing.location ? ` · ${listing.location}` : ''}
        </p>
        {nft && (
          <div className="fee-breakdown" style={{ marginBottom: '1rem' }}>
            <strong>🎴 {nft.name}</strong> · token #{nft.token_id}
            <p className="panel-note" style={{ margin: '0.3rem 0 0' }}>
              {nft.status === 'escrowed'
                ? 'Held by the Hut escrow — it releases to the counterparty when this swap completes.'
                : 'Ownership verified on-chain. The owner can hold it in Hut escrow once terms are agreed.'}
            </p>
          </div>
        )}
        {owner && (
          <p>
            By <Link href={`/profile/${owner.handle}`}>@{owner.handle}</Link>
            {owner.reputation > 0 ? ` · ★ ${owner.reputation.toFixed(1)}` : ''} · {owner.trades_completed} completed trades
          </p>
        )}
        <ReportButton listingId={listing.id} />
      </article>
      <div>
        <ProposeTrade listing={listing} />
        <div style={{ height: '1rem' }} />
        <MatchPanel listingId={listing.id} />
      </div>
    </div>
  );
}
