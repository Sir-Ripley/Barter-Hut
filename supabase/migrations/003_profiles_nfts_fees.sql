-- Barter-Hut migration 003: richer profiles, portfolio ("things I can make"),
-- NFT assets (wallet-verified + escrow-held), and 1% platform fee accounting.

alter table public.barter_profiles add column if not exists headline text not null default '';
alter table public.barter_profiles add column if not exists cover_url text;

create table if not exists public.barter_portfolio_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.barter_profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'Other',
  image_url text,
  trade_mode text not null default 'either' check (trade_mode in ('barter', 'fee', 'either')),
  fee_usd numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_nft_assets (
  id uuid primary key default gen_random_uuid(),
  owner_profile uuid not null references public.barter_profiles(id) on delete cascade,
  wallet_address text not null,
  chain_id int not null default 8453,
  contract_address text not null,
  token_id text not null,
  name text not null default '',
  image_url text,
  metadata_url text,
  status text not null default 'wallet_verified'
    check (status in ('wallet_verified', 'escrow_pending', 'escrowed', 'released', 'returned')),
  listing_id uuid references public.barter_listings(id) on delete set null,
  escrow_ref text,
  attach_fee_tx_hash text,
  attach_fee_paid boolean not null default false,
  created_at timestamptz not null default now(),
  unique (chain_id, contract_address, token_id)
);

alter table public.barter_listings add column if not exists nft_asset_id uuid references public.barter_nft_assets(id) on delete set null;

alter table public.barter_payments add column if not exists platform_fee_usd numeric not null default 0;
alter table public.barter_payments add column if not exists fee_tx_hash text;
alter table public.barter_payments add column if not exists fee_status text not null default 'due'
  check (fee_status in ('due', 'paid', 'waived'));

alter table public.barter_portfolio_items enable row level security;
alter table public.barter_nft_assets enable row level security;

drop policy if exists barter_portfolio_public_read on public.barter_portfolio_items;
create policy barter_portfolio_public_read on public.barter_portfolio_items for select using (true);

drop policy if exists barter_nft_public_read on public.barter_nft_assets;
create policy barter_nft_public_read on public.barter_nft_assets for select using (true);
