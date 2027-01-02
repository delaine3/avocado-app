const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
require("../public/games/sunpatch-simple/market-core");
const {operations:ops,neighborhood:lane}=rules;
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
const open=(farm,key)=>ops.regularVacancy(farm,ops.rosterRow(farm,key));

test("fresh recruitment separates a real cash shortfall from applicant availability",()=>{
 let farm=rules.initial();
 assert.deepEqual(ops.uncovered(farm).map(slot=>slot.key),["market"]);
 const candidates=ops.recruitOptions(farm,"market");
 assert.equal(new Set(candidates.map(c=>c.identity)).size,2);
 const cash=farm.coins;
 assert.ok(ops.recruit(farm,"market",0).shortfall>0);
 assert.equal(farm.coins,cash);
 farm=reload(farm);
 assert.deepEqual(ops.recruitOptions(farm,"market"),candidates);
 farm.coins=2000;
 assert.ok(ops.recruit(farm,"market",0).ok);
 assert.equal(ops.person(farm,"market").identity,candidates[0].identity);
 assert.equal(ops.uncovered(farm).length,0);
 assert.match(ops.recruit(farm,"market",0).message,/already filled/);
 assert.ok(ops.rosterRow(farm,"market").dismiss().ok);
 assert.ok(ops.recruit(farm,"market",0).ok);
 assert.notEqual(ops.person(farm,"market").identity,candidates[0].identity);
});

test("gaps and recruitment agree on equipment and available commuter posts without bunks",()=>{
 const farm=rules.initial();
 farm.coins=200000;
 farm.grocery.level=1;
 farm.grocery.equipment={counters:1};
 farm.transit.infrastructure.depot=1;
 farm.bakery.level=1;
 const gaps=ops.uncovered(farm).map(g=>g.key);
 assert.deepEqual(farm.operations.workforce.identities.offers,{});
 for(const id of ["groceryCashier2","groceryCashier3","groceryCashier4","transitDriver2","transitDriver3"]){
  const key="bakery:"+id;
  assert.ok(!gaps.includes(key)&&!open(farm,key));
  assert.equal(ops.recruitOptions(farm,key).length,0);
  assert.match(ops.recruit(farm,key,0).message,/workplace/);
 }
 for(const key of gaps)assert.equal(ops.recruitOptions(farm,key).length,2,key);
 assert.equal(bakery.canHireStaff(farm,"baker"),false);
 assert.ok(ops.recruit(farm,"bakery:baker",0,"commute").ok);
 farm.grocery.equipment.counters=2;
 assert.ok(ops.uncovered(farm).some(g=>g.key==="bakery:groceryCashier2"));
 assert.ok(ops.recruit(farm,"bakery:groceryCashier2",0).ok);
});

test("prepaid coverage survives a permanent hire and does not consume the applicant",()=>{
 let farm=rules.initial();
 Object.assign(farm,{coins:200000,unlocked:48,carrier:3,ownedCarriers:[0,3]});
 for(const key of ["field:0","hauler","market"]){
  const candidate=ops.recruitOptions(farm,key)[0];
  assert.ok(ops.hireTemp(farm,key,0,false,1).ok);
  const cover=ops.extraStaff(farm,key).identity;
  assert.ok(open(farm,key));
  assert.ok(ops.recruit(farm,key,0).ok);
  farm=reload(farm);
  assert.equal(ops.person(farm,key).identity,candidate.identity);
  assert.equal(ops.extraStaff(farm,key).identity,cover);
  assert.notEqual(cover,candidate.identity);
  assert.equal(open(farm,key),false);
 }
});

test("private housing rechecks quality and grants against the selected job",()=>{
 const farm=rules.initial(),key="field:0";
 Object.assign(farm,{coins:200000,unlocked:48,farmhouse:5});
 assert.ok(lane.buyDistrict(farm).ok);
 for(const id of ["utilities","safety"])assert.ok(lane.buildService(farm,id).ok);
 const expert=ops.recruitOptions(farm,key)[1];
 assert.ok(lane.buildHome(farm,"meadow").ok);
 const blocked=[],before=farm.coins;
 assert.deepEqual(lane.applicantHomes(farm,key,1,expert.wage,blocked),[]);
 assert.match(blocked[0].blockers.join(),/quality/);
 assert.equal(ops.recruit(farm,key,1,"meadow").ok,false);
 assert.equal(farm.coins,before);
 assert.ok(lane.buildHome(farm,"meadow").ok);
 const home=lane.applicantHomes(farm,key,1,expert.wage)[0],cash=farm.coins;
 assert.ok(ops.recruit(farm,key,1,home.id).ok);
 assert.equal(cash-farm.coins,expert.wage+expert.fee+home.offer.housingFee);
 const resident=lane.residents(reload(farm)).find(entry=>entry.row.key===key);
 assert.equal(resident.household.home,home.id);
 assert.equal(resident.row.spec.name,expert.name);
});

test("full relief pool reopens after dismissal and stale offers cannot reuse staff or dependents",()=>{
 let farm=rules.initial();
 Object.assign(farm,{coins:200000,unlocked:48,farmhouse:5});
 for(let i=0;i<ops.reliefCapacity(farm);i++)assert.ok(ops.reserveHire(farm,i).ok);
 assert.equal(ops.roster(farm).filter(row=>row.key.startsWith("reserve:")&&ops.regularVacancy(farm,row)).length,0);
 const registry=farm.operations.workforce.identities,occupied=ops.person(farm,"reserve:0").identity;
 const dependent=ops.recruitOptions(farm,"market")[1].identity;
 registry.people[dependent].kind="dependent";
 registry.offers["applicant:market|0"]=occupied;
 farm=reload(farm);
 const offers=ops.recruitOptions(farm,"market");
 assert.equal(offers.length,2);
 assert.ok(offers.every(c=>![occupied,dependent].includes(c.identity)));
 assert.ok(ops.rosterRow(farm,"reserve:0").dismiss().ok);
 assert.ok(ops.recruit(farm,"reserve:0",0).ok);
});
