/* Bakery construction, ingredient production, recipes, and customer orders. */
(function(root){
"use strict";
const rules=typeof module==="object"&&module.exports?require("./core.js"):root.SunpatchSimple;

const production=rules.production;
const legacySand=typeof module==="object"&&module.exports?require("./sugarworks-puzzle.js"):root.SunpatchSugarworksPuzzle;
const sand=typeof module==="object"&&module.exports?require("./sugarworks-sand/session.js"):root.SunpatchSandSession;
const tradeModule=typeof module==="object"&&module.exports?require("./bakery-trade.js"):root.SunpatchBakeryTrade;
const trade=tradeModule.create(rules,()=>({RECIPES,recipeInputs,openForTrade,recipeSupplyReady,cafeQuote,isCafeOrder}));
const OVEN_WINDOWS=[null,{collect:18000,burn:17000},{collect:24000,burn:21000},
 {collect:30000,burn:26000},{collect:36000,burn:30000},{collect:40000,burn:30000,shutoff:true}];
const BAKERY_TIERS=[null,
 {name:"Sunpatch Bakery",price:4400,beds:12,harvests:24,slots:1,bakeMultiplier:1,orderLimit:2},
 {name:"Stone Oven Bakery",price:3800,beds:16,harvests:36,slots:2,bakeMultiplier:.8,orderLimit:3},
 {name:"Grand Bakehouse",price:7600,beds:22,harvests:56,slots:3,bakeMultiplier:.64,orderLimit:4},
 {name:"Orchard Patisserie",price:15200,beds:28,harvests:86,slots:4,bakeMultiplier:.53,orderLimit:5},
 {name:"Sunpatch Confectionery",price:28500,beds:40,harvests:130,slots:6,bakeMultiplier:.42,orderLimit:6},
 {name:"Sunpatch Confectionery · 8 ovens",price:36000,beds:40,harvests:130,slots:8,bakeMultiplier:.42,orderLimit:6},
 {name:"Sunpatch Confectionery · 10 ovens",price:45000,beds:40,harvests:130,slots:10,bakeMultiplier:.42,orderLimit:6},
 {name:"Sunpatch Confectionery · 12 ovens",price:55000,beds:40,harvests:130,slots:12,bakeMultiplier:.42,orderLimit:6},
 {name:"Sunpatch Confectionery · 14 ovens",price:65000,beds:40,harvests:130,slots:14,bakeMultiplier:.42,orderLimit:6},
 ...Array.from({length:7},(_,i)=>({name:"Sunpatch Confectionery · "+(16+i*2)+" ovens",price:75000+i*10000,beds:40,harvests:130,slots:16+i*2,bakeMultiplier:.42,orderLimit:6}))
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
const confectionery=root.SunpatchConfectionery||require("./confectionery-core.js");
const dairyCatalog=root.SunpatchCreameryCatalog||require("./creamery-catalog.js");
const creameryDrop=root.SunpatchCreameryDrop||require("./creamery-drop-core.js");
const INGREDIENTS={
 ...Object.fromEntries(dairyCatalog.ids.map(id=>[id,{name:dairyCatalog.products[id].name,icon:"🧀"}])),
 ...Object.fromEntries(Object.entries(confectionery.PRODUCTS).map(([id,spec])=>[id,{name:spec.name,icon:"🍬"}])),
 wheat:{name:"Wheat",icon:"🌾"},flour:{name:"Flour",icon:"🫙"},sugar:{name:"Sugar",icon:"🧂"},
 milk:{name:"Milk",icon:"🥛"},eggs:{name:"Eggs",icon:"🥚"},butter:{name:"Butter",icon:"🧈"},
 cornmeal:{name:"Cornmeal",icon:"🥣"},chocolate:{name:"Dark chocolate",icon:"🍫"},cream:{name:"Cream",icon:"🍶"}
};
const SUPPLIES={wheat:{quantity:8,price:72}};
const PROCESSING={
 ...Object.fromEntries(dairyCatalog.ids.map(id=>[id,dairyCatalog.formula(dairyCatalog.products[id])])),
 ...Object.fromEntries(Object.entries(confectionery.PRODUCTS).map(([id,spec])=>[id,{facility:"chocolateFactory",quantity:2,price:35,durationMs:24000,crops:Object.fromEntries(Object.entries(spec.inputs).filter(([key])=>Object.hasOwn(rules.CROPS,key)).map(([key,n])=>[key,n*2])),ingredients:Object.fromEntries(Object.entries(spec.inputs).filter(([key])=>!Object.hasOwn(rules.CROPS,key)).map(([key,n])=>[key,n*2]))}])),
 chocolate:{facility:"chocolateFactory",quantity:4,price:48,durationMs:22000,crops:{cacao:4},ingredients:{sugar:2}},
 flour:{facility:"mill",quantity:4,price:18,durationMs:11500,crops:{},ingredients:{wheat:4}},
 sugar:{facility:"sugarworks",quantity:4,price:20,durationMs:14000,crops:{sugarcane:3},ingredients:{}},
 butter:{facility:"creamery",quantity:1,price:22,durationMs:11500,crops:{},ingredients:{milk:2}},
 cornmeal:{facility:"mill",quantity:3,price:32,durationMs:15000,crops:{corn:3},ingredients:{}},
 cream:{facility:"creamery",quantity:2,price:36,durationMs:15500,crops:{},ingredients:{milk:4}}
};
// Progression is the position within each Creamery collection, not the product ID.
function creameryAutomation(product){
 const tile=dairyCatalog.tile(product),rank=tile?tile.index+1:0;
 if(rank>=8)return {bonus:20,rate:.35};
 if(rank>=6)return {bonus:12,rate:.50};
 if(rank>=3)return {bonus:6,rate:.70};
 return {bonus:0,rate:1};
}
const confectioneryRanks=new Map(confectionery.UNLOCK_ORDER.map((id,index)=>[id,index+1]));
function confectioneryAutomation(id){
 const rank=confectioneryRanks.get(confectionery.PRODUCTS[id]?.family)||0;
 if(rank>=7)return {bonus:6,rate:.50};
 if(rank>=4)return {bonus:4,rate:.65};
 if(rank>=2)return {bonus:2,rate:.80};
 return {bonus:0,rate:1};
}
function factoryAutomation(facility,product){
 if(facility==="creamery")return creameryAutomation(product);
 if(facility==="chocolateFactory")return confectioneryAutomation(product);
 return {bonus:0,rate:1};
}
const HAND_PROCESSING=["flour","sugar","butter"];
const FACILITIES={
 chocolateFactory:{name:"Confectionery Works",icon:"🍬",products:["chocolate",...confectionery.PRODUCT_IDS],tiers:[null,
  {name:"Confectionery workshop",price:12500,beds:36,queue:1,rate:1,bonus:1},
  {name:"Confectionery Works",price:24000,beds:42,queue:2,rate:.73,bonus:2},
  {name:"Estate confectionery works",price:48000,beds:48,queue:4,rate:.48,bonus:3}]},
 mill:{name:"Grain Mill",icon:"⚙",products:["flour","cornmeal"],tiers:[null,
  {name:"Village Grain Mill",price:2600,beds:12,queue:1,rate:1,bonus:1},
  {name:"Commercial Grain Mill",price:5300,beds:22,queue:2,rate:.73,bonus:2},
  {name:"Estate Grain Mill",price:9300,beds:30,queue:4,rate:.48,bonus:3}]},
 sugarworks:{name:"Sugarworks",icon:"♨",products:["sugar"],tiers:[null,
  {name:"Sugarworks",price:3000,beds:14,queue:1,rate:1,bonus:1},
  {name:"Copper sugarhouse",price:5800,beds:24,queue:2,rate:.73,bonus:2},
  {name:"Estate sugarhouse",price:10400,beds:32,queue:4,rate:.48,bonus:3}]},
 creamery:{name:"Creamery workshop",icon:"🏭",products:dairyCatalog.ids,tiers:[null,
  {name:"Creamery workshop",price:3800,beds:18,queue:1,rate:1,bonus:1},
  {name:"Copper creamery",price:7200,beds:27,queue:2,rate:.73,bonus:2},
  {name:"Estate creamery",price:12400,beds:36,queue:4,rate:.48,bonus:3}]}
};
const PANTRY_TIERS=[
 {name:"Pantry",price:0,capacity:120,bakeryLevel:0,chilled:1,handling:1},
 {name:"Cool room",price:4600,capacity:220,bakeryLevel:3,chilled:.88,handling:.9},
 {name:"Estate larder",price:10700,capacity:360,bakeryLevel:5,chilled:.76,handling:.72}
];
// Preserve original tier indexes; further purchases expand storage, not production speed.
while (PANTRY_TIERS.at(-1).capacity<1e9) {
 const previous=PANTRY_TIERS.at(-1),level=PANTRY_TIERS.length;
 PANTRY_TIERS.push({...previous,name:"Larder expansion "+level,capacity:Math.min(1e9,Math.ceil(previous.capacity*1.5/10)*10),price:previous.price+15000});
}
const STAFF={
 groceryCashier2:{name:"Nadia",role:"Second cashier",workplace:"Grocery Store",facility:"grocery",icon:"🧾",hirePrice:3100,dailyWage:245},
 groceryCashier3:{name:"Ayo",role:"Third cashier",workplace:"Grocery Store",facility:"grocery",icon:"🧾",hirePrice:3500,dailyWage:265},
 groceryCashier4:{name:"Mira",role:"Fourth cashier",workplace:"Grocery Store",facility:"grocery",icon:"🧾",hirePrice:3900,dailyWage:285},
 groceryCashier:{name:"Amira",role:"Cashier",workplace:"Grocery Store",facility:"grocery",icon:"🧾",hirePrice:2700,dailyWage:225},
 groceryStocker:{name:"Theo",role:"Shelf stocker",workplace:"Grocery Store",facility:"grocery",icon:"📦",hirePrice:2600,dailyWage:205},
 groceryClerk:{name:"Leila",role:"Inventory clerk",workplace:"Grocery Store",facility:"grocery",icon:"📦",hirePrice:2900,dailyWage:235},
 ...Object.fromEntries(Object.entries((root.SunpatchTransit||(typeof module==="object"?require("./transit-core.js"):null))?.STAFF||{})
  .map(([id,spec])=>[id,{...spec,workplace:"Willow Lane Transit",facility:"transit",icon:"▰"}])),
 groceryManager:{name:"Rosa",role:"Grocery Store manager",workplace:"Grocery Store",facility:"grocery",icon:"🗂",hirePrice:5200,dailyWage:395},
 chocolateOperator:{name:"Amara",role:"Confectioner",workplace:"Confectionery Works",facility:"chocolateFactory",icon:"🍬",purpose:"Makes dark chocolate and trained confectionery products for the bakery and market.",hirePrice:4400,dailyWage:285},
 marketAssistant:{name:"Muna",role:"Second market attendant",workplace:"Market",facility:"market",expansion:true,icon:"🧺",
  purpose:"Serves a separate customer queue position while the first counter is busy.",hirePrice:6400,dailyWage:340},
 millAssistant:{name:"Neha",role:"Second grain line operator",workplace:"Grain Mill",facility:"mill",expansion:true,icon:"⚙",hirePrice:6800,dailyWage:365},
 creamAssistant:{name:"Hakim",role:"Second dairy line operator",workplace:"Creamery",facility:"creamery",expansion:true,icon:"⚙",hirePrice:7400,dailyWage:395},
 gristAssistant:{name:"Ingrid",role:"Fourth grain line operator",workplace:"Grain Mill",facility:"mill",expansion:true,icon:"⚙",hirePrice:6900,dailyWage:369},
 ingredientRunner:{name:"Rojina",role:"Factory ingredient distributor",workplace:"Dispatch office",facility:"logistics",icon:"📦",hirePrice:8500,dailyWage:415},
 storageKeeper:{name:"Kwadwo",role:"Warehouse stockkeeper",workplace:"Dispatch office",facility:"logistics",icon:"📦",hirePrice:9100,dailyWage:440},
 fertilizerCoordinator:{name:"Lucía",role:"Fertilizer coordinator",workplace:"Dispatch office",facility:"logistics",icon:"🌱",
  purpose:"Treats productive fields with eligible fertilizer. Buys one application at a time and protects seed cash.",hirePrice:4800,dailyWage:385},
 harvestCoordinator:{name:"Amadou",role:"Harvest logistics coordinator",workplace:"Dispatch office",facility:"logistics",icon:"📦",
  purpose:"Books profitable estate freight against real waiting produce and receiving space.",hirePrice:6200,dailyWage:445},
 logisticsCoordinator:{name:"Sana",role:"Logistics coordinator",workplace:"Dispatch office",facility:"logistics",icon:"📦",
  purpose:"Replenishes ingredients, clears full racks and queues deliverable crates for existing haulers.",hirePrice:4200,dailyWage:345},
 logisticsAssistant:{name:"Pavel",role:"Warehouse handler",workplace:"Dispatch office",facility:"logistics",icon:"📦",
  purpose:"Increases stock moved on each dispatch round.",hirePrice:3650,dailyWage:290},
 logisticsDispatcher:{name:"Yvette",role:"Estate dispatcher",workplace:"Dispatch office",facility:"logistics",icon:"📦",
  purpose:"Increases stock moved on each dispatch round.",hirePrice:5400,dailyWage:410},
 juiceOperator:{name:"Elian",role:"Juicery operator",workplace:"Juicery",facility:"juicery",icon:"🧃",
  purpose:"Presses the selected juice while working. Uses only the configured intake source.",hirePrice:7800,dailyWage:485},
 dairy:{name:"Mari",role:"Dairy hand",icon:"🐄",purpose:"Feeds cows and sends milk to the pantry and market.",hirePrice:1080,dailyWage:115},
 coop:{name:"Noah",role:"Coop keeper",icon:"🐔",purpose:"Feeds hens and sends eggs to the pantry and market.",hirePrice:820,dailyWage:80},
 baker:{name:"Celia",role:"Bakery assistant",icon:"👩‍🍳",purpose:"Tends ovens, serves customers and bakes learned recipes. Reservations and waiting orders take priority over a small counter supply.",hirePrice:2300,dailyWage:240},
 processor:{name:"Oren",role:"Workshop floater",icon:"🛠",purpose:"Covers unstaffed lines and handles delegated requests. Covers assignments while dedicated staff are off shift.",hirePrice:1750,dailyWage:175},
 millOperator:{name:"Mina",role:"Grain mill operator",workplace:"Grain Mill",facility:"mill",icon:"⚙",purpose:"Mills flour and cornmeal according to their training.",hirePrice:2200,dailyWage:190},
 sugarOperator:{name:"Ivo",role:"Sugarworks operator",workplace:"Sugarworks",facility:"sugarworks",icon:"⚙",purpose:"Runs the sugarworks when sugar is assigned and there is space for output.",hirePrice:2200,dailyWage:190},
 creamOperator:{name:"Ada",role:"Creamery operator",workplace:"Creamery",facility:"creamery",icon:"⚙",purpose:"Makes cream, butter, or alternates between them when both are assigned.",hirePrice:2400,dailyWage:205},
 gristOperator:{name:"Remy",role:"Third grain line operator",workplace:"Grain Mill",facility:"mill",expansion:true,icon:"⚙",purpose:"Mills flour and cornmeal on an additional line.",hirePrice:2200,dailyWage:190},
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
 cornCustard:{name:"Kiwi cheesecake",icon:"🥝",level:2,licensePrice:3400,crops:{kiwi:5},
  ingredients:{flour:2,sugar:2,cream:3,eggs:3},bakeFee:115,bakeMs:27000,yield:3,unitValue:270},
 celebrationCake:{name:"Berry celebration cake",icon:"🎂",level:3,licensePrice:6200,crops:{blueberry:8,strawberry:7},
  ingredients:{flour:4,sugar:4,butter:2,eggs:3,milk:2},bakeFee:160,bakeMs:34000,yield:3,unitValue:465},
 cornbread:{name:"Buttermilk cornbread",icon:"🍞",level:3,licensePrice:4800,crops:{},
  ingredients:{cornmeal:3,flour:1,milk:2,butter:1},bakeFee:105,bakeMs:23000,yield:3,unitValue:295},
 pineappleTart:{name:"Dark chocolate brownies",icon:"🍫",level:4,licensePrice:11600,crops:{},
  ingredients:{chocolate:4,flour:3,sugar:3,butter:2,eggs:2},bakeFee:220,bakeMs:32000,yield:4,unitValue:480},
 pineappleCreamCake:{name:"Pineapple cream cake",icon:"🍥",level:5,licensePrice:18900,crops:{pineapple:10},
  ingredients:{flour:4,cream:4,butter:2,eggs:3,sugar:4},bakeFee:310,bakeMs:44000,yield:3,unitValue:950},
 watermelonStrawberryGalette:{name:"Watermelon and strawberry galette",icon:"🥧",level:2,licensePrice:3650,
  crops:{watermelon:4,strawberry:3},ingredients:{flour:3,butter:2,sugar:1},
  bakeFee:108,bakeMs:25000,yield:3,unitValue:390,requiresCropSupply:true},
 watermelonCreamCake:{name:"Watermelon cream cake",icon:"🍰",level:3,licensePrice:6400,
  crops:{watermelon:6},ingredients:{flour:4,sugar:3,cream:3,eggs:3},
  bakeFee:166,bakeMs:34000,yield:3,unitValue:550,requiresCropSupply:true},
 kiwiCustardDanish:{name:"Kiwi custard Danish",icon:"🥐",level:3,licensePrice:6600,
  crops:{kiwi:5},ingredients:{flour:4,milk:2,butter:2,eggs:2,sugar:2},
  bakeFee:178,bakeMs:30000,yield:4,unitValue:455,requiresCropSupply:true},
 kiwiMascarponeTart:{name:"Kiwi mascarpone tart",icon:"🥧",level:4,licensePrice:10000,
  crops:{kiwi:7},ingredients:{flour:3,sugar:2,mascarpone:3,eggs:2},
  bakeFee:242,bakeMs:36000,yield:3,unitValue:820,requiresDairy:"mascarpone",requiresCropSupply:true},
 orchardCreamSponge:{name:"Orchard cream sponge cake",icon:"🍰",level:4,licensePrice:10200,
  crops:{apple:3,cherry:3,peach:3},ingredients:{flour:4,sugar:3,butter:2,eggs:3,cream:3},
  bakeFee:245,bakeMs:37500,yield:3,unitValue:825,requiresCropSupply:true},
 strawberryJamSwirlBuns:{name:"Strawberry jam swirl buns",icon:"🍥",level:2,licensePrice:3300,crops:{},
  ingredients:{flour:3,sugar:1,milk:2,eggs:1,strawberryJam:2},bakeFee:100,bakeMs:24000,yield:3,unitValue:390},
 blueberryJamThumbprints:{name:"Blueberry jam thumbprint biscuits",icon:"🍪",level:2,licensePrice:3800,crops:{},
  ingredients:{flour:3,sugar:2,butter:2,blueberryJam:2},bakeFee:115,bakeMs:26000,yield:4,unitValue:350},
 jamLayerCake:{name:"Double-berry jam layer cake",icon:"🎂",level:4,licensePrice:9800,crops:{},
  ingredients:{flour:4,sugar:3,butter:2,eggs:3,milk:2,strawberryJam:2,blueberryJam:2},bakeFee:235,bakeMs:36000,yield:3,unitValue:800},
 strawberryJamDoughnuts:{name:"Strawberry jam doughnuts",icon:"🍩",level:2,licensePrice:3600,crops:{},ingredients:{flour:3,sugar:2,milk:2,eggs:1,strawberryJam:2},bakeFee:105,bakeMs:25000,yield:4,unitValue:355},
 blueberryJamDoughnuts:{name:"Blueberry jam doughnuts",icon:"🍩",level:2,licensePrice:3900,crops:{},ingredients:{flour:3,sugar:2,milk:2,eggs:1,blueberryJam:2},bakeFee:110,bakeMs:25000,yield:4,unitValue:375},
 strawberryVictoria:{name:"Strawberry Victoria sponge",icon:"🍰",level:3,licensePrice:6500,crops:{},ingredients:{flour:4,sugar:3,butter:2,eggs:3,cream:2,strawberryJam:2},bakeFee:175,bakeMs:33000,yield:3,unitValue:590},
 blueberryVictoria:{name:"Blueberry Victoria sponge",icon:"🍰",level:3,licensePrice:6800,crops:{},ingredients:{flour:4,sugar:3,butter:2,eggs:3,cream:2,blueberryJam:2},bakeFee:180,bakeMs:33000,yield:3,unitValue:610},
 jamSwissRoll:{name:"Strawberry jam Swiss roll",icon:"🍥",level:3,licensePrice:5900,crops:{},ingredients:{flour:3,sugar:3,eggs:4,strawberryJam:3},bakeFee:160,bakeMs:28000,yield:4,unitValue:465},
 jamFilledShortbread:{name:"Jam-filled shortbread",icon:"🍪",level:2,licensePrice:4300,crops:{},ingredients:{flour:4,sugar:2,culturedButter:2,blueberryJam:2},bakeFee:120,bakeMs:26000,yield:4,unitValue:430},
 jamCreamScones:{name:"Jam and cream scones",icon:"🥐",level:3,licensePrice:6100,crops:{},ingredients:{flour:4,sugar:2,butter:2,cream:2,strawberryJam:2},bakeFee:170,bakeMs:28000,yield:4,unitValue:525},
 mixedBerryJamTart:{name:"Mixed berry jam tart",icon:"🥧",level:4,licensePrice:10300,crops:{},ingredients:{flour:4,butter:2,cream:2,eggs:2,strawberryJam:2,blueberryJam:2},bakeFee:245,bakeMs:36000,yield:3,unitValue:820},
 strawberryMascarponeCake:{name:"Strawberry mascarpone cake",icon:"🎂",level:4,licensePrice:11200,crops:{},ingredients:{flour:4,sugar:3,eggs:3,mascarpone:3,strawberryJam:3},bakeFee:260,bakeMs:38000,yield:3,unitValue:880},
 blueberryCheesecake:{name:"Blueberry cheesecake",icon:"🍰",level:4,licensePrice:10800,crops:{},ingredients:{flour:3,sugar:2,eggs:3,mascarpone:3,blueberryJam:3},bakeFee:250,bakeMs:37000,yield:3,unitValue:850},
 culturedButterShortbread:{name:"Cultured butter shortbread",icon:"🍪",level:2,licensePrice:4200,crops:{},requiresDairy:"culturedButter",ingredients:{flour:3,sugar:2,culturedButter:2},bakeFee:110,bakeMs:24000,yield:3,unitValue:420},
 mascarponeBerryTart:{name:"Mascarpone berry tart",icon:"🥧",level:4,licensePrice:9800,crops:{strawberry:6,blueberry:4},requiresDairy:"mascarpone",ingredients:{flour:3,sugar:2,mascarpone:3,eggs:2},bakeFee:240,bakeMs:36000,yield:3,unitValue:790},
 greekYoghurtCake:{name:"Greek yoghurt cake",icon:"🍰",level:3,licensePrice:6200,crops:{},requiresDairy:"greekYoghurt",ingredients:{flour:4,sugar:3,greekYoghurt:3,eggs:3},bakeFee:170,bakeMs:32000,yield:3,unitValue:620},
 cheddarScones:{name:"Mature cheddar scones",icon:"🥐",level:4,licensePrice:8900,crops:{},requiresDairy:"cheddar",ingredients:{flour:4,butter:2,cheddar:3,eggs:2},bakeFee:200,bakeMs:29000,yield:4,unitValue:610},
 applePie:{name:"Apple pie",icon:"🥧",level:4,licensePrice:2200,crops:{apple:6},
  ingredients:{flour:3,sugar:2,butter:1},bakeFee:78,bakeMs:23000,yield:2,unitValue:480},
 cherryLatticePie:{name:"Cherry lattice pie",icon:"🥧",level:4,licensePrice:3600,crops:{cherry:6},
  ingredients:{flour:3,sugar:2,butter:2},bakeFee:110,bakeMs:26000,yield:3,unitValue:360},
 appleRoseTart:{name:"Apple rose tart",icon:"🥧",level:4,licensePrice:9800,crops:{apple:8},
  ingredients:{flour:4,sugar:3,butter:2,cream:2,eggs:2},bakeFee:235,bakeMs:36000,yield:3,unitValue:790},
 blueberryCrumbleMuffin:{name:"Blueberry crumble muffin",icon:"🧁",level:5,licensePrice:250000,crops:{blueberry:6},
  ingredients:{flour:3,sugar:2,butter:2,eggs:1},bakeFee:110,bakeMs:22000,yield:3,unitValue:250,
  progression:{population:100,artisanRank:5,professionRanks:{bakery:4,mill:3}}},
mixedBerryMuffin:{name:"Mixed berry muffin",icon:"🧁",level:5,licensePrice:350000,crops:{strawberry:4,blueberry:4},
  ingredients:{flour:4,sugar:3,butter:2,eggs:2},bakeFee:145,bakeMs:26000,yield:4,unitValue:310,
  progression:{population:125,artisanRank:6,professionRanks:{bakery:5,sugarworks:4}}},
 caramelDoughnut:{name:"Caramel doughnut",icon:"🍩",level:5,licensePrice:450000,crops:{},
  ingredients:{flour:4,sugar:2,butter:2,eggs:2,caramel:4},bakeFee:180,bakeMs:26000,yield:4,unitValue:410,
  progression:{population:150,artisanRank:7,professionRanks:{bakery:5,confectionery:5},
   discoveries:[{facility:"chocolateFactory",product:"caramel"}]}},
 caramelCupcake:{name:"Caramel cupcake",icon:"🧁",level:5,licensePrice:550000,crops:{},
  ingredients:{flour:4,sugar:3,butter:3,eggs:2,caramel:4},bakeFee:200,bakeMs:28000,yield:4,unitValue:440,
  progression:{population:175,artisanRank:7,professionRanks:{bakery:6,confectionery:6},
   discoveries:[{facility:"chocolateFactory",product:"caramel"}]}},
 chocolateChipMuffin:{name:"Chocolate chip muffin",icon:"🧁",level:5,licensePrice:650000,crops:{},
  ingredients:{flour:4,sugar:3,butter:2,eggs:2,chocolate:4},bakeFee:210,bakeMs:29000,yield:4,unitValue:460,
  progression:{population:200,artisanRank:8,professionRanks:{bakery:6,chocolateFactory:5}}},
 chocolateCupcake:{name:"Chocolate cupcake",icon:"🧁",level:5,licensePrice:800000,crops:{},
  ingredients:{flour:4,sugar:3,butter:2,eggs:2,chocolate:4,cream:3},bakeFee:240,bakeMs:32000,yield:4,unitValue:510,
  progression:{population:225,artisanRank:8,professionRanks:{bakery:7,creamery:5},
   recipes:["chocolateChipMuffin"]}},
 caramelAppleCupcake:{name:"Caramel apple cupcake",icon:"🧁",level:5,licensePrice:1100000,crops:{apple:6},
  ingredients:{flour:4,sugar:3,butter:3,eggs:2,caramel:4},bakeFee:270,bakeMs:34000,yield:4,unitValue:590,
  progression:{population:250,artisanRank:9,professionRanks:{bakery:7,orchard:3,confectionery:7},
   discoveries:[{facility:"chocolateFactory",product:"caramel"}],
   recipes:["caramelCupcake"]}},
 chocolateGanacheTart:{name:"Chocolate ganache tart",icon:"🥧",level:5,licensePrice:1500000,crops:{},
  ingredients:{flour:4,sugar:3,butter:4,eggs:2,chocolate:6,cream:5},bakeFee:350,bakeMs:40000,yield:3,unitValue:920,
  progression:{population:275,artisanRank:10,professionRanks:{bakery:8,creamery:6,confectionery:8},
   competencies:{creamery:3},
   services:[{id:"health",level:3,capacity:280},{id:"park",level:3,capacity:300}],
   workforce:[{facility:"creamery",topic:"equipment",level:3,count:1}],
   discoveries:[{facility:"chocolateFactory",product:"truffles"}],
   recipes:["chocolateCupcake","caramelAppleCupcake"]}}
};
// Tarts procure raw fruit through the Market and finished sweets from the pantry.
for(const [family,spec] of Object.entries(confectionery.FAMILIES)){
 if(!spec.crop)continue;
 RECIPES[family+"Tart"]={
  name:spec.name.split(" ")[0]+" confectionery tart",icon:"🥧",level:3,licensePrice:8500,crops:{[spec.crop]:1},
  ingredients:{flour:3,butter:2,...Object.fromEntries(spec.products.map(id=>[id,1]))},
  bakeFee:180,bakeMs:30000,yield:3,unitValue:400+spec.value,
  progression:{discoveries:[{facility:"chocolateFactory",product:family}]}
 };
}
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
function finishedCapacity(farm){if(!farm?.bakery)return PRODUCT_LIMIT;return Math.min(1e9,Math.max(PRODUCT_LIMIT,Math.ceil(PRODUCT_LIMIT*pantryCapacity(farm)/360)));}
const STAFF_INTERVAL_MS=rules.operations.WORK_DELAYS.baker,LEGACY_MIX_TAPS=5;
const emptyStaff=()=>({hired:false,paidUntil:0,assignment:"",rotation:0,nextAt:0});
const emptyFactory=()=>({tier:0,jobs:[]});

function initial(){
 return {recipeRevision:3,level:0,clock:0,pantry:{},pantryLevel:0,livestock:{dairy:emptyPen(),coop:emptyPen()},dairyLevel:0,dairyExpansions:0,dairyUpkeepDay:0,coopLevel:0,coopRuns:0,coopUpkeepDay:0,nextMilkAt:0,nextEggAt:0,milkRunBonus:0,milkRunRecovered:null,dairyPrepared:null,creameryDiscoveries:[],creameryRound:null,
  factories:Object.fromEntries(Object.keys(FACILITIES).map(id=>[id,emptyFactory()])),nextProcessId:1, grainGallery:[], sandProgress:{completed:0,destination:"split"},
  staff:Object.fromEntries(Object.keys(STAFF).map(id=>[id,emptyStaff()])),
  prep:null,dailyMenu:null,trade:trade.define(),licenses:{},jobs:[],products:{},orders:[],nextJobId:1,nextOrderId:1,nextOrderAt:0,sold:0,missed:0};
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
const CAFE_DAIRY=dairyCatalog.ids.filter(id=>id!=="ghee");
const CAFE_SWEETS=FACILITIES.chocolateFactory.products;
const CAFE_PRODUCTS=["milk",...CAFE_DAIRY,...CAFE_SWEETS];
const isCafeOrder=order=>Boolean(order&&Object.keys(order.items).some(id=>!Object.hasOwn(RECIPES,id)));
const orderItemName=id=>RECIPES[id]?.name||(id==="milk"?"Bottle of milk":dairyCatalog.products[id]?.name||production.product(id)?.name||INGREDIENTS[id]?.name||id);
function orderFor(id,customer,items,createdAt,dueAt){
 const {name,kind,avatar}=CUSTOMERS[customer];
 const value=Object.entries(items).reduce((total,[recipe,quantity])=>total+(RECIPES[recipe]?.unitValue||production.unit(recipe))*quantity,0);
 return {id,customer,name,kind,avatar,items,createdAt,dueAt,partial:!Object.keys(items).some(id=>CAFE_PRODUCTS.includes(id))&&kind!=="premium"&&(kind==="bulk"||id%2===0),reward:Math.ceil(value*(kind==="premium"?1.65:kind==="bulk"?1.24:1.1))};
}
function batchOperator(raw){
 if(typeof raw?.name!=="string"||!Array.isArray(raw.inputs))return {};
 return {operator:{name:raw.name.slice(0,70),inputs:raw.inputs.filter(value=>typeof value==="string"&&value.length<=30).slice(0,12)}};
}
const GRAIN_ROLES=["millOperator","millAssistant","gristOperator","gristAssistant"];
function grainLines(building){return building?.tier?Math.max(1,Math.min(4,building.grainLines||(building.parallel?2:1))):0;}
function migrateGrainBakery(raw){
 if(!raw?.factories?.gristmill)return raw;
 const old=raw.factories.gristmill,first=raw.factories.mill||{tier:0,jobs:[]};
 const tier=Math.max(integer(first.tier,0,3,0),integer(old.tier,0,3,0));
 const slots=Math.min(4,Math.max(1,grainLines(first)+grainLines(old),...GRAIN_ROLES.map((role,i)=>raw.staff?.[role]?.hired?i+1:0),old.tier?(old.parallel?4:3):1));
 const jobs=[...(Array.isArray(first.jobs)?first.jobs:[]).map(job=>({...job,grainLine:job.sideLine?1:0})),
  ...(Array.isArray(old.jobs)?old.jobs:[]).map(job=>({...job,grainLine:job.sideLine?3:2}))];
 const factories={...raw.factories,mill:{tier,jobs,grainLines:slots,parallel:slots>1}};delete factories.gristmill;
 return {...raw,factories};
}
function restoreStaff(state,raw,include=()=>true){
 const limit=Number.MAX_SAFE_INTEGER;
 for(const id of Object.keys(STAFF).filter(include)){
  const saved=raw.staff?.[id];
  if(saved?.hired!==true)continue;
  const assignment=validAssignment(id,saved.assignment)?saved.assignment:"";
  // Blank assignments from before the Creamery default shipped were never marked as intentional.
  const assignmentPaused=id==="creamOperator"&&!assignment&&saved.assignmentPaused===true;
  const defaultSkills=assignment==="cream+butter"?["cream","butter"]:assignment?[assignment]:
   id==="creamOperator"&&!assignmentPaused?["cream","butter"]:[];
  const skills=Array.isArray(saved.skills)?[...new Set(saved.skills.filter(value=>value&&value!=="cream+butter"&&(id==="baker"?Object.hasOwn(RECIPES,value):Object.hasOwn(PROCESSING,value))))]:defaultSkills;
  state.staff[id]={skills,hired:true,paidUntil:integer(saved.paidUntil,0,8.64e15,0),
   assignment:id==="creamOperator"&&!assignment&&!assignmentPaused?"cream+butter":assignment,
   ...(assignmentPaused?{assignmentPaused}:{}),
   rotation:integer(saved.rotation,0,Math.max(1,skills.length-1),0),nextAt:integer(saved.nextAt,0,limit,0)};
 }
}
function normalize(raw,groceryPurchased=false,transitPurchased=false){
 const state=initial();
 if(!raw||typeof raw!=="object")return state;
 raw=migrateGrainBakery(raw);
 state.level=integer(raw.level,1,BAKERY_TIERS.length-1,0);
 const externalStaff=id=>groceryPurchased&&STAFF[id].facility==="grocery"||transitPurchased&&STAFF[id].facility==="transit";
 state.dairyLevel=integer(raw.dairyLevel,0,DAIRY_TIERS.length-1,0);
 state.coopLevel=integer(raw.coopLevel,0,COOP_TIERS.length-1,0);
 const hasWorkshop=Object.entries(FACILITIES).some(([id,spec])=>integer(raw.factories?.[id]?.tier,1,spec.tiers.length-1,0));
 // Workshop state belongs to the estate, not to the Bakery building.
 if(!state.level&&!state.dairyLevel&&!state.coopLevel&&!hasWorkshop){restoreStaff(state,raw,externalStaff);return state;}
 const limit=Number.MAX_SAFE_INTEGER;
 state.clock=integer(raw.clock,0,limit,0);
 const savedMenu=raw.dailyMenu;
 if(savedMenu&&Number.isSafeInteger(savedMenu.day)&&savedMenu.day>=0&&Array.isArray(savedMenu.recipes)){
  state.dailyMenu={
   day:savedMenu.day,
   theme:typeof savedMenu.theme==="string"?savedMenu.theme.slice(0,60):"Baker's Selection",
   recipes:[...new Set(savedMenu.recipes.filter(id=>Object.hasOwn(RECIPES,id)))].slice(0,8)
  };
 }
 state.pantryLevel=state.level?integer(raw.pantryLevel,0,PANTRY_TIERS.length-1,0):0;
 state.pantry=inventory(raw.pantry,INGREDIENT_IDS,PANTRY_TIERS[state.pantryLevel].capacity);
 state.dairyExpansions=state.dairyLevel===DAIRY_TIERS.length-1?integer(raw.dairyExpansions,0,5,0):0;
 state.dairyUpkeepDay=integer(raw.dairyUpkeepDay,0,1e8,0);
 state.coopRuns=state.coopLevel===COOP_TIERS.length-1?integer(raw.coopRuns,0,6,0):0;
 state.coopUpkeepDay=integer(raw.coopUpkeepDay,0,1e8,0);
 state.nextMilkAt=integer(raw.nextMilkAt,0,limit,state.clock);
 state.nextEggAt=integer(raw.nextEggAt,0,limit,state.clock);
 state.milkRunBonus=state.nextMilkAt&&state.dairyLevel?integer(raw.milkRunBonus,0,1e9,0):0;
 state.milkRunRecovered=state.nextMilkAt&&state.dairyLevel?integer(raw.milkRunRecovered,0,1e9,null):null;
 const prepared=raw.dairyPrepared;
 if(state.dairyLevel&&!state.nextMilkAt&&LIVESTOCK.dairy.feed.includes(prepared?.crop)&&production.GRADES.includes(prepared.grade)&&Number.isSafeInteger(prepared.count)&&prepared.count>0&&prepared.count<=1000&&Number.isSafeInteger(prepared.animals)&&prepared.animals>0&&prepared.animals<=1000)state.dairyPrepared={crop:prepared.crop,count:prepared.count,grade:prepared.grade,animals:prepared.animals};
 for(const [id,spec] of Object.entries(LIVESTOCK)){
  const level=state[spec.level],saved=raw.livestock?.[id];
  if(!level){state[spec.due]=0;continue;}
  state.livestock[id]=saved?{
   animals:integer(saved.animals,1,animalLimit(state,id),spec.starter),
   stored:integer(saved.stored,0,livestockTier(state,id,level).capacity,0),equipment:saved.equipment===true||saved.automatic===true
  }:{...emptyPen(),animals:spec.legacy[level]};
  if(!saved&&!state[spec.due])state[spec.due]=state.clock+spec.tiers[level].intervalMs;
 }
 state.creameryDiscoveries=[...new Set((Array.isArray(raw.creameryDiscoveries)?raw.creameryDiscoveries:[]).filter(id=>dairyCatalog.ids.includes(id)))];
 state.creameryRound=creameryDrop.normalize(raw.creameryRound);
 state.nextJobId=integer(raw.nextJobId,1,limit,1);
 state.nextProcessId=integer(raw.nextProcessId,1,limit,1);
 const savedSand=raw.sandProgress;
 const progress=state.sandProgress;
 state.grainGallery=Array.from({length:FAIRY_GALLERY.length},(_,i)=>i).filter(i=>Array.isArray(raw.grainGallery)&&raw.grainGallery.includes(i));
 state.grainGallery=state.grainGallery.filter((v,i)=>v===i);
 const puzzle=raw.grainPuzzle;
 if(puzzle&&["flour","cornmeal"].includes(puzzle.product)&&Number.isSafeInteger(puzzle.count)&&puzzle.count>0&&puzzle.count<=7&&Number.isSafeInteger(puzzle.seed)&&puzzle.seed>0){
  state.grainPuzzle=restoreGrainPuzzle(puzzle);
 }
 progress.completed=integer(savedSand?.completed,0,1e9,0);
 progress.destination=savedSand?.destination==="pantry"?"pantry":"split";
 if(savedSand?.immersive===true)progress.immersive=true;
 const receipt=savedSand?.receipt;
 if(receipt&&sand?.artwork(receipt.art)&&Number.isInteger(receipt.pantry)&&Number.isInteger(receipt.market)&&
    Math.min(receipt.pantry,receipt.market)>=0&&receipt.pantry+receipt.market>0&&receipt.pantry+receipt.market<=1000){
  progress.receipt={bonus:integer(receipt.bonus,0,1000,0),art:receipt.art,pantry:receipt.pantry,market:receipt.market,
   grade:production.GRADES.includes(receipt.grade)?receipt.grade:"standard"};
  if(Object.hasOwn(rules.artisan.DESIGNATIONS,receipt.designation)){
   progress.receipt.designation=receipt.designation;
   progress.receipt.xp=rules.artisan.PROFESSIONS.sugarworks.xp;
  }
 }
 state.nextOrderId=integer(raw.nextOrderId,1,limit,1);
 state.nextOrderAt=integer(raw.nextOrderAt,0,limit,state.clock);
 state.sold=integer(raw.sold,0,limit,0);
 state.missed=integer(raw.missed,0,limit,0);
 const licensed=RECIPE_IDS.filter(id=>raw.licenses?.[id]===true&&RECIPES[id].level<=state.level);
 state.licenses=Object.fromEntries(licensed.map(id=>[id,true]));
  const savedDiscoveryMenu=raw.dailyMenu;
  if(savedDiscoveryMenu?.discoveryRevision===1&&
     Number.isSafeInteger(savedDiscoveryMenu.day)&&
     typeof savedDiscoveryMenu.theme==="string"&&
     Array.isArray(savedDiscoveryMenu.recipes)){
   const savedRecipes=[...new Set(savedDiscoveryMenu.recipes)]
    .filter(id=>RECIPE_IDS.includes(id))
    .slice(0,DAILY_MENU_LIMIT);
   if(savedRecipes.filter(id=>!state.licenses[id]).length<=1){
    state.dailyMenu={
     day:savedDiscoveryMenu.day,
     theme:savedDiscoveryMenu.theme,
     recipes:savedRecipes,
     discoveryRevision:1
    };
   }
  }
 state.products=inventory(raw.products,licensed,Math.min(1e9,Math.max(PRODUCT_LIMIT,Math.ceil(PRODUCT_LIMIT*PANTRY_TIERS[state.pantryLevel].capacity/360))));
 state.trade=trade.restore(raw.trade,state);
 if(licensed.includes(raw.prep?.recipe)&&Array.isArray(raw.prep.added)&&(raw.recipeRevision>=2||!["cornCustard","pineappleTart"].includes(raw.prep.recipe))){
  const recipe=raw.prep.recipe,inputs=recipeInputs(recipe);
  const added=[...new Set(raw.prep.added.filter(index=>Number.isInteger(index)&&inputs[index]))];
  if(added.length){
   const mixed=raw.prep.mixed===true&&added.length===inputs.length;
   const stirs=mixed?LEGACY_MIX_TAPS:added.length===inputs.length?integer(raw.prep.stirs,0,LEGACY_MIX_TAPS-1,0):0;
   state.prep={recipe,added,mixed,stirs};
   for(const index of added){
    const rawLot=raw.prep.lots?.[index];
    if(!rawLot)continue;
    const gradeLot=production.allocate(Object.fromEntries(production.GRADES.map(grade=>[grade,integer(rawLot[grade],0,inputs[index].qty,0)])),inputs[index].qty);
    if(production.sum(gradeLot)!==inputs[index].qty)continue;
    (state.prep.lots??={})[index]=gradeLot;
    const rawPieces=raw.prep.materials?.[index];
    if(Array.isArray(rawPieces)&&rawPieces.length<=inputs[index].qty){
     const pieces=[];let valid=true;
     for(const p of rawPieces){
      if(!p||!ingredientVariants(inputs[index]).includes(p.id)||!["pantry","market","reserve"].includes(p.from)){valid=false;break;}
      const lot=Object.fromEntries(production.GRADES.map(g=>[g,integer(p.lot?.[g],0,inputs[index].qty,0)]).filter(([,n])=>n));
      const n=production.sum(lot);if(!n){valid=false;break;}
      const piece={id:p.id,from:p.from,lot};
      if(p.designation){if(!Object.hasOwn(rules.artisan.DESIGNATIONS,p.designation)||lot[p.grade]!==n){valid=false;break;}piece.designation=p.designation;piece.grade=p.grade;const bonus=integer(p.bonus,1,1e7,0);if(bonus)piece.bonus=bonus;}
      else if(p.from!==inputs[index].from){valid=false;break;}
      if(!piece.designation&&/^bakery-\d+$/.test(p.reserved?.key||"")){
       const held=Object.fromEntries(Object.entries(lot).map(([g,n])=>[g,integer(p.reserved.lot?.[g],1,n,0)]).filter(([,n])=>n));
       if(Object.keys(held).length)piece.reserved={key:p.reserved.key,lot:held};
      }
      pieces.push(piece);
     }
     const totals={};for(const p of pieces)production.merge(totals,p.lot);
     if(valid&&production.sum(totals)===inputs[index].qty&&production.GRADES.every(g=>(totals[g]||0)===(gradeLot[g]||0))){(state.prep.materials??={})[index]=pieces;continue;}
    }
    const handmade=raw.prep.handcrafted?.[index];
    if(handmade&&["pantry","market","reserve"].includes(handmade.location)&&Object.hasOwn(rules.artisan.DESIGNATIONS,handmade.designation)&&gradeLot[handmade.grade]===inputs[index].qty){
     (state.prep.handcrafted??={})[index]={location:handmade.location,designation:handmade.designation,grade:handmade.grade};
    }
    const reserved=raw.prep.reserved?.[index];
    if(/^bakery-\d+$/.test(reserved?.key||"")){
     const held=Object.fromEntries(Object.entries(gradeLot).map(([grade,n])=>[grade,integer(reserved.lot?.[grade],1,n,0)]).filter(([,n])=>n));
     if(Object.keys(held).length)(state.prep.reserved??={})[index]={key:reserved.key,lot:held};
    }
   }
  }
 }
 if(state.level&&Array.isArray(raw.jobs)){
  const seen=new Set(),usedSlots=new Set();
  for(const job of raw.jobs.slice(0,BAKERY_TIERS[state.level].slots)){
   const id=integer(job?.id,1,limit-1,0),dueAt=integer(job?.dueAt,1,limit,0);
   if(!id||seen.has(id)||!dueAt||!licensed.includes(job.recipe))continue;
   const restored={...batchOperator(job.operator),id,recipe:job.recipe,dueAt,startedAt:integer(job.startedAt,0,dueAt-1,Math.max(0,dueAt-RECIPES[job.recipe].bakeMs))};
   let slot=integer(job.slot,0,BAKERY_TIERS[state.level].slots-1,-1);
   if(slot<0||usedSlots.has(slot))slot=Array.from({length:BAKERY_TIERS[state.level].slots},(_,i)=>i).find(i=>!usedSlots.has(i));
   restored.slot=slot;usedSlots.add(slot);
   if(production.GRADES.slice(1).includes(job.grade))restored.grade=job.grade;
   if(job.manual===true)restored.manual=true;
   if(job.handcrafted===true)restored.handcrafted=true;
   if(restored.handcrafted&&integer(job.ingredientBonus,1,1e7,0))restored.ingredientBonus=job.ingredientBonus;
   if(job.ready===true&&(restored.manual||restored.operator)&&dueAt<=state.clock)restored.ready=true;
   if(integer(job.hot,1,90000,0))restored.hot=job.hot;
   if(integer(job.ovenLevel,1,state.level,0))restored.ovenLevel=job.ovenLevel;
   if(job.tended===true)restored.tended=true;
   state.jobs.push(restored);
   state.nextJobId=Math.max(state.nextJobId,id+1);
   seen.add(id);
  }
 }
 if(state.level&&Array.isArray(raw.orders)){
  const seen=new Set();
  for(const order of raw.orders.slice(0,BAKERY_TIERS[state.level].orderLimit)){
   const id=integer(order?.id,1,limit-1,0),customer=integer(order?.customer,0,CUSTOMERS.length-1,-1);
   const createdAt=integer(order?.createdAt,0,state.clock,0),dueAt=integer(order?.dueAt,createdAt+1,limit,0);
   const items=inventory(order?.items,licensed,12);
   if(!id||seen.has(id)||customer<0||!dueAt||!Object.keys(items).length)continue;
   state.orders.push({...orderFor(id,customer,items,createdAt,dueAt),fresh:order.fresh===true});
   state.nextOrderId=Math.max(state.nextOrderId,id+1);
   seen.add(id);
  }
 }
 const processIds=new Set();
 for(const [id,spec] of Object.entries(FACILITIES)){
  const rawFactory=raw.factories?.[id],factory=state.factories[id];
  factory.tier=integer(rawFactory?.tier,0,spec.tiers.length-1,0);
  if(!factory.tier||!Array.isArray(rawFactory.jobs))continue;
  if(id==="mill"&&factory.tier){factory.grainLines=grainLines(rawFactory);if(factory.grainLines>1)factory.parallel=true;}
  else if(factory.tier===3&&rawFactory.parallel===true&&id==="creamery")factory.parallel=true;
  for(const job of rawFactory.jobs.slice(0,id==="mill"?Math.max(spec.tiers[factory.tier].queue*grainLines(factory),12):spec.tiers[factory.tier].queue+(rawFactory.parallel===true?2:0))){
   if(!Object.hasOwn(PROCESSING,job?.product)||!spec.products.includes(job.product))continue;
   const jobId=integer(job.id,1,limit-1,0),startedAt=integer(job.startedAt,0,limit-1,-1);
   const dueAt=integer(job.dueAt,startedAt+1,limit,0);
   const earnedBatches=id==="creamery"&&job.manual===true&&job.handcrafted===true?integer(job.creameryBatches,1,8,0):0;
   const automatedBonus=batchOperator(job.operator).operator?factoryAutomation(id,job.product).bonus:0;
   const count=integer(job.count,1,(PROCESSING[job.product].quantity+spec.tiers[factory.tier].bonus)*(earnedBatches?2*earnedBatches:1)+automatedBonus,0);
   if(!jobId||!dueAt||startedAt<0||!count||processIds.has(jobId))continue;
   const restored={...batchOperator(job.operator),id:jobId,product:job.product,count,startedAt,dueAt,destination:["split","market"].includes(job.destination)?job.destination:"pantry"};
   if(production.GRADES.slice(1).includes(job.grade))restored.grade=job.grade;
   if(job.manual===true)restored.manual=true;
   if(job.handcrafted===true&&!restored.operator)restored.handcrafted=true;
   if(earnedBatches)restored.creameryBatches=earnedBatches;
   if(factory.parallel&&job.sideLine===true)restored.sideLine=true;
   if(id==="mill")restored.grainLine=integer(job.grainLine,0,3,job.sideLine?1:0);
   if(job.ready===true&&dueAt<=state.clock)restored.ready=true;
   if(id==="sugarworks"&&typeof job.heat==="boolean"){restored.heat=job.heat;if(job.waitingHeat)restored.waitingHeat=true;}
   if(id==="sugarworks"&&sand&&job.sand&&typeof job.sand==="object"){
    const old=legacySand?.normalize(job.sand);
    // A completed old puzzle is already a paid finished batch. Leave its job and grade intact.
    if(!old||!legacySand.state(old).won){
     const validRun=sand.normalize(job.sand);
      if(validRun||!restored.ready){
       restored.sand=validRun||sand.create(old?.retries,sand.upcoming(progress.completed).id);
       const puzzle=sand.engine(restored.sand);
       restored.sandPaid=puzzle.containers.map(bin=>bin.id).filter(i=>Array.isArray(job.sandPaid)&&job.sandPaid.includes(i));
       restored.sandBonus=sandYield(puzzle,restored.count,restored.sandPaid).bonus;
       restored.manual=true;restored.heat=true;delete restored.waitingHeat;
       if(sand.engine(restored.sand)?.status!=="won")delete restored.ready;
      }
    }
   }
   factory.jobs.push(restored);
   state.nextProcessId=Math.max(state.nextProcessId,jobId+1);
   processIds.add(jobId);
  }
  factory.jobs.sort((a,b)=>id==="mill"?a.dueAt-b.dueAt||a.id-b.id:a.startedAt-b.startedAt||a.id-b.id);
 }
 restoreStaff(state,raw,id=>state.level||((id==="dairy"||id==="dairyHand")&&state.dairyLevel)||((id==="coop"||id==="coopHand")&&state.coopLevel)||externalStaff(id)||id==="processor"&&hasWorkshop||state.factories[STAFF[id].facility]?.tier>0);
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
function canExpandLivestock(farm,tier){return !!tier&&enoughCoins(farm,tier.price);}
function canUpgradeDairy(farm){return canExpandLivestock(farm,nextDairyUpgrade(farm));}
function canUpgradeCoop(farm){return canExpandLivestock(farm,nextCoopUpgrade(farm));}
function upgradeLivestock(farm,id,action){
 const {level:levelKey,due:clockKey,tiers,starter}=LIVESTOCK[id],state=farm.bakery;
 const tier=tiers[state[levelKey]+1];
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
 return production.outputRooms(farm,id).queuedStorage;
}
function pantryRoom(farm,id){return production.outputRooms(farm,id).storage;}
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
 return hasAmounts(farm.market?.stock,formula.crops)&&hasAmounts(farm.bakery.pantry,formula.ingredients)&&hasAmounts(farm.production.reserve,formula.reserve||{});
}
function consumeInputs(farm,formula){
 const lot={};
 for(const [location,ingredients] of [["market",formula.crops],["pantry",formula.ingredients],["reserve",formula.reserve||{}]])
  for(const [id,count] of Object.entries(ingredients))production.merge(lot,production.take(farm,location,id,count));
 takeAmounts(farm.market?.stock,formula.crops);
 takeAmounts(farm.bakery.pantry,formula.ingredients);
 takeAmounts(farm.production.reserve,formula.reserve||{});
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
function processInputs(farm,id,batches=1){
 const base=PROCESSING[id],scale=items=>Object.fromEntries(Object.entries(items).map(([key,n])=>[key,n*batches]));
 const formula=batches===1?base:{...base,price:base.price*batches,crops:scale(base.crops),ingredients:scale(base.ingredients)};
 const crops={...formula.crops},ingredients={...formula.ingredients},reserve={};
 if(formula.facility==="creamery"){
  // Ordinary stock first. Handcrafted stock is only consumed when explicitly enabled.
  let left=ingredients.milk||0;delete ingredients.milk;
  const locations=[["pantry",ingredients],["market",crops],["reserve",reserve]];
  for(const [from,items] of locations){const n=Math.min(left,production.stock(farm,from).milk||0);if(n)items.milk=n;left-=n;}
  for(const [from,items] of locations){const n=Math.min(left,rules.artisan.total(farm,from,"milk"));if(n)items.milk=(items.milk||0)+n;left-=n;}
  if(left)ingredients.milk=(ingredients.milk||0)+left;
  for(const [key,n] of Object.entries(formula.crops)){const available=farm.market.stock[key]||0;const move=Math.min(Math.max(0,n-available),farm.production.reserve[key]||0);if(move){reserve[key]=move;crops[key]-=move;if(!crops[key])delete crops[key];}}
  return {...formula,crops,ingredients,reserve};
 }
 if(Object.hasOwn(confectionery.PRODUCTS,id)&&!Object.keys(crops).length)return {...formula,crops,ingredients,reserve};
 const input=Object.keys(crops)[0]||(id==="flour"?"wheat":"milk");
 const needed=crops[input]||ingredients[input],available=farm.market?.stock[input]||0;
 if(input==="milk"){
  const fromMarket=Math.min(Math.max(0,needed-(farm.bakery.pantry.milk||0)),available);
  if(fromMarket){crops.milk=fromMarket;ingredients.milk-=fromMarket;}
 }else{
  const fromMarket=Math.min(needed,available);
  const fromReserve=Math.min(needed-fromMarket,farm.production.reserve[input]||0);
  if(fromReserve)reserve[input]=fromReserve;
  if(id==="flour"){
   crops[input]=fromMarket;
   ingredients[input]=needed-fromMarket-fromReserve;
  }else crops[input]=needed-fromReserve;
 }
 if(!crops[input])delete crops[input];
 if(!ingredients[input])delete ingredients[input];
 return {...formula,crops,ingredients,reserve};
}
const PARALLEL_LINES={mill:{staff:"millAssistant",price:52000},creamery:{staff:"creamAssistant",price:68000}};
function lineQuote(farm,id){
 const plan=PARALLEL_LINES[id],building=farm.bakery.factories[id];
 if(id==="mill"&&building){const lines=grainLines(building);return lines<4?{staff:GRAIN_ROLES[lines||1],price:[0,52000,65000,80000][lines||1],blockers:[building.tier<3?"Max out this workshop first":"",farm.farmhouse<5?"Requires Estate offices":""].filter(Boolean)}:null;}
 if(!plan||!building||building.parallel)return null;
 return {...plan,blockers:[building.tier<3?"Max out this workshop first":"",farm.farmhouse<5?"Requires Estate offices":""].filter(Boolean)};
}
function expandLine(farm,id){
 const quote=lineQuote(farm,id);
 if(!quote)return fail("This workshop has no additional line available.");
 const funds=rules.affordability(farm,quote.price,quote.blockers);
 if(!funds.ok)return fail([...funds.blockers,...(funds.shortfall?[funds.shortfall+" gold short"]:[])].join(" · "));
 rules.recordCoins(farm,-quote.price,"expenses",{category:"capital",label:FACILITIES[id].name+" · additional line"});
 if(id==="mill")farm.bakery.factories[id].grainLines=grainLines(farm.bakery.factories[id])+1;
 farm.bakery.factories[id].parallel=true;
 return okLine(id);
}
function okLine(id){return {ok:true,message:FACILITIES[id].name+" has an additional line. Hire its operator under People."};}
function extraLineOpen(farm,id){
 if(id==="marketAssistant")return farm.market.secondCounter===true;
 const facility=STAFF[id]?.facility;
 if(facility==="mill")return GRAIN_ROLES.indexOf(id)<grainLines(farm.bakery.factories.mill);
 return !!(PARALLEL_LINES[facility]?.staff===id&&farm.bakery.factories[facility].parallel);
}
function factoryInfo(farm,id){
 const spec=FACILITIES[id],building=farm.bakery.factories[id],level=building.tier;
 const tier=spec.tiers[level];
 return {spec,building,level,tier:id==="mill"&&tier?{...tier,queue:tier.queue*grainLines(building)}:building.parallel?{...tier,queue:tier.queue+2}:tier};
}
function canUpgradeFactory(farm,id){
 if(!Object.hasOwn(FACILITIES,id))return false;
 const {spec,level}=factoryInfo(farm,id),next=spec.tiers[level+1];
 return !!next&&farm.unlocked>=next.beds&&enoughCoins(farm,next.price);
}
function upgradeFactory(farm,id){
 if(!canUpgradeFactory(farm,id))return fail("Meet the factory's bed and gold requirements.");
 const {spec,building,level}=factoryInfo(farm,id),next=spec.tiers[level+1];
 rules.recordCoins(farm,-next.price,"expenses",{category:"capital",label:next.name});building.tier++;
 return {ok:true,action:"upgradeFactory",facility:id,tier:building.tier,spent:next.price,message:`${next.name} is ready.`};
}
function operatorIds(){return Object.keys(STAFF).filter(id=>id==="processor"||Object.hasOwn(FACILITIES,STAFF[id].facility));}
function assignedProducts(worker){
 return worker.skills??(worker.assignment==="cream+butter"?["cream","butter"]:worker.assignment?[worker.assignment]:[]);
}
function workingEmployee(farm,id){
 return rules.operations.extraStaff(farm,"bakery:"+id)||farm.bakery.staff[id];
}
function staffName(farm,id){
 const key="bakery:"+id,ops=rules.operations,cover=ops.extraStaff(farm,key),borrower=ops.coverIdentity(farm,key);
 if(borrower)return ops.person(farm,borrower).name||STAFF[borrower.slice(7)]?.name||"Internal cover";
 if(cover&&cover===ops.person(farm,key).agency)return "Agency "+STAFF[id].role.toLowerCase();
 return cover?(cover.name||`${STAFF[id].role} · ${rules.operations.clock(farm).name} cover`):rules.operations.person(farm,key).name||STAFF[id].name;
}
function qualifications(farm,id){return assignedProducts(farm.bakery.staff[id]);}
function trainingSuites(farm){
 const creamery=Object.entries(dairyCatalog.collections).map(([id,collection])=>({
  id:"creamery:"+id,name:collection.name,facility:"creamery",
  products:collection.products.map(product=>product.id).filter(product=>dairyCatalog.unlocked(farm,product))
 }));
 const bakeryMenu={id:"bakery:licensed",name:"Licensed bakery menu",facility:"bakery",
  products:Object.keys(RECIPES).filter(id=>farm.bakery.licenses[id])};
 const workshop=[
  {id:"mill:essentials",name:"Grain mill essentials",facility:"mill",products:["flour","cornmeal"]},
  {id:"confectionery:collection",name:"Confectionery collection",facility:"chocolateFactory",products:confectionery.PRODUCT_IDS}
 ];
 return [...creamery,bakeryMenu,...workshop].filter(suite=>suite.products.length>1);
}
function productTrainingTerms(id,level=0){
 const recipe=RECIPES[id],formula=PROCESSING[id];
 if(!recipe&&!formula)return null;
 const base=recipe?recipe.licensePrice:1200+formula.price*20;
 return {duration:Math.round(rules.WORKER_DAY_MS*(recipe ? .25 : .10)*(1+level*.25)),
  price:Math.max(500,Math.ceil(base*.8*(1+level*.65)))};
}
function skillQuote(farm,id,product,shift){
 const key="bakery:"+id,staff=shift===undefined?farm.bakery.staff[id]:farm.operations.workforce.extra[key]?.[shift],processor=operatorIds().includes(id);
 const recipe=RECIPES[product],formula=PROCESSING[product];
 if(!staff?.hired||!(id==="baker"?recipe:processor&&formula&&validAssignment(id,product)))return null;
 const settings=shift===undefined?rules.operations.person(farm,key):staff;
 const level=settings.levels?.[product]??Number(assignedProducts(staff).includes(product));
 const terms=productTrainingTerms(product,level),study=recipe?terms.duration:0;
 const duration=study?rules.operations.bakeryTrainingTime(farm,key,study,shift):terms.duration;
 return {level,duration,price:terms.price,study,
  speed:productSpeed(level),nextSpeed:productSpeed(Math.min(3,level+1)),
  blockers:[level>=3?"Fully trained":"",...rules.operations.trainingBlockers(farm,key,duration,shift),
   id==="baker"&&!farm.bakery.licenses[product]?"License this recipe first":"",
   processor&&!farm.bakery.factories[formula.facility].tier?"Build the relevant workshop":""] .filter(Boolean)};
}
function trainSkill(farm,id,product,shift){
 const quote=skillQuote(farm,id,product,shift);
 if(!quote)return fail("This employee cannot train for that product.");
 const blocked=rules.operations.costFailure(farm,quote.price,quote.blockers);
 if(blocked)return blocked;
 const key="bakery:"+id;
 const record=shift===undefined?(farm.operations.workforce.people[key]??={}):farm.operations.workforce.extra[key][shift];
 record.skill=product;record.skillUntil=Math.floor(farm.dayClock)+quote.duration;
 rules.recordCoins(farm,-quote.price,"expenses",{category:"training",label:staffName(farm,id)+" · "+(RECIPES[product]?.name||INGREDIENTS[product].name)});
 return {ok:true,message:"Training started. Work coverage is needed until it ends."};
}
function availableTrainingProducts(site,farm){
 if(site==="bakery")return Object.keys(RECIPES).filter(id=>farm.bakery.licenses[id]);
 return (FACILITIES[site]?.products||[]).filter(id=>site==="creamery"?dairyCatalog.unlocked(farm,id):
  site!=="chocolateFactory"||confectionery.unlocked(farm,id));
}
function factoryTrainingQuote(farm,site){
 const group=FACILITIES[site],workers=[];
 if(!group||!farm.bakery.factories[site]?.tier)return {workers,price:0,skipped:0};
 let skipped=0;
 const products=group.products.filter(p=>site==="creamery"?dairyCatalog.unlocked(farm,p):site!=="chocolateFactory"||confectionery.unlocked(farm,p));
 for(const id of operatorIds()){
  if(STAFF[id].facility!==site&&id!=="processor")continue;
  const key="bakery:"+id;
  for(const [shift,worker] of [[undefined,farm.bakery.staff[id]],...Object.entries(farm.operations.workforce.extra[key]||{}).map(([i,w])=>[Number(i),w])]){
   if(!worker?.hired||worker.until||id==="processor"&&!assignedProducts(worker).some(p=>PROCESSING[p]?.facility===site))continue;
   const record=shift===undefined?rules.operations.person(farm,key):worker;
   const skills=assignedProducts(worker);
   const lessons=products.map(product=>({product,level:record.levels?.[product]??Number(skills.includes(product))})).filter(item=>item.level<3);
   if(!lessons.length)continue;
   const level=Math.min(...lessons.map(item=>item.level));
   const next=lessons.filter(item=>item.level===level);
   let price=0,duration=0;
   for(const item of next){const terms=productTrainingTerms(item.product,level);price+=terms.price;duration+=terms.duration;}
   if(rules.operations.trainingBlockers(farm,key,duration,shift).length){skipped++;continue;}
   workers.push({key,shift,level,products:next.map(item=>item.product),duration,price});
  }
 }
 return {workers,skipped,price:workers.reduce((sum,w)=>sum+w.price,0)};
}
function trainFactoryTeam(farm,site){
 const plan=factoryTrainingQuote(farm,site);
 if(!plan.workers.length)return fail(plan.skipped?"Workers are unavailable for this training period.":"No eligible product training remains.");
 const blocked=rules.operations.costFailure(farm,plan.price,[]);
 if(blocked)return blocked;
 for(const w of plan.workers){
  const record=w.shift===undefined?(farm.operations.workforce.people[w.key]??={}):farm.operations.workforce.extra[w.key][w.shift];
  record.skill=w.products[0];record.trainingProducts=w.products;record.trainingLevel=w.level+1;record.skillUntil=Math.floor(farm.dayClock)+w.duration;
 }
 rules.recordCoins(farm,-plan.price,"expenses",{category:"training",label:FACILITIES[site].name+" · team product training"});
 return {ok:true,message:plan.workers.length+" enrolled in product training."+(plan.skipped?" "+plan.skipped+" unavailable.":"")};
}
function finishSkills(farm,now){
 let changed=false;
 for(const id of Object.keys(STAFF)){
  const key="bakery:"+id,worker=farm.bakery.staff[id];
  const training=[[worker,rules.operations.person(farm,key)],...Object.values(farm.operations.workforce.extra[key]||{}).map(cover=>[cover,cover])];
  for(const [person,stats] of training)if(!stats.crossProduct&&stats.skillUntil&&stats.skillUntil<=now&&person.hired&&(Object.hasOwn(RECIPES,stats.skill)||Object.hasOwn(PROCESSING,stats.skill))){
   const levels=stats.levels??={};
   const original=assignedProducts(person),products=stats.trainingProducts||[stats.skill];
   for(const product of products){
    const level=levels[product]??Number(original.includes(product));
    levels[product]=Math.min(3,Math.max(level,stats.trainingLevel||level+1));
   }
   person.skills=[...new Set([...original,...products])];
   delete stats.trainingProducts;delete stats.trainingLevel;
   delete stats.skill;delete stats.skillUntil;changed=true;
  }
 }
 return changed;
}
function operator(farm,facility,product=farm.bakery.factories[facility]?.jobs[0]?.product,delegated=false){
 if(!rules.operations.opening(farm,facility).open)return "";
 const state=farm.bakery.staff;
 const dedicated=operatorIds().sort((a,b)=>Number(!!STAFF[a].expansion)-Number(!!STAFF[b].expansion)).find(id=>STAFF[id].facility===facility&&staffStatus(farm,id)==="working"&&
  assignedProducts(workingEmployee(farm,id)).some(assigned=>!product||assigned===product));
 if(dedicated)return dedicated;
 if(staffStatus(farm,"processor")!=="working")return "";
 const backup=operatorIds().some(id=>STAFF[id].facility===facility&&state[id].hired&&
  assignedProducts(state[id]).some(id=>!product||id===product));
 return delegated||backup||assignedProducts(workingEmployee(farm,"processor")).some(skill=>PROCESSING[skill]?.facility===facility)?"processor":"";
}
// Count outstanding Bakery orders once, net of finished and already baking products.
function bakeryIngredientDemand(farm,includes){
 const state=farm.bakery,orders={},pending={},ingredients={};
 for(const order of state.orders){
  if(order.dueAt<=state.clock)continue;
  for(const [recipe,count] of Object.entries(order.items)){
   if(Object.hasOwn(RECIPES,recipe))orders[recipe]=(orders[recipe]||0)+count;
   else if(includes(recipe))ingredients[recipe]=(ingredients[recipe]||0)+count;
  }
 }
 for(const job of state.jobs)if(orders[job.recipe])pending[job.recipe]=(pending[job.recipe]||0)+RECIPES[job.recipe].yield;
 for(const [recipe,count] of Object.entries(orders)){
  const spec=RECIPES[recipe],ready=(state.products[recipe]||0)+rules.artisan.total(farm,"baked",recipe)+(pending[recipe]||0);
  const batches=Math.ceil(Math.max(0,count-ready)/spec.yield);
  if(batches)for(const [ingredient,qty] of Object.entries(spec.ingredients))if(includes(ingredient))ingredients[ingredient]=(ingredients[ingredient]||0)+qty*batches;
 }
 return ingredients;
}
const creameryIngredientDemand=farm=>bakeryIngredientDemand(farm,id=>Object.hasOwn(dairyCatalog.products,id));
function confectioneryProtectedStock(farm,id,demand=bakeryIngredientDemand(farm,production.isConfectionery)){
 const nextBake=Object.entries(RECIPES).reduce((max,[recipe,spec])=>farm.bakery.licenses[recipe]?
  Math.max(max,spec.ingredients[id]||0):max,0);
 return Math.max(nextBake,demand[id]||0);
}
function confectioneryTargets(farm){
 const featured=new Set(menuRecipes(farm)),targets={};
 for(const [recipe,spec] of Object.entries(RECIPES)){
  if(!farm.bakery.licenses[recipe])continue;
  for(const [id,n] of Object.entries(spec.ingredients))if(production.isConfectionery(id))
   targets[id]=Math.max(targets[id]||0,n*(featured.has(recipe)?6:1));
 }
 return targets;
}
function confectioneryPantryTarget(farm,id,demand=bakeryIngredientDemand(farm,production.isConfectionery),targets=confectioneryTargets(farm)){
 return Math.min(pantryCapacity(farm),(targets[id]||0)+(demand[id]||0));
}
// A small buffer is enough to stop one depleted ingredient monopolizing the queue.
function creameryRecipeReserve(farm,id){
 const featured=new Set(menuRecipes(farm));
 return Object.entries(RECIPES).reduce((max,[recipe,spec])=>
  farm.bakery.licenses[recipe]?
   Math.max(max,(spec.ingredients[id]||0)*(featured.has(recipe)?8:6)):max,0);
}
function creameryPantryTarget(farm,id,demand){
 if(!dairyCatalog.products[id]||!creameryAutomation(id).bonus)return 0;
 const base=3*(PROCESSING[id].quantity+creameryAutomation(id).bonus);
 return Math.min(pantryCapacity(farm),Math.max(base,creameryRecipeReserve(farm,id)+((demand??creameryIngredientDemand(farm))[id]||0)));
}
function creameryDestination(farm,id,quote,demand){
 const room=production.outputRooms(farm,id);
 const stock=production.stockBalance(farm,"pantry",id).total+room.queuedStorage;
 return stock<creameryPantryTarget(farm,id,demand)&&room.storage>=quote.count?"pantry":"split";
}
// Reorder only qualified Creamery candidates, retaining non-Creamery slots and delegated requests.
function prioritizeCreamery(farm,products,need,demand){
 const dairy=products.filter(id=>dairyCatalog.products[id]);
 if(dairy.length<2||!dairy.some(id=>creameryAutomation(id).bonus))return products;
 const priorities=new Map(dairy.map(id=>{
  const rank=dairyCatalog.tile(id).index+1;
  const stock=production.stockBalance(farm,"pantry",id).total+queuedIngredient(farm,id);
  const target=creameryPantryTarget(farm,id,demand)||3*PROCESSING[id].quantity;
  const shortage=Math.max(0,1-stock/target);
  return [id,{demand:Math.max(need(id),Math.max(0,(demand[id]||0)+creameryRecipeReserve(farm,id)-stock)),shortage,rank}];
 }));
 dairy.sort((a,b)=>{
  const x=priorities.get(a),y=priorities.get(b);
  return y.demand-x.demand||y.shortage-x.shortage||(x.shortage>0?y.rank-x.rank:0);
 });
 let next=0;
 return products.map(id=>dairyCatalog.products[id]?dairy[next++]:id);
}
function confectioneryDependencies(farm){
 const dependencies=new Map();
 // Qualified, unlocked downstream recipes should be able to start their next batch.
 const eligible=new Set(operatorIds().filter(role=>staffStatus(farm,role)==="working")
  .flatMap(role=>assignedProducts(workingEmployee(farm,role))));
 for(const id of FACILITIES.chocolateFactory.products){
  if(!eligible.has(id)||!confectionery.unlocked(farm,id))continue;
  for(const [input,qty] of Object.entries(PROCESSING[id].ingredients)){
   if(production.isConfectionery(input))dependencies.set(input,Math.max(dependencies.get(input)||0,qty*2));
  }
 }
 return dependencies;
}
function confectioneryPriorities(farm,products){
 const line=farm.bakery.factories.chocolateFactory;
 const demand=bakeryIngredientDemand(farm,production.isConfectionery);
 const dependencies=confectioneryDependencies(farm);
 // One snapshot per worker decision, including non-leading shelf compartments.
 const priorities=new Map(),targets=confectioneryTargets(farm),display=rules.grocery.groceryDemand(farm);
 const pantry=production.stockTotals(farm,"pantry"),reserve=production.stockTotals(farm,"reserve");
 for(const id of products){
  if(!production.isConfectionery(id))continue;
  const queued=line.jobs.reduce((sum,job)=>sum+(job.product===id?job.count:0),0);
  const stock=(pantry[id]||0)+(reserve[id]||0)+queued;
  const kitchen=confectioneryPantryTarget(farm,id,demand,targets);
  const workshop=dependencies.get(id)||0;
  const required=kitchen+workshop;
  const item=confectionery.PRODUCTS[id];
  const buffer=!item||item.level===2||confectionery.FAMILIES[item.family].crop?3:1;
  const target=Math.max(buffer*(PROCESSING[id].quantity+confectioneryAutomation(id).bonus),required)+(display[id]||0);
  const ordinary=(farm.bakery.pantry[id]||0)+queued;
  const inputShortage=workshop?Math.max(0,1-ordinary/workshop):0;
  priorities.set(id,{shortage:Math.max(inputShortage,1-stock/target,0),needed:Math.max(0,required-stock)});
 }
 return priorities;
}
function prioritizeConfectionery(products,priorities){
 const sweets=products.filter(id=>priorities.has(id)).sort((a,b)=>{
  const x=priorities.get(a),y=priorities.get(b);
  return y.shortage-x.shortage||y.needed-x.needed;
 });
 let index=0;
 return products.map(id=>priorities.has(id)?sweets[index++]:id);
}
function operatorWork(farm,id,activeDepartment){
 const worker=workingEmployee(farm,id),state=farm.bakery;
 const shift=staffStatus(farm,id);
 if(shift!=="working")return {reason:({training:"In training",unqualified:"Required training missing",unpaid:"Shift wage unpaid",closed:"Closed · opens 09:00",offshift:"No employee on this shift",leave:"On approved leave",covering:"Covering another station"})[shift]||"Not hired"};
 const assigned=assignedProducts(worker).filter(skill=>Object.hasOwn(PROCESSING,skill)&&(!STAFF[id].facility||PROCESSING[skill].facility===STAFF[id].facility)),offset=worker.rotation||0;
 const regional=rules.regional?.planning(farm)?rules.regional:null;
 const need=product=>regional?.needed(farm,product)||0;
 const demand=STAFF[id].facility==="creamery"||id==="processor"?creameryIngredientDemand(farm):{};
 const rotated=assigned.slice(offset).concat(assigned.slice(0,offset)).sort((a,b)=>need(b)-need(a));
 const sweets=rotated.some(production.isConfectionery)?confectioneryPriorities(farm,rotated):new Map();
 const products=prioritizeConfectionery(prioritizeCreamery(farm,rotated,need,demand),sweets);
 const requests=Object.values(farm.production.delegated).filter(job=>job&&Object.hasOwn(PROCESSING,job.product)&&operator(farm,PROCESSING[job.product].facility,job.product,true)===id);
 const candidates=[...requests.map(delegated=>({product:delegated.product,delegated})),
  ...products.map(product=>({product})),...(id==="processor"?operatorIds().filter(role=>role!==id&&state.staff[role].hired)
   .flatMap(role=>assignedProducts(state.staff[role]).filter(product=>Object.hasOwn(PROCESSING,product)).map(product=>({product}))):[])];
 let blocked;
 for(const {product,delegated} of candidates){
  const quote=factoryQuote(farm,product,id);
   if(!quote)continue; // Cross-trained employees may have non-factory qualifications.
   const facility=quote.facility;
  const destination=delegated?"pantry":facility==="creamery"?creameryDestination(farm,product,quote,demand):"split";
  const work={product,quote,facility,delegated,destination};
  let block;
  if(facility===activeDepartment)block={reason:"Player operating this line"};
  else if(!rules.operations.opening(farm,facility).open)block={reason:"Workshop closed · opens 09:00"};
  else if(operator(farm,facility,product,Boolean(delegated))!==id&&!STAFF[id].expansion)block={reason:"Dedicated operator covers this product"};
  else if(!delegated&&(regional?!need(product):sweets.get(product)?.shortage===0))block={reason:"Production stock target met"};
  else block=processingBlock(farm,product,destination,true,false,false,quote);
  if(!block)return {...work,reason:"Ready to make "+INGREDIENTS[product].name,ready:true};
  if(!blocked||blocked.delegated&&!delegated)blocked={...work,...block};
  else if(id==="creamOperator"&&!delegated&&blocked.product!==product&&blocked.reason!==block.reason)
   blocked={...blocked,reason:INGREDIENTS[blocked.product].name+": "+blocked.reason+" · "+INGREDIENTS[product].name+": "+block.reason};
 }
 return blocked||{reason:id==="processor"?"Available for delegated requests":"Choose a product"};
}

function processingBlock(farm,product,destination="split",automated=false,handmade=false,grainTable=false,quoteOverride=null){
 destination=production.retailRoute(product,destination);
 if(!dairyCatalog.unlocked(farm,product))return {reason:"Discover this recipe in Creamery Drop first"};
 if(Object.hasOwn(confectionery.PRODUCTS,product)&&!confectionery.unlocked(farm,product))return {reason:"Unlock this recipe at the Confectionery merge table first"};
 const quote=quoteOverride||factoryQuote(farm,product);
 if(!quote)return {reason:"Not a factory product"};
 const {tier,building}=factoryInfo(farm,quote.facility);
 if(!tier)return {reason:"Workshop not built"};
 if(farm.business.suspended[quote.facility])return {reason:"Workshop paused",kind:"paused"};
 if(rules.operations.condition(farm,quote.facility).broken)return {reason:"Equipment broken",requirement:{type:"condition",id:quote.facility,amount:1}};
 if(!grainTable&&building.jobs.length>=tier.queue)return {reason:"Queue full"};
 for(const [from,items] of [["market",quote.crops],["pantry",quote.ingredients],["reserve",quote.reserve||{}]])for(const [id,amount] of Object.entries(items)){
  const supply=handmade?production.stockBalance(farm,from,id).total:(production.stock(farm,from)[id]||0);
  if(supply<amount)return {reason:"Need "+(amount-supply)+" more "+(rules.CROPS[id]?.name||INGREDIENTS[id].name).toLowerCase(),requirement:{type:"resource",id,from,amount}};
 }
 if(automated?farm.coins<quote.price:!enoughCoins(farm,quote.price))return {reason:"Insufficient batch funds",kind:"funds"};
 const room=production.isConfectionery(product)?production.confectioneryRoom(farm,product):production.outputRooms(farm,product);
 if((production.isConfectionery(product)?room.storage+room.reserve:destination==="pantry"?room.storage:room.storage+room.market)<quote.count)
  return {reason:destination==="pantry"?"Pantry needs room for this request":"Pantry and market lack room for a batch",kind:"storage"};
 return null;
}
function productSpeed(level){return 1-Math.max(0,level-1)*.08;}
function speedForSkill(farm,key,product){return productSpeed(rules.operations.proficiency(farm,key,product));}
function factoryQuote(farm,product,worker,{tier:previewTier,pantryLevel=farm.bakery.pantryLevel,creameryBatches=0}={}){
 if(!Object.hasOwn(PROCESSING,product))return null;
 const batches=PROCESSING[product].facility==="creamery"&&Number.isInteger(creameryBatches)&&creameryBatches>=1&&creameryBatches<=8?creameryBatches:0;
 const formula=processInputs(farm,product,batches||1),tier=previewTier??factoryInfo(farm,formula.facility).tier,staff=worker??operator(farm,formula.facility,product);
 // Only explicit employee production gets the bonus. Manual previews and Drop claims stay unchanged.
 const automation=worker&&!batches?factoryAutomation(formula.facility,product):{bonus:0,rate:1};
 return {...formula,count:(formula.quantity+(tier?.bonus||0))*(batches?2*batches:1)+automation.bonus,durationMs:Math.round(formula.durationMs*(tier?.rate||1)*(formula.facility==="creamery"?PANTRY_TIERS[pantryLevel].chilled:1)*rules.operations.efficiency(farm,formula.facility)*
  (tier?.bonus===3&&!staff?1.2:1)*(staff?rules.operations.trainedRate(farm,"bakery:"+staff)*speedForSkill(farm,"bakery:"+staff,product):1)*automation.rate)};
}
function canStartProcess(farm,product,destination="split"){
 return Object.hasOwn(PROCESSING,product)&&!processingBlock(farm,product,destination);
}
function startProcess(farm,product,now=Date.now(),manual=false,worker,destination="split",handmade=false,grainTable=false,creameryTable=false,creameryBatches=1){
 destination=production.retailRoute(product,destination);
 const isCreamery=creameryTable&&manual&&!worker&&PROCESSING[product]?.facility==="creamery";
 if(isCreamery&&(!Number.isInteger(creameryBatches)||creameryBatches<1||creameryBatches>creameryDrop.batchCapacity(farm.bakery.creameryRound)))return fail("Earn these batches in Creamery Drop first.");
 const quote=factoryQuote(farm,product,manual?"":worker,{creameryBatches:isCreamery?creameryBatches:0});
 if(!quote)return fail("Choose an ingredient to make.");
 const block=processingBlock(farm,product,destination,Boolean(worker),handmade&&manual&&!worker,(grainTable&&quote.facility==="mill"||creameryTable&&quote.facility==="creamery")&&manual&&!worker,quote);
 if(block)return fail(block.reason);
 const {building}=factoryInfo(farm,quote.facility);
 const inputs={};
 if(handmade&&manual&&!worker){
  for(const [from,items] of [["market",quote.crops],["pantry",quote.ingredients],["reserve",quote.reserve]])for(const [id,count] of Object.entries(items)){
   const available=production.stock(farm,from)[id]||0,needed=Math.max(0,count-available);
   for(const lot of rules.artisan.orderStock(farm,id,needed,"standard",from)){
    rules.artisan.take(farm,from,lot.code,lot.count);
    production.merge(inputs,{[lot.grade]:lot.count});
    items[id]-=lot.count;
   }
   if(!items[id])delete items[id];
  }
 }
 production.merge(inputs,consumeInputs(farm,quote));
 rules.recordCoins(farm,-quote.price,"expenses",{category:"supplies",label:"Workshop batch · "+INGREDIENTS[product].name,product});
 const grade=production.factoryGrade(farm,quote.facility,inputs,worker??(manual?"":operator(farm,quote.facility,product)),product);
 const sideLine=Boolean(worker&&STAFF[worker]?.expansion);
 const grainLine=quote.facility==="mill"?Math.max(0,GRAIN_ROLES.indexOf(worker)):0;
 const sameLine=quote.facility==="mill"?building.jobs.filter(job=>(job.grainLine??Number(!!job.sideLine))===grainLine):building.parallel?building.jobs.filter(job=>!!job.sideLine===sideLine):building.jobs;
 const startedAt=Math.max(farm.bakery.clock,...sameLine.map(job=>job.dueAt));
 const job={id:farm.bakery.nextProcessId++,product,count:quote.count,destination,startedAt,dueAt:startedAt+quote.durationMs};
 if(sideLine)job.sideLine=true;
 if(quote.facility==="mill")job.grainLine=grainLine;
 if(grade!=="standard")job.grade=grade;
 if(manual)job.manual=true;
 if(isCreamery)job.creameryBatches=creameryBatches;
 if(worker)job.operator={name:staffName(farm,worker),inputs:[["market",quote.crops],["pantry",quote.ingredients],["reserve",quote.reserve]]
  .flatMap(([from,items])=>Object.keys(items||{}).map(id=>from+":"+id))};
 building.jobs.push(job);rules.regional?.queued(farm,product,job.count);
 rules.economy?.produce(farm,quote.facility,quote.count);
 if(building.parallel||quote.facility==="mill")building.jobs.sort((a,b)=>a.dueAt-b.dueAt||a.id-b.id);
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

 if(!batches)return {ok:true,batches:0,seconds:Math.max(0,Math.ceil(((building.jobs.at(-1)?.dueAt||farm.bakery.clock)-farm.bakery.clock)/1000)),price:0,message:"Existing batches cover the request."};
 const copy=structuredClone(farm),simulation=copy.bakery.factories[quote.facility].jobs;
 for(let i=0;i<batches;i++){
  if(simulation.length>=tier.queue){
   const finished=simulation.shift();
   production.distribute(copy,finished.product,finished.count,qty=>({standard:qty}),"pantry",finished.destination,false);
  }
  const result=startProcess(copy,product,undefined,false,operatorId,"pantry");
  if(!result.ok)return result;
 }
 if(commit){
  const result=startProcess(farm,product,undefined,false,operatorId,"pantry");
  if(!result.ok)return result;
  if(batches>1)farm.production.delegated[quote.facility]={product,amount,remaining:batches-1};
 }
 return {ok:true,batches,seconds:Math.ceil((Math.max(0,(building.jobs.at(-1)?.dueAt||farm.bakery.clock)-farm.bakery.clock)+quote.durationMs*(commit?batches-1:batches))/1000),
  price:batches*quote.price,message:"Operator batches scheduled."};
}
function creameryStartRound(farm,collection,mode="endless",seed=Date.now()){
 const site=farm.bakery.factories.creamery;
 if(!site.tier)return fail("Build the Creamery first.");
 if(farm.bakery.creameryRound)return fail("Resume or discard the current round first.");
 if(farm.business.suspended.creamery||rules.operations.condition(farm,"creamery").broken)return fail("The Creamery needs service.");
 if(!Object.hasOwn(dairyCatalog.collections,collection))return fail("Select a collection.");
 farm.bakery.creameryRound=creameryDrop.create(collection,mode,seed);
 return {ok:true,message:"Creamery Drop started."};
}
// Only fresh physics events credit stock. Saved boards never replay prior merges.
function stepCreamery(farm,seconds,destination="pantry"){
 const bakery=farm.bakery,round=bakery.creameryRound;
 if(!round||!bakery.factories.creamery.tier||farm.business.suspended.creamery||rules.operations.condition(farm,"creamery").broken)return [];
 const products=dairyCatalog.collections[round.collection].products;
 creameryDrop.step(round,seconds);
 const events=round.events.splice(0);
 for(const event of events){
  const id=products[event.tier].id;
  const fresh=!dairyCatalog.unlocked(farm,id);
  if(fresh){bakery.creameryDiscoveries.push(id);round.newRecipes.push(id);}
  event.bonus=fresh?event.tier:0;
  event.units=2+event.bonus;
  event.product=id;
  for(const [product,count] of [[products[0].id,1],[id,1+event.bonus]]){
   const plan=production.distributionQuote(farm,product,count,production.retailRoute(product,destination==="split"?"split":"pantry"));
   if(plan.next)farm.production.splitNext[product]=true;
   else delete farm.production.splitNext[product];
   const held=count-plan.storage-plan.market;
   for(const [location,n] of [["pantry",plan.storage],["market",plan.market],["holding",held]]){
    rules.artisan.put(farm,location,product,"signature","standard",n);
    if(n){const counts=round.rewards[product]??={};counts[location]=(counts[location]||0)+n;}
   }
   round.held+=held;
  }
  round.produced+=event.units;
  const row=farm.artisan.professions.creamery??=rules.artisan.entry(farm,"creamery");
  row.products+=event.units;
 }
 return events;
}
function creameryClaimQuote(farm,product,destination="split",handmade=true,batches=1){
 destination=production.retailRoute(product,destination);
 const round=farm.bakery.creameryRound;
 if(!creameryDrop.choices(round).some(p=>p.id===product))return {ok:false,reason:"Merge to discover this product first."};
 const capacity=creameryDrop.batchCapacity(round);
 if(!Number.isInteger(batches)||batches<1||batches>capacity)return {ok:false,reason:"Earn more batches by merging products."};
 const q=factoryQuote(farm,product,"",{creameryBatches:batches});
 // Validate the same factory conditions and costs without mutating discovery state.
 const {tier}=factoryInfo(farm,"creamery");
 const inputs=[["market",q.crops],["pantry",q.ingredients],["reserve",q.reserve]].flatMap(([from,items])=>Object.entries(items).map(([id,count])=>({from,id,count,available:handmade?production.stockBalance(farm,from,id).total:(production.stock(farm,from)[id]||0)})));
 const lack=inputs.find(i=>i.available<i.count),room=production.outputRooms(farm,product);
 const reason=!tier?"Build the Creamery first.":farm.business.suspended.creamery?"Workshop paused":rules.operations.condition(farm,"creamery").broken?"Equipment broken":lack?"Need "+(lack.count-lack.available)+" more "+(rules.CROPS[lack.id]?.name||INGREDIENTS[lack.id].name)+" in "+lack.from:!enoughCoins(farm,q.price)?"Insufficient batch funds":(destination==="pantry"?room.storage:room.storage+room.market)<q.count?"Not enough output storage":"";
 const plan=production.distributionQuote(farm,product,q.count,destination);
 return {ok:!reason,reason,count:q.count,cost:q.price,inputs,pantry:plan.storage,market:plan.market,unitValue:production.unit(product),batches,capacity,manualMultiplier:2};
}
function creameryClaim(farm,product,destination="split",handmade=true,batches=1){
 const q=creameryClaimQuote(farm,product,destination,handmade,batches);
 if(!q.ok)return fail(q.reason);
 const round=farm.bakery.creameryRound,previous=farm.bakery.creameryDiscoveries.slice();
 const discoveries=creameryDrop.choices(round).map(p=>p.id);
 farm.bakery.creameryDiscoveries=[...new Set([...previous,...discoveries])];
 const started=startProcess(farm,product,undefined,true,undefined,destination,handmade,false,true,batches);
 if(!started.ok){farm.bakery.creameryDiscoveries=previous;return started;}
 // The puzzle is the production work. Use the existing paid, graded factory job and collection path.
 started.job.handcrafted=true;
 started.job.ready=true;started.job.dueAt=farm.bakery.clock;started.job.startedAt=Math.max(0,farm.bakery.clock-1);
 farm.bakery.creameryRound=null;
 rules.operations.use(farm,"creamery",2,farm.bakery.factories.creamery.tier>=3?.75:1);
 const result=collectProcess(farm,"creamery",started.job.id);
 const newly=discoveries.filter(id=>!previous.includes(id)&&!dairyCatalog.unlocked({bakery:{creameryDiscoveries:previous}},id));
 if(!result.ok)return {ok:true,message:"Batch finished and stored in the queue. Collect when space is available.",product,spent:started.spent,discoveries:newly,creameryReceipt:{batches,count:started.job.count,queued:started.job.count,pantry:0,market:0,marketValue:0}};
 const a=result.artisan;
 const receipt={batches,count:result.count,pantry:a?.storage||0,market:a?.market||0,queued:0,grade:a?.grade,designation:a?.designation,marketValue:a?.market?rules.artisan.price({id:product,grade:a.grade,designation:a.designation,count:a.market}):0};
 return {...result,spent:started.spent,discoveries:newly,creameryReceipt:receipt,message:result.message+" · recipe discoveries saved."};
}
function stageFactory(farm,building,product=FACILITIES[building]?.products[0],destination="split",handmade=false){
 if(!FACILITIES[building]?.products.includes(product)||processingBlock(farm,product,destination,false,handmade))return fail("Check input stock, workshop condition and queue space.");
 farm.production.staged[building]=product;
 return {ok:true,message:"Hopper loaded."};
}
function runFactory(farm,building,interactive=false,destination="split",handmade=false){
 if(!farm.production.staged[building])return fail("Load the hopper first.");
 const staged=farm.production.staged[building];
 const result=startProcess(farm,staged===true?FACILITIES[building].products[0]:staged,Date.now(),true,undefined,destination,handmade&&interactive);
 if(result.ok){
  delete farm.production.staged[building];
  if(interactive){
   if(building==="sugarworks")result.job.heat=false;
   else if(building!=="mill")result.job.handcrafted=true;
  }
 }
 return result;
}
function legacyGrainPattern(seed){
 const patterns=[
  (x,y)=>Math.abs(x-2.5)+Math.abs(y-2.5)<2?3:(x+y)%2?1:0,
  (x,y)=>x===y||x+y===5?3:(x===0||x===5||y===0||y===5)?0:2,
  (x,y)=>((x===1||x===4)&&y>0&&y<5)||(y===1||y===4)&&x>0&&x<5?3:(x+y)%3,
  (x,y)=>Math.min(x,y,5-x,5-y)%4
 ];
 return Array.from({length:36},(_,i)=>patterns[seed%patterns.length](i%6,Math.floor(i/6)));
}
// Original pixel art; every jewel on the board or shelf corresponds to exactly one target cell.
const GRAIN_ART=[
 ["00011000","00122100","01222210","12233221","12233221","01222210","00122100","00011000"],
 ["00400400","04444440","44455444","44555544","04455440","00444400","00044000","00000000"],
 ["00044000","00422400","04422440","44233244","44233244","04422440","00422400","00044000"],
 ["00010000","00121000","01122100","11222210","03343300","33454330","03343300","00030000"],
 ["00000000","00500500","05555550","55322355","05322350","00555500","00055000","00000000"],
 ["00011000","00211200","02211220","22233222","02233220","00444400","00455400","00044000"]
];
const GRAIN_GALLERY=[{"name":"Sunflower","palette":["#17653a","#fc9b01","#a54208","#7f2ad0","#381e58","#e36c00","#ffcc11","#354410","#0f262d","#5d921d","#712a0b","#853671"],"pixels":"8833334487678808a54b8078833bb3480a66750761809998843b3b19751661216699000444333b16151665566697708448844751661661666551662499255a516611116611666180995611166615511111661200807156661155255511155708808a5161515aaa255511665887555261522222aa25166661211115515a2a4b22a516612aa21166152aa4bb42a511528087251615aaa44442a2515557997a22512a2aa4a2a2166658785525615aa2222aa516661587a25666612aaaaa225555229977516665a222a511522577097a511522561655666122a0880a5a7a55166611511178888899787a55511651122123004099977727a11525124bb33080099990877a52aa5743bb34889900880778aa7877b3bb348008887778877777978333b8"},{"name":"Butterfly","palette":["#67d0e8","#903632","#243028","#d99692","#a94fc8","#b88231","#5e1a6e","#0b4055","#c43a49","#a5237e","#1b7ee3","#656453"],"pixels":"22222bb77b7777bb7777772211852257b337775577775811881955773337777777b58888186643577bb77777753461898669444371177b573444969888940aaab22b7b75aaa048881894000aab7bb7baa0003381289400aaa4bbb73aaaa049822169300aaa1551aaa003998778933000aa6556aaa004398776869400aa7556aa00496917728643bbb62152615939982777211116aa7157aa61111177332216400a7157a0049122b7357194000a6556a00049873322289400aa91564a00498bb55528636aa4b1164aa63981255521898444122644438982222222868969277799986113b722821896817bb7286188b333763121881272552211813553726228222337255b2211b33372b2889b23372552b518b32b2b33813b2222222251282222"},{"name":"Cherry Pair","palette":["#0f2b33","#e2061d","#834b17","#f7c5cd","#dd8999","#940410","#95b609","#78576a","#1a5f3d","#477f0b","#f44a4a","#352e1e"],"pixels":"b00000969980089022bb4700b080b989999000022b724707b008669980898022003a7b97b0b669999969222b0b743787b09699666660022922b74444096966666900b2b66733aa47b996666690b02bb96933aa47b96669880b02202066b73334b998000098820020969737b7b80000008822882b09692bbbb0b00555b82888220b2699bb77801aa1162888828009690077011a4a52118802b25bb207b0711434a111521221115b07b4a111a44a151a1521411b88b715111111151a3aa4a11100b0515111115511434a115508b8b15551555511111111550874ba15555551151111155108b7335115111b5555155515087444745515b0515555511b08734a43bb000805111111b088b44a47b6b08900b55550088024443bb9bb8bbbbbbbbbb880"},{"name":"Cupcake","palette":["#f17189","#2a3e1b","#e47c07","#7b2d70","#fbc7a3","#92380d","#d62123","#23214b","#6c9214","#f7a736","#3763c7","#d63e6c"],"pixels":"173777337177777882177771733177b017566581711773373319877117606557777bb00733188871366b656b7730b6b077188870465660b6073bb6b3811111b04406666694730b07888113b2200406669443333788110b6b2b0040444440711118110492b992944499943188111bb0403b9944996b4403111130bb002440300440404411773bbbb9400b004440444418bb3bb040bb044400044400113b33333bbb00b000440b03771711556655556bb6666657048811555552522222222253607811155552222222922277337111155552222992922218881771115522292992929518887aaa115522292999922111817aaa71555222292992218877777aaa3552222922225188877777aaa15552222255188887335777777711111111111117"},{"name":"Moon & Stars","palette":["#d596ae","#072491","#ca5f14","#374265","#fdd454","#aa6bb1","#f88a06","#81573d","#743f9b","#09145e","#ca9a62","#f6cdc3"],"pixels":"99997a99999999999999999993997a937aaa2318199799399a79932444679991193693399739766462999139132673999997664629171113374b473131966446993481132644667919266467911711119766631193264469111111113376331197264469111115a1313211339726446911113a431193111182264463111113311113119152264440b3851111111313a38226644a5bbbb111911113a3372264b45555b59805113131872266b4a885555bbb5a7111582226644a88850588a6001155722266444a8888a4650081888abb266444444462abbb50885b0bb2266666662ab055050b0850b0a26666277b000850800800050a7777008505585588888885bb0390bb08888588938888855500005850588833999888888880555888888399"},{"name":"Grape Cluster","palette":["#929104","#3b2421","#9217bb","#617309","#0e282c","#3b1164","#c846cd","#3b550d","#8c2159","#690f8d","#c5c30c","#ed74fb"],"pixels":"14547074a3473347100003471410aa033a373443031443771430aa0373743700144744071944700377333007447004371570a0300700404374371707140a00aaa33378b63943001447000aaa000412bb265477444300aa0a1006192259295434173a03455592899252b664441303452b25256256b26285441714592b26b2599269988303144459995262625988588700854449995992b2118681777415944452226292699881700018a37426259692b699873a003a0774995951922281473007113747552b65529981444433155407452229665984477447154304452995625917773341155835545996999177030015156644541259591433a000448989457311529814733a0358891592301492817744400756195569114418144774443755"}];
const FAIRY_GALLERY=[{"name":"Wisteria Cottage","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"403403340340034000000000000000004033403403340340344003344003344000000000000000040033340033440033003333334444400000000000000000000003333334444400444443333333000000000000000000030000000444444333330044330044330000000000000000033000443300443300043304300430043040000000000000043304300430443043430404304304043000000000000000664303043043030430303030303030304000000000000000666303030303030303034340343403000000000000000000666660403434030340403340340340111111111111111111666666340334034034334403344003111111111111111111666666033440034400000033334441111111111111111111666666600000333344433333333331111111111111111111666666633333333300300443330111111131111111111131166666666443330044043004301411111333111111111333116666666104330433114bb4b14111113333311111113333311111111111114bb41414b4b11111113333311111333333311111111111114b4b414bbbb4141113333333113333333333111111114141bbb4111bbbb1111133333333333333333333311111111111bbbb222bbbb2222233333333333333333333322222222222bbbb222bbbb2222333333333333333333333332222222222bbbb222bbbb2222255553333333333333333333222222222bbbb22bbbb2222225533333333333333333333333222222bbbb222bbbb2222225333333333333333333333333322222bbbb288bbbb2222233333333333333333333333333333222bbbb288bbbb2222225555555555555555555555555222222bbbb888bbbb2222225555555555555555555555555822222bbbb88bbbb888888855555555555bbbbb55555555588888bbbb888bbbb888888855555555555bbbbb55555555588888bbbb888bbbb888888855555555555bbbbb55555555588888bbbb888bbbb888888855555555555bbbbb55555555588888bbbb88bbbb8888888855555555555bbbbb5555555559998bbbb888bbbb8888888855555555555bbbbb5555555559999bbbb888bbbb8888888955555555555bbbbb5555555559999bbbb888bbbb8888889999999999999888888889999999999bbbb888bbbb8888899999999999999988888999999999999bbbb888bb4b9a9999699699499a9999699699499a99a96996bb499a4bbb699969996999699969996a996a996a996a996abbba99bb649999994a999994a999996a99999649999964abbbb94a9999999999999999999996664444aaa999999999999999996999999999a46699999999aa46999999999a4469999999999934999349999a6999a4999349999a6999a6999349999a693699499a993699499a9996994993699499a993699499a99399493994939969a9969a9969a996949999493994939949a99696969699999999393939a9a9a949494949696969999999a9699499a9699499a9699499a9699499a96994993969949994999a99639943994999a99639949994999a99639949994999964399994a99996a999964399994a99996a99996439999","size":48},{"name":"Moonlit Castle","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"003403340340334000000030000000004034003403340340340003340033340030000333000000040033440033440033033333344444000000003333300000000003333334444400444444333333300000003333300000033000000044444433330044330004433000033333330000033300443300443300044304330430043040333333333000043304330430043043430430304304303000333333333000664304043043040430303030303030404003333333333300666303030303030404034340303403000000555555555000666633403034030340403400340340111111555555555111666333340340034034334003344003311111555555555111663333033440334400000033334443311111555555555111663333300003333344443333333333331111555666555111633333333333333333300444330333333111555666555111333333333444330004043004303433333111555666555111333333333104330433114bb4b3433333331155566655511333333333341111bbb41414bbb55555555111555666555111555555555111414b4b414bbbb4545555511155555555511155555555511141bbb4111bbbb5555555511155555555511155555555511111bbbb222bbbb5555555522255555555522255555555522222bbbb222bbbb5566655528855555555522255566655522222bbbb222bbbb5566655588855555555522255566655522222bbbb22bbbb5556665558885555555552225556665552222bbbb822bbbb5556665558885555555558225556665552222bbbb822bbbb5556665558885555555558885556665552222bbbb822bbbb5555555558885555555558885555555552228bbbb822bbbb5555555558885555555558885555555552888bbbb88bbbb8555555555888555555555888555555555888bbbb888bbbb8555555555888555555555888555555555888bbbb888bbbb8555bbb555888555bbb555888555bbb555888bbbb888bbbb8555bbb555888555bbb555888555bbb555888bbbb88bbbb88555bbb555999555bbb555888555bbb55598bbbb888bbbb88555bbb555999555bbb555888555bbb55599bbbb888bbbb88555bbb555999555bbb555888555bbb55599bbbb888bbbb8888889999999999999888888889999999999bbbb888bbbb8888899999999999999988888999999999999bbbb888bbab9a9999699499a99a9999699499499a99996994bb499a4bbb4999499949994999699969996999699969996abb6a99bb6a99999649999964a999994a999996a99999649bbbb64999999999999999999999666444aaaa9999999999999999996999999999aa46999999999a466999999999a4699999999999349999a6999a6999349999a6999a699934999946999a693699499a999699a993699499a993699499a993699499a9996949999493994939949a9969a9969a9969a9999493994939949496969699999999993939a9a9a9a94949496969699999a9699499396994993969949939699a9939699a9939699a999a996a9963994999a996a9963994999a996a9963994999a99996a399964399994a99996a999964399994a99996a99996","size":48},{"name":"Enchanted Waterfall","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"003403400340334000000000000000004034003403440340440033440033440030000000000000040033440033440033333333444440000000000000000000000033333344444000044444433333330000000000000000033300000004444443330004333004433000000000000000043300443300443330004304330430043000000000000000004304330430043044430430304304303000000000000000664304303043043030303030303040404000000000000000666303030303040404030340303403000000000000000000666663403034030340403400340340111111111111111111666666340340034034334003340033111111111111111111666666033400334400000333344441111111111111111111666666600003333444444433333331111111111111111111666666633333333333300044330111111111111111111111166666666044330004043004301411111111111111111111116666666104330433111bb4b1411111111111111111111111111111141111bbb41414bbb11111111111111111111111111111111111414b4b114bbbb4141111111111111111111111111111111141bbbb111bbbb1111111111111111111111111111111111111bbbb222bbbb2222222222222221116666111222222222222bbbb222bbbb2222888888882211166661112222222222222bbbb222bbbb2288888888888211166661122222222222288bbbb22bbbb2288888888888811166661112222222222288bbbb822bbbb2888888888888111666611122222222222888bbbb822bbbb8888888888881116666111122222222288888bbbb822bbbb8888888888811116666111222222222888888bbbb822bbbb8888888888811166661118222222288888888bbbb88bbbb8888888888811116666111888888888888888bbbb888bbbb8888888888111166661111888888888888888bbbb888bbbb8888888888111166661118888888888888888bbbb888bbbb8888888881111666611118888888888888888bbbb88bbbb8888888809111166600111888888889999998bbbb888bbbb8888888890111106661011888888899999999bbbb888bbbb8888888999011066061118888888999999999bbbb888bbbb8888889901011160661111088889999999999bbbb888bbbb8888899991111106060111888999999999999bbbb888bbab999699499411a1666611619499a99996996994bba99a4bbb4999499949114166461141994999499969996bbb6999bb4a999996a99911646666164a199994a999996a9bbbb6a99999999999999911116666444aaa9999999999999999999946999999999a46611116666aa46199999999a4469999999999946999a699934111346666a611134999349999a6999a499499a993699499a913611466a1116994993699499a99369969a9969a999949391413164631161a9969a9969a999949399494949696969999911111363631a1a9a94949496969696939699a9939699a9939411a1636411a1139499a9699499a969a99639949994999a91631146664111a9963994999a996a99996a99996a399994391114a66666a311964399994a99996","size":48},{"name":"Butterfly Garden","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"03340340034034400000000000000000403403340340034044003344003344003000000000000004003344003344003333333344444000000000000000000000033333344444000004444443333333000000000000000003333000000044444433300443300443300000000000000004330044330004433000430443043304300000000000000000430443043304300443043040430430400000000000000066430430304304303030303040404040400000000000000066630303030404040403034030340400000000000000000066666340303404034040340334034011111111111111111166666634034033403434400334003311111444441111444446666603340033400300033334444441114444444114444444666440003333344444444333333444144444444444444444464444433333333330004433344444144444444444444444464444404433300404330433545444b444555444444555444b44455504430443411bb4b5455544b445555544445555544b4455545444bbbb141bbbb5555544b445555544445555544b44555544444bbb114bbbb5545544b445555544445555544b44555554444bbb111bbbb5555544b445555544445555544b4455555444bbbb222bbbb5555544b445555544445555544b4455555444bbbb222bbbb5555544b445555544445555544b4455555444bbbb222bbbb5555544b445555544445555544b4455555444bbbb22bbbb44555334b433555444444555334b433555444bbbb828bbbb43333333b333333344443333333b333333344bbbb888bbbb33333333b333333334433333333b333333334bbbb888bbbb33333333b333333332233333333b333333338bbbb888bbbb33333333b333333332233333333b333333338bbbb88bbbb833333333b333333338833333333b33333333bbbb888bbbb833333333b333333338833333333b33333333bbbb888bbbb833333333b333333338833333333b33333333bbbb888bbbb8333333333333333338833333333333333333bbbb88bbbb8883333333933333338888333333383333333bbbb888bbbb8888333339993333388888833333899333339bbbb888bbbb8888888999999999988888888888999999999bbbb888bbbb8888889999999999999888888889999999999bbbb888bbbb8888899999999999999988888999999999999bbbb888bbab699699499a99a9999699499a99a99996994994bba999abbba999a99949994999499949994999499949994bbb4999b64a999994a999996a999996499999649999994a9bbbb4a9999999999999999996664444aaa99999999999999999999946999999999aa46999999999a466999999999a4699999999999a6999a4999349999a6999a6999349999a6999a69993499499a993699499a999699a993699499a993699499a99369969a9969a9969a999949399493994939969a9969a9969a9969a9494949696969699999999393939a9a9a949494949696939499a9699499a9699499a9699499a9699499a96994993966a9963994999a996a9963994999a99639943994999a996399994a99996a999964399994399996a99996a399994399994","size":48},{"name":"Fairy Lantern Grove","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"034403403340340000000000000000000034033403400340440033440033440030000000000000000033400333400334333334444400000030000000000000000333333444440000004444443333333000000000000000033330000000044444433004433004433000000000000000043300044330044330304300430433043300000000000000004300430433043004030430430304304300000000000000664304304043043040303040404040404000000000000000666303040404040404040340403434b00000000000b00000666663b04034040343403403400340b11111111111b11111666666b40340340034344003440033b11111111111b11111666666b34400334003003333444401b11111111111b11111666666b00033334444444444333331b11111111111b11111666666b44433333333330044333111b11111111111b11111166666b66044333000043304331411b11111111111b11111116666b66100430043411bbbb14111b11111111111b11111111111b1141141b4bb141bbbb11111b11111111111b11111111111b14141414bbb114b4bb11411b11111111111b11111111111b11111414bbb111bbbb11111b11111111111b11111111111b1111111bbbb222bbbb22222b22222222222b22222222222b2222222bbbb888bbbb82222b22222222222b22222222288b8888222bbbb888bbbb8885555522222225555522222885555588882bbbb88bbbb8888555552222222555552228888555558888bbbb288bbbb8885566655222225566655288885566655888bbbb288bbbb8885566655222225566655888885566655888bbbb288bbbb8885566655222225566655888885566655888bbbb888bbbb8885566655822225566655888885566655888bbbb88bbbb8888556665588888556665588888556665588bbbb888bbbb8888556665588888556665588888556665588bbbb888bbbb8888556665588888556665588888556665588bbbb888bbbb8888855555888888855555888888855555888bbbb88bbbb8888885555599998885555588888885555598bbbb888bbbb8888888899999999888888888888899999999bbbb888bbbb8888888999999999988888888888999999999bbbb888bbbb8888889999999999999888888889999999999bbbb888bbbb8888899999999999999988888999999999999bbbb888bbbb699499499a9999699499499a9999699699499abbb969abb6a999a999a999a999a999a9994999499949994bbb4999b64b999964a999994a999996a999996a999996499bbb64a99999999999999999666444aaaa9999999999999999999999446999999999a46699999999aa46999999999a4469999999999a6999349999a6999a699934999946999a6999349993499499a999499a993699499a993699499a99969949936994994939969a9969a9969a996949999493994939949a9969a9969a9a9494949496969699999999993939a9a9a9a94949496999499a9699499396994993969949939699a9939699a99396639949994999a9963994999a996a9963994999a996a996399964399994a99996a999964399994a99996a999964399994","size":48},{"name":"Crystal Lake","palette":["#e9d9f7","#a4d9e9","#647cc8","#7352a8","#ed91ba","#f9d29c","#fff0d2","#69bda0","#328c80","#b7df91","#d35e91","#465d9c"],"pixels":"0340034033403400000000000000000000340340034033404000334000334003300000000000000003344003344003343333444440000003300000000000000033333344444000000004444443333333000000000000000333330000000444444330044330004433000000000000000433300443300443303043004300430433000000000000000043004304430433040304304303043043000000000000006603043043030430433040404040434340000000000000006663040404040404340403434034340000000000000000006666634340343403034034034033401111111111111111116666663403403400343400334400331111111111111111116666663344003440030033334444011111111111111111116666666003333344444444444433311111111111111111116666666444433333333300044331111111111111111111111666666660044330000443044314111111111111111111111166666641004300434114bbb1411111111111111111111111111111141141b4bb111bbbb1411111111111111111111111111111414141bbbb114b4bb11411111111111111111111111111111111114bbb111bbbb1111111111111111111111111111111111111bbbb222bbbb2222222222222222226666222222222222222bbbb888bbbb2222222222222222266668888888822222222bbbb888bbbb2222222222222222266668888888888222222bbbb88bbbb2222222222222222266668888888888882222bbbb288bbbb8222222222222222666688888888888888222bbbb288bbbb8882222222222226666888888888888888882bbbb288bbbb8888222222222226666888888888888888888bbbb288bbbb8888882222222866668888888888888888888bbbb28bbbb8888888888888816666888888888888888888bbbb888bbbb8888888888881166661188888888888888888bbbb888bbbb8888888888811166661188888888888888888bbbb888bbbb8888888881111666611118888888888888888bbbb88bbbb8888888800111166660011188888889999998bbbb888bbbb8888888111011160661111118888899999999bbbb888bbbb8888881111011166661101101888999999999bbbb888bbbb8888811101111060661101111189999999999bbbb888bbbb8888111111111166660101011111999999999bbbb888b6bb699411a11a1611666411a11a1111699499a99abbb969bbb6a916a116a116a166a611a111a111a199a999abbb4999b6ab91116411111641666614a111114a111196a99bbb6499999911111111116666444aaa111111111111119999999999a46111111111aa46111666611a466111111111a46999999999934111341111a611134666341111a6111a4111349999a69a113611411a113611411a666611a113611411a113699499493114131141a1161a1166a6661a111141311413114139969a1a1a1a1414141616161166661111313131a1a1a141414991a1131611a1131611a1131466a1131411a1131411a1611463114111a11631143114111a66631141114111a116311411116a311164311114a11116a166664311114a11116a111164","size":48},
{"name":"Secret Greenhouse","image":"/games/sunpatch-simple/grain-art/7.webp","palette":["#f4ebd8","#eacf9b","#a1cbc7","#bfaf88","#f593b1","#cbaf45","#95916c","#679496","#ea6a89","#7c7840","#d64965","#b02d40","#397167","#4b5b26","#25462e","#102a1c"],"pixels":"edeffe59eeaaba888adddd32950007300000011105996d99ffeeef9ddebabaa84455999235002c720020001533556d95efeddeedd9dbbaaa845519d30307cccc207200555159dd66eeeedeed9936bbaaa39522630277772277c301535511959eeeedeee9050cfbbba450c60027722001106100111503916defd3efee9109d3ab80007700233276223363005001155599ff93dfeefc1620011000c60277ccccc6c7c6001000010155fe7deeeeed9369301027c777cc6373113336300000010555fedeeeeeedddd9933777cc222777c77777c7221000115159fffecffeeddde922720c27c0222cc7777c77273311115659f966869869ddde72207c2277222227772721223001273959e4484448439eed7727c2222c222222721720200002202279e8a848a8843eede22c222227c22222227c20110112722727eaa48ba448886dc27c22777ce530002cccc0010122272272baa4bb8aaa8883cceecceedcc99967c99996231272071277aaa4ba48bba888cecc666677c67ccd553136dcccdccccddeaba48a888bba883ccc633327c73c9635333169c6c77c9dddaa884aa848aa4843cc116202e32c6156673315c2c7279addbb488aa8848a4843c601734ab17c336966931397c3069adebb848aaaa88aa4469300213dd6c63911111633ccc1189ed9abaa44aaa8ab8443c7236389eddc910001009963c35b9dd6bbba844aaa884444761166a9e69c510101106533c79ddddcfeebaaa8aab84444763199de98c7111101106111e99d9dd6fddbbbbabbbaa836c63335addac6100001156333c9569ddddfbaabbbaaaa84c9553668adf996110015556331c31699eeeedaaabbbb8444959dd9669d9596111115556131c61339edeeeb888abfd6cfddd9dd6adda4c3111155556331e63666cdeeffaaaabeeeefdddddd966dd5c3111555559633c63638aaefffbbabefec9edddd99d9a9d993551115559331c6536b9affffffeeffd8846efd99dded93c3595415516333cc38bddaeeeeffff644488469a86ddefa4c6bb6513306663d959d8beeeeefeee448aa84444846eedd599ddd953316663dc59ddeeeeeeea8b44aa4884448a8dddd996999513559663dd9ddfeeecec44aa48ba8b888888848bd6c6995569559663eedddd9dfff944aa8aba88abaaa8488bd579da5399959766ccde666dfffd84ab8aa884abbba8848e99c6d959999b9ccccefc3369edfb448baa88a48abba8841996c9d956999b9cccceee999ddddd8488aba8a8488ab84406d6c6995111116cccceefe69fdddee8844ba8aa888aaa844de993331000003cccceed6369cceefb8a44aa48aaaaba44889ed53311311369cccfed6999cccefbaba44aa8aaaa8448a449363100101311677ce969defecffbabbb88baaaabbba8844d313655300131336776deddffeeffbabbbbabbbbbba84444636dd9ddd613111336deebafffffffbba8aabbbba8444a8ad99d9dddd311311377769cdfffeeeffffa448aaaa8a8a88eededded6301131337776de9eeeddeefffda84448bdbbbe77eefeeee91133773113ddcebefddddeffeeeaa8848bffffeccff99fee11377731169eeeeffdddeeefdffeba8889efeeff37fd3def773116336d9dfee"},
{"name":"Celestial Library","image":"/games/sunpatch-simple/grain-art/8.webp","palette":["#fad9a5","#d9a288","#e7a6e8","#c28aeb","#9d72cd","#c67c46","#a06d7f","#704fa5","#9a5c43","#6e4c6c","#6c3e41","#4a3156","#483a80","#25235e","#412333","#1b132e"],"pixels":"dbdedfeefffbdbdddda8b9cccddddcccd77447cfddfeafffbdbefdeedefbbbdddbbab9cdddddccdc43443737dddfaeffbdeeeddedbffbdddb9b8dbcddddccdc4334447334ddfeeefbdeeedddcbffbdbf9998dbddddccc7443344433347ddefefdbbeededccdfacbb98bbc9dddc7cc33434777432737dbdefdbfdbdbefbdfbcb96afed9ddd7cc433374344477433cbddecbffbbbbeeddbcb66ddefbddc7c72237433343374227bbdecafdfd9daafeaa859ddafadd7c743243310013337334aade9adbefdb85afaa858dd9dbdccc424442000344337434559ba9ddaafe85afdda85cd9deb77c323421003334334741005bb88bbbaafabefdd58dd9dac7c7234300023334324733118b9ae88d99befddd95ddd9b567c422431003333444473349db9afa868998efddb6dcd98006c43342000344443337334ddd9a98e859cabedd96dcc99117733442000233343337323cdd99c88aa66abddd96dcc8b97cc44442000023343334323cdddc9869ba869edc96d98169ccc33342000002233224334cddccd96999b869dd96dc50197c722343000000000024733cddbcccc97679e88c96cc501b77722343300000000337333cddffc7cc7679ba9569c776cc777322433320000133343237dffffb7ccc769ab98597cccc777333423443322433344227ddaeffdbc7cc79b996669ccc477344732343333333243237ddaeafffdc7777966c96667c777333432243333332243226cdab8effeabc777767666666777223433343322432236147cb8bacbee5efdc7477466696147222432343222322249624cc9a8dbea8fffffc74474666614222422343222343348816ccfb9c9eb9dbdffffdc744464412224223443323322196116cbffb9bc9dccabffe8bc744446134432233222332643336699deaffc99cc9b9ea8fffc744412242223223233143111168ccc8ee99e99999ea8bfffbc7442242222323231330001668ccc9bac9efeb99bc8bbbe8ed7422423233222312200001189c98cbc99a8ddfd98b99b9dddc224222332223410000001bbb969b9cca89c9b9aebbb9bbbc234222333334410115119cffffbb99988bc9b9699bb9bcc43343223322233218ee86ccaaeeed9bb96679bc6999977c423242222322223233aa49ccb9988d9aeffebbb769779677422343222324616144a87cccbc9a8d9889b8aab79b97767743223222237c95889aa88aa899958d999c989997661000144220000002699aaaeea8bb9a99b606668c989661000000004200000000000aab9666669fcbb91121196810000000000000000000000000ae666799dfddb966968bb6011110000000000000000000001faa99aaddaa88585559600000000000000000011111000000bebbbbfd898aa555510001155555551000055555888551100bfdeefdaaaaa5551115888855555581005555555588888551bffffdeeaea5a655888555558855551555558885885555551aeeefeeeeea655555588aaeeeaa55aa55aaababbbbba558888aaaaa88a9888aaabeeeeeefffeaeeaefaedddbbbb8555588aa8885588aabbbbbbbbaabba88515888abaeebeeea8aaaabebbffffeffffeeeeeeeeeeeeeaeeeeeeeeeeeeeefffffffffff"},
{"name":"Fairy Tea Party","image":"/games/sunpatch-simple/grain-art/9.webp","palette":["#f0d3cb","#f4b7a1","#eba966","#cbacb7","#ee8f8a","#e09326","#b18a84","#938e30","#ea6466","#887361","#ba7352","#ba2524","#606447","#6c6a15","#425221","#243515"],"pixels":"ceeefff96979ec36ccc7222217de77eda822440277dda488deeeeef99999996ceccccc7127d77eea4844411adddd6414eeceeddceec9997ddecc9c7a52727ed4144141424ad9cda9e6ceeeeecc97779d79ec222255522d76144114841139ddeee69eecc9977d7a9c62cc77722572521842221441111ddddcc9ce99c6ce5244a9969725d7257ca44485525211101eeeeecce999cacb81448d779772aee77c9114225552112a9f946eeec99b66db84888b8a79c77eee77201422555247ddd94414cec366003bbb844bb8a77eecef77616885221147dda14444ce60301101bbb84abb899cecee79eea841000117eea44844c30331401003388000009cceccc97c44141114ad77a44444c33311411011014444849eeeecdd77844ac444d848842228c6611664848888888882cefec55dedd24efeccd888882528c641aa88888888888822cecc757ddd77cceeec884425555293136a84844444144110cf9ed7d7cc7cc7dded4444255554e630141104a8001bb800ceef77cceeeeed77dda448855224e63348404b8b81b88b44aace7ceeccefd7777effa8828100741348b4888888888222bb26cffeccfedcdeeffe8841841131414a222421222222224b806eccceeeffffffe748444a443333322122222218822100001333333669cceedda8444ee9a6330160430488014000000003330041444469dfe84affdeaa96666666348640000014444888aaa88444449fffeeeeedcdaaaaa2aaaa2252012255a848bbbb88bbb844afeeefeceeeeeeedc7aaa5277aa5528aaaaab814444bb222eea216aceefffeffffcaa2aff96aaaaaaaaaaa22622a2213e57dd55eeefffeffeffaa2cffc68844444222244114441015dfffd5efeffffffffcaaa9fff68b844644144441169201a57fffe5efeffefffff96661cff64b811a96188888846404575eeed5dc7ffffffc69666119f6464116c64888b8844614cfeeefd5e72fffff96996613006a14c94664884488844603fffffe5dffdc969c79966603332244966964884448841616fece757feef6999c9ddaa92033334844c94448888886311112555effdde6999966666240003334a8849c944884496141155146ccc6699773633610140003334a8add96a69c21145555101112000d776000a3344100033334aa9a4aa22721155011148811200edc0306636884000033316aaa41111111151010488841210ec30003a336666300333119960144111400004448441150030339366a63366633033111006a84111aa101141100123306366fd7697a446300000110366633441240000010122100066eefddc99caa24100036309baaaaa210000112212630000ceefbbb8acceec9aa22262666a644441101222aaa6661000cffdbb848acceefccc96aaa22aa222aaa22aa9c9aa200011eeebbb88889ceeddeeccc9999999999999c9c9a996100000ffbbbbbb889eed777dccccccec9cccc96103633300031000febbbbbbb8dcd77796669996633666630099600313010069fffbbbbbb8bcccefee6333330333003069ec99000000069aefffbbbbbbbc999ceec0300333330003aaaac9a66696a966effffffbbbcccc9669d99963000039999969966999996633"},
{"name":"Underwater Palace","image":"/games/sunpatch-simple/grain-art/10.webp","palette":["#e1e5e5","#a0d9e5","#d8d4ae","#9caab3","#6cc5dc","#35c0d0","#4f9bb7","#11a7bd","#e18ab5","#75748e","#e06690","#b44077","#1086a7","#046b94","#125177","#2e414a"],"pixels":"dedcdd777c741114555554441141101114457545cdccccc7eddddddcc757741177545511114441110145547cc7cccdccdcdeedd5577555575555545540441111145557c77cc7cccdddeeeddc57c744577555514540044414145557c7cdc75cddeeeeeddccc7555777555455540005414415577cc9966cdddeeeeedccdcc557cc7777447533001545545777622a99ddddeeeeddcddc755dcc7cc74577400005557557773399ddde99eeeecddedc75cdc77dc546760000017575477777cddceefeeee88deedc7cddc7cd771172333220557757c77cc63299eeee9a8deedc7ddd77dc742266322022755757c36773a99eeeee9a9e9dcccddd7ddc764163100000415777667c7cdcdeeeeaaa9b86ccdddcccdccc1060100000001777cccc96dcdeeee9a89a86cdeddcd6d46c1111110000013677ccc69cddceee9ebaaacddeddddd47136111111000020666ccccccccdeeeea9ba8eddeeddddc04414111100023346c46ccccddccdeeeeaaba9e96edddddc1664441002333411cc00ccc6dddcdeeeefba89da8e86ddd644444102333330007622cd64dddcdee98eba9eea39a8ddc454441026613223016c11d601cddddee989ba89ea8a89c64454440266412222144311c1114ddddee888baa8eba8ddcc6101432336312222141211c64546dde6ee88aba39a8eddddd6144323236220022332116c144ddee89e9bab8ab83e98cddc5455332140000000000101146cd9e8998bba8baa8db8d3cc7557420000100023333331155dd8889e8baaaa9ee9a3989c4751101111023666666666315dd988899baba9f9eaa8a3dc441001111236666c636c66647dddd9a98bba3eb8ebaa86d61111143026c5114762376664146c63aa8baa9aa8baa9896441443323c51101144216c4104ddd38aa8aa9baaaaa3cc7444444226654103111101651147eddee9aba8abaa99aa864544443236541033321124544567de38e88bb8aaaffed9654564432365441232230144555567ed9a98b9baba9ee96cc55564323c642413322224445545746c98aae3bba9b83a86314443326634241332222434745cc38788ab9bbba9aa8a8888845554641101132202212477dc8888cd8a9aa828aaaa8aaa835775475121022002211147cc98aa999ab8339933aa88ba8a8ddc44c74102200020114554668a888abafffffff9aaba8a8dc6847c7440000012455676888aa8aaabfffffeeeaaaaa9c666333c7541000011545cdd3a9aa8bbabfffffffebaaa838866336744110001155cddddddc9a8abbbfffffffeabbbaaa8354111110014157cddc33cc888088bbafffffff9aba38aaa85545444114457cddc388888aa8aa888fffffff99aa8aaa344382454444447ccc888a888ba8aba8bffffffccc63abaaa2888821444444455c38888a8ababbaabfffffee9fff93666663a88845554155543363aaa8bbbb8bbfffeefff996777cdffff9380441114441336c3888aabbbbbfffff99666ceeefffffef64441100111414411abbbbabbbbffffec6ceeffffffffffe66666c667ccc6638839bbbbbbbbfffecc99efffffffffff9333696777ccc768aba99bbbbbbbfeccdefffffffffffffe6eeefffc5776553aabbbbbbbbbbb"},
{"name":"Floating Islands","image":"/games/sunpatch-simple/grain-art/11.webp","palette":["#fbe1c2","#f9c9b2","#e6bfdb","#c6b468","#d7a4c8","#f1adb0","#bdadeb","#d0bf25","#ae90cd","#9f9296","#8792e7","#a39a1f","#7c7172","#737220","#5b5a4c","#414822"],"pixels":"aaa999dc398b73939aaaaaaaaaaaaaaaaa6aa65222666666aaadfeddb9cdbbdb7568a9aaaaaaaaaaa666645112662666aacffffdeedbddbb7337773aaaaaaaaa6666221121221226ceeffffffedddb7777db7773aaaaaa666266111840022666effffefffdddddb77bdb77778aa666666622048a42202212effeeffffddfddb7bb77bb73266666662200088822242012ffeefffffddfddb7db77bb7733266662008888a8028a4220feccfdfffddffdbbddb77b77b776622286aaaa8488a85442eefefdfffdffdddbddb7bb77b771222aa8a8a888aaa88688effffddfefeedbbbfdb7bd77db716aaaaacd788428aaaa66effffdddcfdc3cdbebb7bdbbd773aaaacceec34856602626ffeefdcc3ffecfddebbb3d77d779aa6acecc999c33122266ffceedcf39fffdb3cdb73db73774aaaccccc99ccbcc42222fffdcd39ecffb3339db33db773746669ccccaccc99922222eefd9c49ffdb353389b3bd777332666699ccacc912226646ecdc4ccffdd966446934dd737316a66224cc89c92222666699922efefd9666446936c37373166222229c8952226666664499effdfb22266664469371311228c52224694266aa6666cceffffddf3595266666497131228cc999426426aaa66666fffffdddffffd926426211701128ccc89c39666aa6202262edfddbddfdddbdccc52111301024cccacc98266662000005fedb33bbb7bbbbddec344255100049ca9942226611111001eec7b3513777bb7777bb3522110224c89966666455511000fdddfdbb7731193777777b32212222489200662152555111effebbbb7bb392213bb7bb73210000264110011542442511fffeeffdddebb71000bdbdd3211100022221155466420000eefeefffdbdfdbb0929fddc011111152226444426641100055cfefeffdefffe4989eeb51511221224512666662111111414e9ceefeeeeee4a99dd3154226229995111664501151105122209eeecceee6a99d30112222999cccbc3989933551114512401eee3ceec6984d52222668cccc9993523bb37333118441515ceecceec4421c666666669ccc3377333137bdd311444555109ecece9222242266226689bddddbdec8eeccc154444455559eeccc22662222222126ceeeeeeeeecacc35454444455115ccece8226604662262224ceccccceccacc5444445511110009eec8826208866886266899cccccec89444454445115510009c6862620888aaaa666668eccccc9684500014155455110099646262288888aaaa6221ceecc96224000001114455111012002222241101888822112cccc920000110005445555511110002200111000444242229cc841125111100444445451111100001115511054866666699001445121101444888455500011115555111000666866664144645445111488888454451105555555551110440066666444444484154888844888451115555545551100110018888452000044444888888884555555554445510110001118844420000002444888888884444444548445511551101551000210100002224888888884888845548445454455511111100001511100002888888888884445484444484455111101111111555110010"},
{"name":"Enchanted Carousel","image":"/games/sunpatch-simple/grain-art/12.webp","palette":["#f9d8ba","#e6aba1","#f2bd6d","#b49585","#db9051","#e87c97","#b3706b","#7d6377","#e55979","#b86636","#c54061","#9e3a4e","#9164b9","#5c56a7","#782344","#323b6e"],"pixels":"e9e9888888999888888888494444488aa96942249966aa88e9ee981589994855555584440024488556351202ee439a88b4ff999499694025555529e9224ee40555112424ee96498849ee99999659902255529eee99eeee92334229beeee9224444eb8999414be944469beeeb94beeeeeb999eeeeeeb99220b4b98422229bbbeebbbeeeeb94eeeeeeeebeeebeee99942099a8842024bbbbbbb9beeebb92beeebbbb36eebbeeb922999488849499abbbba99bbebbb92beb5116a505b156bb9229b648849b994aaaa889bbbbbbb94bb68a858a105aa15ba99bb12449494244844449abbb66692bbbabaa888551a81bb699a0047b99602644644498aa66694bb8558aaa88500856a699655cd79dd6452244224644666925515beba51513018542444cccc74ddd742247993344642428858bbb10101300a5424b4dccc64cccccccdd67320214294ab85ab501100000122767dccdc74cddcddddd6ddc3333692abe8181014211000cdd67dccffc4dfddfddcd6dddddc5594bbeb8810027d3110cdd67dccdf79dfddffdcd6cdddc555928bba8810017ddc21ddd67dfddf72fffffddcc3cddd586b94a8888810003dddcddcc36cdfff74ffffffccd6cccc87ce92b88aa100001dddddccd66cdfff74fffffddff6cccdc7cb928aee4000000cdcccccc455ffff74ff711113d67dccccca948be94200000ccccc55536cffff747555885156fdccccca92ba744420000cccccccc36cffff7455aaaaaa557dc43d7e99b73642422222ccccc5565cffff7458558aabb81007713d733233442224483cc155546ff77f78515aeebeb1000374211116731022229861000f746ff32f7515bbeeee3002333f7433773300000044000007f67f7627755bbabee712443d733777d33320000000013103f66d7768a55aaaebe6431173d73d3137320000000011110cd66df78ab85a8abb6310247733337734410100000143110dd67d77af7ba888aa9924444344443341101111111666300cd66d7c6776e8858abb11024411014431114410137dd30003d66d5115bbe8588aba000410021142154367636dddd10030d63d55118a558a8abb1001002667996777dd7ddd76710130166daa815558a8aab7100000666fb9bd77ddd7dd62001730c66dbeea55888abbe1000003667d926d77dddcd74203dd11d63deb8aa888aba310000036377d947d77cddcd7447d710cd63cb58beebbba10000013333d7d926d7dddddd77dd7300dd66c88beeaabbb1001333337dd7d927d6dcdffdfff72013dd66d88beeaa77d10277337dddd7d947d7cddffffff621dfdd667aaaeeb8b77003f716fddcd7d923d7dffffffff66ffd77622aa8aa88a7700ff317fdddd7d947d77333333ffffff7770266aa888a87303f7137776336794773446642227f77367244676aaaab77007f116699994239246996555666277242446617777b677100773699635569494996511301566449902465176636bbb30166696511111499246511565101664494446156b76496101996b65155511499299536888533566b6946517b779993006ebb633aaaa816694655778a887315666666117bbbb6b3247eb6636aaaaa5159215537a8863115666665113"},
{"name":"Midnight Conservatory","image":"/games/sunpatch-simple/grain-art/13.webp","palette":["#f1caae","#d2a6e2","#9e8ef3","#6583f5","#6c5dde","#7f939c","#346df8","#84814a","#4b4eb4","#323e8d","#406b78","#43592e","#1b3a67","#234542","#0c2845","#0a2226"],"pixels":"889cffffdeec99b88eeccd848e94489848ee98e9899ceeec8988cfffde999cb49da7bb77ac8448449ee98499c899e9ee99889cffde888badbbaba9cbb5548844cecc84998898998e988894dfdfc4dbbb949eb7efbba53449ec48c894212884489849849face9b7a949eecba98889a99ec4448e4211128448c99c999fa9ebba9849eca866666388ce944889921111488eaefffdcdccbbbbb58ee96633336329ec899944941112489955cffeadfbbffee78ec86336666668ec848844184128e989a55dffddb7ceffeb7c9666366333669c84888424c49cc99cea55effb7de8ceed7e9666333322338c83844444c98e99eeeeaaaed7bffd9defbe96663322212232463448888c844eefefdaaebbb7bd7ced7ac6663211221112663448822c88ceeceedacb7fb7bca9bb77a66322100111243238844249eeccc9eeddd7bfffe99cdc9db663220000112222244449ecc988ceefddbbfcccaaa866669a332210000011112489ceccc89c98efdbbfc55abd66366666222200000011a889ee999cc9e944feabbcaaadf666366663232000000000ccccc9949ec98488fdbbdbbdffc666666333342100000005dc98999c89cc4388fcbbbdffff6666666636221110005007cc8cc99999e94889eb7bfffffe6663333632125b0005dbaacc9c84448cc84888d7bffefeec633332264634ffd75bdddcccc448444cc94844b7ffefece9332211222364fdefddedadcea4444449c82449bbecfdcee4221110111234fbdfeeee88cc44850549c84949bda5a34932122200011124fdcefdac94cc84850148c82ee9bddaa36632444200011122eeccdbaadaaa89824448c948eeffffd333444200000011122a5afedbad7acc84484579ec8cfdfffa2322210010000443663aeebca9d7598998400a8e9cbfb7bf8222221110000242334dadfffca832ccc8457c9eeeff70bfdd9ca11100111122229ebbfef963633d7848cefcceffbbfdbffee110001551122ceeb7cce633666ab948ee98cefffffbdfefec51005eea4adefd8a58c6322368e889cc49fcffffbbfedddde85bfece9dcf9666359832112233c9cc4ce8ffffbfeddaa5acfdec99ed8c6333639821000128c9ac4998ffdbddddaa7755aeefc8d99963336633110001acc9ac449cfdaaaa55ab777777eceeccf932223684550057bcccec999ecccdaccaaaa777705ceffdc32201238ccdadeaa83889cc9edccddddeaccd70000ceef933210012339e9ecada5335aeecffddddddddccc0000aefe94420000123ce9cdfee99aaaceeffffdddcdddcca5777ec89dc81050a98cc9accccccecaccefffffbaaaadccea777dc9cf8ccac9cc9cedd9cc8d7becaccffffffdaaaacceaaa7decadab7755555cebfeefe707cecccffdbbffd55aacccaaaeaabbbaa5550005aeeeccc707ece9cfdddfffdfedaaccaaabbfffffba55555a55cddaaaaceefccfddfffddffffbbcaaadfffdffffd55aaacaadfddaaccefecdefeefbdfffffbdaadfffedddeefea55aaccadddcaaacefcdffefdbfffffffbaafefedddeeeeceedaaacacffffecccecffeffbdffffeefbacfeeeedeffeefffffdaaaaeffeffecceffffdbfffffeefdaefededdffeffffffffdaaaefeeffffce"},
{"name":"Dragon’s Garden","image":"/games/sunpatch-simple/grain-art/14.webp","palette":["#efc9cc","#f2cb95","#e8bd4b","#b6b259","#c6ab8b","#af9033","#809160","#78752a","#a85fc3","#4f7150","#bf305d","#633c94","#495821","#29493c","#1b331e","#82163f"],"pixels":"777eeec7edc7ecceeec9c7223799c7751122357775777cdc77cddddeefaaa7ceee7cc7572139cc7c7212377264877dcc5cedddccaaaaaacc7755755551257757740255224888ec7c7eedefaffaaaaaa677625225c5225515732232228bb8bcceceeeeaaffaaaaaaaffa2335eecc73211732122200bb809eccdccccfffffffaaffffa77cecc753122323423400bb80bc5ecc7ccfaaffffff5afaffdc77c97511133332348bbbb06cceeeecfaaaffffaa5afaffcc9cecc775111233348bbbb86c6deeffffaaafff55ffaaaffeddd6377731233334bb8888940ddefffaaaffff57fffaaaadd9de966422334844bb848800beefaaffaaafefffffaaa4222444669c22338804888880088eedffffaaaaffeffafff7575575314661218888888800888ddefafaaaaaaafffaaffffdd77ecc734434bbb8488000088ceeddeefaaaaaaaaaaffffddd79dded73466888088080008cddeeeeefeffaafffffff7eede9d999dc649648080088000ddb8bdbffeffffaff57a57cc7ed99997997369948088800bbd888888befff55f5577ccc77ed9999669973469688b808b88888888bbdff2777c9dded9eee96666669693469988b8888bb8888888be72779ddd9dddeee66633636666346998880088b808888887729ddddd56ddded663333336636346998888bb88b8888d75c219d36ec29dde635cdec723655324696bbbb8888b88bd75d721352772499d67eedeeec5eeec524669998bb888bbbce36c55139635253dcedcdd9999dddee723669c8bbb8bbbceec2222514d952639eccd34666999dddec2469cbbbbbbbbcdeee7552536696336ecc636699999d9dde7449edbbbbbdecdedd96c7576666633cec6699999ddc999de516dcdeebbdeccdc5557ccc96336636eec99ddddd77669ddc347c77eee6006ede7257c996633337eedccdedd756699dd7727e7346c00004cc77777966735333cceeed723333699dd7c757c4000000006966e77753376341ce7555336366699d75ee5d9004000000440006c7c75223325522333336999dcd57ee7d901110111100000099ccc775573333669999999cc757eee061110110111000000049977c76697976997777c7557ceb9441110100111110000004d97979777773377cc77557ecb88114211100121111000004cc77977c5212225522257ddb888101211111222211100006cccc7772222255557ccd88888bb1011211112222211101066ceee5222522225ceeeb8b8888b40111000121222210010104de5577522222deeeb8888888b94141000111122211110000dcceee522557ede88b88888bbe64421000011210001110009eedc7227eccdceb8bbb88bbbcc644411401100000440004dd99952ceedccc9b88bbbbbbbceee775111111111440004dd99de57ed984988bdbbbbbbbbee7557c52111121241147c99ddee5dd8888888bdbbbbbb88cccccc73522244114444433239999c9888b888b8bbbbbbbbccccccc443555410014004c31339cbb8888888b88bdb8bddcc9ceec614444761000000ec7757b888b888888bbbbdbddbcccee7ce641106e944004c77c7cc78bbbb888bbbbbbbbbbbcceec7eecc6406cee9966ecc75ce9bbbbbb8bbbbbbbbdedd"},
{"name":"Celestial Palace","image":"/games/sunpatch-simple/grain-art/15.webp","palette":["#fae9dc","#f8d5c7","#f6c69e","#d29c7e","#e1c6e4","#f2b7c7","#b9b2e3","#64dadd","#d9a2cb","#bf8ed6","#9f8fc4","#2f99d1","#766fce","#4a5bb7","#1b4aa0","#10277d"],"pixels":"ffffffffeedddddeddededdcccc9cdfffffffffffffeeeeefffffffedddddbbedddddddcc99cdefffffffffffffeeeeeffffffedddbdbbbbbbbbcca999ceffffffdfffffffebeeeefffffedddbbbbbbbbbb77769cdffffffff3ffffffeebeeeeffeffeddbbbb77777777bddffffffffefe3dffffebebbeedffeeedbb7bb77777bbeeffffffffffeca333deffebbbbdddffffebbb77777cdeeffffffffeeefed1022333dedbb7bdcdfffebbb77bbbddeeefffffffeedeee322333333db77adcdffffeb777bddcddeefffeeeffeeeeed332223333c76cdeefffffe77bbccccddeeefeeeefeeeaeee32114583376ceffefffffe77bcccccddddeeeeeeeeee3eeea000548887adeeeeeefffe7769c99cdccbeeeeeeeeee2deea04460a8ad3eeeedeeeffed6449889cccbbeeeeeeeee4dca21044064ce6deed3eeeededd904449ccccbbbbeeeead4a0233314044ad8deec3dedddddeeda404998ccbbbbeed2d422223320144833ddec1aecccccdefeba444499bbbbbbb6c21144448015102333dd4ada9a9cceeddbb76049bbbbbcc6a10010446522222333cc4adbca6aaddbbb77b749bbbbdaa6600235446852210483334adddbb77b777777776caccca2a11013324469688144581446addbb77777767cccddcdda0221005322546a6998444846666db777bc6aacdccccdadd2212200522254466666846aa6586dc77cca9cccccdddc3dc1044000522250266284266a12244ccc604114addddddc2cc4000120120111564444464402144cc64552100cddadca1c6000101111001015214000011114446455221116ca3aca4a1012851100000019888540110155555555555110a92ca6151888495100155146668640001555588558885104aa46104554444444004968666444588888aaa5889988584046001148344444000445686441588889aaaaa889998884510000180aa444400044444125554486aaa6aaa98889999111155106066444000441111101038446a23aaa89a9999885511585100664000044111103105aa64a1118a819a9998898885588440460000444011023803a546a1155a85a9aa9989a98888884400001444011318a81a8158a1145a859aa444008aa988446644004000011318aa1a8518a5588688a6400000049984666644000111151828aa1a85549584015894411100004969996600110155551858aa1a854180100144441222111049999444011152158818489a18888010445446112222211014044000111555551118188a18990040488446222222221100000155145558555518188918a60448998899585252225551110144884589888818159a18a40449aa9999888555255885110000488899999958158004004159999aaa99855511588555501004989999995845000004688851888a88855885188888515514a966694444000011148881015458558889985589984855114666444400001155558550154885888888985555899985511066666600111258885011155888888988988881599985555146640001221558511158558888889899999988589989855511000111558588115188888888999989999988858899885551111115588855155555888888"}];
function grainPattern(seed,size=8,art=0){
 if(size===48)return [...FAIRY_GALLERY[art].pixels].map(v=>parseInt(v,16));
 if(size===24)return [...GRAIN_GALLERY[art].pixels].map(v=>parseInt(v,16));
 if(size===6)return legacyGrainPattern(seed);
 return GRAIN_ART[seed%GRAIN_ART.length].join("").split("").map(n=>(Number(n)+Math.floor(seed/GRAIN_ART.length))%6);
}
const grainTargets=new WeakMap();
function grainTarget(puzzle){
 let target=grainTargets.get(puzzle);
 if(!target){target=Object.freeze(grainPattern(puzzle.seed,puzzle.size||8,puzzle.art||0));grainTargets.set(puzzle,target);}
 return target;
}
function grainPalette(puzzle){return puzzle?.size===48?FAIRY_GALLERY[puzzle.art].palette:puzzle?.size===24?GRAIN_GALLERY[puzzle.art].palette:["#2563eb","#ee295f","#14b878","#9a45e4","#ffc529","#06c9de"];}
function grainUnlocked(farm,id){return Number.isInteger(id)&&id>=0&&id<FAIRY_GALLERY.length&&id<=(farm.bakery.grainGallery||[]).length;}
function grainNext(farm){return Math.min((farm.bakery.grainGallery||[]).length,FAIRY_GALLERY.length-1);}
function grainShuffle(target,seed,fixed=[]){
 const board=target.slice(),locked=new Set(fixed),indices=target.map((_,i)=>i).filter(i=>!locked.has(i));
 let rng=seed>>>0;
 if(target.length===2304&&!fixed.length){
  // Shuffle all jewels, then swap each fixed point with a compatible cell.
  // Every colour occupies less than half the grid, so a partner always exists.
  const random=n=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng%n;};
  for(let i=board.length-1;i>0;i--){
   const j=random(i+1);
   [board[i],board[j]]=[board[j],board[i]];
  }
  for(const i of indices){
   if(board[i]!==target[i])continue;
   let j=random(board.length);
   for(let n=0;n<board.length;n++,j=(j+1)%board.length){
    if(board[j]!==target[i]&&target[j]!==board[i]){
     [board[i],board[j]]=[board[j],board[i]];
     break;
    }
   }
  }
  return board;
 }
 if(target.length===576&&!fixed.length){
  // Shuffle compact 3x3 groups, retaining useful clusters rather than hundreds of isolated jewels.
  const blocks=Array.from({length:64},(_,i)=>i);
  for(let i=blocks.length-1;i>0;i--){rng=(Math.imul(rng,1664525)+1013904223)>>>0;const j=rng%(i+1);[blocks[i],blocks[j]]=[blocks[j],blocks[i]];}
  const moving=blocks.slice(0,40);const rotated=moving.slice(1).concat(moving[0]);
  for(let k=0;k<moving.length;k++)for(let y=0;y<3;y++)for(let x=0;x<3;x++){
   const i=moving[k];
   const dest=(Math.floor(i/8)*3+y)*24+i%8*3+x,src=(Math.floor(rotated[k]/8)*3+y)*24+rotated[k]%8*3+x;
   board[dest]=target[src];
  }
  if(board.some((v,i)=>v!==target[i]))return board;
 }
 for(let i=indices.length-1;i>0;i--){rng=(Math.imul(rng,1664525)+1013904223)>>>0;const j=rng%(i+1);[board[indices[i]],board[indices[j]]]=[board[indices[j]],board[indices[i]]];}
 return board;
}
function grainProgress(puzzle){
 const target=grainTarget(puzzle),remaining=Array(grainPalette(puzzle).length).fill(0),colors=new Set(target);
 let matched=0;
 for(let i=0;i<target.length;i++){
  if(puzzle.board[i]===target[i])matched++;
  else remaining[target[i]]++;
 }
 const completedColors=[...colors].filter(color=>remaining[color]===0),completed=completedColors.length;
 return {matched,total:target.length,completed,completedColors,remaining,colors:colors.size,
  capacity:(puzzle.size===48?120:puzzle.size===24?36:6)+2*completed};
}
function grainCompletedColors(puzzle){return grainProgress(puzzle).completedColors;}
function restoreGrainPuzzle(raw){
 const size=raw.size===48?48:raw.size===24?24:raw.size===8?8:6,art=integer(raw.art,0,(size===48?FAIRY_GALLERY:GRAIN_GALLERY).length-1,0),target=grainPattern(raw.seed,size,art);
 const base={product:raw.product,count:raw.count,seed:raw.seed,size,...(size>=24?{art}:{}),destination:raw.destination==="pantry"?"pantry":"split",grade:production.GRADES.includes(raw.grade)?raw.grade:"standard"};
 const colorCount=grainPalette(base).length;
 const validGem=n=>Number.isInteger(n)&&n>=0&&n<(colorCount);
 if(Array.isArray(raw.board)&&raw.board.length===target.length&&raw.board.every(n=>n===-1||validGem(n))&&Array.isArray(raw.shelf)&&raw.shelf.every(validGem)){
  const candidate={...base,board:raw.board.slice(),shelf:raw.shelf.slice()};
  candidate.rewardedColors=Array.isArray(raw.rewardedColors)?[...new Set(raw.rewardedColors.filter(validGem))]:grainCompletedColors(candidate);
  const all=[...candidate.board.filter(n=>n!==-1),...candidate.shelf];
  if(all.length===target.length&&Array.from({length:colorCount},(_,i)=>i).every(c=>all.filter(n=>n===c).length===target.filter(n=>n===c).length)&&candidate.shelf.length<=grainProgress(candidate).capacity)return candidate;
 }
 // Keep paid legacy batches and their completed cells; convert remaining tiles into movable jewels.
 const fixed=Array.isArray(raw.filled)?raw.filled.filter(i=>Number.isInteger(i)&&i>=0&&i<target.length):[];
 const restored={...base,board:grainShuffle(target,raw.seed,fixed),shelf:[]};restored.rewardedColors=grainCompletedColors(restored);return restored;
}
function startGrainPuzzle(farm,product,destination="split",handmade=false,art=grainNext(farm)){
 if(!grainUnlocked(farm,art))return fail("Complete the previous artwork to unlock this one.");
 if(farm.bakery.grainPuzzle)return fail("Finish the current grain artwork first.");
 if(!FACILITIES.mill.products.includes(product))return fail("Choose flour or cornmeal.");
 const result=startProcess(farm,product,undefined,true,undefined,destination,handmade,true);
 if(!result.ok)return result;
 const job=result.job,site=farm.bakery.factories.mill;
 site.jobs=site.jobs.filter(row=>row!==job);
 farm.bakery.grainPuzzle=restoreGrainPuzzle({product,count:job.count,seed:job.id,size:48,art,destination:job.destination,grade:job.grade||"standard"});
 return {ok:true,message:""};
}
function grainCluster(puzzle,index,accept){
 const size=puzzle.size||8,n=size*size;
 if(!Number.isInteger(index)||index<0||index>=n||!accept(index))return [];
 const found=[index],seen=new Set(found);
 for(let k=0;k<found.length;k++){
  const i=found[k],x=i%size,y=Math.floor(i/size);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const nx=x+dx,ny=y+dy,j=ny*size+nx;
   if(nx>=0&&nx<size&&ny>=0&&ny<size&&!seen.has(j)&&accept(j)){seen.add(j);found.push(j);}
  }
 }
 return found;
}
function grainSelection(puzzle,source,index,single=false){
 if(!puzzle||!Number.isInteger(index)||index<0)return null;
 const target=grainTarget(puzzle);
 if(source==="board"){
  const color=puzzle.board[index];
  if(color===undefined||color===-1||color===target[index])return null;
  return {source,color,indices:single?[index]:puzzle.board.map((v,i)=>v===color&&target[i]!==color?i:-1).filter(i=>i!==-1)};
 }
 if(source==="shelf"){
  const color=puzzle.shelf[index];if(color===undefined)return null;
  return {source,color,indices:single?[index]:puzzle.shelf.map((v,i)=>v===color?i:-1).filter(i=>i!==-1)};
 }
 return null;
}
function grainDispatch(farm,puzzle,count,designation){
 const room=production.outputRooms(farm,puzzle.product,"pantry",false),market=Math.min(count,room.market);
 const grade=puzzle.grade==="standard"?"premium":puzzle.grade;
 rules.artisan.put(farm,"market",puzzle.product,designation,grade,market);
 rules.artisan.put(farm,"holding",puzzle.product,designation,grade,count-market);
 const award=rules.artisan.complete(farm,"mill");
 farm.artisan.professions.mill.products+=count;
 return {count,market,holding:count-market,grade,designation,xp:award.xp};
}
function moveGrainJewels(farm,source,index,destination,at,single=false){
 const puzzle=farm.bakery.grainPuzzle,selection=grainSelection(puzzle,source,index,single);
 if(!selection)return fail("Select an unsorted jewel.");
 if(farm.business.suspended.mill||rules.operations.condition(farm,"mill").broken)return fail("Resume or service the Grain Mill first.");
 const target=grainTarget(puzzle),{color,indices}=selection;
 let count=0,arrivals=[];
 if(destination==="shelf"&&source==="board"){
  count=Math.min(indices.length,grainProgress(puzzle).capacity-puzzle.shelf.length);
  if(!count)return fail("Shelf full. Place jewels into matching empty cells.");
  for(const i of indices.slice(0,count)){puzzle.board[i]=-1;arrivals.push(puzzle.shelf.length);puzzle.shelf.push(color);}
 }else if(destination==="board"){
  if(puzzle.board[at]!==-1||target[at]!==color)return fail("Tap a matching empty socket.");
  const cells=single?[at]:[at,...target.map((v,i)=>i!==at&&v===color&&puzzle.board[i]===-1?i:-1).filter(i=>i!==-1)];
  count=Math.min(indices.length,cells.length);
  if(!count)return fail("Find empty spaces of the same color.");
  const moved=indices.slice(0,count);
  if(source==="board")for(const i of moved)puzzle.board[i]=-1;
  else {const remove=new Set(moved);puzzle.shelf=puzzle.shelf.filter((_,i)=>!remove.has(i));}
  arrivals=cells.slice(0,count);for(const i of arrivals)puzzle.board[i]=color;
 }else return fail("Choose the board or shelf.");
 // Resolve every available conveyor match before calculating colour rewards.
 const openings=new Map(),returns=new Map();
 for(let i=0;i<target.length;i++)if(puzzle.board[i]===-1){
  const c=target[i];
  if(!openings.has(c))openings.set(c,[]);
  openings.get(c).push(i);
 }
 puzzle.shelf=puzzle.shelf.filter((c,slot)=>{
  const cells=openings.get(c);
  if(!cells?.length)return true;
  const cell=cells.pop();
  puzzle.board[cell]=c;
  if(!returns.has(c))returns.set(c,{color:c,source:"shelf",destination:"board",departures:[],arrivals:[]});
  const trip=returns.get(c);
  trip.departures.push(slot);
  trip.arrivals.push(cell);
  return false;
 });
 const paid=puzzle.rewardedColors??=[],rewards=[];
 for(const c of grainCompletedColors(puzzle))if(!paid.includes(c)){
  paid.push(c);rewards.push(grainDispatch(farm,puzzle,puzzle.count,"signature"));
 }
 const message=rewards.length?"Color complete! "+rewards.reduce((n,r)=>n+r.market,0)+" premium units sent to market"+(rewards.some(r=>r.holding)?" · Overflow in delivery bay":"")+" · +"+rewards.reduce((n,r)=>n+r.xp,0)+" XP":"";
 return {ok:true,count,message,rewards,grainMove:{color,source,destination,departures:indices.slice(0,count),arrivals,returns:[...returns.values()]}};
}
function finishGrainPuzzle(farm){
 const puzzle=farm.bakery.grainPuzzle;
 if(!puzzle||grainProgress(puzzle).matched!==puzzle.board.length||puzzle.shelf.length)return fail("Complete the artwork first.");
 if(farm.business.suspended.mill||rules.operations.condition(farm,"mill").broken)return fail("Resume or service the Grain Mill first.");
 const artisan=grainDispatch(farm,puzzle,puzzle.count*3,"master");
 artisan.message="Super batch: "+artisan.count+" Master’s Edition units · +"+artisan.xp+" XP"+(artisan.holding?" · Overflow in delivery bay":"");
 const completed=farm.bakery.grainGallery??=[];
 const unlocked=puzzle.size>=24&&!completed.includes(puzzle.art)&&puzzle.art===completed.length;
 if(unlocked)completed.push(puzzle.art);
 const name=puzzle.size===48?FAIRY_GALLERY[puzzle.art].name:puzzle.size===24?GRAIN_GALLERY[puzzle.art].name:"Mosaic";
 const next=unlocked&&completed.length<FAIRY_GALLERY.length;
 delete farm.bakery.grainPuzzle;rules.operations.use(farm,"mill",2);
 rules.economy?.produce(farm,"mill",artisan.count);
 return {ok:true,type:"processed",facility:"mill",product:puzzle.product,count:artisan.count,artisan,message:name+" complete! "+artisan.message+(next?" · New artwork unlocked!":""),artwork:name,unlocked:next};
}
function sandYield(level,base,paid=null){
 const bins=level.containers,colors=new Set(),pending=new Set();
 let full=0;
 for(let i=0;i<bins.length;i++){
  colors.add(bins[i].color);
  if(!paid||paid.includes(i))full++;
  else pending.add(bins[i].color);
 }
 const perBin=Math.max(1,base-4),bonus=full*perBin+(colors.size-pending.size)*base;
 return {perBin,bonus,total:bonus+base*3};
}
function creditSand(farm,job,puzzle){
 const paid=job.sandPaid??=[];
 const before=paid.length;
 for(const bin of puzzle.containers){
  if(puzzle.filled[bin.id]===bin.capacity&&!paid.includes(bin.id))paid.push(bin.id);
 }
 if(before===paid.length)return;
 const earned=sandYield(puzzle,job.count,paid).bonus;
 const count=earned-sandYield(puzzle,job.count,paid.slice(0,before)).bonus;
 const plan=production.distributionQuote(farm,"sugar",count,job.destination,false);
 if(plan.next)farm.production.splitNext.sugar=true;else delete farm.production.splitNext.sugar;
 const overflow=count-plan.storage-plan.market;
 for(const [place,n] of [["pantry",plan.storage],["market",plan.market],["holding",overflow]]){
  rules.artisan.put(farm,place,"sugar","signature",job.grade||"standard",n);
 }
 const row=farm.artisan.professions.sugarworks??=rules.artisan.entry(farm,"sugarworks");
 row.products+=count;
 job.sandBonus=earned;
}
function collectionCount(job){return job.sand&&job.product==="sugar"?job.count*3:job.count;}
function startSandBatch(farm,destination="split",handmade=false){
 const site=farm.bakery.factories.sugarworks;
 if(site.jobs.length)return fail("Finish or collect the current batch first.");
 if(!sand)return fail("Sand workshop unavailable.");
 const result=startProcess(farm,"sugar",undefined,true,undefined,destination,handmade);
 if(!result.ok)return result;
 const job=result.job;
 const progress=farm.bakery.sandProgress;
 job.sand=sand.create(0,sand.upcoming(progress.completed).id);
 progress.destination=job.destination;
 delete progress.receipt;
 job.heat=true;delete farm.production.staged.sugarworks;
 return {...result,message:"Refining batch started."};
}
function recoverSandBatch(farm){
 const job=farm.bakery.factories.sugarworks.jobs[0];
 if(!job||!sand)return fail("No paid Sugarworks batch to recover.");
 if(job.sand&&sand.engine(job.sand))return {ok:true,action:"sand-resume"};
 if(job.ready||job.handcrafted&&job.dueAt<=farm.bakery.clock){
  // A finished batch is never rerolled; its output and original grade remain collectible.
  delete job.sand;
  return {ok:true,action:"sand-recover-finished",message:"Finished batch retained. Collect it normally."};
 }
 if(sandWorkBlocked(farm))return fail("Resume or service the Sugarworks first.");
 const progress=farm.bakery.sandProgress;
 job.sand=sand.create(0,sand.upcoming(progress.completed).id);
 job.manual=true;job.heat=true;
 delete job.waitingHeat;delete progress.receipt;
 progress.destination=job.destination;
 return {ok:true,action:"sand-recover",message:"Paid batch resumed at the sand table. No additional ingredients or gold used."};
}
function sandWorkBlocked(farm){
 return farm.business.suspended.sugarworks||rules.operations.condition(farm,"sugarworks").broken;
}
function sandAction(farm,verb,id){
 const job=farm.bakery.factories.sugarworks.jobs[0];
 if(!job?.sand||!sand)return fail("Start a sand batch first.");
 const puzzle=sand.engine(job.sand);
 if(!puzzle)return recoverSandBatch(farm);
 if(puzzle.status==="won")return fail("This artwork is already complete.");
 if(verb==="normal")return fail("Finish the paid batch at the sand table.");
 if(sandWorkBlocked(farm))return fail("Resume or repair the Sugarworks first.");
 if(!sand.decide(job.sand,verb,id))return fail("That container cannot enter the conveyor right now.");
 return {ok:true,action:"sand-"+verb};
}
function stepSandBatch(farm,job){
 if(farm.bakery.factories.sugarworks.jobs[0]!==job||!job.sand||sandWorkBlocked(farm))return false;
 const run=job.sand,puzzle=sand.engine(run);
 if(!puzzle||puzzle.status!=="running")return false;
 const changed=sand.step(run);
 creditSand(farm,job,puzzle);
 if(puzzle.status==="won"){
  job.handcrafted=true;
  if(!run.retries&&(!job.grade||job.grade==="standard"))job.grade="premium";
  job.startedAt=farm.bakery.clock;job.dueAt=job.startedAt+1;
 }
 return changed;
}
function needsHeat(farm,job){
 return job?.heat===false&&(job.waitingHeat||farm.bakery.clock>=job.startedAt+(job.dueAt-job.startedAt)*.44);
}
function heatFactory(farm){
 const job=farm.bakery.factories.sugarworks.jobs[0];
 if(!needsHeat(farm,job)||farm.business.suspended.sugarworks||rules.operations.condition(farm,"sugarworks").broken)return fail("Wait for the juice and a working heater.");
 job.heat=true;
 if(job.manual&&!job.operator)job.handcrafted=true;
 return {ok:true,message:"Heating the cane juice."};
}
function factoryCollectionBlockers(farm,id,jobId){
 const jobs=farm.bakery.factories[id]?.jobs;
 const job=jobId===undefined?jobs?.[0]:jobs?.find(job=>job.id===jobId);
 if(!job)return ["No batch queued"];
 if(job.sand&&sand&&sand.engine(job.sand)?.status!=="won")return ["Finish the sand puzzle first"];
 if(job.dueAt>farm.bakery.clock||!job.ready)return ["Wait for the finished batch"];
 const room=production.isConfectionery(job.product)?production.confectioneryRoom(farm,job.product,false):production.outputRooms(farm,job.product,"pantry",false),free=room.storage+room.market+(room.reserve||0);
 const required=collectionCount(job);
 return free<required?["Pantry and market need "+(required-free)+" more spaces"]: [];
}
function collectProcess(farm,id,jobId){
 const building=farm.bakery.factories[id],index=jobId===undefined?0:building?.jobs.findIndex(job=>job.id===jobId),job=building?.jobs[index];
 const blockers=factoryCollectionBlockers(farm,id,jobId);
 if(blockers.length)return fail(blockers.join(" · "));
 building.jobs.splice(index,1);
 const count=collectionCount(job);
 const grade=job.grade||"standard";
 const room=production.isConfectionery(job.product)?production.confectioneryRoom(farm,job.product,false):production.outputRooms(farm,job.product,"pantry",false);
 const artisan=job.handcrafted?rules.artisan.finish(farm,id,job.product,count,grade,"pantry",
  {route:job.destination||"pantry",bonusRoom:room.storage+room.market+(room.reserve||0)-count}):null;
 const delivery=artisan||production.distribute(farm,job.product,count,qty=>({[grade]:qty}),"pantry",job.destination||"pantry",false);
 if(id==="sugarworks"&&job.sand&&sand){
  const progress=farm.bakery.sandProgress;
  progress.completed++;
  progress.destination=job.destination;
  progress.receipt={bonus:job.sandBonus||0,art:sand.levelFor(job.sand).id,pantry:delivery.storage,market:delivery.market,grade:artisan?.grade||grade,...(artisan&&{designation:artisan.designation,xp:artisan.xp})};
 }
 return {ok:true,type:"processed",facility:id,product:job.product,count:artisan?.count||job.count,
  artisan,message:artisan?.message||`${job.count} ${INGREDIENTS[job.product].name.toLowerCase()} stored.`};
}
function qualificationName(id){return RECIPES[id]?.name||INGREDIENTS[id]?.name||id;}
function tickFactories(farm,events,elapsed,activeDepartment){
 for(const [id,building] of Object.entries(farm.bakery.factories)){
  if(farm.business.suspended[id]||rules.operations.condition(farm,id).broken){
   for(const job of building.jobs)if(!job.ready){job.startedAt+=elapsed;job.dueAt+=elapsed;}
   continue;
  }
  const front=building.jobs[0];
  if(id==="sugarworks"&&front?.sand&&sand&&sand.engine(front.sand)?.status!=="won"){
   for(const job of building.jobs){job.startedAt+=elapsed;job.dueAt+=elapsed;}
   continue;
  }
  if(id==="sugarworks"&&needsHeat(farm,front)){
   const operatorId=operator(farm,id,front.product,true);
   if(activeDepartment!==id&&operatorId){front.heat=true;rules.operations.noteAction(farm,"bakery:"+operatorId,"Heated a sugar batch");}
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
   const staffed=operator(farm,id,job.product,true)||operator(farm,id,"");
   if(!job.sand&&(activeDepartment===id||job.manual&&!staffed))break;
   const result=collectProcess(farm,id);
   if(!result.ok)break;
   if(staffed&&!job.sand)rules.operations.noteAction(farm,"bakery:"+staffed,"Collected "+qualificationName(job.product));
   events.push(result);
   if(rules.operations.condition(farm,id).broken)break;
  }
 }
}

function qualifiedPermanentWorkers(farm,facility,topic,level){
 const ops=rules.operations,qualified=new Set();
 const include=record=>{
  if(record?.identity&&(record.levels?.[topic]||0)>=level){
   qualified.add(record.identity);
  }
 };
 for(const row of ops.roster(farm)){
  if(ops.department(row.key)!==facility)continue;
  if(row.worker.hired)include(ops.person(farm,row.key));
  for(const record of Object.values(farm.operations.workforce.extra[row.key]||{})){
   if(record.hired&&!record.until)include(record);
  }
 }
 return qualified.size;
}

function premiumRecipeRequirements(farm,spec){
 const progression=spec.progression;
 if(!progression)return [];
 const requirements=[],artisan=rules.artisan;
 const minimum=(id,label,current,target,instruction)=>{
  requirements.push({
   id,label,current,target,met:current>=target,
   message:instruction||`${label}: ${current} / ${target} required.`
  });
 };
 const mastery=(id,label,xp,target)=>{
  const current=artisan.rank(xp);
  requirements.push({
   id,label,current,target,met:current>=target,
   currentLabel:artisan.RANKS[current-1],
   targetLabel:artisan.RANKS[target-1],
   message:id==="artisanRank"?`Complete activities across the estate that award Artisan experience until you reach ${artisan.RANKS[target-1]}.`:`Complete activities in ${label} that award profession experience until you reach ${artisan.RANKS[target-1]}.`
  });
 };
 if(progression.population){
  minimum("population","Estate residents",
   rules.neighborhood.demand(farm).people,progression.population,`Increase the estate population to ${progression.population} residents. Build housing and move employee households into Willow Lane. Commuting households do not count.`);
 }
 if(progression.artisanRank){
  mastery("artisanRank","Overall Artisan Mastery",
   farm.artisan.xp,progression.artisanRank);
 }
 for(const [id,target] of Object.entries(progression.professionRanks||{})){
  mastery("professionRank:"+id,artisan.PROFESSIONS[id].name,
   artisan.entry(farm,id).xp,target);
 }
 for(const id of progression.recipes||[]){
  const valid=Object.hasOwn(RECIPES,id);
  const name=valid?RECIPES[id].name:id;
  requirements.push({
   id:"recipe:"+id,
   label:"Unlock "+name,
   met:valid&&farm.bakery.licenses[id]===true,
   message:valid?`Unlock the ${name} recipe first.`:
    `Invalid prerequisite recipe: ${id}.`
  });
 }
 for(const requirement of progression.discoveries||[]){
  const {facility,product}=requirement;
  const creamery=facility==="creamery";
  const confection=facility==="chocolateFactory";
  const valid=creamery?Object.hasOwn(dairyCatalog.products,product):
   confection&&Object.hasOwn(confectionery.PRODUCTS,product);
  const name=INGREDIENTS[product]?.name||product;
  requirements.push({
   id:"discovery:"+facility+":"+product,
   label:"Discover "+name,
   met:Boolean(valid&&(creamery?dairyCatalog.unlocked(farm,product):
    confectionery.unlocked(farm,product))),
   message:valid?(creamery?
    `Visit the Creamery and select Play Creamery Drop or Resume Creamery Drop. Drop and merge dairy products until you discover ${name}. If the equipment is broken or the workshop is paused, restore operations first.`:
    `Visit Confectionery Works and open the Merge table. Merge products until you discover ${name}.`):
    `Invalid discovery requirement: ${facility}/${product}.`
  });
 }
 for(const requirement of progression.services||[]){
  const {id,level,capacity}=requirement;
  const service=rules.neighborhood.serviceInfo(farm,id);
  if(level!==undefined){
   minimum("serviceLevel:"+id,service.name+" level",
    service.tier,level,`Visit ${service.name} in community management. Build or upgrade the facility to Level ${level}.`);
  }
  if(capacity!==undefined){
   minimum("serviceCapacity:"+id,service.name+" installed capacity",
    service.capacity,capacity,`Upgrade and expand ${service.name} until its installed capacity reaches at least ${capacity}.`);
  }
 }
 for(const requirement of progression.workforce||[]){
  const {facility,topic,level,count}=requirement;
  const ops=rules.operations;
  const current=qualifiedPermanentWorkers(farm,facility,topic,level);
  minimum(
   "workforce:"+facility+":"+topic+":"+level,
   `${ops.BUSINESS[facility]||facility} · ${ops.SKILLS[topic]||topic} Level ${level} employees`,
   current,count,`Hire or retain at least ${count} permanent employees at ${ops.BUSINESS[facility]||facility}. Train them in ${ops.SKILLS[topic]||topic} to Level ${level} or higher. Temporary cover and unfinished training do not count.`
  );
 }
 for(const [id,target] of Object.entries(progression.competencies||{})){
  minimum("competency:"+id,artisan.PROFESSIONS[id].name+" competency",
   artisan.entry(farm,id).level,target,`Open Artisan Mastery and select ${artisan.PROFESSIONS[id].name}. Complete the required mentorship lessons and practice batches until competency Level ${target} is reached.`);
 }
 return requirements;
}
function recipeRequirements(farm,id){
 if(!Object.hasOwn(RECIPES,id))return [];
 const spec=RECIPES[id];
 const requirements=[
  {id:"bakeryLevel",label:"Bakery level",current:farm.bakery.level,
   target:spec.level,met:farm.bakery.level>=spec.level,
   message:`Build ${BAKERY_TIERS[spec.level].name} first.`},
  {id:"licence",label:"Recipe not already unlocked",
   met:!farm.bakery.licenses[id],
   message:"This recipe is already unlocked."}
 ];
 if(spec.requiresDairy){
  requirements.push({
   id:"dairyDiscovery",label:"Discover "+INGREDIENTS[spec.requiresDairy].name,
   met:dairyCatalog.unlocked(farm,spec.requiresDairy),
   message:"Discover "+INGREDIENTS[spec.requiresDairy].name+" in Creamery Drop first."
  });
 }
 requirements.push(...premiumRecipeRequirements(farm,spec));
 requirements.push({
  id:"gold",label:"Licence funds",current:farm.coins,
  target:spec.licensePrice+rules.seedReserve(farm),
  met:enoughCoins(farm,spec.licensePrice),
  message:`Save ${spec.licensePrice+rules.seedReserve(farm)} gold for the recipe.`
 });
 return requirements;
}
function canUnlockRecipe(farm,id){
 return Object.hasOwn(RECIPES,id)&&recipeRequirements(farm,id).every(requirement=>requirement.met);
}
function unlockRecipe(farm,id){
 if(!Object.hasOwn(RECIPES,id))return fail("Choose a recipe to unlock.");
 const spec=RECIPES[id];
 const blocker=recipeRequirements(farm,id).find(requirement=>!requirement.met);
 if(blocker)return fail(blocker.message);
 rules.recordCoins(farm,-spec.licensePrice,"expenses",{label:"Recipe licence · "+spec.name,product:id});
 farm.bakery.licenses[id]=true;
 return {ok:true,action:"unlockRecipe",recipe:id,spent:spec.licensePrice,message:`${spec.name} recipe unlocked.`};
}
function hasProductSpace(farm,id){
 const state=farm.bakery;
 const waiting=state.jobs.filter(job=>job.recipe===id).length;
 return (state.products[id]||0)+rules.artisan.total(farm,"baked",id)+(waiting+1)*RECIPES[id].yield<=finishedCapacity(farm,id);
}
function recipeInputs(id){
 if(!Object.hasOwn(RECIPES,id))return [];
 const recipe=RECIPES[id];
 return [["market",recipe.crops],["pantry",recipe.ingredients]].flatMap(([from,items])=>
  Object.entries(items).map(([resource,qty])=>({id:resource,qty,from})));
}
// Plain butter varieties are interchangeable at farm-unit scale; savoury butters and ghee are not.
const BUTTER_VARIANTS=["butter","saltedButter","seaSaltButter","culturedButter","whippedButter"];
const compatibleButter=input=>input.from==="pantry"&&input.id==="butter";
const ingredientVariants=input=>compatibleButter(input)?BUTTER_VARIANTS:[input.id];
function ingredientPlan(farm,recipe,input,preferHandmade=false,allowHandmade=true){
 const variants=ingredientVariants(input);
 const ordinary=variants.map(id=>({id,from:input.from,count:trade.ingredientAvailable(farm,recipe,input.from,id)}))
  .filter(p=>p.count>0)
  .sort((a,b)=>Number(b.id==="butter")-Number(a.id==="butter")||production.unit(a.id)-production.unit(b.id));
 const artisan=allowHandmade?variants.flatMap(id=>(production.isConfectionery(id)?[input.from]:["pantry","market","reserve"]).flatMap(from=>
  rules.artisan.lots(farm,from,id).map(lot=>({...lot,from,handmade:true}))))
  .sort((a,b)=>Number(b.from===input.from)-Number(a.from===input.from)||rules.artisan.price(a,1)-rules.artisan.price(b,1)):[];
 const candidates=preferHandmade?[...artisan,...ordinary]:[...ordinary,...artisan];
 let left=input.qty;const picks=[];
 for(const p of candidates){
  const count=Math.min(left,p.count);
  if(count)picks.push({...p,count});
  left-=count;if(!left)break;
 }
 return {available:candidates.reduce((sum,p)=>sum+p.count,0),picks};
}
function handcraftedPiece(p){
 return {id:p.id,from:p.from,lot:{[p.grade]:p.count},designation:p.designation,grade:p.grade,...(p.bonus?{bonus:p.bonus}:{})};
}
function takeIngredientPlan(farm,recipe,plan,best){
 const lot={},pieces=[];
 for(const p of plan.picks){
  let piece;
  if(p.handmade){
   rules.artisan.take(farm,p.from,p.code,p.count);
   piece=handcraftedPiece(p);
  }else{
   const material=takeRecipeIngredient(farm,recipe,{from:p.from,id:p.id,qty:p.count},best);
   piece={id:p.id,from:p.from,lot:material.lot,...(Object.keys(material.portion).length?{reserved:{key:farm.bakery.trade.advance.key,lot:material.portion}}:{})};
  }
  production.merge(lot,piece.lot);pieces.push(piece);
 }
 return {lot,pieces};
}
function heldIngredient(farm,from,id){
 const prep=farm.bakery?.prep;
 const held=trade.heldSpace(farm,from,id);
 return !prep?held:recipeInputs(prep.recipe).reduce((sum,input,index)=>
  sum+(!prep.added.includes(index)?0:prepPieces(prep,input,index).reduce((n,p)=>
   n+(p.from===from&&p.id===id?production.sum(p.lot):0),0)),held);
}
function cancelPrep(farm){
 const prep=farm.bakery.prep;
 if(!prep)return false;
 const inputs=recipeInputs(prep.recipe);
 for(const index of prep.added){
  const {id,qty,from}=inputs[index],stock=from==="pantry"?farm.bakery.pantry:farm.market.stock;
  const pieces=prep.materials?.[index];
  if(pieces){
   for(const p of pieces){
    const count=production.sum(p.lot);
    if(p.designation){rules.artisan.put(farm,p.from,p.id,p.designation,p.grade,count,p.bonus);continue;}
    const lot={...p.lot};let returned=0;
    if(p.reserved&&trade.restoreHold(farm,p.reserved.key,prep.recipe,p.from,p.id,p.reserved.lot)){
     returned=production.sum(p.reserved.lot);for(const [grade,n] of Object.entries(p.reserved.lot))lot[grade]-=n;
    }
    if(count>returned){const actual=production.stock(farm,p.from);actual[p.id]=(actual[p.id]||0)+count-returned;production.add(farm,p.from,p.id,lot);}
   }
   continue;
  }
  const handcrafted=prep.handcrafted?.[index];
  if(handcrafted){rules.artisan.put(farm,handcrafted.location,id,handcrafted.designation,handcrafted.grade,qty);continue;}
  const reserved=prep.reserved?.[index],lot={...(prep.lots?.[index]||{standard:qty})};
  let returned=0;
  if(reserved&&trade.restoreHold(farm,reserved.key,prep.recipe,from,id,reserved.lot)){
   returned=production.sum(reserved.lot);
   for(const [grade,count] of Object.entries(reserved.lot))lot[grade]-=count;
  }
  if(qty>returned){stock[id]=(stock[id]||0)+qty-returned;production.add(farm,from,id,lot);}
 }
 farm.bakery.prep=null;
 return true;
}
function takeRecipeIngredient(farm,recipe,{from,id,qty},best){
 const portion=trade.useHeld(farm,recipe,from,id,qty,best);
 const remaining=qty-production.sum(portion),lot={...portion};
 if(remaining){
  production.merge(lot,trade.takeIngredient(farm,from,id,remaining,best));
 }
 return {lot,portion};
}
const recipeStock=(farm,recipe,input)=>ingredientPlan(farm,recipe,input).available;
const manualRecipeStock=(farm,recipe,input,preferHandmade=false)=>ingredientPlan(farm,recipe,input,preferHandmade).available;
const recipeHasInputs=(farm,recipe,manual=false)=>recipeInputs(recipe).every(input=>(manual?manualRecipeStock(farm,recipe,input):recipeStock(farm,recipe,input))>=input.qty);
function prepareIngredient(farm,recipe,index,best=false,handmade=false){
 const input=recipeInputs(recipe)[index],prep=farm.bakery.prep;
 if(!input||!farm.bakery.licenses[recipe]||prep&&(prep.recipe!==recipe||prep.added.includes(index)))return fail("Choose an ingredient for this batch.");
 const plan=ingredientPlan(farm,recipe,input,handmade);
 if(plan.available<input.qty)return fail("This ingredient is out of stock.");
 const material=takeIngredientPlan(farm,recipe,plan,best);
 const draft=farm.bakery.prep??={recipe,added:[],mixed:false,stirs:0};
 draft.added.push(index);
 (draft.materials??={})[index]=material.pieces;
 (draft.lots??={})[index]=material.lot;
 return {ok:true,action:"addIngredient",message:"Added "+material.pieces.map(p=>
  production.sum(p.lot)+" "+(rules.CROPS[p.id]||INGREDIENTS[p.id]).name).join(", ")+"."};
}
function mixPrep(farm){
 const prep=farm.bakery.prep;
 if(!prep||prep.mixed||prep.added.length!==recipeInputs(prep.recipe).length)return fail("Add all ingredients first.");
 // Keep the old completed value readable by older clients and in existing drafts.
 prep.stirs=LEGACY_MIX_TAPS;
 prep.mixed=true;
 return {ok:true,action:"mixPrep",complete:true};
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
function canBake(farm,id,automated=false){
 if(!Object.hasOwn(RECIPES,id))return false;
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 return !!tier&&state.licenses[id]===true&&freeOvens(farm).length>0&&
  hasProductSpace(farm,id)&&recipeHasInputs(farm,id,!automated)&&(automated?farm.coins>=spec.bakeFee:enoughCoins(farm,spec.bakeFee));
}
function bakeDuration(farm,id,slot=freeOvens(farm)[0]??0,worker=""){
 const spec=RECIPES[id],tier=BAKERY_TIERS[farm.bakery.level];
 return Math.round(spec.bakeMs*(tier?.bakeMultiplier||1)*rules.operations.efficiency(farm,"oven:"+slot)*
  rules.operations.efficiency(farm,"bakery")*(worker?speedForSkill(farm,worker,id)*
   Math.max(.85,1+(rules.operations.trainedRate(farm,worker)-1)*.45):1));
}
function artisanIngredientBonus(id,grade,designation,count){
 if(!designation||!count)return 0;
 const ordinary=production.proceeds(id,{[grade]:count});
 return Math.ceil(ordinary*(rules.artisan.DESIGNATIONS[designation].multiplier-1)*1.2);
}
function pieceValue(p){
 const count=production.sum(p.lot);
 return {value:p.designation?rules.artisan.price({id:p.id,grade:p.grade,designation:p.designation,count,bonus:p.bonus}):production.proceeds(p.id,p.lot),bonus:artisanIngredientBonus(p.id,p.grade,p.designation,count)};
}
function prepPieces(prep,input,index){
 if(prep.materials?.[index])return prep.materials[index];
 const a=prep.handcrafted?.[index];
 return [{id:input.id,from:a?.location||input.from,lot:prep.lots?.[index]||{standard:input.qty},...(a?{designation:a.designation,grade:a.grade}:{})}];
}
function previewRegular(farm,recipe,input,best){
 const held=production.allocate(trade.ingredientHold(farm,recipe,input.from,input.id)||{},input.qty,"standard",best);
 const rest=input.qty-production.sum(held);
 const grades=input.from==="market"?production.availableMarket(farm,input.id):production.grades(farm,input.from,input.id);
 const lot={...held};production.merge(lot,production.allocate(grades,rest,"standard",best));return lot;
}
function bakeryValuePreview(farm,recipe,best=false,handmade=false){
 const spec=RECIPES[recipe];if(!spec)return null;
 const prep=farm.bakery.prep?.recipe===recipe?farm.bakery.prep:null;
 const grades={};let value=0,bonus=0,complete=true;
 for(const [index,input] of recipeInputs(recipe).entries()){
  let pieces;
  if(prep?.added.includes(index))pieces=prepPieces(prep,input,index);
  else{
   const plan=ingredientPlan(farm,recipe,input,handmade);
   pieces=plan.picks.map(p=>p.handmade?handcraftedPiece(p):{id:p.id,lot:previewRegular(farm,recipe,{from:p.from,id:p.id,qty:p.count},best)});
  }
  if(pieces.reduce((n,p)=>n+production.sum(p.lot),0)<input.qty)complete=false;
  for(const p of pieces){const v=pieceValue(p);value+=v.value;bonus+=v.bonus;production.merge(grades,p.lot);}
 }
 const row=rules.artisan.entry(farm,"bakery"),rank=rules.artisan.rank(row.xp),designation=rank>=8&&row.level>=rules.artisan.MASTER_COMPETENCY?"master":"signature";
 let grade=production.recipeGrade(farm,grades,"",recipe);if(rank>=3&&grade==="standard")grade="premium";
 const capacity=Math.max(0,finishedCapacity(farm,recipe)-(farm.bakery.products[recipe]||0)-rules.artisan.total(farm,"baked",recipe)-spec.yield);
 const count=spec.yield+(rank>=5?Math.max(0,Math.min(capacity,Math.floor((row.remainder+spec.yield)/rules.artisan.YIELD_STEPS))):0);
 const base=rules.artisan.price({id:recipe,designation,grade,count}),extra=bonus?Math.ceil(bonus/count)*count:0;
 return {complete,value,bonus:extra,base,sale:base+extra,fee:spec.bakeFee,net:base+extra-value-spec.bakeFee,count,grade,designation};
}
function bake(farm,id,now=Date.now(),requestedSlot,prepared=false,worker=""){
 if(!Object.hasOwn(RECIPES,id))return fail("Choose a recipe to bake.");
 const state=farm.bakery,spec=RECIPES[id],tier=BAKERY_TIERS[state.level];
 if(!tier||!state.licenses[id])return fail("Unlock this recipe first.");
 if(state.jobs.length>=tier.slots)return fail("The ovens are full.");
 const free=freeOvens(farm),slot=requestedSlot??free[0];
 if(!free.includes(slot))return fail("Choose a working, empty oven.");
 if(!hasProductSpace(farm,id))return fail("Sell some baked goods to make room.");
 if(!prepared&&!recipeHasInputs(farm,id))return fail("Bring the listed farm crops to the market and fill the pantry first.");
 if(worker?farm.coins<spec.bakeFee:!enoughCoins(farm,spec.bakeFee))return fail(`Save ${spec.bakeFee+rules.seedReserve(farm)} gold to start the batch.`);
 const inputs={};let ingredientBonus=0;
 if(prepared){
  for(const [index,input] of recipeInputs(id).entries()){
   production.merge(inputs,state.prep.lots?.[index]||{standard:input.qty});
   for(const p of prepPieces(state.prep,input,index))ingredientBonus+=pieceValue(p).bonus;
  }
  state.prep=null;
  }else for(const input of recipeInputs(id)){
  const best=farm.bakery.trade.advance?.reserve&&farm.bakery.trade.advance.minimum==="premium";
  const material=takeIngredientPlan(farm,id,ingredientPlan(farm,id,input),best);
  for(const p of material.pieces||[])ingredientBonus+=pieceValue(p).bonus;
  production.merge(inputs,material.lot);
 }
 const grade=production.recipeGrade(farm,inputs,worker,id);
 rules.recordCoins(farm,-spec.bakeFee,"expenses",{category:"supplies",label:"Bake · "+spec.name,product:id});
 const job={id:state.nextJobId++,recipe:id,slot,ovenLevel:state.level,startedAt:state.clock,dueAt:state.clock+bakeDuration(farm,id,slot,worker)};
 if(requestedSlot!==undefined)job.manual=true;
 if((prepared||ingredientBonus)&&!worker||ingredientBonus)job.handcrafted=true;
 if(ingredientBonus)job.ingredientBonus=ingredientBonus;
 if(worker==="bakery:baker")job.operator={name:staffName(farm,"baker"),inputs:recipeInputs(id).map(input=>input.from+":"+input.id)};
 if(grade!=="standard")job.grade=grade;
 state.jobs.push(job);rules.regional?.queued(farm,id,spec.yield);
 rules.economy?.produce(farm,"bakery",spec.yield);
 return {ok:true,action:"bake",job,recipe:id,spent:spec.bakeFee,message:`${spec.name} is in the oven.`};
}
function placeBake(farm,id,slot){return bake(farm,id,Date.now(),slot);}
function ovenWindow(state,job){
 return OVEN_WINDOWS[Math.min(job?.ovenLevel||state.level,OVEN_WINDOWS.length-1)]||OVEN_WINDOWS[1];
}
function finishBake(farm,job){
 const state=farm.bakery,recipe=RECIPES[job.recipe],stage=bakeStage(state,job);
 const count=stage.label==="Overbaked"?Math.max(1,Math.floor(recipe.yield*.65)):recipe.yield;
 const grade=stage.label==="Overbaked"?"standard":job.grade||"standard";
 if(job.handcrafted){
  const artisan=rules.artisan.finish(farm,"bakery",job.recipe,count,grade,"baked",
   {ingredientBonus:job.ingredientBonus||0,advanced:stage.label!=="Overbaked",bonusRoom:finishedCapacity(farm,job.recipe)-(state.products[job.recipe]||0)-rules.artisan.total(farm,"baked",job.recipe)-count});
  if(count<recipe.yield){trade.record(farm,"waste",{units:recipe.yield-count});trade.movement(farm,job.recipe,recipe.yield-count,"oven","waste","overbaked before collection");}
  trade.movement(farm,job.recipe,artisan.count,"oven","baked","handcrafted production");
  return {ok:true,action:"unloadBake",recipe:job.recipe,count:artisan.count,slot:job.slot,artisan,message:recipe.name+" · "+artisan.message};
 }
 trade.shelf(farm,job.recipe);
 production.add(farm,"baked",job.recipe,{[grade]:count});
 state.products[job.recipe]=(state.products[job.recipe]||0)+count;
 trade.register(farm,job.recipe,count,grade);
 trade.movement(farm,job.recipe,count,"oven","baked",job.operator?"employee production":"manual production");
 if(count<recipe.yield){trade.record(farm,"waste",{units:recipe.yield-count});trade.movement(farm,job.recipe,recipe.yield-count,"oven","waste","overbaked before collection");}
 return {ok:true,action:"unloadBake",recipe:job.recipe,count,slot:job.slot,message:stage.label==="Overbaked"?
  count+" saved · Standard grade after overbaking.":recipe.name+" on the shelf."};
}
function unloadBake(farm,jobId){
 const state=farm.bakery,index=state.jobs.findIndex(job=>job.id===Number(jobId));
 if(index<0||state.jobs[index].dueAt>state.clock)return fail("Wait until the oven is ready.");
 return finishBake(farm,state.jobs.splice(index,1)[0]);
}
function bakeStage(state,job){
 const duration=Math.max(1,job.dueAt-job.startedAt);
 const progress=Math.max(0,Math.min(1,(state.clock-job.startedAt)/duration));
 const readyToTend=progress>=.35&&progress<.84&&job.dueAt-state.clock>=2000&&!job.tended;
 const window=ovenWindow(state,job),hot=job.hot||0;
 const overbaked=hot>=window.collect&&!window.shutoff;
 const holding=hot>=window.collect&&window.shutoff;
 return {readyToTend,progress,collecting:progress===1,remaining:Math.max(0,(overbaked?window.collect+window.burn:window.collect)-hot),
  window:overbaked?window.burn:window.collect,
  label:progress===1?(overbaked?"Overbaked":holding?"Held warm":"Ready"):progress<.35?"Proofing":progress>=.84?"Finishing":"Baking"};
}
function tendBake(farm,jobId){
 const state=farm.bakery,job=state.jobs.find(candidate=>candidate.id===Number(jobId));
 if(!job||!bakeStage(state,job).readyToTend)return fail("This batch does not need tending now.");
 job.tended=true;
 const savedMs=Math.min(6500,Math.round((job.dueAt-state.clock)*.28));
 job.dueAt-=savedMs;
 return {ok:true,action:"tendBake",recipe:job.recipe,job,savedMs,message:"Oven tended. This batch will finish sooner."};
}

function migrateCafeOrders(state){
 const previous=state.orders;
 state.orders=previous.flatMap(order=>{
  if(!isCafeOrder(order))return [order];
  const items=Object.fromEntries(
   Object.entries(order.items).filter(([id])=>Object.hasOwn(RECIPES,id))
  );
  if(!Object.keys(items).length)return [];
  return [orderFor(order.id,order.customer,items,order.createdAt,order.dueAt)];
 });
 return state.orders.length!==previous.length||
  state.orders.some((order,index)=>order!==previous[index]);
}
function selectOrder(state,orderId){
 const id=typeof orderId==="string"?Number(orderId):orderId;
 return state.orders.find(order=>order.id===id);
}
function canServe(farm,orderId){
 return orderQuote(farm,selectOrder(farm.bakery,orderId)).count>0;
}
function orderReward(farm,order){return trade.quoteOrder(farm,order).earned;}
// Use actual pantry and uncommitted Market stock, never duplicate inventory.

function cafeMenu(farm){return [];}
function cafeQuote(farm,order,allowArtisan=false,preferArtisan=false){
 return {picks:{},external:[],artisan:[],available:{},items:{},count:0,earned:0,complete:false};
}

function orderQuote(farm,order,preferArtisan=false){
 if(isCafeOrder(order))return cafeQuote(farm,order,true,preferArtisan);
 return preferArtisan&&artisanOrder(farm,order)||trade.quoteOrder(farm,order);
}
function artisanOrder(farm,order){
 if(!order||order.dueAt<=farm.bakery.clock)return null;
 if(isCafeOrder(order)){const q=cafeQuote(farm,order,true,true);return q.complete?q:null;}
 const picks=[],count=production.sum(order.items);
 for(const [id,n] of Object.entries(order.items)){
  const lots=rules.artisan.orderStock(farm,id,n,order.kind==="premium"?"premium":"standard","baked");
  if(lots.reduce((sum,lot)=>sum+lot.count,0)!==n)return null;
  picks.push(...lots);
 }
 return {picks,count,complete:true,items:order.items,earned:picks.reduce((sum,lot)=>sum+lot.earned,0)};
}
function serve(farm,orderId,now=Date.now(),staff="",handcrafted=false){
 const state=farm.bakery,order=selectOrder(state,orderId);
 if(!order||order.dueAt<=state.clock)return fail("This bakery customer has left.");
 const mixed=isCafeOrder(order),selected=!mixed&&handcrafted&&!staff?artisanOrder(farm,order):null;
 const quote=mixed?cafeQuote(farm,order,!staff,handcrafted&&!staff):selected||trade.quoteOrder(farm,order);
 if((!mixed&&handcrafted&&!selected)||!quote.count)return fail(mixed?"This customer needs more eligible stock.":"This customer needs more eligible baked stock.");
 if(mixed){
  for(const [id,picks] of Object.entries(quote.picks))trade.remove(farm,id,picks);
  for(const p of quote.external){const stock=production.stock(farm,p.from);production.removeGrades(farm,p.from,p.id,{[p.grade]:p.count});stock[p.id]-=p.count;if(!stock[p.id])delete stock[p.id];}
  if(quote.artisan.length)rules.artisan.orderRevenue(farm,quote.artisan);
 }else if(selected)rules.artisan.orderRevenue(farm,selected.picks);
 else {
  for(const [id,picks] of Object.entries(quote.picks))if(picks.length)trade.remove(farm,id,picks);
  if(quote.artisanPicks?.length)rules.artisan.orderRevenue(farm,quote.artisanPicks);
 }
 state.orders=state.orders.filter(candidate=>candidate!==order);
 state.nextOrderAt=Math.min(state.nextOrderAt,state.clock+6000);
 rules.notifications?.record(farm,"production","Bakery","served","Customers served",1,{tab:"customers"});
 state.sold++;
 const lines=Object.entries(quote.items).map(([id,count])=>count+" × "+orderItemName(id));
 const served={...order,items:quote.items};
 rules.recordCoins(farm,quote.earned,"revenue",{category:"bakery",label:(mixed?"Estate café order · ":selected||quote.artisanPicks?.length?"Handcrafted bakery order · ":staff?staff+" sold ":"Bakery order · ")+lines.join(", "),product:Object.keys(quote.items)[0]});
 trade.record(farm,quote.complete?"served":"partial",{gold:quote.earned,units:quote.count,customer:order.customer,
  score:quote.complete?(quote.hasOlder ? .25 : .5):.25});
 return {ok:true,action:"serveBakery",order:served,earned:quote.earned,message:`${quote.complete?"Served":"Part order for"} ${order.name} · ${quote.earned} gold`};
}
function wholesaleDetails(farm,aged=false){
 const {items,count,earned}=trade.surplus(farm,aged);
 return {items,count,earned};
}
function wholesale(farm,aged=false){
 const {items,count,earned,picks}=trade.surplus(farm,aged);
 if(!count)return fail(aged?"No older surplus is available.":"All baked goods are reserved for orders.");
 for(const [id,lots] of Object.entries(picks))trade.remove(farm,id,lots,"bakery-retail","surplus sale");
 rules.recordCoins(farm,earned,"revenue",{category:"wholesale",label:"Bakery surplus · "+count+" items"});
 trade.record(farm,"clearance",{gold:earned,units:count});
 return {ok:true,action:"wholesaleBakery",items,count,earned,
  message:`Sold ${count} surplus ${count===1?"item":"items"} · ${earned} gold`};
}

// Preserve old licenses but do not generate demand for new products before their supply chain is reachable.
function recipeSupplyReady(farm,id){
 if((farm.bakery.products[id]||0)>0||farm.bakery.jobs.some(job=>job.recipe===id))return true;
 if(id==="cornCustard")return rules.hasCrop(farm,"kiwi")||["market","reserve","logistics-warehouse"].some(from=>(production.stock(farm,from)?.kiwi||0)>=5);
 if(id==="pineappleTart")return (farm.bakery.factories.chocolateFactory.tier>0&&rules.hasCrop(farm,"cacao"))||(farm.bakery.pantry.chocolate||0)>=4;
 const recipe=RECIPES[id];
 if(recipe?.requiresCropSupply)return Object.entries(recipe.crops).every(([crop,qty])=>
  rules.hasCrop(farm,crop)||["market","reserve","logistics-warehouse"].reduce((count,from)=>
   count+(production.stock(farm,from)?.[crop]||0),0)>=qty);
 return true;
}
const DAILY_MENU_LIMIT=8;
const DAILY_THEMES=[
 {name:"Chocolate Day",match:/chocolate|brownie|ganache|cacao/i},
 {name:"Berry Day",match:/berry|strawberry|blueberry|raspberry/i},
 {name:"Orchard Day",match:/apple|cherry|peach|orange|pear|apricot|orchard/i},
 {name:"Caramel Day",match:/caramel|toffee/i},
 {name:"Creamery Day",match:/cream|cheese|mascarpone|yoghurt|yogurt/i},
 {name:"Traditional Bakery Day",match:/shortbread|scone|muffin|doughnut|cookie/i}
];

function dailyMenu(farm){
 const state=farm.bakery,day=rules.dayNumber(farm.dayClock);
 const eligible=RECIPE_IDS.filter(id=>state.licenses[id]&&recipeSupplyReady(farm,id));
 const saved=state.dailyMenu;
 if(saved?.day===day&&saved.discoveryRevision===1&&Array.isArray(saved.recipes)&&saved.recipes.length<=DAILY_MENU_LIMIT&&saved.recipes.every(id=>RECIPE_IDS.includes(id))&&saved.recipes.filter(id=>!state.licenses[id]).length<=1)return saved;

 let seed=Math.imul(day,2654435761)>>>0;
 const random=()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
 const shuffle=items=>{
  const result=[...items];
  for(let i=result.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
 };

 const themes=DAILY_THEMES.map(theme=>({
  name:theme.name,
  recipes:eligible.filter(id=>theme.match.test(id+" "+RECIPES[id].name))
 })).filter(theme=>theme.recipes.length>=3);

 const theme=themes.length&&random()<.75?
  themes[Math.floor(random()*themes.length)]:null;

 const featured=theme?shuffle(theme.recipes).slice(0,DAILY_MENU_LIMIT):[];
 const remaining=shuffle(eligible.filter(id=>!featured.includes(id)));
 const locked=RECIPE_IDS.filter(id=>!state.licenses[id]);
  const attainable=locked.filter(id=>
   recipeRequirements(farm,id).every(item=>
    item.met||item.id==="gold"||item.id==="licence"
   )
  );
  const levelEligible=locked.filter(id=>RECIPES[id].level<=state.level);
  const discoveryPool=attainable.length?attainable:
   levelEligible.length?levelEligible:locked;
  const discovery=shuffle(discoveryPool)[0];
  const recipes=[...featured,...remaining].slice(
   0,DAILY_MENU_LIMIT-(discovery?1:0)
  );
  if(discovery)recipes.push(discovery);

 state.dailyMenu={day,theme:theme?.name||"Baker's Selection",recipes,discoveryRevision:1};
 return state.dailyMenu;
}

function menuRecipes(farm){
 return dailyMenu(farm).recipes.filter(id=>farm.bakery.licenses[id]);
}

function menuCommitments(farm,id){
 const state=farm.bakery;
 return state.orders.some(order=>order.dueAt>state.clock&&order.items[id]>0)||
  Boolean(state.trade.advance?.accepted&&state.trade.advance.items[id]>0);
}

function walkInCommitments(farm){
 const held=Object.create(null);
 for(const order of farm.bakery.orders)if(order.dueAt>farm.bakery.clock)
  for(const [recipe,n] of Object.entries(order.items))held[recipe]=(held[recipe]||0)+n;
 return held;
}
function protectedBakes(farm,recipe){
 const advance=farm.bakery.trade.advance;
 const advanceNeed=advance?.reserve?Math.max(0,(advance.items[recipe]||0)-trade.line(farm,advance,recipe)):0;
 return advanceNeed+(rules.regional?.salesHold(farm,recipe)||0);
}
function bakeryRetailStock(farm,recipe,held){
 const handmade=rules.artisan.total(farm,"baked",recipe);
 // trade.stockInfo already excludes ordinary lots held for advance orders.
 const available=trade.stockInfo(farm,recipe).saleable+handmade-(held[recipe]||0)-protectedBakes(farm,recipe);
 return {id:recipe,available,handmade};
}
function nextOrder(farm){
 const state=farm.bakery,id=state.nextOrderId;
 const premium=state.level>=4||state.level===3&&(state.trade.reputation>=68||rules.business.premium(farm));
 const eligible=CUSTOMERS.map((_,index)=>index).filter(index=>(premium||CUSTOMERS[index].kind!=="premium")&&!state.orders.some(order=>order.customer===index));
 let next=eligible.find(index=>index>=(id-1)%CUSTOMERS.length)??eligible[0]??-1;
 if(next<0)return null;
 const held=walkInCommitments(farm),options=[],premiumVisit=CUSTOMERS[next].kind==="premium";
 for(const recipe of trade.listFinished(farm)){
  const {available:stock}=bakeryRetailStock(farm,recipe,held);
  if(stock>0){
   const fresh=premiumVisit&&RECIPES[recipe].level>=3?trade.count(trade.pick(farm,recipe,Infinity,{fresh:true}))+
    rules.artisan.orderStock(farm,recipe,Infinity,"premium","baked").reduce((sum,row)=>sum+row.count,0):0;
   options.push({recipe,count:stock,fresh:Math.min(stock,fresh-(held[recipe]||0))});
  }
 }
 if(options.length){
  options.sort((a,b)=>b.count-a.count);
  if(premiumVisit){
   const offer=options.find(row=>row.fresh>0&&RECIPES[row.recipe].level>=3);
   if(offer)return orderFor(id,next,{[offer.recipe]:Math.min(4,offer.fresh)},state.clock,state.clock+26000);
   next=eligible.find(index=>CUSTOMERS[index].kind!=="premium")??-1;
   if(next<0)return null;
  }
  const {recipe,count}=options[(id-1)%Math.min(4,options.length)];
  return orderFor(id,next,{[recipe]:Math.min(count,1+Number(id%3===0))},state.clock,state.clock+24000);
 }
 // Only offer a fresh order against a bake already under way, with a qualified baker on duty.
 if(CUSTOMERS[next].kind==="premium"||staffStatus(farm,"baker",farm.dayClock)!=="working")return null;
 const job=state.jobs.find(job=>job.operator&&!job.manual&&job.dueAt<=state.clock+28000&&
  RECIPES[job.recipe].yield>(held[job.recipe]||0)+protectedBakes(farm,job.recipe));
 return job?{...orderFor(id,next,{[job.recipe]:1},state.clock,state.clock+44000),fresh:true}:null;
}
function animalLimit(state,id){
 const spec=LIVESTOCK[id];
 return spec.limits[state[spec.level]]+(id==="coop"?8*state.coopRuns:4*state.dairyExpansions);
}
function freeRangeCapacity(state){return [0,4,8,20,21,22][state.coopLevel]+20*(state.coopRuns||0);}
function coopRunQuote(farm){
 const state=farm.bakery,runs=state.coopRuns||0;
 if(state.coopLevel!==COOP_TIERS.length-1||runs>=6)return null;
 return {price:24500+runs*15500,current:animalLimit(state,"coop"),next:animalLimit(state,"coop")+8,range:freeRangeCapacity(state),nextRange:freeRangeCapacity(state)+20,upkeep:120*(runs+1)};
}
function expandCoopRun(farm){
 const quote=coopRunQuote(farm);
 if(!quote||!enoughCoins(farm,quote.price))return fail("An estate poultry yard and expansion funds are required.");
 rules.recordCoins(farm,-quote.price,"expenses",{category:"capital",label:"Coop outdoor run"});
 farm.bakery.coopRuns++;
 return {ok:true,message:"Outdoor run expanded to "+quote.next+" hen places."};
}
function livestockTier(state,id,level){
 const tier=LIVESTOCK[id].tiers[level];
 return id==="dairy"&&tier&&state.dairyExpansions?{...tier,capacity:tier.capacity+24*state.dairyExpansions}:tier;
}
function dairyUpkeep(expansions){return 180*expansions+60*expansions*(expansions-1);}
function dairyExpansion(farm){
 const state=farm.bakery,level=state.dairyExpansions;
 if(state.dairyLevel!==DAIRY_TIERS.length-1||level>=5)return null;
 const current=animalLimit(state,"dairy"),next=current+4;
 const tier=livestockTier(state,"dairy",state.dairyLevel),cycle=livestockCycle(farm,"dairy",{animals:current});
 return {price:32000+19000*level,current,next,storage:tier.capacity,nextStorage:tier.capacity+24,
  quantity:cycle.quantity,nextQuantity:livestockCycle(farm,"dairy",{animals:next}).quantity,
  upkeep:dairyUpkeep(level),nextUpkeep:dairyUpkeep(level+1),required:cycle.required,working:cycle.working};
}
function expandDairy(farm){
 const quote=dairyExpansion(farm);
 if(!quote)return fail("An Orchard dairy barn with space for another expansion is required.");
 const blocked=rules.operations.costFailure(farm,quote.price);
 if(blocked)return blocked;
 rules.recordCoins(farm,-quote.price,"expenses",{category:"capital",label:"Dairy herd expansion"});
 farm.bakery.dairyExpansions++;
 return {ok:true,message:"Dairy expanded to "+quote.next+" cow places."};
}
function livestockInfo(farm,id){
 const spec=LIVESTOCK[id],state=farm.bakery,level=state[spec.level],pen=state.livestock[id],tier=livestockTier(state,id,level);
 return {spec,level,pen,tier,due:state[spec.due],feedCount:Math.ceil(pen.animals/2),
  limit:animalLimit(state,id),remaining:Math.max(0,state[spec.due]-state.clock)};
}
function livestockCycle(farm,id,{assisted=false,level=livestockInfo(farm,id).level,animals}={}){
 const {spec,pen}=livestockInfo(farm,id),tier=livestockTier(farm.bakery,id,level);
 animals??=pen.animals||spec.starter;
 const required=tier?(tier.staff||1):0,working=staffing(farm,id).working;
 if(!tier)return {base:0,quantity:0,storedYield:0,interval:0,pickup:0,required,working};
 const equipment=rules.operations.condition(farm,id),quantity=tier.quantity+animals-spec.starter;
 const interval=Math.round(tier.intervalMs*(assisted&&id==="dairy"?PANTRY_TIERS[farm.bakery.pantryLevel].chilled:1)*
  (assisted&&pen.equipment?.7:1)*(assisted&&working<required?1.36:1)*
  (assisted?Math.min(rules.operations.trainedRate(farm,"bakery:"+id),rules.operations.trainedRate(farm,"bakery:"+id+"Hand")):1)*
  (equipment.broken?1.65:rules.operations.efficiency(farm,id)));
 return {base:tier.quantity,quantity,storedYield:Math.min(Math.max(0,tier.capacity-pen.stored-rules.artisan.total(farm,"pen:"+id)),quantity),interval,
  pickup:id==="dairy"?level*4+3+farm.bakery.dairyExpansions*4:level*5+6+equipment.grade*3,required,working};
}
function feedStock(farm,crop){
 return (farm.market.stock[crop]||0)+(farm.production.reserve[crop]||0);
}
function feedingBlockers(farm,id,crop){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,id);
 const lack=feedCount-feedStock(farm,crop);
 return [
  !tier?"Build the animal shelter":"",
  !pen.animals?"Add animals first":"",
  due?"Feeding cycle already in progress":"",
  id==="dairy"&&farm.bakery.dairyPrepared?"Cows are already fed for the next batch":"",
  tier&&pen.stored+rules.artisan.total(farm,"pen:"+id)>=tier.capacity?"Collect stored products first":"",
  !spec.feed.includes(crop)?"Choose a suitable feed crop":lack>0?"Need "+lack+" more "+rules.CROPS[crop].name:""
 ].filter(Boolean);
}
function feedPlan(farm,id,crop){
 const {feedCount}=livestockInfo(farm,id);
 const marketOrganic=production.grades(farm,"market",crop).organic||0;
 const reserveOrganic=production.grades(farm,"reserve",crop).organic||0;
 const organic=production.certification(farm,"organic").active&&marketOrganic+reserveOrganic>=feedCount;
 const marketCount=Math.min(feedCount,organic?marketOrganic:farm.market.stock[crop]||0);
 const minimum=organic?"organic":"standard";
 const amounts=[["market",marketCount],["reserve",feedCount-marketCount]];
 const lot={};
 for(const [location,count] of amounts)production.merge(lot,production.allocate(production.grades(farm,location,crop),count,minimum));
 const hasFeed=production.sum(lot)===feedCount;
 return {amounts,minimum,hasFeed,grade:production.feedGrade(farm,id,crop,hasFeed?lot:{standard:feedCount})};
}
// Pay for animal care now, but do not begin a milk production timer.
function prepareDairyFeed(farm,crop){
 const blockers=feedingBlockers(farm,"dairy",crop);
 if(blockers.length)return fail(blockers.join(" · "));
 const {pen,feedCount}=livestockInfo(farm,"dairy"),{amounts,minimum,grade}=feedPlan(farm,"dairy",crop);
 for(const [location,count] of amounts){
  if(!count)continue;
  production.take(farm,location,crop,count,undefined,minimum);
  takeAmounts(production.stock(farm,location),{[crop]:count});
 }
 farm.bakery.dairyPrepared={crop,count:feedCount,grade,animals:pen.animals};
 return {ok:true,action:"feed",pen:"dairy",crop,message:"Fed "+pen.animals+" cows with "+feedCount+" "+rules.CROPS[crop].plural+". Ready for Milk Run; no second feed charge."};
}
function preparedDairyYield(farm){
 const prepared=farm.bakery.dairyPrepared,{pen}=livestockInfo(farm,"dairy"),cycle=livestockCycle(farm,"dairy");
 if(!prepared)return cycle.storedYield;
 // Newly purchased cows join production with the next feeding, never inflate a paid batch.
 return Math.min(cycle.storedYield,livestockCycle(farm,"dairy",{animals:Math.min(pen.animals,prepared.animals)}).quantity);
}
function beginPreparedMilk(farm,assisted=false,interval){
 const prepared=farm.bakery.dairyPrepared,{tier,pen,due}=livestockInfo(farm,"dairy");
 if(!prepared||!tier||!pen.animals||due)return fail("Feed the cows before milking.");
 if(rules.operations.condition(farm,"dairy").broken)return fail("Milking equipment is broken.");
 if(!preparedDairyYield(farm))return fail("Collect stored milk first.");
 const state=farm.bakery;
 state.milkRunRecovered=preparedDairyYield(farm);
 state.milkRunBonus=0;
 farm.production.feed.dairy=prepared.grade;
 if(assisted)delete farm.artisan.animal.dairy;else farm.artisan.animal.dairy=true;
 state.dairyPrepared=null;
 state.nextMilkAt=state.clock+(interval??livestockCycle(farm,"dairy",{assisted}).interval);
 return {ok:true,action:"milk",pen:"dairy",crop:prepared.crop,message:"Milking started using feed already paid for."};
}
function feedAnimals(farm,id,crop,assisted=false,interval,handcrafted=false){
 if(id==="dairy"&&assisted&&farm.bakery.dairyPrepared)return beginPreparedMilk(farm,true,interval);
 const {spec,feedCount}=livestockInfo(farm,id);
 const blockers=feedingBlockers(farm,id,crop);
 if(blockers.length)return fail(blockers.join(" · "));
 const {amounts,minimum,grade}=feedPlan(farm,id,crop);
 for(const [location,count] of amounts){
  if(!count)continue;
  production.take(farm,location,crop,count,undefined,minimum);
  takeAmounts(production.stock(farm,location),{[crop]:count});
 }
 farm.production.feed[id]=grade;
 if(handcrafted&&!assisted)farm.artisan.animal[id]=true;
 else delete farm.artisan.animal[id];
 farm.bakery[spec.due]=farm.bakery.clock+(interval??livestockCycle(farm,id,{assisted}).interval);
 return {ok:true,action:"feed",pen:id,crop,message:`Fed with ${feedCount} ${rules.CROPS[crop].plural}.`};
}
function milkingInfo(farm,destination="split"){
 const {spec,pen,tier,due,feedCount}=livestockInfo(farm,"dairy"),cycle=livestockCycle(farm,"dairy");
 const room=production.outputRooms(farm,"milk",destination==="reserve"?"reserve":"pantry");
 const space=destination==="market"?room.market:destination==="split"?room.storage+room.market:room.storage;
 const prepared=farm.bakery.dairyPrepared;
 const crop=prepared?.crop||spec.feed.find(crop=>feedStock(farm,crop)>=feedCount);
 const duration=Math.max(2500,Math.round(cycle.interval*.4));
 const blockers=[
  !tier||!pen.animals?"No cows available":"",
  rules.operations.condition(farm,"dairy").broken?"Milking equipment is broken":"",
  due?"Milking already underway":"",
  pen.stored+rules.artisan.total(farm,"pen:dairy")?"Collect the milk already in the dairy first":"",
  !space?"Selected destination is full":"",
  tier&&pen.animals&&!crop?"Feed required · "+feedCount+" wheat, corn or carrots from Market or Reserve":""
 ].filter(Boolean);
 return {blockers,space,crop,prepared,feedCount:prepared?.count||feedCount,duration,pickup:Math.min(cycle.pickup,pen.stored+rules.artisan.total(farm,"pen:dairy"),space)};
}
function startMilking(farm,destination){
 const quote=milkingInfo(farm,destination);
 if(quote.blockers.length)return fail(quote.blockers.join(" · "));
 if(quote.prepared)return beginPreparedMilk(farm,false,quote.duration);
 const result=feedAnimals(farm,"dairy",quote.crop,false,quote.duration,true);
 return result.ok?{...result,message:"Milking started · used "+quote.feedCount+" "+rules.CROPS[quote.crop].plural+"."}:result;
}
function milkRunQuote(farm,destination="split",score=null){
 const engine=root.SunpatchMilkRun||(typeof require==="function"?require("./milk-run-core"):null);
 const {pen,level,tier}=livestockInfo(farm,"dairy"),cycle=livestockCycle(farm,"dairy"),quote=milkingInfo(farm,destination);
 const settings=engine.config(level,pen.animals,farm.bakery.dairyExpansions);
 const room=Math.max(0,(tier?.capacity||0)-pen.stored-rules.artisan.total(farm,"pen:dairy"));
 const base=preparedDairyYield(farm);
 const recovered=score===null?base:engine.recovered(base,score,settings.total);
 const lost=base-recovered;
 const precision=recovered?Math.min(Math.max(0,room-recovered),engine.bonus(base,score,settings.total)):0;
 const maxPrecision=Math.min(Math.max(0,room-base),engine.bonus(base,{done:true,total:settings.total,perfect:settings.total,good:0,missed:0},settings.total));
 const row=farm.artisan.professions.dairy,rank=rules.artisan.rank(row?.xp||0);
 const designation=rank>=8&&(row?.level||0)>=rules.artisan.MASTER_COMPETENCY?"master":"signature";
 let grade=production.finishedGrade(farm,"milk",quote.prepared?.grade||(quote.crop?feedPlan(farm,"dairy",quote.crop).grade:"standard"));
 if(rank>=3&&grade==="standard")grade="premium";
 const mastery=rank>=5&&recovered>0?Math.max(0,Math.min(room-recovered-precision,Math.floor(((row?.remainder||0)+recovered+precision)/rules.artisan.YIELD_STEPS))):0;
 const quantity=recovered+precision+mastery;
 const unitPrice=rules.artisan.price({id:"milk",designation,grade,count:1});
 const spaces=production.outputRooms(farm,"milk",destination==="reserve"?"reserve":"pantry");
 const wanted=Math.min(quantity,cycle.pickup);
 let pantry=0,market=0,reserve=0;
 if(destination==="split"){
  pantry=Math.min(spaces.storage,Math.ceil(wanted/2)+Math.max(0,Math.floor(wanted/2)-spaces.market));
  market=Math.min(spaces.market,wanted-pantry);
 }else if(destination==="market")market=Math.min(spaces.market,wanted);
 else if(destination==="reserve")reserve=Math.min(spaces.storage,wanted);
 else pantry=Math.min(spaces.storage,wanted);
 return {base,recovered,lost,precision,maxPrecision,mastery,quantity,grade,designation,unitPrice,marketValue:market*unitPrice,pantry,market,reserve,remaining:quantity-pantry-market-reserve,perfectNeeded:settings.total,containers:settings.total,feedPrepared:Boolean(quote.prepared),feedCount:quote.feedCount,feedName:rules.CROPS[quote.crop]?.name||""};
}
function finishMilkRun(farm,destination,score){
 const engine=root.SunpatchMilkRun||(typeof require==="function"?require("./milk-run-core"):null);
 const info=livestockInfo(farm,"dairy"),settings=engine?.config(info.level,info.pen.animals,farm.bakery.dairyExpansions);
 if(!settings||!engine.validScore(score,settings.total))return fail("Finish the Milk Run first.");
 if(!farm.bakery.dairyPrepared)return fail("Feed the cows before playing Milk Run.");
 const quote=milkRunQuote(farm,destination,score);
 const result=startMilking(farm,destination);
 if(!result.ok)return result;
 farm.bakery.milkRunRecovered=quote.recovered;
 farm.bakery.milkRunBonus=quote.precision;
 farm.bakery.nextMilkAt=farm.bakery.clock+1;
 return {...result,message:"Milk Run complete · "+quote.recovered+" recovered · "+quote.lost+" lost"+(quote.precision?" · +"+quote.precision+" precision bonus":"")+(quote.quantity?" · milk ready shortly.":" · no usable milk this round.")};
}
function collectAnimals(farm,id,{destination=farm.production.routing[id],limit=Infinity,player=true}={}){
 const {spec,pen}=livestockInfo(farm,id),product=spec.product;
 const lot=rules.artisan.lots(farm,"pen:"+id)[0];
 if(lot){
  const target=destination==="manual"?"reserve":destination;
  const room=production.outputRooms(farm,product,target==="reserve"?"reserve":"pantry");
  let result;
  if(target==="split"){
   const wanted=Math.min(limit,lot.count),pantry=rules.artisan.transfer(farm,lot.location,lot.code,"pantry",Math.min(room.storage,Math.ceil(wanted/2)+Math.max(0,Math.floor(wanted/2)-room.market)));
   const market=rules.artisan.transfer(farm,lot.location,lot.code,"market",wanted-(pantry.count||0));
   const count=(pantry.count||0)+(market.count||0);
   result=count?{ok:true,count,message:"Collected "+count+" "+rules.artisan.DESIGNATIONS[lot.designation].name+" "+product+"."}:fail("Pantry and Market are full.");
  }else result=rules.artisan.transfer(farm,lot.location,lot.code,target,limit);
  return {...result,action:"collectAnimal",pen:id,product};
 }
 if(destination==="split"){
  const result=production.distribute(farm,product,Math.min(pen.stored,limit),qty=>{
   const lot=production.take(farm,"pen:"+id,product,qty);
   pen.stored-=qty;return lot;
  });
  return result.count?{ok:true,action:"collectAnimal",pen:id,count:result.count,product,message:`Collected ${result.count} ${product}.`}:
   fail(pen.stored?"Pantry and market are full.":"No products ready to collect.");
 }
 const target=destination==="manual"?"reserve":destination;
 const amount=Math.min(pen.stored,limit);
 if(!amount)return fail("No products ready to collect.");
 const result=production.transferLivestock(farm,product,"pen:"+id,target,amount);
 return result.ok?{...result,action:"collectAnimal",pen:id,product}:result;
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
  const base=livestockCycle(farm,id).storedYield;
  const recovered=id==="dairy"&&Number.isSafeInteger(state.milkRunRecovered)?Math.min(base,state.milkRunRecovered):base;
  const bonus=id==="dairy"&&recovered>0?(state.milkRunBonus||0):0;
  const count=Math.min(recovered+bonus,Math.max(0,tier.capacity-pen.stored-rules.artisan.total(farm,"pen:"+id)));
  if(id==="dairy"){state.milkRunBonus=0;state.milkRunRecovered=null;}
  const grade=production.finishedGrade(farm,spec.product,farm.production.feed[id]);
  const artisan=farm.artisan.animal[id]?rules.artisan.finish(farm,id,spec.product,count,grade,"pen:"+id,{bonusRoom:tier.capacity-pen.stored-rules.artisan.total(farm,"pen:"+id)-count}):null;
  if(!artisan&&count>0){pen.stored+=count;production.add(farm,"pen:"+id,spec.product,{[grade]:count});}
  delete farm.artisan.animal[id];
  delete farm.production.feed[id];
  state[spec.due]=0;
  rules.operations.use(farm,id,1);rules.economy?.produce(farm,id,artisan?.count||count);
  events.push({type:"livestock-ready",pen:id,artisan,message:artisan?.message||(count?`${INGREDIENTS[spec.product].name} ready to collect.`:"No usable "+spec.product+" collected this round.")});
 }
 const staff=staffStatus(farm,id,now)==="working"?id:id+"Hand";
 if(activeDepartment===id||staffStatus(farm,staff,now)!=="working"||rules.operations.condition(farm,id).broken)return;
 const crew=staffing(farm,id),assistant=id+"Hand";
 const noteSupport=()=>{if(staff!==assistant&&staffStatus(farm,assistant,now)==="working")
  rules.operations.noteAction(farm,"bakery:"+assistant,"Supported "+(id==="dairy"?"dairy":"coop")+" care");};
 if((pen.stored||rules.artisan.total(farm,"pen:"+id))&&collectAnimals(farm,id,{destination:"split",player:false}).ok){
  if(id==="coop")rules.business.recordTask(farm,"bakery:"+staff,{asset:id,understaffed:crew.working<crew.required,action:"Collected eggs"});
  else rules.operations.noteAction(farm,"bakery:"+staff,"Collected milk");
  noteSupport();
  events.push({type:"ingredient",ingredient:spec.product,pen:id,staff});
 }
 const crop=(id==="dairy"?state.dairyPrepared?.crop:null)||spec.feed.find(crop=>feedStock(farm,crop)>=feedCount);
 const room=production.outputRooms(farm,spec.product);
 if(crop&&room.storage+room.market>0&&feedAnimals(farm,id,crop,true).ok){
  const incident=id==="dairy"&&rules.business.recordTask(farm,"bakery:"+staff,{asset:id,understaffed:crew.working<crew.required,action:"Fed the cows"});
  if(id==="coop")rules.operations.noteAction(farm,"bakery:"+staff,"Fed the hens");
  if(incident)state[spec.due]+=3000;
  noteSupport();
  events.push({type:"feed",pen:id,crop,staff});
 }
}
function staffCapacity(farm){
 return {used:rules.housingUsed(farm),capacity:rules.housingCapacity(farm)};
}
function validAssignment(id,value){
 return value===""||id==="creamOperator"&&value==="cream+butter"||id==="baker"&&Object.hasOwn(RECIPES,value)||(id==="processor"||STAFF[id]?.facility)&&Object.hasOwn(PROCESSING,value)&&(!STAFF[id].facility||STAFF[id].facility===PROCESSING[value].facility);
}
function staffStatus(farm,id,now=farm.dayClock){
 if(!Object.hasOwn(STAFF,id)||STAFF[id].expansion&&!extraLineOpen(farm,id))return "locked";
 const counterLevel=({groceryCashier2:2,groceryCashier3:3,groceryCashier4:4})[id]||0;
 if(counterLevel>(farm.grocery.equipment?.counters||farm.grocery.level))return "locked";
 const state=farm.bakery,staff=state.staff[id];
 if(staff.hired||rules.operations.extraStaff(farm,"bakery:"+id,now))return rules.operations.shift(farm,"bakery:"+id,staff,now);
 const {used,capacity}=staffCapacity(farm);
 const facility=STAFF[id].facility==="transit"?rules.transit?.staffAvailable(farm,id):STAFF[id].facility==="logistics"?rules.operations.logisticsPosition(farm,"bakery:"+id):STAFF[id].facility==="grocery"?farm.grocery.level:id==="juiceOperator"?farm.juicery.tier:id==="marketAssistant"?farm.market.secondCounter:STAFF[id].facility?state.factories[STAFF[id].facility]?.tier:id==="processor"?Object.values(state.factories).some(factory=>factory.tier):
  Object.hasOwn(LIVESTOCK,id)?state[LIVESTOCK[id].level]:
  id==="dairyHand"?state.dairyLevel>=4:id==="coopHand"?state.coopLevel>=3:id==="counter"?state.level>=4:state.level;
 return facility&&used<capacity?"available":"locked";
}
function canHireStaff(farm,id,now=farm.dayClock){
 if(staffStatus(farm,id,now)!=="available")return false;
 const {hirePrice,dailyWage}=STAFF[id];
 return enoughCoins(farm,hirePrice+dailyWage);
}
function hireStaff(farm,id,now=farm.dayClock,accommodation){
 if(accommodation&&accommodation!=="bunk"?(!rules.operations.bakeryVacancy(farm,"bakery:"+id)||!enoughCoins(farm,STAFF[id].hirePrice+STAFF[id].dailyWage)):!canHireStaff(farm,id,now))return fail("An open bunk, a workplace, and enough gold are required.");
 const {hirePrice,dailyWage,name}=STAFF[id];
 const blocker=rules.operations.employmentBlock(farm,"bakery:"+id,name);
 if(blocker)return fail(blocker);
 const candidate=rules.operations.employmentCandidate(farm,"bakery:"+id,name);
 rules.recordCoins(farm,-hirePrice,"expenses",{label:"Hired "+candidate.name});
 rules.recordCoins(farm,-dailyWage,"wages",{label:"Payroll · "+candidate.name});
 if(id.startsWith("grocery"))rules.grocery.expense(farm,dailyWage);
 if(STAFF[id].facility==="transit")farm.transit.stats.wages+=dailyWage;
 farm.bakery.staff[id]={...emptyStaff(),hired:true,paidUntil:rules.dayEnd(now),assignment:id==="creamOperator"?"cream":"",skills:id==="creamOperator"?["cream"]:id==="baker"?Object.keys(farm.bakery.licenses).slice(0,1):FACILITIES[STAFF[id].facility]?.products.slice(0,1)||[]};
 rules.operations.startEmployment(farm,"bakery:"+id);
 if(farm.farmhouse)rules.operations.use(farm,"house",1);
 return {ok:true,action:"hireStaff",staff:id,spent:hirePrice+dailyWage,message:`${candidate.name} started a paid shift.`};
}
function dismissStaff(farm,id){
 if(!farm.bakery.staff[id]?.hired)return fail("This worker has not been hired.");
 const name=rules.operations.employeeName(farm,"bakery:"+id,STAFF[id].name);
 farm.bakery.staff[id]=emptyStaff();
 rules.operations.dismiss(farm,"bakery:"+id);
 return {ok:true,action:"dismissStaff",staff:id,message:`${name} dismissed.`};
}
function assignStaff(farm,id,value){
 const staff=farm.bakery.staff[id];
 if(!staff?.hired||id!=="baker"&&!operatorIds().includes(id)||!validAssignment(id,value))return fail("Choose a valid work assignment.");
 if(value&&id==="baker"&&!farm.bakery.licenses[value])return fail("Unlock this recipe to assign it.");
 if(value&&operatorIds().includes(id)&&!farm.bakery.factories[STAFF[id].facility||PROCESSING[value].facility].tier)return fail("Build this factory to assign it.");
 const record=rules.operations.person(farm,"bakery:"+id);
 record.products=[...new Set([...(record.products||[]),...assignedProducts(staff)])];
 staff.assignment=value;
 staff.skills=value==="cream+butter"?["cream","butter"]:value?[value]:[];
 if(id==="creamOperator"){
  if(value)delete staff.assignmentPaused;else staff.assignmentPaused=true;
 }
 staff.rotation=0;
 return {ok:true,action:"assignStaff",staff:id,message:value?"Work assignment saved.":"Automatic batches paused."};
}
function tickPayroll(farm,now=farm.dayClock,events=[]){
 const prior=events.length;
 for(const [id,spec] of Object.entries(STAFF)){
  const worker=farm.bakery.staff[id];
  const spent=rules.operations.pay(farm,"bakery:"+id,worker,spec.dailyWage,now);
  if(spent){
   if(spec.facility==="transit"&&farm.transit)farm.transit.stats.wages+=spent;
   events.push({type:"staff-paid",staff:id,spent});
  }
 }
 return events.length>prior;
}
// Walk-ins purchase available goods at retail, not wholesale, when no queued order is ready.
function bakeryWalkIn(farm,staff){
 const state=farm.bakery;
 if(!trade.accepting(farm)||farm.business.suspended.bakery)return null;
 const held=walkInCommitments(farm);
 const candidates=trade.listFinished(farm).map(id=>bakeryRetailStock(farm,id,held)).filter(row=>row.available>0)
  .sort((a,b)=>Number(b.handmade>0)-Number(a.handmade>0)||b.available-a.available||a.id.localeCompare(b.id));
 const row=candidates[0];if(!row||rules.transit&&!rules.transit.customerAccess(farm,"bakery"))return null;
 const qty=Math.min(3,row.available),picks=rules.artisan.orderStock(farm,row.id,qty,"standard","baked"),crafted=picks.reduce((n,p)=>n+p.count,0);
 const ordinary=trade.pick(farm,row.id,qty-crafted),count=crafted+trade.count(ordinary);
 if(!count)return null;
 const earned=trade.value(row.id,ordinary,1)+picks.reduce((n,p)=>n+p.earned,0);
 if(ordinary.length)trade.remove(farm,row.id,ordinary,"bakery-retail","walk-in sale");
 if(picks.length)rules.artisan.orderRevenue(farm,picks);
 rules.recordCoins(farm,earned,"revenue",{category:"bakery",label:staff+" · Walk-in sale · "+count+" "+RECIPES[row.id].name,product:row.id});
 trade.record(farm,"served",{gold:earned,units:count});
 rules.notifications?.record(farm,"production","Bakery","served","Customers served",1,{tab:"customers"});
 state.sold++;
 return {ok:true,type:"bakery-retail",recipe:row.id,count,earned,message:"Walk-in sale · "+count+" "+RECIPES[row.id].name+" · "+earned+" gold"};
}
function staffOrder(farm){
 return farm.bakery.orders.find(order=>{
  const quote=trade.quoteOrder(farm,order);
  return quote.count&&(quote.complete||order.dueAt-farm.bakery.clock<=(order.dueAt-order.createdAt)/3);
 });
}
function staffBakerySale(farm,id,order,now,events){
 const result=serve(farm,order.id,now,staffName(farm,id));
 const staffingLevel=staffing(farm,"bakery");
 const incident=rules.business.recordTask(farm,"bakery:"+id,{value:result.earned,asset:"bakery",understaffed:staffingLevel.working<staffingLevel.required,action:"Served "+order.name});
 if(incident)workingEmployee(farm,id).nextAt+=3000;
 events.push({type:"staff-served",staff:id,order:result.order,earned:result.earned,message:result.message});
}
function staffDelay(farm,id,speed=rules.operations.trainedRate(farm,"bakery:"+id),pantryLevel=farm.bakery.pantryLevel){
 const delay=Math.round(STAFF_INTERVAL_MS*PANTRY_TIERS[pantryLevel].handling*speed);
 return ["baker","counter"].includes(id)?Math.max(1400,delay+1050):delay;
}
function tickWorkshopStaff(farm,id,now,events,activeDepartment){
 const state=farm.bakery,worker=workingEmployee(farm,id);
 if(staffStatus(farm,id,now)!=="working")return;
 if(worker.nextAt>state.clock+staffDelay(farm,id))worker.nextAt=state.clock+staffDelay(farm,id);
 if(worker.nextAt>state.clock)return;
 worker.nextAt=state.clock+staffDelay(farm,id);
 if(id==="counter"){
  const order=staffOrder(farm);
  if(order)staffBakerySale(farm,id,order,now,events);
  else {const sale=bakeryWalkIn(farm,staffName(farm,id));if(sale){rules.operations.noteAction(farm,"bakery:"+id,sale.message);events.push(sale);}}
  return;
 }
 if(operatorIds().includes(id)){
  const work=operatorWork(farm,id,activeDepartment);
  if(!work.ready)return;
  const result=startProcess(farm,work.product,now,false,id,work.destination);
  if(!result.ok)return;
  const assigned=assignedProducts(worker);
  if(assigned.includes(work.product))worker.rotation=(assigned.indexOf(work.product)+1)%assigned.length;
  if(work.delegated){
   if(!--work.delegated.remaining)delete farm.production.delegated[work.facility];
  }
  const incident=rules.business.recordTask(farm,"bakery:"+id,{value:result.spent,asset:result.facility,action:"Started "+qualificationName(work.product)});
  if(incident)result.job.dueAt+=2500;
  events.push({type:"process-start",staff:id,facility:result.facility,product:work.product});
  return;
 }
 const finished=state.jobs.find(job=>job.dueAt<=state.clock);
 if(finished){
  const result=unloadBake(farm,finished.id);
  if(result.ok){rules.operations.noteAction(farm,"bakery:"+id,"Unloaded "+qualificationName(result.recipe));
   events.push({...result,type:finished.manual?"staff-unloaded":"baked",staff:id});return;}
 }
 const readyOrder=staffOrder(farm);
 if(readyOrder){
  staffBakerySale(farm,id,readyOrder,now,events);
  return;
 }
 const oven=state.jobs.find(job=>bakeStage(state,job).readyToTend);
 if(oven){
  const tended=tendBake(farm,oven.id);
  if(tended.ok)rules.operations.noteAction(farm,"bakery:"+id,"Tended "+qualificationName(oven.recipe));
  events.push({type:"staff-tended",staff:id,recipe:oven.recipe});
  return;
 }
 const walkIn=bakeryWalkIn(farm,staffName(farm,id));
 if(walkIn){rules.operations.noteAction(farm,"bakery:"+id,walkIn.message);events.push(walkIn);return;}
 const featured=new Set(menuRecipes(farm)),regional=rules.regional?.planning(farm)?rules.regional:null;
 const planningNeeds=new Map();
 const needs=recipe=>{
  if(!planningNeeds.has(recipe))planningNeeds.set(recipe,regional?.needed(farm,recipe)||0);
  return planningNeeds.get(recipe);
 };
 const candidates=assignedProducts(worker).filter(recipe=>state.licenses[recipe]&&
  (featured.has(recipe)||menuCommitments(farm,recipe)||needs(recipe))&&canBake(farm,recipe,true));
 const commitment=state.trade.advance;
 const deficit=recipe=>state.orders.reduce((sum,order)=>sum+(order.items[recipe]||0),0)+
  (commitment?.accepted&&commitment.items[recipe]?Math.max(0,commitment.items[recipe]-trade.line(farm,commitment,recipe))*2:0)
  -trade.stockInfo(farm,recipe).saleable-rules.artisan.total(farm,"baked",recipe)-state.jobs.filter(job=>job.recipe===recipe).length*RECIPES[recipe].yield;
 const rotation=(worker.rotation||0)%Math.max(candidates.length,1);
 const assignment=candidates.slice(rotation).concat(candidates.slice(0,rotation)).filter(recipe=>{
  const spare=trade.stockInfo(farm,recipe).saleable+rules.artisan.total(farm,"baked",recipe)+state.jobs.filter(job=>job.recipe===recipe).length*RECIPES[recipe].yield;
  return deficit(recipe)>0||needs(recipe)>0||
   featured.has(recipe)&&trade.accepting(farm)&&spare<RECIPES[recipe].yield*(state.level>=3?2:1);
 }).sort((a,b)=>Math.max(needs(b),deficit(b))-Math.max(needs(a),deficit(a)))[0];
 if(assignment){
  worker.rotation=(candidates.indexOf(assignment)+1)%candidates.length;
  const result=bake(farm,assignment,now,undefined,false,"bakery:"+id);
  const crew=staffing(farm,"bakery");
  if(result.ok){
   const incident=rules.business.recordTask(farm,"bakery:"+id,{value:RECIPES[assignment].unitValue*RECIPES[assignment].yield,asset:"oven:"+result.job.slot,understaffed:crew.working<crew.required,action:"Baked "+qualificationName(assignment)});
   if(incident){result.job.dueAt+=3500;delete result.job.grade;}
   events.push({type:"staff-baking",staff:id,recipe:assignment});
  }
 }
}
function openForTrade(farm,now=farm.dayClock){
 const hours=rules.operations.opening(farm,"bakery",now);
 return farm.bakery.level>0&&hours.open&&(hours.shift.index===0||["baker","counter"].some(id=>staffStatus(farm,id,now)==="working"));
}
function tick(farm,deltaMs,now=farm.dayClock,playerKitchen=false,activeDepartment="",waitingPaused=false){
 const state=farm.bakery,events=[];
 let handedOver=migrateCafeOrders(state);if(finishSkills(farm,now))handedOver=true;
 if(rules.operations.finishTraining(farm,now))handedOver=true;
 if(!Number.isFinite(deltaMs)||deltaMs<1||!state.level&&!state.dairyLevel&&!state.coopLevel&&!Object.values(state.factories).some(factory=>factory.tier))return {changed:handedOver,events};
 state.clock+=Math.floor(deltaMs);
 if(state.level)trade.advanceTime(farm,Math.floor(deltaMs),waitingPaused);
 tickPayroll(farm,now,events);
 if(state.level){
  const previousMenu=state.dailyMenu;
  dailyMenu(farm);
  if(previousMenu!==state.dailyMenu)handedOver=true;
 }
 const coopDay=rules.dayNumber(now),coopUpkeep=120*(state.coopRuns||0);
 if(coopUpkeep&&state.coopUpkeepDay<coopDay&&enoughCoins(farm,coopUpkeep)){
  rules.recordCoins(farm,-coopUpkeep,"expenses",{label:"Coop outdoor run upkeep"});
  state.coopUpkeepDay=coopDay;handedOver=true;
 }
 const upkeep=dairyUpkeep(state.dairyExpansions);
 if(upkeep&&state.dairyUpkeepDay<coopDay&&enoughCoins(farm,upkeep)){
  rules.recordCoins(farm,-upkeep,"expenses",{label:"Dairy herd expansion upkeep"});
  state.dairyUpkeepDay=coopDay;handedOver=true;
 }
 for(const id of Object.keys(LIVESTOCK))tickLivestock(farm,id,events,now,activeDepartment);
 tickFactories(farm,events,Math.floor(deltaMs),activeDepartment);
 // Only ovens, bakery customers and bakery-specific workers need the building.
 if(state.level){
  const watchedByStaff=!playerKitchen&&staffStatus(farm,"baker",now)==="working";
  state.jobs=state.jobs.filter(job=>{
   const heat=ovenWindow(state,job);
   if(job.dueAt>state.clock)return true;
   if(!job.ready){
    if(job.grade)job.grade=production.finishedGrade(farm,job.recipe,job.grade);
    rules.operations.use(farm,"oven:"+job.slot,2);
    rules.operations.use(farm,"bakery",1);
    job.ready=true;
    events.push({type:"oven-ready",recipe:job.recipe,slot:job.slot});
   }
   if(!job.manual&&!job.operator){
    events.push({...finishBake(farm,job),type:"baked"});
    return false;
   }
   if(!waitingPaused&&(playerKitchen||job.manual||watchedByStaff&&job.operator)){
    const before=job.hot||0,spent=Math.min(deltaMs,state.clock-job.dueAt);
    job.hot=Math.min(heat.collect+heat.burn,Math.floor(before+spent));
    if(before<heat.collect&&job.hot>=heat.collect)handedOver=true;
    if(job.hot>=heat.collect+heat.burn&&!heat.shutoff){
     trade.record(farm,"waste",{units:RECIPES[job.recipe].yield});
     trade.movement(farm,job.recipe,RECIPES[job.recipe].yield,"oven","waste","oven burnt before collection");
     events.push({type:"oven-burnt",recipe:job.recipe,slot:job.slot});
     return false;
    }
   }
   return true;
  });
  let walkouts=0;
  state.orders=state.orders.filter(order=>{
   if(order.dueAt>state.clock)return true;
   state.missed++;walkouts++;
   trade.record(farm,"walkout",{customer:order.customer,score:-.5});
   events.push({type:"expired",order,message:`${order.name} left the bakery.`});
   return false;
  });
  if(walkouts)rules.notifications?.record(farm,"production","Bakery","walkouts","Walk-ins left",walkouts,{tab:"customers"});
  if(trade.accepting(farm)&&state.orders.length<BAKERY_TIERS[state.level].orderLimit){
   const waiting=state.clock+1500>=state.nextOrderAt&&rules.transit?.hasAdmission(farm,"bakery");
   if(state.clock>=state.nextOrderAt||waiting&&state.clock+1500>=state.nextOrderAt){
    const pace=trade.forecast(farm).pace;
    const order=nextOrder(farm);
    if(order&&(!rules.transit||rules.transit.customerAccess(farm,"bakery",pace,.9))){
     state.nextOrderId++;state.orders.push(order);
     events.push({type:"arrival",order,message:`${order.name} placed a bakery order.`});
     state.nextOrderAt=state.clock+(farm.neighborhood.open?Math.max(1800,Math.floor(pace*.5)):pace);
    }else state.nextOrderAt=state.clock+3000;
   }
  }
  if(trade.tick(farm))handedOver=true;
  if(!playerKitchen){
   tickWorkshopStaff(farm,"counter",now,events);
   tickWorkshopStaff(farm,"baker",now,events);
  }
 }
 for(const [facility,request] of Object.entries(farm.production.delegated)){
  if((state.pantry[request.product]||0)+queuedIngredient(farm,request.product)>=request.amount){
   delete farm.production.delegated[facility];events.push({type:"request-covered"});
  }
 }
 for(const id of operatorIds())tickWorkshopStaff(farm,id,now,events,activeDepartment);
 return {changed:handedOver||events.length>0,events};
}

const api={dailyMenu,menuRecipes,menuCommitments,DAILY_MENU_LIMIT,recipeSupplyReady,creameryPantryTarget,confectioneryPantryTarget,confectioneryProtectedStock,stepCreamery,BAKERY_TIERS,DAIRY_TIERS,COOP_TIERS,INGREDIENTS,SUPPLIES,PROCESSING,RECIPES,trainingSuites,
 FACILITIES,creameryStartRound,creameryClaimQuote,creameryClaim,PARALLEL_LINES,lineQuote,expandLine,extraLineOpen,openForTrade,staffName,qualificationName,qualifications,productTrainingTerms,availableTrainingProducts,factoryTrainingQuote,trainFactoryTeam,skillQuote,trainSkill,operatorIds,operator,operatorWork,processingBlock,delegation,factoryInfo,canUpgradeFactory,upgradeFactory,factoryQuote,canStartProcess,startProcess,stageFactory,runFactory,sandYield,grainLines,GRAIN_GALLERY,FAIRY_GALLERY,grainPattern,grainTarget,grainPalette,grainUnlocked,grainNext,grainProgress,grainSelection,moveGrainJewels,startGrainPuzzle,finishGrainPuzzle,migrateGrainBakery,startSandBatch,recoverSandBatch,sandAction,stepSandBatch,sandWorkBlocked,needsHeat,heatFactory,factoryCollectionBlockers,collectProcess,orderReward,
 PANTRY_TIERS,pantryCapacity,pantryRoom,finishedCapacity,canUpgradePantry,upgradePantry,
 STAFF,trade,recipeStock,manualRecipeStock,ingredientPlan,butterPlan:ingredientPlan,bakeryValuePreview,ovenWindow,staffStatus,tickPayroll,staffCapacity,canHireStaff,hireStaff,dismissStaff,assignStaff,
 staffDelay,STAFF_INTERVAL_MS,staffing,recipeInputs,heldIngredient,cancelPrep,prepareIngredient,mixPrep,placePreparedBake,freeOvens,
 LIVESTOCK,animalLimit,freeRangeCapacity,coopRunQuote,expandCoopRun,dairyExpansion,expandDairy,milkingInfo,startMilking,milkRunQuote,finishMilkRun,prepareDairyFeed,livestockInfo,livestockCycle,feedStock,feedPlan,feedingBlockers,feedAnimals,collectAnimals,buyAnimal,
 initial,normalize,tick,nextBakeryUpgrade,canUpgradeBakery,upgradeBakery,nextDairyUpgrade,canUpgradeDairy,
 upgradeDairy,nextCoopUpgrade,canUpgradeCoop,upgradeCoop,canBuySupply,buySupply,canProcess,process,
 recipeRequirements,canUnlockRecipe,unlockRecipe,canBake,hasProductSpace,bakeDuration,bake,placeBake,unloadBake,bakeStage,tendBake,canServe,serve,artisanOrder,cafeMenu,cafeQuote,isCafeOrder,orderQuote,orderItemName,nextOrder,bakeryWalkIn,wholesaleDetails,wholesale};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchBakery=api;
})(typeof window!=="undefined"?window:globalThis);

