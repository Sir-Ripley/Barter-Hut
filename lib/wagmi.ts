import { createConfig, fallback, http } from 'wagmi';
import { coinbaseWallet, injected, walletConnect } from 'wagmi/connectors';
import { base, baseSepolia, mainnet } from 'viem/chains';
import { SUPPORTED_CHAINS } from './chains';

/**
 * Wallet connection — the same technique as QACTS (lib/wagmi.ts):
 *  - coinbaseWallet with preference 'all' → passkey Smart Wallets for
 *    newcomers (no seed phrase, no extension) plus the Coinbase Wallet
 *    app/extension for existing holders.
 *  - injected() for MetaMask, Rabby, Phantom, Trust Wallet and other
 *    EIP-1193 / EIP-6963 wallets.
 *  - walletConnect only when a project ID is configured (mobile QR).
 * No mock connectors, ever. The user signs everything in their own wallet;
 * Barter-Hut never sees a private key.
 */
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

function transportFor(chainId: number) {
  const chain = SUPPORTED_CHAINS.find((c) => c.id === chainId)!;
  const urls = [
    ...chain.rpcUrls.default.http,
    ...(chain.rpcUrls.default.webSocket ?? []),
  ];
  return fallback(urls.map((url) => http(url, { timeout: 8000 })));
}

export const config = createConfig({
  chains: [base, baseSepolia, mainnet],
  connectors: [
    coinbaseWallet({ appName: 'The Digital Barter-Hut', preference: 'all' }),
    injected(),
    ...(projectId ? [walletConnect({ projectId })] : []),
  ],
  transports: {
    [base.id]: transportFor(base.id),
    [baseSepolia.id]: transportFor(baseSepolia.id),
    [mainnet.id]: transportFor(mainnet.id),
  },
  ssr: true,
});

declare module 'wagmi' {
  interface Register {
    config: typeof config;
  }
}
