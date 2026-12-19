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
test("open businesses generate orders independently of stock, including mixed baskets",()=>{
 const f=estate();const menu=bakery.cafeMenu(f);
 assert.ok(menu.includes("milk"));assert.ok(menu.includes("turkishDelight"));assert.ok(menu.includes("yoghurt"));
 assert.ok(!menu.includes("parmesan"));f.bakery.creameryDiscoveries=["parmesan"];assert.ok(bakery.cafeMenu(f).includes("parmesan"));
 const order=bakery.nextOrder(f,["blueberryPie"]);
 assert.deepEqual(order.items,{blueberryPie:1,milk:1,turkishDelight:2});
 assert.equal(bakery.orderQuote(f,order).count,0);
 f.bakery.orders=[order];
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.deepEqual(restored.bakery.orders[0].items,order.items);
});
test("mixed order waits for every item and consumes only actual stock once",()=>{
 const f=estate(),order=bakery.nextOrder(f,["blueberryPie"]);f.bakery.orders=[order];
 f.bakery.products.blueberryPie=1;f.bakery.pantry.milk=1;
 assert.equal(bakery.serve(f,order.id).ok,false);assert.equal(f.bakery.products.blueberryPie,1);assert.equal(f.bakery.pantry.milk,1);
 f.market.stock.turkishDelight=2;
 const quote=bakery.orderQuote(f,order),coins=f.coins;assert.equal(quote.count,4);
 const served=bakery.serve(f,order.id);assert.ok(served.ok);assert.equal(f.coins-coins,quote.earned);
 assert.equal(f.bakery.products.blueberryPie||0,0);assert.equal(f.bakery.pantry.milk||0,0);assert.equal(f.market.stock.turkishDelight||0,0);
 assert.equal(bakery.serve(f,order.id).ok,false);
});
test("manual mixed service can combine ordinary and handcrafted stock without staff consuming artisan stock",()=>{
 const f=estate(),order=bakery.nextOrder(f,["blueberryPie"]);f.bakery.orders=[order];
 f.bakery.products.blueberryPie=1;f.bakery.pantry.milk=1;
 rules.artisan.put(f,"market","turkishDelight","signature","standard",2);
 assert.equal(bakery.trade.quoteOrder(f,order).count,0);
 assert.equal(bakery.serve(f,order.id,undefined,"employee").ok,false);
 const quote=bakery.orderQuote(f,order);
 assert.equal(quote.count,4);assert.equal(quote.artisan.length,1);assert.equal(quote.artisan[0].earned,520);
 assert.ok(bakery.serve(f,order.id).ok);assert.equal(rules.artisan.total(f,"market","turkishDelight"),0);
});
test("unbuilt businesses add no new menu items",()=>{
 const f=estate();f.bakery.dairyLevel=0;f.bakery.factories.creamery.tier=0;f.bakery.factories.chocolateFactory.tier=0;
 assert.deepEqual(bakery.cafeMenu(f),[]);assert.deepEqual(bakery.nextOrder(f,["blueberryPie"]).items,{blueberryPie:1});
});
