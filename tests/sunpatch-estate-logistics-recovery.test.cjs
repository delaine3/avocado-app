const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const sand=require("../public/games/sunpatch-simple/sugarworks-sand/session.js");
const ops=rules.operations,prod=rules.production,log=rules.logistics;
function estate(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,coins:rules.WALLET_LIMIT,harvests:10000,farmhouse:6,carrier:4,ownedCarriers:[0,1,2,3,4],market:market.initial(),bakery:bakery.initial()});
 s.bakery.level=5;s.bakery.factories.sugarworks.tier=1;s.bakery.clock=1000;s.market.tier=2;s.market.stock.sugarcane=200;s.logistics.tier=3;return s;
}
const reload=s=>rules.normalize(JSON.parse(JSON.stringify(s)));
test("normal paid sugar batch can enter sand without paying twice",()=>{
 let s=estate();assert.ok(bakery.startProcess(s,"sugar",1000,true).ok);
 const coins=s.coins,cane=s.market.stock.sugarcane;
 assert.ok(bakery.recoverSandBatch(s).ok);
 assert.ok(sand.engine(s.bakery.factories.sugarworks.jobs[0].sand));
 s=reload(s);assert.ok(bakery.recoverSandBatch(s).ok);
 assert.equal(s.coins,coins);assert.equal(s.market.stock.sugarcane,cane);
 assert.equal(s.bakery.factories.sugarworks.jobs.length,1);
});
test("invalid sand data can recover without another charge",()=>{
 const s=estate();assert.ok(bakery.startSandBatch(s,"split").ok);
 const job=s.bakery.factories.sugarworks.jobs[0],coins=s.coins,cane=s.market.stock.sugarcane;
 job.sand.tick=Number.MAX_SAFE_INTEGER;
 assert.equal(sand.engine(JSON.parse(JSON.stringify(job.sand))),null);
 job.sand=JSON.parse(JSON.stringify(job.sand));assert.ok(bakery.recoverSandBatch(s).ok);
 assert.equal(sand.engine(job.sand).tick,0);assert.equal(s.coins,coins);assert.equal(s.market.stock.sugarcane,cane);
});
test("all automatic cargo upgrades preserve real pickup and saved 2048-unit delivery",()=>{
 let s=estate();s.logistics.autoTractor=4;
 for(const capacity of [256,512,1024,2048]){
  assert.ok(log.upgradeAutoTractor(s).ok);assert.equal(log.autoTractor(s).capacity,capacity);
 }
 s.crates[0]={level:9,cargo:{}};
 while(rules.crateCapacity(s,0)<2048)assert.ok(rules.upgradeCrate(s,0).ok);
 s.crates[0].cargo.carrot=2048;prod.add(s,"crate:0","carrot",{organic:2048});
 assert.ok(ops.hireDriver(s,"local",24).ok);
 assert.ok(ops.tickDriver(s,market.deliverCrate));s.dayClock=s.operations.driver.arrival;
 assert.ok(ops.tickDriver(s,market.deliverCrate));assert.equal(ops.driverCargo(s).carrot,2048);
 s=reload(s);assert.equal(ops.driverCargo(s).carrot,2048);assert.equal(log.autoTractor(s).capacity,2048);
 s.production.reserveLevel=4;
 s.dayClock=s.operations.driver.arrival;assert.ok(ops.tickDriver(s,market.deliverCrate));
 assert.equal((s.market.stock.carrot||0)+(s.production.reserve.carrot||0),2048);
 assert.equal((prod.grades(s,"market","carrot").organic||0)+(prod.grades(s,"reserve","carrot").organic||0),2048);
});
test("expanded pantry, market, reserve and warehouse stock survives a round trip",()=>{
 let s=estate();s.bakery.pantryLevel=2;s.production.reserveLevel=4;
 for(let i=0;i<3;i++){
  assert.ok(bakery.upgradePantry(s).ok);assert.ok(market.upgradeMarket(s).ok);
  assert.ok(prod.upgradeReserve(s).ok);assert.ok(log.upgrade(s).ok);
 }
 const caps=[bakery.pantryCapacity(s),market.stockCapacity(s),prod.reserveCapacity(s),log.tier(s).capacity];
 s.bakery.pantry.flour=caps[0]-1;s.market.stock.carrot=caps[1]-1;
 s.production.reserve.wheat=caps[2]-1;
 s=reload(s);assert.deepEqual([bakery.pantryCapacity(s),market.stockCapacity(s),prod.reserveCapacity(s),log.tier(s).capacity],caps);
 assert.equal(s.bakery.pantry.flour,caps[0]-1);assert.equal(s.market.stock.carrot,caps[1]-1);assert.equal(s.production.reserve.wheat,caps[2]-1);
});


test("Dispatch Office unlocks on opening Willowbank without Orchard manor",()=>{
 const s=rules.initial();
 s.coins=100000;s.farmhouse=1;
 const start=rules.FIELDS.find(field=>field.shortName==="Willowbank").start;
 s.unlocked=start;
 assert.equal(log.quote(s).ok,false);
 s.unlocked=start+1;
 assert.equal(log.quote(s).ok,true);
 assert.equal(log.upgrade(s).ok,true);
 assert.equal(s.logistics.tier,1);
 assert.equal(log.quote(s).ok,false);
});
