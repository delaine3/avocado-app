const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const market=require("../public/games/sunpatch-simple/market-core");
const identities=require("../public/games/sunpatch-simple/employee-identities");
const {operations:ops,neighborhood:lane}=rules;
const copy=value=>JSON.parse(JSON.stringify(value));
const reload=farm=>rules.normalize(copy(farm));
const person=(farm,key)=>ops.identityFor(farm,ops.person(farm,key).identity);
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:986000,farmhouse:6,harvests:432,dayClock:140000});
 farm.bakery.level=5;
 farm.bakery.dairyLevel=4;
 farm.bakery.factories.creamery.tier=3;
 farm.market.tier=2;
 farm.neighborhood.open=true;
 farm.neighborhood.services.school=2;
 return farm;
}
function uniquePeople(people){
 assert.equal(new Set(people.map(entry=>entry.id)).size,people.length);
 assert.equal(new Set(people.map(entry=>entry.name.toLowerCase())).size,people.length);
 const looks=people.map(entry=>entry.look).filter(Boolean);
 assert.equal(new Set(looks).size,looks.length);
}

test("repairs the exact Zoya Qureshi duplicate and identical old portrait slots without losing people or progress",()=>{
 const raw=estate();
 assert.ok(market.hire(raw).ok);
 assert.ok(bakery.hireStaff(raw,"creamOperator").ok);
 delete raw.operations.workforce.identities;
 const records=raw.operations.workforce.people;
 const marketId=records.market.identity,creamId=records["bakery:creamOperator"].identity;
 records.market.identity="staff-200";
 records["bakery:creamOperator"].identity="staff-232";
 records.market.name=records["bakery:creamOperator"].name="Zoya Qureshi";
 records.market.promotion=1;
 records["bakery:creamOperator"].levels={equipment:2,butter:1};
 records["bakery:creamOperator"].baseWage=231;
 const district=raw.neighborhood;
 district.membership["staff-200"]=district.membership[marketId];
 district.membership["staff-232"]=district.membership[creamId];
 delete district.membership[marketId];
 delete district.membership[creamId];
 raw.operations.workforce.life.history=[{identity:"staff-232",kind:"study",decision:"approve",day:1}];
 const farm=reload(raw);
 const rosa=person(farm,"market"),ada=person(farm,"bakery:creamOperator");
 assert.equal(rosa.name,"Zoya Qureshi");
 assert.notEqual(ada.name,rosa.name);
 assert.equal(rosa.id,"staff-200");
 assert.equal(ada.id,"staff-232");
 uniquePeople([rosa,ada]);
 const looks=[rosa,ada].map(who=>ops.employeeVisual(who.name,who.id,farm));
 assert.notEqual(looks[0].worldArt,looks[1].worldArt);
 assert.notEqual(looks[0].portraitRow,looks[1].portraitRow);
 assert.equal(farm.unlocked,48);
 assert.equal(farm.coins,raw.coins);
 assert.equal(farm.harvests,432);
 assert.equal(ops.person(farm,"market").promotion,1);
 assert.equal(ops.person(farm,"bakery:creamOperator").levels.butter,1);
 assert.equal(ops.person(farm,"bakery:creamOperator").baseWage,231);
 assert.equal(lane.householdFor(farm,ada.id).home,"bunk");
 assert.equal(lane.householdFor(farm,rosa.id).home,"commute");
 assert.deepEqual(farm.operations.workforce.life.history,raw.operations.workforce.life.history);
 assert.deepEqual(reload(farm).operations.workforce.identities,farm.operations.workforce.identities);
 assert.deepEqual(reload(farm).neighborhood.membership,farm.neighborhood.membership);
});

test("conflicting legacy IDs, placeholder names and nameless citizens repair deterministically",()=>{
 const raw=estate();
 raw.market.worker.hired=true;
 raw.bakery.staff.creamOperator.hired=true;
 const data=raw.operations.workforce;
 data.people.market={identity:"legacy:person",name:"Agency cover",baseWage:167};
 data.people["bakery:creamOperator"]={identity:"legacy:person",name:"Marisol Quispe",baseWage:199};
 data.civic.school={hired:true,paidUntil:rules.WORKER_DAY_MS};
 data.managers.market={worker:"",name:""};
 raw.neighborhood.administrator={identity:"bad identity!?",name:"Former employee"};
 data.people.market.identity="bad legacy identity?";
 data.people["bakery:creamOperator"].identity=data.people.market.identity;
 data.life.history=[{identity:"bad legacy identity?",kind:"study",decision:"defer",day:1}];
 data.life.pending["bad legacy identity?:1"]={identity:"bad legacy identity?",kind:"project",started:1,ends:6};
 const farm=reload(raw),active=[
  person(farm,"market"),person(farm,"bakery:creamOperator"),person(farm,"civic:school"),
  ops.identityFor(farm,ops.managerProfile(farm,"market").identity),
  ops.identityFor(farm,farm.neighborhood.administrator.identity)
 ];
 uniquePeople(active);
 assert.ok(active.every(who=>identities.validName(who.name)));
 assert.equal(active[1].name,"Marisol Quispe");
 assert.equal(farm.operations.workforce.life.history[0].identity,active[0].id);
 assert.equal(farm.operations.workforce.life.pending[active[0].id+":1"].kind,"project");
 assert.equal(ops.person(farm,"bakery:creamOperator").baseWage,199);
 assert.equal(lane.active(farm).flatMap(entry=>entry.members).length,4);
 assert.deepEqual(reload(farm).operations.workforce.identities,farm.operations.workforce.identities);
});

test("interviews reserve globally unique applicants across roles, and hiring moves the same person into employment",()=>{
 let farm=estate();
 const available=()=>[
  ...ops.roster(farm).flatMap(row=>ops.recruitOptions(farm,row.key,row)),
  ...Object.keys(ops.BUSINESS).flatMap(id=>ops.managerQuote(farm,id)?.external||[])
 ];
 const applicants=available();
 assert.ok(applicants.length>=50);
 uniquePeople(applicants.map(candidate=>ops.identityFor(farm,candidate.identity)));
 assert.deepEqual(applicants,available());
 farm=reload(farm);
 assert.deepEqual(applicants,available());
 const key="reserve:0",candidate=ops.recruitOptions(farm,key)[0];
 const before=ops.identityFor(farm,candidate.identity);
 assert.ok(ops.recruit(farm,key,candidate.id,"commute").ok);
 assert.deepEqual(person(farm,key),before);
 assert.deepEqual(ops.lifeProfile(farm,key).personality,before.profile.personality);
 const manager=ops.managerQuote(farm,"creamery").external[0];
 assert.ok(ops.appointManager(farm,"creamery",manager.key).ok);
 assert.equal(ops.managerProfile(farm,"creamery").identity,manager.identity);
 assert.ok(lane.hireAdministrator(farm).ok);
 assert.ok(ops.hireTemp(farm,"field:2",0).ok);
 const agency=farm.operations.workforce.extra["field:2"][0];
 uniquePeople([before,ops.identityFor(farm,manager.identity),ops.identityFor(farm,agency.identity),
  ops.identityFor(farm,farm.neighborhood.administrator.identity)]);
 assert.ok(ops.roster(farm).find(row=>row.key===key).dismiss().ok);
 const replacement=ops.recruitOptions(farm,key);
 assert.ok(replacement.every(next=>next.identity!==before.id&&next.name!==before.name));
 assert.deepEqual(ops.identityFor(reload(farm),before.id),before);
});

test("household members have saved identities and never add payroll or occupy extra homes",()=>{
 let farm=estate();
 const slots=ops.roster(farm).filter(row=>row.key.startsWith("reserve:")).slice(0,4);
 for(const row of slots)assert.ok(ops.reserveHire(farm,Number(row.key.slice(8))).ok);
 const entries=lane.active(farm);
 const family=entries.find(entry=>entry.household.adults+entry.household.children>1);
 assert.ok(family);
 const ids=family.household.dependents;
 assert.equal(ids.length,family.household.adults+family.household.children-1);
 uniquePeople([person(farm,family.row.key),...ids.map(id=>ops.identityFor(farm,id))]);
 const payroll=ops.payrollForecast(farm);
 farm=reload(farm);
 assert.equal(ops.payrollForecast(farm),payroll);
 assert.equal(lane.active(farm).length,entries.length);
 assert.deepEqual(lane.householdFor(farm,family.members[0].id).dependents,ids);
});

test("the full catalogue expands persistently without duplicate IDs, names or registered art",()=>{
 const data=require("../public/games/sunpatch-simple/identity-catalogue.json");
 const registry=identities.createRegistry(data),state=registry.initial();
 const first=registry.offer(state,"applicant:test|0");
 const people=[first];
 for(let i=1;i<registry.size;i++)people.push(registry.allocate(state,"round:"+i));
 assert.ok(people.length>=900);
 uniquePeople(people);
 assert.equal(people.filter(person=>person.look).length,4);
 assert.equal(new Set(people.map(person=>person.profile.personality)).size,6);
 const generated=registry.allocate(state,"after-catalogue");
 const offered=registry.offer(state,"applicant:test|1");
 uniquePeople([...people,generated,offered]);
 const compact=registry.snapshot(state);
 assert.ok(JSON.stringify(compact).length<JSON.stringify(state).length/2);
 const reopened=registry.restore(copy(compact));
 assert.deepEqual(reopened.people, state.people);
 assert.deepEqual(registry.offer(reopened,"applicant:test|1"),offered);
 assert.notEqual(registry.allocate(reopened,"next").id,generated.id);
 assert.deepEqual(registry.offer(registry.restore(copy(state)),"applicant:test|0"),first);
 const larger=identities.createRegistry({names:[...data.names,"Samira Benali"]});
 const restored=larger.restore(copy(state));
 assert.equal(larger.allocate(restored,"later").name,"Samira Benali");
 assert.deepEqual(restored.people[first.id],first);
 const farm=estate();
 farm.operations.workforce.identities=registry.restore(copy(state));
 const cash=farm.coins;
 assert.equal(ops.recruitOptions(farm,"market").length,2);
 assert.ok(market.hire(farm).ok);
 assert.ok(farm.coins<cash);
 assert.equal(farm.market.worker.hired,true);
});


test("regional agency fills simultaneous jobs after catalogue exhaustion and reuses staff across dates",()=>{
 const farm=estate(),registry=identities.registry;
 const state=farm.operations.workforce.identities;
 for(let i=0;i<registry.size;i++)registry.allocate(state,"historical:"+i);
 const people=Object.keys(state.people).length,day=rules.dayNumber(farm.dayClock);
 for(const key of ["field:2","field:3"])assert.ok(ops.hireTemp(farm,key,0,false,day).ok);
 assert.ok(ops.hireTemp(farm,"field:4",0,false,day+1).ok);
 const [first,second,future]=["field:2","field:3","field:4"].map(key=>farm.operations.workforce.extra[key][0]);
 assert.notEqual(first.identity,second.identity);
 assert.equal(first.identity,future.identity);
 assert.equal(Object.keys(state.people).length,people);
 assert.ok(market.hire(farm).ok);
 farm.operations.staff.market={shifts:9};
 assert.ok(ops.decideRequest(farm,"market|leave","approve","agency").ok);
 const leave=ops.person(farm,"market").agency;
 assert.notEqual(leave.identity,first.identity);
 assert.notEqual(leave.identity,second.identity);
 const restored=rules.normalize(copy(farm));
 assert.equal(ops.person(restored,"market").agency.identity,leave.identity);
 for(const [key,expected] of [["field:2",first],["field:3",second],["field:4",future]]){
  const cover=restored.operations.workforce.extra[key][0];
  assert.deepEqual([cover.identity,cover.name,cover.from,cover.until],[expected.identity,expected.name,expected.from,expected.until]);
 }
 assert.ok(ops.hireTemp(restored,"field:5",0,false,day).ok);
 assert.notEqual(restored.operations.workforce.extra["field:5"][0].identity,first.identity);
 assert.notEqual(restored.operations.workforce.extra["field:5"][0].identity,second.identity);
});
