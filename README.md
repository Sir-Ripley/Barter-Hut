# Barter-Hut
🍄 The Digital Barter-Hut: An AI-Powered Swapping Service. This marketplace's vibe is a "free swapping service." It's all about community, collaboration, and creating value without needing a ton of cash upfront. Trade skills, give advice, whatever your community is, you'll find out here.

## What is built

- **Marketplace**: public Hut pages per trader, offer/need listings with images, categories, tags, search and filters, featured swaps.
- **Trade flow**: proposals (offer a listing, a skill, or a fee) → trade rooms with messages → both sides confirm completion → reviews and reputation.
- **Hut Catalyst**: deterministic matching (complementary kinds, shared tags, craft affinity, trade terms, reputation), with optional Gemini re-ranking and explanations when `GEMINI_API_KEY` is set.
- **AI studio**: Gemini co-creation (poems, lyrics, brand briefs, song concepts, trade pitches, story seeds) that can be posted straight as listings — the "dollar for a trade" door.
- **Web3**: QACTS-style wallet connection (Coinbase Smart Wallet passkeys, Coinbase Wallet, injected wallets, WalletConnect), signature-based wallet sign-in and wallet linking, USDC fee payments on Base, and the `BarterEscrow` contract for held-until-delivered payments.
- **Accounts**: Google sign-in and email magic links via Supabase Auth, plus wallet sign-in. A Google/email account can link a wallet for payments; a wallet account can trade immediately.

## Stack

Next.js (App Router) · Supabase (Postgres + Auth + Storage) · wagmi/viem · Base + Base Sepolia · Vercel

## Run it

```bash
cp .env.example .env.local   # fill in Supabase + SESSION_SECRET at minimum
npm install
npm run dev
```

Apply `supabase/migrations/001_barter_hut.sql` to your Supabase project first.
Full operator steps (Google OAuth, Gemini key, escrow deploy, Base app
identity) live in `docs/SETUP.md`.

## Safety rules baked in

- Traders sign everything in their own wallets; the Hut never sees a private key.
- Fee payments are USDC on Base. Until `BarterEscrow` is deployed and
  `NEXT_PUBLIC_ESCROW_ADDRESS` is set, the UI labels fee settlement as direct
  transfers — no fake escrow.
- AI-crafted listings are tagged `ai-crafted`; the Catalyst labels whether a
  match explanation came from its rules or from Gemini.
