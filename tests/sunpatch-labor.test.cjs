const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,production,business,WORKER_DAY_MS:DAY}=rules;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:150,coins:180000,farmhouse:5,carrier:4,ownedCarriers:[0,1,2,3,4]});
 Object.assign(farm.bakery,{level:5,nextOrderAt:1e8,dairyLevel:3,coopLevel:3});
 farm.cropAccess={...farm.cropAccess,wheat:true,sugarcane:true};
 for(const site of Object.values(farm.bakery.factories))site.tier=2;
 farm.market.stock={wheat:300,sugarcane:300,corn:300};
 farm.bakery.pantry.milk=80;
 return farm;
}

test("hand, channel and automatic irrigation have distinct worker and player cycles",()=>{
 const farm=estate();
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const plant=(i,now)=>rules.plotAction(farm,i,now,"carrot");
 plant(0,1000);plant(1,1000);
 assert.equal(rules.fieldWorkerTarget(farm,0,1000).action,"water");
 assert.equal(plant(0,1100).action,"water");
 assert.equal(farm.plots[1].phase,"planted");
 assert.equal(farm.operations.equipment["irrigation:0"],undefined);
 farm.irrigation[0]=1;
 plant(2,1100);
 const channel=rules.fieldWorkerTarget(farm,0,1200);
 assert.equal(channel.group,true);
 assert.equal(rules.performFieldWorkerAction(farm,0,channel.index,1200).count,2);
 assert.equal(farm.operations.equipment["irrigation:0"].age,1);
 farm.irrigation[0]=2;
 plant(3,1300);plant(4,1310);
 assert.equal(farm.plots[3].phase,"growing");
 assert.equal(farm.plots[4].phase,"growing");
 assert.equal(rules.fieldWorkerTarget(farm,0,1320),null);
 assert.equal(farm.operations.equipment["irrigation:0"].age,1);
 farm.irrigation[0]=3;
 ops.wear(farm,"irrigation:0",100);
 plant(5,1400);
 assert.equal(farm.plots[5].phase,"planted");
 assert.equal(rules.fieldWorkerTarget(farm,0,1401).index,5);
 assert.ok(rules.performFieldWorkerAction(farm,0,5,1402).ok);
 plant(6,1405);
 farm.plots[5].phase="empty";plant(5,1410);
 assert.equal(farm.plots[5].phase,"planted");
 assert.ok(ops.service(farm,"irrigation:0","service").ok);
 assert.ok(rules.update(farm,1420));
 assert.equal(farm.plots[5].phase,"growing");
 assert.equal(rules.fieldWorkerTarget(farm,0,1420),null);
});

test("max irrigation simulation groups six beds per cycle over ten active days", t=>{
 const farm=estate();
 farm.irrigation[0]=3;
 for(let date=0;date<10;date++){
  for(let cycle=0;cycle<12;cycle++){
   const now=1_000_000+date*DAY+cycle*75000;
   for(let i=0;i<6;i++){
    while(farm.plots[i].phase!=="empty"){
     rules.plotAction(farm,i,now);
     farm.loaded=0;farm.loadedByCrop={};farm.carried=0;farm.carriedByCrop={};
    }
    assert.equal(rules.plotAction(farm,i,now+100*i).action,"plant");
    assert.equal(farm.plots[i].phase,"growing");
   }
  }
  rules.advanceDay(farm,DAY,true);
 }
 const item=farm.operations.equipment["irrigation:0"],condition=ops.condition(farm,"irrigation:0");
 assert.equal(item.age,120);
 assert.ok(condition.condition>75);
 assert.equal(condition.broken,false);
 t.diagnostic(`720 plantings, 120 cycles, ${condition.condition}% condition, 0 services or breakdowns`);
});

test("legacy tractor migrates and fallback preserves trailers, grades, carried and loaded cargo",t=>{
 const farm=rules.normalize({version:17,carrier:4,trailers:3,coins:30000,unlocked:12,
  carried:6,carriedByCrop:{carrot:6},loaded:72,loadedByCrop:{carrot:72},operations:{tractor:3}});
 assert.deepEqual(farm.ownedCarriers,[0,1,2,3,4]);
 production.add(farm,"loaded","carrot",{premium:72});
 ops.wear(farm,"tractor",100);rules.update(farm);
 assert.equal(farm.carrier,3);assert.equal(rules.capacity(farm),12);
 ops.wear(farm,"wheelbarrow",100);rules.update(farm);
 assert.equal(farm.carrier,2);
 assert.ok(rules.selectCarrier(farm,1).ok);assert.ok(rules.selectCarrier(farm,0).ok);
 assert.equal(rules.selectCarrier(farm,4).ok,false);
 const restored=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(restored.loaded,72);assert.equal(restored.carried,6);
 assert.equal(market.deposit(restored).count,78);
 assert.equal(production.grades(restored,"market","carrot").premium,72);
 assert.ok(ops.service(restored,"tractor","service").ok);
 assert.ok(rules.selectCarrier(restored,4).ok);
 assert.equal(restored.trailers,3);assert.equal(restored.operations.tractor,3);
 assert.equal(rules.capacity(restored),108);
 for(const [owned,fallback] of [[[0,1,3],1],[[0,3],0]]){
  farm.ownedCarriers=owned;farm.carrier=3;rules.update(farm);assert.equal(farm.carrier,fallback);
 }
 t.diagnostic("Tractor → wheelbarrow → large basket. Switched through small basket and hands, delivered 78 items, then repaired tractor.");
});

test("stock policies account for queued, baked and in-flight goods and round up to real batches",t=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"millOperator").ok);
 bakery.tick(farm,100);
 assert.equal(farm.bakery.factories.mill.jobs.length,0);
 assert.ok(bakery.assignStaff(farm,"millOperator","flour",7).ok);
 bakery.tick(farm,2000);
 let goal=bakery.stockGoal(farm,"millOperator");
 assert.equal(goal.queued,6);assert.equal(goal.batches,1);
 bakery.tick(farm,2000);
 goal=bakery.stockGoal(farm,"millOperator");
 assert.equal(goal.queued,12);assert.equal(goal.batches,0);
 bakery.tick(farm,40000);
 assert.equal(farm.bakery.pantry.flour,12);
 assert.equal(bakery.automationSpend(farm),36);
 const state=farm.bakery;
 state.orders=[{items:{carrotCake:5}},{items:{carrotCake:2}}];
 state.products.carrotCake=2;state.jobs=[{recipe:"carrotCake"}];
 assert.equal(bakery.ingredientDemand(farm,"flour"),4);
 bakery.assignStaff(farm,"millOperator","flour",7,"combined");
 assert.equal(bakery.stockGoal(farm,"millOperator").goal,11);
 bakery.assignStaff(farm,"millOperator","flour",7,"demand");
 assert.equal(bakery.stockGoal(farm,"millOperator").goal,4);
 t.diagnostic("Fixed goal 7 produced 12 flour in two 6-unit batches, costing 36.");
});

test("cash reserve and daily budget cap automation, confirmed work can use Oren and resumes on another line",t=>{
 const farm=estate();
 for(const id of ["millOperator","creamOperator","processor"])assert.ok(bakery.hireStaff(farm,id).ok);
 bakery.assignStaff(farm,"millOperator","flour",18);
 bakery.assignStaff(farm,"processor","flour",18);
 assert.match(bakery.operatorWork(farm,"processor").reason,/Backup/);
 farm.coins=5010;
 bakery.tick(farm,2000);
 assert.equal(bakery.operatorWork(farm,"millOperator").reason,"Cash reserve");
 assert.equal(farm.bakery.factories.mill.jobs.length,0);
 farm.coins=30000;
 farm.operations.workshops.budget=18;
 bakery.tick(farm,2000);bakery.tick(farm,2000);
 assert.equal(bakery.automationSpend(farm),18);
 assert.equal(bakery.operatorWork(farm,"millOperator").reason,"Daily workshop budget reached");
 assert.equal(bakery.operator(farm,"creamery","cream",true),"processor");
 bakery.assignStaff(farm,"creamOperator","butter",12);
 assert.equal(bakery.operator(farm,"creamery","cream",true),"processor");
 assert.ok(bakery.delegation(farm,"cream",10,true).ok);
 assert.match(bakery.operatorWork(farm,"creamOperator").reason,/delegated|Line/);
 assert.ok(bakery.delegation(farm,"sugar",8,true).ok);
 bakery.tick(farm,4000,0,false,"creamery");
 assert.equal(bakery.automationSpend(farm),18);
 assert.equal(farm.bakery.factories.sugarworks.jobs.length,2);
 bakery.tick(farm,4000);
 assert.equal(farm.bakery.factories.creamery.jobs.length,2);
 rules.advanceDay(farm,DAY,true);
 assert.equal(bakery.automationSpend(farm),0);
 t.diagnostic("No automated spend at 5,010 cash with a 5,000 reserve; spent exactly 18 within the daily cap.");
});

test("staffing and worn equipment modestly affect incident exposure, training and hardship reduce it",t=>{
 const sample=(key,options,condition,trained,pressure)=>{
  const farm=estate();
  farm.production.pressure=pressure;
  if(condition)ops.wear(farm,options.asset,68);
  if(trained)farm.business.courses[key]={level:2,until:0};
  for(let count=1;count<=1000;count++){
   if(business.recordTask(farm,key,options))return count;
  }
 };
 const normal=sample("bakery:baker",{asset:"bakery"});
 const short=sample("bakery:baker",{asset:"bakery",understaffed:true});
 const worn=sample("bakery:millOperator",{asset:"mill"},true);
 const fresh=sample("bakery:millOperator",{asset:"mill"});
 assert.ok(normal>short);assert.ok(fresh>worn);
 assert.ok(sample("bakery:millOperator",{asset:"mill"},true,true)>worn);
 assert.ok(sample("bakery:millOperator",{asset:"mill"},true,false,"struggling")>worn);
 t.diagnostic(`First incident after ${normal} normal vs ${short} understaffed bakery tasks, and ${fresh} healthy vs ${worn} worn mill tasks`);
});

test("thriving opens several capacity-scaled offers without changing wear, base prices or crop yield",t=>{
 const farm=estate();farm.production.commercial.done=4;
 farm.market.stock.wheat=0;farm.market.stock.sugarcane=0;farm.market.stock.corn=0;
 const stable=production.contractOffers(farm);
 const baseline=structuredClone(farm);
 farm.production.pressure="thriving";
 const thriving=production.contractOffers(farm);
 assert.equal(stable.length,1);assert.equal(thriving.length,3);
 for(const offer of thriving)for(const [id,count] of Object.entries(offer.items))assert.ok(count<=Math.floor(production.contractCapacity(farm,id)*1.25));
 assert.ok(production.contract(farm,"accept",thriving[1].key).ok);
 assert.equal(production.contractOffer(farm).name,thriving[1].name);
 ops.use(farm,"mill",8);ops.use(baseline,"mill",8);
 assert.deepEqual(farm.operations.equipment.mill,baseline.operations.equipment.mill);
 assert.equal(production.unit("carrot"),rules.CROPS.carrot.unitValue);
 assert.equal(rules.growthDuration("carrot",farm,0),rules.growthDuration("carrot",baseline,0));
 t.diagnostic(`Commercial offer pool grew from ${stable.length} to ${thriving.length} choices`);
});

test("Oren can cover a staffed pantry goal across workshops when its regular operator is off shift",()=>{
 const farm=estate();
 for(const id of ["processor","millOperator","sugarOperator"])assert.ok(bakery.hireStaff(farm,id).ok);
 bakery.assignStaff(farm,"millOperator","flour",6);
 bakery.assignStaff(farm,"sugarOperator","sugar",6);
 farm.operations.staff["bakery:millOperator"].trainingUntil=DAY;
 farm.operations.staff["bakery:sugarOperator"].trainingUntil=DAY;
 assert.equal(bakery.operatorWork(farm,"processor").facility,"mill");
 bakery.tick(farm,2000);
 assert.equal(farm.bakery.factories.mill.jobs.length,1);
 assert.equal(bakery.operatorWork(farm,"processor").facility,"sugarworks");
 bakery.tick(farm,2000);
 assert.equal(farm.bakery.factories.sugarworks.jobs.length,1);
 assert.equal(bakery.automationSpend(farm),bakery.PROCESSING.flour.price+bakery.PROCESSING.sugar.price);
});

test("operators surface real shortages and the existing resolver understands the exact missing stock",()=>{
 const farm=estate(),guide=require("../public/games/sunpatch-simple/guidance").create(rules,bakery);
 assert.ok(bakery.hireStaff(farm,"sugarOperator").ok);
 bakery.assignStaff(farm,"sugarOperator","sugar",18,"combined");
 farm.market.stock.sugarcane=0;
 const work=bakery.operatorWork(farm,"sugarOperator");
 assert.equal(work.requirement.id,"sugarcane");
 assert.equal(work.requirement.from,"market");
 assert.equal(guide.progress(farm,work.requirement),0);
 farm.crates[0].cargo.sugarcane=15;
 assert.equal(guide.route(farm,work.requirement).view,"crate");
 assert.ok(ops.serviceInfo(farm,"sugarworks"));
 ops.wear(farm,"sugarworks",100);
 assert.equal(guide.route(farm,bakery.operatorWork(farm,"sugarOperator").requirement).tab,"service");
 const restored=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.deepEqual(restored.bakery.staff.sugarOperator,farm.bakery.staff.sugarOperator);
 assert.deepEqual(restored.operations.workshops,farm.operations.workshops);
});
