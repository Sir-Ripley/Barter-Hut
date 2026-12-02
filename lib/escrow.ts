/** BarterEscrow wiring. The contract source lives in contracts/BarterEscrow.sol.
 *  Until NEXT_PUBLIC_ESCROW_ADDRESS is set (contract deployed on Base),
 *  fee trades settle as direct USDC transfers recorded against the trade —
 *  the Hut says so plainly in the UI rather than pretending escrow exists. */

export const ESCROW_ADDRESS = (process.env.NEXT_PUBLIC_ESCROW_ADDRESS || '') as `0x${string}` | '';

export const escrowConfigured = (): boolean => /^0x[0-9a-fA-F]{40}$/.test(ESCROW_ADDRESS);

export const ERC20_ABI = [
  {
    type: 'function', name: 'approve', stateMutability: 'nonpayable',
    inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function', name: 'transfer', stateMutability: 'nonpayable',
    inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function', name: 'balanceOf', stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

export const ESCROW_ABI = [
  {
    type: 'function', name: 'createEscrow', stateMutability: 'nonpayable',
    inputs: [
      { name: 'tradeRef', type: 'bytes32' },
      { name: 'seller', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: 'escrowId', type: 'uint256' }],
  },
  {
    type: 'function', name: 'release', stateMutability: 'nonpayable',
    inputs: [{ name: 'escrowId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function', name: 'refund', stateMutability: 'nonpayable',
    inputs: [{ name: 'escrowId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function', name: 'freeze', stateMutability: 'nonpayable',
    inputs: [{ name: 'escrowId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function', name: 'depositNFT', stateMutability: 'nonpayable',
    inputs: [
      { name: 'tradeRef', type: 'bytes32' },
      { name: 'nft', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
    ],
    outputs: [{ name: 'nftEscrowId', type: 'uint256' }],
  },
  {
    type: 'function', name: 'releaseNFT', stateMutability: 'nonpayable',
    inputs: [
      { name: 'nftEscrowId', type: 'uint256' },
      { name: 'to', type: 'address' },
    ],
    outputs: [],
  },
  {
    type: 'function', name: 'returnNFT', stateMutability: 'nonpayable',
    inputs: [{ name: 'nftEscrowId', type: 'uint256' }],
    outputs: [],
  },
] as const;

export const ERC721_ABI = [
  {
    type: 'function', name: 'approve', stateMutability: 'nonpayable',
    inputs: [{ name: 'to', type: 'address' }, { name: 'tokenId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function', name: 'ownerOf', stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

/** USDC has 6 decimals. */
export function usdToUsdcUnits(usd: number): bigint {
  return BigInt(Math.round(usd * 1_000_000));
}
