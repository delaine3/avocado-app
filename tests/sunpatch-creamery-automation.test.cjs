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
   const rank=index+1,bonus=rank>=8?20:rank>=6?12:rank>=3?6:0,rate=rank>=8?.35:rank>=6?.50:rank>=3?.70:1;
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

test("all five collections actually deliver their rank-eight employee batches into the Bakery pantry",()=>{
 for(const collection of Object.values(C.collections)){
  const id=collection.products[7].id,f=farm([id]);
  Object.assign(f.bakery.pantry,{milk:100,sugar:20,chocolate:20,flour:20,eggs:20});
  const quote=B.factoryQuote(f,id,"creamOperator");
  const work=B.operatorWork(f,"creamOperator");
  assert.equal(work.ready,true,collection.name+": "+work.reason);
  assert.equal(work.destination,"pantry",id);
  const first=B.tick(f,1);
  const job=f.bakery.factories.creamery.jobs.find(j=>j.product===id);
  assert.ok(job,collection.name+": "+JSON.stringify(first.events));
  assert.equal(job.count,quote.count,id);
  assert.equal(job.destination,"pantry",id);
  const result=B.tick(f,job.dueAt-f.bakery.clock);
  assert.ok(result.events.some(e=>e.type==="processed"&&e.product===id),id);
  assert.equal(f.bakery.pantry[id],quote.count,id);
  assert.equal(f.market.stock[id]||0,0,id);
 }
});
test("depleted qualified advanced products receive repeated batches through the real staff tick",()=>{
 const f=farm(["butter","mascarpone","cheddar"]);
 f.bakery.pantry.milk=100;
 f.bakery.pantry.butter=30;
 const started=new Set(),collected=new Set();
 for(let i=0;i<20&&collected.size<2;i++){
  const events=B.tick(f,5000).events;
  for(const e of events){
   if(e.type==="process-start")started.add(e.product);
   if(e.type==="processed")collected.add(e.product);
  }
 }
 for(const id of ["mascarpone","cheddar"]){
  assert.ok(started.has(id),id+" never queued");
  assert.ok(collected.has(id),id+" never collected");
  assert.ok(f.bakery.pantry[id]>0,id+" never reached pantry");
 }
 assert.equal(started.has("butter"),false);
});
test("grocery freight cannot drain the advanced Bakery ingredient buffer",()=>{
 const f=farm(["mascarpone"]);
 assert.ok(rules.grocery.buy(f).ok);
 f.grocery.routing.mascarpone=100;
 f.grocery.reserves.mascarpone=0;
 f.bakery.orders=[{id:1,dueAt:60000,items:{strawberryMascarponeCake:30}}];
 const floor=B.creameryPantryTarget(f,"mascarpone");
 assert.ok(floor>=30);
 f.bakery.pantry.mascarpone=floor;
 assert.equal(rules.grocery.available(f,"mascarpone","pantry"),0);
 f.bakery.pantry.mascarpone+=5;
 assert.equal(rules.grocery.available(f,"mascarpone","pantry"),5);
});
test("a ready employee batch remains intact when the player visits the Creamery before collecting",()=>{
 const f=farm(["mascarpone"]);
 const result=B.startProcess(f,"mascarpone",undefined,false,"creamOperator","pantry");
 assert.ok(result.ok,result.message);
 f.bakery.clock=result.job.dueAt;
 result.job.manual=true;result.job.ready=true;
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 const job=restored.bakery.factories.creamery.jobs.find(j=>j.id===result.job.id);
 assert.equal(job?.count,result.job.count);
 assert.equal(job?.ready,true);
});

test("licensed Bakery recipes establish advance Creamery ingredient reserves",()=>{
 const f=farm(["butter","mascarpone","cheddar"]);
 f.bakery.pantryLevel=B.PANTRY_TIERS.length-1;
 f.bakery.licenses.strawberryMascarponeCake=true;
 f.bakery.licenses.mascarponeBerryTart=true;
 f.bakery.orders=[];
 const max=Math.max(...Object.entries(B.RECIPES)
  .filter(([id])=>f.bakery.licenses[id])
  .map(([,spec])=>spec.ingredients.mascarpone||0));
 assert.ok(max>0);
 assert.ok(B.creameryPantryTarget(f,"mascarpone")>=max*6);
 f.bakery.pantry.mascarpone=0;
 f.bakery.pantry.cheddar=0;
 assert.equal(B.operatorWork(f,"creamOperator").product,"mascarpone");
});

test("advanced automated Creamery production preserves manual batch economics",()=>{
 const f=farm(["mascarpone"]);
 const manual=B.factoryQuote(f,"mascarpone","");
 const automated=B.factoryQuote(f,"mascarpone","creamOperator");
 assert.equal(automated.count,manual.count+20);
 assert.equal(automated.price,manual.price);
 assert.deepEqual(automated.ingredients,manual.ingredients);
 assert.ok(automated.durationMs<manual.durationMs);
});