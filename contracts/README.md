# BarterEscrow

Held-until-delivered escrow for The Digital Barter-Hut, with the Hut fee
policy enforced in-contract:

- **USDC fee trades**: buyer deposits; on release the seller receives 99%
  and the Hut fee recipient 1%. Refunds return the full amount.
- **NFT swaps**: owner deposits an ERC-721 (plus a one-penny $0.01 USDC
  attach fee); the NFT releases to the counterparty when the swap
  completes, or returns to the owner.
- Either party can freeze on dispute; the arbiter (Hut keeper) resolves.

## Deploy (Base Sepolia first, then Base mainnet)

1. Open [Remix](https://remix.ethereum.org), create `BarterEscrow.sol` with
   the source in this folder, compile with Solidity 0.8.24+.
2. Deploy with constructor args:
   - `usdcAddress`: Base Sepolia USDC `0x036CbD53842c5426634e7929541eC2318f9DcF7e`
     (mainnet Base USDC: `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
   - `arbiterAddress`: your Hut-keeper wallet (resolves disputes)
   - `feeRecipientAddress`: the wallet that collects the 1% fee + penny
     attach fees (can be the same as the arbiter)
3. Verify the contract on Basescan.
4. Set `NEXT_PUBLIC_ESCROW_ADDRESS` (and `NEXT_PUBLIC_PLATFORM_FEE_ADDRESS`
   to the same fee wallet, for direct-payment splits) in Vercel and
   redeploy. The payment panel and NFT panel switch to escrow
   automatically.

The contract has no upgradeability and no owner withdrawal path — funds
and NFTs can only move to each escrow's parties, plus the 1% fee on
successful USDC settlements.
