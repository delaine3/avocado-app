const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const prod=rules.production,log=rules.logistics;
function farm(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,coins:500000,carrier:4,ownedCarriers:[0,1,2,3,4],market:market.initial(),bakery:bakery.initial(),farmhouse:6});
 s.market.tier=2;
 s.market.orders=[{id:1,customer:0,name:"Nora",items:{carrot:25},dueAt:100000,createdAt:0,reward:300}];
 return s;
}
test("reserve expansion and all stored ingredients survive saving",()=>{
 const s=farm();
 assert.equal(prod.reserveCapacity(s),240);
 for(let i=0;i<4;i++)assert.ok(prod.upgradeReserve(s).ok);
 assert.equal(prod.reserveCapacity(s),4800);
 s.production.reserve.wheat=4100;
 s.production.reserve.flour=500;
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(prod.reserveCapacity(restored),4800);
 assert.equal(restored.production.reserve.wheat,4100);
 assert.equal(restored.production.reserve.flour,500);
 assert.equal(prod.inventory(restored,"wheat","reserve").room,700);
});
test("market staff replenish and serve without manual transfers",()=>{
 const s=farm();
 s.production.reserve.carrot=120;
 s.market.worker={hired:true,paidUntil:rules.WORKER_DAY_MS};
 const result=market.tick(s,100,0,false);
 assert.ok(result.events.some(e=>e.type==="restocked"));
 assert.ok(result.events.some(e=>e.type==="served"));
 assert.equal(s.production.reserve.carrot+(s.market.stock.carrot||0),95);
});
test("retail replenishment preserves stock allocated to an accepted contract",()=>{
 const s=farm();
 s.production.reserve.carrot=50;
 s.production.commercial.order={accepted:true,due:3,name:"Test buyer",items:{carrot:40},grade:"standard"};
 assert.equal(log.restockMarket(s,25),10);
 assert.equal(s.production.reserve.carrot,40);
 assert.equal(s.market.stock.carrot,10);
});
test("production reserve routing defaults on but explicit pause survives restore",()=>{
 const s=farm();
 s.logistics.tier=1;
 assert.equal(s.logistics.reserves,true);
 assert.ok(log.configure(s,{reserves:false}).ok);
 assert.equal(rules.normalize(JSON.parse(JSON.stringify(s))).logistics.reserves,false);
});
