import { supabaseServer } from './supabase';
import { walletSessionAddress } from './session';
import type { Profile } from './types';

/**
 * Wallet-first identity: the only Hut sign-in is a crypto wallet that
 * signs a free verification message (Smart Wallet passkeys included).
 * Profiles are auto-created on first wallet sign-in. Email/phone are
 * optional verified contact channels for notifications — never logins.
 */

function slugHandle(seed: string): string {
  const base = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'trader';
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

async function getOrCreateByWallet(address: string): Promise<Profile> {
  const db = supabaseServer();
  const lower = address.toLowerCase();
  const { data: existing } = await db.from('barter_profiles').select('*').eq('wallet_address', lower).maybeSingle();
  if (existing) return existing as Profile;
  const short = `${lower.slice(2, 6)}${lower.slice(-4)}`;
  const { data, error } = await db
    .from('barter_profiles')
    .insert({ wallet_address: lower, handle: slugHandle(`wallet-${short}`), display_name: `Trader ${short}` })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Profile;
}

export async function currentProfile(_req: Request): Promise<Profile | null> {
  const address = await walletSessionAddress();
  if (address) return getOrCreateByWallet(address);
  return null;
}

export async function requireProfile(req: Request): Promise<Profile> {
  const profile = await currentProfile(req);
  if (!profile) throw new Response(JSON.stringify({ error: 'Wallet sign-in required' }), { status: 401 });
  return profile;
}
