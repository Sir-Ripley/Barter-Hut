import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { verifyNftOwnership } from '@/lib/nft';
import { json, fail, readJson, str } from '@/lib/api';

/** Attach an NFT to a Hut profile.
 *  Ownership is proven on-chain (ownerOf must equal the profile's linked
 *  wallet) — the Hut never takes custody at attach time. Custody only
 *  happens when the owner deposits into BarterEscrow for a swap. */

export async function GET(req: Request) {
  const url = new URL(req.url);
  const profileId = url.searchParams.get('profile');
  const db = supabaseServer();
  if (profileId) {
    const { data, error } = await db.from('barter_nft_assets').select('*').eq('owner_profile', profileId).order('created_at', { ascending: false });
    if (error) return fail(error.message, 500);
    return json({ nfts: data ?? [] });
  }
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { data, error } = await db.from('barter_nft_assets').select('*').eq('owner_profile', profile.id).order('created_at', { ascending: false });
  if (error) return fail(error.message, 500);
  return json({ nfts: data ?? [] });
}

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  if (!profile.wallet_address) return fail('Link a wallet first (Connect wallet → sign) so the Hut can verify NFT ownership');
  const body = await readJson(req);
  const chainId = Number(body.chain_id) || 8453;
  const contractAddress = str(body.contract_address, 60);
  const tokenId = str(body.token_id, 80);
  if (!contractAddress || !tokenId) return fail('contract_address and token_id are required');

  let verified;
  try {
    verified = await verifyNftOwnership(chainId, contractAddress, tokenId, profile.wallet_address);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'NFT verification failed', 422);
  }

  const db = supabaseServer();
  const { data, error } = await db
    .from('barter_nft_assets')
    .insert({
      owner_profile: profile.id,
      wallet_address: profile.wallet_address,
      chain_id: chainId,
      contract_address: contractAddress.toLowerCase(),
      token_id: tokenId,
      name: str(body.name, 160) || verified.name,
      image_url: str(body.image_url, 500) || verified.imageUrl,
      metadata_url: verified.metadataUrl,
      attach_fee_tx_hash: str(body.attach_fee_tx_hash, 100) || null,
      attach_fee_paid: Boolean(str(body.attach_fee_tx_hash, 100)),
    })
    .select('*')
    .single();
  if (error) return fail(error.message.includes('duplicate') ? 'That NFT is already attached to the Hut' : error.message, 500);
  return json({ nft: data }, 201);
}

export async function PATCH(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const id = str(body.id, 80);
  if (!id) return fail('id is required');
  const db = supabaseServer();
  const { data: nft } = await db.from('barter_nft_assets').select('*').eq('id', id).maybeSingle();
  if (!nft) return fail('NFT not found', 404);
  if (nft.owner_profile !== profile.id) return fail('Only the owner can update this NFT', 403);
  const patch: Record<string, unknown> = {};
  const status = str(body.status, 30);
  if (['wallet_verified', 'escrow_pending', 'escrowed', 'released', 'returned'].includes(status)) patch.status = status;
  if (body.escrow_ref !== undefined) patch.escrow_ref = str(body.escrow_ref, 120) || null;
  if (body.listing_id !== undefined) patch.listing_id = str(body.listing_id, 80) || null;
  if (body.attach_fee_tx_hash !== undefined) {
    patch.attach_fee_tx_hash = str(body.attach_fee_tx_hash, 100) || null;
    patch.attach_fee_paid = Boolean(str(body.attach_fee_tx_hash, 100));
  }
  const { data, error } = await db.from('barter_nft_assets').update(patch).eq('id', id).select('*').single();
  if (error) return fail(error.message, 500);
  return json({ nft: data });
}

export async function DELETE(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return fail('id is required');
  const db = supabaseServer();
  const { data: nft } = await db.from('barter_nft_assets').select('*').eq('id', id).maybeSingle();
  if (!nft) return fail('NFT not found', 404);
  if (nft.owner_profile !== profile.id) return fail('Only the owner can detach this NFT', 403);
  if (nft.status === 'escrowed' || nft.status === 'escrow_pending') return fail('This NFT is in escrow — settle or return it before detaching');
  const { error } = await db.from('barter_nft_assets').delete().eq('id', id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
