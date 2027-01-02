/* Sunpatch: crop growth, carrying and loading, market sales and farm expansion. */
(function(root){
"use strict";
const economyModule=root.SunpatchEstateEconomy||(typeof module==="object"?require("./estate-economy.js"):null);
const notificationsModule=root.SunpatchEstateNotifications||(typeof module==="object"?require("./estate-notifications.js"):null);
const regionalModule=root.SunpatchRegional||(typeof module==="object"?require("./regional-core.js"):null);
const prosperityModule=root.SunpatchProsperity||(typeof module==="object"?require("./prosperity-core.js"):null);
const transitModule=root.SunpatchTransit||(typeof module==="object"?require("./transit-core.js"):null);
const groceryModule=root.SunpatchGroceryModule||require("./grocery-core.js");
const restaurantModule=root.SunpatchRestaurant||require("./restaurant-core.js");
const logisticsModule=root.SunpatchLogistics||require("./logistics-core.js");
const confectioneryModule=root.SunpatchConfectionery||require("./confectionery-core.js");
const juiceModule=root.SunpatchJuicery||require("./juicery-core.js");
const artisanModule=root.SunpatchArtisan||require("./artisan-core.js");
const productionModule=root.SunpatchProduction||require("./production-core.js");
const businessModule=root.SunpatchBusiness||require("./business-core.js");
const neighborhoodModule=root.SunpatchNeighborhood||require("./neighborhood-core.js");
const operationsModule=root.SunpatchOperations||require("./operations-core.js");
const STARTER_TOTAL=6, GROW_MS=6500, HARVEST_VALUE=12, SEED_COST=2;
const START_COINS=12, START_SEEDS=0, FIELD_PRICE=250, SAVE_VERSION=21, BASKET_LIMIT=6;
const CROP_SAVE_VERSION=5, EGGPLANT_PATCH_TOTAL=9, EGGPLANT_PATCH_GROW_MS=8500;
const CREW_SAVE_VERSION=7, FIELD_SAVE_VERSION=8, MARKET_SAVE_VERSION=9, BAKERY_SAVE_VERSION=10, LEGACY_CRATE_CAPACITY=18;
const HOUSE_SAVE_VERSION=11, ESTATE_SAVE_VERSION=12, LEGACY_FIELD_COUNT=4;
const FIELDS=[
 {name:"Sunflower Meadow",shortName:"Sunflower",start:0,offsetX:0,offsetY:0,price:0},
 {name:"Clover Grove",shortName:"Clover",start:6,offsetX:0,offsetY:380,price:FIELD_PRICE},
 {name:"Honeybrook Field",shortName:"Honeybrook",start:12,offsetX:1300,offsetY:0,price:650},
 {name:"Willowbank Field",shortName:"Willowbank",start:18,offsetX:1300,offsetY:380,price:1050},
 {name:"Golden Acre",shortName:"Golden Acre",start:24,offsetX:2600,offsetY:0,price:4400},
 {name:"Orchard Rise",shortName:"Orchard Rise",start:30,offsetX:2600,offsetY:380,price:7400},
 {name:"Millbrook",shortName:"Millbrook",start:36,offsetX:3900,offsetY:0,price:10800},
 {name:"Sunset Ridge",shortName:"Sunset Ridge",start:42,offsetX:3900,offsetY:380,price:15600}
];
const TOTAL=FIELDS.length*STARTER_TOTAL;
const UNLOCK_PRICES=[8,14,22,32,45,null,55,70,95,125,160,null,
 205,240,280,325,380,null,420,475,540,610,690,
 null,820,940,1080,1250,1450,null,1700,1900,2150,2400,2700,
 null,3000,3350,3750,4200,4700,null,5200,5750,6350,7000,7700];
const LEGACY_CAPACITIES=[1,3,6,12,20,36];
const CARRIERS=[
 {name:"Hands",capacity:1,price:0,icon:"🤲"},
 {name:"Small basket",capacity:3,price:35,icon:"🧺"},
 {name:"Large basket",capacity:6,price:90,icon:"🧺"},
 {name:"Wheelbarrow",capacity:12,price:225,icon:"🛒",vehicle:true},
 {name:"Tractor",capacity:36,price:550,icon:"🚜",vehicle:true}
];
const TRAILERS=[
 {name:"Produce trailer",price:1750,capacity:18},
 {name:"Farm wagon",price:4200,capacity:24},
 {name:"Heavy wagon",price:8500,capacity:30},
 {name:"Cold produce trailer",price:88000,beds:48,capacity:64},
 {name:"Estate freight trailer",price:175000,beds:48,capacity:100}
];
const TRACTOR=CARRIERS.length-1;
const TRAILER_TOTALS=[0];
for(const {capacity} of TRAILERS)TRAILER_TOTALS.push(TRAILER_TOTALS.at(-1)+capacity);
const MAX_VEHICLE_CAPACITY=operationsModule.CARGO_BODIES.at(-1).capacity+TRAILER_TOTALS.at(-1);
const IRRIGATION=[
 {name:"Hand watering",price:0,rate:1,labor:"Water each bed"},
 {name:"Dug channels",price:540,rate:.82,labor:"Water the whole field in one action"},
 {name:"Drip lines",price:1350,rate:.63,labor:"Automatically waters new plantings"},
 {name:"Sprinklers",price:3000,rate:.45,labor:"Automatically waters new plantings"}
];
const CROPS={
 carrot:{name:"Carrots",singular:"carrot",plural:"carrots",icon:"🥕",seedCost:SEED_COST,growthMs:GROW_MS,unitValue:HARVEST_VALUE,regrows:0,unlockAt:0,unlockPrice:0},
 strawberry:{name:"Strawberries",singular:"strawberry",plural:"strawberries",icon:"🍓",seedCost:12,growthMs:9000,unitValue:19,yield:4,regrows:1,unlockAt:3,unlockPrice:38},
 blueberry:{name:"Blueberries",singular:"blueberry",plural:"blueberries",icon:"🫐",seedCost:16,growthMs:11500,unitValue:22,yield:5,regrows:1,unlockAt:6,unlockPrice:72},
 pineapple:{name:"Pineapple",singular:"pineapple",plural:"pineapples",icon:"🍍",seedCost:17,growthMs:12500,unitValue:28,yield:4,regrows:0,unlockAt:10,unlockPrice:115},
 corn:{name:"Corn",singular:"ear of corn",plural:"ears of corn",icon:"🌽",seedCost:15,growthMs:11000,unitValue:23,yield:5,regrows:0,unlockAt:14,unlockPrice:175},
 watermelon:{name:"Watermelon",singular:"watermelon",plural:"watermelons",icon:"🍉",seedCost:22,growthMs:17000,unitValue:43,yield:3,regrows:0,unlockAt:18,unlockPrice:240},
 sugarcane:{name:"Sugarcane",singular:"sugarcane stalk",plural:"sugarcane stalks",icon:"🎋",seedCost:26,growthMs:19000,unitValue:31,yield:5,regrows:0,unlockAt:26,unlockPrice:520},
 wheat:{name:"Wheat",singular:"bundle of wheat",plural:"bundles of wheat",icon:"🌾",seedCost:10,growthMs:13500,unitValue:13,yield:6,regrows:0,unlockAt:32,unlockPrice:780},
 ...juiceModule.FRUIT
};
const WORKER_DAY_MS=25*60*1000;
const HOUSE_TIERS=[
 {name:"Farmhouse",price:0,farmBeds:0,slots:0},
 {name:"Farmhouse & bunkroom",price:4800,farmBeds:12,slots:2},
 {name:"Farmstead lodge",price:9700,farmBeds:18,slots:4},
 {name:"Estate bunkhouse",price:14800,farmBeds:24,slots:8},
 {name:"Orchard manor",price:34500,farmBeds:36,slots:16},
 {name:"Estate offices",price:48000,farmBeds:42,slots:32},
 {name:"Sunpatch headquarters",price:72500,farmBeds:48,slots:64}
];
const RELIEF={hirePrice:780,dailyWage:110};
const FIELD_WORKERS=[
 {name:"Maya",hirePrice:90,dailyWage:24,unlockAt:3},
 {name:"Mateo",hirePrice:145,dailyWage:38,unlockAt:7},
 {name:"Amina",hirePrice:230,dailyWage:58,unlockAt:13},
 {name:"Hana",hirePrice:320,dailyWage:82,unlockAt:19},
 {name:"Leila",hirePrice:780,dailyWage:110,unlockAt:25},
 {name:"Nico",hirePrice:1250,dailyWage:138,unlockAt:31},
 {name:"Mae",hirePrice:1850,dailyWage:166,unlockAt:37},
 {name:"Sami",hirePrice:2800,dailyWage:198,unlockAt:43}
];
const HAULER={name:"Hauler",hirePrice:180,dailyWage:42,unlockAt:STARTER_TOTAL};
const PLANTERS=[
 {name:"Ines",hirePrice:650,dailyWage:90,unlockAt:6},
 {name:"Tariq",hirePrice:850,dailyWage:115,unlockAt:9},
 {name:"Jin",hirePrice:1100,dailyWage:145,unlockAt:15},
 {name:"Elena",hirePrice:1450,dailyWage:185,unlockAt:21},
 {name:"Rui",hirePrice:2200,dailyWage:225,unlockAt:27},
 {name:"Inez",hirePrice:3250,dailyWage:265,unlockAt:33},
 {name:"Kofi",hirePrice:4700,dailyWage:315,unlockAt:39},
 {name:"Noa",hirePrice:6500,dailyWage:370,unlockAt:45}
];
const PLANTER_BASE_CROPS=3,PLANTER_CROP_LIMIT=6;
const PLANTER_SLOT_PRICES=[500,1000,2000];
const CRATE_TIERS=[
 {capacity:12,price:0},
 {capacity:24,price:140},
 {capacity:42,price:320},
 {capacity:64,price:650},
 {capacity:96,price:2600,beds:24,name:"Reinforced crate"},
 {capacity:144,price:5900,beds:36,name:"Produce pallet"},
 {capacity:192,price:11900,beds:48,name:"Collection bay"},
 {capacity:320,price:38000,beds:48,name:"Covered collection shed"},
 {capacity:520,price:82000,beds:48,name:"Produce store"},
 {capacity:820,price:158000,beds:48,name:"Cold collection depot"}
];
// Preserve original tier indexes; further purchases expand storage, not production speed.
while (CRATE_TIERS.at(-1).capacity<1e9) {
 const previous=CRATE_TIERS.at(-1),level=CRATE_TIERS.length;
 CRATE_TIERS.push({...previous,name:"Collection depot expansion "+level,capacity:Math.min(1e9,Math.ceil(previous.capacity*1.5/10)*10),price:previous.price+85000});
}
const CROP_IDS=Object.keys(CROPS);
const CULTIVATION=[
 {name:"Standard cultivation",price:0,beds:0,irrigation:0,yield:0,doses:0,handling:1},
 {name:"Improved soil",price:4200,beds:18,irrigation:0,yield:1,doses:0,handling:1},
 {name:"Intensive cultivation",price:8500,beds:30,irrigation:1,yield:2,doses:0,handling:.95},
 {name:"Precision farming",price:12000,beds:42,irrigation:2,yield:4,doses:6,handling:.88},
 {name:"Estate cultivation",price:22000,beds:48,irrigation:3,yield:6,doses:12,handling:.78},
 {name:"Commercial cultivation",price:42000,beds:48,irrigation:3,yield:10,scale:1.4,doses:16,handling:.72,harvest:46,storage:192},
 {name:"High-density production",price:85000,beds:48,irrigation:3,yield:14,scale:1.95,doses:20,handling:.64,harvest:57,storage:320},
 {name:"Mechanized harvest",price:145000,beds:48,irrigation:3,yield:16,scale:2.45,doses:24,handling:.49,harvest:130,storage:520},
 {name:"Intensive estate production",price:245000,beds:48,irrigation:3,yield:20,scale:3.25,doses:28,handling:.42,harvest:190,storage:820},
 {name:"High-density cultivation",price:650000,beds:48,irrigation:3,yield:46,scale:1.9,doses:32,handling:.58,harvest:140,storage:420},
 {name:"Precision estate cultivation",price:1100000,beds:48,irrigation:3,yield:68,scale:2.1,doses:36,handling:.54,harvest:160,storage:520},
 {name:"Protected crop systems",price:1800000,beds:48,irrigation:3,yield:92,scale:2.3,doses:40,handling:.50,harvest:180,storage:640},
 {name:"Automated greenhouse complex",price:2900000,beds:48,irrigation:3,yield:118,scale:2.5,doses:44,handling:.46,harvest:200,storage:780},
 {name:"Apex estate production",price:4500000,beds:48,irrigation:3,yield:149,scale:2.7,doses:48,handling:.42,harvest:240,storage:960}
];
const SPECIALTIES={
 none:{name:"General planting",crops:[]},
 grain:{name:"Grain & processing",crops:["wheat","corn","sugarcane"]},
 berries:{name:"Berry rows",crops:["strawberry","blueberry"]},
 fruit:{name:"Heavy fruit",crops:["watermelon","pineapple"]},
 vegetables:{name:"Vegetables",crops:["carrot"]},
 soft:{name:"Soft fruit",crops:["strawberry","blueberry","watermelon","pineapple"]},
 orchard:{name:"Orchard & vines",crops:Object.keys(juiceModule.FRUIT)},
 organic:{name:"Organic production",crops:[]}
};
const SPECIALTY_PRICE=4200;
function cultivation(s,field){return CULTIVATION[s?.cultivation?.[field]]||CULTIVATION[0];}
function nextCultivation(s,field){return CULTIVATION[s.cultivation[field]+1]||null;}
function cultivationIrrigation(s,field){
 const next=nextCultivation(s,field);
 if(!next)return null;
 return s.irrigation[field]<next.irrigation?{type:"fieldIrrigation",field,amount:next.irrigation}:null;
}
function cultivationBlockers(s,field){
 const next=nextCultivation(s,field);
 if(!next||!fieldOpened(s,field))return ["Open this field to cultivate it"];
 return [s.unlocked<next.beds?`Beds ${s.unlocked} / ${next.beds}`:"",
  s.irrigation[field]<next.irrigation?`Requires ${IRRIGATION[next.irrigation].name} · ${IRRIGATION[s.irrigation[field]].name} installed`:""].filter(Boolean);
}
function improveCultivation(s,field){
 const next=nextCultivation(s,field);
 const blockers=next?cultivationBlockers(s,field):["Cultivation fully upgraded"];
 const quote=affordability(s,next?.price||0,blockers);
 if(!quote.ok)return {ok:false,message:quote.blockers.join(" · ")||"More gold required"};
 recordCoins(s,-next.price,"expenses",{category:"capital",label:next.name+" · "+FIELDS[field].shortName});
 s.cultivation[field]++;
 return {ok:true,message:next.name+" installed."};
}
function specialize(s,field,id){
 if(!Object.hasOwn(SPECIALTIES,id)||!fieldOpened(s,field)||s.cultivation[field]<2||id===s.specialties[field]||
  !affordability(s,SPECIALTY_PRICE).ok)return {ok:false,message:"Specialization needs intensive cultivation and funds."};
 recordCoins(s,-SPECIALTY_PRICE,"expenses",{label:SPECIALTIES[id].name+" specialization"});
 s.specialties[field]=id;
 const worker=s.planters[field];
 worker.category=Boolean(SPECIALTIES[id].crops.length);
 worker.excluded=[];
 worker.cursor=0;
 return {ok:true,message:SPECIALTIES[id].name+" selected."};
}
function affordability(s,cost=0,blockers=[],protectSeeds=true){
 const reserve=protectSeeds&&cost>0?seedReserve(s):0;
 return {cost,balance:s.coins,reserve,shortfall:Math.max(0,cost+reserve-s.coins),blockers,
  ok:!blockers.length&&s.coins>=cost+reserve};
}
const PLOTS=FIELDS.flatMap(field=>Array.from({length:STARTER_TOTAL},(_,i)=>({
 x:field.offsetX+620+(i%3)*190,y:field.offsetY+670+Math.floor(i/3)*160
})));
function emptyPlot(){return {phase:"empty",crop:"carrot",regrows:0,wateredAt:0,remaining:0};}
function emptyWorker(){return {hired:false,paidUntil:0};}
function emptyPlanter(){return {...emptyWorker(),crops:[],cursor:0,bedCursor:0};}
function emptyCrate(){return {level:0,cargo:{}};}
function initial(){
 return {version:SAVE_VERSION,coins:START_COINS,seeds:START_SEEDS,unlocked:1,carrier:0,ownedCarriers:[0],trailers:0,
  carried:0,loaded:0,carriedByCrop:{},loadedByCrop:{},rescueUsed:false,cropAccess:{},
  fieldWorkers:FIELDS.map(emptyWorker),crates:FIELDS.map(emptyCrate),
  planters:FIELDS.map(emptyPlanter),planterSlots:FIELDS.map(()=>PLANTER_BASE_CROPS),irrigation:FIELDS.map(()=>0),cultivation:FIELDS.map(()=>0),specialties:FIELDS.map(()=>"none"),
  grocery:groceryModule.initial(),hauler:emptyWorker(),market:root.SunpatchMarket?.initial()??null,
  bakery:root.SunpatchBakery?.initial()??null,
  farmhouse:0, dayClock:0, ledger:{}, economy:economyModule?.initial(), notifications:notificationsModule?.initial(), prosperity:prosperityModule.initial(), regional:regionalModule?.initial(), transit:transitModule?.initial()??null, neighborhood:neighborhoodModule.initial(), operations:operationsModule.initial(),business:businessModule.initial(),production:productionModule.initial(),artisan:artisanModule.initial(),juicery:juiceModule.initial(),logistics:logisticsModule.initial(),confectionery:confectioneryModule.initial(), restaurant:restaurantModule.initial(), relief:FIELDS.map(emptyWorker),
  plots:Array.from({length:TOTAL},emptyPlot),harvests:0};
}
function finite(n,min,max,otherwise){
 return Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
}
function dayNumber(clock){return Math.floor(clock/WORKER_DAY_MS)+1;}
function dayEnd(clock){return dayNumber(clock)*WORKER_DAY_MS;}
function ledgerDay(s){return "day-"+dayNumber(s.dayClock);}
function advanceDay(s,elapsed,active){
 if(!active||!Number.isFinite(elapsed)||elapsed<=0)return false;
 const before=dayNumber(s.dayClock);
 s.dayClock+=elapsed;
 return dayNumber(s.dayClock)!==before;
}
function ledgerOrder(day){return day.startsWith("day-")?1e8+Number(day.slice(4)):Number(day.replaceAll("-",""));}
function recordCoins(s,delta,kind="expenses",details){
 const day=ledgerDay(s);
 s.coins+=delta;
 production.recent(s,delta,kind,typeof details==="object"?details:undefined);
 if(kind!=="finance"){
  const entry=s.ledger[day]??={revenue:0,wages:0,expenses:0};
  entry[kind]=(entry[kind]||0)+Math.abs(delta);
  const classification=api.economy?.classify(kind,details);
  if(classification&&delta<0){
   const variablePart=classification==="fixed"?Math.min(-delta,details?.variablePart||0):0;
   entry[classification]=(entry[classification]||0)-delta-variablePart;
   if(variablePart)entry.variable=(entry.variable||0)+variablePart;
  }
 }
 if(kind==="wages"&&delta<0){
  if(details?.employee)prosperity.wage(s,details.employee,-delta);
  api.economy?.payroll(s,-delta,details?.employee,details?.leave===true);
 }
 if(delta>0)prosperity.enforce(s);
 const days=Object.keys(s.ledger).sort((a,b)=>ledgerOrder(a)-ledgerOrder(b));
 if(days.length>14)delete s.ledger[days[0]];
}
function upgradeHouse(s){
 const tier=HOUSE_TIERS[s.farmhouse+1];
 if(!tier)return {ok:false,message:"The farmhouse is fully upgraded."};
 if(s.unlocked<tier.farmBeds)return {ok:false,message:"Requires "+tier.farmBeds+" farm beds opened."};
 if(s.coins<tier.price+seedReserve(s))return {ok:false,message:"Not enough gold to upgrade the farmhouse."};
 recordCoins(s,-tier.price,"expenses",{category:"capital",label:tier.name});s.farmhouse++;
 if(s.farmhouse>=5&&s.operations.equipment.house)s.operations.equipment.house.wear=0;
 return {ok:true,message:tier.name+" built."};
}
function housingCapacity(s){return HOUSE_TIERS[s.farmhouse]?.slots??0;}
function housingUsed(s){
 return operations.cachedBunkCount(s,()=>countUsedBunks(s));
}
function countUsedBunks(s){
 const bunk=(key,worker)=>{
  if(!worker?.hired)return false;
  const resident=neighborhood.householdFor(s,s.operations.workforce.people[key]?.identity);
  return !resident||resident.home==="bunk";
 };
 return [...(s.relief||[]).map((worker,index)=>["relief:"+index,worker]),
  ...Object.entries(s.bakery?.staff||{}).map(([id,worker])=>["bakery:"+id,worker])].filter(([key,worker])=>bunk(key,worker)).length+
  Object.values(s.operations?.workforce?.extra||{}).reduce((total,slots)=>total+Object.values(slots).filter(cover=>!cover.until&&(neighborhood.householdFor(s,cover.identity)?.home||"bunk")==="bunk").length,0)+
  Object.entries(s.operations?.workforce?.people||{}).filter(([key,person])=>!/^(bakery|relief):/.test(key)&&
   neighborhood.householdFor(s,person.identity)?.home==="bunk").length+
  Object.values(s.operations?.workforce?.managers||{}).filter(manager=>!manager.worker&&neighborhood.householdFor(s,manager.identity)?.home==="bunk").length;
}
function reliefStatus(s,field,now=s.dayClock){
 if(!fieldOpened(s,field))return "locked";
 const worker=s.relief[field];
 if(worker.hired||operations.extraStaff(s,"relief:"+field,now))return operations.shift(s,"relief:"+field,worker,now);
 return housingUsed(s)<housingCapacity(s)?"available":"locked";
}
function hireRelief(s,field,now=s.dayClock,accommodation){
 if((accommodation==="bunk"||!accommodation?reliefStatus(s,field,now)!=="available":!fieldOpened(s,field)||s.relief[field].hired)||s.coins<RELIEF.hirePrice+RELIEF.dailyWage+seedReserve(s)){
  return {ok:false,message:"An open bunk and enough gold are required."};
 }
 const identity=operations.employmentBlock(s,"relief:"+field);
 if(identity)return {ok:false,message:identity};
 recordCoins(s,-RELIEF.hirePrice);recordCoins(s,-RELIEF.dailyWage,"wages",now);
 s.relief[field]={hired:true,paidUntil:dayEnd(now)};
 operations.startEmployment(s,"relief"+":"+field);
 return {ok:true,message:"Relief hand hired for "+FIELDS[field].shortName+"."};
}
function dismissRelief(s,field){
 if(!s.relief[field]?.hired)return {ok:false,message:"There is no relief hand in this field."};
 s.relief[field]=emptyWorker();
 operations.dismiss(s,"relief"+":"+field);
 return {ok:true,message:"Relief hand dismissed."};
}
function payRelief(s,now=s.dayClock){
 let changed=false;
 for(const [field,worker] of s.relief.entries()){
  if(operations.pay(s,"relief:"+field,worker,RELIEF.dailyWage,now)){
   changed=true;
  }
 }
 return changed;
}
function normalizeWorker(worker){
 return worker?.hired===true?{hired:true,paidUntil:finite(worker.paidUntil,0,8.64e15,0)}:emptyWorker();
}
function canonicalCrop(id){return id==="eggplant"?"pineapple":id;}
function cropId(id){
 const canonical=canonicalCrop(id);
 return typeof canonical==="string"&&Object.hasOwn(CROPS,canonical)?canonical:"carrot";
}
function cropMilestoneMet(s,id){
 return typeof id==="string"&&Object.hasOwn(CROPS,id)&&s.harvests>=CROPS[id].unlockAt&&(!Object.hasOwn(juiceModule.FRUIT,id)||s.unlocked===TOTAL);
}
function hasCrop(s,id){
 return typeof id==="string"&&Object.hasOwn(CROPS,id)&&(id==="carrot"||s.cropAccess?.[id]===true);
}
function canUnlockCrop(s,id){
 return cropMilestoneMet(s,id)&&!hasCrop(s,id)&&s.coins>=CROPS[id].unlockPrice+seedReserve(s);
}
function unlockCrop(s,id){
 if(typeof id!=="string"||!Object.hasOwn(CROPS,id))return {ok:false,message:"Choose a crop to unlock."};
 const crop=CROPS[id];
 if(hasCrop(s,id))return {ok:false,message:crop.name+" already unlocked."};
 if(!cropMilestoneMet(s,id))return {ok:false,message:Object.hasOwn(juiceModule.FRUIT,id)&&s.unlocked<TOTAL?"Open all 48 beds first.":cropMilestoneMessage(crop)};
 if(!canUnlockCrop(s,id))return {ok:false,message:"Save "+(crop.unlockPrice+seedReserve(s))+" gold to unlock "+crop.name.toLowerCase()+"."};
 recordCoins(s,-crop.unlockPrice,"expenses",{label:"Seed licence · "+crop.name,product:id});
 s.cropAccess[id]=true;
 return {ok:true,action:"unlockCrop",crop:id,spent:crop.unlockPrice,message:crop.name+" unlocked!"};
}
function cropMilestoneMessage(crop){
 return "Finish "+crop.unlockAt+" harvests to unlock "+crop.name.toLowerCase()+".";
}
function growthDuration(crop,s,field){
 if(crop?.cycle)return crop.cycle.ms;
 const id=cropId(crop?.crop??crop);
 const table=root.SunpatchTables?.crops[id];
 if(table){
  const tier=operations.condition(s,"irrigation:"+field).broken?0:s?.irrigation?.[field]||0;
  const ms=table.durations[crop?.fertilized?crop.blend||"standard":""]?.[tier];
  if(Number.isFinite(ms))return ms;
 }
 const duration=CROPS[id].growthMs;
 const irrigated=!operations.condition(s,"irrigation:"+field).broken&&irrigationTier(s,field).rate;
 return Math.ceil(duration*(irrigated||1)*(crop?.fertilized?operations.FERTILIZERS[crop.blend||"standard"].rate:1));
}
function plotField(i){return Math.floor(i/STARTER_TOTAL);}
function cropYield(s,id,field,blend){
 const prepared=root.SunpatchTables?.crops[id]?.yields?.[s.specialties[field]]?.[s.cultivation[field]];
 if(Number.isFinite(prepared))return prepared+(operations.FERTILIZERS[blend]?.yield||0);
 const base=CROPS[id].yield??Math.min(12,2+Math.min(s.unlocked,STARTER_TOTAL));
 const level=cultivation(s,field),preferred=SPECIALTIES[s.specialties[field]]?.crops.includes(id)?2:0;
 return Math.round((base+preferred)*(level.scale||1))+level.yield+(operations.FERTILIZERS[blend]?.yield||0);
}
function savedCropQuantity(raw,id,max){
 const count=finite(raw?.[id],0,max,0);
 return id==="pineapple"?Math.min(max,count+finite(raw?.eggplant,0,max,0)):count;
}
function normalizeInventory(raw,count){
 const inventory={};
 let remaining=count;
 for(const id of CROP_IDS){
  const amount=Math.min(remaining,savedCropQuantity(raw,id,MAX_VEHICLE_CAPACITY));
  if(amount){inventory[id]=amount;remaining-=amount;}
 }
 // The original save stored carrots as a count with no crop breakdown.
 if(remaining)inventory.carrot=(inventory.carrot||0)+remaining;
 return inventory;
}
function normalizeCrateCargo(raw,max){
 const cargo={};
 let remaining=max;
 for(const id of CROP_IDS){
  const amount=Math.min(remaining,savedCropQuantity(raw,id,max));
  if(amount){cargo[id]=amount;remaining-=amount;}
 }
 return cargo;
}
function migrateMarketCrops(raw){
 if(!raw||typeof raw!=="object")return raw;
 const remap=stock=>{
  if(!stock||!Object.hasOwn(stock,"eggplant"))return stock;
  return {...stock,pineapple:savedCropQuantity(stock,"pineapple",Number.MAX_SAFE_INTEGER)};
 };
 const orders=Array.isArray(raw.orders)?raw.orders.map(order=>order&&({...order,items:remap(order.items)})):raw.orders;
 return {...raw,stock:remap(raw.stock),orders};
}
// Preserve the calendar position and paid shift boundaries. Active machinery uses its own clock.
function migrateDayClock(save){
 const old=save.dayClock,scale=WORKER_DAY_MS/900000;
 const day=value=>Math.round(value*scale);
 const converted=structuredClone(save);
 converted.dayClock=day(old);
 const move=(row,key,mapper)=>{const stamp=row?.[key];if(stamp>0&&stamp<=1e12)row[key]=Math.max(0,mapper(stamp));};
 const timer=stamp=>Math.round(converted.dayClock+stamp-old);
 const ops=converted.operations,workforce=ops?.workforce;
 const people=[...(converted.fieldWorkers||[]),...(converted.planters||[]),...(converted.relief||[]),
  converted.hauler,converted.market?.worker,...Object.values(converted.bakery?.staff||{}),
  ...Object.values(workforce?.extra||{}).flatMap(slots=>Object.values(slots))];
 for(const person of people){move(person,"paidUntil",day);move(person,"skillUntil",timer);}
 for(const key of Object.keys(workforce?.personal||{}))move(workforce.personal,key,day);
 for(const person of Object.values(workforce?.people||{})){move(person,"leaveUntil",day);move(person,"skillUntil",timer);}
 for(const item of Object.values(ops?.fertilizer||{}))move(item,"until",day);
 for(const item of Object.values(ops?.equipment||{}))move(item,"protectedUntil",day);
 for(const item of Object.values(ops?.staff||{}))move(item,"trainingUntil",timer);
 for(const item of Object.values(converted.business?.courses||{}))move(item,"until",timer);
 for(const item of Object.values(converted.business?.alerts||{}))move(item,"remindAt",timer);
 move(ops,"nextBreakdownAt",day);move(ops?.driver,"arrival",timer);
 return converted;
}
// The two replacement recipes retain their legacy IDs for licenses, finished stock and training.
function migrateDessertIngredients(raw){
 const bakery=raw.bakery;
 if(!bakery||bakery.recipeRevision>=2)return raw;
 const old={
  cornCustard:[["market","corn",7],["pantry","flour",2],["pantry","sugar",2],["pantry","milk",3],["pantry","eggs",3]],
  pineappleTart:[["market","pineapple",5],["pantry","flour",4],["pantry","sugar",3],["pantry","butter",2],["pantry","eggs",1]]
 };
 const prep=bakery.prep,holds=bakery.trade?.advance?.ingredients;
 if(!old[prep?.recipe]&&!Object.keys(old).some(id=>holds?.[id]))return raw;
 const copy=JSON.parse(JSON.stringify(raw)),state=copy.bakery;
 const restore=(from,id,lot)=>{
  if(!["market","pantry"].includes(from)||!Object.hasOwn(CROPS,id)&&!["flour","sugar","milk","eggs","butter","cream","cornmeal","chocolate"].includes(id))return;
  const stock=from==="market"?(copy.market??={}).stock??={}:state.pantry??={};
  for(const grade of ["standard","premium","certified","organic"]){
   const n=lot?.[grade];if(!Number.isSafeInteger(n)||n<=0)continue;
   stock[id]=(stock[id]||0)+n;
   if(grade!=="standard"){
    const pools=(((copy.production??={}).lots??={})[from]??={})[id]??={};
    pools[grade]=(pools[grade]||0)+n;
   }
  }
 };
 if(old[prep?.recipe]){
  for(const index of new Set(Array.isArray(prep.added)?prep.added:[])){
   const input=old[prep.recipe][index];if(!input)continue;
   const [from,id,qty]=input,lot=prep.lots?.[index];
   const valid=lot&&["standard","premium","certified","organic"].reduce((n,g)=>n+(Number.isSafeInteger(lot[g])&&lot[g]>0?lot[g]:0),0)===qty;
   restore(from,id,valid?lot:{standard:qty});
  }
  state.prep=null;
 }
 for(const id of Object.keys(old)){
  const held=state.trade?.advance?.ingredients?.[id];
  if(!held)continue;
  for(const [from,items] of Object.entries(held))for(const [product,lot] of Object.entries(items||{}))restore(from,product,lot);
  delete state.trade.advance.ingredients[id];
 }
 state.recipeRevision=2;
 return copy;
}
function migrateGrainEstate(raw){
 const old=raw.bakery?.factories?.gristmill;
 if(!old)return raw;
 const copy=JSON.parse(JSON.stringify(raw)),first=copy.bakery.factories.mill||{};
 const level=x=>Number.isInteger(x?.tier)?Math.max(0,Math.min(3,x.tier)):0;
 const investment=(prices,n)=>prices.slice(0,n).reduce((sum,v)=>sum+v,0);
 if(level(first)&&level(old)){
  const refund=Math.min(investment([2600,5300,9300],level(first)),investment([3400,6200,11200],level(old)));
  copy.coins=Math.min(Number.MAX_SAFE_INTEGER,(Number.isFinite(copy.coins)?copy.coins:0)+refund);
 }
 copy.bakery=root.SunpatchBakery?.migrateGrainBakery(copy.bakery)||copy.bakery;
 const merge=(map,pick)=>{if(!map||!Object.hasOwn(map,"gristmill"))return;map.mill=pick(map.mill,map.gristmill);delete map.gristmill;};
 const workforce=copy.operations?.workforce;
 merge(workforce?.hours,(a,b)=>Math.max(a||0,b||0));
 merge(copy.operations?.equipment,(a,b)=>!a?b:!b?a:(a.wear||0)<=(b.wear||0)?a:b);
 merge(copy.business?.suspended,(a,b)=>Boolean(a&&b)||!level(first)&&Boolean(b));
 merge(copy.business?.alerts,(a,b)=>a||b);
 if(workforce?.managers?.gristmill&&workforce.managers.mill){
  const m=workforce.managers.gristmill;
  (workforce.managerHistory??=[]).unshift({...m,site:"mill",endedAt:copy.dayClock||0});
 }
 merge(workforce?.managers,(a,b)=>a||b);
 for(const entry of workforce?.managerHistory||[])if(entry.site==="gristmill")entry.site="mill";
 for(const report of copy.business?.reports||[])if(report.asset==="gristmill")report.asset="mill";
 merge(copy.production?.staged,(a,b)=>a||(b===true?"cornmeal":b));
 merge(copy.production?.delegated,(a,b)=>a||b);
 return copy;
}
// Old orchard starters were sold as sweets. Only stock ledgers contain units:
// boxes, orders, shelf slots and overflow counters refer to those same units.
function migrateOrchardStarters(raw){
 const {retiredStarters,FAMILIES}=confectioneryModule;
 const oldPrep=raw.bakery?.prep&&!(raw.bakery.recipeRevision>=3);
 const locations=["pantry","market","reserve","holding","logistics-warehouse","grocery-reserved","grocery-freight","grocery-transit","grocery-backroom","grocery"];
 const starters=Object.entries(retiredStarters);
 // Check only ledgers and records that can need a rewrite. Normal saves need no deep copy.
 const farm=raw.production?raw:{...raw,production:{}};
 const stock=locations.map(from=>production.stock(farm,from));
 const lotKeys=Object.values(raw.artisan?.lots||{}).flatMap(pool=>Object.keys(pool||{}));
 const records=[raw.bakery?.staff,raw.bakery?.factories?.chocolateFactory?.jobs,raw.bakery?.trade?.advance,
  raw.market?.orders,raw.production?.commercial?.order,raw.operations?.workforce?.people,raw.operations?.workforce?.extra];
 const references=JSON.stringify(records);
 const affected=starters.filter(([id,family])=>oldPrep&&raw.bakery.prep.recipe===family+"Tart"||
  stock.some(pool=>pool?.[id])||lotKeys.some(code=>code.startsWith(id+":"))||references.includes(id));
 if(!affected.length)return raw;
 const copy=JSON.parse(JSON.stringify(raw)),bakery=copy.bakery;
 copy.production??={};copy.production.lots??={};
 (copy.market??={}).stock??={};
 const count=n=>finite(n,1,1e9,0);
 const add=(map,key,n)=>{map[key]=count(map[key])+n;};
 const array=value=>Array.isArray(value)?value:[];
 for(const [id,family] of affected){
  const {crop,products}=FAMILIES[family],recipe=family+"Tart";
  for(const from of locations){
   const ledger=production.stock(copy,from);
   const to=["reserve","holding","logistics-warehouse"].includes(from)?from:"market";
   const n=count(ledger?.[id]);
   if(n){
    const target=production.stock(copy,to);
    add(target,crop,n);
    delete ledger[id];
    const grades=production.grades(copy,from,id,n);
    production.add(copy,to,crop,grades);
    delete copy.production.lots?.[from]?.[id];
   }
   const lots=copy.artisan?.lots;
   for(const [key,qty] of Object.entries(lots?.[from]||{})){
    if(!key.startsWith(id+":"))continue;
    add(lots[to]??={},crop+key.slice(id.length),count(qty));
    delete lots[from][key];
   }
  }
  // Grocery cannot sell raw crops. Its normalizer drops invalid lines and
  // releases the driver. Market and commercial orders can still use the crop.
  for(const order of [...array(copy.market?.orders),copy.production?.commercial?.order]){
   if(!count(order?.items?.[id]))continue;
   add(order.items,crop,order.items[id]);
   delete order.items[id];
   if(order.grades?.[id]){order.grades[crop]??=order.grades[id];delete order.grades[id];}
  }
  const held=bakery?.trade?.advance?.ingredients?.[recipe];
  if(held?.pantry?.[id]){
   const lot=((held.market??={})[crop]??={});
   for(const grade of production.GRADES)add(lot,grade,count(held.pantry[id][grade]));
   delete held.pantry[id];
  }
  // The old prep order was flour, butter, starter, sweets. Crops come first.
  const prep=bakery?.prep;
  if(oldPrep&&prep.recipe===recipe){
   const index=i=>[1,2,0][i]??i;
   prep.added=array(prep.added).map(index);
   for(const field of ["lots","materials","handcrafted"])if(prep[field])
    prep[field]=Object.fromEntries(Object.entries(prep[field]).map(([i,v])=>[index(i),v]));
   for(const piece of array(prep.materials?.[0]))if(piece?.id===id){piece.id=crop;piece.from="market";}
   if(prep.handcrafted?.[0])prep.handcrafted[0].location="market";
  }
  // Already paid batches and training continue on the first real sweet.
  // It uses the identical formula, production time and family unlock.
  const next=products[0];
  for(const job of array(bakery?.factories?.chocolateFactory?.jobs))if(job?.product===id)job.product=next;
  function updateTraining(worker){
   if(!worker||typeof worker!=="object")return;
   for(const key of ["assignment","skill","crossProduct"])if(worker[key]===id)worker[key]=next;
   for(const key of ["skills","products","trainingProducts"])if(array(worker[key]).includes(id))
    worker[key]=[...new Set(worker[key].map(value=>value===id?next:value))];
   if(worker.levels?.[id]){worker.levels[next]=Math.max(worker.levels[next]||0,worker.levels[id]);delete worker.levels[id];}
   updateTraining(worker.suite);updateTraining(worker.agency);
  }
  for(const worker of Object.values(bakery?.staff||{}))updateTraining(worker);
  const workforce=copy.operations?.workforce;
  for(const worker of Object.values(workforce?.people||{}))updateTraining(worker);
  for(const team of Object.values(workforce?.extra||{}))for(const worker of Object.values(team||{}))updateTraining(worker);
 }
 return copy;
}
function normalize(raw,now=Date.now(),onStage){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 raw=migrateOrchardStarters(migrateGrainEstate(migrateDessertIngredients(raw)));
 const previousVersion=finite(raw.version,1,SAVE_VERSION,1);
 if(previousVersion>=13&&Number.isFinite(raw.dayClock)&&raw.dayClock>=0&&raw.dayClock<=1e12){
  if(previousVersion<19)raw=migrateDayClock(raw);
  s.dayClock=raw.dayClock;
 }
 // Version 5 shipped with separate eggplant counts on master and crop inventories on the expansion branch.
 const eggplantPatch=previousVersion===CROP_SAVE_VERSION&&Object.hasOwn(raw,"carriedEggplants");
 s.coins=finite(raw.coins,0,Number.MAX_SAFE_INTEGER,START_COINS);
 // Legacy free seeds become their coin equivalent.
 const legacySeeds=finite(raw.seeds,0,1e6,0);
 s.seeds=previousVersion>=2?legacySeeds:0;
 if(previousVersion<2)s.coins=Math.min(Number.MAX_SAFE_INTEGER,s.coins+legacySeeds*SEED_COST);
 s.rescueUsed=previousVersion>=2&&raw.rescueUsed===true;
 const plotLimit=eggplantPatch?EGGPLANT_PATCH_TOTAL:previousVersion<CROP_SAVE_VERSION?STARTER_TOTAL:
  previousVersion<CREW_SAVE_VERSION?FIELDS[2].start:
  previousVersion<ESTATE_SAVE_VERSION?STARTER_TOTAL*LEGACY_FIELD_COUNT:TOTAL;
 s.unlocked=finite(raw.unlocked,1,plotLimit,1);
 s.harvests=finite(raw.harvests,0,1e8,0);
 if(previousVersion>=3){
  const legacy=previousVersion===3;
  const oldCarrier=finite(raw.carrier,0,(legacy?LEGACY_CAPACITIES:CARRIERS).length-1,0);
  s.carrier=Math.min(oldCarrier,CARRIERS.length-1);
  s.ownedCarriers=Array.from({length:s.carrier+1},(_,id)=>id);
  if(previousVersion>=15&&Number.isSafeInteger(raw.operations?.rental?.until)&&raw.operations.rental.until>0&&
     Array.isArray(raw.ownedCarriers)&&!raw.ownedCarriers.includes(TRACTOR))
   s.operations.rental={until:raw.operations.rental.until};
  if(Array.isArray(raw.ownedCarriers)&&(raw.ownedCarriers.includes(s.carrier)||s.operations.rental))s.ownedCarriers=[...new Set([0,...raw.ownedCarriers.filter(id=>Number.isInteger(id)&&id>=0&&id<CARRIERS.length)])].sort((a,b)=>a-b);
  if(previousVersion>=BAKERY_SAVE_VERSION&&ownsCarrier(s,TRACTOR))s.trailers=finite(raw.trailers,0,TRAILERS.length,0);
  if(eggplantPatch||previousVersion<CROP_SAVE_VERSION){
   const carrots=finite(raw.carried,0,legacy?LEGACY_CAPACITIES[oldCarrier]:capacity(s),0);
   const eggplants=eggplantPatch?finite(raw.carriedEggplants,0,capacity(s)-carrots,0):0;
   const cargo=normalizeInventory({carrot:carrots,eggplant:eggplants},carrots+eggplants);
   if(hasVehicle(s)){
    s.loaded=carrots+eggplants;
    s.loadedByCrop=cargo;
   }else{
    s.carried=carrots+eggplants;
    s.carriedByCrop=cargo;
   }
  }else{
   s.loaded=(ownsCarrier(s,3)||s.operations.rental&&s.carrier===TRACTOR)?finite(raw.loaded,0,MAX_VEHICLE_CAPACITY,0):0;
   s.carried=finite(raw.carried,0,BASKET_LIMIT,0);
   s.carriedByCrop=normalizeInventory(raw.carriedByCrop,s.carried);
   s.loadedByCrop=normalizeInventory(raw.loadedByCrop,s.loaded);
  }
 }
 onStage?.("Restore fields and crops");
 if(Array.isArray(raw.plots)){
  for(let i=0;i<Math.min(raw.plots.length,plotLimit);i++){
   const p=raw.plots[i];
   if(!p||!["planted","growing","ready"].includes(p.phase))continue;
   const id=eggplantPatch?(i<STARTER_TOTAL?"carrot":"pineapple"):
    previousVersion<CROP_SAVE_VERSION?"carrot":cropId(p.crop);
   const fertilized=p.fertilized===true&&previousVersion>=15;

   let wateredAt=p.phase==="growing"&&Number.isFinite(p.wateredAt)&&p.wateredAt>0?Math.floor(p.wateredAt):0;
   if(eggplantPatch&&id==="pineapple"&&wateredAt){
    // Keep the original ripening deadline for crops already watered on the old patch.
    wateredAt=Math.max(1,wateredAt+EGGPLANT_PATCH_GROW_MS-growthDuration(id));
   }
   s.plots[i]={phase:p.phase,crop:id,regrows:finite(p.regrows,0,CROPS[id].regrows,0),
    remaining:p.phase==="ready"?finite(p.remaining,1,Number.MAX_SAFE_INTEGER,0):0,
    wateredAt,...(fertilized?{fertilized,...(Object.hasOwn(operations.FERTILIZERS,p.blend)?{blend:previousVersion<18&&p.blend==="estate"?"legacyEstate":p.blend}:{}), ...(previousVersion>=17&&p.organicInput===true?{organicInput:true}:{})}: {})};
  }
 }
 // Keep any preexisting active bed that a save has already unlocked implicitly.
 const last=s.plots.findLastIndex(p=>p.phase!=="empty");
 if(last>=s.unlocked)s.unlocked=last+1;
 if(eggplantPatch&&s.unlocked>STARTER_TOTAL)s.unlocked=EGGPLANT_PATCH_TOTAL;
 for(const id of CROP_IDS){
  if(id==="carrot")continue;
  const previousCrop=!Object.hasOwn(juiceModule.FRUIT,id)&&id!=="sugarcane"&&id!=="wheat"&&previousVersion<FIELD_SAVE_VERSION&&(
   (previousVersion<CREW_SAVE_VERSION&&s.unlocked>STARTER_TOTAL&&(!eggplantPatch||id==="pineapple"))||
   (previousVersion===CREW_SAVE_VERSION&&cropMilestoneMet(s,id))||
   s.plots.some(p=>p.phase!=="empty"&&p.crop===id)||s.carriedByCrop[id]||s.loadedByCrop[id]);
  const introducedAt=Object.hasOwn(juiceModule.FRUIT,id)?20:id==="sugarcane"?BAKERY_SAVE_VERSION:id==="wheat"?ESTATE_SAVE_VERSION:1;
  const owned=raw.cropAccess?.[id]===true||id==="pineapple"&&raw.cropAccess?.eggplant===true;
  if(previousCrop||owned&&previousVersion>=introducedAt)s.cropAccess[id]=true;
 }
 if(previousVersion===CREW_SAVE_VERSION){
  const waterer=raw.workers?.waterer===true,picker=raw.workers?.picker===true;
  if(waterer||picker)s.fieldWorkers[0]={hired:true,paidUntil:now+1};
  if(waterer&&picker&&s.unlocked>FIELDS[1].start)s.fieldWorkers[1]={hired:true,paidUntil:now+1};
  s.crates[0].cargo=normalizeCrateCargo(raw.workerCargo,LEGACY_CRATE_CAPACITY);
  if(crateCount(s,0)>crateCapacity(s,0))s.crates[0].level=1;
 }else if(previousVersion>=FIELD_SAVE_VERSION){
  for(const [index,field] of FIELDS.entries()){
   if(s.unlocked<=field.start)break;
   s.fieldWorkers[index]=normalizeWorker(raw.fieldWorkers?.[index]);
   const rawCrate=raw.crates?.[index];
   const level=finite(rawCrate?.level,0,CRATE_TIERS.length-1,0);
   s.crates[index]={level,cargo:normalizeCrateCargo(rawCrate?.cargo,CRATE_TIERS[level].capacity)};
  }
 }
 if(previousVersion>=MARKET_SAVE_VERSION){
  if(haulerStatus(s,now)==="available")s.hauler=normalizeWorker(raw.hauler);
  s.market=root.SunpatchMarket?.normalize(migrateMarketCrops(raw.market))??null;
 }
 if(previousVersion>=BAKERY_SAVE_VERSION){
  s.bakery=root.SunpatchBakery?.normalize(raw.bakery,Number.isInteger(raw.grocery?.level)&&raw.grocery.level>0&&raw.grocery.level<=groceryModule.UPGRADES.length,raw.neighborhood?.open===true&&raw.transit?.infrastructure?.depot>0)??null;
  if(previousVersion>=20)s.juicery=juicery.restore(raw.juicery);
  if(previousVersion>=21)s.logistics=logistics.restore(raw.logistics);
  s.confectionery=confectioneryModule.normalize(raw.confectionery);
  for(let field=0;field<FIELDS.length&&fieldOpened(s,field);field++){
   s.irrigation[field]=finite(raw.irrigation?.[field],0,IRRIGATION.length-1,0);
   s.cultivation[field]=finite(raw.cultivation?.[field],0,CULTIVATION.length-1,0);
   if(s.cultivation[field]>=2&&Object.hasOwn(SPECIALTIES,raw.specialties?.[field]))s.specialties[field]=raw.specialties[field];
   const saved=raw.planters?.[field];
   // Existing paid specializations retain their usable capacity, up to the new maximum.
   const oldCategory=saved?.hired&&saved.category===true?categoryCrops(s,field).filter(id=>!Array.isArray(saved.excluded)||!saved.excluded.includes(id)).length:0;
   const legacyCapacity=Math.min(PLANTER_CROP_LIMIT,Math.max(PLANTER_BASE_CROPS,oldCategory));
   s.planterSlots[field]=finite(raw.planterSlots?.[field],PLANTER_BASE_CROPS,PLANTER_CROP_LIMIT,legacyCapacity);
   if(saved?.hired!==true||planterStatus(s,field,now)==="locked"){
    if(previousVersion>=20&&saved?.category===true&&SPECIALTIES[s.specialties[field]].crops.length)
     s.planters[field].category=true;
    continue;
   }
   const crops=normalizeAssignedCrops(s,Array.isArray(saved.crops)?saved.crops.map(canonicalCrop):saved.crops).slice(0,planterCapacity(s,field));
   const category=previousVersion>=20&&saved.category===true&&SPECIALTIES[s.specialties[field]].crops.length>0;
   const excluded=category&&Array.isArray(saved.excluded)?[...new Set(saved.excluded.filter(id=>SPECIALTIES[s.specialties[field]].crops.includes(id)))]:[];
   s.planters[field]={...normalizeWorker(saved),crops,cursor:finite(saved.cursor,0,category?CROP_IDS.length-1:crops.length-1,0),bedCursor:finite(saved.bedCursor,0,STARTER_TOTAL-1,0),...(category?{category,excluded}:{})};
  }
 }
 if(previousVersion>=HOUSE_SAVE_VERSION){
  s.farmhouse=finite(raw.farmhouse,0,HOUSE_TIERS.length-1,0);
  for(let i=0;i<FIELDS.length&&fieldOpened(s,i);i++)s.relief[i]=normalizeWorker(raw.relief?.[i]);
  for(const [day,entry] of Object.entries(raw.ledger||{}).sort(([a],[b])=>ledgerOrder(b)-ledgerOrder(a)).slice(0,14)){
   if(!/^(?:\d{4}-\d{2}-\d{2}|day-[1-9]\d*)$/.test(day))continue;
   s.ledger[day]=Object.fromEntries(["revenue","wages","expenses"].map(key=>[key,finite(entry?.[key],0,Number.MAX_SAFE_INTEGER,0)]));
   const distributions=finite(entry?.distributions,0,Number.MAX_SAFE_INTEGER,0);
   if(distributions)s.ledger[day].distributions=distributions;
   for(const key of ["fixed","variable","capital","financing"]){
    const amount=finite(entry?.[key],0,Number.MAX_SAFE_INTEGER,0);
    if(amount)s.ledger[day][key]=amount;
   }
  }
 }
 if(previousVersion<13){
  const staff=[...s.fieldWorkers,...s.planters,...s.relief,s.hauler,s.market?.worker,...Object.values(s.bakery?.staff||{})];
  for(const worker of staff)if(worker?.hired)worker.paidUntil=worker.paidUntil>now?WORKER_DAY_MS:0;
 }
 onStage?.("Restore Willow Lane layout and workforce");
 neighborhood.restoreLayout(raw.neighborhood,s);
 if(api.transit)s.transit=api.transit.normalize(raw.transit,s,now);
 s.restaurant=restaurant.normalize(raw.restaurant);
 s.artisan=artisan.normalize(raw.artisan);
 s.grocery=groceryModule.create(api).normalize(raw.grocery,s);
 s.operations=operations.normalize(previousVersion>=15?raw.operations:null,s,previousVersion);
 if(previousVersion<18)for(const dose of Object.values(s.operations.fertilizer))if(dose.blend==="estate")dose.blend="legacyEstate";
 onStage?.("Restore finances and employee households");
 s.business=business.normalize(previousVersion>=16?raw.business:null,s);
 operations.normalizePeople(s,raw.neighborhood,raw.operations?.workforce);
 neighborhood.normalize(raw.neighborhood,s);
 operations.clearIdentityMigration(s);
 onStage?.("Restore production and crop cycles");

 if(previousVersion>=17)production.normalize(raw.production,s);
 else if(s.market&&s.bakery){
  const currentDay=dayNumber(s.dayClock);
  const dates=Object.keys(s.ledger).filter(key=>key.startsWith("day-")).map(key=>Number(key.slice(4)))
   .filter(date=>date<currentDay).sort((a,b)=>a-b).slice(-3);
  for(const date of dates)production.sample(s,date);
 }
 api.regional?.normalize(raw.regional,s);
 api.economy?.normalize(raw.economy,s);
 api.notifications?.normalize(raw.notifications,s);
 logistics.reconcileGrocery(s);
 groceryModule.create(api).reconcileDisplays(s);
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i],saved=raw.plots?.[i];
  if(p.phase==="planted"){
   if(saved?.waitingRegrowth===true)p.waitingRegrowth=true;
   const plantedAt=finite(saved?.plantedAt,1,Number.MAX_SAFE_INTEGER,0);
   if(plantedAt)p.plantedAt=plantedAt;
  }
  if(p.phase!=="ready"&&p.phase!=="growing")continue;
  const cycle=saved?.cycle;
  if(finite(cycle?.ms,1,60000,0)&&finite(cycle?.yield,1,190,0)&&production.GRADES.includes(cycle.grade))
   p.cycle={ms:cycle.ms,yield:cycle.yield,grade:cycle.grade};
  if(p.phase==="growing"&&!p.cycle)p.cycle=cropCycle(s,p,plotField(i));
  if(p.phase==="ready"&&!p.remaining)p.remaining=p.cycle?.yield||cropCycle(s,p,plotField(i)).yield;
  if(production.GRADES.includes(saved?.harvestGrade))p.harvestGrade=saved.harvestGrade;
 }
 s.prosperity=prosperity.normalize(raw.prosperity,dayNumber(s.dayClock));
 prosperity.enforce(s);
 syncCarrier(s);
 rescue(s);
 return s;
}
function canRescue(s){
 return !s.rescueUsed&&s.coins<SEED_COST&&!s.seeds&&!totalProduce(s)&&
  !s.crates.some(crate=>Object.keys(crate.cargo).length)&&
  !Object.values(s.market?.stock||{}).some(amount=>amount>0)&&s.plots.every(p=>p.phase==="empty");
}
function rescue(s){
 if(!canRescue(s))return false;
 recordCoins(s,START_COINS-s.coins,"finance",{category:"seedAssistance",label:"Emergency seed allowance"});s.rescueUsed=true;return true;
}
function update(s,now=Date.now()){
 let changed=syncCarrier(s);
 for(const [field] of FIELDS.entries())if(wateringMode(s,field)>=2&&waterField(s,field,now).ok)changed=true;
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i];
  if(isRipe(s,i,now)){
   ripenPlot(s,p,plotField(i));changed=true;
  }
 }
 return changed;
}
function cropCycle(s,p,field){
 return {ms:growthDuration(p,s,field),
  yield:cropYield(s,cropId(p.crop),field,p.fertilized?p.blend||"standard":null),grade:production.cropGrade(s,p)};
}
function cropPreview(s,crop,field,blend,{cultivationLevel=s.cultivation[field],specialty=s.specialties[field],irrigation=s.irrigation[field]}={}){
 const project=(list,value)=>list.map((entry,index)=>index===field?value:entry);
 const projected={...s,cultivation:project(s.cultivation,cultivationLevel),specialties:project(s.specialties,specialty),
  irrigation:project(s.irrigation,irrigation)};
 return cropCycle(projected,{crop,fertilized:Boolean(blend),blend,organicInput:blend==="organic"},field);
}
function previewCrops(s,field){
 const first=FIELDS[field].start;
 const planted=s.plots.slice(first,first+STARTER_TOTAL).filter(plot=>plot.phase!=="empty").map(plot=>plot.crop);
 return [...new Set([...fieldPlan(s,field),...planted])].filter(id=>Object.hasOwn(CROPS,id));
}
function ripenPlot(s,p,field){
 p.cycle??=cropCycle(s,p,field);
 p.phase="ready";p.remaining=p.cycle.yield;
}
function harvestGrade(s,p,worker){
 return p.harvestGrade??=production.cropGrade(s,p,worker);
}
function isRipe(s,i,now){
 const plot=s.plots[i];
 return plot.phase==="growing"&&now-plot.wateredAt>=growthDuration(plot,s,plotField(i));
}
function plantingEligibility(s,i,id){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this bed first."};
 if(s.plots[i].phase!=="empty")return {ok:false,message:"This bed is occupied."};
 if(!hasCrop(s,id))return {ok:false,message:Object.hasOwn(CROPS,id)?cropMilestoneMet(s,id)?
  "Unlock "+CROPS[id].name.toLowerCase()+" in the seed shop for "+CROPS[id].unlockPrice+" gold first.":
  cropMilestoneMessage(CROPS[id]):"Choose an unlocked crop to plant."};
 const freeSeed=id==="carrot"&&s.seeds>0,cost=freeSeed?0:CROPS[id].seedCost;
 const rescueSeedCash=id==="carrot"&&!freeSeed&&s.coins<cost&&canRescue(s);
 return {ok:s.coins>=cost||rescueSeedCash,cost,freeSeed,rescueSeedCash,message:"You need "+cost+" gold to plant "+CROPS[id].name.toLowerCase()+"."};
}
function waterPlot(s,p,field,now){
 p.phase="growing";p.wateredAt=now;
 if(operations.useFertilizer(s,field)){
  p.fertilized=true;
  const dose=s.operations.fertilizer[field];
  if(dose.blend)p.blend=dose.blend;
  if(dose.organic)p.organicInput=true;
 }
 delete p.waitingRegrowth;delete p.plantedAt;
 p.cycle=cropCycle(s,p,field);
 return {ok:true,action:"water",crop:cropId(p.crop),picked:0,message:"Bed watered"};
}
function wateringMode(s,field){
 return operations.condition(s,"irrigation:"+field).broken?0:s.irrigation[field];
}
function waterField(s,field,now){
 const start=FIELDS[field].start,end=Math.min(s.unlocked,start+STARTER_TOTAL);
 let count=0;
 for(let i=start;i<end;i++)if(s.plots[i].phase==="planted"){waterPlot(s,s.plots[i],field,now);count++;}
 if(!count)return {ok:false};
 const mode=wateringMode(s,field),previous=s.operations.irrigationCycles[field];
 // A running drip or sprinkler cycle can wet additional beds without starting the pump again.
 if(mode===1||previous===undefined||now<previous||now-previous>=12000){
  s.operations.irrigationCycles[field]=now;
  operations.use(s,"irrigation:"+field,1,mode===3?.35:mode===2?.45:.75);
 }
 return {ok:true,action:"water",field,count,picked:0,message:"Watered "+count+" beds"};
}
function harvestThroughput(s,field){return cultivation(s,field).harvest||32;}
function pickPlot(s,p,freeSpace,field,now){
 const available=p.remaining||p.cycle?.yield||cropCycle(s,p,field).yield,picked=Math.min(available,freeSpace);
 p.remaining=available-picked;
 if(p.remaining===0){
  s.harvests++;
  delete p.fertilized;delete p.organicInput;delete p.blend;
  delete p.cycle;delete p.harvestGrade;
  if(p.regrows>0){
   p.regrows--;p.phase="planted";p.wateredAt=0;p.waitingRegrowth=true;p.plantedAt=now;
  }
  else Object.assign(p,emptyPlot());
 }
 return picked;
}
function plotAction(s,i,now=Date.now(),selected="carrot",player=false){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this bed first."};
 update(s,now);
 const p=s.plots[i];
 if(p.phase==="empty"){
  const id=selected;
  const planting=plantingEligibility(s,i,id);
  if(!planting.ok)return planting;
  const crop=CROPS[id],price=planting.cost;
  if(planting.rescueSeedCash)rescue(s);
  if(planting.freeSeed)s.seeds--;
  else recordCoins(s,-price,"expenses",{category:"supplies",label:crop.name+" seed",product:id});
  Object.assign(p,{phase:"planted",crop:id,regrows:crop.regrows,wateredAt:0,remaining:0,plantedAt:now});
  if(wateringMode(s,plotField(i))>=2)waterField(s,plotField(i),now);
  return {ok:true,action:"plant",crop:id,spent:price,message:id==="carrot"?"Seeds planted":crop.name+" planted"};
 }
 const id=cropId(p.crop);
 if(p.phase==="planted")return wateringMode(s,plotField(i))?waterField(s,plotField(i),now):waterPlot(s,p,plotField(i),now);
 if(p.phase==="growing")
  return {ok:false,action:"growing",message:id==="carrot"?"Carrots are still growing.":"This crop is still growing."};
 const freeSpace=harvestSpace(s);
 if(freeSpace<=0){
  const message=canLoad(s)?"Load your "+CARRIERS[s.carrier].name.toLowerCase()+
   (totalProduce(s)>=capacity(s)?", then head to market.":" to make room."):"Sell your produce to make room.";
  return {ok:false,action:"full",message};
 }
 const grade=harvestGrade(s,p);
 const picked=pickPlot(s,p,freeSpace,plotField(i),now);
 if(player){
  const award=artisan.finish(s,Object.hasOwn(juiceModule.FRUIT,id)?"orchard":"field",id,picked,grade,"carried",{bonusRoom:freeSpace-picked});
  return {ok:true,action:"harvest",crop:id,picked:award.count,carried:carriedCount(s),artisan:award,message:cropCount(id,award.count)+" · "+award.message};
 }
 s.carriedByCrop=normalizeInventory(s.carriedByCrop,s.carried);
 s.carriedByCrop[id]=(s.carriedByCrop[id]||0)+picked;
 s.carried+=picked;
 production.add(s,"carried",id,{[grade]:picked});
 return {ok:true,action:"harvest",crop:id,picked,carried:s.carried,
  message:"Picked "+cropCount(id,picked)};
}
function fieldOpened(s,index){
 return Number.isInteger(index)&&Boolean(FIELDS[index]&&s.unlocked>FIELDS[index].start);
}
function fieldOwnsPlot(s,field,index){
 return Number.isInteger(index)&&index>=0&&index<s.unlocked&&plotField(index)===field;
}
function irrigationTier(s,field){return IRRIGATION[s?.irrigation?.[field]]||IRRIGATION[0];}
function nextIrrigation(s,field){
 return fieldOpened(s,field)?IRRIGATION[s.irrigation[field]+1]||null:null;
}
function canUpgradeIrrigation(s,field){
 const next=nextIrrigation(s,field);
 return !!next&&!(operations.tractorRental(s)&&s.carrier===TRACTOR&&loadedCount(s)&&CARRIERS.indexOf(next)!==TRACTOR)&&s.coins>=next.price+seedReserve(s);
}
function upgradeIrrigation(s,field){
 if(!fieldOpened(s,field))return {ok:false,message:"Open this field before upgrading irrigation."};
 const next=nextIrrigation(s,field);
 if(!next)return {ok:false,message:"This field already has sprinklers."};
 if(!canUpgradeIrrigation(s,field))return {ok:false,message:"Save "+(next.price+seedReserve(s))+" gold for this irrigation upgrade."};
 recordCoins(s,-next.price,"expenses",{label:FIELDS[field].shortName+" · "+next.name});
 s.irrigation[field]++;
 return {ok:true,action:"upgradeIrrigation",field,level:s.irrigation[field],spent:next.price,
  message:next.name+" installed in "+FIELDS[field].shortName};
}
function planterStatus(s,field,now=s.dayClock){
 if(!fieldOpened(s,field)||s.unlocked<PLANTERS[field].unlockAt)return "locked";
 const worker=s.planters[field];
 if(!worker.hired&&!operations.extraStaff(s,"planter:"+field,now))return "available";
 return operations.shift(s,"planter:"+field,worker,now);
}
// Permanent recruitment is independent of temporary shift coverage.
 function planterHireQuote(s,field,now=s.dayClock){
  const worker=PLANTERS[field];
  if(!worker)return affordability(s,0,["Unknown field"]);
  const blockers=[];
  if(!fieldOpened(s,field)||s.unlocked<worker.unlockAt)blockers.push("Open "+worker.unlockAt+" beds to hire a planter here.");
  if(s.planters[field].hired)blockers.push("Permanent planter already hired.");
  if(!blockers.length){
   const identity=operations.employmentBlock(s,"planter:"+field,worker.name);
   if(identity)blockers.push(identity);
  }
  return affordability(s,worker.hirePrice+worker.dailyWage,blockers);
 }
 function canHirePlanter(s,field,now=s.dayClock){
  return planterHireQuote(s,field,now).ok;
 }
 function hirePlanter(s,field,now=s.dayClock){
  const quote=planterHireQuote(s,field,now);
  if(!quote.ok)return {ok:false,message:quote.blockers.join(" · ")||"Save "+(quote.cost+quote.reserve)+" gold to hire a planter."};
  const {name,hirePrice,dailyWage}=PLANTERS[field],cost=quote.cost;
  recordCoins(s,-hirePrice);recordCoins(s,-dailyWage,"wages",now);
 s.planters[field]={...emptyPlanter(),hired:true,paidUntil:dayEnd(now),...(s.planters[field].category||["vegetables","soft","orchard"].includes(s.specialties[field])?{category:true,excluded:[]}:{})};
 operations.startEmployment(s,"planter"+":"+field);
 return {ok:true,action:"hirePlanter",field,spent:cost,message:operations.employeeName(s,"planter:"+field,name)+" hired. Assign up to "+planterCapacity(s,field)+" crops."};
}
function dismissPlanter(s,field){
 if(!fieldOpened(s,field)||!s.planters[field].hired)return {ok:false,message:"There is no planter to dismiss here."};
 s.planters[field]=emptyPlanter();
 operations.dismiss(s,"planter"+":"+field);
 return {ok:true,action:"dismissPlanter",field,message:PLANTERS[field].name+" dismissed"};
}
function normalizeAssignedCrops(s,raw){
 return Array.isArray(raw)?[...new Set(raw.filter(crop=>hasCrop(s,crop)))].slice(0,PLANTER_CROP_LIMIT):[];
}
function planterCapacity(s,field){
 return finite(s.planterSlots?.[field],PLANTER_BASE_CROPS,PLANTER_CROP_LIMIT,PLANTER_BASE_CROPS);
}
function planterSlotQuote(s,field){
 const capacity=planterCapacity(s,field),price=PLANTER_SLOT_PRICES[capacity-PLANTER_BASE_CROPS];
 if(price===undefined)return null;
 return {...affordability(s,price,!fieldOpened(s,field)||!s.planters[field]?.hired?["Hire a planter first"]:[]),capacity,next:capacity+1,price};
}
function buyPlanterSlot(s,field){
 const q=planterSlotQuote(s,field);
 if(!q)return {ok:false,message:"All six crop slots are unlocked."};
 if(!q.ok)return {ok:false,message:q.blockers.join(" · ")||q.shortfall+" gold short for this crop slot."};
 recordCoins(s,-q.price,"expenses",{label:FIELDS[field].shortName+" · Planter crop slot "+q.next});
 (s.planterSlots??=FIELDS.map(()=>PLANTER_BASE_CROPS))[field]=q.next;
 return {ok:true,action:"buyPlanterSlot",field,spent:q.price,message:"Crop slot "+q.next+" unlocked."};
}
function categoryCrops(s,field){
 return SPECIALTIES[s.specialties[field]].crops.filter(id=>hasCrop(s,id));
}
function fieldPlan(s,field){
 const worker=s.planters[field];
 return worker?.hired?(worker.category?categoryCrops(s,field).filter(id=>!worker.excluded?.includes(id)):worker.crops).slice(0,planterCapacity(s,field)):[];
}
function useCropCategory(s,field,enabled=true){
 const worker=s.planters[field];
 if(!worker?.hired||enabled&&!SPECIALTIES[s.specialties[field]].crops.length)return {ok:false,message:"Choose a field with a crop specialization and a hired planter."};
 worker.category=enabled;worker.excluded=[];worker.cursor=0;
 return {ok:true,message:enabled?"Planter now rotates the field category.":"Restored the manual crop plan."};
}
function assignPlanter(s,field,assignments){
 if(!fieldOpened(s,field)||!s.planters[field].hired)return {ok:false,message:"Hire a planter for this field first."};
 const worker=s.planters[field];
 if(!Array.isArray(assignments)||assignments.length>planterCapacity(s,field))return {ok:false,message:"Unlock another crop slot or choose up to "+planterCapacity(s,field)+" crops."};
 if(worker.category){
  const available=categoryCrops(s,field);
  if(!Array.isArray(assignments)||new Set(assignments).size!==assignments.length||assignments.some(id=>!available.includes(id)))
   return {ok:false,message:"Choose unlocked crops from this category."};
  worker.excluded=available.filter(id=>!assignments.includes(id));worker.cursor=0;
  return {ok:true,action:"assignPlanter",field,crops:assignments,message:assignments.length?"Category exclusions saved":"Planting paused"};
 }
 const crops=normalizeAssignedCrops(s,assignments);
 if(!Array.isArray(assignments)||crops.length!==assignments.length){
  return {ok:false,message:"Choose up to "+planterCapacity(s,field)+" different crops you have unlocked."};
 }
 s.planters[field].crops=crops;
 s.planters[field].cursor=0;
 return {ok:true,action:"assignPlanter",field,crops,message:crops.length?"Crop assignments saved":"Planting paused"};
}
function payPlanters(s,now=s.dayClock){
 let changed=false;
 for(const [field,{dailyWage}] of PLANTERS.entries()){
  if(operations.pay(s,"planter:"+field,s.planters[field],dailyWage,now))changed=true;
 }
 return changed;
}
function planterAssignment(s,field){
 const cover=operations.extraStaff(s,"planter:"+field);
 // Agency leave cover staffs the station and follows the field's existing crop plan.
 return cover&&Number.isInteger(cover.bedCursor)?cover:s.planters[field];
}
function nextPlanterCrop(s,index,worker){
 const {cursor=0}=worker,field=plotField(index);
 const crops=worker.crops&&worker!==s.planters[field]?worker.crops:fieldPlan(s,field);
 for(let offset=0;offset<crops.length;offset++){
  const slot=(cursor+offset)%crops.length,id=crops[slot];
  if(api.regional?.planning(s)&&!api.regional.needed(s,id))continue;
  if(plantingEligibility(s,index,id).ok)return {id,slot};
 }
 return null;
}
function planterTarget(s,field,now=Date.now()){
 if(planterStatus(s,field)!=="working")return null;
 const planter=planterAssignment(s,field),start=FIELDS[field].start;
 const count=Math.min(STARTER_TOTAL,s.unlocked-start);
 for(let offset=0;offset<count;offset++){
  // Finish the forward sweep before returning to beds behind the last planting.
  const index=start+((planter.bedCursor||0)+offset)%count;
  if(s.plots[index].phase!=="empty")continue;
  const choice=nextPlanterCrop(s,index,planter);
  if(choice)return {index,action:"plant",crop:choice.id};
 }
 return null;
}
function performPlanterAction(s,field,index,now=Date.now()){
 if(planterStatus(s,field)!=="working"||!fieldOwnsPlot(s,field,index)||s.plots[index].phase!=="empty")return {ok:false};
 const worker=planterAssignment(s,field),choice=nextPlanterCrop(s,index,worker);
 if(!choice)return {ok:false};
 const planted=plotAction(s,index,now,choice.id);
 if(planted.ok){
  worker.cursor=(choice.slot+1)%(worker.crops&&worker!==s.planters[field]?worker.crops:fieldPlan(s,field)).length;
  worker.bedCursor=(index-FIELDS[field].start+1)%STARTER_TOTAL;
  api.regional?.queued(s,choice.id,CROPS[choice.id].yield*(1+CROPS[choice.id].regrows));
  business.recordTask(s,"planter:"+field,{value:planted.spent,action:"Planted "+CROPS[choice.id].name});
 }
 return {...planted,field};
}
function fieldWorkerStatus(s,index,now=s.dayClock){
 if(!fieldOpened(s,index))return "locked";
 const worker=s.fieldWorkers[index];
 if(worker.hired||operations.extraStaff(s,"field:"+index,now))return operations.shift(s,"field:"+index,worker,now);
 return s.unlocked>=FIELD_WORKERS[index].unlockAt?"available":"locked";
}
function canHireFieldWorker(s,index,now=s.dayClock){
 if(!operations.positionOpen(s,"field:"+index)||s.fieldWorkers[index].hired)return false;
 const {hirePrice,dailyWage}=FIELD_WORKERS[index];
 return s.coins>=hirePrice+dailyWage+seedReserve(s);
}
function hireFieldWorker(s,index,now=s.dayClock){
 if(!operations.positionOpen(s,"field:"+index))return {ok:false,message:"Unlock more beds to hire a worker here."};
 const worker=FIELD_WORKERS[index],price=worker.hirePrice+worker.dailyWage;
 if(s.fieldWorkers[index].hired)return {ok:false,message:worker.name+" is already hired."};
 if(!canHireFieldWorker(s,index,now))return {ok:false,message:"Save "+(price+seedReserve(s))+" gold to hire "+worker.name+"."};
 const identity=operations.employmentBlock(s,"field:"+index,worker.name);
 if(identity)return {ok:false,message:identity};
 recordCoins(s,-worker.hirePrice);recordCoins(s,-worker.dailyWage,"wages",now);
 s.fieldWorkers[index]={hired:true,paidUntil:dayEnd(now)};
 operations.startEmployment(s,"field"+":"+index);
 return {ok:true,action:"hire",field:index,spent:price,message:operations.employeeName(s,"field:"+index,worker.name)+" hired"};
}
function dismissFieldWorker(s,index){
 if(!fieldOpened(s,index)||!s.fieldWorkers[index].hired)return {ok:false,message:"There is no worker to dismiss here."};
 s.fieldWorkers[index]=emptyWorker();
 operations.dismiss(s,"field"+":"+index);
 return {ok:true,action:"dismiss",field:index,message:FIELD_WORKERS[index].name+" dismissed"};
}
function payFieldWorkers(s,now=s.dayClock){
 let changed=false;
 for(const [index,{dailyWage}] of FIELD_WORKERS.entries()){
  if(operations.pay(s,"field:"+index,s.fieldWorkers[index],dailyWage,now))changed=true;
 }
 return changed;
}
function haulerStatus(s,now=s.dayClock){
 if(!ownsCarrier(s,3)||s.unlocked<HAULER.unlockAt)return "locked";
 if(!s.hauler.hired&&!operations.extraStaff(s,"hauler",now))return "available";
 return operations.shift(s,"hauler",s.hauler,now);
}
function canHireHauler(s,now=s.dayClock){
 return operations.positionOpen(s,"hauler")&&!s.hauler.hired&&s.coins>=HAULER.hirePrice+HAULER.dailyWage+seedReserve(s);
}
function hireHauler(s,now=s.dayClock){
 const price=HAULER.hirePrice+HAULER.dailyWage;
 if(!operations.positionOpen(s,"hauler"))return {ok:false,message:"Unlock six beds and a wheelbarrow to hire a hauler."};
 if(s.hauler.hired)return {ok:false,message:"The hauler is already hired."};
 if(!canHireHauler(s,now))return {ok:false,message:"Save "+(price+seedReserve(s))+" gold to hire the hauler."};
 const identity=operations.employmentBlock(s,"hauler",HAULER.name);
 if(identity)return {ok:false,message:identity};
 recordCoins(s,-HAULER.hirePrice);recordCoins(s,-HAULER.dailyWage,"wages",now);
 s.hauler={hired:true,paidUntil:dayEnd(now)};
 operations.startEmployment(s,"hauler");
 return {ok:true,action:"hireHauler",spent:price,message:"Hauler hired"};
}
function dismissHauler(s){
 if(!s.hauler.hired)return {ok:false,message:"There is no hauler to dismiss."};
 s.hauler=emptyWorker();
 operations.dismiss(s,"hauler");
 return {ok:true,action:"dismissHauler",message:"Hauler dismissed"};
}
function payHauler(s,now=s.dayClock){
 return Boolean(operations.pay(s,"hauler",s.hauler,HAULER.dailyWage,now));
}
function crateCount(s,index){
 return Object.values(s.crates[index]?.cargo||{}).reduce((sum,count)=>sum+count,0);
}
function crateCapacity(s,index){return CRATE_TIERS[s.crates[index]?.level]?.capacity||0;}
function nextCrateUpgrade(s,index){return fieldOpened(s,index)?CRATE_TIERS[s.crates[index].level+1]||null:null;}
function canUpgradeCrate(s,index){
 const tier=nextCrateUpgrade(s,index);
 return !!tier&&s.unlocked>=(tier.beds||0)&&s.coins>=tier.price+seedReserve(s);
}
function upgradeCrate(s,index){
 if(!fieldOpened(s,index))return {ok:false,message:"Open this field to upgrade its crate."};
 const tier=nextCrateUpgrade(s,index);
 if(!tier)return {ok:false,message:"This crate is at maximum capacity."};
 if(s.unlocked<(tier.beds||0))return {ok:false,message:"Unlock "+tier.beds+" beds before buying "+tier.name+"."};
 if(!canUpgradeCrate(s,index))return {ok:false,message:"Save "+(tier.price+seedReserve(s))+" gold to upgrade this crate."};
 recordCoins(s,-tier.price,"expenses",{label:FIELDS[index].shortName+" crate upgrade"});
 s.crates[index].level++;
 return {ok:true,action:"upgradeCrate",field:index,capacity:tier.capacity,spent:tier.price,
  message:FIELDS[index].shortName+" crate holds "+tier.capacity+" produce"};
}
function fieldWorkerTarget(s,field,now=Date.now(),relief=false){
 if((relief?reliefStatus(s,field):fieldWorkerStatus(s,field))!=="working")return null;
 const start=FIELDS[field].start,end=Math.min(s.unlocked,start+STARTER_TOTAL);
 const crateHasRoom=crateCount(s,field)<crateCapacity(s,field);
 let harvest=null,water=null,oldestReady=Infinity,oldestPlanting=Infinity;
 for(let i=start;i<end;i++){
  const plot=s.plots[i];
  if(crateHasRoom&&(plot.phase==="ready"||isRipe(s,i,now))){
   // With a fast planter, the first bed can be ripe again before the other beds get a turn.
   const readyAt=plot.wateredAt?plot.wateredAt+growthDuration(plot,s,field):0;
   if(readyAt<oldestReady){
    harvest={index:i,action:"harvest"};oldestReady=readyAt;
   }
  }
  if(plot.phase==="planted"&&wateringMode(s,field)<2&&(plot.plantedAt||0)<oldestPlanting){
   water={index:i,action:"water",...(wateringMode(s,field)===1?{group:true}:{})};
   oldestPlanting=plot.plantedAt||0;
  }
 }
 return harvest||water;
}
function performFieldWorkerAction(s,field,index,now=Date.now(),relief=false){
 if((relief?reliefStatus(s,field):fieldWorkerStatus(s,field))!=="working"||!fieldOwnsPlot(s,field,index))return {ok:false};
 const plot=s.plots[index];
 if(plot.phase==="planted"){
  const mode=wateringMode(s,field);
  const result=mode>=2?{ok:false}:mode===1?waterField(s,field,now):{...waterPlot(s,plot,field,now),field};
  if(result.ok)operations.noteAction(s,(relief?"relief:":"field:")+field, mode===1?"Watered the field":"Watered a bed");
  return result;
 }
 const freeSpace=crateCapacity(s,field)-crateCount(s,field);
 if(freeSpace<=0)return {ok:false};
 if(isRipe(s,index,now))ripenPlot(s,plot,field);
 if(plot.phase!=="ready")return {ok:false};
 const grade=harvestGrade(s,plot,(relief?"relief:":"field:")+field);
 const crop=cropId(plot.crop),picked=pickPlot(s,plot,Math.min(freeSpace,harvestThroughput(s,field)),field,now);
 const cargo=s.crates[field].cargo;
 cargo[crop]=(cargo[crop]||0)+picked;
 production.add(s,"crate:"+field,crop,{[grade]:picked});
 business.recordTask(s,(relief?"relief:":"field:")+field,{value:picked*CROPS[crop].unitValue,action:"Harvested "+CROPS[crop].name});
 return {ok:true,action:"harvest",field,crop,picked};
}
function collectCrate(s,index){
 if(!fieldOpened(s,index))return {ok:false,message:"Open this field to collect its crate."};
 const ready=crateCount(s,index);
 if(!ready)return {ok:false,message:"This field's crate is empty."};
 const room=harvestSpace(s);
 if(!room)return {ok:false,message:"Make room in your basket before collecting the crate."};
 s.carriedByCrop=normalizeInventory(s.carriedByCrop,s.carried);
 const {count,cargo}=transferCrate(s.crates[index].cargo,s.carriedByCrop,room);
 production.move(s,"crate:"+index,"carried",cargo);
 s.carried+=count;
 return {ok:true,action:"collect",field:index,count,cargo,remaining:ready-count,
  message:"Collected "+produceCount(cargo,count)+" from "+FIELDS[index].shortName};
}
function crateLoadAmount(s,index){
 if(!hasVehicle(s)||!fieldOpened(s,index)||tractorLoadingBlocked(s))return 0;
 return Math.min(crateCount(s,index),Math.max(0,capacity(s)-totalProduce(s)));
}
function loadCrateIntoVehicle(s,index){
 if(!fieldOpened(s,index))return {ok:false,message:"Open this field to load its crate."};
 if(!hasVehicle(s))return {ok:false,message:"Buy a wheelbarrow or tractor to load a crate directly."};
 if(tractorLoadingBlocked(s))return {ok:false,message:"The tractor cannot take new cargo. Check its condition or rental status."};
 const ready=crateCount(s,index);
 if(!ready)return {ok:false,message:"This field's crate is empty."};
 const room=crateLoadAmount(s,index);
 if(!room)return {ok:false,message:"Take your full load to market first."};
 s.loadedByCrop=normalizeInventory(s.loadedByCrop,s.loaded);
 const {count,cargo}=transferCrate(s.crates[index].cargo,s.loadedByCrop,room);
 production.move(s,"crate:"+index,"loaded",cargo);
 s.loaded+=count;
 return {ok:true,action:"loadCrate",field:index,count,loaded:s.loaded,cargo,remaining:ready-count,
  message:"Loaded "+produceCount(cargo,count)+" onto the "+CARRIERS[s.carrier].name.toLowerCase()};
}
function transferCrate(stock,recipient,room,roomFor=()=>Infinity){
 const cargo={};
 let count=0;
 for(const id of CROP_IDS){
  const amount=Math.min(room,stock[id]||0,Math.max(0,roomFor(id)));
  if(!amount)continue;
  cargo[id]=amount;count+=amount;room-=amount;
  stock[id]-=amount;
  if(!stock[id])delete stock[id];
  recipient[id]=(recipient[id]||0)+amount;
 }
 return {count,cargo};
}
function ownsCarrier(s,id){return s.ownedCarriers.includes(id)||!s.operations?.rental&&s.carrier>=id&&!s.ownedCarriers.includes(s.carrier);}
function tractorLoadingBlocked(s){
 return s.carrier===TRACTOR&&(operations.tractor(s).unavailable||operations.tractorRental(s)?.expired);
}
function carrierUsable(s,id){
 if(!ownsCarrier(s,id)){
  const rental=id===TRACTOR&&operations.tractorRental(s);
  return Boolean(rental&&((rental.remaining&&!operations.tractor(s).unavailable)||s.carrier===id&&loadedCount(s)));
 }
 if(id===TRACTOR)return !operations.tractor(s).unavailable;
 if(id===3)return !operations.condition(s,"wheelbarrow").broken;
 return true;
}
function syncCarrier(s){
 if(carrierUsable(s,s.carrier))return false;
 s.ownedCarriers=CARRIERS.map((_,id)=>id).filter(id=>ownsCarrier(s,id));
 s.carrier=CARRIERS.findLastIndex((_,id)=>carrierUsable(s,id));
 return true;
}
function selectCarrier(s,id){
 if(s.carrier===TRACTOR&&loadedCount(s)&&operations.tractorRental(s)&&id!==TRACTOR)return {ok:false,message:"Unload or deliver the rented tractor’s cargo first."};
 if(!Number.isInteger(id)||!CARRIERS[id]||!carrierUsable(s,id))return {ok:false,message:"That transport is unavailable."};
 s.ownedCarriers=CARRIERS.map((_,tier)=>tier).filter(tier=>ownsCarrier(s,tier));
 s.carrier=id;
 return {ok:true,message:"Using "+CARRIERS[id].name};
}
function nextCarrier(s){return CARRIERS.find((_,id)=>!ownsCarrier(s,id));}
function capacity(s){
 return s.carrier===TRACTOR?operations.cargoBody(s).capacity+(TRAILER_TOTALS[s.trailers]||0):CARRIERS[s.carrier].capacity;
}
function nextTrailer(s){return s.carrier===TRACTOR&&ownsCarrier(s,TRACTOR)?TRAILERS[s.trailers]||null:null;}
function canBuyTrailer(s){
 const next=nextTrailer(s);
 return !!next&&s.unlocked>=(next.beds||0)&&s.coins>=next.price+seedReserve(s);
}
function buyTrailer(s){
 if(s.carrier!==TRACTOR)return {ok:false,message:"A tractor is required to tow trailers."};
 const next=nextTrailer(s);
 if(!next)return {ok:false,message:"All trailer slots are fitted."};
 if(!canBuyTrailer(s))return {ok:false,message:"Save "+(next.price+seedReserve(s))+" gold for this trailer."};
 recordCoins(s,-next.price,"expenses",{category:"capital",label:next.name});s.trailers++;
 return {ok:true,action:"buyTrailer",trailers:s.trailers,capacity:capacity(s),spent:next.price,
  message:next.name+" attached. Tractor holds "+capacity(s)+" produce."};
}
function hasVehicle(s){return CARRIERS[s.carrier].vehicle===true;}
function carryCapacity(s){return hasVehicle(s)?BASKET_LIMIT:capacity(s);}
function carriedCount(s){return s.carried+artisan.total(s,"carried");}
function loadedCount(s){return s.loaded+artisan.total(s,"loaded");}
function totalProduce(s){return carriedCount(s)+loadedCount(s);}
function harvestSpace(s){return Math.max(0,Math.min(carryCapacity(s)-carriedCount(s),capacity(s)-totalProduce(s)));}
function canLoad(s){return hasVehicle(s)&&carriedCount(s)>0&&totalProduce(s)<=capacity(s)&&!tractorLoadingBlocked(s);}
function unloadTractor(s){
 const room=carryCapacity(s)-carriedCount(s);
 if(s.carrier!==TRACTOR||!tractorLoadingBlocked(s)||!loadedCount(s)||room<=0)return {ok:false,message:"Make room in your basket first."};
 const {count,cargo}=transferCrate(s.loadedByCrop,s.carriedByCrop,room);
 production.move(s,"loaded","carried",cargo);
 s.loaded-=count;s.carried+=count;
 const protectedCargo=artisan.move(s,"loaded","carried",room-count);
 return {ok:true,message:"Transferred "+(count+protectedCargo.count)+" produce into your basket."};
}
function loadVehicle(s){
 if(!canLoad(s))return {ok:false,message:hasVehicle(s)?"No produce to load.":"Buy a wheelbarrow or tractor first."};
 const count=s.carried,cargo=normalizeInventory(s.carriedByCrop,count);
 s.loadedByCrop=normalizeInventory(s.loadedByCrop,s.loaded);
 for(const [id,amount] of Object.entries(cargo))s.loadedByCrop[id]=(s.loadedByCrop[id]||0)+amount;
 s.loaded+=count;s.carried=0;s.carriedByCrop={};
 production.move(s,"carried","loaded",cargo);
 const protectedCargo=artisan.move(s,"carried","loaded");
 for(const [id,n] of Object.entries(protectedCargo.cargo))cargo[id]=(cargo[id]||0)+n;
 return {ok:true,action:"load",count:count+protectedCargo.count,loaded:loadedCount(s),cargo,
  message:"Loaded "+produceCount(cargo,count+protectedCargo.count)+" onto the "+CARRIERS[s.carrier].name.toLowerCase()};
}
function cropCount(id,count){return count+" "+CROPS[id][count===1?"singular":"plural"];}
function produceCount(cargo,count){
 const ids=Object.keys(cargo);
 return ids.length===1?cropCount(ids[0],count):count+" items of produce";
}
function inventoryValue(cargo,count){
 return Object.entries(normalizeInventory(cargo,count)).reduce((value,[id,amount])=>value+CROPS[id].unitValue*amount,0);
}
function saleValue(s){return inventoryValue(s.carriedByCrop,s.carried)+inventoryValue(s.loadedByCrop,s.loaded);}
function sellableCount(s){return hasVehicle(s)||!s.carried?s.loaded:s.carried;}
function sellableValue(s){return hasVehicle(s)||!s.carried?inventoryValue(s.loadedByCrop,s.loaded):inventoryValue(s.carriedByCrop,s.carried);}
function sell(s){
 const count=sellableCount(s);
 if(!count)return {ok:false,message:canLoad(s)?"Load the parked vehicle before selling.":"Harvest produce to sell here."};
 const useLoaded=hasVehicle(s)||!s.carried;
 const inventory=useLoaded?s.loadedByCrop:s.carriedByCrop;
 const origin=useLoaded?"loaded":"carried";
 const earned=Object.entries(normalizeInventory(inventory,count)).reduce((value,[id,amount])=>
  value+production.proceeds(id,production.take(s,origin,id,amount,amount)),0);
 const label=produceCount(normalizeInventory(inventory,count),count);
 recordCoins(s,earned,"revenue",{category:"market",label:"Sold "+label});
 if(useLoaded){s.loaded=0;s.loadedByCrop={};}
 else {s.carried=0;s.carriedByCrop={};}
 return {ok:true,action:"sell",count,earned,message:"Sold "+label+" for "+earned+" gold"};
}
function seedReserve(s){
 return !s.seeds&&!s.plots.slice(0,s.unlocked).some(p=>p.phase!=="empty")?SEED_COST:0;
}
function canUpgrade(s){
 const next=nextCarrier(s);
 return !!next&&!(operations.tractorRental(s)&&s.carrier===TRACTOR&&loadedCount(s)&&CARRIERS.indexOf(next)!==TRACTOR)&&s.coins>=next.price+seedReserve(s);
}
function upgrade(s){
 const next=nextCarrier(s);
 if(!next)return {ok:false,message:"All carry upgrades purchased."};
 if(operations.tractorRental(s)&&s.carrier===TRACTOR&&loadedCount(s)&&CARRIERS.indexOf(next)!==TRACTOR)return {ok:false,message:"Unload or deliver the rented tractor’s cargo first."};
 if(!canUpgrade(s))return {ok:false,message:"Save "+(next.price+seedReserve(s))+" gold to upgrade."};
 recordCoins(s,-next.price,"expenses",{category:"capital",label:next.name});s.carrier=CARRIERS.indexOf(next);s.ownedCarriers=[...new Set([...s.ownedCarriers,...CARRIERS.slice(0,s.carrier+1).map((_,id)=>id)])];
 return {ok:true,action:"upgrade",carrier:s.carrier,capacity:next.capacity,
  message:next.name+" holds "+next.capacity+" produce"};
}
function nextField(s){return Math.ceil(s.unlocked/STARTER_TOTAL);}
function canExpand(s,index=nextField(s)){
 const field=Number.isInteger(index)&&index>0?FIELDS[index]:null;
 return !!field&&s.unlocked===field.start&&s.coins>=field.price+seedReserve(s);
}
function expand(s,index=nextField(s)){
 const field=Number.isInteger(index)&&index>0?FIELDS[index]:null;
 if(!field)return {ok:false,message:"All fields are open."};
 if(s.unlocked>field.start)return {ok:false,message:field.name+" is already open."};
 if(s.unlocked<field.start)return {ok:false,message:"Unlock all six "+FIELDS[index-1].name.toLowerCase()+" beds first."};
 if(!canExpand(s,index))return {ok:false,message:"Save "+(field.price+seedReserve(s))+" gold to open the "+field.name.toLowerCase()+"."};
 recordCoins(s,-field.price,"expenses",{label:"Opened "+field.name});s.unlocked++;
 return {ok:true,action:"expand",field:index,message:field.name+" opened"};
}
function nextCost(s){return UNLOCK_PRICES[s.unlocked-1]??null;}
function canUnlock(s){
 const price=nextCost(s);
 return price!==null&&s.harvests>=s.unlocked&&s.coins>=price+seedReserve(s);
}
function unlock(s,index){
 const price=nextCost(s);
 if(index!==s.unlocked||price===null)return {ok:false,message:"Unlock the next bed in order."};
 const remaining=s.unlocked-s.harvests;
 if(remaining>0)return {ok:false,message:"Finish harvesting "+remaining+" more bed"+(remaining===1?".":"s.")};
 if(!canUnlock(s))return {ok:false,message:"Save "+(price+seedReserve(s))+" gold to unlock this bed."};
 recordCoins(s,-price,"expenses",{label:"New bed · "+FIELDS[plotField(index)].shortName});s.unlocked++;
 return {ok:true,action:"unlock",message:"New garden bed unlocked"};
}
function sellGuide(s){
 const inVehicle=hasVehicle(s)||!carriedCount(s);
 const location=inVehicle?"loaded":"carried";
 const inventory=artisan.cargo(s,location,inVehicle?s.loadedByCrop:s.carriedByCrop);
 const count=Object.values(inventory).reduce((sum,n)=>sum+n,0);
 const price=sellableValue(s)+artisan.lots(s,location).reduce((sum,lot)=>sum+artisan.price(lot),0);
 return {action:"sell",icon:"🏪",index:-1,label:"Take "+produceCount(inventory,count)+" to Market",
  detail:"Listed stock value "+price+" gold"};
}
function guide(s,now=Date.now(),selected="carrot"){
 const plants=s.plots.slice(0,s.unlocked);
 const ready=plants.findIndex((p,i)=>p.phase==="ready"||isRipe(s,i,now));
 const needsWater=plants.findIndex(p=>p.phase==="planted");
 const growing=plants.reduce((soonest,p,i)=>p.phase==="growing"&&(soonest<0||
  p.wateredAt+growthDuration(p,s,plotField(i))<
  plants[soonest].wateredAt+growthDuration(plants[soonest],s,plotField(soonest)))?i:soonest,-1);
 const seeds=hasCrop(s,selected)?selected:"carrot";
 const empty=plants.findIndex((_,i)=>plantingEligibility(s,i,seeds).ok);
 const next=nextCarrier(s),cargo=totalProduce(s);
 const vehicle=hasVehicle(s),farmAction=ready>=0||needsWater>=0||empty>=0||growing>=0;
 const plantStep=empty<0?null:{action:"plant",icon:"🌱",index:empty,label:"Plant "+CROPS[seeds].name.toLowerCase(),
  detail:seeds==="carrot"&&s.seeds>0?"Use a seed from your bag":CROPS[seeds].seedCost+" gold · Bed "+(empty+1)};
 if(vehicle){
  if(canLoad(s)&&(harvestSpace(s)===0||!farmAction)){
   const gear=CARRIERS[s.carrier];
   return {action:"load",icon:gear.icon,index:-1,label:"Load the "+gear.name.toLowerCase(),
    detail:"Move "+carriedCount(s)+" from basket into "+gear.name.toLowerCase()};
  }
  if(loadedCount(s)&&(cargo>=capacity(s)||!farmAction))return sellGuide(s);
 }else if(loadedCount(s)||carriedCount(s)&&(carriedCount(s)>=capacity(s)||ready<0&&needsWater<0)){
  return sellGuide(s);
 }
 if(s.carrier===0&&canUpgrade(s))
  return {action:"upgrade",icon:"🧺",index:-1,label:"Buy a "+next.name.toLowerCase(),
   detail:next.price+" gold · Carry "+cropCount("carrot",next.capacity)};
 if(ready>=0)return {action:"harvest",icon:"🧺",index:ready,label:"Harvest "+CROPS[cropId(plants[ready].crop)].name.toLowerCase(),
  detail:"Bed "+(ready+1)+" is ready"};
 if(needsWater>=0)return {action:"water",icon:"💧",index:needsWater,
  label:plants[needsWater].crop==="carrot"?"Water the seeds":"Water the "+CROPS[cropId(plants[needsWater].crop)].name.toLowerCase(),
  detail:"Bed "+(needsWater+1)};
 if(vehicle&&cargo&&plantStep)return plantStep;
 const field=nextField(s);
 if(canExpand(s,field))return {action:"expand",icon:"🌻",index:-1,field,label:"Open the "+FIELDS[field].name.toLowerCase(),
  detail:FIELDS[field].price+" gold · New garden beds"};
 if(canUnlock(s))return {action:"unlock",icon:"➕",index:s.unlocked,label:"Unlock another bed",detail:nextCost(s)+" gold"};
 if(plantStep)return plantStep;
 if(growing>=0){
  const plot=plants[growing],remaining=Math.max(1,Math.ceil((growthDuration(plot,s,plotField(growing))-(now-plot.wateredAt))/1000));
  return {action:"wait",icon:"⏳",index:growing,remaining,label:plot.crop==="carrot"?"Carrots are growing":"Growing "+CROPS[cropId(plot.crop)].name.toLowerCase(),
   detail:"Ready in "+remaining+"s"};
 }
 return {action:"none",icon:"🟡",index:-1,label:"Save for seeds",detail:CROPS[seeds].seedCost+" gold to plant"};
}
function facing(dx,dy,old="front"){
 if(Math.abs(dx)+Math.abs(dy)<.01)return old;
 if(dy<-Math.abs(dx)*.55)return "back";
 if(dy>Math.abs(dx)*.55)return "front";
 return "side";
}
  function searchPath(start,goal,blocked,options={}) {
    const step=options.step||32;
    const width=options.width||1400,height=options.height||1050;
    const cols=Math.floor(width/step),rows=Math.floor(height/step);
    function toCell(p){
      return {x:Math.max(0,Math.min(cols-1,Math.round(p.x/step))),
        y:Math.max(0,Math.min(rows-1,Math.round(p.y/step)))};
    }
    const a=toCell(start),b=toCell(goal);
    const code=(x,y)=>y*cols+x;
    const first=code(a.x,a.y),last=code(b.x,b.y);
    if(blocked(start.x,start.y)||blocked(goal.x,goal.y))return null;
    if(clearLine(start,goal))return [{...goal}];
    if(first===last)return null;
    function pt(x,y){
      const id=code(x,y);
      if(id===first)return start;
      if(id===last)return goal;
      return {x:x*step,y:y*step};
    }
    function pointBlocked(x,y){
      if(x<0||y<0||x>=cols||y>=rows)return true;
      const p=pt(x,y);
      return blocked(p.x,p.y);
    }
    const opened=new Set([first]),done=new Set(),parent=new Map(),cost=new Map([[first,0]]);
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    let found=false;
    for(let iterations=0;opened.size && iterations<cols*rows*3;iterations++){
      let current=-1,min=Infinity;
      for(const id of opened){
        const p=pt(id%cols,Math.floor(id/cols));
        const score=cost.get(id)+Math.hypot(p.x-goal.x,p.y-goal.y);
        if(score<min){min=score;current=id;}
      }
      opened.delete(current);
      if(current===last){found=true;break;}
      done.add(current);
      const x=current%cols,y=Math.floor(current/cols);
      for(const [dx,dy] of directions){
        const nx=x+dx,ny=y+dy,id=code(nx,ny);
        if(pointBlocked(nx,ny)||done.has(id))continue;
        if(dx&&dy && (pointBlocked(x+dx,y)||pointBlocked(x,y+dy)))continue;
        // Check the full segment, not just endpoints. A character cannot cut through
        // a bed corner between two legal grid nodes.
        const from=pt(x,y),to=pt(nx,ny);
        if(!clearLine(from,to))continue;
        const next=cost.get(current)+Math.hypot(to.x-from.x,to.y-from.y);
        if(next < (cost.get(id)??Infinity)){
          cost.set(id,next);parent.set(id,current);opened.add(id);
        }
      }
    }
    if(!found)return null;
    let current=last,path=[];
    while(current!==first){
      path.push(pt(current%cols,Math.floor(current/cols)));
      current=parent.get(current);
      if(current===undefined)return null;
    }
    path.reverse();
    // LOS smoothing; never cut corners through a bed or a wall.
    function clearLine(from,to){
      const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/2));
      for(let i=1;i<=n;i++){
        const t=i/n;
        if(blocked(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t))return false;
      }
      return true;
    }
    const all=[start,...path],smooth=[];
    let i=0;
    while(i<all.length-1){
      let far=i+1;
      for(let j=all.length-1;j>i+1;j--)if(clearLine(all[i],all[j])){far=j;break;}
      smooth.push({...all[far]});i=far;
    }
    return smooth;
  }

const api={CULTIVATION,SPECIALTIES,SPECIALTY_PRICE,cultivation,nextCultivation,cultivationIrrigation,cultivationBlockers,improveCultivation,specialize,affordability,harvestThroughput,cropYield,cropPreview,previewCrops,TOTAL,STARTER_TOTAL,FIELD_PRICE,FIELDS,PLOTS,CROPS,GROW_MS,HARVEST_VALUE,SEED_COST,START_COINS,UNLOCK_PRICES,
 hasCrop,cropMilestoneMet,canUnlockCrop,unlockCrop,FIELD_WORKERS,WORKER_DAY_MS,HAULER,CRATE_TIERS,fieldOpened,
 IRRIGATION,wateringMode,irrigationTier,nextIrrigation,canUpgradeIrrigation,upgradeIrrigation,plantingEligibility,
 PLANTERS,PLANTER_CROP_LIMIT,planterCapacity,planterSlotQuote,buyPlanterSlot,fieldPlan,categoryCrops,useCropCategory,planterStatus,planterHireQuote,canHirePlanter,hirePlanter,dismissPlanter,assignPlanter,payPlanters,planterTarget,performPlanterAction,
 TRAILERS,nextTrailer,canBuyTrailer,buyTrailer,
 canHireFieldWorker,hireFieldWorker,dismissFieldWorker,fieldWorkerStatus,payFieldWorkers,fieldWorkerTarget,
 performFieldWorkerAction,crateCount,crateCapacity,nextCrateUpgrade,canUpgradeCrate,upgradeCrate,collectCrate,
 haulerStatus,canHireHauler,hireHauler,dismissHauler,payHauler,crateLoadAmount,loadCrateIntoVehicle,
 CARRIERS,ownsCarrier,carrierUsable,selectCarrier,syncCarrier,nextCarrier,capacity,hasVehicle,carryCapacity,carriedCount,loadedCount,totalProduce,harvestSpace,tractorLoadingBlocked,canLoad,loadVehicle,unloadTractor,saleValue,sellableCount,
 sellableValue,transferCrate,canUpgrade,canUnlock,canExpand,expand,sell,upgrade,initial,normalize,rescue,update,growthDuration,
 plotAction,nextCost,unlock,guide,facing,searchPath,canonicalCrop,normalizeInventory,seedReserve,recordCoins,advanceDay,dayNumber,dayEnd,ledgerDay,ledgerOrder,HOUSE_TIERS,housingCapacity,housingUsed,RELIEF,upgradeHouse,hireRelief,dismissRelief,payRelief,reliefStatus};
const prosperity=api.prosperity=prosperityModule.create(api);
api.WALLET_LIMIT=prosperityModule.LIMIT;
const operations=api.operations=operationsModule.create(api);
const business=api.business=businessModule.create(api);
const production=api.production=productionModule.create(api);
const artisan=api.artisan=artisanModule.create(api);
const neighborhood=api.neighborhood=neighborhoodModule.create(api);
const juicery=api.juicery=juiceModule.create(api);
const logistics=api.logistics=logisticsModule.create(api);
api.regional=regionalModule?.create(api);
api.economy=economyModule?.create(api);
api.notifications=notificationsModule?.create(api);
api.confectionery=confectioneryModule.create(api);
const restaurant=api.restaurant=restaurantModule.create(api);
if(typeof module==="object"&&module.exports)module.exports=api;
api.grocery=groceryModule.create(api);
if(transitModule)api.transit=transitModule.create(api);
 root.SunpatchSimple=api;
})(typeof window!=="undefined"?window:globalThis);

