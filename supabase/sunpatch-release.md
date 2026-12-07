# Sunpatch save service rollout

The farm client and the Supabase save API ship separately. Before releasing a client
that uses save generation checks, verify that the target database has applied
`20261207101510_sunpatch_atomic_farm_replacement.sql`. A Vercel deployment
does not apply a Supabase migration.

Check the database capabilities directly because migration history may use
a different timestamp when recorded through the Supabase Management API.

```sql
select
  to_regprocedure('public.read_sunpatch_v2(uuid)') as account_read,
  to_regprocedure('public.commit_sunpatch(uuid,integer,integer,uuid,text,text,text)') as account_write,
  to_regclass('public.sunpatch_replacement_backups') as replacement_backup;
```

All three entries should resolve. Confirm that an authenticated disposable account
can read, save, reset, and read its pre-reset backup through PostgREST. Confirm
that the previous generation cannot write to the reset farm, even if given its
current revision. Avoid using an existing player's farm for this check.

PostgREST `PGRST202` for the new RPCs indicates that the API cannot find those
signatures. Check the database capabilities and migration history before blaming
the browser or network. On the legacy schema, the client can read the authorized
account and save against its current revision. Reset and import require the new
transaction and remain unavailable until the migration is applied.

Run `tests/integration/run-sunpatch-postgrest.sh` from the repository root to
reproduce the before-and-after rollout against disposable PostgreSQL 17 and
PostgREST containers. The runner uses only loopback and local test accounts.
