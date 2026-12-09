const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const ops=rules.operations;
function farm(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,coins:250000,carrier:4,ownedCarriers:[0,1,2,3,4],market:market.initial(),bakery:bakery.initial(),farmhouse:6});
 s.logistics.tier=1;
 s.logistics.autoTractor=4;
 return s;
}
for(const delegated of [false,true])test("upgraded collection capacity on "+(delegated?"delegated":"manual")+" booking",()=>{
 const s=farm();
 assert.ok(ops.hireDriver(s,"local",24).ok);
 Object.assign(s.operations.driver,{delegated,autoCapacity:18,phase:"hauling",field:0,started:0,arrival:1000});
 s.crates[0]={level:6,cargo:{carrot:192}};
 s.dayClock=1000;
 assert.equal(ops.driverQuote(s,"local").capacity,180);
 assert.equal(ops.driverCapacity(s,"freight"),360);
 ops.tickDriver(s,(farm,field,limit)=>{
  assert.equal(limit,180);
  const n=Math.min(limit,farm.crates[field].cargo.carrot);
  farm.crates[field].cargo.carrot-=n;
  return n;
 },()=>true);
 assert.equal(s.crates[0].cargo.carrot,12);
 assert.equal(s.logistics.collections[0].cargo.carrot,180);
 assert.equal(s.logistics.collections[0].capacity,180);
 assert.equal(ops.driverCapacity(rules.normalize(JSON.parse(JSON.stringify(s)))),180);
});
