const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,neighborhood:lane,WORKER_DAY_MS:DAY}=rules;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,farmhouse:5,coins:300000,carrier:4,ownedCarriers:[0,1,2,3,4]});
 farm.bakery.level=5;farm.market.tier=2;
 farm.bakery.factories.creamery.tier=3;
 farm.bakery.factories.mill.tier=3;
 farm.bakery.licenses.carrotCake=true;
 farm.market.stock={carrot:100,wheat:80};
 farm.bakery.pantry={milk:80};
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));

test("existing farmhouse tiers gain capacity on reload with their residents and farm progress intact",()=>{
 const capacities=[0,2,4,8,16,32,64],farmBeds=[1,12,18,24,36,42,48];
 for(let tier=0;tier<capacities.length;tier++){
  const farm=estate();
  farm.farmhouse=tier;farm.unlocked=farmBeds[tier];farm.harvests=75;
  if(tier)assert.ok(rules.hireRelief(farm,0,farm.dayClock).ok);
  const residents=lane.active(farm).map(({id,household})=>[id,household.home]);
  // Bunk capacity is derived from the saved tier, never copied from a stored count.
  const saved=JSON.parse(JSON.stringify(farm));
  const restored=rules.normalize(saved);
  assert.equal(restored.farmhouse,tier);
  assert.equal(restored.unlocked,farmBeds[tier]);
  assert.equal(restored.coins,farm.coins);
  assert.equal(restored.harvests,75);
  assert.equal(restored.market.stock.carrot,100);
  assert.equal(rules.housingCapacity(restored),capacities[tier]);
  assert.equal(rules.housingUsed(restored),tier?1:0);
  assert.deepEqual(lane.active(restored).map(({id,household})=>[id,household.home]),residents);
  const single={adults:1,children:0,beds:1,minQuality:1,home:"commute"};
  assert.deepEqual(lane.moveBlockers(restored,single,"bunk"),tier?[]:["No spare farmhouse bunk"]);
  assert.match(lane.moveBlockers(restored,{...single,adults:2,children:1,beds:2},"bunk")[0],/single-person/);
  assert.match(lane.moveBlockers(restored,{...single,minQuality:2},"bunk")[0],/requires private housing/);
 }
});

test("temporary relief staffs a genuine vacancy without bunks and expires without wages or renewal",()=>{
 let farm=estate();
 farm.farmhouse=0;
 const quote=ops.tempQuote(farm,"market",0),cash=farm.coins;
 assert.ok(quote.price>market.MARKET_WORKER.dailyWage);
 assert.ok(ops.hireTemp(farm,"market",0).ok);
 assert.equal(farm.coins,cash-quote.price);
 assert.equal(ops.hireTemp(farm,"market",0).ok,false);
 assert.equal(farm.market.worker.hired,false);
 assert.equal(rules.housingUsed(farm),0);
 farm.market.orders=[{id:1,customer:0,name:"Val",createdAt:0,dueAt:100000,items:{carrot:4},reward:50}];
 farm=reload(farm);
 assert.equal(market.status(farm),"working");
 assert.ok(market.tick(farm,3000).events.some(event=>event.type==="served"));
 assert.match(ops.employeeDuty(farm,"market").last.label,/Served/);
 farm.dayClock=DAY/3;
 assert.notEqual(market.status(farm),"working");
 assert.equal(ops.extraStaff(farm,"market"),null);
 farm.dayClock=DAY;market.tick(farm,4000);
 assert.equal(market.status(farm),"player");
 assert.equal(farm.ledger["day-2"]?.wages||0,0);
});

test("a vacant factory and a planter receive qualified temporary employees who actually work",()=>{
 const farm=estate();
 assert.ok(ops.hireTemp(farm,"bakery:creamOperator",0).ok);
 assert.ok(ops.hireTemp(farm,"planter:0",0).ok);
 assert.equal(bakery.staffStatus(farm,"creamOperator"),"working");
 const events=[];
 for(let t=0;t<32000;t+=250){farm.dayClock+=250;events.push(...bakery.tick(farm,250).events);}
 assert.ok(events.some(event=>event.type==="processed"&&event.facility==="creamery"));
 const choice=rules.planterTarget(farm,0);
 assert.equal(choice.crop,"carrot");
 assert.ok(rules.performPlanterAction(farm,0,choice.index).ok);
 assert.equal(farm.planters[0].hired,false);
});

test("housing occupancy, bedroom fit and employee identity survive promotion, transfer and reload",()=>{
 let farm=estate();
 const key="bakery:processor",to="bakery:millOperator";
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(bakery.assignStaff(farm,"processor","flour").ok);
 const identity=ops.person(farm,key).identity;
 const oldBunks=rules.housingUsed(farm);
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.move(farm,identity,"cottage").ok);
 assert.equal(rules.housingUsed(farm),oldBunks-1);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const second=ops.person(farm,"bakery:baker").identity;
 assert.match(lane.move(farm,second,"cottage").message,/No vacant unit/);
 farm.operations.staff[key].shifts=12;
 assert.ok(ops.decideRequest(farm,key+"|promote","approve").ok);
 assert.ok(ops.transferEmployee(farm,key,"millOperator").ok);
 farm=reload(farm);
 assert.equal(ops.person(farm,to).identity,identity);
 assert.equal(ops.person(farm,to).promotion,1);
 assert.deepEqual(bakery.qualifications(farm,"millOperator"),["flour"]);
 assert.equal(lane.active(farm).find(entry=>entry.id===identity).household.home,"cottage");
 assert.ok(lane.moveBlockers(farm,{adults:2,children:3,beds:4,minQuality:1,budget:200},"cottage").includes("Needs 4 bedrooms"));
});

test("service dependencies, trained staffing, payroll, and paid upgrades use one shared system",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.match(lane.buildService(farm,"school").message,/Utilities station/);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildService(farm,"safety").ok);
 assert.ok(lane.buildService(farm,"school").ok);
 assert.equal(lane.serviceInfo(farm,"school").available,0);
 assert.ok(ops.roster(farm).find(row=>row.key==="civic:safety").hire().ok);
 const row=ops.roster(farm).find(row=>row.key==="civic:school");
 assert.ok(row.hire().ok);
 assert.ok(ops.employeeDuty(farm,row.key).label==="Working");
 const quote=lane.serviceQuote(farm,"school"),cash=farm.coins;
 assert.ok(lane.buildService(farm,"school").ok);
 assert.equal(cash-farm.coins,quote.price);
 assert.equal(lane.serviceInfo(farm,"school").available,quote.next.capacity);
 farm=reload(farm);
 assert.ok(ops.civicWorker(farm,"school").hired);
 assert.equal(lane.serviceInfo(farm,"school").available,quote.next.capacity);
 farm.dayClock=DAY;
 assert.ok(lane.tick(farm));
 const after=farm.coins;
 assert.equal(lane.tick(farm),false);
 assert.equal(farm.coins,after);
});

test("district applicants show the difference between commuter and local hiring and preserve the housing offer",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 const [commuter]=ops.recruitOptions(farm,"market");
 assert.equal(lane.applicant(farm,"market",commuter.id,commuter.wage).household.commute,true);
 const role=ops.roster(farm).find(row=>ops.recruitOptions(farm,row.key).some(candidate=>
  !lane.applicant(farm,row.key,candidate.id,candidate.wage).household.commute));
 const expert=ops.recruitOptions(farm,role.key)[1],requirement=lane.applicant(farm,role.key,1,expert.wage);
 assert.equal(ops.recruit(farm,role.key,1).ok,false);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildService(farm,"safety").ok);
 if(requirement.household.children){
  assert.ok(ops.roster(farm).find(row=>row.key==="civic:safety").hire().ok);
  assert.ok(lane.buildService(farm,"school").ok);
  assert.ok(ops.roster(farm).find(row=>row.key==="civic:school").hire().ok);
 }
 assert.ok(lane.buildHome(farm,"meadow").ok);
 assert.ok(lane.buildHome(farm,"meadow").ok);
 assert.ok(ops.recruit(farm,role.key,1,"meadow").ok);
 farm=reload(farm);
 const resident=lane.residents(farm).find(entry=>entry.row.key===role.key);
 assert.equal(resident.household.home,"meadow");
 assert.equal(resident.row.spec.name,expert.name);
});

test("unfunded essentials give a review period and recovery, without surprise dismissal",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const key="bakery:baker",id=ops.person(farm,key).identity;
 assert.ok(lane.move(farm,id,"cottage").ok);
 assert.ok(lane.tick(farm));
 assert.equal(lane.householdFor(farm,id).notice,1);
 assert.equal(lane.workRate(farm,key),1);
 farm.dayClock=4*DAY;lane.tick(farm);
 assert.equal(lane.workRate(farm,key),1.08);
 assert.equal(farm.bakery.staff.baker.hired,true);
 assert.ok(lane.buildService(farm,"utilities").ok);
 farm.dayClock=5*DAY;lane.tick(farm);
 assert.equal(lane.workRate(farm,key),1);
});

test("future agency shifts and independent permanent late staff keep distinct schedules across reload",()=>{
 let farm=estate();
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 const future=ops.tempQuote(farm,"market",1);
 assert.ok(ops.hireTemp(farm,"market",1).ok);
 assert.ok(ops.hireCoverage(farm,"market",2).ok);
 assert.equal(farm.market.worker.hired,false);
 assert.equal(ops.extraStaff(farm,"market"),null);
 farm=reload(farm);
 farm.dayClock=future.from;
 const evening=ops.extraStaff(farm,"market");
 assert.equal(market.status(farm),"working");
 farm.dayClock=future.until;
 market.payWorker(farm);
 const overnight=ops.extraStaff(farm,"market");
 assert.notEqual(overnight.name,evening.name);
 assert.ok(overnight.identity);
 assert.equal(market.status(farm),"working");
 assert.equal(lane.householdFor(farm,overnight.identity).home,"bunk");
 farm.dayClock=DAY;
 assert.equal(ops.extraStaff(farm,"market"),null);
});

test("unfunded municipal services can be restored without repeating daily fees",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 const balance=farm.coins;
 farm.coins=0;
 assert.ok(lane.tick(farm));
 assert.equal(lane.serviceInfo(farm,"utilities").available,0);
 assert.equal(lane.fundService(farm,"utilities").ok,false);
 farm.coins=balance;
 const price=lane.serviceInfo(farm,"utilities").operating;
 assert.ok(lane.fundService(farm,"utilities").ok);
 assert.equal(balance-farm.coins,price);
 assert.equal(lane.fundService(farm,"utilities").ok,false);
 assert.ok(lane.serviceInfo(farm,"utilities").available>0);
 assert.equal(lane.tick(farm),false);
});

test("agency leave cover follows the field's saved crop plan and sweep",()=>{
 let farm=estate();
 farm.cropAccess.wheat=true;
 assert.ok(rules.hirePlanter(farm,0).ok);
 assert.ok(rules.assignPlanter(farm,0,["carrot","wheat"]).ok);
 const key="planter:0",plan=farm.planters[0];
 plan.cursor=1;plan.bedCursor=2;
 farm.operations.staff[key].shifts=10;
 assert.ok(ops.decideRequest(farm,key+"|leave","approve","agency").ok);
 farm=reload(farm);
 const agency=ops.extraStaff(farm,key);
 assert.ok(agency?.hired);
 assert.equal(agency.crops,undefined);
 assert.equal(rules.planterStatus(farm,0),"working");
 const first=rules.planterTarget(farm,0);
 assert.deepEqual(first,{index:2,action:"plant",crop:"wheat"});
 assert.ok(rules.performPlanterAction(farm,0,first.index).ok);
 assert.equal(farm.plots[2].crop,"wheat");
 assert.deepEqual(rules.planterTarget(farm,0),{index:3,action:"plant",crop:"carrot"});
 assert.equal(agency.crops,undefined);
 assert.ok(rules.assignPlanter(farm,0,[]).ok);
 assert.equal(rules.planterTarget(farm,0),null);
 assert.equal(rules.performPlanterAction(farm,0,3).ok,false);
});

test("live wages, promotions, and a saved grant determine housing affordability",()=>{
 const farm=estate(),key="bakery:baker";
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const entry=lane.active(farm).find(entry=>entry.row.key===key);
 const budget=()=>lane.housingBudget(farm,entry.household,entry);
 const first=budget();
 farm.operations.staff[key].shifts=15;
 assert.ok(budget()>first);
 const raised=budget();
 assert.ok(ops.decideRequest(farm,key+"|promote","approve").ok);
 assert.ok(budget()>raised);
 const promoted=budget();
 entry.household.allowance=30;
 assert.equal(budget(),promoted+30);
 const resumed=reload(farm),saved=lane.active(resumed).find(value=>value.id===entry.id);
 assert.equal(lane.housingBudget(resumed,saved.household,saved),promoted+30);
});

test("house upgrades keep household costs fixed and increase estate upkeep",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 const before=lane.homeInfo(farm,"cottage");
 assert.ok(lane.buildHome(farm,"cottage").ok);
 const after=lane.homeInfo(farm,"cottage");
 assert.equal(after.rent,before.rent);
 assert.ok(after.upkeep>before.upkeep);
 assert.deepEqual(lane.moveBlockers(farm,{beds:1,minQuality:2,budget:before.rent},"cottage"),[]);
});

test("single-person bunks, commuting, and affordable vacancies share the move rules",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 const couple={adults:2,children:0,beds:1,minQuality:1,budget:100,commute:true};
 assert.deepEqual(lane.moveBlockers(farm,couple,"bunk"),["Farmhouse bunks are single-person accommodation"]);
 assert.deepEqual(lane.retention(farm,{household:{...couple,home:"commute"}}).essential,[]);
 assert.deepEqual(lane.moveBlockers(farm,{...couple,commute:false},"commute"),["This household needs estate housing"]);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.moveBlockers(farm,{...couple,minQuality:2},"cottage").includes("Needs housing quality 2"));
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const worker=lane.active(farm).find(entry=>entry.row.key==="bakery:baker");
 assert.ok(lane.move(farm,worker.id,"cottage").ok);
 assert.equal(lane.vacancies(farm,"cottage"),0);
 assert.ok(lane.moveBlockers(farm,couple,"cottage").includes("No vacant unit"));
});

test("housing grant shows the actual increase and charges only once",()=>{
 const farm=estate(),key="field:0";
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const entry=lane.active(farm).find(entry=>entry.row.key===key);
 entry.household.beds=1;
 const quote=lane.grantQuote(farm,entry),funds=farm.coins;
 assert.ok(quote);
 assert.equal(quote.after-quote.before,30);
 assert.match(lane.allowance(farm,entry.id).message,/One-time housing grant/);
 assert.equal(farm.coins,funds-quote.price);
 assert.equal(lane.housingBudget(farm,entry.household,entry),quote.after);
 assert.equal(lane.allowance(farm,entry.id).ok,false);
 assert.equal(farm.coins,funds-quote.price);
 assert.ok(lane.move(farm,entry.id,"cottage").ok);
 assert.ok(lane.retention(farm,entry).essential.every(issue=>!issue.includes("affordability")));
});

test("moving a household clears the assignment while leaving essential service work separate",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const entry=lane.active(farm).find(entry=>entry.row.key==="bakery:baker");
 entry.household.minQuality=2;
 let items=ops.briefing(farm);
 assert.ok(items.some(item=>item.key==="move:"+entry.id&&item.rank===1));
 ops.trackBriefing(farm,items);
 ops.readBriefing(farm,items);
 assert.equal(ops.unreadBriefing(farm,items).length,0);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.move(farm,entry.id,"cottage").ok);
 items=ops.briefing(farm);
 ops.trackBriefing(farm,items);
 assert.ok(!items.some(item=>item.key==="move:"+entry.id));
 assert.ok(items.some(item=>item.key==="services:"+entry.id&&item.rank===1));
 assert.ok(farm.operations.workforce.daily.resolved.some(title=>title.includes("Housing assignment")));
 farm.dayClock=4*DAY;
 lane.reconcile(farm);
 items=ops.briefing(farm);
 assert.ok(ops.unreadBriefing(farm,items).some(item=>item.key==="services:"+entry.id&&item.rank===0));
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(!ops.briefing(farm).some(item=>item.key==="services:"+entry.id));
 assert.equal(lane.workRate(farm,entry.row.key),1);
});

test("a closed workplace still reports a broken oven without a manager",()=>{
 const farm=estate();
 farm.dayClock=900000;
 farm.operations.equipment["oven:0"]={wear:100,age:0,grade:0};
 assert.equal(ops.opening(farm,"bakery").open,false);
 ops.managerTick(farm);
 assert.ok(ops.managerReports(farm).some(report=>report.requirement?.id==="oven:0"));
 const items=ops.briefing(farm);
 assert.equal(items.filter(item=>item.key==="service:oven:0").length,1);
 assert.ok(items.some(item=>item.key==="service:oven:0"&&item.rank===0));
 assert.ok(ops.service(farm,"oven:0","service").ok);
 ops.managerTick(farm);
 assert.ok(!ops.managerReports(farm).some(report=>report.requirement?.id==="oven:0"));
});

test("a read manager report stays actionable and becomes unread if it escalates",()=>{
 const farm=estate();
 farm.operations.workforce.observations.market={kind:"orders",key:"orders|",message:"Orders are waiting.",
  elapsed:30000,threshold:10000,manager:"Farm monitoring"};
 let items=ops.briefing(farm);
 const find=items=>items.find(item=>item.key.startsWith("manager:market:"));
 assert.equal(find(items).rank,1);
 assert.ok(ops.dismissReport(farm,"market").ok);
 items=ops.briefing(farm);
 assert.ok(find(items));
 assert.equal(find(ops.unreadBriefing(farm,items)),undefined);
 farm.operations.workforce.observations.market.elapsed=120000;
 items=ops.briefing(farm);
 assert.equal(find(ops.unreadBriefing(farm,items)).rank,0);
});

test("repeat housing builds have independent upgrades, assignments and upkeep across reload",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const first=ops.person(farm,"bakery:baker").identity,second=ops.person(farm,"bakery:creamOperator").identity;
 for(const id of ["utilities"])assert.ok(lane.buildService(farm,id).ok);
 for(const id of ["cottage","orchard","maple","meadow"]){
  assert.ok(lane.buildHome(farm,id).ok);
  const quote=lane.homeQuote(farm,id+":2"),before=farm.coins;
  assert.ok(quote);
  assert.equal(quote.current.tier,0);
  assert.ok(lane.buildHome(farm,id+":2").ok);
  assert.equal(before-farm.coins,quote.price);
  assert.equal(lane.homeInfo(farm,id+":2").quality,1);
 }
 assert.ok(lane.move(farm,first,"cottage").ok);
 assert.ok(lane.move(farm,second,"cottage:2").ok);
 assert.equal(lane.vacancies(farm,"cottage"),0);
 assert.equal(lane.vacancies(farm,"cottage:2"),0);
 assert.ok(lane.buildHome(farm,"cottage:2").ok);
 assert.equal(lane.homeInfo(farm,"cottage").tier,1);
 assert.equal(lane.homeInfo(farm,"cottage:2").tier,2);
 const upkeep=lane.housingUpkeep(farm),wallet=farm.coins;
 farm=reload(farm);
 assert.equal(farm.unlocked,48);
 assert.equal(farm.coins,wallet);
 assert.equal(lane.builtHomes(farm).length,8);
 assert.equal(lane.housingUpkeep(farm),upkeep);
 assert.equal(lane.householdFor(farm,first).home,"cottage");
 assert.equal(lane.householdFor(farm,second).home,"cottage:2");
 assert.deepEqual(bakery.qualifications(farm,"creamOperator"),["cream"]);
});

test("housing recommendations still offer construction after occupied homes already exist",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const household=lane.active(farm).find(entry=>entry.row.key==="bakery:baker");
 for(const type of lane.housingTypes(farm)){
  assert.ok(lane.buildHome(farm,type.nextId).ok);
 }
 const slots=lane.builtHomes(farm).filter(home=>home.beds===1).flatMap(home=>Array(home.units).fill(home.id));
 for(const [index,home] of slots.entries()){
  const key="field:"+index;
  farm.fieldWorkers[index].hired=true;
  const newPerson=farm.operations.workforce.people[key]={};
  lane.enroll(farm,key,newPerson,0,100,home,true);
 }
 const options=lane.housingOptions(farm,household,ops.roster(farm));
 assert.equal(options.construction,"flats:2");
});

test("all staffed Willow Lane services hire a named permanent applicant and operate when paid and qualified",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 for(const id of ["utilities","roads","safety","daycare","school","health","fire","shops"]){
  assert.ok(lane.buildService(farm,id).ok);
  const service=lane.SERVICES[id];
  if(!service.skill)continue;
  const key="civic:"+id,row=ops.roster(farm).find(person=>person.key===key);
  assert.equal(row.role,service.role);
  assert.equal(row.workplace,service.name);
  const [applicant]=ops.recruitOptions(farm,key);
  assert.equal(applicant.levels[service.skill],1);
  const cash=farm.coins;
  assert.ok(ops.recruit(farm,key,applicant.id).ok);
  assert.equal(cash-farm.coins,applicant.fee+applicant.wage);
  assert.equal(ops.person(farm,key).name,applicant.name);
  assert.ok(lane.serviceInfo(farm,id).onDuty);
  assert.ok(lane.serviceInfo(farm,id).available);
 }
 farm=reload(farm);
 ops.payCivic(farm);
 assert.equal(ops.employeeDuty(farm,"civic:school").state,"working");
 assert.ok(farm.operations.workforce.activity["civic:school"].name);
 farm.dayClock=DAY/2;
 assert.equal(lane.serviceInfo(farm,"school").onDuty,false);
});

test("daytime personal and qualified agency cover make Willow Lane services usable",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildService(farm,"daycare").ok);
 const key="civic:daycare",before=lane.serviceInfo(farm,"daycare");
 assert.equal(before.available,0);
 assert.ok(ops.personalCover(farm,key).ok);
 assert.equal(lane.serviceInfo(farm,"daycare").available,Math.ceil(before.capacity/2));
 assert.ok(ops.personalStations(farm).has(key));
 assert.ok(ops.releasePersonal(farm,key).ok);
 assert.equal(lane.serviceInfo(farm,"daycare").available,0);
 assert.ok(ops.hireTemp(farm,key,0).ok);
 assert.equal(lane.serviceInfo(farm,"daycare").available,before.capacity);
 assert.equal(ops.proficiency(farm,key,"education"),1);
 farm.dayClock=DAY/2;
 assert.equal(lane.serviceInfo(farm,"daycare").onDuty,false);
 assert.equal(ops.personalCover(farm,key).ok,false);
});

test("moves list only valid homes and put exact fits ahead of the smallest larger homes",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 for(const id of ["flats","cottage","orchard","maple","meadow"])assert.ok(lane.buildHome(farm,id).ok);
 for(const id of ["cottage","orchard","maple","meadow"])assert.ok(lane.buildHome(farm,id).ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const entry=lane.active(farm).find(item=>item.row.key==="bakery:baker");
 const other=lane.active(farm).find(item=>item.row.key==="bakery:creamOperator");
 Object.assign(entry.household,{home:"commute",beds:1,minQuality:2,allowance:0});
 other.household.home="maple";
 ops.person(farm,entry.row.key).baseWage=106;
 const options=lane.housingOptions(farm,entry);
 assert.deepEqual(options.suitable.map(home=>[home.id,home.spareBedrooms]),[["cottage",0],["orchard",1]]);
 assert.ok(options.built.find(home=>home.id==="flats").blockers.some(reason=>reason.includes("quality")));
 assert.ok(options.built.find(home=>home.id==="maple").blockers.some(reason=>reason.includes("vacant")));
 assert.ok(options.built.find(home=>home.id==="meadow").blockers.some(reason=>reason.includes("affordability")));
 assert.equal(lane.move(farm,entry.id,"flats").ok,false);
 assert.ok(lane.move(farm,entry.id,"cottage").ok);
 assert.equal(lane.housingOptions(farm,entry).suitable[0].id,"orchard");
});

test("recruitment housing reuses hire blockers and quotes the grant and spare bedrooms",()=>{
 const farm=estate(),key="bakery:baker";
 assert.ok(lane.buyDistrict(farm).ok);
 const profile=lane.applicant(farm,key,0,1).household;
 for(const id of ["cottage","orchard","maple","meadow"])assert.ok(lane.buildHome(farm,id).ok);
 const options=lane.applicantHomes(farm,key,0,1);
 assert.ok(options.length);
 assert.ok(options.every(home=>home.spareBedrooms>=0&&home.vacant>0&&!home.offer.blockers.length&&home.offer.housingFee>0));
 assert.deepEqual(options.map(home=>home.beds),[...options.map(home=>home.beds)].sort());
 assert.equal(options[0].spareBedrooms,options[0].beds-profile.beds);
 assert.equal(options.some(home=>home.id==="flats"),false);
});

test("moving between two homes releases the former unit immediately and survives a reload",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(lane.buyDistrict(farm).ok);
 for(const home of ["cottage","cottage:2"])assert.ok(lane.buildHome(farm,home).ok);
 const id=ops.person(farm,"bakery:processor").identity;
 assert.ok(lane.move(farm,id,"cottage").ok);
 assert.equal(lane.vacancies(farm,"cottage"),0);
 assert.equal(lane.vacancies(farm,"cottage:2"),1);
 assert.ok(lane.move(farm,id,"cottage:2").ok);
 assert.equal(lane.vacancies(farm,"cottage"),1);
 assert.equal(lane.vacancies(farm,"cottage:2"),0);
 farm=reload(farm);
 assert.equal(lane.active(farm).find(entry=>entry.id===id).household.home,"cottage:2");
 assert.equal(lane.vacancies(farm,"cottage"),1);
});

test("quality-three capacity expansions admit additional households without changing quality or evicting residents",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 for(let upgrade=0;upgrade<3;upgrade++)assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.buildHome(farm,"cottage:2").ok);
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const first=ops.person(farm,"bakery:processor").identity,second=ops.person(farm,"bakery:baker").identity;
 assert.ok(lane.move(farm,first,"cottage").ok);
 // Use a deterministic capacity-saturated district to exercise the exact move blocker.
 lane.householdFor(farm,first).adults=48;
 assert.deepEqual(lane.capacityBlockers(farm,lane.householdFor(farm,second)),["utilities"]);
 assert.match(lane.move(farm,second,"cottage:2").message,/needs more places/);
 const before=lane.serviceInfo(farm,"utilities"),quote=lane.expansionQuote(farm,"utilities"),cash=farm.coins;
 assert.ok(lane.expandService(farm,"utilities").ok);
 const after=lane.serviceInfo(farm,"utilities");
 assert.equal(after.quality,3);
 assert.equal(after.capacity,quote.capacity);
 assert.equal(farm.coins,cash-quote.price);
 assert.ok(after.operating>before.operating);
 assert.ok(lane.expansionQuote(farm,"utilities").price>quote.price);
 assert.ok(lane.move(farm,second,"cottage:2").ok);
 assert.equal(lane.householdFor(farm,first).home,"cottage");
 farm=reload(farm);
 assert.equal(lane.serviceInfo(farm,"utilities").capacity,quote.capacity);
 assert.equal(lane.householdFor(farm,second).home,"cottage:2");
});

test("administrator ignores old reserves and catches up on essential and optional bills later the same day",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildService(farm,"park").ok);
 assert.ok(lane.hireAdministrator(farm).ok);
 farm.neighborhood.administrator.reserve=100000;
 farm=reload(farm);
 assert.equal(Object.hasOwn(farm.neighborhood.administrator,"reserve"),false);
 farm.coins=70;farm.dayClock=DAY;
 const original=lane.fundingPlan(farm);
 assert.equal(original.total,90+55+lane.ADMIN.wage);
 assert.ok(lane.tick(farm));
 assert.equal(farm.coins,70);
 const report=ops.briefing(farm).find(({key})=>key==="willow:utilities:funding");
 assert.equal(report.cost,90);
 assert.equal(report.rank,0);
 assert.match(report.detail,/20 short/);
 assert.equal(farm.neighborhood.unfunded.park,true);
 farm.coins=90;
 assert.ok(lane.tick(farm));
 assert.equal(farm.coins,0,"available cash can pay an essential bill in full");
 assert.equal(farm.neighborhood.unfunded.utilities,undefined);
 assert.ok(!ops.briefing(farm).some(({key})=>key==="willow:utilities:funding"));
 farm=reload(farm);
 farm.coins=55+lane.ADMIN.wage;
 assert.ok(lane.tick(farm));
 assert.equal(farm.coins,0);
 assert.deepEqual(farm.neighborhood.unfunded,{});
 assert.equal(lane.tick(farm),false);
});

test("administrator pays civic wages and leaves agency coverage to the player",()=>{
 let farm=estate();
 for(const action of [()=>lane.buyDistrict(farm),()=>lane.buildService(farm,"utilities"),()=>lane.buildService(farm,"health"),()=>lane.hireAdministrator(farm)])
  assert.ok(action().ok);
 const id="health",key="civic:"+id;
 assert.ok(ops.roster(farm).find(row=>row.key===key).hire().ok);
 farm.operations.staff[key].shifts=8;
 assert.ok(ops.decideRequest(farm,key+"|leave","approve").ok);
 farm.dayClock=DAY+DAY/16;
 farm=reload(farm);
 assert.ok(lane.tick(farm));
 assert.equal(ops.extraStaff(farm,key),null);
 assert.equal(lane.serviceInfo(farm,id).available,0);
 assert.equal(ops.civicWorker(farm,id).paidUntil,2*DAY);
 assert.ok(ops.hireTemp(farm,key,0).ok);
 const replacement=ops.extraStaff(farm,key);
 assert.equal(replacement.levels.health,1);
 assert.equal(lane.serviceInfo(farm,id).available,14);
 lane.tick(farm);
 const paid=farm.coins;
 lane.tick(farm);
 assert.equal(farm.coins,paid);
 assert.equal(ops.extraStaff(farm,key).identity,replacement.identity);
 farm.dayClock=2*DAY+DAY/16;
 lane.tick(farm);
 assert.equal(ops.extraStaff(farm,key),null);
});

test("administrator repairs a built service and clears the repair report when cash becomes available",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.hireAdministrator(farm).ok);
 lane.tick(farm);
 ops.wear(farm,"civic:utilities",100);
 farm.coins=0;
 const cost=ops.serviceInfo(farm,"civic:utilities").service;
 assert.equal(lane.serviceInfo(farm,"utilities").available,0);
 assert.equal(ops.briefing(farm).find(item=>item.key==="willow:utilities:repair").cost,cost);
 farm=reload(farm);
 farm.coins=cost;
 assert.ok(lane.tick(farm));
 assert.equal(farm.coins,0);
 assert.equal(lane.serviceInfo(farm,"utilities").available,16);
 assert.ok(!ops.briefing(farm).some(item=>item.key==="willow:utilities:repair"));
});

test("essential outages warn before gradually affecting residents' morale, work and incident exposure",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.hireAdministrator(farm).ok);
 assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
 const key="bakery:creamOperator",resident=ops.person(farm,key).identity;
 assert.ok(lane.move(farm,resident,"cottage").ok);
 farm.operations.staff[key].shifts=4;
 farm.coins=0;
 farm.dayClock=DAY;
 lane.tick(farm);
 const warning=ops.briefing(farm).find(item=>item.key==="willow:utilities:outage");
 assert.match(warning.detail,/third game day/);
 assert.equal(ops.wellbeing(farm,key).morale,0);
 assert.equal(ops.wellbeing(farm,key).outage.days,1);
 farm.dayClock=3*DAY;
 lane.tick(farm);
 assert.equal(ops.wellbeing(farm,key).morale,-1);
 assert.match(ops.wellbeing(farm,key).reasons.join(),/Utilities station unavailable for 3 game days/);
 farm=reload(farm);
 lane.tick(farm);
 assert.equal(ops.wellbeing(farm,key).morale,-1);
 const taskRisk=rules.business.metrics(farm,key).risk;
 rules.business.recordTask(farm,key);
 assert.equal(farm.business.exposure[key].routine,taskRisk+1);
 for(let date=5;date<=9;date+=2){farm.dayClock=date*DAY;lane.tick(farm);}
 assert.equal(ops.wellbeing(farm,key).morale,-4);
 assert.ok(rules.business.metrics(farm,key).speed>1);
 assert.ok(ops.requests(farm).some(item=>item.code===key+"|leave"));
 farm.coins=10000;
 lane.tick(farm);
 assert.equal(ops.wellbeing(farm,key).outage,null);
 assert.equal(ops.wellbeing(farm,key).morale,-3);
 assert.ok(!ops.briefing(farm).some(item=>item.key==="willow:utilities:outage"));
});

const bulkRequest=(changes={})=>({kind:"quality",target:3,mode:"percent",amount:25,priority:"quality",...changes});

test("bulk percentages filter a large mixed neighborhood before rounding and respect quality caps",()=>{
 const farm=estate();
 farm.neighborhood.open=true;
 farm.coins=4000000;
 for(const spec of lane.HOMES.filter(home=>home.type!=="Townhouse"))for(let n=1;n<=41;n++){
  farm.neighborhood.homes[n===1?spec.id:spec.id+":"+n]=(n-1)%3+1;
 }
 const request=bulkRequest({type:"House",beds:2,quality:1,occupancy:"vacant",amount:12.5});
 const quote=lane.bulkHomeQuote(farm,request);
 assert.equal(lane.builtHomes(farm).length,246);
 assert.equal(quote.matching,14);
 assert.equal(quote.share.exact,1.75);
 assert.equal(quote.requested,2);
 assert.equal(quote.selected.length,2);
 const orchard=lane.homeQuote(farm,"orchard");
 assert.equal(quote.cost,2*(orchard.price+Math.round(orchard.current.price*.92)));
 const wallet=farm.coins,transactions=farm.production.cash.recent.length;
 assert.ok(lane.upgradeHomes(farm,request,quote.signature).ok);
 assert.equal(farm.coins,wallet-quote.cost);
 assert.equal(farm.production.cash.recent.length,transactions+1);
 assert.ok(quote.selected.every(project=>lane.homeInfo(farm,project.id).quality===3));
 for(const id of ["orchard:42","orchard:43","orchard:44","orchard:45"])farm.neighborhood.homes[id]=1;
 const decimal=lane.bulkHomeQuote(farm,bulkRequest({amount:64.4}));
 assert.equal(decimal.matching,250);
 assert.equal(decimal.requested,161);
 assert.equal(decimal.share.rounded,false);
 const mixed=lane.bulkHomeQuote(farm,bulkRequest({type:"Apartment",beds:1,amount:100}));
 assert.equal(mixed.matching,41);
 assert.equal(mixed.eligible,28);
 assert.equal(mixed.selected.length,28);
 const capped=lane.bulkHomeQuote(farm,bulkRequest({quality:3}));
 assert.ok(capped.matching>0);
 assert.equal(capped.eligible,0);
 assert.equal(capped.ok,false);
});

test("bulk priorities distinguish a partly occupied apartment building and compare real prices",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildHome(farm,"flats").ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const id=ops.person(farm,"bakery:baker").identity;
 assert.ok(lane.move(farm,id,"flats").ok);
 assert.equal(lane.vacancies(farm,"flats"),1);
 const selected=change=>lane.bulkHomeQuote(farm,bulkRequest({mode:"count",amount:1,...change}));
 assert.equal(selected({priority:"occupied"}).selected[0].id,"flats");
 assert.equal(selected({priority:"vacant"}).selected[0].id,"cottage");
 assert.equal(selected({priority:"cheapest"}).selected[0].id,"cottage");
 assert.equal(selected({occupancy:"occupied"}).matching,1);
 assert.equal(selected({occupancy:"vacant"}).matching,1);
 assert.equal(selected({priority:"quality"}).selected[0].id,"flats");
});

test("bulk budget preserves seed money and rejects unaffordable or stale selections atomically",()=>{
 const farm=estate();
 farm.neighborhood.open=true;
 farm.neighborhood.homes={cottage:1,orchard:1,meadow:1};
 const request=bulkRequest({mode:"count",amount:3,priority:"cheapest",target:2});
 const full=lane.bulkHomeQuote(farm,request),first=full.selected[0].price,reserve=full.reserve;
 farm.coins=first+reserve;
 const partial=lane.bulkHomeQuote(farm,request),ledger=structuredClone(farm.ledger);
 assert.equal(partial.affordable,1);
 assert.equal(partial.priorityAffordable,1);
 assert.equal(partial.shortfall,full.cost-first);
 assert.equal(lane.upgradeHomes(farm,request,full.signature).ok,false);
 assert.deepEqual(farm.ledger,ledger);
 assert.deepEqual(farm.neighborhood.homes,{cottage:1,orchard:1,meadow:1});
 const budget=bulkRequest({mode:"budget",amount:full.cost,priority:"cheapest",target:2});
 const quote=lane.bulkHomeQuote(farm,budget);
 assert.equal(quote.selected.length,1);
 assert.equal(quote.shortfall,full.cost-first);
 assert.equal(quote.walletAfter,reserve);
 const smaller=lane.bulkHomeQuote(farm,{...budget,amount:first-1});
 assert.equal(smaller.cost,0);
 assert.equal(smaller.ok,false);
 farm.coins+=full.selected[1].price;
 const before=farm.coins;
 assert.equal(lane.upgradeHomes(farm,budget,quote.signature).ok,false);
 assert.equal(farm.coins,before);
 const revised=lane.bulkHomeQuote(farm,budget);
 assert.ok(lane.upgradeHomes(farm,budget,revised.signature).ok);
 assert.equal(farm.coins,reserve);
});

test("bedroom expansion uses comparable plans and keeps property IDs, occupants, rent and save state",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 for(const id of ["flats","cottage","meadow"])assert.ok(lane.buildHome(farm,id).ok);
 assert.ok(lane.buildHome(farm,"flats").ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const resident=ops.person(farm,"bakery:baker").identity;
 assert.ok(lane.move(farm,resident,"flats").ok);
 const before=lane.homeInfo(farm,"flats");
 const incompatible=lane.bulkHomeQuote(farm,bulkRequest({kind:"bedrooms",type:"Apartment",target:3}));
 assert.equal(incompatible.eligible,0);
 const request=bulkRequest({kind:"bedrooms",type:"Apartment",target:2,amount:100});
 const quote=lane.bulkHomeQuote(farm,request);
 assert.equal(quote.cost,(8500+5440)-(4800+3072));
 assert.ok(lane.upgradeHomes(farm,request,quote.signature).ok);
 assert.equal(lane.homeInfo(farm,"flats").upkeep,before.upkeep+quote.upkeep);
 assert.equal(lane.homeInfo(farm,"flats").rent,before.rent);
 assert.equal(lane.homeInfo(farm,"flats").units,2);
 assert.equal(lane.homeQuote(farm,"flats").price,7820);
 assert.equal(lane.householdFor(farm,resident).home,"flats");
 assert.equal(lane.vacancies(farm,"flats"),1);
 const house=bulkRequest({kind:"bedrooms",type:"House",target:4,amount:100});
 const houses=lane.bulkHomeQuote(farm,house);
 assert.equal(houses.matching,2);
 assert.equal(houses.selected.length,1);
 assert.equal(houses.cost,19000-6700);
 assert.ok(lane.upgradeHomes(farm,house,houses.signature).ok);
 farm.neighborhood.homeBedrooms.meadow=2;
 farm.neighborhood.homeBedrooms["flats:2"]=2;
 farm=reload(farm);
 assert.deepEqual(farm.neighborhood.homeBedrooms,{flats:2,cottage:4});
 assert.equal(lane.homeInfo(farm,"flats").rent,before.rent);
 assert.equal(lane.homeInfo(farm,"flats").quality,2);
 assert.equal(lane.homeInfo(farm,"cottage").beds,4);
 assert.equal(lane.householdFor(farm,resident).home,"flats");
 assert.equal(lane.vacancies(farm,"flats"),1);
});

test("bulk housing never auto-assigns more bedrooms than the household needs",()=>{
 const farm=estate();farm.neighborhood.open=true;
 assert.ok(lane.buildHome(farm,"orchard").ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const key="field:0",who=ops.person(farm,key),h=lane.enroll(farm,key,who,0,100,"commute",true);
 Object.assign(h,{home:"commute",beds:1,minQuality:1,commute:true,allowance:100,essentials:{}});
 const resident=lane.active(farm).find(entry=>entry.members.some(member=>member.id===who.identity));
 assert.ok(resident);
 const plan=lane.bulkMovePlan(farm);
 assert.ok(plan.availability.some(home=>home.id==="orchard"&&home.beds===2&&home.vacant===1));
 assert.ok(plan.unmatched.some(move=>move.id===resident.id&&/bedroom/.test(move.reason)));
 assert.equal(plan.moves.some(move=>move.id===resident.id),false);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 const eligible=lane.bulkMovePlan(farm);
 assert.ok(eligible.moves.some(move=>move.id===resident.id&&move.to==="cottage"),JSON.stringify(eligible));
});

test("a funded administrator assigns suitable homes and pays only the grants needed",()=>{
 let farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.constructHomes(farm,"flats",1).ok);
 assert.ok(lane.hireAdministrator(farm).ok);
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);

 const field=ops.person(farm,"field:0").identity,baker=ops.person(farm,"bakery:baker").identity;
 for(const id of [field,baker]){
  Object.assign(lane.householdFor(farm,id),{home:"commute",commute:false,essentials:{},minQuality:1});
 }
 assert.ok(lane.housingBudget(farm,lane.householdFor(farm,field),lane.active(farm).find(entry=>entry.id===field))<34);
 assert.ok(lane.tick(farm));
 assert.equal(lane.householdFor(farm,field).home,"flats");
 assert.equal(lane.householdFor(farm,baker).home,"flats");
 assert.equal(lane.householdFor(farm,field).allowance,30);
 assert.equal(lane.householdFor(farm,baker).allowance,0);
 assert.equal(lane.recentAssistance(farm),600);
 assert.deepEqual(lane.housingSummary(farm),[
  {name:"Garden apartments",buildings:1,capacity:2,occupied:2,vacancies:0}
 ]);

 farm=reload(farm);
 const balance=farm.coins;
 assert.equal(lane.tick(farm),false);
 assert.equal(lane.allowance(farm,field).ok,false);
 assert.equal(farm.coins,balance);
 farm.dayClock=DAY;
 lane.tick(farm);
 assert.equal(lane.recentAssistance(farm),600);
 assert.equal(lane.householdFor(farm,field).home,"flats");
 assert.equal(lane.householdFor(farm,field).allowance,30);
});

test("administrator grants wait for a suitable vacancy, operating services and funds",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildHome(farm,"orchard").ok);
 assert.ok(lane.hireAdministrator(farm).ok);
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const id=ops.person(farm,"field:0").identity;
 const household=lane.householdFor(farm,id);
 Object.assign(household,{home:"commute",commute:false,essentials:{},minQuality:1});
 lane.tick(farm);
 assert.equal(household.home,"commute");
 assert.equal(lane.recentAssistance(farm),0);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 farm.dayClock=DAY;
 lane.tick(farm);
 assert.equal(household.home,"commute");
 assert.equal(lane.recentAssistance(farm),0);
 assert.ok(lane.buildService(farm,"utilities").ok);
 farm.dayClock=2*DAY;
 farm.coins=650; // Covers the bills but leaves too little for a grant.
 lane.tick(farm);
 assert.equal(household.home,"commute");
 assert.equal(household.allowance,0);
 assert.equal(lane.recentAssistance(farm),0);
 farm.coins=10000;
 farm.dayClock=3*DAY;
 lane.tick(farm);
 assert.equal(household.home,"cottage");
 assert.equal(lane.recentAssistance(farm),600);
});

test("housing reads share occupancy and refresh after an assignment",()=>{
 const farm=estate();
 farm.coins=2000000;
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.constructHomes(farm,"cottage",70).ok);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 const id=ops.person(farm,"bakery:baker").identity;
 const original=ops.roster;
 let rosterReads=0;
 ops.roster=(...args)=>{rosterReads++;return original(...args);};
 try{
  const entry=lane.active(farm).find(entry=>entry.id===id);
  rosterReads=0;
  assert.equal(lane.housingOptions(farm,entry).suitable.length,70);
  assert.ok(rosterReads<=1,"one roster read for seventy vacancy checks");
  assert.ok(lane.move(farm,id,"cottage").ok);
  assert.equal(lane.vacancies(farm,"cottage"),0);
  assert.equal(lane.housingOptions(farm,entry).suitable.length,69);
  const restored=reload(farm);
  assert.equal(lane.vacancies(restored,"cottage"),0);
  assert.equal(lane.housingSummary(restored)[0].vacancies,69);
 }finally{ops.roster=original;}
});
