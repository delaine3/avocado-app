-- Private personal high scores for the four garden minigames.
-- Only eight records per player: each game has Cozy and Arcade modes.
create table if not exists public.garden_game_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id in ('seeds','butterflies','bunny','fireflies')),
  mode text not null check (mode in ('cozy','arcade')),
  best_score integer not null default 0 check (best_score between 0 and 25000),
  daily_best_score integer not null default 0 check (daily_best_score between 0 and 25000),
  daily_date date not null,
  plays integer not null default 1 check (plays >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, mode)
);

alter table public.garden_game_records enable row level security;

drop policy if exists garden_game_read_own on public.garden_game_records;
create policy garden_game_read_own on public.garden_game_records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists garden_game_insert_own on public.garden_game_records;
create policy garden_game_insert_own on public.garden_game_records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists garden_game_update_own on public.garden_game_records;
create policy garden_game_update_own on public.garden_game_records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.garden_game_records from anon;
grant select, insert, update on public.garden_game_records to authenticated;

-- Atomic greatest-score update avoids races between tabs/devices.
-- Invoker rights preserve RLS; no privileged service key is used.
create or replace function public.save_garden_game_score(
  p_game_id text,
  p_mode text,
  p_score integer,
  p_day date
)
returns table (saved_best integer, saved_daily integer, saved_day date)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in to save game scores';
  end if;
  if p_game_id not in ('seeds','butterflies','bunny','fireflies')
      or p_mode not in ('cozy','arcade')
      or p_score is null or p_score < 0 or p_score > 25000
      or p_day is null
      or p_day < current_date - 1 or p_day > current_date + 1 then
    raise exception 'Invalid garden game result';
  end if;

  return query
  insert into public.garden_game_records as existing
    (user_id,game_id,mode,best_score,daily_best_score,daily_date,plays)
  values (v_user,p_game_id,p_mode,p_score,p_score,p_day,1)
  on conflict (user_id,game_id,mode) do update set
    best_score = greatest(existing.best_score,excluded.best_score),
    daily_best_score = case
      when excluded.daily_date > existing.daily_date then excluded.daily_best_score
      when excluded.daily_date = existing.daily_date
        then greatest(existing.daily_best_score,excluded.daily_best_score)
      else existing.daily_best_score end,
    daily_date = greatest(existing.daily_date,excluded.daily_date),
    plays = existing.plays + 1,
    updated_at = now()
  returning garden_game_records.best_score,
            garden_game_records.daily_best_score,
            garden_game_records.daily_date;
end;
$$;

revoke all on function public.save_garden_game_score(text,text,integer,date) from public, anon;
grant execute on function public.save_garden_game_score(text,text,integer,date) to authenticated;
