const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const guidance=require("../public/games/sunpatch-simple/guidance").create(rules,bakery);
const {operations:ops,production,WORKER_DAY_MS:DAY}=rules;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:150,coins:1000000,carrier:4,ownedCarriers:[0,1,2,3,4],trailers:3,farmhouse:5});
 Object.assign(farm.bakery,{level:5,coopLevel:3,dairyLevel:4});
 farm.bakery.factories.mill.tier=3;farm.bakery.factories.creamery.tier=3;
 for(const crop of Object.keys(rules.CROPS))farm.cropAccess[crop]=true;
 farm.irrigation.fill(3);
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
test("affordability reports exact shortfall including the protected seed reserve and all requirements",()=>{
 const farm=rules.initial();farm.coins=5301;
 assert.deepEqual(rules.affordability(farm,5300,["Beds 12 / 18","No free bunk"]),
  {cost:5300,balance:5301,reserve:2,shortfall:1,blockers:["Beds 12 / 18","No free bunk"],ok:false});
 assert.equal(rules.affordability(farm,5300,[],false).ok,true);
});

test("Standards exposes numeric requirements, expiry, renewal, grace, and exact requirement routing",()=>{
 const farm=estate();farm.irrigation.fill(0);farm.unlocked=16;
 assert.deepEqual(production.certification(farm,"organic").checks.map(row=>row.slice(0,3)),
  [["Beds",false,"16 / 18"],["Improved irrigation",false,"0 / 1"]]);
 const needs=production.certification(farm,"organic").checks[1][3],stack=guidance.stack();
 assert.ok(stack.push(needs,{view:"office",tab:"standards",id:"organic"},"Organic"));
 assert.equal(guidance.route(farm,needs).view,"irrigation");
 farm.unlocked=18;farm.irrigation[0]=1;
 assert.deepEqual(stack.complete(farm).origin,{view:"office",tab:"standards",id:"organic"});
 assert.ok(production.certify(farm,"organic").ok);
 const certified=production.certification(farm,"organic");
 assert.equal(certified.renewalDay,certified.until-3);
 assert.equal(certified.canRenew,false);
 farm.dayClock=(certified.until-1)*DAY;
 const expired=production.certification(farm,"organic");
 assert.equal(expired.active,false);assert.equal(expired.grace,true);
 assert.equal(expired.graceDay,certified.until+2);
});

test("cultivation and specialization increase selected output and preserve crop identity and legacy fertilizer",()=>{
 let farm=estate();farm.bakery.pantry.milk=20;
 for(let i=0;i<4;i++)assert.ok(rules.improveCultivation(farm,0).ok);
 assert.ok(rules.specialize(farm,0,"grain").ok);
 const wheat=rules.cropYield(farm,"wheat",0,"advanced");
 assert.equal(wheat,16);
 assert.equal(rules.cropYield(farm,"strawberry",0,"advanced"),12);
 assert.equal(rules.cropYield(farm,"watermelon",0),9);
 assert.ok(ops.fertilize(farm,0,"cash","advanced").ok);
 const plantedAt=100000;
 assert.equal(rules.plotAction(farm,0,plantedAt,"wheat").action,"plant");
 const duration=rules.growthDuration(farm.plots[0],farm,0);
 assert.equal(duration,rules.growthDuration({crop:"wheat",fertilized:true,blend:"advanced"},farm,0));
 farm=reload(farm);
 assert.equal(farm.operations.fertilizer[0].remaining,35);
 assert.equal(farm.plots[0].wateredAt,plantedAt);
 rules.update(farm,plantedAt+duration);
 assert.equal(farm.plots[0].remaining,wheat);
 assert.equal(reload(farm).plots[0].remaining,wheat);
 assert.ok(rules.specialize(farm,0,"fruit").ok);
 assert.equal(rules.cropYield(farm,"wheat",0),12);
 assert.equal(rules.cropYield(farm,"watermelon",0),11);
 const legacy=rules.initial();legacy.operations.fertilizer[0]={remaining:10,until:DAY,organic:true};
 assert.equal(reload(legacy).operations.fertilizer[0].remaining,10);
 assert.equal(reload(legacy).operations.fertilizer[0].organic,true);
});

test("all fertilizer behaviors differ and Organic adds productive, certified output",()=>{
 const farm=estate(),views=ops.FERTILIZER_TIERS.map(id=>ops.fertilizer(farm,0,id));
 assert.equal(new Set(views.map(spec=>[spec.rate,spec.yield,spec.uses,spec.premium].join("/"))).size,4);
 assert.ok(ops.fertilize(farm,0,"cash","organic").ok===false);
 assert.ok(production.certify(farm,"organic").ok);
 assert.ok(ops.fertilize(farm,0,"cash","organic").ok);
 rules.plotAction(farm,0,100000,"wheat");
 assert.equal(production.cropGrade(farm,farm.plots[0]),"organic");
 assert.equal(rules.cropYield(farm,"wheat",0,"organic"),8);
});

test("cooler pantry tiers preserve stock, speed chilled processing and preserve operator assignments",()=>{
 const farm=estate();farm.bakery.pantry.milk=119;
 const original=bakery.factoryQuote(farm,"cream").durationMs;
 assert.equal(bakery.pantryCapacity(farm),120);
 assert.ok(bakery.upgradePantry(farm).ok);
 assert.equal(bakery.pantryCapacity(farm),220);
 assert.equal(bakery.factoryQuote(farm,"cream").durationMs,Math.round(original*.88));
 assert.ok(bakery.upgradePantry(farm).ok);
 assert.equal(bakery.pantryCapacity(farm),360);
 assert.equal(bakery.factoryQuote(farm,"cream").durationMs,Math.round(original*.76));
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.assignStaff(farm,"creamOperator","cream",250).ok);
 assert.equal(reload(farm).bakery.staff.creamOperator.assignment,"cream");
 assert.equal(reload(farm).bakery.pantry.milk,119);
});

test("market capacity protects legacy stock and deposits available portions without losing grades",()=>{
 let farm=estate();farm.market.stock={wheat:9000,carrot:179};
 farm.production.reserve={wheat:240,carrot:240};
 farm.loadedByCrop={wheat:13,carrot:5};farm.loaded=18;
 production.add(farm,"loaded","carrot",{premium:5});
 farm=reload(farm);
 assert.equal(farm.market.stock.wheat,9000);
 assert.equal(market.deposit(farm).count,1);
 assert.equal(farm.loaded,17);
 assert.equal(farm.loadedByCrop.wheat,13);
 assert.equal(farm.market.stock.wheat,9000);
 assert.equal(production.grades(farm,"loaded","carrot").premium,4);
 assert.ok(market.upgradeMarket(farm).ok);
 assert.equal(market.stockCapacity(farm),420);
 assert.equal(market.deposit(farm).count,4);
 assert.ok(market.upgradeMarket(farm).ok);
 assert.equal(market.stockCapacity(farm),900);
 assert.deepEqual(market.MARKET_TIERS.slice(0,3).map(tier=>tier.orders),[3,4,5]);
 assert.ok(market.MARKET_TIERS.slice(3).every(tier=>tier.orders===5));
 assert.ok(market.MARKET_TIERS.slice(3).every((tier,i)=>tier.storage>market.MARKET_TIERS[i+2].storage));
 farm.market.orders=[];farm.market.nextOrderId=7;
 market.tick(farm,15000);
 assert.ok(farm.market.orders.some(order=>order.kind==="premium"));
 assert.equal(reload(farm).market.orders[0].kind,"premium");
});

test("cargo bodies stack independently with trailers and existing fallback carries the full load",()=>{
 let farm=estate();
 assert.equal(rules.capacity(farm),108);
 assert.ok(ops.upgradeTractor(farm).ok);
 for(const capacity of [120,140,168]){
  assert.ok(ops.upgradeCargoBody(farm).ok);
  assert.equal(rules.capacity(farm),capacity);
 }
 assert.equal(farm.operations.tractor,1);
 farm.loaded=164;farm.loadedByCrop={wheat:164};
 ops.wear(farm,"tractor",100);
 farm=reload(farm);
 assert.equal(farm.carrier,3);assert.equal(farm.loaded,164);
 assert.equal(farm.operations.cargoBody,3);
 assert.equal(market.deposit(farm).count,164);
 assert.ok(ops.service(farm,"tractor","service").ok);
 assert.ok(rules.selectCarrier(farm,4).ok);
 assert.equal(rules.capacity(farm),168);
});

test("five-stage estate simulation tracks actual yields, bulk trips, capacity, costs and commercial scale",t=>{
 const stages=[
  {name:"Early",beds:6,carrier:3,market:0,cultivation:0,crate:0,crop:"carrot"},
  {name:"Mid",beds:24,carrier:4,market:1,cultivation:0,crate:2,crop:"wheat"},
  {name:"Max land",beds:48,carrier:4,market:2,cultivation:0,crate:3,crop:"wheat"},
  {name:"Advanced",beds:48,carrier:4,market:2,cultivation:2,crate:4,blend:"advanced",body:1,crop:"wheat"},
  {name:"Estate",beds:48,carrier:4,market:2,cultivation:4,crate:6,blend:"estate",body:3,crop:"wheat"}
 ];
 const totals=[];
 for(const stage of stages){
  const farm=estate();
  Object.assign(farm,{unlocked:stage.beds,carrier:stage.carrier,trailers:stage.beds>=48?3:0});
  farm.market.tier=stage.market;
  farm.operations.cargoBody=stage.body||0;
  farm.market.stock={};
  if(stage.name==="Early"){farm.irrigation.fill(0);farm.bakery.level=0;}
  if(stage.name==="Mid"){farm.irrigation.fill(1);farm.bakery.level=2;farm.bakery.factories.mill.tier=1;}
  let fertilizer=0,harvest=0,trips=0,wages=0,investment=0,peakCrate=0;
  for(let field=0;field<stage.beds/6;field++){
   if(stage.cultivation){
    for(let n=0;n<stage.cultivation;n++){investment+=rules.nextCultivation(farm,field).price;assert.ok(rules.improveCultivation(farm,field).ok);}
    investment+=rules.SPECIALTY_PRICE;assert.ok(rules.specialize(farm,field,"grain").ok);
   }
   if(stage.blend){fertilizer+=ops.fertilizer(farm,field,stage.blend).price;assert.ok(ops.fertilize(farm,field,"cash",stage.blend).ok);}
   farm.crates[field].level=stage.crate;
   farm.fieldWorkers[field]={hired:true,paidUntil:DAY};
  }
  for(let i=0;i<stage.beds;i++){
   assert.ok(rules.plotAction(farm,i,100000,stage.crop).ok);
   if(farm.plots[i].phase==="planted")rules.plotAction(farm,i,100001);
  }
  rules.update(farm,200000);
  for(let field=0;field<stage.beds/6;field++){
   for(let i=field*6;i<field*6+6;i++){
    while(farm.plots[i].phase==="ready"){
     const result=rules.performFieldWorkerAction(farm,field,i,200000);
     harvest+=result.picked||0;
     peakCrate=Math.max(peakCrate,rules.crateCount(farm,field));
     if(!result.ok){
      rules.loadCrateIntoVehicle(farm,field);
      if(farm.loaded){assert.ok(market.deposit(farm).ok);trips++;}else assert.fail("full crate cannot move");
     }
    }
   }
   while(rules.crateCount(farm,field)){
    rules.loadCrateIntoVehicle(farm,field);
    if(farm.loaded===rules.capacity(farm)){assert.ok(market.deposit(farm).ok);trips++;}
   }
  }
  if(farm.loaded){assert.ok(market.deposit(farm).ok);trips++;}
  assert.equal((farm.market.stock[stage.crop]||0)+(farm.production.reserve[stage.crop]||0),harvest);
  rules.advanceDay(farm,DAY,true);const before=farm.coins;
  rules.payFieldWorkers(farm);wages=before-farm.coins;
  farm.production.pressure="thriving";farm.production.commercial.done=4;
  const offers=production.contractOffers(farm);
  const sale=production.proceeds(stage.crop,production.grades(farm,"market",stage.crop));
  const flour=bakery.canStartProcess(farm,"flour")?bakery.factoryQuote(farm,"flour"):null;
  const collected=flour?bakery.startProcess(farm,"flour").job.count:0;
  const throughput=flour?Math.floor(DAY/flour.durationMs)*collected:0;
  assert.equal(farm.crates.reduce((sum,crate)=>sum+Object.values(crate.cargo).reduce((a,b)=>a+b,0),0),0);
  totals.push({harvest,sale});
  if(stage.blend){
   const base=totals[2].sale,doses=ops.fertilizer(farm,0,stage.blend).uses;
   const netExtra=sale-base-fertilizer/(doses/6);
   t.diagnostic(`${stage.name}: cultivation-only payback floor ${Math.ceil(investment/netExtra)} harvest rounds if every unit sells at listed grade value; excludes capital outside cultivation and selling limits`);
  }
  t.diagnostic(`${stage.name}: ${harvest} harvest, ${trips} trips, peak crate ${peakCrate}, ${sale} grade-adjusted stock value, ${fertilizer} fertilizer, ${wages} daily field payroll, ${investment} cultivation and specialization across all fields, ${offers.length} commercial offers, ${throughput} flour/day theoretical with continuous inputs`);
 }
 assert.deepEqual(totals.map(stage=>stage.harvest),[48,144,288,576,816]);
 assert.ok(totals.at(-1).sale>totals[2].sale);
});

test("CSS immersive component has no native fullscreen API and game retains escape messaging",()=>{
 const source=fs.readFileSync("src/components/SunpatchFarm.tsx","utf8");
 assert.doesNotMatch(source,/requestFullscreen|fullscreenElement|fullscreenchange|nativeFullScreen|allowFullScreen/);
 assert.match(fs.readFileSync("src/components/sunpatch-shell.css","utf8"),/data-immersive=true[^{}]*\{\s*position:fixed/);
 assert.match(source,/Exit full screen/);
 assert.match(source,/document.body.style.overflow = priorOverflow/);
 assert.match(source,/event.key !== "Escape"/);
 assert.match(fs.readFileSync("public/games/sunpatch-simple/game.js","utf8"),/AVO_FARM_EXIT_FULLSCREEN/);
});

test("estate contractor delivers across crates with exact market units and no lost remainder",()=>{
 const farm=estate();farm.market.tier=2;
 farm.crates[0]={level:6,cargo:{wheat:105}};farm.crates[1]={level:6,cargo:{wheat:105}};
 assert.ok(ops.hireDriver(farm,"estate").ok);
 assert.equal(ops.driverQuote(farm,"estate").capacity,180);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 rules.advanceDay(farm,ops.DRIVERS.estate.travel,true);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 assert.equal(farm.market.stock.wheat,90);
 assert.equal(farm.production.reserve.wheat,90);
 assert.equal(rules.crateCount(farm,0)+rules.crateCount(farm,1),30);
});

test("specialty counter orders select qualified lots and preserve ordinary inventory",()=>{
 let farm=estate();farm.market.tier=2;farm.market.orders=[];farm.market.nextOrderId=7;
 farm.market.stock={carrot:100};production.add(farm,"market","carrot",{premium:45});
 market.tick(farm,15000);
 const offered=farm.market.orders[0];
 assert.equal(offered.kind,"premium");
 assert.equal(offered.grade,"premium");
 const count=offered.items.carrot;
 farm=reload(farm);
 assert.ok(market.serve(farm,offered.id).ok);
 assert.deepEqual(production.grades(farm,"market","carrot"),{standard:55,premium:45-count});
});

test("workstations explain independent blockers and free actions remain available below the seed reserve",()=>{
 const farm=estate();
 farm.coins=0;
 assert.equal(rules.affordability(farm,0).ok,true);
 farm.bakery.livestock.coop={animals:3,stored:48,equipment:false};
 farm.bakery.nextEggAt=20000;
 assert.deepEqual(bakery.feedingBlockers(farm,"coop","wheat"),[
  "Feeding cycle already in progress","Collect stored products first","Need 2 more Wheat"
 ]);
 assert.equal(bakery.feedAnimals(farm,"coop","wheat").ok,false);
 const factory=farm.bakery.factories.mill;
 assert.deepEqual(bakery.factoryCollectionBlockers(farm,"mill"),["No batch queued"]);
 factory.jobs=[{product:"flour",count:7,dueAt:0,ready:true}];
 farm.bakery.pantry.flour=116;
 farm.market.stock.flour=market.stockCapacity(farm);
 assert.deepEqual(bakery.factoryCollectionBlockers(farm,"mill"),["Pantry and market need 3 more spaces"]);
 farm.bakery.pantry.flour=113;
 assert.ok(bakery.collectProcess(farm,"mill").ok);
 assert.equal(farm.bakery.pantry.flour,120);
});

test("legacy estate fertilizer remains unchanged and future tiers have monotonic productivity",()=>{
 const old=estate();
 old.version=17;old.operations.fertilizer[0]={blend:"estate",remaining:14,until:DAY};
 old.plots[0]={crop:"wheat",phase:"growing",fertilized:true,blend:"estate",wateredAt:1000,remaining:0,regrows:0};
 const farm=reload(old);
 assert.equal(farm.operations.fertilizer[0].blend,"legacyEstate");
 assert.equal(farm.plots[0].blend,"legacyEstate");
 assert.equal(rules.growthDuration(farm.plots[0],farm,0),Math.ceil(rules.CROPS.wheat.growthMs*.45*.72));
 assert.equal(ops.fertilize(farm,1,"cash","growth").ok,false);
 const tiers=["standard","advanced","estate"].map(id=>ops.fertilizer(farm,1,id));
 assert.ok(tiers.every((tier,i)=>!i||tier.yield>tiers[i-1].yield&&tier.rate<tiers[i-1].rate&&tier.uses>tiers[i-1].uses));
 assert.ok(ops.fertilize(farm,1,"cash","advanced").ok);
 assert.equal(reload(farm).operations.fertilizerPreference,"advanced");
});

test("paid market attendant pauses at the player counter and resumes when it closes",()=>{
 const farm=estate();farm.market.stock.carrot=1;
 assert.ok(market.hire(farm).ok);
 assert.equal(market.tick(farm,3000,farm.dayClock,true).events.some(e=>e.type==="served"),false);
 assert.equal(farm.market.stock.carrot,1);
 assert.ok(market.tick(farm,3000).events.some(e=>e.type==="served"));
 assert.equal(farm.market.stock.carrot,undefined);
});
