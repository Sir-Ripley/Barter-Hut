import { createPublicClient, http } from 'viem';
import { mainnet } from 'viem/chains';

/** Basename (*.base.eth) verification.
 *  Forward resolution through the ENS Universal Resolver (CCIP-read to
 *  Base) is the proof: a Basename belongs to a Hut profile only when it
 *  resolves to that profile's linked wallet. Reverse auto-discovery is
 *  unreliable across resolvers, so the trader enters their name once
 *  and the Hut verifies it — verified live against crazyfox.base.eth. */

const MAINNET_RPCS = [
  'https://ethereum-rpc.publicnode.com',
  'https://1rpc.io/eth',
  'https://rpc.ankr.com/eth',
];

export function normalizeBasename(input: string): string | null {
  const clean = input.trim().toLowerCase().replace(/^@/, '');
  const name = clean.endsWith('.base.eth') ? clean : clean.endsWith('.eth') ? null : `${clean}.base.eth`;
  if (!name) return null;
  if (!/^[a-z0-9-]+\.base\.eth$/.test(name)) return null;
  return name;
}

export async function resolveBasenameAddress(name: string): Promise<string | null> {
  for (const rpc of MAINNET_RPCS) {
    try {
      const client = createPublicClient({ chain: mainnet, transport: http(rpc, { timeout: 8000 }) });
      const address = await client.getEnsAddress({ name });
      if (address) return address.toLowerCase();
    } catch {
      // Try the next RPC.
    }
  }
  return null;
}

export async function verifyBasename(name: string, walletAddress: string): Promise<boolean> {
  const resolved = await resolveBasenameAddress(name);
  return Boolean(resolved) && resolved === walletAddress.toLowerCase();
}

const BASE_COIN_TYPE = BigInt(2147492101); // ENS coin type for Base (0x80000000 | 8453)
const UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144Eeek' as const;
const UR_REVERSE_ABI = [
  {
    type: 'function', name: 'reverse', stateMutability: 'view',
    inputs: [{ name: 'reverseName', type: 'bytes' }, { name: 'coinType', type: 'uint256' }],
    outputs: [
      { name: 'name', type: 'string' },
      { name: 'resolvedAddress', type: 'address' },
      { name: 'reverseResolver', type: 'address' },
      { name: 'resolver', type: 'address' },
    ],
  },
] as const;

function dnsEncode(name: string): `0x${string}` {
  const bytes: number[] = [];
  for (const label of name.split('.')) {
    bytes.push(label.length);
    for (const ch of label) bytes.push(ch.charCodeAt(0));
  }
  bytes.push(0);
  return `0x${bytes.map((b) => b.toString(16).padStart(2, '0')).join('')}` as `0x${string}`;
}

/**
 * Best-effort reverse discovery: ask the ENS Universal Resolver for the
 * name attached to this address on Base, then forward-verify it before
 * trusting it. Returns null when the wallet has no discoverable
 * Basename — the trader can still claim one manually in Settings.
 */
export async function discoverBasename(address: string): Promise<string | null> {
  const reverseName = dnsEncode(`${address.slice(2).toLowerCase()}.addr.reverse`);
  for (const rpc of MAINNET_RPCS) {
    try {
      const client = createPublicClient({ chain: mainnet, transport: http(rpc, { timeout: 8000 }) });
      let name: string | null = null;
      try {
        const result = await client.readContract({
          address: UNIVERSAL_RESOLVER,
          abi: UR_REVERSE_ABI,
          functionName: 'reverse',
          args: [reverseName, BASE_COIN_TYPE],
        });
        name = result[0] || null;
      } catch {
        name = await client.getEnsName({ address: address as `0x${string}` }).catch(() => null);
      }
      if (!name) continue;
      const normalized = normalizeBasename(name);
      if (!normalized) continue;
      if (await verifyBasename(normalized, address)) return normalized;
    } catch {
      // Try the next RPC.
    }
  }
  return null;
}
