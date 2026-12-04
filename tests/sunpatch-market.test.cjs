const test=require("node:test");
const assert=require("node:assert/strict");
const farmRules=require("../public/games/sunpatch-simple/core.js");
const marketRules=require("../public/games/sunpatch-simple/market-core.js");

const at=1700000000000;
function farmWithMarket(){
 const farm=farmRules.initial();
 assert.ok(farm.market);
 return farm;
}

test("the first household customer supports a complete one-carrot starter loop",()=>{
 const farm=farmWithMarket();
 const order=farm.market.orders[0];
 const coins=farm.coins;
 assert.equal(order.kind,"household");
 assert.deepEqual(order.items,{carrot:1});
 assert.equal(marketRules.serve(farm,order.id).ok,false);
 farm.carried=1;
 farm.carriedByCrop={}; // Old saves may have only the original carrot count.
 assert.deepEqual(marketRules.deposit(farm).cargo,{carrot:1});
 assert.equal(farm.carried,0);
 assert.equal(farm.coins,coins);
 const receipt=marketRules.serve(farm,String(order.id));
 assert.equal(receipt.earned,14);
 assert.equal(farm.coins,coins+14);
 assert.equal(farm.market.served,1);
 assert.equal(marketRules.serve(farm,order.id).ok,false);
 assert.deepEqual(farm.market.stock,{});
 const next=marketRules.tick(farm,650,at).events.find(event=>event.type==="arrival");
 assert.ok(next);
 assert.deepEqual(next.order.items,{carrot:1});
});

test("one delivery stocks mixed produce from tractor and hands with exact counts",()=>{
 const farm=farmWithMarket();
 farm.carrier=4;
 farm.carried=5;
 farm.carriedByCrop={carrot:2,blueberry:3};
 farm.loaded=10;
 farm.loadedByCrop={carrot:5,corn:4,watermelon:1};
 farm.market.stock={blueberry:1};
 const receipt=marketRules.deposit(farm);
 assert.equal(receipt.count,15);
 assert.deepEqual(receipt.cargo,{carrot:7,blueberry:3,corn:4,watermelon:1});
 assert.deepEqual(farm.market.stock,{carrot:4,blueberry:3,corn:2,watermelon:1});
 assert.deepEqual(farm.production.reserve,{carrot:3,blueberry:1,corn:2});
 assert.equal(farmRules.totalProduce(farm),0);
 assert.deepEqual(farm.carriedByCrop,{});
 assert.deepEqual(farm.loadedByCrop,{});
 assert.equal(marketRules.deposit(farm).ok,false);
});

test("progressed farms receive competing household and bulk orders for unlocked crops",()=>{
 const farm=farmWithMarket();
 farm.unlocked=7;
 farm.carrier=4;
 farm.cropAccess.strawberry=true;
 farm.cropAccess.pineapple=true;
 marketRules.tick(farm,14000,at);
 marketRules.tick(farm,14000,at);
 const orders=farm.market.orders;
 assert.equal(orders.length,3);
 assert.ok(orders.some(order=>order.kind==="household"));
 const bulk=orders.find(order=>order.kind==="bulk");
 assert.ok(bulk);
 assert.ok(Object.values(bulk.items).reduce((sum,n)=>sum+n,0)>Object.values(orders[1].items)[0]);
 assert.ok(new Set(orders.map(order=>order.dueAt-order.createdAt)).size>1);
 assert.ok(orders.every(order=>Object.keys(order.items).every(crop=>farmRules.hasCrop(farm,crop))));
 const paid=farm.coins;
 const crop=Object.keys(bulk.items)[0];
 farm.market.stock={...bulk.items,[crop]:bulk.items[crop]-1};
 assert.equal(marketRules.canServe(farm,bulk.id),false);
 assert.equal(marketRules.serve(farm,bulk.id).ok,false);
 assert.equal(farm.coins,paid);
 farm.market.stock={...bulk.items};
 assert.equal(marketRules.serve(farm,bulk.id).earned,bulk.reward);
 assert.equal(farm.coins,paid+bulk.reward);
});

test("demand combines orders and a surplus sale never removes requested produce",()=>{
 const farm=farmWithMarket();
 const {market}=farm;
 market.stock={carrot:5,strawberry:2,pineapple:1};
 market.orders[0].items={carrot:1,strawberry:1};
 market.orders.push({...market.orders[0],id:2,items:{carrot:2,strawberry:2}});
 assert.deepEqual(marketRules.demand(farm),[
  {crop:"carrot",stock:5,requested:3,shortage:0,surplus:2},
  {crop:"strawberry",stock:2,requested:3,shortage:1,surplus:0},
  {crop:"pineapple",stock:1,requested:0,shortage:0,surplus:1}
 ]);
 const coins=farm.coins;
 assert.deepEqual(marketRules.wholesaleDetails(farm),{items:{carrot:2,pineapple:1},count:3,earned:35});
 assert.equal(marketRules.wholesale(farm).earned,35);
 assert.deepEqual(market.stock,{carrot:3,strawberry:2});
 assert.equal(farm.coins,coins+35);
 assert.equal(marketRules.wholesale(farm).ok,false);
});

test("customer patience uses active play time and either paid incentive extends it once",()=>{
 const farm=farmWithMarket();
 const order=farm.market.orders[0];
 const deadline=order.dueAt;
 const seedReserve=farmRules.SEED_COST;
 const {price,extraMs}=marketRules.INCENTIVES.voucher;
 farm.coins=price+seedReserve-1;
 assert.equal(marketRules.canIncentivize(farm,order.id,"voucher"),false);
 assert.equal(marketRules.incentivize(farm,order.id,"voucher").ok,false);
 farm.coins++;
 assert.equal(marketRules.incentivize(farm,order.id,"voucher").spent,price);
 assert.equal(farm.coins,seedReserve);
 assert.equal(order.dueAt,deadline+extraMs);
 farm.coins=100;
 assert.equal(marketRules.incentivize(farm,order.id,"tea").ok,false);
 const offline=marketRules.tick(farm,0,at+farmRules.WORKER_DAY_MS*10);
 assert.deepEqual(offline,{changed:false,events:[]});
 assert.equal(farm.market.clock,0);
 marketRules.tick(farm,deadline,at+farmRules.WORKER_DAY_MS*10);
 assert.equal(farm.market.orders[0].id,order.id);
 const left=marketRules.tick(farm,extraMs,at+farmRules.WORKER_DAY_MS*10);
 assert.equal(left.events.filter(event=>event.type==="expired").length,1);
 assert.equal(left.events[0].order.id,order.id);
 assert.equal(farm.market.missed,1);
 assert.equal(marketRules.serve(farm,order.id).ok,false);
 assert.equal(marketRules.incentivize(farm,order.id).ok,false);
});

test("market hire covers one paid shift and starts automatically serving complete orders",()=>{
 const farm=farmWithMarket();
 const fees=marketRules.MARKET_WORKER.hirePrice+marketRules.MARKET_WORKER.dailyWage;
 farm.coins=fees+farmRules.SEED_COST-1;
 assert.equal(marketRules.hire(farm,at).ok,false);
 farm.coins++;
 assert.equal(marketRules.hire(farm,at).spent,fees);
 assert.equal(marketRules.status(farm,at),"working");
 assert.equal(farm.coins,farmRules.SEED_COST);
 assert.equal(farm.market.worker.paidUntil,farmRules.dayEnd(at));
 farm.market.stock={carrot:1};
 assert.equal(marketRules.tick(farm,2000,at).events.length,0);
 const result=marketRules.tick(farm,100,at).events[0];
 assert.equal(result.type,"served");
 assert.equal(result.worker,marketRules.MARKET_WORKER.name);
 assert.equal(farm.coins,farmRules.SEED_COST+14);
 assert.equal(marketRules.dismiss(farm).ok,true);
 assert.equal(marketRules.status(farm,at),"player");
});

test("an expired market shift stays unpaid until funds are available and skips back pay",()=>{
 const farm=farmWithMarket();
 const day=farmRules.WORKER_DAY_MS;
 const wage=marketRules.MARKET_WORKER.dailyWage;
 const coins=farmRules.SEED_COST;
 farm.market.worker={hired:true,paidUntil:at+day};
 farm.market.stock={carrot:1};
 farm.coins=coins;
 const unpaid=marketRules.tick(farm,250,at+day*4);
 assert.equal(marketRules.status(farm,at+day*4),"unpaid");
 assert.equal(unpaid.events.length,0);
 assert.deepEqual(farm.market.stock,{carrot:1});
 farm.coins=wage+coins;
 const renewal=marketRules.tick(farm,250,at+day*4);
 assert.equal(renewal.events.filter(event=>event.type==="payroll").length,1);
 assert.equal(renewal.events.find(event=>event.type==="payroll").spent,wage);
 assert.equal(renewal.events.find(event=>event.type==="served").earned,14);
 assert.equal(farm.coins,coins+14);
 assert.equal(farm.market.worker.paidUntil,farmRules.dayEnd(at+day*4));
 assert.equal(marketRules.tick(farm,250,at+day*4).events.some(event=>event.type==="payroll"),false);
});

test("market stock, active deadlines, and shifts survive save normalization",()=>{
 const farm=farmWithMarket();
 farm.market.stock={watermelon:4,carrot:2,unknown:700,blueberry:-1};
 farm.market.clock=500;
 const order=farm.market.orders[0];
 order.dueAt+=marketRules.INCENTIVES.tea.extraMs;
 order.incentive="tea";
 order.reward=900000;
 farm.market.orders.push({...order});
 farm.market.worker={hired:true,paidUntil:at+500};
 const result=farmRules.normalize(JSON.parse(JSON.stringify(farm)),at);
 assert.equal(result.market.clock,500);
 assert.deepEqual(result.market.stock,{carrot:2,watermelon:4});
 assert.equal(result.market.orders.length,1);
 assert.equal(result.market.orders[0].reward,14);
 assert.equal(result.market.orders[0].dueAt,order.dueAt);
 assert.equal(result.market.orders[0].incentive,"tea");
 assert.equal(result.market.worker.paidUntil,at+500);
});

test("market renovations charge once per tier and add separate order slots",()=>{
 const farm=farmWithMarket();
 farm.coins=10000;
 assert.equal(marketRules.upgradeMarket(farm).ok,false);
 farm.unlocked=18;
 const covered=marketRules.upgradeMarket(farm);
 const hall=marketRules.upgradeMarket(farm);
 assert.equal(covered.spent,2750);
 assert.equal(hall.spent,6500);
 assert.equal(farm.coins,750);
 assert.equal(marketRules.upgradeMarket(farm).ok,false);
 for(let i=0;i<4;i++)marketRules.tick(farm,14000,at);
 assert.equal(farm.market.orders.length,5);
 const saved=farmRules.normalize(JSON.parse(JSON.stringify(farm)),at);
 assert.equal(saved.market.tier,2);
 assert.equal(saved.market.orders.length,5);
});
