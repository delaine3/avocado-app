/* Permanent dispatch staff and numeric inventory work. Freight stays on the existing driver route. */
(function(root){
"use strict";
const STAFF=["logisticsCoordinator","logisticsAssistant","logisticsDispatcher"],KEY="bakery:"+STAFF[0];
const DELEGATES={fertilizer:"fertilizerCoordinator",harvest:"harvestCoordinator"};
const TIERS=[null,
 {name:"Dispatch office",price:21000,capacity:240,work:22,interval:9000,staff:1},
 {name:"Handling warehouse",price:73000,capacity:650,work:44,interval:6600,staff:2},
 {name:"Estate cold warehouse",price:162000,capacity:1400,work:82,interval:4700,staff:3}];
// Preserve original tier indexes; further purchases expand storage, not production speed.
while (TIERS.at(-1).capacity<1e9) {
 const previous=TIERS.at(-1),level=TIERS.length;
 TIERS.push({...previous,name:"Dispatch warehouse expansion "+level,capacity:Math.min(1e9,Math.ceil(previous.capacity*1.5/10)*10),price:previous.price+85000});
}
const PANTRY_STAPLES=["chocolate","flour","sugar","milk","eggs","cream","butter","cornmeal","wheat"];
const AUTO_TRACTOR_SPEEDS=[
 {name:"Standard automatic tractor",time:100,price:0,beds:0},
 {name:"Automatic tractor engine tune",time:85,price:8500,beds:0},
 {name:"Automatic tractor transmission",time:70,price:17500,beds:30},
 {name:"Automatic tractor performance engine",time:55,price:35000,beds:48}
];
const AUTO_TRACTOR_BODIES=[
 {name:"Standard automatic tractor bed",capacity:18,price:0,beds:0},
 {name:"Extended automatic tractor bed",capacity:36,price:6500,beds:18},
 {name:"High-sided automatic tractor bed",capacity:72,price:14500,beds:30},
 {name:"Estate automatic tractor body",capacity:120,price:29000,beds:42},
 {name:"High-capacity automatic tractor body",capacity:180,price:52000,beds:48},
 {name:"256-unit automatic tractor body",capacity:256,price:75000,beds:48},
 {name:"512-unit automatic tractor body",capacity:512,price:125000,beds:48},
 {name:"1,024-unit automatic tractor body",capacity:1024,price:200000,beds:48},
 {name:"2,048-unit automatic tractor body",capacity:2048,price:320000,beds:48}
];
const FRUIT_NAMES=["carrot","strawberry","blueberry","pineapple","watermelon","grape","kiwi","peach","cherry","apple","orange"];
const initial=()=>({tier:0,autoTractor:0,autoTractorSpeed:0,collections:[],collectionDays:{},warehouse:{},groceryReserved:{},groceryFreight:{},groceryOrders:[],grocerySerial:1,reserves:true,reservePolicySet:true,rare:false,auto:true,history:[],next:0,freight:-1,blocker:null,delegation:{fertilizer:true,harvest:true,fields:0,spentFertilizer:0,spentFreight:0,delivered:0,issues:{}}});
const total=stock=>Object.values(stock||{}).reduce((a,b)=>a+b,0);
const valid=(n,size)=>Number.isSafeInteger(n)&&n>=0?n<=size?n:size:0;
function create(rules){
 const production=rules.production,ops=rules.operations;
 const product=id=>production.product(id)?.name||id;
 const tier=farm=>TIERS[farm.logistics.tier];
 function restore(raw){
  if(!raw||typeof raw!=="object")return initial();
  const state=initial();state.tier=valid(raw.tier,TIERS.length-1);state.autoTractor=valid(raw.autoTractor,AUTO_TRACTOR_BODIES.length-1);
  state.autoTractorSpeed=valid(raw.autoTractorSpeed,AUTO_TRACTOR_SPEEDS.length-1);
  for(const [id,count] of Object.entries(raw.warehouse||{}))if(production.product(id)&&valid(count,1e9))state.warehouse[id]=valid(count,1e9);
  for(const key of Object.keys(DELEGATES))state.delegation[key]=raw.delegation?.[key]!==false;
  for(const key of ["fields","spentFertilizer","spentFreight","delivered"])state.delegation[key]=valid(raw.delegation?.[key],1e12);
  const cargoOf=raw=>Object.fromEntries(Object.entries(raw||{}).filter(([id,n])=>Object.hasOwn(rules.CROPS,id)&&Number.isSafeInteger(n)&&n>0).map(([id,n])=>[id,Math.min(n,1e9)]));
  state.collections=Array.isArray(raw.collections)?raw.collections.slice(0,400).flatMap(entry=>{
   if(!entry||!Number.isSafeInteger(entry.at)||entry.at<0||!rules.FIELDS[entry.field])return [];
   const cargo=cargoOf(entry.cargo);
   return total(cargo)?[{at:entry.at,field:entry.field,cargo,capacity:valid(entry.capacity,10000),receiving:entry.receiving==="After-hours delivery bay"?"After-hours delivery bay":"Market / farm reserve",tier:Object.hasOwn(ops.DRIVERS,entry.tier)?entry.tier:"local",delegated:entry.delegated===true}]:[];
  }):[];
  for(const [day,fields] of Object.entries(raw.collectionDays||{}).filter(([day])=>/^\d+$/.test(day)).sort((a,b)=>Number(b[0])-Number(a[0])).slice(0,30)){
   state.collectionDays[day]=Object.fromEntries(Object.entries(fields||{}).filter(([field])=>rules.FIELDS[Number(field)]).map(([field,cargo])=>[field,cargoOf(cargo)]));
  }
  for(const key of ["groceryReserved","groceryFreight"])for(const [id,n] of Object.entries(raw[key]||{}))
   if(rules.grocery?.processed(id)&&Number.isSafeInteger(n)&&n>0)state[key][id]=Math.min(n,1e9);
  state.grocerySerial=Math.max(1,valid(raw.grocerySerial,Number.MAX_SAFE_INTEGER));
  for(const row of (Array.isArray(raw.groceryOrders)?raw.groceryOrders:[]).slice(0,5000)){
   if(!row||!Number.isSafeInteger(row.id)||row.id<1||!rules.grocery?.processed(row.product)||
    !["market","pantry","baked","juice-finished","reserve","logistics-warehouse","recovered"].includes(row.source)||
    !["reserved","in-transit","delivered"].includes(row.status)||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>360)continue;
   state.groceryOrders.push({id:row.id,product:row.product,source:row.source,qty:row.qty,status:row.status,
    requester:typeof row.requester==="string"?row.requester.slice(0,80):"Player",expires:valid(row.expires,1e12),boxSize:row.boxSize===12?12:6});
   state.grocerySerial=Math.max(state.grocerySerial,row.id+1);
  }
  state.auto=raw.auto!==false;state.rare=raw.rare===true;state.reserves=raw.reservePolicySet===true?raw.reserves!==false:true;state.reservePolicySet=true;
  state.freight=Number.isInteger(raw.freight)&&rules.FIELDS[raw.freight]?raw.freight:-1;
  state.next=valid(raw.next,1e12);
  state.history=Array.isArray(raw.history)?raw.history.slice(0,18).flatMap(entry=>
   Number.isSafeInteger(entry?.at)&&typeof entry.message==="string"?[{at:entry.at,message:entry.message.slice(0,150),warning:Boolean(entry.warning)}]:[]):[];
  return state;
 }
 function quote(farm){
  const next=TIERS[farm.logistics.tier+1];
  if(!next)return null;
  return {next,current:tier(farm),...rules.affordability(farm,next.price,(farm.logistics.tier===0?[farm.unlocked<=rules.FIELDS.find(field=>field.shortName==="Willowbank").start?"Open Willowbank Field first":""]:[farm.unlocked<30?"Open 30 beds first":"",farm.farmhouse<4?"Build Orchard manor first":""]).filter(Boolean))};
 }
 function upgrade(farm){
  const offer=quote(farm);
  if(!offer||!offer.ok)return {ok:false,message:offer?.blockers.join(" · ")||(offer?.shortfall?offer.shortfall+" gold short":"Storage is fully expanded.")};
  rules.recordCoins(farm,-offer.next.price,"expenses",{category:"capital",label:offer.next.name});farm.logistics.tier++;
  return {ok:true,message:offer.next.name+" opened."};
 }
 function autoTractor(farm){return AUTO_TRACTOR_BODIES[farm.logistics.autoTractor||0];}
 function autoTractorQuote(farm){
  const next=AUTO_TRACTOR_BODIES[(farm.logistics.autoTractor||0)+1];
  if(!next)return null;
  const blockers=[!farm.logistics.tier?"Build the dispatch office first":"",farm.unlocked<next.beds?"Open "+next.beds+" beds first":""].filter(Boolean);
  return {...next,...rules.affordability(farm,next.price,blockers)};
 }
 function upgradeAutoTractor(farm){
  const offer=autoTractorQuote(farm);
  if(!offer||!offer.ok)return {ok:false,message:offer?.blockers.join(" · ")||(offer?.shortfall?offer.shortfall+" gold short":"Automatic tractor capacity is fully upgraded.")};
  rules.recordCoins(farm,-offer.price,"expenses",{category:"otherExpense",label:offer.name});
  farm.logistics.autoTractor++;
  return {ok:true,message:offer.name+" fitted · automatic collection now holds "+offer.capacity+" per trip."};
 }
 function autoTractorSpeed(farm){return AUTO_TRACTOR_SPEEDS[farm.logistics?.autoTractorSpeed||0];}
 function autoTractorSpeedQuote(farm){
  const next=AUTO_TRACTOR_SPEEDS[(farm.logistics.autoTractorSpeed||0)+1];
  if(!next)return null;
  const blockers=[!farm.logistics.tier?"Build the dispatch office first":"",farm.unlocked<next.beds?"Open "+next.beds+" beds first":""].filter(Boolean);
  return {...next,...rules.affordability(farm,next.price,blockers)};
 }
 function upgradeAutoTractorSpeed(farm){
  const offer=autoTractorSpeedQuote(farm);
  if(!offer||!offer.ok)return {ok:false,message:offer?.blockers.join(" · ")||(offer?.shortfall?offer.shortfall+" gold short":"Automatic tractor speed is fully upgraded.")};
  rules.recordCoins(farm,-offer.price,"expenses",{category:"otherExpense",label:offer.name});
  farm.logistics.autoTractorSpeed=(farm.logistics.autoTractorSpeed||0)+1;
  return {ok:true,message:offer.name+" fitted · "+(100-offer.time)+"% shorter trips than standard."};
 }
 // Recipes are fixed for a game build. Build the eligible pantry list once.
 let pantryInputs;
 function pantryProducts(){
  const bakery=root.SunpatchBakery;
  if(!bakery)return PANTRY_STAPLES;
  return pantryInputs??=[...new Set([...PANTRY_STAPLES,...[...Object.values(bakery.RECIPES),...Object.values(bakery.PROCESSING)]
   .flatMap(recipe=>Object.keys(recipe.ingredients||{}))])];
 }
 function recordCollection(farm,{field,cargo,capacity,receiving,tier,delegated}){
  const state=farm.logistics,day=rules.dayNumber(farm.dayClock);
  if(!rules.FIELDS[field]||!total(cargo))return false;
  state.collections??=[];state.collectionDays??={};
  state.collections.unshift({at:Math.floor(farm.dayClock),field,cargo:{...cargo},capacity,receiving,tier,delegated});
  state.collections=state.collections.filter(entry=>rules.dayNumber(entry.at)>=day-29).slice(0,400);
  const daily=(state.collectionDays[day]??={})[field]??={};
  for(const [crop,count] of Object.entries(cargo))daily[crop]=(daily[crop]||0)+count;
  for(const date of Object.keys(state.collectionDays))if(Number(date)<day-29)delete state.collectionDays[date];
  return true;
 }
 function room(farm){return Math.max(0,(tier(farm)?.capacity||0)-total(farm.logistics.warehouse));}
 function configure(farm,settings){
  const state=farm.logistics;
  if(!state.tier)return {ok:false,message:"Build the dispatch office first."};
  for(const key of Object.keys(DELEGATES))if(typeof settings[key]==="boolean")state.delegation[key]=settings[key];
  for(const key of ["auto","rare","reserves"])if(typeof settings[key]==="boolean")state[key]=settings[key];
  if(typeof settings.reserves==="boolean")state.reservePolicySet=true;
  return {ok:true,message:"Dispatch policies saved."};
 }
 function record(farm,message,warning=false){
  const history=farm.logistics.history;
  if(warning&&history[0]?.message===message)return false;
  history.unshift({message,warning,at:Math.floor(farm.dayClock)});
  if(history.length>18)history.length=18;
  return true;
 }
 function claimPlan(farm,id,from,to,amount,kind="routine",min="standard",floor=0){
  if(amount<=0||kind==="routine"&&from==="reserve"&&!farm.logistics.reserves)return {};
  const lots=production.grades(farm,from,id),source=production.stock(farm,from);
  if(!source?.[id])return {};
  const order=farm.production.commercial.order;
  if(order?.accepted&&order.due>rules.dayNumber(farm.dayClock)&&order.items[id]&&kind!=="contract"){
   const minimum=production.contractGrades(order,id),market=production.contractLine(farm,order,id).market.qualified;
   const keep=from==="market"||kind==="retail"?order.items[id]:Math.max(0,order.items[id]-market);
   for(const [grade,n] of Object.entries(production.allocate(lots,keep,minimum)))lots[grade]-=n;
  }
  if(kind!=="contract"&&kind!=="retail"&&!(from==="holding"&&["reserve","logistics-warehouse"].includes(to))&&!farm.logistics.rare)for(const high of ["premium","certified","organic"])delete lots[high];
  if(from==="market"&&kind==="input")floor=Math.max(floor,root.SunpatchMarket?.demand(farm).find(row=>row.crop===id)?.requested||0);
  const protectedCount=Math.max(0,source[id]-floor);
  const transfer=production.transferQuote(farm,id,from,to,Infinity,min);
  const quantity=Math.min(protectedCount,transfer.max,amount);
  return production.allocate(lots,quantity,min);
 }
 function claim(farm,id,from,to,amount,kind="routine",min="standard",floor=0){
  const selected=claimPlan(farm,id,from,to,amount,kind,min,floor);
  if(!total(selected))return 0;
  return production.transferLots(farm,id,from,to,selected).count||0;
 }
 // Reservations and freight are real inventory locations shared with the driver.
 function moveGroceryStock(f,id,from,to,qty){
  const p=production,a=rules.artisan,source=p.stock(f,from),target=p.stock(f,to);
  if(!source||!target||!Number.isSafeInteger(qty)||qty<=0)return 0;
  const available=from==="market"?p.availableMarket(f,id):p.grades(f,from,id);
  const plain=Math.min(qty,source[id]||0,p.sum(available)),lot=p.allocate(available,plain);
  const count=p.sum(lot);
  if(count){p.removeGrades(f,from,id,lot);source[id]-=count;if(!source[id])delete source[id];
   p.add(f,to,id,lot);target[id]=(target[id]||0)+count;}
  let moved=count;
  for(const l of a.lots(f,from,id)){
   const n=Math.min(qty-moved,l.count);if(!n)break;
   if(a.take(f,from,l.code,n)){a.put(f,to,id,l.designation,l.grade,n,l.bonus);moved+=n;}
  }
  root.SunpatchBakery?.trade.movement(f,id,moved,from,to,"grocery delivery");
  return moved;
 }
 function requestGrocery(f,id,source,qty,requester="Player",boxSize=6){
  const l=f.logistics,g=f.grocery,G=rules.grocery;
  if(!l.tier||!g.level)return {ok:false,message:"Build the Dispatch Office and Grocery Store first."};
  if(!["market","pantry","baked","juice-finished","reserve","logistics-warehouse"].includes(source)||
   !G.processed(id)||!Number.isSafeInteger(qty)||qty<1||qty>360)return {ok:false,message:"Choose a valid delivery."};
  if(requester==="Player"){const existing=l.groceryOrders.find(o=>o.product===id&&o.source===source&&o.status==="reserved"&&o.requester!=="Player");if(existing){existing.requester="Player";record(f,"Player prioritised grocery delivery #"+existing.id);return {ok:true,order:existing,message:"Existing staff delivery #"+existing.id+" prioritised for you."};}}
  if(requester!=="Player"&&(l.groceryOrders.some(o=>o.product===id&&o.status!=="delivered")||G.allBoxes(f).some(b=>b.id===id)))
   return {ok:false,message:"This product already has an outstanding delivery."};
  const capacity=ops.driverCapacity(f,f.operations.driver.tier||"local")||18;
  const n=Math.min(qty,G.available(f,id,source),capacity,G.receivingPlan(f).room(id));
  if(!n)return {ok:false,message:"No available stock or receiving space."};
  let moved=0,expires=0;
  if(source==="baked"){
   const trade=root.SunpatchBakery.trade;
   const shelfLots=trade.shelf?trade.shelf(f,id):[];
   const totalBaked=shelfLots.reduce((sum,row)=>sum+(row.count||0),0);
   const keep=Math.ceil(totalBaked/2);
   const expiringPicks=trade.pick?trade.pick(f,id,n,{purpose:"clearance"}):[];
   const expiringCount=trade.count(expiringPicks);
   const freshCap=Math.max(0,Math.min(n-expiringCount,totalBaked-keep));
   const freshPicks=freshCap?trade.pick(f,id,freshCap,{fresh:true}):[];
   const seenLots=new Set();
   const picks=[...expiringPicks,...freshPicks].filter(row=>{
    if(!row?.lot||seenLots.has(row.lot))return false;
    seenLots.add(row.lot);return true;
   });
   const lot={};
   for(const {lot:l,qty:k} of picks)lot[l.grade]=(lot[l.grade]||0)+k;
   moved=trade.count(picks);
   if(moved){
    trade.remove(f,id,picks,"grocery-reserved","delivery requested");
    production.add(f,"grocery-reserved",id,lot);
    l.groceryReserved[id]=(l.groceryReserved[id]||0)+moved;
    const minAge=picks.reduce((m,row)=>Math.min(m,row.lot?.at??Infinity),Infinity);
    expires=Number.isFinite(minAge)?minAge+Math.round(rules.WORKER_DAY_MS*.85):0;
   }
   for(const lotRow of rules.artisan.lots(f,"baked",id)){
    const k=Math.min(n-moved,lotRow.count);if(!k)break;
    if(rules.artisan.take(f,"baked",lotRow.code,k)){
     rules.artisan.put(f,"grocery-reserved",id,lotRow.designation,lotRow.grade,k,lotRow.bonus);
     trade.movement(f,id,k,"baked","grocery-reserved","delivery requested");
     moved+=k;
    }
   }
  }else moved=moveGroceryStock(f,id,source,"grocery-reserved",n);
  if(!moved)return {ok:false,message:"Stock is no longer available."};
  const order={id:l.grocerySerial++,product:id,source,qty:moved,requester:String(requester).slice(0,80),status:"reserved",expires,boxSize:boxSize===12?12:6};
  l.groceryOrders.unshift(order);
  // Keep pending orders and a bounded delivery history.
  const done=l.groceryOrders.filter(o=>o.status==="delivered").slice(0,30);
  l.groceryOrders=[...l.groceryOrders.filter(o=>o.status!=="delivered"),...done];
  record(f,"Grocery request · "+order.requester+" · "+product(id)+" "+moved+" from "+source);
  return {ok:true,message:"Delivery #"+order.id+" reserved at "+source+".",order};
 }
 // Reconcile after artisan lots and grades have been restored. Only real
 // stock can back an outstanding order. A lost driver must rebook its load.
 function reconcileGrocery(f){
  const l=f.logistics,d=f.operations.driver;
  const reserved=production.stockTotals(f,"grocery-reserved"),freight=production.stockTotals(f,"grocery-freight");
  const now=Math.floor(f.dayClock);
  if(tier(f)&&l.next>now+tier(f).interval)l.next=now;
  // Match an actual load first. An interrupted save can have a reserved
  // order with part of its quantity already in freight.
  const hauling=d.groceryRoute&&d.phase==="hauling";
  const recovered=(product,qty,status)=>({id:l.grocerySerial++,product,source:"recovered",qty,status,requester:"Recovered freight",expires:0,boxSize:6});
  let active=hauling&&l.groceryOrders.find(o=>o.status==="in-transit"&&freight[o.product]);
  if(hauling&&!active){
   const id=Object.keys(freight).find(id=>freight[id]&&rules.grocery.processed(id));
   if(id){
    active=l.groceryOrders.find(o=>o.status==="reserved"&&o.product===id);
    if(active)active.status="in-transit";
    else{
     active=recovered(id,Math.min(360,freight[id],ops.driverCapacity(f,d.tier)),"in-transit");
     l.groceryOrders.unshift(active);
    }
   }
  }
  if(hauling&&!active){d.phase="returning";d.started=d.arrival=now;}
  const loaded=active?Math.min(active.qty,freight[active.product]):0;
  if(active)freight[active.product]-=loaded;
  const pending=[];
  for(const o of l.groceryOrders){
   if(o.status==="delivered"){pending.push(o);continue;}
   const id=o.product;
   let remaining=o.qty;
   if(o===active){
    pending.push({...o,qty:loaded});
    remaining-=loaded;
    if(!remaining)continue;
   }
   const recover=Math.min(freight[id]||0,o.status==="in-transit"?remaining:Math.max(0,remaining-(reserved[id]||0)));
   if(recover){
    const moved=moveGroceryStock(f,id,"grocery-freight","grocery-reserved",recover);
    reserved[id]=(reserved[id]||0)+moved;
    freight[id]-=moved;
   }
   const qty=Math.min(remaining,reserved[id]||0);
   if(!qty)continue;
   reserved[id]-=qty;
   pending.push({...o,id:o===active?l.grocerySerial++:o.id,status:"reserved",qty});
  }
  // Unclaimed ledger balances have already left the source. Reissue tickets
  // only for those units, never for a missing or already delivered quantity.
  for(const id of new Set([...Object.keys(freight),...Object.keys(reserved)])){
   if(!rules.grocery.processed(id))continue;
   let left=(reserved[id]||0)+moveGroceryStock(f,id,"grocery-freight","grocery-reserved",freight[id]);
   while(left>0&&pending.length<5000){
    const qty=Math.min(left,360);
    pending.push(recovered(id,qty,"reserved"));
    left-=qty;
   }
  }
  l.groceryOrders=pending;
  if(d.groceryRoute&&d.phase){
   const duration=ops.DRIVERS[d.tier].travel+ops.DRIVERS[d.tier].rest;
   if(d.arrival>now+duration){d.started=now;d.arrival=now+ops.DRIVERS[d.tier].travel;}
  }
 }
 function groceryPending(f){if(!tier(f)||!f.grocery.level)return;const orders=f.logistics.groceryOrders||[];return orders.filter(o=>o.status==="reserved").sort((a,b)=>Number(b.requester==="Player")-Number(a.requester==="Player")||a.id-b.id)[0];}
 function loadGrocery(f,capacity){
  const o=groceryPending(f);if(!o||capacity<1)return false;
  const n=moveGroceryStock(f,o.product,"grocery-reserved","grocery-freight",Math.min(capacity,o.qty));
  if(!n){reconcileGrocery(f);return false;}
  if(n<o.qty){
   f.logistics.groceryOrders.push({...o,id:f.logistics.grocerySerial++,qty:o.qty-n});
   o.qty=n;
  }
  o.status="in-transit";record(f,"Tractor loaded grocery delivery #"+o.id);return true;
 }
 function deliverGrocery(f){
  const o=f.logistics.groceryOrders.find(o=>o.status==="in-transit");if(!o)return 0;
  const n=moveGroceryStock(f,o.product,"grocery-freight","grocery-transit",o.qty);
  if(!n)return 0;
  const g=f.grocery;
  const size=o.boxSize||6;
  for(let left=n;left>0;left-=size){
   const box={id:o.product,qty:Math.min(size,left),stage:"truck",expires:o.expires};
   if(!g.box)g.box=box;else g.boxes.push(box);
  }
  o.qty=n;o.status="delivered";record(f,"Tractor delivered grocery #"+o.id+" · "+n);return n;
 }
 function requestGroceryStaff(f){
  if(!f.grocery.level||f.business.suspended.grocery)return false;
  const G=rules.grocery,worker=["groceryClerk","groceryManager"].find(id=>G.staffCan(f,id,"unload"));
  if(!worker)return false;
  // Stage one other product while the current load travels.
  if(f.logistics.groceryOrders.filter(o=>o.status!=="delivered"&&o.requester!=="Player").length>=2)return false;
  const g=f.grocery,display=G.displayTotals(f),plan=G.receivingPlan(f,display),backroom=production.stockTotals(f,"grocery-backroom");
  const recent=new Set(f.logistics.groceryOrders.filter(o=>o.status==="delivered").slice(0,3).map(o=>o.product));
  const rows=G.deliveryChoices(f,true).filter(row=>plan.shelf(row.id)>0||
   (g.stats.demand[row.id]||0)>0&&plan.room(row.id)>0).map(row=>{
    const displayed=display.count(row.id);
    return {...row,empty:!displayed&&plan.shelf(row.id)>0,displayed,stock:displayed+(backroom[row.id]||0)};
   }).filter(row=>row.stock<=g.threshold).sort((a,b)=>Number(b.empty)-Number(a.empty)||
    Number(display.assigned.has(b.id))-Number(display.assigned.has(a.id))||
    Number(recent.has(a.id))-Number(recent.has(b.id))||Math.max(0,(g.stats.demand[b.id]||0)-b.stock)-
    Math.max(0,(g.stats.demand[a.id]||0)-a.stock)||Number(a.displayed>0)-Number(b.displayed>0)||
    a.stock-b.stock||(g.stats.sold[b.id]||0)-(g.stats.sold[a.id]||0)||a.id.localeCompare(b.id));
  const requester=ops.employeeName(f,"bakery:"+worker,root.SunpatchBakery.STAFF[worker].name,true);
  // Use installed haulage for one display at most, without flooding the bay.
  const target=G.tier(f).capacity,capacity=ops.driverCapacity(f,f.operations.driver.tier||"local");
  for(const row of rows){
   const quantity=Math.min(target-row.stock,row.count,plan.room(row.id),capacity);
   if(quantity>0&&requestGrocery(f,row.id,row.from,quantity,requester,quantity>18?12:6).ok)return true;
  }
  return false;
 }
 function restockMarket(farm,limit=Infinity){
  const market=root.SunpatchMarket;
  if(!market?.openForTrade(farm)||!farm.market)return 0;
  let moved=0;
  const fill=(id,qty,grade="standard")=>{
   if(production.isConfectionery(id)||rules.grocery?.processed(id))return;
   for(const from of ["reserve","logistics-warehouse"]){
    if(qty<=0||moved>=limit)break;
    const n=claim(farm,id,from,"market",Math.min(qty,limit-moved),"retail",grade);
    if(n){moved+=n;qty-=n;record(farm,"Restocked Market · "+product(id)+" "+n+" from "+(from==="reserve"?"Reserve":"Dispatch warehouse"));}
   }
  };
  const orders=farm.market.orders.filter(order=>order.dueAt>farm.market.clock).sort((a,b)=>Number(!!b.grade)-Number(!!a.grade)||a.dueAt-b.dueAt);
  const demand={};
  for(const order of orders)for(const [id,n] of Object.entries(order.items)){
   const row=demand[id]??={total:0,premium:0};row.total+=n;if(order.grade)row.premium+=n;
  }
  for(const [id,row] of Object.entries(demand)){
   if(row.premium)fill(id,Math.max(0,row.premium-market.stockForOrder(farm,id,"premium")),"premium");
   fill(id,Math.max(0,row.total-market.stockForOrder(farm,id,"standard")));
  }
  const target=Math.min(36,market.MARKET_TIERS[farm.market.tier].bulk);
  for(const id of Object.keys({...farm.production.reserve,...farm.logistics.warehouse})){
   if(moved>=limit)break;
   if(PANTRY_STAPLES.includes(id)||["corn","sugarcane"].includes(id))continue;
   fill(id,Math.max(0,target-(farm.market.stock[id]||0)));
  }
  return moved;
 }
 function onDuty(farm){
  const bakery=root.SunpatchBakery;
  return STAFF.slice(0,tier(farm)?.staff||0)
   .filter(id=>(farm.bakery.staff[id]?.hired||ops.extraStaff(farm,"bakery:"+id))&&bakery.staffStatus(farm,id)==="working");
 }
 function frame(farm){
  const state=farm.logistics,j=farm.juicery,issues=[],tasks=[];
  const bakery=root.SunpatchBakery,priority=rules.juicery.automaticChoices(farm);
  const pantry=new Set(pantryProducts());
  const fruit={};
  for(const recipe of priority.slice(0,5))for(const [id,amount] of Object.entries(rules.juicery.plan(farm,recipe)?.inputs||{}))
   fruit[id]=Math.max(fruit[id]||0,amount*2);
  const push=(id,from,to,qty,kind,label,min="standard",floor=0,site="",spaceFor=0)=>{
   if(rules.grocery?.processed(id)&&to==="market"&&kind!=="contract")return;
   if(production.isConfectionery(id)&&to!=="pantry"&&kind!=="contract")return;
   if(production.isConfectionery(id)&&from==="pantry"&&to!=="pantry")return;
   if(farm.grocery?.level&&from==="pantry"&&kind==="output"&&rules.grocery.processed(id)){
    floor=Math.max(floor,farm.grocery.reserves[id]??(production.reusable(id)?12:0));
    qty=Math.min(qty,Math.max(0,(farm.bakery.pantry[id]||0)-floor));
   }
   if(qty>0)tasks.push({id,from,to,qty,kind,label,min,floor,site,spaceFor,target:kind==="input"?qty+(production.stock(farm,to)?.[id]||0):undefined});
  };
  const order=farm.production.commercial.order;
  if(order?.accepted&&order.due>rules.dayNumber(farm.dayClock))for(const id of Object.keys(order.items)){
   const line=production.contractLine(farm,order,id);
   for(const lot of line.elsewhere)if(lot.qualified)push(id,lot.location,"market",Math.min(line.missing,lot.qualified),"contract",
    "Staged "+product(id)+" for "+order.name,line.minimum);
  }
  const pantrySources=["logistics-warehouse",...(state.reserves?["reserve"]:[]),"market","holding"];
  const pantryRoom=id=>Math.min(production.outputRooms(farm,id).storage,Math.max(0,
   (rules.regional?.pantryTarget(farm,id)??Infinity)-production.stockBalance(farm,"pantry",id).total));
  for(const id of pantry){
   const sources=id==="milk"?[...pantrySources,"pen:dairy"]:id==="eggs"?[...pantrySources,"pen:coop"]:pantrySources;
   if(!sources.some(from=>production.stock(farm,from)?.[id]))continue;
   const deficit=pantryRoom(id);
   for(const from of sources){
    if(production.stock(farm,from)?.[id])push(id,from,"pantry",deficit,"input","Replenished pantry "+product(id));
   }
  }
  for(const [id,amount] of Object.entries(fruit)){
   const deficit=amount-(j.intake[id]||0);
   if(!j.run&&deficit>0)for(const from of ["logistics-warehouse",...(state.reserves?["reserve"]:[]),"market"])
    push(id,from,"juice-intake",deficit,"input","Refilled Juicery with "+product(id),"standard",0);
  }
  for(const [id,amount] of Object.entries(farm.production.holding)){
    for(const to of ["reserve","logistics-warehouse",...(root.SunpatchMarket?.openForTrade(farm)?["market"]:[])])
     push(id,"holding",to,amount,"output","Cleared delivery bay · "+product(id),"standard",0,"freight");
   }
   for(const [id,amount] of Object.entries(j.finished))for(const to of ["market","logistics-warehouse","reserve"])
   push(id,"juice-finished",to,amount,"output","Cleared bottling rack · "+product(id),"standard",0,"juicery");
  for(const [id,count] of Object.entries(state.warehouse)){
   const needed=Math.max(fruit[id]||0,pantry.has(id)?pantryRoom(id):0);
   if(count>needed&&!Object.values(farm.bakery.factories).some(f=>f.jobs[0]?.ready&&f.jobs[0].product===id))push(id,"logistics-warehouse","market",count-needed,"surplus","Released warehouse surplus · "+product(id),"standard",needed);
  }
  const crates=farm.crates.map((_,field)=>({field,count:rules.crateCount(farm,field),cap:rules.crateCapacity(farm,field)}))
   .filter(entry=>entry.count>0&&entry.count>=entry.cap*.55).sort((a,b)=>b.count/b.cap-a.count/a.cap);
  const field=crates.find(entry=>root.SunpatchMarket?.canDeliverCrate(farm,entry.field))?.field??-1;
  if(j.tier&&rules.juicery.duty(farm).kind==="storage")
   issues.push({kind:"storage",id:"juicery",message:"The Juicery cannot unload. Its rack has "+
    rules.juicery.room(farm,"juice-finished")+" places free. Move bottles to Market or an approved store."});
  for(const [id,config] of Object.entries(root.SunpatchBakery?.FACILITIES||{})){
   const job=farm.bakery.factories[id]?.jobs[0];
   if(job?.ready&&bakery.factoryCollectionBlockers(farm,id).length){
     issues.push({kind:"storage",id,message:config.name+" output cannot unload. Free pantry or Market space."});
     const productId=job.product,rooms=production.outputRooms(farm,productId,"pantry",false);
     const shortage=Math.max(0,job.count-rooms.storage-rooms.market);
     for(const from of pantry.has(productId)?["market"]:["pantry","market"])for(const to of ["reserve","logistics-warehouse"]){
      const floor=from==="pantry"?0:Math.max(0,root.SunpatchMarket?.demand(farm).find(row=>row.crop===productId)?.requested||0);
      push(productId,from,to,shortage,"output","Opened receiving space · "+product(productId),"standard",floor,id,job.count);
     }
    }
   else if(!job&&farm.bakery.factories[id]?.tier){
    const worker=root.SunpatchBakery.operator(farm,id);
    const duty=worker&&root.SunpatchBakery.operatorWork(farm,worker);
    if(duty?.facility===id&&duty.requirement?.type==="resource"){
     const {from,id:input,amount}=duty.requirement;
     for(const source of ["holding","logistics-warehouse",...(state.reserves?["reserve"]:[]),...(from!=="market"?["market"]:[])])
      if(source!==from)push(input,source,from,amount-(production.stock(farm,from)?.[input]||0),"input","Replenished "+config.name+" with "+product(input),"standard",0,id);
    }
   }
  }
  if(bakery&&bakery.staffStatus(farm,"baker")==="working"){
    const baker=ops.extraStaff(farm,"bakery:baker")||farm.bakery.staff.baker;
    const recipe=(baker.skills||[]).find(id=>farm.bakery.licenses[id]&&!bakery.canBake(farm,id,true));
    if(recipe)for(const item of bakery.recipeInputs(recipe)){
     const qty=item.qty-(production.stock(farm,item.from)?.[item.id]||0);
     for(const from of ["holding","logistics-warehouse",...(state.reserves?["reserve"]:[]),...(item.from!=="market"?["market"]:[])])
      if(from!==item.from)push(item.id,from,item.from,qty,"input","Replenished Bakery with "+product(item.id),"standard",0,"bakery");
    }
   }
   if(crates.length&&field<0)issues.push({kind:"storage",id:"freight",message:"Field collection is filling. Market or receiving storage has no room."});
  else if(field>=0&&!ops.driverActive(farm)&&!farm.hauler.hired)
   issues.push({kind:"blocked",id:"freight",message:"Field "+(field+1)+" needs collection. Book a contractor or deliver its crate with your tractor."});
  const rank=task=>{
   if(task.kind==="contract")return 0;
    if(task.kind==="input"&&task.from==="holding")return 1;
   if(task.spaceFor||task.from==="holding"&&task.kind==="output")return 2;
   if(task.kind==="output"&&(task.from==="juice-finished"&&issues.some(x=>x.id==="juicery")||
    task.from==="pantry"&&farm.bakery.pantry[task.id]>=root.SunpatchBakery.pantryCapacity(farm)*.90))return 1;
   return task.kind==="input"?(task.to==="pantry"&&!task.site?3:2):task.kind==="output"?4:5;
  };
  // A stock target demanded by an active production line overrides surplus clearing.
  for(const task of tasks)if(task.kind==="output"||task.kind==="surplus"){
   const required=tasks.filter(t=>t.kind==="input"&&t.id===task.id&&t.to===task.from).reduce((n,t)=>Math.max(n,t.target||0),0);
   task.floor=Math.max(task.floor||0,required);
  }
  tasks.sort((a,b)=>rank(a)-rank(b));
  return {tasks,field,issues};
 }
 function attemptedAmount(farm,task){
  const {id,from,to,kind,min,qty,floor}=task;
  let desired=qty;
  if(kind==="contract"){
   const order=farm.production.commercial.order;
   desired=order?.items[id]?production.contractLine(farm,order,id).missing:0;
  }
  if(kind==="input")desired=Math.min(desired,Math.max(0,task.target-(production.stock(farm,to)?.[id]||0)));
  if(task.spaceFor){const rooms=production.outputRooms(farm,id,"pantry",false);desired=Math.min(desired,Math.max(0,task.spaceFor-rooms.storage-rooms.market));}
  const source=production.stock(farm,from)?.[id]||0;
  return Math.min(desired,Math.max(0,source-floor),production.transferQuote(farm,id,from,to,Infinity,min).max);
 }
 function duty(farm,id){
  const key="bakery:"+id,worker=farm.bakery.staff[id];
  return !!(worker?.hired||ops.extraStaff(farm,key))&&root.SunpatchBakery.staffStatus(farm,id)==="working";
 }
 function fieldFeed(farm){
  const preferred=farm.operations.fertilizerPreference;
  return rules.FIELDS.flatMap((field,index)=>{
   if(!rules.fieldOpened(farm,index)||ops.fertilizer(farm,index).remaining)return [];
   const plots=farm.plots.slice(field.start,Math.min(field.start+rules.STARTER_TOTAL,farm.unlocked));
   if(plots.length<3)return [];
   const manual=plots.filter(plot=>plot.phase==="planted"||plot.regrows>0&&plot.phase!=="empty").length;
   const planter="planter:"+index;
   const permanent=farm.planters[index].hired||Object.values(farm.operations.workforce.extra[planter]||{}).some(worker=>worker.hired&&!worker.until);
   const planned=permanent&&rules.fieldPlan(farm,index).length;
   if(!planned&&!manual)return [];
   const organic=farm.specialties[index]==="organic"||preferred==="organic";
   const quote=ops.fertilizer(farm,index,organic?"organic":preferred);
   const supply=organic?quote:quote.blockers.length?ops.fertilizer(farm,index,"standard"):quote;
   return [{index,name:field.shortName,priority:manual*3+Number(planned)+farm.cultivation[index],supply}];
  }).sort((a,b)=>b.priority-a.priority);
 }
 function freightOption(farm){
  const market=root.SunpatchMarket;
  const waiting=rules.FIELDS.flatMap((field,index)=>{
   if(!ops.opening(farm,"field:"+index).open)return [];
   const count=rules.crateCount(farm,index),capacity=rules.crateCapacity(farm,index);
   return count&&count>=Math.min(18,Math.ceil(capacity*.55))?[{index,count,name:field.shortName}]:[];
  }).sort((a,b)=>b.count-a.count);
  const order=groceryPending(farm);
  if(!waiting.length&&!order)return {};
  if(ops.driverActive(farm)&&!ops.driverUsage(farm).needsExtension)return {};
  const holding=!market.openForTrade(farm);
  const rooms={},fills=order?[{qty:order.qty,value:production.unit(order.product),field:-1}]:[];
  for(const field of waiting){
   for(const [crop,amount] of Object.entries(farm.crates[field.index].cargo)){
    if(!Object.hasOwn(rooms,crop)){
     const output=production.outputRooms(farm,crop,"reserve");
     rooms[crop]=holding?market.stockCapacity(farm,crop)-(farm.production.holding[crop]||0):output.storage+output.market;
    }
    const qty=Math.min(amount,Math.max(0,rooms[crop]));
    if(!qty)continue;
    rooms[crop]-=qty;fills.push({qty,value:production.unit(crop),field:field.index});
   }
  }
  const deliverable=fills.reduce((sum,line)=>sum+line.qty,0);
  if(!deliverable)return {issue:"No receiving capacity for "+waiting.map(field=>field.name).join(", ")+". Free Market or holding space."};
  const current=farm.operations.driver;
  const upgrade=ops.driverActive(farm)?[current.tier]:Object.keys(ops.DRIVERS);

  const options=upgrade.flatMap(id=>ops.SERVICE_HOURS.map(hours=>{
   const base=ops.driverQuote(farm,id,hours);
   if(!base||base.beds>farm.unlocked)return null;
   const q=base;
   let left=q.throughput,value=0;
   for(const line of fills){
    const qty=Math.min(left,line.qty);
    value+=qty*line.value;left-=qty;
    if(!left)break;
   }
   // Grocery has already committed real stock. The field profit test
   // cannot price a whole contract against just its first small dispatch.
   const viable=value*.55>=q.price*1.15;
   return viable||order&&q.trips?{id,hours,q,units:q.throughput-left,net:value*.55-q.price,viable}:null;
  })).filter(Boolean).sort((a,b)=>Number(b.viable)-Number(a.viable)||
   (a.viable?b.net-a.net:0)||a.q.price-b.q.price);
  if(!options.length)return {issue:deliverable+" units can be collected. The current load is too small to justify a contractor."};
  const first=options.find(item=>rules.affordability(farm,item.q.price).ok),quote=options.reduce((best,item)=>item.q.price<best.q.price?item:best);
  return first?{...first,field:fills[0].field}:{issue:rules.affordability(farm,quote.q.price).shortfall+" gold short for "+quote.q.name+
   " · "+deliverable+" units waiting.",funds:true};
 }
 function freightCoordinator(farm){
  return farm.logistics.delegation.harvest&&(duty(farm,DELEGATES.harvest)?DELEGATES.harvest:groceryPending(farm)&&onDuty(farm)[0]);
 }
 function oversee(farm){
  const state=farm.logistics.delegation;
  let changed=false;
  const mark=(kind,message)=>{
   const issue=message||"";
   if((state.issues[kind]||"")===issue)return;
   if(issue)state.issues[kind]=issue;else delete state.issues[kind];
   changed=true;
  };
  if(state.fertilizer&&duty(farm,DELEGATES.fertilizer)){
   const fields=fieldFeed(farm);
   const optimum=fields.find(({supply})=>!supply.blockers.length&&rules.affordability(farm,supply.price).ok);
   if(optimum){
    const {index,name,supply}=optimum;
    if(ops.fertilize(farm,index,"cash",supply.blend,false).ok){
     state.fields++;state.spentFertilizer+=supply.price;changed=true;
     const action="Treated "+name+" with "+supply.name+" · "+supply.price+" gold";
     record(farm,action);ops.noteAction(farm,"bakery:"+DELEGATES.fertilizer,action);
    }
   }
   const blocked=!optimum&&fields[0];
   mark("fertilizer",blocked&&(blocked.name+" · "+(blocked.supply.blockers[0]||
    rules.affordability(farm,blocked.supply.price).shortfall+" gold short for "+blocked.supply.name)));
  }
  const coordinator=freightCoordinator(farm);
  if(coordinator){
   const booking=freightOption(farm);
   if(booking.id&&ops.hireDriver(farm,booking.id,booking.hours).ok){
    farm.operations.driver.delegated=true;
    farm.logistics.freight=booking.field;
    state.spentFreight+=booking.q.price;changed=true;
    const action="Booked "+booking.q.name+" · "+booking.hours+"h · "+booking.q.price+" gold";
    record(farm,action);ops.noteAction(farm,"bakery:"+coordinator,action);
   }
   mark("harvest",booking.funds||booking.issue?.startsWith("No receiving")?booking.issue:"");
  }
  return changed;
 }
 function tick(farm){
  const state=farm.logistics,installed=tier(farm);
  if(!installed||farm.business.suspended.logistics||state.next>farm.dayClock)return false;
  const groceryRequested=requestGroceryStaff(farm);
  const working=onDuty(farm);
  state.next=Math.floor(farm.dayClock)+installed.interval;
  const delegated=oversee(farm),runner=duty(farm,"ingredientRunner"),keeper=duty(farm,"storageKeeper");
  if(!state.auto||!working.length&&!runner&&!keeper)return delegated||groceryRequested;
  const training=working.reduce((sum,id)=>sum+ops.proficiency(farm,"bakery:"+id,"logistics"),0);
  const limit=Math.round(installed.work*working.length*(1+training*.08));
  const plan=frame(farm);
  let changed=state.freight!==plan.field,remaining=limit,cost=0;
  if(!farm.operations.driver.delegated||!ops.driverActive(farm))state.freight=plan.field;
  let blocked;
  const specialist={input:runner?installed.work:0,output:keeper?installed.work:0};
  const movedRoutes=new Set();
  for(const task of plan.tasks){
   const role=task.kind==="input"?"input":task.kind==="output"||task.kind==="surplus"?"output":"";
   const allowance=specialist[role]||0;
   if(!remaining&&!allowance)continue;
   if(movedRoutes.has(task.id+"|"+task.to+"|"+task.from))continue;
   let qty=Math.min(remaining+allowance,attemptedAmount(farm,task));
   if(!qty)continue;
   if(farm.coins<1){blocked={kind:"blocked",id:"funds",message:"1 gold short for dispatch handling. Transfers and stock replenishment are paused."};break;}
   qty=Math.min(qty,farm.coins*30);
   const moved=claim(farm,task.id,task.from,task.to,qty,task.kind,task.min,task.floor);
   if(!moved)continue;
   movedRoutes.add(task.id+"|"+task.from+"|"+task.to);
   rules.economy?.produce(farm,"logistics",moved);
   const fee=Math.ceil(moved/30),dedicated=Math.min(allowance,moved);cost+=fee;remaining-=moved-dedicated;
   if(dedicated){
    specialist[role]-=dedicated;
    ops.noteAction(farm,"bakery:"+(role==="input"?"ingredientRunner":"storageKeeper"),task.label+" · "+dedicated);
   }
   rules.recordCoins(farm,-fee,"expenses",{label:"Inventory handling",category:"otherExpense"});
   record(farm,task.label+" · "+moved);changed=true;
  }
  if(remaining>0||specialist.output>0){
   const moved=restockMarket(farm,remaining+specialist.output);
   const dedicated=Math.min(specialist.output,moved);remaining-=moved-dedicated;
   if(moved){changed=true;if(dedicated)ops.noteAction(farm,"bakery:storageKeeper","Restocked Market · "+dedicated+" units");}
  }
  if(remaining<limit&&working.length)ops.noteAction(farm,"bakery:"+working[0],"Coordinated "+(limit-remaining)+" inventory units");
  const fresh=frame(farm);
  const issues=blocked?[blocked]:fresh.issues.filter(issue=>liveIssue(farm,issue)&&!canResolve(farm,issue.id,issue,fresh));
  const issue=issues[0]||null;
  if(JSON.stringify(issue)!==JSON.stringify(state.blocker)){
   state.blocker=issue;changed=true;
   if(issue)record(farm,issue.message,true);
  }
  return groceryRequested||delegated||changed||cost>0;
 }
 function canResolve(farm,site,finding,plan){
  if(!tier(farm)||!farm.logistics.auto||farm.business.suspended.logistics||farm.coins<1)return false;
  const general=onDuty(farm).length>0,runner=duty(farm,"ingredientRunner"),keeper=duty(farm,"storageKeeper");
  if(site==="freight"&&finding.kind==="blocked")return Boolean(freightCoordinator(farm)&&freightOption(farm).id);
  return (plan||frame(farm)).tasks.some(task=>{
   const input=task.kind==="input",output=task.kind==="output"||task.kind==="surplus";
   if(!general&&!(input&&runner)&&!(output&&keeper))return false;
   const req=finding.requirement;
   const relevant=req?.type==="resource"?input&&task.id===req.id&&task.to===req.from:
    finding.kind==="storage"&&output&&task.site===site;
   if(!relevant)return false;
   return total(claimPlan(farm,task.id,task.from,task.to,attemptedAmount(farm,task),task.kind,task.min,task.floor))>0;
  });
 }
 function liveIssue(farm,issue){
  if(issue.id==="funds")return farm.coins<1;
  if(issue.id==="juicery")return rules.juicery.duty(farm).kind==="storage";
  if(issue.id==="freight"){
   const fields=farm.crates.flatMap((_,field)=>rules.crateCount(farm,field)>=rules.crateCapacity(farm,field)*.55&&rules.crateCount(farm,field)?[field]:[]);
   const deliverable=fields.some(field=>root.SunpatchMarket?.canDeliverCrate(farm,field));
   return issue.kind==="storage"?fields.length>0&&!deliverable:deliverable&&!ops.driverActive(farm)&&!farm.hauler.hired;
  }
  const ready=farm.bakery.factories[issue.id]?.jobs[0]?.ready;
  return !!ready&&root.SunpatchBakery.factoryCollectionBlockers(farm,issue.id).length>0;
 }
 function reports(farm){
  const state=farm.logistics,issue=state.blocker,entries=[];
  if(!tier(farm)||farm.business.suspended.logistics)return entries;
  if(state.auto&&issue&&liveIssue(farm,issue)&&!canResolve(farm,issue.id,issue))entries.push({
   key:"dispatch:"+issue.id,rank:1,title:"Dispatch · "+(issue.id==="funds"?"Handling funds":issue.id==="freight"?"Field freight":"Storage"),
   detail:issue.message,tab:issue.id==="funds"?"finance":issue.id==="freight"?"transport":"logistics",
   id:issue.id,action:issue.id==="funds"?"Review operating cash":"Review dispatch routes"
  });
  if(state.delegation.fertilizer&&state.delegation.issues.fertilizer){
   const fields=fieldFeed(farm),blocked=fields[0];
   if(blocked&&!fields.some(({supply})=>!supply.blockers.length&&rules.affordability(farm,supply.price).ok))entries.push({
    key:"dispatch:fertilizer",rank:1,title:"Fertilizer coordinator · Treatment blocked",
    detail:blocked.name+" · "+(blocked.supply.blockers[0]||rules.affordability(farm,blocked.supply.price).shortfall+" gold short"),
    tab:"fields",id:String(blocked.index),action:"Review field treatment"
   });
  }
  if(state.delegation.harvest&&state.delegation.issues.harvest){
   const blocked=freightOption(farm);
   if(blocked.funds||blocked.issue?.startsWith("No receiving"))entries.push({
    key:"dispatch:harvest",rank:1,title:"Harvest coordinator · Collection blocked",
    detail:blocked.issue,tab:blocked.funds?"finance":"logistics",id:"",action:blocked.funds?"Review operating cash":"Review storage"
   });
  }
  return entries;
 }
 return {reconcileGrocery,requestGrocery,groceryPending,loadGrocery,deliverGrocery,tier,restore,quote,upgrade,autoTractor,autoTractorQuote,upgradeAutoTractor,autoTractorSpeed,autoTractorSpeedQuote,upgradeAutoTractorSpeed,recordCollection,room,configure,claim,restockMarket,frame,tick,reports,canResolve,onDuty,fieldFeed,freightCoordinator,freightOption,oversee};
}
const api={STAFF,DELEGATES,KEY,TIERS,AUTO_TRACTOR_BODIES,AUTO_TRACTOR_SPEEDS,initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchLogistics=api;
})(typeof window==="undefined"?globalThis:window);
