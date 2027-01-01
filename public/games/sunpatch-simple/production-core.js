/* Batch quality, commercial orders and the classified farm ledger. */
(function(root){
"use strict";
const GRADES=["standard","premium","certified","organic"];
const PREMIUM={standard:1,premium:1.20,certified:1.35,organic:1.45};
const juice=root.SunpatchJuicery||require("./juicery-core.js");
const PRODUCTS={...juice.PRODUCTS,milk:{name:"Milk",singular:"milk",plural:"milk bottles",icon:"🥛",unitValue:24},
 eggs:{name:"Eggs",singular:"egg",plural:"eggs",icon:"🥚",unitValue:15}};
const confectionery=root.SunpatchConfectionery||require("./confectionery-core.js");
const dairyCatalog=root.SunpatchCreameryCatalog||require("./creamery-catalog.js");
 const INGREDIENT_VALUE={...Object.fromEntries(dairyCatalog.ids.map(id=>[id,dairyCatalog.products[id].value])),...Object.fromEntries(Object.entries(confectionery.PRODUCTS).map(([id,r])=>[id,r.value])),chocolate:95,flour:19,sugar:19,butter:45,cream:38,cornmeal:24};
const MARKET_INGREDIENTS=Object.fromEntries(Object.keys(INGREDIENT_VALUE).map(id=>
 [id,{name:dairyCatalog.products[id]?.name||confectionery.PRODUCTS[id]?.name||id[0].toUpperCase()+id.slice(1),singular:dairyCatalog.products[id]?.name||confectionery.PRODUCTS[id]?.name||id,plural:dairyCatalog.products[id]?.name||confectionery.PRODUCTS[id]?.name||id,icon:({turkishDelight:"🍬",whiteChocolate:"🍫",caramel:"🍬",strawberryJam:"🍓",blueberryJam:"🫐",marshmallow:"🍬",fruitGummies:"🍬",truffles:"🍫",chocolate:"🍫",flour:"🌾",sugar:"🧂",butter:"🧈",cream:"🥛",cornmeal:"🌽"})[id]||"📦",unitValue:INGREDIENT_VALUE[id]}]));
const STANDARDS={
 organic:{name:"Organic",fee:2950,term:12,grade:"organic",buyer:"Organic grocer",products:"Field crops, milk, eggs, flour, sugar or bakery goods"},
 range:{name:"Free-range eggs",fee:1700,term:12,grade:"certified",buyer:"Country hotel",products:"Eggs"},
 dairy:{name:"Specialty dairy",fee:2350,term:12,grade:"certified",buyer:"Northside cafés",products:"Milk"}
};
const ROUTES={pantry:"Bakery",market:"Market",split:"Split",manual:"Manual"};
const CASH={seedAssistance:"Emergency seed allowance",wealthDistribution:"Wallet ceiling distributions",employeeDividend:"Employee dividends",residentDividend:"Resident dividends",transitFare:"Transit passenger fares",transitFuel:"Transit fuel",grocery:"Grocery Store revenue",market:"Market revenue",bakery:"Bakery revenue",wholesale:"Wholesale revenue",livestock:"Livestock product revenue",
 commercial:"Commercial revenue",capital:"Capital purchases and replacement",businessFixed:"Business standing costs",businessUsage:"Production and business consumption",
 transportUsage:"Tractor and freight operating costs",welfare:"Employee welfare",pensions:"Pension contributions",otherRevenue:"Other revenue",wages:"Wages",maintenance:"Maintenance",repairs:"Repairs",fertilizer:"Fertilizer",
 supplies:"Ingredients and supplies",training:"Training",premiums:"Insurance",repayments:"Financing repayments",supplier:"Supplier payments",
 incidents:"Incident losses",housing:"Housing",housingAssistance:"Housing assistance",infrastructure:"Neighborhood services",otherExpense:"Other expenses",finance:"Borrowed funds",claims:"Insurance receipts",assetSales:"Asset sales"};
const integer=(n,max)=>Number.isSafeInteger(n)&&n>0?Math.min(n,max):0;
const ok=message=>({ok:true,message});
const fail=message=>({ok:false,message});
function initial(){
 return {lots:{},routing:{dairy:"split",coop:"split"},splitNext:{},confectioneryOverflow:{},reserve:{},reserveLevel:0,holding:{},feed:{},standards:{},staged:{},delegated:{},alerts:{},
  days:[],pressure:"stable",commercial:{done:0,missed:0,nextDay:0,order:null},cash:{days:{},recent:[]}};
}
function create(rules){
 const specs=()=>root.SunpatchBakery;
 const day=farm=>rules.dayNumber(farm.dayClock);
 const opts=()=>rules.operations;
 function product(id){
  return Object.hasOwn(PRODUCTS,id)?PRODUCTS[id]:Object.hasOwn(rules.CROPS,id)?rules.CROPS[id]:MARKET_INGREDIENTS[id]||null;
 }
 function unit(id){
  return root.SunpatchTables?.prices[id]?.unit??(product(id)?.unitValue||specs()?.RECIPES[id]?.unitValue||INGREDIENT_VALUE[id]||0);
 }
 function stock(farm,location){
  if(location==="logistics-warehouse")return farm.logistics?.warehouse;
  if(location==="grocery-reserved")return farm.logistics?.groceryReserved;
  if(location==="grocery-freight")return farm.logistics?.groceryFreight;
  if(location==="juice-intake")return farm.juicery.intake;
  if(location==="juice-finished")return farm.juicery.finished;
  if(location==="grocery")return farm.grocery?.stock;
  if(location==="grocery-backroom")return farm.grocery?.backroom;
  if(location==="grocery-transit")return farm.grocery?.transit;
  if(location==="market")return farm.market?.stock;
  if(location==="pantry")return farm.bakery?.pantry;
  if(location==="baked")return farm.bakery?.products;
  if(location==="holding")return farm.production.holding;
  if(location==="reserve")return farm.production.reserve;
  if(location==="carried")return farm.carriedByCrop;
  if(location==="loaded")return farm.loadedByCrop;
  if(location.startsWith("crate:"))return farm.crates[Number(location.slice(6))]?.cargo;
  if(location.startsWith("pen:")){
   const id=location.slice(4),pen=farm.bakery?.livestock[id];
   return pen?{[id==="dairy"?"milk":"eggs"]:pen.stored}:undefined;
  }
 }
 function grades(farm,location,id,total=stock(farm,location)?.[id]||0){
  const lot=farm.production.lots[location]?.[id];
  const result={};
  for(const grade of GRADES.slice(1).reverse()){
   const count=Math.min(total,lot?.[grade]||0);
   if(count){result[grade]=count;total-=count;}
  }
  if(total)result.standard=total;
  return result;
 }
 function add(farm,location,id,lot){
  for(const [grade,count] of Object.entries(lot||{})){
   if(grade==="standard"||!count||!GRADES.includes(grade))continue;
   const target=((farm.production.lots[location]??={})[id]??={});
   target[grade]=(target[grade]||0)+count;
  }
 }
 function take(farm,location,id,count,total=stock(farm,location)?.[id]||0,minimum="standard",best=false){
  const available=grades(farm,location,id,total);
  const result=allocate(available,count,minimum,best);
  removeGrades(farm,location,id,result);
  return result;
 }
 function removeGrades(farm,location,id,result){
  if(location==="reserve")consumeOverflow(farm,id,sum(result));
  const pools=farm.production.lots[location],lot=pools?.[id];
  if(lot){
   for(const grade of GRADES.slice(1)){
    if(!result[grade])continue;
    lot[grade]-=result[grade];
    if(lot[grade]<=0)delete lot[grade];
   }
   if(!Object.keys(lot).length)delete pools[id];
   if(!Object.keys(pools).length)delete farm.production.lots[location];
  }
 }
 function allocate(available,count,minimum="standard",best=false){
  const result={};
  const order=GRADES.includes(minimum)?GRADES.slice(GRADES.indexOf(minimum)):[];
  if(best)order.reverse();
  for(const grade of order){
   const qty=Math.min(count,available[grade]||0);
   if(qty){result[grade]=qty;count-=qty;}
  }
  return result;
 }
 function sum(lot){return Object.values(lot).reduce((total,n)=>total+n,0);}
 function merge(target,lot){
  for(const [grade,count] of Object.entries(lot))target[grade]=(target[grade]||0)+count;
  return target;
 }
 function move(farm,from,to,items){
  for(const [id,count] of Object.entries(items))add(farm,to,id,take(farm,from,id,count,(stock(farm,from)?.[id]||0)+count));
 }
 function proceeds(id,lot,factor=1){
  const prices=factor===1?root.SunpatchTables?.prices[id]:null;
  return Object.entries(lot).reduce((total,[grade,count])=>total+count*(prices?.[grade]??Math.floor(unit(id)*PREMIUM[grade]*factor)),0);
 }
 function recent(farm,delta,kind,detail={}){
  if(!delta)return;
  const key=Object.hasOwn(CASH,detail.category)?detail.category:kind==="revenue"?"otherRevenue":kind==="wages"?"wages":"otherExpense";
  const date=rules.ledgerDay(farm),book=farm.production.cash;
  const amounts=book.days[date]??={};
  amounts[key]=(amounts[key]||0)+Math.abs(delta);
  book.recent.unshift({day:day(farm),delta,category:key,label:detail.label||CASH[key],product:detail.product||""});
  book.recent.length=Math.min(48,book.recent.length);
  const days=Object.keys(book.days);
  if(days.length>14)delete book.days[days.sort((a,b)=>rules.ledgerOrder(a)-rules.ledgerOrder(b))[0]];
 }
 function summary(farm){
  const date=rules.ledgerDay(farm),by=farm.production.cash.days[date]||{};
  const ledger=farm.ledger[date]||{wages:0,expenses:0,revenue:0};
  const wages=opts().payrollForecast(farm);
  const debt=farm.business.loans.reduce((sum,loan)=>sum+loan.balance,0);
  const bills=farm.business.loans.filter(loan=>loan.due<=day(farm)+1).reduce((sum,loan)=>sum+Math.min(loan.balance,loan.payment),0)
   +Object.entries(farm.business.policies).filter(([,policy])=>policy.renew).reduce((sum,[id])=>sum+rules.business.POLICIES[id].premium,0);
  const locations=["grocery","grocery-backroom","grocery-transit","grocery-reserved","grocery-freight","market","pantry","baked","reserve","holding","loaded","carried","pen:dairy","pen:coop","juice-intake","juice-finished","logistics-warehouse",...farm.crates.map((_,i)=>"crate:"+i)];
  const value=locations.reduce((total,location)=>total+Object.keys(stock(farm,location)||{}).reduce((amount,id)=>amount+proceeds(id,grades(farm,location,id)),0),0);
  return {by,ledger,wages,debt,bills,value,
   net:ledger.revenue-ledger.wages-ledger.expenses+(ledger.capital||0)+(ledger.financing??(by.repayments||0)),
   cashChange:ledger.revenue-ledger.wages-ledger.expenses-(ledger.distributions||0)+(by.finance||0)+(by.claims||0)+(by.assetSales||0)+(by.seedAssistance||0)};
 }
 function requirements(farm,id){
  const bakery=farm.bakery;
  const row=(label,value,goal,requirement,unit="",max=false)=>[label,max?value<=goal:value>=goal,
   `${value}${unit} / ${goal}${unit}${max?" max":""}`,requirement];
  if(id==="organic")return [
   row("Beds",farm.unlocked,18,{type:"beds",amount:18}),
   row("Improved irrigation",farm.irrigation.filter(level=>level>0).length,1,{type:"irrigation",amount:1})];
  if(id==="range")return [
   row("Henhouse level",bakery.coopLevel,3,{type:"building",id:"coop",amount:3}),
   row("Coop condition",opts().condition(farm,"coop").condition,75,{type:"condition",id:"coop",amount:75},"%"),
   ["Outdoor space",specs().freeRangeCapacity(bakery)>=Math.ceil(bakery.livestock.coop.animals/.7),
    bakery.livestock.coop.animals+" hens · capacity "+specs().freeRangeCapacity(bakery)+" / "+Math.ceil(bakery.livestock.coop.animals/.7)+" required",
    {type:"flock",id:"coop",amount:Math.ceil(bakery.livestock.coop.animals/.7)}]];
  const trained=["dairy","dairyHand"].some(role=>bakery.staff[role]?.hired&&
   ((farm.operations.staff["bakery:"+role]?.trained||0)+(farm.business.courses["bakery:"+role]?.level||0)>=1));
  return [row("Dairy level",bakery.dairyLevel,4,{type:"building",id:"dairy",amount:4}),
   ["Trained dairy employee",trained,trained?"Completed":"Not completed",{type:"trainedDairy",id:"bakery:dairy",amount:1}],
   row("Dairy condition",opts().condition(farm,"dairy").condition,80,{type:"condition",id:"dairy",amount:80},"%")];
 }
 function certification(farm,id){
  const spec=STANDARDS[id],saved=farm.production.standards[id],date=day(farm),checks=requirements(farm,id);
  const ready=checks.every(([,pass])=>pass);
  return {...spec,checks,ready,until:saved?.until||0,renewalDay:saved?Math.max(1,saved.until-3):0,graceDay:saved?saved.until+2:0,active:ready&&saved?.until>date,
   canRenew:ready&&(!saved||saved.until<=date+3),grace:Boolean(saved&&saved.until<=date&&saved.until+2>=date)};
 }
 function certify(farm,id){
  if(!Object.hasOwn(STANDARDS,id))return fail("Choose a production standard.");
  const info=certification(farm,id);
  if(!info.canRenew||farm.coins<info.fee+rules.seedReserve(farm))return fail("Check requirements, renewal dates and available funds.");
  farm.production.standards[id]={until:Math.max(info.until,day(farm))+info.term};
  delete farm.production.alerts[id];
  rules.recordCoins(farm,-info.fee,"expenses",{category:"supplies",label:info.name+" inspection & certification"});
  return ok(info.name+" certification approved.");
 }
 function nextCertificate(farm){
  for(const [id,saved] of Object.entries(farm.production.standards)){
   const remaining=saved.until-day(farm);
   const stage=remaining<=0?2:remaining<=2?1:0;
   if(stage&&stage>(farm.production.alerts[id]||0))return {id,stage,...certification(farm,id)};
  }
  return null;
 }
 function certNotice(farm,id,stage){farm.production.alerts[id]=stage;}
 function cropGrade(farm,plot,worker=""){
  if(plot.harvestGrade)return plot.harvestGrade;
  if(plot.cycle?.grade&&plot.cycle.grade!=="standard")return plot.cycle.grade;
  if(!plot.cycle&&plot.organicInput&&certification(farm,"organic").active)return "organic";
  if(!plot.cycle&&plot.fertilized&&opts().FERTILIZERS[plot.blend||"standard"].premium||worker&&rules.business.metrics(farm,worker).level>0)return "premium";
  return "standard";
 }
 function feedGrade(farm,pen,crop,lot){
  if(lot.organic===sum(lot)&&lot.organic&&certification(farm,"organic").active&&opts().condition(farm,pen).condition>=75)return "organic";
  if(crop==="wheat"&&certification(farm,pen==="coop"?"range":"dairy").active)return "certified";
  const level=pen==="dairy"?farm.bakery.dairyLevel:farm.bakery.coopLevel;
  const role=Math.max(rules.business.metrics(farm,"bakery:"+pen).level,rules.business.metrics(farm,"bakery:"+pen+"Hand").level);
  return crop==="wheat"&&level>=2&&opts().condition(farm,pen).condition>=65&&(role||opts().condition(farm,pen).grade||level>=3)?"premium":"standard";
 }
 function factoryGrade(farm,facility,lot,worker=specs().operator(farm,facility),product){
  const condition=opts().condition(farm,facility);
  if(lot.organic&&lot.organic===sum(lot)&&certification(farm,"organic").active&&condition.condition>=70)return "organic";
  const tier=farm.bakery.factories[facility].tier;
  const skill=worker?rules.business.metrics(farm,"bakery:"+worker).level:0;
  return condition.condition>=65&&(lot.premium||lot.organic||lot.certified||tier>=3||condition.grade||skill||worker&&opts().proficiency(farm,"bakery:"+worker,product)>=2)?"premium":"standard";
 }
 function recipeGrade(farm,lot,worker="",recipe){
  const total=sum(lot);
  if(total&&lot.organic===total&&certification(farm,"organic").active&&opts().condition(farm,"bakery").condition>=75)return "organic";
  const quality=(lot.premium||0)+(lot.certified||0)+(lot.organic||0);
  const skill=worker?rules.business.metrics(farm,worker).level:0;
  const mastery=worker?opts().proficiency(farm,worker,recipe):0;
  return quality>0&&quality>=Math.ceil(total*(mastery>=2 ? .25 : skill ? .35 : .5))&&opts().condition(farm,"bakery").condition>=60?"premium":"standard";
 }
 function finishedGrade(farm,product,grade){
  if(grade==="organic"&&!certification(farm,"organic").active)return "premium";
  if(grade==="certified"&&!certification(farm,product==="eggs"?"range":"dairy").active)return "premium";
  return grade||"standard";
 }
 function setRouting(farm,pen,route){
  if(!["dairy","coop"].includes(pen)||!Object.hasOwn(ROUTES,route))return fail("Choose a routing preference.");
  farm.production.routing[pen]=route;
  return ok("Routing saved.");
 }
 const RESERVE_TIERS=[
  {name:"Farm reserve",capacity:240,price:0,beds:0},
  {name:"Expanded reserve",capacity:600,price:12000,beds:18},
  {name:"Produce warehouse",capacity:1200,price:30000,beds:30},
  {name:"Estate reserve",capacity:2400,price:65000,beds:42},
  {name:"Estate cold reserve",capacity:4800,price:125000,beds:48}
 ];
 // Preserve original tier indexes; further purchases expand storage, not production speed.
 while (RESERVE_TIERS.at(-1).capacity<1e9) {
  const previous=RESERVE_TIERS.at(-1),level=RESERVE_TIERS.length;
  RESERVE_TIERS.push({...previous,name:"Reserve warehouse expansion "+level,capacity:Math.min(1e9,Math.ceil(previous.capacity*1.5/10)*10),price:previous.price+75000});
 }
 function reserveCapacity(farm){return (RESERVE_TIERS[farm.production.reserveLevel]||RESERVE_TIERS[0]).capacity;}
 function reserveQuote(farm){
  const next=RESERVE_TIERS[(farm.production.reserveLevel||0)+1];
  return next?{...next,...rules.affordability(farm,next.price,farm.unlocked<next.beds?["Open "+next.beds+" beds first"]:[])}:null;
 }
 function upgradeReserve(farm){
  const q=reserveQuote(farm);
  if(!q)return fail("Reserve is fully expanded.");
  if(!q.ok)return fail(q.blockers.join(" · ")||q.shortfall+" gold short");
  rules.recordCoins(farm,-q.price,"expenses",{category:"otherExpense",label:q.name});
  farm.production.reserveLevel=(farm.production.reserveLevel||0)+1;
  return ok(q.name+" opened · "+q.capacity+" units per product.");
 }
 let recipeInputs;
 function reusable(id){
  if(["milk","eggs","butter","cream","saltedButter","seaSaltButter","culturedButter","whippedButter","flour","cornmeal","sugar","chocolate"].includes(id))return true;
  const bakery=specs();
  // The recipe catalogue is immutable once Bakery has loaded.
  if(!bakery)return Object.values(confectionery.FAMILIES).some(r=>Object.hasOwn(r.inputs,id));
  recipeInputs??=new Set([...Object.values(bakery.RECIPES),...Object.values(bakery.PROCESSING),
   ...Object.values(confectionery.FAMILIES)].flatMap(r=>Object.keys(r.ingredients||r.inputs||{})));
  return recipeInputs.has(id);
 }
 function isConfectionery(id){return Object.hasOwn(confectionery.PRODUCTS,id)||id==="chocolate";}
 function confectioneryRoom(farm,id,queued=true){
  let storage=Math.max(0,(specs()?.pantryCapacity(farm)||0)-stockBalance(farm,"pantry",id).total-(specs()?.heldIngredient(farm,"pantry",id)||0));
  let reserve=Math.max(0,reserveCapacity(farm)-stockBalance(farm,"reserve",id).total-(specs()?.heldIngredient(farm,"reserve",id)||0));
  if(queued)for(const job of farm.bakery.factories.chocolateFactory.jobs){
   if(job.product!==id)continue;
   const a=Math.min(storage,job.count),b=Math.min(reserve,job.count-a);
   storage-=a;reserve-=b;
  }
  return {storage,reserve,market:0,next:false};
 }
 function consumeOverflow(farm,id,n){
  const ledger=farm.production.confectioneryOverflow;
  if(!ledger?.[id])return;
  ledger[id]=Math.max(0,ledger[id]-n);if(!ledger[id])delete ledger[id];
 }
 function markOverflow(farm,id,n){
  if(n>0)farm.production.confectioneryOverflow[id]=(farm.production.confectioneryOverflow[id]||0)+n;
 }
 function depositConfectionery(farm,id,count,lotFor,queued=true){
  const room=confectioneryRoom(farm,id,queued),storage=Math.min(count,room.storage),reserve=Math.min(count-storage,room.reserve);
  for(const [loc,n] of [["pantry",storage],["reserve",reserve]]){
   if(!n)continue;
   const ledger=stock(farm,loc);ledger[id]=(ledger[id]||0)+n;add(farm,loc,id,lotFor(n));
  }
  markOverflow(farm,id,reserve);
  return {storage,reserve,market:0,count:storage+reserve,next:false};
 }
 function refillConfectionery(farm){
  let moved=0;
  for(const [id,tracked] of Object.entries(farm.production.confectioneryOverflow||{})){
   if(!isConfectionery(id))continue;
   let n=Math.min(tracked,confectioneryRoom(farm,id,false).storage,stockBalance(farm,"reserve",id).total);
   const plain=Math.min(n,stock(farm,"reserve")[id]||0);
   if(plain){
    const lot=allocate(grades(farm,"reserve",id),plain);
    removeGrades(farm,"reserve",id,lot);stock(farm,"reserve")[id]-=plain;if(!stock(farm,"reserve")[id])delete stock(farm,"reserve")[id];
    stock(farm,"pantry")[id]=(stock(farm,"pantry")[id]||0)+plain;add(farm,"pantry",id,lot);
    n-=plain;moved+=plain;
   }
   for(const lot of rules.artisan.lots(farm,"reserve",id)){
    const q=Math.min(n,lot.count);if(!q)break;
    if(rules.artisan.take(farm,"reserve",lot.code,q)){
     rules.artisan.put(farm,"pantry",id,lot.designation,lot.grade,q,lot.bonus);
     n-=q;moved+=q;
    }
   }
  }
  return moved;
 }
 function retailRoute(id,destination="split"){
  if(Object.hasOwn(specs()?.RECIPES||{},id))return "baked";
  if(isConfectionery(id))return "pantry";
  return destination==="split"&&Object.hasOwn(MARKET_INGREDIENTS,id)&&!reusable(id)?"market":destination;
 }
 function splitPlan(count,storageRoom,marketRoom,storageFirst=false,destination="split"){
  count=Math.min(count,storageRoom+marketRoom);
  const half=Math.floor(count/2)+Number(storageFirst&&count%2===1);
  const wanted=destination==="pantry"?count:destination==="market"?0:half;
  let storage=Math.min(wanted,storageRoom);
  const market=Math.min(count-storage,marketRoom);
  storage=Math.min(storageRoom,count-market);
  return {storage,market,next:destination==="split"&&count%2===1&&storageRoom>=half&&marketRoom>=count-half?!storageFirst:storageFirst};
 }
 function routePlan(farm,id,count,storageRoom,marketRoom,next,destination,storage="pantry",queued=0){
  if(!farm.grocery?.level||storage!=="pantry"||!rules.grocery?.processed(id)||destination==="pantry")
   return splitPlan(count,storageRoom,marketRoom,next,destination);
  const g=farm.grocery,share=g.routing[id]??50,minimum=g.reserves[id]??(reusable(id)?12:0);
  const have=stockBalance(farm,"pantry",id).total+queued;
  const wanted=Math.min(count,Math.max(0,minimum-have),storageRoom);
  if(destination==="market"){
   let market=Math.min(count-wanted,marketRoom),stored=Math.min(storageRoom,count-market);
   return {storage:stored,market,next};
  }
  let stored=Math.min(storageRoom,Math.max(wanted,Math.round(count*(100-share)/100)));
  const market=Math.min(marketRoom,count-stored);stored=Math.min(storageRoom,count-market);
  return {storage:stored,market,next};
 }
 function outputRooms(farm,id,storage="pantry",reserveJobs=true){
  if(Object.hasOwn(specs()?.RECIPES||{},id))return {storage:0,market:0,next:false,queuedStorage:0};
  let stored=storage==="juice-finished"?rules.juicery.room(farm,storage):Math.max(0,(storage==="reserve"?reserveCapacity(farm):(specs()?.pantryCapacity(farm)||0))-
   stockBalance(farm,storage,id).total-(specs()?.heldIngredient(farm,storage,id)||0));
  let market=Math.max(0,(root.SunpatchMarket?.stockCapacity(farm,id)||0)-stockBalance(farm,"market",id).total-
   (specs()?.heldIngredient(farm,"market",id)||0));
  let next=farm.production.splitNext[id]===true,queuedStorage=0;
  const facility=reserveJobs&&storage==="pantry"&&specs()?.PROCESSING[id]?.facility;
  if(facility)for(const job of farm.bakery.factories[facility].jobs){
   if(job.product!==id)continue;
   const plan=routePlan(farm,id,job.count,stored,market,next,job.destination||"pantry",storage,queuedStorage);
   stored-=plan.storage;market-=plan.market;next=plan.next;
   if(plan.storage+plan.market<job.count)break;
   queuedStorage+=plan.storage;
  }
  return {storage:stored,market,next,queuedStorage};
 }
 function distribute(farm,id,count,lotFor,storage="pantry",destination="split",reserveJobs=true,storageHold=0){
  if(Object.hasOwn(specs()?.RECIPES||{},id))return {storage:0,market:0,count:0,next:false};
  if(storage==="pantry"&&isConfectionery(id))return depositConfectionery(farm,id,count,lotFor,reserveJobs);
  const room=outputRooms(farm,id,storage,reserveJobs);
  const plan=routePlan(farm,id,count,Math.max(0,room.storage-storageHold),room.market,room.next,destination,storage,room.queuedStorage);
  for(const [location,qty] of [[storage,plan.storage],["market",plan.market]]){
   if(!qty)continue;
   const ledger=stock(farm,location);
   const lot=lotFor(qty);
   ledger[id]=(ledger[id]||0)+qty;
   add(farm,location,id,lot);
  }
  if(plan.next)farm.production.splitNext[id]=true;else delete farm.production.splitNext[id];
  return {...plan,count:plan.storage+plan.market};
 }
 // Bulk stock and protected lots occupy the same physical capacity.
 function stockBalance(farm,location,id){
  const ordinary=stock(farm,location)?.[id]||0;
  const handcrafted=rules.artisan.total(farm,location,id);
  return {ordinary,handcrafted,total:ordinary+handcrafted};
 }
 function stockTotals(farm,location){
  return rules.artisan.cargo(farm,location,stock(farm,location));
 }
 function inventory(farm,id,location){
  if(location==="logistics-warehouse")return {count:stock(farm,location)?.[id]||0,capacity:rules.logistics.tier(farm)?.capacity||0,room:rules.logistics.room(farm)};
  if(location==="juice-intake"||location==="juice-finished"){
   const config=rules.juicery.tier(farm);
   return {count:stock(farm,location)?.[id]||0,capacity:(location==="juice-intake"?config?.input:config?.output)||0,room:rules.juicery.room(farm,location)};
  }
  const pen=location.startsWith("pen:")?location.slice(4):"";
  if(pen&&({milk:"dairy",eggs:"coop"})[id]!==pen)return null;
  const capacity=pen?specs().livestockInfo(farm,pen).tier?.capacity||0:
   location==="reserve"?reserveCapacity(farm):location==="pantry"?specs()?.pantryCapacity(farm)||0:root.SunpatchMarket?.stockCapacity(farm,id)||0;
  const room=pen?0:location==="market"?outputRooms(farm,id).market:outputRooms(farm,id,location).storage;
  return {count:stock(farm,location)?.[id]||0,capacity,room};
 }
 function transferQuote(farm,id,origin,destination,count=Infinity,minimum="standard"){
  const pen=({milk:"pen:dairy",eggs:"pen:coop"})[id],locations=["pantry","reserve","market"];
  if(farm.logistics?.tier)locations.push("logistics-warehouse");
  if(Object.hasOwn(juice.CROP_MARKS,id))locations.push("juice-intake");
  if(Object.hasOwn(juice.PRODUCTS,id))locations.push("juice-finished");
  if((origin.startsWith("juice-")||destination.startsWith("juice-"))&&[origin,destination].includes("pantry"))
   return {max:0,count:0,reason:"Use Market, Reserve, or the Juicery."};
  if(destination==="juice-finished")return {max:0,count:0,reason:"Only the bottling line fills finished storage."};
  if(!product(id)||!(locations.includes(origin)||origin==="holding"||pen&&origin===pen)||!locations.includes(destination)||origin===destination||
   rules.CROPS[id]&&id!=="wheat"&&(origin==="pantry"||destination==="pantry"))return {max:0,count:0,reason:"Choose two different stock locations."};
  const source=inventory(farm,id,origin),target=inventory(farm,id,destination);
  const qualified=sum(allocate(grades(farm,origin,id),Infinity,minimum));
  const max=Math.min(qualified,target.room);
  return {max,count:count===Infinity||Number.isSafeInteger(count)&&count>0?Math.min(count,max):0,
   reason:!source.count?"Source is empty.":!qualified?"Source has no stock at the required grade.":!target.room?"Destination has no unreserved space.":""};
 }
 function transferLivestock(farm,id,origin,destination,count,exact=false,minimum="standard"){
  if(!Number.isSafeInteger(count)||count<=0)return fail("Choose a positive whole quantity.");
  const quote=transferQuote(farm,id,origin,destination,count,minimum),qty=quote.count;
  if(!qty)return fail(quote.reason);
  if(exact&&qty!==count)return fail("Stock changed. Review the updated transfer quantity.");
  return transferLots(farm,id,origin,destination,allocate(grades(farm,origin,id),qty,minimum));
 }
 function transferLots(farm,id,origin,destination,lot){
  const qty=sum(lot),available=grades(farm,origin,id);
  const quote=transferQuote(farm,id,origin,destination,qty);
  if(!qty||quote.count!==qty||Object.entries(lot).some(([grade,n])=>!Number.isSafeInteger(n)||n<=0||n>(available[grade]||0)))
   return fail(quote.reason||"Stock or capacity changed. Review the transfer.");
  const source=stock(farm,origin),target=stock(farm,destination);
  removeGrades(farm,origin,id,lot);
  add(farm,destination,id,lot);
  if(origin.startsWith("pen:"))farm.bakery.livestock[origin.slice(4)].stored-=qty;
  else {source[id]-=qty;if(!source[id])delete source[id];}
  target[id]=(target[id]||0)+qty;
  return {...ok("Moved "+qty+" "+product(id)[qty===1?"singular":"plural"]+"."),count:qty};
 }
 function distributionQuote(farm,id,count,destination="split",reserveJobs=true){
  if(isConfectionery(id)){const r=confectioneryRoom(farm,id,reserveJobs),storage=Math.min(count,r.storage),reserve=Math.min(count-storage,r.reserve);return {storage,reserve,market:0,next:false};}
  const room=outputRooms(farm,id,"pantry",reserveJobs);
  return splitPlan(count,room.storage,room.market,room.next,destination);
 }
 function transferReserve(farm,id,destination,count){return transferLivestock(farm,id,"reserve",destination,count);}
 function sample(farm,date){
  if(date<1||farm.production.days.some(sample=>sample.day===date))return;
  const ledger=farm.ledger["day-"+date]||{revenue:0,expenses:0,wages:0};
  const departments=activeDepartments(farm);
  const unstaffed=["bakery","dairy","coop"].filter(id=>{
   const {working,required}=specs().staffing(farm,id);
   return required>=2&&working<required;
  }).length;
  const shortages=(farm.market.orders||[]).filter(order=>Object.entries(order.items).some(([id,qty])=>(farm.market.stock[id]||0)<qty)).length;
  const backlog=Object.values(opts().assets(farm)).filter(asset=>opts().condition(farm,asset.id).condition<=35).length+
   farm.business.reports.filter(report=>!report.resolution).length;
  const broken=Object.keys(farm.operations.equipment).filter(id=>opts().condition(farm,id).broken).length;
  const overdue=farm.business.loans.some(loan=>loan.overdue),due=farm.business.loans.reduce((acc,loan)=>acc+Math.min(loan.balance,loan.payment),0);
  farm.production.days.push({day:date,revenue:ledger.revenue,net:ledger.revenue-ledger.expenses-ledger.wages,
   cash:farm.coins,departments,arrears:overdue,stress:backlog+broken*2+Number(due>farm.coins)+Number(unstaffed>=2)+Number(shortages>=4)});
  farm.production.days=farm.production.days.slice(-5);
  farm.production.pressure=tradingWindow(farm).pressure;
 }
 const TRADING={beds:24,departments:3,revenue:1700,net:600,stress:1,days:2,window:3};
 function activeDepartments(farm){
  return Number(farm.market.tier>0)+Number(farm.bakery.level>0)+Number(farm.bakery.dairyLevel>0)+Number(farm.bakery.coopLevel>0)
   +Object.values(farm.bakery.factories).filter(site=>site.tier>0).length+Number(farm.juicery.tier>0);
 }
 function tradingWindow(farm){
  const days=farm.production.days.slice(-TRADING.window).map(row=>({...row,
   qualifies:row.net>=TRADING.net&&row.revenue>=TRADING.revenue&&row.departments>=TRADING.departments&&row.stress<=TRADING.stress&&!row.arrears}));
  const qualifying=days.filter(row=>row.qualifies).length;
  const strained=days.filter(row=>(row.cash<2200&&row.net<250)||row.stress>=3||row.arrears).length;
  const pressure=days.length<TRADING.window?"stable":strained>=2?"struggling":qualifying>=TRADING.days?"thriving":"stable";
  return {days,qualifying,pressure};
 }
 function contractEligibility(farm){
  const {done,nextDay}=farm.production.commercial,window=tradingWindow(farm);
  const reputation=rules.business.score(farm),requiredReputation=farm.market.tier>=2?56:60,today=day(farm);
  const ready=farm.unlocked>=TRADING.beds&&today>=nextDay&&reputation>=requiredReputation&&(done>0||window.pressure==="thriving");
  return {...window,ready,done,nextDay,today,reputation,requiredReputation,departments:activeDepartments(farm),thresholds:TRADING};
 }
 function contractCapacity(farm,id){
  const shelf=farm.market.stock[id]||0;
  if(Object.hasOwn(juice.PRODUCTS,id)){
   const q=rules.juicery.plan(farm,id);
   const committed=farm.juicery.job?.id===id?farm.juicery.job.count:0;
   const possible=q?Math.min(...Object.entries(q.inputs).map(([crop,count])=>Math.floor(((farm.juicery.intake[crop]||0)+(farm.market.stock[crop]||0))/count)))*q.quantity:0;
   return shelf+(farm.juicery.finished[id]||0)+committed+possible;
  }
  if(id==="milk"||id==="eggs"){
   const pen=id==="milk"?"dairy":"coop";
   const {pen:stock,tier}=specs().livestockInfo(farm,pen);
   const crew=specs().staffing(farm,pen);
   return shelf+(farm.production.reserve[id]||0)+(farm.bakery.pantry[id]||0)+
    stock.stored+(tier?Math.min(tier.capacity,tier.quantity*stock.animals)*(crew.working?3:1):0);
  }
  const planted=farm.plots.slice(0,farm.unlocked).filter(plot=>plot.crop===id&&plot.phase!=="empty").length;
  const assigned=farm.planters.reduce((count,_,field)=>{
   const rotation=rules.fieldPlan(farm,field);
   return count+(rotation.includes(id)&&rules.planterStatus(farm,field)==="working"?rules.STARTER_TOTAL/rotation.length:0);
  },0);
  const crated=farm.crates.reduce((sum,crate)=>sum+(crate.cargo[id]||0),0);
  const trainedCrew=farm.fieldWorkers.filter((_,field)=>rules.fieldWorkerStatus(farm,field)==="working").length;
  const contractor=opts().driverActive(farm)?opts().DRIVERS[farm.operations.driver.tier]:null;
  const hauling=contractor?Math.floor(opts().driverUsage(farm).remaining*rules.WORKER_DAY_MS/24/(contractor.travel+contractor.rest))*contractor.capacity:0;
  const deliverable=rules.capacity(farm)*(trainedCrew?3:2)+hauling;
  const yieldPerBed=rules.FIELDS.reduce((max,_,field)=>Math.max(max,rules.cropYield(farm,id,field)),0);
  const nearTerm=(farm.carriedByCrop[id]||0)+(farm.loadedByCrop[id]||0)+crated+Math.ceil(Math.max(2,planted,assigned)*yieldPerBed*(trainedCrew?2:1));
  return shelf+Math.min(nearTerm,Math.max(deliverable,Math.ceil(farm.unlocked/2)));
 }
 function contractOffers(farm){
  if(farm.production.commercial.order)return [farm.production.commercial.order];
  const {done,missed}=farm.production.commercial,eligibility=contractEligibility(farm),date=eligibility.today,thriving=eligibility.pressure==="thriving";
  if(!eligibility.ready)return [];
  const candidates=Object.keys(rules.CROPS).filter(id=>rules.hasCrop(farm,id));
  const plants=candidates.length?candidates:["carrot"],extra=Math.min(done,7);
  const recent=farm.production.days.slice(-3);
  const revenue=recent.reduce((sum,row)=>sum+row.revenue,0)/Math.max(1,recent.length);
  const stalls=Object.values(farm.bakery.factories).reduce((sum,site)=>sum+site.tier,0);
  const capacityBonus=thriving?Math.min(60,Math.floor(farm.unlocked/4)+stalls+Math.floor(revenue/2000)+farm.market.tier*4+farm.cultivation.reduce((total,level)=>total+level,0)):0;
  const types=thriving?[done%4,(done+1)%4,(done+2)%4]:[done%4];
  const capacityByCrop=Object.fromEntries(plants.map(id=>[id,contractCapacity(farm,id)]));
  const strongest=[...plants].sort((a,b)=>capacityByCrop[b]-capacityByCrop[a]).slice(0,3);
  const offers=types.map((type,index)=>{
   const grade=done>=6&&type===3&&certification(farm,"organic").active?"organic":done>=3&&type===2?"premium":"standard";
   const crop=strongest[(date+done+index)%strongest.length];
   const quantities={[crop]:25+extra*7+capacityBonus};
   if(farm.bakery.dairyLevel&&type!==1)quantities.milk=12+extra*3+Math.floor(capacityBonus/2);
   if(farm.bakery.coopLevel&&type!==3)quantities.eggs=18+extra*4+Math.floor(capacityBonus/2);
   if(Object.keys(quantities).length===1&&plants.length>1){
    const second=strongest.find(id=>id!==crop);
    if(second)quantities[second]=12+extra*2+Math.floor(capacityBonus/2);
   }
   const items=Object.fromEntries(Object.entries(quantities).map(([id,count])=>[id,Math.min(120,count,Math.floor(contractCapacity(farm,id)*1.25))]).filter(([,count])=>count>0));
   const grades={};
   if(type===0&&done>=4&&items.eggs&&certification(farm,"range").active)grades.eggs="certified";
   if(type===2&&done>=4&&items.milk&&certification(farm,"dairy").active)grades.milk="certified";
   const finance=Math.ceil(Object.entries(items).reduce((total,[id,count])=>total+unit(id)*count*PREMIUM[grades[id]||grade],0)*(1.55+Math.max(0,Math.min(done-missed,8))*.025));
   return {key:String(type),name:grade==="organic"?"Organic grocer":["Country hotel","Riverbend restaurants","Northside cafés","Valley distributor"][type],
    items,grade,grades,reward:finance,due:date+3,accepted:false};
  }).filter(offer=>offer.reward>0);
  if(farm.juicery.tier>=3){
   const juiceOffers=rules.juicery.unlocked(farm).map(id=>({id,available:contractCapacity(farm,id)})).filter(row=>row.available>=12);
   const pick=juiceOffers[(date+done)%juiceOffers.length];
   if(pick){
    const minimum=done>=3&&opts().condition(farm,"juicery").condition>=(farm.juicery.tier>=4?58:72)?"premium":"standard";
    const count=Math.min(farm.juicery.tier>=4?95:60,Math.max(12,Math.floor(pick.available*.6)));
    offers.push({key:"juice",name:"Hotel juice order",items:{[pick.id]:count},grade:minimum,grades:{},
     reward:Math.ceil(unit(pick.id)*count*PREMIUM[minimum]*1.8),due:date+2,accepted:false});
   }
  }
  return offers;
 }
 function contractOffer(farm){return contractOffers(farm)[0]||null;}
 function contractGrades(order,id){return order.grades?.[id]||order.grade;}
 function availableMarket(farm,id){
  if(Object.hasOwn(specs()?.RECIPES||{},id))return {};
  const available=grades(farm,"market",id),order=farm.production.commercial.order;
  if(order?.accepted&&order.due>day(farm)&&order.items[id])for(const [grade,count] of Object.entries(allocate(available,order.items[id],contractGrades(order,id)))){
   available[grade]-=count;
   if(!available[grade])delete available[grade];
  }
  return available;
 }
 function contractLine(farm,order,id){
  const required=order.items[id],minimum=contractGrades(order,id);
  const locations=Object.hasOwn(juice.PRODUCTS,id)?["market","juice-finished","reserve"]:["market","pantry",...({milk:["pen:dairy"],eggs:["pen:coop"]}[id]||[]),"reserve"];
  if(farm.logistics?.tier)locations.push("logistics-warehouse");
  const counts=locations.map(location=>({location,total:stock(farm,location)?.[id]||0,
   qualified:sum(allocate(grades(farm,location,id),Infinity,minimum))}));
  const [market,...elsewhere]=counts;
  return {required,minimum,market,elsewhere,missing:Math.max(0,required-market.qualified)};
 }
 function moveContractStock(farm,id,from,offeredKey){
  const order=contractOffers(farm).find(offer=>offer.key===offeredKey);
  if(!order||!Object.hasOwn(order.items,id)||from==="market")return fail("Choose stock for an available order.");
  const line=contractLine(farm,order,id);
  return line.missing?transferLivestock(farm,id,from,"market",line.missing,false,line.minimum):fail("The market already has enough qualifying stock.");
 }
 function handcraftedContract(farm,report){
  let supplement=0;
  const picks=[],ordinary={};
  for(const [id,count] of Object.entries(report.items)){
   const minimum=contractGrades(report,id);
   const normal=allocate(grades(farm,"market",id),count,minimum);
   const missing=count-sum(normal);
   ordinary[id]=sum(normal);
   if(!missing)continue;
   const lots=rules.artisan.orderStock(farm,id,missing,minimum);
   if(lots.reduce((n,lot)=>n+lot.count,0)!==missing)return null;
   for(const lot of lots)supplement+=lot.earned-proceeds(id,{[lot.grade]:lot.count});
   picks.push(...lots);
  }
  return picks.length?{supplement,picks,ordinary}:null;
 }
 function contract(farm,action,key){
  const handcrafted=action==="handcrafted";
  if(handcrafted)action="fulfil";
  const offers=contractOffers(farm),report=key===undefined?offers[0]:offers.find(offer=>offer.key===key),state=farm.production.commercial;
  if(!report)return fail("No commercial order is available.");
  if(["accept","fulfil"].includes(action)&&!(root.SunpatchMarket?.openForTrade(farm)??opts().opening(farm,"market").open))return fail("Market closed · opens at 09:00. Stock can wait in the delivery bay.");
  if(action==="accept"&&!report.accepted){state.order={...report,accepted:true};return ok("Commercial order accepted.");}
  if(!report.accepted||!["fulfil","cancel"].includes(action))return fail("Accept the commercial order first.");
  if(action==="fulfil"){
   if(report.due<=day(farm))return fail("The order deadline passed.");
   const requested=handcrafted?handcraftedContract(farm,report):null;
   if(handcrafted?!requested:Object.keys(report.items).some(id=>contractLine(farm,report,id).missing))
    return fail("The market needs more stock at the requested grade.");
   for(const [id,count] of Object.entries(requested?.ordinary||report.items)){
    if(!count)continue;
    take(farm,"market",id,count,undefined,contractGrades(report,id));
    farm.market.stock[id]-=count;if(!farm.market.stock[id])delete farm.market.stock[id];
   }
   if(requested){
    rules.artisan.orderRevenue(farm,requested.picks,requested.supplement);
    rules.recordCoins(farm,requested.supplement,"revenue",{category:"commercial",label:report.name+" · handcrafted premium"});
   }
   state.done++;
   rules.business.recordEstateRisk(farm,"commercial",{value:report.reward,asset:"market"});
   rules.recordCoins(farm,report.reward,"revenue",{category:"commercial",label:report.name+" contract"});
  }else state.missed++;
  state.order=null;
  state.nextDay=day(farm)+Number(action!=="fulfil");
  return ok(action==="fulfil"?"Commercial order delivered.":"The order was released.");
 }
 function tickDay(farm){
  sample(farm,day(farm)-1);
  const state=farm.production.commercial;
  if(state.order?.due<=day(farm)){
   state.order=null;state.missed++;state.nextDay=day(farm)+1;
  }
 }
 function normalize(raw,farm){
  if(!raw||typeof raw!=="object")return;
  const state=farm.production;
  state.reserveLevel=integer(raw.reserveLevel,RESERVE_TIERS.length-1);
  for(const id of [...Object.keys(PRODUCTS),...Object.keys(MARKET_INGREDIENTS),...Object.keys(rules.CROPS)]){
   const count=integer(raw.reserve?.[id],Math.max(reserveCapacity(farm),integer(raw.reserve?.[id],1e9)));
   if(count)state.reserve[id]=count;
   const holding=integer(raw.holding?.[id],1e9);
   if(holding)state.holding[id]=holding;
  }
  for(const id of [...Object.keys(PRODUCTS),...Object.keys(MARKET_INGREDIENTS),...Object.keys(rules.CROPS)])
   if(raw.splitNext?.[id]===true)state.splitNext[id]=true;
  for(const [id,n] of Object.entries(raw.confectioneryOverflow||{}))if(isConfectionery(id)&&integer(n,1e9))
   state.confectioneryOverflow[id]=Math.min(n,stockBalance(farm,"reserve",id).total);
  for(const id of ["dairy","coop"]){
   if(GRADES.includes(raw.feed?.[id]))state.feed[id]=raw.feed[id];
  }
  const locations=["grocery","grocery-backroom","grocery-transit","grocery-reserved","grocery-freight","market","pantry","baked","reserve","holding","loaded","carried","pen:dairy","pen:coop","juice-intake","juice-finished","logistics-warehouse",...farm.crates.map((_,i)=>"crate:"+i)];
  for(const location of locations)for(const [id,total] of Object.entries(stock(farm,location)||{})){
   const source=raw.lots?.[location]?.[id];
   if(!source)continue;
   add(farm,location,id,allocate(Object.fromEntries(GRADES.slice(1).reverse().map(grade=>[grade,integer(source[grade],total)])),total,"premium"));
  }
  for(const id of Object.keys(STANDARDS)){
   const until=integer(raw.standards?.[id]?.until,day(farm)+100);
   if(until)state.standards[id]={until};
   const stage=integer(raw.alerts?.[id],2);
   if(stage)state.alerts[id]=stage;
  }
  for(const id of ["mill","sugarworks","creamery","chocolateFactory","dairy"]){
   const staged=raw.staged?.[id];
   if(staged===true||specs()?.FACILITIES[id]?.products.includes(staged))state.staged[id]=staged;
  }
  for(const [id,site] of Object.entries(specs()?.FACILITIES||{})){
   const request=raw.delegated?.[id],amount=integer(request?.amount,120),remaining=integer(request?.remaining,120);
   if(amount&&remaining&&site.products.includes(request.product))state.delegated[id]={product:request.product,amount,remaining};
  }
  state.days=Array.isArray(raw.days)?raw.days.filter(row=>Number.isSafeInteger(row?.day)&&row.day>0&&row.day<day(farm)&&
   ["revenue","net","cash","departments","stress"].every(key=>Number.isSafeInteger(row[key]))).slice(-5):[];
  if(["stable","struggling","thriving"].includes(raw.pressure))state.pressure=raw.pressure;
  const commercial=raw.commercial;
  state.commercial.done=integer(commercial?.done,10000);state.commercial.missed=integer(commercial?.missed,10000);
  state.commercial.nextDay=integer(commercial?.nextDay,day(farm)+10);
  const order=commercial?.order;
  if(order?.accepted&&typeof order.name==="string"&&GRADES.includes(order.grade)){
   const items=Object.fromEntries(Object.entries(order.items||{}).filter(([key,count])=>product(key)&&integer(count,120)===count));
   const reward=integer(order.reward,60000),due=integer(order.due,day(farm)+10);
   const grades=Object.fromEntries(Object.entries(order.grades||{}).filter(([id,grade])=>Object.hasOwn(items,id)&&GRADES.includes(grade)));
   if(reward&&due&&Object.keys(items).length)state.commercial.order={name:order.name.slice(0,40),items,reward,due,grade:order.grade,grades,accepted:true};
  }
  for(const date of Object.keys(raw.cash?.days||{}).filter(key=>/^day-[1-9]\d*$/.test(key)).sort((a,b)=>rules.ledgerOrder(b)-rules.ledgerOrder(a)).slice(0,14)){
   state.cash.days[date]=Object.fromEntries(Object.keys(CASH).filter(key=>integer(raw.cash.days[date]?.[key],1e9)).map(key=>[key,integer(raw.cash.days[date][key],1e9)]));
  }
  state.cash.recent=(Array.isArray(raw.cash?.recent)?raw.cash.recent:[]).slice(0,48).filter(entry=>Number.isSafeInteger(entry?.day)&&
   Number.isSafeInteger(entry.delta)&&Object.hasOwn(CASH,entry.category)&&typeof entry.label==="string").map(entry=>
   ({...entry,label:entry.label.slice(0,110),product:typeof entry.product==="string"?entry.product.slice(0,30):""}));
 }
 return {normalize,product,unit,stock,grades,add,take,removeGrades,move,merge,sum,allocate,proceeds,recent,summary,certification,certify,nextCertificate,certNotice,
  isConfectionery,confectioneryRoom,depositConfectionery,refillConfectionery,consumeOverflow,markOverflow,
  cropGrade,feedGrade,factoryGrade,recipeGrade,finishedGrade,setRouting,reserveCapacity,reserveQuote,upgradeReserve,RESERVE_TIERS,inventory,outputRooms,distributionQuote,distribute,reusable,retailRoute,stockBalance,stockTotals,transferQuote,transferLots,availableMarket,transferReserve,transferLivestock,sample,tickDay,contractOffer,contractOffers,contractCapacity,contractGrades,contractEligibility,contractLine,handcraftedContract,moveContractStock,contract,GRADES,PREMIUM,PRODUCTS,MARKET_INGREDIENTS,STANDARDS,ROUTES,CASH};
}
const api={create,initial};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchProduction=api;
})(typeof window!=="undefined"?window:globalThis);
