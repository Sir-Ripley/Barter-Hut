'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase';
import { apiJson } from '@/lib/client';
import type { Profile } from '@/lib/types';

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [me, setMe] = useState<Profile | null>(null);

  useEffect(() => {
    apiJson<{ profile: Profile | null }>('/api/auth/me').then(({ profile }) => setMe(profile)).catch(() => setMe(null));
  }, []);

  async function google() {
    setBusy(true);
    setError('');
    const { error: err } = await supabaseBrowser().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (err) {
      setError('Google sign-in is not switched on for this Hut yet — use an email link or your wallet for now.');
      setBusy(false);
    }
  }

  async function emailLink() {
    setBusy(true);
    setError('');
    const { error: err } = await supabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    setBusy(false);
    if (err) setError(err.message);
    else setSent(true);
  }

  async function signOut() {
    await supabaseBrowser().auth.signOut().catch(() => {});
    await fetch('/api/auth/wallet', { method: 'DELETE' }).catch(() => {});
    setMe(null);
    router.refresh();
  }

  if (me) {
    return (
      <div className="panel narrow">
        <h1>Welcome back, {me.display_name}</h1>
        <p>You are signed in as @{me.handle}.</p>
        <div className="button-row">
          <button className="btn btn-gold" onClick={() => router.push('/dashboard')}>Open my Hut</button>
          <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel narrow">
      <h1>Sign in to the Hut</h1>
      <p>Three doors, same fire. Pick whichever you already carry.</p>
      <div className="button-row">
        <button className="btn btn-gold" onClick={google} disabled={busy}>Continue with Google</button>
      </div>
      <label className="field" style={{ marginTop: '1.2rem' }}>
        <span>Email magic link</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      {sent ? (
        <p className="form-ok">Check your inbox — the sign-in link is on its way. 🌿</p>
      ) : (
        <button className="btn btn-teal" onClick={emailLink} disabled={busy || !email.includes('@')}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </button>
      )}
      {error && <p className="form-error">{error}</p>}
      <hr style={{ borderColor: 'var(--line)', margin: '1.4rem 0' }} />
      <h3>Wallet sign-in</h3>
      <p>
        Use <strong>Connect wallet</strong> at the top right. New to crypto? Coinbase Smart Wallet creates a
        passkey wallet in seconds — no seed phrase. Then sign the free message to make the wallet your
        Hut sign-in, or link it to a Google/email account for USDC fee payments.
      </p>
    </div>
  );
}
