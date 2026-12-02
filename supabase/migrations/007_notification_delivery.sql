-- Barter-Hut migration 007: notification delivery tracking + retry state.
-- Lets queued email/SMS alerts flush when a provider is connected later,
-- and lets Twilio delivery callbacks reconcile provider message ids.

alter table public.barter_notifications add column if not exists attempts integer not null default 0;
alter table public.barter_notifications add column if not exists provider_message_id text;
alter table public.barter_notifications add column if not exists last_attempt_at timestamptz;
alter table public.barter_notifications add column if not exists next_attempt_at timestamptz;
alter table public.barter_notifications add column if not exists delivered_at timestamptz;

create index if not exists barter_notifications_dispatch_idx
  on public.barter_notifications (status, next_attempt_at, created_at);
create index if not exists barter_notifications_provider_idx
  on public.barter_notifications (provider_message_id);
