-- A current rain observation should become a private watering entry on the same local day.
-- The daily weather cron still handles rain episodes when nobody opens the app.
alter table public.weather_current_samples
  add column if not exists weather_local_date date;

create or replace function public.record_outdoor_rain_from_current_sample()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.recent_rain_mm is null
     or new.recent_rain_mm < 0.1
     or new.rain_interval_minutes is null
     or new.rain_interval_minutes <= 0
     or new.weather_local_date is null
     or new.weather_local_date not between
       (new.observed_at at time zone 'UTC')::date - 1
       and (new.observed_at at time zone 'UTC')::date + 1
     or new.observed_at < now() - interval '4 hours'
     or new.observed_at > now() + interval '1 hour'
  then
    return new;
  end if;

  -- A stable one-per-day key ensures repeat visits to a rainy weather interval
  -- never create extra watering entries. A 1ms suffix distinguishes this key
  -- from the hourly episode start timestamps written by the daily cron.
  insert into public.care_logs
    (plant_id, user_id, action_type, action_date, notes,
     is_private, weather_auto_date, weather_auto_at)
  select
    p.id, p.user_id, 'watered', new.weather_local_date,
    'Rain recorded from current weather near ' || loc.name || ': Open-Meteo estimated ' ||
      new.recent_rain_mm::text || ' mm during the previous ' ||
      new.rain_interval_minutes::text ||
      ' minutes. Automatic rain-watering estimate, not manual watering or a full-day total.',
    true, new.weather_local_date,
    (new.weather_local_date::timestamp at time zone 'UTC') + interval '1 millisecond'
  from public.plants p
  join public.weather_locations loc
    on loc.id = new.location_id and loc.user_id = new.user_id
  where loc.is_active
    and p.user_id = new.user_id
    and p.weather_location_id = new.location_id
    and p.weather_exposed is true
    and p.in_soil is true
    and p.plant_status = 'active'
    and p.health_status is distinct from 'dead'
    and p.weather_tracking_started_on <= new.weather_local_date
    and not exists (
      select 1 from public.care_logs existing
      where existing.plant_id = p.id
        and existing.weather_auto_date = new.weather_local_date
    )
  on conflict (plant_id, weather_auto_at) do nothing;

  return new;
end;
$$;

drop trigger if exists record_outdoor_rain_from_current_sample
  on public.weather_current_samples;
create trigger record_outdoor_rain_from_current_sample
after insert on public.weather_current_samples
for each row execute function public.record_outdoor_rain_from_current_sample();

-- Trigger functions are not part of the public RPC surface.
revoke all on function public.record_outdoor_rain_from_current_sample()
  from public, anon, authenticated;
