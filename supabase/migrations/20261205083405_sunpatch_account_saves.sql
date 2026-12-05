-- Keep the original JSON text, including legacy fields, through the first import.
create table public.sunpatch_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_data text not null check (octet_length(save_data) <= 1048576),
  schema_version integer not null check (schema_version > 0),
  revision integer not null check (revision > 0),
  updated_at timestamptz not null default now()
);

create table public.sunpatch_save_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null,
  save_data text not null,
  schema_version integer not null,
  updated_at timestamptz not null,
  primary key (user_id, revision)
);

alter table public.sunpatch_saves enable row level security;
alter table public.sunpatch_save_backups enable row level security;
revoke all on public.sunpatch_saves, public.sunpatch_save_backups from public, anon, authenticated;
grant select, insert, update on public.sunpatch_saves to authenticated;
grant select, insert on public.sunpatch_save_backups to authenticated;
create policy sunpatch_read_own on public.sunpatch_saves for select to authenticated
  using ((select auth.uid()) = user_id);
create policy sunpatch_insert_own on public.sunpatch_saves for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy sunpatch_update_own on public.sunpatch_saves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy sunpatch_backups_read_own on public.sunpatch_save_backups for select to authenticated
  using ((select auth.uid()) = user_id);
create policy sunpatch_backups_insert_own on public.sunpatch_save_backups for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- A missing result is a revision conflict. Revision 0 can only insert.
create function public.save_sunpatch(p_account uuid, p_expected integer, p_data text, p_archive boolean)
returns table (revision integer, updated_at timestamptz, schema_version integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  payload jsonb;
  previous public.sunpatch_saves%rowtype;
  version integer;
begin
  if p_account is null or p_account is distinct from (select auth.uid()) then
    raise exception 'Sign in to the matching account' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 or p_data is null or octet_length(p_data) > 1048576 then
    raise exception 'Invalid Sunpatch save';
  end if;
  payload := p_data::jsonb;
  if jsonb_typeof(payload) is distinct from 'object'
      or jsonb_typeof(payload->'version') is distinct from 'number'
      or jsonb_typeof(payload->'coins') is distinct from 'number'
      or jsonb_typeof(payload->'unlocked') is distinct from 'number'
      or jsonb_typeof(payload->'plots') is distinct from 'array' then
    raise exception 'Invalid Sunpatch save';
  end if;
  version := (payload->>'version')::integer;
  if p_expected = 0 then
    return query
      insert into public.sunpatch_saves as saved (user_id, save_data, schema_version, revision)
      values (p_account, p_data, version, 1)
      on conflict (user_id) do nothing
      returning saved.revision, saved.updated_at, saved.schema_version;
    return;
  end if;
  select saved.* into previous from public.sunpatch_saves saved where saved.user_id=p_account for update;
  if not found or previous.revision <> p_expected then return; end if;
  if (payload->>'unlocked')::integer = 1 and coalesce((payload->>'harvests')::integer, 0) = 0
      and (previous.save_data::jsonb->>'unlocked')::integer > 1 then
    raise exception 'A starter farm cannot replace an expanded estate';
  end if;
  -- Keep the original import and the cloud side of an explicit conflict resolution.
  if previous.revision = 1 or p_archive then
    insert into public.sunpatch_save_backups
      values (previous.user_id, previous.revision, previous.save_data, previous.schema_version, previous.updated_at)
      on conflict do nothing;
  end if;
  return query
    update public.sunpatch_saves as saved
    set save_data=p_data, schema_version=version, revision=saved.revision+1, updated_at=now()
    where saved.user_id=p_account
    returning saved.revision, saved.updated_at, saved.schema_version;
end;
$$;

revoke all on function public.save_sunpatch(uuid,integer,text,boolean) from public, anon, authenticated;
grant execute on function public.save_sunpatch(uuid,integer,text,boolean) to authenticated;

-- A signed-out or changed session must never look like an empty account.
create function public.read_sunpatch(p_account uuid)
returns table (save_data text, revision integer, updated_at timestamptz, schema_version integer)
language plpgsql stable
security invoker
set search_path = ''
as $$
begin
  if p_account is null or p_account is distinct from (select auth.uid()) then
    raise exception 'Sign in to the matching account' using errcode = '42501';
  end if;
  return query select s.save_data, s.revision, s.updated_at, s.schema_version
    from public.sunpatch_saves s where s.user_id=p_account;
end;
$$;

revoke all on function public.read_sunpatch(uuid) from public, anon, authenticated;
grant execute on function public.read_sunpatch(uuid) to authenticated;
