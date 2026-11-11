import test from "node:test";
import assert from "node:assert/strict";
import { getLogTypeOptionsForPlant } from "../src/lib/getLogTypeMeta.ts";
import { buildPlantOriginNotes } from "../src/lib/plant-origin.ts";

test("water plants get water change, never watered, at every stage", () => {
  for (const stage of ["dormant", "cracked", "rooting", "stem_emerging", "leafing", "potted", "outdoor", "established"]) {
    const actions = getLogTypeOptionsForPlant({ stage, inSoil: false }).recommended.map(a => a.value);
    assert.ok(actions.includes("water_change"), stage);
    assert.ok(!actions.includes("watered"), stage);
  }
});

test("soil plants get watered, never water change, at every stage", () => {
  for (const stage of ["dormant", "cracked", "rooting", "stem_emerging", "leafing", "potted", "outdoor", "established"]) {
    const actions = getLogTypeOptionsForPlant({ stage, inSoil: true }).recommended.map(a => a.value);
    assert.ok(actions.includes("watered"), stage);
    assert.ok(!actions.includes("water_change"), stage);
  }
});

test("growth events depend on stage, with no unfiltered action list", () => {
  const early = getLogTypeOptionsForPlant({ stage: "cracked", inSoil: false });
  assert.ok(early.recommended.some(a => a.value === "seed_crack"));
  assert.ok(!early.recommended.some(a => a.value === "harvest"));
  const mature = getLogTypeOptionsForPlant({ stage: "established", inSoil: true });
  assert.ok(mature.recommended.some(a => a.value === "harvest"));
  assert.ok(!mature.recommended.some(a => a.value === "seed_crack"));
  assert.equal(early.other.length, 0);
});

test("guided notes include only answered questions and preserve additional notes", () => {
  const notes = buildPlantOriginNotes({
    fruit_source: "market", ate_fruit: "yes", fruit_taste: "good",
    fruit_texture: "", source_detail: "Local vendor", avocado_variety: "Fuerte",
  }, "Seed looked healthy");
  assert.match(notes, /Market or vendor/);
  assert.match(notes, /Did you eat the avocado\? Yes/);
  assert.match(notes, /Good/);
  assert.match(notes, /Local vendor/);
  assert.match(notes, /Fuerte/);
  assert.match(notes, /Seed looked healthy/);
  assert.ok(!notes.includes("texture"));
  assert.equal(buildPlantOriginNotes({ fruit_source: "not-an-option" }), "");
});
