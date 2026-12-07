const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createHmac } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { setTimeout: delay } = require("node:timers/promises");
const { createClient } = require("@supabase/supabase-js");
const { sunpatchSaveGateway } = require("../../src/lib/sunpatch-save-gateway.ts");
const { SunpatchSaves } = require("../../src/lib/sunpatch-saves.ts");

const account = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const secret = "sunpatch_disposable_fixture_jwt_for_local_tests_only_2026";
const base = process.env.SUNPATCH_LOCAL_POSTGREST;
const container = process.env.SUNPATCH_LOCAL_PG_CONTAINER;
const docker = process.env.SUNPATCH_TEST_DOCKER || "docker";
const estate = coins => JSON.stringify({
  version: 21, coins, unlocked: 48, harvests: 300, plots: Array.from({ length: 48 }, () => ({ phase: "empty" })),
});

function authenticated(id) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ role: "authenticated", sub: id });
  const token = claims + "." + createHmac("sha256", secret).update(claims).digest("base64url");
  return createClient(base, token, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: "Bearer " + token },
      fetch: (url, options) => fetch(url.replace("/rest/v1", ""), options),
    },
  });
}

function browser(t, gateway, seed = {}, full = false) {
  const storage = Object.assign(Object.create({
    setItem(key, text) {
      if (full) throw new DOMException("Quota", "QuotaExceededError");
      this[key] = text;
    },
    getItem(key) { return this[key] ?? null; },
    removeItem(key) { delete this[key]; },
  }), seed);
  const launches = [];
  const saves = new SunpatchSaves(account, "qa", () => storage, gateway, () => true, () => {}, text => launches.push(text));
  t.after(() => saves.close());
  return { saves, launches };
}

test("real PostgREST and PostgreSQL handle the delayed rollout, quota-full reset, reload and restore", { skip: !base }, async t => {
  assert.equal(new URL(base).hostname, "127.0.0.1", "integration test must target loopback");
  assert.match(container, /^sunpatch-[\w-]+-qa$/, "integration test must use a disposable Sunpatch container");
  const client = authenticated(account);
  const seeded = await client.rpc("save_sunpatch", { p_account: account, p_expected: 0, p_data: estate(966132), p_archive: false });
  assert.ifError(seeded.error);
  const absent = await client.rpc("read_sunpatch_v2", { p_account: account });
  assert.equal(absent.status, 404);
  assert.equal(absent.error?.code, "PGRST202");

  const gateway = sunpatchSaveGateway(client, account);
  const primary = browser(t, gateway, {
    ["avolog-sunpatch-recovery:" + account + ":mirror"]: JSON.stringify({ text: estate(375000), revision: 0, at: 1 }),
  }, true);
  await primary.saves.load();
  assert.deepEqual(primary.launches, [estate(966132)]);
  assert.match(await primary.saves.replace("reset", null), /server upgrade|account save upgrade/);
  primary.saves.checkpoint(estate(966200));
  await primary.saves.flush();
  assert.equal((await gateway.read()).save_data, estate(966200));

  const stale = browser(t, sunpatchSaveGateway(client, account));
  await stale.saves.load();
  stale.saves.checkpoint(estate(975000));

  const migration = readFileSync("supabase/migrations/20261207101510_sunpatch_atomic_farm_replacement.sql", "utf8");
  execFileSync(docker, ["exec", "-i", container, "psql", "-X", "-q", "-U", "postgres", "-v", "ON_ERROR_STOP=1"],
    { input: migration + "\nnotify pgrst, 'reload schema';\n" });
  for (let attempt = 0; attempt < 30; attempt++) {
    const live = await client.rpc("read_sunpatch_v2", { p_account: account });
    if (!live.error) break;
    if (attempt === 29) assert.ifError(live.error);
    await delay(100);
  }

  await primary.saves.flush(true);
  primary.saves.checkpoint(estate(966225));
  assert.equal(await primary.saves.replace("reset", null), null);
  assert.equal(primary.launches.at(-1), null);
  const reset = await gateway.read("replace");
  assert.equal(reset.generation, 1);
  const backup = await client.from("sunpatch_replacement_backups").select("save_data").maybeSingle();
  assert.ifError(backup.error);
  assert.equal(backup.data.save_data, estate(966225));

  await stale.saves.flush();
  assert.equal(stale.launches.at(-1), null);
  const staleCommit = await client.rpc("commit_sunpatch", {
    p_account: account, p_expected: reset.revision, p_generation: 0, p_operation: crypto.randomUUID(),
    p_mode: "save", p_data: estate(975000), p_backup: null,
  });
  assert.ifError(staleCommit.error);
  assert.deepEqual(staleCommit.data, []);
  const reload = browser(t, sunpatchSaveGateway(client, account));
  await reload.saves.load();
  assert.deepEqual(reload.launches, [null]);
  assert.equal(await reload.saves.replace("import", backup.data.save_data), null);
  assert.deepEqual(reload.launches, [null, estate(966225)]);
  assert.equal((await gateway.read()).generation, 2);

  const forbidden = await authenticated(other).rpc("read_sunpatch_v2", { p_account: account });
  assert.equal(forbidden.status, 403);
  const empty = await authenticated(other).from("sunpatch_replacement_backups").select("save_data");
  assert.deepEqual(empty.data, []);
});
