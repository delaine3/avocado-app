import test from "node:test";
import assert from "node:assert/strict";
import { GARDEN_GAMES, gameForHour, isGardenGameId, isGardenGameMode, gameForAnimal, animalForGame, gardenDate, arcadeXpForScore, arcadeXpFromRecords, arcadeMedal, GARDEN_DECORATIONS } from "../src/lib/garden-games.ts";

test("every time period features its own game", () => {
  assert.equal(gameForHour(7), "rooster");
  assert.equal(gameForHour(14), "butterflies");
  assert.equal(gameForHour(18), "bunny");
  assert.equal(gameForHour(23), "fireflies");
  assert.equal(gameForHour(3), "fireflies");
});
test("eight distinct animal games and only arcade mode are accepted", () => {
  assert.equal(GARDEN_GAMES.length, 8);
  for (const game of GARDEN_GAMES) { assert.ok(isGardenGameId(game.id)); assert.equal(gameForAnimal(game.kind), game.id); assert.equal(animalForGame(game.id), game.kind); }
  assert.equal(isGardenGameId("worm"), false);
  assert.equal(isGardenGameMode("cozy"), false);
  assert.equal(isGardenGameMode("arcade"), true);
  assert.equal(isGardenGameMode("paid"), false);
});
test("garden day follows saved weather area timezone", () => {
  assert.equal(gardenDate(new Date("2026-11-11T23:30:00Z"), "Africa/Mbabane"), "2026-11-12");
});

test("each arcade game teaches the rules in a short example", () => {
  for (const game of GARDEN_GAMES) {
    assert.ok(game.description.length >= 15);
    assert.ok(game.example.length >= 4);
  }
});
test("arcade XP rewards personal bests only and cannot be farmed", () => {
  assert.equal(arcadeXpForScore(0), 0);
  assert.equal(arcadeXpForScore(12), 48);
  assert.equal(arcadeXpForScore(200), 100);
  assert.equal(arcadeXpFromRecords([
    {game_id:"bunny",mode:"arcade",best_score:12},
    {game_id:"bunny",mode:"arcade",best_score:9},
    {game_id:"fox",mode:"arcade",best_score:7},
    {game_id:"seeds",mode:"cozy",best_score:100},
  ]), 76);
  assert.equal(arcadeMedal(12), "Gold");
  assert.equal(arcadeMedal(7), "Silver");
  assert.equal(arcadeMedal(3), "Bronze");
  assert.equal(GARDEN_DECORATIONS.length, 3);
});
