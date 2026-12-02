import { createPublicClient, http, type Chain } from 'viem';
import { base, baseSepolia, mainnet } from 'viem/chains';

/** Server-side NFT verification + discovery.
 *  Attach is keyless: ownerOf + tokenURI reads over public RPCs prove the
 *  wallet holds the NFT. Full-wallet discovery uses Alchemy's NFT API when
 *  ALCHEMY_API_KEY is configured (same provider QACTS uses); without a key
 *  the UI falls back to manual attach and says so. */

const RPCS: Record<number, string> = {
  [base.id]: 'https://mainnet.base.org',
  [baseSepolia.id]: 'https://sepolia.base.org',
  [mainnet.id]: 'https://eth.llamarpc.com',
};

const CHAINS: Record<number, Chain> = {
  [base.id]: base,
  [baseSepolia.id]: baseSepolia,
  [mainnet.id]: mainnet,
};

const ERC721_ABI = [
  { type: 'function', name: 'ownerOf', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'tokenURI', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'string' }] },
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'string' }] },
] as const;

export interface VerifiedNft {
  owner: string;
  name: string;
  imageUrl: string | null;
  metadataUrl: string | null;
}

function ipfsToHttp(url: string): string {
  return url.startsWith('ipfs://') ? `https://ipfs.io/ipfs/${url.slice(7)}` : url;
}

export async function verifyNftOwnership(
  chainId: number,
  contractAddress: string,
  tokenId: string,
  expectedOwner: string,
): Promise<VerifiedNft> {
  const chain = CHAINS[chainId];
  if (!chain) throw new Error('Unsupported chain for NFT attach');
  if (!/^0x[0-9a-fA-F]{40}$/.test(contractAddress)) throw new Error('Contract address looks invalid');
  let tokenIdBig: bigint;
  try {
    tokenIdBig = BigInt(tokenId);
  } catch {
    throw new Error('Token ID must be a number');
  }
  const client = createPublicClient({ chain, transport: http(RPCS[chainId], { timeout: 10_000 }) });
  let owner: string;
  try {
    owner = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: ERC721_ABI,
      functionName: 'ownerOf',
      args: [tokenIdBig],
    });
  } catch {
    throw new Error('Could not read that NFT on-chain — check the contract address, token ID, and chain');
  }
  if (owner.toLowerCase() !== expectedOwner.toLowerCase()) {
    throw new Error('That wallet does not hold this NFT (ownerOf points elsewhere)');
  }
  let name = '';
  let imageUrl: string | null = null;
  let metadataUrl: string | null = null;
  try {
    const uri = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: ERC721_ABI,
      functionName: 'tokenURI',
      args: [tokenIdBig],
    });
    metadataUrl = ipfsToHttp(uri);
    const res = await fetch(metadataUrl, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const meta = await res.json().catch(() => null);
      if (meta) {
        name = typeof meta.name === 'string' ? meta.name : '';
        const img = typeof meta.image === 'string' ? meta.image : typeof meta.image_url === 'string' ? meta.image_url : '';
        imageUrl = img ? ipfsToHttp(img) : null;
      }
    }
  } catch {
    // Metadata is best-effort; ownership is the proof that matters.
  }
  if (!name) {
    try {
      const collection = await client.readContract({
        address: contractAddress as `0x${string}`,
        abi: ERC721_ABI,
        functionName: 'name',
      });
      name = `${collection} #${tokenId}`;
    } catch {
      name = `NFT #${tokenId}`;
    }
  }
  return { owner: owner.toLowerCase(), name, imageUrl, metadataUrl };
}

export interface DiscoveredNft {
  contractAddress: string;
  tokenId: string;
  name: string;
  imageUrl: string | null;
  chainId: number;
}

export function discoveryConfigured(): boolean {
  return Boolean(process.env.ALCHEMY_API_KEY);
}

export async function discoverWalletNfts(address: string, chainId: number): Promise<DiscoveredNft[]> {
  const key = process.env.ALCHEMY_API_KEY;
  if (!key) throw new Error('ALCHEMY_API_KEY is not configured');
  const network = chainId === baseSepolia.id ? 'base-sepolia' : chainId === mainnet.id ? 'eth-mainnet' : 'base-mainnet';
  const url = `https://${network}.g.alchemy.com/nft/v3/${key}/getNFTsForOwner?owner=${address}&pageSize=50&withMetadata=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`Alchemy NFT lookup failed (${res.status})`);
  const data = await res.json();
  const owned = Array.isArray(data.ownedNfts) ? data.ownedNfts : [];
  return owned
    .filter((n: { tokenType?: string }) => !n.tokenType || n.tokenType === 'ERC721')
    .map((n: Record<string, unknown>) => {
      const contract = (n.contract as { address?: string })?.address ?? '';
      const image = (n.image as { cachedUrl?: string; originalUrl?: string }) ?? {};
      return {
        contractAddress: contract,
        tokenId: String(n.tokenId ?? ''),
        name: String(n.name ?? (n.contract as { name?: string })?.name ?? 'NFT'),
        imageUrl: image.cachedUrl ?? image.originalUrl ?? null,
        chainId,
      };
    })
    .filter((n: DiscoveredNft) => n.contractAddress && n.tokenId);
}
