import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str } from '@/lib/api';

export async function GET(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const db = supabaseServer();
  const [{ data: following }, { data: followers }] = await Promise.all([
    db.from('barter_follows').select('following_id').eq('follower_id', profile.id),
    db.from('barter_follows').select('follower_id').eq('following_id', profile.id),
  ]);
  return json({
    following: (following ?? []).map((r) => r.following_id),
    follower_count: (followers ?? []).length,
    following_count: (following ?? []).length,
  });
}

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const target = str(body.profile_id, 80);
  if (!target) return fail('profile_id is required');
  if (target === profile.id) return fail('You cannot follow yourself');
  const db = supabaseServer();
  const { data: exists } = await db.from('barter_profiles').select('id').eq('id', target).maybeSingle();
  if (!exists) return fail('Trader not found', 404);
  const { error } = await db.from('barter_follows').upsert({ follower_id: profile.id, following_id: target });
  if (error) return fail(error.message, 500);
  return json({ ok: true, following: true });
}

export async function DELETE(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const target = str(body.profile_id, 80);
  if (!target) return fail('profile_id is required');
  const db = supabaseServer();
  const { error } = await db.from('barter_follows').delete().eq('follower_id', profile.id).eq('following_id', target);
  if (error) return fail(error.message, 500);
  return json({ ok: true, following: false });
}
