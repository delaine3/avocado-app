-- Automatically log the watering that accompanies planting/transplanting outdoors.
-- A trigger keeps the watering event atomic with the plant change.
-- An already-outdoor plant does not receive another log for unrelated edits.
create or replace function public.record_outdoor_transplant_watering()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  newly_outdoors boolean;
  newly_in_soil_outdoors boolean;
begin
  if tg_op = 'INSERT' then
    newly_outdoors := coalesce(new.weather_exposed, false) and coalesce(new.in_soil, false);
    newly_in_soil_outdoors := false;
  else
    newly_outdoors :=
      coalesce(new.weather_exposed, false)
      and coalesce(new.in_soil, false)
      and not coalesce(old.weather_exposed, false);
    newly_in_soil_outdoors :=
      coalesce(new.weather_exposed, false)
      and coalesce(new.in_soil, false)
      and not coalesce(old.in_soil, false);
  end if;

  if newly_outdoors or newly_in_soil_outdoors then
    insert into public.care_logs
      (plant_id, user_id, action_type, action_date, notes, is_private)
    values
      (new.id, new.user_id, 'watered',
       (now() at time zone 'Africa/Mbabane')::date,
       'Watered when moved outside and transplanted into soil (automatically recorded).',
       true);
  end if;
  return new;
end;
$$;

drop trigger if exists record_outdoor_transplant_watering_on_plant on public.plants;
create trigger record_outdoor_transplant_watering_on_plant
after insert or update on public.plants
for each row
execute function public.record_outdoor_transplant_watering();
