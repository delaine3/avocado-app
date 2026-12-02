const test=require("node:test");
const assert=require("node:assert/strict");
const farmRules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

function farm(overrides={}){
 return {...farmRules.initial(),market:market.initial(),bakery:bakery.initial(),coins:20000,unlocked:24,harvests:80,...overrides};
}
function open(farm){
 assert.equal(bakery.upgradeBakery(farm).ok,true);
 return farm;
}

test("bakery builds and expands only after progression and protects seed money",()=>{
 const state=farm({coins:4400,unlocked:11,harvests:23});
 assert.equal(bakery.upgradeBakery(state).ok,false);
 state.unlocked=12;state.harvests=24;
 assert.equal(bakery.canUpgradeBakery(state),false);
 state.coins+=farmRules.SEED_COST;
 assert.deepEqual(bakery.nextBakeryUpgrade(state),bakery.BAKERY_TIERS[1]);
 assert.equal(bakery.upgradeBakery(state).spent,4400);
 assert.equal(state.coins,farmRules.SEED_COST);
 state.coins=20000;
 assert.equal(bakery.upgradeBakery(state).ok,false);
 state.unlocked=24;state.harvests=80;
 assert.equal(bakery.upgradeBakery(state).spent,3800);
 assert.equal(bakery.upgradeBakery(state).spent,7600);
 assert.equal(bakery.upgradeBakery(state).ok,false);
 assert.deepEqual(bakery.BAKERY_TIERS.slice(1).map(tier=>tier.slots),[1,2,3]);
 assert.equal(state.coins,8600);
});

test("cattle and hens produce on active clocks and storage is capped",()=>{
 const state=farm();
 assert.equal(bakery.upgradeDairy(state).ok,false);
 assert.equal(bakery.upgradeCoop(state).ok,false);
 open(state);
 assert.equal(bakery.upgradeDairy(state).spent,1350);
 assert.equal(bakery.upgradeCoop(state).spent,850);
 const dairy=bakery.DAIRY_TIERS[1],coop=bakery.COOP_TIERS[1];
 assert.equal(bakery.tick(state,coop.intervalMs-1).changed,false);
 assert.deepEqual(state.bakery.pantry,{});
 assert.equal(bakery.tick(state,1).events[0].ingredient,"eggs");
 assert.equal(state.bakery.pantry.eggs,coop.quantity);
 assert.equal(bakery.tick(state,dairy.intervalMs-coop.intervalMs).events[0].ingredient,"milk");
 assert.equal(state.bakery.pantry.milk,dairy.quantity);
 assert.equal(bakery.upgradeDairy(state).spent,2750);
 assert.equal(bakery.upgradeCoop(state).spent,2100);
 const improved=bakery.DAIRY_TIERS[2];
 state.bakery.pantry.milk=improved.capacity-1;
 assert.equal(bakery.tick(state,improved.intervalMs).events.find(event=>event.ingredient==="milk").count,1);
 assert.equal(state.bakery.pantry.milk,improved.capacity);
 assert.deepEqual(bakery.tick(state,0).events,[]);
});

test("quality ingredients require purchased wheat, farm sugarcane, and dairy stock",()=>{
 const state=open(farm());
 assert.equal(farmRules.hasCrop(state,"wheat"),false);
 assert.equal(bakery.canProcess(state,"flour"),false);
 assert.equal(bakery.buySupply(state,"wheat").spent,72);
 assert.equal(state.bakery.pantry.wheat,8);
 assert.equal(bakery.process(state,"flour").spent,18);
 assert.deepEqual(state.bakery.pantry,{wheat:4,flour:4});
 assert.equal(bakery.process(state,"sugar").ok,false);
 const balance=state.coins;
 state.market.stock={sugarcane:2,carrot:5};
 assert.equal(bakery.process(state,"sugar").ok,false);
 assert.equal(state.coins,balance);
 state.market.stock.sugarcane=4;
 assert.equal(bakery.process(state,"sugar").spent,20);
 assert.deepEqual(state.market.stock,{sugarcane:1,carrot:5});
 assert.equal(state.bakery.pantry.sugar,4);
 assert.equal(bakery.process(state,"butter").ok,false);
 state.bakery.pantry.milk=2;
 assert.equal(bakery.process(state,"butter").spent,22);
 assert.equal(state.bakery.pantry.butter,1);
 assert.equal(state.bakery.pantry.milk,undefined);
});

test("blueberry pie deducts its license, typed input, and production fee exactly",()=>{
 const state=open(farm()),id="blueberryPie",spec=bakery.RECIPES[id];
 assert.equal(bakery.bake(state,id).ok,false);
 const starting=state.coins;
 assert.equal(bakery.unlockRecipe(state,id).spent,2200);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 assert.equal(bakery.unlockRecipe(state,"celebrationCake").ok,false);
 assert.equal(bakery.bake(state,id).ok,false);
 assert.equal(state.coins,starting-2200);
 state.market.stock={blueberry:7,carrot:11};
 state.bakery.pantry={flour:7,sugar:3,butter:2};
 assert.equal(bakery.canBake(state,id),true);
 const result=bakery.bake(state,id);
 assert.equal(result.spent,78);
 assert.equal(result.job.dueAt,spec.bakeMs);
 assert.equal(bakery.bake(state,id).ok,false);
 assert.deepEqual(state.market.stock,{blueberry:1,carrot:11});
 assert.deepEqual(state.bakery.pantry,{flour:4,sugar:1,butter:1});
 assert.equal(state.coins,starting-2200-78);
 assert.equal(bakery.tick(state,spec.bakeMs-1).events.some(event=>event.type==="baked"),false);
 assert.equal(bakery.tick(state,1).events.find(event=>event.type==="baked").count,2);
 assert.deepEqual(state.bakery.products,{blueberryPie:2});
 assert.deepEqual(state.bakery.jobs,[]);
});

test("upgraded ovens bake several paid batches faster without changing existing deadlines",()=>{
 const state=open(farm()),id="carrotCake",spec=bakery.RECIPES[id];
 state.bakery.pantry={flour:20,sugar:20,milk:20,eggs:20};state.market.stock.carrot=30;
 bakery.unlockRecipe(state,id);
 const first=bakery.bake(state,id);
 assert.equal(first.job.dueAt,spec.bakeMs);
 assert.equal(bakery.upgradeBakery(state).ok,true);
 const second=bakery.bake(state,id);
 assert.equal(second.job.dueAt,Math.round(spec.bakeMs*.8));
 const balance=state.coins;
 assert.equal(bakery.bake(state,id).ok,false);
 assert.equal(state.coins,balance);
 bakery.tick(state,second.job.dueAt);
 assert.equal(state.bakery.products[id],2);
 assert.deepEqual(state.bakery.jobs,[first.job]);
 bakery.tick(state,first.job.dueAt-second.job.dueAt);
 assert.equal(state.bakery.products[id],4);
});

test("household and shop bakery orders reserve products and pay more than surplus",()=>{
 const state=open(farm());
 bakery.upgradeBakery(state);
 bakery.unlockRecipe(state,"carrotCake");
 bakery.unlockRecipe(state,"blueberryPie");
 const first=bakery.tick(state,1).events.find(event=>event.type==="arrival").order;
 bakery.tick(state,21000);
 const bulk=bakery.tick(state,21000).events.find(event=>event.type==="arrival").order;
 assert.equal(first.kind,"household");
 assert.equal(bulk.kind,"bulk");
 assert.ok(bulk.dueAt-bulk.createdAt>first.dueAt-first.createdAt);
 assert.equal(Object.keys(bulk.items).length,2);
 assert.equal(bakery.serve(state,bulk.id).ok,false);
 state.bakery.products={carrotCake:16,blueberryPie:16};
 const reserved=state.bakery.orders.reduce((total,order)=>total+(order.items.carrotCake||0),0);
 assert.equal(bakery.wholesaleDetails(state).items.carrotCake,16-reserved);
 const quote=bakery.wholesaleDetails(state),balance=state.coins;
 assert.equal(bakery.wholesale(state).earned,quote.earned);
 assert.equal(state.bakery.products.carrotCake,reserved);
 assert.equal(state.coins,balance+quote.earned);
 const sale=bakery.serve(state,String(bulk.id));
 assert.equal(sale.earned,bulk.reward);
 assert.equal(state.coins,balance+quote.earned+bulk.reward);
 assert.equal(bakery.serve(state,bulk.id).ok,false);
 const expiry=bakery.tick(state,first.dueAt-state.bakery.clock).events;
 assert.ok(expiry.some(event=>event.type==="expired"&&event.order.id===first.id));
 assert.equal(bakery.canServe(state,first.id),false);
 assert.equal(state.bakery.sold,1);
 assert.ok(state.bakery.missed>=1);
});

test("a bakery save restores in-flight recipes, dairy progress, and pending orders",()=>{
 const state=open(farm());
 bakery.upgradeDairy(state);bakery.upgradeCoop(state);
 bakery.unlockRecipe(state,"blueberryPie");
 state.market.stock.blueberry=8;
 state.bakery.pantry={flour:5,sugar:4,butter:3};
 bakery.bake(state,"blueberryPie");
 bakery.tick(state,13000);
 const json=JSON.parse(JSON.stringify(state.bakery));
 const restored=bakery.normalize({...json,products:{moonCake:4},licenses:{...json.licenses,celebrationCake:true}});
 assert.deepEqual(restored,json);
 state.bakery=restored;
 bakery.tick(state,10000);
 assert.equal(state.bakery.products.blueberryPie,2);
 assert.equal(state.bakery.pantry.eggs,3);
 assert.equal(state.bakery.pantry.milk,undefined);
 bakery.tick(state,3000);
 assert.equal(state.bakery.pantry.milk,2);
 assert.deepEqual(bakery.normalize({level:0,products:{blueberryPie:500}}),bakery.initial());
});
