const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const legacy=require("../public/games/sunpatch-simple/sugarworks-puzzle.js");
const sand=require("../public/games/sunpatch-simple/sugarworks-sand/session.js");

const winning=require("./sunpatch-sand-solutions.json")["crescent-moon"][0];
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
 const pending=reload(farm);
 assert.equal(sand.engine(jobOf(pending).sand).status,"won");
 assert.equal(pending.bakery.pantry.sugar||0,0);
 bakery.tick(pending,1000,Date.now(),false,"sugarworks");
 const restored=reload(pending);
 assert.equal(jobOf(restored),undefined);
 assert.equal(restored.bakery.sandProgress.completed,1);
 const receipt=restored.bakery.sandProgress.receipt;
 assert.deepEqual(receipt,{art:"crescent-moon",bonus:37,pantry:8,market:7,grade:"premium",designation:"signature",xp:100});
 assert.equal(rules.artisan.total(restored,"pantry","sugar")+rules.artisan.total(restored,"market","sugar"),52);
 assert.ok(receipt.pantry>0&&receipt.market>0);
 assert.equal(receipt.pantry+receipt.market,job.count*3);
 assert.equal(rules.artisan.lots(restored,"market","sugar").some(lot=>lot.grade==="premium"),true);
 assert.equal(restored.artisan.xp,100);
 assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
 bakery.tick(restored,1000,Date.now(),false,"sugarworks");
 assert.equal(restored.bakery.sandProgress.completed,1);
 assert.equal(restored.market.stock.sugarcane,197);
 assert.ok(bakery.startSandBatch(restored,restored.bakery.sandProgress.destination).ok);
 assert.equal(jobOf(restored).sand.level,"bluebird");
 assert.equal(restored.market.stock.sugarcane,194);
 assert.equal(restored.bakery.sandProgress.receipt,undefined);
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

test("suspension and broken equipment stop a manual cascade, and normal mode cannot bypass it",()=>{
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
 const run=JSON.stringify(job.sand),coins=farm.coins;
 assert.equal(bakery.sandAction(farm,"normal").ok,false);
 assert.equal(JSON.stringify(job.sand),run);
 assert.equal(farm.market.stock.sugarcane,197);
 assert.equal(farm.coins,coins);
 bakery.tick(farm,30000,Date.now(),false,"sugarworks");
 assert.ok(!job.ready);
 assert.equal(bakery.collectProcess(farm,"sugarworks").ok,false);
});


test("completed artwork waits for room and awards once after storage is freed",()=>{
 const farm=estate();
 assert.ok(bakery.startSandBatch(farm,"pantry").ok);
 const job=play(farm,winning);
 farm.bakery.pantry.sugar=rules.production.inventory(farm,"sugar","pantry").capacity;
 farm.market.stock.sugar=rules.production.inventory(farm,"sugar","market").capacity;
 bakery.tick(farm,1000,Date.now(),false,"sugarworks");
 assert.equal(jobOf(farm),job);
 assert.match(bakery.factoryCollectionBlockers(farm,"sugarworks")[0],/spaces/);
 assert.equal(farm.bakery.sandProgress.completed,0);
 assert.equal(bakery.startSandBatch(farm).ok,false);
 const restored=reload(farm);
 assert.equal(sand.engine(jobOf(restored).sand).status,"won");
 restored.bakery.pantry.sugar-=job.count*3+job.sandBonus;
 const prior=restored.bakery.pantry.sugar;
 bakery.tick(restored,1000,Date.now(),false,"sugarworks");
 assert.equal(restored.bakery.pantry.sugar,prior);
 assert.equal(rules.artisan.total(restored,"pantry","sugar"),52);
 assert.deepEqual(restored.bakery.sandProgress.receipt,{art:"crescent-moon",bonus:37,pantry:job.count*3,market:0,grade:"premium",designation:"signature",xp:100});
 assert.equal(restored.bakery.sandProgress.destination,"pantry");
 assert.equal(bakery.collectProcess(restored,"sugarworks").ok,false);
});

test("an unfinished paid legacy heating batch resumes at the sand table without paying again",()=>{
 const farm=estate();
 assert.ok(bakery.stageFactory(farm,"sugarworks","sugar","pantry").ok);
 assert.ok(bakery.runFactory(farm,"sugarworks",true,"pantry").ok);
 const original=jobOf(farm),saved=reload(farm),paid=jobOf(saved),coins=saved.coins,cane=saved.market.stock.sugarcane;
 assert.equal(paid.heat,false);
 assert.ok(bakery.recoverSandBatch(saved).ok);
 assert.equal(jobOf(saved),paid);
 assert.equal(paid.id,original.id);
 assert.equal(paid.count,original.count);
 assert.equal(paid.destination,original.destination);
 assert.equal(paid.heat,true);
 assert.equal(paid.sand.format,sand.FORMAT);
 assert.equal(saved.coins,coins);
 assert.equal(saved.market.stock.sugarcane,cane);
 assert.equal(bakery.startSandBatch(saved).ok,false);
 assert.ok(bakery.recoverSandBatch(saved).ok);
 assert.equal(saved.coins,coins);
 assert.equal(saved.market.stock.sugarcane,cane);
});

test("noninteractive production remains available, and already-finished paid jobs collect without replaying sand",()=>{
 const farm=estate();
 const queued=bakery.startProcess(farm,"sugar",undefined,false,undefined,"pantry");
 assert.ok(queued.ok);
 assert.equal(queued.job.sand,undefined);
 bakery.tick(farm,30000,Date.now(),false,"sugarworks");
 const saved=reload(farm),paid=jobOf(saved);
 assert.ok(paid.ready);
 const coins=saved.coins,cane=saved.market.stock.sugarcane,pantry=saved.bakery.pantry.sugar||0;
 assert.ok(bakery.recoverSandBatch(saved).ok);
 assert.equal(paid.sand,undefined);
 assert.ok(bakery.collectProcess(saved,"sugarworks").ok);
 assert.equal(saved.bakery.pantry.sugar,pantry+paid.count);
 assert.equal(saved.coins,coins);
 assert.equal(saved.market.stock.sugarcane,cane);
 assert.equal(bakery.collectProcess(saved,"sugarworks").ok,false);
 assert.equal(saved.bakery.sandProgress.completed,0);
});

test("restart and reload cannot pay the same container twice",()=>{
 const farm=estate();
 assert.ok(bakery.startSandBatch(farm,"pantry").ok);
 const job=play(farm,winning.slice(0,6));
 assert.ok(job.sandBonus>0);
 assert.ok(bakery.sandAction(farm,"restart").ok);
 const saved=reload(farm);
 play(saved,winning);
 assert.equal(rules.artisan.total(saved,"pantry","sugar"),37);
 assert.equal(saved.market.stock.sugarcane,197);
});
test("all paintings pay by container, colour and a triple finish at each tier",()=>{
 for(const item of sand.catalog)for(const base of [5,6,7]){
  const result=bakery.sandYield(item,base);
  assert.equal(result.total,item.containers.length*(base-4)+(item.palette.length-1+3)*base);
 }
});

test("milestones go to holding when both destinations fill during play",()=>{
 const farm=estate();
 assert.ok(bakery.startSandBatch(farm,"split").ok);
 farm.bakery.pantry.sugar=rules.production.inventory(farm,"sugar","pantry").capacity;
 farm.market.stock.sugar=rules.production.inventory(farm,"sugar","market").capacity;
 play(farm,winning);
 assert.equal(rules.artisan.total(reload(farm),"holding","sugar"),37);
});
