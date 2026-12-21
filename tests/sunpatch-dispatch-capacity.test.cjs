const {test}=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const {operations:ops,logistics,production}=rules;
function setup(){
 const farm=rules.initial();
 farm.unlocked=48;farm.coins=500000;farm.logistics.tier=1;farm.bakery.level=3;
 return farm;
}

test("paid speed upgrades survive reload and reduce real collection time without changing cargo",()=>{
 let farm=setup();
 const baseline=ops.driverQuote(farm,"local",72);
 assert.equal(logistics.autoTractorSpeedQuote(farm).price,8500);
 assert.ok(logistics.upgradeAutoTractorSpeed(farm).ok);
 assert.equal(farm.coins,491500);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 const quote=ops.driverQuote(farm,"local",72);
 assert.equal(logistics.autoTractorSpeed(farm).time,85);
 assert.equal(quote.capacity,baseline.capacity);
 assert.ok(quote.trips>baseline.trips);
 farm.crates[0].cargo.carrot=12;
 assert.ok(ops.hireDriver(farm,"local",72).ok);
 assert.ok(ops.tickDriver(farm,market.deliverCrate,()=>true));
 const driver=farm.operations.driver;
 assert.equal(driver.phase,"loading");
 assert.equal(driver.arrival-driver.started,Math.ceil(quote.travel*.35));
 farm.dayClock=driver.arrival;
 assert.ok(ops.tickDriver(farm,market.deliverCrate,()=>true));
 assert.equal(driver.arrival-driver.started,quote.travel-Math.ceil(quote.travel*.35));
 farm.dayClock=driver.arrival;
 assert.ok(ops.tickDriver(farm,market.deliverCrate,()=>true));
 assert.equal(driver.phase,"returning");
 assert.equal(driver.arrival-driver.started,quote.rest);
 const arrival=driver.arrival;
 assert.ok(logistics.upgradeAutoTractorSpeed(farm).ok);
 assert.equal(driver.arrival,arrival);
});

test("old pantry targets are ignored and on-duty dispatch fills unreserved pantry space",()=>{
 const farm=setup();
 farm.logistics=logistics.restore({tier:1,policy:{flour:12},reservePolicySet:true,reserves:true});
 assert.equal(logistics.autoTractorSpeed(farm).time,100);
 farm.production.reserve.flour=400;
 farm.bakery.pantry.flour=38;
 rules.artisan.put(farm,"pantry","flour","signature","standard",5);
 const initialCapacity=bakery.pantryCapacity(farm);
 const job=farm.bakery.staff.logisticsCoordinator;
 job.hired=true;job.paidUntil=rules.WORKER_DAY_MS*2;
 assert.equal(bakery.staffStatus(farm,"logisticsCoordinator"),"working");
 assert.ok(logistics.tick(farm));
 assert.ok(farm.bakery.pantry.flour>38);
 while(farm.bakery.pantry.flour<initialCapacity-5){
  farm.dayClock=farm.logistics.next;
  assert.ok(logistics.tick(farm));
 }
 assert.equal(production.stockBalance(farm,"pantry","flour").total,initialCapacity);
 assert.equal(logistics.frame(farm).tasks.some(task=>task.id==="flour"&&task.from==="pantry"),false);
 farm.bakery.pantryLevel++;
 farm.dayClock=0;farm.logistics.next=0;
 assert.ok(logistics.tick(farm));
 assert.ok(production.stockBalance(farm,"pantry","flour").total>initialCapacity);
});
