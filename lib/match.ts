import type { Listing, Profile } from './types';

/** The Hut Catalyst — deterministic barter matching.
 *  Scores how well two listings (or a listing and a profile) fit:
 *  complementary kinds, shared tags/keywords, category affinity,
 *  trade-mode compatibility, distance/remote fit, and reputation.
 *  When a Gemini key is configured, /api/match can ask Gemini to
 *  re-rank and explain; the rules below always run first and are
 *  labeled honestly as the Catalyst's own reasoning. */

const AFFINITY: Record<string, string[]> = {
  'Music & Audio': ['Art & Design', 'Writing & Poetry', 'Photo & Video'],
  'Art & Design': ['Music & Audio', 'Writing & Poetry', 'Crafts & Handmade'],
  'Writing & Poetry': ['Art & Design', 'Music & Audio', 'Teaching & Coaching'],
  'Tech & Code': ['Art & Design', 'Digital Goods', 'Teaching & Coaching'],
  'Crafts & Handmade': ['Food & Home', 'Art & Design', 'Wellness & Readings'],
  'Food & Home': ['Crafts & Handmade', 'Odd Jobs & Help'],
  'Wellness & Readings': ['Crafts & Handmade', 'Writing & Poetry', 'Teaching & Coaching'],
  'Teaching & Coaching': ['Writing & Poetry', 'Tech & Code', 'Music & Audio'],
  'Photo & Video': ['Music & Audio', 'Art & Design'],
  'Odd Jobs & Help': ['Food & Home', 'Crafts & Handmade'],
  'Digital Goods': ['Tech & Code', 'Art & Design'],
  Other: [],
};

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const x of a) if (b.has(x)) hit++;
  return hit / (a.size + b.size - hit);
}

export interface MatchResult {
  listing: Listing;
  score: number;
  reasons: string[];
}

export function scoreMatch(source: Listing, candidate: Listing): MatchResult | null {
  if (candidate.owner_id === source.owner_id) return null;
  if (candidate.status !== 'active') return null;
  const reasons: string[] = [];
  let score = 0;

  // Complementary kinds are the heart of a barter: an offer meets a need.
  if (source.kind !== candidate.kind) {
    score += 30;
    reasons.push(source.kind === 'need' ? 'They offer what you need' : 'They need what you offer');
  } else {
    score += 6;
    reasons.push('Same side of the fire — a swap of equals');
  }

  const tagScore = jaccard(new Set(source.tags.map((t) => t.toLowerCase())), new Set(candidate.tags.map((t) => t.toLowerCase())));
  if (tagScore > 0) {
    score += Math.round(tagScore * 30);
    const shared = source.tags.filter((t) => candidate.tags.map((x) => x.toLowerCase()).includes(t.toLowerCase()));
    if (shared.length) reasons.push(`Shared ground: ${shared.slice(0, 3).join(', ')}`);
  }

  const wordScore = jaccard(words(`${source.title} ${source.description}`), words(`${candidate.title} ${candidate.description}`));
  score += Math.round(wordScore * 20);

  if (source.category === candidate.category) {
    score += 12;
    reasons.push(`Same craft circle: ${source.category}`);
  } else if ((AFFINITY[source.category] ?? []).includes(candidate.category)) {
    score += 10;
    reasons.push(`${source.category} and ${candidate.category} trade well together`);
  }

  const modesFit =
    source.trade_mode === 'either' || candidate.trade_mode === 'either' || source.trade_mode === candidate.trade_mode;
  if (modesFit) {
    score += 8;
    reasons.push('Trade terms line up');
  }

  if (source.remote && candidate.remote) {
    score += 6;
    reasons.push('Both happy to trade remotely');
  } else if (source.location && candidate.location && source.location.toLowerCase() === candidate.location.toLowerCase()) {
    score += 8;
    reasons.push(`Same neck of the woods: ${source.location}`);
  }

  const rep = candidate.owner?.reputation ?? 0;
  if (rep >= 4) {
    score += 6;
    reasons.push('Well-reviewed trader');
  }

  return score > 12 ? { listing: candidate, score, reasons } : null;
}

export function matchForListing(source: Listing, pool: Listing[], limit = 8): MatchResult[] {
  return pool
    .map((c) => scoreMatch(source, c))
    .filter((m): m is MatchResult => m !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function matchForProfile(profile: Profile, pool: Listing[], limit = 8): MatchResult[] {
  const mine = pool.filter((l) => l.owner_id === profile.id);
  const others = pool.filter((l) => l.owner_id !== profile.id);
  const best = new Map<string, MatchResult>();
  for (const source of mine) {
    for (const m of matchForListing(source, others, 50)) {
      const prev = best.get(m.listing.id);
      if (!prev || m.score > prev.score) best.set(m.listing.id, m);
    }
  }
  // Profiles with no listings yet: match on declared skills/wants.
  if (!mine.length) {
    const pseudo: Listing = {
      id: 'profile', owner_id: profile.id, kind: 'need',
      title: profile.wants.join(' '), description: profile.bio,
      category: 'Other', tags: [...profile.wants, ...profile.skills],
      image_url: null, trade_mode: 'either', fee_usd: null,
      location: profile.location, remote: true, status: 'active',
      featured: false, is_example: false, nft_asset_id: null, created_at: '', updated_at: '',
    };
    for (const m of matchForListing(pseudo, others, 50)) best.set(m.listing.id, m);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}
