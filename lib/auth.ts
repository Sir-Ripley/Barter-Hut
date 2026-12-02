import { supabaseServer } from './supabase';
import { walletSessionAddress } from './session';
import type { Profile } from './types';

/**
 * Resolve the current profile from either sign-in path:
 *  1. Supabase Auth (Google / email magic link) — Bearer access token.
 *  2. Wallet sign-in — signed session cookie.
 * Profiles are auto-created on first sign-in; the person edits their
 * handle, name, skills and wants afterwards.
 */

function slugHandle(seed: string): string {
  const base = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'trader';
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

async function getOrCreateByAuthUser(userId: string, email: string | undefined): Promise<Profile> {
  const db = supabaseServer();
  const { data: existing } = await db.from('barter_profiles').select('*').eq('auth_user_id', userId).maybeSingle();
  if (existing) return existing as Profile;
  const seed = email ? email.split('@')[0] : 'trader';
  const { data, error } = await db
    .from('barter_profiles')
    .insert({ auth_user_id: userId, handle: slugHandle(seed), display_name: seed })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Profile;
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

export async function currentProfile(req: Request): Promise<Profile | null> {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const db = supabaseServer();
    const { data, error } = await db.auth.getUser(auth.slice(7));
    if (!error && data.user) {
      return getOrCreateByAuthUser(data.user.id, data.user.email);
    }
  }
  const address = await walletSessionAddress();
  if (address) return getOrCreateByWallet(address);
  return null;
}

export async function requireProfile(req: Request): Promise<Profile> {
  const profile = await currentProfile(req);
  if (!profile) throw new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401 });
  return profile;
}
