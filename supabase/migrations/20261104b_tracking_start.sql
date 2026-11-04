-- Do not claim rain for dates before the plant was attached to a weather area.
alter table public.plants add column if not exists weather_tracking_started_on date;
update public.plants
set weather_tracking_started_on = current_date
where weather_exposed is true and weather_location_id is not null
  and weather_tracking_started_on is null;
