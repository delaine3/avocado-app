const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const recipe="celebrationCake";
function estate(){
 const f=rules.initial();Object.assign(f,{coins:300000,unlocked:48,farmhouse:5});
 f.bakery.level=5;f.bakery.licenses[recipe]=true;
 for(const i of bakery.recipeInputs(recipe))if(i.id!=="butter")rules.production.stock(f,i.from)[i.id]=i.qty;
 return f;
}
const inputs=bakery.recipeInputs(recipe),index=inputs.findIndex(i=>i.id==="butter"),input=inputs[index];
test("whipped butter from Creamery can fulfill a bakery requirement even across handcrafted lots",()=>{
 let f=estate();
 rules.artisan.put(f,"pantry","whippedButter","signature","standard",1);
 rules.artisan.put(f,"market","whippedButter","signature","premium",2);
 assert.equal(bakery.manualRecipeStock(f,recipe,input),3);
 assert.equal(bakery.canBake(f,recipe),true);
 assert.ok(bakery.prepareIngredient(f,recipe,index).ok);
 assert.equal(rules.artisan.total(f,"pantry","whippedButter")+rules.artisan.total(f,"market","whippedButter"),1);
 f=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.ok(bakery.cancelPrep(f));
 assert.equal(rules.artisan.total(f,"pantry","whippedButter"),1);
 assert.equal(rules.artisan.total(f,"market","whippedButter"),2);
 assert.equal(rules.artisan.total(f,"pantry","butter"),0);
 assert.equal(f.bakery.pantry.butter||0,0);
});
test("regular butter is used first; ordinary variants support staffed baking",()=>{
 const f=estate();f.bakery.pantry.butter=1;f.bakery.pantry.whippedButter=1;
 rules.artisan.put(f,"market","culturedButter","signature","standard",3);
 assert.equal(bakery.recipeStock(f,recipe,input),5);
 assert.ok(bakery.canBake(f,recipe,true));
 assert.ok(bakery.prepareIngredient(f,recipe,index).ok);
 assert.equal(f.bakery.pantry.butter||0,0);assert.equal(f.bakery.pantry.whippedButter||0,0);
 assert.equal(rules.artisan.total(f,"market","culturedButter"),3);
 assert.ok(bakery.cancelPrep(f));assert.equal(f.bakery.pantry.whippedButter,1);
 assert.ok(bakery.placeBake(f,recipe,0).ok);
 assert.equal(f.bakery.pantry.whippedButter||0,0);
});
test("flavoured butter, ghee and unrelated creamery products never count as plain butter",()=>{
 const f=estate();f.bakery.pantry.garlicButter=10;f.bakery.pantry.ghee=10;f.bakery.pantry.herbButter=10;
 assert.equal(bakery.manualRecipeStock(f,recipe,input),0);assert.equal(bakery.prepareIngredient(f,recipe,index).ok,false);
});

