-- Default outdoor weather area and authenticated completed-day weather sync.
alter table public.weather_locations add column if not exists is_default boolean not null default false;
create unique index if not exists weather_locations_one_default_per_user
  on public.weather_locations (user_id) where is_default;
with first_active as (
  select distinct on (user_id) id, user_id from public.weather_locations
  where is_active = true order by user_id, created_at asc, id asc
)
update public.weather_locations loc set is_default = true
from first_active first
where loc.id = first.id
and not exists (
  select 1 from public.weather_locations existing
  where existing.user_id = loc.user_id and existing.is_default = true
);
drop policy if exists weather_location_daily_owner_insert on public.weather_location_daily;
create policy weather_location_daily_owner_insert on public.weather_location_daily
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.weather_locations loc
      where loc.id = location_id and loc.user_id = (select auth.uid())
    )
  );
drop policy if exists weather_location_daily_owner_update on public.weather_location_daily;
create policy weather_location_daily_owner_update on public.weather_location_daily
  for update to authenticated using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.weather_locations loc
      where loc.id = location_id and loc.user_id = (select auth.uid())
    )
  );
grant select, insert, update on public.weather_location_daily to authenticated;
