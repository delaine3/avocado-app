const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const crops=["carrot","strawberry","blueberry","corn","wheat","sugarcane"];
function estate(){
 const s=rules.initial();
 s.unlocked=48;s.coins=1000000;s.harvests=10000;s.farmhouse=4;
 for(const id of crops)s.cropAccess[id]=true;
 assert.ok(rules.hirePlanter(s,0).ok);
 return s;
}
test("each extra slot costs gold once and assignments are freely interchangeable",()=>{
 const s=estate();
 assert.equal(rules.planterCapacity(s,0),3);
 assert.equal(rules.assignPlanter(s,0,crops.slice(0,4)).ok,false);
 for(const [i,price] of [500,1000,2000].entries()){
  const balance=s.coins;
  assert.equal(rules.planterSlotQuote(s,0).price,price);
  assert.ok(rules.buyPlanterSlot(s,0).ok);
  assert.equal(s.coins,balance-price);
  assert.equal(rules.planterCapacity(s,0),4+i);
  assert.ok(rules.assignPlanter(s,0,crops.slice(0,4+i)).ok);
 }
 const balance=s.coins;
 assert.equal(rules.buyPlanterSlot(s,0).ok,false);
 assert.ok(rules.assignPlanter(s,0,crops.slice().reverse()).ok);
 assert.equal(s.coins,balance);
 assert.equal(rules.planterCapacity(s,1),3);
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(rules.planterCapacity(restored,0),6);
 assert.deepEqual(rules.fieldPlan(restored,0),crops.slice().reverse());
});
test("unaffordable slots cannot spend protected seed funds",()=>{
 const s=estate();s.coins=0;
 assert.equal(rules.buyPlanterSlot(s,0).ok,false);
 assert.equal(s.coins,0);
 assert.equal(rules.planterCapacity(s,0),3);
});
test("category rotation respects purchased slots",()=>{
 const s=estate();
 s.specialties[0]="soft";
 s.cropAccess.watermelon=true;s.cropAccess.pineapple=true;
 assert.ok(rules.useCropCategory(s,0,true).ok);
 assert.equal(rules.fieldPlan(s,0).length,3);
 assert.ok(rules.buyPlanterSlot(s,0).ok);
 assert.equal(rules.fieldPlan(s,0).length,4);
});


test("a covered planter vacancy can be permanently filled without cancelling prepaid cover",()=>{
 const s=rules.initial(),ops=rules.operations,field=2,key="planter:2";
 Object.assign(s,{unlocked:18,coins:3386,dayClock:300000});
 assert.ok(ops.hireTemp(s,key,0,false,1).ok);
 const cover=s.operations.workforce.extra[key][0];
 assert.equal(rules.planterStatus(s,field),"working");
 assert.equal(s.planters[field].hired,false);
 assert.ok(rules.canHirePlanter(s,field));
 assert.ok(ops.recruitOptions(s,key).length);
 const before=s.coins;
 assert.ok(rules.hirePlanter(s,field).ok);
 assert.equal(s.coins,before-1245);
 assert.equal(s.planters[field].hired,true);
 assert.equal(s.operations.workforce.extra[key][0],cover);
 assert.notEqual(ops.person(s,key).identity,cover.identity);
 assert.equal(rules.canHirePlanter(s,field),false);
 assert.match(rules.planterHireQuote(s,field).blockers.join(),/already hired/);
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(restored.planters[field].hired,true);
 assert.equal(restored.operations.workforce.extra[key][0].identity,cover.identity);
});

test("planter hiring quotes explain locked beds and genuine shortfalls",()=>{
 const s=rules.initial();
 assert.match(rules.planterHireQuote(s,2).blockers.join(),/15 beds/);
 s.unlocked=18;s.coins=100;
 const q=rules.planterHireQuote(s,2);
 assert.equal(q.cost,1245);
 assert.equal(q.ok,false);
 assert.equal(q.shortfall,1245+q.reserve-100);
 const balance=s.coins;
 assert.equal(rules.hirePlanter(s,2).ok,false);
 assert.equal(s.coins,balance);
});
