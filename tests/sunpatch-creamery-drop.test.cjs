const test=require("node:test");
const assert=require("node:assert/strict");
const C=require("../public/games/sunpatch-simple/creamery-catalog");
const E=require("../public/games/sunpatch-simple/creamery-drop-core");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
function estate(){
 const f=rules.initial();Object.assign(f,{coins:300000,unlocked:48,farmhouse:5});
 f.bakery.level=5;f.bakery.factories.creamery.tier=1;f.bakery.pantry.milk=30;f.bakery.pantry.sugar=20;f.market.stock.strawberry=20;return f;
}
function mergeFirst(s){
 s.next=0;assert.ok(E.drop(s,180));for(let i=0;i<240;i++)E.step(s,1/120);
 s.next=0;assert.ok(E.drop(s,180));for(let i=0;i<240;i++)E.step(s,1/120);
 assert.ok(s.merges>=1);assert.ok(s.best>=1);return s;
}
test("five collections have nine distinct recipes and no beverages",()=>{
 assert.equal(Object.keys(C.collections).length,5);assert.equal(C.ids.length,45);
 for(const collection of Object.values(C.collections))assert.equal(collection.products.length,9);
 for(const id of C.ids){assert.equal(bakery.PROCESSING[id].facility,"creamery");assert.ok(rules.production.unit(id)>0);}
 assert.ok(C.products.amasi&&C.products.parmesan&&C.products.ghee&&C.products.iceCreamCake&&C.products.herbButter);
});
test("physical drops collide and merge; same board resumes after reload",()=>{
 const s=mergeFirst(E.create("cheese","endless",42));
 assert.equal(s.bodies.length,1);assert.equal(s.bodies[0].tier,1);
 const restored=E.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(restored.score,s.score);assert.equal(restored.bodies[0].tier,1);assert.equal(restored.next,s.next);
 assert.equal(E.choices(restored)[1].id,"bocconcini");
});
test("one paid batch unlocks recipes and cannot be collected twice",()=>{
 let f=estate();assert.equal(C.unlocked(f,"bocconcini"),false);
 assert.ok(bakery.creameryStartRound(f,"cheese","endless",42).ok);mergeFirst(f.bakery.creameryRound);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.ok(f.bakery.creameryRound);assert.ok(bakery.creameryClaimQuote(f,"bocconcini","split",true).ok);
 const cash=f.coins,milk=f.bakery.pantry.milk;
 const result=bakery.creameryClaim(f,"bocconcini","split",true);
 assert.ok(result.ok,result.message);assert.equal(f.bakery.creameryRound,null);
 assert.equal(result.creameryReceipt.count,result.count);
 assert.equal(result.creameryReceipt.pantry+result.creameryReceipt.market,result.count);
 assert.equal(result.creameryReceipt.queued,0);
 assert.equal(result.creameryReceipt.market,rules.artisan.total(f,"market","bocconcini"));
 if(result.creameryReceipt.market)assert.equal(result.creameryReceipt.marketValue,rules.artisan.lots(f,"market","bocconcini").reduce((sum,lot)=>sum+rules.artisan.price(lot),0));
 assert.equal(f.coins,cash-C.products.bocconcini.price);assert.equal(f.bakery.pantry.milk,milk-C.products.bocconcini.milk);
 assert.ok(C.unlocked(f,"bocconcini"));
 assert.ok(rules.artisan.total(f,"pantry","bocconcini")+rules.artisan.total(f,"market","bocconcini")>0);
 assert.equal(bakery.creameryClaim(f,"bocconcini","split",true).ok,false);
});
test("unaffordable and undiscovered products cannot create or unlock stock",()=>{
 const f=estate();assert.equal(bakery.processingBlock(f,"parmesan").reason,"Discover this recipe in Creamery Drop first");
 assert.ok(bakery.creameryStartRound(f,"frozen","endless",42).ok);mergeFirst(f.bakery.creameryRound);
 f.bakery.pantry.milk=0;const coins=f.coins;
 assert.equal(bakery.creameryClaim(f,"strawberryIceCream","split",true).ok,false);assert.equal(f.coins,coins);
 assert.ok(f.bakery.creameryRound);assert.equal(C.unlocked(f,"strawberryIceCream"),false);
});
