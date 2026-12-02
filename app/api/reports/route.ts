import { supabaseServer } from '@/lib/supabase';
import { currentProfile } from '@/lib/auth';
import { json, fail, readJson, str } from '@/lib/api';

export async function POST(req: Request) {
  const body = await readJson(req);
  const reason = str(body.reason, 1000);
  if (!reason) return fail('Tell us what looks wrong');
  const profile = await currentProfile(req).catch(() => null);
  const db = supabaseServer();
  const { error } = await db.from('barter_reports').insert({
    reporter_id: profile?.id ?? null,
    listing_id: str(body.listing_id, 80) || null,
    profile_id: str(body.profile_id, 80) || null,
    reason,
  });
  if (error) return fail(error.message, 500);
  return json({ ok: true }, 201);
}
