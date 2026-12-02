import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str } from '@/lib/api';

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const listingId = str(body.listing_id, 80);
  if (!listingId) return fail('listing_id is required');
  const db = supabaseServer();
  const { data: listing } = await db.from('barter_listings').select('owner_id,featured').eq('id', listingId).maybeSingle();
  if (!listing) return fail('Listing not found', 404);
  if (listing.owner_id !== profile.id) return fail('Only the owner can feature a listing', 403);
  if (listing.featured) return fail('Already featured');
  const { error } = await db.from('barter_featured_requests').insert({ profile_id: profile.id, listing_id: listingId });
  if (error) return fail(error.message, 500);
  return json({ ok: true, note: 'Featured request received — the Hut keeper reviews these by hand while featured payments are being wired.' }, 201);
}

/** Admin: approve/reject featured requests. Header: x-admin-secret. */
export async function PATCH(req: Request) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || req.headers.get('x-admin-secret') !== secret) return fail('Admin only', 403);
  const body = await readJson(req);
  const id = str(body.id, 80);
  const approve = body.approve === true;
  if (!id) return fail('id is required');
  const db = supabaseServer();
  const { data: request } = await db.from('barter_featured_requests').select('*').eq('id', id).maybeSingle();
  if (!request) return fail('Request not found', 404);
  await db.from('barter_featured_requests').update({ status: approve ? 'approved' : 'rejected' }).eq('id', id);
  if (approve) await db.from('barter_listings').update({ featured: true }).eq('id', request.listing_id);
  return json({ ok: true });
}
