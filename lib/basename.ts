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
