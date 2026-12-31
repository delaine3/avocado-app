/* Sunpatch market orders, inventory, customer patience, and shift wages. */
(function(root){
"use strict";
const rules=typeof module==="object"&&module.exports?require("./core.js"):root.SunpatchSimple;
const production=rules.production;
const cropIds=Object.keys(rules.CROPS),goods=[...cropIds,...Object.keys(production.PRODUCTS),...Object.keys(production.MARKET_INGREDIENTS)];
// Keep existing stock valid while reserving a single capacity rule for future market tiers.
const MAX_STOCK=1e9;
function stockCapacity(farm){return MARKET_TIERS[farm?.market?.tier||0].storage;}
function stockRoom(farm,id){return production.outputRooms(farm,id).market;}
const MARKET_TIERS=[
 {name:"Farm stand",price:0,beds:0,orders:3,storage:180,service:1,arrival:1,bulk:12,livestockEvery:4},
 {name:"Covered market",price:2750,beds:12,orders:4,storage:420,service:.85,arrival:.92,bulk:18,livestockEvery:3},
 {name:"Market hall",price:6500,beds:18,orders:5,storage:900,service:.65,arrival:.78,bulk:28,livestockEvery:2}
];
// Preserve original tier indexes; further purchases expand storage, not production speed.
while (MARKET_TIERS.at(-1).storage<1e9) {
 const previous=MARKET_TIERS.at(-1),level=MARKET_TIERS.length;
 MARKET_TIERS.push({...previous,name:"Market storage expansion "+level,storage:Math.min(1e9,Math.ceil(previous.storage*1.5/10)*10),price:previous.price+25000});
}
const MAX_ORDERS=MARKET_TIERS.at(-1).orders;
const ARRIVAL_MS=14000;
const SERVICE_MS=rules.operations.WORK_DELAYS.market;
const MARKET_WORKER={name:"Rosa",hirePrice:325,dailyWage:48};
const INCENTIVES={
 tea:{label:"Offer tea",receipt:"Tea offered",price:4,extraMs:28000},
 voucher:{label:"Give a voucher",receipt:"Voucher offered",price:9,extraMs:55000}
};
const CUSTOMERS=[
 {name:"Nora",kind:"household",patience:82000,avatar:0},
 {name:"Luis",kind:"household",patience:61000,avatar:1},
 {name:"Priya",kind:"bulk",patience:118000,avatar:2},
 {name:"Min",kind:"household",patience:104000,avatar:3},
 {name:"Gabriel",kind:"bulk",patience:92000,avatar:1},
 {name:"Samira",kind:"household",patience:73000,avatar:2},
 {name:"Marlowe",kind:"premium",patience:96000,avatar:3}
];

function number(value,min,max,fallback){
 return Number.isSafeInteger(value)&&value>=min&&value<=max?value:fallback;
}
function inventory(raw,max){
 const stock={};
 for(const crop of goods){
  const count=number(raw?.[crop],1,max,0);
  if(count)stock[crop]=count;
 }
 return stock;
}
function sum(items){return Object.values(items).reduce((total,count)=>total+count,0);}
function value(items){
 return Object.entries(items).reduce((total,[crop,count])=>total+production.unit(crop)*count,0);
}
function orderFor(id,customer,items,createdAt,dueAt,incentive="",grade){
 const {name,kind,avatar}=CUSTOMERS[customer];
 const reward=Math.ceil(value(items)*(kind==="premium"?1.42:kind==="bulk"?1.28:1.12));
 return {id,customer,name,kind,avatar,items,createdAt,dueAt,incentive,reward,...(grade==="premium"?{grade}:{})};
}
function initial(){
 return {tier:0,clock:0,stock:{},orders:[orderFor(1,0,{carrot:1},0,CUSTOMERS[0].patience)],
  nextOrderId:2,nextArrivalAt:ARRIVAL_MS,nextServiceAt:0,secondCounter:false,nextCounterAt:0,served:0,missed:0,worker:{hired:false,paidUntil:0}};
}
function normalize(raw){
 const market=initial();
 if(!raw||typeof raw!=="object")return market;
 market.tier=number(raw.tier,0,MARKET_TIERS.length-1,0);
 market.clock=number(raw.clock,0,Number.MAX_SAFE_INTEGER,0);
 market.stock=inventory(raw.stock,MAX_STOCK);
 market.nextOrderId=number(raw.nextOrderId,2,Number.MAX_SAFE_INTEGER,2);
 market.nextArrivalAt=number(raw.nextArrivalAt,0,Number.MAX_SAFE_INTEGER,market.clock);
 market.nextServiceAt=number(raw.nextServiceAt,0,Number.MAX_SAFE_INTEGER,market.clock);
 market.secondCounter=market.tier>=2&&raw.secondCounter===true;
 market.nextCounterAt=number(raw.nextCounterAt,0,Number.MAX_SAFE_INTEGER,market.clock);
 market.served=number(raw.served,0,Number.MAX_SAFE_INTEGER,0);
 market.missed=number(raw.missed,0,Number.MAX_SAFE_INTEGER,0);
 if(raw.worker?.hired===true){
  market.worker={hired:true,paidUntil:number(raw.worker.paidUntil,0,8.64e15,0)};
 }
 if(Array.isArray(raw.orders)){
  const seen=new Set();
  market.orders=[];
  for(const rawOrder of raw.orders.slice(0,MAX_ORDERS)){
   const id=number(rawOrder?.id,1,Number.MAX_SAFE_INTEGER-1,0);
   const customer=number(rawOrder?.customer,0,CUSTOMERS.length-1,-1);
   const items=inventory(rawOrder?.items,36);
   const createdAt=number(rawOrder?.createdAt,0,market.clock,0);
   const dueAt=number(rawOrder?.dueAt,createdAt+1,Number.MAX_SAFE_INTEGER,0);
   if(!id||seen.has(id)||customer<0||!dueAt||!sum(items))continue;
   const incentive=Object.hasOwn(INCENTIVES,rawOrder.incentive)?rawOrder.incentive:"";
   market.orders.push(orderFor(id,customer,items,createdAt,dueAt,incentive,rawOrder.grade));
   market.nextOrderId=Math.max(market.nextOrderId,id+1);
   seen.add(id);
  }
 }
 return market;
}

function nextCustomer(farm,id,orders){
 const found=orders.map(order=>order.customer);
 const bulkEligible=farm.unlocked>=5||farm.harvests>=8||rules.ownsCarrier(farm,2);
 const start=(id-1)%CUSTOMERS.length;
 for(let offset=0;offset<CUSTOMERS.length;offset++){
  const index=(start+offset)%CUSTOMERS.length;
  if(!found.includes(index)&&(CUSTOMERS[index].kind==="premium"?farm.market.tier>=2:bulkEligible||CUSTOMERS[index].kind==="household"))return index;
 }
 return 0;
}
function nextOrder(farm,market){
 const id=market.nextOrderId++;
 const customer=nextCustomer(farm,id,market.orders);
 const {kind,patience}=CUSTOMERS[customer];
 const crops=cropIds.filter(crop=>rules.hasCrop(farm,crop));
 const livestock=[...(farm.bakery?.dairyLevel?["milk"]:[]),...(farm.bakery?.coopLevel?["eggs"]:[])];
 const tier=MARKET_TIERS[market.tier],every=tier.livestockEvery;
 const bottled=[];
 const crop=bottled.length?bottled[id%bottled.length]:livestock.length&&id%every===0?livestock[Math.floor(id/every)%livestock.length]:crops[(id-1)%crops.length];
 const thrivingBonus=farm.production.pressure==="thriving"?Math.min(5,Math.floor(farm.unlocked/12),Math.floor((market.stock[crop]||0)/6)):0;
 const requested=kind==="premium"?Math.min(24,8+Math.floor(farm.unlocked/4)+id%4):kind==="bulk"?Math.min(tier.bulk+thrivingBonus,3+Math.floor(farm.unlocked/4)+id%3+thrivingBonus+market.tier*4):
  farm.unlocked<3&&!rules.ownsCarrier(farm,1)?1:1+id%(rules.ownsCarrier(farm,3)?4:rules.ownsCarrier(farm,2)?3:2)+market.tier;
 const size=bottled.length?Math.min(requested,market.stock[crop]):requested;
 const quality=kind==="premium"&&[crop,...crops,...livestock].find(id=>stockForOrder(farm,id,"premium")>=size);
 const items={[quality||crop]:size};
 if(kind==="bulk"&&crops.length>1&&id%2===0){
  const second=crops[id%crops.length];
  items[second]=Math.max(1,Math.floor(size/2));
 }
 return orderFor(id,customer,items,market.clock,market.clock+Math.round(patience*(farm.production.pressure==="struggling"&&kind==="household"?1.2:1)),"",quality?"premium":undefined);
}
function orderById(farm,orderId){
 const id=typeof orderId==="string"?Number(orderId):orderId;
 return farm.market.orders.find(order=>order.id===id);
}
function saleableArtisan(farm,id,count,minimum="standard"){
 if(Object.hasOwn(root.SunpatchBakery?.RECIPES||{},id))return [];
 const contract=farm.production.commercial.order;
 const threshold=Math.max(0,production.GRADES.indexOf(minimum));
 let protectedCount=0,protectedGrade=0;
 if(contract?.accepted&&contract.due>rules.dayNumber(farm.dayClock)&&contract.items[id]){
  const grade=production.contractGrades(contract,id);protectedGrade=production.GRADES.indexOf(grade);
  protectedCount=Math.max(0,contract.items[id]-production.sum(production.allocate(production.grades(farm,"market",id),Infinity,grade)));
 }
 const result=[];
 for(const lot of rules.artisan.orderStock(farm,id,Infinity,"standard")){
  const grade=production.GRADES.indexOf(lot.grade),reserved=grade>=protectedGrade?Math.min(protectedCount,lot.count):0;
  protectedCount-=reserved;
  if(grade<threshold)continue;
  const n=Math.min(count,lot.count-reserved);if(n){result.push({...lot,count:n,earned:rules.artisan.price(lot,n)});count-=n;}
  if(!count)break;
 }
 return result;
}
function stockForOrder(farm,id,grade){
 return production.sum(production.allocate(production.availableMarket(farm,id),Infinity,grade))+saleableArtisan(farm,id,Infinity,grade).reduce((n,lot)=>n+lot.count,0);
}
function ready(farm,order){
 return !!order&&farm.market.clock<order.dueAt&&
  Object.entries(order.items).every(([crop,count])=>stockForOrder(farm,crop,order.grade)>=count);
}
function canServe(farm,orderId){return ready(farm,orderById(farm,orderId));}
function removeStock(stock,items){
 for(const [crop,count] of Object.entries(items)){
  stock[crop]-=count;
  if(!stock[crop])delete stock[crop];
 }
}
function orderReward(farm,order){
 const mixed=artisanOrder(farm,order,false);
 return mixed?.earned??order.reward+Object.entries(order.items).reduce((bonus,[id,count])=>
  bonus+Math.max(0,production.proceeds(id,production.allocate(production.availableMarket(farm,id),count,order.grade))-production.unit(id)*count),0);
}
function artisanOrder(farm,order,preferArtisan=true){
 if(!order||farm.market.clock>=order.dueAt)return null;
 const ordinary={},picks=[];
 let earned=order.reward;
 for(const [id,count] of Object.entries(order.items)){
  const regular=production.availableMarket(farm,id);
  const ordinaryCount=production.sum(production.allocate(regular,count,order.grade));
  const lots=saleableArtisan(farm,id,preferArtisan?count:count-ordinaryCount,order.grade);
  const premium=lots.reduce((sum,lot)=>sum+lot.count,0);
  const normal=production.allocate(regular,count-premium,order.grade);
  if(production.sum(normal)!==count-premium)return null;
  ordinary[id]=normal;picks.push(...lots);
  earned+=production.proceeds(id,normal)+lots.reduce((sum,lot)=>sum+lot.earned,0)-production.unit(id)*count;
 }
 return picks.length?{picks,ordinary,earned}:null;
}
function serve(farm,orderId,staff="",handcrafted=false){
 const market=farm.market;
 const order=orderById(farm,orderId);
 if(!order||market.clock>=order.dueAt)return {ok:false,message:"This customer has left."};
 const selected=artisanOrder(farm,order,handcrafted&&!staff);
 if(!selected&&(handcrafted||!ready(farm,order)))return {ok:false,message:`Bring the rest of ${order.name}’s order to the market.`};
 const reward=selected?.earned??orderReward(farm,order);
 const ordinary=selected?Object.fromEntries(Object.entries(selected.ordinary).map(([id,lot])=>[id,production.sum(lot)])):order.items;
 for(const [id,count] of Object.entries(ordinary))if(count)production.removeGrades(farm,"market",id,selected?.ordinary[id]||production.allocate(production.availableMarket(farm,id),count,order.grade));
 removeStock(market.stock,Object.fromEntries(Object.entries(ordinary).filter(([,count])=>count)));
 if(selected)rules.artisan.orderRevenue(farm,selected.picks);
 market.orders=market.orders.filter(candidate=>candidate!==order);
 rules.notifications?.record(farm,"production","Market","served","Customers served",1,{tab:"customers"});
 market.served++;
 if(market.tier)rules.operations.use(farm,"market",1);
 market.nextArrivalAt=Math.min(market.nextArrivalAt,market.clock+(market.orders.length?4500:450));
 const livestock=Object.fromEntries(Object.entries(order.items).filter(([id])=>id==="milk"||id==="eggs"));
 const portions=Object.entries(order.items).map(([id,count])=>count+" "+production.product(id)[count===1?"singular":"plural"]);
 const source=(staff?staff+" sold ":"Market sale · ")+portions.join(", ");
 const livestockRevenue=Object.keys(livestock).length?Math.floor(reward*value(livestock)/value(order.items)):0;
 rules.economy?.produce(farm,"market",sum(order.items));
 if(livestockRevenue)rules.recordCoins(farm,livestockRevenue,"revenue",{category:"livestock",label:source,product:Object.keys(livestock)[0]});
 if(reward>livestockRevenue)rules.recordCoins(farm,reward-livestockRevenue,"revenue",{category:"market",label:source,product:Object.keys(order.items).find(id=>!Object.hasOwn(livestock,id))});
 return {ok:true,action:"serve",order,count:sum(order.items),earned:reward,message:`Served ${order.name} · ${reward} gold`};
}
// Scheduled hours are not the same as actual staffed trading hours.
function tradeAvailability(farm,now=farm.dayClock){
 const hours=rules.operations.opening(farm,"market",now);
 if(!hours.open)return {open:false,code:"outside-hours",hours,label:"Closed · opens at "+hours.next};
 if(hours.shift.index===0||status(farm,now)==="working")return {open:true,code:"open",hours,label:"Open"};
 const duty=status(farm,now);
 const reason=({unpaid:"Shift wages unpaid",training:"Attendant in training",unqualified:"Food safety training required",commute:"Attendant commuting",leave:"Attendant on leave",rest:"Attendant resting",covering:"Attendant covering another post"})[duty]||"No attendant on duty";
 return {open:false,code:"staffing",hours,duty,reason,label:"Temporarily closed · "+reason+" ("+hours.shift.name.toLowerCase()+" shift)"};
}
function openForTrade(farm,now=farm.dayClock){
 return tradeAvailability(farm,now).open;
}
function canAcceptDelivery(farm,carriedOnly=false){
 const returning=!carriedOnly&&rules.operations.tractorRental(farm)?.returning;
 const carried=returning?{}:rules.normalizeInventory(farm.carriedByCrop,farm.carried);
 const loaded=carriedOnly?{}:rules.normalizeInventory(farm.loadedByCrop,farm.loaded);
 const open=openForTrade(farm),artisan=rules.artisan;
 const protectedCargo={...(!returning?artisan.cargo(farm,"carried"):{}),...(!carriedOnly?artisan.cargo(farm,"loaded"):{})};
 return Object.keys({...carried,...loaded,...protectedCargo}).some(id=>{
  if(!open)return (farm.production.holding[id]||0)+artisan.total(farm,"holding",id)<stockCapacity(farm);
  const room=production.outputRooms(farm,id,"reserve");
  return room.market+room.storage>0;
 });
}
function deposit(farm,carriedOnly=false){
 const returning=!carriedOnly&&rules.operations.tractorRental(farm)?.returning;
 const count=returning?rules.loadedCount(farm):carriedOnly?rules.carriedCount(farm):rules.totalProduce(farm);
 if(!count)return {ok:false,message:"Harvest produce to stock the market."};
 farm.carriedByCrop=rules.normalizeInventory(farm.carriedByCrop,farm.carried);
 if(!carriedOnly)farm.loadedByCrop=rules.normalizeInventory(farm.loadedByCrop,farm.loaded);
 const closed=!openForTrade(farm);
 const basket=returning?{count:0,cargo:{}}:unload(farm,"carried",farm.carried,closed);
 farm.carried-=basket.count;
 const loaded=carriedOnly?{count:0,cargo:{}}:unload(farm,"loaded",farm.loaded,closed);
 farm.loaded-=loaded.count;
 const artisan=[...(returning?[]:[rules.artisan.deliver(farm,"carried",closed)]),...(carriedOnly?[]:[rules.artisan.deliver(farm,"loaded",closed)])];
 const delivered=basket.count+loaded.count+artisan.reduce((sum,result)=>sum+result.count,0);
 if(!delivered)return {ok:false,message:closed?"After-hours delivery bay is full. Cargo stays aboard.":"Market and farm reserve are full. Cargo stays aboard."};
 const cargo={...basket.cargo};
 for(const batch of [loaded,...artisan])for(const [id,amount] of Object.entries(batch.cargo))cargo[id]=(cargo[id]||0)+amount;
 return {ok:true,action:"deposit",count:delivered,cargo,message:`Delivered ${delivered} to ${closed?"the after-hours delivery bay":"market and farm reserve"}${count===delivered?"":" · "+(count-delivered)+" still aboard"}`};
}
function unload(farm,origin,limit,hold=false){
 const source=production.stock(farm,origin),cargo={};
 let count=0;
 for(const [id,available] of Object.entries(source)){
  let left=available;
  if(hold){
   const stock=farm.production.holding,qty=Math.min(available,limit-count,Math.max(0,stockCapacity(farm)-(stock[id]||0)-rules.artisan.total(farm,"holding",id)));
   if(qty){
    production.add(farm,"holding",id,production.take(farm,origin,id,qty));
    stock[id]=(stock[id]||0)+qty;source[id]-=qty;if(!source[id])delete source[id];
    cargo[id]=qty;count+=qty;
   }
   continue;
  }
  const result=production.distribute(farm,id,Math.min(available,limit-count),qty=>{
   const lot=production.take(farm,origin,id,qty,left);
   left-=qty;
   return lot;
  },"reserve");
  if(!result.count)continue;
  cargo[id]=result.count;
  count+=result.count;
  if(left)source[id]=left;else delete source[id];
  if(count===limit)break;
 }
 return {cargo,count};
}
function canDeliverCrate(farm,field){
 const hold=!openForTrade(farm);
 return Object.keys(production.stock(farm,"crate:"+field)).some(id=>{
  if(hold)return (farm.production.holding[id]||0)<stockCapacity(farm);
  const {storage,market}=production.outputRooms(farm,id,"reserve");
  return storage+market>0;
 });
}
function deliverCrate(farm,field,limit){
 return unload(farm,"crate:"+field,limit,!openForTrade(farm)).count;
}

function demand(farm){
 const {clock,orders,stock}=farm.market;
 const requested={};
 for(const order of orders){
  if(order.dueAt<=clock)continue;
  for(const [crop,count] of Object.entries(order.items))requested[crop]=(requested[crop]||0)+count;
 }
 const contract=farm.production.commercial.order;
 if(contract?.due>rules.dayNumber(farm.dayClock))
  for(const [id,count] of Object.entries(contract.items))requested[id]=(requested[id]||0)+count;
 return goods.filter(crop=>rules.hasCrop(farm,crop)||stock[crop]||requested[crop]||farm.production.reserve[crop]).map(crop=>{
  const available=stock[crop]||0,wanted=requested[crop]||0;
  return {crop,stock:available,requested:wanted,shortage:Math.max(0,wanted-available),surplus:Math.max(0,available-wanted)};
 });
}
function wholesaleDetails(farm){
 const items=Object.fromEntries(demand(farm).filter(row=>row.surplus&&(Object.hasOwn(rules.CROPS,row.crop)||row.crop==="milk"||row.crop==="eggs")).map(row=>[row.crop,row.surplus]));
 const earned=Object.entries(items).reduce((total,[crop,count])=>total+production.proceeds(crop,production.allocate(production.grades(farm,"market",crop),count),.7),0);
 return {items,count:sum(items),earned};
}
function wholesaleValue(farm){return wholesaleDetails(farm).earned;}
function wholesale(farm){
 const {items,count,earned}=wholesaleDetails(farm);
 if(!count)return {ok:false,message:"Current orders need all your market stock."};
 for(const [id,qty] of Object.entries(items)){
  const payout=production.proceeds(id,production.take(farm,"market",id,qty),.7);
  rules.recordCoins(farm,payout,"revenue",{category:Object.hasOwn(production.PRODUCTS,id)?"livestock":"wholesale",
   label:"Wholesale · "+qty+" "+production.product(id).plural,product:id});
 }
 removeStock(farm.market.stock,items);
 return {ok:true,action:"wholesale",count,earned,cargo:items,message:`Sold ${count} surplus ${count===1?"item":"items"} · ${earned} gold`};
}
function nextMarketUpgrade(farm){return MARKET_TIERS[farm.market.tier+1]||null;}
function canUpgradeMarket(farm){
 const tier=nextMarketUpgrade(farm);
 return !!tier&&farm.unlocked>=tier.beds&&farm.coins>=tier.price+rules.seedReserve(farm);
}
function upgradeMarket(farm){
 const tier=nextMarketUpgrade(farm);
 if(!tier)return {ok:false,message:"The market hall is fully expanded."};
 if(farm.unlocked<tier.beds)return {ok:false,message:`Open ${tier.beds} beds to expand the market.`};
 if(!canUpgradeMarket(farm))return {ok:false,message:`Save ${tier.price+rules.seedReserve(farm)} gold for the market upgrade.`};
 rules.recordCoins(farm,-tier.price);
 farm.market.tier++;
 return {ok:true,action:"upgrade-market",spent:tier.price,message:`${tier.name} built · ${tier.orders} customer slots`};
}

function canIncentivize(farm,orderId,incentiveId="tea"){
 const order=orderById(farm,orderId);
 const incentive=Object.hasOwn(INCENTIVES,incentiveId)?INCENTIVES[incentiveId]:null;
 return !!order&&!!incentive&&farm.market.clock<order.dueAt&&!order.incentive&&
  farm.coins>=incentive.price+rules.seedReserve(farm);
}
function incentivize(farm,orderId,incentiveId="tea"){
 const order=orderById(farm,orderId);
 if(!order||farm.market.clock>=order.dueAt)return {ok:false,message:"This customer has left."};
 if(order.incentive)return {ok:false,message:`${order.name} is already waiting longer.`};
 const incentive=Object.hasOwn(INCENTIVES,incentiveId)?INCENTIVES[incentiveId]:null;
 if(!incentive)return {ok:false,message:"Choose an incentive first."};
 if(!canIncentivize(farm,orderId,incentiveId))return {ok:false,message:`Save ${incentive.price+rules.seedReserve(farm)} gold to offer this incentive.`};
 rules.recordCoins(farm,-incentive.price);
 order.incentive=incentiveId;
 order.dueAt+=incentive.extraMs;
 return {ok:true,action:"incentivize",order,spent:incentive.price,message:`${order.name} will wait ${incentive.extraMs/1000} seconds longer.`};
}

function status(farm,now=farm.dayClock){
 const {worker}=farm.market;
 if(!worker.hired&&!rules.operations.extraStaff(farm,"market",now))return "player";
 return rules.operations.shift(farm,"market",worker,now);
}
function canHire(farm){
 return !farm.market.worker.hired&&farm.coins>=MARKET_WORKER.hirePrice+MARKET_WORKER.dailyWage+rules.seedReserve(farm);
}
function hire(farm,now=farm.dayClock){
 const {name,hirePrice,dailyWage}=MARKET_WORKER;
 if(farm.market.worker.hired)return {ok:false,message:`${name} is already hired.`};
 const cost=hirePrice+dailyWage;
 if(!canHire(farm))return {ok:false,message:`Save ${cost+rules.seedReserve(farm)} gold to hire ${name}.`};
 const identity=rules.operations.employmentBlock(farm,"market",name);
 if(identity)return {ok:false,message:identity};
 rules.recordCoins(farm,-hirePrice);rules.recordCoins(farm,-dailyWage,"wages",now);
 farm.market.worker={hired:true,paidUntil:rules.dayEnd(now)};
 rules.operations.startEmployment(farm,"market");
 farm.market.nextServiceAt=farm.market.clock+SERVICE_MS;
 return {ok:true,action:"hire",spent:cost,message:`${rules.operations.employeeName(farm,"market",name)} hired for the market`};
}
function dismiss(farm){
 if(!farm.market.worker.hired)return {ok:false,message:"You’re already running the market."};
 const name=rules.operations.employeeName(farm,"market",MARKET_WORKER.name);
 farm.market.worker={hired:false,paidUntil:0};
 rules.operations.dismiss(farm,"market");
 return {ok:true,action:"dismiss",message:`${name} dismissed`};
}
function payWorker(farm,now=farm.dayClock,events=[]){
 const {name,dailyWage}=MARKET_WORKER;
 const spent=rules.operations.pay(farm,"market",farm.market.worker,dailyWage,now);
 if(!spent)return false;
 events.push({type:"payroll",spent,message:"Paid "+name+" "+spent+" gold for this Sunpatch day."});
 return true;
}
function serviceDelay(farm,tier=farm.market.tier,speed=rules.operations.trainedRate(farm,"market")){
 return Math.round(SERVICE_MS*MARKET_TIERS[tier].service*speed*rules.operations.efficiency(farm,"market"));
}
function counterQuote(farm){
 if(farm.market.secondCounter)return null;
 return {price:46000,blockers:[farm.market.tier<2?"Build Market Hall first":"",farm.unlocked<36?"Open 36 beds first":""].filter(Boolean)};
}
function expandCounter(farm){
 const quote=counterQuote(farm);
 if(!quote)return {ok:false,message:"The second counter is already installed."};
 const funds=rules.affordability(farm,quote.price,quote.blockers);
 if(!funds.ok)return {ok:false,message:[...funds.blockers,...(funds.shortfall?[funds.shortfall+" gold short"]:[])].join(" · ")};
 rules.recordCoins(farm,-quote.price,"expenses",{category:"capital",label:"Market Hall · second counter"});
 farm.market.secondCounter=true;
 return {ok:true,message:"Second counter installed. Recruit its attendant under People."};
}
// Sell a small retail basket when no listed order can be served. Leave contractual
// and waiting-customer quantities untouched, and never sell from Pantry or Reserve.
function retailPlan(farm){
 const m=farm.market,held={};
 for(const order of m.orders)if(order.dueAt>m.clock)for(const [id,n] of Object.entries(order.items))held[id]=(held[id]||0)+n;
 const ids=[...new Set([...goods,...rules.artisan.lots(farm,"market").map(l=>l.id)])];
 const rows=ids.filter(id=>Object.hasOwn(rules.CROPS,id)||id==="milk"||id==="eggs").map(id=>{
  const ordinary=production.sum(production.availableMarket(farm,id)),handmade=saleableArtisan(farm,id,Infinity).reduce((n,l)=>n+l.count,0);
  const regionalHold=rules.regional?.salesHold(farm,id)||0;
  return {id,ordinary,handmade,free:Math.max(0,ordinary+handmade-(held[id]||0)-regionalHold)};
 }).filter(r=>r.free>0&&(!Object.hasOwn(rules.CROPS,r.id)||r.handmade>0)).sort((a,b)=>Number(b.handmade>0)-Number(a.handmade>0)||Number(!Object.hasOwn(rules.CROPS,b.id))-Number(!Object.hasOwn(rules.CROPS,a.id))||b.free-a.free||a.id.localeCompare(b.id));
 return rows.find(r=>Object.hasOwn(rules.CROPS,r.id)||r.id==="milk"||r.id==="eggs")||null;
}
function stageFinishedRetail(farm,limit){
 if(!farm.bakery?.pantry||!farm.bakery.level||limit<=0)return 0;
 let moved=0;
 const ids=[...new Set([...Object.keys(farm.bakery.pantry),...rules.artisan.lots(farm,"pantry").map(l=>l.id)])];
 for(const id of ids){
  if(moved>=limit)break;
  if(production.isConfectionery(id)||production.retailRoute(id)!=="market")continue;
  const held=farm.bakery.orders.reduce((n,o)=>n+(o.dueAt>farm.bakery.clock?(o.items[id]||0):0),0);
  // Handcrafted dairy deposited in the pantry was routed there by Creamery production.
  // Only handcrafted dairy already routed or transferred to Market is available to its retail counter.
  const normal=farm.bakery.pantry[id]||0;
  const lots=root.SunpatchBakery?.PROCESSING[id]?.facility==="creamery"?[]:rules.artisan.lots(farm,"pantry",id);
  const handmade=lots.reduce((total,lot)=>total+lot.count,0);
  let n=Math.min(limit-moved,Math.max(0,normal+handmade-held),production.outputRooms(farm,id).market);
  if(farm.grocery?.level)n=Math.min(n,Math.max(0,normal+handmade-(farm.grocery.reserves[id]??(production.reusable(id)?12:0))));
  if(!n)continue;
  const take=production.allocate(production.grades(farm,"pantry",id),Math.min(n,normal));
  const q=production.sum(take);
  if(q){const result=production.transferLots(farm,id,"pantry","market",take);if(result.ok){moved+=result.count;n-=result.count;}}
  for(const lot of lots){
   if(n<=0)break;const result=rules.artisan.transfer(farm,"pantry",lot.code,"market",n);
   if(result.ok){moved+=result.count;n-=result.count;}
  }
 }
 return moved;
}
function retailSale(farm,staff){
 if(!openForTrade(farm))return null;
 const row=retailPlan(farm);if(!row||rules.transit&&!rules.transit.customerAccess(farm,"market"))return null;
 const n=Math.min(row.free,Math.max(3,Math.floor(MARKET_TIERS[farm.market.tier].bulk/3))),artisan=saleableArtisan(farm,row.id,Math.min(row.handmade,n),"standard");
 const crafted=artisan.reduce((sum,lot)=>sum+lot.count,0);
 const normal=production.allocate(production.availableMarket(farm,row.id),n-crafted),count=crafted+production.sum(normal);
 if(!count)return null;
 const earned=production.proceeds(row.id,normal)+artisan.reduce((sum,lot)=>sum+lot.earned,0),name=production.product(row.id)?.name||root.SunpatchBakery?.RECIPES[row.id]?.name||row.id;
 if(production.sum(normal)){production.removeGrades(farm,"market",row.id,normal);removeStock(farm.market.stock,{[row.id]:production.sum(normal)});}
 if(artisan.length)rules.artisan.orderRevenue(farm,artisan);
 rules.economy?.produce(farm,"market",count);
 rules.recordCoins(farm,earned,"revenue",{category:row.id==="milk"||row.id==="eggs"?"livestock":"market",label:staff+" · Walk-in sale · "+count+" "+name,product:row.id});
 rules.notifications?.record(farm,"production","Market","served","Customers served",1,{tab:"customers"});
 farm.market.served++;
 return {ok:true,action:"retail",product:row.id,count,earned,message:"Walk-in sale · "+count+" "+name+" · "+earned+" gold"};
}
function workerDuty(farm,now=farm.dayClock,takeover=false,key="market"){
 const assistant=key==="bakery:marketAssistant";
 const shift=assistant?root.SunpatchBakery.staffStatus(farm,"marketAssistant",now):status(farm,now),market=farm.market;
 if(shift!=="working")return {state:shift,pending:0};
 const orders=market.orders.filter(order=>order.dueAt>market.clock);
 const stocked=orders.filter(order=>ready(farm,order));
 const contract=farm.production.commercial.order;
 const reserved=contract?.accepted&&contract.due>rules.dayNumber(now)?contract:null;
 const available=stocked;
 const held=reserved&&orders.some(order=>!ready(farm,order)&&Object.entries(order.items).every(([id,count])=>
  production.sum(production.allocate(production.grades(farm,"market",id),Infinity,order.grade))>=count));
 const pending=available.length,order=available[0];
 if(takeover)return {state:"blocked",reason:"Player has taken over the counter",pending};
 if(order)return {state:"working",reason:market.clock<(assistant?market.nextCounterAt:market.nextServiceAt)?"Between orders":"Ready to serve",pending,order};
 if(retailPlan(farm))return {state:"working",reason:"Serving walk-in shoppers",pending:0,retail:true};
 if(held)return {state:"blocked",reason:"Stock reserved for "+(reserved.name||"an accepted commercial order"),pending:0,orders:orders.length};
 if(orders.length){
  const waiting=orders[0];
  const [id,count]=Object.entries(waiting.items).find(([id,count])=>stockForOrder(farm,id,waiting.grade)<count);
  const stock=stockForOrder(farm,id,waiting.grade),name=production.product(id).name;
  return {state:"blocked",reason:`${name} · ${stock} / ${count}${waiting.grade?" at "+waiting.grade+" grade":""}`,
   requirement:{type:"resource",id,from:"market",amount:count,grade:waiting.grade},pending:0,orders:orders.length,stock};
 }
 return {state:"waiting",reason:"No customers waiting",pending:0};
}
function tick(farm,deltaMs,now=farm.dayClock,playerAtCounter=false){
 const events=[];
 if(!Number.isFinite(deltaMs)||deltaMs<1)return {changed:false,events};
 const market=farm.market;
 const replenished=production.refillConfectionery(farm);
 if(replenished)events.push({type:"pantry-refill",message:"Confectionery reserve replenished the Bakery pantry."});
 market.clock+=Math.floor(deltaMs);
 let walkouts=0;
 market.orders=market.orders.filter(order=>{
  if(order.dueAt>market.clock)return true;
  market.missed++;walkouts++;
  events.push({type:"expired",order,message:`${order.name} left without their order.`});
  return false;
 });
 if(walkouts)rules.notifications?.record(farm,"production","Market","walkouts","Walk-ins left",walkouts,{tab:"customers"});
 const open=openForTrade(farm,now);
 if(open&&rules.artisan.total(farm,"holding")){
  const result=rules.artisan.deliver(farm,"holding",false);
  if(result.count)events.push({type:"holding-unloaded",count:result.count});
 }
 if(open&&Object.keys(farm.production.holding).length){
  const result=unload(farm,"holding",Infinity);
  if(result.count)events.push({type:"holding-unloaded",count:result.count});
 }
 payWorker(farm,now,events);
 const counters=[["market","nextServiceAt",MARKET_WORKER.name]];
 if(market.secondCounter)counters.push(["bakery:marketAssistant","nextCounterAt",root.SunpatchBakery.STAFF.marketAssistant.name]);
 for(const [key,slot,fallback] of counters){
  const delay=serviceDelay(farm,market.tier,rules.operations.trainedRate(farm,key));
  if(market[slot]>market.clock+delay+2500)market[slot]=market.clock+delay;
  if(market.clock<market[slot])continue;
  const onShift=key==="market"?status(farm,now)==="working":root.SunpatchBakery.staffStatus(farm,"marketAssistant",now)==="working";
  if(open&&onShift&&!playerAtCounter){
   const limit=Math.max(12,MARKET_TIERS[market.tier].bulk),finished=stageFinishedRetail(farm,limit);
   const moved=finished+rules.logistics.restockMarket(farm,Math.max(0,limit-finished));
   if(moved){
    market[slot]=market.clock+delay;
    rules.operations.noteAction(farm,key,"Restocked "+moved+" units from storage");
    events.push({type:"restocked",count:moved});
   }
  }
  const work=workerDuty(farm,now,playerAtCounter,key);
  if(!open||!work.order&&!work.retail)continue;
  const name=rules.operations.employeeName(farm,key,fallback,true),result=work.order?serve(farm,work.order.id,name):retailSale(farm,name);
  if(!result?.ok)continue;
  market[slot]=market.clock+delay;
  if(rules.business.recordTask(farm,key,{value:result.earned,asset:"market",action:result.order?"Served "+result.order.name:result.message}))market[slot]+=2500;
  events.push({type:result.order?"served":"retail",worker:name,...result});
 }

 const queueSize=farm.unlocked>=6?MARKET_TIERS[market.tier].orders:farm.unlocked>=2?2:1;
 if(open&&market.orders.length<queueSize&&(market.clock>=market.nextArrivalAt||
  market.clock+1200>=market.nextArrivalAt&&rules.transit?.hasAdmission(farm,"market"))){
  const pace=Math.round(ARRIVAL_MS*MARKET_TIERS[market.tier].arrival),id=market.nextOrderId;
  if(!farm.neighborhood.open){
   const order=nextOrder(farm,market);
   order.dueAt=market.clock+Math.ceil((order.dueAt-market.clock)*.75);
   market.orders.push(order);market.nextArrivalAt=market.clock+pace;
   events.push({type:"arrival",order,message:`${order.name} placed an order.`});
   return {changed:true,events};
  }
  const held=Object.create(null);
  for(const order of market.orders)for(const [product,n] of Object.entries(order.items))held[product]=(held[product]||0)+n;
  const choices=[...new Set([...Object.keys(market.stock),...rules.artisan.lots(farm,"market").map(lot=>lot.id)])].filter(product=>cropIds.includes(product)||product==="eggs"||product==="milk")
   .map(product=>({product,count:stockForOrder(farm,product)-(held[product]||0)-(rules.regional?.salesHold(farm,product)||0)})).filter(row=>row.count>0);
  choices.sort((a,b)=>b.count-a.count);
  const reviews=market.served+market.missed;
  const appeal=Math.min(1.3,.76+Math.min(.18,choices.length*.036)+.36*(market.served+3)/(reviews+6));
  if(choices.length&&(!rules.transit||rules.transit.customerAccess(farm,"market",pace,appeal))){
   const customer=nextCustomer(farm,id,market.orders);
   const quality=CUSTOMERS[customer].kind==="premium"&&choices.find(({product})=>stockForOrder(farm,product,"premium")>(held[product]||0));
   const {product,count}=quality||choices[(id-1)%Math.min(5,choices.length)];
   const saleable=quality?stockForOrder(farm,product,"premium")-(held[product]||0):count;
   const order=orderFor(id,customer,{[product]:Math.min(saleable,1+id%(2+market.tier))},market.clock,market.clock+21000,"",quality?"premium":undefined);
   market.nextOrderId++;market.orders.push(order);
   market.nextArrivalAt=market.clock+(farm.neighborhood.open?Math.max(2200,Math.floor(pace*.5)):pace);
   events.push({type:"arrival",order,message:`${order.name} placed an order.`});
  }else market.nextArrivalAt=market.clock+3000;
 }
 return {changed:events.length>0,events};
}

const api={tradeAvailability,openForTrade,counterQuote,expandCounter,workerDuty,serviceDelay,MAX_STOCK,stockCapacity,stockRoom,stockForOrder,goods,orderReward,retailPlan,retailSale,stageFinishedRetail,MARKET_WORKER,INCENTIVES,initial,normalize,tick,deposit,canAcceptDelivery,canDeliverCrate,deliverCrate,serve,artisanOrder,canServe,canIncentivize,
 incentivize,hire,canHire,dismiss,status,payWorker,demand,wholesale,wholesaleValue,wholesaleDetails,
 MARKET_TIERS,nextMarketUpgrade,canUpgradeMarket,upgradeMarket};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchMarket=api;
})(typeof window!=="undefined"?window:globalThis);
