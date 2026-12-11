const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const sand=require("../public/games/sunpatch-simple/sugarworks-puzzle.js");
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:1000000,harvests:10000,farmhouse:4});
 farm.bakery.level=4;farm.bakery.factories.sugarworks.tier=1;
 farm.market.stock.sugarcane=200;farm.bakery.clock=1000;return farm;
}
test("every sand artwork has a valid complete release sequence",()=>{
 for(const art of sand.ART){
  const run={art,moves:[],retries:0},plan=sand.plan(art);
  for(const id of plan.solution){
   assert.ok(sand.move(run,id),art);
   assert.ok(sand.state(run).belt.length<=sand.BELT);
  }
  assert.ok(sand.state(run).won,art);
  assert.equal(sand.state(run).cleared,sand.W*sand.H);
 }
});
test("paid sand batch survives normalization, free retries and single collection",()=>{
 const farm=estate(),start=bakery.startSandBatch(farm,"pantry");
 assert.ok(start.ok);assert.equal(farm.market.stock.sugarcane,197);
 const balance=farm.coins,job=start.job,solution=sand.plan(job.sand.art).solution;
 assert.ok(bakery.sandAction(farm,"move",solution[0]).ok);
 assert.ok(bakery.sandAction(farm,"undo").ok);
 assert.ok(bakery.sandAction(farm,"restart").ok);
 assert.equal(farm.coins,balance);assert.equal(farm.market.stock.sugarcane,197);
 for(const id of solution.slice(0,8))assert.ok(bakery.sandAction(farm,"move",id).ok);
 const restored=rules.normalize(JSON.parse(JSON.stringify(farm)));
 const saved=restored.bakery.factories.sugarworks.jobs[0];
 assert.equal(saved.sand.moves.length,8);
 assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
 assert.equal(bakery.startSandBatch(restored).ok,false);
 for(const id of solution.slice(8))assert.ok(bakery.sandAction(restored,"move",id).ok);
 assert.ok(sand.state(saved.sand).won);
 bakery.tick(restored,1000,Date.now(),false,"sugarworks");
 assert.ok(saved.ready);
 const output=bakery.collectProcess(restored,"sugarworks");
 assert.ok(output.ok);assert.equal(restored.bakery.pantry.sugar,output.count);
 assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
});
