const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const production=rules.production;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:300000,unlocked:48,farmhouse:5});
 farm.bakery.level=5;
 farm.bakery.nextOrderAt=900000;
 farm.bakery.factories.creamery.tier=3;
 farm.bakery.pantry.milk=120;
 return farm;
}
function reload(farm){return rules.normalize(JSON.parse(JSON.stringify(farm)));}
function run(farm,milliseconds,department=""){
 const events=[];
 for(let time=0;time<milliseconds;time+=250)
  events.push(...bakery.tick(farm,250,farm.dayClock,false,department).events);
 return events;
}
const qty=(farm,where,product)=>production.stock(farm,where)[product]||0;

test("Ada rotates cream and butter continuously past old goals, completing jobs at real cost",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.equal(farm.bakery.staff.creamOperator.assignment,"cream+butter");
 farm.bakery.staff.creamOperator.target=3;
 farm.bakery.staff.creamOperator.policy="fixed";
 farm=reload(farm);
 assert.equal(farm.bakery.staff.creamOperator.target,undefined);
 const cash=farm.coins;
 const events=run(farm,120000);
 const starts=events.filter(event=>event.type==="process-start");
 assert.deepEqual(starts.slice(0,6).map(event=>event.product),["cream","butter","cream","butter","cream","butter"]);
 assert.ok(starts.every(event=>event.staff==="creamOperator"));
 for(const id of ["cream","butter"]){
  const made=events.filter(event=>event.type==="processed"&&event.product===id).reduce((n,event)=>n+event.count,0);
  assert.ok(qty(farm,"pantry",id)>3);
  assert.equal(qty(farm,"pantry",id)+qty(farm,"market",id),made);
  assert.ok(Math.abs(qty(farm,"pantry",id)-qty(farm,"market",id))<=1);
  assert.equal(production.grades(farm,"market",id).premium,qty(farm,"market",id));
  assert.equal(qty(reload(farm),"market",id),qty(farm,"market",id));
 }
 const counts=starts.reduce((all,{product})=>({...all,[product]:(all[product]||0)+1}),{});
 assert.equal(farm.bakery.pantry.milk,120-4*counts.cream-2*counts.butter);
 assert.equal(cash-farm.coins,36*counts.cream+22*counts.butter);
});

test("completed jobs reroute around full destinations, resume splitting and respect both limits",()=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.assignStaff(farm,"creamOperator","cream").ok);
 const pantry=bakery.pantryCapacity(farm),stall=market.stockCapacity(farm);
 farm.bakery.pantry.cream=pantry;
 farm.market.stock.cream=stall-5;
 run(farm,12000);
 assert.equal(farm.market.stock.cream,stall);
 assert.equal(farm.bakery.pantry.cream,pantry);
 const cash=farm.coins,milk=farm.bakery.pantry.milk;
 assert.ok(!run(farm,18000).some(event=>event.type==="process-start"));
 assert.equal(farm.coins,cash);
 assert.equal(farm.bakery.pantry.milk,milk);
 farm.bakery.pantry.cream-=5;
 run(farm,12000);
 assert.equal(farm.bakery.pantry.cream,pantry);
 assert.equal(farm.market.stock.cream,stall);
 farm.bakery.pantry.cream-=3;
 farm.market.stock.cream-=3;
 run(farm,12000);
 assert.equal((pantry-farm.bakery.pantry.cream)+(stall-farm.market.stock.cream),1);
 assert.ok(farm.bakery.pantry.cream>=pantry-1&&farm.market.stock.cream>=stall-1);
});

test("odd output parity, pending batches, grades and takeover survive a save",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.assignStaff(farm,"creamOperator","cream").ok);
 run(farm,250);
 assert.equal(farm.bakery.factories.creamery.jobs.length,1);
 const milk=farm.bakery.pantry.milk;
 run(farm,12000,"creamery");
 assert.equal(farm.bakery.pantry.milk,milk);
 assert.equal(farm.bakery.factories.creamery.jobs[0].ready,true);
 assert.equal(qty(farm,"market","cream"),0);
 farm=reload(farm);
 run(farm,250);
 assert.equal(qty(farm,"market","cream"),3);
 assert.equal(qty(farm,"pantry","cream"),2);
 assert.equal(farm.production.splitNext.cream,true);
 farm=reload(farm);
 const events=run(farm,11000);
 assert.equal(events.filter(event=>event.type==="processed").length,1);
 assert.equal(qty(farm,"market","cream"),5);
 assert.equal(qty(farm,"pantry","cream"),5);
});

test("market receives crop output only after physical delivery and alternates single-unit loads",()=>{
 let farm=estate();
 farm.crates[0].cargo={corn:1};
 assert.equal(qty(farm,"market","corn"),0);
 assert.equal(qty(farm,"reserve","corn"),0);
 assert.equal(market.deliverCrate(farm,0,1),1);
 assert.equal(qty(farm,"market","corn"),1);
 assert.equal(qty(farm,"reserve","corn"),0);
 farm=reload(farm);
 farm.crates[0].cargo={corn:1};
 assert.equal(market.deliverCrate(farm,0,1),1);
 assert.equal(qty(farm,"market","corn"),1);
 assert.equal(qty(farm,"reserve","corn"),1);
 assert.equal(farm.crates[0].cargo.corn,undefined);
});

test("legacy default limits are removed but configured spending limits still block work",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 Object.assign(farm.operations.workshops,{reserve:5000,budget:1500});
 farm=reload(farm);
 assert.equal(farm.operations.workshops.reserve,0);
 assert.equal(farm.operations.workshops.budget,0);
 Object.assign(farm.operations.workshops,{reserve:5000,budget:1500,configured:true});
 farm=reload(farm);
 assert.equal(farm.operations.workshops.budget,1500);
 farm.operations.workshops.budget=1;
 assert.equal(bakery.operatorWork(farm,"creamOperator").reason,"Daily workshop budget reached");
 assert.equal(run(farm,5000).length,0);
});

test("livestock staff feed from farm reserve and route each collection around a full pantry",()=>{
 const farm=estate();
 farm.bakery.coopLevel=2;
 farm.bakery.livestock.coop.animals=4;
 farm.production.reserve.wheat=10;
 farm.bakery.pantry.eggs=bakery.pantryCapacity(farm);
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 const events=run(farm,65000);
 assert.ok(events.filter(event=>event.type==="ingredient"&&event.pen==="coop").length>=2);
 assert.ok(farm.market.stock.eggs>0);
 assert.ok(qty(farm,"reserve","wheat")<10);
 assert.equal(farm.bakery.pantry.eggs,bakery.pantryCapacity(farm));
});
