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

## Reset confirmation and checkpoint isolation

Production was running the merged #222 client at commit `6df1023`. A read-only check confirmed the replacement RPC was installed. The stored production save measured 590,733 bytes. In the queried window, the largest logged RPC request body was 693,988 bytes including JSON request overhead. The read and commit POSTs sampled logged HTTP 200, and the database log query found no corresponding size rejection, timeout, or permission error. Some Safari reset preflights had no matching visible reset POST. Server logs cannot establish what happened in that browser before sending the request. No production rows were written or reset during this follow-up.

The deployed Settings handler called into the iframe synchronously before setting reset status or entering its error handler. The Settings handler now exposes capture, account check, and atomic replacement progress and catches capture exceptions. It suspends outgoing iframe checkpoints and the controller accepts only the one final capture during replacement. The controller cancels background reads and writes, uses the existing revision and generation checks, and bounds the attempt with a 22-second network deadline. A small account-scoped operation receipt carries the original replacement ID across an uncertain response and a reload when browser storage permits it. Retrying a confirmed operation does not replace the prior backup. An authoritative untouched reset marker with an existing backup is also recognized without another write.

Existing saves continue using the same 1 MiB limit, per-frame capture coalescing, and account batching. The regular flow captures at most once per second, debounces uploads, and independently checks pending writes on a 15-second interval. Restaurant walking does not request a save with every movement. Ledger and finance review retain the existing 14-day summary windows. The audit found no evidence that the restaurant or historical growth crossed the limit in this incident. Oversized checkpoints can be exported through browser recovery and receive an explicit diagnostic without erasing the last valid checkpoint. No save histories were compacted or trimmed by this change.

Verification used a local account fixture and the actual AvoLog shell on 810 × 1080 WebKit. It covered a day-59, 48-bed estate with a synthetic roughly 590 KB source save, a capture exception, browser quota errors, a delayed commit, loss of the commit response and verification read, retry, immediate reload, and downloading and restoring the old farm. The dedicated controller tests also cover startup, simultaneous tabs, stalled autosave, and generation fencing. The real PostgREST and PostgreSQL suite ran in disposable local containers. Physical iPad testing and a diagnosis of the original browser exception remain open.

[Progress](../docs/images/sunpatch-reset-confirmation/progress.webp) · [Capture error](../docs/images/sunpatch-reset-confirmation/capture-error.webp) · [Connection error](../docs/images/sunpatch-reset-confirmation/connection-error.webp) · [Success](../docs/images/sunpatch-reset-confirmation/success.webp)

The fix requires a client deployment and uses the existing production RPCs. For a safe iPad verification, download the current farm first, use a disposable account to confirm progress and reload behavior, then use the same download action to verify the server-backed recovery copy.

## First-party replacement transport

The follow-up incident occurred on deployed commit `1c726d7` after the reset confirmation fix. Read-only production inspection found generation **1**, revision **12,272**, and last operation `18bfa15b-c6d9-4e8e-b5e4-89f0d3514df0`, updated at **15:14:29 UTC on December 16, 2026**. The stored save was 590,733 bytes and still contained a developed farm. The existing backup was present. The stored balance did not match the newer balance visible on the iPad.

Safari completed a save read at **15:41:56 UTC**. The gateway recorded an HTTP 200 preflight for `commit_sunpatch` at **15:41:57**, with no corresponding mutation POST. A follow-up read completed at **15:42:07** with HTTP 200 and 436 ms origin time. Production’s preflight allows the requested headers and POST method. The transaction did not commit and the client had no new operation receipt to reconcile. The ten-second gap matches the client request deadline. The logs cannot distinguish Safari canceling the upload from another interruption between the browser and the API gateway.

Replacement reads and writes now go through the same-origin AvoLog route `/api/sunpatch/replacement`. It uses the signed-in cookie session and forwards the existing revision, generation, and operation ID to the existing read and commit RPCs with that user's permissions. The endpoint accepts only same-origin JSON requests, rejects cross-account requests, and limits request size. It records operation and revision metadata without farm payloads or account identity. Ordinary autosave continues using the existing transport. The browser now allows 25 seconds for a first-party replacement call within a 45-second overall replacement deadline.

The WebKit tablet fixture verifies that reset avoids the direct cross-origin mutation, survives a lost commit response, finds the existing receipt on retry, reloads the fresh farm, and downloads and restores the backup. Separate local PostgREST and PostgreSQL tests exercise the first-party handler against the installed RPC definitions, including origin/account rejection, an acknowledged reset, an unchanged receipt on replay, and an exact backup. Production investigation was read-only. The fix needs a new app deployment, with no Supabase migration.
