import Link from 'next/link';
import ListingCard from '@/components/ListingCard';
import { supabaseServer } from '@/lib/supabase';
import type { Listing } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function loadListings(): Promise<{ featured: Listing[]; fresh: Listing[]; ready: boolean }> {
  try {
    const db = supabaseServer();
    const [{ data: featured }, { data: fresh }] = await Promise.all([
      db.from('barter_listings').select('*').eq('status', 'active').eq('featured', true).order('created_at', { ascending: false }).limit(4),
      db.from('barter_listings').select('*').eq('status', 'active').order('created_at', { ascending: false }).limit(12),
    ]);
    const all = [...(featured ?? []), ...(fresh ?? [])] as Listing[];
    const ids = [...new Set(all.map((l) => l.owner_id))];
    if (ids.length) {
      const { data: owners } = await db.from('barter_profiles').select('id,handle,display_name,avatar_url,reputation,trades_completed').in('id', ids);
      const byId = new Map((owners ?? []).map((p) => [p.id, p]));
      for (const l of all) l.owner = byId.get(l.owner_id);
    }
    return { featured: (featured ?? []) as Listing[], fresh: (fresh ?? []) as Listing[], ready: true };
  } catch {
    return { featured: [], fresh: [], ready: false };
  }
}

export default async function HomePage() {
  const { featured, fresh, ready } = await loadListings();
  return (
    <>
      <section className="hero">
        <p className="eyebrow">🍄 A digital campfire for creative trades</p>
        <h1>Trade what you make for what you need.</h1>
        <p>
          The Barter-Hut is a free swapping service: offer a skill, a service, or a handmade thing —
          a reading for a pair of knitted socks, a logo for a poem — or settle with a small USDC fee.
          The Hut Catalyst weaves matches between traders, and the AI studio helps you craft something
          worth trading.
        </p>
        <div className="hero-actions">
          <Link href="/listing/new" className="btn btn-gold">Post a swap</Link>
          <Link href="/explore" className="btn btn-teal">Explore swaps</Link>
          <Link href="/studio" className="btn btn-ghost">Co-create with AI</Link>
        </div>
      </section>

      {!ready && (
        <section className="panel">
          <h3>The Hut is still being built</h3>
          <p>The marketplace database is not reachable from this deployment yet. The fire gets lit as soon as the server keys are in place.</p>
        </section>
      )}

      {featured.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Featured swaps</h2>
            <Link href="/explore?featured=1">See all featured</Link>
          </div>
          <div className="grid">
            {featured.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Fresh around the fire</h2>
          <Link href="/explore">Browse everything</Link>
        </div>
        {fresh.length ? (
          <div className="grid">
            {fresh.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        ) : (
          <div className="panel">
            <p>No swaps posted yet — be the first trader at the fire.</p>
            <Link href="/listing/new" className="btn btn-gold">Post the first swap</Link>
          </div>
        )}
      </section>

      <section className="section">
        <h2>How the Hut works</h2>
        <div className="steps">
          <div className="step">
            <div className="step-num">🪵</div>
            <h3>1. Make your Hut page</h3>
            <p>Sign in with your wallet — a passkey Smart Wallet takes seconds. List what you offer and what you seek.</p>
          </div>
          <div className="step">
            <div className="step-num">✨</div>
            <h3>2. The Catalyst weaves</h3>
            <p>Matching spots complementary trades — the poet who needs music meets the musician who needs art.</p>
          </div>
          <div className="step">
            <div className="step-num">🤝</div>
            <h3>3. Trade in a room</h3>
            <p>Propose, agree terms in your trade room, swap or settle a USDC fee, then both confirm and review.</p>
          </div>
          <div className="step">
            <div className="step-num">🎨</div>
            <h3>4. Craft something to trade</h3>
            <p>No skill handy? The AI studio helps you make a poem, lyrics, or a brand brief you can offer up.</p>
          </div>
        </div>
      </section>
    </>
  );
}
