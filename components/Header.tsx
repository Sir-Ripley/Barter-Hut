'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import ConnectWallet from './ConnectWallet';
import { apiJson } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export default function Header() {
  const [profile, setProfile] = useState<Profile | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { profile: me } = await apiJson<{ profile: Profile | null }>('/api/auth/me');
      setProfile(me);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    refresh();
    const { data } = supabaseBrowser().auth.onAuthStateChange(() => refresh());
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  return (
    <header className="site-header">
      <Link href="/" className="brand">
        <span className="brand-mark">🍄</span>
        <span>
          The Digital Barter-Hut
          <small>a free swapping service</small>
        </span>
      </Link>
      <nav className="site-nav">
        <Link href="/explore">Explore swaps</Link>
        <Link href="/traders">Traders</Link>
        <Link href="/studio">AI studio</Link>
        <Link href="/about">How it works</Link>
        {profile ? (
          <>
            <Link href="/dashboard">My Hut</Link>
            <Link href={`/profile/${profile.handle}`}>@{profile.handle}</Link>
          </>
        ) : (
          <Link href="/signin">Sign in</Link>
        )}
        <Link href="/listing/new" className="btn btn-teal btn-small">Post a swap</Link>
        <ConnectWallet profile={profile} onProfileChange={refresh} />
      </nav>
    </header>
  );
}
