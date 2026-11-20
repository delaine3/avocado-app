-- Preserve the privacy of automatic rain logs and all other private care notes.
-- The earlier "Allow public read" policy exposed records even when is_private=true.
drop policy if exists "Allow public read access for care_logs" on public.care_logs;
drop policy if exists "Allow public insert access for care_logs" on public.care_logs;

create policy "Public can read shared care logs"
on public.care_logs for select to anon, authenticated
using (is_private = false);

-- RLS does not protect TRUNCATE, and anonymous users do not need write privileges.
-- Keep signed-in owners' insert/update/delete privileges under the existing user_id RLS policies.
revoke all on public.care_logs from anon, authenticated;
grant select on public.care_logs to anon;
grant select, insert, update, delete on public.care_logs to authenticated;
