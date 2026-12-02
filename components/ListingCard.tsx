import Link from 'next/link';
import type { Listing } from '@/lib/types';
import { timeAgo } from '@/lib/client';

const KIND_LABEL: Record<Listing['kind'], string> = { offer: 'Offering', need: 'Seeking' };
const MODE_LABEL: Record<Listing['trade_mode'], string> = {
  barter: 'Barter only',
  fee: 'Fee',
  either: 'Barter or fee',
};

export default function ListingCard({ listing }: { listing: Listing }) {
  return (
    <article className="listing-card">
      {listing.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={listing.image_url} alt="" className="listing-image" />
      ) : (
        <div className="listing-image listing-image-empty" aria-hidden="true">
          {listing.kind === 'offer' ? '🎁' : '🙏'}
        </div>
      )}
      <div className="listing-body">
        <div className="listing-meta">
          <span className={`badge ${listing.kind === 'offer' ? 'badge-offer' : 'badge-need'}`}>{KIND_LABEL[listing.kind]}</span>
          <span className="badge badge-soft">{listing.category}</span>
          {listing.featured && <span className="badge badge-gold">Featured</span>}
          {listing.is_example && <span className="badge badge-soft">Example</span>}
        </div>
        <h3>
          <Link href={`/listing/${listing.id}`}>{listing.title}</Link>
        </h3>
        <p className="listing-desc">{listing.description}</p>
        <div className="listing-foot">
          <span>
            {MODE_LABEL[listing.trade_mode]}
            {listing.fee_usd ? ` · $${listing.fee_usd}` : ''}
            {listing.remote ? ' · Remote OK' : listing.location ? ` · ${listing.location}` : ''}
          </span>
          <span>{timeAgo(listing.created_at)}</span>
        </div>
        {listing.owner && (
          <div className="listing-owner">
            <Link href={`/profile/${listing.owner.handle}`}>@{listing.owner.handle}</Link>
            {listing.owner.reputation > 0 && <span>★ {listing.owner.reputation.toFixed(1)}</span>}
            <span>{listing.owner.trades_completed} trades</span>
          </div>
        )}
      </div>
    </article>
  );
}
