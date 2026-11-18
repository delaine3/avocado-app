import test from "node:test";
import assert from "node:assert/strict";
import { getPlantFilters } from "../src/lib/plant-filters.ts";

test("dashboard filters reject unsupported values and normalize older soil URLs", () => {
  const f = getPlantFilters({
    in_soil:"true", weather:"outdoor", visibility:"private",
    sort:"destroy", weather_area:"4", q:"  avocado  ",
  });
  assert.equal(f.inSoil,"soil");
  assert.equal(f.weather,"outdoor");
  assert.equal(f.visibility,"private");
  assert.equal(f.sort,"newest");
  assert.equal(f.weatherArea,4);
  assert.equal(f.q,"avocado");
  assert.equal(getPlantFilters({ in_soil:"false",weather_area:"invalid" }).inSoil,"water");
  assert.equal(getPlantFilters({ weather_area:"invalid" }).weatherArea,null);
});

test("dashboard defaults to non-archived plants and supports explicit archived views", () => {
  assert.equal(getPlantFilters({}).status, "");
  assert.equal(getPlantFilters({status:"archived"}).status, "archived");
  assert.equal(getPlantFilters({status:"all"}).status, "all");
  assert.equal(getPlantFilters({status:"unsupported"}).status, "");
});

test("latest care sorting and care type filters are validated", () => {
  for (const sort of ["care_newest","care_oldest","care_type_asc","care_type_desc"]) {
    assert.equal(getPlantFilters({sort}).sort, sort);
  }
  assert.equal(getPlantFilters({care_type:"fertilized"}).lastCareType, "fertilized");
  assert.equal(getPlantFilters({care_type:"none"}).lastCareType, "none");
  assert.equal(getPlantFilters({care_type:"not_real"}).lastCareType, "");
});
