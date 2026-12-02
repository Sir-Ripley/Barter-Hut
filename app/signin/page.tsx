'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ConnectWallet from '@/components/ConnectWallet';
import { apiJson } from '@/lib/client';
import type { Profile } from '@/lib/types';

export default function SignInPage() {
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);

  async function refresh() {
    try {
      const { profile } = await apiJson<{ profile: Profile | null }>('/api/auth/me');
      setMe(profile);
    } catch {
      setMe(null);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function signOut() {
    await fetch('/api/auth/wallet', { method: 'DELETE' }).catch(() => {});
    setMe(null);
    router.refresh();
  }

  if (me) {
    return (
      <div className="panel narrow glass">
        <h1>Welcome back, {me.display_name}</h1>
        <p>
          Signed in as @{me.handle}
          {me.basename_verified && me.basename ? <> · ✓ {me.basename}</> : null}
        </p>
        <div className="button-row">
          <button className="btn btn-gold" onClick={() => router.push('/dashboard')}>Open my Hut</button>
          <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel narrow glass">
      <h1>Sign in with your wallet</h1>
      <p>
        The Hut runs on wallet identity — no passwords, no Google. Connect a wallet,
        then sign one free message to prove it is yours. That signature is your sign-in.
      </p>
      <div className="button-row">
        <ConnectWallet profile={me} onProfileChange={refresh} />
      </div>
      <p className="panel-note">
        New to crypto? Coinbase Smart Wallet creates a passkey wallet in seconds — no seed phrase.
        Your Basename (your *.base.eth name) can be verified on your Hut page so traders know
        they have the right person, and you can add a verified email or phone in Settings for
        barter notifications.
      </p>
    </div>
  );
}
