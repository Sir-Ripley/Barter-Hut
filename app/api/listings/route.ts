import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str, strArray, num } from '@/lib/api';
import { CATEGORIES, type Listing } from '@/lib/types';

async function withOwners(listings: Listing[]): Promise<Listing[]> {
  if (!listings.length) return listings;
  const db = supabaseServer();
  const ids = [...new Set(listings.map((l) => l.owner_id))];
  const { data } = await db
    .from('barter_profiles')
    .select('id,handle,display_name,avatar_url,reputation,trades_completed')
    .in('id', ids);
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  return listings.map((l) => ({ ...l, owner: byId.get(l.owner_id) }));
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = url.searchParams.get('kind');
  const category = url.searchParams.get('category');
  const q = url.searchParams.get('q')?.trim();
  const featured = url.searchParams.get('featured');
  const owner = url.searchParams.get('owner');
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 60) || 60, 120);

  const db = supabaseServer();
  let query = db.from('barter_listings').select('*').order('created_at', { ascending: false }).limit(limit);
  if (owner) {
    query = query.eq('owner_id', owner);
  } else {
    query = query.eq('status', 'active');
  }
  if (kind === 'offer' || kind === 'need') query = query.eq('kind', kind);
  if (category) query = query.eq('category', category);
  if (featured === '1') query = query.eq('featured', true);
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return fail(error.message, 500);
  return json({ listings: await withOwners((data ?? []) as Listing[]) });
}

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const title = str(body.title, 140);
  const description = str(body.description, 4000);
  const kind = body.kind === 'need' ? 'need' : 'offer';
  const category = (CATEGORIES as readonly string[]).includes(str(body.category)) ? str(body.category) : 'Other';
  const tradeMode = body.trade_mode === 'fee' ? 'fee' : body.trade_mode === 'barter' ? 'barter' : 'either';
  if (!title || !description) return fail('Title and description are required');

  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_listings')
    .insert({
      owner_id: profile.id,
      kind,
      title,
      description,
      category,
      tags: strArray(body.tags),
      image_url: str(body.image_url, 500) || null,
      trade_mode: tradeMode,
      fee_usd: tradeMode === 'barter' ? null : num(body.fee_usd),
      location: str(body.location, 120),
      remote: body.remote !== false,
      nft_asset_id: str(body.nft_asset_id, 80) || null,
    })
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  return json({ listing: data }, 201);
}
