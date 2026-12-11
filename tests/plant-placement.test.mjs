import test from "node:test";
import assert from "node:assert/strict";
import { plantPlacement } from "../src/lib/plant-placement.ts";

const water = { in_soil: false, weather_exposed: false, container_type: "water_glass", stage: "rooting", location: "Laundry room" };
const outdoor = { ...water, in_soil: true, weather_exposed: true, container_type: "outdoor_ground" };

test("outdoor transplant clears the stale location and starts leafing", () => {
  assert.deepEqual(plantPlacement(outdoor, water), { stage: "leafing", location: null });
  assert.deepEqual(plantPlacement({ ...outdoor, weather_exposed: false }, water), { stage: "leafing", location: null });
});

test("new outdoor plants have no generic Outside location", () => {
  assert.deepEqual(plantPlacement({ ...outdoor, location: "Outside" }), { stage: "leafing", location: null });
  assert.deepEqual(plantPlacement({ ...outdoor, location: "North garden" }, water), { stage: "leafing", location: "North garden" });
});

test("subsequent outdoor edits preserve an assigned location and later stage", () => {
  const established = { ...outdoor, stage: "established", location: "North garden" };
  assert.deepEqual(plantPlacement(established, outdoor), { stage: "established", location: "North garden" });
});

test("water plants default to Laundry room and allow custom locations", () => {
  assert.deepEqual(plantPlacement({ ...water, location: null }), { stage: "rooting", location: "Laundry room" });
  assert.deepEqual(plantPlacement({ ...water, location: "Kitchen" }), { stage: "rooting", location: "Kitchen" });
  assert.deepEqual(plantPlacement({ ...water, location: "Kitchen" }, water), { stage: "rooting", location: "Kitchen" });
  assert.deepEqual(plantPlacement({ ...water, location: null }, { ...water, location: null }), { stage: "rooting", location: "Laundry room" });
});

test("return to water does not inherit the previous soil location", () => {
  const previous = { ...outdoor, location: "North garden" };
  assert.deepEqual(plantPlacement({ ...water, location: previous.location }, previous), { stage: "rooting", location: "Laundry room" });
});

test("ordinary indoor soil plants get no water default", () => {
  assert.deepEqual(plantPlacement({ ...water, in_soil: true, container_type: "pot", location: null }), { stage: "rooting", location: null });
});
