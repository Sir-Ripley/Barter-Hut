# Barter-Hut operator setup

Everything below is a one-time switch. The site runs without most of them;
each one lights up a named feature.

## 1. Supabase (required)

- Apply `supabase/migrations/001_barter_hut.sql` (tables, RLS, image bucket,
  example listings).
- Vercel env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, plus a fresh `SESSION_SECRET`.
- Auth → URL Configuration: add `https://barter-hut.quantumaffinitygravity.com/**`
  and the Vercel fallback URL to the redirect allow list (additive — do not
  change the shared project's Site URL).

## 2. Google sign-in

1. Google Cloud Console → APIs & Services → Credentials → OAuth client ID
   (Web). Authorized redirect URI:
   `https://<project-ref>.supabase.co/auth/v1/callback`
2. Supabase → Authentication → Providers → Google: enable, paste the client
   ID and secret.
3. Done — the "Continue with Google" button starts working. Email magic
   links and wallet sign-in work without this step.

## 3. Gemini AI studio

Set `GEMINI_API_KEY` in Vercel (from Google AI Studio). Optionally set
`GEMINI_MODEL` (default `gemini-2.5-flash`). This lights the AI studio and
Gemini-enhanced Catalyst explanations. Without it, the studio says so
plainly and rule-based matching still runs.

## 4. Escrow contract

Deploy `contracts/BarterEscrow.sol` (see `contracts/README.md` — Base Sepolia
first), then set `NEXT_PUBLIC_ESCROW_ADDRESS` in Vercel and redeploy. The
payment panel switches from direct USDC transfers to held-in-escrow
automatically.

## 5. Base app identity (mybase.org)

Set `NEXT_PUBLIC_BASE_APP_ID` and `NEXT_PUBLIC_BASENAME` from your Base
account. The footer and metadata pick them up; Smart Wallet sign-in works
either way.

## 6. WalletConnect (optional)

Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (free at cloud.reown.com) to add
mobile QR wallet connection alongside Smart Wallet and injected wallets.

## 7. Featured swaps

Traders request featuring from their dashboard. Approve with:

```bash
curl -X PATCH https://barter-hut.quantumaffinitygravity.com/api/featured \
  -H "x-admin-secret: $ADMIN_SECRET" -H "Content-Type: application/json" \
  -d '{"id":"<request-id>","approve":true}'
```

`ADMIN_SECRET` is a Vercel env var. Paid featuring can replace the manual
approval later without changing the trader-facing flow.

## Hut fee wallet (set 2026-12-01)

`NEXT_PUBLIC_PLATFORM_FEE_ADDRESS` = `0x7cAc6e244149e87A8C8a8356C4478983EcE55EAa`
(crazyfox.base.eth). The 1% fee on settled crypto trades and the $0.01 NFT
attach fee land here. Use the same address as `feeRecipientAddress` when
deploying BarterEscrow.
