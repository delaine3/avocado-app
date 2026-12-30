const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const B=require("../public/games/sunpatch-simple/bakery-core");
const art=require("../public/games/sunpatch-simple/bakery-art");
const {travel}=require("../scripts/sunpatch-grocery-test-helpers.cjs");
const {production:P,grocery:G,logistics:L}=rules;
const fruitRecipes={
 watermelonStrawberryGalette:{watermelon:4,strawberry:3},
 watermelonCreamCake:{watermelon:6},
 kiwiCustardDanish:{kiwi:5},
 kiwiMascarponeTart:{kiwi:7},
 orchardCreamSponge:{apple:3,cherry:3,peach:3}
};
function farm(){
 const f=rules.initial();
 Object.assign(f,{unlocked:48,coins:300000,farmhouse:5,harvests:750});
 return f;
}
const reload=f=>rules.normalize(JSON.parse(JSON.stringify(f)));
function license(f,id){
 const recipe=B.RECIPES[id];
 f.bakery.level=recipe.level;
 if(recipe.requiresDairy)f.bakery.creameryDiscoveries.push(recipe.requiresDairy);
 const result=B.unlockRecipe(f,id);
 assert.ok(result.ok,result.message);
}
function fill(f,id,batches=1){
 for(const {from,id:ingredient,qty} of B.recipeInputs(id))P.stock(f,from)[ingredient]=qty*batches;
}

test("every Bakery recipe and processed ingredient resolves to a shipped retail sprite",()=>{
 const files=new Set();
 for(const id of new Set([...Object.keys(B.RECIPES),...Object.keys(B.PROCESSING),"milk"])){
  const src=art.product(id);
  assert.equal(src,art.retail(id),id);
  const file=src.split("?")[0];
  assert.ok(!files.has(file),id);
  files.add(file);
  const bytes=fs.readFileSync(path.join(__dirname,"../public",file));
  assert.equal(bytes.toString("ascii",8,12),"WEBP",id);
 }
 assert.equal(art.product("peachSweetsTart"),art.retail("peachSweetsTart"));
 assert.equal(art.product("eggs"),"","Eggs use the farm artwork");
});

for(const [id,crops] of Object.entries(fruitRecipes)){
 test(id+" uses licensed crop ingredients and preserves the baked goods on reload",()=>{
  const f=farm(),recipe=B.RECIPES[id];
  assert.deepEqual(recipe.crops,crops);
  assert.equal(B.unlockRecipe(f,id).ok,false);
  if(recipe.requiresDairy){
   f.bakery.level=recipe.level;
   assert.equal(B.unlockRecipe(f,id).ok,false);
  }
  license(f,id);
  assert.equal(B.recipeSupplyReady(f,id),false);
  assert.equal(B.placeBake(f,id,0).ok,false);
  fill(f,id);
  assert.ok(B.recipeSupplyReady(f,id));
  assert.ok(B.menuRecipes(f).includes(id));
  assert.ok(B.dailyMenu(f).recipes.length<=8);
  for(const [index,input] of B.recipeInputs(id).entries()){
   assert.ok(B.prepareIngredient(f,id,index).ok);
   assert.equal(P.stockBalance(f,input.from,input.id).total,0);
  }
  assert.ok(B.mixPrep(f).ok);
  assert.ok(B.placePreparedBake(f,0).ok);
  f.bakery.clock=f.bakery.jobs[0].dueAt;
  const baked=B.unloadBake(f,f.bakery.jobs[0].id);
  assert.ok(baked.ok);
  assert.ok(baked.count>=recipe.yield);
  const restored=reload(f);
  assert.equal(restored.bakery.licenses[id],true);
  assert.equal(P.stockBalance(restored,"baked",id).total,baked.count);
 });
}

test("an assigned baker makes new fruit pastries and Dispatch delivers them to Grocery",()=>{
 const f=farm(),id="watermelonCreamCake";
 license(f,id);
 fill(f,id);
 assert.ok(B.hireStaff(f,"baker").ok);
 assert.ok(B.assignStaff(f,"baker",id).ok);
 f.bakery.staff.baker.nextAt=0;
 let started=false;
 for(let i=0;i<80&&!f.bakery.products[id];i++){
  f.dayClock+=500;
  const {events}=B.tick(f,500);
  started||=events.some(event=>event.type==="staff-baking"&&event.recipe===id);
 }
 assert.ok(started);
 assert.equal(f.bakery.products[id],B.RECIPES[id].yield);
 assert.equal(f.market.stock.watermelon||0,0);
 assert.ok(G.buy(f).ok);
 assert.ok(G.build(f,"bakery").ok);
 assert.ok(G.assign(f,1,id).ok);
 f.logistics.tier=1;
 assert.ok(L.requestGrocery(f,id,"baked",1,"Player").ok);
 assert.equal(P.stockBalance(f,"grocery-reserved",id).total,1);
 travel(rules,f);
 for(const action of ["unload","drop","pick"])assert.ok(G.handleBox(f,action).ok,action);
 assert.ok(G.handleBox(f,"stock",1).ok);
 assert.equal(P.stockBalance(f,"grocery",id).total,1);
 assert.equal(P.stockBalance(f,"baked",id).total,B.RECIPES[id].yield-1);
});
