import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str, num } from '@/lib/api';
import { CATEGORIES } from '@/lib/types';

export async function GET(req: Request) {
  const profileId = new URL(req.url).searchParams.get('profile');
  if (!profileId) return fail('profile is required');
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_portfolio_items')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false });
  if (error) return fail(error.message, 500);
  return json({ items: data ?? [] });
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
  if (!title) return fail('Title is required');
  const category = (CATEGORIES as readonly string[]).includes(str(body.category)) ? str(body.category) : 'Other';
  const tradeMode = body.trade_mode === 'fee' ? 'fee' : body.trade_mode === 'barter' ? 'barter' : 'either';
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_portfolio_items')
    .insert({
      profile_id: profile.id,
      title,
      description: str(body.description, 2000),
      category,
      image_url: str(body.image_url, 500) || null,
      trade_mode: tradeMode,
      fee_usd: tradeMode === 'barter' ? null : num(body.fee_usd),
    })
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  return json({ item: data }, 201);
}
