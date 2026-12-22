const {dispatch:send}=require("../scripts/sunpatch-grocery-test-helpers.cjs");
const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const G=rules.grocery,p=rules.production,a=rules.artisan;
function farm(){
 const f=rules.initial();f.unlocked=48;f.coins=100000;
 assert.ok(G.buy(f).ok);
 for(const id of ["groceryClerk","groceryStocker","groceryCashier","groceryManager"]){
  f.bakery.staff[id].hired=true;f.bakery.staff[id].paidUntil=rules.WORKER_DAY_MS*3;
  assert.equal(bakery.staffStatus(f,id),"working");
 }
 return f;
}
test("employee unloading and stocking share real transit, cannot take a player's box or duplicate stock",()=>{
 const f=farm();f.market.stock.flour=9;p.add(f,"market","flour",{premium:3});a.put(f,"market","flour","signature","certified",3,8);
 assert.ok(send(rules,f,"flour","market",true).ok);
 const [box,other]=G.allBoxes(f);
 assert.ok(G.workerPickup(f,"groceryClerk",box,"unload").ok);
 assert.equal(G.freeBoxes(f,"bay").length,0);
 assert.equal(G.handleBox(f,"pick").ok,false);
 assert.equal(G.workerPickup(f,"groceryStocker",box,"stock").ok,false);
 assert.ok(G.handleBox(f,"unload").ok);assert.equal(f.grocery.box,other);
 assert.ok(G.workerFinish(f,"groceryClerk",box,"unload").ok);
 assert.ok(G.workerPickup(f,"groceryStocker",box,"stock").ok);
 assert.ok(G.workerFinish(f,"groceryStocker",box,"stock",0).ok);
 assert.equal(G.workerFinish(f,"groceryStocker",box,"stock",0).ok,false);
 assert.equal(f.grocery.box,other);assert.equal(other.stage,"unloaded");
 assert.equal(p.stockBalance(f,"grocery","flour").total,6);
 assert.equal(p.stockBalance(f,"grocery-transit","flour").total,6);
 assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",0).ok);
 assert.equal(p.stockBalance(f,"grocery","flour").total,12);assert.equal(a.total(f,"grocery","flour"),3);
 assert.equal(p.grades(f,"grocery","flour").premium,3);
});
test("storage and backroom pickup conserve quantities, grades and unfinished jobs on reload",()=>{
 const f=farm();G.build(f,"dry");f.market.stock.flour=6;p.add(f,"market","flour",{premium:4});
 assert.ok(send(rules,f,"flour").ok);const box=f.grocery.box;
 assert.ok(G.workerPickup(f,"groceryClerk",box,"unload").ok);assert.ok(G.workerFinish(f,"groceryClerk",box,"unload").ok);
 assert.ok(G.workerPickup(f,"groceryClerk",box,"store").ok);assert.ok(G.workerFinish(f,"groceryClerk",box,"store","dry").ok);
 assert.equal(p.stockBalance(f,"grocery-backroom","flour").total,6);
 const cargo=G.workerPack(f,"groceryStocker","flour",0);assert.ok(cargo);
 assert.equal(p.stockBalance(f,"grocery-backroom","flour").total,0);assert.equal(G.freeBoxes(f,"bay").length,0);
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(G.freeBoxes(restored,"bay").length,1);assert.equal(p.stockBalance(restored,"grocery-transit","flour").total,6);
 G.workerRelease(cargo,"groceryStocker");assert.equal(G.freeBoxes(f,"bay").length,1);
 assert.ok(G.workerPickup(f,"groceryStocker",cargo,"stock").ok);assert.ok(G.workerFinish(f,"groceryStocker",cargo,"stock",0).ok);
 assert.equal(p.grades(f,"grocery","flour").premium,4);assert.equal(p.stockBalance(f,"grocery-transit","flour").total,0);
});
test("cashier checks role, assigned till, scan version and sale identity; visible tick does not duplicate work",()=>{
 const f=farm();f.market.stock.flour=12;G.assign(f,0,"flour");assert.equal(G.restock(f,0,"market").ok,false);
 assert.ok(send(rules,f,"flour","market",true).ok);
 while(f.grocery.box){for(const action of ["unload","drop","pick"])assert.ok(G.handleBox(f,action).ok);assert.ok(G.handleBox(f,"stock",0).ok);}
 assert.ok(G.arrive(f));const q=f.grocery.queue[0];q.ready=true;
 assert.equal(G.workerCheckout(f,"groceryStocker",0,q.id,0).ok,false);
 assert.equal(G.staffCan(f,"groceryManager","checkout"),false);
 const before=f.coins;G.tick(f,6000,true);assert.equal(f.coins,before);
 assert.ok(G.workerCheckout(f,"groceryCashier",0,q.id,0).ok);
 assert.equal(G.workerCheckout(f,"groceryCashier",0,q.id,0).ok,false);
 const n=q.basket.flour;assert.ok(G.workerCheckout(f,"groceryCashier",0,q.id,1).ok);
 assert.equal(G.workerCheckout(f,"groceryCashier",0,q.id,1).ok,false);assert.equal(G.pay(f,q.id,true).ok,false);
 assert.equal(f.grocery.stats.units,n);assert.equal(f.grocery.shelves[0].qty,12-n);assert.equal(f.coins-before,f.grocery.stats.revenue);
});
test("a worker who goes off shift cannot commit a carried box; it remains recoverable",()=>{
 const f=farm();f.market.stock.flour=6;send(rules,f,"flour");const box=f.grocery.box;
 G.workerPickup(f,"groceryClerk",box,"unload");G.workerFinish(f,"groceryClerk",box,"unload");
 assert.ok(G.workerPickup(f,"groceryStocker",box,"stock").ok);
 f.bakery.staff.groceryStocker.paidUntil=0;
 assert.equal(G.workerFinish(f,"groceryStocker",box,"stock",0).ok,false);
 G.workerRelease(box,"groceryStocker");assert.equal(G.freeBoxes(f,"bay")[0],box);
 assert.equal(p.stockBalance(f,"grocery-transit","flour").total,6);
 assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",0).ok);
});

test("hired Grocery employees and their identity survive a save without a purchased Bakery",()=>{
 const f=rules.initial();f.unlocked=48;f.coins=100000;f.farmhouse=6;G.buy(f);
 assert.equal(f.bakery.level,0);
 for(const id of ["groceryCashier","groceryStocker","groceryClerk","groceryManager"])assert.ok(bakery.hireStaff(f,id).ok);
 const money=f.coins,record=rules.operations.person(f,"bakery:groceryCashier");
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(restored.bakery.level,0);assert.equal(restored.coins,money);
 for(const id of ["groceryCashier","groceryStocker","groceryClerk","groceryManager"])assert.equal(bakery.staffStatus(restored,id),"working");
 assert.equal(rules.operations.person(restored,"bakery:groceryCashier").identity,record.identity);
});

