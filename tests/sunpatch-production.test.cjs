const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const ops=rules.operations,production=rules.production,day=rules.WORKER_DAY_MS;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:300000,unlocked:48,harvests:200,carrier:4,trailers:3,farmhouse:4});
 farm.irrigation[0]=1;
 farm.cropAccess={strawberry:true,blueberry:true,wheat:true};
 farm.bakery.level=4;
 farm.bakery.licenses={blueberryPie:true};
 farm.bakery.dairyLevel=4;farm.bakery.coopLevel=3;
 Object.assign(farm.bakery.livestock.dairy,{animals:4,stored:0});
 Object.assign(farm.bakery.livestock.coop,{animals:5,stored:0});
 farm.bakery.factories.mill.tier=2;farm.bakery.factories.sugarworks.tier=2;
 farm.bakery.nextOrderAt=300000;
 farm.market.nextArrivalAt=300000;
 farm.market.stock={carrot:30,wheat:30,blueberry:30,sugarcane:30};
 farm.bakery.pantry={flour:6,sugar:4,butter:2,milk:4,eggs:4};
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
const dawn=farm=>{rules.advanceDay(farm,day,true);production.tickDay(farm);};
function manualWorkshop(farm,building,resource){
 const input=building==="mill"?"wheat":"sugarcane",count=farm.market.stock[input];
 const balance=farm.coins;
 assert.equal(bakery.runFactory(farm,building).ok,false);
 assert.ok(bakery.stageFactory(farm,building).ok);
 assert.equal(farm.market.stock[input],count);
 const job=bakery.runFactory(farm,building,false,"pantry");
 assert.ok(job.ok);
 assert.equal(bakery.runFactory(farm,building).ok,false);
 assert.ok(farm.market.stock[input]<count);
 assert.equal(farm.coins,balance-job.spent);
 const pantry=farm.bakery.pantry[resource]||0;
 bakery.tick(farm,job.job.dueAt,0,false,building);
 assert.equal(farm.bakery.pantry[resource]||0,pantry);
 assert.equal(farm.bakery.factories[building].jobs[0].ready,true);
 assert.ok(bakery.collectProcess(farm,building).ok);
 assert.equal(farm.bakery.pantry[resource],pantry+job.job.count);
 assert.equal(bakery.collectProcess(farm,building).ok,false);
}

test("saved field plans shrink 3 to 2 to 1 to 0 and ignore planted crops",()=>{
 const farm=estate(),field=0;
 assert.ok(rules.hirePlanter(farm,field).ok);
 assert.ok(rules.assignPlanter(farm,field,["carrot","blueberry","strawberry"]).ok);
 assert.deepEqual(rules.fieldPlan(farm,field),["carrot","blueberry","strawberry"]);
 assert.ok(rules.assignPlanter(farm,field,["blueberry","strawberry"]).ok);
 assert.deepEqual(rules.fieldPlan(farm,field),["blueberry","strawberry"]);
 assert.ok(rules.assignPlanter(farm,field,["strawberry"]).ok);
 assert.equal(rules.performPlanterAction(farm,field,0,1000).crop,"strawberry");
 assert.deepEqual(rules.fieldPlan(reload(farm),field),["strawberry"]);
 assert.ok(rules.assignPlanter(farm,field,[]).ok);
 assert.equal(rules.planterTarget(farm,field),null);
 assert.equal(farm.planters[field].hired,true);
 assert.deepEqual(rules.fieldPlan(reload(farm),field),[]);
 assert.equal(farm.plots[0].crop,"strawberry");
});

test("normal equipment wears 20 percent more slowly and grade reduces it further",()=>{
 const plain=estate(),graded=estate();
 assert.ok(ops.service(graded,"mill","upgrade").ok);
 for(let i=0;i<20;i++){ops.use(plain,"mill",1);ops.use(graded,"mill",1);}
 assert.ok(ops.condition(plain,"mill").condition>=84);
 assert.ok(ops.condition(graded,"mill").condition>ops.condition(plain,"mill").condition);
 assert.equal(reload(plain).operations.equipment.mill.wear,plain.operations.equipment.mill.wear);
 const service=ops.serviceInfo(plain,"mill").service;
 ops.wear(plain,"mill",100);
 assert.ok(ops.serviceInfo(plain,"mill").service>service*2);
});

test("contractor tiers quote actual trips and retain unused time across dawn",()=>{
 const farm=estate();
 farm.crates[0]={level:2,cargo:{carrot:25}};
 farm.crates[1]={level:2,cargo:{blueberry:30}};
 farm.crates[2]={level:2,cargo:{wheat:28}};
 const local=ops.driverQuote(farm,"local"),commercial=ops.driverQuote(farm,"commercial"),estateCrew=ops.driverQuote(farm,"estate");
 assert.equal(local.waiting,83);
 assert.ok(local.price<commercial.price&&commercial.price<estateCrew.price);
 assert.ok(local.throughput<commercial.throughput&&commercial.throughput<estateCrew.throughput);
 ops.wear(farm,"tractor",100);
 assert.ok(ops.hireDriver(farm,"estate").ok);
 assert.equal(ops.hireDriver(farm,"commercial").ok,false);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 assert.equal(farm.operations.driver.field,1);
 rules.advanceDay(farm,estateCrew.travel,true);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 assert.equal(farm.market.stock.wheat+farm.production.reserve.wheat,58);
 assert.ok(farm.crates.every(crate=>!Object.keys(crate.cargo).length));
 rules.advanceDay(farm,day,true);
 assert.equal(ops.driverActive(reload(farm)),true);
 assert.equal(ops.tickDriver(farm,market.deliverCrate),true); // Finishes its booked return leg.
 assert.equal(ops.tickDriver(farm,market.deliverCrate),false);
});

test("rolling pressure needs multiple days and never mutates base prices or yields",()=>{
 const farm=estate(),base=JSON.stringify(rules.CROPS);
 for(let i=0;i<3;i++){
  rules.recordCoins(farm,2500,"revenue");dawn(farm);
  if(i<2)assert.equal(farm.production.pressure,"stable");
 }
 assert.equal(farm.production.pressure,"thriving");
 farm.coins=700;
 for(let i=0;i<3;i++){
  rules.recordCoins(farm,-20);dawn(farm);
 }
 assert.equal(farm.production.pressure,"struggling");
 assert.equal(JSON.stringify(rules.CROPS),base);
 assert.equal(rules.growthDuration("carrot",farm,1),rules.CROPS.carrot.growthMs);
 assert.equal(production.unit("milk"),24);
});

test("milk and eggs can be routed, sold once, and credited to livestock products",()=>{
 let farm=estate();
 farm.bakery.livestock.dairy.stored=8;farm.bakery.livestock.coop.stored=10;
 assert.ok(production.setRouting(farm,"dairy","market").ok);
 assert.ok(production.setRouting(farm,"coop","split").ok);
 assert.equal(bakery.collectAnimals(farm,"dairy").count,8);
 assert.equal(bakery.collectAnimals(farm,"coop").count,10);
 assert.equal(farm.market.stock.milk,8);
 assert.equal(farm.market.stock.eggs,5);
 assert.equal(farm.bakery.pantry.eggs,9);
 farm.market.orders=[{id:1,name:"Nora",items:{milk:2,eggs:3},createdAt:0,dueAt:60000,reward:105}];
 const coins=farm.coins;
 assert.ok(market.serve(farm,1).ok);
 assert.equal(market.serve(farm,1).ok,false);
 assert.equal(farm.coins,coins+105);
 farm=reload(farm);
 assert.equal(farm.market.stock.milk,6);
 assert.equal(farm.production.cash.days["day-1"].livestock,105);
 assert.ok(farm.production.cash.recent.some(row=>row.product==="milk"&&row.delta===105));
 assert.ok(production.transferLivestock(farm,"milk","pantry","reserve",2).ok);
 assert.ok(production.transferReserve(farm,"milk","market",2).ok);
 assert.equal(farm.market.stock.milk,8);
});

test("player takes over dairy and egg collection, staff resume afterwards",()=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 assert.ok(production.setRouting(farm,"dairy","market").ok);
 assert.ok(production.setRouting(farm,"coop","market").ok);
 farm.bakery.livestock.dairy.stored=9;
 farm.bakery.livestock.coop.stored=7;
 bakery.tick(farm,1,0,false,"dairy");
 assert.equal(farm.market.stock.milk,undefined);
 assert.equal(farm.market.stock.eggs,4);
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"market",limit:3}).count,3);
 bakery.tick(farm,1);
 assert.equal(farm.market.stock.milk,6);
 assert.equal(farm.bakery.pantry.milk,7);
 farm.bakery.livestock.coop.stored=6;
 bakery.tick(farm,1,0,false,"coop");
 assert.equal(farm.market.stock.eggs,4);
 assert.equal(bakery.collectAnimals(farm,"coop",{destination:"reserve",limit:2}).count,2);
 bakery.tick(farm,1);
 assert.equal(farm.production.reserve.eggs,2);
 assert.equal(farm.market.stock.eggs,6);
 assert.equal(farm.bakery.livestock.coop.stored,0);
});

test("manual flour and sugar wait for pickup and take inputs once",()=>{
 manualWorkshop(estate(),"mill","flour");
 manualWorkshop(estate(),"sugarworks","sugar");
});

test("operators pause their own workshop and pick up its saved work after exit",()=>{
 for(const [facility,product] of [["mill","flour"],["sugarworks","sugar"]]){
  let farm=estate();
  assert.ok(bakery.hireStaff(farm,"processor").ok);
  assert.ok(bakery.assignStaff(farm,"processor",product,25).ok);
  assert.ok(bakery.stageFactory(farm,facility).ok);
  farm=reload(farm);
  bakery.tick(farm,10,0,false,facility);
  assert.equal(farm.bakery.factories[facility].jobs.length,0);
  const {job}=bakery.runFactory(farm,facility,false,"pantry");
  bakery.tick(farm,job.dueAt,0,false,facility);
  const pantry=farm.bakery.pantry[product]||0;
  farm=reload(farm);
  assert.equal(farm.bakery.factories[facility].jobs[0].ready,true);
  bakery.tick(farm,500);
  assert.equal(farm.bakery.pantry[product],pantry+job.count);
  assert.equal(bakery.collectProcess(farm,facility).ok,false);
 }
});

test("organic fertilizer requires certification and can produce certified wheat through delivery",()=>{
 let farm=estate();
 farm.irrigation[0]=0;
 assert.equal(production.certify(farm,"organic").ok,false);
 farm.irrigation[0]=1;
 assert.ok(production.certify(farm,"organic").ok);
 assert.ok(ops.fertilizer(farm,0,true).price>ops.fertilizer(farm,0).price);
 assert.ok(ops.fertilize(farm,0,"cash",true).ok);
 rules.plotAction(farm,0,1000,"wheat");rules.plotAction(farm,0,1000,"wheat");
 rules.update(farm,32000);
 assert.ok(rules.plotAction(farm,0,32000,"wheat").ok);
 assert.ok(rules.loadVehicle(farm).ok);
 assert.ok(market.deposit(farm).ok);
 farm=reload(farm);
 assert.ok(production.grades(farm,"market","wheat").organic>0);
 const until=production.certification(farm,"organic").until;
 farm.dayClock=(until-3)*day;
 const notice=production.nextCertificate(farm);
 assert.equal(notice.id,"organic");
 assert.ok(production.certify(farm,"organic").ok);
 assert.ok(production.certification(farm,"organic").until>until);
});

test("free-range eggs and specialty milk are produced only with compliant batches",()=>{
 const farm=estate();
 assert.ok(production.certify(farm,"range").ok);
 assert.equal(production.certify(farm,"dairy").ok,false);
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 const employee=ops.roster(farm).find(row=>row.key==="bakery:dairy");
 assert.ok(ops.train(farm,employee).ok);
 assert.equal(production.certify(farm,"dairy").ok,false);
 rules.advanceDay(farm,ops.activeTraining(farm,employee.key)[0].remaining,true);ops.finishTraining(farm);
 assert.ok(production.certify(farm,"dairy").ok);
 assert.ok(bakery.feedAnimals(farm,"coop","wheat").ok);
 assert.ok(bakery.feedAnimals(farm,"dairy","wheat").ok);
 bakery.tick(farm,30000,0,false,"dairy");
 const grades=production.grades(farm,"pen:dairy","milk");
 assert.ok(grades.certified>0);
 assert.ok(production.grades(farm,"pen:coop","eggs").certified>0);
 ops.wear(farm,"coop",40);
 assert.equal(production.certification(farm,"range").active,false);
 assert.ok(production.certification(farm,"range").until>0);
});

test("bakery quality follows ingredient lots and only all-organic ingredients qualify",()=>{
 let farm=estate();
 const id="blueberryPie",inputs=bakery.recipeInputs(id);
 for(const {from,id:ingredient,qty} of inputs){const stock=production.stock(farm,from);production.add(farm,from,ingredient,{premium:stock[ingredient]||qty});}
 const bake=bakery.bake(farm,id);
 assert.equal(bake.job.grade,"premium");
 bakery.tick(farm,bake.job.dueAt);
 assert.ok(production.grades(farm,"baked",id).premium>0);
 assert.ok(production.certify(farm,"organic").ok);
 assert.equal(production.recipeGrade(farm,{organic:8,standard:1}),"premium");
 assert.equal(production.recipeGrade(farm,{organic:9}),"organic");
 const order={id:5,items:{[id]:1},dueAt:50000,reward:275};
 farm.bakery.orders=[order];
 assert.ok(bakery.serve(farm,5).earned>order.reward);
 assert.ok(farm.production.cash.recent.some(row=>row.category==="bakery"));
});

test("commercial deliveries reserve requested stock and record proceeds once",()=>{
 let farm=estate();
 farm.production.days=[1,2,3].map(day=>({day,revenue:2100,net:800,departments:4,stress:0,cash:8000}));
 farm.dayClock=3*day;farm.business.relationships=10;
 const offer=production.contractOffer(farm);
 assert.ok(offer?.items.milk&&offer.items.eggs);
 assert.ok(production.contract(farm,"accept").ok);
 assert.equal(production.contract(farm,"accept").ok,false);
 assert.equal(production.contract(farm,"fulfil").ok,false);
 farm.market.stock={...offer.items};
 farm=reload(farm);
 assert.equal(market.wholesaleDetails(farm).count,0);
 const cash=farm.coins;
 assert.ok(production.contract(farm,"fulfil").ok);
 assert.equal(production.contract(farm,"fulfil").ok,false);
 assert.equal(farm.coins,cash+offer.reward);
 assert.equal(farm.production.commercial.done,1);
 assert.equal(farm.production.cash.days["day-4"].commercial,offer.reward);
});

test("finance captures employee sales and classified costs without turning inventory into cash",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 farm.market.orders=[{id:31,name:"Nora",items:{carrot:3},dueAt:70000,reward:44}];
 market.tick(farm,3000);
 assert.ok(farm.production.cash.recent.some(entry=>entry.label.includes("Rosa Velásquez sold 3 carrots")));
 assert.ok(ops.fertilize(farm,0).ok);
 ops.wear(farm,"mill",100);
 assert.ok(ops.service(farm,"mill","service").ok);
 assert.ok(bakery.buySupply(farm,"wheat").ok);
 const cash=farm.coins,view=production.summary(farm);
 assert.ok(view.value>0&&view.by.repairs>0&&view.by.fertilizer>0&&view.by.supplies>0);
 assert.equal(farm.coins,cash);
 assert.equal(view.ledger.revenue,44);
 farm=reload(farm);
 assert.deepEqual(production.summary(farm),view);
});

test("a v16 save retains liens, staff, equipment, pantry stock, and the current contractor",()=>{
 const farm=estate();
 assert.ok(rules.business.borrow(farm,"field:2").ok);
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 assert.ok(ops.hireDriver(farm).ok);
 ops.wear(farm,"tractor",38);
 farm.version=16;delete farm.production;farm.operations.driver={day:1,field:-1,arrival:0};
 const modern=reload(farm);
 assert.equal(modern.version,21);
 assert.deepEqual(modern.business.loans,farm.business.loans);
 assert.equal(modern.bakery.staff.coop.hired,true);
 assert.equal(modern.operations.driver.tier,"commercial");
 assert.equal(modern.operations.equipment.tractor.wear,38);
 assert.deepEqual(modern.bakery.pantry,farm.bakery.pantry);
 assert.deepEqual(modern.production.standards,{});
});

test("the bakery can prioritize organic lots, and a cancelled draft returns the same grades",()=>{
 let farm=estate(),id="blueberryPie";
 assert.ok(production.certify(farm,"organic").ok);
 const inputs=bakery.recipeInputs(id);
 inputs.forEach(({from,id,qty})=>production.add(farm,from,id,{organic:qty}));
 assert.ok(bakery.prepareIngredient(farm,id,0,true).ok);
 farm=reload(farm);
 assert.deepEqual(farm.bakery.prep.lots[0],{organic:inputs[0].qty});
 assert.ok(bakery.cancelPrep(farm));
 assert.equal(production.grades(farm,"market","blueberry").organic,inputs[0].qty);
 for(let i=0;i<inputs.length;i++)assert.ok(bakery.prepareIngredient(farm,id,i,true).ok);
 for(let i=0;i<bakery.MIX_TAPS;i++)assert.ok(bakery.mixPrep(farm).ok);
 assert.equal(bakery.placePreparedBake(farm,0).job.grade,"organic");
});

test("completed certified inventory survives a lapse while ongoing work must still qualify",()=>{
 const farm=estate();
 assert.ok(production.certify(farm,"range").ok);
 assert.ok(bakery.feedAnimals(farm,"coop","wheat").ok);
 const until=production.certification(farm,"range").until;
 farm.dayClock=(until-1)*day;
 assert.equal(production.certification(farm,"range").grace,true);
 bakery.tick(farm,25000,0,false,"coop");
 assert.ok(production.grades(farm,"pen:coop","eggs").premium>0);
 assert.equal(production.grades(farm,"pen:coop","eggs").certified,undefined);
 assert.ok(production.certify(farm,"range").ok);
 assert.ok(production.certification(farm,"range").active);
});

test("ordinary market orders request eggs and milk once their buildings operate",()=>{
 const farm=estate();
 farm.market.orders=[];farm.market.nextOrderId=4;farm.market.nextArrivalAt=0;
 market.tick(farm,1);
 assert.ok(farm.market.orders[0].items.eggs);
 farm.market.orders=[];farm.market.nextOrderId=8;farm.market.nextArrivalAt=0;
 market.tick(farm,1);
 assert.ok(farm.market.orders[0].items.milk);
});

test("a filled estate coop can earn free-range certification by expanding rather than reducing its flock",()=>{
 let farm=rules.initial();
 farm.coins=400000;farm.unlocked=48;farm.bakery.level=5;
 farm.bakery.coopLevel=bakery.COOP_TIERS.length-1;
 const hens=bakery.livestockInfo(farm,"coop").limit;
 farm.bakery.livestock.coop.animals=hens;
 farm.bakery.livestock.coop.animals=14;
 assert.equal(rules.production.certification(farm,"range").ready,true);
 farm.bakery.livestock.coop.animals=hens;
 assert.equal(rules.production.certify(farm,"range").ok,false);
 const quote=bakery.coopRunQuote(farm);
 assert.equal(quote.current,hens);
 while(!rules.production.certification(farm,"range").checks.find(row=>row[0]==="Outdoor space")[1]){
  assert.ok(bakery.expandCoopRun(farm).ok);
 }
 assert.ok(rules.production.certify(farm,"range").ok);
 assert.equal(farm.bakery.livestock.coop.animals,hens);
 const upkeep=bakery.coopRunQuote(farm).upkeep-120;
 const cash=farm.coins;
 bakery.tick(farm,1);
 assert.equal(farm.coins,cash-upkeep);
 bakery.tick(farm,1);
 assert.equal(farm.coins,cash-upkeep);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(farm.bakery.livestock.coop.animals,hens);
 assert.equal(rules.production.certification(farm,"range").active,true);
});
