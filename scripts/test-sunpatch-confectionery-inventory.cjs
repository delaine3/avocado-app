const assert=require("node:assert/strict"),path=require("node:path");
const dir=path.resolve(__dirname,"../public/games/sunpatch-simple");
const r=require(path.join(dir,"core.js"));require(path.join(dir,"market-core.js"));
const b=require(path.join(dir,"bakery-core.js")),c=r.confectionery,p=r.production;
const spec=require(path.join(dir,"confectionery-core.js"));
function fresh(){
 const f=r.initial();f.unlocked=48;f.coins=1000000;f.bakery.level=3;
 f.bakery.factories.chocolateFactory.tier=1;f.confectionery.unlockedCount=spec.IDS.length;return f;
}
function add(f,loc,id,n,grade="standard"){
 const stock=p.stock(f,loc);stock[id]=(stock[id]||0)+n;p.add(f,loc,id,{[grade]:n});
}
const total=(f,loc,id)=>p.stockBalance(f,loc,id).total;
for(const id of ["chocolate",...spec.PRODUCT_IDS]){
 // Actual manual and employee production, including legacy split destinations.
 for(const worker of ["","chocolateOperator"]){
 const f=fresh(),q=b.factoryQuote(f,id);
 for(const [loc,items] of [["market",q.crops],["pantry",q.ingredients],["reserve",q.reserve]]){
  for(const [input,n] of Object.entries(items||{}))add(f,loc,input,n+3);
 }
 const before=total(f,"pantry",id),market=total(f,"market",id);
 const start=b.startProcess(f,id,0,!worker,worker||undefined,"split");assert.ok(start.ok,id+" "+start.message);
 const job=f.bakery.factories.chocolateFactory.jobs[0];job.ready=true;f.bakery.clock=job.dueAt;
 const result=b.collectProcess(f,"chocolateFactory",job.id);assert.ok(result.ok,id);
 assert.equal(total(f,"pantry",id)-before,job.count,id);assert.equal(total(f,"market",id),market,id);
 }
 // Full pantry sends finished goods to reserve, then restores them without losing grades.
 const full=fresh();add(full,"pantry",id,b.pantryCapacity(full));
 const deposit=p.distribute(full,id,2,n=>({premium:n}),"pantry","market",false);
 assert.equal(deposit.reserve,2,id);assert.equal(total(full,"market",id),0);
 r.artisan.put(full,"reserve",id,"signature","premium",1,7);p.markOverflow(full,id,1);
 full.bakery.pantry[id]-=3;
 assert.equal(p.refillConfectionery(full),3,id);
 assert.equal(total(full,"reserve",id),0,id);assert.equal(r.artisan.total(full,"pantry",id),1,id);
 assert.equal(p.refillConfectionery(full),0,id);
 const restored=r.normalize(JSON.parse(JSON.stringify(full)));
 assert.equal(total(restored,"pantry",id),total(full,"pantry",id),id);
}
for(const id of spec.IDS){
 const f=fresh(),collection=require(path.join(dir,"confectionery-core.js")).COLLECTIONS.findIndex(x=>x.ids.includes(id));
 c.choose(f,collection);const board=c.board(f);
 board.pieces=[{id:1,family:id,level:0,x:150,y:480,vx:0,vy:0,handcrafted:true},{id:2,family:id,level:0,x:155,y:480,vx:0,vy:0,handcrafted:true}];
 const events=c.step(f,1/60);assert.ok(events.length,id+" manual merge");
 const result=spec.productAt(id,1);
 assert.equal(total(f,"pantry",result),1,result);assert.equal(r.artisan.total(f,"pantry",result),1,result);
 assert.equal(total(f,"market",result),0,result);
}
// Every bakery recipe consuming confectionery stock, with both ordinary and handcrafted lots.
for(const [recipe] of Object.entries(b.RECIPES)){
 const inputs=b.recipeInputs(recipe);if(!inputs.some(x=>p.isConfectionery(x.id)))continue;
 for(const worker of ["","bakery:baker"])for(const crafted of [false,true]){
  const f=fresh();f.bakery.licenses[recipe]=true;
  for(const {id,qty,from} of inputs){
   if(p.isConfectionery(id)&&crafted)r.artisan.put(f,from,id,"signature","premium",qty,7);
   else if(p.isConfectionery(id))add(f,from,id,qty,"premium");
   else add(f,from,id,qty+1);
  }
  if(!worker){
   inputs.forEach((_,i)=>assert.ok(b.prepareIngredient(f,recipe,i).ok,recipe+" prepare "+i));
   assert.ok(b.mixPrep(f).ok);assert.ok(b.placePreparedBake(f,0).ok,recipe);
  }else assert.ok(b.bake(f,recipe,0,undefined,false,worker).ok,recipe);
  for(const x of inputs.filter(x=>p.isConfectionery(x.id)))assert.equal(total(f,x.from,x.id),0,recipe);
  const job=f.bakery.jobs[0];if(crafted||!worker)assert.ok(job.handcrafted,recipe);f.bakery.clock=job.dueAt;
  assert.ok(b.unloadBake(f,job.id).ok,recipe);
  if(crafted||!worker)assert.ok(r.artisan.total(f,"baked",recipe)>0,recipe+" finished lot");
  else assert.ok(total(f,"baked",recipe)>0,recipe+" finished stock");
 }
}
console.log("Confectionery production, merges, overflow, saved lots and bakery consumption passed.");

const g=r.grocery,f=fresh();f.coins=2_000_000;assert.ok(g.buy(f).ok);
add(f,"pantry","strawberryJam",10,"premium");r.artisan.put(f,"pantry","strawberryJam","signature","premium",2,7);
assert.ok(g.build(f,"dry").ok);f.logistics.tier=1;
assert.ok(r.operations.hireDriver(f,"local",8).ok);
assert.ok(r.logistics.requestGrocery(f,"strawberryJam","pantry",12,"Player",12).ok);
require("./sunpatch-grocery-test-helpers.cjs").travel(r,f);
for(const action of ["unload","drop","pick"])assert.ok(g.handleBox(f,action).ok);
assert.ok(g.handleBox(f,"store","dry").ok);
assert.equal(total(f,"pantry","strawberryJam"),0);assert.equal(total(f,"grocery-backroom","strawberryJam"),12);
assert.equal(r.artisan.total(f,"grocery-backroom","strawberryJam"),2);
const legacy=fresh();add(legacy,"pantry","blueberryJam",8,"premium");const coins=legacy.coins;
assert.ok(g.legacySell(legacy,"blueberryJam",8,"pantry").ok);assert.ok(legacy.coins>coins);
assert.equal(total(legacy,"pantry","blueberryJam"),0);
