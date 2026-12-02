import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { notifyProfile } from '@/lib/server/notify';
import { json, fail, readJson, str } from '@/lib/api';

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
  const db = supabaseServer();
  const { data: proposal } = await db.from('barter_proposals').select('*').eq('id', id).maybeSingle();
  if (!proposal) return fail('Proposal not found', 404);
  if (proposal.status !== 'pending') return fail('This proposal is no longer pending');

  if (action === 'withdraw') {
    if (proposal.from_profile !== profile.id) return fail('Only the proposer can withdraw', 403);
    const { error } = await db.from('barter_proposals').update({ status: 'withdrawn' }).eq('id', id);
    if (error) return fail(error.message, 500);
    return json({ ok: true });
  }

  if (proposal.to_profile !== profile.id) return fail('Only the listing owner can respond', 403);

  if (action === 'decline') {
    const { error } = await db.from('barter_proposals').update({ status: 'declined' }).eq('id', id);
    if (error) return fail(error.message, 500);
    await notifyProfile(proposal.from_profile, 'trade_update', 'Your barter proposal was declined', `${profile.display_name} passed on your proposal this time. The fire is still warm — browse more swaps: https://barter-hut.quantumaffinitygravity.com/explore`);
    return json({ ok: true });
  }

  if (action === 'accept') {
    const { data: trade, error } = await db
      .from('barter_trades')
      .insert({
        proposal_id: proposal.id,
        listing_id: proposal.listing_id,
        party_a: proposal.to_profile,
        party_b: proposal.from_profile,
      })
      .select('*')
      .single();
    if (error) return fail(error.message, 500);
    await db.from('barter_proposals').update({ status: 'accepted' }).eq('id', id);
    await db.from('barter_messages').insert({
      trade_id: trade.id,
      sender_id: profile.id,
      body: 'Trade accepted — welcome to the fire. Sort out the details here, then both confirm when the swap is done.',
    });
    await notifyProfile(proposal.from_profile, 'trade_update', 'Your barter was accepted 🎉', `${profile.display_name} accepted your proposal. Your trade room is open: https://barter-hut.quantumaffinitygravity.com/trade/${trade.id}`);
    return json({ trade });
  }

  return fail('Unknown action');
}
