const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const guide=require("../public/games/sunpatch-simple/guidance").create(rules,bakery);
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:100000,unlocked:48,harvests:100,farmhouse:5,carrier:4});
 Object.assign(farm.bakery,{level:5,dairyLevel:2});
 for(const building of Object.values(farm.bakery.factories))building.tier=2;
 farm.cropAccess.corn=true;farm.bakery.nextOrderAt=1e8;
 return farm;
}
const resource=(id,from="pantry",amount=4)=>({type:"resource",id,from,amount});
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
test("return addresses retain exact recipes and support bounded nested requirements",()=>{
 const farm=estate(),tasks=guide.stack(2);
 assert.ok(tasks.push(resource("cream"),{view:"kitchen",id:"pineappleCreamCake"},"Cake"));
 assert.equal(guide.route(farm,tasks.top().requirement).id,"creamery");
 assert.ok(tasks.push(resource("milk"),{view:"station",id:"creamery",product:"cream"},"Cream"));
 assert.equal(guide.route(farm,tasks.top().requirement).id,"dairy");
 assert.equal(tasks.push(resource("cream"),{view:"station"},"duplicate"),false);
 assert.equal(tasks.push(resource("sugar"),{view:"station"},"overflow"),false);
 farm.bakery.pantry.milk=4;
 assert.deepEqual(tasks.complete(farm).origin,{view:"station",id:"creamery",product:"cream"});
 farm.bakery.pantry.cream=4;
 assert.deepEqual(tasks.complete(farm).origin,{view:"kitchen",id:"pineappleCreamCake"});
 assert.equal(tasks.complete(farm),null);
});
test("market corn routing follows holdings rather than falsely completing from other inventory",()=>{
 const farm=estate(),need=resource("corn","market");
 farm.market.stock.corn=4;assert.equal(guide.route(farm,need),null);
 delete farm.market.stock.corn;
 farm.carriedByCrop.corn=4;assert.equal(guide.route(farm,need).view,"market");
 delete farm.carriedByCrop.corn;
 farm.loadedByCrop.corn=4;assert.equal(guide.route(farm,need).view,"market");
 delete farm.loadedByCrop.corn;
 farm.crates[4].cargo.corn=4;assert.equal(guide.route(farm,need).field,4);
 delete farm.crates[4].cargo.corn;
 farm.plots[24]={crop:"corn",phase:"ready",remaining:5};
 assert.deepEqual(guide.route(farm,need).beds,[24]);
 farm.plots[24].phase="growing";assert.equal(guide.route(farm,need).phase,"growing");
 farm.plots[24].phase="empty";farm.planters[4]={hired:true,crops:[]};
 assert.equal(guide.route(farm,need).view,"planter");
 farm.planters[4].crops=["corn"];assert.equal(guide.route(farm,need).field,4);
 assert.equal(guide.progress(farm,need),0);
});
test("bed, employment and certification requirements have shared destinations",()=>{
 const farm=estate(),tasks=guide.stack();
 farm.unlocked=18;
 const r={type:"beds",amount:22};
 assert.equal(guide.route(farm,r).view,"beds");
 tasks.push(r,{view:"upgrade",id:"mill"},"Mill");
 assert.equal(tasks.complete(farm),null);
 farm.unlocked=22;assert.equal(tasks.complete(farm).origin.id,"mill");
 assert.equal(guide.route(farm,{type:"certification",id:"organic"}).tab,"standards");
 assert.equal(guide.route(farm,{type:"training",id:"bakery:processor"}).tab,"training");
 tasks.push(resource("sugar"),{view:"kitchen",id:"unlicensed"},"Sugar");
 assert.equal(tasks.cancel().origin.id,"unlicensed");
 assert.equal(tasks.top(),undefined);
});
test("cream and butter share a staged creamery and a single saved queue",()=>{
 let farm=estate();farm.bakery.pantry.milk=20;
 assert.ok(bakery.stageFactory(farm,"creamery","cream").ok);
 farm=reload(farm);
 const result=bakery.runFactory(farm,"creamery");
 assert.equal(result.job.product,"cream");
 assert.equal(bakery.runFactory(farm,"creamery").ok,false);
 bakery.tick(farm,result.job.dueAt,0,false,"creamery");
 assert.equal(farm.bakery.pantry.cream,undefined);
 assert.ok(bakery.collectProcess(farm,"creamery").ok);
 assert.equal(bakery.collectProcess(farm,"creamery").ok,false);
 assert.ok(bakery.stageFactory(farm,"creamery","butter").ok);
 assert.equal(bakery.runFactory(farm,"creamery").job.product,"butter");
});
test("manual sugar pauses at the heater and finishes without a second charge",()=>{
 let farm=estate();farm.market.stock.sugarcane=20;
 assert.ok(bakery.stageFactory(farm,"sugarworks").ok);
 const {job}=bakery.runFactory(farm,"sugarworks",true),cash=farm.coins;
 bakery.tick(farm,job.dueAt,0,false,"sugarworks");
 farm=reload(farm);
 assert.ok(bakery.needsHeat(farm,farm.bakery.factories.sugarworks.jobs[0]));
 assert.ok(bakery.heatFactory(farm).ok);
 bakery.tick(farm,job.dueAt,0,false,"sugarworks");
 assert.ok(bakery.collectProcess(farm,"sugarworks").ok);
 assert.equal(farm.coins,cash);
});
test("dedicated operators work independently, pause at their active stations and respect queues",()=>{
 let farm=estate();
 farm.market.stock={wheat:35,sugarcane:35};
 assert.ok(bakery.hireStaff(farm,"millOperator").ok);
 assert.ok(bakery.hireStaff(farm,"sugarOperator").ok);
 assert.ok(bakery.assignStaff(farm,"millOperator","flour").ok);
 assert.ok(bakery.assignStaff(farm,"sugarOperator","sugar").ok);
 bakery.tick(farm,10,0,false,"mill");
 assert.equal(farm.bakery.factories.mill.jobs.length,0);
 assert.equal(farm.bakery.factories.sugarworks.jobs.length,1);
 bakery.tick(farm,2000);
 assert.equal(farm.bakery.factories.mill.jobs.length,1);
 const preview=bakery.delegation(farm,"sugar",90);
 assert.equal(preview.ok,false);assert.match(preview.message,/queue/i);
 farm.bakery.pantry.flour=120;
 assert.equal(bakery.delegation(farm,"flour",130).ok,false);
 farm=reload(farm);
 assert.equal(farm.bakery.staff.millOperator.assignment,"flour");
});
test("legacy Oren retains assignment, training and factory jobs after reload",()=>{
 const farm=estate();
 assert.ok(bakery.hireStaff(farm,"processor").ok);
 assert.ok(bakery.assignStaff(farm,"processor","cream").ok);
 farm.operations.staff["bakery:processor"].trained=2;
 farm.bakery.pantry.milk=16;
 const {job}=bakery.startProcess(farm,"cream");
 const restored=reload(farm);
 assert.equal(bakery.operator(restored,"creamery"),"processor");
 assert.equal(restored.operations.staff["bakery:processor"].trained,2);
 assert.deepEqual(restored.bakery.factories.creamery.jobs[0],job);
});

test("Willowbank crate guidance chooses a real action for each cargo bottleneck",()=>{
 const farm=estate(),field=3;
 farm.ownedCarriers=[0,1,2,3,4];
 farm.crates[field].level=3;
 farm.crates[field].cargo={wheat:rules.crateCapacity(farm,field)};
 const market=global.SunpatchMarket;
 assert.equal(guide.crateStep(farm,field).view,"manage-crate-hauler");
 assert.equal(guide.crateStep(farm,field,{guided:true}).view,"load-crate");

 farm.carried=rules.carryCapacity(farm);
 farm.carriedByCrop={wheat:farm.carried};
 assert.equal(guide.crateStep(farm,field).view,"load-crate");
 farm.loaded=rules.capacity(farm)-farm.carried;
 farm.loadedByCrop={wheat:farm.loaded};
 assert.equal(guide.crateStep(farm,field).view,"market");
 assert.match(guide.crateStep(farm,field).reason,/tractor is full/);
 farm.market.stock.wheat=market.stockCapacity(farm);
 farm.production.reserve.wheat=240;
 assert.equal(guide.crateStep(farm,field).view,"market-stock");
 farm.dayClock=rules.WORKER_DAY_MS/2;
 assert.equal(guide.crateStep(farm,field).view,"market");
 farm.production.holding.wheat=market.stockCapacity(farm);
 assert.match(guide.crateStep(farm,field).reason,/after-hours bay/);

 farm.carrier=2;farm.loaded=0;farm.carried=rules.carryCapacity(farm);
 farm.carriedByCrop={corn:farm.carried};
 assert.match(guide.crateStep(farm,field).reason,/large basket is full/);
 assert.equal(guide.crateStep(farm,field).view,"market");
 farm.carried=0;
 assert.equal(guide.crateStep(farm,field).view,"collect-crate");
 farm.crates[field].cargo={};
 assert.equal(guide.crateStep(farm,field).view,"leave-crate");
});

test("missing ingredients in the simple bakery can return to that exact recipe after collecting cream",()=>{
 const farm=estate(),tasks=guide.stack();
 const id="pineappleCreamCake",amount=bakery.recipeInputs(id).find(input=>input.id==="cream").qty;
 const need=resource("cream","pantry",amount);
 assert.ok(amount>0);
 assert.ok(tasks.push(need,{view:"bakery-recipe",id},"Pineapple cream cake"));
 assert.equal(guide.route(farm,need).id,"creamery");
 farm.bakery.pantry.cream=amount-1;
 assert.equal(tasks.complete(farm),null);
 farm.bakery.pantry.cream=amount;
 assert.deepEqual(tasks.complete(farm).origin,{view:"bakery-recipe",id});
});

test("milk, eggs and processing ingredients already in stock can be retrieved for a bakery recipe",()=>{
 const farm=estate();
 for(const id of ["milk","eggs","cream"]){
  farm.market.stock[id]=2;
  assert.deepEqual(guide.route(farm,resource(id,"pantry",2)),{view:"retrieve",id,from:"market",to:"pantry"});
  assert.equal(rules.production.transferLivestock(farm,id,"market","pantry",2).count,2);
  assert.equal(guide.route(farm,resource(id,"pantry",2)),null);
 }
});

test("premium recipe requirements navigate to their corresponding facilities",()=>{
 const farm=estate(),recipe="carrotCake";
 const spec=bakery.RECIPES[recipe],original=spec.progression;
 try{
  spec.progression={
   population:100,
   artisanRank:5,
   professionRanks:{creamery:5},
   competencies:{creamery:3},
   services:[{id:"health",level:3,capacity:280}],
   workforce:[{facility:"creamery",topic:"equipment",level:3,count:2}],
   recipes:["applePie"]
  };
  const route=id=>guide.route(farm,{
   type:"recipe-progression",recipe,id,amount:1
  });
  assert.deepEqual(route("population"),{view:"office",tab:"neighborhood"});
  assert.deepEqual(route("artisanRank"),{view:"artisan",id:""});
  assert.deepEqual(route("professionRank:creamery"),{view:"artisan",id:"creamery"});
  assert.deepEqual(route("competency:creamery"),{view:"artisan",id:"creamery"});
  assert.deepEqual(route("serviceLevel:health"),{view:"office",tab:"neighborhood",id:"health"});
  assert.deepEqual(route("serviceCapacity:health"),{view:"office",tab:"neighborhood",id:"health"});
  assert.deepEqual(route("workforce:creamery:equipment:3"),{view:"workforce",id:"creamery"});
  assert.deepEqual(route("recipe:applePie"),{view:"bakery-recipe",id:"applePie"});
  assert.equal(route("unknown"),null);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});

test("premium recipe guidance preserves nested tasks and exact return addresses",()=>{
 const farm=estate(),tasks=guide.stack();
 const parent=bakery.RECIPES.carrotCake;
 const child=bakery.RECIPES.applePie;
 const originalParent=parent.progression;
 const originalChild=child.progression;
 try{
  parent.progression={recipes:["applePie"],artisanRank:5};
  child.progression={artisanRank:3};
  farm.bakery.licenses.applePie=false;
  farm.artisan.xp=0;

  const prerequisite={
   type:"recipe-progression",recipe:"carrotCake",
   id:"recipe:applePie",amount:1
  };
  const mastery={
   type:"recipe-progression",recipe:"applePie",
   id:"artisanRank",amount:1
  };

  assert.ok(tasks.push(prerequisite,
   {view:"bakery-recipe",id:"carrotCake"},"Unlock Apple Pie"));
  assert.equal(guide.progress(farm,prerequisite),0);

  assert.ok(tasks.push(mastery,
   {view:"bakery-recipe",id:"applePie"},"Artisan Mastery"));
  assert.equal(tasks.push(mastery,
   {view:"artisan"},"Duplicate"),false);

  assert.equal(tasks.complete(farm),null);

  farm.artisan.xp=750;
  assert.equal(guide.progress(farm,mastery),1);
  assert.deepEqual(tasks.complete(farm).origin,
   {view:"bakery-recipe",id:"applePie"});

  assert.deepEqual(tasks.top().requirement,prerequisite);
  assert.equal(tasks.complete(farm),null);

  assert.ok(bakery.unlockRecipe(farm,"applePie").ok);
  assert.equal(guide.progress(farm,prerequisite),1);
  assert.equal(guide.route(farm,prerequisite),null);
  assert.deepEqual(tasks.complete(farm).origin,
   {view:"bakery-recipe",id:"carrotCake"});

  assert.equal(tasks.top(),undefined);
 }finally{
  if(originalParent===undefined)delete parent.progression;
  else parent.progression=originalParent;
  if(originalChild===undefined)delete child.progression;
  else child.progression=originalChild;
 }
});
