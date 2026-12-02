import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { notifyProfile } from '@/lib/server/notify';
import { json, fail, readJson, str } from '@/lib/api';

async function loadTrade(id: string) {
  const db = supabaseServer();
  const { data: trade } = await db.from('barter_trades').select('*').eq('id', id).maybeSingle();
  return trade;
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const trade = await loadTrade(id);
  if (!trade) return fail('Trade not found', 404);
  if (trade.party_a !== profile.id && trade.party_b !== profile.id) return fail('Not your trade', 403);
  const db = supabaseServer();
  const [{ data: messages }, { data: parties }, { data: listing }, { data: payments }] = await Promise.all([
    db.from('barter_messages').select('*').eq('trade_id', id).order('created_at', { ascending: true }).limit(200),
    db.from('barter_profiles').select('id,handle,display_name,avatar_url,wallet_address,basename,basename_verified,reputation,trades_completed').in('id', [trade.party_a, trade.party_b]),
    db.from('barter_listings').select('*').eq('id', trade.listing_id).maybeSingle(),
    db.from('barter_payments').select('*').eq('trade_id', id).order('created_at', { ascending: false }),
  ]);
  return json({ trade, messages: messages ?? [], parties: parties ?? [], listing, payments: payments ?? [] });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const body = await readJson(req);
  const action = str(body.action, 20);
  const trade = await loadTrade(id);
  if (!trade) return fail('Trade not found', 404);
  const isA = trade.party_a === profile.id;
  const isB = trade.party_b === profile.id;
  if (!isA && !isB) return fail('Not your trade', 403);
  const db = supabaseServer();

  if (action === 'confirm') {
    let next: string;
    if (trade.status === 'active') next = isA ? 'a_confirmed' : 'b_confirmed';
    else if (trade.status === 'a_confirmed' && isB) next = 'completed';
    else if (trade.status === 'b_confirmed' && isA) next = 'completed';
    else return fail('Nothing to confirm right now');
    const patch: Record<string, unknown> = { status: next };
    if (next === 'completed') {
      patch.completed_at = new Date().toISOString();
      for (const pid of [trade.party_a, trade.party_b]) {
        const { data: p } = await db.from('barter_profiles').select('trades_completed').eq('id', pid).single();
        await db.from('barter_profiles').update({ trades_completed: (p?.trades_completed ?? 0) + 1 }).eq('id', pid);
      }
    }
    const { data, error } = await db.from('barter_trades').update(patch).eq('id', id).select('*').single();
    if (error) return fail(error.message, 500);
    const other = isA ? trade.party_b : trade.party_a;
    await notifyProfile(
      other,
      'trade_update',
      next === 'completed' ? 'Trade completed 🎉' : `${profile.display_name} confirmed their side`,
      next === 'completed'
        ? `Both sides confirmed — your barter is complete. Leave a review from your trade room: https://barter-hut.quantumaffinitygravity.com/trade/${id}`
        : `${profile.display_name} confirmed the swap is done on their side. Confirm yours to complete the trade: https://barter-hut.quantumaffinitygravity.com/trade/${id}`,
    );
    return json({ trade: data });
  }

  if (action === 'cancel') {
    if (trade.status === 'completed') return fail('Completed trades cannot be cancelled');
    const { data, error } = await db.from('barter_trades').update({ status: 'cancelled' }).eq('id', id).select('*').single();
    if (error) return fail(error.message, 500);
    return json({ trade: data });
  }

  if (action === 'dispute') {
    if (trade.status === 'completed' || trade.status === 'cancelled') return fail('This trade is already closed');
    const { data, error } = await db.from('barter_trades').update({ status: 'disputed' }).eq('id', id).select('*').single();
    if (error) return fail(error.message, 500);
    return json({ trade: data });
  }

  return fail('Unknown action');
}
