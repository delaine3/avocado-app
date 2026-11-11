import test from "node:test";
import assert from "node:assert/strict";
import { GARDEN_GAMES, gameForHour, isGardenGameId, isGardenGameMode, gameForAnimal, animalForGame, gardenDate } from "../src/lib/garden-games.ts";

test("every time period features its own game", () => {
  assert.equal(gameForHour(7), "rooster");
  assert.equal(gameForHour(14), "butterflies");
  assert.equal(gameForHour(18), "bunny");
  assert.equal(gameForHour(23), "fireflies");
  assert.equal(gameForHour(3), "fireflies");
});
test("eight distinct animal games and two modes are accepted", () => {
  assert.equal(GARDEN_GAMES.length, 8);
  for (const game of GARDEN_GAMES) { assert.ok(isGardenGameId(game.id)); assert.equal(gameForAnimal(game.kind), game.id); assert.equal(animalForGame(game.id), game.kind); }
  assert.equal(isGardenGameId("worm"), false);
  assert.equal(isGardenGameMode("cozy"), true);
  assert.equal(isGardenGameMode("arcade"), true);
  assert.equal(isGardenGameMode("paid"), false);
});
test("garden day follows saved weather area timezone", () => {
  assert.equal(gardenDate(new Date("2026-11-11T23:30:00Z"), "Africa/Mbabane"), "2026-11-12");
});
