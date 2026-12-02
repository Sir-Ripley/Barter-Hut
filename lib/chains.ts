import { base, baseSepolia, mainnet, type Chain } from 'viem/chains';

/** Barter-Hut lives on Base (Coinbase Smart Wallets, cheap USDC).
 *  Base Sepolia is the rehearsal stage; Ethereum mainnet stays available
 *  for wallet holders who live there. */
export const SUPPORTED_CHAINS: [Chain, ...Chain[]] = [base, baseSepolia, mainnet];

/** USDC (6 decimals) per chain. */
export const USDC: Record<number, `0x${string}`> = {
  [base.id]: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  [baseSepolia.id]: '0x036CbD53842c5426634e7929541eC2318f9DcF7e',
  [mainnet.id]: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
};

export const PAYMENT_CHAIN = base;

export function explorerTxUrl(chainId: number, hash: string): string {
  const chain = SUPPORTED_CHAINS.find((c) => c.id === chainId) ?? base;
  const explorer = chain.blockExplorers?.default.url ?? 'https://basescan.org';
  return `${explorer}/tx/${hash}`;
}
