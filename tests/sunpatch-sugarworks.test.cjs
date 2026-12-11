const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const legacy=require("../public/games/sunpatch-simple/sugarworks-puzzle.js");
const sand=require("../public/games/sunpatch-simple/sugarworks-sand/session.js");

const winning=[0,2,4,1,8,6,5,12,3,10,9,7,11,13,14,15,16];
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:1000000,harvests:10000,farmhouse:4});
 farm.bakery.level=4;farm.bakery.factories.sugarworks.tier=1;
 farm.market.stock.sugarcane=200;farm.bakery.clock=1000;return farm;
}
const jobOf=farm=>farm.bakery.factories.sugarworks.jobs[0];
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function advance(farm,job){
 const puzzle=sand.engine(job.sand);
 for(let i=0;i<5000&&puzzle.status==="running";i++)bakery.stepSandBatch(farm,job);
 assert.notEqual(puzzle.status,"running");
}
function state(puzzle){
 return [puzzle.board,puzzle.queue,puzzle.belt,puzzle.filled,puzzle.reserved,puzzle.flightCount,
  puzzle.flightX,puzzle.flightTo,puzzle.tick,puzzle.status,puzzle.boardCount,puzzle.collected,puzzle.inFlight];
}
function play(farm,ids){
 const job=jobOf(farm);
 for(const id of ids){assert.ok(bakery.sandAction(farm,"activate",id).ok);advance(farm,job);}
 return job;
}

test("old art release rules remain available for recognizing completed legacy jobs",()=>{
 for(const art of legacy.ART){
  const run={art,moves:[],retries:0};
  for(const id of legacy.plan(art).solution)assert.ok(legacy.move(run,id),art);
  assert.ok(legacy.state(run).won,art);
 }
});

test("paid falling-sand job restores overlapping actions, undo history and in-transit sugar",()=>{
 const farm=estate(),quote=bakery.factoryQuote(farm,"sugar"),startCoins=farm.coins;
 assert.ok(bakery.startSandBatch(farm,"pantry").ok);
 const job=jobOf(farm),puzzle=sand.engine(job.sand);
 assert.equal(farm.coins,startCoins-quote.price);
 assert.equal(farm.market.stock.sugarcane,197);
 assert.ok(bakery.sandAction(farm,"activate",0).ok);
 for(let i=0;i<20;i++)bakery.stepSandBatch(farm,job);
 assert.ok(bakery.sandAction(farm,"activate",2).ok);
 for(let i=0;i<20;i++)bakery.stepSandBatch(farm,job);
 assert.ok(puzzle.inFlight);
 const restored=reload(farm),saved=jobOf(restored);
 assert.deepEqual(state(sand.engine(saved.sand)),state(puzzle));
 assert.equal(bakery.startSandBatch(restored).ok,false);
 assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
 const beforeUndo=JSON.stringify(restored);
 assert.ok(bakery.sandAction(restored,"undo").ok);
 assert.ok(bakery.sandAction(farm,"undo").ok);
 assert.deepEqual(state(sand.engine(saved.sand)),state(puzzle));
 assert.notEqual(JSON.stringify(restored),beforeUndo);
 assert.ok(bakery.sandAction(restored,"restart").ok);
 assert.equal(sand.engine(saved.sand).tick,0);
 assert.equal(saved.sand.retries,2);
 assert.equal(restored.coins,startCoins-quote.price);
 assert.equal(restored.market.stock.sugarcane,197);
});

test("clean completion keeps the existing premium reward and collects exactly once after reload",()=>{
 const farm=estate();
 assert.ok(bakery.startSandBatch(farm,"split").ok);
 const job=play(farm,winning);
 assert.equal(sand.engine(job.sand).status,"won");
 assert.equal(job.grade,"premium");
 assert.equal(bakery.sandAction(farm,"restart").ok,false);
 bakery.tick(farm,1000,Date.now(),false,"sugarworks");
 assert.ok(job.ready);
 const restored=reload(farm);
 assert.ok(jobOf(restored).ready);
 assert.equal(restored.bakery.pantry.sugar||0,0);
 const output=bakery.collectProcess(restored,"sugarworks");
 assert.ok(output.ok);
 assert.ok(restored.bakery.pantry.sugar>0 && restored.market.stock.sugar>0);
 assert.equal(restored.bakery.pantry.sugar+restored.market.stock.sugar,output.count);
 assert.equal(rules.production.grades(restored,"market","sugar").premium,restored.market.stock.sugar);
 assert.equal(bakery.collectProcess(reload(restored),"sugarworks").ok,false);
});

test("unfinished legacy batch migrates in place and a completed legacy batch stays collectible",()=>{
 for(const complete of [false,true]){
  const farm=estate();
  assert.ok(bakery.startSandBatch(farm,"pantry").ok);
  const job=jobOf(farm),old={art:"bluebird",moves:[],retries:complete?0:2};
  for(const id of legacy.plan(old.art).solution.slice(0,complete?undefined:4))assert.ok(legacy.move(old,id));
  job.sand=old;
  if(complete){
   job.grade="premium";job.dueAt=farm.bakery.clock;job.startedAt=job.dueAt-1;job.ready=true;
  }
  const restored=reload(farm),saved=jobOf(restored);
  assert.equal(restored.coins,farm.coins);
  assert.equal(restored.market.stock.sugarcane,197);
  assert.equal(saved.id,job.id);
  assert.equal(saved.count,job.count);
  assert.equal(saved.destination,job.destination);
  if(complete){
   assert.equal(saved.sand,undefined);
   assert.equal(saved.grade,"premium");
   assert.ok(bakery.collectProcess(restored,"sugarworks").ok);
   assert.equal(bakery.collectProcess(reload(restored),"sugarworks").ok,false);
  }else{
   assert.equal(saved.sand.format,sand.FORMAT);
   assert.equal(saved.sand.retries,2);
   assert.equal(saved.sand.tick,0);
   assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
   assert.equal(bakery.startSandBatch(restored).ok,false);
  }
 }
});

test("suspension and broken equipment stop a manual cascade, and normal production still works",()=>{
 const farm=estate();
 assert.ok(bakery.startSandBatch(farm).ok);
 const job=jobOf(farm);
 assert.ok(bakery.sandAction(farm,"activate",0).ok);
 farm.business.suspended.sugarworks=true;
 assert.equal(bakery.stepSandBatch(farm,job),false);
 assert.equal(job.sand.tick,0);
 assert.equal(bakery.sandAction(farm,"undo").ok,false);
 farm.business.suspended.sugarworks=false;
 farm.operations.equipment.sugarworks={wear:100};
 assert.equal(bakery.stepSandBatch(farm,job),false);
 delete farm.operations.equipment.sugarworks;
 assert.ok(bakery.sandAction(farm,"normal").ok);
 assert.equal(job.sand,undefined);
 assert.equal(farm.market.stock.sugarcane,197);
 bakery.tick(farm,30000,Date.now(),false,"sugarworks");
 assert.ok(job.ready);
 assert.ok(bakery.collectProcess(farm,"sugarworks").ok);
});
