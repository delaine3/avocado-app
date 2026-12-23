const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const recipe="blueberryPie";
function farm(){
 const f=rules.initial();Object.assign(f,{coins:300000,unlocked:48,farmhouse:5});
 f.bakery.level=5;f.bakery.licenses[recipe]=true;
 for(const i of bakery.recipeInputs(recipe))if(i.id!=="butter")rules.production.stock(f,i.from)[i.id]=i.qty;
 return f;
}
function bakeWith(designation){
 let f=farm();
 if(designation)rules.artisan.put(f,"pantry","whippedButter",designation,"standard",1);
 else f.bakery.pantry.butter=1;
 const preview=bakery.bakeryValuePreview(f,recipe);
 assert.ok(preview.complete);
 for(const [i] of bakery.recipeInputs(recipe).entries())assert.ok(bakery.prepareIngredient(f,recipe,i).ok);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.ok(bakery.mixPrep(f).ok);
 const placed=bakery.placePreparedBake(f,0);assert.ok(placed.ok,placed.message);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 const job=f.bakery.jobs[0];f.bakery.clock=job.dueAt;
 const result=bakery.unloadBake(f,job.id);assert.ok(result.ok,result.message);
 const lots=rules.artisan.lots(f,"baked",recipe);assert.equal(lots.length,1);
 assert.equal(rules.artisan.price(lots[0]),preview.sale);
 assert.equal(result.artisan.ingredientBonus||0,preview.bonus);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 const lot=rules.artisan.lots(f,"baked",recipe)[0];assert.equal(rules.artisan.price(lot),preview.sale);
 assert.equal(rules.artisan.transfer(f,"baked",lot.code,"market").ok,false);
 assert.equal(rules.artisan.total(f,"market",recipe),0);
 assert.ok(rules.grocery.buy(f).ok);
 assert.ok(rules.grocery.build(f,"bakery").ok);
 f.logistics.tier=1;
 assert.ok(rules.logistics.requestGrocery(f,recipe,"baked",lot.count,"Player").ok);
 const reserved=rules.artisan.lots(f,"grocery-reserved",recipe)[0];
 assert.equal(rules.artisan.price(reserved),preview.sale);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(rules.artisan.price(rules.artisan.lots(f,"grocery-reserved",recipe)[0]),preview.sale);
 return preview;
}
test("actual consumed ingredients increase sale value and the uplift survives prep, baking, reload and transfer",()=>{
 const regular=bakeWith(),signature=bakeWith("signature"),master=bakeWith("master");
 assert.equal(regular.bonus,0);assert.equal(regular.sale,1060*2);
 assert.equal(signature.bonus,260);assert.equal(master.bonus,432);
 assert.equal(signature.sale,regular.sale+260);assert.equal(master.sale,regular.sale+432);
 assert.ok(master.sale>signature.sale);
});
test("specialty dairy discoveries unlock bakery license eligibility",()=>{
 const f=farm();
 assert.equal(bakery.canUnlockRecipe(f,"mascarponeBerryTart"),false);
 f.bakery.creameryDiscoveries=["mascarpone","culturedButter","greekYoghurt","cheddar"];
 for(const id of ["mascarponeBerryTart","culturedButterShortbread","greekYoghurtCake","cheddarScones"]){
  assert.ok(bakery.canUnlockRecipe(f,id),id);assert.ok(bakery.unlockRecipe(f,id).ok);
 }
 rules.artisan.put(f,"pantry","mascarpone","signature","standard",1);
 rules.artisan.put(f,"market","mascarpone","signature","premium",2);
 const input=bakery.recipeInputs("mascarponeBerryTart").find(i=>i.id==="mascarpone");
 assert.equal(bakery.manualRecipeStock(f,"mascarponeBerryTart",input),3);
});
