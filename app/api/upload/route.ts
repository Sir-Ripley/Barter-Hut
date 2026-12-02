import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail } from '@/lib/api';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const form = await req.formData().catch(() => null);
  const file = form ? (form as unknown as { get: (name: string) => unknown }).get('file') : null;
  if (!(file instanceof File)) return fail('Attach an image file');
  if (!ALLOWED.has(file.type)) return fail('Only PNG, JPEG, WebP or GIF images');
  if (file.size > MAX_BYTES) return fail('Image must be under 5 MB');
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${profile.id}/${Date.now()}.${ext}`;
  const db = supabaseServer();
  const { error } = await db.storage.from('barter-images').upload(path, file, { contentType: file.type, upsert: false });
  if (error) return fail(error.message, 500);
  const { data } = db.storage.from('barter-images').getPublicUrl(path);
  return json({ url: data.publicUrl });
}
