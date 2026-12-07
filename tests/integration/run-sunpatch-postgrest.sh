#!/bin/sh
# Run from the repository root. All names and credentials below are local fixtures.
set -eu

docker_cmd=${SUNPATCH_TEST_DOCKER:-docker}
network=sunpatch-rpc-$$-qa
database=sunpatch-pg-$$-qa
api=sunpatch-api-$$-qa
cleanup() {
  "$docker_cmd" rm -f "$api" "$database" >/dev/null 2>&1 || true
  "$docker_cmd" network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
"$docker_cmd" network create "$network" >/dev/null
"$docker_cmd" run -d --name "$database" --network "$network" \
  -e POSTGRES_PASSWORD=sunpatch-disposable postgres:17.6-alpine >/dev/null

for attempt in $(seq 1 30); do
  if "$docker_cmd" exec "$database" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
"$docker_cmd" exec -i "$database" psql -X -q -U postgres -v ON_ERROR_STOP=1 <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role authenticator noinherit login password 'sunpatch-disposable';
grant anon, authenticated to authenticator;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
   nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'),'')::uuid
$$;
grant usage on schema auth to anon, authenticated;
insert into auth.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
SQL
"$docker_cmd" exec -i "$database" psql -X -q -U postgres -v ON_ERROR_STOP=1 \
  < supabase/migrations/20261205083405_sunpatch_account_saves.sql
"$docker_cmd" run -d --name "$api" --network "$network" -p 127.0.0.1::3000 \
  -e "PGRST_DB_URI=postgres://authenticator:sunpatch-disposable@$database:5432/postgres" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET=sunpatch_disposable_fixture_jwt_for_local_tests_only_2026 \
  postgrest/postgrest:v14.1 >/dev/null
address=$("$docker_cmd" port "$api" 3000/tcp)
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 "http://$address/" >/dev/null 2>&1; then break; fi
  sleep 1
done
SUNPATCH_LOCAL_POSTGREST="http://$address" SUNPATCH_LOCAL_PG_CONTAINER="$database" \
 SUNPATCH_TEST_DOCKER="$docker_cmd" node --test --test-isolation=none tests/integration/sunpatch-postgrest.test.cjs
