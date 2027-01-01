const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:200000,unlocked:48,harvests:200,farmhouse:4});
 return farm;
}

test("all four workshops can be built and upgraded without buying a bakery",()=>{
 for(const [id,spec] of Object.entries(bakery.FACILITIES)){
  const farm=estate(),first=spec.tiers[1];
  farm.unlocked=first.beds-1;
  assert.equal(bakery.canUpgradeFactory(farm,id),false,id);
  assert.equal(bakery.upgradeFactory(farm,id).ok,false,id);
  farm.unlocked=first.beds;
  farm.coins=first.price-1;
  assert.equal(bakery.upgradeFactory(farm,id).ok,false,id);
  farm.coins=200000;farm.unlocked=48;
  for(let tier=1;tier<spec.tiers.length;tier++){
   assert.equal(bakery.canUpgradeFactory(farm,id),true,id);
   const before=farm.coins;
   assert.equal(bakery.upgradeFactory(farm,id).ok,true,id);
   assert.equal(farm.coins,before-spec.tiers[tier].price,id);
   assert.equal(farm.bakery.level,0);
  }
  assert.equal(bakery.canUpgradeFactory(farm,id),false);
  assert.ok(rules.operations.serviceInfo(farm,id));
  const restored=reload(farm);
  assert.equal(restored.bakery.factories[id].tier,spec.tiers.length-1);
  assert.equal(restored.bakery.level,0);
  assert.ok(rules.operations.serviceInfo(restored,id));
 }
});

test("standalone workshops preserve paid batches, pantry stock and equipment across reload",()=>{
 let farm=estate();
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 farm.market.stock.wheat=50;
 const result=bakery.startProcess(farm,"flour",0,false,undefined,"pantry");
 assert.ok(result.ok,result.message);
 assert.equal(bakery.openForTrade(farm),false);
 bakery.tick(farm,1000);
 const savedJob=structuredClone(farm.bakery.factories.mill.jobs[0]);
 farm=reload(farm);
 assert.deepEqual(farm.bakery.factories.mill.jobs[0],savedJob);
 assert.equal(farm.bakery.clock,1000);
 bakery.tick(farm,savedJob.dueAt-farm.bakery.clock);
 assert.equal(farm.bakery.pantry.flour,result.job.count);
 assert.equal(farm.bakery.factories.mill.jobs.length,0);
 assert.deepEqual(farm.bakery.orders,[]);
 assert.deepEqual(farm.bakery.jobs,[]);
 assert.equal(farm.bakery.level,0);
 assert.equal(reload(farm).bakery.pantry.flour,result.job.count);
});

test("a standalone mill runs hired staff and restores their employment",()=>{
 let farm=estate();
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 farm.market.stock.wheat=100;
 Object.assign(farm.bakery.staff.millOperator,{hired:true,paidUntil:rules.WORKER_DAY_MS*3,skills:["flour"],assignment:"flour"});
 farm.operations.workforce.people["bakery:millOperator"]={...rules.operations.employeeRecord(),levels:{safety:1,equipment:1},certifications:["safety","equipment"]};
 assert.equal(bakery.staffStatus(farm,"millOperator"),"working");
 bakery.tick(farm,1);
 assert.ok(farm.bakery.factories.mill.jobs.length);
 farm=reload(farm);
 assert.ok(farm.bakery.staff.millOperator.hired);
 assert.deepEqual(farm.bakery.staff.millOperator.skills,["flour"]);
 const deadline=farm.bakery.factories.mill.jobs[0].dueAt;
 bakery.tick(farm,deadline-farm.bakery.clock);
 assert.ok((farm.bakery.pantry.flour||0)+(farm.market.stock.flour||0)>0);
 assert.equal(farm.bakery.level,0);
 assert.equal(farm.bakery.orders.length,0);
});

test("all four standalone facilities can queue and complete a batch with their normal ingredients",()=>{
 const products={chocolateFactory:"chocolate",mill:"flour",sugarworks:"sugar",creamery:"cream"};
 for(const [id,product] of Object.entries(products)){
  let farm=estate();
  assert.ok(bakery.upgradeFactory(farm,id).ok);
  farm.market.stock={cacao:20,wheat:20,sugarcane:20};
  farm.bakery.pantry={sugar:20,milk:20};
  const result=bakery.startProcess(farm,product,0,false,undefined,"pantry");
  assert.ok(result.ok,id+": "+result.message);
  farm=reload(farm);
  assert.equal(farm.bakery.factories[id].jobs[0].product,product);
  if(bakery.needsHeat(farm,farm.bakery.factories[id].jobs[0]))assert.ok(bakery.heatFactory(farm).ok);
  bakery.tick(farm,result.job.dueAt-farm.bakery.clock);
  assert.equal(farm.bakery.factories[id].jobs.length,0,id);
  assert.equal(farm.bakery.pantry[product],result.job.count+(product==="sugar"?20:0),id);
  assert.equal(farm.bakery.level,0);
 }
});
