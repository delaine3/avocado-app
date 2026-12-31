const test=require("node:test"),assert=require("node:assert/strict");
const dir="../public/games/sunpatch-simple/";
const R=require(dir+"core"),B=require(dir+"bakery-core"),M=require(dir+"market-core");
const {geometry}=require(dir+"restaurant-core");
const G=R.grocery,T=R.transit,O=R.operations,P=R.production,A=R.artisan;
const map=geometry(require(dir+"restaurant-starter-layout.json"));
const reload=f=>R.normalize(JSON.parse(JSON.stringify(f)));
const HOUR=R.WORKER_DAY_MS/24;
function estate(){
 const f=R.initial();Object.assign(f,{coins:4_990_000,unlocked:48,farmhouse:5});f.neighborhood.open=true;
 return f;
}
function grocery(f,id="flour",n=12){
 assert.ok(G.buy(f).ok);assert.ok(G.assign(f,0,id).ok);
 f.grocery.shelves[0].qty=n;f.grocery.stock[id]=n;P.add(f,"grocery",id,{standard:n});
}
test("dry and cold tiers independently respect prices, footprint, segregation and the wallet ceiling",()=>{
 const f=estate();grocery(f);
 const capacities=[120,360,720,1500,3000,6000,12000],prices=[1e6,1e6,1.5e6,2e6,2.75e6,3.5e6,4.5e6];
 for(const type of ["dry","chill"]){
  let position;
  for(let i=0;i<7;i++){
   f.coins=R.WALLET_LIMIT;
   assert.equal(G.storageInfo(f,type).next.price,prices[i]);
   assert.ok((i?G.upgradeStorage(f,type):G.build(f,type)).ok);
   assert.equal(f.coins,R.WALLET_LIMIT-prices[i]);
   assert.equal(G.storageInfo(f,type).capacity,capacities[i]);
   assert.equal(G.storageInfo(f,type).level,i+1);
   const fixtures=G.floor(f).items.filter(item=>item.type===type);
   assert.equal(fixtures.length,1);
   position??=[fixtures[0].row,fixtures[0].col];
   assert.deepEqual([fixtures[0].row,fixtures[0].col],position);
   assert.equal(G.build(f,type).ok,false);
  }
  assert.equal(G.upgradeStorage(f,type).ok,false);
 }
 f.grocery.backroom.flour=12180;
 assert.equal(G.storageRoom(f,"sugar"),0);
 assert.equal(G.storageRoom(f,"cream"),12000);
 assert.equal(G.storageCapacity(reload(f)),24180);
 assert.ok(G.storageCosts(f).fixed>0);
});
test("consolidation retains duplicate-fixture capacity, overflow lots, best placement and incoming reservations",()=>{
 let f=estate();grocery(f);assert.ok(G.build(f,"dry").ok);assert.ok(G.build(f,"chill").ok);
 const layout=G.floor(f).positions;
 f.grocery.layout={...layout,"dry:1":{row:10,col:0},"chill:1":{row:10,col:1}};
 f.grocery.equipment.dry=4;f.grocery.equipment.chill=2;delete f.grocery.storage;
 f.grocery.backroom.flour=710;
 P.add(f,"grocery-backroom","flour",{premium:7});
 A.put(f,"grocery-backroom","flour","signature","premium",6,10);
 f.grocery.backroomExpiry.flour=220000;
 f.grocery.backroom.cream=45;
 f.logistics.tier=1;
 f.market.stock.sugar=25;
 assert.equal(G.dispatch(f,"sugar","market").ok,false,"an overfull dry backroom cannot reserve more dry stock");
 f.market.stock.cream=18;
 const coldOrder=G.dispatch(f,"cream","market");assert.ok(coldOrder.ok,coldOrder.message);
 f=reload(f);
 assert.equal(G.storageInfo(f,"dry").capacity,480);assert.equal(G.storageInfo(f,"chill").capacity,240);
 assert.deepEqual(f.grocery.layout["dry:0"],layout["dry:0"]);
 assert.equal(f.grocery.layout["dry:1"],undefined);
 assert.equal(P.stockBalance(f,"grocery-backroom","flour").total,716);
 assert.equal(P.grades(f,"grocery-backroom","flour").premium,7);
 assert.equal(A.lots(f,"grocery-backroom","flour")[0].count,6);
 assert.equal(f.grocery.backroomExpiry.flour,220000);
 assert.equal(G.storageInfo(f,"dry").overflow,236);
 assert.equal(f.logistics.groceryOrders[0].product,"cream");
 assert.equal(P.stockBalance(f,"grocery-reserved","cream").total,coldOrder.order.qty);
 assert.equal(G.storageRoom(f,"cream"),195);
 assert.equal(G.storageCapacity(f),900);
 assert.equal(G.storageCapacity(reload(f)),900);
});
test("agency-only cards quote and book real distinct cover, then reject a stale or duplicate booking",()=>{
 const f=estate();grocery(f);f.bakery.level=3;
 const gaps=O.uncovered(f,true).filter(gap=>gap.current&&["bakery:groceryCashier","bakery:groceryStocker"].includes(gap.key));
 assert.equal(gaps.length,2);
 const ids=gaps.map(gap=>gap.key+"|"+gap.day+"|"+gap.index);
 assert.ok(gaps.every(gap=>O.agencyOnly(f,gap)?.price>0));
 const plan=O.agencyPlan(f,ids),cash=f.coins;
 assert.equal(plan.bookings.length,2);assert.ok(plan.total>0);
 assert.equal(O.bookAgencyPlan(f,ids,plan.total-1).ok,false);assert.equal(f.coins,cash);
 assert.ok(O.bookAgencyPlan(f,ids,plan.total).ok);
 assert.equal(f.coins,cash-plan.total);
 assert.equal(O.uncovered(f,true).filter(gap=>gap.current&&gaps.some(row=>row.key===gap.key)).length,0);
 assert.notEqual(O.extraStaff(f,gaps[0].key).identity,O.extraStaff(f,gaps[1].key).identity);
 assert.equal(O.bookAgencyPlan(f,ids,plan.total).ok,false);
});
test("newly qualified, available internal relief takes precedence over direct agency cover",()=>{
 const f=estate();grocery(f);f.bakery.level=3;
 const role="bakery:groceryCashier";
 assert.ok(O.reserveHire(f,0).ok);
 const replacement=O.person(f,"reserve:0"),next=()=>O.gapAt(f,role,2,0);
 assert.ok(O.agencyOnly(f,next()));
 replacement.certifications=["customers","retail","safety"];
 assert.equal(O.agencyOnly(f,next()),null);
 assert.ok(O.gapOptions(f,next(),false).some(row=>row.qualified&&!row.blockers.length));
 Object.assign(replacement,{leaveFrom:R.WORKER_DAY_MS,leaveUntil:2*R.WORKER_DAY_MS});
 assert.ok(O.agencyOnly(f,next()));
});
test("four puzzle bus departures survive a lost run and a reload, and a real route spends credit only once",()=>{
 let f=estate();const first=T.beginPuzzle(f);
 for(let i=0;i<4;i++){assert.ok(T.puzzleDispatch(f,6,first,i));assert.equal(T.puzzleDispatch(f,6,first,i),false);}
 assert.equal(f.transit.arcade.seats,24);assert.equal(f.transit.trips.length,0);
 f=reload(f);assert.equal(f.transit.arcade.seats,24);assert.equal(T.puzzleDispatch(f,6,first,0),false);
 const restarted=T.beginPuzzle(f);assert.equal(T.puzzleDispatch(f,6,first,4),false);
 assert.equal(f.transit.arcade.run,restarted);
 assert.ok(T.build(f,"depot").ok);assert.ok(T.purchase(f,"shuttle").ok);grocery(f);
 f.bakery.level=3;assert.ok(B.hireStaff(f,"transitDriver").ok);
 T.refresh(f);f.transit.queue=[];
 for(let i=0;i<6;i++)f.transit.queue.push({id:++f.transit.serial,kind:"customer",route:"shops",dest:"grocery",person:"visitor"+i,until:HOUR});
 assert.ok(T.tick(f));assert.equal(f.transit.trips[0].passengers.length,6);assert.equal(f.transit.arcade.seats,18);
 f.dayClock=f.transit.trips[0].due;T.tick(f);T.tick(f);
 assert.equal(f.transit.stats.riders,6);assert.equal(f.transit.stats.fares,0);assert.equal(f.transit.arcade.seats,18);
 assert.equal(T.riders(f,"town").length,0,"return passengers must finish their visit first");
 const homebound=f.transit.queue.find(passenger=>passenger.kind==="return");assert.ok(homebound);
 f=reload(f);f.dayClock=homebound.from;
 assert.equal(T.riders(f,"town").length,6);
 T.tick(f);assert.equal(f.transit.trips[0].route,"town");
 f.dayClock=f.transit.trips[0].due;T.tick(f);T.tick(f);
 assert.equal(f.transit.stats.returned,6);assert.equal(f.transit.stats.fares,0);assert.equal(f.transit.arcade.seats,12);
 for(let i=0;i<40;i++)T.puzzleDispatch(f,6,T.beginPuzzle(f),0);
 assert.equal(f.transit.arcade.seats,72);assert.equal(f.transit.arcade.earned,120);
});
test("open Willow Lane shops get real customers without a bus, and expire them during other activities",()=>{
 const f=estate();grocery(f);
 f.market.orders=[];f.market.nextArrivalAt=0;f.market.stock.carrot=8;
 f.bakery.level=3;f.bakery.licenses.blueberryPie=true;f.bakery.products.blueberryPie=2;
 assert.ok(R.restaurant.build(f).ok);f.bakery.pantry.milk=12;f.market.stock.corn=12;
 B.tick(f,1,f.dayClock,true,"creamery",true);
 assert.deepEqual(f.bakery.orders[0].items,{blueberryPie:1});
 const expires=f.bakery.orders[0].dueAt;
 M.tick(f,1);G.tick(f,6000,true);R.restaurant.tick(f,map,200,false);
 assert.equal(f.market.orders.length,1);assert.equal(f.grocery.queue.length,1);assert.equal(f.restaurant.parties.length,1);
 f.dayClock=HOUR*9;
 B.tick(f,expires,f.dayClock,true,"creamery",true);
 M.tick(f,24000);G.tick(f,24000,true);
 assert.ok(R.restaurant.expireWaiting(f,46000));
 assert.equal(f.bakery.orders.length,0);assert.equal(f.market.orders.length,0);assert.equal(f.grocery.queue.length,0);assert.equal(f.restaurant.parties.length,0);
 assert.equal(f.bakery.products.blueberryPie,2);assert.equal(f.market.stock.carrot,8);assert.equal(f.grocery.stock.flour,12);
 assert.ok(R.notifications.history(f).some(row=>row.department==="Grocery Store"&&row.key==="walkouts"));
});
