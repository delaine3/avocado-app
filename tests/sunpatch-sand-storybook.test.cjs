const test = require("node:test");
const assert = require("node:assert/strict");
const sand = require("../public/games/sunpatch-simple/sugarworks-sand/session.js");
const solutions = require("./sunpatch-sand-solutions.json");

test("Sugarworks continues from Koi Pond through Golden Phoenix", () => {
  assert.equal(sand.upcoming(7).id, "koi-pond");
  assert.equal(sand.upcoming(8).id, "sunset-pearl");
  assert.equal(sand.upcoming(16).id, "golden-phoenix");
  assert.equal(sand.upcoming(sand.catalog.length).id, "crescent-moon");
});

for (const {id} of sand.catalog) {
  test(id + " can be resumed and cleared", () => {
    assert.ok(solutions[id]?.length);
    for (const route of solutions[id]) {
      let run = sand.create(0, id);
      for (const [index, bin] of route.entries()) {
        assert.ok(sand.decide(run, "activate", bin));
        sand.step(run);
        if (index === 2) {
          const restored = sand.normalize(JSON.parse(JSON.stringify(run)));
          assert.deepEqual(restored, run);
          run = restored;
        }
        while (sand.engine(run).status === "running") sand.step(run);
      }
      assert.equal(sand.engine(run).status, "won");
    }
  });
}
