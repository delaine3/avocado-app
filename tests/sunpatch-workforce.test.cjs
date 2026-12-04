const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,production,WORKER_DAY_MS:DAY}=rules;
const evening=DAY/3,overnight=DAY*13/24;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,farmhouse:5,coins:200000,carrier:4,ownedCarriers:[0,1,2,3,4]});
 farm.market.tier=2;
 farm.bakery.level=5;
 farm.bakery.factories.creamery.tier=3;
 farm.bakery.factories.mill.tier=3;
 farm.bakery.pantry={milk:100,flour:70,sugar:70,butter:40,eggs:40};
 farm.market.stock={strawberry:100,carrot:100,wheat:100};
 return farm;
}
function tick(farm,ms){
 const events=[];
 for(let i=0;i<ms;i+=250){farm.dayClock+=250;events.push(...bakery.tick(farm,250).events);}
 return events;
}
test("opening and shift boundaries, infrastructure prerequisites, after-hours cover and real premiums",()=>{
 let farm=estate();
 assert.equal(ops.clock(farm).text,"09:00");
 assert.equal(ops.clock(farm,evening-1).text,"16:59");
 assert.equal(ops.clock(farm,evening).text,"17:00");
 assert.equal(ops.clock(farm,overnight).text,"22:00");
 assert.equal(ops.clock(farm,DAY).text,"09:00");
 farm.farmhouse=1;
 assert.equal(ops.upgradeHours(farm,"market").ok,false);
 farm.farmhouse=5;
 assert.ok(market.hire(farm).ok);
 const price=ops.hoursQuote(farm,"market").price,cash=farm.coins;
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.equal(cash-farm.coins,price);
 farm.dayClock=evening;
 assert.equal(market.status(farm),"offshift");
 assert.equal(market.openForTrade(farm),false);
 assert.ok(ops.hireCoverage(farm,"market",1).ok);
 const expected=ops.coverageQuote(farm,"market",1).wage;
 const balance=farm.coins;
 assert.ok(market.payWorker(farm));
 assert.equal(balance-farm.coins,expected);
 assert.equal(expected,Math.round(market.MARKET_WORKER.dailyWage*1.3));
 assert.ok(market.openForTrade(farm));
 assert.equal(market.payWorker(farm),false);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.ok(ops.hireCoverage(farm,"market",2).ok);
 farm.dayClock=overnight;
 assert.equal(market.status(farm),"unpaid");
 const overnightBalance=farm.coins;
 assert.ok(market.payWorker(farm));
 assert.equal(overnightBalance-farm.coins,Math.round(market.MARKET_WORKER.dailyWage*1.6));
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(market.status(farm),"working");
 assert.equal(market.payWorker(farm),false);
});
test("after-hours delivery holds physical stock and grades, then releases it at the next open",()=>{
 let farm=estate();
 farm.dayClock=evening;
 farm.loaded=8;farm.loadedByCrop={corn:8};production.add(farm,"loaded","corn",{premium:8});
 const cash=farm.coins;
 assert.equal(market.deposit(farm).count,8);
 assert.equal(farm.loaded,0);
 assert.equal(farm.market.stock.corn,undefined);
 assert.equal(farm.production.holding.corn,8);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 market.tick(farm,250);
 assert.equal(farm.production.holding.corn,8);
 farm.dayClock=DAY;
 market.tick(farm,250);
 assert.equal(farm.production.holding.corn,undefined);
 assert.equal(farm.production.reserve.corn+farm.market.stock.corn,8);
 assert.equal(production.grades(farm,"market","corn").premium,4);
 assert.equal(farm.coins,cash);
});
test("Ada and Celia learn paid skills and autonomously finish multiple products on one shift",()=>{
 const farm=estate();
 farm.bakery.licenses={carrotCake:true,strawberryShortcake:true};
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream"]);
 assert.deepEqual(bakery.qualifications(farm,"baker"),["carrotCake"]);
 const ada=bakery.skillQuote(farm,"creamOperator","butter"),celia=bakery.skillQuote(farm,"baker","strawberryShortcake"),balance=farm.coins;
 assert.ok(bakery.trainSkill(farm,"creamOperator","butter").ok);
 assert.ok(bakery.trainSkill(farm,"baker","strawberryShortcake").ok);
 assert.equal(balance-farm.coins,ada.price+celia.price);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"training");
 assert.equal(bakery.trainSkill(farm,"creamOperator","butter").ok,false);
 const events=tick(farm,300000);
 assert.ok(events.some(e=>e.type==="processed"&&e.product==="cream"));
 assert.ok(events.some(e=>e.type==="processed"&&e.product==="butter"));
 for(const recipe of ["carrotCake","strawberryShortcake"])
  assert.ok(events.some(e=>e.type==="baked"&&e.recipe===recipe),recipe);
 assert.deepEqual(bakery.qualifications(farm,"baker"),["carrotCake","strawberryShortcake"]);
});
test("closed workshop holds staffing but supports manual batches and an already loaded machine",()=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.dayClock=evening-250;
 bakery.tick(farm,250);
 assert.equal(farm.bakery.factories.creamery.jobs.length,1);
 const events=tick(farm,20000);
 assert.ok(events.some(e=>e.type==="processed"&&e.product==="cream"));
 assert.ok(!events.some(e=>e.type==="process-start"));
 const batch=bakery.startProcess(farm,"cream",0,true);
 assert.ok(batch.ok);
 bakery.tick(farm,batch.job.dueAt-farm.bakery.clock,farm.dayClock,false,"creamery");
 assert.ok(bakery.collectProcess(farm,"creamery").ok);
});
test("transfers retain qualified staff history; promotions and paid leave change actual work",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(bakery.assignStaff(farm,"processor","cream").ok);
 const key="bakery:processor",newKey="bakery:creamOperator";
 farm.operations.staff[key].shifts=12;
 farm.business.courses[key]={level:1,until:0};
 assert.ok(ops.decideRequest(farm,key+"|transfer","approve").ok);
 assert.equal(ops.person(farm,newKey).name,"Oren");
 assert.equal(farm.operations.staff[newKey].shifts,12);
 assert.equal(farm.business.courses[newKey].level,1);
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream"]);
 assert.equal(bakery.operator(farm,"creamery","cream"),"creamOperator");
 const before=ops.trainedRate(farm,newKey);
 assert.ok(ops.decideRequest(farm,newKey+"|promote","approve").ok);
 assert.ok(ops.trainedRate(farm,newKey)<before);
 assert.ok(ops.decideRequest(farm,newKey+"|leave","defer").ok);
 assert.equal(ops.decideRequest(farm,newKey+"|leave","approve").ok,false);
 farm.dayClock=DAY*2;
 assert.ok(ops.decideRequest(farm,newKey+"|leave","approve").ok);
 const balance=farm.coins;
 assert.ok(bakery.tickPayroll(farm));
 assert.ok(farm.coins<balance);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"leave");
 assert.ok(ops.hireCoverage(farm,newKey,0).ok);
 bakery.tickPayroll(farm);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.person(farm,newKey).name,"Oren");
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
});

test("commercial sales wait for opening and contractor cadence has no arbitrary trip ceiling",()=>{
 const farm=estate();
 farm.production.commercial.order={name:"Hotel",accepted:true,due:3,items:{carrot:3},grade:"standard",reward:100};
 farm.dayClock=evening;
 const balance=farm.coins;
 assert.equal(production.contract(farm,"fulfil").ok,false);
 assert.equal(farm.market.stock.carrot,100);
 assert.equal(farm.coins,balance);
 farm.dayClock=DAY;
 assert.ok(production.contract(farm,"fulfil").ok);
 assert.equal(farm.market.stock.carrot,97);
 assert.equal(farm.coins,balance+100);
 assert.ok(ops.hireDriver(farm,"local").ok);
 farm.operations.driver.trips=100;
 farm.crates[0].cargo={carrot:10};
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
 assert.equal(farm.operations.driver.field,0);
});
test("each shift cover owns a separate qualification portfolio",()=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(ops.upgradeHours(farm,"creamery").ok);
 assert.ok(ops.hireCoverage(farm,"bakery:creamOperator",1).ok);
 const cover=farm.operations.workforce.extra["bakery:creamOperator"][1];
 assert.deepEqual(cover.skills,["cream"]);
 assert.ok(bakery.trainSkill(farm,"creamOperator","butter",1).ok);
 farm.dayClock=cover.skillUntil;
 bakery.tick(farm,250);
 assert.deepEqual(cover.skills,["cream","butter"]);
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream"]);
});

test("v18 calendar time and payroll migrate to a 25-minute day while short timers keep their remaining duration",()=>{
 const old=estate();
 old.version=18;
 old.dayClock=300000;
 old.bakery.staff.creamOperator={hired:true,paidUntil:900000,assignment:"cream+butter"};
 old.operations.workforce.people["bakery:creamOperator"]={leaveUntil:1800000,skill:"cream",skillUntil:340000};
 old.operations.workshops={reserve:10000,budget:1};
 old.operations.fertilizer[0]={remaining:5,until:2700000};
 const farm=rules.normalize(old);
 assert.equal(farm.dayClock,500000);
 assert.equal(ops.clock(farm).text,"17:00");
 assert.equal(farm.bakery.staff.creamOperator.paidUntil,1500000);
 assert.equal(ops.person(farm,"bakery:creamOperator").leaveUntil,3000000);
 assert.equal(ops.person(farm,"bakery:creamOperator").skillUntil,540000);
 assert.equal(farm.operations.fertilizer[0].until,4500000);
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream","butter"]);
 assert.equal(farm.operations.workshops,undefined);
});

test("leave only suggests free qualified cover and does not take someone needed elsewhere",()=>{
 const farm=estate(),key="bakery:creamOperator",floater="bakery:processor";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 bakery.assignStaff(farm,"creamOperator","cream+butter");
 farm.operations.staff[key].shifts=8;
 farm.bakery.staff.processor.skills=["cream","flour"];
 assert.deepEqual(ops.coverSuggestions(farm,key),[]);
 farm.bakery.staff.processor.skills=["cream"];
 const [candidate]=ops.coverSuggestions(farm,key);
 assert.equal(candidate.key,floater);
 assert.deepEqual(candidate.relevant,["cream"]);
 assert.deepEqual(candidate.missing,["butter"]);
 assert.ok(candidate.efficiency>0);
 assert.ok(ops.decideRequest(farm,key+"|leave","approve",floater).ok);
 assert.equal(bakery.staffStatus(farm,"processor"),"covering");
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
 assert.equal(bakery.staffName(farm,"creamOperator"),"Oren");
 assert.equal(bakery.operator(farm,"creamery","butter"),"");
 const migrated=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.coverIdentity(migrated,key),floater);
 migrated.dayClock=ops.person(migrated,key).leaveUntil;
 assert.equal(ops.coverIdentity(migrated,key),"");
});

test("personal leave coverage counts stations once and expires or can be released",()=>{
 const farm=estate(),a="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[a].shifts=8;
 assert.ok(ops.personalCover(farm,"market").ok);
 assert.ok(ops.decideRequest(farm,a+"|leave","approve","personal").ok);
 assert.deepEqual([...ops.personalStations(farm)],["market","creamery"]);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"leave");
 assert.ok(ops.personalCover(farm,"creamery").ok);
 assert.deepEqual([...ops.personalStations(farm)],["market"]);
 farm.dayClock=DAY;
 assert.equal(ops.personalStations(farm).size,0);
});

test("repeat training raises only the chosen skill, and food safety changes real incident risk",()=>{
 const farm=estate(),key="bakery:baker";
 farm.bakery.licenses={strawberryShortcake:true};
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const original=rules.business.metrics(farm,key).foodRisk;
 assert.equal(bakery.skillQuote(farm,"baker","strawberryShortcake").level,1);
 for(let level=2;level<=3;level++){
  const quote=bakery.skillQuote(farm,"baker","strawberryShortcake");
  const cash=farm.coins;
  assert.ok(bakery.trainSkill(farm,"baker","strawberryShortcake").ok);
  assert.equal(cash-farm.coins,quote.price);
  farm.dayClock+=quote.duration;
  bakery.tick(farm,1,undefined,true);
  assert.equal(bakery.skillQuote(farm,"baker","strawberryShortcake").level,level);
 }
 assert.equal(bakery.trainSkill(farm,"baker","strawberryShortcake").ok,false);
 assert.equal(ops.topicQuote(farm,key,"animals"),null);
 for(const topic of ["safety","allergens"]){
  const quote=ops.topicQuote(farm,key,topic);
  assert.ok(ops.trainTopic(farm,key,topic).ok);
  farm.dayClock+=quote.duration;
  bakery.tick(farm,1,undefined,true);
  assert.equal(ops.proficiency(farm,key,topic),1);
 }
 assert.ok(rules.business.metrics(farm,key).foodRisk<original);
 let saved=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.proficiency(saved,key,"strawberryShortcake"),3);
 assert.equal(ops.proficiency(saved,key,"safety"),1);
});
