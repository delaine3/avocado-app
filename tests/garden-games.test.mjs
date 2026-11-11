import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transform } from "esbuild";

const source = readFileSync(new URL("../src/lib/garden-games.ts", import.meta.url), "utf8");
const compiled = transform(source, { loader: "ts", format: "esm" }).code;
const { GARDEN_GAMES, gameForHour, isGardenGameId, isGardenGameMode, gardenDate } =
  await import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));

test("every time period features its own game", () => {
  assert.equal(gameForHour(7), "seeds");
  assert.equal(gameForHour(14), "butterflies");
  assert.equal(gameForHour(18), "bunny");
  assert.equal(gameForHour(23), "fireflies");
  assert.equal(gameForHour(3), "fireflies");
});
test("only four known games and two modes are accepted", () => {
  assert.equal(GARDEN_GAMES.length, 4);
  for (const game of GARDEN_GAMES) assert.ok(isGardenGameId(game.id));
  assert.equal(isGardenGameId("worm"), false);
  assert.equal(isGardenGameMode("cozy"), true);
  assert.equal(isGardenGameMode("arcade"), true);
  assert.equal(isGardenGameMode("paid"), false);
});
test("garden day follows saved weather area timezone", () => {
  assert.equal(gardenDate(new Date("2026-11-11T23:30:00Z"), "Africa/Mbabane"), "2026-11-12");
});
