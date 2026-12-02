'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import FollowButton from '@/components/FollowButton';
import { apiJson } from '@/lib/client';
import type { Profile } from '@/lib/types';

interface Trader extends Profile {
  follower_count: number;
  listing_count: number;
}

export default function TradersPage() {
  const [q, setQ] = useState('');
  const [traders, setTraders] = useState<Trader[]>([]);
  const [me, setMe] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const { traders: rows } = await apiJson<{ traders: Trader[] }>(`/api/traders${query ? `?q=${encodeURIComponent(query)}` : ''}`);
      setTraders(rows);
    } catch {
      setTraders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load('');
    apiJson<{ profile: Profile | null }>('/api/auth/me').then(({ profile }) => setMe(profile)).catch(() => setMe(null));
  }, [load]);

  return (
    <>
      <section className="hero">
        <p className="eyebrow">The community fire</p>
        <h1>Traders of the Hut</h1>
        <p>Find people by skill, want, handle, or Basename — follow the ones whose fire you want to sit by.</p>
      </section>
      <div className="panel glass">
        <label className="field">
          <span>Search traders</span>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              load(e.target.value);
            }}
            placeholder="knitting, crazyfox, music…"
          />
        </label>
      </div>
      {loading ? (
        <p className="panel-note" style={{ marginTop: '1rem' }}>Gathering traders…</p>
      ) : traders.length ? (
        <div className="grid">
          {traders.map((t) => (
            <article key={t.id} className="panel glass">
              <h3>
                <Link href={`/profile/${t.handle}`}>{t.display_name}</Link>{' '}
                <span className="panel-note">@{t.handle}</span>
              </h3>
              {t.headline && <p>{t.headline}</p>}
              <p className="panel-note">
                {t.basename_verified && t.basename ? <>✓ {t.basename} · </> : null}
                {t.listing_count} active swap{t.listing_count === 1 ? '' : 's'} · {t.follower_count} follower{t.follower_count === 1 ? '' : 's'} · {t.trades_completed} trades
              </p>
              {t.skills.length > 0 && <p className="panel-note">Offers: {t.skills.join(', ')}</p>}
              {t.wants.length > 0 && <p className="panel-note">Seeks: {t.wants.join(', ')}</p>}
              <div className="button-row">
                <Link href={`/profile/${t.handle}`} className="btn btn-ghost btn-small">View Hut page</Link>
                <FollowButton profileId={t.id} meId={me?.id} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="panel-note" style={{ marginTop: '1rem' }}>No traders match that search yet.</p>
      )}
    </>
  );
}
