// Run after build-sunpatch-tables.cjs
const assert = require("node:assert/strict");
const rules = require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
require("../public/games/sunpatch-simple/bakery-core.js");
const puzzle = require("../public/games/sunpatch-simple/artisan-puzzle.js");
const farm = rules.initial(), ops = rules.operations, production = rules.production;
require("../public/games/sunpatch-simple/farm-tables.js");
const tables = globalThis.SunpatchTables;
function compare(read) {
  globalThis.SunpatchTables = undefined;
  const expected = read();
  globalThis.SunpatchTables = tables;
  assert.deepEqual(read(), expected);
}
for (let i=0; i<1440; i++) {
  farm.dayClock = (i + 0.5) * rules.WORKER_DAY_MS / 1440;
  farm.operations.workforce.hours.market = i % 3;
  compare(() => ops.opening(farm, "market"));
}
for (const key of [...Object.keys(tables.roles), "bakery:baker", "reserve:22"]) {
  compare(() => [ops.roleRequirement(farm,key), ops.department(key), ops.staffingSite(key), ops.foodSafetyRequired(key)]);
}
for (const id of Object.keys(tables.prices)) {
  compare(() => production.unit(id));
  for (const grade of production.GRADES) for (const factor of [1,1.3]) {
    compare(() => production.proceeds(id, {[grade]:7}, factor));
  }
}
for (const id of Object.keys(rules.CROPS)) for (const blend of ["",...Object.keys(ops.FERTILIZERS)]) {
  for (const i of rules.IRRIGATION.keys()) {
    farm.irrigation[0] = i;
    for (const wear of [0,100]) {
      farm.operations.equipment["irrigation:0"] = {wear};
      compare(() => rules.growthDuration({crop:id, fertilized:!!blend, blend},farm,0));
    }
  }
  for (const specialty of Object.keys(rules.SPECIALTIES)) for (const i of rules.CULTIVATION.keys()) {
    farm.specialties[0] = specialty;
    farm.cultivation[0] = i;
    compare(() => rules.cropYield(farm,id,0,blend));
  }
}
const original = JSON.stringify(tables);
for (const [profile, pool] of Object.entries(tables.boards)) {
  const config = JSON.parse(profile), marks = Array(config.lanes).fill("apple");
  for (let seed=0; seed<pool.length*3; seed++) {
    const run = {...config, artisan:true, marks, ...puzzle.generate(seed, config, marks)};
    assert.equal(run.target, pool[seed%pool.length][1].length);
    for (const [a,b] of run.solution) {
      const count = puzzle.size(run,a,b);
      assert.ok(count);
      puzzle.apply(run.tanks,a,b,count);
    }
    assert.ok(puzzle.solved(run));
  }
}
assert.equal(JSON.stringify(tables),original);
const config = puzzle.profile(2,"premium");
const marks = Array(config.lanes).fill("carrot");
globalThis.SunpatchTables = undefined;
const saved = {...config, artisan:true, mode:"premium", marks, id:"carrotJuice", committed:1,
  ingredients:{standard:1}, ...puzzle.generate(97,config,marks)};
globalThis.SunpatchTables = tables;
const restored = rules.juicery.restore({tier:2,run:JSON.parse(JSON.stringify(saved))});
assert.deepEqual(restored.run.tanks, saved.tanks);
assert.deepEqual(restored.run.hidden, saved.hidden);
console.log("Sunpatch tables, shuffled solutions and saved puzzle restore passed.");


require("./test-sunpatch-team-training.cjs");

require("./test-sunpatch-grocery.cjs");

require("./test-sunpatch-confectionery-inventory.cjs");
