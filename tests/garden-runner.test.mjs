import test from "node:test";
import assert from "node:assert/strict";
import { resolveBunnyCollision } from "../src/lib/garden-runner.ts";

test("carrot is eaten only while rabbit is on the ground", () => {
  assert.deepEqual(resolveBunnyCollision("good", false), { outcome: "carrot", points: 1, hit: false });
  assert.deepEqual(resolveBunnyCollision("good", true), { outcome: "missed", points: 0, hit: false });
});
test("jumping avoids a rock, while ground contact triggers a hit", () => {
  assert.deepEqual(resolveBunnyCollision("bad", true), { outcome: "avoided", points: 1, hit: false });
  assert.deepEqual(resolveBunnyCollision("bad", false), { outcome: "hit", points: 0, hit: true });
});
