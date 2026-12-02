/** Base app identity.
 *  Rodney: drop your Base app ID and Basename in here (or set the env
 *  vars) from your Base / mybase.org account. Until then the Hut runs
 *  as a standard Base dapp — Smart Wallet sign-in works either way. */

export const BASE_APP_ID = process.env.NEXT_PUBLIC_BASE_APP_ID || '';
export const BASENAME = process.env.NEXT_PUBLIC_BASENAME || '';

export const baseAppConfigured = (): boolean => BASE_APP_ID.length > 0;
