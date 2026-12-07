const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createClient } = require("@supabase/supabase-js");
const { sunpatchSaveGateway } = require("../src/lib/sunpatch-save-gateway.ts");
const { SunpatchSaves } = require("../src/lib/sunpatch-saves.ts");

const account = "11111111-1111-4111-8111-111111111111";
const prefix = "avolog-sunpatch-recovery:" + account + ":";
const estate = coins => JSON.stringify({
  version: 21, coins, unlocked: 48, harvests: 300, plots: Array.from({ length: 48 }, () => ({ phase: "empty" })),
});
const legacy = { save_data: estate(966132), revision: 3335, updated_at: "2026-12-07T09:56:45.171778+00:00", schema_version: 21 };
const modern = { ...legacy, generation: 0, last_operation: null, has_backup: false };
const missing = { status: 404, body: { code: "PGRST202", message: "Could not find the function in the schema cache" } };
const row = body => ({ status: 200, body: [body] });

function service(respond) {
  const calls = [];
  const client = createClient("https://unit-tests.invalid", "test-key", {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, init) => {
        const request = { rpc: new URL(url).pathname.split("/").at(-1), body: JSON.parse(init.body) };
        calls.push(request);
        const result = respond(request);
        return new Response(JSON.stringify(result.body), { status: result.status, headers: { "Content-Type": "application/json" } });
      },
    },
  });
  return { calls, gateway: sunpatchSaveGateway(client, account) };
}

function browser(t, gateway, seed = {}) {
  const storage = Object.assign(Object.create({
    setItem(key, text) { this[key] = text; },
    getItem(key) { return this[key] ?? null; },
    removeItem(key) { delete this[key]; },
  }), seed);
  const launches = [];
  const saves = new SunpatchSaves(account, "one", () => storage, gateway, () => true, () => {}, text => launches.push(text));
  t.after(() => saves.close());
  return { saves, launches };
}

test("the observed missing production RPC opens the verified account, not the older browser mirror", async t => {
  const { calls, gateway } = service(({ rpc }) => rpc === "read_sunpatch_v2" ? missing : row(legacy));
  const { saves, launches } = browser(t, gateway, {
    [prefix + "mirror"]: JSON.stringify({ text: estate(375000), revision: 117, at: 2, updatedAt: "2026-11-29T10:00:00Z" }),
  });
  await saves.load();
  assert.deepEqual(launches, [legacy.save_data]);
  assert.deepEqual(calls.map(call => call.rpc), ["read_sunpatch_v2", "read_sunpatch"]);
  assert.match(await saves.replace("reset", null), /until the account save upgrade is applied/);
  assert.deepEqual(launches, [legacy.save_data]);
  assert.equal(calls.at(-1).rpc, "read_sunpatch_v2");
});

test("legacy saves use the confirmed revision and preserve new browser progress through a server upgrade", async t => {
  let migrated = false;
  let current = legacy;
  const { calls, gateway } = service(({ rpc, body }) => {
    if (rpc === "read_sunpatch_v2") return migrated ? row({ ...modern, ...current }) : missing;
    if (rpc === "read_sunpatch") return row(current);
    if (rpc === "save_sunpatch") {
      assert.equal(body.p_expected, current.revision);
      assert.equal(body.p_archive, false);
      current = { ...current, revision: current.revision + 1, save_data: body.p_data };
      return row(current);
    }
    assert.equal(rpc, "commit_sunpatch");
    assert.equal(body.p_expected, current.revision);
    assert.equal(body.p_generation, 0);
    current = { ...current, revision: current.revision + 1, save_data: body.p_data };
    return row({ ...modern, ...current, last_operation: body.p_operation });
  });
  const { saves } = browser(t, gateway);
  await saves.load();
  saves.checkpoint(estate(966150));
  await saves.flush();
  assert.equal(current.save_data, estate(966150));
  migrated = true;
  saves.checkpoint(estate(966175));
  await saves.flush(true);
  assert.equal(current.save_data, estate(966175));
  assert.equal(calls.at(-1).rpc, "commit_sunpatch");
});

test("a legacy write revoked during rollout cannot cross the new generation", async () => {
  let migrated = false;
  const { calls, gateway } = service(({ rpc }) => {
    if (rpc === "read_sunpatch_v2") return migrated ? row({ ...modern, revision: 3336, generation: 1 }) : missing;
    if (rpc === "read_sunpatch") return row(legacy);
    assert.equal(rpc, "save_sunpatch");
    migrated = true;
    return { status: 403, body: { code: "42501", message: "permission denied for function save_sunpatch" } };
  });
  const loaded = await gateway.read();
  const result = await gateway.write({ mode: "save", generation: loaded.generation, revision: loaded.revision,
    operation: crypto.randomUUID(), text: estate(375000) });
  assert.equal(result, null);
  assert.equal(calls.some(call => call.rpc === "commit_sunpatch"), false);
});

test("session, permission and data-validation failures are distinct and do not trigger legacy fallback", async t => {
  for (const [status, code, reason] of [[401, "PGRST301", /Sign in again/], [403, "42501", /denied access/], [400, "22023", /rejected/]]) {
    const { calls, gateway } = service(() => ({ status, body: { code, message: "test error" } }));
    const { saves } = browser(t, gateway);
    assert.match(await saves.replace("reset", null), reason);
    assert.deepEqual(calls.map(call => call.rpc), ["read_sunpatch_v2"]);
  }
});

test("a paused save does not prevent confirmed reset after migration", async t => {
  let latest = modern, denySave = true;
  const { calls, gateway } = service(({ rpc, body }) => {
    if (rpc === "read_sunpatch_v2") return row(latest);
    assert.equal(rpc, "commit_sunpatch");
    if (body.p_mode === "save" && denySave) return { status: 503, body: { code: "57P03" } };
    assert.equal(body.p_expected, latest.revision);
    assert.equal(body.p_generation, latest.generation);
    latest = { ...latest, revision: latest.revision + 1, generation: latest.generation + 1,
      last_operation: body.p_operation, has_backup: true, save_data: '{"version":1,"coins":12,"unlocked":1,"plots":[],"sunpatchNewFarm":true}' };
    return row(latest);
  });
  const { saves, launches } = browser(t, gateway);
  await saves.load();
  saves.checkpoint(estate(966211));
  await saves.flush();
  denySave = false;
  assert.equal(await saves.replace("reset", null), null);
  assert.equal(calls.at(-1).body.p_backup, estate(966211));
  assert.deepEqual(launches, [legacy.save_data, null]);
});
