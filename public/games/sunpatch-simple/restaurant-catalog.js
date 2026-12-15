/* Sunpatch restaurant: static catalog only. Simulation owns state and transactions. */
(function(root){
"use strict";
const deepFreeze=value=>{
 if(value&&typeof value==="object"&&!Object.isFrozen(value)){
  Object.values(value).forEach(deepFreeze);Object.freeze(value);
 }
 return value;
};
const SEASONS=["spring","summer","autumn","winter"];
// Inputs use the estate's canonical product IDs. Source is a category, not a
// storage location: the simulation must resolve real lots through production-core.
const input=(source,id,quantity=1)=>({source,id,quantity});
const meal=(name,course,station,inputs,price,durationMs,season=null)=>({name,course,station,inputs,price,durationMs,season});
const MENU={
 carrotSoup:meal("Farmhouse carrot soup","main","stove",[input("crop","carrot",2),input("ingredient","milk")],125,4500),
 scrambledEggs:meal("Farmhouse scrambled eggs","main","stove",[input("ingredient","eggs",2),input("ingredient","butter")],150,4000),
 butteredCorn:meal("Buttered sweetcorn","main","stove",[input("crop","corn",2),input("ingredient","butter")],155,4000),
 berryBowl:meal("Fresh berry bowl","dessert","prep",[input("crop","strawberry"),input("crop","blueberry")],95,2500,"spring"),
 creamPasta:meal("Fresh cream pasta","main","stove",[input("ingredient","flour"),input("ingredient","eggs"),input("ingredient","cream")],230,6500),
 roastCarrots:meal("Roasted buttered carrots","main","oven",[input("crop","carrot",3),input("ingredient","butter")],175,6500,"autumn"),
 orchardBowl:meal("Orchard fruit bowl","dessert","prep",[input("crop","apple"),input("crop","peach"),input("crop","grape")],270,3000,"summer"),
 warmAppleCream:meal("Warm apple and cream","dessert","stove",[input("crop","apple"),input("ingredient","cream"),input("ingredient","sugar")],250,5500,"winter"),
 hotChocolate:meal("Hot chocolate","drink","stove",[input("ingredient","chocolate"),input("ingredient","milk")],190,3500,"winter"),
 carrotCake:meal("Carrot cake","dessert","pass",[input("bakery","carrotCake")],250,1200),
 strawberryShortcake:meal("Strawberry shortcake","dessert","pass",[input("bakery","strawberryShortcake")],335,1200),
 blueberryPie:meal("Blueberry pie","dessert","pass",[input("bakery","blueberryPie")],380,1200),
 kiwiCheesecake:meal("Kiwi cheesecake","dessert","prep",[input("crop","kiwi",2),input("ingredient","cream"),input("ingredient","sugar"),input("ingredient","flour")],390,4500),
 chocolateBrownie:meal("Dark chocolate brownies","dessert","oven",[input("ingredient","chocolate",2),input("ingredient","flour"),input("ingredient","sugar"),input("ingredient","eggs")],690,5900),
 cornbread:meal("Buttermilk cornbread","side","pass",[input("bakery","cornbread")],420,1200),
 carrotJuice:meal("Carrot juice","drink","beverage",[input("juice","carrotJuice")],42,1000),
 peachJuice:meal("Peach juice","drink","beverage",[input("juice","peachJuice")],145,1000,"summer"),
 orchardJuice:meal("Orchard blend","drink","beverage",[input("juice","orchardBlend")],175,1000,"autumn"),
 caramelCustard:meal("Crème caramel","dessert","prep",[input("ingredient","caramel"),input("ingredient","cream"),input("ingredient","eggs")],345,4300,"winter"),
 orangeJuice:meal("Orange juice","drink","beverage",[input("juice","orangeJuice")],152,1100,"summer"),
 mushroomRisotto:meal("Creamy mushroom risotto","main","stove",[input("supplier","mushrooms"),input("supplier","rice"),input("ingredient","butter")],285,5200),
 berryJuice:meal("Berry blend","drink","beverage",[input("juice","berryBlend")],70,1000,"spring")
};
const EQUIPMENT={
 table2:{name:"Two-seat table",kind:"table",seats:2,price:650},
 table4:{name:"Four-seat table",kind:"table",seats:4,price:1300},
 booth4:{name:"Four-seat booth",kind:"table",seats:4,price:2200},
 table6:{name:"Family table",kind:"table",seats:6,price:3200},
 stove:{name:"Stove",kind:"station",station:"stove",capacity:1,price:1800},
 prep:{name:"Preparation counter",kind:"station",station:"prep",capacity:1,price:850},
 oven:{name:"Restaurant oven",kind:"station",station:"oven",capacity:1,price:3200},
 pass:{name:"Serving counter",kind:"station",station:"pass",capacity:2,price:850},
 sink:{name:"Sink",kind:"station",station:"wash",capacity:1,price:750},
 dishwasher:{name:"Commercial dishwasher",kind:"station",station:"wash",capacity:4,price:4500},
 beverage:{name:"Beverage counter",kind:"station",station:"beverage",capacity:1,price:1300},
 fridge:{name:"Refrigerator",kind:"storage",capacity:40,price:2200},
 plateRack:{name:"Plate rack",kind:"dishStorage",capacity:12,price:400},
 hostDesk:{name:"Host desk",kind:"amenity",price:700},
 restroom:{name:"Guest restroom",kind:"amenity",price:3500},
 waitingBench:{name:"Waiting bench",kind:"amenity",price:550},
 staffRoom:{name:"Staff break room",kind:"amenity",price:4600}
};
const role=(name,tasks,hirePrice,dailyWage)=>({name,tasks,hirePrice,dailyWage});
const ROLES={
 secondServer:role("Second server",["takeOrder","serve","collectPayment","clearTable","resetTable"],1800,160),
 lineChef:role("Line chef",["prepare","cook","plate"],2600,240),
 server:role("Server",["takeOrder","serve","collectPayment","clearTable","resetTable"],1800,160),
 chef:role("Chef",["prepare","cook","plate"],2600,240),
 dishwasher:role("Dishwasher",["wash"],1000,100),
 busser:role("Busser",["clearTable","resetTable"],1200,115),
 host:role("Host",["seat"],1400,125),
 runner:role("Food runner",["serve","carryDishes"],1300,120),
 sousChef:role("Sous-chef",["prepare","cook","plate"],2200,200),
 beverageAttendant:role("Beverage attendant",["prepareDrink"],1600,145),
 cashier:role("Cashier",["collectPayment"],1300,120),
 cleaner:role("Cleaner",["cleanFloor"],1000,100),
 manager:role("Restaurant manager",["coordinate","seat","clearTable","resetTable"],5200,380)
};
// Included in construction price. The simulation instantiates unique IDs.
const STARTER={price:8500,equipment:{table2:2,stove:1,prep:1,pass:1,sink:1,fridge:1,plateRack:1},menu:["carrotSoup","scrambledEggs","butteredCorn"]};
const ROOMS={
 diningAnnex:{name:"Dining annex",price:9500,prerequisites:[]},
 kitchenAnnex:{name:"Kitchen extension",price:12000,prerequisites:[]},
 terrace:{name:"Garden terrace",price:18000,prerequisites:["diningAnnex"]},
 privateDining:{name:"Private dining room",price:28000,prerequisites:["diningAnnex"]},
 secondKitchen:{name:"Second kitchen",price:36000,prerequisites:["kitchenAnnex"]}
};
const SUPPLIERS={mushrooms:{name:"Mushrooms",price:34},rice:{name:"Rice",price:22}};
const catalog=deepFreeze({SUPPLIERS,SEASONS,MENU,EQUIPMENT,ROLES,STARTER,ROOMS});
if(typeof module==="object"&&module.exports)module.exports=catalog;
else root.SunpatchRestaurantCatalog=catalog;
})(typeof globalThis!=="undefined"?globalThis:this);
