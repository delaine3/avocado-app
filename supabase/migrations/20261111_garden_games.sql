-- One personal best per game and mode, with user-scoped access.
create table if not exists public.garden_game_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id in ('seeds','butterflies','bunny','fireflies')),
  mode text not null check (mode in ('cozy','arcade')),
  best_score integer not null default 0 check (best_score between 0 and 100000),
  played_at timestamptz not null default now(),
  primary key (user_id, game_id, mode)
);
alter table public.garden_game_scores enable row level security;
revoke all on public.garden_game_scores from anon;
grant select, insert, update on public.garden_game_scores to authenticated;
create policy "Read own garden game scores" on public.garden_game_scores
  for select to authenticated using (auth.uid() = user_id);
create policy "Insert own garden game scores" on public.garden_game_scores
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Update own garden game scores" on public.garden_game_scores
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
