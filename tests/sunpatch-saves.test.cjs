const assert = require("node:assert/strict");
const { test } = require("node:test");
const { SunpatchSaves } = require("../src/lib/sunpatch-saves.ts");

const originalKey = "avolog-sunpatch-simple-a-v1";
const estate = (coins = 50000, unlocked = 48) =>
  JSON.stringify({ version: 19, coins, unlocked, plots: [], retainedLegacyData: { home: "cottage", tractor: 75 } });
function cache(seed = {}) {
  return Object.assign(Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  }), seed);
}
function server(seed) {
  const row = (text, revision) => ({ save_data: text, revision, schema_version: 19, updated_at: "2026-12-05T00:00:00Z" });
  let record = seed ? row(seed, 1) : null;
  const writes = [], history = [];
  return {
    writes, history, get record() { return record; },
    async read() { return record; },
    async write(text, revision, archive) {
      writes.push({ text, revision });
      if (revision !== (record?.revision ?? 0)) return null;
      if (record && (archive || record.revision === 1)) history.push(record);
      record = row(text, revision + 1);
      return record;
    },
  };
}
function session(t, gateway, storage = cache(), id = "one", account = "a") {
  let view, launched = [], connected = true;
  const sync = new SunpatchSaves(account, id, () => storage, gateway, () => connected, v => { view = v; }, text => launched.push(text));
  t.after(() => sync.close());
  return { sync, launched, storage, setOnline(value) { connected = value; }, get view() { return view; } };
}

test("migrates the exact original before launch and restores it from a clean browser", async t => {
  const original = "  " + estate() + "\n";
  const gateway = server();
  const first = session(t, gateway, cache({ [originalKey]: original }));
  await first.sync.load();
  assert.deepEqual(first.launched, [original]);
  assert.equal(gateway.record.save_data, original);
  first.sync.checkpoint(estate(51000));
  await first.sync.flush();
  assert.equal(gateway.history[0].save_data, original);
  assert.equal(first.storage[originalKey], original);
  const privateBrowser = session(t, gateway);
  await privateBrowser.sync.load();
  assert.deepEqual(privateBrowser.launched, [estate(51000)]);
});

test("a failed read cannot authorize a new farm or upload a browser copy", async t => {
  const gateway = server(estate());
  gateway.read = async () => { throw new Error("Network failed"); };
  const blank = session(t, gateway);
  await blank.sync.load();
  assert.equal(blank.view.prompt, "unavailable");
  assert.deepEqual(blank.launched, []);
  const regular = session(t, gateway, cache({ [originalKey]: estate(49000) }));
  await regular.sync.load();
  assert.deepEqual(gateway.writes, []);
  regular.sync.playOffline(regular.view.options[0]);
  assert.deepEqual(regular.launched, [estate(49000)]);
  regular.setOnline(false);
  regular.sync.checkpoint(estate(51000));
  await regular.sync.flush();
  assert.match(regular.view.status, /Offline/);
  assert.equal(gateway.record.save_data, estate());
  assert.ok(Object.values(regular.storage).some(value => value.includes("51000")));
});

test("different saves are preserved and explicitly resolved, with starter protection", async t => {
  const gateway = server(estate(40000));
  const first = session(t, gateway, cache({ [originalKey]: estate(12, 1) }));
  await first.sync.load();
  assert.equal(first.view.prompt, "conflict");
  await first.sync.choose(first.view.options.find(option => option.key === originalKey));
  assert.match(first.view.status, /cannot replace/);
  assert.deepEqual(gateway.writes, []);
  const second = session(t, gateway, cache({ [originalKey]: estate(90000) }));
  await second.sync.load();
  await second.sync.choose(second.view.options.find(option => option.key === originalKey));
  assert.equal(gateway.record.save_data, estate(90000));
  assert.equal(gateway.history[0].save_data, estate(40000));
  assert.equal(second.storage[originalKey], estate(90000));
});

test("stale sessions cannot overwrite newer progress and keep separate recovery copies", async t => {
  const gateway = server(estate());
  const storage = cache();
  const a = session(t, gateway, storage, "one");
  const b = session(t, gateway, storage, "two");
  await Promise.all([a.sync.load(), b.sync.load()]);
  a.sync.checkpoint(estate(70800));
  b.sync.checkpoint(estate(61200));
  await a.sync.flush();
  await b.sync.flush();
  assert.equal(gateway.record.save_data, estate(70800));
  assert.equal(b.view.prompt, "conflict");
  assert.ok(b.view.options.some(option => option.text === estate(61200)));
  await b.sync.choose("cloud");
  assert.equal(b.launched.at(-1), estate(70800));
  assert.ok(b.view.options.some(option => option.label === "Preserved browser copy" && option.text === estate(61200)));
});

test("failed first write keeps the original available before any scene launches", async t => {
  const gateway = server();
  const first = session(t, { ...gateway, write: async () => { throw new Error("network"); } }, cache({ [originalKey]: estate() }));
  await first.sync.load();
  assert.deepEqual(first.launched, []);
  assert.equal(first.view.prompt, "unavailable");
  assert.equal(first.view.options[0].text, estate());
  assert.equal(first.storage[originalKey], estate());
  const differentAccount = session(t, server(), first.storage, "three", "b");
  await differentAccount.sync.load();
  assert.deepEqual(differentAccount.launched, [null]);
  assert.equal(differentAccount.view.options.length, 0);
});

test("an unreadable legacy payload can be exported without mistaking it for an empty account", async t => {
  const gateway = server();
  const broken = session(t, gateway, cache({ [originalKey]: "{old-save:" }));
  await broken.sync.load();
  assert.deepEqual(broken.launched, []);
  assert.equal(gateway.record, null);
  assert.equal(broken.view.options[0].text, "{old-save:");
});

test("a lost write response is deduplicated by comparing the successful revision", async t => {
  const gateway = server(estate());
  let firstWrite = true;
  const sync = session(t, {
    read: gateway.read,
    async write(...args) {
      const result = await gateway.write(...args);
      if (firstWrite) { firstWrite = false; throw new Error("lost response"); }
      return result;
    },
  });
  await sync.sync.load();
  sync.sync.checkpoint(estate(50501));
  await sync.sync.flush();
  assert.match(sync.view.status, /failed/);
  await sync.sync.flush();
  assert.equal(sync.view.prompt, null);
  assert.equal(gateway.record.revision, 2);
  assert.equal(sync.view.cloud.save_data, estate(50501));
});

test("a verified missing account row recovers the last synced browser mirror", async t => {
  const storage = cache();
  const first = session(t, server(estate()), storage);
  await first.sync.load();
  const missing = server();
  const second = session(t, missing, storage, "new");
  await second.sync.load();
  assert.deepEqual(second.launched, [estate()]);
  assert.deepEqual(missing.writes, [{ text: estate(), revision: 0 }]);
});

test("a queued browser write from the confirmed current revision syncs on reload without prompting", async t => {
  const gateway = server(estate());
  const storage = cache();
  const first = session(t, gateway, storage);
  await first.sync.load();
  first.sync.checkpoint(estate(47500));
  first.sync.close();
  const second = session(t, gateway, storage, "reload");
  await second.sync.load();
  assert.deepEqual(second.launched, [estate(47500)]);
  assert.equal(second.view.prompt, null);
  assert.equal(gateway.record.revision, 2);
  assert.ok(second.view.options.some(option => option.text === estate(47500)));
});

test("the same revision number from a different ancestry cannot replace an account save", async t => {
  const gateway = server(estate());
  const record = { ...gateway.record, updated_at: "2026-12-05T01:00:00Z", save_data: estate(49000) };
  const storage = cache(), first = session(t, gateway, storage);
  await first.sync.load();
  first.sync.checkpoint(estate(49100));
  first.sync.close();
  const restarted = session(t, { ...gateway, read: async () => record }, storage, "reload");
  await restarted.sync.load();
  assert.equal(restarted.view.prompt, "conflict");
  assert.deepEqual(restarted.launched, []);
  assert.deepEqual(gateway.writes, []);
});

test("matching save states with reordered keys and formatting need no resolution", async t => {
  const gateway = server(estate());
  const reordered = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(estate())).reverse()), null, 2);
  const first = session(t, gateway, cache({ [originalKey]: reordered }));
  await first.sync.load();
  assert.deepEqual(first.launched, [estate()]);
  assert.equal(first.view.prompt, null);
  assert.equal(first.storage[originalKey], reordered);
  assert.deepEqual(gateway.writes, []);
});

test("choosing the account copy preserves duplicate divergent browser journals without reopening the conflict", async t => {
  const gateway = server(estate());
  const branch = JSON.stringify({ text: estate(40000), at: 1 });
  const storage = cache({
    "avolog-sunpatch-recovery:a:pending:first": branch,
    "avolog-sunpatch-recovery:a:pending:second": branch,
  });
  const first = session(t, gateway, storage);
  await first.sync.load();
  assert.equal(first.view.prompt, "conflict");
  await first.sync.choose("cloud");
  const second = session(t, gateway, storage, "new");
  await second.sync.load();
  assert.equal(second.view.prompt, null);
  assert.deepEqual(second.launched, [estate()]);
  assert.ok(storage["avolog-sunpatch-recovery:a:archive:first"]);
  assert.ok(storage["avolog-sunpatch-recovery:a:archive:second"]);
});

test("resolving a conflict cannot acknowledge a sibling tab checkpoint written after review", async t => {
  const gateway = server(estate());
  const key = "avolog-sunpatch-recovery:a:pending:sibling";
  const old = JSON.stringify({ text: estate(40000), at: 1 });
  const updated = JSON.stringify({ text: estate(38000), at: 2 });
  const storage = cache({ [key]: old });
  const first = session(t, gateway, storage);
  await first.sync.load();
  assert.equal(first.view.prompt, "conflict");
  storage[key] = updated;
  await first.sync.choose("cloud");
  assert.equal(storage[key], updated);
  const restarted = session(t, gateway, storage, "reload");
  await restarted.sync.load();
  assert.equal(restarted.view.prompt, "conflict");
  assert.ok(restarted.view.options.some(option => option.text === estate(38000)));
});

test("reload recovers a newer local checkpoint when the preceding write committed without its response", async t => {
  const gateway = server(estate());
  const storage = cache();
  let committed, reply;
  const wrote = new Promise(resolve => { committed = resolve; });
  const first = session(t, {
    read: gateway.read,
    async write(...args) {
      const result = await gateway.write(...args);
      committed();
      await new Promise(resolve => { reply = resolve; });
      return result;
    },
  }, storage);
  await first.sync.load();
  first.sync.checkpoint(estate(47000));
  const inFlight = first.sync.flush();
  await wrote;
  first.sync.checkpoint(estate(46800));
  first.sync.close();
  reply();
  await inFlight;
  const reload = session(t, gateway, storage, "reload");
  await reload.sync.load();
  assert.deepEqual(reload.launched, [estate(46800)]);
  assert.equal(reload.view.prompt, null);
  assert.equal(gateway.record.revision, 3);
});

test("a confirmed browser mirror opens automatically on a failed read and catches up after reconnect", async t => {
  const gateway = server(estate()), storage = cache();
  const first = session(t, gateway, storage);
  await first.sync.load();
  first.sync.close();
  let reachable = false;
  const second = session(t, { ...gateway, async read() {
    if (!reachable) throw new Error("offline");
    return gateway.read();
  }}, storage, "reloaded");
  await second.sync.load();
  assert.equal(second.view.prompt, null);
  assert.deepEqual(second.launched, [estate()]);
  second.sync.checkpoint(estate(47000));
  reachable = true;
  await second.sync.flush();
  assert.equal(gateway.record.save_data, estate(47000));
  assert.equal(second.view.prompt, null);
  assert.equal(second.launched.length, 1);
});

test("a live conflict preserves checkpoints made during review and does not restart the game", async t => {
  const gateway = server(estate());
  const storage = cache();
  const a = session(t, gateway, storage), b = session(t, gateway, storage, "other");
  await a.sync.load();
  await b.sync.load();
  a.sync.checkpoint(estate(44000));
  b.sync.checkpoint(estate(38000));
  await a.sync.flush();
  await b.sync.flush();
  assert.equal(b.view.prompt, "conflict");
  b.sync.checkpoint(estate(36000));
  await b.sync.flush();
  assert.equal(gateway.record.save_data, estate(44000));
  assert.equal(b.launched.length, 1);
  await b.sync.choose("cloud");
  assert.equal(b.launched.at(-1), estate(44000));
  assert.ok(b.view.options.some(copy => copy.text === estate(36000) && copy.label === "Preserved browser copy"));
});

test("quota failures preserve the previous journal and keep the latest complete farm available", async t => {
  const gateway = server(estate());
  const storage = cache();
  const first = session(t, gateway, storage);
  await first.sync.load();
  first.setOnline(false);
  const journal = "avolog-sunpatch-recovery:a:pending:one";
  assert.equal(first.sync.checkpoint(estate(51000)), true);
  const durable = storage[journal];
  let blocked = true;
  Object.defineProperty(storage, "setItem", { value(key, text) {
    if (blocked && key === journal) throw new DOMException("Full", "QuotaExceededError");
    this[key] = text;
  }});
  assert.equal(first.sync.checkpoint(estate(52000)), true);
  assert.equal(first.view.backupIssue, "quota");
  assert.equal(storage[journal], durable);
  assert.equal(first.sync.checkpoint('{"version":19, "coins":'), false);
  await first.sync.flush();
  assert.equal(first.view.options.find(option => option.label === "This session").text, estate(52000));
  assert.equal(gateway.record.save_data, estate());
  blocked = false;
  await first.sync.flush();
  assert.equal(first.view.backupIssue, undefined);
  assert.equal(JSON.parse(storage[journal]).text, estate(52000));
  first.setOnline(true);
  await first.sync.flush();
  assert.equal(gateway.record.save_data, estate(52000));
  const reloaded = session(t, gateway, storage, "reload");
  await reloaded.sync.load();
  assert.deepEqual(reloaded.launched, [estate(52000)]);
});

test("blocked browser storage is distinguishable from a failed account write", async t => {
  const gateway = server(estate());
  const sync = new SunpatchSaves("a", "blocked", () => {
    throw new DOMException("Blocked", "SecurityError");
  }, gateway, () => true, view => { lastView = view; }, () => {});
  let lastView;
  t.after(() => sync.close());
  await sync.load();
  gateway.write = async () => { throw new Error("Network failed"); };
  assert.equal(sync.checkpoint(estate(53000)), true);
  await sync.flush();
  assert.equal(lastView.backupIssue, "access");
  assert.match(lastView.status, /sync failed/i);
  assert.equal(lastView.options.find(option => option.label === "This session").text, estate(53000));
  assert.equal(gateway.record.save_data, estate());
});

test("checkpoints larger than the server byte limit cannot replace a valid pending save", async t => {
  const first = session(t, server(estate()));
  await first.sync.load();
  assert.equal(first.sync.checkpoint(estate(51000)), true);
  const oversized = JSON.stringify({ ...JSON.parse(estate(52000)), note: "🌱".repeat(270000) });
  assert.ok(oversized.length < 1_048_576);
  assert.equal(first.sync.checkpoint(oversized), false);
  assert.equal(first.view.options.find(option => option.label === "This session").text, estate(51000));
});

test("successful account sync still reports when the offline mirror cannot be written", async t => {
  const gateway = server(estate());
  const storage = cache();
  Object.defineProperty(storage, "setItem", { value(key, value) {
    if (key.endsWith(":mirror")) throw new DOMException("Full", "QuotaExceededError");
    this[key] = value;
  }});
  const first = session(t, gateway, storage);
  await first.sync.load();
  assert.equal(first.view.backupIssue, "quota");
  first.sync.checkpoint(estate(54000));
  await first.sync.flush();
  assert.equal(first.view.status, "Saved to account");
  assert.equal(first.view.backupIssue, "quota");
  assert.equal(gateway.record.save_data, estate(54000));
});
