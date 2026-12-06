const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const ops=rules.operations,business=rules.business,DAY=rules.WORKER_DAY_MS;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:140000,unlocked:48,harvests:120,carrier:4,trailers:2,farmhouse:4});
 farm.bakery.level=3;farm.bakery.licenses.blueberryPie=true;
 farm.operations.tractor=2;
 farm.market.stock={blueberry:36,carrot:32,corn:24};
 farm.bakery.pantry={flour:36,sugar:28,butter:18};
 farm.bakery.nextOrderAt=DAY;
 return farm;
}
function nextDay(farm){rules.advanceDay(farm,DAY,true);business.tickDay(farm);}
const restore=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function drawIncident(farm,key,options,count=1000){
 let incident=null;
 for(let i=0;i<count&&!incident;i++)incident=business.recordTask(farm,key,options);
 return incident;
}

test("maintenance alerts queue, recall a reminder and escalate an ignored issue",()=>{
 let farm=estate();
 ops.wear(farm,"oven:0",40);ops.wear(farm,"tractor",40);
 const alert=business.nextAlert(farm);
 assert.equal(alert.stage,1);
 assert.equal(alert.condition,60);
 assert.equal(alert.repair,Math.round(alert.price*3.2));
 assert.match(alert.downtime,/until/);
 assert.ok(business.acknowledge(farm,alert.id,"ignore"));
 const other=business.nextAlert(farm);
 assert.notEqual(other.id,alert.id);
 assert.ok(business.acknowledge(farm,other.id,"remind"));
 farm=restore(farm);
 assert.equal(business.nextAlert(farm),null);
 rules.advanceDay(farm,120000,false);
 assert.equal(business.nextAlert(farm),null);
 rules.advanceDay(farm,120000,true);
 assert.equal(business.nextAlert(farm).id,other.id);
 ops.wear(farm,alert.id,46);
 assert.equal(business.nextAlert(farm).id,alert.id);
 assert.match(business.nextAlert(farm).label,/Critical/);
});

test("authorizing service from an alert charges one quoted price and resets its notice",()=>{
 const farm=estate();
 ops.wear(farm,"tractor",40);
 const alert=business.nextAlert(farm),cash=farm.coins;
 assert.ok(business.acknowledge(farm,alert.id,"inspect"));
 assert.ok(ops.service(farm,alert.id,"service").ok);
 assert.equal(farm.coins,cash-alert.service);
 assert.equal(farm.business.days["day-1"].maintenance,alert.service);
 assert.equal(farm.business.alerts.tractor,undefined);
 assert.equal(ops.service(farm,alert.id,"service").ok,false);
 assert.equal(farm.coins,cash-alert.service);
 ops.wear(farm,"tractor",40);
 assert.equal(business.nextAlert(farm).id,"tractor");
});

test("tap mixing saves partial progress and only loads an oven after the final tap",()=>{
 let farm=estate(),id="blueberryPie";
 const inputs=bakery.recipeInputs(id),before=farm.market.stock.blueberry;
 for(let i=0;i<inputs.length;i++)assert.ok(bakery.prepareIngredient(farm,id,i).ok);
 assert.equal(farm.market.stock.blueberry,before-inputs[0].qty);
 assert.ok(bakery.mixPrep(farm).ok);
 assert.equal(farm.bakery.prep.stirs,1);
 assert.equal(bakery.placePreparedBake(farm,0).ok,false);
 farm=restore(farm);
 assert.equal(farm.bakery.prep.stirs,1);
 for(let tap=2;tap<=bakery.MIX_TAPS;tap++)assert.equal(bakery.mixPrep(farm).complete,tap===bakery.MIX_TAPS);
 assert.equal(bakery.mixPrep(farm).ok,false);
 assert.ok(bakery.placePreparedBake(farm,0).ok);
 assert.equal(farm.market.stock.blueberry,before-inputs[0].qty);
 assert.equal(bakery.placePreparedBake(farm,1).ok,false);
});

test("entering the kitchen hands over active ovens and serving while preserving the next staff shift",()=>{
 const farm=estate(),id="blueberryPie";
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 assert.ok(bakery.assignStaff(farm,"baker",id).ok);
 const paid=bakery.bake(farm,id);
 assert.ok(paid.ok);
 assert.ok(bakery.prepareIngredient(farm,id,1).ok);
 farm.bakery.orders=[{id:1,items:{[id]:2},reward:625,dueAt:600000}];
 const cash=farm.coins;
 const result=bakery.tick(farm,paid.job.dueAt,0,true);
 assert.ok(result.events.some(event=>event.type==="oven-ready"));
 assert.ok(!result.events.some(event=>event.type.startsWith("staff-")));
 assert.equal(farm.bakery.products[id],undefined);
 assert.equal(farm.bakery.jobs[0].manual,true);
 assert.deepEqual(farm.bakery.prep.added,[1]);
 assert.equal(farm.coins,cash);
 assert.ok(bakery.unloadBake(farm,paid.job.id).ok);
 assert.ok(bakery.serve(farm,1).ok);
 assert.equal(bakery.serve(farm,1).ok,false);
 farm.bakery.products[id]=2;
 farm.bakery.orders.push({id:2,items:{[id]:2},reward:560,dueAt:600000});
 assert.ok(bakery.tick(farm,400,0,true).events.every(event=>event.type!=="staff-served"));
 assert.ok(bakery.tick(farm,400,0,false).events.some(event=>event.type==="staff-served"));
 assert.equal(farm.coins,cash+1185);
});

test("role courses reduce actual incident exposure and training changes live market cadence",()=>{
 const trained=estate(),novice=estate(),key="market";
 for(const farm of [trained,novice])assert.ok(market.hire(farm).ok);
 const before=business.metrics(trained,key);
 assert.ok(business.train(trained,key).ok);
 assert.equal(market.status(trained),"training");
 const course=business.courseInfo(trained,key,market.MARKET_WORKER.dailyWage);
 rules.advanceDay(trained,course.duration,true);
 ops.finishTraining(trained);
 assert.equal(market.status(trained),"working");
 assert.ok(business.metrics(trained,key).risk<before.risk);
 const employee=ops.roster(trained).find(row=>row.key===key);
 assert.ok(ops.train(trained,employee).ok);
 rules.advanceDay(trained,60001,true);
 ops.finishTraining(trained);
 for(const farm of [trained,novice]){
  farm.market.orders=[{id:10,items:{carrot:2},reward:24,dueAt:90000}];
  farm.market.nextArrivalAt=90000;
  market.tick(farm,2500);
 }
 assert.equal(trained.market.nextServiceAt-trained.market.clock,1890);
 assert.equal(novice.market.nextServiceAt-novice.market.clock,2100);
 for(let i=0;i<200;i++){
  business.recordTask(trained,key,{value:220});
  business.recordTask(novice,key,{value:220});
 }
 assert.equal(novice.business.reports.length,1);
 assert.equal(trained.business.reports.length,0);
});

test("poor-condition machinery and understaffing do not suppress routine incidents",()=>{
 const farm=estate();
 ops.wear(farm,"tractor",68);
 assert.equal(drawIncident(estate(),"bakery:baker",{value:400,understaffed:true}).type,"baker");
 const reduced=restore(farm);
 assert.equal(drawIncident(reduced,"hauler",{value:300,asset:"tractor"}).type,"hauler");

 const first=drawIncident(farm,"field:0",{value:100});
 assert.equal(first.type,"field");
 assert.equal(drawIncident(farm,"planter:0",{value:100}),null);
 const quote=business.incidentQuote(farm,first.id),cash=farm.coins;
 assert.equal(business.nextIncident(farm).id,first.id);
 business.seeIncident(farm,first.id);
 assert.equal(business.nextIncident(farm),null);
 assert.ok(business.resolve(farm,first.id,"replace").ok);
 assert.equal(business.resolve(farm,first.id,"replace").ok,false);
 assert.equal(farm.coins,cash-quote.amount);
 assert.equal(restore(farm).business.reports.find(report=>report.id===first.id).resolution,"replace");
});

test("only a paid incident during active insurance gets one capped claim",()=>{
 const farm=estate(),initial=business.POLICIES.liability;
 assert.ok(business.enroll(farm,"liability").ok);
 assert.equal(business.enroll(farm,"liability").ok,false);
 assert.equal(business.covered(farm,"liability"),false);
 const earlier=drawIncident(farm,"market",{value:1000});
 assert.equal(earlier.covered,false);
 nextDay(farm);
 const cash=farm.coins;
 assert.equal(business.tickDay(farm),false);
 assert.equal(farm.coins,cash);
 assert.equal(business.covered(farm,"liability"),true);
 farm.business.exposure["bakery:baker"]={food:7998,routine:0};
 const serious=business.recordTask(farm,"bakery:baker",{value:900});
 assert.equal(serious.serious,true);
 assert.equal(serious.covered,true);
 assert.equal(business.claim(farm,serious.id).ok,false);
 assert.ok(business.resolve(farm,serious.id,"compensation").ok);
 const due=business.incidentQuote(farm,serious.id).claimable;
 assert.equal(due,Math.min(initial.limit,serious.paid-initial.deductible));
 assert.ok(business.claim(farm,serious.id).ok);
 assert.equal(business.claim(restore(farm),serious.id).ok,false);
 assert.ok(business.cancelPolicy(farm,"liability").ok);
 assert.equal(business.covered(farm,"liability"),true);
 nextDay(farm);
 assert.equal(business.covered(farm,"liability"),false);
});

test("sales preserve cargo and animal production, and buy/resell cannot create cash",()=>{
 const farm=estate();
 farm.loaded=65;farm.loadedByCrop={corn:65};
 assert.equal(business.saleQuote(farm,"trailers").eligible,false);
 assert.equal(business.sellAsset(farm,"trailers").ok,false);
 assert.equal(farm.loaded,65);
 farm.loaded=0;farm.loadedByCrop={};
 const cash=farm.coins;
 assert.ok(rules.buyTrailer(farm).ok);
 assert.ok(business.sellAsset(farm,"trailers").ok);
 assert.ok(farm.coins<cash);
 bakery.upgradeDairy(farm);
 bakery.buyAnimal(farm,"dairy");
 farm.bakery.nextMilkAt=200;
 assert.equal(business.sellAsset(farm,"dairy").ok,false);
 farm.bakery.nextMilkAt=0;farm.bakery.livestock.dairy.stored=3;
 assert.ok(business.sellAsset(farm,"dairy").ok);
 assert.equal(farm.bakery.livestock.dairy.animals,1);
 assert.equal(farm.bakery.livestock.dairy.stored,3);
 assert.equal(business.sellAsset(farm,"dairy").ok,false);
});

test("financing locks collateral, permits a lien payoff at sale and never books borrowed cash as sales",()=>{
 const farm=estate(),id="trailers";
 assert.equal(business.financeQuote(farm,"field:0"),null);
 const quote=business.financeQuote(farm,id),cash=farm.coins;
 assert.ok(business.borrow(farm,id).ok);
 assert.equal(farm.coins,cash+quote.principal);
 assert.equal(farm.ledger["day-1"],undefined);
 assert.equal(business.borrow(farm,id).ok,false);
 assert.equal(business.borrow(farm,"tractor").ok,false);
 assert.equal(business.saleQuote(farm,id).payoff,quote.total);
 assert.ok(business.sellAsset(farm,id).ok);
 assert.equal(farm.business.loans.length,0);
 assert.equal(farm.coins,cash+quote.principal+Math.floor(4200*.46)-quote.total);
});

test("repayment uses active dawns, has no compounding penalties, and can be restructured once",()=>{
 let farm=estate();
 const terms=business.financeQuote(farm,"tractor");
 assert.ok(business.borrow(farm,"tractor").ok);
 farm.coins=5;
 rules.advanceDay(farm,DAY*700,false);
 assert.equal(business.tickDay(farm),false);
 nextDay(farm);
 assert.equal(farm.business.loans[0].overdue,2);
 assert.equal(farm.business.loans[0].balance,terms.total);
 assert.equal(business.tickDay(farm),false);
 assert.equal(business.restructure(farm,"tractor").ok,true);
 assert.equal(business.restructure(farm,"tractor").ok,false);
 farm=restore(farm);
 assert.equal(farm.business.loans[0].extended,true);
 assert.equal(farm.business.loans[0].balance,terms.total);
 farm.coins=40000;
 for(let i=0;i<5;i++)nextDay(farm);
 assert.equal(farm.business.loans.length,0);
 assert.equal(farm.business.repayments,1);
});

test("established suppliers offer a real lower upfront quote and are repaid through the ledger",()=>{
 const farm=estate();
 ops.wear(farm,"tractor",100);
 const repair=ops.serviceInfo(farm,"tractor").service;
 assert.equal(business.supplierQuote(farm,repair).eligible,false);
 assert.equal(ops.service(farm,"tractor","service","terms").ok,false);
 assert.ok(ops.fertilize(farm,0).ok);
 assert.ok(ops.fertilize(farm,1).ok);
 const quote=business.supplierQuote(farm,repair);
 assert.equal(quote.eligible,true);
 assert.ok(quote.total>repair);
 farm.coins=quote.deposit+10;
 assert.equal(ops.service(farm,"tractor","service").ok,false);
 assert.ok(ops.service(farm,"tractor","service","terms").ok);
 assert.equal(ops.tractor(farm).broken,false);
 assert.equal(farm.coins,10);
 assert.equal(ops.service(farm,"tractor","service","terms").ok,false);
 assert.equal(business.supplierQuote(farm,repair).eligible,false);
 farm.coins=30000;
 for(let i=0;i<3;i++)nextDay(farm);
 assert.equal(farm.business.loans.length,0);
 assert.equal(farm.business.repayments,1);
});

test("v15 saves retain staff, assets and prepared food with an empty business history",()=>{
 const farm=estate();
 farm.version=15;
 delete farm.business;
 farm.bakery.prep={recipe:"blueberryPie",added:[0,1,2,3],mixed:true};
 farm.fieldWorkers[0]={hired:true,paidUntil:DAY};
 farm.operations.staff["field:0"]={shifts:13,trained:1,trainingUntil:0};
 const restored=restore(farm);
 assert.equal(restored.version,19);
 assert.equal(restored.coins,farm.coins);
 assert.equal(restored.trailers,farm.trailers);
 assert.deepEqual(restored.business.loans,[]);
 assert.deepEqual(restored.operations.staff,farm.operations.staff);
 assert.equal(restored.bakery.prep.stirs,bakery.MIX_TAPS);
 assert.equal(restored.bakery.prep.mixed,true);
});

test("direct insurance settlement works with only the player's share available",()=>{
 const farm=estate();
 assert.ok(business.enroll(farm,"liability").ok);
 nextDay(farm);
 const report=drawIncident(farm,"market",{value:1000});
 const {directCover,amount}=business.incidentQuote(farm,report.id);
 assert.ok(directCover>0);
 const due=amount-directCover;
 farm.coins=due+rules.seedReserve(farm);
 assert.equal(business.resolve(farm,report.id,"refund").ok,false);
 assert.ok(business.resolve(farm,report.id,"refund",true).ok);
 assert.equal(farm.coins,rules.seedReserve(farm));
 assert.equal(business.claim(farm,report.id).ok,false);
 assert.equal(business.resolve(farm,report.id,"refund",true).ok,false);
 assert.equal(farm.business.days["day-2"].claims,directCover);
 assert.equal(farm.business.days["day-2"].incidents,amount);
});
