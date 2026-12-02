import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProposeTrade from '@/components/ProposeTrade';
import MatchPanel from '@/components/MatchPanel';
import ReportButton from '@/components/ReportButton';
import { supabaseServer } from '@/lib/supabase';
import type { Listing, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let listing: Listing | null = null;
  let owner: Profile | null = null;
  try {
    const db = supabaseServer();
    const { data } = await db.from('barter_listings').select('*').eq('id', id).maybeSingle();
    listing = (data as Listing) ?? null;
    if (listing) {
      const { data: profile } = await db.from('barter_profiles').select('*').eq('id', listing.owner_id).maybeSingle();
      owner = (profile as Profile) ?? null;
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
