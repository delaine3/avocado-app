const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,neighborhood:lane,WORKER_DAY_MS:DAY}=rules;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:650,coins:5000000,farmhouse:6,dayClock:120000});
 farm.market.tier=2;farm.bakery.level=5;
 for(let i=0;i<3;i++)assert.ok(ops.reserveHire(farm,i).ok);
 return farm;
}
function local(farm,key){
 const who=ops.person(farm,key);
 const h=lane.householdFor(farm,who.identity);
 Object.assign(h,{home:"bunk",adults:1,children:0,young:0,beds:1,minQuality:1,essentials:{},allowance:100});
 return h;
}
test("vacant post converts relief bookings to permanent employment and retains identity",()=>{
 let farm=estate(),from="reserve:0",to="market";
 local(farm,from);
 const employee=ops.person(farm,from),identity=employee.identity;
 employee.certifications=["customers","retail","safety"];
 assert.ok(ops.bookGap(farm,to,2,0,from).ok);
 assert.ok(ops.bookGap(farm,to,3,0,from).ok);
 assert.equal(ops.permanentReliefQuote(farm,from,to).blockers.length,0);
 assert.ok(ops.placeRelief(farm,from,to).ok);
 assert.equal(farm.market.worker.hired,true);
 assert.equal(farm.operations.workforce.reserve[0].hired,false);
 assert.equal(ops.person(farm,to).identity,identity);
 assert.deepEqual(ops.person(farm,to).certifications.sort(),["customers","retail","safety"]);
 assert.equal(ops.reliefBookings(farm,from).length,0);
 assert.equal(lane.householdFor(farm,identity).home,"bunk");
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 assert.equal(ops.person(farm,to).identity,identity);
 assert.equal(farm.market.worker.hired,true);
});
test("bulk placement previews safe capacity and rejects stale previews",()=>{
 const farm=estate();
 assert.ok(lane.buyDistrict(farm).ok);
 assert.ok(lane.buildService(farm,"utilities").ok);
 assert.ok(lane.buildHome(farm,"flats").ok);
 for(let i=0;i<3;i++)local(farm,"reserve:"+i);
 const plan=lane.bulkMovePlan(farm);
 assert.equal(plan.moves.length,2);
 assert.equal(plan.unmatched.length,1);
 assert.equal(lane.vacancies(farm,"flats"),2);
 assert.equal(lane.bulkMove(farm,"stale").ok,false);
 assert.equal(lane.vacancies(farm,"flats"),2);
 assert.ok(lane.bulkMove(farm,plan.signature).ok);
 assert.equal(lane.vacancies(farm,"flats"),0);
 assert.equal(lane.bulkMovePlan(farm).moves.length,0);
});
