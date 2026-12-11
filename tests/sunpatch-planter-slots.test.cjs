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
