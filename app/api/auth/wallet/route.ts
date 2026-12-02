import { verifyMessage } from 'viem';
import { issueNonce, verifyNonce, setWalletSession, clearWalletSession, signInMessage } from '@/lib/session';
import { json, fail, readJson, str } from '@/lib/api';

export async function GET() {
  const nonce = await issueNonce();
  return json({ nonce });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  const address = str(body.address, 60);
  const signature = str(body.signature, 300);
  const nonce = str(body.nonce, 80);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address) || !signature || !nonce) return fail('address, signature and nonce are required');
  if (!(await verifyNonce(nonce))) return fail('Nonce expired — try signing in again', 401);
  const valid = await verifyMessage({
    address: address as `0x${string}`,
    message: signInMessage(address, nonce),
    signature: signature as `0x${string}`,
  }).catch(() => false);
  if (!valid) return fail('Signature did not verify', 401);
  await setWalletSession(address);
  return json({ ok: true, address: address.toLowerCase() });
}

export async function DELETE() {
  await clearWalletSession();
  return json({ ok: true });
}
