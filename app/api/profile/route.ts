import { verifyMessage } from 'viem';
import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { signInMessage, verifyNonce } from '@/lib/session';
import { json, fail, readJson, str, strArray } from '@/lib/api';

/** Public profile by handle: /api/profile?handle=... */
export async function GET(req: Request) {
  const handle = new URL(req.url).searchParams.get('handle');
  if (!handle) return fail('handle is required');
  const db = supabaseServer();
  const { data: profile } = await db
    .from('barter_profiles')
    .select('id,handle,display_name,headline,bio,avatar_url,cover_url,location,skills,wants,reputation,trades_completed,wallet_address,basename,basename_verified,created_at')
    .eq('handle', handle)
    .maybeSingle();
  if (!profile) return fail('Profile not found', 404);
  const [{ data: listings }, { data: reviews }] = await Promise.all([
    db.from('barter_listings').select('*').eq('owner_id', profile.id).eq('status', 'active').order('created_at', { ascending: false }),
    db.from('barter_reviews').select('*').eq('reviewee_id', profile.id).order('created_at', { ascending: false }).limit(30),
  ]);
  return json({ profile, listings: listings ?? [], reviews: reviews ?? [] });
}

export async function PATCH(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const patch: Record<string, unknown> = {};
  if (body.display_name !== undefined) patch.display_name = str(body.display_name, 80);
  if (body.headline !== undefined) patch.headline = str(body.headline, 140);
  if (body.bio !== undefined) patch.bio = str(body.bio, 1500);
  if (body.location !== undefined) patch.location = str(body.location, 120);
  if (body.avatar_url !== undefined) patch.avatar_url = str(body.avatar_url, 500) || null;
  if (body.cover_url !== undefined) patch.cover_url = str(body.cover_url, 500) || null;
  if (body.skills !== undefined) patch.skills = strArray(body.skills);
  if (body.wants !== undefined) patch.wants = strArray(body.wants);
  if (body.handle !== undefined) {
    const handle = str(body.handle, 40).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (handle.length < 3) return fail('Handle must be at least 3 characters');
    patch.handle = handle;
  }
  const db = supabaseServer();
  const { data, error } = await db.from('barter_profiles').update(patch).eq('id', profile.id).select('*').single();
  if (error) return fail(error.message.includes('duplicate') ? 'That handle is taken' : error.message, 500);
  return json({ profile: data });
}

/** Link a wallet to the signed-in profile (signature-verified). */
export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const address = str(body.address, 60);
  const signature = str(body.signature, 300);
  const nonce = str(body.nonce, 80);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address) || !signature || !nonce) return fail('address, signature and nonce are required');
  if (!(await verifyNonce(nonce))) return fail('Nonce expired — try again', 401);
  const valid = await verifyMessage({
    address: address as `0x${string}`,
    message: signInMessage(address, nonce),
    signature: signature as `0x${string}`,
  }).catch(() => false);
  if (!valid) return fail('Signature did not verify', 401);
  const db = supabaseServer();
  const { data: taken } = await db.from('barter_profiles').select('id').eq('wallet_address', address.toLowerCase()).maybeSingle();
  if (taken && taken.id !== profile.id) return fail('That wallet is already linked to another Hut profile');
  const { data, error } = await db
    .from('barter_profiles')
    .update({ wallet_address: address.toLowerCase() })
    .eq('id', profile.id)
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  return json({ profile: data });
}
