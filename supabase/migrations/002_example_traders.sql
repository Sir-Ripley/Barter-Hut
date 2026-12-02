-- Barter-Hut migration 002: spread example listings across three example
-- traders so Catalyst matching is visible on day one (same-owner listings
-- never match each other, by design).

insert into public.barter_profiles (handle, display_name, bio, skills, wants)
values
  ('example-poet', 'Example Poet', 'Example trader — writes far-out poetry, seeks music.', array['poetry'], array['music']),
  ('example-maker', 'Example Maker', 'Example trader — knits and reads cards.', array['knitting', 'tarot'], array['art'])
on conflict (handle) do nothing;

update public.barter_listings
set owner_id = (select id from public.barter_profiles where handle = 'example-poet')
where title = 'Trippy background music for a poetry reading';

update public.barter_listings
set owner_id = (select id from public.barter_profiles where handle = 'example-maker')
where title in ('Knitted socks in your colors', 'Tarot reading for a creative block');
