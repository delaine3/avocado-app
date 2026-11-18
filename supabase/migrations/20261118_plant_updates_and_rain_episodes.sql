-- Keep a single plant timeline: manual care, estimated rain, and profile changes.
-- Automatically record every persisted field change, even if initiated by another app action.
create or replace function public.record_plant_history()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  changes text[] := array[]::text[];
begin
  if old.name is distinct from new.name then
    changes := array_append(changes, 'Name: ' || coalesce(old.name::text, 'Not set') || ' → ' || coalesce(new.name::text, 'Not set'));
  end if;
  if old.health_status is distinct from new.health_status then
    changes := array_append(changes, 'Health status: ' || coalesce(old.health_status::text, 'Not set') || ' → ' || coalesce(new.health_status::text, 'Not set'));
  end if;
  if old.plant_status is distinct from new.plant_status then
    changes := array_append(changes, 'Plant status: ' || coalesce(old.plant_status::text, 'Not set') || ' → ' || coalesce(new.plant_status::text, 'Not set'));
  end if;
  if old.stage is distinct from new.stage then
    changes := array_append(changes, 'Growth stage: ' || coalesce(old.stage::text, 'Not set') || ' → ' || coalesce(new.stage::text, 'Not set'));
  end if;
  if old.started_at is distinct from new.started_at then
    changes := array_append(changes, 'Started date: ' || coalesce(old.started_at::text, 'Not set') || ' → ' || coalesce(new.started_at::text, 'Not set'));
  end if;
  if old.location is distinct from new.location then
    changes := array_append(changes, 'Location: ' || coalesce(old.location::text, 'Not set') || ' → ' || coalesce(new.location::text, 'Not set'));
  end if;
  if old.container_type is distinct from new.container_type then
    changes := array_append(changes, 'Container: ' || coalesce(old.container_type::text, 'Not set') || ' → ' || coalesce(new.container_type::text, 'Not set'));
  end if;
  if old.in_soil is distinct from new.in_soil then
    changes := array_append(changes, 'Growing medium: ' || case when old.in_soil then 'Soil' else 'Water' end || ' → ' || case when new.in_soil then 'Soil' else 'Water' end);
  end if;
  if old.is_private is distinct from new.is_private then
    changes := array_append(changes, 'Visibility: ' || case when old.is_private then 'Private' else 'Public' end || ' → ' || case when new.is_private then 'Private' else 'Public' end);
  end if;
  if old.weather_exposed is distinct from new.weather_exposed then
    changes := array_append(changes, 'Outdoor weather tracking: ' || case when old.weather_exposed then 'Enabled' else 'Disabled' end || ' → ' || case when new.weather_exposed then 'Enabled' else 'Disabled' end);
  end if;
  if old.weather_location_id is distinct from new.weather_location_id then
    changes := array_append(changes, 'Weather area ID: ' || coalesce(old.weather_location_id::text, 'Not set') || ' → ' || coalesce(new.weather_location_id::text, 'Not set'));
  end if;
  if old.weather_tracking_started_on is distinct from new.weather_tracking_started_on then
    changes := array_append(changes, 'Weather tracking start: ' || coalesce(old.weather_tracking_started_on::text, 'Not set') || ' → ' || coalesce(new.weather_tracking_started_on::text, 'Not set'));
  end if;
  if old.parent_plant_id is distinct from new.parent_plant_id then
    changes := array_append(changes, 'Parent plant ID: ' || coalesce(old.parent_plant_id::text, 'Not set') || ' → ' || coalesce(new.parent_plant_id::text, 'Not set'));
  end if;
  if old.notes is distinct from new.notes then
    changes := array_append(changes, 'Notes edited');
  end if;
  if array_length(changes, 1) is not null then
    insert into public.care_logs (plant_id, user_id, action_type, action_date, notes, is_private)
    values (new.id, new.user_id, 'plant_updated', (now() at time zone 'UTC')::date,
            array_to_string(changes, E'\n'), true);
  end if;
  return new;
end;
$$;

drop trigger if exists record_plant_history_on_update on public.plants;
create trigger record_plant_history_on_update
after update on public.plants
for each row execute function public.record_plant_history();

-- Multiple distinct rain episodes may occur in one day.
alter table public.care_logs add column if not exists weather_auto_at timestamptz;
alter table public.care_logs drop constraint if exists care_logs_one_auto_rain_per_plant_day;
alter table public.care_logs add constraint care_logs_one_auto_rain_per_event
  unique (plant_id, weather_auto_at);

-- Relabel any previous automated rain entries as watered, without claiming manual care.
update public.care_logs
set action_type = 'watered'
where weather_auto_date is not null and action_type = 'weather_note';

-- Plant profile history is system generated and not manually editable or deletable.
-- The service role may still correct automatic weather estimates.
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
  return old;
end;
$$;

drop trigger if exists protect_automatic_plant_history on public.care_logs;
create trigger protect_automatic_plant_history
before update or delete on public.care_logs
for each row execute function public.protect_automatic_plant_history();

-- Last care includes estimated watering from rain, but never a mere profile edit.
create or replace view public.plants_dashboard
with (security_invoker = true)
as
select
  p.*,
  latest.action_date as last_care_date,
  latest.action_type as last_care_type
from public.plants p
left join lateral (
  select cl.action_date, cl.action_type
  from public.care_logs cl
  where cl.plant_id = p.id
    and cl.user_id = p.user_id
    and cl.action_type <> 'plant_updated'
  order by cl.action_date desc, cl.created_at desc, cl.id desc
  limit 1
) latest on true;

revoke all on public.plants_dashboard from public, anon;
grant select on public.plants_dashboard to authenticated, service_role;

drop index if exists public.care_logs_latest_manual_by_plant_idx;
create index if not exists care_logs_latest_care_by_plant_idx
on public.care_logs (plant_id, user_id, action_date desc, created_at desc, id desc)
where action_type <> 'plant_updated';
