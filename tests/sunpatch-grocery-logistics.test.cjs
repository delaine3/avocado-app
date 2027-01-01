const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const G=rules.grocery,L=rules.logistics,P=rules.production,A=rules.artisan,O=rules.operations;
const count=(f,id)=>["market","pantry","grocery-reserved","grocery-freight","grocery-transit","grocery-backroom","grocery"].reduce((n,loc)=>n+P.stockBalance(f,loc,id).total,0);
function farm(){
 const f=rules.initial();f.unlocked=48;f.coins=100000;assert.ok(G.buy(f).ok);
 f.logistics.tier=1;assert.ok(O.hireDriver(f,"local",8).ok);return f;
}
function advance(f){
 const d=f.operations.driver;if(d.phase)f.dayClock=Math.max(f.dayClock,d.arrival);
 return O.tickDriver(f,()=>0);
}
function restore(f){return rules.normalize(JSON.parse(JSON.stringify(f)));}
test("reserved goods travel on the existing tractor, survive every phase and cannot be allocated twice",()=>{
 let f=farm(),id="strawberryJam";
 f.bakery.pantry[id]=6;P.add(f,"pantry",id,{premium:4});
 A.put(f,"pantry",id,"signature","certified",3,12);
 assert.equal(count(f,id),9);
 assert.ok(L.requestGrocery(f,id,"pantry",9,"Clerk Ada").ok);
 assert.equal(P.stockBalance(f,"grocery-reserved",id).total,9);
 assert.equal(L.requestGrocery(f,id,"pantry",1,"Another clerk").ok,false);
 assert.equal(G.receive(f,id,1,"pantry").ok,false);
 assert.equal(G.restock(f,0,"pantry").ok,false);
 f=restore(f);assert.equal(f.logistics.groceryOrders[0].requester,"Clerk Ada");
 assert.equal(count(f,id),9);assert.ok(advance(f));assert.equal(f.operations.driver.phase,"loading");
 assert.ok(advance(f));assert.equal(f.operations.driver.phase,"hauling");
 assert.equal(P.stockBalance(f,"grocery-freight",id).total,9);assert.equal(count(f,id),9);
 f=restore(f);assert.equal(f.operations.driver.groceryRoute,true);assert.equal(count(f,id),9);
 assert.ok(advance(f));assert.equal(f.logistics.groceryOrders[0].status,"delivered");
 assert.equal(P.stockBalance(f,"grocery-transit",id).total,9);assert.equal(count(f,id),9);
 assert.equal(L.deliverGrocery(f),0);assert.equal(L.loadGrocery(f,18),false);
 while(f.grocery.box){
  for(const action of ["unload","drop","pick"])assert.ok(G.handleBox(f,action).ok);
  assert.ok(G.handleBox(f,"stock",0).ok);
 }
 assert.equal(count(f,id),9);
 assert.equal(A.lots(f,"grocery",id)[0].bonus,12);
 assert.equal(P.grades(f,"grocery",id).premium,4);
 f=restore(f);assert.equal(count(f,id),9);assert.equal(A.total(f,"grocery",id),3);
});
test("offscreen staff request and move actual boxes only after tractor delivery",()=>{
 const f=farm(),id="flour";f.coins=2000000;assert.ok(G.build(f,"dry").ok);
 assert.ok(G.assign(f,0,id).ok);f.market.stock[id]=12;
 for(const worker of ["groceryClerk","groceryStocker"]){
  f.bakery.staff[worker].hired=true;f.bakery.staff[worker].paidUntil=rules.WORKER_DAY_MS*3;
 }
 L.tick(f);assert.equal(f.logistics.groceryOrders[0]?.status,"reserved");
 assert.notEqual(f.logistics.groceryOrders[0].requester,"");
 G.tick(f,6000,false);assert.equal(f.grocery.shelves[0].qty,0);
 assert.equal(P.stockBalance(f,"grocery-transit",id).total,0);
 for(let i=0;i<4;i++)advance(f);
 assert.equal(P.stockBalance(f,"grocery-transit",id).total,12);
 for(let i=0;i<4;i++)G.tick(f,6000,false);
 assert.equal(count(f,id),12);
 assert.equal(f.grocery.shelves[0].qty,12);
 assert.equal(P.stockBalance(f,"grocery-transit",id).total,0);
});
test("a missing dispatch office or unavailable stock never creates freight",()=>{
 const f=rules.initial();f.unlocked=24;f.coins=50000;G.buy(f);f.market.stock.flour=5;
 assert.equal(L.requestGrocery(f,"flour","market",5).ok,false);
 f.logistics.tier=1;
 assert.equal(L.requestGrocery(f,"butter","market",5).ok,false);
 assert.equal(P.stockBalance(f,"market","flour").total,5);
 assert.equal(Object.keys(f.logistics.groceryReserved).length,0);
});
test("all confectionery collections can be assigned and sold through the tractor and staff",()=>{
 const C=require("../public/games/sunpatch-simple/confectionery-core");
 for(const id of ["chocolate",...C.PRODUCT_IDS]){
  let f=farm();
  const cold=id==="ivoryAtelier_stage3",shelf=cold?1:0;
  assert.equal(G.fits("ambient",id),!cold,id);
  assert.equal(G.fits("cold",id),cold,id);
  if(cold)assert.ok(G.build(f,"cold").ok);
  assert.ok(G.assign(f,shelf,id).ok,id);
  for(const worker of ["groceryClerk","groceryStocker","groceryCashier"]){
   Object.assign(f.bakery.staff[worker],{hired:true,paidUntil:rules.WORKER_DAY_MS*3});
  }
  f.production.reserve[id]=8;P.add(f,"reserve",id,{premium:3});P.markOverflow(f,id,8);
  A.put(f,"reserve",id,"signature","certified",4,12);P.markOverflow(f,id,4);
  f.logistics.auto=false;
  assert.ok(L.tick(f));
  assert.equal(L.groceryPending(f)?.product,id);
  assert.equal(L.groceryPending(f)?.source,"reserve");
  assert.equal(P.stockBalance(f,"reserve",id).total,0);
  assert.equal(f.production.confectioneryOverflow[id],undefined);
  assert.equal(G.tick(f,6000,true),true);
  assert.equal(f.grocery.shelves[shelf].qty,0);
  for(let i=0;i<4;i++)advance(f);
  assert.equal(P.stockBalance(f,"grocery-transit",id).total,12);
  f=restore(f);
  for(let i=0;i<2;i++)G.tick(f,6000,false);
  assert.equal(f.grocery.shelves[shelf].qty,12);
  assert.deepEqual(P.grades(f,"grocery",id),{premium:3,standard:5});
  assert.equal(A.lots(f,"grocery",id)[0].grade,"certified");
  const shopper=f.grocery.queue.find(q=>q.basket[id]);
  assert.ok(shopper,id);
  const gold=f.coins,sold=shopper.basket[id];
  f.dayClock=shopper.readyAt;
  G.tick(f,1,true);
  assert.ok(G.workerCheckout(f,"groceryCashier",0,shopper.id,0).ok);
  assert.ok(G.workerCheckout(f,"groceryCashier",0,shopper.id,1).ok);
  assert.equal(count(f,id),12-sold);
  assert.equal(f.coins-gold,f.grocery.stats.revenue);
  assert.equal(f.grocery.stats.sold[id],sold);
 }
});
test("Bakery orders protect confectionery pantry stock and reserve top-ups",()=>{
 const f=farm(),B=globalThis.SunpatchBakery,id="strawberryJam",recipe="strawberryJamSwirlBuns";
 const spec=B.RECIPES[recipe];
 f.bakery.licenses[recipe]=true;
 f.bakery.orders=[{id:1,dueAt:60000,items:{[recipe]:spec.yield*4}}];
 const needed=spec.ingredients[id]*4;
 f.bakery.pantry[id]=needed-1;
 f.production.reserve[id]=7;
 assert.equal(B.confectioneryProtectedStock(f,id),needed);
 assert.ok(B.confectioneryPantryTarget(f,id)>=needed);
 if(B.menuRecipes(f).includes(recipe)){
  assert.equal(B.confectioneryPantryTarget(f,id),needed+spec.ingredients[id]*6);
 }
 assert.equal(G.available(f,id,"pantry"),0);
 assert.equal(G.available(f,id,"reserve"),6);
 assert.equal(G.legacySell(f,id,12,"pantry").ok,false);
 assert.ok(G.dispatch(f,id,"reserve").ok);
 assert.equal(f.production.reserve[id],1);
 assert.equal(f.bakery.pantry[id],needed-1);
});

test("oversized saved reservations split into real loads, lost routes rebook without duplicating freight",()=>{
 let f=farm();const id="orangeSweets_candied-peel";
 f.bakery.level=3;f.bakery.pantry[id]=10;A.put(f,"pantry",id,"signature","premium",2,7);
 assert.ok(G.assign(f,0,id).ok);
 assert.ok(L.requestGrocery(f,id,"pantry",12).ok);
 assert.ok(L.loadGrocery(f,7));
 assert.equal(L.groceryPending(f).qty,5);
 assert.equal(P.stockBalance(f,"grocery-freight",id).total,7);
 f=restore(f);
 assert.equal(P.stockBalance(f,"grocery-reserved",id).total,12);
 assert.equal(G.allBoxes(f).length,0);
 for(let i=0;i<8;i++)advance(f);
 assert.equal(P.stockBalance(f,"grocery-transit",id).total,12);
 assert.equal(A.total(f,"grocery-transit",id),2);
 assert.equal(count(f,id),12);
});
test("an unbacked saved route cannot create freight or block the next delivery",()=>{
 let f=farm();
 Object.assign(f.operations.driver,{groceryRoute:true,phase:"hauling",field:0,arrival:1e11});
 f.logistics.groceryOrders=[{id:1,product:"flour",qty:8,status:"in-transit",source:"market"}];
 f=restore(f);
 assert.ok(advance(f));assert.equal(f.operations.driver.phase,"");
 assert.equal(G.allBoxes(f).length,0);
 assert.equal(count(f,"flour"),0);
});
test("short service balances leave reservations intact until the contractor is extended",()=>{
 let f=farm();
 f.market.stock.flour=6;
 assert.ok(L.requestGrocery(f,"flour","market",6).ok);
 f.operations.driver.used=8*rules.WORKER_DAY_MS/24-100;
 f=restore(f);
 assert.ok(O.driverUsage(f).needsExtension);
 assert.equal(advance(f),false);
 assert.equal(P.stockBalance(f,"grocery-reserved","flour").total,6);
 assert.ok(O.hireDriver(f,"local",2).ok);
 for(let i=0;i<3;i++)advance(f);
 assert.equal(G.boxCount(f),6);
 assert.equal(count(f,"flour"),6);
});
test("retired starters return from stock ledgers exactly once without counting orders, boxes or shelf slots",()=>{
 for(const [old,crop] of Object.entries({"orangeSweets_orange-slice":"orange","appleSweets_apple-slice":"apple",
  "cherrySweets_fresh-cherry":"cherry","grapeSweets_grape-bunch":"grape","peachSweets_peach-slice":"peach"})){
  const f=farm();f.bakery.level=3;f.market.stock[crop]=4;
  const locations=["market","pantry","reserve","holding","logistics-warehouse","grocery","grocery-backroom","grocery-transit","grocery-reserved","grocery-freight"];
  for(const loc of locations){
   P.stock(f,loc)[old]=2;P.add(f,loc,old,{premium:1});
  }
  A.put(f,"grocery-freight",old,"signature","certified",1,9);
  f.grocery.shelves[0]={type:"ambient",id:old,qty:2};
  f.grocery.box={id:old,qty:2,stage:"truck"};
  f.grocery.queue=[{id:1,basket:{[old]:1}}];
  f.logistics.groceryOrders=["in-transit","reserved"].map((status,i)=>({id:i+1,product:old,qty:2,source:"pantry",status}));
  Object.assign(f.operations.driver,{groceryRoute:true,phase:"hauling",field:0,arrival:1000});
  f.market.orders[0].items={[old]:2,[crop]:1};
  const restored=restore(f);
  for(const saved of [restored,restore(restored)]){
   assert.equal(locations.reduce((n,loc)=>n+P.stockBalance(saved,loc,crop).total,0),25);
   assert.equal(locations.reduce((n,loc)=>n+(P.grades(saved,loc,crop).premium||0),0),10);
   assert.equal(A.lots(saved,"market",crop)[0].bonus,9);
   assert.deepEqual(saved.market.orders[0].items,{[crop]:3});
   assert.equal(saved.grocery.queue.length+G.allBoxes(saved).length+saved.logistics.groceryOrders.length,0);
   assert.equal(saved.grocery.shelves[0].qty,0);
   assert.equal(saved.operations.driver.phase,"returning");
  }
  assert.ok(advance(restored));assert.equal(restored.operations.driver.phase,"");
 }
});
