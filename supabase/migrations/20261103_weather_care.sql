
alter table public.plants add column if not exists weather_exposed boolean not null default false;

create table if not exists public.weather_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  latitude numeric(5,2) not null check(latitude between -90 and 90),
  longitude numeric(5,2) not null check(longitude between -180 and 180),
  location_label text not null default 'My garden',
  updated_at timestamptz not null default now()
);
create table if not exists public.weather_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  weather_date date not null,
  rainfall_mm numeric(8,2) not null,
  max_temp_c numeric(5,2) not null,
  max_wind_gust_kmh numeric(6,2),
  weather_code integer,
  record_type text not null check(record_type in ('past_model','forecast')),
  latitude numeric(5,2) not null,
  longitude numeric(5,2) not null,
  checked_at timestamptz not null default now(),
  primary key(user_id,weather_date)
);
create table if not exists public.plant_weather_events (
  plant_id bigint not null references public.plants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  weather_date date not null,
  rainfall_mm numeric(8,2) not null,
  max_temp_c numeric(5,2) not null,
  latitude numeric(5,2) not null,
  longitude numeric(5,2) not null,
  primary key(plant_id,weather_date)
);
create index if not exists plant_weather_events_user_date on public.plant_weather_events(user_id,weather_date desc);
create table if not exists public.weather_notifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  sent_on date not null,
  created_at timestamptz not null default now(),
  primary key(user_id,sent_on)
);
alter table public.weather_settings enable row level security;
alter table public.weather_daily enable row level security;
alter table public.plant_weather_events enable row level security;
alter table public.weather_notifications enable row level security;
drop policy if exists weather_settings_owner on public.weather_settings;
create policy weather_settings_owner on public.weather_settings for all to authenticated
  using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists weather_daily_owner_read on public.weather_daily;
create policy weather_daily_owner_read on public.weather_daily for select to authenticated using(auth.uid()=user_id);
drop policy if exists plant_weather_owner_read on public.plant_weather_events;
create policy plant_weather_owner_read on public.plant_weather_events for select to authenticated using(auth.uid()=user_id);
revoke all on public.weather_settings,public.weather_daily,public.plant_weather_events,public.weather_notifications from anon;
grant select,insert,update,delete on public.weather_settings to authenticated;
grant select on public.weather_daily,public.plant_weather_events to authenticated;
revoke all on public.weather_notifications from authenticated;
