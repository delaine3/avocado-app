// Start a static server at public/ and run this script with Playwright available.
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { chromium, webkit } = require("playwright");

const route = process.env.SAND_URL || "http://127.0.0.1:3000/games/sunpatch-simple/sugarworks-sand/index.html";
const shots = process.env.SAND_SCREENSHOTS;
const winning = [0, 2, 4, 1, 8, 6, 5, 12, 3, 10, 9, 7, 11, 13, 14, 15, 16];
const losing = [3, 7, 11, 14, 15];
const engine = process.argv[2];
if (!["webkit", "chromium"].includes(engine)) throw new Error("Specify webkit or chromium.");

async function check() {
  const browser = await (engine === "webkit" ? webkit : chromium).launch({
    ...(engine === "chromium" && { args: ["--no-sandbox"] }),
    ...(process.env.BROWSER_PATH && { executablePath: process.env.BROWSER_PATH }),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => errors.push(request.url() + " failed"));
    page.on("response", response => { if (response.status() >= 400) errors.push(response.url() + " " + response.status()); });
    await page.goto(route);
    const tap = id => page.locator('[data-bin="' + id + '"]').tap({ timeout: 6000 });
    const wait = state => page.waitForFunction(value => document.querySelector(".sugar-sand").dataset.state === value, state);
    const rest = () => page.waitForFunction(() => document.querySelector(".sugar-sand").dataset.state !== "running");
    const screenshot = name => shots && page.screenshot({ path: shots + "/" + engine + "-" + name + ".png" });
    const fit = async () => assert.deepEqual(await page.evaluate(() => {
      const selectors = ["canvas", "#belt", "#queue", "#total", "#status", "#undo", "#restart",
        ...Array.from(document.querySelectorAll("#queue button:not([hidden])"), button => '[data-bin="' + button.dataset.bin + '"]')];
      const overflow = [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight];
      const clipped = selectors.filter(selector => {
        const bounds = document.querySelector(selector).getBoundingClientRect();
        return bounds.width <= 1 || bounds.height <= 1 || bounds.bottom > innerHeight + 1 ||
          bounds.right > innerWidth + 1 || bounds.x < -1 || bounds.y < -1;
      });
      return { overflow: overflow.map(value => Math.max(value, 0)), clipped };
    }), { overflow: [0, 0], clipped: [] });

    await wait("ready");
    await fit();
    if (shots) await mkdir(shots, { recursive: true });
    await page.waitForFunction(() => Array.from(document.querySelectorAll("#queue img")).every(img => "loaded" in img.dataset));
    assert.match(await page.locator(".room-art").evaluate(node => getComputedStyle(node).backgroundImage), /sugarworks-interior\.webp/);
    assert.match(await page.locator(".conveyor").evaluate(node => getComputedStyle(node).backgroundImage), /conveyor\.webp/);
    await screenshot("portrait-initial");
    const original = await page.evaluate(() => {
      window.originalCanvas = document.querySelector("canvas");
      return window.originalCanvas.toDataURL();
    });
    assert.equal(await page.locator("#queue button:not([hidden])").count(), 17);
    // Canvas taps have no gameplay effect. The first pair of container taps overlap a live run.
    await page.locator("canvas").tap();
    assert.equal(await page.locator(".sugar-sand").getAttribute("data-state"), "ready");
    await tap(0);
    await page.waitForFunction(() => Number(document.querySelector(".sugar-sand").dataset.flight) > 0);
    await tap(2);
    assert.equal(await page.locator(".sugar-sand").getAttribute("data-active"), "2");
    await page.waitForFunction(() => {
      const bin = document.querySelector('[data-container="0"]');
      return Number(bin.getAttribute("aria-valuenow")) > 0 && bin.querySelector("img").dataset.loaded === "";
    });
    await screenshot("portrait-collecting");
    await page.waitForFunction(() => {
      const first = document.querySelector('[data-container="0"]');
      const second = document.querySelector('[data-container="2"]');
      return first.dataset.place === "leaving" && second.style.getPropertyValue("--position") === "0";
    });
    const advance = await page.locator('[data-container="2"]').evaluate(bin => getComputedStyle(bin).transitionDuration);
    assert.notEqual(advance, "0s");
    await page.locator("#undo").tap();
    assert.equal(await page.locator('[data-bin="2"]').isVisible(), true);
    await page.locator("#undo").tap();
    assert.equal(await page.evaluate(() => document.querySelector("canvas") === window.originalCanvas), true);
    assert.equal(await page.locator("canvas").evaluate(canvas => canvas.toDataURL()), original);

    // Exercise a genuine deadlock and recover without reloading, then win entirely via touch controls.
    for (const id of losing) await tap(id);
    await wait("blocked");
    assert.match(await page.locator("#status").textContent(), /Undo or restart/);
    await page.locator("#undo").tap();
    await rest();
    await page.locator("#restart").tap();
    await wait("ready");
    assert.equal(await page.locator("canvas").evaluate(canvas => canvas.toDataURL()), original);

    await page.evaluate(() => {
      let previous;
      let frame;
      let measuring = false;
      const samples = [];
      function sample(time) {
        if (document.querySelector(".sugar-sand").dataset.state === "running") {
          if (measuring) samples.push(time - previous);
          measuring = true;
        } else measuring = false;
        previous = time;
        frame = requestAnimationFrame(sample);
      }
      frame = requestAnimationFrame(sample);
      window.collectFrameTimes = () => {
        cancelAnimationFrame(frame);
        return samples;
      };
    });
    for (const id of winning) {
      await tap(id);
      await rest();
      assert.notEqual(await page.locator(".sugar-sand").getAttribute("data-state"), "blocked");
    }
    await wait("won");
    assert.equal(await page.locator("#total").evaluate(progress => progress.value), 100);
    assert.equal(await page.locator('[data-place="active"]').count(), 0);
    const times = await page.evaluate(() => window.collectFrameTimes());
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * .95)];
    const fps = 1000 * times.length / times.reduce((sum, time) => sum + time, 0);
    assert.ok(times.length > 100, "Expected sustained measured simulation frames.");

    await page.setViewportSize({ width: 1180, height: 820 });
    await page.locator("#restart").tap();
    await wait("ready");
    await fit();
    await screenshot("landscape-initial");
    await tap(0);
    await page.waitForFunction(() => Number(document.querySelector(".sugar-sand").dataset.flight) > 0);
    await fit();
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, ""]);
    assert.deepEqual(errors, []);
    // The view remains playable even if the room, belt or collection art fails to load.
    const fallback = await browser.newPage({ viewport: { width: 820, height: 1180 }, hasTouch: true });
    await fallback.route(/sugarworks-interior\.webp|conveyor\.webp|containers\/pink\//, request => request.abort());
    await fallback.goto(route);
    await fallback.locator('[data-bin="0"] img[data-missing]').waitFor({ state: "attached" });
    assert.equal(await fallback.locator('[data-bin="0"] .fallback').isVisible(), true);
    await fallback.locator('[data-bin="0"]').tap();
    await fallback.waitForFunction(() => {
      const bin = document.querySelector('[data-container="0"]');
      return Number(bin.getAttribute("aria-valuenow")) > 0 && bin.querySelector("img").hasAttribute("data-missing");
    });
    assert.equal(await fallback.locator('[data-container="0"] .fallback').isVisible(), true);
    await fallback.close();
    console.log(engine + " " + browser.version() + " · " + times.length + " active frame intervals · " +
      fps.toFixed(1) + " FPS average · " + p95.toFixed(1) + " ms p95 · " + times.at(-1).toFixed(1) + " ms max");
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
