-- Barter-Hut migration 004: Basename identity (verified *.base.eth names).

alter table public.barter_profiles add column if not exists basename text;
alter table public.barter_profiles add column if not exists basename_verified boolean not null default false;

create unique index if not exists barter_profiles_basename_unique
  on public.barter_profiles (lower(basename))
  where basename is not null;
