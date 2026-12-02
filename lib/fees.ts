/** Hut fee policy — one rule, everywhere:
 *  - 1% platform fee on settled crypto fee trades (seller keeps 99%).
 *  - One penny ($0.01) to attach an NFT to the Hut.
 *  Barter-only swaps stay free. The escrow contract enforces the split
 *  on release; direct payments split at send time when a fee recipient
 *  is configured, and the fee is recorded either way. */

export const FEE_BPS = 100; // 1%
export const ATTACH_FEE_USD = 0.01;

export const PLATFORM_FEE_ADDRESS = (process.env.NEXT_PUBLIC_PLATFORM_FEE_ADDRESS || '') as `0x${string}` | '';

export const feeRecipientConfigured = (): boolean => /^0x[0-9a-fA-F]{40}$/.test(PLATFORM_FEE_ADDRESS);

export function splitFee(amountUsd: number): { sellerUsd: number; feeUsd: number } {
  const feeUsd = Math.round(amountUsd * (FEE_BPS / 10000) * 1_000_000) / 1_000_000;
  return { sellerUsd: Math.round((amountUsd - feeUsd) * 1_000_000) / 1_000_000, feeUsd };
}
