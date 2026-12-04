/* Bakery construction, ingredient production, recipes, and customer orders. */
(function(root){
"use strict";
const rules=typeof module==="object"&&module.exports?require("./core.js"):root.SunpatchSimple;

const production=rules.production;
const BAKERY_TIERS=[null,
 {name:"Sunpatch Bakery",price:4400,beds:12,harvests:24,slots:1,bakeMultiplier:1,orderLimit:2},
 {name:"Stone Oven Bakery",price:3800,beds:16,harvests:36,slots:2,bakeMultiplier:.8,orderLimit:3},
 {name:"Grand Bakehouse",price:7600,beds:22,harvests:56,slots:3,bakeMultiplier:.64,orderLimit:4},
 {name:"Orchard Patisserie",price:15200,beds:28,harvests:86,slots:4,bakeMultiplier:.53,orderLimit:5},
 {name:"Sunpatch Confectionery",price:28500,beds:40,harvests:130,slots:6,bakeMultiplier:.42,orderLimit:6}
];
const DAIRY_TIERS=[null,
 {name:"Dairy paddock",price:1350,quantity:2,intervalMs:26000,capacity:12},
 {name:"Two-cow dairy",price:2750,quantity:3,intervalMs:22000,capacity:24},
 {name:"Creamery",price:5200,quantity:5,intervalMs:17000,capacity:40},
 {name:"Estate dairy",price:17800,quantity:8,intervalMs:17000,capacity:65,staff:2},
 {name:"Orchard dairy barn",price:32700,quantity:12,intervalMs:15500,capacity:100,staff:2}
];
const COOP_TIERS=[null,
 {name:"Henhouse",price:850,quantity:3,intervalMs:22000,capacity:15},
 {name:"Laying flock",price:2100,quantity:5,intervalMs:16000,capacity:30},
 {name:"Large henhouse",price:9200,quantity:7,intervalMs:16000,capacity:48,staff:2},
 {name:"Poultry barn",price:18800,quantity:10,intervalMs:15000,capacity:74,staff:2},
 {name:"Estate poultry yard",price:33200,quantity:14,intervalMs:13500,capacity:104,staff:2}
];
const LIVESTOCK={
 dairy:{label:"Dairy",animal:"Cow",icon:"🐄",product:"milk",level:"dairyLevel",due:"nextMilkAt",tiers:DAIRY_TIERS,
  starter:1,limits:[0,2,3,5,7,9],legacy:[0,1,2,3,5,7],animalPrice:950,equipmentName:"Milking station",feed:["wheat","corn","carrot"]},
 coop:{label:"Chicken coop",animal:"Hen",icon:"🐔",product:"eggs",level:"coopLevel",due:"nextEggAt",tiers:COOP_TIERS,
  starter:2,limits:[0,4,8,10,12,16],legacy:[0,2,4,6,8,10],animalPrice:280,equipmentName:"Improved feeder",feed:["wheat","corn","carrot"]}
};
const emptyPen=()=>({animals:0,stored:0,equipment:false});
const INGREDIENTS={
 wheat:{name:"Wheat",icon:"🌾"},flour:{name:"Flour",icon:"🫙"},sugar:{name:"Sugar",icon:"🧂"},
 milk:{name:"Milk",icon:"🥛"},eggs:{name:"Eggs",icon:"🥚"},butter:{name:"Butter",icon:"🧈"},
 cornmeal:{name:"Cornmeal",icon:"🥣"},cream:{name:"Cream",icon:"🍶"}
};
const SUPPLIES={wheat:{quantity:8,price:72}};
const PROCESSING={
 flour:{facility:"mill",quantity:4,price:18,durationMs:11500,crops:{},ingredients:{wheat:4}},
 sugar:{facility:"sugarworks",quantity:4,price:20,durationMs:14000,crops:{sugarcane:3},ingredients:{}},
 butter:{facility:"creamery",quantity:1,price:22,durationMs:11500,crops:{},ingredients:{milk:2}},
 cornmeal:{facility:"gristmill",quantity:3,price:32,durationMs:15000,crops:{corn:3},ingredients:{}},
 cream:{facility:"creamery",quantity:2,price:36,durationMs:15500,crops:{},ingredients:{milk:4}}
};
const HAND_PROCESSING=["flour","sugar","butter"];
const FACILITIES={
 mill:{name:"Flour mill",icon:"⚙",products:["flour"],tiers:[null,
  {name:"Flour mill",price:2600,beds:12,queue:1,rate:1,bonus:1},
  {name:"Belt mill",price:5300,beds:22,queue:2,rate:.73,bonus:2},
  {name:"Stone mill",price:9300,beds:30,queue:4,rate:.48,bonus:3}]},
 sugarworks:{name:"Sugarworks",icon:"♨",products:["sugar"],tiers:[null,
  {name:"Sugarworks",price:3000,beds:14,queue:1,rate:1,bonus:1},
  {name:"Copper sugarhouse",price:5800,beds:24,queue:2,rate:.73,bonus:2},
  {name:"Estate sugarhouse",price:10400,beds:32,queue:4,rate:.48,bonus:3}]},
 gristmill:{name:"Gristmill",icon:"🪨",products:["cornmeal"],tiers:[null,
  {name:"Gristmill",price:3400,beds:18,queue:1,rate:1,bonus:1},
  {name:"Double-quern gristmill",price:6200,beds:26,queue:2,rate:.73,bonus:2},
  {name:"Estate gristmill",price:11200,beds:34,queue:4,rate:.48,bonus:3}]},
 creamery:{name:"Creamery workshop",icon:"🏭",products:["butter","cream"],tiers:[null,
  {name:"Creamery workshop",price:3800,beds:18,queue:1,rate:1,bonus:1},
  {name:"Copper creamery",price:7200,beds:27,queue:2,rate:.73,bonus:2},
  {name:"Estate creamery",price:12400,beds:36,queue:4,rate:.48,bonus:3}]}
};
const PANTRY_TIERS=[
 {name:"Pantry",price:0,capacity:120,bakeryLevel:0,chilled:1,handling:1,goal:120},
 {name:"Cool room",price:4600,capacity:220,bakeryLevel:3,chilled:.88,handling:.9,goal:180},
 {name:"Estate larder",price:10700,capacity:360,bakeryLevel:5,chilled:.76,handling:.72,goal:300}
];
const STAFF={
 dairy:{name:"Mari",role:"Dairy hand",icon:"🐄",purpose:"Feeds cows and collects milk for the pantry.",hirePrice:1080,dailyWage:115},
 coop:{name:"Noah",role:"Coop keeper",icon:"🐔",purpose:"Feeds hens and gathers eggs for the pantry.",hirePrice:820,dailyWage:80},
 baker:{name:"Celia",role:"Bakery assistant",icon:"👩‍🍳",purpose:"Tends ovens and serves orders. Assign a recipe so she can bake it for waiting customers.",hirePrice:2300,dailyWage:240},
 processor:{name:"Oren",role:"Workshop floater",icon:"🛠",purpose:"Covers unstaffed lines and handles delegated requests. An assigned pantry goal is backup for dedicated staff.",hirePrice:1750,dailyWage:175},
 millOperator:{name:"Mina",role:"Mill operator",workplace:"Flour mill",facility:"mill",icon:"⚙",purpose:"Keeps flour stocked.",hirePrice:2200,dailyWage:190},
 sugarOperator:{name:"Ivo",role:"Sugarworks operator",workplace:"Sugarworks",facility:"sugarworks",icon:"⚙",purpose:"Keeps sugar stocked.",hirePrice:2200,dailyWage:190},
 creamOperator:{name:"Ada",role:"Creamery operator",workplace:"Creamery",facility:"creamery",icon:"⚙",purpose:"Produces cream or butter.",hirePrice:2400,dailyWage:205},
 gristOperator:{name:"Remy",role:"Gristmill operator",workplace:"Gristmill",facility:"gristmill",icon:"⚙",purpose:"Keeps cornmeal stocked.",hirePrice:2200,dailyWage:190},
 dairyHand:{name:"Sofia",role:"Dairy assistant",workplace:"Dairy",icon:"🐄",purpose:"Keeps large dairy batches on schedule.",hirePrice:3300,dailyWage:230},
 coopHand:{name:"Luca",role:"Poultry assistant",workplace:"Chicken coop",icon:"🐔",purpose:"Helps keep larger flocks productive.",hirePrice:2600,dailyWage:185},
 counter:{name:"Nora",role:"Bakery counter hand",workplace:"Bakery",icon:"🥧",purpose:"Serves waiting customers while the baker works.",hirePrice:4800,dailyWage:285}
};
const RECIPES={
 carrotCake:{name:"Carrot cake",icon:"🍰",level:1,licensePrice:1250,crops:{carrot:5},
  ingredients:{flour:2,sugar:2,milk:1,eggs:2},bakeFee:45,bakeMs:17000,yield:2,unitValue:170},
 strawberryShortcake:{name:"Strawberry shortcake",icon:"🍮",level:1,licensePrice:1750,crops:{strawberry:5},
  ingredients:{flour:2,sugar:2,milk:2,eggs:2},bakeFee:65,bakeMs:20000,yield:2,unitValue:230},
 blueberryPie:{name:"Blueberry pie",icon:"🥧",level:1,licensePrice:2200,crops:{blueberry:6},
  ingredients:{flour:3,sugar:2,butter:1},bakeFee:78,bakeMs:23000,yield:2,unitValue:265},
 cornCustard:{name:"Sweet corn custard tart",icon:"🧁",level:2,licensePrice:3400,crops:{corn:7},
  ingredients:{flour:2,sugar:2,milk:3,eggs:3},bakeFee:115,bakeMs:27000,yield:3,unitValue:270},
 celebrationCake:{name:"Berry celebration cake",icon:"🎂",level:3,licensePrice:6200,crops:{blueberry:8,strawberry:7},
  ingredients:{flour:4,sugar:4,butter:2,eggs:3,milk:2},bakeFee:160,bakeMs:34000,yield:3,unitValue:465},
 cornbread:{name:"Buttermilk cornbread",icon:"🍞",level:3,licensePrice:4800,crops:{},
  ingredients:{cornmeal:3,flour:1,milk:2,butter:1},bakeFee:105,bakeMs:23000,yield:3,unitValue:295},
 pineappleTart:{name:"Pineapple tart",icon:"🥮",level:4,licensePrice:11600,crops:{pineapple:5},
  ingredients:{flour:4,sugar:3,butter:2,eggs:1},bakeFee:220,bakeMs:32000,yield:4,unitValue:480},
 pineappleCreamCake:{name:"Pineapple cream cake",icon:"🍥",level:5,licensePrice:18900,crops:{pineapple:10},
  ingredients:{flour:4,cream:4,butter:2,eggs:3,sugar:4},bakeFee:310,bakeMs:44000,yield:3,unitValue:950}
};
const CUSTOMERS=[
 {name:"Eli",kind:"household",patience:112000,avatar:1},
 {name:"Tess",kind:"household",patience:87000,avatar:0},
 {name:"June",kind:"bulk",patience:154000,avatar:3},
 {name:"Farah",kind:"household",patience:126000,avatar:2},
 {name:"Marcos",kind:"bulk",patience:133000,avatar:1},
 {name:"Nia",kind:"household",patience:98000,avatar:2},
 {name:"Theo",kind:"premium",patience:171000,avatar:0},
 {name:"Amara",kind:"premium",patience:184000,avatar:3}
];
const INGREDIENT_IDS=Object.keys(INGREDIENTS),RECIPE_IDS=Object.keys(RECIPES);
// Existing per-product ceiling stays in place until storage tiers have a save-safe rollout.
const PRODUCT_LIMIT=100000;
function finishedCapacity(){return PRODUCT_LIMIT;}
const ARRIVAL_MS=21000;
const STAFF_INTERVAL_MS=rules.operations.WORK_DELAYS.baker,MIX_TAPS=5;
const emptyStaff=()=>({hired:false,paidUntil:0,assignment:"",target:0,policy:"fixed",nextAt:0});
const emptyFactory=()=>({tier:0,jobs:[]});

function initial(){
 return {level:0,clock:0,pantry:{},pantryLevel:0,livestock:{dairy:emptyPen(),coop:emptyPen()},dairyLevel:0,coopLevel:0,nextMilkAt:0,nextEggAt:0,
  factories:Object.fromEntries(Object.keys(FACILITIES).map(id=>[id,emptyFactory()])),nextProcessId:1,
  staff:Object.fromEntries(Object.keys(STAFF).map(id=>[id,emptyStaff()])),
  prep:null,licenses:{},jobs:[],products:{},orders:[],nextJobId:1,nextOrderId:1,nextOrderAt:0,sold:0,missed:0};
}
function integer(value,min,max,fallback){
 return Number.isSafeInteger(value)&&value>=min&&value<=max?value:fallback;
}
function inventory(raw,ids,max){
 const values={};
 for(const id of ids){
  const count=integer(raw?.[id],1,max,0);
  if(count)values[id]=count;
 }
 return values;
}
function orderFor(id,customer,items,createdAt,dueAt){
 const {name,kind,avatar}=CUSTOMERS[customer];
 const value=Object.entries(items).reduce((total,[recipe,quantity])=>total+RECIPES[recipe].unitValue*quantity,0);
 return {id,customer,name,kind,avatar,items,createdAt,dueAt,reward:Math.ceil(value*(kind==="premium"?1.65:kind==="bulk"?1.24:1.1))};
}
function normalize(raw){
 const state=initial();
 if(!raw||typeof raw!=="object")return state;
 state.level=integer(raw.level,1,BAKERY_TIERS.length-1,0);
 if(!state.level)return state;
 const limit=Number.MAX_SAFE_INTEGER;
 state.clock=integer(raw.clock,0,limit,0);
 state.pantryLevel=integer(raw.pantryLevel,0,PANTRY_TIERS.length-1,0);
 state.pantry=inventory(raw.pantry,INGREDIENT_IDS,PANTRY_TIERS[state.pantryLevel].capacity);
 state.dairyLevel=integer(raw.dairyLevel,0,DAIRY_TIERS.length-1,0);
 state.coopLevel=integer(raw.coopLevel,0,COOP_TIERS.length-1,0);
 state.nextMilkAt=integer(raw.nextMilkAt,0,limit,state.clock);
 state.nextEggAt=integer(raw.nextEggAt,0,limit,state.clock);
 for(const [id,spec] of Object.entries(LIVESTOCK)){
  const level=state[spec.level],saved=raw.livestock?.[id];
  if(!level){state[spec.due]=0;continue;}
  state.livestock[id]=saved?{
   animals:integer(saved.animals,1,spec.limits[level],spec.starter),
   stored:integer(saved.stored,0,spec.tiers[level].capacity,0),equipment:saved.equipment===true||saved.automatic===true
  }:{...emptyPen(),animals:spec.legacy[level]};
  if(!saved&&!state[spec.due])state[spec.due]=state.clock+spec.tiers[level].intervalMs;
 }
 state.nextJobId=integer(raw.nextJobId,1,limit,1);
 state.nextProcessId=integer(raw.nextProcessId,1,limit,1);
 state.nextOrderId=integer(raw.nextOrderId,1,limit,1);
 state.nextOrderAt=integer(raw.nextOrderAt,0,limit,state.clock);
 state.sold=integer(raw.sold,0,limit,0);
 state.missed=integer(raw.missed,0,limit,0);
 const licensed=RECIPE_IDS.filter(id=>raw.licenses?.[id]===true&&RECIPES[id].level<=state.level);
 state.licenses=Object.fromEntries(licensed.map(id=>[id,true]));
 state.products=inventory(raw.products,licensed,PRODUCT_LIMIT);
 if(licensed.includes(raw.prep?.recipe)&&Array.isArray(raw.prep.added)){
  const recipe=raw.prep.recipe,inputs=recipeInputs(recipe);
  const added=[...new Set(raw.prep.added.filter(index=>Number.isInteger(index)&&inputs[index]))];
  if(added.length){
   const mixed=raw.prep.mixed===true&&added.length===inputs.length;
   const stirs=mixed?MIX_TAPS:added.length===inputs.length?integer(raw.prep.stirs,0,MIX_TAPS-1,0):0;
   state.prep={recipe,added,mixed,stirs};
   for(const index of added){
    const rawLot=raw.prep.lots?.[index];
    if(!rawLot)continue;
    const gradeLot=production.allocate(Object.fromEntries(production.GRADES.map(grade=>[grade,integer(rawLot[grade],0,inputs[index].qty,0)])),inputs[index].qty);
    if(production.sum(gradeLot)!==inputs[index].qty)continue;
    (state.prep.lots??={})[index]=gradeLot;
   }
  }
 }
 if(Array.isArray(raw.jobs)){
  const seen=new Set(),usedSlots=new Set();
  for(const job of raw.jobs.slice(0,BAKERY_TIERS[state.level].slots)){
   const id=integer(job?.id,1,limit-1,0),dueAt=integer(job?.dueAt,1,limit,0);
   if(!id||seen.has(id)||!dueAt||!licensed.includes(job.recipe))continue;
   const restored={id,recipe:job.recipe,dueAt,startedAt:integer(job.startedAt,0,dueAt-1,Math.max(0,dueAt-RECIPES[job.recipe].bakeMs))};
   let slot=integer(job.slot,0,BAKERY_TIERS[state.level].slots-1,-1);
   if(slot<0||usedSlots.has(slot))slot=Array.from({length:BAKERY_TIERS[state.level].slots},(_,i)=>i).find(i=>!usedSlots.has(i));
   restored.slot=slot;usedSlots.add(slot);
   if(production.GRADES.slice(1).includes(job.grade))restored.grade=job.grade;
   if(job.manual===true)restored.manual=true;
   if(job.ready===true&&restored.manual&&dueAt<=state.clock)restored.ready=true;
   if(job.tended===true)restored.tended=true;
   state.jobs.push(restored);
   state.nextJobId=Math.max(state.nextJobId,id+1);
   seen.add(id);
  }
 }
 if(Array.isArray(raw.orders)){
  const seen=new Set();
  for(const order of raw.orders.slice(0,BAKERY_TIERS[state.level].orderLimit)){
   const id=integer(order?.id,1,limit-1,0),customer=integer(order?.customer,0,CUSTOMERS.length-1,-1);
   const createdAt=integer(order?.createdAt,0,state.clock,0),dueAt=integer(order?.dueAt,createdAt+1,limit,0);
   const items=inventory(order?.items,licensed,12);
   if(!id||seen.has(id)||customer<0||!dueAt||!Object.keys(items).length)continue;
   state.orders.push(orderFor(id,customer,items,createdAt,dueAt));
   state.nextOrderId=Math.max(state.nextOrderId,id+1);
   seen.add(id);
  }
 }
 const processIds=new Set();
 for(const [id,spec] of Object.entries(FACILITIES)){
  const rawFactory=raw.factories?.[id],factory=state.factories[id];
  factory.tier=integer(rawFactory?.tier,0,spec.tiers.length-1,0);
  if(!factory.tier||!Array.isArray(rawFactory.jobs))continue;
  for(const job of rawFactory.jobs.slice(0,spec.tiers[factory.tier].queue)){
   if(!Object.hasOwn(PROCESSING,job?.product)||!spec.products.includes(job.product))continue;
   const jobId=integer(job.id,1,limit-1,0),startedAt=integer(job.startedAt,0,limit-1,-1);
   const dueAt=integer(job.dueAt,startedAt+1,limit,0);
   const count=integer(job.count,1,PROCESSING[job.product].quantity+spec.tiers[factory.tier].bonus,0);
   if(!jobId||!dueAt||startedAt<0||!count||processIds.has(jobId))continue;
   const restored={id:jobId,product:job.product,count,startedAt,dueAt};
   if(production.GRADES.slice(1).includes(job.grade))restored.grade=job.grade;
   if(job.manual===true)restored.manual=true;
   if(job.ready===true&&dueAt<=state.clock)restored.ready=true;
   if(id==="sugarworks"&&typeof job.heat==="boolean"){restored.heat=job.heat;if(job.waitingHeat)restored.waitingHeat=true;}
   factory.jobs.push(restored);
   state.nextProcessId=Math.max(state.nextProcessId,jobId+1);
   processIds.add(jobId);
  }
  factory.jobs.sort((a,b)=>a.startedAt-b.startedAt||a.id-b.id);
 }
 for(const id of Object.keys(STAFF)){
  const saved=raw.staff?.[id];
  if(saved?.hired!==true)continue;
  state.staff[id]={hired:true,paidUntil:integer(saved.paidUntil,0,8.64e15,0),
   assignment:validAssignment(id,saved.assignment)?saved.assignment:"",
   target:integer(saved.target,0,PANTRY_TIERS.at(-1).goal,12),policy:stockPolicy(saved.policy),nextAt:integer(saved.nextAt,0,limit,0)};
 }
 return state;
}

function hasAmounts(stock,needed){
 return Object.entries(needed).every(([id,count])=>(stock?.[id]||0)>=count);
}
function takeAmounts(stock,needed){
 for(const [id,count] of Object.entries(needed)){
  stock[id]-=count;
  if(!stock[id])delete stock[id];
 }
}
function enoughCoins(farm,cost){return farm.coins>=cost+rules.seedReserve(farm);}
function fail(message){return {ok:false,message};}
function nextBakeryUpgrade(farm){return BAKERY_TIERS[farm.bakery.level+1]||null;}
function canUpgradeBakery(farm){
 const tier=nextBakeryUpgrade(farm);
 return !!tier&&farm.unlocked>=tier.beds&&farm.harvests>=tier.harvests&&enoughCoins(farm,tier.price);
}
function upgradeBakery(farm){
 const tier=nextBakeryUpgrade(farm);
 if(!tier)return fail("The bakehouse is fully upgraded.");
 if(farm.unlocked<tier.beds||farm.harvests<tier.harvests){
  return fail(`Reach ${tier.beds} beds and ${tier.harvests} completed harvests first.`);
 }
 if(!canUpgradeBakery(farm))return fail(`Save ${tier.price+rules.seedReserve(farm)} gold for ${tier.name}.`);
 rules.recordCoins(farm,-tier.price);
 const level=++farm.bakery.level;
 return {ok:true,action:"upgradeBakery",level,spent:tier.price,message:`${tier.name} is open.`};
}
function nextDairyUpgrade(farm){return DAIRY_TIERS[farm.bakery.dairyLevel+1]||null;}
function nextCoopUpgrade(farm){return COOP_TIERS[farm.bakery.coopLevel+1]||null;}
function canExpandLivestock(farm,tier){return farm.bakery.level>0&&!!tier&&enoughCoins(farm,tier.price);}
function canUpgradeDairy(farm){return canExpandLivestock(farm,nextDairyUpgrade(farm));}
function canUpgradeCoop(farm){return canExpandLivestock(farm,nextCoopUpgrade(farm));}
function upgradeLivestock(farm,id,action){
 const {level:levelKey,due:clockKey,tiers,starter}=LIVESTOCK[id],state=farm.bakery;
 const tier=tiers[state[levelKey]+1];
 if(!farm.bakery.level)return fail("Build the bakery first.");
 if(!tier)return fail("This building is fully upgraded.");
 if(!canExpandLivestock(farm,tier))return fail(`Save ${tier.price+rules.seedReserve(farm)} gold for ${tier.name}.`);
 rules.recordCoins(farm,-tier.price,"expenses",{label:tier.name});
 if(!state[levelKey]){state.livestock[id].animals=starter;state[clockKey]=0;}
 const level=++state[levelKey];
 return {ok:true,action,level,spent:tier.price,message:`${tier.name} is ready.`};
}
function upgradeDairy(farm){return upgradeLivestock(farm,"dairy","upgradeDairy");}
function upgradeCoop(farm){return upgradeLivestock(farm,"coop","upgradeCoop");}

function pantryCapacity(farm){return PANTRY_TIERS[farm.bakery.pantryLevel].capacity;}
function queuedIngredient(farm,id){
 const factory=farm.bakery.factories[PROCESSING[id]?.facility];
 return factory?.jobs.reduce((sum,job)=>sum+(job.product===id?job.count:0),0)||0;
}
function pantryRoom(farm,id){
 return pantryCapacity(farm)-(farm.bakery.pantry[id]||0)-queuedIngredient(farm,id)-heldIngredient(farm,"pantry",id);
}
function pantryHasSpace(farm,id,quantity){return quantity<=pantryRoom(farm,id);}
function canUpgradePantry(farm){
 const tier=PANTRY_TIERS[farm.bakery.pantryLevel+1];
 return !!tier&&farm.bakery.level>=tier.bakeryLevel&&enoughCoins(farm,tier.price);
}
function upgradePantry(farm){
 const tier=PANTRY_TIERS[farm.bakery.pantryLevel+1];
 if(!canUpgradePantry(farm))return fail("The next pantry requires a larger bakery and more gold.");
 rules.recordCoins(farm,-tier.price,"expenses",{label:tier.name});farm.bakery.pantryLevel++;
 return {ok:true,action:"upgradePantry",spent:tier.price,message:`${tier.name} holds ${tier.capacity} of each ingredient.`};
}
function addPantry(farm,id,quantity){
 const pantry=farm.bakery.pantry;
 pantry[id]=(pantry[id]||0)+quantity;
}
function canBuySupply(farm,id){
 if(!Object.hasOwn(SUPPLIES,id))return false;
 const supply=SUPPLIES[id];
 return farm.bakery.level>0&&enoughCoins(farm,supply.price)&&pantryHasSpace(farm,id,supply.quantity);
}
function buySupply(farm,id){
 if(!farm.bakery.level)return fail("Build the bakery to buy supplies.");
 if(!Object.hasOwn(SUPPLIES,id))return fail("Choose a supply to buy.");
 const supply=SUPPLIES[id];
 if(!pantryHasSpace(farm,id,supply.quantity))return fail("Make room in the pantry first.");
 if(!enoughCoins(farm,supply.price))return fail("Save more gold to buy supplies.");
 rules.recordCoins(farm,-supply.price,"expenses",{category:"supplies",label:"Purchased wheat",product:"wheat"});
 addPantry(farm,id,supply.quantity);
 return {ok:true,action:"buySupply",ingredient:id,count:supply.quantity,spent:supply.price,
  message:`Bought ${supply.quantity} wheat.`};
}
function hasInputs(farm,formula){
 return hasAmounts(farm.market?.stock,formula.crops)&&hasAmounts(farm.bakery.pantry,formula.ingredients);
}
function consumeInputs(farm,formula){
 const lot={};
 for(const [location,ingredients] of [["market",formula.crops],["pantry",formula.ingredients]])
  for(const [id,count] of Object.entries(ingredients))production.merge(lot,production.take(farm,location,id,count));
 takeAmounts(farm.market?.stock,formula.crops);
 takeAmounts(farm.bakery.pantry,formula.ingredients);
 return lot;
}
function canProcess(farm,id){
 if(!HAND_PROCESSING.includes(id))return false;
 const formula=processInputs(farm,id);
 return farm.bakery.level>0&&hasInputs(farm,formula)&&enoughCoins(farm,formula.price)&&pantryHasSpace(farm,id,formula.quantity);
}
function process(farm,id){
 if(!farm.bakery.level)return fail("Build the bakery to process ingredients.");
 if(!HAND_PROCESSING.includes(id))return fail("Use the dedicated factory for this ingredient.");
 const formula=processInputs(farm,id);
 if(!pantryHasSpace(farm,id,formula.quantity))return fail("Make room in the pantry first.");
 if(!hasInputs(farm,formula))return fail("Gather the ingredients shown first.");
 if(!enoughCoins(farm,formula.price))return fail("Save more gold to process ingredients.");
 const inputs=consumeInputs(farm,formula);
 rules.recordCoins(farm,-formula.price,"expenses",{category:"supplies",label:"Hand processed "+INGREDIENTS[id].name,product:id});
 addPantry(farm,id,formula.quantity);
 production.add(farm,"pantry",id,{[production.factoryGrade(farm,formula.facility,inputs)]:formula.quantity});
 return {ok:true,action:"process",ingredient:id,count:formula.quantity,spent:formula.price,
  message:`Made ${formula.quantity} ${INGREDIENTS[id].name.toLowerCase()}.`};
}

// Purchased wheat remains pantry stock. Use delivered farm wheat first, then top up from the pantry.
function processInputs(farm,id){
 const formula=PROCESSING[id];
 if(id!=="flour")return formula;
 const grown=Math.min(formula.ingredients.wheat,farm.market?.stock.wheat||0);
 return {...formula,crops:grown?{wheat:grown}:{},ingredients:grown<formula.ingredients.wheat?
  {wheat:formula.ingredients.wheat-grown}:{}};
}
function factoryInfo(farm,id){
 const spec=FACILITIES[id],building=farm.bakery.factories[id],level=building.tier;
 return {spec,building,level,tier:spec.tiers[level]};
}
function canUpgradeFactory(farm,id){
 if(!Object.hasOwn(FACILITIES,id))return false;
 const {spec,level}=factoryInfo(farm,id),next=spec.tiers[level+1];
 return !!next&&farm.bakery.level>0&&farm.unlocked>=next.beds&&enoughCoins(farm,next.price);
}
function upgradeFactory(farm,id){
 if(!canUpgradeFactory(farm,id))return fail("Meet the factory's bed and gold requirements.");
 const {spec,building,level}=factoryInfo(farm,id),next=spec.tiers[level+1];
 rules.recordCoins(farm,-next.price,"expenses",{label:next.name});building.tier++;
 return {ok:true,action:"upgradeFactory",facility:id,tier:building.tier,spent:next.price,message:`${next.name} is ready.`};
}
function operatorIds(){return Object.keys(STAFF).filter(id=>id==="processor"||STAFF[id].facility);}
function operator(farm,facility,product=farm.bakery.factories[facility]?.jobs[0]?.product,delegated=false){
 const state=farm.bakery.staff;
 const dedicated=operatorIds().find(id=>STAFF[id].facility===facility&&staffStatus(farm,id)==="working"&&
  state[id].assignment&&(!product||state[id].assignment===product));
 if(dedicated)return dedicated;
 if(staffStatus(farm,"processor")!=="working")return "";
 const assignment=state.processor.assignment;
 const backup=product&&operatorIds().some(id=>STAFF[id].facility===facility&&state[id].hired&&state[id].assignment===product);
 return delegated||farm.production.delegated[facility]||backup||PROCESSING[assignment]?.facility===facility?"processor":"";
}
function stockPolicy(value){return ["demand","combined"].includes(value)?value:"fixed";}
function ingredientDemand(farm,product){
 const state=farm.bakery,orders={};
 for(const order of state.orders)for(const [recipe,count] of Object.entries(order.items))orders[recipe]=(orders[recipe]||0)+count;
 return Object.entries(orders).reduce((sum,[id,count])=>{
  const recipe=RECIPES[id],needed=recipe?.ingredients[product]||0;
  if(!needed)return sum;
  const incoming=state.jobs.filter(job=>job.recipe===id).length*recipe.yield;
  const batches=Math.ceil(Math.max(0,count-(state.products[id]||0)-incoming)/recipe.yield);
  return sum+Math.max(0,batches*needed-(batches&&state.prep?.recipe===id?heldIngredient(farm,"pantry",product):0));
 },0);
}
function stockGoal(farm,id,product=farm.bakery.staff[id].assignment){
 const worker=farm.bakery.staff[id],quote=factoryQuote(farm,product);
 if(!quote)return null;
 const policy=worker.policy||"fixed";
 const available=farm.bakery.pantry[product]||0,queued=queuedIngredient(farm,product);
 const goal=Math.min(pantryCapacity(farm,product),(policy==="demand"?0:worker.target)+(policy==="fixed"?0:ingredientDemand(farm,product)));
 const batches=Math.ceil(Math.max(0,goal-available-queued)/quote.count);
 const inputs=[];
 for(const [from,items] of [["market",quote.crops],["pantry",quote.ingredients]])for(const [id,amount] of Object.entries(items)){
  const count=product==="flour"&&from==="market"?Math.min(amount*batches,farm.market.stock.wheat||0):amount*batches;
  if(count)inputs.push({id,from,count});
 }
 if(product==="flour"){
  const wheat=batches*PROCESSING.flour.ingredients.wheat-(inputs.find(input=>input.from==="market")?.count||0);
  const existing=inputs.find(input=>input.from==="pantry");if(existing)existing.count=wheat;
  else if(wheat)inputs.push({id:"wheat",from:"pantry",count:wheat});
 }
 return {product,quote,available,queued,goal,batches,fee:batches*quote.price,inputs};
}
function automationSpend(farm){
 const settings=farm.operations.workshops,date=rules.dayNumber(farm.dayClock);
 return settings.day===date?settings.spent:0;
}
function automationBlock(farm,quote){
 const {reserve,budget}=farm.operations.workshops;
 if(farm.coins-quote.price<reserve)return "Cash reserve";
 if(budget&&automationSpend(farm)+quote.price>budget)return "Daily workshop budget reached";
 return "";
}
function operatorWork(farm,id,activeDepartment){
 const worker=farm.bakery.staff[id],state=farm.bakery;
 if(staffStatus(farm,id)!=="working")return {reason:"Off shift"};
 const assignment=worker.assignment;
 const request=Object.entries(farm.production.delegated).find(([facility,job])=>
  facility!==activeDepartment&&operator(farm,facility,job.product,true)===id&&
  !processingBlock(farm,job.product)&&(state.pantry[job.product]||0)+queuedIngredient(farm,job.product)<job.amount);
 const backup=id==="processor"&&!request&&operatorIds().find(role=>{
  const facility=STAFF[role].facility,cover=state.staff[role];
  if(!facility||!cover.hired||!cover.assignment||facility===activeDepartment||
   farm.production.delegated[facility]||operator(farm,facility,cover.assignment)!==id)return false;
  const work=stockGoal(farm,role);
  return work.available+work.queued<work.goal&&!processingBlock(farm,work.product)&&!automationBlock(farm,work.quote);
 });
 const own=assignment&&stockGoal(farm,id);
 const useOwn=own&&own.available+own.queued<own.goal&&own.quote.facility!==activeDepartment&&
  operator(farm,own.quote.facility,assignment)===id&&!processingBlock(farm,assignment)&&!automationBlock(farm,own.quote);
 const cover=backup&&!useOwn?backup:null;
 const product=request?.[1].product||(cover?state.staff[cover].assignment:assignment);
 if(!product)return {reason:id==="processor"?"Available for delegated requests":"Choose a product and pantry goal"};
 const summary=stockGoal(farm,cover||id,product),{quote,available,queued,goal}=summary;
 const facility=quote.facility,delegated=request?.[1],requestHere=farm.production.delegated[facility];
 const finish=(reason,ready=false,requirement)=>({...summary,reason,ready,requirement,facility,delegated});
 if(facility===activeDepartment)return finish("Player operating this line");
 if(operator(farm,facility,product,Boolean(delegated))!==id)return finish("Backup · dedicated operator assigned");
 if(requestHere&&requestHere.product!==product)return finish("Line reserved for delegated "+INGREDIENTS[requestHere.product].name);
 if(!delegated&&available+queued>=goal)return finish(queued?"Making "+INGREDIENTS[product].name:"Pantry goal reached");
 const block=processingBlock(farm,product);
 if(block)return finish(block.reason,false,block.requirement);
 const budget=delegated?"":automationBlock(farm,quote);
 return finish(budget||(cover?"Covering "+FACILITIES[facility].name:"Ready to queue "+INGREDIENTS[product].name),!budget);
}
function processingBlock(farm,product){
 const quote=factoryQuote(farm,product),{tier,building}=factoryInfo(farm,quote.facility);
 if(!tier)return {reason:"Workshop not built"};
 if(farm.business.suspended[quote.facility])return {reason:"Workshop paused"};
 if(rules.operations.condition(farm,quote.facility).broken)return {reason:"Equipment broken",requirement:{type:"condition",id:quote.facility,amount:1}};
 if(building.jobs.some(job=>job.product!==product))return {reason:"Line working on "+INGREDIENTS[building.jobs[0].product].name};
 if(building.jobs.length>=tier.queue)return {reason:"Queue full"};
 for(const [from,items] of [["market",quote.crops],["pantry",quote.ingredients]])for(const [id,amount] of Object.entries(items)){
  if((production.stock(farm,from)[id]||0)<amount)return {reason:"Need "+(rules.CROPS[id]?.name||INGREDIENTS[id].name),requirement:{type:"resource",id,from,amount}};
 }
 if(!enoughCoins(farm,quote.price))return {reason:"Insufficient batch funds"};
 if(!pantryHasSpace(farm,product,quote.count))return {reason:"Pantry full"};
 return null;
}
function factoryQuote(farm,product,worker){
 if(!Object.hasOwn(PROCESSING,product))return null;
 const formula=processInputs(farm,product),{tier}=factoryInfo(farm,formula.facility),staff=worker??operator(farm,formula.facility,product);
 return {...formula,count:formula.quantity+(tier?.bonus||0),durationMs:Math.round(formula.durationMs*(tier?.rate||1)*(formula.facility==="creamery"?PANTRY_TIERS[farm.bakery.pantryLevel].chilled:1)*rules.operations.efficiency(farm,formula.facility)*
  (tier?.bonus===3&&!staff?1.2:1)*(staff?rules.operations.trainedRate(farm,"bakery:"+staff):1))};
}
function canStartProcess(farm,product){
 const quote=factoryQuote(farm,product);
 if(!quote)return false;
 const {building,tier}=factoryInfo(farm,quote.facility);
 return !!tier&&!farm.business.suspended[quote.facility]&&!rules.operations.condition(farm,quote.facility).broken&&building.jobs.length<tier.queue&&hasInputs(farm,quote)&&
  enoughCoins(farm,quote.price)&&pantryHasSpace(farm,product,quote.count);
}
function startProcess(farm,product,now=Date.now(),manual=false,worker){
 const quote=factoryQuote(farm,product,manual?"":worker);
 if(!quote)return fail("Choose an ingredient to make.");
 const {building,tier}=factoryInfo(farm,quote.facility);
 if(!tier)return fail("Build this factory first.");
 if(farm.business.suspended[quote.facility])return fail("Resume this workshop in the farm office.");
 if(rules.operations.condition(farm,quote.facility).broken)return fail("Repair this workshop before starting a batch.");
 if(building.jobs.length>=tier.queue)return fail("The factory queue is full.");
 if(!hasInputs(farm,quote))return fail("Gather the ingredients shown first.");
 if(!enoughCoins(farm,quote.price))return fail("Save more gold for this batch.");
 if(!pantryHasSpace(farm,product,quote.count))return fail("Make room in the pantry first.");
 const inputs=consumeInputs(farm,quote);
 rules.recordCoins(farm,-quote.price,"expenses",{category:"supplies",label:"Workshop batch · "+INGREDIENTS[product].name,product});
 const grade=production.factoryGrade(farm,quote.facility,inputs,worker??(manual?"":operator(farm,quote.facility,product)));
 const startedAt=Math.max(farm.bakery.clock,building.jobs.at(-1)?.dueAt||0);
 const job={id:farm.bakery.nextProcessId++,product,count:quote.count,startedAt,dueAt:startedAt+quote.durationMs};
 if(grade!=="standard")job.grade=grade;
 if(manual)job.manual=true;
 building.jobs.push(job);
 return {ok:true,action:"startProcess",facility:quote.facility,product,job,spent:quote.price,
  message:`${INGREDIENTS[product].name} batch queued.`};
}
function delegation(farm,product,amount,commit=false){
 const operatorId=PROCESSING[product]&&operator(farm,PROCESSING[product].facility,product,true);
 const quote=factoryQuote(farm,product,operatorId);
 if(!quote||!operatorId)return fail("An operator must be on shift.");
 const {tier,building}=factoryInfo(farm,quote.facility);
 if(!tier)return fail("Build this workshop first.");
 const existing=farm.production.delegated[quote.facility];
 if(existing)return existing.product===product&&existing.amount>=amount?
  {ok:true,batches:0,seconds:Math.ceil(existing.remaining*quote.durationMs/1000),price:0,message:"The operator is already working on this request."}:
  fail("This operator already has a request.");
 const pending=queuedIngredient(farm,product);
 const batches=Math.max(0,Math.ceil((amount-(farm.bakery.pantry[product]||0)-pending)/quote.count));
 if(batches&&tier.queue<=building.jobs.length)return fail("The factory queue is full.");
 if(batches&&building.jobs.some(job=>job.product!==product))return fail("Finish the other product on this line first.");
 if(!batches)return {ok:true,batches:0,seconds:Math.max(0,Math.ceil(((building.jobs.at(-1)?.dueAt||farm.bakery.clock)-farm.bakery.clock)/1000)),price:0,message:"Existing batches cover the request."};
 const copy=structuredClone(farm),simulation=copy.bakery.factories[quote.facility].jobs;
 for(let i=0;i<batches;i++){
  if(simulation.length>=tier.queue){
   const finished=simulation.shift();
   addPantry(copy,finished.product,finished.count);
  }
  const result=startProcess(copy,product,undefined,false,operatorId);
  if(!result.ok)return result;
 }
 if(commit){
  const result=startProcess(farm,product,undefined,false,operatorId);
  if(!result.ok)return result;
  if(batches>1)farm.production.delegated[quote.facility]={product,amount,remaining:batches-1};
 }
 return {ok:true,batches,seconds:Math.ceil((Math.max(0,(building.jobs.at(-1)?.dueAt||farm.bakery.clock)-farm.bakery.clock)+quote.durationMs*(commit?batches-1:batches))/1000),
  price:batches*quote.price,message:"Operator batches scheduled."};
}
function stageFactory(farm,building,product=FACILITIES[building]?.products[0]){
 if(!FACILITIES[building]?.products.includes(product)||!canStartProcess(farm,product))return fail("Check input stock, workshop condition and queue space.");
 farm.production.staged[building]=product;
 return {ok:true,message:"Hopper loaded."};
}
function runFactory(farm,building,interactive=false){
 if(!farm.production.staged[building])return fail("Load the hopper first.");
 const staged=farm.production.staged[building];
 const result=startProcess(farm,staged===true?FACILITIES[building].products[0]:staged,Date.now(),true);
 if(result.ok){
  delete farm.production.staged[building];
  if(interactive&&building==="sugarworks")result.job.heat=false;
 }
 return result;
}
function needsHeat(farm,job){
 return job?.heat===false&&(job.waitingHeat||farm.bakery.clock>=job.startedAt+(job.dueAt-job.startedAt)*.44);
}
function heatFactory(farm){
 const job=farm.bakery.factories.sugarworks.jobs[0];
 if(!needsHeat(farm,job)||farm.business.suspended.sugarworks||rules.operations.condition(farm,"sugarworks").broken)return fail("Wait for the juice and a working heater.");
 job.heat=true;
 return {ok:true,message:"Heating the cane juice."};
}
function factoryCollectionBlockers(farm,id){
 const job=farm.bakery.factories[id]?.jobs[0];
 if(!job)return ["No batch queued"];
 if(job.dueAt>farm.bakery.clock||!job.ready)return ["Wait for the finished batch"];
 const room=pantryCapacity(farm)-(farm.bakery.pantry[job.product]||0)-heldIngredient(farm,"pantry",job.product);
 return room<job.count?["Pantry needs "+(job.count-room)+" more spaces"]: [];
}
function collectProcess(farm,id){
 const building=farm.bakery.factories[id],job=building?.jobs[0];
 const blockers=factoryCollectionBlockers(farm,id);
 if(blockers.length)return fail(blockers.join(" · "));
 building.jobs.shift();
 addPantry(farm,job.product,job.count);
 production.add(farm,"pantry",job.product,{[job.grade||"standard"]:job.count});
 return {ok:true,type:"processed",facility:id,product:job.product,count:job.count,
  message:`${job.count} ${INGREDIENTS[job.product].name.toLowerCase()} stored.`};
}
function tickFactories(farm,events,elapsed,activeDepartment){
 for(const [id,building] of Object.entries(farm.bakery.factories)){
  if(farm.business.suspended[id]||rules.operations.condition(farm,id).broken){
   for(const job of building.jobs)if(!job.ready){job.startedAt+=elapsed;job.dueAt+=elapsed;}
   continue;
  }
  const front=building.jobs[0];
  if(id==="sugarworks"&&needsHeat(farm,front)){
   if(activeDepartment!==id&&operator(farm,id,front.product,true))front.heat=true;
   else {
    front.waitingHeat=true;
    for(const job of building.jobs){job.startedAt+=elapsed;job.dueAt+=elapsed;}
    continue;
   }
  }
  while(building.jobs[0]?.dueAt<=farm.bakery.clock){
   const job=building.jobs[0];
   if(!job.ready){
    job.ready=true;
    if(job.grade)job.grade=production.finishedGrade(farm,job.product,job.grade);
    if(activeDepartment===id)job.manual=true;
    rules.operations.use(farm,id,2,building.tier>=3 ? .75 : 1);
    events.push({type:"factory-ready",facility:id});
   }
   const staffed=operator(farm,id,job.product,true);
   if(activeDepartment===id||job.manual&&!staffed)break;
   const result=collectProcess(farm,id);
   if(!result.ok)break;
   events.push(result);
   if(rules.operations.condition(farm,id).broken)break;
  }
 }
}

function canUnlockRecipe(farm,id){
 if(!Object.hasOwn(RECIPES,id))return false;
 const spec=RECIPES[id];
 return farm.bakery.level>=spec.level&&!farm.bakery.licenses[id]&&enoughCoins(farm,spec.licensePrice);
}
function unlockRecipe(farm,id){
 if(!Object.hasOwn(RECIPES,id))return fail("Choose a recipe to unlock.");
 const spec=RECIPES[id];
 if(farm.bakery.level<spec.level)return fail(`Build ${BAKERY_TIERS[spec.level].name} first.`);
 if(farm.bakery.licenses[id])return fail("This recipe is already unlocked.");
 if(!enoughCoins(farm,spec.licensePrice))return fail(`Save ${spec.licensePrice+rules.seedReserve(farm)} gold for the recipe.`);
 rules.recordCoins(farm,-spec.licensePrice,"expenses",{label:"Recipe licence · "+spec.name,product:id});
 farm.bakery.licenses[id]=true;
 return {ok:true,action:"unlockRecipe",recipe:id,spent:spec.licensePrice,message:`${spec.name} recipe unlocked.`};
}
function hasProductSpace(farm,id){
 const state=farm.bakery;
 const waiting=state.jobs.filter(job=>job.recipe===id).length;
 return (state.products[id]||0)+(waiting+1)*RECIPES[id].yield<=finishedCapacity(farm,id);
}
function recipeInputs(id){
 if(!Object.hasOwn(RECIPES,id))return [];
 const recipe=RECIPES[id];
 return [["market",recipe.crops],["pantry",recipe.ingredients]].flatMap(([from,items])=>
  Object.entries(items).map(([resource,qty])=>({id:resource,qty,from})));
}
function heldIngredient(farm,from,id){
 const prep=farm.bakery?.prep;
 if(!prep)return 0;
 return recipeInputs(prep.recipe).reduce((sum,input,index)=>sum+(input.from===from&&input.id===id&&prep.added.includes(index)?input.qty:0),0);
}
function cancelPrep(farm){
 const prep=farm.bakery.prep;
 if(!prep)return false;
 const inputs=recipeInputs(prep.recipe);
 for(const index of prep.added){
  const {id,qty,from}=inputs[index],stock=from==="pantry"?farm.bakery.pantry:farm.market.stock;
  stock[id]=(stock[id]||0)+qty;
  production.add(farm,from,id,prep.lots?.[index]);
 }
 farm.bakery.prep=null;
 return true;
}
function prepareIngredient(farm,recipe,index,best=false){
 const input=recipeInputs(recipe)[index],prep=farm.bakery.prep;
 if(!input||!farm.bakery.licenses[recipe]||prep&&(prep.recipe!==recipe||prep.added.includes(index)))return fail("Choose an ingredient for this batch.");
 const stock=input.from==="pantry"?farm.bakery.pantry:farm.market.stock;
 if((stock[input.id]||0)<input.qty)return fail("This ingredient is out of stock.");
 const lot=production.take(farm,input.from,input.id,input.qty,undefined,"standard",best);
 takeAmounts(stock,{[input.id]:input.qty});
 const draft=farm.bakery.prep??={recipe,added:[],mixed:false,stirs:0};
 draft.added.push(index);
 if(!lot.standard||lot.standard<input.qty)(draft.lots??={})[index]=lot;
 return {ok:true,action:"addIngredient"};
}
function mixPrep(farm){
 const prep=farm.bakery.prep;
 if(!prep||prep.mixed||prep.added.length!==recipeInputs(prep.recipe).length)return fail("Add all ingredients first.");
 prep.stirs=(prep.stirs||0)+1;
 prep.mixed=prep.stirs>=MIX_TAPS;
 return {ok:true,action:"mixPrep",complete:prep.mixed};
}
function freeOvens(farm){
 const {level,jobs}=farm.bakery;
 return Array.from({length:BAKERY_TIERS[level]?.slots||0},(_,i)=>i).filter(i=>
  !jobs.some(job=>job.slot===i)&&!rules.operations.condition(farm,"oven:"+i).broken);
}
function placePreparedBake(farm,slot){
 const prep=farm.bakery.prep;
 if(!prep?.mixed)return fail("Mix the ingredients first.");
 return bake(farm,prep.recipe,Date.now(),slot,true);
}
function canBake(farm,id){
 if(!Object.hasOwn(RECIPES,id))return false;
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 return !!tier&&state.licenses[id]===true&&freeOvens(farm).length>0&&
  hasProductSpace(farm,id)&&hasInputs(farm,spec)&&enoughCoins(farm,spec.bakeFee);
}
function bake(farm,id,now=Date.now(),requestedSlot,prepared=false,worker=""){
 if(!Object.hasOwn(RECIPES,id))return fail("Choose a recipe to bake.");
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 if(!tier||!state.licenses[id])return fail("Unlock this recipe first.");
 if(state.jobs.length>=tier.slots)return fail("The ovens are full.");
 const free=freeOvens(farm),slot=requestedSlot??free[0];
 if(!free.includes(slot))return fail("Choose a working, empty oven.");
 if(!hasProductSpace(farm,id))return fail("Sell some baked goods to make room.");
 if(!prepared&&!hasInputs(farm,spec))return fail("Bring the listed farm crops to the market and fill the pantry first.");
 if(!enoughCoins(farm,spec.bakeFee))return fail(`Save ${spec.bakeFee+rules.seedReserve(farm)} gold to start the batch.`);
 const inputs={};
 if(prepared){
  for(const [index,input] of recipeInputs(id).entries())production.merge(inputs,state.prep.lots?.[index]||{standard:input.qty});
  state.prep=null;
 }else production.merge(inputs,consumeInputs(farm,spec));
 const grade=production.recipeGrade(farm,inputs,worker);
 rules.recordCoins(farm,-spec.bakeFee,"expenses",{category:"supplies",label:"Bake · "+spec.name,product:id});
 const job={id:state.nextJobId++,recipe:id,slot,startedAt:state.clock,dueAt:state.clock+Math.round(spec.bakeMs*tier.bakeMultiplier*rules.operations.efficiency(farm,"oven:"+slot)*
  rules.operations.efficiency(farm,"bakery"))};
 if(requestedSlot!==undefined)job.manual=true;
 if(grade!=="standard")job.grade=grade;
 state.jobs.push(job);
 return {ok:true,action:"bake",job,recipe:id,spent:spec.bakeFee,message:`${spec.name} is in the oven.`};
}
function placeBake(farm,id,slot){return bake(farm,id,Date.now(),slot);}
function finishBake(farm,job){
 const state=farm.bakery,recipe=RECIPES[job.recipe];
 production.add(farm,"baked",job.recipe,{[job.grade||"standard"]:recipe.yield});
 state.products[job.recipe]=(state.products[job.recipe]||0)+recipe.yield;
 return {ok:true,action:"unloadBake",recipe:job.recipe,count:recipe.yield,slot:job.slot,message:`${recipe.name} on the shelf.`};
}
function unloadBake(farm,jobId){
 const state=farm.bakery,index=state.jobs.findIndex(job=>job.id===Number(jobId)&&job.manual);
 if(index<0||state.jobs[index].dueAt>state.clock)return fail("Wait until the oven is ready.");
 return finishBake(farm,state.jobs.splice(index,1)[0]);
}
function bakeStage(state,job){
 const duration=Math.max(1,job.dueAt-job.startedAt);
 const progress=Math.max(0,Math.min(1,(state.clock-job.startedAt)/duration));
 const readyToTend=progress>=.35&&progress<.84&&job.dueAt-state.clock>=2000&&!job.tended;
 return {readyToTend,progress,label:progress===1?"Ready":progress<.35?"Proofing":progress>=.84?"Finishing":"Baking"};
}
function tendBake(farm,jobId){
 const state=farm.bakery,job=state.jobs.find(candidate=>candidate.id===Number(jobId));
 if(!job||!bakeStage(state,job).readyToTend)return fail("This batch does not need tending now.");
 job.tended=true;
 const savedMs=Math.min(6500,Math.round((job.dueAt-state.clock)*.28));
 job.dueAt-=savedMs;
 return {ok:true,action:"tendBake",recipe:job.recipe,job,savedMs,message:"Oven tended. This batch will finish sooner."};
}

function selectOrder(state,orderId){
 const id=typeof orderId==="string"?Number(orderId):orderId;
 return state.orders.find(order=>order.id===id);
}
function canServe(farm,orderId){
 const state=farm.bakery,order=selectOrder(state,orderId);
 return !!order&&order.dueAt>state.clock&&hasAmounts(state.products,order.items);
}
function orderReward(farm,order){
 return order.reward+Object.entries(order.items).reduce((bonus,[id,count])=>
  bonus+Math.max(0,production.proceeds(id,production.allocate(production.grades(farm,"baked",id),count))-production.unit(id)*count),0);
}
function serve(farm,orderId,now=Date.now(),staff=""){
 const state=farm.bakery,order=selectOrder(state,orderId);
 if(!order||order.dueAt<=state.clock)return fail("This bakery customer has left.");
 if(!hasAmounts(state.products,order.items))return fail("Finish baking this order first.");
 const earned=orderReward(farm,order);
 for(const [id,count] of Object.entries(order.items))production.take(farm,"baked",id,count);
 takeAmounts(state.products,order.items);
 state.orders=state.orders.filter(candidate=>candidate!==order);
 state.nextOrderAt=Math.min(state.nextOrderAt,state.clock+3000);
 state.sold++;
 const lines=Object.entries(order.items).map(([id,count])=>count+" × "+RECIPES[id].name);
 rules.recordCoins(farm,earned,"revenue",{category:"bakery",label:(staff?staff+" sold ":"Bakery order · ")+lines.join(", "),product:Object.keys(order.items)[0]});
 return {ok:true,action:"serveBakery",order,earned,message:`Served ${order.name} · ${earned} gold`};
}
function wholesaleDetails(farm){
 const state=farm.bakery,reserved={},items={};
 for(const order of state.orders){
  if(order.dueAt<=state.clock)continue;
  for(const [id,count] of Object.entries(order.items))reserved[id]=(reserved[id]||0)+count;
 }
 let count=0,earned=0;
 for(const [id,stock] of Object.entries(state.products)){
  const extra=stock-(reserved[id]||0);
  if(extra<=0)continue;
  items[id]=extra;
  count+=extra;
  earned+=production.proceeds(id,production.allocate(production.grades(farm,"baked",id),extra),.72);
 }
 return {items,count,earned};
}
function wholesale(farm){
 const {items,count,earned}=wholesaleDetails(farm);
 if(!count)return fail("All baked goods are reserved for orders.");
 for(const [id,qty] of Object.entries(items))production.take(farm,"baked",id,qty);
 takeAmounts(farm.bakery.products,items);
 rules.recordCoins(farm,earned,"revenue",{category:"wholesale",label:"Bakery surplus · "+count+" items"});
 return {ok:true,action:"wholesaleBakery",items,count,earned,
  message:`Sold ${count} surplus ${count===1?"item":"items"} · ${earned} gold`};
}

function nextOrder(farm,licensed){
 const state=farm.bakery;
 const id=state.nextOrderId++;
 const start=(id-1)%CUSTOMERS.length;
 const available=CUSTOMERS.map((customer,index)=>index).filter(index=>(state.level>=4||state.level>=3&&rules.business.premium(farm)||CUSTOMERS[index].kind!=="premium")&&
  !state.orders.some(order=>order.customer===index));
 const customer=available.find(index=>index>=start)??available[0];
 const {kind,patience}=CUSTOMERS[customer];
 const premiumRecipes=kind==="premium"?licensed.filter(id=>RECIPES[id].level>=3):[];
 const selection=premiumRecipes?.length?premiumRecipes:licensed;
 const recipe=selection[(id-1)%selection.length];
 const rush=farm.production.pressure==="thriving"&&kind!=="household"&&state.level>=3&&id%4===0;
 const count=(kind==="premium"?4:kind==="bulk"?3+id%3:1+Number(id%3===0))+(rush?Math.min(2,freeOvens(farm).length):0);
 const items={[recipe]:count};
 if(kind==="bulk"&&state.level>=2&&licensed.length>1)items[licensed[id%licensed.length]]=2;
 return orderFor(id,customer,items,state.clock,state.clock+patience);
}
function livestockInfo(farm,id){
 const spec=LIVESTOCK[id],state=farm.bakery,level=state[spec.level],pen=state.livestock[id],tier=spec.tiers[level];
 return {spec,level,pen,tier,due:state[spec.due],feedCount:Math.ceil(pen.animals/2),
  limit:spec.limits[level],remaining:Math.max(0,state[spec.due]-state.clock)};
}
function feedingBlockers(farm,id,crop){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id);
 const lack=feedCount-(farm.market.stock[crop]||0);
 return [
  !tier?"Build the animal shelter":"",
  !pen.animals?"Add animals first":"",
  due?"Feeding cycle already in progress":"",
  tier&&pen.stored>=tier.capacity?"Collect stored products first":"",
  !spec.feed.includes(crop)?"Choose a suitable feed crop":lack>0?"Need "+lack+" more "+rules.CROPS[crop].name:""
 ].filter(Boolean);
}
function feedAnimals(farm,id,crop,assisted=false){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id);
 const blockers=feedingBlockers(farm,id,crop);
 if(blockers.length)return fail(blockers.join(" · "));
 const organic=production.certification(farm,"organic").active&&(production.grades(farm,"market",crop).organic||0)>=feedCount;
 const lot=production.take(farm,"market",crop,feedCount,undefined,organic?"organic":"standard");
 takeAmounts(farm.market.stock,{[crop]:feedCount});
 farm.production.feed[id]=production.feedGrade(farm,id,crop,lot);
 const aid=assisted?staffing(farm,id):null;
 const equipment=rules.operations.condition(farm,id);
 farm.bakery[spec.due]=farm.bakery.clock+Math.round(tier.intervalMs*(assisted&&id==="dairy"?PANTRY_TIERS[farm.bakery.pantryLevel].chilled:1)*(assisted&&pen.equipment ? .7 : 1)*
  (aid&&aid.working<aid.required?1.36:1)*(assisted?Math.min(rules.operations.trainedRate(farm,"bakery:"+id),rules.operations.trainedRate(farm,"bakery:"+id+"Hand")):1)*
  (equipment.broken?1.65:rules.operations.efficiency(farm,id)));
 return {ok:true,action:"feed",pen:id,crop,message:`Fed with ${feedCount} ${rules.CROPS[crop].plural}.`};
}
function collectAnimals(farm,id,{destination=farm.production.routing[id],limit=Infinity}={}){
 const {spec,pen}=livestockInfo(farm,id),product=spec.product;
 const room={pantry:pantryRoom(farm,product),market:root.SunpatchMarket.stockRoom(farm,product),
  reserve:240-(farm.production.reserve[product]||0)};
 const available=Math.min(pen.stored,limit);
 const destinations=destination==="split"?[["pantry",Math.ceil(available/2)],["market",Math.floor(available/2)],["pantry",available],["market",available]]:
  [[destination==="manual"?"reserve":destination,available]];
 let moved=0;
 for(const [target,wanted] of destinations){
  const quantity=Math.max(0,Math.min(wanted,available-moved,room[target]||0));
  if(!quantity)continue;
  const stock=production.stock(farm,target);
  production.add(farm,target,product,production.take(farm,"pen:"+id,product,quantity));
  stock[product]=(stock[product]||0)+quantity;pen.stored-=quantity;room[target]-=quantity;moved+=quantity;
 }
 if(!moved)return fail(pen.stored?"The destination is full.":"No products ready to collect.");
 return {ok:true,action:"collectAnimal",pen:id,count:moved,product,message:`Collected ${moved} ${product}.`};
}
function buyAnimal(farm,id){
 const {spec,pen,limit}=livestockInfo(farm,id);
 if(pen.animals>=limit||!enoughCoins(farm,spec.animalPrice))return fail("An open animal space and enough gold are required.");
 rules.recordCoins(farm,-spec.animalPrice,"expenses",{label:"Bought "+spec.animal,product:spec.product});pen.animals++;
 return {ok:true,action:"buyAnimal",pen:id,message:`${spec.animal} added.`};
}
function staffing(farm,id){
 const roles={dairy:["dairy","dairyHand"],coop:["coop","coopHand"],bakery:["baker","counter"]}[id];
 const required=id==="bakery"?(farm.bakery.level>=4?2:farm.bakery.level?1:0):
  livestockInfo(farm,id).tier?.staff||Number(Boolean(livestockInfo(farm,id).tier));
 return {required,working:roles.filter(role=>staffStatus(farm,role)==="working").length};
}
function tickLivestock(farm,id,events,now,activeDepartment){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id),state=farm.bakery;
 if(!tier)return;
 if(due&&due<=state.clock){
  const count=Math.min(tier.capacity-pen.stored,tier.quantity+pen.animals-spec.starter);
  pen.stored+=count;
  production.add(farm,"pen:"+id,spec.product,{[production.finishedGrade(farm,spec.product,farm.production.feed[id])]:count});
  delete farm.production.feed[id];
  state[spec.due]=0;
  rules.operations.use(farm,id,1);
  events.push({type:"livestock-ready",pen:id,message:`${INGREDIENTS[spec.product].name} ready to collect.`});
 }
 const staff=staffStatus(farm,id,now)==="working"?id:id+"Hand";
 if(activeDepartment===id||staffStatus(farm,staff,now)!=="working"||rules.operations.condition(farm,id).broken)return;
 const crew=staffing(farm,id);
 if(pen.stored&&farm.production.routing[id]!=="manual"&&collectAnimals(farm,id).ok){
  if(id==="coop")rules.business.recordTask(farm,"bakery:"+staff,{asset:id,understaffed:crew.working<crew.required});
  events.push({type:"ingredient",ingredient:spec.product,pen:id,staff});
 }
 const crop=spec.feed.find(crop=>(farm.market.stock[crop]||0)>=feedCount);
 if(crop&&feedAnimals(farm,id,crop,true).ok){
  const incident=id==="dairy"&&rules.business.recordTask(farm,"bakery:"+staff,{asset:id,understaffed:crew.working<crew.required});
  if(incident)state[spec.due]+=3000;
  events.push({type:"feed",pen:id,crop,staff});
 }
}
function staffCapacity(farm){
 return {used:rules.housingUsed(farm),capacity:rules.housingCapacity(farm)};
}
function validAssignment(id,value){
 return value===""||id==="baker"&&Object.hasOwn(RECIPES,value)||(id==="processor"||STAFF[id]?.facility)&&Object.hasOwn(PROCESSING,value)&&(!STAFF[id].facility||STAFF[id].facility===PROCESSING[value].facility);
}
function staffStatus(farm,id,now=farm.dayClock){
 if(!Object.hasOwn(STAFF,id))return "locked";
 const state=farm.bakery,staff=state.staff[id];
 if(staff.hired)return rules.operations.shift(farm,"bakery:"+id,staff,now);
 const {used,capacity}=staffCapacity(farm);
 const facility=STAFF[id].facility?state.factories[STAFF[id].facility].tier:id==="processor"?Object.values(state.factories).some(factory=>factory.tier):
  Object.hasOwn(LIVESTOCK,id)?state[LIVESTOCK[id].level]:
  id==="dairyHand"?state.dairyLevel>=4:id==="coopHand"?state.coopLevel>=3:id==="counter"?state.level>=4:state.level;
 return facility&&used<capacity?"available":"locked";
}
function canHireStaff(farm,id,now=farm.dayClock){
 if(staffStatus(farm,id,now)!=="available")return false;
 const {hirePrice,dailyWage}=STAFF[id];
 return enoughCoins(farm,hirePrice+dailyWage);
}
function hireStaff(farm,id,now=farm.dayClock){
 if(!canHireStaff(farm,id,now))return fail("An open bunk, a workplace, and enough gold are required.");
 const {hirePrice,dailyWage,name}=STAFF[id];
 rules.recordCoins(farm,-hirePrice,"expenses",{label:"Hired "+name});rules.recordCoins(farm,-dailyWage,"wages",{label:"Payroll · "+name});
 farm.bakery.staff[id]={...emptyStaff(),hired:true,paidUntil:rules.dayEnd(now),assignment:""};
 rules.operations.startEmployment(farm,"bakery:"+id);
 if(farm.farmhouse)rules.operations.use(farm,"house",1);
 return {ok:true,action:"hireStaff",staff:id,spent:hirePrice+dailyWage,message:`${name} started a paid shift.`};
}
function dismissStaff(farm,id){
 if(!farm.bakery.staff[id]?.hired)return fail("This worker has not been hired.");
 farm.bakery.staff[id]=emptyStaff();
 rules.operations.dismiss(farm,"bakery:"+id);
 return {ok:true,action:"dismissStaff",staff:id,message:`${STAFF[id].name} dismissed.`};
}
function assignStaff(farm,id,value,target=12,policy=farm.bakery.staff[id]?.policy){
 const staff=farm.bakery.staff[id];
 if(!staff?.hired||id!=="baker"&&!operatorIds().includes(id)||!validAssignment(id,value))return fail("Choose a valid work assignment.");
 if(value&&id==="baker"&&!farm.bakery.licenses[value])return fail("Unlock this recipe to assign it.");
 if(value&&operatorIds().includes(id)&&!farm.bakery.factories[PROCESSING[value].facility].tier)return fail("Build this factory to assign it.");
 staff.assignment=value;
 staff.target=integer(Number(target),0,PANTRY_TIERS[farm.bakery.pantryLevel].goal,0);
 staff.policy=stockPolicy(policy);
 return {ok:true,action:"assignStaff",staff:id,message:value?"Work assignment saved.":"Automatic batches paused."};
}
function tickPayroll(farm,now=farm.dayClock,events=[]){
 const prior=events.length;
 for(const [id,spec] of Object.entries(STAFF)){
  const worker=farm.bakery.staff[id];
  const spent=rules.operations.pay(farm,"bakery:"+id,worker,spec.dailyWage,now);
  if(spent){
   events.push({type:"staff-paid",staff:id,spent});
  }
 }
 return events.length>prior;
}
function staffBakerySale(farm,id,order,now,events){
 const result=serve(farm,order.id,now,STAFF[id].name);
 const staffingLevel=staffing(farm,"bakery");
 const incident=rules.business.recordTask(farm,"bakery:"+id,{value:result.earned,asset:"bakery",understaffed:staffingLevel.working<staffingLevel.required});
 if(incident)farm.bakery.staff[id].nextAt+=3000;
 events.push({type:"staff-served",staff:id,order:result.order,earned:result.earned,message:result.message});
}
function tickWorkshopStaff(farm,id,now,events,activeDepartment){
 const state=farm.bakery,worker=state.staff[id];
 if(staffStatus(farm,id,now)!=="working"||worker.nextAt>state.clock)return;
 worker.nextAt=state.clock+Math.round(STAFF_INTERVAL_MS*PANTRY_TIERS[farm.bakery.pantryLevel].handling*rules.operations.trainedRate(farm,"bakery:"+id));
 if(id==="counter"){
  const order=state.orders.find(candidate=>canServe(farm,candidate.id));
  if(order)staffBakerySale(farm,id,order,now,events);
  return;
 }
 const assignment=worker.assignment;
 if(operatorIds().includes(id)){
  const work=operatorWork(farm,id,activeDepartment);
  if(!work.ready)return;
  const result=startProcess(farm,work.product,now,false,id);
  if(!result.ok)return;
  if(work.delegated){
   if(!--work.delegated.remaining)delete farm.production.delegated[work.facility];
  }else{
   const spent=automationSpend(farm);
   farm.operations.workshops.day=rules.dayNumber(farm.dayClock);
   farm.operations.workshops.spent=spent+result.spent;
  }
  const incident=rules.business.recordTask(farm,"bakery:"+id,{value:result.spent,asset:result.facility});
  if(incident)result.job.dueAt+=2500;
  events.push({type:"process-start",staff:id,facility:result.facility,product:work.product});
  return;
 }
 const finished=state.jobs.find(job=>job.manual&&job.dueAt<=state.clock);
 if(finished){
  const result=unloadBake(farm,finished.id);
  events.push({type:"staff-unloaded",staff:id,recipe:result.recipe,count:result.count});
  return;
 }
 const readyOrder=state.orders.find(order=>canServe(farm,order.id));
 if(readyOrder){
  staffBakerySale(farm,id,readyOrder,now,events);
  return;
 }
 const oven=state.jobs.find(job=>bakeStage(state,job).readyToTend);
 if(oven){
  tendBake(farm,oven.id);
  events.push({type:"staff-tended",staff:id,recipe:oven.recipe});
  return;
 }
 if(!assignment)return;
 const demand=state.orders.reduce((sum,order)=>sum+(order.items[assignment]||0),0);
 const stock=(state.products[assignment]||0)+state.jobs.filter(job=>job.recipe===assignment).length*RECIPES[assignment].yield;
 if(stock<demand&&canBake(farm,assignment)){
  const result=bake(farm,assignment,now,undefined,false,"bakery:"+id);
  const crew=staffing(farm,"bakery");
  if(result.ok){
   const incident=rules.business.recordTask(farm,"bakery:"+id,{value:RECIPES[assignment].unitValue*RECIPES[assignment].yield,asset:"oven:"+result.job.slot,understaffed:crew.working<crew.required});
   if(incident){result.job.dueAt+=3500;delete result.job.grade;}
   events.push({type:"staff-baking",staff:id,recipe:assignment});
  }
 }
}
function tick(farm,deltaMs,now=farm.dayClock,playerKitchen=false,activeDepartment=""){
 const state=farm.bakery,events=[];
 let handedOver=false;
 if(!state.level||!Number.isFinite(deltaMs)||deltaMs<1)return {changed:false,events};
 state.clock+=Math.floor(deltaMs);
 tickPayroll(farm,now,events);
 for(const id of Object.keys(LIVESTOCK))tickLivestock(farm,id,events,now,activeDepartment);
 tickFactories(farm,events,Math.floor(deltaMs),activeDepartment);
 state.jobs=state.jobs.filter(job=>{
  if(playerKitchen&&!job.manual){job.manual=true;handedOver=true;}
  if(job.dueAt>state.clock)return true;
  if(!job.ready){
   if(job.grade)job.grade=production.finishedGrade(farm,job.recipe,job.grade);
   rules.operations.use(farm,"oven:"+job.slot,2);
   rules.operations.use(farm,"bakery",1);
  }
  if(job.manual){
   if(!job.ready){
    job.ready=true;
    events.push({type:"oven-ready",recipe:job.recipe,slot:job.slot});
   }
   return true;
  }
  events.push({...finishBake(farm,job),type:"baked"});
  return false;
 });
 state.orders=state.orders.filter(order=>{
  if(order.dueAt>state.clock)return true;
  state.missed++;
  events.push({type:"expired",order,message:`${order.name} left the bakery.`});
  return false;
 });
 if(state.clock>=state.nextOrderAt&&state.orders.length<BAKERY_TIERS[state.level].orderLimit){
  const licensed=RECIPE_IDS.filter(id=>state.licenses[id]);
  if(licensed.length){
   const order=nextOrder(farm,licensed);
   state.orders.push(order);
   state.nextOrderAt=state.clock+ARRIVAL_MS;
   events.push({type:"arrival",order,message:`${order.name} placed a bakery order.`});
  }
 }
 if(!playerKitchen){
  tickWorkshopStaff(farm,"counter",now,events);
  tickWorkshopStaff(farm,"baker",now,events);
 }
 for(const [facility,request] of Object.entries(farm.production.delegated)){
  if((state.pantry[request.product]||0)+queuedIngredient(farm,request.product)>=request.amount){
   delete farm.production.delegated[facility];events.push({type:"request-covered"});
  }
 }
 for(const id of operatorIds())tickWorkshopStaff(farm,id,now,events,activeDepartment);
 return {changed:handedOver||events.length>0,events};
}

const api={BAKERY_TIERS,DAIRY_TIERS,COOP_TIERS,INGREDIENTS,SUPPLIES,PROCESSING,RECIPES,
 FACILITIES,operatorIds,operator,operatorWork,stockGoal,ingredientDemand,automationSpend,delegation,factoryInfo,canUpgradeFactory,upgradeFactory,factoryQuote,canStartProcess,startProcess,stageFactory,runFactory,needsHeat,heatFactory,factoryCollectionBlockers,collectProcess,orderReward,
 PANTRY_TIERS,pantryCapacity,pantryRoom,finishedCapacity,canUpgradePantry,upgradePantry,
 STAFF,staffStatus,tickPayroll,staffCapacity,canHireStaff,hireStaff,dismissStaff,assignStaff,
 STAFF_INTERVAL_MS,MIX_TAPS,staffing,recipeInputs,heldIngredient,cancelPrep,prepareIngredient,mixPrep,placePreparedBake,freeOvens,
 LIVESTOCK,livestockInfo,feedingBlockers,feedAnimals,collectAnimals,buyAnimal,
 initial,normalize,tick,nextBakeryUpgrade,canUpgradeBakery,upgradeBakery,nextDairyUpgrade,canUpgradeDairy,
 upgradeDairy,nextCoopUpgrade,canUpgradeCoop,upgradeCoop,canBuySupply,buySupply,canProcess,process,
 canUnlockRecipe,unlockRecipe,canBake,bake,placeBake,unloadBake,bakeStage,tendBake,canServe,serve,wholesaleDetails,wholesale};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchBakery=api;
})(typeof window!=="undefined"?window:globalThis);
