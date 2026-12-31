const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
function estate(){
 const f=rules.initial();Object.assign(f,{coins:300000,unlocked:48,farmhouse:5});
 f.bakery.level=5;f.bakery.licenses.blueberryPie=true;f.market.tier=2;f.market.orders=[];return f;
}
test("bakery serves mixed ordinary and artisan cakes at full price without a special sale action",()=>{
 const f=estate(),id="blueberryPie";
 f.bakery.products[id]=1;rules.artisan.put(f,"baked",id,"signature","standard",1,25);
 const order={id:100,customer:0,name:"Guest",kind:"household",createdAt:0,dueAt:10000,items:{[id]:2},reward:583,partial:false};
 f.bakery.orders=[order];
 const q=bakery.trade.quoteOrder(f,order);assert.equal(q.count,2);assert.equal(q.artisanPicks.length,1);
 const cash=f.coins,result=bakery.serve(f,100,undefined,"Baker");
 assert.ok(result.ok,result.message);assert.equal(f.coins-cash,q.earned);
 assert.equal(f.bakery.products[id]||0,0);assert.equal(rules.artisan.total(f,"baked",id),0);assert.equal(bakery.serve(f,100).ok,false);
});
test("market walk-in does not sell processed stock or touch pantry ingredients",()=>{
 const f=estate();rules.artisan.put(f,"market","whippedButter","master","standard",6);
 rules.artisan.put(f,"pantry","whippedButter","signature","standard",3);
 f.market.orders=[{id:100,dueAt:10000,items:{whippedButter:2}}];
 const cash=f.coins;
 assert.equal(market.retailPlan(f),null);
 assert.equal(market.retailSale(f,"Rosa"),null);assert.equal(f.coins,cash);
 assert.equal(rules.artisan.total(f,"market","whippedButter"),6);
 assert.equal(rules.artisan.total(f,"pantry","whippedButter"),3);
});
test("reusable products split by default while final workshop products are routed to market",()=>{
 const f=estate();
 for(const id of ["butter","whippedButter","cream","milk","flour","sugar","mascarpone","greekYoghurt","cheddar"])assert.equal(rules.production.retailRoute(id),"split",id);
 for(const id of ["iceCreamCake"])assert.equal(rules.production.retailRoute(id),"market",id);
 for(const id of ["turkishDelight","truffles"])assert.equal(rules.production.retailRoute(id),"pantry",id);
 const output=rules.artisan.finish(f,"creamery","iceCreamCake",4,"standard","pantry",{route:rules.production.retailRoute("iceCreamCake")});
 assert.equal(output.market,4);assert.equal(output.storage,0);
});


test("market walk-in completes once and records its sale",()=>{
 const f=estate();
 rules.artisan.put(f,"market","carrot","signature","standard",4);
 const before=f.coins,served=f.market.served;
 const result=market.retailSale(f,"Rosa");
 assert.ok(result?.ok,result?.message);
 assert.ok(f.coins>before);
 assert.equal(f.market.served,served+1);
 assert.equal(rules.artisan.total(f,"market","carrot"),4-result.count);
 assert.equal(market.retailSale(f,"Rosa"),null);
});
