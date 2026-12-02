import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str } from '@/lib/api';

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const tradeId = str(body.trade_id, 80);
  const stars = Math.round(Number(body.stars));
  if (!tradeId || !(stars >= 1 && stars <= 5)) return fail('trade_id and stars (1-5) are required');
  const db = supabaseServer();
  const { data: trade } = await db.from('barter_trades').select('*').eq('id', tradeId).maybeSingle();
  if (!trade) return fail('Trade not found', 404);
  if (trade.status !== 'completed') return fail('Reviews open after both traders confirm completion');
  const isA = trade.party_a === profile.id;
  const isB = trade.party_b === profile.id;
  if (!isA && !isB) return fail('Not your trade', 403);
  const reviewee = isA ? trade.party_b : trade.party_a;

  const { data, error } = await db
    .from('barter_reviews')
    .insert({ trade_id: tradeId, reviewer_id: profile.id, reviewee_id: reviewee, stars, body: str(body.body, 1000) })
    .select('*')
    .single();
  if (error) return fail(error.message.includes('duplicate') ? 'You already reviewed this trade' : error.message, 500);

  const { data: all } = await db.from('barter_reviews').select('stars').eq('reviewee_id', reviewee);
  const avg = (all ?? []).reduce((s, r) => s + r.stars, 0) / Math.max((all ?? []).length, 1);
  await db.from('barter_profiles').update({ reputation: Math.round(avg * 100) / 100 }).eq('id', reviewee);
  return json({ review: data }, 201);
}
