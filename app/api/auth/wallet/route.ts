import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { issueNonce, verifyNonce, setWalletSession, clearWalletSession, signInMessage } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase';
import { discoverBasename } from '@/lib/basename';
import { json, fail, readJson, str } from '@/lib/api';

export async function GET() {
  const nonce = await issueNonce();
  return json({ nonce });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  const address = str(body.address, 60);
  // Smart Wallet (passkey) signatures are ERC-6492 wrapped and far
  // longer than a 132-char EOA signature — never truncate them.
  const signature = str(body.signature, 8000);
  const nonce = str(body.nonce, 80);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address) || !signature || !nonce) return fail('address, signature and nonce are required');
  if (!(await verifyNonce(nonce))) return fail('Nonce expired — try signing in again', 401);
  // Verify through a Base public client so EOA signatures AND Smart
  // Wallet signatures (EIP-1271 deployed / ERC-6492 undeployed) both
  // pass. The bare viem verifyMessage only recovers EOA signers, which
  // rejected every passkey sign-in.
  const client = createPublicClient({
    chain: base,
    transport: http('https://mainnet.base.org', { timeout: 8000 }),
  });
  const valid = await client
    .verifyMessage({
      address: address as `0x${string}`,
      message: signInMessage(address, nonce),
      signature: signature as `0x${string}`,
    })
    .catch(() => false);
  if (!valid) return fail('Signature did not verify', 401);
  await setWalletSession(address);
  // Pool the trader's Basename automatically when the wallet has one:
  // reverse-discover + forward-verify, once per sign-in, best-effort.
  try {
    const db = supabaseServer();
    const { data: profile } = await db.from('barter_profiles').select('id,basename_verified').eq('wallet_address', address.toLowerCase()).maybeSingle();
    if (profile && !profile.basename_verified) {
      const discovered = await discoverBasename(address);
      if (discovered) {
        await db.from('barter_profiles').update({ basename: discovered, basename_verified: true }).eq('id', profile.id);
      }
    }
  } catch {
    /* discovery is a convenience; manual claim in Settings always works */
  }
  return json({ ok: true, address: address.toLowerCase() });
}

export async function DELETE() {
  await clearWalletSession();
  return json({ ok: true });
}
