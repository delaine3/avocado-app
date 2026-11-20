-- A completed daily weather record must also reach each plant's care history.
-- This covers manual history refreshes when the scheduled Vercel job was missed.
create or replace function public.record_outdoor_rain_from_daily_weather()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.rainfall_mm < 0.1 then
    return new;
  end if;

  insert into public.care_logs
    (plant_id, user_id, action_type, action_date, notes,
     is_private, weather_auto_date, weather_auto_at)
  select
    p.id, p.user_id, 'watered', new.weather_date,
    'Rain recorded near ' || loc.name || ': estimated daily precipitation ' ||
      new.rainfall_mm::text ||
      ' mm. Automatically estimated from Open-Meteo; not manual watering or an on-site reading. ' ||
      'Check soil moisture before additional watering.',
    true, new.weather_date,
    (new.weather_date::timestamp at time zone 'UTC') + interval '1 millisecond'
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
    and p.weather_tracking_started_on <= new.weather_date
    and not exists (
      select 1 from public.care_logs existing
      where existing.plant_id = p.id
        and existing.weather_auto_date = new.weather_date
    )
  on conflict (plant_id, weather_auto_at) do nothing;

  return new;
end;
$$;

drop trigger if exists record_outdoor_rain_from_daily_weather
  on public.weather_location_daily;
create trigger record_outdoor_rain_from_daily_weather
after insert or update of rainfall_mm on public.weather_location_daily
for each row execute function public.record_outdoor_rain_from_daily_weather();

revoke all on function public.record_outdoor_rain_from_daily_weather()
  from public, anon, authenticated;

-- Repair missed logs only for days the user has tracked the plant outdoors.
-- Never infer that a newly added outdoor plant was exposed to older rain.
insert into public.care_logs
  (plant_id, user_id, action_type, action_date, notes,
   is_private, weather_auto_date, weather_auto_at)
select
  p.id, p.user_id, 'watered', d.weather_date,
  'Rain recorded near ' || loc.name || ': estimated daily precipitation ' ||
    d.rainfall_mm::text ||
    ' mm. Automatically reconstructed from saved weather history; not manual watering or a site measurement.',
  true, d.weather_date,
  (d.weather_date::timestamp at time zone 'UTC') + interval '1 millisecond'
from public.weather_location_daily d
join public.weather_locations loc
  on loc.id = d.location_id and loc.user_id = d.user_id
join public.plants p
  on p.user_id = d.user_id and p.weather_location_id = d.location_id
where d.rainfall_mm >= 0.1
  and p.weather_exposed is true
  and p.in_soil is true
  and p.plant_status = 'active'
  and p.health_status is distinct from 'dead'
  and p.weather_tracking_started_on <= d.weather_date
  and not exists (
    select 1 from public.care_logs existing
    where existing.plant_id = p.id
      and existing.weather_auto_date = d.weather_date
  )
on conflict (plant_id, weather_auto_at) do nothing;
