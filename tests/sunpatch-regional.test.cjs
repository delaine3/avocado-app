const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const B=require("../public/games/sunpatch-simple/bakery-core");
require("../public/games/sunpatch-simple/market-core");
const R=rules.regional,P=rules.production,O=rules.operations,A=rules.artisan,L=rules.logistics;
const newDay=(f,n)=>{f.dayClock=(n-1)*rules.WORKER_DAY_MS;};
const restore=f=>rules.normalize(JSON.parse(JSON.stringify(f)));
function estate(){
 const f=rules.initial();
 Object.assign(f,{unlocked:48,farmhouse:6,coins:3000000});
 f.bakery.level=4;f.bakery.pantryLevel=2;f.bakery.dairyLevel=2;f.bakery.coopLevel=2;
 f.bakery.factories.mill.tier=2;f.bakery.factories.chocolateFactory.tier=2;
 f.bakery.licenses.carrotCake=true;f.juicery.tier=2;f.market.tier=2;f.logistics.tier=2;
 f.neighborhood.open=true;f.confectionery.unlockedCount=20;
 for(const id of Object.keys(rules.CROPS))f.cropAccess[id]=true;
 f.market.orders=[];f.bakery.orders=[];
 return f;
}
function stock(f,from,id,count,grade="standard"){
 const store=P.stock(f,from);store[id]=(store[id]||0)+count;P.add(f,from,id,{[grade]:count});
 if(from==="baked")B.trade.register(f,id,count,grade);
}
function accept(f,key=0){
 assert.ok(R.activate(f).ok);
 const offer=R.offers(f).find(row=>row.key===key);
 assert.ok(offer);assert.ok(R.accept(f,key).ok);
 return offer;
}
function hire(f){
 assert.ok(O.hireDriver(f,"commercial",24).ok);
 Object.assign(f.bakery.staff.logisticsCoordinator,{hired:true,paidUntil:rules.WORKER_DAY_MS*20});
 assert.ok(L.onDuty(f).includes("logisticsCoordinator"));
}
function tick(f,phase){
 const d=f.operations.driver;
 if(d.phase)f.dayClock=Math.max(f.dayClock,d.arrival);
 assert.ok(O.tickDriver(f,()=>{throw Error("Regional freight used a field pickup");}));
 if(phase!==undefined)assert.equal(d.phase,phase);
}
test("late-game eligibility and repeat offers rotate the buyer and product categories",()=>{
 const f=estate();f.logistics.tier=1;
 assert.equal(R.activate(f).ok,false);assert.deepEqual(R.offers(f),[]);
 f.logistics.tier=2;
 const first=accept(f);
 assert.equal(R.accept(f,1).ok,false);
 assert.ok(Object.keys(first.items).some(id=>Object.hasOwn(B.RECIPES,id)));
 assert.ok(Object.keys(first.items).some(id=>Object.hasOwn(rules.CROPS,id)));
 const bakeryConfections=R.catalogue(f).confectionery;
 assert.ok(bakeryConfections.length>0);
 assert.ok(R.cancel(f).ok);assert.deepEqual(R.offers(f),[]);
 newDay(f,5);f.regional.reputation=16;
 assert.notDeepEqual(R.offers(f).map(row=>row.key),[0,1,2]);
 assert.ok(R.offers(f).some(row=>Object.keys(row.grades).length));
 newDay(f,9);assert.ok(R.offers(f).some(row=>row.key===4));
});
test("Dispatch loads a real mixed order, preserves an in-flight save and pays the community once",()=>{
 let f=estate();const offer=accept(f),cash=f.coins;
 const recipe=Object.keys(offer.items).find(id=>Object.hasOwn(B.RECIPES,id)),crop=Object.keys(offer.items).find(id=>Object.hasOwn(rules.CROPS,id));
 for(const [id,qty] of Object.entries(offer.items))stock(f,Object.hasOwn(B.RECIPES,id)?"baked":"reserve",id,qty+36,"premium");
 A.put(f,"baked",recipe,"signature","premium",4,11);
 // Existing customers still have these additional units available.
 f.market.orders=[{...require("../public/games/sunpatch-simple/market-core").initial().orders[0],items:{[crop]:12}}];
 const start=Object.fromEntries(Object.keys(offer.items).map(id=>[id,P.stockBalance(f,Object.hasOwn(B.RECIPES,id)?"baked":"reserve",id).total]));
 hire(f);const afterBooking=f.coins;assert.ok(cash>afterBooking);
 tick(f,"loading");assert.deepEqual(R.cargo(f),{});assert.equal(f.regional.fund,0);
 tick(f,"hauling");assert.ok(f.operations.driver.regionalRoute);assert.ok(Object.keys(R.cargo(f)).length);
 const loaded=R.cargo(f),beforeDelivery=f.regional.fund;
 for(const [id,qty] of Object.entries(loaded))
  assert.equal(P.stockBalance(f,Object.hasOwn(B.RECIPES,id)?"baked":"reserve",id).total+qty,start[id]);
 assert.equal(R.cancel(f).ok,false);
 f=restore(f);assert.deepEqual(R.cargo(f),loaded);assert.equal(f.regional.fund,beforeDelivery);
 tick(f,"returning");assert.ok(f.regional.fund>0);assert.deepEqual(R.cargo(f),{});
 const paid=f.regional.fund;assert.equal(R.deliver(f),0);assert.equal(f.regional.fund,paid);
 tick(f,"");
 for(let i=0;i<15&&f.regional.active;i++){tick(f,"loading");tick(f,"hauling");tick(f,"returning");tick(f,"");}
 assert.equal(f.regional.active,null);assert.equal(f.regional.fulfilled,1);assert.ok(f.regional.reputation>=4);
 assert.equal(f.coins,afterBooking);assert.ok(f.regional.fund>=paid);
 assert.ok(P.stockBalance(f,"reserve",crop).total>=12);
 assert.equal(restore(f).regional.fulfilled,1);
});
test("Grocery freight, accepted local orders, ingredient stock and manual reserves are protected",()=>{
 const f=estate(),offer=accept(f),crop=Object.keys(offer.items).find(id=>Object.hasOwn(rules.CROPS,id));
 const recipe=Object.keys(offer.items).find(id=>Object.hasOwn(B.RECIPES,id));
 stock(f,"market",crop,50,"premium");stock(f,"reserve",crop,40,"premium");
 stock(f,"baked",recipe,12,"premium");
 f.bakery.trade.advance={accepted:true,items:{[recipe]:12},minimum:"premium",reserve:true,due:400000};
 f.production.commercial.order={accepted:true,due:3,items:{[crop]:46},grade:"premium"};
 assert.ok(R.reserve(f,crop,30).ok);
 assert.ok(rules.grocery.buy(f).ok);stock(f,"pantry","flour",32);
 assert.ok(L.requestGrocery(f,"flour","pantry",12,"Player").ok);
 assert.equal(R.donate(f,crop,40).ok,false,"A confirmed regional order protects remaining eligible supplies from donation");
 hire(f);tick(f,"loading");assert.ok(f.operations.driver.groceryRoute);tick(f,"hauling");tick(f,"returning");tick(f,"");
 assert.equal(P.stockBalance(f,"grocery-transit","flour").total,12);
 tick(f,"loading");assert.ok(f.operations.driver.regionalRoute);tick(f,"hauling");
 assert.ok(P.stockBalance(f,"market",crop).total>=46);
 assert.equal(P.stockBalance(f,"baked",recipe).total,12);
 assert.equal(P.stockBalance(f,"pantry","flour").total,20);
 assert.ok(P.stockBalance(f,"reserve",crop).total+P.stockBalance(f,"market",crop).total-46>=30);
});
test("an expired commitment releases unsent stock and interrupted freight restores grade and handmade lot",()=>{
 let f=estate();const offer=accept(f),recipe=Object.keys(offer.items).find(id=>Object.hasOwn(B.RECIPES,id));
 stock(f,"baked",recipe,5,"premium");A.put(f,"baked",recipe,"signature","certified",2,17);
 hire(f);tick(f,"loading");tick(f,"hauling");
 assert.equal(R.cargo(f)[recipe],7);
 delete f.operations.driver.regionalRoute;
 f=restore(f);
 assert.equal(P.stockBalance(f,"baked",recipe).total,7);
 assert.equal(A.lots(f,"baked",recipe)[0].bonus,17);
 assert.equal(P.grades(f,"baked",recipe).premium,5);
 assert.equal(R.deliver(f),0);
 newDay(f,offer.due);assert.equal(R.review(f),true);assert.equal(R.review(f),false);
 assert.equal(f.regional.missed,1);assert.equal(f.regional.fund,0);
 assert.equal(R.donate(f,recipe,7).ok,true);
});
test("reserves, actual commitments and orders drive production, ingredient targets and Juicery choices",()=>{
 const f=estate(),offer=accept(f),juice=R.catalogue(f).juice[0];
 const recipe=Object.keys(offer.items).find(id=>Object.hasOwn(B.RECIPES,id));
 assert.ok(juice);
 assert.equal(R.needed(f,recipe),offer.items[recipe]);
 assert.ok(R.pantryTarget(f,"flour")>8);
 R.queued(f,recipe,offer.items[recipe]);assert.equal(R.needed(f,recipe),0);
 const choices=rules.juicery.automaticChoices(f);
 assert.deepEqual(choices,[]);
 assert.ok(R.reserve(f,juice,32).ok);
 f.juicery.assignment=juice;f.juicery.enabled=[juice];f.juicery.strategy="specific";
 assert.deepEqual(rules.juicery.automaticChoices(f),[juice]);
 stock(f,"juice-finished",juice,32);
 f.dayClock+=6501;
 assert.deepEqual(rules.juicery.automaticChoices(f),[]);
 assert.ok(R.toggle(f).ok);assert.deepEqual(rules.juicery.automaticChoices(f),[juice]);
 assert.equal(restore(f).regional.reserves[juice],32);
});
test("community projects and seasonal events consume stock, apply their benefit once, and preserve the wallet ceiling",()=>{
 let f=estate();f.coins=5000000;
 assert.ok(rules.hireFieldWorker(f,0).ok);
 const id=O.person(f,"field:0").identity,household=rules.neighborhood.householdFor(f,id);
 assert.ok(rules.neighborhood.buildHome(f,"meadow").ok);
 household.home="meadow";
 f.prosperity.homes[rules.neighborhood.householdId(f,id)]={dividends:1000,wages:0};
 assert.ok(R.activate(f).ok);
 assert.ok(R.donate(f,"carrot",4).ok===false);
 stock(f,"reserve","carrot",250);stock(f,"reserve","flour",230);stock(f,"reserve","milk",100);stock(f,"reserve","apple",100);
 assert.ok(R.donate(f,"carrot",10).ok);
 for(let i=0;i<3;i++)assert.ok(R.fund(f).ok);
 assert.equal(f.regional.fund,30000);
 for(let i=0;i<3;i++)assert.ok(R.contribute(f,"foodHub").ok);
 assert.ok(f.regional.projects.foodHub.day);
 assert.equal(f.regional.fund,8000);assert.equal(f.regional.paid,22000);
 assert.equal(R.contribute(f,"foodHub").ok,false);
 assert.equal(f.production.reserve.carrot,90);assert.equal(f.production.reserve.flour,134);
 const event=R.event(f);assert.ok(R.sponsor(f).ok);assert.equal(R.sponsor(f).ok,false);
 assert.equal(f.regional.food,10+42+36);
 f=restore(f);assert.equal(f.regional.lastEvent,event.cycle);assert.equal(f.regional.paid,22000);
 assert.ok(f.coins<=5000000);
 newDay(f,2);
 assert.ok(R.review(f));assert.equal(R.review(f),false);
 assert.ok(f.regional.population>0);assert.equal(f.regional.served,f.regional.population);
 assert.ok(rules.prosperity.tick(f));assert.ok(f.regional.livingSavings>0);
 const savings=f.regional.livingSavings;
 assert.equal(rules.prosperity.tick(restore(f)),false);
 assert.equal(restore(f).regional.livingSavings,savings);
});
test("the field crew leaves enough open beds to respond to demand without changing the manual plan",()=>{
 const f=estate(),crop="carrot",worker=f.planters[0];
 Object.assign(worker,{hired:true,paidUntil:rules.WORKER_DAY_MS,crops:[crop]});
 stock(f,"reserve",crop,300);
 assert.ok(R.activate(f).ok);
 assert.equal(rules.planterTarget(f,0),null);
 assert.ok(R.reserve(f,crop,320).ok);
 const target=rules.planterTarget(f,0);
 assert.equal(target.crop,crop);
 assert.ok(rules.performPlanterAction(f,0,target.index).ok);
 assert.deepEqual(worker.crops,[crop]);
 assert.equal(f.plots[target.index].crop,crop);
});
test("an assigned baker can produce an off-menu regional item while reserving it ahead of walk-ins",()=>{
 const f=estate(),id="carrotCake";
 const recipe=B.RECIPES[id],clock=f.dayClock;
 const other=Object.keys(B.RECIPES).filter(key=>key!==id).slice(0,8);
 for(const key of other)f.bakery.licenses[key]=true;
 f.bakery.dailyMenu={day:rules.dayNumber(clock),discoveryRevision:1,recipes:other};
 assert.equal(B.menuRecipes(f).includes(id),false);
 assert.ok(R.activate(f).ok);
 assert.ok(R.reserve(f,id,12).ok);
 for(const [key,count] of Object.entries(recipe.ingredients))stock(f,"pantry",key,count);
 for(const [key,count] of Object.entries(recipe.crops))stock(f,"market",key,count);
 Object.assign(f.bakery.staff.baker,{hired:true,paidUntil:rules.WORKER_DAY_MS,assignment:id});
 f.bakery.nextOrderAt=rules.WORKER_DAY_MS;
 B.tick(f,2000,clock+2000,false,"",false);
 assert.equal(f.bakery.jobs[0]?.recipe,id);
 assert.ok(R.needed(f,id)<12);
 stock(f,"baked",id,8);
 assert.equal(B.bakeryWalkIn(f,"Baker"),null);
 assert.equal(f.bakery.products[id],8);
});
test("a regional confectionery order only takes unreserved Pantry surplus after explicit approval",()=>{
 let f=estate();const offer=accept(f,2),id=Object.keys(offer.items).find(P.isConfectionery);
 assert.ok(id);
 f.grocery.reserves[id]=20;
 stock(f,"pantry",id,offer.items[id]+30,"premium");
 hire(f);
 assert.equal(O.tickDriver(f,()=>0),false);
 assert.equal(P.stockBalance(f,"pantry",id).total,offer.items[id]+30);
 assert.ok(R.allowPantry(f).ok);
 f=restore(f);
 assert.ok(f.regional.active.pantry);
 tick(f,"loading");tick(f,"hauling");
 assert.equal(R.cargo(f)[id],offer.items[id]);
 assert.equal(P.stockBalance(f,"pantry",id).total,30);
 delete f.operations.driver.regionalRoute;
 f=restore(f);
 assert.equal(P.grades(f,"pantry",id).premium,offer.items[id]+30);
 assert.deepEqual(R.cargo(f),{});
});
