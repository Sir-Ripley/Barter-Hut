import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { notifyProfile } from '@/lib/server/notify';
import { json, fail, readJson, str, num } from '@/lib/api';

export async function GET(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_proposals')
    .select('*')
    .or(`from_profile.eq.${profile.id},to_profile.eq.${profile.id}`)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return fail(error.message, 500);
  return json({ proposals: data ?? [] });
}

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
  const { data: listing } = await db.from('barter_listings').select('*').eq('id', listingId).maybeSingle();
  if (!listing) return fail('Listing not found', 404);
  if (listing.owner_id === profile.id) return fail('You cannot propose a trade on your own listing');
  if (listing.status !== 'active') return fail('This listing is not active');

  const giveKind = body.give_kind === 'fee' ? 'fee' : body.give_kind === 'listing' ? 'listing' : 'service';
  const giveListingId = giveKind === 'listing' ? str(body.give_listing_id, 80) || null : null;
  if (giveKind === 'listing') {
    if (!giveListingId) return fail('Pick one of your listings to offer');
    const { data: mine } = await db.from('barter_listings').select('id').eq('id', giveListingId).eq('owner_id', profile.id).maybeSingle();
    if (!mine) return fail('That listing is not yours');
  }

  const { data, error } = await db
    .from('barter_proposals')
    .insert({
      listing_id: listingId,
      from_profile: profile.id,
      to_profile: listing.owner_id,
      give_kind: giveKind,
      give_listing_id: giveListingId,
      give_description: str(body.give_description, 2000),
      fee_usd: giveKind === 'fee' ? num(body.fee_usd) : null,
      message: str(body.message, 2000),
    })
    .select('*')
    .single();
  if (error) return fail(error.message, 500);
  await notifyProfile(
    listing.owner_id,
    'proposal',
    `New barter proposal on "${listing.title}"`,
    `${profile.display_name} (@${profile.handle}) proposed a trade on your listing "${listing.title}". Open your Hut to respond: https://barter-hut.quantumaffinitygravity.com/dashboard`,
  );
  return json({ proposal: data }, 201);
}
