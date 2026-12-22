const {test}=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
require("../public/games/sunpatch-simple/market-core.js");

const {artisan,production}=rules;
function setup(recipe){
 const farm=rules.initial();
 farm.bakery.level=bakery.BAKERY_TIERS.length-1;
 farm.bakery.pantryLevel=bakery.PANTRY_TIERS.length-1;
 farm.coins=100000;
 farm.bakery.licenses[recipe]=true;
 for(const {from,id,qty} of bakery.recipeInputs(recipe))production.stock(farm,from)[id]=qty;
 return farm;
}
function reload(farm){return rules.normalize(JSON.parse(JSON.stringify(farm)),Date.now());}

test("saved handcrafted dairy shares pantry capacity and can bake without converting lots",()=>{
 const recipe="culturedButterShortbread";
 let farm=setup(recipe);
 delete farm.bakery.pantry.culturedButter;
 artisan.put(farm,"pantry","culturedButter","signature","standard",360);
 artisan.put(farm,"market","culturedButter","signature","premium",12);
 farm=reload(farm);
 assert.equal(production.stockTotals(farm,"pantry").culturedButter,360);
 assert.deepEqual(production.stockBalance(farm,"pantry","culturedButter"),{ordinary:0,handcrafted:360,total:360});
 assert.equal(bakery.pantryRoom(farm,"culturedButter"),bakery.pantryCapacity(farm)-360);
 assert.equal(bakery.canBake(farm,recipe,true),true);
 assert.equal(bakery.canBake(farm,recipe),true);
 assert.ok(bakery.bake(farm,recipe).ok);
 assert.equal(artisan.total(farm,"pantry","culturedButter"),358);
 assert.equal(artisan.total(farm,"market","culturedButter"),12);
 assert.equal(farm.bakery.pantry.culturedButter,undefined);
});

test("ordinary and multiple handcrafted lots supply one ingredient and cancel back into their original lots after reload",()=>{
 const recipe="blueberryPie",ingredient="flour";
 let farm=setup(recipe);
 farm.bakery.pantry[ingredient]=1;
 artisan.put(farm,"pantry",ingredient,"signature","standard",1,17);
 artisan.put(farm,"pantry",ingredient,"signature","premium",1);
 const before={...farm.artisan.lots.pantry},room=bakery.pantryRoom(farm,ingredient);
 const input=bakery.recipeInputs(recipe).findIndex(row=>row.id===ingredient);
 assert.equal(bakery.manualRecipeStock(farm,recipe,bakery.recipeInputs(recipe)[input]),3);
 assert.ok(bakery.bakeryValuePreview(farm,recipe).complete);
 assert.ok(bakery.prepareIngredient(farm,recipe,input).ok);
 assert.equal(production.stockBalance(farm,"pantry",ingredient).total,0);
 assert.equal(bakery.pantryRoom(farm,ingredient),room);
 farm=reload(farm);
 assert.equal(bakery.pantryRoom(farm,ingredient),room);
 assert.ok(bakery.cancelPrep(farm));
 assert.deepEqual(farm.artisan.lots.pantry,before);
 assert.equal(farm.bakery.pantry.flour,1);
 assert.equal(bakery.pantryRoom(farm,ingredient),room);
});

test("handcrafted transfers update the same totals used by the pantry",()=>{
 const farm=setup("culturedButterShortbread");
 artisan.put(farm,"reserve","culturedButter","signature","standard",5);
 const [lot]=artisan.lots(farm,"reserve","culturedButter");
 assert.ok(artisan.transfer(farm,"reserve",lot.code,"pantry",3).ok);
 assert.equal(production.stockTotals(farm,"pantry").culturedButter,5);
 assert.equal(production.stockTotals(farm,"reserve").culturedButter,2);
 assert.ok(artisan.transfer(farm,"pantry",lot.code,"market",1).ok);
 assert.equal(production.stockTotals(farm,"pantry").culturedButter,4);
 assert.equal(production.stockTotals(farm,"market").culturedButter,1);
});

