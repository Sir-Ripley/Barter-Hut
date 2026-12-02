-- Barter-Hut migration 001: marketplace schema on the shared R&R Supabase project.
-- All tables are barter_-prefixed. RLS is on everywhere; public reads only
-- where the marketplace is public, all writes go through the API with the
-- service role after explicit ownership checks.

create extension if not exists pgcrypto;

create table if not exists public.barter_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  wallet_address text unique,
  handle text unique not null,
  display_name text not null default 'Trader',
  bio text not null default '',
  avatar_url text,
  location text not null default '',
  skills text[] not null default '{}',
  wants text[] not null default '{}',
  reputation numeric not null default 0,
  trades_completed int not null default 0,
  ai_creations_used int not null default 0,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.barter_profiles(id) on delete cascade,
  kind text not null check (kind in ('offer', 'need')),
  title text not null,
  description text not null,
  category text not null default 'Other',
  tags text[] not null default '{}',
  image_url text,
  trade_mode text not null default 'either' check (trade_mode in ('barter', 'fee', 'either')),
  fee_usd numeric,
  location text not null default '',
  remote boolean not null default true,
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  featured boolean not null default false,
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.barter_proposals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.barter_listings(id) on delete cascade,
  from_profile uuid not null references public.barter_profiles(id) on delete cascade,
  to_profile uuid not null references public.barter_profiles(id) on delete cascade,
  give_kind text not null check (give_kind in ('listing', 'service', 'fee')),
  give_listing_id uuid references public.barter_listings(id) on delete set null,
  give_description text not null default '',
  fee_usd numeric,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'countered', 'withdrawn')),
  created_at timestamptz not null default now()
);

create table if not exists public.barter_trades (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.barter_proposals(id) on delete cascade,
  listing_id uuid not null references public.barter_listings(id) on delete cascade,
  party_a uuid not null references public.barter_profiles(id) on delete cascade,
  party_b uuid not null references public.barter_profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'a_confirmed', 'b_confirmed', 'completed', 'cancelled', 'disputed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.barter_messages (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.barter_trades(id) on delete cascade,
  sender_id uuid not null references public.barter_profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_reviews (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.barter_trades(id) on delete cascade,
  reviewer_id uuid not null references public.barter_profiles(id) on delete cascade,
  reviewee_id uuid not null references public.barter_profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default now(),
  unique (trade_id, reviewer_id)
);

create table if not exists public.barter_payments (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid references public.barter_trades(id) on delete set null,
  payer_id uuid not null references public.barter_profiles(id) on delete cascade,
  payee_id uuid not null references public.barter_profiles(id) on delete cascade,
  amount_usd numeric not null,
  method text not null check (method in ('usdc_direct', 'usdc_escrow')),
  tx_hash text,
  escrow_id text,
  status text not null default 'intent' check (status in ('intent', 'sent', 'confirmed', 'released', 'refunded')),
  created_at timestamptz not null default now()
);

create table if not exists public.barter_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.barter_profiles(id) on delete set null,
  listing_id uuid references public.barter_listings(id) on delete set null,
  profile_id uuid references public.barter_profiles(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_ai_creations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.barter_profiles(id) on delete cascade,
  mode text not null,
  prompt text not null,
  output text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_featured_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.barter_profiles(id) on delete cascade,
  listing_id uuid not null references public.barter_listings(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.barter_profiles enable row level security;
alter table public.barter_listings enable row level security;
alter table public.barter_proposals enable row level security;
alter table public.barter_trades enable row level security;
alter table public.barter_messages enable row level security;
alter table public.barter_reviews enable row level security;
alter table public.barter_payments enable row level security;
alter table public.barter_reports enable row level security;
alter table public.barter_ai_creations enable row level security;
alter table public.barter_featured_requests enable row level security;

-- Public reads for the public marketplace; everything else is service-role only.
drop policy if exists barter_profiles_public_read on public.barter_profiles;
create policy barter_profiles_public_read on public.barter_profiles for select using (true);

drop policy if exists barter_listings_public_read on public.barter_listings;
create policy barter_listings_public_read on public.barter_listings for select using (status = 'active');

drop policy if exists barter_reviews_public_read on public.barter_reviews;
create policy barter_reviews_public_read on public.barter_reviews for select using (true);

-- Image storage (public read; uploads happen through the API with the service role).
insert into storage.buckets (id, name, public)
values ('barter-images', 'barter-images', true)
on conflict (id) do nothing;

-- Example listings so the fire is not empty on day one. Clearly labeled
-- is_example = true; delete them once real traders arrive.
insert into public.barter_profiles (handle, display_name, bio, skills, wants)
values ('hut-examples', 'Hut Examples', 'Example listings that show how the fire works. Real traders: post your own and these retire.', array['examples'], array['real traders'])
on conflict (handle) do nothing;

insert into public.barter_listings (owner_id, kind, title, description, category, tags, trade_mode, is_example)
select id, 'offer', 'Groovy logo for your lucid-dreaming blog', 'Example listing: a cosmic logo concept with two revision rounds. Happy to trade for poetry, music, or a reading.', 'Art & Design', array['logo', 'psychedelic', 'blog'], 'either', true
from public.barter_profiles where handle = 'hut-examples'
on conflict do nothing;

insert into public.barter_listings (owner_id, kind, title, description, category, tags, trade_mode, is_example)
select id, 'need', 'Trippy background music for a poetry reading', 'Example listing: seeking a short ambient loop for a live reading. Can offer far-out poetry written to your theme in return.', 'Music & Audio', array['ambient', 'poetry', 'reading'], 'barter', true
from public.barter_profiles where handle = 'hut-examples'
on conflict do nothing;

insert into public.barter_listings (owner_id, kind, title, description, category, tags, trade_mode, is_example)
select id, 'offer', 'Knitted socks in your colors', 'Example listing: hand-knitted socks, your choice of colors. A reading, a song, or a small fee all welcome.', 'Crafts & Handmade', array['knitting', 'socks', 'handmade'], 'either', true
from public.barter_profiles where handle = 'hut-examples'
on conflict do nothing;

insert into public.barter_listings (owner_id, kind, title, description, category, tags, trade_mode, is_example)
select id, 'offer', 'Tarot reading for a creative block', 'Example listing: a gentle three-card reading focused on unblocking a creative project. Trade for art, music, or code help.', 'Wellness & Readings', array['tarot', 'reading', 'creativity'], 'barter', true
from public.barter_profiles where handle = 'hut-examples'
on conflict do nothing;
