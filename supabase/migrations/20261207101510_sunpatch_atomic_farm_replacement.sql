-- Keep existing saves in generation zero. Only an explicit reset or import starts a new generation.
alter table public.sunpatch_saves
  add column generation integer not null default 0 check (generation >= 0),
  add column last_operation uuid;

create table public.sunpatch_replacement_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_data text not null check (octet_length(save_data) <= 1048576)
);
alter table public.sunpatch_replacement_backups enable row level security;
revoke all on public.sunpatch_replacement_backups from public, anon, authenticated;
grant select on public.sunpatch_replacement_backups to authenticated;
create policy sunpatch_replacement_backup_read on public.sunpatch_replacement_backups
  for select to authenticated using ((select auth.uid()) = user_id);

-- Force every writer through the compare-and-swap. Older tabs can read and export their
-- progress, but their old write RPC cannot update a farm after this migration.
revoke insert, update, delete on public.sunpatch_saves from public, anon, authenticated;
revoke insert, update, delete on public.sunpatch_save_backups from public, anon, authenticated;
revoke execute on function public.save_sunpatch(uuid,integer,text,boolean) from public, anon, authenticated;

create schema if not exists sunpatch_private;
revoke all on schema sunpatch_private from public, anon, authenticated;
grant usage on schema sunpatch_private to authenticated;

create function sunpatch_private.save_version(p_data text)
returns integer
language plpgsql immutable
set search_path = ''
as $$
declare
  payload jsonb;
  version integer;
  beds integer;
begin
  if p_data is null or octet_length(p_data) > 1048576 then
    raise exception 'Invalid Sunpatch save' using errcode = '22023';
  end if;
  payload := p_data::jsonb;
  if jsonb_typeof(payload) is distinct from 'object'
      or jsonb_typeof(payload->'version') is distinct from 'number'
      or jsonb_typeof(payload->'coins') is distinct from 'number'
      or jsonb_typeof(payload->'unlocked') is distinct from 'number'
      or jsonb_typeof(payload->'plots') is distinct from 'array' then
    raise exception 'Invalid Sunpatch save' using errcode = '22023';
  end if;
  version := (payload->>'version')::integer;
  beds := (payload->>'unlocked')::integer;
  if version < 1 or beds not between 1 and 48 or (payload->>'coins')::numeric < 0
      or jsonb_array_length(payload->'plots') > 48
      or (case when payload ? 'sunpatchNewFarm' then
        not (payload->'sunpatchNewFarm' = 'true'::jsonb and version = 1 and beds = 1
          and (payload->>'coins')::numeric = 12 and jsonb_array_length(payload->'plots') = 0)
        else jsonb_array_length(payload->'plots') < beds end) then
    raise exception 'Invalid Sunpatch save' using errcode = '22023';
  end if;
  return version;
end;
$$;
revoke all on function sunpatch_private.save_version(text) from public, anon, authenticated;

create function public.read_sunpatch_v2(p_account uuid)
returns table (
  save_data text, revision integer, updated_at timestamptz, schema_version integer,
  generation integer, last_operation uuid, has_backup boolean
)
language plpgsql stable
security invoker
set search_path = ''
as $$
begin
  if p_account is null or p_account is distinct from (select auth.uid()) then
    raise exception 'Sign in to the matching account' using errcode = '42501';
  end if;
  return query
    select s.save_data, s.revision, s.updated_at, s.schema_version, s.generation, s.last_operation,
      exists (select 1 from public.sunpatch_replacement_backups b where b.user_id = p_account)
    from public.sunpatch_saves s where s.user_id = p_account;
end;
$$;
revoke all on function public.read_sunpatch_v2(uuid) from public, anon, authenticated;
grant execute on function public.read_sunpatch_v2(uuid) to authenticated;

-- The privileged body lives outside the exposed schema. Its account check applies even
-- when called directly by an authenticated database role instead of through the API.
create function sunpatch_private.commit_farm(
  p_account uuid, p_expected integer, p_generation integer, p_operation uuid,
  p_mode text, p_data text, p_backup text
)
returns table (
  save_data text, revision integer, updated_at timestamptz, schema_version integer,
  generation integer, last_operation uuid, has_backup boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.sunpatch_saves%rowtype;
  body text;
  version integer;
  before_replacement text;
begin
  if p_account is null or p_account is distinct from (select auth.uid()) then
    raise exception 'Sign in to the matching account' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 or p_generation is null or p_generation < 0
      or p_operation is null or p_mode is null or p_mode not in ('save', 'reset', 'import') then
    raise exception 'Invalid Sunpatch save request' using errcode = '22023';
  end if;

  -- Serialize first insert and later updates on the same account. The lock is scoped to this transaction.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_account::text, 492318));
  select s.* into previous from public.sunpatch_saves s where s.user_id = p_account for update;
  if previous.last_operation = p_operation then
    return query select * from public.read_sunpatch_v2(p_account);
    return;
  end if;
  if coalesce(previous.revision, 0) <> p_expected or coalesce(previous.generation, 0) <> p_generation then
    return;
  end if;

  body := case when p_mode = 'reset' then
    '{"sunpatchNewFarm":true,"version":1,"coins":12,"unlocked":1,"plots":[]}'
    else p_data end;
  version := sunpatch_private.save_version(body);
  if p_mode = 'save' and previous.revision is not null and
      (previous.save_data::jsonb->>'unlocked')::integer > 1 and
      (body::jsonb->>'unlocked')::integer = 1 and coalesce((body::jsonb->>'harvests')::integer, 0) = 0 then
    raise exception 'A starter farm cannot replace an expanded estate' using errcode = '22023';
  end if;

  if previous.revision = 1 and previous.generation = 0 then
    insert into public.sunpatch_save_backups (user_id, revision, save_data, schema_version, updated_at)
    values (p_account, previous.revision, previous.save_data, previous.schema_version, previous.updated_at)
    on conflict do nothing;
  end if;

  if p_mode <> 'save' then
    before_replacement := coalesce(p_backup, previous.save_data);
    if before_replacement is not null then
      if p_backup is not null then
        perform sunpatch_private.save_version(p_backup);
      end if;
      insert into public.sunpatch_replacement_backups (user_id, save_data)
      values (p_account, before_replacement)
      on conflict (user_id) do update set save_data = excluded.save_data;
    end if;
  end if;

  insert into public.sunpatch_saves (user_id, save_data, schema_version, revision, generation, last_operation)
  values (p_account, body, version, p_expected + 1, p_generation + case when p_mode = 'save' then 0 else 1 end, p_operation)
  on conflict (user_id) do update set
    save_data = excluded.save_data, schema_version = excluded.schema_version,
    revision = excluded.revision, generation = excluded.generation, last_operation = excluded.last_operation,
    updated_at = pg_catalog.clock_timestamp();
  return query select * from public.read_sunpatch_v2(p_account);
end;
$$;
revoke all on function sunpatch_private.commit_farm(uuid,integer,integer,uuid,text,text,text) from public, anon, authenticated;
grant execute on function sunpatch_private.commit_farm(uuid,integer,integer,uuid,text,text,text) to authenticated;

create function public.commit_sunpatch(
  p_account uuid, p_expected integer, p_generation integer, p_operation uuid,
  p_mode text, p_data text, p_backup text default null
)
returns table (
  save_data text, revision integer, updated_at timestamptz, schema_version integer,
  generation integer, last_operation uuid, has_backup boolean
)
language sql
security invoker
set search_path = ''
as $$
  select * from sunpatch_private.commit_farm(p_account,p_expected,p_generation,p_operation,p_mode,p_data,p_backup);
$$;
revoke all on function public.commit_sunpatch(uuid,integer,integer,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.commit_sunpatch(uuid,integer,integer,uuid,text,text,text) to authenticated;
