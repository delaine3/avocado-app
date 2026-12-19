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
test("market distinguishes unstaffed extended hours from scheduled closure and reopens after cover",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 farm.dayClock=Math.ceil(DAY*(10*60+44)/1440);
 const blocked=market.tradeAvailability(farm);
 assert.equal(blocked.hours.shift.text,"19:44");
 assert.equal(blocked.hours.open,true);
 assert.equal(blocked.open,false);
 assert.equal(blocked.code,"staffing");
 assert.match(blocked.label,/No attendant on duty.*evening shift/);
 assert.doesNotMatch(blocked.label,/opens at 09:00/);
 farm.loaded=8;farm.loadedByCrop={corn:8};production.add(farm,"loaded","corn",{premium:8});
 assert.equal(market.deposit(farm).count,8);
 assert.equal(farm.production.holding.corn,8);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(market.tradeAvailability(farm).code,"staffing");
 assert.ok(ops.hireCoverage(farm,"market",1).ok);
 market.payWorker(farm);
 assert.equal(market.tradeAvailability(farm).code,"open");
 assert.equal(market.openForTrade(farm),true);
 market.tick(farm,250);
 assert.equal(farm.production.holding.corn,undefined);
 assert.equal((farm.production.reserve.corn||0)+(farm.market.stock.corn||0),8);
 farm.dayClock=overnight;
 assert.equal(market.tradeAvailability(farm).code,"outside-hours");
 assert.match(market.tradeAvailability(farm).label,/opens at 09:00/);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.equal(market.tradeAvailability(farm).code,"staffing");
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
 farm.bakery.pantryLevel=2;
 farm.bakery.pantry.milk=330;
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
 const events=tick(farm,celia.duration+100000);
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
 ops.progressDevelopment(farm);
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


test("farm roles enforce complete prerequisite checklists and grandfather existing staff",()=>{
 let farm=estate();
 assert.deepEqual(ops.roleRequirement(farm,"field:0").topics,["crops"]);
 assert.deepEqual(ops.roleRequirement(farm,"hauler").topics,["logistics","equipment"]);
 assert.deepEqual(ops.roleRequirement(farm,"market").topics,["customers","retail","safety"]);
 assert.deepEqual(ops.roleRequirement(farm,"bakery:dairy").topics,["animals","safety"]);
 assert.deepEqual(ops.roleRequirement(farm,"bakery:creamOperator").topics,["equipment","safety"]);
 assert.deepEqual(ops.roleRequirement(farm,"bakery:processor").topics,["equipment","safety"]);
 assert.deepEqual(ops.roleRequirement(farm,"restaurant:host").topics,["customers"]);
 assert.deepEqual(ops.roleRequirement(farm,"restaurant:chef").topics,["equipment","allergens","safety"]);
 assert.deepEqual(ops.roleRequirement(farm,"restaurant:cashier").topics,["customers","retail"]);

 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const key="bakery:creamOperator",employee=ops.person(farm,key);
 assert.deepEqual(employee.certifications.sort(),["equipment","safety"]);
 assert.deepEqual(ops.roleMissing(farm,key),[]);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
 employee.certifications=[];
 assert.deepEqual(ops.roleMissing(farm,key),["equipment","safety"]);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"unqualified");
 for(const topic of ["equipment","safety"]){
  const quote=ops.topicQuote(farm,key,topic);
  assert.equal(quote.level,0);
  assert.ok(ops.trainTopic(farm,key,topic).ok);
  farm.dayClock+=quote.duration;
  assert.ok(ops.finishTraining(farm,farm.dayClock));
 }
 assert.deepEqual(ops.roleMissing(farm,key),[]);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");

 const safetyRoles=new Set(ops.qualificationGuide(farm,"topic","safety").map(row=>row.key));
 for(const required of ["market","bakery:baker","bakery:creamOperator","bakery:juiceOperator","bakery:processor","restaurant:chef","restaurant:server","restaurant:dishwasher"])
  assert.ok(safetyRoles.has(required),required+" should be listed under Food safety");
 for(const exempt of ["field:0","restaurant:host","restaurant:cashier","restaurant:cleaner"])
  assert.equal(safetyRoles.has(exempt),false,exempt+" should not require Food safety");

 const legacy=JSON.parse(JSON.stringify(farm));
 delete legacy.operations.workforce.foodSafetyRevision;
 delete legacy.operations.workforce.qualificationRevision;
 delete legacy.operations.workforce.people[key].certifications;
 legacy.operations.workforce.people[key].levels={};
 farm=rules.normalize(legacy);
 assert.deepEqual(ops.person(farm,key).certifications.sort(),["equipment","safety"]);
 assert.deepEqual(ops.person(farm,key).levels,{});
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
});

test("production suites bundle related recipes while individual courses remain available",()=>{
 let farm=estate();
 farm.bakery.creameryDiscoveries=["saltedButter","culturedButter"];
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const key="bakery:creamOperator",row=ops.roster(farm).find(row=>row.key===key);
 assert.ok(ops.developmentOptions(farm,row).some(option=>option.id==="butter"),"individual butter course remains available");
 const suite=ops.trainingSuites(farm,row).find(option=>option.id==="creamery:traditional");
 assert.ok(suite,"traditional creamery suite should be offered");
 assert.ok(suite.products.includes("butter"));
 assert.ok(suite.products.includes("saltedButter"));
 assert.ok(suite.products.includes("culturedButter"));
 assert.equal(suite.products.includes("cream"),false,"already-known cream is not charged again");
 assert.equal(suite.price,suite.items.reduce((sum,item)=>sum+item.price,0));
 const result=ops.startTrainingSuite(farm,key,suite.id);
 assert.ok(result.ok);
 const until=ops.person(farm,key).suite.until;
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.person(farm,key).suite.id,"creamery:traditional");
 assert.equal(ops.activeTraining(farm,key).some(item=>item.name.includes("Traditional creamery")),true);
 farm.dayClock=until;
 assert.ok(ops.finishTraining(farm,farm.dayClock));
 for(const product of suite.products)assert.ok(bakery.qualifications(farm,"creamOperator").includes(product),product);
 assert.equal(ops.person(farm,key).suite,undefined);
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
 assert.ok(ops.topicQuote(farm,key,"animals"),"Cross-department qualifications remain available");
 assert.equal(ops.proficiency(farm,key,"animals"),0);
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

test("personal coverage carries actionable station details and releases without ending leave",()=>{
 const farm=estate(),worker="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[worker].shifts=8;
 assert.ok(ops.decideRequest(farm,worker+"|leave","approve","personal").ok);
 assert.ok(ops.personalCover(farm,"field:2").ok);
 let [creamery,field]=ops.personalCoverage(farm);
 assert.equal(creamery.id,"creamery");
 assert.equal(creamery.employee,"Ada Eze");
 assert.equal(creamery.reason,"Approved leave");
 assert.equal(creamery.shift.label,"09:00–17:00");
 assert.equal(creamery.shiftEnd,evening);
 assert.equal(field.name,rules.FIELDS[2].name);
 const restored=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.deepEqual(ops.personalCoverage(restored),ops.personalCoverage(farm));
 assert.ok(ops.releasePersonal(restored,"creamery").ok);
 assert.equal(bakery.staffStatus(restored,"creamOperator"),"leave");
 assert.deepEqual([...ops.personalStations(restored)],["field:2"]);
});

test("agency leave coverage is prepaid, temporary and actually runs a qualified batch",()=>{
 let farm=estate();
 const key="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[key].shifts=8;
 assert.ok(bakery.assignStaff(farm,"creamOperator","cream+butter").ok);
 const permanent=Object.keys(farm.bakery.staff).filter(id=>farm.bakery.staff[id].hired);
 const quote=ops.agencyQuote(farm,key),cash=farm.coins;
 assert.deepEqual(quote.skills,["cream"]);
 assert.ok(quote.price>bakery.STAFF.creamOperator.dailyWage*quote.shifts);
 farm.coins=0;
 assert.equal(ops.decideRequest(farm,key+"|leave","approve","agency").ok,false);
 farm.coins=cash;
 assert.ok(ops.decideRequest(farm,key+"|leave","approve","agency").ok);
 assert.equal(cash-farm.coins,quote.price);
 assert.equal(bakery.staffName(farm,"creamOperator"),"Agency creamery operator");
 assert.deepEqual(ops.extraStaff(farm,key).skills,["cream"]);
 assert.equal(bakery.operator(farm,"creamery","butter"),"");
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 const events=tick(farm,45000);
 assert.ok(events.some(event=>event.type==="processed"&&event.product==="cream"));
 assert.equal(farm.bakery.pantry.butter,40);
 assert.deepEqual(Object.keys(farm.bakery.staff).filter(id=>farm.bakery.staff[id].hired),permanent);
 farm.dayClock=ops.person(farm,key).leaveUntil;
 assert.equal(ops.extraStaff(farm,key),null);
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream","butter"]);
});

test("future leave finds cover after training and rejects overlapping internal bookings",()=>{
 const farm=estate(),mill="bakery:millOperator",cream="bakery:creamOperator",floater="bakery:processor";
 for(const key of [mill,cream,floater])assert.ok(bakery.hireStaff(farm,key.slice(7)).ok);
 for(const key of [mill,cream,floater])farm.operations.staff[key].shifts=8;
 farm.bakery.staff.processor.skills=["flour","cream"];
 farm.bakery.staff.creamOperator.skills=["cream"];
 const floaterRecord=ops.person(farm,floater);
 floaterRecord.certifications=floaterRecord.certifications.filter(topic=>topic!=="equipment");
 Object.assign(floaterRecord,{skill:"equipment",skillUntil:DAY+10000});
 assert.deepEqual(ops.coverSuggestions(farm,mill),[]);
 assert.equal(ops.laterCoverage(farm,mill).from,2*DAY);
 assert.ok(ops.decideRequest(farm,mill+"|leave","approve","later").ok);
 assert.equal(ops.person(farm,mill).substitute,floater);
 assert.equal(ops.onLeave(farm,mill),false);
 farm.dayClock=2*DAY;
 farm.bakery.staff.processor.paidUntil=3*DAY;
 assert.equal(ops.coverIdentity(farm,mill),floater);
 assert.equal(ops.decideRequest(farm,cream+"|leave","approve",floater).ok,false);
 assert.equal(ops.decideRequest(farm,floater+"|leave","approve").ok,false);
 assert.ok(ops.decideRequest(farm,cream+"|leave","approve").ok);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"leave");
});

function checkManager(farm,ms,manual){
 for(let i=0;i<ms;i+=2000){
  farm.dayClock+=2000;
  ops.managerTick(farm,manual);
 }
}

test("managers report sustained shortages and genuine shared-stock conflicts without spending on decisions",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 farm.bakery.licenses={carrotCake:true};
 farm.bakery.pantry.milk=1;
 const initial=farm.coins;
 assert.equal(ops.appointManager(farm,"creamery","bakery:creamOperator").ok,false);
 assert.equal(farm.coins,initial);
 assert.ok(ops.appointManager(farm,"creamery").ok);
 const appointed=farm.coins;
 assert.equal(ops.appointManager(farm,"creamery").ok,false);
 assert.equal(farm.coins,appointed);
 assert.ok(bakery.bake(farm,"carrotCake",0,undefined,false,"bakery:baker").ok);
 const before=farm.coins;
 checkManager(farm,28000);
 assert.equal(ops.managerReports(farm,"creamery").length,0);
 checkManager(farm,6000);
 const reports=ops.managerReports(farm,"creamery");
 assert.ok(reports.some(report=>report.kind==="shortage"&&report.requirement.id==="milk"&&report.available===0));
 assert.deepEqual(reports.find(report=>report.kind==="shortage").people,["Ada","Celia"]);
 assert.equal(reports.filter(report=>report.requirement?.id==="milk").length,1);
 assert.equal(farm.coins,before);
 assert.ok(ops.dismissReport(farm,"creamery").ok);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 checkManager(farm,32000);
 assert.equal(ops.managerReports(farm,"creamery").some(report=>report.kind==="shortage"),false);
 farm.bakery.pantry.milk=60;
 checkManager(farm,2000);
 assert.equal(ops.managerReports(farm,"creamery").length,0);
 farm.bakery.pantry.milk=0;
 checkManager(farm,34000,"creamery");
 assert.equal(ops.managerReports(farm,"creamery").length,0);
 checkManager(farm,34000);
 assert.ok(ops.managerReports(farm,"creamery").some(report=>report.kind==="shortage"));
});

test("prepaid contractor time pauses on empty crates and resumes next day at no extra cost",()=>{
 let farm=estate();
 const tier=ops.DRIVERS.commercial,price=ops.driverQuote(farm,"commercial",2).price,cash=farm.coins;
 assert.ok(ops.hireDriver(farm,"commercial",2).ok);
 assert.equal(cash-farm.coins,price);
 let deliver=()=>ops.tickDriver(farm,market.deliverCrate);
 assert.equal(deliver(),false);
 assert.equal(ops.driverUsage(farm).remaining,2);
 farm.dayClock=evening;
 farm.crates[0].cargo={wheat:8};
 assert.equal(deliver(),false);
 assert.match(ops.driverUsage(farm).status,/Paused/);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 farm.dayClock=DAY;
 assert.ok(deliver());
 farm.dayClock+=3000;
 assert.ok(deliver());
 assert.match(ops.driverUsage(farm).status,/Hauling/);
 const before=ops.driverUsage(farm).remaining;
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.driverUsage(farm).remaining,before);
 farm.dayClock=DAY+tier.travel;
 assert.ok(deliver());
 assert.equal(rules.crateCount(farm,0),0);
 assert.equal(farm.market.stock.wheat+farm.production.reserve.wheat,108);
 farm.dayClock+=tier.rest;
 assert.ok(deliver());
 const used=ops.driverUsage(farm).used;
 assert.equal(used,(tier.travel+tier.rest)/(DAY/24));
 farm.dayClock=3*DAY;
 assert.equal(deliver(),false);
 assert.equal(ops.driverUsage(farm).used,used);
 assert.equal(farm.coins,cash-price);
});

test("a contractor waits for a real destination, preserves an undersized balance and can extend it",()=>{
 let farm=estate();
 const {travel,rest}=ops.DRIVERS.local;
 assert.ok(ops.hireDriver(farm,"local",2).ok);
 farm.crates[0].cargo={wheat:6};
 farm.market.stock.wheat=market.stockCapacity(farm);
 farm.production.reserve.wheat=10000000;
 assert.equal(ops.tickDriver(farm,market.deliverCrate),false);
 assert.equal(ops.driverUsage(farm).used,0);
 farm.market.stock.wheat=0;
 farm.operations.driver.used=2*(DAY/24)-(travel+rest-1);
 const left=ops.driverUsage(farm).remaining;
 assert.equal(ops.tickDriver(farm,market.deliverCrate),false);
 assert.ok(ops.driverUsage(farm).needsExtension);
 assert.ok(ops.hireDriver(farm,"local",8).ok);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(farm.operations.driver.hours,10);
 assert.ok(Math.abs(ops.driverUsage(farm).remaining-left-8)<1e-10);
 assert.ok(ops.tickDriver(farm,market.deliverCrate));
});

test("future agency cover leaves the employee at work today and needs no bunk",()=>{
 let farm=estate(),key="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[key].shifts=8;
 farm.farmhouse=0;
 assert.ok(ops.decideRequest(farm,key+"|leave","approve","agency-later").ok);
 assert.equal(ops.person(farm,key).leaveFrom,DAY);
 assert.equal(ops.extraStaff(farm,key),null);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 farm.dayClock=DAY;
 assert.equal(ops.extraStaff(farm,key),ops.person(farm,key).agency);
 assert.equal(ops.hireCoverage(farm,key,0).ok,false);
});

test("qualified supervisors keep their regular jobs and receive one approved supplement per shift",()=>{
 const farm=estate(),id="creamOperator",key="bakery:"+id;
 assert.ok(bakery.hireStaff(farm,id).ok);
 farm.operations.workforce.people[key]={levels:{supervision:1}};
 const cost=Math.ceil(bakery.STAFF[id].dailyWage*.25),before=farm.coins;
 assert.ok(ops.appointManager(farm,"creamery",key).ok);
 assert.equal(before-farm.coins,cost);
 assert.equal(bakery.staffStatus(farm,id),"working");
 farm.dayClock=DAY;
 bakery.tickPayroll(farm);
 const cash=farm.coins;
 assert.ok(ops.managerTick(farm));
 assert.equal(cash-farm.coins,cost);
 ops.managerTick(farm);
 assert.equal(cash-farm.coins,cost);
 assert.ok(ops.releaseManager(farm,"creamery").ok);
 assert.equal(bakery.staffStatus(farm,id),"working");
});

test("Rosa serves fully stocked retail orders when the only competing contract has expired",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 farm.market.clock=6000;
 farm.market.orders=[{id:9,name:"Asha",items:{carrot:4},dueAt:100000,reward:40}];
 farm.market.stock.carrot=4;
 farm.production.commercial.order={accepted:true,due:1,items:{carrot:10},grade:"standard"};
 const result=market.tick(farm,250);
 assert.equal(result.events.some(event=>event.type==="served"&&event.order.id===9),true);
 assert.equal(farm.market.stock.carrot,undefined);
});

test("Rosa respects only matching-grade contract stock and resumes after explicit takeover",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 farm.market.clock=6000;
 farm.market.orders=[{id:1,name:"Asha",items:{carrot:4},dueAt:100000,reward:40}];
 farm.market.stock.carrot=8;
 production.add(farm,"market","carrot",{premium:4});
 farm.production.commercial.order={name:"Hotel",accepted:true,due:3,items:{carrot:4},grade:"premium"};
 assert.equal(market.workerDuty(farm).pending,1);
 assert.match(ops.employeeDuty(farm,"market","market").reason,/taken over/);
 assert.equal(market.tick(farm,250,0,true).events.some(event=>event.type==="served"),false);
 const events=market.tick(farm,250);
 assert.ok(events.events.some(event=>event.type==="served"&&event.worker==="Rosa Velásquez"));
 assert.equal(production.grades(farm,"market","carrot").premium,4);
 assert.equal(farm.market.stock.carrot,4);
 assert.equal(ops.employeeDuty(farm,"market").last.label,"Served Asha");
 farm.market.orders=[{id:2,name:"Devi",items:{carrot:4},dueAt:100000,reward:40}];
 assert.match(ops.employeeDuty(farm,"market").reason,/reserved for Hotel/);
});

test("a restored market timer cannot strand staffed, stocked orders",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 farm.market.orders=[{id:3,customer:0,items:{carrot:4},createdAt:0,dueAt:100000}];
 farm.market.nextServiceAt=1e8;
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 const events=Array.from({length:20},()=>market.tick(farm,250)).flatMap(result=>result.events);
 assert.equal(events.filter(event=>event.type==="served"&&event.order.id===3).length,1);
});

test("interviewed hires have persistent identity, real qualifications, and quoted payroll",()=>{
 let farm=estate();
 const key="bakery:creamOperator";
 const [starter,expert]=ops.recruitOptions(farm,key);
 assert.notEqual(starter.name,expert.name);
 assert.deepEqual(starter.qualifications,["cream"]);
 assert.deepEqual(expert.qualifications,["cream","butter"]);
 assert.ok(starter.wage<expert.wage);
 assert.ok(expert.levels.equipment>starter.levels.equipment);
 const coins=farm.coins;
 assert.ok(ops.recruit(farm,key,expert.id).ok);
 assert.equal(coins-farm.coins,expert.fee+expert.wage);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(bakery.staffName(farm,"creamOperator"),expert.name);
 assert.equal(ops.payInfo(farm,key,bakery.STAFF.creamOperator.dailyWage).currentWage,expert.wage);
 const products=tick(farm,45000).filter(event=>event.type==="processed");
 assert.ok(products.some(event=>event.product==="cream"));
 assert.ok(products.some(event=>event.product==="butter"));
 assert.equal(ops.recruit(farm,key,starter.id).ok,false);
});

test("anonymous managers migrate to stable named profiles with wages, reports and training history",()=>{
 let farm=estate();
 farm.operations.workforce.managers.creamery={worker:"",wage:275,paidUntil:DAY};
 const quoted=ops.managerQuote(farm,"mill").external;
 assert.ok(quoted[1].levels.supervision>quoted[0].levels.supervision);
 assert.ok(ops.appointManager(farm,"mill",quoted[1].key).ok);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 const legacy=ops.managerProfile(farm,"creamery"),newManager=ops.managerProfile(farm,"mill");
 assert.equal(legacy.wage,275);
 assert.ok(legacy.name&&legacy.identity);
 assert.notEqual(legacy.name,newManager.name);
 assert.equal(newManager.name,quoted[1].name);
 assert.equal(newManager.shift.label,"09:00–17:00");
 const option=ops.managerCourse(farm,"creamery"),cash=farm.coins;
 assert.ok(ops.trainManager(farm,"creamery").ok);
 assert.equal(cash-farm.coins,option.price);
 farm.dayClock=option.duration;
 ops.managerTick(farm);
 assert.equal(ops.managerProfile(farm,"creamery").levels.supervision,2);
 assert.equal(ops.managerProfile(rules.normalize(JSON.parse(JSON.stringify(farm))),"creamery").name,legacy.name);
 assert.ok(ops.releaseManager(farm,"creamery").ok);
 const history=rules.normalize(JSON.parse(JSON.stringify(farm))).operations.workforce.managerHistory[0];
 assert.equal(history.identity,legacy.identity);
 assert.equal(history.levels.supervision,2);
});

test("the gaps dashboard distinguishes real day, evening and overnight coverage",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 let gaps=ops.uncovered(farm).filter(entry=>entry.place==="market");
 assert.deepEqual(gaps.map(entry=>[entry.index,entry.current]),[[1,false],[2,false]]);
 assert.ok(ops.hireCoverage(farm,"market",1).ok);
 assert.ok(ops.hireCoverage(farm,"market",2).ok);
 farm.dayClock=evening;
 market.payWorker(farm);
 assert.equal(ops.uncovered(farm).some(entry=>entry.place==="market"),false);
 const eveningWorker=ops.extraStaff(farm,"market");
 farm.dayClock=overnight;
 market.payWorker(farm);
 assert.notEqual(ops.extraStaff(farm,"market"),eveningWorker);
 assert.notEqual(ops.extraStaff(farm,"market").name,eveningWorker.name);
 farm.dayClock=DAY;
 assert.equal(ops.extraStaff(farm,"market"),null);
});

test("eligible work stalls and critical failures surface without a manager then clear automatically",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 farm.market.orders=[{id:4,name:"Asha",items:{carrot:4},dueAt:100000,reward:40}];
 checkManager(farm,34000);
 assert.ok(ops.managerReports(farm,"market").some(report=>report.kind==="inactivity"&&report.manager==="Farm monitoring"));
 market.tick(farm,5000);
 checkManager(farm,2000);
 assert.equal(ops.managerReports(farm,"market").length,0);
 ops.wear(farm,"creamery",100);
 ops.managerTick(farm);
 assert.equal(ops.managerReports(farm,"creamery")[0].kind,"equipment");
 assert.ok(ops.service(farm,"creamery","service").ok);
 ops.managerTick(farm);
 assert.equal(ops.managerReports(farm,"creamery").length,0);
});

test("a blocked leave approval gives the exact shortfall and leaves employment unchanged",()=>{
 const farm=estate();
 const key="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[key].shifts=9;
 farm.coins=100;
 const quote=ops.agencyQuote(farm,key),expected=rules.affordability(farm,quote.price).shortfall;
 const result=ops.decideRequest(farm,key+"|leave","approve","agency");
 assert.equal(result.ok,false);
 assert.equal(result.shortfall,expected);
 assert.match(result.message,/gold short/);
 assert.equal(farm.coins,100);
 assert.equal(ops.onLeave(farm,key),false);
});

test("field and animal duties reflect actual successful actions rather than a paid shift alone",()=>{
 const farm=estate(),field=0;
 assert.ok(rules.hireFieldWorker(farm,field).ok);
 assert.ok(rules.hirePlanter(farm,field).ok);
 assert.equal(ops.employeeDuty(farm,"planter:0").state,"blocked");
 assert.ok(rules.assignPlanter(farm,field,["carrot"]).ok);
 const plant=rules.planterTarget(farm,field);
 assert.ok(rules.performPlanterAction(farm,field,plant.index).ok);
 assert.match(ops.employeeDuty(farm,"planter:0").last.label,/Planted/);
 assert.ok(rules.performFieldWorkerAction(farm,field,plant.index).ok);
 assert.match(ops.employeeDuty(farm,"field:0").last.label,/Watered/);
 const plot=farm.plots[plant.index];
 plot.phase="ready";plot.remaining=2;
 assert.ok(rules.performFieldWorkerAction(farm,field,plant.index).ok);
 assert.match(ops.employeeDuty(farm,"field:0").last.label,/Harvested/);
 assert.equal(ops.employeeDuty(farm,"field:0").state,"waiting");
 farm.bakery.dairyLevel=2;farm.bakery.coopLevel=2;
 farm.bakery.livestock.dairy.animals=2;farm.bakery.livestock.coop.animals=3;
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 const events=tick(farm,65000);
 for(const role of ["dairy","coop"]){
  assert.ok(events.some(event=>event.type==="ingredient"&&event.pen===role));
  assert.match(ops.employeeDuty(farm,"bakery:"+role).last.label,/Fed|Collected/);
 }
});

test("employee portraits and readable names are stable without rewriting saved employee names",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 const person=ops.person(farm,"market"),identity=person.identity;
 const visual=ops.employeeVisual(person.name,identity,farm);
 assert.equal(person.name,"Rosa");
 assert.match(visual.name,/^Rosa \S+/);
 assert.ok(visual.portraitRow>=0&&visual.portraitRow<4);
 const restoredFarm=rules.normalize(JSON.parse(JSON.stringify(farm))),restored=ops.person(restoredFarm,"market");
 assert.deepEqual(ops.employeeVisual(restored.name,restored.identity,restoredFarm),visual);
 assert.equal(ops.displayName("Aina da Silva",identity),"Aina da Silva");
 assert.match(ops.displayName("",identity,farm),/\S+\s+\S+/);
 const managers=Object.keys(ops.BUSINESS).flatMap(site=>ops.managerQuote(farm,site)?.external?.map(person=>person.name)||[]);
 assert.equal(new Set(managers).size,managers.length);
});

test("a vacancy only suggests a qualified permanent transfer from an already paused workplace",()=>{
 const farm=estate();
 const from="bakery:millOperator",target="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"millOperator").ok);
 farm.bakery.staff.millOperator.skills.push("cream");
 assert.equal(ops.vacancyTransfers(farm,target).length,0);
 farm.business.suspended.mill=true;
 assert.ok(ops.vacancyTransfers(farm,target).some(row=>row.key===from));
 ops.person(farm,from).skillUntil=farm.dayClock+60000;
 assert.equal(ops.vacancyTransfers(farm,target).length,0);
});

test("commuters need advance notice for qualified internal cover; local employees can fill in today",()=>{
 const farm=estate(),owner="bakery:creamOperator",floater="bakery:processor";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(bakery.assignStaff(farm,"processor","cream").ok);
 farm.operations.staff[owner].shifts=9;
 const household=rules.neighborhood.householdFor(farm,ops.person(farm,floater).identity);
 assert.deepEqual(ops.coverSuggestions(farm,owner).map(candidate=>candidate.key),[floater]);
 household.home="commute";
 assert.equal(ops.coverSuggestions(farm,owner).length,0);
 assert.equal(ops.decideRequest(farm,owner+"|leave","approve",floater).ok,false);
 const scheduled=ops.laterCoverage(farm,owner);
 assert.equal(scheduled.from,DAY);
 assert.equal(scheduled.candidate.local,false);
 assert.ok(ops.decideRequest(farm,owner+"|leave","approve","later").ok);
 const reload=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.coverIdentity(reload,owner),"");
 assert.equal(ops.coverIdentity(reload,owner,DAY),floater);
});

test("commuting blocks an active-shift transfer while locally housed staff can transfer immediately",()=>{
 const setup=()=>{
  const farm=estate();
  assert.ok(bakery.hireStaff(farm,"processor").ok);
  assert.ok(bakery.assignStaff(farm,"processor","cream").ok);
  return farm;
 };
 const key="bakery:processor",farm=setup(),identity=ops.person(farm,key).identity;
 rules.neighborhood.householdFor(farm,identity).home="commute";
 assert.match(ops.transferEmployee(farm,key,"creamOperator").message,/after the day shift/);
 assert.equal(farm.bakery.staff.creamOperator.hired,false);
 farm.dayClock=evening;
 assert.ok(ops.transferEmployee(farm,key,"creamOperator").ok);
 assert.equal(ops.person(farm,"bakery:creamOperator").identity,identity);
 assert.ok(ops.transferEmployee(setup(),key,"creamOperator").ok);
});

test("evening overtime needs advance notice for commuters and works with the existing market shift",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 const identity=ops.person(farm,"market").identity;
 assert.equal(ops.commutes(farm,"market"),true);
 assert.match(ops.bookOvertime(farm,"market").message,/at least one day ahead/);
 const fee=ops.overtimeQuote(farm,"market",true).fee,balance=farm.coins;
 assert.ok(ops.bookOvertime(farm,"market",true).ok);
 assert.equal(farm.coins,balance-fee);
 assert.equal(ops.bookOvertime(farm,"market",true).ok,false);
 assert.equal(ops.hireCoverage(farm,"market",1).ok,false);
 assert.equal(market.status(farm,evening),"offshift");
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.person(farm,"market").identity,identity);
 assert.equal(ops.person(farm,"market").overtimeDay,2);
 farm.dayClock=DAY;
 market.payWorker(farm);
 farm.dayClock+=evening;
 assert.equal(market.status(farm),"working");
 assert.equal(market.openForTrade(farm),true);
 farm.dayClock=DAY+overnight;
 assert.equal(market.status(farm),"closed");
 assert.equal(ops.overtimeBooked(farm,"market",2*DAY),false);

 const local=estate();
 assert.ok(market.hire(local).ok);
 assert.ok(ops.upgradeHours(local,"market").ok);
 const resident=ops.person(local,"market").identity,lane=rules.neighborhood;
 assert.ok(lane.buyDistrict(local).ok);
 assert.ok(lane.buildHome(local,"orchard").ok);
 assert.ok(lane.allowance(local,resident).ok);
 assert.ok(lane.move(local,resident,"orchard").ok);
 local.dayClock=evening;
 assert.ok(ops.bookOvertime(local,"market").ok);
 assert.equal(market.status(local),"working");
 assert.equal(ops.uncovered(local).some(gap=>gap.key==="market"&&gap.current),false);
});

test("occasional commute delays survive reload and appear in staffing reports without affecting local staff",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(rules.neighborhood.buyDistrict(farm).ok);
 const key="market",identity=ops.person(farm,key).identity;
 const days=Array.from({length:9},(_,index)=>(index+1)*DAY);
 const disrupted=days.filter(at=>ops.commuteArrival(farm,key,at));
 assert.equal(disrupted.length,1);
 farm.dayClock=disrupted[0];
 market.payWorker(farm);
 assert.equal(market.status(farm),"commute");
 assert.equal(ops.employeeDuty(farm,key).reason,"Expected at 09:24");
 ops.managerTick(farm);
 assert.ok(ops.managerReports(farm).some(report=>report.kind==="commute"&&report.workplace==="market"));
 assert.ok(ops.briefing(farm).some(item=>item.detail.includes("Expected at 09:24")));
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(market.status(farm),"commute");
 farm.dayClock=ops.commuteArrival(farm,key);
 assert.equal(market.status(farm),"working");
 farm.dayClock=disrupted[0];
 const lane=rules.neighborhood;
 assert.ok(lane.buildHome(farm,"orchard").ok);
 assert.ok(lane.allowance(farm,identity).ok);
 assert.ok(lane.move(farm,identity,"orchard").ok);
 assert.equal(market.status(farm),"working");
});

test("promotions preview actual payroll and speed, and prolonged stagnation affects cooperation",()=>{
 const farm=estate(),key="bakery:creamOperator",base=bakery.STAFF.creamOperator.dailyWage;
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const employee=ops.person(farm,key);
 farm.operations.staff[key].shifts=19;
 farm.dayClock=DAY;
 ops.pay(farm,key,farm.bakery.staff.creamOperator,base,DAY);
 assert.equal(employee.morale,-1);
 const preview=ops.promotionInfo(farm,key,base);
 assert.ok(preview.nextWage>preview.wage);
 assert.ok(preview.nextActionTime<preview.actionTime);
 assert.ok(preview.supervision);
 assert.ok(ops.decideRequest(farm,key+"|promote","approve").ok);
 assert.equal(Math.round(rules.business.metrics(farm,key).speed*100),preview.nextActionTime);
 assert.equal(ops.payrollForecast(farm),preview.nextWage);
 assert.equal(ops.supervisorLevel(farm,key),1);
 assert.equal(employee.morale,2);
});

test("paid leave restores morale and fatigue after gradual effects from repeated denials",()=>{
 let farm=estate();
 const key="bakery:creamOperator",base=bakery.STAFF.creamOperator.dailyWage;
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[key].shifts=10;
 let employee=ops.person(farm,key);
 employee.fatigue=6;
 for(let i=0;i<5;i++){
  assert.ok(ops.decideRequest(farm,key+"|leave","decline").ok);
  if(!i)assert.equal(ops.wellbeing(farm,key).cooperation,true);
  farm.dayClock+=12*DAY;
 }
 assert.equal(ops.wellbeing(farm,key).cooperation,false);
 assert.ok(ops.decideRequest(farm,key+"|leave","approve").ok);
 assert.equal(employee.fatigue,2);
 assert.equal(ops.wellbeing(farm,key).cooperation,true);
 const before=farm.coins;
 assert.ok(ops.pay(farm,key,farm.bakery.staff.creamOperator,base,farm.dayClock)>0);
 assert.ok(farm.coins<before);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 employee=ops.person(farm,key);
 assert.equal(employee.morale,-3);
 assert.equal(employee.fatigue,2);
 assert.ok(ops.onLeave(farm,key));
});

test("staff, applicants, managers and agency replacements reserve unique name tokens across reloads",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 assert.ok(ops.appointManager(farm,"creamery").ok);
 assert.ok(ops.hireTemp(farm,"field:2",0).ok);
 const cream=ops.person(farm,"bakery:creamOperator"),marketEmployee=ops.person(farm,"market");
 // Simulate old saves where tokens were reused across first and last names.
 delete farm.operations.workforce.identities;
 marketEmployee.name="Rosa";
 cream.name="Ada Velásquez";
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.person(farm,"market").name,"Rosa");
 assert.notEqual(ops.person(farm,"bakery:creamOperator").name,"Ada Velásquez");
 const names=()=>[
  ...ops.roster(farm).flatMap(row=>row.worker.hired?[ops.displayName(row.spec.name,ops.person(farm,row.key).identity)]:ops.recruitOptions(farm,row.key).map(person=>person.name)),
  ops.managerProfile(farm,"creamery").name,ops.extraStaff(farm,"field:2").name,
  ...ops.managerQuote(farm,"market").external.map(person=>person.name)
 ];
 const actual=names(),tokens=actual.flatMap(name=>name.toLowerCase().split(/\s+/));
 assert.equal(tokens.length,new Set(tokens).size);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.deepEqual(names(),actual);
});

test("serious retention concerns stay visible without managers making personnel decisions",()=>{
 const farm=estate(),key="bakery:creamOperator";
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 farm.operations.staff[key].shifts=10;
 for(let i=0;i<6;i++){
  assert.ok(ops.decideRequest(farm,key+"|leave","decline").ok);
  farm.dayClock+=12*DAY;
 }
 assert.ok(farm.bakery.staff.creamOperator.hired);
 assert.ok(ops.decideRequest(farm,key+"|leave","decline").ok);
 assert.ok(ops.briefing(farm).some(item=>item.key==="retention:"+key&&item.rank===0));
 ops.managerTick(farm);
 assert.ok(farm.bakery.staff.creamOperator.hired);
 farm.dayClock+=9*DAY;
 ops.managerTick(farm);
 assert.ok(farm.bakery.staff.creamOperator.hired);
 farm.dayClock+=DAY;
 ops.managerTick(farm);
 assert.equal(farm.bakery.staff.creamOperator.hired,true);
 assert.ok(ops.briefing(farm).some(item=>item.key==="retention:"+key));
});
