alter table public.sticker_sightings add column country text check(country is null or country ~ '^[A-Z]{2}$'), add column nickname text check(nickname is null or nickname ~ '^[A-Za-z0-9_]{1,24}$');
update public.sticker_sightings set place='Chattanooga, TN',country='US' where sticker_code='HTTPS-00001' and place='Chattanooga ,tn';
grant select(country,nickname,created_at) on public.sticker_sightings to anon,authenticated;
create table sticker_private.registration_limits(bucket text primary key, hits integer not null, expires_at timestamptz not null);
alter table sticker_private.registration_limits enable row level security;
grant select,insert,update,delete on sticker_private.registration_limits to service_role;
create function public.submit_community_sighting(p_bucket text,p_lat numeric,p_lon numeric,p_place text,p_country text,p_code text,p_nickname text) returns text language plpgsql security invoker set search_path='' as $$
declare n integer; hour_key text; day_key text;
begin
 if p_bucket !~ '^[a-f0-9]{64}$' or p_country !~ '^[A-Z]{2}$' or p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 or char_length(btrim(p_place)) not between 1 and 80 then return 'invalid'; end if;
 delete from sticker_private.registration_limits where expires_at<now();
 hour_key:=p_bucket||':'||floor(extract(epoch from now())/3600)::text;
 day_key:='global:'||floor(extract(epoch from now())/86400)::text;
 insert into sticker_private.registration_limits values(hour_key,1,now()+interval '2 hours') on conflict(bucket) do update set hits=sticker_private.registration_limits.hits+1 where sticker_private.registration_limits.hits<5 returning hits into n;
 if not found then return 'limited'; end if;
 insert into sticker_private.registration_limits values(day_key,1,now()+interval '2 days') on conflict(bucket) do update set hits=sticker_private.registration_limits.hits+1 where sticker_private.registration_limits.hits<500 returning hits into n;
 if not found then return 'limited'; end if;
 insert into public.sticker_sightings(lat,lon,place,country,sticker_code,nickname,approved) values(round(p_lat,2),round(p_lon,2),btrim(p_place),p_country,nullif(btrim(p_code),''),nullif(btrim(p_nickname),''),true) on conflict do nothing;
 if not found then return 'duplicate'; end if;
 return 'ok';
end;$$;
revoke all on function public.submit_community_sighting(text,numeric,numeric,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_community_sighting(text,numeric,numeric,text,text,text,text) to service_role;