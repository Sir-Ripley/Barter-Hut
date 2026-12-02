'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ListingCard from '@/components/ListingCard';
import { apiJson } from '@/lib/client';
import { CATEGORIES, type Listing } from '@/lib/types';

function ExploreInner() {
  const params = useSearchParams();
  const [listings, setListings] = useState<Listing[]>([]);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [category, setCategory] = useState('');
  const [featured, setFeatured] = useState(params.get('featured') === '1');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      const search = new URLSearchParams();
      if (q) search.set('q', q);
      if (kind) search.set('kind', kind);
      if (category) search.set('category', category);
      if (featured) search.set('featured', '1');
      try {
        const { listings: data } = await apiJson<{ listings: Listing[] }>(`/api/listings?${search}`);
        setListings(data);
        setError('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load swaps');
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [q, kind, category, featured]);

  return (
    <>
      <h1>Explore swaps</h1>
      <div className="filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search skills, goods, vibes…" />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Offers &amp; needs</option>
          <option value="offer">Offering</option>
          <option value="need">Seeking</option>
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <label className="field checkbox">
          <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          <span>Featured only</span>
        </label>
      </div>
      {error && <p className="form-error">{error}</p>}
      {loading ? (
        <p>Gathering swaps…</p>
      ) : listings.length ? (
        <div className="grid">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      ) : (
        <div className="panel">
          <p>No swaps match that yet. Try loosening the filters — or post the swap you wish existed.</p>
        </div>
      )}
    </>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<p>Gathering swaps…</p>}>
      <ExploreInner />
    </Suspense>
  );
}
