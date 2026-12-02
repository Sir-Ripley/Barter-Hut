-- Barter-Hut migration 006: social graph + storage hardening.

create table if not exists public.barter_follows (
  follower_id uuid not null references public.barter_profiles(id) on delete cascade,
  following_id uuid not null references public.barter_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

alter table public.barter_follows enable row level security;

-- Bucket-level guardrails to match the upload route (5 MB, images only).
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
where id = 'barter-images';
