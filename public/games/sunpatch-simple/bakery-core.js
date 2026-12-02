/* Bakery construction, ingredient production, recipes, and customer orders. */
(function(root){
"use strict";
const rules=typeof module==="object"&&module.exports?require("./core.js"):root.SunpatchSimple;

const BAKERY_TIERS=[null,
 {name:"Sunpatch Bakery",price:4400,beds:12,harvests:24,slots:1,bakeMultiplier:1,orderLimit:2},
 {name:"Stone Oven Bakery",price:3800,beds:16,harvests:36,slots:2,bakeMultiplier:.8,orderLimit:3},
 {name:"Grand Bakehouse",price:7600,beds:22,harvests:56,slots:3,bakeMultiplier:.64,orderLimit:4}
];
const DAIRY_TIERS=[null,
 {name:"Dairy paddock",price:1350,quantity:2,intervalMs:26000,capacity:12},
 {name:"Two-cow dairy",price:2750,quantity:3,intervalMs:22000,capacity:24},
 {name:"Creamery",price:5200,quantity:5,intervalMs:17000,capacity:40}
];
const COOP_TIERS=[null,
 {name:"Henhouse",price:850,quantity:3,intervalMs:22000,capacity:15},
 {name:"Laying flock",price:2100,quantity:5,intervalMs:16000,capacity:30}
];
const LIVESTOCK={
 dairy:{label:"Dairy",animal:"Cow",icon:"🐄",product:"milk",level:"dairyLevel",due:"nextMilkAt",tiers:DAIRY_TIERS,
  starter:1,limits:[0,2,3,5],legacy:[0,1,2,3],animalPrice:950,automation:6900,feed:["corn","carrot"]},
 coop:{label:"Chicken coop",animal:"Hen",icon:"🐔",product:"eggs",level:"coopLevel",due:"nextEggAt",tiers:COOP_TIERS,
  starter:2,limits:[0,4,8],legacy:[0,2,4],animalPrice:280,automation:4200,feed:["corn","carrot"]}
};
const emptyPen=()=>({animals:0,stored:0,automatic:false});
const INGREDIENTS={
 wheat:{name:"Wheat",icon:"🌾"},flour:{name:"Flour",icon:"🌾"},sugar:{name:"Sugar",icon:"🧂"},
 milk:{name:"Milk",icon:"🥛"},eggs:{name:"Eggs",icon:"🥚"},butter:{name:"Butter",icon:"🧈"}
};
const SUPPLIES={wheat:{quantity:8,price:72}};
const PROCESSING={
 flour:{quantity:4,price:18,crops:{},ingredients:{wheat:4}},
 sugar:{quantity:4,price:20,crops:{sugarcane:3},ingredients:{}},
 butter:{quantity:1,price:22,crops:{},ingredients:{milk:2}}
};
const RECIPES={
 carrotCake:{name:"Carrot cake",icon:"🍰",level:1,licensePrice:1250,crops:{carrot:5},
  ingredients:{flour:2,sugar:2,milk:1,eggs:2},bakeFee:45,bakeMs:17000,yield:2,unitValue:170},
 strawberryShortcake:{name:"Strawberry shortcake",icon:"🍓",level:1,licensePrice:1750,crops:{strawberry:5},
  ingredients:{flour:2,sugar:2,milk:2,eggs:2},bakeFee:65,bakeMs:20000,yield:2,unitValue:230},
 blueberryPie:{name:"Blueberry pie",icon:"🥧",level:1,licensePrice:2200,crops:{blueberry:6},
  ingredients:{flour:3,sugar:2,butter:1},bakeFee:78,bakeMs:23000,yield:2,unitValue:265},
 cornCustard:{name:"Sweet corn custard tart",icon:"🧁",level:2,licensePrice:3400,crops:{corn:7},
  ingredients:{flour:2,sugar:2,milk:3,eggs:3},bakeFee:115,bakeMs:27000,yield:3,unitValue:270},
 celebrationCake:{name:"Berry celebration cake",icon:"🎂",level:3,licensePrice:6200,crops:{blueberry:8,strawberry:7},
  ingredients:{flour:4,sugar:4,butter:2,eggs:3,milk:2},bakeFee:160,bakeMs:34000,yield:3,unitValue:465}
};
const CUSTOMERS=[
 {name:"Eli",kind:"household",patience:112000,avatar:1},
 {name:"Tess",kind:"household",patience:87000,avatar:0},
 {name:"June",kind:"bulk",patience:154000,avatar:3},
 {name:"Farah",kind:"household",patience:126000,avatar:2},
 {name:"Marcos",kind:"bulk",patience:133000,avatar:1},
 {name:"Nia",kind:"household",patience:98000,avatar:2}
];
const INGREDIENT_IDS=Object.keys(INGREDIENTS),RECIPE_IDS=Object.keys(RECIPES);
const PANTRY_LIMIT=120,PRODUCT_LIMIT=100000;
const ARRIVAL_MS=21000;

function initial(){
 return {level:0,clock:0,pantry:{},livestock:{dairy:emptyPen(),coop:emptyPen()},dairyLevel:0,coopLevel:0,nextMilkAt:0,nextEggAt:0,
  licenses:{},jobs:[],products:{},orders:[],nextJobId:1,nextOrderId:1,nextOrderAt:0,sold:0,missed:0};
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
 return {id,customer,name,kind,avatar,items,createdAt,dueAt,reward:Math.ceil(value*(kind==="bulk"?1.24:1.1))};
}
function normalize(raw){
 const state=initial();
 if(!raw||typeof raw!=="object")return state;
 state.level=integer(raw.level,1,BAKERY_TIERS.length-1,0);
 if(!state.level)return state;
 const limit=Number.MAX_SAFE_INTEGER;
 state.clock=integer(raw.clock,0,limit,0);
 state.pantry=inventory(raw.pantry,INGREDIENT_IDS,PANTRY_LIMIT);
 state.dairyLevel=integer(raw.dairyLevel,0,DAIRY_TIERS.length-1,0);
 state.coopLevel=integer(raw.coopLevel,0,COOP_TIERS.length-1,0);
 state.nextMilkAt=integer(raw.nextMilkAt,0,limit,state.clock);
 state.nextEggAt=integer(raw.nextEggAt,0,limit,state.clock);
 for(const [id,spec] of Object.entries(LIVESTOCK)){
  const level=state[spec.level],saved=raw.livestock?.[id];
  if(!level){state[spec.due]=0;continue;}
  state.livestock[id]=saved?{
   animals:integer(saved.animals,1,spec.limits[level],spec.starter),
   stored:integer(saved.stored,0,spec.tiers[level].capacity,0),automatic:saved.automatic===true
  }:{...emptyPen(),animals:spec.legacy[level]};
  if(!saved&&!state[spec.due])state[spec.due]=state.clock+spec.tiers[level].intervalMs;
 }
 state.nextJobId=integer(raw.nextJobId,1,limit,1);
 state.nextOrderId=integer(raw.nextOrderId,1,limit,1);
 state.nextOrderAt=integer(raw.nextOrderAt,0,limit,state.clock);
 state.sold=integer(raw.sold,0,limit,0);
 state.missed=integer(raw.missed,0,limit,0);
 const licensed=RECIPE_IDS.filter(id=>raw.licenses?.[id]===true&&RECIPES[id].level<=state.level);
 state.licenses=Object.fromEntries(licensed.map(id=>[id,true]));
 state.products=inventory(raw.products,licensed,PRODUCT_LIMIT);
 if(Array.isArray(raw.jobs)){
  const seen=new Set();
  for(const job of raw.jobs.slice(0,BAKERY_TIERS[state.level].slots)){
   const id=integer(job?.id,1,limit-1,0),dueAt=integer(job?.dueAt,1,limit,0);
   if(!id||seen.has(id)||!dueAt||!licensed.includes(job.recipe))continue;
   state.jobs.push({id,recipe:job.recipe,dueAt,startedAt:integer(job.startedAt,0,dueAt-1,Math.max(0,dueAt-RECIPES[job.recipe].bakeMs))});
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
 if(!canUpgradeBakery(farm))return fail(`Save ${tier.price+rules.seedReserve(farm)} coins for ${tier.name}.`);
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
 if(!canExpandLivestock(farm,tier))return fail(`Save ${tier.price+rules.seedReserve(farm)} coins for ${tier.name}.`);
 rules.recordCoins(farm,-tier.price);
 if(!state[levelKey]){state.livestock[id].animals=starter;state[clockKey]=0;}
 const level=++state[levelKey];
 return {ok:true,action,level,spent:tier.price,message:`${tier.name} is ready.`};
}
function upgradeDairy(farm){return upgradeLivestock(farm,"dairy","upgradeDairy");}
function upgradeCoop(farm){return upgradeLivestock(farm,"coop","upgradeCoop");}

function pantryHasSpace(farm,id,quantity){return (farm.bakery.pantry[id]||0)+quantity<=PANTRY_LIMIT;}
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
 if(!enoughCoins(farm,supply.price))return fail("Save more coins to buy supplies.");
 rules.recordCoins(farm,-supply.price);
 addPantry(farm,id,supply.quantity);
 return {ok:true,action:"buySupply",ingredient:id,count:supply.quantity,spent:supply.price,
  message:`Bought ${supply.quantity} wheat.`};
}
function hasInputs(farm,formula){
 return hasAmounts(farm.market?.stock,formula.crops)&&hasAmounts(farm.bakery.pantry,formula.ingredients);
}
function consumeInputs(farm,formula){
 takeAmounts(farm.market?.stock,formula.crops);
 takeAmounts(farm.bakery.pantry,formula.ingredients);
}
function canProcess(farm,id){
 if(!Object.hasOwn(PROCESSING,id))return false;
 const formula=PROCESSING[id];
 return farm.bakery.level>0&&hasInputs(farm,formula)&&enoughCoins(farm,formula.price)&&pantryHasSpace(farm,id,formula.quantity);
}
function process(farm,id){
 if(!farm.bakery.level)return fail("Build the bakery to process ingredients.");
 if(!Object.hasOwn(PROCESSING,id))return fail("Choose an ingredient to make.");
 const formula=PROCESSING[id];
 if(!pantryHasSpace(farm,id,formula.quantity))return fail("Make room in the pantry first.");
 if(!hasInputs(farm,formula))return fail("Gather the ingredients shown first.");
 if(!enoughCoins(farm,formula.price))return fail("Save more coins to process ingredients.");
 consumeInputs(farm,formula);
 rules.recordCoins(farm,-formula.price);
 addPantry(farm,id,formula.quantity);
 return {ok:true,action:"process",ingredient:id,count:formula.quantity,spent:formula.price,
  message:`Made ${formula.quantity} ${INGREDIENTS[id].name.toLowerCase()}.`};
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
 if(!enoughCoins(farm,spec.licensePrice))return fail(`Save ${spec.licensePrice+rules.seedReserve(farm)} coins for the recipe.`);
 rules.recordCoins(farm,-spec.licensePrice);
 farm.bakery.licenses[id]=true;
 return {ok:true,action:"unlockRecipe",recipe:id,spent:spec.licensePrice,message:`${spec.name} recipe unlocked.`};
}
function hasProductSpace(state,id){
 const waiting=state.jobs.filter(job=>job.recipe===id).length;
 return (state.products[id]||0)+(waiting+1)*RECIPES[id].yield<=PRODUCT_LIMIT;
}
function canBake(farm,id){
 if(!Object.hasOwn(RECIPES,id))return false;
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 return !!tier&&state.licenses[id]===true&&state.jobs.length<tier.slots&&
  hasProductSpace(state,id)&&hasInputs(farm,spec)&&enoughCoins(farm,spec.bakeFee);
}
function bake(farm,id){
 if(!Object.hasOwn(RECIPES,id))return fail("Choose a recipe to bake.");
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 if(!tier||!state.licenses[id])return fail("Unlock this recipe first.");
 if(state.jobs.length>=tier.slots)return fail("The ovens are full.");
 if(!hasProductSpace(state,id))return fail("Sell some baked goods to make room.");
 if(!hasInputs(farm,spec))return fail("Bring the listed farm crops to the market and fill the pantry first.");
 if(!enoughCoins(farm,spec.bakeFee))return fail(`Save ${spec.bakeFee+rules.seedReserve(farm)} coins to start the batch.`);
 consumeInputs(farm,spec);
 rules.recordCoins(farm,-spec.bakeFee);
 const job={id:state.nextJobId++,recipe:id,startedAt:state.clock,dueAt:state.clock+Math.round(spec.bakeMs*tier.bakeMultiplier)};
 state.jobs.push(job);
 return {ok:true,action:"bake",job,recipe:id,spent:spec.bakeFee,message:`${spec.name} is in the oven.`};
}

function selectOrder(state,orderId){
 const id=typeof orderId==="string"?Number(orderId):orderId;
 return state.orders.find(order=>order.id===id);
}
function canServe(farm,orderId){
 const state=farm.bakery,order=selectOrder(state,orderId);
 return !!order&&order.dueAt>state.clock&&hasAmounts(state.products,order.items);
}
function serve(farm,orderId){
 const state=farm.bakery,order=selectOrder(state,orderId);
 if(!order||order.dueAt<=state.clock)return fail("This bakery customer has left.");
 if(!hasAmounts(state.products,order.items))return fail("Finish baking this order first.");
 takeAmounts(state.products,order.items);
 state.orders=state.orders.filter(candidate=>candidate!==order);
 state.nextOrderAt=Math.min(state.nextOrderAt,state.clock+3000);
 state.sold++;
 rules.recordCoins(farm,order.reward,"revenue");
 return {ok:true,action:"serveBakery",order,earned:order.reward,message:`Served ${order.name} · ${order.reward} coins`};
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
  earned+=extra*Math.floor(RECIPES[id].unitValue*.72);
 }
 return {items,count,earned};
}
function wholesale(farm){
 const {items,count,earned}=wholesaleDetails(farm);
 if(!count)return fail("All baked goods are reserved for orders.");
 takeAmounts(farm.bakery.products,items);
 rules.recordCoins(farm,earned,"revenue");
 return {ok:true,action:"wholesaleBakery",items,count,earned,
  message:`Sold ${count} surplus ${count===1?"item":"items"} · ${earned} coins`};
}

function nextOrder(state,licensed){
 const id=state.nextOrderId++;
 const start=(id-1)%CUSTOMERS.length;
 const available=CUSTOMERS.map((customer,index)=>index).filter(index=>!state.orders.some(order=>order.customer===index));
 const customer=available.find(index=>index>=start)??available[0];
 const {kind,patience}=CUSTOMERS[customer];
 const recipe=licensed[(id-1)%licensed.length],count=kind==="bulk"?3+id%3:1+Number(id%3===0);
 const items={[recipe]:count};
 if(kind==="bulk"&&state.level>=2&&licensed.length>1)items[licensed[id%licensed.length]]=2;
 return orderFor(id,customer,items,state.clock,state.clock+patience);
}
function livestockInfo(farm,id){
 const spec=LIVESTOCK[id],state=farm.bakery,level=state[spec.level],pen=state.livestock[id],tier=spec.tiers[level];
 return {spec,level,pen,tier,due:state[spec.due],feedCount:Math.ceil(pen.animals/2),
  limit:spec.limits[level],remaining:Math.max(0,state[spec.due]-state.clock)};
}
function feedAnimals(farm,id,crop){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id);
 if(!tier||!pen.animals||due||pen.stored>=tier.capacity)return fail("Wait for the batch or collect stored products first.");
 if(!spec.feed.includes(crop)||(farm.market.stock[crop]||0)<feedCount)return fail("Deliver enough feed crops to the market.");
 takeAmounts(farm.market.stock,{[crop]:feedCount});
 farm.bakery[spec.due]=farm.bakery.clock+tier.intervalMs;
 return {ok:true,action:"feed",pen:id,message:`Fed with ${feedCount} ${rules.CROPS[crop].plural}.`};
}
function collectAnimals(farm,id){
 const {spec,pen}=livestockInfo(farm,id);
 const quantity=Math.min(pen.stored,PANTRY_LIMIT-(farm.bakery.pantry[spec.product]||0));
 if(!quantity)return fail(pen.stored?"The bakery pantry is full.":"No products ready to collect.");
 addPantry(farm,spec.product,quantity);pen.stored-=quantity;
 return {ok:true,action:"collectAnimal",pen:id,message:`Collected ${quantity} ${spec.product}.`};
}
function buyAnimal(farm,id){
 const {spec,pen,limit}=livestockInfo(farm,id);
 if(pen.animals>=limit||!enoughCoins(farm,spec.animalPrice))return fail("An open animal space and enough coins are required.");
 rules.recordCoins(farm,-spec.animalPrice);pen.animals++;
 return {ok:true,action:"buyAnimal",pen:id,message:`${spec.animal} added.`};
}
function automateAnimals(farm,id){
 const {spec,pen,level}=livestockInfo(farm,id);
 if(level<2||pen.automatic||!enoughCoins(farm,spec.automation))return fail("Upgrade the building and save for automation.");
 rules.recordCoins(farm,-spec.automation);pen.automatic=true;
 return {ok:true,action:"automate",pen:id,message:"Automatic feeding and collection installed."};
}
function tickLivestock(farm,id,events){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id),state=farm.bakery;
 if(!tier)return;
 if(due&&due<=state.clock){
  pen.stored+=Math.min(tier.capacity-pen.stored,tier.quantity+pen.animals-spec.starter);
  state[spec.due]=0;
  events.push({type:"livestock-ready",pen:id,message:`${INGREDIENTS[spec.product].name} ready to collect.`});
 }
 if(!pen.automatic)return;
 if(pen.stored&&collectAnimals(farm,id).ok)events.push({type:"ingredient",ingredient:spec.product});
 const crop=spec.feed.find(crop=>(farm.market.stock[crop]||0)>=feedCount);
 if(crop&&feedAnimals(farm,id,crop).ok)events.push({type:"feed",pen:id});
}
function tick(farm,deltaMs){
 const state=farm.bakery,events=[];
 if(!state.level||!Number.isFinite(deltaMs)||deltaMs<1)return {changed:false,events};
 state.clock+=Math.floor(deltaMs);
 for(const id of Object.keys(LIVESTOCK))tickLivestock(farm,id,events);
 state.jobs=state.jobs.filter(job=>{
  if(job.dueAt>state.clock)return true;
  const spec=RECIPES[job.recipe];
  state.products[job.recipe]=(state.products[job.recipe]||0)+spec.yield;
  events.push({type:"baked",recipe:job.recipe,count:spec.yield,message:`${spec.name} is ready.`});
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
   const order=nextOrder(state,licensed);
   state.orders.push(order);
   state.nextOrderAt=state.clock+ARRIVAL_MS;
   events.push({type:"arrival",order,message:`${order.name} placed a bakery order.`});
  }
 }
 return {changed:events.length>0,events};
}

const api={BAKERY_TIERS,DAIRY_TIERS,COOP_TIERS,INGREDIENTS,SUPPLIES,PROCESSING,RECIPES,
 LIVESTOCK,livestockInfo,feedAnimals,collectAnimals,buyAnimal,automateAnimals,
 initial,normalize,tick,nextBakeryUpgrade,canUpgradeBakery,upgradeBakery,nextDairyUpgrade,canUpgradeDairy,
 upgradeDairy,nextCoopUpgrade,canUpgradeCoop,upgradeCoop,canBuySupply,buySupply,canProcess,process,
 canUnlockRecipe,unlockRecipe,canBake,bake,canServe,serve,wholesaleDetails,wholesale};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchBakery=api;
})(typeof window!=="undefined"?window:globalThis);
