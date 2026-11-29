-- Run in a dedicated HTTPS map Supabase project, not the Hail Mary project.
begin;
create table public.sticker_sightings (
 id uuid primary key default gen_random_uuid(),
 lat numeric(5,2) not null check (lat between -90 and 90),
 lon numeric(5,2) not null check (lon between -180 and 180),
 place text not null check (char_length(btrim(place)) between 1 and 80),
 sticker_code text check (sticker_code is null or sticker_code ~ '^[a-zA-Z0-9_-]{1,40}$'),
 created_at timestamptz not null default now(),
 approved boolean not null default false
);
alter table public.sticker_sightings enable row level security;
revoke all on public.sticker_sightings from public, anon, authenticated;
grant select (id,lat,lon,place,sticker_code) on public.sticker_sightings to anon, authenticated;
create policy "read approved only" on public.sticker_sightings for select to anon, authenticated using (approved = true);
-- Direct public inserts are intentionally disabled. Enable ONLY for controlled testing
-- using the commented grant below, or use a CAPTCHA-verified Edge Function for launch.
create policy "queue pending submissions" on public.sticker_sightings for insert to anon, authenticated with check (approved = false);
-- grant insert (lat,lon,place,sticker_code) on public.sticker_sightings to anon, authenticated;
-- Duplicate prevention; same code at same grid point is treated as one placement.
create unique index sticker_code_location_unique on public.sticker_sightings (lower(sticker_code),lat,lon) where sticker_code is not null;
create unique index legacy_sticker_location_unique on public.sticker_sightings (lat,lon,lower(btrim(place))) where sticker_code is null;
commit;
-- Approve manually in the dashboard after checking that it is a permitted public-facing location.
-- update public.sticker_sightings set approved = true where id = '...';
