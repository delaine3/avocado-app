const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const game = path.resolve(__dirname, "../public/games/sunpatch-simple");
const rules = require(path.join(game, "core.js"));
const { setup } = require("./sunpatch-wallet-dom.cjs");

test("shared wallet survives repeated content replacement, updates and closure", () => {
  const { polish, document, home, box, count, delta, open, flush } = setup(path.join(game, "polish.js"));
  polish.wallet(50000);
  const dialog = open();
  flush(dialog);
  for (let i = 0; i < 5; i++) {
    polish.replaceDialogContent(dialog, '<header class="sunpatch-dialog-bar"><h2>Facility</h2></header>');
    polish.wallet(50000 - i);
    assert.equal(document.getElementById("farmWallet"), box);
    assert.equal(document.getElementById("walletDelta"), delta);
    assert.equal(box.querySelector("#coin"), count);
    assert.equal(count.textContent, (50000 - i).toLocaleString());
    assert.ok(dialog.contains(box) && dialog.contains(delta));
  }
  box.remove(); delta.remove(); count.remove();
  polish.wallet(49996);
  assert.equal(box.querySelector("#coin"), count);
  assert.ok(dialog.contains(box) && dialog.contains(delta));
  dialog.open = false; flush(dialog);
  assert.ok(home.contains(box) && home.contains(delta));
});

test("purchase, duplicate purchase, upgrade and save restore preserve gold and progress", () => {
  const farm = rules.initial();
  farm.unlocked = 24;
  farm.coins = 100000;
  assert.equal(rules.grocery.buy(farm).ok, true);
  assert.equal(farm.coins, 86000);
  assert.equal(rules.grocery.buy(farm).ok, false);
  assert.equal(farm.coins, 86000);
  assert.equal(rules.grocery.buy(farm, true).ok, true);
  assert.equal(farm.coins, 60000);
  farm.grocery.backroom.butter = 7;
  const restored = rules.normalize(JSON.parse(JSON.stringify(farm)));
  assert.equal(restored.grocery.level, 2);
  assert.equal(restored.grocery.shelves.length, farm.grocery.shelves.length);
  assert.equal(restored.coins, 60000);
  assert.equal(restored.grocery.backroom.butter, 7);
  assert.equal(rules.grocery.buy(restored).ok, false);
  assert.equal(restored.coins, 60000);
  assert.deepEqual(restored.ledger, farm.ledger);
});

const chrome = [process.env.CHROME_BIN, "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome", "/opt/google/chrome/chrome"].find(p =>
    p && fs.existsSync(p) && spawnSync(p, ["--version"], { timeout: 5000 }).status === 0);
test("real browser preserves wallet through repeated facility renders", {
  skip: !chrome && "Set CHROME_BIN to run the browser regression"
}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sunpatch-wallet-"));
  try {
    const url = p => pathToFileURL(p).href;
    const scripts = [path.join(game, "grocery-core.js"),
      path.join(game, "confectionery-core.js"), path.join(game, "logistics-core.js"), path.join(game, "bakery-art.js"),
      path.join(__dirname, "sunpatch-wallet-browser-fixture.js"),
      path.join(game, "polish.js"), path.join(game, "grocery-ui.js")];
    const html = '<!doctype html><html><body><div id="farmDay"><span>Day 1</span></div>' +
      '<div id="walletHome"><span id="walletDelta" hidden></span><div id="farmWallet"><span id="coin">50000</span></div></div>' +
      scripts.map(p => '<script src="' + url(p) + '"></script>').join("") +
      '<pre id="result">pending</pre></body></html>';
    const file = path.join(dir, "test.html");
    fs.writeFileSync(file, html);
    const run = spawnSync(chrome, ["--headless", "--no-sandbox", "--disable-gpu",
      "--disable-dev-shm-usage", "--allow-file-access-from-files", "--user-data-dir=" + path.join(dir, "profile"),
      "--virtual-time-budget=3000", "--dump-dom", url(file)], { encoding: "utf8", timeout: 30000, maxBuffer: 4000000 });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /<pre id="result">PASS<\/pre>/, run.stdout.slice(-4000));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
