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

## Reset reliability follow-up

PRs #135 and #136 introduced atomic farm replacement, revision and generation checks, and compatibility handling for an unapplied migration. The current production Vercel commit and the installed Supabase RPC definitions were checked directly. The production save measured before disposable testing was approximately 591 KB. The sampled save RPC traffic returned HTTP 200 and contained no logged size rejection. A compare-and-swap conflict can return HTTP 200 with no row, so status counts alone do not establish that every write succeeded.

Using an isolated 48-bed farm in tablet-sized WebKit, a concurrent ordinary write was injected between the deployed client's reset read and write. The account revision advanced, the reset endpoint returned HTTP 200 without a committed reset, and the deployed client asked the player to try again. The patched client rechecks and retries ordinary revision conflicts within the same generation. It cancels a stalled browser autosave before proceeding, uses the existing atomic database backup for the account row, and stops for review if another reset or import has already changed the generation. A transport timeout checks the operation ID before retrying.

Interrupting an ordinary write while browser recovery storage was deliberately exhausted reproduced “Save needs attention.” The patched client completed reset with two tabs open, a stalled autosave, exhausted storage, and a competing backend write. Immediate reload opened the new farm and a stale-generation write was rejected. The original incident's browser-side history was unavailable, so the tests do not establish why a particular real account displayed the warning.

The installed SQL accepted an exactly 1,048,576-byte checkpoint, rejected a 1,048,577-byte checkpoint with SQLSTATE 22023, and copied the accepted checkpoint byte-for-byte as the reset backup. This check rolled back. The browser testing account was removed afterward. The fix uses the existing RPCs and requires no database migration.
