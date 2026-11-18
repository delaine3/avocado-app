-- Latest manual care event per plant, including plants without care history.
-- SECURITY INVOKER preserves underlying plants/care_logs RLS policies.
create view public.plants_dashboard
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
    and cl.weather_auto_date is null
  order by cl.action_date desc, cl.created_at desc, cl.id desc
  limit 1
) latest on true;

revoke all on public.plants_dashboard from public, anon;
grant select on public.plants_dashboard to authenticated, service_role;

create index if not exists care_logs_latest_manual_by_plant_idx
on public.care_logs (plant_id, user_id, action_date desc, created_at desc, id desc)
where weather_auto_date is null;
