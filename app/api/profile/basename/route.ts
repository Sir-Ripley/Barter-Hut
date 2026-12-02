import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { normalizeBasename, verifyBasename } from '@/lib/basename';
import { json, fail, readJson, str } from '@/lib/api';

/** Claim a Basename for your Hut page. The name is saved only when it
 *  resolves on-chain to your linked wallet — no impersonation. */

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  if (!profile.wallet_address) return fail('Link a wallet first — your Basename is verified against it');
  const body = await readJson(req);
  const basename = normalizeBasename(str(body.basename, 80));
  if (!basename) return fail('Enter a Basename like crazyfox or crazyfox.base.eth');
  const ok = await verifyBasename(basename, profile.wallet_address);
  if (!ok) return fail(`${basename} does not resolve to your linked wallet. Check the name, or set its address record to your Hut wallet first.`, 422);
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_profiles')
    .update({ basename, basename_verified: true })
    .eq('id', profile.id)
    .select('*')
    .single();
  if (error) return fail(error.message.includes('unique') ? 'That Basename is already claimed by another trader' : error.message, 500);
  return json({ profile: data });
}

export async function DELETE(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_profiles')
    .update({ basename: null, basename_verified: false })
    .eq('id', profile.id)
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  return json({ profile: data });
}
