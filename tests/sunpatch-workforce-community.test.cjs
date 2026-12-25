const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,neighborhood:lane,business,WORKER_DAY_MS:DAY}=rules;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:450000,farmhouse:6,harvests:120});
 farm.bakery.level=5; farm.bakery.dairyLevel=4;farm.bakery.coopLevel=3;
 farm.bakery.factories.creamery.tier=3;
 farm.market.tier=2;
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
const row=(farm,key)=>ops.roster(farm).find(row=>row.key===key);
const id=(farm,key)=>ops.person(farm,key).identity;
function solo(farm,key,home){
 const who=id(farm,key);
 Object.assign(lane.householdFor(farm,who),{archetype:0,adults:1,children:0,young:0,beds:1,minQuality:1,essentials:{}});
 if(lane.householdFor(farm,who).home!==home)assert.ok(lane.move(farm,who,home).ok);
 return who;
}
test("management controls use the warm, readable palette even in nested and disabled states",()=>{
 const css=fs.readFileSync(new URL("../public/games/sunpatch-simple/polish.css",`file://${__filename}`),"utf8").toLowerCase();
 const scoped=css.slice(css.indexOf("/* workplace staffing"),css.indexOf(".coverage-week"));
 assert.doesNotMatch(scoped,/#c5d66a|#9fb34c|#d3e099|#d5e397|#dce7a8/);
 assert.match(scoped,/button:disabled[\s\S]*?opacity:1/);
 assert.match(scoped,/\.operations-dialog \[aria-pressed=true\][\s\S]*?background:var\(--office-active\)/);
 assert.match(scoped,/button:not\(\.danger\)[\s\S]*?background:var\(--leaf\)/);
});
test("training recommendations are useful, include cross-role outcomes, and track completed and booked training",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"counter").ok);
 const key="bakery:counter";
 const options=ops.developmentOptions(farm,row(farm,key));
 assert.ok(options.some(option=>option.kind==="practice"&&option.impact.includes("action time")));
 assert.ok(options.some(option=>option.kind==="course"&&option.impact.includes("error")));
 const animals=options.find(option=>option.id==="animals");
 assert.ok(animals.cross.some(role=>role.key==="bakery:dairy"));
 assert.equal(ops.qualifies(farm,key,"bakery:dairy"),false);
 assert.ok(ops.startDevelopment(farm,key,"topic","animals").ok);
 assert.equal(ops.activeTraining(farm,key).length,1);
 farm=reload(farm);
 const time=ops.activeTraining(farm,key)[0].remaining;
 rules.advanceDay(farm,time,true);ops.finishTraining(farm);
 assert.equal(ops.qualifies(farm,key,"bakery:dairy"),true);
 assert.ok(ops.qualifiedRoles(farm,key).some(role=>role.key==="bakery:dairy"));
 farm.operations.staff[key].trained=2;
 assert.ok(!ops.developmentOptions(farm,row(farm,key)).some(option=>option.kind==="practice"));
});
test("training requests can ask for practice, professional, or role development and use a cooldown",()=>{
 const kinds=new Set();
 for(let date=1;date<=65;date++){
  const farm=estate(),key="bakery:counter";
  assert.ok(bakery.hireStaff(farm,"counter").ok);
  farm.dayClock=(date-1)*DAY;
  farm.bakery.staff.counter.paidUntil=date*DAY;
  farm.operations.staff[key].shifts=10;
  ops.progressDevelopment(farm);
  const request=ops.requests(farm).find(item=>item.code===key+"|develop");
  if(!request)continue;
  kinds.add(request.value.kind);
  if(request.value.cross.length)kinds.add("cross");
  assert.ok(ops.decideRequest(farm,request.code,"decline").ok);
  assert.ok(!ops.requests(farm).some(item=>item.code===request.code));
  assert.equal(farm.operations.workforce.inbox[request.code],date+2);
 }
 // Fill the available Market post to verify that requests choose broader skills and courses as well.
 const farm=estate();assert.ok(market.hire(farm).ok);assert.ok(bakery.hireStaff(farm,"counter").ok);
 ops.person(farm,"bakery:counter").levels.customers=1;
 for(let date=1;date<=40;date++){
  farm.dayClock=(date-1)*DAY;farm.bakery.staff.counter.paidUntil=date*DAY;farm.operations.staff["bakery:counter"].shifts=10;
  ops.progressDevelopment(farm);
  const request=ops.requests(farm).find(item=>item.code==="bakery:counter|develop");
  if(request){kinds.add(request.value.kind);delete farm.operations.workforce.development.pending["bakery:counter"];}
 }
 for(const type of ["practice","course","topic","cross"])assert.ok(kinds.has(type),type);
});
test("qualified transfers preserve tenure, identity, certifications and housing, and require explicit vacancy confirmation",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"counter").ok);
 const key="bakery:counter",identity=id(farm,key);
 ops.person(farm,key).levels.customers=2;
 farm.operations.staff[key].shifts=18;
 ops.progressDevelopment(farm);
 const request=ops.requests(farm).find(item=>item.code===key+"|transfer");
 assert.ok(request);
 assert.match(request.value.warning,/opens the Bakery counter/);
 assert.equal(ops.decideRequest(farm,request.code,"approve").ok,false);
 assert.equal(farm.bakery.staff.counter.hired,true);
 assert.ok(ops.decideRequest(farm,request.code,"approve","confirm").ok);
 farm=reload(farm);
 assert.equal(id(farm,"market"),identity);
 assert.equal(ops.person(farm,"market").levels.customers,2);
 assert.equal(farm.operations.staff.market.shifts,18);
 assert.equal(lane.householdFor(farm,identity).home,"bunk");
 assert.equal(farm.bakery.staff.counter.hired,false);
});
test("5/2 and 4/3 schedules keep a salary and recover fatigue on rest days",()=>{
 const farm=estate(),key="market";
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.setSchedule(farm,key,"five").ok);
 assert.deepEqual(Array.from({length:7},(_,i)=>ops.scheduledRest(farm,key,i+1)),[false,false,false,false,false,true,true]);
 assert.ok(ops.setSchedule(farm,key,"four").ok);
 assert.deepEqual(Array.from({length:7},(_,i)=>ops.scheduledRest(farm,key,i+1)),[false,false,false,false,true,true,true]);
 const record=ops.person(farm,key);record.fatigue=6;
 const wage=ops.payInfo(farm,key,market.MARKET_WORKER.dailyWage).wage;
 farm.dayClock=4*DAY;
 const cash=farm.coins;
 assert.equal(ops.pay(farm,key,farm.market.worker,market.MARKET_WORKER.dailyWage,farm.dayClock),wage);
 assert.equal(farm.coins,cash-wage);
 assert.equal(ops.wellbeing(farm,key).fatigue,4);
 assert.equal(market.status(farm),"rest");
});
test("managers surface rest gaps and player-approved relief runs production without double-booking",()=>{
 let farm=estate();assert.ok(market.hire(farm).ok);assert.ok(bakery.hireStaff(farm,"counter").ok);
 assert.ok(ops.appointManager(farm,"market").ok);assert.ok(ops.appointManager(farm,"bakery").ok);
 assert.ok(row(farm,"reserve:0").hire().ok);
 const reserve=id(farm,"reserve:0");
 solo(farm,"reserve:0","bunk");
 ops.person(farm,"reserve:0").certifications=["retail","safety","allergens"];
 assert.ok(ops.startDevelopment(farm,"reserve:0","topic","customers").ok);
 rules.advanceDay(farm,60000,true);ops.finishTraining(farm);
 assert.ok(ops.qualifies(farm,"reserve:0","market"));
 assert.ok(ops.qualifies(farm,"reserve:0","bakery:counter"));
 assert.equal(ops.qualifies(farm,"reserve:0","bakery:dairy"),false);
 assert.ok(ops.setSchedule(farm,"market","four",4).ok);
 assert.ok(ops.setSchedule(farm,"bakery:counter","four",4).ok);
 ops.tickRota(farm);
 assert.deepEqual(farm.operations.workforce.rota.slots,{});
 assert.equal(ops.gapAt(farm,"market",1,0).reason,"Scheduled day off");
 assert.ok(ops.bookGap(farm,"market",1,0,"reserve:0").ok);
 assert.equal(ops.bookGap(farm,"bakery:counter",1,0,"reserve:0").ok,false);
 farm=reload(farm);
 assert.equal(id(farm,"reserve:0"),reserve);
 assert.equal(ops.person(farm,"reserve:0").levels.customers,1);
 assert.equal(ops.coverIdentity(farm,"market"),"reserve:0");
 assert.equal(market.status(farm),"working");
 farm.market.stock.carrot=40;farm.market.orders=[{id:902,items:{carrot:4},dueAt:999999,reward:40}];
 assert.ok(market.tick(farm,5000).events.some(event=>event.type==="served"));
 assert.equal(ops.payrollForecast(farm)>=ops.RESERVE.dailyWage,true);
 assert.equal(ops.startDevelopment(farm,"reserve:0","topic","animals").ok,false,"training cannot replace a booked shift");
 farm.dayClock=DAY;ops.tickRota(farm);
 assert.equal(farm.operations.workforce.reserve[0].paidUntil,2*DAY);
});
test("shared households have independent identity, preserve every resident, and split atomically",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 for(const home of ["cottage","cottage:2","orchard"])assert.ok(lane.buildHome(farm,home).ok);
 const a=solo(farm,"bakery:dairy","cottage"),b=solo(farm,"bakery:coop","cottage:2");
 assert.equal(lane.demand(farm).people,2);
 assert.notEqual(lane.householdId(farm,a),a);
 farm.neighborhood.community.pending.shared={kind:"share",first:a,second:b,since:1,expires:15};
 assert.ok(lane.decideCommunity(farm,"shared","defer").ok);
 assert.equal(lane.householdFor(farm,b).review,13);
 farm.neighborhood.community.pending.shared={kind:"share",first:a,second:b,since:1,expires:15};
 assert.ok(lane.decideCommunity(farm,"shared","approve","orchard").ok);
 assert.equal(lane.communityRequests(farm).length,0);
 const membership=lane.householdId(farm,a);
 assert.equal(membership,lane.householdId(farm,b));
 assert.equal(lane.vacancies(farm,"cottage"),1);
 assert.equal(lane.vacancies(farm,"cottage:2"),1);
 assert.equal(lane.vacancies(farm,"orchard"),0);
 assert.equal(lane.demand(farm).people,2);
 farm=reload(farm);
 assert.equal(lane.householdId(farm,a),membership);
 assert.equal(lane.householdId(farm,b),membership);
 assert.deepEqual(new Set(lane.active(farm)[0].members.map(member=>member.id)),new Set([a,b]));
 assert.equal(lane.split(farm,a,"cottage","cottage").ok,false);
 farm.neighborhood.community.pending.split={kind:"split",first:a,since:1,expires:15};
 assert.ok(lane.decideCommunity(farm,"split","approve","cottage","cottage:2").ok);
 assert.equal(lane.vacancies(farm,"orchard"),1);
 assert.equal(lane.demand(farm).people,2);
 assert.deepEqual(Object.keys(farm.neighborhood.households).sort(),Object.values(farm.neighborhood.membership).sort());
 assert.equal(lane.active(reload(farm)).length,2);
});
test("legacy housing migrates independently and community suggestions respond to vacancies and cooldowns",()=>{
 let farm=estate();assert.ok(market.hire(farm).ok);
 assert.ok(lane.buildHome(farm,"cottage").ok);
 const who=solo(farm,"market","commute");
 farm.operations.staff.market.shifts=18;
 const original=lane.householdFor(farm,who);original.allowance=30;
 // Old saves keyed profiles by employee identity and had no membership map.
 farm.neighborhood.households={[who]:original};delete farm.neighborhood.membership;
 farm=reload(farm);
 assert.equal(lane.householdFor(farm,who).home,"commute");
 assert.notEqual(lane.householdId(farm,who),who);
 lane.progressCommunity(farm);
 const request=lane.communityRequests(farm)[0];
 assert.equal(request.kind,"local");
 assert.equal(request.options[0].id,"cottage");
 assert.ok(ops.briefing(farm).some(item=>item.key==="housing-request:"+request.code));
 assert.ok(lane.decideCommunity(farm,request.code,"decline").ok);
 farm.dayClock=10*DAY;lane.progressCommunity(farm);
 assert.equal(lane.communityRequests(farm).length,0);
 farm.dayClock=40*DAY;lane.progressCommunity(farm);
 assert.equal(lane.communityRequests(farm)[0].kind,"local");
});
test("bunk and established housed employees can ask for private space or a different unit",()=>{
 for(const [from,expected] of [["bunk","privacy"],["orchard","move"]]){
  const farm=estate();assert.ok(bakery.hireStaff(farm,"counter").ok);
  for(const home of ["cottage","orchard"])assert.ok(lane.buildHome(farm,home).ok);
  solo(farm,"bakery:counter",from);farm.operations.staff["bakery:counter"].shifts=30;
  lane.progressCommunity(farm);
  assert.equal(lane.communityRequests(farm)[0].kind,expected);
  assert.ok(lane.communityRequests(farm)[0].options.some(home=>home.id==="cottage"));
 }
});

test("reserve staff cross-train into licensed bakery and workshop duties, using the existing saved skill timer",()=>{
 let farm=estate(),key="reserve:0";
 farm.bakery.licenses.carrotCake=true;
 assert.ok(row(farm,key).hire().ok);
 for(const [foundations,product,target] of [[["safety","allergens"],"carrotCake","bakery:baker"],[["equipment"],"cream","bakery:creamOperator"]]){
  assert.equal(ops.startDevelopment(farm,key,"crossProduct",product).ok,false);
  for(const foundation of foundations){
   assert.ok(ops.startDevelopment(farm,key,"topic",foundation).ok);
   rules.advanceDay(farm,ops.activeTraining(farm,key)[0].remaining,true);
   ops.finishTraining(farm);
  }
  assert.ok(ops.startDevelopment(farm,key,"crossProduct",product).ok);
  assert.equal(ops.qualifies(farm,key,target),false);
  farm=reload(farm);
  rules.advanceDay(farm,ops.activeTraining(farm,key)[0].remaining,true);
  bakery.tick(farm,1,farm.dayClock,false,"creamery");
  assert.ok(ops.qualifies(farm,key,target));
 }
 assert.deepEqual(ops.qualifiedProducts(farm,key),["carrotCake","cream"]);
});
test("a commuting relief worker needs an advance booking, while local relief can cover that morning",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.appointManager(farm,"market").ok);
 assert.ok(row(farm,"reserve:0").hire().ok);
 const relief=ops.person(farm,"reserve:0");relief.certifications=["customers","retail","safety"];
 assert.ok(ops.setSchedule(farm,"market","four",4).ok);
 ops.tickRota(farm);
 assert.equal(ops.coverIdentity(farm,"market"),"");
 assert.equal(farm.operations.workforce.rota.tomorrow.market,undefined);
 assert.equal(ops.bookGap(farm,"market",1,0,"reserve:0").ok,false);
 assert.ok(ops.bookGap(farm,"market",2,0,"reserve:0").ok);
 const booked=farm.operations.workforce.rota;
 farm=reload(farm);
 assert.deepEqual(farm.operations.workforce.rota,booked);
 farm.dayClock=DAY+60000;
 ops.pay(farm,"market",farm.market.worker,market.MARKET_WORKER.dailyWage,farm.dayClock);
 ops.tickRota(farm);
 assert.equal(ops.coverIdentity(farm,"market"),"reserve:0");
 // Clear future bookings and introduce a same-day absence with an employee living locally.
 solo(farm,"reserve:0","bunk");
 farm.operations.workforce.rota={day:0,slots:{},tomorrow:{}};
 delete farm.operations.workforce.bookings[2];
 assert.ok(ops.bookGap(farm,"market",2,0,"reserve:0").ok);
 assert.equal(ops.coverIdentity(farm,"market"),"reserve:0");
 assert.ok(ops.releaseGap(farm,"market",2,0).ok);
 assert.equal(ops.coverIdentity(farm,"market"),"");
 assert.equal(ops.gapAt(farm,"market",2,0).reason,"Scheduled day off");
});
test("removing one employed housemate keeps the other resident, the home and their independent history",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"dairy").ok);assert.ok(bakery.hireStaff(farm,"coop").ok);
 assert.ok(lane.buildHome(farm,"orchard").ok);
 const first=solo(farm,"bakery:dairy","bunk"),second=solo(farm,"bakery:coop","bunk");
 assert.ok(lane.share(farm,first,second,"orchard").ok);
 ops.person(farm,"bakery:coop").levels.animals=2;
 assert.ok(bakery.dismissStaff(farm,"dairy").ok);
 farm=reload(farm);
 assert.equal(lane.householdFor(farm,first),undefined);
 assert.equal(lane.householdFor(farm,second).home,"orchard");
 assert.equal(lane.active(farm).find(entry=>entry.id===second).members.length,1);
 assert.equal(ops.person(farm,"bakery:coop").levels.animals,2);
 assert.equal(lane.demand(farm).people,1);
 assert.equal(lane.vacancies(farm,"orchard"),0);
});

test("a workforce read shares one roster and refreshes after an employment change",()=>{
 const farm=estate();
 let before;
 ops.withRoster(farm,()=>{
  before=ops.roster(farm);
  assert.equal(ops.withRoster(farm,()=>ops.roster(farm)),before);
  assert.equal(before.find(row=>row.key==="market").worker.hired,false);
 });
 assert.ok(market.hire(farm).ok);
 ops.withRoster(farm,()=>{
  assert.notEqual(ops.roster(farm),before);
  assert.equal(ops.roster(farm).find(row=>row.key==="market").worker.hired,true);
 });
});

test("household service and occupancy reads refresh after a resident moves",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 const who=solo(farm,"market","commute");
 assert.ok(lane.buildHome(farm,"cottage").ok);
 const read=()=>ops.withRoster(farm,()=>lane.withSnapshot(farm,()=>{
  const group=lane.active(farm);
  assert.equal(lane.active(farm),group);
  const utilities=lane.serviceInfo(farm,"utilities");
  assert.equal(lane.serviceInfo(farm,"utilities"),utilities);
  assert.equal(utilities.used,lane.demand(farm).people);
  return utilities;
 }));
 const before=read();
 lane.householdFor(farm,who).allowance=30;
 assert.ok(lane.move(farm,who,"cottage").ok);
 assert.equal(read().used,before.used+1);
 assert.equal(lane.vacancies(farm,"cottage"),0);
});

 test("Academy request is retired when the same qualification is started directly",()=>{
  let farm=estate();const key="bakery:counter";
  assert.ok(bakery.hireStaff(farm,"counter").ok);
  farm.operations.staff[key].shifts=10;
  const store=farm.operations.workforce.development;
  store.pending[key]={kind:"topic",id:"customers",level:0,identity:ops.person(farm,key).identity,expires:9};
  assert.ok(ops.startDevelopment(farm,key,"topic","customers").ok);
  ops.progressDevelopment(farm);
  assert.equal(store.pending[key],undefined);
 });
 test("Professional course portfolio survives a save and does not grant unrelated course credit",()=>{
  let farm=estate();const key="bakery:counter";
  assert.ok(bakery.hireStaff(farm,"counter").ok);
  farm.business.courses[key]={subject:"Crop handling",completed:{"Crop handling":2},level:2,until:0};
  farm=reload(farm);
  assert.equal(business.coursePortfolio(farm,key)["Crop handling"],2);
  assert.equal(business.metrics(farm,key).level,0);
 });

test("Academy explains service pathways and prerequisites before enrollment",()=>{
 const farm=estate();
 const roles=(kind,id)=>ops.qualificationGuide(farm,kind,id);
 const equipment=roles("topic","equipment");
 assert.ok(equipment.some(post=>post.key==="bakery:juiceOperator"&&post.requires.includes("Food safety")));
 assert.ok(equipment.some(post=>post.key==="bakery:creamOperator"&&post.requires.includes("Food safety")&&post.requires.includes("Butter")&&post.requires.includes("Cream")));
 assert.ok(roles("topic","safety").some(post=>post.key==="bakery:baker"&&post.requires.includes("Allergen handling")&&post.requires.includes("Any licensed bakery recipe")));
 assert.ok(roles("topic","education").some(post=>post.key==="civic:school"));
 assert.ok(roles("topic","health").some(post=>post.key==="civic:fire"));
 assert.ok(roles("topic","customers").some(post=>post.key==="market"));
 assert.ok(roles("topic","logistics").some(post=>post.key==="bakery:storageKeeper"));
 assert.ok(roles("topic","supervision").some(post=>post.key==="manager"));
 assert.ok(roles("crossProduct","flour").some(post=>post.key==="bakery:millOperator"&&post.requires.includes("Equipment operation")&&post.requires.includes("Food safety")));
 assert.ok(roles("topic","allergens").some(post=>post.key==="bakery:baker"));
 assert.ok(roles("topic","allergens").some(post=>post.key==="restaurant:chef"));
 assert.deepEqual(roles("course",""),[]);
 assert.deepEqual(roles("practice",""),[]);
});


test("premium bakery licences count residents and remain unlocked after population declines",()=>{
 let farm=estate();
 const recipe="carrotCake",spec=bakery.RECIPES[recipe];
 const original=spec.progression;
 try{
  spec.progression={population:2};

  assert.ok(bakery.hireStaff(farm,"dairy").ok);
  assert.ok(bakery.hireStaff(farm,"coop").ok);

  for(const home of ["cottage","cottage:2"]){
   assert.ok(lane.buildHome(farm,home).ok);
  }

  const a=solo(farm,"bakery:dairy","commute");
  const b=solo(farm,"bakery:coop","commute");
  const population=()=>bakery.recipeRequirements(farm,recipe)
   .find(item=>item.id==="population");

  assert.equal(population().current,0);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  assert.ok(lane.move(farm,a,"cottage").ok);
  assert.equal(population().current,1);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  assert.ok(lane.move(farm,b,"cottage:2").ok);
  assert.equal(population().current,2);
  assert.equal(population().met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);

  const coins=farm.coins;
  assert.ok(bakery.unlockRecipe(farm,recipe).ok);
  assert.equal(farm.coins,coins-spec.licensePrice);

  assert.ok(lane.move(farm,b,"commute").ok);
  assert.equal(population().current,1);
  assert.equal(population().met,false);
  assert.equal(farm.bakery.licenses[recipe],true);

  farm=reload(farm);
  assert.equal(population().current,1);
  assert.equal(farm.bakery.licenses[recipe],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});


test("premium recipe workforce requirements count distinct permanently employed qualified workers",()=>{
 const farm=estate(),key="bakery:creamOperator";
 const recipe="carrotCake",spec=bakery.RECIPES[recipe];
 const original=spec.progression;
 try{
  spec.progression={
   workforce:[
    {facility:"creamery",topic:"equipment",level:3,count:2}
   ]
  };

  const requirement=()=>bakery.recipeRequirements(farm,recipe)
   .find(item=>item.id==="workforce:creamery:equipment:3");

  assert.equal(requirement().current,0);

  assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
  const primary=ops.person(farm,key);

  primary.levels.equipment=2;
  primary.skill="equipment";
  primary.skillUntil=farm.dayClock+60000;

  assert.equal(requirement().current,0);

  primary.levels.equipment=3;
  delete primary.skill;
  delete primary.skillUntil;

  assert.equal(requirement().current,1);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  assert.ok(ops.upgradeHours(farm,"creamery").ok);
  assert.ok(ops.hireCoverage(farm,key,1).ok);

  const cover=farm.operations.workforce.extra[key][1];
  cover.levels.equipment=3;

  assert.equal(requirement().current,2);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);

  const identity=cover.identity;
  cover.identity=primary.identity;
  assert.equal(requirement().current,1);
  cover.identity=identity;

  cover.until=farm.dayClock+60000;
  assert.equal(requirement().current,1);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);
  delete cover.until;

  primary.leaveUntil=farm.dayClock+DAY;
  assert.equal(requirement().current,2);

  assert.ok(bakery.hireStaff(farm,"dairy").ok);
  ops.person(farm,"bakery:dairy").levels.equipment=3;
  assert.equal(requirement().current,2);

  assert.ok(bakery.unlockRecipe(farm,recipe).ok);
  cover.levels.equipment=2;
  assert.equal(requirement().current,1);
  assert.equal(farm.bakery.licenses[recipe],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});


test("premium recipe infrastructure requirements use installed levels and capacity",()=>{
 const farm=estate(),recipe="carrotCake";
 const spec=bakery.RECIPES[recipe],original=spec.progression;
 try{
  spec.progression={
   services:[{id:"park",level:3,capacity:72}]
  };

  const requirement=id=>bakery.recipeRequirements(farm,recipe)
   .find(item=>item.id===id);

  const level=()=>requirement("serviceLevel:park");
  const capacity=()=>requirement("serviceCapacity:park");

  assert.equal(level().current,0);
  assert.equal(capacity().current,0);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  farm.neighborhood.services.park=2;
  assert.equal(level().current,2);
  assert.equal(capacity().current,36);
  assert.equal(level().met,false);

  farm.neighborhood.services.park=3;
  assert.equal(level().met,true);
  assert.equal(capacity().current,54);
  assert.equal(capacity().met,false);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  farm.neighborhood.expansions.park=1;
  assert.equal(capacity().current,72);
  assert.equal(capacity().met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);

  farm.neighborhood.expansions.park=0;
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  farm.neighborhood.expansions.park=1;
  farm.dayClock=DAY/2;

  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);
  assert.ok(bakery.unlockRecipe(farm,recipe).ok);

  farm.neighborhood.services.park=0;
  assert.equal(farm.bakery.licenses[recipe],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});


test("premium recipe discoveries require valid unlocked products across facilities",()=>{
 const farm=estate(),recipe="carrotCake";
 const spec=bakery.RECIPES[recipe],original=spec.progression;
 const confectionery=require("../public/games/sunpatch-simple/confectionery-core");
 try{
  spec.progression={
   discoveries:[
    {facility:"creamery",product:"mascarpone"},
    {facility:"chocolateFactory",product:"truffles"}
   ]
  };

  const discovery=(facility,product)=>bakery.recipeRequirements(farm,recipe)
   .find(item=>item.id==="discovery:"+facility+":"+product);

  farm.bakery.creameryDiscoveries=[];
  farm.confectionery=confectionery.initial();

  assert.equal(discovery("creamery","mascarpone").met,false);
  assert.equal(discovery("chocolateFactory","truffles").met,false);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  farm.bakery.pantry.mascarpone=100;
  farm.bakery.pantry.truffles=100;

  assert.equal(discovery("creamery","mascarpone").met,false);
  assert.equal(discovery("chocolateFactory","truffles").met,false);

  farm.bakery.creameryDiscoveries.push("mascarpone");

  assert.equal(discovery("creamery","mascarpone").met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  const index=confectionery.UNLOCK_ORDER.indexOf("truffles");
  assert.ok(index>=0);

  farm.confectionery.unlockedCount=index;
  assert.equal(discovery("chocolateFactory","truffles").met,false);

  farm.confectionery.unlockedCount=index+1;
  assert.equal(discovery("chocolateFactory","truffles").met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);

  for(const invalid of [
   {facility:"creamery",product:"unknownIngredient"},
   {facility:"chocolateFactory",product:"unknownIngredient"},
   {facility:"unknownFacility",product:"mascarpone"}
  ]){
   spec.progression.discoveries.push(invalid);
   assert.equal(discovery(invalid.facility,invalid.product).met,false);
   assert.equal(bakery.canUnlockRecipe(farm,recipe),false);
   spec.progression.discoveries.pop();
  }

  assert.ok(bakery.unlockRecipe(farm,recipe).ok);

  farm.bakery.creameryDiscoveries=[];
  farm.confectionery.unlockedCount=1;
  assert.equal(farm.bakery.licenses[recipe],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});


test("premium recipes require all prerequisite recipe licences",()=>{
 const farm=estate(),recipe="carrotCake";
 const spec=bakery.RECIPES[recipe],original=spec.progression;
 try{
  spec.progression={
   recipes:["applePie","cherryLatticePie"]
  };

  const requirement=id=>bakery.recipeRequirements(farm,recipe)
   .find(item=>item.id==="recipe:"+id);

  delete farm.bakery.licenses.applePie;
  delete farm.bakery.licenses.cherryLatticePie;

  assert.equal(requirement("applePie").met,false);
  assert.equal(requirement("cherryLatticePie").met,false);

  const balance=farm.coins;
  assert.equal(bakery.unlockRecipe(farm,recipe).ok,false);
  assert.equal(farm.coins,balance);

  assert.ok(bakery.unlockRecipe(farm,"applePie").ok);
  assert.equal(requirement("applePie").met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);

  assert.ok(bakery.unlockRecipe(farm,"cherryLatticePie").ok);
  assert.equal(requirement("cherryLatticePie").met,true);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),true);

  spec.progression.recipes.push("unknownRecipe");
  assert.equal(requirement("unknownRecipe").met,false);
  assert.equal(bakery.canUnlockRecipe(farm,recipe),false);
  spec.progression.recipes.pop();

  const beforePurchase=farm.coins;
  assert.ok(bakery.unlockRecipe(farm,recipe).ok);
  assert.equal(farm.coins,beforePurchase-spec.licensePrice);
  assert.equal(farm.bakery.licenses[recipe],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});
