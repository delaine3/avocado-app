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
test("touching tier-nine pieces disappear and credit one merge to the farm",()=>{
 const f=estate();
 assert.ok(bakery.creameryStartRound(f,"frozen","endless",42).ok);
 const round=f.bakery.creameryRound,maxTier=E.R.length-1;
 const piece=(id,tier,x,y)=>({id,tier,x,y,vx:0,vy:0,a:0,spin:0});
 Object.assign(round,{drops:3,serial:4,best:maxTier,discovered:[maxTier],bodies:[
  piece(1,maxTier,100,E.H-E.R[maxTier]),
  piece(2,maxTier,260,E.H-E.R[maxTier]),
  piece(3,0,180,220)
 ]});
 f.bakery.creameryDiscoveries.push("iceCreamCake");

 const events=bakery.stepCreamery(f,1/120);
 assert.deepEqual(round.bodies.map(p=>p.id),[3]);
 assert.equal(round.status,"playing");
 assert.equal(round.merges,1);
 assert.equal(round.score,810);
 assert.equal(E.choices(round).at(-1).id,"iceCreamCake");
 assert.equal(round.best,maxTier);
 assert.deepEqual(events.map(({product,units,bonus})=>({product,units,bonus})),[
  {product:"iceCreamCake",units:2,bonus:0}
 ]);
 assert.equal(round.produced,2);
 assert.equal(rules.artisan.total(f,"pantry","vanillaIceCream"),1);
 assert.equal(rules.artisan.total(f,"pantry","iceCreamCake"),1);

 const saved=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.deepEqual(saved.bakery.creameryRound.bodies.map(p=>p.id),[3]);
 assert.deepEqual(bakery.stepCreamery(saved,.1),[]);
 assert.equal(saved.bakery.creameryRound.produced,2);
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

test("manual butter claim does not wait for or collect an employee cream batch",()=>{
 const f=estate();
 const staffBatch=bakery.startProcess(f,"cream");
 assert.ok(staffBatch.ok,staffBatch.message);
 const queued=JSON.stringify(f.bakery.factories.creamery.jobs);
 assert.ok(bakery.creameryStartRound(f,"traditional","endless",42).ok);
 mergeFirst(f.bakery.creameryRound);
 assert.ok(bakery.creameryClaimQuote(f,"butter","pantry",true).ok);
 const result=bakery.creameryClaim(f,"butter","pantry",true);
 assert.ok(result.ok,result.message);
 assert.equal(result.product,"butter");
 assert.equal(JSON.stringify(f.bakery.factories.creamery.jobs),queued);
 assert.ok(rules.artisan.total(f,"pantry","butter")>0);
});
test("manual bakery and recipe guidance recognize and consume handcrafted butter",()=>{
 let f=estate();
 const recipe=Object.keys(bakery.RECIPES).find(id=>bakery.RECIPES[id].ingredients.butter===1);
 f.bakery.licenses[recipe]=true;
 const index=bakery.recipeInputs(recipe).findIndex(i=>i.id==="butter"),input=bakery.recipeInputs(recipe)[index];
 rules.artisan.put(f,"pantry","butter","signature","premium",1);
 assert.equal(bakery.recipeStock(f,recipe,input),1);
 assert.equal(bakery.manualRecipeStock(f,recipe,input),1);
 const guide=require("../public/games/sunpatch-simple/guidance").create(rules,bakery);
 assert.equal(guide.progress(f,{type:"resource",id:"butter",from:"pantry",amount:1,recipe}),1);
 assert.ok(bakery.prepareIngredient(f,recipe,index).ok);
 assert.equal(rules.artisan.total(f,"pantry","butter"),0);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.ok(bakery.cancelPrep(f));
 assert.equal(rules.artisan.total(f,"pantry","butter"),1);
});

test("manual merge performance unlocks larger paid batches without changing employee yields",()=>{
 const f=estate(),normal=bakery.factoryQuote(f,"whippedButter","").count;
 assert.ok(bakery.creameryStartRound(f,"traditional","endless",42).ok);
 const round=f.bakery.creameryRound;
 // Build a round result with twelve completed merges, including tier five.
 Object.assign(round,{merges:12,best:4,drops:24,score:1200});
 assert.equal(E.batchCapacity(round),5);
 const one=bakery.creameryClaimQuote(f,"whippedButter","split",true,1);
 const five=bakery.creameryClaimQuote(f,"whippedButter","split",true,5);
 assert.ok(one.ok,one.reason);assert.ok(five.ok,five.reason);
 assert.equal(one.count,normal*2);assert.equal(five.count,normal*10);
 assert.equal(five.cost,C.products.whippedButter.price*5);
 assert.equal(five.inputs.filter(i=>i.id==="milk").reduce((n,i)=>n+i.count,0),C.products.whippedButter.milk*5);
 assert.equal(bakery.creameryClaimQuote(f,"whippedButter","split",true,6).ok,false);
 const milk=f.bakery.pantry.milk,cash=f.coins;
 const made=bakery.creameryClaim(f,"whippedButter","split",true,5);
 assert.ok(made.ok,made.message);
 assert.equal(made.count,five.count);
 assert.equal(made.creameryReceipt.batches,5);
 assert.equal(f.bakery.pantry.milk,milk-20);assert.equal(f.coins,cash-five.cost);
 assert.equal(bakery.factoryQuote(f,"whippedButter","").count,normal);
 assert.equal(bakery.creameryClaim(f,"whippedButter","split",true,5).ok,false);
});
test("batch capacity is bounded and winning earns another batch",()=>{
 assert.equal(E.batchCapacity({merges:0}),0);
 assert.equal(E.batchCapacity({merges:1}),1);
 assert.equal(E.batchCapacity({merges:6}),3);
 assert.equal(E.batchCapacity({merges:6,status:"won"}),4);
 assert.equal(E.batchCapacity({merges:99}),8);
});

test("merges deliver immediately in every collection and discovery bonuses pay once",()=>{
 for(const [id,col] of Object.entries(C.collections)){
  let f=estate();
  const coins=f.coins;
  f.bakery.pantry.milk=0;
  for(let pass=0;pass<2;pass++){
   assert.ok(bakery.creameryStartRound(f,id,"endless",42).ok);
   const s=f.bakery.creameryRound,events=[];
   for(let j=0;j<2;j++){
    s.next=1;assert.ok(E.drop(s,180));
    for(let k=0;k<20;k++)events.push(...bakery.stepCreamery(f,.1));
   }
   assert.equal(events.length,1);
   assert.equal(s.produced,pass?2:4);
   assert.equal(f.coins,coins);
   f=rules.normalize(JSON.parse(JSON.stringify(f)));
   assert.deepEqual(bakery.stepCreamery(f,.1),[]);
   assert.equal(f.bakery.creameryRound.produced,pass?2:4);
   assert.ok(C.unlocked(f,col.products[2].id));
   assert.equal(rules.artisan.total(f,"pantry",col.products[0].id),pass+1);
   assert.equal(rules.artisan.total(f,"pantry",col.products[2].id),pass?4:3);
   f.bakery.creameryRound=null;
  }
 }
});

test("Creamery UI guards native cancel and requires confirmation to leave",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const ui=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/creamery-drop-ui.js"),"utf8");
 const production=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/production-ui.js"),"utf8");
 assert.match(ui,/data-exit\]"\)\.onclick=\(\)=>\{if\(round\(\)\)showMenu\("exit"\)/);
 assert.match(ui,/dialog\.addEventListener\("cancel",e=>\{if\(!open\)return;e\.preventDefault\(\);if\(round\(\)&&!paused\)showMenu\("pause"\);\}\)/);
 assert.doesNotMatch(ui,/addEventListener\("cancel"[\s\S]{0,180}hide\(\)/);
 assert.match(production,/if\(creamery\.isOpen\(\)\)\{event\.preventDefault\(\);creamery\.pause\(\);return;\}/);
});

