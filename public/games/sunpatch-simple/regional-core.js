/* Regional supply commitments and the Willow Lane community fund. */
(function(root){
"use strict";
const buyers=[
 {name:"Willowbrook schools",groups:["crop","bakery","creamery"],size:1},
 {name:"Northside hospital",groups:["creamery","crop","juice"],size:1.12},
 {name:"Riverbend hotels",groups:["bakery","confectionery","juice"],size:.85},
 {name:"Valley regional grocers",groups:["crop","creamery","confectionery"],size:1.2},
 {name:"Neighbouring villages",groups:["crop","bakery","juice"],size:1.05}
];
const projects={
 foodHub:{name:"Willow Lane food hub",price:22000,items:{flour:96,carrot:150,milk:60},benefit:"Each donated food unit supports six residents for a day."},
 schoolKitchen:{name:"School meal kitchen",price:34000,items:{cornmeal:90,flour:120,eggs:110},benefit:"The community fund contributes to the school's operating costs."},
 healthyHomes:{name:"Household support centre",price:48000,items:{apple:120,flour:100,milk:100},benefit:"Households receive an extra 15 gold in housing purchasing power."}
};
const seasons=[
 {name:"Spring exchange",items:{apple:42,flour:36}},
 {name:"Summer picnic",items:{watermelon:70,strawberry:52}},
 {name:"Orchard harvest fair",items:{orange:70,milk:42}},
 {name:"Winter pantry drive",items:{carrot:95,cornmeal:54}}
];
const locations=["reserve","logistics-warehouse","market","juice-finished","baked"];
const moneyLimit=Number.MAX_SAFE_INTEGER;
const defaultIngredientReserve=8;
const quantity=(value,max=1e9)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
const initial=()=>({enabled:false,planning:true,cycle:-1,serial:0,reputation:0,fulfilled:0,missed:0,fund:0,paid:0,active:null,cargo:[],
 reserves:{},projects:{},season:null,lastEvent:-1,food:0,donated:0,served:0,population:0,livingSavings:0,reviewDay:0,history:[]});
const ok=message=>({ok:true,message});
const fail=message=>({ok:false,message});

function create(rules){
 const p=rules.production,artisan=rules.artisan,ops=rules.operations;
 const bake=()=>root.SunpatchBakery;
 const day=farm=>rules.dayNumber(farm.dayClock);
 const ready=farm=>farm.unlocked>=36&&farm.farmhouse>=4&&farm.neighborhood.open&&farm.logistics.tier>=2;
 const planning=farm=>farm.regional?.enabled&&farm.regional.planning;
 const isRecipe=id=>Object.hasOwn(bake()?.RECIPES||{},id);
 const name=id=>p.product(id)?.name||bake()?.RECIPES[id]?.name||id;
 const valid=id=>typeof id==="string"&&(isRecipe(id)||Boolean(p.product(id)));
 const allCount=items=>Object.values(items).reduce((sum,n)=>sum+n,0);
 const rank=grade=>p.GRADES.indexOf(grade);
 const reusable=new Map();
 function reserveFloor(farm,id){
  if(Object.hasOwn(farm.regional.reserves,id))return farm.regional.reserves[id];
  if(Object.hasOwn(rules.CROPS,id))return 24;
  if(!reusable.has(id))reusable.set(id,p.reusable(id));
  return reusable.get(id)?defaultIngredientReserve:0;
 }
 const deck=(list,seed)=>list.length?list[seed%list.length]:undefined;
 const demandViews=new WeakMap(),dispatchChecks=new WeakMap();
 const clear=farm=>{demandViews.delete(farm);dispatchChecks.delete(farm);};
 const getStage=(farm,id)=>farm.regional.projects[id]||{items:{},day:0};

 function record(farm,text){
  const list=farm.regional.history;
  list.unshift({day:day(farm),text});
  list.length=Math.min(list.length,16);
 }
 function activate(farm){
  if(!ready(farm))return fail("Open 36 beds, build Orchard manor and Willow Lane, and upgrade Dispatch to tier 2.");
  if(!farm.regional.enabled){
   farm.regional.enabled=true;record(farm,"Regional supply programme opened.");review(farm);
  }
  return ok("Regional supply programme open.");
 }
 function catalogue(farm){
  const bakery=bake();
  return {
   crop:Object.keys(rules.CROPS).filter(id=>rules.hasCrop(farm,id)&&!["cacao","sugarcane","wheat"].includes(id)),
   bakery:Object.keys(farm.bakery.licenses).filter(id=>farm.bakery.licenses[id]&&isRecipe(id)),
   creamery:[...(farm.bakery.dairyLevel?["milk"]:[]),...(farm.bakery.coopLevel?["eggs"]:[]),
    ...(farm.bakery.factories.creamery.tier?Object.keys(root.SunpatchCreameryCatalog.products).filter(id=>root.SunpatchCreameryCatalog.unlocked(farm,id)):[])],
   confectionery:farm.bakery.factories.chocolateFactory.tier?Object.keys(root.SunpatchConfectionery.PRODUCTS).filter(id=>rules.confectionery.unlocked(farm,id)):[],
   juice:rules.juicery.unlocked(farm)
  };
 }
 function offers(farm){
  const state=farm.regional,cycle=Math.floor((day(farm)-1)/4);
  if(!state.enabled||state.active||cycle<=state.cycle)return [];
  const groups=catalogue(farm),scale=1+(farm.logistics.tier-2)*.13+state.reputation/180;
  return [0,1,2].map(offset=>{
   const index=(cycle+offset)%buyers.length,buyer=buyers[index],seed=(cycle+1)*19+index*13;
   const items={};
   for(const [i,kind] of buyer.groups.entries()){
    const id=deck(groups[kind],seed+i*7+offset);
    if(!id)continue;
    const base=({crop:54,bakery:24,creamery:32,confectionery:24,juice:30})[kind];
    items[id]=Math.min(160,Math.ceil(base*buyer.size*scale));
   }
   if(Object.keys(items).length<2)return null;
   const specialty=offset===2&&state.reputation>=12?Object.keys(items).find(id=>isRecipe(id)||p.isConfectionery(id)):null;
   const grades=specialty?{[specialty]:"premium"}:{};
   return {key:index,cycle,items,grades,due:cycle*4+6};
  }).filter(Boolean);
 }
 function accept(farm,key){
  const offer=offers(farm).find(order=>order.key===key);
  if(!offer)return fail("This regional offer is no longer available.");
  const state=farm.regional;
  state.active={...offer,id:++state.serial,shipped:{},artisan:0,quality:0};
  state.cycle=offer.cycle;clear(farm);
  record(farm,"Accepted regional supply for "+buyers[key].name+".");
  return ok("Regional order confirmed. Dispatch will use the next available contractor trip.");
 }
 function allowPantry(farm){
  const order=farm.regional.active;
  if(!order)return fail("Confirm a regional order first.");
  order.pantry=!order.pantry;clear(farm);
  return ok(order.pantry?"Dispatch may collect unreserved Bakery pantry surplus for this order.":"Regional deliveries now leave the Bakery pantry untouched.");
 }
 function remaining(farm){
  const order=farm.regional.active;
  if(!order)return {};
  const inflight=cargo(farm);
  return Object.fromEntries(Object.entries(order.items).map(([id,n])=>
   [id,Math.max(0,n-(order.shipped[id]||0)-(inflight[id]||0))]));
 }
 function salesHold(farm,id){
  const state=farm.regional;
  if(!state?.enabled)return 0;
  const order=state.active;
  return (state.reserves[id]||0)+Math.max(0,(order?.items[id]||0)-(order?.shipped[id]||0)-
   (state.cargo.length?cargo(farm)[id]||0:0));
 }
 function cargo(farm){
  const entries=farm.regional?.cargo;
  if(!entries?.length)return {};
  const result={};
  for(const row of entries)result[row.id]=(result[row.id]||0)+row.count;
  return result;
 }

 function orderCount(orders,id,time){
  return orders.reduce((sum,order)=>sum+(order.dueAt>time?order.items[id]||0:0),0);
 }
 function commitments(farm,id,accepted=true){
  if(isRecipe(id)){
   const advance=farm.bakery.trade.advance;
   const reserved=accepted&&advance?.accepted&&advance.due+2*rules.WORKER_DAY_MS/24>farm.dayClock?advance.items[id]||0:0;
   return orderCount(farm.bakery.orders,id,farm.bakery.clock)+reserved;
  }
  const order=farm.production.commercial.order;
  return orderCount(farm.market.orders,id,farm.market.clock)+(accepted&&order?.accepted&&order.due>day(farm)?order.items[id]||0:0);
 }
 function groceryDemand(farm){
  const demand={};
  if(!farm.grocery.level)return demand;
  for(const index of farm.grocery.shelves.keys())for(const slot of rules.grocery.displaySlots(farm,index)){
   if(slot.id)demand[slot.id]=(demand[slot.id]||0)+Math.max(0,slot.capacity-slot.qty);
  }
  for(const id of Object.keys(demand)){
   const receiving=(farm.grocery.backroom[id]||0)+(farm.grocery.transit[id]||0)+
    (farm.logistics.groceryReserved[id]||0)+(farm.logistics.groceryFreight[id]||0);
   demand[id]=Math.max(0,demand[id]-receiving);
  }
  return demand;
 }
 function localGrade(farm,id){
  // Keep higher grades for waiting premium customers before offering regular surplus.
  const orders=isRecipe(id)?farm.bakery.orders:farm.market.orders;
  const clock=isRecipe(id)?farm.bakery.clock:farm.market.clock;
  return orders.reduce((n,order)=>n+(order.dueAt>clock&&(order.grade==="premium"||order.kind==="premium")?order.items[id]||0:0),0);
 }
 function freeLots(farm,id,shelfDemand,fresh,forDelivery){
  const isBaked=isRecipe(id),trade=bake().trade;
  const accessible=isBaked?["baked"]:locations.filter(from=>from!=="baked");
  if(!isBaked&&forDelivery&&farm.regional.active?.pantry&&bake().INGREDIENTS[id])accessible.push("pantry");
  const lots=[];
  for(const from of accessible){
   if(from==="baked"){
    for(const pick of trade.pick(farm,id,Infinity,{fresh}))lots.push({id,from,grade:pick.lot.grade,count:pick.qty,pick});
   }else {
    const grades=from==="market"?p.availableMarket(farm,id):p.grades(farm,from,id);
    for(const [grade,count] of Object.entries(grades))if(count)lots.push({id,from,grade,count});
   }
   for(const row of artisan.lots(farm,from,id))lots.push({id,from,grade:row.grade,count:row.count,craft:row});
  }
  lots.sort((a,b)=>rank(a.grade)-rank(b.grade)||Number(Boolean(a.craft))-Number(Boolean(b.craft)));
  const blocks=(count,minimum)=>{
   for(const row of lots){
    if(count<=0)break;
    if(rank(row.grade)<rank(minimum))continue;
    const keep=Math.min(row.count,count);
    row.count-=keep;count-=keep;
   }
  };
  const accepted=isBaked?!farm.bakery.trade.advance?.reserve:false;
  const minimum=Math.max(reserveFloor(farm,id),commitments(farm,id,accepted)+(shelfDemand[id]||0));
  if(!isBaked){
   const order=farm.production.commercial.order;
   const held=order?.accepted&&order.due>day(farm)?order.items[id]||0:0;
   const minimumGrade=order?.grades?.[id]||order?.grade||"standard";
   const unfilled=Math.max(0,held-p.sum(p.allocate(p.grades(farm,"market",id),held,minimumGrade)));
   if(unfilled)blocks(unfilled,minimumGrade);
  }
  if(!forDelivery&&farm.regional.active?.items[id]){
   const order=farm.regional.active,limit=order.items[id]-(order.shipped[id]||0)-(cargo(farm)[id]||0);
   blocks(limit,order.grades[id]||"standard");
  }
  const premium=localGrade(farm,id);
  blocks(premium,"premium");
  blocks(Math.max(0,minimum-premium),"standard");
  if(p.isConfectionery(id)){
   const shortage=Math.max(0,bake().confectioneryProtectedStock(farm,id)-p.stockBalance(farm,"pantry",id).total);
   blocks(shortage,"standard");
  }
  return lots.filter(lot=>lot.count>0);
 }
 function pickSupply(farm,items,grades,limit,forDelivery=false,shelfDemand=groceryDemand(farm)){
  const selected=[];
  for(const [id,amount] of Object.entries(items)){
   let need=Math.min(amount,limit);
   if(!need)continue;
   const minimum=grades?.[id]||"standard";
   // Prefer handcrafted lots at the required grade, then the lowest qualifying ordinary grade.
   const lots=freeLots(farm,id,shelfDemand,forDelivery,forDelivery).filter(row=>rank(row.grade)>=rank(minimum))
    .sort((a,b)=>Number(a.from==="pantry")-Number(b.from==="pantry")||Number(Boolean(b.craft))-Number(Boolean(a.craft))||rank(a.grade)-rank(b.grade));
   for(const lot of lots){
    const count=Math.min(lot.count,need);
    if(!count)break;
    selected.push({...lot,count});need-=count;limit-=count;
   }
  }
  return selected;
 }
 function pack(farm,lots){
  const packed=[];
  for(const {id,from,grade,count,pick,craft} of lots){
   const overflow=from==="reserve"?Math.min(count,farm.production.confectioneryOverflow[id]||0):0;
   if(craft){
    if(!artisan.take(farm,from,craft.code,count))continue;
    if(from==="baked")bake().trade.movement(farm,id,count,"baked","regional-freight","regional dispatch");
   }else if(pick){
    bake().trade.remove(farm,id,[{...pick,qty:count}],"regional-freight","regional dispatch");
   }else{
    const source=p.stock(farm,from);
    if(!source||source[id]<count)continue;
    p.removeGrades(farm,from,id,{[grade]:count});
    if(overflow)p.consumeOverflow(farm,id,count);
    if(!(source[id]-=count))delete source[id];
   }
   packed.push({id,from,grade,count,...(overflow?{overflow}:{}),...(pick?{at:pick.lot.at}:{}),...(craft?{designation:craft.designation,bonus:craft.bonus}:{})});
  }
  return packed;
 }
 function restoreCargo(farm){
  for(const row of farm.regional.cargo){
   const from=(locations.includes(row.from)||row.from==="pantry")&&p.stock(farm,row.from)?row.from:isRecipe(row.id)?"baked":"reserve";
   if(row.designation)artisan.put(farm,from,row.id,row.designation,row.grade,row.count,row.bonus);
   else if(from==="baked"){
    farm.bakery.products[row.id]=(farm.bakery.products[row.id]||0)+row.count;
    p.add(farm,"baked",row.id,{[row.grade]:row.count});
    bake().trade.register(farm,row.id,row.count,row.grade,row.at);
   }else{
    const stock=p.stock(farm,from);
    stock[row.id]=(stock[row.id]||0)+row.count;p.add(farm,from,row.id,{[row.grade]:row.count});
   }
   if(from==="reserve"&&row.overflow)p.markOverflow(farm,row.id,row.overflow);
  }
  farm.regional.cargo=[];clear(farm);
 }

 function pending(farm,travel){
  const state=farm.regional,order=state?.active;
  if(!order||state.cargo.length||farm.business.suspended.logistics||rules.dayNumber(farm.dayClock+travel)>=order.due)return false;
  // A short delay after an empty collection prevents repeated scans of unchanged stock.
  if((dispatchChecks.get(farm)||0)>farm.dayClock)return false;
  const plan=rules.logistics.onDuty(farm).length?pickSupply(farm,remaining(farm),order.grades,1,true):[];
  if(!plan.length)dispatchChecks.set(farm,farm.dayClock+3500);
  return plan.length>0;
 }
 function load(farm,capacity,travel){
  const order=farm.regional.active;
  if(!order||farm.regional.cargo.length||farm.business.suspended.logistics||rules.dayNumber(farm.dayClock+travel)>=order.due)return 0;
  const packed=pack(farm,pickSupply(farm,remaining(farm),order.grades,capacity,true));
  farm.regional.cargo=packed;clear(farm);
  return packed.reduce((sum,row)=>sum+row.count,0);
 }
 function deliver(farm){
  const state=farm.regional,order=state.active;
  if(!state.cargo.length)return 0;
  if(!order){restoreCargo(farm);return 0;}
  let units=0,value=0;
  for(const row of state.cargo){
   order.shipped[row.id]=(order.shipped[row.id]||0)+row.count;
   order.artisan+=row.designation?row.count:0;
   order.quality+=row.grade!=="standard"?row.count:0;
   units+=row.count;
   value+=row.designation?Math.floor(.82*artisan.price(row,row.count)):p.proceeds(row.id,{[row.grade]:row.count},.82);
  }
  // Contract proceeds belong to Willow Lane and never increase the player's wallet.
  state.fund=Math.min(moneyLimit,state.fund+Math.floor(value));
  state.cargo=[];
  if(Object.entries(order.items).every(([id,qty])=>order.shipped[id]>=qty)){
   const diversity=Object.keys(order.items).length,pieces=allCount(order.items);
   state.reputation=Math.min(100,state.reputation+diversity+Math.ceil(3*order.artisan/pieces)+Math.ceil(2*order.quality/pieces));
   state.fulfilled++;state.active=null;
   record(farm,buyers[order.key].name+" · order completed");
  }else record(farm,buyers[order.key].name+" · "+units+" units delivered");
  clear(farm);
  return units;
 }
 function cancel(farm){
  if(!farm.regional.active)return fail("No regional commitment to release.");
  if(farm.regional.cargo.length)return fail("Wait for the contractor to deliver the load already in transit.");
  miss(farm,"Regional commitment released.");
  return ok("Released the outstanding commitment.");
 }
 function miss(farm,message){
  const state=farm.regional;
  state.active=null;state.missed++;state.reputation=Math.max(0,state.reputation-2);
  record(farm,message);clear(farm);
 }

 const edible=id=>valid(id)&&!["cacao","sugarcane","wheat"].includes(id);
 function surplus(farm){
  if(!farm.regional.enabled)return [];
  const ids=new Set(),shelfDemand=groceryDemand(farm);
  for(const location of locations)for(const id of Object.keys(p.stockTotals(farm,location)))if(edible(id))ids.add(id);
  return [...ids].map(id=>({id,count:freeLots(farm,id,shelfDemand,false,false).reduce((sum,row)=>sum+row.count,0)}))
   .filter(row=>row.count).sort((a,b)=>b.count-a.count||name(a.id).localeCompare(name(b.id)));
 }
 function donate(farm,id,count){
  if(!farm.regional.enabled||!edible(id)||!quantity(count,160)||count>160)return fail("Choose surplus food and a donation of up to 160 units.");
  const rows=pack(farm,pickSupply(farm,{[id]:count},null,count));
  const donated=rows.reduce((sum,row)=>sum+row.count,0);
  if(!donated)return fail("No surplus is available after farm commitments.");
  farm.regional.food+=donated;farm.regional.donated+=donated;clear(farm);
  record(farm,"Food programme · "+donated+" "+name(id)+" donated");
  return ok("Donated "+donated+" units to the Willow Lane food programme.");
 }
 function fund(farm){
  if(!farm.regional.enabled||!rules.affordability(farm,10000).ok)return fail("The community contribution costs 10,000 gold.");
  rules.recordCoins(farm,-10000,"expenses",{category:"infrastructure",label:"Willow Lane community contribution"});
  farm.regional.fund=Math.min(moneyLimit,farm.regional.fund+10000);
  return ok("Added 10,000 gold to the restricted community fund.");
 }
 function contribute(farm,id){
  if(!farm.regional.enabled||!Object.hasOwn(projects,id))return fail("Choose a community project.");
  const state=farm.regional,spec=projects[id],progress=getStage(farm,id);
  if(progress.day)return fail("This project is already complete.");
  const goal=Object.fromEntries(Object.entries(spec.items).map(([id,qty])=>[id,Math.max(0,qty-(progress.items[id]||0))]));
  const packed=pack(farm,pickSupply(farm,goal,null,120));
  for(const row of packed)progress.items[row.id]=(progress.items[row.id]||0)+row.count;
  state.projects[id]=progress;
  if(Object.entries(spec.items).every(([id,qty])=>progress.items[id]>=qty)&&state.fund>=spec.price){
   state.fund-=spec.price;state.paid+=spec.price;progress.day=day(farm);
   record(farm,spec.name+" completed.");clear(farm);
   return ok(spec.name+" completed.");
  }
  if(packed.length){clear(farm);return ok("Delivered community supplies.");}
  return fail("This project still needs supplies or community funding.");
 }
 function event(farm){
  const cycle=Math.floor((day(farm)-1)/12);
  const season=seasons[cycle%seasons.length];
  const state=farm.regional;
  return {...season,cycle,supplied:cycle===state.lastEvent?season.items:state.season?.cycle===cycle?state.season.items:{}};
 }
 function sponsor(farm){
  const state=farm.regional,spec=event(farm);
  if(!state.enabled||spec.cycle<=state.lastEvent)return fail("This season's event is already supplied.");
  const needed=Object.fromEntries(Object.entries(spec.items).map(([id,qty])=>[id,qty-(spec.supplied[id]||0)]));
  const packed=pack(farm,pickSupply(farm,needed,null,120));
  if(!packed.length)return fail("No event supplies are available.");
  const items={...spec.supplied};
  for(const row of packed)items[row.id]=(items[row.id]||0)+row.count;
  const handcrafted=(state.season?.cycle===spec.cycle?state.season.handcrafted||0:0)+
   packed.reduce((sum,row)=>sum+(row.designation?row.count:0),0);
  state.season={cycle:spec.cycle,items,handcrafted};
  if(Object.entries(spec.items).every(([id,qty])=>items[id]>=qty)){
   state.lastEvent=spec.cycle;
   state.food+=allCount(items);state.season=null;
   state.reputation=Math.min(100,state.reputation+2+Math.min(2,Math.ceil(handcrafted/18)));
   record(farm,spec.name+" supplied.");
  }
  clear(farm);
  return ok(spec.cycle===state.lastEvent?spec.name+" supplied.":"Delivered supplies for "+spec.name+".");
 }
 function reserve(farm,id,value){
  if(!farm.regional.enabled||!valid(id)||!Number.isInteger(value)||value<0||value>1200)return fail("Enter a reserve between 0 and 1,200 units.");
  farm.regional.reserves[id]=value;clear(farm);
  return ok("Stock reserve updated.");
 }
 function toggle(farm){
  if(!farm.regional.enabled)return fail("Open the regional programme first.");
  farm.regional.planning=!farm.regional.planning;clear(farm);
  return ok(farm.regional.planning?"Demand planning enabled.":"Existing production settings restored.");
 }

 function review(farm){
  const state=farm.regional;
  const today=day(farm);
  if(!state.enabled||state.reviewDay>=today)return false;
  state.reviewDay=today;
  if(state.active?.due<=today&&!state.cargo.length)miss(farm,"Regional commitment missed its deadline.");
  const population=rules.neighborhood.demand(farm).people;
  const servings=state.projects.foodHub?.day?6:4;
  const used=Math.min(state.food,Math.ceil(population/servings));
  state.population=population;state.served=Math.min(population,used*servings);
  state.food-=used;
  if(state.season&&state.season.cycle!==event(farm).cycle){
   state.food+=allCount(state.season.items); // Installments already donated roll into the permanent food programme.
   state.season=null;
  }
  clear(farm);
  return true;
 }
 function livingSupport(farm,people){
  const state=farm.regional;
  return state?.served&&state.population?Math.floor(8*people*state.served/state.population):0;
 }
 const housingSupport=farm=>farm.regional?.projects.healthyHomes?.day?15:0;
 function civicContribution(farm,id,cost){
  return id==="school"&&farm.regional?.projects.schoolKitchen?.day?Math.min(farm.regional.fund,Math.floor(cost/2)):0;
 }

 function demand(farm){
  let view=demandViews.get(farm);
  if(view?.targets&&farm.dayClock<view.until)return view;
  view={...view,until:farm.dayClock+6500,targets:{},stock:{}};
  const targets=view.targets,state=farm.regional,external=remaining(farm),grocery=groceryDemand(farm);
  const ingredientTargets=view.ingredients={};
  const groups=catalogue(farm);
  const ids=new Set([...Object.values(groups).flat(),...Object.keys(state.reserves),...Object.keys(external),
   ...Object.keys(bake().PROCESSING),...Object.keys(rules.CROPS).filter(id=>rules.hasCrop(farm,id))]);
  for(const from of [...locations,"pantry","pen:dairy","pen:coop","juice-intake"])for(const [id,count] of Object.entries(p.stockTotals(farm,from))){
   view.stock[id]=(view.stock[id]||0)+count;
  }
  for(const site of Object.values(farm.bakery.factories))for(const job of site.jobs)view.stock[job.product]=(view.stock[job.product]||0)+job.count;
  for(const job of farm.bakery.jobs)view.stock[job.recipe]=(view.stock[job.recipe]||0)+(bake().RECIPES[job.recipe]?.yield||0);
  for(const from of ["holding","carried","loaded",...farm.crates.map((_,i)=>"crate:"+i)]){
   for(const [id,count] of Object.entries(p.stockTotals(farm,from)))view.stock[id]=(view.stock[id]||0)+count;
  }
  for(const plot of farm.plots.slice(0,farm.unlocked)){
   if(plot.phase==="empty"||!rules.CROPS[plot.crop])continue;
   const id=plot.crop;
   view.stock[id]=(view.stock[id]||0)+rules.CROPS[id].yield*(1+Math.max(0,plot.regrows||0));
  }
  if(farm.juicery.job)view.stock[farm.juicery.job.id]=(view.stock[farm.juicery.job.id]||0)+farm.juicery.job.count;
  for(const id of ids){
   targets[id]=(external[id]||0)+Math.max(reserveFloor(farm,id),commitments(farm,id)+(grocery[id]||0));
  }
  const addInputs=(spec,batches)=>{
   for(const source of [spec.ingredients,spec.crops,spec.reserve,spec.inputs]){
    for(const [id,qty] of Object.entries(source||{}))targets[id]=(targets[id]||0)+qty*batches;
   }
   for(const [id,qty] of Object.entries(spec.ingredients||{}))ingredientTargets[id]=(ingredientTargets[id]||0)+qty*batches;
  };
  for(const id of groups.bakery){
   const recipe=bake().RECIPES[id],missing=targets[id]-(view.stock[id]||0);
   if(missing>0)addInputs(recipe,Math.ceil(missing/recipe.yield));
  }
  for(const id of groups.juice){
   const plan=rules.juicery.plan(farm,id),missing=targets[id]-(view.stock[id]||0);
   if(missing>0&&plan)addInputs(plan,Math.ceil(missing/(plan.quantity||1)));
  }
  // Expand dependent processing in order: confectionery and Creamery, then staples such as flour and sugar.
  const processing=bake().PROCESSING,produced=Object.keys(processing);
  const dependent=produced.filter(id=>Object.keys(processing[id].ingredients||{}).some(input=>Object.hasOwn(processing,input)));
  for(const id of [...dependent,...produced.filter(id=>!dependent.includes(id))]){
   const formula=processing[id];
   const missing=(targets[id]||0)-(view.stock[id]||0);
   if(missing>0)addInputs(formula,Math.ceil(missing/formula.quantity));
  }
  demandViews.set(farm,view);
  return view;
 }
 function needed(farm,id){
  if(!planning(farm))return 0;
  const view=demand(farm);
  return Math.max(0,(view.targets[id]||0)-(view.stock[id]||0));
 }

 function queued(farm,id,count){
  const view=demandViews.get(farm);
  if(view?.stock)view.stock[id]=(view.stock[id]||0)+count;
 }
 function pantryTarget(farm,id,manual=false){
  if(!planning(farm))return manual?(farm.regional.reserves[id]??defaultIngredientReserve):Infinity;
  return Math.max(farm.regional.reserves[id]??defaultIngredientReserve,demand(farm).ingredients[id]||0);
 }
 function normalize(raw,farm){
  if(!raw)return;
  const s=farm.regional,cleanItems=items=>Object.fromEntries(Object.entries(items||{}).filter(([id,n])=>valid(id)&&quantity(n)).map(([id,n])=>[id,quantity(n)]));
  for(const key of ["serial","fulfilled","missed","fund","paid","food","donated","served","population","livingSavings"])s[key]=quantity(raw[key],moneyLimit);
  s.enabled=raw.enabled===true;s.planning=raw.planning!==false;s.reputation=quantity(raw.reputation,100);
  for(const key of ["cycle","lastEvent","reviewDay"])if(Number.isSafeInteger(raw[key])&&raw[key]>=-1&&raw[key]<=day(farm))s[key]=raw[key];
  for(const [id,n] of Object.entries(raw.reserves||{}))if(valid(id)&&Number.isInteger(n)&&n>=0&&n<=1200)s.reserves[id]=n;
  for(const [id,row] of Object.entries(raw.projects||{}))if(Object.hasOwn(projects,id))s.projects[id]={items:cleanItems(row?.items),day:quantity(row?.day,day(farm))};
  if(Number.isSafeInteger(raw.season?.cycle)&&raw.season.cycle>=0)s.season={cycle:raw.season.cycle,items:cleanItems(raw.season.items),handcrafted:quantity(raw.season.handcrafted)};
  const order=raw.active;
  if(order&&Number.isInteger(order.key)&&buyers[order.key]&&quantity(order.due)&&quantity(order.id)){
   const items=cleanItems(order.items);
   if(Object.keys(items).length)s.active={key:order.key,id:order.id,pantry:order.pantry===true,cycle:s.cycle,due:order.due,items,shipped:cleanItems(order.shipped),
    grades:Object.fromEntries(Object.keys(items).filter(id=>p.GRADES.includes(order.grades?.[id])).map(id=>[id,order.grades[id]])),
    artisan:quantity(order.artisan),quality:quantity(order.quality)};
  }
  for(const row of (Array.isArray(raw.cargo)?raw.cargo:[])){
   if(!row||!valid(row.id)||!p.GRADES.includes(row.grade)||!quantity(row.count))continue;
   s.cargo.push({id:row.id,count:quantity(row.count),grade:row.grade,from:locations.includes(row.from)||row.from==="pantry"?row.from:"reserve",
    ...(Object.hasOwn(artisan.DESIGNATIONS,row.designation)?{designation:row.designation,bonus:quantity(row.bonus)}:{}),
    ...(Number.isFinite(row.at)?{at:Math.max(0,row.at)}:{}),...(quantity(row.overflow)?{overflow:quantity(row.overflow,row.count)}:{})});
  }
  if(s.cargo.length&&(!s.active||!farm.operations.driver.regionalRoute||farm.operations.driver.phase!=="hauling"))restoreCargo(farm);
  s.history=(Array.isArray(raw.history)?raw.history:[]).slice(0,16).filter(row=>row&&typeof row.text==="string"&&quantity(row.day))
   .map(row=>({day:row.day,text:row.text.slice(0,120)}));
 }
 return {buyers,projects,ready,name,catalogue,activate,offers,accept,cancel,allowPantry,remaining,salesHold,pending,load,cargo,deliver,review,normalize,queued,pantryTarget,
  surplus,donate,fund,getStage,contribute,event,sponsor,reserve,reserveFloor,toggle,planning,needed,livingSupport,housingSupport,civicContribution};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchRegional=api;
})(typeof globalThis==="undefined"?this:globalThis);
