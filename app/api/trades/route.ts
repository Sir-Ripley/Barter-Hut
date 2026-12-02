import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail } from '@/lib/api';

export async function GET(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_trades')
    .select('*')
    .or(`party_a.eq.${profile.id},party_b.eq.${profile.id}`)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return fail(error.message, 500);
  return json({ trades: data ?? [] });
}
