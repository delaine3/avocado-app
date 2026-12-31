const assert = require("node:assert/strict");
const { test } = require("node:test");
const { SunpatchSaves, saveSummary } = require("../src/lib/sunpatch-saves.ts");
const rules = require("../public/games/sunpatch-simple/core.js");

const prefix = "avolog-sunpatch-recovery:a:";
const legacy = "avolog-sunpatch-simple-a-v1";
const estate = (coins = 50000, version = 21) => JSON.stringify({
  version, coins, unlocked: 48, harvests: 300,
  plots: Array.from({ length: 48 }, () => ({ phase: "empty" })),
  retainedLegacyData: { home: "cottage", tractor: 75 },
});
const starter = JSON.stringify({ sunpatchNewFarm: true, version: 1, coins: 12, unlocked: 1, plots: [] });

function cache(seed = {}, limit = Infinity) {
  return Object.assign(Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) {
      if (Object.values({ ...this, [key]: value }).reduce((n, entry) => n + entry.length, 0) > limit)
        throw new DOMException("Full", "QuotaExceededError");
      this[key] = value;
    },
    removeItem(key) { delete this[key]; },
  }), seed);
}

function server(seed, version = 1) {
  const row = (text, revision, generation, operation = null, hasBackup = false) => ({
    save_data: text, revision, generation, last_operation: operation, has_backup: hasBackup,
    schema_version: JSON.parse(text).version, updated_at: new Date(1765000000000 + revision * 1000).toISOString(),
  });
  let record = seed ? row(seed, version, 0) : null;
  let backup;
  const writes = [];
  return {
    writes, get record() { return record; }, get backup() { return backup; },
    async read() { return record; },
    async write(request) {
      writes.push(request);
      if (request.operation === record?.last_operation) return record;
      if (request.revision !== (record?.revision ?? 0) || request.generation !== (record?.generation ?? 0)) return null;
      if (request.mode !== "save") backup = request.backup ?? record?.save_data ?? backup;
      record = row(request.mode === "reset" ? starter : request.text, request.revision + 1,
        request.generation + Number(request.mode !== "save"), request.operation, !!backup);
      return record;
    },
  };
}

function session(t, gateway, storage = cache(), id = "one", account = "a") {
  let view, launched = [], connected = true;
  const sync = new SunpatchSaves(account, id, () => storage, gateway, () => connected,
    next => { view = next; }, text => launched.push(text));
  t.after(() => sync.close());
  return { sync, launched, storage, setOnline(value) { connected = value; }, get view() { return view; } };
}

function recovery(sync) {
  const text = sync.recoveryExport();
  return text ? JSON.parse(text).sunpatchBackups ?? [text] : [];
}

test("migrates the exact original 48-bed save and loads it from a clean browser", async t => {
  const original = "  " + estate(50000, 19) + "\n";
  const gateway = server();
  const first = session(t, gateway, cache({ [legacy]: original }));
  await first.sync.load();
  assert.deepEqual(first.launched, [original]);
  assert.equal(gateway.record.save_data, original);
  assert.equal(first.storage[legacy], undefined);
  const other = session(t, gateway);
  await other.sync.load();
  assert.deepEqual(other.launched, [original]);
  assert.equal(rules.normalize(JSON.parse(original)).unlocked, 48);
});

test("a failed read neither creates a farm nor uploads an unverified local copy", async t => {
  const gateway = server(estate());
  gateway.read = async () => { throw new Error("Network failed"); };
  const blank = session(t, gateway);
  await blank.sync.load();
  assert.equal(blank.view.unavailable, true);
  assert.deepEqual(blank.launched, []);
  const local = session(t, gateway, cache({ [legacy]: estate(49000) }));
  await local.sync.load();
  assert.deepEqual(local.launched, [estate(49000)]);
  local.setOnline(false);
  local.sync.checkpoint(estate(51000));
  await local.sync.flush();
  assert.deepEqual(gateway.writes, []);
  assert.equal(local.sync.currentExport(), estate(51000));
});

test("acknowledged journals and legacy timestamped copies are pruned without removing unresolved progress", async t => {
  const raw = (text, at) => JSON.stringify({ text, at });
  const storage = cache({
    "avolog-plants": "unrelated",
    [prefix + "archive:one:1"]: raw(estate(), 1),
    [prefix + "archive:one:2"]: raw(estate(49000), 2),
    [prefix + "archive:one:3"]: raw(estate(49000), 3),
    [prefix + "pending:one"]: raw(estate(57000), 4),
    [prefix + "pending:old"]: raw(estate(), 4),
  });
  const gateway = server(estate());
  const current = session(t, gateway, storage);
  await current.sync.load();
  assert.deepEqual(current.launched, [estate()]);
  assert.ok(recovery(current.sync).includes(estate(57000)));
  assert.equal(Object.keys(storage).some(key => key.includes(":archive:") || key.includes(":pending:")), false);
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix + "safety:")).length, 2);
  assert.equal(storage["avolog-plants"], "unrelated");
  for (let i = 0; i < 15; i++) {
    current.sync.checkpoint(estate(58000 + i));
    await current.sync.flush();
  }
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix)).length, 3);
});

test("divergent local farm or unrelated ancestry never replaces the account automatically", async t => {
  const gateway = server(estate(40000));
  const local = session(t, gateway, cache({
    [legacy]: estate(90000),
    [prefix + "pending:foo"]: JSON.stringify({ text: estate(88000), at: 1, baseRevision: 1, baseUpdatedAt: "different lineage" }),
  }));
  await local.sync.load();
  assert.deepEqual(local.launched, [estate(40000)]);
  assert.deepEqual(gateway.writes, []);
  assert.deepEqual(new Set(recovery(local.sync)), new Set([estate(90000), estate(88000)]));
});

test("different devices cannot overwrite a newer farm and losing progress can be exported", async t => {
  const gateway = server(estate());
  const a = session(t, gateway);
  const b = session(t, gateway, cache(), "two");
  await Promise.all([a.sync.load(), b.sync.load()]);
  a.sync.checkpoint(estate(71000));
  b.sync.checkpoint(estate(61000));
  await a.sync.flush();
  await b.sync.flush();
  assert.equal(gateway.record.save_data, estate(71000));
  assert.equal(b.launched.at(-1), estate(71000));
  assert.ok(recovery(b.sync).includes(estate(61000)));
  assert.match(b.view.status, /Account farm opened/);
});

test("different tabs in one browser keep separate pending copies until acknowledgment", async t => {
  const gateway = server(estate()), storage = cache();
  const a = session(t, gateway, storage), b = session(t, gateway, storage, "two");
  await a.sync.load();
  await b.sync.load();
  a.sync.checkpoint(estate(71000)); b.sync.checkpoint(estate(61000));
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix + "work:")).length, 2);
  await a.sync.flush();
  await b.sync.flush();
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix + "work:")).length, 0);
  assert.ok(recovery(b.sync).includes(estate(61000)));
});

test("offline progress survives reload and reconnects without touching an unrelated account", async t => {
  const gateway = server(estate()), storage = cache({ [legacy.replace("-a-", "-b-")]: estate(99000) });
  const a = session(t, gateway, storage);
  await a.sync.load();
  const read = gateway.read;
  gateway.read = async () => { throw new Error("Offline"); };
  a.setOnline(false);
  a.sync.checkpoint(estate(61000));
  a.sync.close();
  const reload = session(t, gateway, storage, "reload");
  await reload.sync.load();
  assert.deepEqual(reload.launched, [estate(61000)]);
  gateway.read = read;
  await reload.sync.flush(true);
  assert.equal(gateway.record.save_data, estate(61000));
  assert.equal(storage[legacy.replace("-a-", "-b-")], estate(99000));
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix + "work:")).length, 0);
});

test("a lost response followed by a newer checkpoint uses the committed operation on reload", async t => {
  const gateway = server(estate()), storage = cache();
  const a = session(t, gateway, storage);
  await a.sync.load();
  const write = gateway.write;
  gateway.write = async request => { await write(request); throw new Error("Connection closed after commit"); };
  a.sync.checkpoint(estate(61000));
  await a.sync.flush();
  assert.equal(gateway.record.save_data, estate(61000));
  a.sync.checkpoint(estate(62000));
  a.sync.close();
  gateway.write = write;
  const reload = session(t, gateway, storage, "reload");
  await reload.sync.load();
  assert.deepEqual(reload.launched, [estate(62000)]);
  assert.equal(gateway.record.revision, 3);
  assert.equal(gateway.writes.length, 2);
});

test("a failed write never clears the journal before the account acknowledges the save", async t => {
  const gateway = server(estate()), storage = cache();
  const a = session(t, gateway, storage);
  await a.sync.load();
  const write = gateway.write;
  gateway.write = async () => { throw new Error("Server unavailable"); };
  a.sync.checkpoint(estate(61000));
  await a.sync.flush();
  assert.equal(gateway.record.save_data, estate());
  assert.ok(Object.values(storage).some(value => value.includes("61000")));
  gateway.write = write;
  await a.sync.flush();
  assert.equal(gateway.record.save_data, estate(61000));
  assert.equal(Object.keys(storage).filter(key => key.startsWith(prefix + "work:")).length, 0);
});

test("reset commits and protects the latest mature farm even when browser storage is full", async t => {
  const unrelated = "t".repeat(8192);
  const storage = cache({ "avolog-plants": unrelated, "avolog-photos": "photo", "avolog-care": "care" }, unrelated.length + 9);
  const gateway = server(estate());
  const a = session(t, gateway, storage);
  await a.sync.load();
  a.sync.checkpoint(estate(61000));
  assert.equal(a.sync.currentExport(), estate(61000));
  assert.match(a.view.status, /Saving to your account/);
  assert.equal(await a.sync.replace("reset", null), null);
  assert.equal(gateway.backup, estate(61000));
  assert.equal(gateway.record.generation, 1);
  assert.equal(gateway.record.save_data, starter);
  assert.deepEqual(a.launched, [estate(), null]);
  assert.equal(storage["avolog-plants"], unrelated);
  assert.equal(storage["avolog-photos"], "photo");
  assert.equal(storage["avolog-care"], "care");
  const after = session(t, gateway, storage, "after");
  await after.sync.load();
  assert.deepEqual(after.launched, [null]);
});

test("a stale tab and an old browser journal cannot resurrect a reset estate", async t => {
  const gateway = server(estate());
  const a = session(t, gateway);
  const b = session(t, gateway, cache(), "stale");
  await a.sync.load(); await b.sync.load();
  b.setOnline(false); b.sync.checkpoint(estate(72000));
  assert.equal(await a.sync.replace("reset", null), null);
  b.setOnline(true);
  await b.sync.flush();
  assert.equal(gateway.record.save_data, starter);
  assert.equal(b.launched.at(-1), null);
  const oldStorage = cache({ [legacy]: estate(99000) });
  const oldBrowser = session(t, gateway, oldStorage);
  await oldBrowser.sync.load();
  assert.deepEqual(oldBrowser.launched, [null]);
  assert.equal(gateway.writes.filter(write => write.mode === "save" && write.generation === 1).length, 0);
});

test("lost reset responses are reconciled without a second reset or replacing the backup", async t => {
  const gateway = server(estate());
  const a = session(t, gateway);
  await a.sync.load();
  const write = gateway.write;
  gateway.write = async request => { await write(request); throw new Error("Response was lost"); };
  assert.equal(await a.sync.replace("reset", null), null);
  assert.equal(gateway.record.generation, 1);
  assert.equal(gateway.backup, estate());
  assert.equal(gateway.writes.length, 1);
});

test("export and import restore older compatible saves and back up the pre-import farm", async t => {
  const old = estate(53000, 19), gateway = server(old);
  const a = session(t, gateway);
  await a.sync.load();
  assert.equal(a.sync.currentExport(), old);
  assert.equal(await a.sync.replace("reset", null), null);
  assert.equal(await a.sync.replace("import", old), null);
  assert.equal(gateway.record.save_data, old);
  assert.equal(gateway.backup, starter);
  assert.equal(rules.normalize(JSON.parse(a.launched.at(-1))).version, 21);
  assert.match(await a.sync.replace("import", '{"version":21,"coins":1,"unlocked":48,"plots":[]}'), /compatible/);
  assert.match(await a.sync.replace("import", estate(12, 500)), /compatible/);
  assert.equal(gateway.writes.length, 2);
});

test("oversized and malformed checkpoints leave the current recoverable save intact", async t => {
  const gateway = server(estate()), a = session(t, gateway);
  await a.sync.load();
  a.sync.checkpoint(estate(55000));
  assert.equal(a.sync.checkpoint(estate() + " ".repeat(1_048_576)), false);
  assert.equal(a.sync.checkpoint('{"version":21}'), false);
  assert.equal(a.sync.currentExport(), estate(55000));
  assert.equal(saveSummary(estate().replace('"phase":"empty"', "true")), null);
  assert.equal(saveSummary(JSON.stringify({...JSON.parse(estate()),sunpatchNewFarm:true})),null);
});

test("a browser with no free storage keeps a divergent checkpoint exportable during later gameplay", async t => {
  const gateway = server(estate()), full = cache({ plants: "full" }, 4);
  const author = session(t, gateway), stale = session(t, gateway, full, "stale");
  await author.sync.load(); await stale.sync.load();
  author.sync.checkpoint(estate(71000));
  stale.sync.checkpoint(estate(61000));
  await author.sync.flush(); await stale.sync.flush();
  assert.ok(recovery(stale.sync).includes(estate(61000)));
  stale.sync.checkpoint(estate(72000));
  await stale.sync.flush();
  assert.ok(recovery(stale.sync).includes(estate(61000)));
  assert.equal(gateway.record.save_data, estate(72000));
  assert.equal(full.plants, "full");
});

test("a malformed account payload remains exportable and can be intentionally replaced", async t => {
  const malformed = '{"version":19,"coins":100,"unlocked":48,"plots":[]}';
  const gateway = server(malformed), victim = session(t, gateway);
  await victim.sync.load();
  assert.equal(victim.view.unavailable, true);
  assert.deepEqual(victim.launched, []);
  assert.deepEqual(recovery(victim.sync), [malformed]);
  assert.equal(await victim.sync.replace("reset", null), null);
  assert.equal(gateway.backup, malformed);
  assert.deepEqual(victim.launched, [null]);
});


test("unique legacy recovery exports survive migration when the bounded cache has no spare slot", async t => {
  const gateway = server(estate());
  const entries = Object.fromEntries([1, 2, 3, 4].map(index =>
    [prefix + "archive:old:" + index, JSON.stringify({ at: index, text: estate(49000 + index) })]));
  const a = session(t, gateway, cache(entries));
  await a.sync.load();
  assert.equal(Object.keys(a.storage).filter(key => key.startsWith(prefix + "safety:")).length, 2);
  assert.deepEqual(new Set(recovery(a.sync)), new Set([1, 2, 3, 4].map(index => estate(49000 + index))));
  a.sync.checkpoint(estate(55000));
  await a.sync.flush();
  assert.equal(Object.keys(a.storage).filter(key => key.startsWith(prefix + "archive:")).length, 2);
});

test("one confirmed reset waits for an in-flight autosave and protects the acknowledged farm", async t => {
  const gateway = server(estate()), a = session(t, gateway);
  await a.sync.load();
  const write = gateway.write;
  let releaseAutosave, entered;
  const requested = new Promise(resolve => { entered = resolve; });
  gateway.write = async request => {
    if (request.mode === "save") {
      entered();
      await new Promise(resolve => { releaseAutosave = resolve; });
    }
    return write(request);
  };
  a.sync.checkpoint(estate(61000));
  const saving = a.sync.flush();
  await requested;
  const reset = a.sync.replace("reset", null);
  releaseAutosave();
  await saving;
  assert.equal(await reset, null);
  assert.equal(gateway.backup, estate(61000));
  assert.equal(gateway.record.generation, 1);
  assert.deepEqual(gateway.writes.map(write => write.mode), ["save", "reset"]);
});

test("reset protects the latest account edit when another tab saved after the local baseline", async t => {
  const gateway = server(estate()), a = session(t, gateway), b = session(t, gateway, cache(), "other");
  await a.sync.load(); await b.sync.load();
  b.sync.checkpoint(estate(66000));
  await b.sync.flush();
  assert.equal(await a.sync.replace("reset", null), null);
  assert.equal(gateway.backup, estate(66000));
  assert.equal(gateway.record.generation, 1);
});


test("keeps archived recovery available without flagging a healthy account save", async t => {
  const archived = estate(42000);
  const saved = session(t, server(estate()), cache({
    [prefix + "archive:test"]: JSON.stringify({ text: archived, at: 1 }),
  }));
  await saved.sync.load();
  assert.equal(saved.view.status, "Farm saved");
  assert.equal(saved.view.exportAvailable, true);
  assert.equal(saved.view.needsBackup, undefined);
  assert.ok(recovery(saved.sync).includes(archived));
});

test("only unsafe offline changes need the backup warning", async t => {
  for (const [storage, needsBackup] of [[cache(), false], [cache({}, 0), true]]) {
    const saved = session(t, server(estate()), storage);
    await saved.sync.load();
    saved.setOnline(false);
    assert.equal(saved.sync.checkpoint(estate(50123)), true);
    assert.equal(Boolean(saved.view.needsBackup), needsBackup);
    if (needsBackup) assert.ok(recovery(saved.sync).includes(estate(50123)));
  }
});

test("a newer checkpoint survives reload when the preceding write commits but its response is lost", async t => {
  const gateway = server(estate());
  const persist = gateway.write.bind(gateway);
  let reject;
  let started;
  const inFlight = new Promise(resolve => { started = resolve; });
  gateway.write = async request => {
    const committed = await persist(request);
    if (request.text !== estate(51000)) return committed;
    await new Promise((resolve, fail) => { reject = fail; started(); });
    return committed;
  };
  const first = session(t, gateway);
  await first.sync.load();
  first.sync.checkpoint(estate(51000));
  const flush = first.sync.flush();
  await inFlight;
  first.sync.checkpoint(estate(52000));
  const journal = JSON.parse(first.storage[prefix + "work:0"]);
  assert.equal(journal.operation, undefined);
  assert.equal(journal.continuesOperation, gateway.record.last_operation);
  assert.equal(gateway.record.save_data, estate(51000));
  first.sync.close();
  reject(new Error("Response lost"));
  await flush;

  const second = session(t, gateway, first.storage, "second");
  await second.sync.load();
  assert.deepEqual(second.launched, [estate(52000)]);
  assert.equal(gateway.record.save_data, estate(52000));
  assert.equal(second.view.needsBackup, undefined);
});

test("reset cancels a stalled save and backs up pending progress with the browser quota exhausted", async t => {
  const gateway = server(estate());
  const a = session(t, gateway, cache({}, 0));
  await a.sync.load();
  const commit = gateway.write.bind(gateway);
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  gateway.write = (request, signal) => {
    if (request.mode === "reset") return commit(request);
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("save canceled")), { once: true });
      enter();
    });
  };
  a.sync.checkpoint(estate(61000));
  const saving = a.sync.flush();
  await entered;
  assert.equal(await a.sync.replace("reset", null), null);
  await saving;
  assert.equal(gateway.backup, estate(61000));
  const reloaded = session(t, gateway, cache({}, 0), "reload");
  await reloaded.sync.load();
  assert.deepEqual(reloaded.launched, [null]);
});

test("one confirmed reset retries an ordinary revision conflict but stops at a replacement", async t => {
  for (const competing of ["save", "import"]) {
    const gateway = server(estate());
    const a = session(t, gateway);
    await a.sync.load();
    const commit = gateway.write.bind(gateway);
    const replacements = [];
    gateway.write = async request => {
      replacements.push(request);
      if (replacements.length === 1) await commit({
        ...request, operation: crypto.randomUUID(), mode: competing, text: estate(62500),
      });
      return commit(request);
    };
    const outcome = await a.sync.replace("reset", null);
    if (competing === "import") {
      assert.match(outcome, /Review it before replacing/);
      assert.equal(replacements.length, 1);
      assert.equal(gateway.record.save_data, estate(62500));
    } else {
      assert.equal(outcome, null);
      assert.equal(replacements.length, 2);
      assert.equal(replacements[0].operation, replacements[1].operation);
      assert.equal(replacements[1].revision, 2);
      assert.equal(replacements[1].backup, undefined);
      assert.equal(gateway.backup, estate(62500));
      assert.equal(gateway.record.save_data, starter);
    }
  }
});

test("a confirmed reset invalidates the previous offline mirror when caching the reset fails", async t => {
  const gateway = server(estate());
  const storage = cache();
  const first = session(t, gateway, storage);
  await first.sync.load();
  assert.ok(storage.getItem(prefix + "mirror"));
  Object.defineProperty(storage, "setItem", {
    value() { throw new DOMException("Quota", "QuotaExceededError"); },
  });
  assert.equal(await first.sync.replace("reset", null), null);
  assert.equal(storage.getItem(prefix + "mirror"), null);

  const read = gateway.read;
  gateway.read = async () => { throw new Error("Offline"); };
  const reload = session(t, gateway, storage, "reload");
  await reload.sync.load();
  assert.deepEqual(reload.launched, []);
  assert.equal(reload.view.unavailable, true);
  gateway.read = read;
  await reload.sync.load();
  assert.deepEqual(reload.launched, [null]);
  assert.equal(gateway.backup, estate());
});

test("a capture exception reports failure and permits another reset", async t => {
  const gateway = server(estate()), a = session(t, gateway);
  await a.sync.load();
  assert.match(await a.sync.replace("reset", null, { capture() { throw new Error("Frame unavailable"); } }), /capture a backup/);
  assert.equal(gateway.writes.length, 0);
  assert.equal(await a.sync.replace("reset", null), null);
});

test("only the final capture is accepted while reset waits for its authoritative response", async t => {
  const gateway = server(estate()), a = session(t, gateway);
  await a.sync.load();
  const write = gateway.write.bind(gateway);
  let release, started;
  const ready = new Promise(resolve => { started = resolve; });
  gateway.write = async request => {
    await new Promise(resolve => { release = resolve; started(); });
    return write(request);
  };
  const stages = [];
  const reset = a.sync.replace("reset", null, {
    capture: () => a.sync.checkpoint(estate(61000)),
    stage: stage => stages.push(stage),
  });
  await ready;
  a.sync.checkpoint(estate(62000));
  assert.equal(a.sync.currentExport(), estate(61000));
  await a.sync.flush();
  assert.equal(gateway.writes.length, 0);
  release();
  assert.equal(await reset, null);
  assert.equal(gateway.backup, estate(61000));
  assert.deepEqual(stages, ["checking", "committing"]);
});

test("a lost reset response and failed verification keep the original backup across reload and retry", async t => {
  const gateway = server(estate()), a = session(t, gateway);
  const read = gateway.read.bind(gateway), write = gateway.write.bind(gateway);
  let unavailable = false;
  gateway.read = async () => {
    if (unavailable) throw new Error("Offline");
    return read();
  };
  gateway.write = async request => {
    await write(request);
    unavailable = true;
    throw new Error("Response lost");
  };
  await a.sync.load();
  assert.match(await a.sync.replace("reset", null), /did not confirm/);
  assert.equal(gateway.backup, estate());
  a.sync.close();
  unavailable = false;
  gateway.write = write;
  const reload = session(t, gateway, a.storage, "reload");
  await reload.sync.load();
  assert.deepEqual(reload.launched, [null]);
  assert.equal(await reload.sync.replace("reset", null), null);
  assert.equal(gateway.writes.length, 1);
  assert.equal(gateway.backup, estate());
});

test("a reset can cancel initial loading and start a new farm without a browser save", async t => {
  const gateway = server(), a = session(t, gateway);
  const read = gateway.read.bind(gateway);
  let entered;
  const stalled = new Promise(resolve => { entered = resolve; });
  gateway.read = (intent, signal) => intent === "replace" ? read() : new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("load canceled")), { once: true });
    entered();
  });
  const loading = a.sync.load();
  await stalled;
  assert.equal(await a.sync.replace("reset", null), null);
  await loading;
  assert.equal(gateway.record.generation, 1);
  assert.deepEqual(a.launched, [null]);
});


test("managed grocery checkpoint preserves multiple delivery boxes, grades, gold and purchased equipment", async t => {
  require("../public/games/sunpatch-simple/market-core.js");
  require("../public/games/sunpatch-simple/bakery-core.js");
  const f=rules.initial(),g=rules.grocery,p=rules.production;
  f.unlocked=48;f.coins=50000;
  f.market.stock.flour=12;p.add(f,"market","flour",{premium:4});
  assert.ok(g.buy(f).ok);assert.ok(g.build(f,"cold").ok);
  const {dispatch}=require("../scripts/sunpatch-grocery-test-helpers.cjs");
  assert.ok(dispatch(rules,f,"flour","market",true).ok);
  assert.ok(g.handleBox(f,"unload").ok);assert.ok(g.handleBox(f,"drop").ok);
  const text=JSON.stringify(f),gateway=server(estate()),client=session(t,gateway);
  assert.ok(saveSummary(text));await client.sync.load();
  assert.ok(client.sync.checkpoint(text));await client.sync.flush();
  assert.equal(client.view.status,"Farm saved");assert.equal(client.view.needsBackup,undefined);
  const restored=rules.normalize(JSON.parse(gateway.record.save_data));
  assert.equal(restored.coins,f.coins);assert.equal(restored.unlocked,48);
  assert.equal(restored.grocery.shelves[1].type,"cold");assert.equal(g.allBoxes(restored).length,2);
  assert.equal(p.stockBalance(restored,"grocery-transit","flour").total,12);
  assert.equal(p.grades(restored,"grocery-transit","flour").premium,4);
  assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
  assert.ok(g.handleBox(restored,"unload").ok);assert.ok(g.handleBox(restored,"drop").ok);
  assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
  assert.equal(p.stockBalance(restored,"grocery","flour").total,12);
  assert.equal(p.stockBalance(restored,"grocery-transit","flour").total,0);
  assert.ok(client.sync.checkpoint(JSON.stringify(restored)));await client.sync.flush();
  assert.equal(client.view.status,"Farm saved");assert.equal(client.view.needsBackup,undefined);
  assert.equal(rules.normalize(JSON.parse(gateway.record.save_data)).grocery.shelves[0].qty,12);
});

test("opening the same save connection repeatedly starts one sync session",async t=>{
 const gateway=server(estate());
 const read=gateway.read;
 let reads=0;
 gateway.read=()=>{reads++;return read();};
 const {sync,launched}=session(t,gateway);
 sync.connect();
 sync.connect();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reads,1);
 assert.equal(launched.length,1);
});


test("an oversize checkpoint stays exportable and clears its warning after a valid checkpoint",async t=>{
  const gateway=server(estate()),tab=session(t,gateway);
  await tab.sync.load();
  const next=estate(51000);
  assert.equal(tab.sync.checkpoint(next),true);
  const oversized=JSON.stringify({...JSON.parse(next),legacyHistory:"x".repeat(1_048_576)});
  assert.equal(tab.sync.checkpoint(oversized),false);
  assert.equal(tab.view.needsBackup,true);
  assert.equal(tab.sync.currentExport(),next);
  assert.ok(recovery(tab.sync).includes(oversized));
  assert.equal(tab.sync.checkpoint(next),true);
  assert.equal(tab.view.needsBackup,undefined);
  await tab.sync.flush();
  assert.equal(tab.view.status,"Farm saved");
  assert.equal(gateway.record.save_data,next);
});
