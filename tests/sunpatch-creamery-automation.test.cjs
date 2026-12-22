const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const B=require("../public/games/sunpatch-simple/bakery-core");
const C=require("../public/games/sunpatch-simple/creamery-catalog");
const O=rules.operations;
function farm(skills=C.ids){
 const f=rules.initial();f.unlocked=48;f.coins=100000;
 f.bakery.level=4;f.bakery.factories.creamery.tier=3;
 f.bakery.creameryDiscoveries=[...C.ids];f.bakery.pantry.milk=30;
 Object.assign(f.bakery.staff.creamOperator,{hired:true,paidUntil:rules.WORKER_DAY_MS*3,skills:[...skills]});
 f.operations.workforce.people["bakery:creamOperator"]={...O.employeeRecord(),levels:{safety:1,equipment:1},certifications:["safety","equipment"]};
 return f;
}
test("every Creamery collection uses its own rank; manual batches, inputs and fees remain unchanged",()=>{
 const f=farm(),tier=B.FACILITIES.creamery.tiers[3];
 let advanced=0;
 for(const collection of Object.values(C.collections)){
  collection.products.forEach((product,index)=>{
   const rank=index+1,bonus=rank>=8?6:rank>=6?4:rank>=3?2:0,rate=rank>=8?.55:rank>=6?.70:rank>=3?.85:1;
   const q=B.factoryQuote(f,product.id,"creamOperator"),m=B.factoryQuote(f,product.id,"");
   assert.equal(q.count,m.count+bonus,product.id);
   assert.deepEqual(q.ingredients,m.ingredients,product.id);
   assert.deepEqual(q.crops,m.crops,product.id);
   assert.deepEqual(q.reserve,m.reserve,product.id);
   assert.equal(q.price,m.price,product.id);
   const base=B.PROCESSING[product.id].durationMs*tier.rate*B.PANTRY_TIERS[f.bakery.pantryLevel].chilled*O.efficiency(f,"creamery")*O.trainedRate(f,"bakery:creamOperator")*(1-Math.max(0,O.proficiency(f,"bakery:creamOperator",product.id)-1)*.08);
   assert.equal(q.durationMs,Math.round(base*rate),product.id);
   if(rank>=6)advanced++;
  });
 }
 assert.equal(advanced,Object.values(C.collections).length*4);
});
test("a larger employee-produced Creamery batch survives save normalization",()=>{
 const f=farm(["mascarpone"]),q=B.factoryQuote(f,"mascarpone","creamOperator");
 const result=B.startProcess(f,"mascarpone",undefined,false,"creamOperator","pantry");
 assert.ok(result.ok,result.message);
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 const job=restored.bakery.factories.creamery.jobs.find(j=>j.product==="mascarpone");
 assert.equal(job?.count,q.count);
 assert.equal(job?.dueAt,result.job.dueAt);
});
test("qualified employees favor depleted higher ranks and outstanding Bakery ingredient demand",()=>{
 const f=farm(["butter","mascarpone","cheddar"]);
 f.bakery.pantry.butter=8;f.bakery.pantry.cheddar=10;
 assert.equal(B.staffStatus(f,"creamOperator"),"working");
 assert.equal(B.operatorWork(f,"creamOperator").product,"mascarpone");
 f.bakery.pantry.mascarpone=10;delete f.bakery.pantry.cheddar;
 f.bakery.orders=[{id:1,dueAt:f.bakery.clock+60000,items:{strawberryMascarponeCake:30}}];
 assert.equal(B.operatorWork(f,"creamOperator").product,"mascarpone");
 f.bakery.staff.creamOperator.skills=["butter","cheddar"];
 assert.equal(B.operatorWork(f,"creamOperator").product,"cheddar");
});
