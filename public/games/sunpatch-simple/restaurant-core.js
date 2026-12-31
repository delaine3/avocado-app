/* Opening-day restaurant simulation. No rendering, browser clock, or save I/O. */
(function(root){
"use strict";
const catalog=root.SunpatchRestaurantCatalog||require("./restaurant-catalog.js");
const stockModule=root.SunpatchRestaurantStock||require("./restaurant-stock.js");
const roles=["server","chef","dishwasher","host","manager"];
const expansions={lineChef:"kitchen",secondServer:"booth"},crewSlots=[...roles,...Object.keys(expansions)];
const roleAvailable=(farm,role)=>roles.includes(role)||Object.hasOwn(expansions,role)&&farm.restaurant.upgrades[expansions[role]];
const legacyMeals={kiwiCheesecake:"cornCustard",chocolateBrownie:"pineappleTart"};
const key=role=>"restaurant:"+role;
const menu=catalog.STARTER.menu;
const sources={crop:["market","reserve","logistics-warehouse"],ingredient:["pantry","market","reserve","logistics-warehouse"],
 juice:["juice-finished","market","reserve","logistics-warehouse"],bakery:["baked"],supplier:["supplier"]};
const upgrades={
 seating:{name:"Third dining table",price:6500,description:"Two extra seats in the dining room."},
 kitchen:{name:"Kitchen expansion",price:12500,description:"Add an oven, a second range and a line chef position. Unlock the expanded menu and 90 stockroom places."},
 booth:{name:"Upholstered booth",price:catalog.EQUIPMENT.booth4.price,description:"Replace the east table with a four-seat booth and open a second server position."},
 beverage:{name:"Beverage station",price:catalog.EQUIPMENT.beverage.price,description:"Prepare drinks away from the stove line. Adds 30 stockroom places."},
 wash:{name:"Commercial dishwasher",price:catalog.EQUIPMENT.dishwasher.price,description:"Wash twice as fast and add six reusable plates."}
};
const expanded=["creamPasta","kiwiCheesecake","chocolateBrownie","caramelCustard","orangeJuice","berryJuice","roastCarrots","mushroomRisotto"];
const extraFixtures={
 seating:[{id:"table-3",catalogId:"table2",x:7,y:8,w:2,h:2,interact:[7,7],seats:[[6,8],[9,8]]}],
 kitchen:[{id:"oven-1",catalogId:"oven",x:1,y:3,w:2,h:1,interact:[2,2]},
  {id:"stove-2",catalogId:"stove",x:11,y:3,w:2,h:1,interact:[12,2]}],
 beverage:[{id:"beverage-1",catalogId:"beverage",x:13,y:3,w:2,h:1,interact:[14,2]}]
};
const interval=100;
const plateCount=catalog.EQUIPMENT.plateRack.capacity;
const actions={
 welcome:{label:"Welcome guests",phase:"waiting",ms:220},
 seat:{label:"Seat party",phase:"welcomed",ms:250},
 takeOrder:{label:"Take order",phase:"seated",role:"server",ms:500},
 prepare:{label:"Prepare ingredients",phase:"ordered",role:"chef",ms:600},
 cook:{label:"Cook",phase:"prepared",role:"chef"},
 plate:{label:"Plate meals",phase:"cooked",role:"chef",ms:650},
 serve:{label:"Serve meals",phase:"ready",role:"server",ms:400},
 collectPayment:{label:"Collect payment",phase:"payment",role:"server",ms:400},
 clearTable:{label:"Clear table",phase:"dirty",ms:450},
 wash:{label:"Wash dishes",phase:"cleared",role:"dishwasher",ms:1000},
 resetTable:{label:"Reset table",phase:"washed",ms:350}
};
const bill=(party,grades)=>Math.round(party.size*catalog.MENU[party.recipe].price*(1+.05*Math.max(0,grades.indexOf(party.grade))));
const transitions={welcome:"welcomed",prepare:"prepared",cook:"cooked",plate:"ready",clearTable:"cleared",wash:"washed"};
const worker=()=>({hired:false,paidUntil:0});
const initial=()=>({...stockModule.initial(),built:false,clock:0,nextPartyAt:0,nextId:1,parties:[],claims:{},actors:{},
 plates:Array.from({length:plateCount},()=>({state:"clean",party:0})),
 staff:Object.fromEntries(crewSlots.map(role=>[role,worker()])),served:0,missed:0,upgrades:{},suppliers:false,expandedMenu:false,theme:"auto"});
const ok=message=>({ok:true,message});
const fail=message=>({ok:false,message});
const whole=(value,fallback=0)=>Number.isSafeInteger(value)&&value>=0?value:fallback;
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];

function geometry(layout){
 const {width,height,instances}=layout;
 const fixtures=Object.fromEntries(instances.map(item=>[item.id,item]));
 const tables=instances.filter(item=>catalog.EQUIPMENT[item.catalogId].kind==="table");
 const footprint=new Set();
 const cell=([x,y])=>y*width+x;
 const inside=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)&&p[0]>=0&&p[0]<width&&p[1]>=0&&p[1]<height;
 for(const {x,y,w,h} of [...instances,...(layout.obstacles||[])])
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)footprint.add(cell([col,row]));
 // The service pass is furniture in the partition. All other crossings go through real doors.
 if(layout.rooms){
  const {partition,serviceDoors,stockroom}=layout.rooms;
  for(let x=0;x<width;x++)if(!serviceDoors.includes(x))footprint.add(cell([x,partition]));
  if(stockroom){
   const {wall,depth,door,shelf:[shelfX,shelfY]}=stockroom;
   for(let y=0;y<height;y++)
    for(let x=wall;x<width;x++)
     if(y>=depth||x===wall&&y!==door||x>=shelfX&&y===shelfY)footprint.add(cell([x,y]));
  }
 }
 const walkable=p=>inside(p)&&!footprint.has(cell(p));
 function room(p){
  if(!inside(p))return null;
  const stockroom=layout.rooms?.stockroom;
  if(stockroom&&p[0]>=stockroom.wall)return p[1]<stockroom.depth?"stock":null;
  return !layout.rooms||p[1]>=layout.rooms.diningStart?"dining":"kitchen";
 }
 function path(from,to,seats=[]){
  if(!walkable(from)||!walkable(to))return null;
  const start=cell(from),end=cell(to),blocked=new Set(seats.map(cell));
  const parents=new Int16Array(width*height).fill(-1),queue=[from];
  parents[start]=start;
  for(let i=0;i<queue.length&&parents[end]<0;i++){
   const [x,y]=queue[i];
   for(const next of [[x,y-1],[x-1,y],[x+1,y],[x,y+1]]){
    if(!walkable(next))continue;
    const id=cell(next);
    if(parents[id]>=0||blocked.has(id)&&id!==end)continue;
    parents[id]=cell(queue[i]);queue.push(next);
   }
  }
  if(parents[end]<0)return null;
  const result=[];
  for(let i=end;i!==start;i=parents[i])result.push([i%width,Math.floor(i/width)]);
  return result.reverse();
 }
 return {layout,fixtures,tables,path,walkable,room};
}

function create(rules){
 const {operations:ops,production}=rules;
 const states=new WeakMap(),maps=new WeakMap(),stockroom=stockModule.create(rules,catalog);
 function activeMap(farm,layout){
  const installed=farm.restaurant.upgrades;
  const flags=Object.keys(upgrades).filter(id=>installed[id]).join("|");
  let entries=maps.get(layout);
  if(!entries){entries=new Map();maps.set(layout,entries);}
  if(!entries.has(flags)){
   const fixtures=layout.instances.map(item=>{
    if(installed.booth&&item.id==="table-2")return {...item,catalogId:"booth4",seats:[[10,7],[13,7],[10,8],[13,8]]};
    if(installed.wash&&item.id==="sink-1")return {...item,catalogId:"dishwasher"};
    return item;
   });
   for(const id of Object.keys(extraFixtures))if(installed[id])fixtures.push(...extraFixtures[id]);
   entries.set(flags,geometry({...layout,instances:fixtures}));
  }
  return entries.get(flags);
 }
 function upgrade(farm,id){
  const spec=upgrades[id],state=farm.restaurant;
  if(!spec||!state.built||state.upgrades[id])return fail("This expansion is unavailable.");
  const quote=rules.affordability(farm,spec.price);
  if(!quote.ok)return fail(quote.shortfall.toLocaleString()+" gold short.");
  rules.recordCoins(farm,-spec.price,"expenses",{label:"Restaurant · "+spec.name});
  state.upgrades[id]=true;
  if(id==="wash")for(let i=0;i<6;i++)state.plates.push({state:"clean",party:0});
  return ok(spec.name+" installed.");
 }
 function seasonalTheme(farm){
  const day=rules.dayNumber(farm.dayClock)-1;
  return farm.restaurant.theme!=="auto"?farm.restaurant.theme:day%7===6?"festival":catalog.SEASONS[Math.floor(day/7)%4];
 }
 function menuFor(farm){
  const state=farm.restaurant,day=rules.dayNumber(farm.dayClock)-1,season=catalog.SEASONS[Math.floor(day/7)%4];
  return state.upgrades.kitchen&&state.expandedMenu?[...menu,...expanded.filter(id=>
   (!catalog.MENU[id].season||catalog.MENU[id].season===season||day%7===6&&id==="caramelCustard")&&(!catalog.MENU[id].inputs.some(input=>input.source==="supplier")||state.suppliers))]:menu;
 }
 const stationsFor=(map,code)=>map.layout.instances.filter(item=>catalog.EQUIPMENT[item.catalogId].station===code);
 const available=(farm,from,id)=>from==="market"?production.availableMarket(farm,id):production.grades(farm,from,id);
 function ingredients(farm,recipe,count){
  const lots=[],missing=[];
  for(const item of catalog.MENU[recipe].inputs){
   let needed=item.quantity*count;
   const local=production.allocate(farm.restaurant.stock[item.id]||{},needed);
   const localCount=production.sum(local);
   if(localCount){lots.push({from:"restaurant",id:item.id,lot:local});needed-=localCount;}
   if(!needed)continue;
   if(item.source==="supplier"){
    missing.push({id:item.id,count:needed});continue;
   }
   if(item.source==="bakery"){
    const trade=root.SunpatchBakery.trade,picks=trade.pick(farm,item.id,needed,{fresh:true});
    const lot={};
    for(const pick of picks)lot[pick.lot.grade]=(lot[pick.lot.grade]||0)+pick.qty;
    if(picks.length)lots.push({from:"baked",id:item.id,lot,picks});
    needed-=trade.count(picks);
   }
   const locations=item.source==="bakery"?[]:sources[item.source];
   for(const from of locations){
    const lot=production.allocate(available(farm,from,item.id),needed);
    const used=production.sum(lot);
    if(used){lots.push({from,id:item.id,lot});needed-=used;}
    if(!needed)break;
   }
   if(needed)missing.push({id:item.id,count:needed});
  }
  return {lots,missing,cost:0};
 }
 const supplierTotal=lots=>lots.reduce((sum,entry)=>sum+(entry.from==="supplier"?production.sum(entry.lot)*catalog.SUPPLIERS[entry.id].price:0),0);
 function takeIngredients(farm,lots){
  for(const {from,id,lot,picks} of lots){
   if(from==="supplier")continue;
   if(from==="restaurant"){stockroom.take(farm.restaurant,id,lot);continue;}
   if(from==="baked"){root.SunpatchBakery.trade.remove(farm,id,picks);continue;}
   const stock=production.stock(farm,from);
   production.removeGrades(farm,from,id,lot);
   stock[id]-=production.sum(lot);
   if(!stock[id])delete stock[id];
  }
 }
 function restoreOrder(party){
  if(!Array.isArray(party.order))return null;
  const historical=legacyMeals[party.recipe];
  const paidLegacy=historical&&party.order.length===1&&party.order[0]?.from==="baked"&&party.order[0].id===historical;
  const requirements=paidLegacy?[{source:"bakery",id:historical,quantity:1}]:catalog.MENU[party.recipe].inputs;
  const totals={};
  const entries=[];
  for(const entry of party.order.slice(0,32)){
   const input=requirements.find(item=>item.id===entry?.id);
   if(!input||!["restaurant",...sources[input.source]].includes(entry.from))return null;
   const lot=Object.fromEntries(production.GRADES.map(grade=>[grade,whole(entry.lot?.[grade])]).filter(([,amount])=>amount>0));
   const count=production.sum(lot);
   totals[input.id]=(totals[input.id]||0)+count;
   entries.push({id:input.id,from:entry.from,lot,
    ...(entry.from==="baked"?{ages:Object.fromEntries(Object.keys(lot).map(grade=>[grade,whole(entry.ages?.[grade])]))}:{})});
  }
  return requirements.every(item=>totals[item.id]===item.quantity*party.size)?entries:null;
 }
 function normalize(raw){
  const state=initial();
  if(raw?.built!==true)return state;
  state.built=true;
  stockroom.normalize(state,raw);
  for(const id of Object.keys(upgrades))if(raw.upgrades?.[id]===true)state.upgrades[id]=true;
  if(state.upgrades.wash)for(let i=0;i<6;i++)state.plates.push({state:"clean",party:0});
  state.suppliers=raw.suppliers===true;
  state.expandedMenu=raw.expandedMenu===true;
  if([...catalog.SEASONS,"festival","auto"].includes(raw.theme))state.theme=raw.theme;
  for(const prop of ["clock","nextPartyAt","nextId","served","missed"])state[prop]=whole(raw[prop],state[prop]);
  const partyPhases=["arriving","walking","eating","departing",...Object.values(actions).map(action=>action.phase)];
  for(const party of (Array.isArray(raw.parties)?raw.parties:[]).slice(0,5)){
   if(!party||!whole(party.id)||![...menu,...expanded].includes(party.recipe)||!partyPhases.includes(party.phase)||
    ![1,2,3,4].includes(party.size)||state.parties.some(other=>other.id===party.id||party.table&&other.table===party.table))continue;
   if(party.table&&!["table-1","table-2",...(state.upgrades.seating?["table-3"]:[])].includes(party.table))continue;
   const tableFree=["arriving","waiting","welcomed"].includes(party.phase);
   if(!tableFree&&!party.table&&!(party.phase==="departing"&&party.walkout===true))continue;
   const guests=Array.isArray(party.guests)&&party.guests.length===party.size?party.guests:[];
   const order=["ordered","prepared"].includes(party.phase)?restoreOrder(party):null;
   state.parties.push({id:party.id,recipe:party.recipe,size:party.size,phase:["ordered","prepared"].includes(party.phase)&&!order?"seated":party.phase,table:tableFree?null:party.table,
    wait:Math.min(2,whole(party.wait)),until:whole(party.until),guests,patience:Math.min(whole(party.patience,state.clock+45000),state.clock+45000),
    ...(order?{order}:{}),...(production.GRADES.includes(party.grade)?{grade:party.grade}:{}),...(party.walkout===true&&party.phase==="departing"?{walkout:true,leaveClean:party.leaveClean===true}:{})});
  }
  state.nextId=Math.max(1,state.nextId,...state.parties.map(party=>party.id+1));
  for(const role of crewSlots)if(raw.staff?.[role]?.hired===true)state.staff[role]={hired:true,paidUntil:whole(raw.staff[role].paidUntil)};
  const ids=new Set(state.parties.map(party=>party.id));
  for(let i=0;i<state.plates.length;i++){
   const plate=raw.plates?.[i];
   if(plate&&ids.has(plate.party)&&["held","plated","served","dirty","washing"].includes(plate.state))
    state.plates[i]={state:plate.state,party:plate.party};
  }
  for(const id of ["player",...crewSlots]){
   const actor=raw.actors?.[id];
   if(actor&&Array.isArray(actor.pos))state.actors[id]={pos:actor.pos.slice(0,2),facing:whole(actor.facing)%4};
   const claim=raw.claims?.[id],party=claim&&state.parties.find(entry=>entry.id===claim.party);
   const phases=["claimed","moving","working"];
   if(party&&claim.action==="cook"&&party.phase==="ordered"&&claim.state==="working"&&party.order)party.phase="prepared";
   if(party&&actions[claim.action]?.phase===party.phase&&phases.includes(claim.state)&&
    (id==="player"||works(id,claim.action))&&
    !Object.values(state.claims).some(other=>other.party===claim.party)){
    state.claims[id]={party:party.id,action:claim.action,state:claim.state,remaining:Math.min(20000,whole(claim.remaining)),
     ...(claim.station&&/^(?:prep|stove|oven|sink|pass|beverage)-[12]$/.test(claim.station)?{station:claim.station}:{}),
     ...(id==="player"&&claim.manual===true&&methods(party.recipe,claim.action).length?
      {manual:true,step:Math.min(methods(party.recipe,claim.action).length-1,whole(claim.step)),deadline:state.clock+25000,startedAt:whole(claim.startedAt,state.clock)}:{}),
     ...(typeof claim.table==="string"&&/^table-[123]$/.test(claim.table)?{table:claim.table}:{}),
     ...(claim.carrying===true&&["serve","wash"].includes(claim.action)?{carrying:true}:{})};
   }
  }
  // An interrupted wash with no valid claim leaves dirty plates at the sink.
  for(const plate of state.plates)if(plate.state==="washing"&&!Object.values(state.claims).some(claim=>claim.party===plate.party&&claim.action==="wash"))
   plate.state="dirty";
  return state;
 }
 function build(farm){
  const cost=catalog.STARTER.price;
  if(farm.restaurant.built)return fail("The restaurant is already open.");
  if(farm.coins<cost+rules.seedReserve(farm))return fail("Save "+cost.toLocaleString()+" gold plus your seed reserve.");
  rules.recordCoins(farm,-cost,"expenses",{category:"capital",label:"Build Sunpatch Restaurant"});
  farm.restaurant.built=true;
  return ok("Sunpatch Restaurant is open.");
 }
 function staffStatus(farm,role){
  const staff=farm.restaurant.staff[role];
  return staff.hired||ops.extraStaff(farm,key(role))?ops.shift(farm,key(role),staff):"available";
 }
 function hire(farm,role){
  if(!roleAvailable(farm,role)||!farm.restaurant.built)return fail("Open the restaurant first.");
  if(farm.restaurant.staff[role].hired)return fail("This position is filled.");
  const {hirePrice,dailyWage,name}=catalog.ROLES[role];
  const housing=ops.employmentBlock(farm,key(role));
  if(housing)return fail(housing);
  if(farm.coins<hirePrice+dailyWage+rules.seedReserve(farm))return fail("Save enough for hiring and the first shift.");
  farm.restaurant.staff[role]={hired:true,paidUntil:rules.dayEnd(farm.dayClock)};
  ops.startEmployment(farm,key(role));
  rules.recordCoins(farm,-hirePrice,"expenses",{label:"Recruitment · Restaurant "+name});
  rules.recordCoins(farm,-dailyWage,"wages",{label:"Payroll · Restaurant "+name});
  stockroom.finance(farm,"wages",dailyWage);
  return ok(ops.employeeName(farm,key(role),name)+" hired.");
 }
 function release(state,id){
  const claim=state.claims[id];
  if(!claim)return;
  if(claim.action==="wash")for(const plate of state.plates)if(plate.party===claim.party&&plate.state==="washing")plate.state="dirty";
  delete state.claims[id];
 }
 function dismiss(farm,role){
  if(!farm.restaurant.staff[role]?.hired)return fail("The position is already vacant.");
  release(farm.restaurant,role);
  delete farm.restaurant.actors[role];
  farm.restaurant.staff[role]=worker();
  ops.dismiss(farm,key(role));
  return ok("Position reopened.");
 }
 function payroll(farm){
  if(!farm.restaurant.built)return false;
  let changed=false;
  for(const role of crewSlots){
   const staff=farm.restaurant.staff[role];
   if(!staff.hired&&!farm.operations.workforce.extra[key(role)])continue;
   const paid=ops.pay(farm,key(role),staff,catalog.ROLES[role].dailyWage,farm.dayClock);
   if(paid){stockroom.finance(farm,"wages",paid);changed=true;}
  }
  return changed;
 }

 function availableMenu(farm,size){
  return menuFor(farm).filter(recipe=>{
   const {missing,cost}=ingredients(farm,recipe,size);
   return !missing.length&&(!cost||rules.affordability(farm,cost).ok);
  });
 }
 function alternative(farm,id){
  const party=farm.restaurant.parties.find(entry=>entry.id===id&&entry.phase==="seated");
  if(!party)return fail("This order has already been placed.");
  const next=availableMenu(farm,party.size).find(recipe=>recipe!==party.recipe);
  if(!next)return fail("No alternative meal has every ingredient. Open the stockroom.");
  party.recipe=next;
  return ok("Guests accepted "+catalog.MENU[next].name+".");
 }
 function spawnGuests(farm,map,transit=false){
  const state=farm.restaurant;
  const wait=map.layout.waiting.findIndex((_,i)=>!state.parties.some(p=>["arriving","waiting","welcomed","walking"].includes(p.phase)&&p.wait===i));
  if(wait<0)return false;
  const id=state.nextId;
  let size=transit?1:state.upgrades.booth&&id%5===0?3:id%3===0?1:2;
  const open=map.tables.filter(table=>!state.parties.some(p=>p.table===table.id)&&!Object.values(state.claims).some(claim=>claim.table===table.id));
  const clean=state.plates.filter(plate=>plate.state==="clean").length;
  if(!open.some(table=>table.seats.length>=size)||clean<size)size=1;
  let offers=open.length&&clean?availableMenu(farm,size).filter(recipe=>stationsFor(map,catalog.MENU[recipe].station).length||catalog.MENU[recipe].station==="beverage"):[];
  if(!offers.length&&size>1&&open.length&&clean){size=1;offers=availableMenu(farm,1).filter(recipe=>stationsFor(map,catalog.MENU[recipe].station).length||catalog.MENU[recipe].station==="beverage");}
  const reviews=(state.served+6)/(state.served+state.missed+12);
  const appeal=Math.min(1.3,.8+Math.min(.19,offers.length*.04)+reviews*.28);
  if(!offers.length||rules.transit&&!rules.transit.customerAccess(farm,"restaurant",6500,appeal)){state.nextPartyAt=state.clock+2500;return false;}
  state.nextPartyAt=state.clock+(farm.neighborhood.open?3200:6500);
  state.nextId++;
  state.parties.push({id,size,recipe:offers[(id-1)%offers.length],phase:"arriving",table:null,wait,until:0,patience:state.clock+45000,
   guests:Array.from({length:size},()=>({pos:[...map.layout.entrance],facing:0}))});
  return true;
 }
 function spawnActor(map,id){
  const points={player:map.layout.playerSpawn,chef:map.fixtures["prep-1"].interact,lineChef:[11,3],secondServer:[10,10],
   dishwasher:map.fixtures["sink-1"].interact,host:[3,9],manager:[12,9]};
  return {pos:[...(points[id]||map.layout.entrance)],facing:0};
 }
 function seats(state,map){
  return state.parties.flatMap(party=>["walking","departing"].includes(party.phase)?
   party.guests.map(guest=>guest.pos):party.table&&["seated","ordered","prepared","cooked","ready","eating","payment"].includes(party.phase)?
   map.fixtures[party.table].seats.slice(0,party.size):[]);
 }
 function navigate(map,state,actor,target){
  if(same(actor.pos,target))return true;
  const caches=states.get(state),cached=caches.paths.get(actor);
  const occupied=seats(state,map);
  const next=cached&&same(cached.target,target)&&cached.path.length&&map.walkable(cached.path[0])&&!occupied.some(seat=>same(seat,cached.path[0]))?
   cached.path:map.path(actor.pos,target,occupied);
  if(!next?.length)return null;
  const step=next.shift(),[x,y]=actor.pos;
  actor.facing=step[1]<y?0:step[0]>x?1:step[1]>y?2:3;
  actor.pos=step;
  caches.paths.set(actor,{target,path:next});
  return same(step,target);
 }
 const beforeMeal=party=>["arriving","waiting","welcomed","walking","seated","ordered"].includes(party.phase);
 function expireWaiting(farm,elapsed=0){
  const state=farm.restaurant;
  if(!state.built||!state.parties.length)return false;
  state.clock+=Math.max(0,Math.floor(elapsed));
  let changed=false;
  for(const party of state.parties)if(beforeMeal(party)&&state.clock>=party.patience){
   dismissParty(farm,party.id,true);changed=true;
  }
  if(elapsed){
   const keep=state.parties.filter(party=>!(party.phase==="departing"&&party.walkout&&party.leaveClean));
   if(keep.length!==state.parties.length){state.parties=keep;changed=true;}
  }
  return changed;
 }
 function tickGuests(farm,map,open){
  const state=farm.restaurant;
  let changed=expireWaiting(farm);
  if(open&&state.parties.filter(p=>!p.table).length<2){
   const admission=state.clock+1500>=state.nextPartyAt&&rules.transit?.hasAdmission(farm,"restaurant");
   if(state.clock>=state.nextPartyAt||admission&&state.clock+1500>=state.nextPartyAt)changed=spawnGuests(farm,map,admission)||changed;
  }
  for(const party of [...state.parties]){
   const fixture=map.fixtures[party.table];
   if(party.phase==="eating"&&state.clock>=party.until){party.phase="payment";changed=true;}
   if(!["arriving","walking","departing"].includes(party.phase))continue;
   let arrived=true,progress=false;
   party.guests.forEach((guest,i)=>{
    const wait=map.layout.waiting[party.wait],target=party.phase==="departing"?map.layout.entrance:party.phase==="walking"?fixture?.seats[i]:
     [wait[0]+Math.floor(i/2),Math.min(map.layout.height-1,wait[1]+i%2)];
    const before=guest.pos;
    if(!target||!navigate(map,state,guest,target))arrived=false;
    if(!same(before,guest.pos))progress=true;
   });
   party.stall=progress?0:(party.stall||0)+interval;
   if(!arrived&&party.stall<3500)continue;
   if(!arrived&&party.phase!=="departing"){
    // If reservations or a new fixture obstruct a party's path, free the seat and let them leave.
    dismissParty(farm,party.id,true);party.stall=0;changed=true;continue;
   }
   changed=true;
   if(party.phase==="walking")party.guests.forEach((guest,index)=>{guest.facing=index===0?1:3;});
   if(party.walkout&&(!party.table||party.leaveClean))state.parties.splice(state.parties.indexOf(party),1);
   else party.phase=party.phase==="arriving"?"waiting":party.phase==="walking"?"seated":party.walkout?"washed":"dirty";
  }
  return changed;
 }
 function destination(map,party,action,table,carrying=false,preferred="",reserved=[]){
  if(action==="seat"||action==="welcome")return {point:map.layout.waiting[party.wait]};
  if(action==="prepare"||action==="cook"||action==="plate"||action==="serve"&&!carrying||action==="wash"){
   const kind=action==="prepare"?"prep":action==="cook"?catalog.MENU[party.recipe].station:action==="wash"?"wash":"pass";
   let stations=stationsFor(map,kind);
   if(!stations.length&&kind==="beverage")stations=stationsFor(map,"prep");
   const fixture=stations.find(item=>item.id===preferred)||stations.find(item=>!reserved.includes(item.id)&&item.id!==party.failedStation)||
    stations.find(item=>!reserved.includes(item.id))||stations[0];
   if(!fixture)return {point:null};
   const point=action==="plate"?fixture.kitchenInteract:
    action==="wash"&&!carrying?map.fixtures[table||party.table]?.interact:fixture.interact;
   return {station:fixture.id,point};
  }
  return {point:map.fixtures[table||party.table]?.interact};
 }
 function taskOptions(farm,map){
  const state=farm.restaurant;
  const claimed=Object.values(state.claims),result=[];
  for(const party of state.parties){
   const action=Object.keys(actions).find(name=>actions[name].phase===party.phase);
   if(!action)continue;
   const fixture=action==="seat"?map.tables.find(table=>table.seats.length>=party.size&&!state.parties.some(p=>p.table===table.id)&&
    !claimed.some(claim=>claim.table===table.id)):null;
   const table=fixture?.id||party.table;
   const own=claimed.find(claim=>claim.party===party.id);
   const leases=claimed.filter(claim=>!(claim.action==="serve"&&claim.carrying)&&claim.party!==party.id).map(claim=>{
    const other=state.parties.find(entry=>entry.id===claim.party);
    return other&&destination(map,other,claim.action,claim.table,false,claim.station).station;
   });
   const target=destination(map,party,action,table,own?.carrying,own?.station,leases);
   const station=target.station;
   let blocker="",supplierCost=0;
   if(own)blocker="In progress";
   else if(action==="seat"&&!table)blocker="Waiting for a clean table";
   else if(party.retryAt>state.clock)blocker="Aisle blocked · retrying";
   else if(!target.point)blocker="Workstation unavailable";
   else if(station&&leases.includes(station))blocker="Station in use";
   else if(action==="cook"&&state.plates.filter(plate=>plate.state==="clean").length<party.size)blocker="Not enough clean plates";
   else if(action==="prepare"){
    supplierCost=supplierTotal(party.order||[]);
    if(supplierCost&&!rules.affordability(farm,supplierCost).ok)blocker="Supplier quote: "+supplierCost+" gold · insufficient funds";
   }
   else if(action==="takeOrder"){
    const {missing,cost}=ingredients(farm,party.recipe,party.size);
    supplierCost=cost;
    blocker=missing.map(item=>"Need "+item.count+" "+(catalog.SUPPLIERS[item.id]?.name||rules.CROPS[item.id]?.name||production.product(item.id)?.name||item.id)).join(" · ");
    if(!blocker&&cost&&!rules.affordability(farm,cost).ok)blocker="Supplier quote: "+cost+" gold · insufficient funds";
   }
   result.push({id:party.id+":"+action,party:party.id,table,action,alternative:action==="takeOrder"&&Boolean(blocker)&&!own&&availableMenu(farm,party.size).some(recipe=>recipe!==party.recipe),label:actions[action].label,point:target.point,station,blocker,supplierCost,amount:action==="collectPayment"?bill(party,production.GRADES):0});
  }
  return result;
 }
 function assign(state,id,task){
  state.claims[id]={party:task.party,action:task.action,table:task.table,station:task.station,state:"claimed",remaining:0,deadline:state.clock+18000};
 }
 // A close-up workstation is already in front of the player. Keep the
 // logical actor at its interaction cell without animating hidden walking.
 function openManualStation(state,map,task){
  if(!task.point||!map.walkable(task.point))return;
  const claim=state.claims.player;
  state.actors.player.pos=[...task.point];
  claim.state="working";claim.startedAt=state.clock;claim.deadline=state.clock+25000;
 }
 function interact(farm,map,taskId,handsOn=false){
  prepare(farm,map);
  const task=taskOptions(farm,map).find(option=>option.id===taskId);
  if(!task||task.blocker)return fail(task?.blocker||"That task is no longer available.");
  const state=farm.restaurant;
  if(state.claims.player)return fail("Finish the current task or tap the floor to stop.");
  states.get(state).walk=null;
  assign(state,"player",task);
  if(handsOn&&methods(state.parties.find(p=>p.id===task.party)?.recipe,task.action).length){state.claims.player.manual=true;state.claims.player.step=0;if(state.parties.find(p=>p.id===task.party)?.recipe==="butteredCorn")openManualStation(state,map,task);}
  return ok(task.label);
 }
 function move(farm,map,point){
  prepare(farm,map);
  const state=farm.restaurant,at=state.actors.player?.pos||map.layout.playerSpawn;
  if(!map.walkable(point)||seats(state,map).some(seat=>same(seat,point))||!map.path(at,point,seats(state,map)))return false;
  release(state,"player");
  states.get(state).walk=point;
  return true;
 }
 function dismissParty(farm,id,leaveClean=false){
  const state=farm.restaurant,party=state.parties.find(entry=>entry.id===id);
  if(!party||!beforeMeal(party))return fail("This party already has meals in service.");
  for(const [actor,claim] of Object.entries(state.claims))if(claim.party===id)release(state,actor);
  for(const {from,id:product,lot,ages} of party.order||[]){
   if(from==="supplier")continue;
   if(from==="restaurant"){stockroom.put(state,product,lot);continue;}
   // A baked return belongs on the original shelf. No other stockroom can hold baked recipe IDs.
   const room=from==="baked"?Infinity:production.inventory(farm,product,from).room;
   const returned=production.allocate(lot,room);
   const rest={...lot};
   for(const [grade,count] of Object.entries(returned))rest[grade]-=count;
   for(const [location,grades] of [[from,returned],["holding",rest]]){
    const count=production.sum(grades);
    if(!count)continue;
    production.add(farm,location,product,grades);
    const stock=production.stock(farm,location);
    stock[product]=(stock[product]||0)+count;
    if(location==="baked"){
     const cohort=farm.bakery.trade.shelf[product]??=[];
     for(const [grade,qty] of Object.entries(grades))if(qty)
      cohort.push({count:qty,grade,at:Math.min(farm.bakery.trade.clock,ages?.[grade]||0)});
    }
   }
  }
  delete party.order;
  party.walkout=true;party.phase="departing";party.leaveClean=leaveClean;
  state.missed+=party.size;
  rules.notifications?.record(farm,"production","Restaurant","walkouts","Parties left",1,{tab:"customers"});
  return ok("Party dismissed. Unused ingredients returned.");
 }
 function complete(farm,state,party,claim){
  const {action}=claim;
  const plates=state.plates.filter(plate=>plate.party===party.id);
  switch(action){
  case "seat":
   party.table=claim.table;party.phase="walking";return true;
  case "takeOrder":{
   const {lots,missing,cost}=ingredients(farm,party.recipe,party.size);
   if(missing.length||cost&&!rules.affordability(farm,cost).ok)return false;
   // Physically reserve graded lots so automatic work cannot use them.
   const reserved=lots.map(({from,id,lot,picks})=>({from,id,lot,
    ...(picks?{ages:Object.fromEntries(Object.keys(lot).map(grade=>[grade,Math.min(...picks.filter(pick=>pick.lot.grade===grade).map(pick=>pick.lot.at))]))}:{})}));
   takeIngredients(farm,lots);party.order=reserved;
   party.phase="ordered";return true;
  }
  case "prepare":{
   const cost=supplierTotal(party.order||[]);
   if(cost&&!rules.affordability(farm,cost).ok)return false;
   if(cost){rules.recordCoins(farm,-cost,"expenses",{label:"Restaurant supplier · "+catalog.MENU[party.recipe].name});stockroom.finance(farm,"suppliers",cost);}
   break;
  }
  case "cook":{
   const clean=state.plates.filter(plate=>plate.state==="clean").slice(0,party.size);
   if(clean.length!==party.size||!party.order)return false;
   party.grade=production.GRADES[Math.min(...party.order.flatMap(entry=>Object.keys(entry.lot).map(grade=>production.GRADES.indexOf(grade))))]||"standard";
   stockroom.finance(farm,"ingredients",party.order.reduce((sum,entry)=>sum+(entry.from==="supplier"||catalog.SUPPLIERS[entry.id]?0:production.unit(entry.id)*production.sum(entry.lot)),0));
   delete party.order;
   for(const plate of clean)Object.assign(plate,{party:party.id,state:"held"});
   break;
  }
  case "plate":
   for(const plate of plates)plate.state="plated";
   break;
  case "serve":
   for(const plate of plates)plate.state="served";
   party.phase="eating";party.until=state.clock+3500;return true;
  case "collectPayment":
   const revenue=bill(party,production.GRADES);
   rules.recordCoins(farm,revenue,"revenue",{label:"Restaurant · "+catalog.MENU[party.recipe].name});
   rules.economy?.produce(farm,"restaurant",party.size||1);
   stockroom.finance(farm,"revenue",revenue);
   rules.notifications?.record(farm,"production","Restaurant","served","Diners served",party.size,{tab:"customers"});
   state.served+=party.size;
   party.phase="departing";
   for(const plate of plates)plate.state="dirty";
   return true;
  case "wash":
   for(const plate of plates)Object.assign(plate,{state:"clean",party:0});
   break;
  case "resetTable":
   state.parties.splice(state.parties.indexOf(party),1);return true;
  }
  party.phase=transitions[action];
  return true;
 }
 function advanceClaim(farm,map,id){
  const state=farm.restaurant,claim=state.claims[id],actor=state.actors[id];
  if(!claim)return false;
  const party=state.parties.find(entry=>entry.id===claim.party);
  if(!party||party.phase!==actions[claim.action].phase){release(state,id);return true;}
  claim.deadline??=state.clock+18000;
  if(state.clock>=claim.deadline&&!(id==="player"&&claim.manual&&claim.state==="working")){
   party.retryAt=state.clock+1500;party.failedStation=claim.station;
   release(state,id);return true;
  }
  if(claim.state==="claimed")claim.state="moving";
  if(claim.state==="moving"){
   const target=destination(map,party,claim.action,claim.table,claim.carrying,claim.station);
   const arrived=target.point?navigate(map,state,actor,target.point):null;
   if(arrived===null){
    claim.stall=(claim.stall||0)+interval;
    if(claim.stall<1600)return false;
    party.retryAt=state.clock+1500;party.failedStation=claim.station;
    release(state,id);return true;
   }
   claim.stall=0;
   if(!arrived)return false;
   if(claim.action==="wash"&&!claim.carrying){
    claim.carrying=true;
    return true;
   }
   claim.state="working";claim.startedAt=state.clock;claim.deadline=state.clock+(claim.manual?25000:18000);
   const duration=(claim.action==="wash"&&state.upgrades.wash?500:actions[claim.action].ms)||Math.round(catalog.MENU[party.recipe].durationMs*(state.upgrades.kitchen?.8:1));
   claim.remaining=id==="player"?duration:Math.max(interval,Math.round(duration*rules.business.metrics(farm,key(id)).speed));
   if(claim.action==="wash")for(const plate of state.plates)if(plate.party===party.id)plate.state="washing";
   return true;
  }
  if(claim.manual)return false;
  claim.remaining-=interval;
  if(claim.remaining>0)return false;
  if(claim.action==="serve"&&!claim.carrying){
   claim.carrying=true;claim.state="moving";return true;
  }
  const done=complete(farm,state,party,claim);
  if(done&&id!=="player")ops.noteAction(farm,key(id),actions[claim.action].label);
  release(state,id);
  return true;
 }
 function prepare(farm,map){
  const state=farm.restaurant;
  if(!states.has(state)){
   states.set(state,{time:0,paths:new WeakMap(),walk:null});
   const stations=new Set(),tables=new Set();
   for(const [actor,claim] of Object.entries(state.claims)){
    const party=state.parties.find(entry=>entry.id===claim.party);
    if(!party||claim.action==="seat"&&!map.fixtures[claim.table]){release(state,actor);continue;}
    const {station}=destination(map,party,claim.action,claim.table,claim.carrying,claim.station);
    if(station&&stations.has(station)||claim.action==="seat"&&(!claim.table||tables.has(claim.table)||state.parties.some(entry=>entry.table===claim.table))){
     release(state,actor);continue;
    }
    if(station)stations.add(station);
    if(claim.action==="seat")tables.add(claim.table);
   }
  }
  for(const id of ["player",...crewSlots]){
   if(id!=="player"&&!state.staff[id].hired&&!ops.extraStaff(farm,key(id)))continue;
   const actor=state.actors[id];
   if(map.walkable(actor?.pos))continue;
   // Older saves could stop on the new partition. Retain the actor and its task.
   const [x,y]=actor?.pos||[];
   const near=[[x,y+1],[x,y-1],[x-1,y],[x+1,y]].find(map.walkable);
   if(near)actor.pos=near;
   else state.actors[id]=spawnActor(map,id);
  }
  for(const party of state.parties)for(let i=0;i<party.size;i++){
   const seat=map.fixtures[party.table]?.seats[i];
   if(!map.walkable(party.guests[i]?.pos))party.guests[i]={pos:[...(seat||map.layout.entrance)],facing:0};
  }
 }
 function tick(farm,map,ms,background=false){
  const active=farm.restaurant.claims.player;
  if(background&&active&&!active.manual&&crewSlots.some(role=>works(role,active.action)&&staffStatus(farm,role)==="working"))
   release(farm.restaurant,"player");
  const state=farm.restaurant;
  if(!states.has(state))prepare(farm,map);
  const cache=states.get(state);
  cache.time+=Math.min(250,Math.max(0,ms));
  let changed=false;
  while(cache.time>=interval){
   prepare(farm,map);
   cache.time-=interval;state.clock+=interval;
   const available=crewSlots.filter(role=>roleAvailable(farm,role)&&staffStatus(farm,role)==="working");
   const admitting=ops.opening(farm,"restaurant").open&&(!background||
    ["server","chef","dishwasher"].every(role=>available.includes(role)));
   changed=tickGuests(farm,map,admitting)||changed;
   if(available.includes("server")||available.includes("manager")){
    for(const party of state.parties)if(party.phase==="seated"&&!Object.values(state.claims).some(claim=>claim.party===party.id)){
     const {missing,cost}=ingredients(farm,party.recipe,party.size);
     if((missing.length||cost&&!rules.affordability(farm,cost).ok)&&alternative(farm,party.id).ok)changed=true;
    }
   }
   let tasks;
   for(const role of crewSlots){
    if(!available.includes(role)){
     if(state.claims[role]){release(state,role);changed=true;}
     continue;
    }
    if(!state.claims[role]&&state.parties.length){
     tasks??=taskOptions(farm,map);
     const task=tasks.find(option=>!option.blocker&&works(role,option.action));
     if(task){assign(state,role,task);changed=true;tasks=null;}
    }
   }
   for(const id of background?crewSlots:["player",...crewSlots])changed=advanceClaim(farm,map,id)||changed;
   if(!background&&!state.claims.player&&cache.walk&&navigate(map,state,state.actors.player,cache.walk))cache.walk=null;
  }
  return changed;
 }
 function manualTask(farm){
  const state=farm.restaurant,claim=state.claims.player;
  if(!claim?.manual||claim.state!=="working")return null;
  const party=state.parties.find(entry=>entry.id===claim.party);
  if(!party)return null;
  const steps=methods(party.recipe,claim.action);
  const cycles=Math.max(0,state.clock-(claim.startedAt||state.clock))%2600;
  return {action:claim.action,recipe:party.recipe,step:claim.step,total:steps.length,
   gesture:steps[claim.step],heat:cycles/2600,inputs:party.order?.map(entry=>entry.id)||[]};
 }
 function gesture(farm,input,map){
  const task=manualTask(farm);
  if(!task)return fail("Choose a kitchen task first.");
  if(input!==task.gesture)return fail("Use the highlighted utensil.");
  if(input==="finish"&&(task.heat<.37||task.heat>.74))return fail(task.heat<.37?"Let it cook into the green zone.":"Lower the heat and try the next interval.");
  const state=farm.restaurant,claim=state.claims.player;
  claim.deadline=state.clock+25000;
  if(++claim.step<task.total){
   if(task.gesture==="stir")claim.startedAt=state.clock;
   return ok("Step complete.");
  }
  const party=state.parties.find(entry=>entry.id===claim.party),done=complete(farm,state,party,claim);
  release(state,"player");
  if(!done)return fail("Stock or equipment changed. Review the task and retry.");
  // Continue the same sweetcorn order synchronously before staff can claim it.
  // The normal task allocator still enforces station leases and clean plates.
  if(task.recipe==="butteredCorn"&&map&&task.action!=="plate"){
   const next=taskOptions(farm,map).find(option=>option.party===party.id);
   if(next&&!next.blocker){
    assign(state,"player",next);
    const follow=state.claims.player;
    follow.manual=true;follow.step=0;openManualStation(state,map,next);
    return ok("Continue the same order at the next station.");
   }
   return ok(next?.blocker||"Next station unavailable. Select the order when it is free.");
  }
  return ok(task.action==="plate"?"Meal ready at the serving pass.":"Ready for the next station.");
 }
 function cancelPlayer(farm){release(farm.restaurant,"player");}
 function supplyTick(farm,manager){
  const delivered=stockroom.deliver(farm);
  if(!manager)return delivered;
  const state=farm.restaurant,cache=states.get(state);
  if(!cache||cache.nextSupply>farm.dayClock)return delivered;
  cache.nextSupply=farm.dayClock+3500;
  const shortage=state.parties.filter(party=>party.phase==="seated").flatMap(party=>ingredients(farm,party.recipe,party.size).missing.map(item=>item.id));
  const supplierTargets=state.expandedMenu&&state.suppliers?Object.keys(catalog.SUPPLIERS).filter(id=>!Object.hasOwn(state.targets,id)):[];
  return stockroom.plan(farm,[...shortage,...supplierTargets])||delivered;
 }
 return {normalize,activeMap,upgrade,seasonalTheme,menuFor,availableMenu,alternative,build,hire,dismiss,payroll,staffStatus,ingredients,
  taskOptions,interact,move,prepare,dismissParty,tick,manualTask,gesture,cancelPlayer,stockroom,supplyTick,expireWaiting,roleAvailable,
  reportWage:(farm,value)=>stockroom.finance(farm,"wages",value)};
}
const works=(role,action)=>catalog.ROLES[role]?.tasks.includes(action)||
 (role==="host"||role==="manager")&&action==="welcome";
function methods(recipe,action){
 if(recipe==="butteredCorn"){
  return action==="prepare"?["husk","slice"]:action==="cook"?["butter","stir","finish"]:action==="plate"?["plate","serveReady"]:[];
 }
 if(action==="prepare"){
  if(catalog.MENU[recipe]?.inputs.every(input=>input.source==="bakery"))return ["plate"];
  if(catalog.MENU[recipe]?.course==="drink"&&catalog.MENU[recipe]?.station==="beverage")return ["add"];
  if(["kiwiCheesecake","chocolateBrownie","caramelCustard","creamPasta"].includes(recipe))return ["mix","mix","mix"];
  if(recipe==="scrambledEggs")return ["add","mix","mix"];
  if(["orangeJuice","berryJuice"].includes(recipe))return ["add","mix"];
  return ["chop","chop","mix"];
 }
 if(action==="cook"&&catalog.MENU[recipe]?.station==="beverage")return ["pour"];
 if(action==="cook"&&catalog.MENU[recipe]?.station==="pass")return ["plate"];
 if(action==="cook"&&["berryBowl","orchardBowl"].includes(recipe))return ["mix"];
 if(action==="cook"&&recipe==="kiwiCheesecake")return ["chill"];
 return action==="cook"?["stir","finish"]:action==="plate"?["plate","garnish"]:[];
}
const api={catalog,initial,roles,crewSlots,key,menu,expanded,upgrades,actions,geometry,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchRestaurant=api;
})(typeof window!=="undefined"?window:globalThis);
