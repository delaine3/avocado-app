import test from "node:test";
import assert from "node:assert/strict";
import { groupPlants, searchBulkPlants, setVisibleSelection, parseBulkPlantIds, isValidBulkDate, bulkActions } from "../src/lib/bulk-care.ts";

const plants = [
  { id: 1, name: "Earth", in_soil: true, location: "Front garden", stage: "leafing", plant_status: "active" },
  { id: 2, name: "Moksha", in_soil: false, location: "Kitchen", stage: "rooting", plant_status: "active" },
  { id: 3, name: "Flora", in_soil: true, location: "Back garden", stage: "leafing", plant_status: "archived" },
  { id: 4, name: "Nova", in_soil: true, location: "Front garden", stage: "stem_emerging", plant_status: "active" },
  { id: 5, name: "Sun", in_soil: false, location: null, stage: null, plant_status: "gifted" },
];

test("groups default to active plants, with inactive plants available explicitly", () => {
  assert.deepEqual(groupPlants(plants, "all", false).map(p => p.id), [1, 2, 4]);
  assert.deepEqual(groupPlants(plants, "soil", false).map(p => p.id), [1, 4]);
  assert.deepEqual(groupPlants(plants, "water", true).map(p => p.id), [2, 5]);
  assert.deepEqual(groupPlants(plants, "soil", true).map(p => p.id), [1, 3, 4]);
});

test("search can find names, locations and stages without affecting selection", () => {
  assert.deepEqual(searchBulkPlants(plants, "front garden").map(p => p.id), [1, 4]);
  assert.deepEqual(searchBulkPlants(plants, "STEM emerging").map(p => p.id), [4]);
  const selected = new Set([1, 2, 4]);
  const next = setVisibleSelection(selected, searchBulkPlants(plants, "earth"), false);
  assert.deepEqual([...next], [2, 4]);
  assert.deepEqual([...setVisibleSelection(next, searchBulkPlants(plants, "earth"), true)], [2, 4, 1]);
  assert.deepEqual([...selected], [1, 2, 4]);
});

test("empty or tampered selections never fall back to all plants", () => {
  for (const raw of [null, "", "[]", "{}", "[0]", "[-1]", "[1.5]", '["1"]', "[null]", "invalid"]) {
    assert.equal(parseBulkPlantIds(raw), null);
  }
  assert.deepEqual(parseBulkPlantIds("[2,4,2]"), [2, 4]);
});

test("dates and group-specific activities are validated", () => {
  assert.equal(isValidBulkDate("2026-11-30"), true);
  assert.equal(isValidBulkDate("2026-02-30"), false);
  assert.equal(isValidBulkDate("invalid"), false);
  assert.equal(bulkActions.soil.some(a => a.value === "water_change"), false);
  assert.equal(bulkActions.water.some(a => a.value === "watered"), false);
});
