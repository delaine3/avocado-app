const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const rules=require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

const NOW=1000;
function estate(level=3){
 return {...rules.initial(),coins:200000,unlocked:48,harvests:160,
  farmhouse:rules.HOUSE_TIERS.length-1,bakery:{...bakery.initial(),level}};
}

test("livestock taps and fence collisions are confined to the Golden Acre yard",()=>{
 const window={SunpatchSimple:rules,matchMedia:()=>({matches:false})};
 const source=readFileSync(require.resolve("../public/games/sunpatch-simple/expansions-scene.js"),"utf8");
 runInNewContext(source,{window});
 const {ExpansionScenery,anchors,livestockField}=window.SunpatchExpansionScene;
 assert.equal(rules.FIELDS[livestockField].name,"Golden Acre");
 const scenery=Object.create(ExpansionScenery.prototype);
 const sprite=(visible=false)=>({visible,getBounds:()=>({contains:()=>false})});
 scenery.yard={visible:false};
 scenery.livestockOpen=true;
 scenery.dairy={sprite:sprite()};scenery.coop={sprite:sprite()};
 scenery.indicators={dairy:sprite(),coop:sprite()};
 scenery.cows=[];scenery.hens=[];
 scenery.house={main:sprite(),wings:[]};scenery.bakeryLabel=sprite();
 const farm=estate();
 farm.bakery.dairyLevel=farm.bakery.coopLevel=2;
 for(const id of ["dairy","coop"]){
  const {x,y}=anchors[id];
  assert.equal(scenery.hit(x,y+70),id);
  assert.equal(scenery.blocked(farm,x,y-20),true);
  assert.equal(scenery.blocked(farm,x,445),false,"gate stays open");
  assert.equal(scenery.blocked(farm,x+45,445),true,"fence next to gate blocks movement");
  assert.equal(scenery.blocked(farm,x,550),false,"through road stays open");
 }
 for(const [x,y] of [[1790,282],[431,230]]){
  assert.equal(scenery.hit(x,y),null);
  assert.equal(scenery.blocked(farm,x,y),false);
 }
 scenery.livestockOpen=false;
 farm.unlocked=rules.FIELDS[livestockField].start;
 assert.equal(scenery.hit(anchors.dairy.x,anchors.dairy.y+70),null);
 assert.equal(scenery.blocked(farm,anchors.dairy.x+45,445),false);
});

test("flour mill draws from delivered wheat first and queues subsequent batches",()=>{
 const farm=estate();
 farm.market.stock={wheat:6};
 farm.bakery.pantry={wheat:8};
 assert.equal(bakery.canStartProcess(farm,"flour"),false);
 assert.equal(bakery.upgradeFactory(farm,"mill").ok,true);
 const first=bakery.startProcess(farm,"flour",NOW);
 assert.equal(first.job.count,5);
 assert.equal(first.spent,18);
 assert.equal(farm.market.stock.wheat,2);
 assert.equal(farm.bakery.pantry.wheat,8);
 assert.equal(farm.bakery.pantry.flour,undefined);
 assert.equal(bakery.startProcess(farm,"flour",NOW).ok,false);
 assert.equal(bakery.upgradeFactory(farm,"mill").ok,true);
 const next=bakery.startProcess(farm,"flour",NOW);
 assert.equal(next.job.count,6);
 assert.equal(next.job.startedAt,first.job.dueAt);
 assert.ok(next.job.dueAt-next.job.startedAt<first.job.dueAt);
 assert.equal(farm.market.stock.wheat,undefined);
 assert.equal(farm.bakery.pantry.wheat,6);
 const backup=rules.normalize(JSON.parse(JSON.stringify(farm)),NOW);
 assert.deepEqual(backup.bakery.factories.mill.jobs,[first.job,next.job]);
 const events=bakery.tick(backup,next.job.dueAt,NOW).events;
 assert.deepEqual(events.filter(event=>event.type==="processed").map(event=>event.count),[5,6]);
 assert.equal(backup.bakery.pantry.flour,5);
 assert.equal(backup.market.stock.flour,6);
 assert.equal(backup.bakery.factories.mill.jobs.length,0);
});

test("sugarworks, grain mill and creamery create separate resources with fee, storage and recipe checks",()=>{
 const farm=estate();
 farm.market.stock={sugarcane:3,corn:3};
 farm.bakery.pantry.milk=6;
 for(const facility of ["sugarworks","mill","creamery"])assert.ok(bakery.upgradeFactory(farm,facility).ok);
 assert.ok(bakery.upgradeFactory(farm,"creamery").ok);
 assert.equal(bakery.process(farm,"cornmeal").ok,false);
 const inputs=[["sugar",5],["cornmeal",4],["butter",3],["cream",4]];
 for(const [product,count] of inputs)assert.equal(bakery.startProcess(farm,product,NOW,false,undefined,"pantry").job.count,count);
 assert.deepEqual(farm.market.stock,{});
 assert.equal(farm.bakery.pantry.milk,undefined);
 bakery.tick(farm,40000,NOW);
 for(const [product,count] of inputs)assert.equal(farm.bakery.pantry[product],count);
 assert.equal(bakery.upgradePantry(farm).ok,true);
 assert.equal(bakery.pantryCapacity(farm),220);
 assert.equal(bakery.unlockRecipe(farm,"cornbread").ok,true);
 farm.bakery.pantry.flour=2;farm.bakery.pantry.milk=3;
 const result=bakery.bake(farm,"cornbread",NOW);
 assert.equal(result.ok,true);
 assert.equal(farm.bakery.pantry.cornmeal,1);
});

test("reserved factory output prevents overfilling the pantry",()=>{
 const farm=estate();
 farm.bakery.pantry={wheat:8,flour:114};
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.startProcess(farm,"flour",NOW,false,undefined,"pantry").ok);
 assert.equal(bakery.canProcess(farm,"flour"),false);
 assert.equal(bakery.process(farm,"flour").ok,false);
 assert.equal(bakery.startProcess(farm,"flour",NOW,false,undefined,"pantry").ok,false);
 bakery.tick(farm,20000,NOW);
 assert.equal(farm.bakery.pantry.flour,120);
 assert.equal(farm.bakery.pantry.wheat,4);
});

test("care specialists share bunks with relief workers and respect paid shifts",()=>{
 const farm=estate();
 farm.farmhouse=1;
 assert.ok(bakery.upgradeDairy(farm).ok);
 assert.ok(bakery.upgradeCoop(farm).ok);
 assert.ok(rules.hireRelief(farm,0,NOW).ok);
 assert.ok(rules.hireRelief(farm,1,NOW).ok);
 assert.equal(bakery.hireStaff(farm,"dairy",NOW).ok,false);
 assert.ok(rules.dismissRelief(farm,0).ok);
 assert.ok(bakery.hireStaff(farm,"dairy",NOW).ok);
 assert.equal(bakery.hireStaff(farm,"coop",NOW).ok,false);
 farm.market.stock.wheat=4;
 bakery.tick(farm,100,NOW);
 assert.equal(farm.market.stock.wheat,3);
 assert.ok(farm.bakery.nextMilkAt>0);
 bakery.tick(farm,26000,NOW+1000);
 assert.equal(farm.bakery.pantry.milk,1);
 assert.equal(farm.bakery.livestock.dairy.equipment,false);
 assert.equal(farm.bakery.livestock.coop.stored,0);
 const overdue=NOW+rules.WORKER_DAY_MS*5;
 farm.dayClock=overdue;
 farm.coins=rules.SEED_COST;
 assert.equal(bakery.staffStatus(farm,"dairy",overdue),"unpaid");
 const unpaid=bakery.tick(farm,26000,overdue);
 assert.equal(unpaid.events.some(event=>event.type==="staff-paid"),false);
 assert.equal(farm.bakery.pantry.milk,1);
 assert.equal(farm.bakery.livestock.dairy.stored,2);
 farm.coins+=500;
 assert.ok(bakery.tick(farm,100,overdue).events.some(event=>event.type==="staff-paid"));
 assert.equal(farm.bakery.pantry.milk,2);
 assert.equal(farm.market.stock.milk,2);
 assert.equal(farm.ledger[rules.ledgerDay(farm)].wages,bakery.STAFF.dairy.dailyWage);
 assert.equal(farm.bakery.staff.dairy.paidUntil,rules.dayEnd(overdue));
 assert.equal(bakery.tick(farm,100,overdue).events.some(event=>event.type==="staff-paid"),false);
});

test("staff process only assigned batches and a baker can fulfill a real queued order",()=>{
 const farm=estate();
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.hireStaff(farm,"processor",NOW).ok);
 assert.ok(bakery.hireStaff(farm,"baker",NOW).ok);
 assert.ok(bakery.assignStaff(farm,"processor","flour",5).ok);
 assert.ok(bakery.unlockRecipe(farm,"blueberryPie").ok);
 assert.ok(bakery.assignStaff(farm,"baker","blueberryPie").ok);
 farm.market.stock={wheat:16,blueberry:6};
 farm.bakery.pantry={sugar:2,butter:1,flour:1};
 bakery.tick(farm,1500,NOW);
 assert.equal(farm.bakery.factories.mill.jobs.length,1);
 bakery.tick(farm,12000,NOW);
 assert.equal(farm.bakery.jobs.length,1);
 assert.equal(farm.bakery.pantry.flour,undefined);
 assert.equal(farm.bakery.factories.mill.jobs.length,1);
 const reward=farm.bakery.orders[0].reward;
 const events=[];
 for(let i=0;i<45&&!events.some(event=>event.type==="staff-served"&&event.earned===reward);i++)
  events.push(...bakery.tick(farm,1000,NOW).events);
 assert.ok(events.some(event=>event.type==="staff-served"&&event.earned===reward));
 assert.equal(farm.bakery.sold,1);
 assert.equal(rules.housingUsed(farm),2);
});

test("late bakery tiers unlock pineapple recipes and optional oven tending survives loading",()=>{
 const farm=estate();
 assert.ok(bakery.upgradeBakery(farm).ok);
 assert.ok(bakery.upgradeBakery(farm).ok);
 assert.equal(bakery.BAKERY_TIERS[farm.bakery.level].slots,6);
 assert.ok(bakery.unlockRecipe(farm,"pineappleCreamCake").ok);
 farm.market.stock.pineapple=10;
 farm.bakery.pantry={flour:4,cream:4,butter:2,eggs:3,sugar:4};
 const batch=bakery.bake(farm,"pineappleCreamCake",NOW).job;
 assert.equal(bakery.bakeStage(farm.bakery,batch).label,"Proofing");
 assert.equal(bakery.tendBake(farm,batch.id).ok,false);
 bakery.tick(farm,Math.ceil(batch.dueAt*.4),NOW);
 assert.equal(bakery.bakeStage(farm.bakery,batch).readyToTend,true);
 const before=batch.dueAt;
 assert.ok(bakery.tendBake(farm,batch.id).ok);
 assert.ok(batch.dueAt<before);
 assert.equal(bakery.tendBake(farm,batch.id).ok,false);
 const restored=rules.normalize(JSON.parse(JSON.stringify(farm)),NOW);
 assert.deepEqual(restored.bakery.jobs,[batch]);
 bakery.tick(restored,batch.dueAt-restored.bakery.clock,NOW);
 assert.equal(restored.bakery.products.pineappleCreamCake,3);
});

test("premium bakery customers buy licensed estate goods at a higher price",()=>{
 const farm=estate(4);
 assert.ok(bakery.unlockRecipe(farm,"pineappleTart").ok);
 farm.bakery.pantry.chocolate=4; // Brownies require chocolate before customers can order.
 farm.bakery.nextOrderId=7;
 const order=bakery.tick(farm,100,NOW).events.find(event=>event.type==="arrival").order;
 assert.equal(order.kind,"premium");
 assert.deepEqual(order.items,{pineappleTart:4});
 assert.equal(order.reward,Math.ceil(4*bakery.RECIPES.pineappleTart.unitValue*1.65));
 assert.equal(bakery.canServe(farm,order.id),false);
 farm.bakery.products.pineappleTart=4;
 assert.equal(bakery.serve(farm,order.id,NOW).earned,order.reward);
 assert.equal(farm.ledger[rules.ledgerDay(farm)].revenue,order.reward);
});


for(const [id,yieldCount] of [
 ["applePie",2],
 ["cherryLatticePie",3],
 ["appleRoseTart",3]
]){
 test(id+" supports assigned employee production",()=>{
  const farm=estate(5);
  assert.ok(bakery.hireStaff(farm,"baker",NOW).ok);
  assert.ok(bakery.unlockRecipe(farm,id).ok);
  assert.ok(bakery.assignStaff(farm,"baker",id).ok);
  for(const input of bakery.recipeInputs(id)){
   rules.production.stock(farm,input.from)[input.id]=input.qty;
  }
  bakery.tick(farm,1500,NOW);
  assert.equal(farm.bakery.jobs.length,1);
  assert.equal(farm.bakery.jobs[0].recipe,id);
  assert.deepEqual(farm.bakery.pantry,{});
  assert.deepEqual(farm.market.stock,{});
  for(let i=0;i<60&&farm.bakery.jobs.length;i++){
   bakery.tick(farm,1000,NOW);
  }
  assert.equal(farm.bakery.jobs.length,0);
  assert.equal(farm.bakery.products[id],yieldCount);
  assert.equal(rules.production.stockBalance(farm,"market",id).total,0);
 });
}
