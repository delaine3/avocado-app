const test=require("node:test");
const assert=require("node:assert/strict");
const farmRules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

function farm(overrides={}){
 return {...farmRules.initial(),market:market.initial(),bakery:bakery.initial(),coins:20000,unlocked:24,harvests:80,...overrides};
}
function open(farm){
 assert.equal(bakery.upgradeBakery(farm).ok,true);
 return farm;
}

test("bakery builds and expands only after progression and protects seed money",()=>{
 const state=farm({coins:4400,unlocked:11,harvests:23});
 assert.equal(bakery.upgradeBakery(state).ok,false);
 state.unlocked=12;state.harvests=24;
 assert.equal(bakery.canUpgradeBakery(state),false);
 state.coins+=farmRules.SEED_COST;
 assert.deepEqual(bakery.nextBakeryUpgrade(state),bakery.BAKERY_TIERS[1]);
 assert.equal(bakery.upgradeBakery(state).spent,4400);
 assert.equal(state.coins,farmRules.SEED_COST);
 state.coins=20000;
 assert.equal(bakery.upgradeBakery(state).ok,false);
 state.unlocked=24;state.harvests=80;
 assert.equal(bakery.upgradeBakery(state).spent,3800);
 assert.equal(bakery.upgradeBakery(state).spent,7600);
 assert.equal(bakery.upgradeBakery(state).ok,false);
 assert.deepEqual(bakery.BAKERY_TIERS.slice(1).map(tier=>tier.slots),[1,2,3,4,6,8,10,12,14,16,18,20,22,24,26,28]);
 assert.equal(state.coins,8600);
});

test("livestock need crop feed, store output, and support animal purchases",()=>{
 const state=farm();
 assert.equal(state.bakery.level,0);
 assert.equal(bakery.upgradeDairy(state).spent,1350);
 assert.equal(bakery.upgradeCoop(state).spent,850);
 assert.equal(bakery.feedAnimals(state,"dairy","carrot").ok,false);
 state.market.stock={carrot:10,corn:10};
 assert.ok(bakery.feedAnimals(state,"dairy","carrot").ok);
 assert.ok(bakery.feedAnimals(state,"coop","corn").ok);
 assert.equal(bakery.feedAnimals(state,"dairy","carrot").ok,false);
 bakery.tick(state,26000);
 assert.deepEqual(state.bakery.pantry,{});
 assert.equal(state.bakery.livestock.dairy.stored,2);
 assert.equal(state.bakery.livestock.coop.stored,3);
 assert.ok(bakery.collectAnimals(state,"dairy").ok);
 assert.equal(state.bakery.pantry.milk,1);
 assert.equal(state.bakery.livestock.dairy.stored,0);
 assert.ok(bakery.buyAnimal(state,"dairy").ok);
 assert.equal(state.bakery.livestock.dairy.animals,2);
 assert.ok(bakery.upgradeDairy(state).ok);
 bakery.tick(state,1);
 bakery.tick(state,22000);
 assert.equal(state.bakery.pantry.milk,1);
 assert.equal(state.bakery.livestock.dairy.stored,0);
 const before=state.bakery.livestock.coop.animals;
 bakery.tick(state,100000000);
 assert.equal(state.bakery.livestock.coop.animals,before);
});

test("purchased livestock automation migrates to equipment used only by paid staff",()=>{
 const old=open(farm({version:13,unlocked:30,farmhouse:2,dayClock:42000}));
 old.bakery.dairyLevel=2;old.bakery.coopLevel=2;
 old.bakery.livestock={dairy:{animals:2,stored:2,automatic:true},coop:{animals:4,stored:3,automatic:true}};
 old.bakery.nextMilkAt=1000;
 old.bakery.staff.coop={hired:true,paidUntil:900000};
 old.market.stock={wheat:12};
 const migrated=farmRules.normalize(old);
 const {bakery:saved}=migrated;
 assert.deepEqual(saved.livestock,{dairy:{animals:2,stored:2,equipment:true},coop:{animals:4,stored:3,equipment:true}});
 assert.equal(saved.nextMilkAt,1000);
 assert.equal(migrated.coins,old.coins);
 assert.equal(migrated.dayClock,70000);
 assert.equal(saved.staff.coop.paidUntil,farmRules.WORKER_DAY_MS);
 assert.equal(bakery.automateAnimals,undefined);
 bakery.tick(migrated,1000);
 assert.equal(saved.pantry.milk,undefined);
 assert.ok(saved.livestock.dairy.stored>2);
 assert.equal(saved.nextMilkAt,0);
 assert.equal(saved.pantry.eggs,1);
 assert.equal(migrated.market.stock.eggs,2);
 assert.equal(saved.nextEggAt-saved.clock,Math.round(bakery.COOP_TIERS[2].intervalMs*.7));
 assert.ok(bakery.collectAnimals(migrated,"dairy").ok);
 assert.ok(bakery.feedAnimals(migrated,"dairy","wheat").ok);
 assert.equal(saved.nextMilkAt-saved.clock,bakery.DAIRY_TIERS[2].intervalMs);
 assert.ok(bakery.hireStaff(migrated,"dairy").ok);
 bakery.tick(migrated,bakery.DAIRY_TIERS[2].intervalMs);
 assert.equal(saved.livestock.dairy.stored,0);
 assert.equal(saved.nextMilkAt-saved.clock,Math.round(bakery.DAIRY_TIERS[2].intervalMs*.7));
 migrated.coins=0;
 migrated.dayClock=farmRules.WORKER_DAY_MS;
 bakery.tick(migrated,bakery.DAIRY_TIERS[2].intervalMs);
 assert.ok(saved.livestock.dairy.stored>0);
 assert.equal(saved.nextMilkAt,0);
 assert.deepEqual(farmRules.normalize(migrated).bakery.livestock,saved.livestock);
});

test("hand processing still supports purchased wheat, farm sugarcane, and dairy stock",()=>{
 const state=open(farm());
 assert.equal(farmRules.hasCrop(state,"wheat"),false);
 assert.equal(bakery.canProcess(state,"flour"),false);
 assert.equal(bakery.buySupply(state,"wheat").spent,72);
 assert.equal(state.bakery.pantry.wheat,8);
 assert.equal(bakery.process(state,"flour").spent,18);
 assert.deepEqual(state.bakery.pantry,{wheat:4,flour:4});
 assert.equal(bakery.process(state,"sugar").ok,false);
 const balance=state.coins;
 state.market.stock={sugarcane:2,carrot:5};
 assert.equal(bakery.process(state,"sugar").ok,false);
 assert.equal(state.coins,balance);
 state.market.stock.sugarcane=4;
 assert.equal(bakery.process(state,"sugar").spent,20);
 assert.deepEqual(state.market.stock,{sugarcane:1,carrot:5});
 assert.equal(state.bakery.pantry.sugar,4);
 assert.equal(bakery.process(state,"butter").ok,false);
 state.bakery.pantry.milk=2;
 assert.equal(bakery.process(state,"butter").spent,22);
 assert.equal(state.bakery.pantry.butter,1);
 assert.equal(state.bakery.pantry.milk,undefined);
});

test("blueberry pie deducts its license, typed input, and production fee exactly",()=>{
 const state=open(farm()),id="blueberryPie",spec=bakery.RECIPES[id];
 assert.equal(bakery.bake(state,id).ok,false);
 const starting=state.coins;
 assert.equal(bakery.unlockRecipe(state,id).spent,2200);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 assert.equal(bakery.unlockRecipe(state,"celebrationCake").ok,false);
 assert.equal(bakery.bake(state,id).ok,false);
 assert.equal(state.coins,starting-2200);
 state.market.stock={blueberry:7,carrot:11};
 state.bakery.pantry={flour:7,sugar:3,butter:2};
 assert.equal(bakery.canBake(state,id),true);
 const result=bakery.bake(state,id);
 assert.equal(result.spent,78);
 assert.equal(result.job.dueAt,spec.bakeMs);
 assert.equal(bakery.bake(state,id).ok,false);
 assert.deepEqual(state.market.stock,{blueberry:1,carrot:11});
 assert.deepEqual(state.bakery.pantry,{flour:4,sugar:1,butter:1});
 assert.equal(state.coins,starting-2200-78);
 assert.equal(bakery.tick(state,spec.bakeMs-1).events.some(event=>event.type==="baked"),false);
 assert.equal(bakery.tick(state,1).events.find(event=>event.type==="baked").count,2);
 assert.deepEqual(state.bakery.products,{blueberryPie:2});
 assert.deepEqual(state.bakery.jobs,[]);
});

test("upgraded ovens bake several paid batches faster without changing existing deadlines",()=>{
 const state=open(farm()),id="carrotCake",spec=bakery.RECIPES[id];
 state.bakery.pantry={flour:20,sugar:20,milk:20,eggs:20};state.market.stock.carrot=30;
 bakery.unlockRecipe(state,id);
 const first=bakery.bake(state,id);
 assert.equal(first.job.dueAt,spec.bakeMs);
 assert.equal(bakery.upgradeBakery(state).ok,true);
 const second=bakery.bake(state,id);
 assert.equal(second.job.dueAt,Math.round(spec.bakeMs*.8));
 const balance=state.coins;
 assert.equal(bakery.bake(state,id).ok,false);
 assert.equal(state.coins,balance);
 bakery.tick(state,second.job.dueAt);
 assert.equal(state.bakery.products[id],2);
 assert.deepEqual(state.bakery.jobs,[first.job]);
 bakery.tick(state,first.job.dueAt-second.job.dueAt);
 assert.equal(state.bakery.products[id],4);
});

test("kitchen batches use independent oven slots and survive reopening before unloading and serving",()=>{
 let state=open(farm());
 assert.equal(bakery.upgradeBakery(state).ok,true);
 assert.equal(bakery.unlockRecipe(state,"carrotCake").ok,true);
 assert.equal(bakery.unlockRecipe(state,"blueberryPie").ok,true);
 state.market.stock={carrot:5,blueberry:6};
 state.bakery.pantry={flour:5,sugar:4,butter:1,milk:1,eggs:2};
 const initialCoins=state.coins;
 const cake=bakery.placeBake(state,"carrotCake",1);
 assert.ok(cake.ok);
 assert.equal(bakery.placeBake(state,"blueberryPie",1).ok,false);
 assert.equal(bakery.placeBake(state,"blueberryPie",2).ok,false);
 assert.equal(state.market.stock.blueberry,6);
 const pie=bakery.placeBake(state,"blueberryPie",0);
 assert.ok(pie.ok);
 assert.deepEqual(state.bakery.pantry,{});
 assert.deepEqual(state.market.stock,{});
 assert.equal(state.coins,initialCoins-cake.spent-pie.spent);
 assert.equal(bakery.unloadBake(state,cake.job.id).ok,false);
 state.bakery.orders=[{id:1,customer:0,items:{blueberryPie:2},createdAt:0,dueAt:120000}];
 bakery.tick(state,6000);
 assert.ok(bakery.tendBake(state,cake.job.id).ok);
 state=farmRules.normalize(JSON.parse(JSON.stringify(state)));
 assert.deepEqual(state.bakery.jobs.map(job=>[job.slot,job.recipe,job.manual,job.tended]),
  [[1,"carrotCake",true,true],[0,"blueberryPie",true,undefined]]);
 assert.equal(bakery.tick(state,15000).events.filter(event=>event.type==="oven-ready").length,2);
 assert.equal(bakery.tick(state,1).events.filter(event=>event.type==="oven-ready").length,0);
 state=farmRules.normalize(state);
 assert.equal(state.bakery.jobs.every(job=>job.ready),true);
 assert.equal(bakery.canServe(state,1),false);
 assert.equal(bakery.unloadBake(state,pie.job.id).count,2);
 assert.equal(bakery.unloadBake(state,pie.job.id).ok,false);
 assert.equal(bakery.canServe(state,1),true);
 const {reward}=state.bakery.orders[0],before=state.coins;
 assert.equal(bakery.serve(state,1).earned,reward);
 assert.equal(state.coins,before+reward);
 assert.equal(state.ledger["day-1"].revenue,reward);
 assert.equal(bakery.serve(state,1).ok,false);
 assert.equal(state.bakery.jobs[0].slot,1);
});

test("paid bakers unload kitchen trays and serve the existing orders",()=>{
 const state=open(farm({farmhouse:2}));
 assert.ok(bakery.unlockRecipe(state,"carrotCake").ok);
 state.market.stock={carrot:5};
 state.bakery.pantry={flour:2,sugar:2,milk:1,eggs:2};
 assert.ok(bakery.hireStaff(state,"baker").ok);
 state.bakery.orders=[{id:1,items:{carrotCake:2},dueAt:99999,reward:400}];
 state.bakery.nextOrderAt=99999;
 const {job}=bakery.placeBake(state,"carrotCake",0);
 const unloaded=bakery.tick(state,job.dueAt).events.find(event=>event.type==="staff-unloaded");
 assert.equal(unloaded.recipe,"carrotCake");
 assert.equal(state.bakery.products.carrotCake,2);
 assert.equal(state.bakery.jobs.length,0);
 const sale=bakery.tick(state,14000).events.find(event=>event.type==="staff-served");
 assert.equal(sale.earned,400);
 assert.equal(state.bakery.products.carrotCake,undefined);
 assert.equal(state.bakery.orders.length,0);
});

test("walk-ins reserve existing finished stock ahead of wholesale, then pay exactly once",()=>{
 const state=open(farm());
 bakery.upgradeBakery(state);
 bakery.unlockRecipe(state,"carrotCake");
 bakery.unlockRecipe(state,"blueberryPie");
 assert.equal(bakery.tick(state,1).events.some(event=>event.type==="arrival"),false);
 state.bakery.products={blueberryPie:16};
 const first=bakery.tick(state,3000).events.find(event=>event.type==="arrival").order;
 assert.deepEqual(first.items,{blueberryPie:1});
 const reserved=first.items.blueberryPie;
 assert.equal(bakery.wholesaleDetails(state).items.blueberryPie,16-reserved);
 const quote=bakery.wholesaleDetails(state),balance=state.coins;
 assert.equal(bakery.wholesale(state).earned,quote.earned);
 assert.equal(state.bakery.products.blueberryPie,reserved);
 const sale=bakery.serve(state,String(first.id));
 assert.equal(sale.earned,first.reward);
 assert.equal(state.coins,balance+quote.earned+first.reward);
 assert.equal(bakery.serve(state,first.id).ok,false);
});

test("a bakery save restores in-flight recipes, dairy progress, and pending orders",()=>{
 const state=open(farm());
 bakery.upgradeDairy(state);bakery.upgradeCoop(state);
 state.market.stock.carrot=2;
 bakery.feedAnimals(state,"dairy","carrot");bakery.feedAnimals(state,"coop","carrot");
 bakery.unlockRecipe(state,"blueberryPie");
 state.market.stock.blueberry=8;
 state.bakery.pantry={flour:5,sugar:4,butter:3};
 bakery.bake(state,"blueberryPie");
 bakery.tick(state,13000);
 const json=JSON.parse(JSON.stringify(state.bakery));
 const restored=bakery.normalize({...json,products:{moonCake:4},licenses:{...json.licenses,celebrationCake:true}});
 assert.deepEqual(restored,json);
 state.bakery=restored;
 bakery.tick(state,10000);
 assert.equal(state.bakery.products.blueberryPie,2);
 assert.equal(state.bakery.livestock.coop.stored,3);
 assert.equal(state.bakery.pantry.milk,undefined);
 bakery.tick(state,3000);
 assert.equal(state.bakery.livestock.dairy.stored,2);
 assert.deepEqual(bakery.normalize({level:0,products:{blueberryPie:500}}),bakery.initial());
});

test("v10 livestock keep upgrades, animals, pantry and their pending batch",()=>{
 const current=farm(),old={...current,version:10,carrier:4,trailers:3,loaded:100,loadedByCrop:{carrot:100},
  bakery:{level:2,dairyLevel:3,coopLevel:2,clock:6000,nextMilkAt:7000,nextEggAt:7500,pantry:{milk:5,eggs:4}}};
 const state=farmRules.normalize(old);
 assert.equal(state.version,21);
 assert.equal(state.loaded,100);
 assert.equal(state.bakery.dairyLevel,3);
 assert.equal(state.bakery.coopLevel,2);
 assert.equal(state.bakery.livestock.dairy.animals,3);
 assert.equal(state.bakery.livestock.coop.animals,4);
 assert.deepEqual(state.bakery.pantry,{milk:5,eggs:4});
 bakery.tick(state,1500);
 assert.ok(state.bakery.livestock.dairy.stored>0);
 assert.equal(state.bakery.pantry.milk,5);
});


test("full animal storage stops new feeding and collection respects pantry room",()=>{
 const state=open(farm());
 bakery.upgradeCoop(state);
 const {tier}=bakery.livestockInfo(state,"coop");
 state.market.stock.corn=10;
 state.bakery.livestock.coop.stored=tier.capacity-1;
 assert.ok(bakery.feedAnimals(state,"coop","corn").ok);
 bakery.tick(state,tier.intervalMs);
 assert.equal(state.bakery.livestock.coop.stored,tier.capacity);
 assert.equal(bakery.feedAnimals(state,"coop","corn").ok,false);
 assert.equal(state.market.stock.corn,9);
 state.bakery.pantry.eggs=119;
 assert.ok(bakery.collectAnimals(state,"coop").ok);
 assert.equal(state.bakery.pantry.eggs,120);
 assert.equal(state.bakery.livestock.coop.stored,0);
 assert.equal(state.market.stock.eggs,tier.capacity-1);
});

test("the shared bake estimate matches the occupied oven's timer with equipment modifiers",()=>{
 const state=open(farm());
 const recipe="carrotCake";
 state.bakery.licenses[recipe]=true;
 state.market.stock.carrot=20;
 state.bakery.pantry={flour:20,sugar:20,milk:20,eggs:20};
 const normal=bakery.bakeDuration(state,recipe);
 state.operations.equipment["oven:0"]={wear:72,grade:0,age:0};
 const worn=bakery.bakeDuration(state,recipe);
 assert.ok(worn>normal);
 const result=bakery.bake(state,recipe);
 assert.ok(result.ok);
 assert.equal(result.job.dueAt-result.job.startedAt,worn);
});

test("cross-trained workshop floater ignores bakery recipes and still produces valid factory goods",()=>{
 const state=farm({unlocked:48,farmhouse:6,coins:200000});
 state.bakery.level=5;
 state.bakery.factories.mill.tier=1;
 assert.ok(bakery.hireStaff(state,"processor").ok);
 const worker=state.bakery.staff.processor;
 worker.skills=["celebrationCake","carrotCake","flour"];
 state.market.stock.wheat=50;
 state.bakery.pantry.wheat=50;
 const work=bakery.operatorWork(state,"processor");
 assert.equal(work.product,"flour");
 assert.equal(work.ready,true);
 assert.doesNotThrow(()=>bakery.tick(state,250,state.dayClock));
 assert.ok(state.bakery.factories.mill.jobs.some(job=>job.product==="flour"));
 assert.equal(bakery.processingBlock(state,"celebrationCake").reason,"Not a factory product");
});

test("late bakery expansions reach twenty-eight independent ovens and preserve saved jobs",()=>{
 let state=open(farm({coins:3000000,unlocked:48,harvests:750}));
 const id="carrotCake";
 assert.ok(bakery.unlockRecipe(state,id).ok);
 for(const capacity of [2,3,4,6,8,10,12,14,16,18,20,22,24,26,28]){
  assert.ok(bakery.upgradeBakery(state).ok);
  assert.equal(bakery.freeOvens(state).length,capacity);
 }
 assert.equal(bakery.nextBakeryUpgrade(state),null);
 assert.equal(bakery.upgradeBakery(state).ok,false);
 state.market.stock={carrot:300};
 state.bakery.pantryLevel=2;
 state.bakery.pantry={flour:300,sugar:300,milk:300,eggs:300};
 for(let slot=0;slot<28;slot++){
  const result=bakery.placeBake(state,id,slot);
  assert.ok(result.ok,result.message);
  assert.equal(result.job.slot,slot);
  assert.equal(bakery.ovenWindow(state.bakery,result.job).shutoff,true);
 }
 assert.equal(bakery.placeBake(state,id,28).ok,false);
 state=farmRules.normalize(JSON.parse(JSON.stringify(state)));
 assert.equal(state.bakery.level,bakery.BAKERY_TIERS.length-1);
 assert.deepEqual(state.bakery.jobs.map(job=>job.slot),Array.from({length:28},(_,i)=>i));
 assert.equal(bakery.freeOvens(state).length,0);
 assert.equal(bakery.ovenWindow(state.bakery,state.bakery.jobs[27]).shutoff,true);
 state.bakery.clock=Math.max(...state.bakery.jobs.map(job=>job.dueAt));
 for(const job of [...state.bakery.jobs])assert.ok(bakery.unloadBake(state,job.id).ok);
 assert.equal(state.bakery.products[id],28*bakery.RECIPES[id].yield);
 assert.equal(bakery.freeOvens(state).length,28);
});


for(const [id,level,license,fee,crops,ingredients,yieldCount] of [
 ["applePie",4,2200,78,{apple:6},{flour:3,sugar:2,butter:1},2],
 ["cherryLatticePie",4,3600,110,{cherry:6},{flour:3,sugar:2,butter:2},3],
 ["appleRoseTart",4,9800,235,{apple:8},{flour:4,sugar:3,butter:2,cream:2,eggs:2},3]
]){
 test(id+" consumes exact ingredients and preserves finished goods through saves",()=>{
  let state=open(farm({coins:100000,unlocked:40,harvests:150}));
  for(let tier=1;tier<level;tier++){
   assert.equal(bakery.unlockRecipe(state,id).ok,false);
   assert.equal(bakery.upgradeBakery(state).ok,true);
  }
  const starting=state.coins;
  assert.equal(bakery.bake(state,id).ok,false);
  assert.equal(bakery.unlockRecipe(state,id).spent,license);
  assert.equal(bakery.unlockRecipe(state,id).ok,false);
  assert.equal(bakery.bake(state,id).ok,false);
  state.market.stock={...crops,carrot:11};
  state.bakery.pantry={...ingredients};
  assert.equal(bakery.canBake(state,id),true);
  const result=bakery.bake(state,id);
  assert.equal(result.ok,true);
  assert.equal(result.spent,fee);
  assert.equal(state.coins,starting-license-fee);
  assert.deepEqual(state.market.stock,{carrot:11});
  assert.deepEqual(state.bakery.pantry,{});
  state=farmRules.normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(state.bakery.jobs.length,1);
  assert.equal(state.bakery.jobs[0].recipe,id);
  const remaining=state.bakery.jobs[0].dueAt-state.bakery.clock;
  assert.ok(remaining>0);
  assert.equal(bakery.tick(state,remaining-1).events.some(event=>event.type==="baked"),false);
  assert.equal(bakery.tick(state,1).events.find(event=>event.type==="baked").count,yieldCount);
  assert.equal(state.bakery.products[id],yieldCount);
  assert.equal(state.market.stock[id]||0,0);
  assert.deepEqual(state.bakery.jobs,[]);
  state=farmRules.normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(state.bakery.products[id],yieldCount);
  assert.equal(state.market.stock[id]||0,0);
 });
}


test("recipe requirements agree with licence eligibility and protect seed reserves",()=>{
 const state=farm(),id="carrotCake",spec=bakery.RECIPES[id];
 const requirement=key=>bakery.recipeRequirements(state,id).find(item=>item.id===key);
 const agrees=()=>assert.equal(
  bakery.canUnlockRecipe(state,id),
  bakery.recipeRequirements(state,id).every(item=>item.met)
 );

 assert.equal(requirement("bakeryLevel").met,false);
 assert.equal(requirement("bakeryLevel").target,spec.level);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 agrees();

 open(state);
 const reserve=farmRules.seedReserve(state);
 state.coins=spec.licensePrice+reserve-1;

 assert.equal(requirement("gold").met,false);
 assert.equal(requirement("gold").current,state.coins);
 assert.equal(requirement("gold").target,spec.licensePrice+reserve);
 const before=JSON.stringify(state);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 assert.equal(JSON.stringify(state),before);
 agrees();

 state.coins++;
 const ready=JSON.stringify(state);
 assert.equal(bakery.canUnlockRecipe(state,id),true);
 agrees();
 assert.equal(JSON.stringify(state),ready);

 assert.equal(bakery.unlockRecipe(state,id).spent,spec.licensePrice);
 assert.equal(state.coins,reserve);
 assert.equal(requirement("licence").met,false);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 assert.equal(state.coins,reserve);
 agrees();
});

test("unknown recipes cannot be purchased through the requirements evaluator",()=>{
 const state=open(farm()),id="nonexistentRecipe";
 const before=JSON.stringify(state);
 assert.deepEqual(bakery.recipeRequirements(state,id),[]);
 assert.equal(bakery.canUnlockRecipe(state,id),false);
 assert.equal(bakery.unlockRecipe(state,id).ok,false);
 assert.equal(JSON.stringify(state),before);
});


test("premium recipe licences enforce population, mastery and competency requirements",()=>{
 const state=open(farm()),id="carrotCake",spec=bakery.RECIPES[id];
 const original=spec.progression;
 try{
  spec.progression={
   population:225,
   artisanRank:8,
   professionRanks:{bakery:7,creamery:5},
   competencies:{bakery:3,creamery:2}
  };
  const requirement=key=>bakery.recipeRequirements(state,id).find(item=>item.id===key);

  assert.equal(requirement("population").current,0);
  assert.equal(requirement("population").met,false);
  assert.equal(requirement("artisanRank").current,1);
  assert.equal(requirement("professionRank:bakery").current,1);
  assert.equal(requirement("competency:bakery").current,0);

  state.artisan.xp=12000;
  state.artisan.professions.bakery={xp:8000,level:3};
  state.artisan.professions.creamery={xp:3000,level:2};

  for(const key of ["artisanRank","professionRank:bakery","professionRank:creamery","competency:bakery","competency:creamery"]){
   assert.equal(requirement(key).met,true,key);
  }

  const before=JSON.stringify(state);
  assert.equal(bakery.canUnlockRecipe(state,id),false);
  assert.equal(bakery.unlockRecipe(state,id).ok,false);
  assert.equal(JSON.stringify(state),before);

  delete spec.progression.population;

  for(const [record,key,field] of [
   [state.artisan,"artisanRank","xp"],
   [state.artisan.professions.bakery,"professionRank:bakery","xp"],
   [state.artisan.professions.creamery,"professionRank:creamery","xp"],
   [state.artisan.professions.bakery,"competency:bakery","level"],
   [state.artisan.professions.creamery,"competency:creamery","level"]
  ]){
   record[field]--;
   assert.equal(requirement(key).met,false,key);
   assert.equal(bakery.canUnlockRecipe(state,id),false,key);
   record[field]++;
   assert.equal(requirement(key).met,true,key);
  }

  assert.equal(bakery.canUnlockRecipe(state,id),true);
  const coins=state.coins;
  assert.equal(bakery.unlockRecipe(state,id).ok,true);
  assert.equal(state.coins,coins-spec.licensePrice);
  assert.equal(state.bakery.licenses[id],true);
 }finally{
  if(original===undefined)delete spec.progression;
  else spec.progression=original;
 }
});


test("all eight premium pastries have valid progression and saved production",()=>{
 const ids=[
  "blueberryCrumbleMuffin","mixedBerryMuffin","caramelDoughnut",
  "caramelCupcake","chocolateChipMuffin","chocolateCupcake",
  "caramelAppleCupcake","chocolateGanacheTart"
 ];
 const prices=[250000,350000,450000,550000,650000,800000,1100000,1500000];
 const recipes=Object.keys(bakery.RECIPES);
 assert.equal(recipes.filter(id=>!id.endsWith("SweetsTart")).length,41);
 assert.equal(recipes.length,46);
 for(const [index,id] of ids.entries()){
  let state=open(farm({coins:10000000,unlocked:48,harvests:150}));
  state.bakery.level=5;
  const spec=bakery.RECIPES[id];
  assert.equal(spec.licensePrice,prices[index],id);
  assert.equal(spec.progression.population,100+index*25,id);
  const requirements=bakery.recipeRequirements(state,id);
  assert.ok(requirements.length>=6,id);
  assert.ok(requirements.every(item=>!item.message?.startsWith("Invalid")),id);
  assert.equal(bakery.canUnlockRecipe(state,id),false,id);
  const before=state.coins;
  assert.equal(bakery.unlockRecipe(state,id).ok,false,id);
  assert.equal(state.coins,before,id);
  assert.equal(bakery.bake(state,id).ok,false,id);

  // Isolate production from licence eligibility.
  state.bakery.licenses[id]=true;
  state.market.stock={...spec.crops};
  state.bakery.pantry={...spec.ingredients};
  assert.equal(bakery.canBake(state,id),true,id);
  const result=bakery.bake(state,id);
  assert.equal(result.ok,true,id);
  assert.equal(result.spent,spec.bakeFee,id);
  assert.equal(state.coins,before-spec.bakeFee,id);
  assert.deepEqual(state.market.stock,{},id);
  assert.deepEqual(state.bakery.pantry,{},id);

  state=farmRules.normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(state.bakery.licenses[id],true,id);
  assert.equal(state.bakery.jobs[0].recipe,id);
  const remaining=state.bakery.jobs[0].dueAt-state.bakery.clock;
  assert.ok(remaining>0,id);
  const event=bakery.tick(state,remaining).events.find(event=>event.type==="baked");
  assert.equal(event?.count,spec.yield,id);
 }
});

for(const [id,build,cost] of [["dairy",bakery.upgradeDairy,1350],["coop",bakery.upgradeCoop,850]]){
 test(id+" can operate alone and survive a save without the Bakery",()=>{
  const state=farm({coins:0,farmhouse:4});
  assert.equal(build(state).ok,false);
  state.coins=20000;
  assert.ok(build(state).ok);
  assert.equal(state.coins,20000-cost);
  assert.ok(bakery.hireStaff(state,id).ok);
  const saved=farmRules.normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(saved.bakery.level,0);
  assert.equal(saved.bakery[id+"Level"],1);
  assert.equal(saved.bakery.livestock[id].animals,state.bakery.livestock[id].animals);
  assert.ok(saved.bakery.staff[id].hired);
  const before=saved.bakery.clock;
  bakery.tick(saved,1000);
  assert.equal(saved.bakery.clock,before+1000);
 });
}
