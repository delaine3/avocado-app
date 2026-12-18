const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const ops=rules.operations;
const DAY=rules.WORKER_DAY_MS;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:500000,unlocked:48,carrier:4,trailers:3,harvests:160,farmhouse:4});
 farm.bakery.level=4;
 return farm;
}
const roundTrip=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)),Date.now()+90*DAY);

test("a single assigned crop is planted across the whole field",()=>{
 const farm=estate(),field=4,start=rules.FIELDS[field].start;
 farm.cropAccess.strawberry=true;
 assert.ok(rules.hirePlanter(farm,field).ok);
 assert.ok(rules.assignPlanter(farm,field,["strawberry"]).ok);
 for(let index=start;index<start+6;index++){
  assert.equal(rules.planterTarget(farm,field).crop,"strawberry");
  assert.equal(rules.performPlanterAction(farm,field,index,1000).crop,"strawberry");
 }
 assert.equal(rules.planterTarget(farm,field),null);
 assert.deepEqual(roundTrip(farm).planters[field].crops,["strawberry"]);
});

test("fertilizer is bought per field and runs out after watering cycles or active days",()=>{
 const farm=estate(),start=rules.FIELDS[4].start;
 assert.ok(ops.fertilizer(farm,4).price>ops.fertilizer(farm,0).price);
 const price=ops.fertilizer(farm,4).price,balance=farm.coins;
 assert.ok(ops.fertilize(farm,4).ok);
 assert.equal(farm.coins,balance-price);
 assert.equal(farm.ledger["day-1"].expenses,price);
 assert.equal(ops.fertilizer(farm,0).remaining,0);
 assert.equal(ops.fertilize(farm,4).ok,false);
 rules.plotAction(farm,start,1000);
 rules.plotAction(farm,start,1000);
 assert.equal(ops.fertilizer(farm,4).remaining,17);
 assert.equal(rules.growthDuration(farm.plots[start],farm,4),5200);
 assert.equal(rules.growthDuration("carrot",farm,0),6500);
 const restored=roundTrip(farm);
 assert.equal(restored.plots[start].fertilized,true);
 rules.update(restored,6200);
 assert.equal(restored.plots[start].remaining,9);
 for(let i=0;i<17;i++)assert.ok(ops.useFertilizer(restored,4));
 assert.equal(ops.useFertilizer(restored,4),false);
 assert.ok(ops.fertilizer(restored,4).expired);
 assert.ok(ops.fertilize(restored,4).ok);
 rules.advanceDay(restored,DAY*99,false);
 assert.equal(ops.fertilizer(restored,4).remaining,18);
 rules.advanceDay(restored,DAY*3,true);
 assert.ok(ops.fertilizer(restored,4).expired);
 assert.equal(ops.fertilizer(restored,4).remaining,0);
});

test("raises happen at capped paid-shift milestones and track actual wages",()=>{
 let farm=estate();
 const key="field:0",base=rules.FIELD_WORKERS[0].dailyWage;
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 for(let shift=2;shift<=6;shift++){
  assert.ok(rules.advanceDay(farm,DAY,true));
  assert.ok(rules.payFieldWorkers(farm));
  assert.equal(farm.ledger["day-"+shift].wages,base);
 }
 let pay=ops.payInfo(farm,key,base);
 assert.equal(pay.shifts,6);
 assert.equal(pay.raiseReady,true);
 assert.equal(pay.currentWage,base);
 assert.equal(pay.wage,Math.round(base*1.08));
 farm=roundTrip(farm);
 assert.equal(ops.payInfo(farm,key,base).shifts,6);
 rules.advanceDay(farm,DAY,true);
 assert.ok(rules.payFieldWorkers(farm));
 assert.equal(rules.payFieldWorkers(farm),false);
 assert.equal(farm.ledger["day-7"].wages,pay.wage);
 for(let i=0;i<70;i++){rules.advanceDay(farm,DAY,true);rules.payFieldWorkers(farm);}
 pay=ops.payInfo(farm,key,base);
 assert.equal(pay.wage,Math.round(base*1.24));
 assert.equal(pay.next,0);
});

test("training costs money, uses active shift time, and improves speed",()=>{
 const farm=estate();
 rules.hirePlanter(farm,0);
 const entry=ops.roster(farm).find(row=>row.key==="planter:0");
 const cost=ops.trainingPrice(entry.spec.dailyWage,0),balance=farm.coins;
 assert.ok(ops.train(farm,entry).ok);
 assert.equal(farm.coins,balance-cost);
 assert.equal(rules.planterStatus(farm,0),"training");
 assert.equal(ops.train(farm,{...entry,status:"training"}).ok,false);
 rules.advanceDay(farm,60000,false);
 assert.equal(rules.planterStatus(farm,0),"training");
 rules.advanceDay(farm,60000,true);
 assert.equal(rules.planterStatus(farm,0),"working");
 assert.equal(ops.trainedRate(roundTrip(farm),entry.key),.9);
});

test("hourly contractor delivers independently and carries unused time past dawn",()=>{
 const farm=estate();
 farm.crates[0].cargo={carrot:10};
 farm.crates[1].cargo={wheat:11};
 farm.loaded=6;farm.loadedByCrop={strawberry:6};
 const balance=farm.coins;
 assert.ok(ops.hireDriver(farm).ok);
 assert.ok(ops.hireDriver(farm).ok,"Same-tier contracts can be extended");
 assert.equal(farm.operations.driver.hours,16);
 assert.equal(farm.coins,balance-2*ops.DRIVER_PRICE);
 farm.operations.driver.cursor=1;
 assert.equal(ops.tickDriver(farm,market.deliverCrate),true);
 assert.equal(farm.operations.driver.field,1);
 rules.advanceDay(farm,8000,true);
 assert.equal(ops.tickDriver(farm,market.deliverCrate),true);
 assert.equal(farm.market.stock.wheat,6);
 assert.equal(farm.production.reserve.wheat,5);
 assert.equal(farm.loaded,6);
 assert.equal(rules.loadCrateIntoVehicle(farm,0).count,10);
 assert.equal(rules.capacity(farm),108);
 rules.advanceDay(farm,DAY-8000,true);
 assert.equal(ops.driverActive(farm),true);
 assert.equal(ops.driverActive(roundTrip(farm)),true);
 assert.equal(ops.tickDriver(farm,market.deliverCrate),true); // Finishes its booked return leg.
 assert.equal(ops.tickDriver(farm,market.deliverCrate),false);
 assert.equal(farm.coins,balance-2*ops.DRIVER_PRICE);
});

test("tractor wear comes from trips and a breakdown preserves cargo and trailers",()=>{
 const farm=estate();
 assert.ok(ops.upgradeTractor(farm).ok);
 assert.ok(ops.upgradeTractor(farm).ok);
 assert.equal(ops.tractor(farm).speed,1.25);
 assert.equal(ops.tractor(farm).loading,.55);
 assert.ok(ops.upgradeTractor(farm).ok);
 for(let i=0;i<4;i++)ops.recordTrip(farm,3000);
 assert.ok(ops.condition(farm,"tractor").condition<100);
 assert.ok(ops.condition(farm,"trailers").condition<100);
 const before=ops.condition(farm,"tractor").condition;
 rules.advanceDay(farm,DAY*20,true);
 assert.equal(ops.condition(farm,"tractor").condition,before);
 ops.wear(farm,"tractor",100);
 farm.loaded=10;farm.loadedByCrop={corn:10};
 farm.crates[0].cargo={wheat:6};
 assert.equal(rules.loadCrateIntoVehicle(farm,0).ok,false);
 assert.ok(rules.unloadTractor(farm).ok);
 assert.equal(farm.carried,6);
 assert.equal(farm.loaded,4);
 assert.ok(market.deposit(farm,true).ok);
 assert.equal(farm.loaded,4);
 assert.equal(farm.market.stock.corn,3);
 assert.equal(farm.production.reserve.corn,3);
 assert.ok(ops.hireDriver(farm).ok);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 rules.advanceDay(farm,8000,true);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 assert.equal(farm.market.stock.wheat,3);
 assert.equal(farm.production.reserve.wheat,3);
 assert.ok(ops.upgradeTractor(farm).ok);
 assert.equal(ops.tractor(farm).broken,false);
 assert.equal(farm.trailers,3);
});

test("maintenance warning, prevention, repair and replacement preserve purchased benefits",()=>{
 const farm=estate();
 assert.equal(ops.condition(farm,"oven:0").label,"Excellent");
 ops.wear(farm,"oven:0",45);
 assert.equal(ops.condition(farm,"oven:0").label,"Needs service");
 const preventive=ops.serviceInfo(farm,"oven:0").service;
 assert.ok(ops.service(farm,"oven:0","service").ok);
 assert.equal(ops.condition(farm,"oven:0").condition,100);
 const priorAge=ops.condition(farm,"oven:0").age;
 ops.wear(farm,"oven:0",100);
 const emergency=ops.serviceInfo(farm,"oven:0").service;
 assert.ok(emergency>preventive*2);
 assert.ok(ops.service(farm,"oven:0","service").ok);
 assert.ok(ops.condition(farm,"oven:0").age>priorAge);
 assert.ok(ops.service(farm,"oven:0","upgrade").ok);
 ops.wear(farm,"oven:0",8);
 assert.ok(ops.service(farm,"oven:0","replace").ok);
 assert.equal(ops.condition(farm,"oven:0").age,0);
 assert.equal(ops.condition(roundTrip(farm),"oven:0").grade,1);
});

test("a broken oven leaves other slots usable and a factory queue pauses without losing inputs",()=>{
 const farm=estate();
 farm.bakery.licenses.carrotCake=true;
 farm.bakery.pantry={flour:4,sugar:4,eggs:4,milk:2};
 farm.market.stock={carrot:10,wheat:20};
 ops.wear(farm,"oven:0",100);
 assert.equal(bakery.placeBake(farm,"carrotCake",0).ok,false);
 assert.ok(bakery.placeBake(farm,"carrotCake",1).ok);
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 const {job}=bakery.startProcess(farm,"flour");
 assert.equal(farm.market.stock.wheat,16);
 const deadline=job.dueAt;
 ops.wear(farm,"mill",100);
 bakery.tick(farm,20000);
 assert.equal(job.dueAt,deadline+20000);
 assert.equal(farm.bakery.pantry.flour,2);
 assert.equal(bakery.canStartProcess(farm,"flour"),false);
 assert.ok(ops.service(farm,"mill","service").ok);
 bakery.tick(farm,deadline+1);
 assert.ok(farm.bakery.pantry.flour>2);
 farm.irrigation[0]=2;
 const speed=rules.growthDuration("carrot",farm,0);
 ops.wear(farm,"irrigation:0",100);
 assert.ok(rules.growthDuration("carrot",farm,0)>speed);
 assert.equal(farm.irrigation[0],2);
});

test("large livestock buildings support additional staff with manual care still available",()=>{
 const farm=estate();
 for(let i=0;i<5;i++){
  assert.ok(bakery.upgradeDairy(farm).ok);
  assert.ok(bakery.upgradeCoop(farm).ok);
 }
 assert.equal(bakery.livestockInfo(farm,"dairy").limit,9);
 assert.equal(bakery.livestockInfo(farm,"coop").limit,16);
 assert.deepEqual(bakery.staffing(farm,"dairy"),{required:2,working:0});
 farm.market.stock={wheat:100};
 assert.ok(bakery.feedAnimals(farm,"coop","wheat").ok);
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 bakery.tick(farm,1);
 const understaffed=farm.bakery.nextMilkAt-farm.bakery.clock;
 assert.ok(bakery.hireStaff(farm,"dairyHand").ok);
 assert.deepEqual(bakery.staffing(farm,"dairy"),{required:2,working:2});
 bakery.tick(farm,understaffed);
 assert.ok(farm.bakery.nextMilkAt-farm.bakery.clock<understaffed);
 const backup=roundTrip(farm);
 assert.equal(backup.bakery.dairyLevel,5);
 assert.equal(backup.bakery.coopLevel,5);
 assert.equal(backup.bakery.staff.dairyHand.hired,true);
});

test("v14 migration preserves livestock, inventory, workers, ovens, trailers and progression",()=>{
 const old=estate();
 old.version=14;delete old.operations;
 old.irrigation[3]=2;old.coins=240000;old.bakery.licenses.blueberryPie=true;
 old.bakery.jobs=[{id:1,recipe:"blueberryPie",slot:2,manual:true,startedAt:0,dueAt:17000}];
 old.bakery.dairyLevel=2;old.bakery.livestock.dairy={animals:2,stored:3,equipment:true};
 old.fieldWorkers[0]={hired:true,paidUntil:900000};
 old.market.stock={corn:80};
 const farm=roundTrip(old);
 assert.equal(farm.version,21);
 assert.equal(farm.coins,old.coins);
 assert.equal(farm.dayClock,old.dayClock);
 assert.deepEqual(farm.fieldWorkers,[{hired:true,paidUntil:DAY},...old.fieldWorkers.slice(1)]);
 assert.deepEqual(farm.bakery.jobs,old.bakery.jobs);
 assert.deepEqual(farm.bakery.livestock,old.bakery.livestock);
 assert.deepEqual(farm.market.stock,old.market.stock);
 assert.equal(farm.trailers,3);
 assert.equal(farm.irrigation[3],2);
 assert.equal(ops.condition(farm,"tractor").condition,100);
});

test("bakery preparation consumes individual ingredients, survives reload, and never double-charges",()=>{
 let farm=estate(),id="carrotCake";
 farm.bakery.licenses[id]=true;
 farm.bakery.pantry={flour:5,sugar:8,eggs:6,milk:5};
 farm.market.stock={carrot:9};
 const inputs=bakery.recipeInputs(id),balance=farm.coins;
 const first=inputs[0];
 assert.ok(bakery.prepareIngredient(farm,id,0).ok);
 assert.equal(farm.market.stock.carrot,9-first.qty);
 assert.equal(bakery.prepareIngredient(farm,id,0).ok,false);
 assert.equal(bakery.mixPrep(farm).ok,false);
 assert.equal(bakery.placePreparedBake(farm,0).ok,false);
 farm=roundTrip(farm);
 assert.deepEqual(farm.bakery.prep.added,[0]);
 inputs.slice(1).forEach((_,index)=>assert.ok(bakery.prepareIngredient(farm,id,index+1).ok));
 assert.equal(bakery.mixPrep(farm).complete,true);
 ops.wear(farm,"oven:0",100);
 assert.equal(bakery.placePreparedBake(farm,0).ok,false);
 assert.ok(bakery.placePreparedBake(farm,1).ok);
 assert.equal(farm.coins,balance-bakery.RECIPES[id].bakeFee);
 assert.equal(farm.bakery.pantry.flour,3);
 assert.equal(farm.bakery.prep,null);
 assert.ok(bakery.prepareIngredient(farm,id,1).ok);
 assert.ok(bakery.cancelPrep(farm));
 assert.equal(farm.bakery.pantry.flour,3);
});

test("maintenance grace persists and normal failures are staggered even under load",()=>{
 const farm=estate();
 ops.wear(farm,"tractor",70);
 assert.ok(ops.service(farm,"tractor","service").ok);
 const safe=roundTrip(farm);
 ops.use(safe,"tractor",1000);
 assert.equal(ops.condition(safe,"tractor").condition,100);
 rules.advanceDay(safe,ops.WEAR_GRACE_MS,true);
 safe.production.pressure="struggling";
 for(const asset of ["tractor","trailers"])safe.operations.equipment[asset]={wear:99,age:100,grade:0};
 ops.use(safe,"tractor",20);
 assert.equal(ops.condition(safe,"tractor").broken,true);
 ops.use(safe,"trailers",20);
 assert.equal(ops.condition(safe,"trailers").condition,1);
 const restored=roundTrip(safe);
 rules.advanceDay(restored,ops.WEAR_GRACE_MS,true);
 ops.use(restored,"trailers",20);
 assert.equal(ops.condition(restored,"trailers").broken,false);
 rules.advanceDay(restored,ops.WEAR_GRACE_MS,true);
 ops.use(restored,"trailers",20);
 assert.equal(ops.condition(restored,"trailers").broken,true);
});

test("routine wear ignores farm wealth and moderate warnings stay on the dashboard",()=>{
 const farm=estate(),rich=estate();
 rich.coins*=10;rich.production.pressure="thriving";
 for(const state of [farm,rich])for(let i=0;i<160;i++)ops.use(state,"tractor",1);
 assert.deepEqual(farm.operations.equipment.tractor,rich.operations.equipment.tractor);
 assert.equal(rules.business.nextAlert(farm).id,"tractor");
 assert.equal(rules.business.nextAlert(farm,true),null);
 ops.use(farm,"tractor",100);
 assert.equal(rules.business.nextAlert(farm,true).id,"tractor");
});

test("approval readiness excludes unaffordable and scheduled requests",()=>{
 const farm=estate();
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const key="field:0";
 assert.equal(ops.approvalReady(farm,{key,kind:"transfer",value:{blockers:["Training"]}}),false);
 assert.equal(ops.approvalReady(farm,{key,kind:"develop",value:{price:farm.coins+1}}),false);
 assert.equal(ops.approvalReady(farm,{key,kind:"develop",value:{price:0}}),true);
 ops.person(farm,key).overtimeDay=rules.dayNumber(farm.dayClock);
 assert.equal(ops.approvalReady(farm,{key,kind:"leave"}),false);
 assert.equal(ops.estateApprovalReady(farm,{fee:farm.coins+1,kind:"project",row:{key}}),false);
});
