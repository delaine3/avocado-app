const assert=require("node:assert/strict");
const path=require("node:path");
const dir=path.resolve(__dirname,"../public/games/sunpatch-simple");
const rules=require(path.join(dir,"core.js"));
require(path.join(dir,"market-core.js"));
const bakery=require(path.join(dir,"bakery-core.js"));
const drop=require(path.join(dir,"creamery-drop-core.js"));
const g=rules.grocery,p=rules.production;
const fresh=()=>{const f=rules.initial();f.unlocked=48;f.coins=1000000;return f;};
for(const collection of Object.keys(require(path.join(dir,"creamery-catalog.js")).collections)){
 const s=drop.create(collection);assert.ok(drop.drop(s,100));
 let time=0;while(s.bodies[0]?.y<400&&time<2){drop.step(s,1/120);time+=1/120;}
 assert.ok(time<2,`${collection} fall did not settle`);
 const merge=drop.create(collection);
 merge.bodies=[{id:1,tier:8,x:150,y:440,vx:0,vy:0,a:0,spin:0},{id:2,tier:8,x:151,y:440,vx:0,vy:0,a:0,spin:0}];
 drop.step(merge,1/120);assert.equal(merge.merges,1);assert.equal(merge.bodies.length,0);
}
for(const id of ["strawberryJamDoughnuts","blueberryJamDoughnuts","strawberryVictoria","blueberryVictoria","jamSwissRoll","jamFilledShortbread","jamCreamScones","mixedBerryJamTart","strawberryMascarponeCake","blueberryCheesecake"]){
 const recipe=bakery.RECIPES[id];assert.ok(recipe);
 assert.ok(recipe.ingredients.strawberryJam||recipe.ingredients.blueberryJam);
 for(const input of Object.keys(recipe.ingredients))assert.ok(bakery.INGREDIENTS[input],id+": "+input);
}
let f=fresh();assert.equal(g.category("carrot"),"farm");assert.equal(g.category("milk"),"farm");assert.equal(g.category("eggs"),"farm");
assert.equal(g.category("strawberryJam"),"ambient");assert.equal(g.category("butter"),"cold");assert.equal(g.category("strawberryJamDoughnuts"),"bakery");
f.market.stock.strawberryJam=50;
p.add(f,"market","strawberryJam",{premium:5});
rules.artisan.put(f,"market","strawberryJam","signature","premium",2);
assert.ok(g.buy(f).ok);assert.ok(g.receive(f,"strawberryJam",20).ok);
assert.ok(g.assign(f,0,"strawberryJam").ok);assert.ok(g.restock(f,0,"grocery-backroom").ok);
assert.equal(p.stockBalance(f,"market","strawberryJam").total+p.stockBalance(f,"grocery-backroom","strawberryJam").total+p.stockBalance(f,"grocery","strawberryJam").total,52);
assert.ok(g.returnShelf(f,0).ok);assert.ok(g.restock(f,0,"grocery-backroom").ok);
f.grocery.queue=[{id:123,basket:{strawberryJam:3},quote:{strawberryJam:g.price(f,"strawberryJam")},scanned:0,ready:true}];
assert.equal(g.pay(f,123).ok,false);g.scan(f,123);
const coins=f.coins;const sale=g.pay(f,123);assert.ok(sale.ok);assert.equal(f.coins,coins+sale.earned);assert.equal(g.pay(f,123).ok,false);
let restored=rules.normalize(JSON.parse(JSON.stringify(f)));
for(const loc of ["market","grocery","grocery-backroom"])assert.equal(p.stockBalance(restored,loc,"strawberryJam").total,p.stockBalance(f,loc,"strawberryJam").total,loc);
assert.equal(restored.grocery.stats.units,3);
assert.equal(g.configure(f,"strawberryJam","reserves",12).ok,false);f.bakery.pantry.strawberryJam=15;

assert.equal(g.configure(f,"strawberryJam","routing",100).ok,false);
const before=f.bakery.pantry.strawberryJam;
p.distribute(f,"strawberryJam",8,n=>({standard:n}),"pantry","split");
assert.equal(f.bakery.pantry.strawberryJam,before+8);
f.bakery.pantry.strawberryJam=0;
p.distribute(f,"strawberryJam",8,n=>({standard:n}),"pantry","split");
assert.equal(f.bakery.pantry.strawberryJam,8);
for(const role of ["groceryCashier","groceryStocker","groceryClerk","groceryManager"]){
 const key="bakery:"+role;assert.equal(rules.operations.department(key),"grocery");
 assert.ok(rules.operations.roleRequirement(f,key).topics.includes("safety"));
}
assert.ok(g.upgradeAutomation(f).ok);
assert.ok(g.configure(f,"strawberryJam","discounts",20).ok);
assert.equal(g.price(f,"strawberryJam"),48);
assert.ok(g.buy(f,true).ok);assert.equal(bakery.staffStatus(f,"groceryCashier3"),"locked");
console.log("Sunpatch grocery, routing, recipes and drop tests passed.");
// Render every store tab without a browser to catch missing runtime dependencies.
globalThis.window=globalThis;
require(path.join(dir,"bakery-art.js"));
globalThis.document={
 activeElement:null,body:{append(){}},
 createElement(){return {open:false,innerHTML:"",classList:{},listeners:{},
  setAttribute(){},addEventListener(type,fn){this.listeners[type]=fn;},
  showModal(){this.open=true;},close(){this.open=false;},
  contains(){return false;},querySelector(){return null;}};}
};
let dialog;
document.body.append=el=>{dialog=el;};
globalThis.SunpatchPolish={replaceDialogContent:(dialog,html)=>{dialog.innerHTML=html;}};
require(path.join(dir,"grocery-ui.js"));
const ui=globalThis.SunpatchGroceryUI.mount({getFarm:()=>f,onChange(){},onStaff(){}});
ui.open();assert.match(dialog.innerHTML,/Sunpatch Grocery/);
for(const tab of ["checkout","dashboard","pricing","routing","upgrades","floor"]){
 dialog.listeners.click({target:{closest(){return {dataset:{gAction:"tab",value:tab}};}}});
 assert.ok(dialog.innerHTML.length>100);
}
ui.close();delete globalThis.document;delete globalThis.window;
console.log("Grocery interface tab rendering passed.");
