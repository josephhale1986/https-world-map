create table public.sticker_photos (
 id uuid primary key default gen_random_uuid(),
 sighting_id uuid not null references public.sticker_sightings(id) on delete cascade,
 jpeg text not null check (char_length(jpeg) between 16 and 136536 and jpeg ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'),
 created_at timestamptz not null default now(),
 visible boolean not null default true
);
create index sticker_photos_sighting_idx on public.sticker_photos(sighting_id,created_at);
alter table public.sticker_photos enable row level security;
revoke all on public.sticker_photos from public,anon,authenticated;
grant select(id,sighting_id,jpeg,created_at) on public.sticker_photos to anon,authenticated;
create policy "read visible sticker photos" on public.sticker_photos for select to anon,authenticated using (visible and exists(select 1 from public.sticker_sightings s where s.id=sighting_id));
grant select,insert on public.sticker_photos to service_role;
grant select on public.sticker_sightings to service_role;
create function public.submit_sticker_photo(p_bucket text,p_sighting uuid,p_jpeg text) returns text language plpgsql security invoker set search_path='' as $$
declare n int; hour_key text; day_key text;
begin
 if p_bucket is null or p_bucket !~ '^[a-f0-9]{64}$' or p_jpeg is null or char_length(p_jpeg) not between 16 and 136536 then return 'invalid'; end if;
 if not exists(select 1 from public.sticker_sightings where id=p_sighting and approved) then return 'missing'; end if;
 perform pg_catalog.pg_advisory_xact_lock(68109322);
 if (select count(*) from public.sticker_photos)>=500 or (select count(*) from public.sticker_photos where sighting_id=p_sighting)>=5 then return 'full'; end if;
 delete from sticker_private.registration_limits where expires_at<now();
 hour_key:='photo:'||p_bucket||':'||floor(extract(epoch from now())/3600)::text;
 day_key:='photo:global:'||floor(extract(epoch from now())/86400)::text;
 insert into sticker_private.registration_limits values(hour_key,1,now()+interval '2 hours') on conflict(bucket) do update set hits=sticker_private.registration_limits.hits+1 where sticker_private.registration_limits.hits<3 returning hits into n;
 if not found then return 'limited'; end if;
 insert into sticker_private.registration_limits values(day_key,1,now()+interval '2 days') on conflict(bucket) do update set hits=sticker_private.registration_limits.hits+1 where sticker_private.registration_limits.hits<30 returning hits into n;
 if not found then return 'limited'; end if;
 insert into public.sticker_photos(sighting_id,jpeg) values(p_sighting,p_jpeg);
 return 'ok';
end;$$;
revoke all on function public.submit_sticker_photo(text,uuid,text) from public,anon,authenticated;
grant execute on function public.submit_sticker_photo(text,uuid,text) to service_role;