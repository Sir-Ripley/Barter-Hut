import { requireProfile } from '@/lib/auth';
import { discoveryConfigured, discoverWalletNfts } from '@/lib/nft';
import { json, fail } from '@/lib/api';

export async function GET(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  if (!discoveryConfigured()) {
    return json({ configured: false, nfts: [], note: 'Wallet-wide NFT discovery needs ALCHEMY_API_KEY on the server. Manual attach by contract + token ID works without it.' });
  }
  if (!profile.wallet_address) return fail('Link a wallet first');
  const chainId = Number(new URL(req.url).searchParams.get('chainId')) || 8453;
  try {
    const nfts = await discoverWalletNfts(profile.wallet_address, chainId);
    return json({ configured: true, nfts });
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Discovery failed', 502);
  }
}
