const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
function estate(){
 const f=rules.initial();Object.assign(f,{coins:300000,unlocked:48,farmhouse:5});
 f.bakery.level=5;f.bakery.licenses.blueberryPie=true;f.bakery.dairyLevel=1;
 f.bakery.factories.creamery.tier=1;f.bakery.factories.chocolateFactory.tier=1;
 return f;
}
test("Bakery customers exclusively order finished Bakery products",()=>{
 const f=estate();
 f.bakery.creameryDiscoveries=["mascarpone","parmesan"];
 Object.assign(f.bakery.pantry,{
  milk:100,mascarpone:100,chocolate:100,turkishDelight:100
 });
 assert.deepEqual(bakery.cafeMenu(f),[]);
 for(let i=0;i<50;i++){
  const order=bakery.nextOrder(f,["blueberryPie"]);
  assert.ok(order);
  assert.ok(Object.keys(order.items).length>0);
  assert.ok(Object.keys(order.items).every(id=>
   Object.hasOwn(bakery.RECIPES,id)));
 }
 assert.equal(bakery.nextOrder(f,[]),null);
});

test("legacy mixed orders cannot consume Bakery ingredients",()=>{
 const f=estate();
 const order=bakery.nextOrder(f,["blueberryPie"]);
 order.items.mascarpone=5;
 order.items.milk=2;
 f.bakery.orders=[order];
 f.bakery.products.blueberryPie=10;
 f.bakery.pantry.mascarpone=100;
 f.bakery.pantry.milk=100;
 const before=f.coins;
 assert.equal(bakery.serve(f,order.id).ok,false);
 assert.equal(bakery.serve(f,order.id,undefined,"employee").ok,false);
 assert.equal(f.coins,before);
 assert.equal(f.bakery.pantry.mascarpone,100);
 assert.equal(f.bakery.pantry.milk,100);
});

test("legacy mixed orders retain pastries without ingredient charges",()=>{
 const f=estate();
 const order=bakery.nextOrder(f,["blueberryPie"]);
 const originalReward=order.reward;
 const originalItems={...order.items};
 order.items.mascarpone=5;
 order.reward+=1000;
 f.bakery.orders=[order];
 f.bakery.nextOrderAt=1e8;
 bakery.tick(f,1);
 assert.deepEqual(f.bakery.orders[0].items,originalItems);
 assert.equal(f.bakery.orders[0].reward,originalReward);
});

test("ingredient-only legacy orders disappear without penalties",()=>{
 const f=estate();
 const order=bakery.nextOrder(f,["blueberryPie"]);
 order.items={mascarpone:5};
 f.bakery.orders=[order];
 f.bakery.nextOrderAt=1e8;
 const missed=f.bakery.missed;
 bakery.tick(f,1);
 assert.equal(f.bakery.orders.length,0);
 assert.equal(f.bakery.missed,missed);
});

test("normal pastry sales leave ingredient inventories untouched",()=>{
 const f=estate();
 const order=bakery.nextOrder(f,["blueberryPie"]);
 f.bakery.orders=[order];
 f.bakery.products.blueberryPie=10;
 f.bakery.pantry.mascarpone=100;
 f.bakery.pantry.milk=100;
 const pantry={...f.bakery.pantry};
 assert.ok(bakery.serve(f,order.id).ok);
 assert.deepEqual(f.bakery.pantry,pantry);
});
test("saved cafe orders restore only finished Bakery products",()=>{
 const f=estate();
 const mixed=bakery.nextOrder(f,["blueberryPie"]);
 const originalItems={...mixed.items};
 const originalReward=mixed.reward;
 mixed.items.mascarpone=5;
 mixed.items.milk=2;
 mixed.reward+=1000;

 const external=bakery.nextOrder(f,["blueberryPie"]);
 external.items={mascarpone:10};

 f.bakery.orders=[mixed,external];
 f.bakery.pantry.mascarpone=100;
 f.bakery.pantry.milk=100;

 const missed=f.bakery.missed;
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));

 assert.equal(restored.bakery.orders.length,1);
 assert.deepEqual(restored.bakery.orders[0].items,originalItems);
 assert.equal(restored.bakery.orders[0].reward,originalReward);
 assert.equal(restored.bakery.pantry.mascarpone,100);
 assert.equal(restored.bakery.pantry.milk,100);
 assert.equal(restored.bakery.missed,missed);
});