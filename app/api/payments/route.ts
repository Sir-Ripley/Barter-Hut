import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str, num } from '@/lib/api';
import { splitFee } from '@/lib/fees';
import { resolveBasenameAddress } from '@/lib/basename';

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const tradeId = str(body.trade_id, 80);
  const amount = num(body.amount_usd);
  if (!tradeId || !amount) return fail('trade_id and amount_usd are required');
  const db = supabaseServer();
  const { data: trade } = await db.from('barter_trades').select('*').eq('id', tradeId).maybeSingle();
  if (!trade) return fail('Trade not found', 404);
  if (trade.party_a !== profile.id && trade.party_b !== profile.id) return fail('Not your trade', 403);
  const payee = trade.party_a === profile.id ? trade.party_b : trade.party_a;
  // Basename safety: if the payee carries a verified Basename, it must
  // still resolve to their payout wallet before money is recorded.
  const { data: payeeProfile } = await db
    .from('barter_profiles')
    .select('wallet_address,basename,basename_verified')
    .eq('id', payee)
    .maybeSingle();
  if (payeeProfile?.basename_verified && payeeProfile.basename) {
    const resolved = await resolveBasenameAddress(payeeProfile.basename);
    if (!resolved || resolved !== (payeeProfile.wallet_address ?? '').toLowerCase()) {
      return fail('The payee Basename no longer resolves to their wallet — payment paused for safety', 409);
    }
  }
  const method = body.method === 'usdc_escrow' ? 'usdc_escrow' : 'usdc_direct';
  const { feeUsd } = splitFee(amount);
  const feeTxHash = str(body.fee_tx_hash, 100) || null;
  const { data, error } = await db
    .from('barter_payments')
    .insert({
      trade_id: tradeId,
      payer_id: profile.id,
      payee_id: payee,
      amount_usd: amount,
      platform_fee_usd: feeUsd,
      method,
      tx_hash: str(body.tx_hash, 100) || null,
      fee_tx_hash: feeTxHash,
      fee_status: method === 'usdc_escrow' || feeTxHash ? 'paid' : 'due',
      escrow_id: str(body.escrow_id, 80) || null,
      status: str(body.tx_hash, 100) ? 'sent' : 'intent',
    })
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  return json({ payment: data }, 201);
}

export async function PATCH(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const id = str(body.id, 80);
  const status = str(body.status, 20);
  if (!id || !['sent', 'confirmed', 'released', 'refunded'].includes(status)) return fail('id and a valid status are required');
  const db = supabaseServer();
  const { data: payment } = await db.from('barter_payments').select('*').eq('id', id).maybeSingle();
  if (!payment) return fail('Payment not found', 404);
  const isPayer = payment.payer_id === profile.id;
  const isPayee = payment.payee_id === profile.id;
  if (!isPayer && !isPayee) return fail('Not your payment', 403);
  // Payee confirms receipt of a direct payment; payer records a sent tx.
  if (status === 'confirmed' && !isPayee) return fail('Only the payee can confirm receipt', 403);
  const patch: Record<string, unknown> = { status };
  if (body.tx_hash !== undefined) patch.tx_hash = str(body.tx_hash, 100) || null;
  if (body.fee_tx_hash !== undefined) {
    patch.fee_tx_hash = str(body.fee_tx_hash, 100) || null;
    if (patch.fee_tx_hash) patch.fee_status = 'paid';
  }
  const { data, error } = await db.from('barter_payments').update(patch).eq('id', id).select('*').single();
  if (error) return fail(error.message, 500);
  return json({ payment: data });
}
