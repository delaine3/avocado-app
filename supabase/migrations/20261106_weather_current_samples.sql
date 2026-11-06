-- Private, location-scoped current weather readings saved when a signed-in grower views AvoLog.
-- Completed-day history remains in weather_location_daily and is handled by the daily cron.
create table if not exists public.weather_current_samples (
  location_id bigint not null,
  user_id uuid not null,
  observed_at timestamptz not null,
  temperature_c numeric(6,2) not null,
  feels_like_c numeric(6,2),
  humidity_percent numeric(5,2) check (humidity_percent between 0 and 100),
  recent_rain_mm numeric(8,2) check (recent_rain_mm >= 0),
  rain_interval_minutes numeric(6,2),
  wind_kmh numeric(7,2),
  weather_code integer,
  recorded_at timestamptz not null default now(),
  primary key (location_id, observed_at),
  foreign key (location_id, user_id)
    references public.weather_locations(id, user_id) on delete cascade
);
create index if not exists weather_current_samples_user_location
  on public.weather_current_samples(user_id, location_id, observed_at desc);
alter table public.weather_current_samples enable row level security;
drop policy if exists weather_samples_owner_select on public.weather_current_samples;
create policy weather_samples_owner_select
  on public.weather_current_samples for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists weather_samples_owner_insert on public.weather_current_samples;
create policy weather_samples_owner_insert
  on public.weather_current_samples for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (
    select 1 from public.weather_locations
     where id = location_id and user_id = (select auth.uid())
  ));
revoke all on public.weather_current_samples from anon;
revoke all on public.weather_current_samples from authenticated;
grant select, insert on public.weather_current_samples to authenticated;
