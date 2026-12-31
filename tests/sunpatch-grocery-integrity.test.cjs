const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const G=rules.grocery,P=rules.production,L=rules.logistics;
function farm(){
 const f=rules.initial();Object.assign(f,{coins:5000000,unlocked:48,farmhouse:6,harvests:750});
 assert.ok(G.buy(f).ok);f.logistics.tier=1;return f;
}
const reload=f=>rules.normalize(JSON.parse(JSON.stringify(f)));
function carry(f,id,qty){
 f.grocery.transit[id]=(f.grocery.transit[id]||0)+qty;
 f.grocery.box={id,qty,stage:"carried",expires:0};
}
test("a player can replace an empty reservation and stock different SKUs in adjacent compartments, including after save",()=>{
 let f=farm();
 assert.ok(G.build(f,"dry").ok);
 assert.ok(G.assign(f,0,"truffles").ok);
 carry(f,"flour",3);P.add(f,"grocery-transit","flour",{premium:2});
 assert.ok(G.handleBox(f,"stock",{index:0,compartment:0}).ok);
 carry(f,"sugar",3);assert.ok(G.handleBox(f,"stock",{index:0,compartment:1}).ok);
 assert.deepEqual(G.productsOn(f,0),{flour:3,sugar:3});
 carry(f,"truffles",2);
 assert.equal(G.handleBox(f,"stock",{index:0,compartment:0}).ok,false);
 assert.ok(G.handleBox(f,"stock",{index:0,compartment:2}).ok);
 f=reload(f);assert.deepEqual(G.productsOn(f,0),{flour:3,sugar:3,truffles:2});
 assert.deepEqual(P.grades(f,"grocery","flour"),{premium:2,standard:1});
 f.grocery.queue=[{id:90,expiresAt:f.dayClock+19000,basket:{flour:1,sugar:2},quote:{flour:19,sugar:19},ready:true,scanned:2}];
 assert.ok(G.pay(f,90).ok);assert.equal(G.displayCount(f,"flour"),2);assert.equal(G.displayCount(f,"sugar"),1);
 assert.ok(G.removeEquipment(f,"shelf:0").ok);
 for(const [id,n] of Object.entries({flour:2,sugar:1,truffles:2}))assert.equal(P.stockBalance(f,"grocery-backroom",id).total,n);
});
test("forty-eight fixtures, paid expansion and layout survive save without stock truncation",()=>{
 let f=farm();
 for(let i=1;i<48;i++)assert.ok(G.build(f,"ambient").ok,"fixture "+i);
 for(let i=0;i<4;i++)assert.ok(G.buy(f,true).ok);
 assert.ok(G.build(f,"bakery").ok);
 f=reload(f);assert.equal(f.grocery.shelves.length,49);
 const plan=G.floor(f);assert.equal(new Set(plan.items.map(x=>x.row+":"+x.col)).size,plan.items.length);
});
test("manual requests coexist with staff requests and existing boxes, with manual delivery priority",()=>{
 let f=farm();assert.ok(G.build(f,"dry").ok);assert.ok(G.build(f,"chill").ok);
 f.market.stock={flour:100,sugar:100,vanillaIceCream:20};
 const auto=L.requestGrocery(f,"flour","market",6,"Clerk");
 assert.ok(auto.ok);
 const manual=L.requestGrocery(f,"sugar","market",12,"Player");
 assert.ok(manual.ok);assert.equal(L.groceryPending(f).id,manual.order.id);
 const promoted=L.requestGrocery(f,"flour","market",6,"Player");assert.equal(promoted.order.id,auto.order.id);
 const another=L.requestGrocery(f,"flour","market",6,"Player");assert.ok(another.ok);
 assert.equal(L.requestGrocery(f,"flour","market",6,"Clerk").ok,false);
 assert.ok(L.loadGrocery(f,100));assert.ok(L.deliverGrocery(f)>0);
 assert.ok(G.allBoxes(f).length);
 assert.ok(L.requestGrocery(f,"vanillaIceCream","market",6,"Player").ok);
 f=reload(f);
 assert.equal(f.logistics.groceryOrders.filter(o=>o.status!=="delivered").length,3);
 assert.equal(P.stockBalance(f,"market","flour").total+P.stockBalance(f,"grocery-reserved","flour").total+P.stockBalance(f,"grocery-transit","flour").total,100);
});
test("unordered Strawberry Victoria sponge survives aging, grocery delivery, checkout and save with reconciled movement totals",()=>{
 let f=farm();const id="strawberryVictoria";
 f.bakery.level=5;f.bakery.licenses[id]=true;
 assert.ok(G.build(f,"bakery").ok);assert.ok(G.build(f,"dry").ok);
 for(const input of bakery.recipeInputs(id))P.stock(f,input.from)[input.id]=input.qty*3;
 for(let i=0;i<3;i++)assert.ok(bakery.placeBake(f,id,i).ok);
 f.bakery.clock=Math.max(...f.bakery.jobs.map(j=>j.dueAt));
 for(const j of [...f.bakery.jobs])assert.ok(bakery.unloadBake(f,j.id).ok);
 assert.equal(f.bakery.products[id],9);
 bakery.trade.advanceTime(f,rules.WORKER_DAY_MS*10,false);bakery.trade.tick(f);
 assert.equal(f.bakery.products[id],9);
 assert.ok(L.requestGrocery(f,id,"baked",6,"Player").ok);
 assert.ok(L.loadGrocery(f,100));assert.equal(L.deliverGrocery(f),6);
 assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);
 assert.ok(G.handleBox(f,"stock",1).ok);
 f.grocery.queue=[{id:99,expiresAt:f.dayClock+19000,basket:{[id]:2},quote:{[id]:590},ready:true,scanned:1}];assert.ok(G.pay(f,99).ok);
 f=reload(f);
 assert.equal(P.stockBalance(f,"baked",id).total,3);assert.equal(P.stockBalance(f,"grocery",id).total,4);
 assert.equal(P.stockBalance(f,"market",id).total,0);
 const totals=f.bakery.trade.movementTotals;
 assert.equal(Object.entries(totals).filter(([key])=>key.startsWith(id+"|oven|baked|")).reduce((n,[,v])=>n+v,0),9);
 assert.equal(totals[id+"|grocery|grocery-retail|checkout sale"],2);
 assert.equal(3+4+2,9);
});
test("full finished storage blocks starting another batch without charging or consuming ingredients",()=>{
 const f=farm(),id="strawberryVictoria";
 f.bakery.level=5;f.bakery.licenses[id]=true;f.bakery.products[id]=100000;
 for(const input of bakery.recipeInputs(id))P.stock(f,input.from)[input.id]=input.qty;
 const before=JSON.stringify(f.bakery.pantry),coins=f.coins;
 assert.equal(bakery.placeBake(f,id,0).ok,false);
 assert.equal(JSON.stringify(f.bakery.pantry),before);assert.equal(f.coins,coins);
});


for(const [id,yieldCount] of [
 ["applePie",2],
 ["cherryLatticePie",3],
 ["appleRoseTart",3]
]){
 test(id+" survives manual baking, aging, grocery delivery and checkout",()=>{
  let f=farm();
  f.bakery.level=5;
  f.bakery.licenses[id]=true;
  assert.ok(G.build(f,"bakery").ok);
  assert.ok(G.build(f,"dry").ok);
  assert.equal(G.fits("bakery",id),true);
  assert.equal(G.fits("ambient",id),false);
  for(const input of bakery.recipeInputs(id)){
   P.stock(f,input.from)[input.id]=input.qty*3;
  }
  for(let i=0;i<3;i++)assert.ok(bakery.placeBake(f,id,i).ok);
  f.bakery.clock=Math.max(...f.bakery.jobs.map(j=>j.dueAt));
  for(const j of [...f.bakery.jobs]){
   assert.ok(bakery.unloadBake(f,j.id).ok);
  }
  const total=yieldCount*3;
  assert.equal(f.bakery.products[id],total);
  bakery.trade.advanceTime(f,rules.WORKER_DAY_MS*10,false);
  bakery.trade.tick(f);
  assert.equal(f.bakery.products[id],total);
  assert.equal(P.stockBalance(f,"market",id).total,0);
  assert.ok(G.deliveryChoices(f).some(row=>row.id===id&&row.from==="baked"&&row.count>=4));
  assert.ok(L.requestGrocery(f,id,"baked",4,"Player").ok);
  assert.equal(P.stockBalance(f,"baked",id).total,total-4);
  assert.equal(P.stockBalance(f,"grocery-reserved",id).total,4);
  assert.ok(L.loadGrocery(f,100));
  assert.equal(L.deliverGrocery(f),4);
  for(const action of ["unload","drop","pick"]){
   assert.ok(G.handleBox(f,action).ok);
  }
  assert.ok(G.handleBox(f,"stock",1).ok);
  assert.equal(P.stockBalance(f,"grocery",id).total,4);
  f.grocery.queue=[{id:99,expiresAt:f.dayClock+19000,basket:{[id]:2},quote:{[id]:P.unit(id)},ready:true,scanned:1}];
  assert.ok(G.pay(f,99).ok);
  f=reload(f);
  assert.equal(P.stockBalance(f,"baked",id).total,total-4);
  assert.equal(P.stockBalance(f,"grocery",id).total,2);
  assert.equal(P.stockBalance(f,"market",id).total,0);
  const totals=f.bakery.trade.movementTotals;
  assert.equal(Object.entries(totals).filter(([key])=>key.startsWith(id+"|oven|baked|")).reduce((n,[,v])=>n+v,0),total);
  assert.equal(totals[id+"|grocery|grocery-retail|checkout sale"],2);
 });
}

test("batched display totals match individual shelf reads across compartments and fixtures",()=>{
 const f=farm();
 for(const type of ["bakery","cold","freezer"])assert.ok(G.build(f,type).ok);
 for(const [index,product] of ["flour","carrotCake","mascarpone","vanillaIceCream"].entries()){
  carry(f,product,3);
  assert.ok(G.handleBox(f,"stock",{index,compartment:0}).ok);
 }
 carry(f,"sugar",4);
 assert.ok(G.handleBox(f,"stock",{index:0,compartment:1}).ok);
 const totals=G.displayTotals(f);
 for(const product of ["flour","sugar","carrotCake","mascarpone","vanillaIceCream","truffles","egg"]){
  assert.equal(totals.count(product),G.displayCount(f,product),product);
  assert.equal(totals.room(product),G.displayRoom(f,product),product);
 }
 assert.ok(G.build(f,"dry").ok);
 assert.ok(G.returnShelf(f,0).ok);
 assert.equal(G.displayTotals(f).count("flour"),0);
});
