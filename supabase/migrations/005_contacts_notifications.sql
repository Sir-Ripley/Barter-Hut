-- Barter-Hut migration 005: wallet-first identity contacts + notifications.
-- Email/phone are optional verified contact channels for notifications;
-- the wallet signature remains the only Hut sign-in.

alter table public.barter_profiles add column if not exists contact_email text;
alter table public.barter_profiles add column if not exists contact_email_verified boolean not null default false;
alter table public.barter_profiles add column if not exists contact_phone text;
alter table public.barter_profiles add column if not exists contact_phone_verified boolean not null default false;
alter table public.barter_profiles add column if not exists notify_email boolean not null default true;
alter table public.barter_profiles add column if not exists notify_sms boolean not null default false;
alter table public.barter_profiles add column if not exists notify_proposals boolean not null default true;
alter table public.barter_profiles add column if not exists notify_messages boolean not null default true;
alter table public.barter_profiles add column if not exists notify_trade_updates boolean not null default true;

create table if not exists public.barter_contact_verifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.barter_profiles(id) on delete cascade,
  channel text not null check (channel in ('email','phone')),
  target text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.barter_notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.barter_profiles(id) on delete cascade,
  kind text not null,
  channel text not null check (channel in ('email','sms')),
  target text not null,
  subject text not null default '',
  body text not null,
  status text not null default 'queued',
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.barter_contact_verifications enable row level security;
alter table public.barter_notifications enable row level security;
