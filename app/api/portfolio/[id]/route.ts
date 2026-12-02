import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail } from '@/lib/api';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const db = supabaseServer();
  const { data: item } = await db.from('barter_portfolio_items').select('profile_id').eq('id', id).maybeSingle();
  if (!item) return fail('Item not found', 404);
  if (item.profile_id !== profile.id) return fail('Only the owner can remove this item', 403);
  const { error } = await db.from('barter_portfolio_items').delete().eq('id', id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
