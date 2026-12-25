const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const B=require("../public/games/sunpatch-simple/bakery-core");

function farm(){
 const f=rules.initial();
 f.bakery.level=5;
 f.unlocked=48;
 f.coins=10000000;
 f.bakery.licenses=Object.fromEntries(
  Object.keys(B.RECIPES).map(id=>[id,true])
 );
 f.bakery.pantry.chocolate=100;
 return f;
}

test("daily menus contain at most eight unique licensed recipes",()=>{
 const f=farm();
 const menu=B.dailyMenu(f);
 assert.equal(menu.recipes.length,8);
 assert.equal(new Set(menu.recipes).size,8);
 assert.ok(menu.recipes.every(id=>f.bakery.licenses[id]));
});

test("daily menus remain stable throughout the same farm day",()=>{
 const f=farm();
 const original=structuredClone(B.dailyMenu(f));
 f.dayClock+=1000;
 assert.deepEqual(B.dailyMenu(f),original);
});

test("daily menus survive Bakery save restoration",()=>{
 const f=farm();
 const original=structuredClone(B.dailyMenu(f));
 f.bakery=B.normalize(JSON.parse(JSON.stringify(f.bakery)));
 assert.deepEqual(B.dailyMenu(f),original);
});

test("menus rotate across farm days and include themed days",()=>{
 const f=farm(),menus=new Set(),themes=new Set();
 for(let day=0;day<30;day++){
  f.dayClock=day*rules.WORKER_DAY_MS;
  const menu=B.dailyMenu(f);
  menus.add(menu.recipes.join(","));
  themes.add(menu.theme);
  assert.ok(menu.recipes.length<=8);
 }
 assert.ok(menus.size>1);
 assert.ok(themes.size>1);
});

test("early Bakery menus never include unlicensed recipes",()=>{
 const f=farm();
 const id=Object.keys(B.RECIPES)[0];
 f.bakery.licenses={[id]:true};
 assert.deepEqual(B.menuRecipes(f),[id]);
});

test("existing off-menu orders remain employee commitments",()=>{
 const f=farm();
 const menu=B.menuRecipes(f);
 const off=Object.keys(B.RECIPES).find(id=>!menu.includes(id));
 assert.ok(off);
 f.bakery.orders=[{items:{[off]:3},dueAt:f.bakery.clock+10000}];
 assert.equal(B.menuCommitments(f,off),true);
 assert.equal(B.menuRecipes(f).includes(off),false);
});

test("accepted advance bookings remain commitments after dawn",()=>{
 const f=farm();
 const id=Object.keys(B.RECIPES)[0];
 f.bakery.trade.advance={accepted:true,items:{[id]:4}};
 f.dayClock+=rules.WORKER_DAY_MS;
 assert.equal(B.menuCommitments(f,id),true);
});

test("menu rotation does not modify inventory or existing jobs",()=>{
 const f=farm();
 const id=Object.keys(B.RECIPES)[0];
 f.bakery.products[id]=20;
 f.bakery.jobs=[{recipe:id,id:1,dueAt:50000}];
 const before=structuredClone({
  products:f.bakery.products,
  jobs:f.bakery.jobs,
  pantry:f.bakery.pantry
 });
 B.dailyMenu(f);
 f.dayClock+=rules.WORKER_DAY_MS;
 B.dailyMenu(f);
 assert.deepEqual({
  products:f.bakery.products,
  jobs:f.bakery.jobs,
  pantry:f.bakery.pantry
 },before);
});

test("daily menu reserves one slot for an unlicensed recipe",()=>{
 const f=farm();
 const ids=Object.keys(B.RECIPES);
 for(const id of ids.slice(-10))delete f.bakery.licenses[id];

 const menu=B.dailyMenu(f);
 const locked=menu.recipes.filter(id=>!f.bakery.licenses[id]);

 assert.equal(menu.recipes.length,8);
 assert.equal(locked.length,1);
 assert.equal(new Set(menu.recipes).size,8);
 assert.ok(!B.menuRecipes(f).includes(locked[0]));
});

test("unlocking the daily discovery preserves today's selection",()=>{
 const f=farm();
 const ids=Object.keys(B.RECIPES);
 for(const id of ids.slice(-10))delete f.bakery.licenses[id];

 const before=[...B.dailyMenu(f).recipes];
 const locked=before.find(id=>!f.bakery.licenses[id]);

 assert.ok(locked);
 f.bakery.licenses[locked]=true;

 assert.deepEqual(B.dailyMenu(f).recipes,before);
 assert.ok(B.menuRecipes(f).includes(locked));
});

test("early bakery offers a locked recipe without making it producible",()=>{
 const f=farm();
 const starter=Object.keys(B.RECIPES)[0];
 f.bakery.licenses={[starter]:true};

 const menu=B.dailyMenu(f);
 const locked=menu.recipes.filter(id=>!f.bakery.licenses[id]);

 assert.equal(locked.length,1);
 assert.ok(menu.recipes.length<=8);
 assert.ok(B.menuRecipes(f).every(id=>f.bakery.licenses[id]));
});
