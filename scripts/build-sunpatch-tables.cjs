// Build once per deployment. Never load player saves or publish player data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.resolve(__dirname, "../public/games/sunpatch-simple");
const rules = require(path.join(dir, "core.js"));
require(path.join(dir, "market-core.js"));
const bakery = require(path.join(dir, "bakery-core.js"));
const puzzle = require(path.join(dir, "artisan-puzzle.js"));
const ops = rules.operations, production = rules.production;
const farm = rules.initial();
const entries = (keys, fn) => Object.fromEntries(keys.map(key => [key, fn(key)]));

const keys = new Set([
  ...ops.roster(farm).map(row => row.key),
  ...Object.keys(bakery.STAFF).map(id => "bakery:" + id),
  ...Object.keys(rules.neighborhood.SERVICES).map(id => "civic:" + id),
  ...Object.keys(globalThis.SunpatchRestaurant.catalog.ROLES).map(id => "restaurant:" + id)
]);
// Baker qualifications depend on the current farm's licences.
keys.delete("bakery:baker");
const roles = entries([...keys], key => ({
  requirement: ops.roleRequirement(farm, key),
  safety: ops.foodSafetyRequired(key),
  department: ops.department(key),
  site: ops.staffingSite(key)
}));
const minutes = Array.from({length:1440}, (_, i) => {
  const shift = ops.clock(farm, (i + 0.5) * rules.WORKER_DAY_MS / 1440);
  return shift.text + shift.index;
});
const products = {...rules.CROPS, ...production.PRODUCTS, ...production.MARKET_INGREDIENTS,
  ...bakery.INGREDIENTS, ...bakery.RECIPES};
const prices = entries(Object.keys(products), id => ({
  unit: production.unit(id),
  ...entries(Object.keys(production.PREMIUM), grade => production.proceeds(id, {[grade]:1}))
}));
const blends = ["", ...Object.keys(ops.FERTILIZERS)];
const crops = entries(Object.keys(rules.CROPS), id => {
  const durations = entries(blends, blend => rules.IRRIGATION.map((_, i) => {
    farm.irrigation[0] = i;
    return rules.growthDuration({crop:id, fertilized:!!blend, blend}, farm, 0);
  }));
  // Starter yield changes as beds unlock, so leave that case to the live rules.
  const yields = rules.CROPS[id].yield == null ? null :
    entries(Object.keys(rules.SPECIALTIES), specialty => rules.CULTIVATION.map((_, i) => {
      farm.specialties[0] = specialty;
      farm.cultivation[0] = i;
      return rules.cropYield(farm, id, 0, null);
    }));
  return {durations, yields};
});

// Store only the starting layout and solution. The player seed still varies
// bottle positions, colours and hidden layers. Replay each solution before shipping.
const boards = {};
for (const [tier, mode] of [[1,"routine"], [2,"premium"], [3,"premium"], [4,"rush"]]) {
  const profile = puzzle.profile(tier, mode);
  const marks = Array.from({length:profile.lanes}, (_, i) => i);
  boards[JSON.stringify(profile)] = Array.from({length:48}, (_, i) => {
    const seed = Math.imul(i + 1, 2654435761) >>> 0;
    const {tanks, solution} = puzzle.generate(seed, profile, marks);
    const run = {...profile, artisan:true, marks, tanks:structuredClone(tanks)};
    for (const [from, to] of solution) {
      const count = puzzle.size(run, from, to);
      assert.ok(count);
      puzzle.apply(run.tanks, from, to, count);
    }
    assert.ok(puzzle.solved(run));
    return [tanks, solution];
  });
}
const data = {roles, minutes, prices, crops, boards};
const output = "globalThis.SunpatchTables=" + JSON.stringify(data) + ";\n";
fs.writeFileSync(path.join(dir, "farm-tables.js"), output);
console.log("Sunpatch tables", Object.keys(roles).length, "roles,", Object.keys(prices).length, "prices,", output.length, "characters");
