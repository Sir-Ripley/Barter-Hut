import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

/** Wallet sign-in sessions: a short-lived signed JWT in an httpOnly cookie.
 *  The wallet proves ownership by signing a nonce message (SIWE-style);
 *  the cookie then carries the verified address. No passwords, no keys. */

const SESSION_COOKIE = 'barter_wallet_session';
const NONCE_COOKIE = 'barter_wallet_nonce';

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error('SESSION_SECRET is not configured');
  return new TextEncoder().encode(value);
}

export async function issueNonce(): Promise<string> {
  const nonce = crypto.randomUUID();
  const token = await new SignJWT({ purpose: 'nonce', nonce })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret());
  const store = await cookies();
  store.set(NONCE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return nonce;
}

export async function verifyNonce(nonce: string): Promise<boolean> {
  const store = await cookies();
  const token = store.get(NONCE_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.purpose === 'nonce' && payload.nonce === nonce;
  } catch {
    return false;
  }
}

export async function setWalletSession(address: string): Promise<void> {
  const token = await new SignJWT({ purpose: 'session', address: address.toLowerCase() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearWalletSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export { signInMessage } from './session-message';

export async function walletSessionAddress(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.purpose !== 'session' || typeof payload.address !== 'string') return null;
    return payload.address;
  } catch {
    return null;
  }
}
