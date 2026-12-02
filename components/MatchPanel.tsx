'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiJson } from '@/lib/client';
import type { Listing } from '@/lib/types';

interface Match {
  listing: Listing;
  score: number;
  reasons: string[];
}

export default function MatchPanel({ listingId }: { listingId?: string }) {
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [catalyst, setCatalyst] = useState<'rules' | 'gemini'>('rules');
  const [error, setError] = useState('');

  useEffect(() => {
    const path = listingId ? `/api/match?listingId=${listingId}` : '/api/match';
    apiJson<{ matches: Match[]; catalyst: 'rules' | 'gemini' }>(path)
      .then((data) => {
        setMatches(data.matches);
        setCatalyst(data.catalyst);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Matches unavailable'));
  }, [listingId]);

  if (error) return null;
  if (!matches) return <div className="panel"><h3>✨ Hut Catalyst</h3><p>Weaving possible collaborations…</p></div>;
  if (!matches.length) {
    return (
      <div className="panel">
        <h3>✨ Hut Catalyst</h3>
        <p>No strong matches yet. More traders and clearer tags make the weaving better.</p>
      </div>
    );
  }

  return (
    <div className="panel">
      <h3>✨ Hut Catalyst {catalyst === 'gemini' ? '(Gemini-enhanced)' : ''}</h3>
      <p className="panel-note">Collaborations the Catalyst sees in the firelight:</p>
      <ul className="match-list">
        {matches.map((m) => (
          <li key={m.listing.id}>
            <Link href={`/listing/${m.listing.id}`}>{m.listing.title}</Link>
            <span className="match-score">{m.score}</span>
            <p>{m.reasons[0]}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
