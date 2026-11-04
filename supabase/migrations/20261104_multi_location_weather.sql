-- Extend the original weather schema. Run AFTER 20261103_weather_care.sql.
-- Every saved area has its own history. Existing users keep their original garden.
create table if not exists public.weather_locations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  latitude numeric(5,2) not null check (latitude between -90 and 90),
  longitude numeric(5,2) not null check (longitude between -180 and 180),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);
alter table public.weather_locations enable row level security;
drop policy if exists weather_locations_owner on public.weather_locations;
create policy weather_locations_owner on public.weather_locations for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.weather_locations from anon;
grant select, insert, update, delete on public.weather_locations to authenticated;

alter table public.plants
  add column if not exists weather_location_id bigint references public.weather_locations(id) on delete set null;

-- Reject linking a plant to somebody else's weather area, even via direct database requests.
create or replace function public.validate_plant_weather_area()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.weather_location_id is not null and not exists (
    select 1 from public.weather_locations
    where id = new.weather_location_id and user_id = new.user_id
  ) then
    raise exception 'Weather area does not belong to the plant owner';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_plant_weather_area on public.plants;
create trigger validate_plant_weather_area
  before insert or update of weather_location_id, user_id on public.plants
  for each row execute function public.validate_plant_weather_area();

-- Import the previous single-area setting without replacing it until the new deployment is live.
insert into public.weather_locations (user_id, name, latitude, longitude)
select user_id, left(coalesce(nullif(trim(location_label), ''), 'My garden'), 80),
       latitude, longitude
from public.weather_settings
on conflict (user_id, name) do nothing;

update public.plants p
set weather_location_id = l.id
from public.weather_locations l
join public.weather_settings s
  on s.user_id = l.user_id
 and l.name = left(coalesce(nullif(trim(s.location_label), ''), 'My garden'), 80)
where p.user_id = l.user_id
  and p.weather_exposed is true and p.in_soil is true
  and p.weather_location_id is null;

-- Completed days are stored separately from forecasts. Even 0 mm is a daily record.
create table if not exists public.weather_location_daily (
  location_id bigint not null,
  user_id uuid not null,
  weather_date date not null,
  rainfall_mm numeric(8,2) not null,
  max_temp_c numeric(5,2) not null,
  min_temp_c numeric(5,2),
  max_wind_gust_kmh numeric(6,2),
  weather_code integer,
  checked_at timestamptz not null default now(),
  primary key (location_id, weather_date),
  foreign key (location_id, user_id)
    references public.weather_locations(id, user_id) on delete cascade
);
create index if not exists weather_location_daily_owner_date
  on public.weather_location_daily(user_id, weather_date desc);
alter table public.weather_location_daily enable row level security;
drop policy if exists weather_location_daily_owner_read on public.weather_location_daily;
create policy weather_location_daily_owner_read on public.weather_location_daily
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.weather_location_daily from anon, authenticated;
grant select on public.weather_location_daily to authenticated;

-- Preserve past completed-day records from the original single-location system.
insert into public.weather_location_daily
  (location_id, user_id, weather_date, rainfall_mm, max_temp_c,
   max_wind_gust_kmh, weather_code, checked_at)
select l.id, old.user_id, old.weather_date, old.rainfall_mm, old.max_temp_c,
       old.max_wind_gust_kmh, old.weather_code, old.checked_at
from public.weather_daily old
join public.weather_settings s on s.user_id = old.user_id
join public.weather_locations l on l.user_id = old.user_id
 and l.name = left(coalesce(nullif(trim(s.location_label), ''), 'My garden'), 80)
where old.record_type = 'past_model'
on conflict (location_id, weather_date) do nothing;

alter table public.plant_weather_events
  add column if not exists weather_location_id bigint references public.weather_locations(id) on delete set null;
update public.plant_weather_events ev
set weather_location_id = p.weather_location_id
from public.plants p
where ev.plant_id = p.id and ev.user_id = p.user_id
  and p.weather_location_id is not null and ev.weather_location_id is null;

-- A non-null auto-weather date identifies a system-created rain entry.
-- Regular/manual care logs retain NULL and are unaffected by the unique constraint.
alter table public.care_logs add column if not exists weather_auto_date date;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'care_logs_one_auto_rain_per_plant_day'
      and conrelid = 'public.care_logs'::regclass
  ) then
    alter table public.care_logs add constraint care_logs_one_auto_rain_per_plant_day
      unique (plant_id, weather_auto_date);
  end if;
end $$;
