import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { notifyProfile } from '@/lib/server/notify';
import { json, fail, readJson, str } from '@/lib/api';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const body = await readJson(req);
  const text = str(body.body, 2000);
  if (!text) return fail('Message is empty');
  const db = supabaseServer();
  const { data: trade } = await db.from('barter_trades').select('party_a,party_b').eq('id', id).maybeSingle();
  if (!trade) return fail('Trade not found', 404);
  if (trade.party_a !== profile.id && trade.party_b !== profile.id) return fail('Not your trade', 403);
  const { data, error } = await db
    .from('barter_messages')
    .insert({ trade_id: id, sender_id: profile.id, body: text })
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  const other = trade.party_a === profile.id ? trade.party_b : trade.party_a;
  await notifyProfile(other, 'message', `New trade-room message from ${profile.display_name}`, `"${text.slice(0, 160)}" — reply in your trade room: https://barter-hut.quantumaffinitygravity.com/trade/${id}`);
  return json({ message: data }, 201);
}
