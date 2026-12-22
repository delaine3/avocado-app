const test=require("node:test");
const assert=require("node:assert/strict");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const confectionery=require("../public/games/sunpatch-simple/confectionery-core.js");

test("jam bakery recipes use actual Confectionery Works product IDs",()=>{
 const expected={
  strawberryJamSwirlBuns:{strawberryJam:2},
  blueberryJamThumbprints:{blueberryJam:2},
  jamLayerCake:{strawberryJam:2,blueberryJam:2}
 };
 for(const [id,jams] of Object.entries(expected)){
  const recipe=bakery.RECIPES[id];
  assert.ok(recipe, id+" recipe exists");
  assert.equal(typeof recipe.bakeFee,"number");
  assert.equal(typeof recipe.unitValue,"number");
  for(const [jam,count] of Object.entries(jams)){
   assert.ok(confectionery.FAMILIES[jam],jam+" exists in production catalogue");
   assert.equal(recipe.ingredients[jam],count);
   assert.deepEqual(bakery.recipeInputs(id).find(item=>item.id===jam),
    {id:jam,qty:count,from:"pantry"});
  }
 }
});
