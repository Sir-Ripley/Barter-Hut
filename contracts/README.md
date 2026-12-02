# BarterEscrow

Fee escrow for The Digital Barter-Hut. A buyer deposits USDC; the contract
holds it until the buyer confirms the swap arrived (`release`), the seller
refunds, the buyer reclaims after 30 days, or a dispute freezes it for the
arbiter to resolve.

## Deploy (Base Sepolia first, then Base mainnet)

1. Open [Remix](https://remix.ethereum.org), create `BarterEscrow.sol` with
   the source in this folder, compile with Solidity 0.8.24+.
2. Deploy with constructor args:
   - `usdcAddress`: Base Sepolia USDC `0x036CbD53842c5426634e7929541eC2318f9DcF7e`
     (mainnet Base USDC: `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
   - `arbiterAddress`: your Hut-keeper wallet (the one that resolves disputes)
3. Verify the contract on Basescan.
4. Set `NEXT_PUBLIC_ESCROW_ADDRESS` in Vercel to the deployed address and
   redeploy. The payment panel switches from direct transfers to escrow
   automatically.

The contract has no fees, no upgradeability, and no owner withdrawal path —
funds can only move to the buyer or the seller of each escrow.
