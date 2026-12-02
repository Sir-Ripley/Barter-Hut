'use client';

import { useEffect, useState } from 'react';
import { useAccount, useConnect, useDisconnect, useSignMessage } from 'wagmi';
import { apiJson, shortAddress } from '@/lib/client';
import { signInMessage } from '@/lib/session-message';
import type { Profile } from '@/lib/types';

/** Wallet connection + sign-in, QACTS-style:
 *  connect (Smart Wallet passkey, Coinbase, injected, WalletConnect),
 *  then sign a free message to prove the wallet — that signature is
 *  the sign-in, or links the wallet to a Google/email profile. */
export default function ConnectWallet({ profile, onProfileChange }: { profile: Profile | null; onProfileChange: () => void }) {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { signMessageAsync } = useSignMessage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const walletLinked = Boolean(profile?.wallet_address && address && profile.wallet_address.toLowerCase() === address.toLowerCase());

  async function signInWithWallet() {
    if (!address) return;
    setBusy(true);
    setError('');
    try {
      const { nonce } = await apiJson<{ nonce: string }>('/api/auth/wallet');
      const signature = await signMessageAsync({ message: signInMessage(address, nonce) });
      if (profile && !profile.wallet_address) {
        await apiJson('/api/profile', { method: 'POST', body: JSON.stringify({ address, signature, nonce }) });
      } else {
        await apiJson('/api/auth/wallet', { method: 'POST', body: JSON.stringify({ address, signature, nonce }) });
      }
      onProfileChange();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setError('');
  }, [open]);

  if (!isConnected) {
    return (
      <div className="wallet-menu">
        <button className="btn btn-gold" onClick={() => setOpen((v) => !v)} disabled={isPending}>
          {isPending ? 'Connecting…' : 'Connect wallet'}
        </button>
        {open && (
          <div className="wallet-dropdown">
            <p className="wallet-note">New here? Coinbase Smart Wallet signs you in with a passkey — no seed phrase, no extension.</p>
            {connectors.map((connector) => (
              <button
                key={connector.uid}
                className="wallet-option"
                onClick={() => {
                  connect({ connector });
                  setOpen(false);
                }}
              >
                {connector.name}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="wallet-menu">
      <button className="btn btn-ghost" onClick={() => setOpen((v) => !v)}>
        {shortAddress(address)}
      </button>
      {open && (
        <div className="wallet-dropdown">
          {walletLinked ? (
            <p className="wallet-note">Wallet linked to your Hut page. It can receive USDC fee payments.</p>
          ) : (
            <>
              <p className="wallet-note">
                {profile
                  ? 'Link this wallet to your Hut page so fee trades can pay you in USDC.'
                  : 'Sign a free message to make this wallet your Hut sign-in.'}
              </p>
              <button className="wallet-option" onClick={signInWithWallet} disabled={busy}>
                {busy ? 'Waiting for signature…' : profile ? 'Link wallet (sign)' : 'Sign in with wallet'}
              </button>
            </>
          )}
          {error && <p className="form-error">{error}</p>}
          <button
            className="wallet-option"
            onClick={async () => {
              disconnect();
              await fetch('/api/auth/wallet', { method: 'DELETE' }).catch(() => {});
              onProfileChange();
              setOpen(false);
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
