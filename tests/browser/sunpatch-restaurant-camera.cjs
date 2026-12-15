const assert = require("node:assert/strict");
const { mkdir, readFile } = require("node:fs/promises");
const { join, resolve } = require("node:path");
const { chromium, webkit } = require("playwright");

const engine = process.argv[2];
const shots = process.env.RESTAURANT_CAMERA_SCREENSHOTS;
const root = resolve(__dirname, "../../public/games/sunpatch-simple");
const origin = "http://sunpatch-camera.test";
const base = "/games/sunpatch-simple/";
const preview = base + "restaurant-camera/index.html";
const knownTypes = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", webp: "image/webp" };

async function run() {
  assert.ok(["chromium", "webkit"].includes(engine), "Specify chromium or webkit");
  const browser = await (engine === "webkit" ? webkit : chromium).launch({
    ...(engine === "chromium" && { args: ["--no-sandbox"] }),
    ...(process.env.BROWSER_PATH && { executablePath: process.env.BROWSER_PATH }),
  });

  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, deviceScaleFactor: 2, hasTouch: true });
    const errors = [];
    const loaded = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => errors.push(request.url()));
    page.on("response", response => {
      if (response.status() >= 400) errors.push(response.url());
      else if (response.url().endsWith(".webp")) loaded.push(response.url());
    });
    await page.route(origin + "/**", async route => {
      const path = new URL(route.request().url()).pathname;
      assert.ok(path.startsWith(base));
      const file = path.slice(base.length) + (path.endsWith("/") ? "index.html" : "");
      await route.fulfill({ body: await readFile(join(root, file)), contentType: knownTypes[file.split(".").at(-1)] });
    });
    await page.goto(origin + preview);
    const ready = "The guests are waiting for two plates at the pass.";
    const status = page.locator("#status");
    await page.waitForFunction(text => document.querySelector("#status").textContent === text, ready);
    const canvas = page.locator("canvas");

    const position = async (x, y, z = 0) => page.evaluate(async ({ x, y, z }) => {
      const { project, ROOM } = await import("./world.js");
      const corners = [
        project(0, 0, ROOM.wall), project(ROOM.width, 0, ROOM.wall),
        project(ROOM.width, ROOM.depth, -22), project(0, ROOM.depth, -22),
        project(0, ROOM.side, 128), project(0, 0, -22),
      ];
      const xList = corners.map(point => point.x);
      const yList = corners.map(point => point.y);
      const { x: left, y: top, width, height } = document.querySelector("canvas").getBoundingClientRect();
      const scale = Math.min((width - 20) / (Math.max(...xList) - Math.min(...xList)), (height - 20) / (Math.max(...yList) - Math.min(...yList)));
      const point = project(x, y, z);
      return [
        left + width / 2 + (point.x - (Math.max(...xList) + Math.min(...xList)) / 2) * scale,
        top + height / 2 + (point.y - (Math.max(...yList) + Math.min(...yList)) / 2) * scale,
      ];
    }, { x, y, z });

    const tap = async (x, y, z) => page.touchscreen.tap(...await position(x, y, z));
    const wait = text => page.waitForFunction(value => document.querySelector("#status").textContent === value, text);
    const fit = async () => assert.deepEqual(await page.evaluate(() => {
      return [document.documentElement.scrollWidth, document.documentElement.scrollHeight,
        [...document.querySelectorAll("header, canvas, footer")].every(element => {
          const { top, right, bottom, left } = element.getBoundingClientRect();
          return top >= 0 && left >= 0 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
        })];
    }), [page.viewportSize().width, page.viewportSize().height, true]);

    if (shots) await mkdir(shots, { recursive: true });
    await fit();
    assert.ok(loaded.some(url => url.endsWith("guest-3-seated.webp")));
    assert.ok(loaded.some(url => url.endsWith("guest-5-seated.webp")));
    await page.evaluate(() => { window.initialCanvas = document.querySelector("canvas"); });
    if (shots) await page.screenshot({ path: join(shots, engine + "-portrait.png") });

    const pathValid = await page.evaluate(async () => {
      const { dining, entry, passStop, route, walkable, project, ground, footprints } = await import("./world.js");
      const roundTrip = ground(...Object.values(project(421, 633)));
      const points = [entry, passStop, ...dining.map(table => ({ x: table.stopX, y: table.stopY }))];
      const routes = points.map((start, index) => [start, ...route(start, points[(index + 1) % points.length])]);
      return Math.hypot(roundTrip.x - entry.x, roundTrip.y - entry.y) < 1e-8 && footprints.length > 12
        && routes.every(path => path.length > 1 && path.every((point, index) => {
          if (!index) return walkable(point);
          const prior = path[index - 1];
          const count = Math.ceil(Math.hypot(point.x - prior.x, point.y - prior.y) / 5);
          return Array.from({ length: count }, (_, n) => (n + 1) / count)
            .every(t => walkable({ x: prior.x + (point.x - prior.x) * t, y: prior.y + (point.y - prior.y) * t }));
        }));
    });
    assert.ok(pathValid, "Projection and service routes should respect furniture collision geometry");

    await tap(274, 258, 122);
    await wait("Carrying cream pasta.");
    await tap(210, 396, 155);
    await wait("Cream pasta served.");
    await tap(365, 258, 122);
    await wait("Carrying kiwi cheesecake.");
    await page.setViewportSize({ width: 1080, height: 810 });
    await fit();
    assert.equal(await status.textContent(), "Carrying kiwi cheesecake.");
    if (shots) await page.screenshot({ path: join(shots, engine + "-landscape.png") });
    await tap(550, 392, 155);
    await wait("Both guests have been served.");
    assert.equal(await canvas.evaluate(node => node === window.initialCanvas), true);
    if (shots) await page.screenshot({ path: join(shots, engine + "-served.png") });
    await page.locator("#reset").tap();
    await wait(ready);
    await page.setViewportSize({ width: 390, height: 844 });
    await fit();
    const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
    assert.deepEqual(storage, [0, 0]);
    assert.deepEqual(errors, []);
    console.log(engine + " passed tablet portrait and landscape touch service, rotation, collision routes, restart and mobile layout");
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
