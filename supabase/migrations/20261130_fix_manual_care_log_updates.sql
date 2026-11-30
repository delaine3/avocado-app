-- A BEFORE UPDATE trigger must return NEW for permitted updates.
-- Returning OLD discarded every manual care-log edit, including photo_url.
create or replace function public.protect_automatic_plant_history()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user not in ('postgres', 'service_role') and
     (old.action_type = 'plant_updated' or old.weather_auto_date is not null
       or old.weather_auto_at is not null) then
    raise exception 'Automatic plant history and rain entries cannot be changed manually';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
