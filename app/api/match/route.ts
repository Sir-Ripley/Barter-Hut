import { supabaseServer } from '@/lib/supabase';
import { currentProfile } from '@/lib/auth';
import { matchForListing, matchForProfile } from '@/lib/match';
import { geminiConfigured, geminiGenerate } from '@/lib/gemini';
import { json, fail } from '@/lib/api';
import type { Listing } from '@/lib/types';

async function activePool(): Promise<Listing[]> {
  const db = supabaseServer();
  const { data } = await db.from('barter_listings').select('*').eq('status', 'active').limit(300);
  const listings = (data ?? []) as Listing[];
  const ids = [...new Set(listings.map((l) => l.owner_id))];
  if (ids.length) {
    const { data: owners } = await db.from('barter_profiles').select('id,handle,display_name,avatar_url,reputation,trades_completed').in('id', ids);
    const byId = new Map((owners ?? []).map((p) => [p.id, p]));
    for (const l of listings) l.owner = byId.get(l.owner_id);
  }
  return listings;
}

export async function GET(req: Request) {
  const listingId = new URL(req.url).searchParams.get('listingId');
  const pool = await activePool();
  let matches;
  let sourceTitle = '';
  if (listingId) {
    const source = pool.find((l) => l.id === listingId);
    if (!source) return fail('Listing not found', 404);
    sourceTitle = source.title;
    matches = matchForListing(source, pool);
  } else {
    const profile = await currentProfile(req).catch(() => null);
    if (!profile) return fail('Sign in or pass listingId', 401);
    sourceTitle = 'your Hut page';
    matches = matchForProfile(profile, pool);
  }

  let catalyst: 'rules' | 'gemini' = 'rules';
  if (geminiConfigured() && matches.length) {
    try {
      const listingLines = matches.map((m, i) => `${i}. "${m.listing.title}" (${m.listing.kind}, ${m.listing.category}) — ${m.listing.description.slice(0, 160)}`).join('\n');
      const text = await geminiGenerate(
        `A trader at a barter market has this: "${sourceTitle}". Candidate matches:\n${listingLines}\n\nPick the single best collaboration and explain in two warm sentences why these two traders should meet. Start with the candidate number like "2." then the explanation.`,
      );
      const pick = Number(text.trim().match(/^(\d+)\./)?.[1]);
      if (Number.isInteger(pick) && matches[pick]) {
        const explanation = text.trim().replace(/^\d+\.\s*/, '');
        matches[pick].reasons = [explanation, ...matches[pick].reasons];
        catalyst = 'gemini';
      }
    } catch {
      // Rules-only matches stand; the response labels the catalyst honestly.
    }
  }

  return json({ matches, catalyst });
}
