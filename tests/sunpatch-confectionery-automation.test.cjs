const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const B=require("../public/games/sunpatch-simple/bakery-core");
const C=require("../public/games/sunpatch-simple/confectionery-core");
const P=rules.production,role="chocolateOperator",site="chocolateFactory";
function farm(skills=["chocolate",...C.IDS]){
 const f=rules.initial();
 f.unlocked=48;f.coins=200000;f.bakery.level=4;f.bakery.factories[site].tier=3;
 f.confectionery.unlockedCount=C.UNLOCK_ORDER.length;
 Object.assign(f.bakery.staff[role],{hired:true,paidUntil:rules.WORKER_DAY_MS*3,skills});
 Object.assign(f.market.stock,{cacao:150,strawberry:80,blueberry:80,kiwi:80,orange:80,apple:80,cherry:80,grape:80,peach:80});
 Object.assign(f.bakery.pantry,{sugar:150,milk:90,eggs:90,butter:90,cream:90,chocolate:35});
 return f;
}
test("the real worker and queue replenish both collections without starting adequately stocked dark chocolate",()=>{
 const f=farm(),started=new Map(),finished=new Set();
 assert.equal(B.staffStatus(f,role),"working");
 for(let i=0;i<75&&finished.size<C.IDS.length;i++){
  for(const event of B.tick(f,5000).events){
   if(event.type==="process-start")started.set(event.product,(started.get(event.product)||0)+1);
   if(event.type==="processed")finished.add(event.product);
  }
 }
 for(const id of C.IDS)assert.ok(finished.has(id),id);
 assert.ok(started.get("truffles")>=2);
 assert.equal(started.get("chocolate"),undefined);
});
test("an ingredient shortage permits foundational production without bypassing skills or recipe discovery",()=>{
 const f=farm(["chocolate","truffles"]);
 delete f.bakery.pantry.chocolate;
 const work=B.operatorWork(f,role);
 assert.equal(work.ready,true);
 assert.equal(work.product,"chocolate");
 B.tick(f,1);
 const job=f.bakery.factories[site].jobs[0];
 const cycle=B.tick(f,job.dueAt-f.bakery.clock);
 assert.ok(cycle.events.some(event=>event.type==="process-start"&&event.product==="truffles")||B.operatorWork(f,role).product==="truffles");
 f.confectionery.unlockedCount=1;
 assert.notEqual(B.operatorWork(f,role).ready&&B.operatorWork(f,role).product,"truffles");
 f.confectionery.unlockedCount=C.UNLOCK_ORDER.length;
 f.bakery.staff[role].skills=["chocolate"];
 assert.notEqual(B.operatorWork(f,role).ready&&B.operatorWork(f,role).product,"truffles");
});
test("retail shelf demand drives repeat batches while manual terms and saved output remain intact",()=>{
 let f=farm(["truffles"]);
 assert.ok(rules.grocery.buy(f).ok);
 assert.ok(rules.grocery.assign(f,0,"truffles").ok);
 const manual=B.factoryQuote(f,"truffles",""),automatic=B.factoryQuote(f,"truffles",role);
 assert.ok(automatic.count>=manual.count*2);
 assert.ok(automatic.durationMs<=manual.durationMs*.55);
 for(const field of ["ingredients","crops","reserve","price"])assert.deepEqual(automatic[field],manual[field]);
 f.bakery.pantry.truffles=30;
 assert.equal(B.operatorWork(f,role).ready,true);
 f.grocery.shelves[0].id="";
 assert.equal(B.operatorWork(f,role).reason,"Production stock target met");
 assert.ok(rules.grocery.assign(f,0,"truffles").ok);
 // Depleting the local stock restores demand while the empty retail shelf keeps its target.
 delete f.bakery.pantry.truffles;
 const first=B.tick(f,1);
 assert.ok(first.events.some(event=>event.type==="process-start"&&event.product==="truffles"));
 const original=f.bakery.factories[site].jobs[0];
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 const saved=f.bakery.factories[site].jobs[0];
 assert.equal(saved.count,automatic.count);
 assert.equal(saved.dueAt,original.dueAt);
 const cycle=B.tick(f,saved.dueAt-f.bakery.clock);
 assert.equal(P.stockBalance(f,"pantry","truffles").total,automatic.count);
 assert.ok(cycle.events.some(event=>event.type==="process-start"&&event.product==="truffles")||B.operatorWork(f,role).ready);
});
test("a trained operator can replenish each orchard product independently",()=>{
 for(const family of C.COLLECTIONS[2].ids)for(const id of C.FAMILIES[family].products){
  const f=farm([id]);
  assert.equal(B.operatorWork(f,role).product,id);
  B.tick(f,1);
  const job=f.bakery.factories[site].jobs[0];
  assert.equal(job.product,id);
  B.tick(f,job.dueAt-f.bakery.clock);
  assert.equal(P.stockBalance(f,"pantry",id).total,job.count);
  assert.equal(P.stockBalance(f,"market",id).total,0);
 }
});
