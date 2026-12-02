import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { json, fail, readJson, str, strArray, num } from '@/lib/api';
import { CATEGORIES } from '@/lib/types';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseServer();
  const { data: listing, error } = await db.from('barter_listings').select('*').eq('id', id).maybeSingle();
  if (error) return fail(error.message, 500);
  if (!listing) return fail('Listing not found', 404);
  const { data: owner } = await db
    .from('barter_profiles')
    .select('id,handle,display_name,avatar_url,bio,location,reputation,trades_completed,wallet_address')
    .eq('id', listing.owner_id)
    .maybeSingle();
  return json({ listing: { ...listing, owner } });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const body = await readJson(req);
  const db = supabaseServer();
  const { data: existing } = await db.from('barter_listings').select('owner_id').eq('id', id).maybeSingle();
  if (!existing) return fail('Listing not found', 404);
  if (existing.owner_id !== profile.id) return fail('Only the owner can edit this listing', 403);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.title !== undefined) patch.title = str(body.title, 140);
  if (body.description !== undefined) patch.description = str(body.description, 4000);
  if (body.category !== undefined && (CATEGORIES as readonly string[]).includes(str(body.category))) patch.category = str(body.category);
  if (body.tags !== undefined) patch.tags = strArray(body.tags);
  if (body.image_url !== undefined) patch.image_url = str(body.image_url, 500) || null;
  if (body.trade_mode !== undefined) patch.trade_mode = body.trade_mode === 'fee' ? 'fee' : body.trade_mode === 'barter' ? 'barter' : 'either';
  if (body.fee_usd !== undefined) patch.fee_usd = num(body.fee_usd);
  if (body.location !== undefined) patch.location = str(body.location, 120);
  if (body.remote !== undefined) patch.remote = body.remote !== false;
  if (body.nft_asset_id !== undefined) patch.nft_asset_id = str(body.nft_asset_id, 80) || null;
  if (body.status !== undefined && ['active', 'paused', 'closed'].includes(str(body.status))) patch.status = str(body.status);

  const { data, error } = await db.from('barter_listings').update(patch).eq('id', id).select('*').single();
  if (error) return fail(error.message, 500);
  return json({ listing: data });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { id } = await params;
  const db = supabaseServer();
  const { data: existing } = await db.from('barter_listings').select('owner_id').eq('id', id).maybeSingle();
  if (!existing) return fail('Listing not found', 404);
  if (existing.owner_id !== profile.id) return fail('Only the owner can delete this listing', 403);
  const { error } = await db.from('barter_listings').delete().eq('id', id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
