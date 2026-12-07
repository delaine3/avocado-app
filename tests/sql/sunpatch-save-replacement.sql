-- Run after applying the Sunpatch save migrations to a disposable test database.
begin;
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');

-- Stand-ins for unrelated application data. The farm RPCs must leave all of it intact.
create temporary table unrelated_data (kind text primary key, original text);
insert into unrelated_data values ('plants', 'plant'), ('photos', 'photo'), ('care_logs', 'log');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  account constant uuid := '00000000-0000-4000-8000-000000000001';
  other constant uuid := '00000000-0000-4000-8000-000000000002';
  first_op constant uuid := '10000000-0000-4000-8000-000000000001';
  reset_op constant uuid := '10000000-0000-4000-8000-000000000002';
  old_write constant uuid := '10000000-0000-4000-8000-000000000003';
  import_op constant uuid := '10000000-0000-4000-8000-000000000004';
  original text;
  offline text;
  result record;
  previous text;
begin
  select jsonb_build_object('version',19,'coins',45131,'unlocked',48,'harvests',100,'plots',jsonb_agg('{}'::jsonb))::text
    into original from generate_series(1,48);
  offline := jsonb_set(original::jsonb, '{coins}', '46201')::text;
  select * into strict result from public.commit_sunpatch(account,0,0,first_op,'save',original);
  assert result.revision = 1 and result.generation = 0 and result.save_data = original;

  select * into strict result from public.commit_sunpatch(account,1,0,reset_op,'reset',null,offline);
  assert result.revision = 2 and result.generation = 1 and result.has_backup;
  assert (result.save_data::jsonb->>'sunpatchNewFarm')::boolean;
  assert (result.save_data::jsonb->>'unlocked')::integer = 1;
  select b.save_data into strict previous from public.sunpatch_replacement_backups b where b.user_id = account;
  assert previous = offline;

  -- Lost response, older tab with stale revision, and older tab with the latest revision but stale generation.
  select * into strict result from public.commit_sunpatch(account,1,0,reset_op,'reset',null);
  assert result.revision = 2 and result.generation = 1;
  assert not exists (select 1 from public.commit_sunpatch(account,1,0,old_write,'save',original));
  assert not exists (select 1 from public.commit_sunpatch(account,2,0,old_write,'save',original));
  assert (select count(*) from public.sunpatch_replacement_backups where user_id=account) = 1;

  select * into strict result from public.commit_sunpatch(account,2,1,import_op,'import',previous);
  assert result.revision = 3 and result.generation = 2 and result.save_data = offline;
  assert (select save_data from public.sunpatch_replacement_backups where user_id=account)::jsonb ? 'sunpatchNewFarm';
  begin
    perform public.commit_sunpatch(account,3,2,old_write,'import','{"version":19,"coins":1,"unlocked":48,"plots":[]}');
    raise exception 'Malformed import succeeded';
  exception when invalid_parameter_value then null;
  end;
  assert (select revision from public.read_sunpatch_v2(account)) = 3;

  begin
    perform public.commit_sunpatch(other,0,0,first_op,'save',original);
    raise exception 'Cross-account write succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.sunpatch_saves set save_data=original where user_id=account;
    raise exception 'Direct mutation bypassed the revision fence';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_sunpatch(account,3,original,false);
    raise exception 'An old client could bypass the replacement fence';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',other::text,true);
  assert not exists (select 1 from public.sunpatch_replacement_backups);
  assert not exists (select 1 from public.sunpatch_saves);
end;
$$;

reset role;
do $$
begin
  assert (select jsonb_object_agg(kind, original) from unrelated_data) =
    '{"plants":"plant","photos":"photo","care_logs":"log"}'::jsonb;
end;
$$;
rollback;
