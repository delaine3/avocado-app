const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const ops=rules.operations,hour=rules.WORKER_DAY_MS/24;
function farm(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,coins:100000,carrier:4,ownedCarriers:[0,1,2,3,4],dayClock:14*hour,market:market.initial()});
 return s;
}
const reload=s=>rules.normalize(JSON.parse(JSON.stringify(s)));
test("owned tractor does not block long collection contracts",()=>{
 for(const [hours,price] of [[8,950],[12,1425],[24,2793],[72,8037],[168,17955]]){
  const s=farm();
  assert.equal(ops.driverQuote(s,"local",hours).price,price);
  assert.ok(ops.hireDriver(s,"local",hours).ok);
  assert.equal(s.coins,100000-price);
  assert.equal(ops.driverUsage(s).remaining,hours);
  assert.equal(s.carrier,4);
  assert.equal(rules.ownsCarrier(s,4),true);
 }
});
test("early extensions preserve used hours, trips and an active leg",()=>{
 let s=farm();
 assert.ok(ops.hireDriver(s,"local",8).ok);
 Object.assign(s.operations.driver,{used:hour,trips:3,field:0,phase:"hauling",started:s.dayClock,arrival:s.dayClock+1000});
 assert.ok(ops.hireDriver(s,"local",24).ok);
 assert.equal(s.operations.driver.hours,32);
 assert.equal(s.operations.driver.used,hour);
 assert.equal(s.operations.driver.trips,3);
 assert.equal(s.operations.driver.phase,"hauling");
 s=reload(s);
 assert.equal(s.operations.driver.hours,32);
 assert.equal(s.operations.driver.used,hour);
 assert.equal(s.operations.driver.trips,3);
});
test("warnings and renewals persist across reload and reset on extension",()=>{
 let s=farm();
 assert.ok(ops.hireDriver(s,"local",8).ok);
 s.operations.driver.used=6*hour;
 assert.equal(ops.driverNotice(s),"warning");
 assert.ok(ops.markDriverNotice(s,"warning"));
 s=reload(s);
 assert.equal(ops.driverNotice(s),"");
 s.operations.driver.used=8*hour-1000;
 assert.equal(ops.driverNotice(s),"expired");
 assert.ok(ops.markDriverNotice(s,"expired"));
 s=reload(s);
 assert.equal(ops.driverNotice(s),"");
 assert.ok(ops.hireDriver(s,"local",12).ok);
 assert.equal(s.operations.driver.hours,20);
 assert.equal(s.operations.driver.used,8*hour-1000);
 assert.equal(ops.driverNotice(s),"");
 s.operations.driver.used=20*hour;
 assert.equal(ops.driverNotice(s),"expired");
});
