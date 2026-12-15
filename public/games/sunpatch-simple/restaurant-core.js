/* Opening-day restaurant simulation. No rendering, browser clock, or save I/O. */
(function(root){
"use strict";
const catalog=root.SunpatchRestaurantCatalog||require("./restaurant-catalog.js");
const roles=["server","chef","dishwasher","host","manager"];
const key=role=>"restaurant:"+role;
const menu=catalog.STARTER.menu;
const sources={crop:["market","reserve","logistics-warehouse"],ingredient:["pantry","market","reserve","logistics-warehouse"],
 juice:["juice-finished","market","reserve","logistics-warehouse"],bakery:["baked"],supplier:["supplier"]};
const upgrades={
 seating:{name:"Third dining table",price:6500,description:"Two extra seats in the dining room."},
 kitchen:{name:"Kitchen expansion",price:12500,description:"Add a restaurant oven, shorten cooking by 20%, and unlock the expanded menu."}
};
const expanded=["creamPasta","kiwiCheesecake","chocolateBrownie","caramelCustard","orangeJuice","berryJuice","roastCarrots","mushroomRisotto"];
const extraFixtures={
 seating:{id:"table-3",catalogId:"table2",x:7,y:7,w:2,h:2,interact:[7,6],seats:[[6,7],[9,7]]},
 kitchen:{id:"oven-1",catalogId:"oven",x:1,y:4,w:2,h:1,interact:[2,5]}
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
const initial=()=>({built:false,clock:0,nextPartyAt:0,nextId:1,parties:[],claims:{},actors:{},
 plates:Array.from({length:plateCount},()=>({state:"clean",party:0})),
 staff:Object.fromEntries(roles.map(role=>[role,worker()])),served:0,upgrades:{},suppliers:false,expandedMenu:false,theme:"auto"});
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
 for(const {x,y,w,h} of instances)
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)footprint.add(cell([col,row]));
 const walkable=p=>inside(p)&&!footprint.has(cell(p));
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
 return {layout,fixtures,tables,path,walkable};
}

function create(rules){
 const {operations:ops,production}=rules;
 const states=new WeakMap(),maps=new WeakMap();
 function activeMap(farm,layout){
  const flags=Object.keys(extraFixtures).filter(id=>farm.restaurant.upgrades[id]).join("|");
  let entries=maps.get(layout);
  if(!entries){entries=new Map();maps.set(layout,entries);}
  if(!entries.has(flags))entries.set(flags,geometry({...layout,instances:[...layout.instances,...flags.split("|").filter(Boolean).map(id=>extraFixtures[id])]}));
  return entries.get(flags);
 }
 function upgrade(farm,id){
  const spec=upgrades[id],state=farm.restaurant;
  if(!spec||!state.built||state.upgrades[id])return fail("This expansion is unavailable.");
  const quote=rules.affordability(farm,spec.price);
  if(!quote.ok)return fail(quote.shortfall.toLocaleString()+" gold short.");
  rules.recordCoins(farm,-spec.price,"expenses",{label:"Restaurant · "+spec.name});
  state.upgrades[id]=true;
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
 const stationFor=(map,code)=>map.layout.instances.find(item=>catalog.EQUIPMENT[item.catalogId].station===code);
 const available=(farm,from,id)=>from==="market"?production.availableMarket(farm,id):production.grades(farm,from,id);
 function ingredients(farm,recipe,count){
  const lots=[],missing=[];
  let cost=0;
  for(const item of catalog.MENU[recipe].inputs){
   let needed=item.quantity*count;
   if(item.source==="supplier"){
    if(!farm.restaurant.suppliers){missing.push({id:item.id,count:needed});continue;}
    cost+=catalog.SUPPLIERS[item.id].price*needed;
    lots.push({from:"supplier",id:item.id,lot:{standard:needed}});
    continue;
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
  return {lots,missing,cost};
 }
 const supplierTotal=lots=>lots.reduce((sum,entry)=>sum+(entry.from==="supplier"?production.sum(entry.lot)*catalog.SUPPLIERS[entry.id].price:0),0);
 function takeIngredients(farm,lots){
  for(const {from,id,lot,picks} of lots){
   if(from==="supplier")continue;
   if(from==="baked"){root.SunpatchBakery.trade.remove(farm,id,picks);continue;}
   const stock=production.stock(farm,from);
   production.removeGrades(farm,from,id,lot);
   stock[id]-=production.sum(lot);
   if(!stock[id])delete stock[id];
  }
 }
 function restoreOrder(party){
  if(!Array.isArray(party.order))return null;
  const requirements=catalog.MENU[party.recipe].inputs,totals={};
  const entries=[];
  for(const entry of party.order.slice(0,9)){
   const input=requirements.find(item=>item.id===entry?.id);
   if(!input||!sources[input.source].includes(entry.from))return null;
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
  for(const id of Object.keys(upgrades))if(raw.upgrades?.[id]===true)state.upgrades[id]=true;
  state.suppliers=raw.suppliers===true;
  state.expandedMenu=raw.expandedMenu===true;
  if([...catalog.SEASONS,"festival","auto"].includes(raw.theme))state.theme=raw.theme;
  for(const prop of ["clock","nextPartyAt","nextId","served"])state[prop]=whole(raw[prop],state[prop]);
  const partyPhases=["arriving","walking","eating","departing",...Object.values(actions).map(action=>action.phase)];
  for(const party of (Array.isArray(raw.parties)?raw.parties:[]).slice(0,5)){
   if(!party||!whole(party.id)||![...menu,...expanded].includes(party.recipe)||!partyPhases.includes(party.phase)||
    ![1,2].includes(party.size)||state.parties.some(other=>other.id===party.id||party.table&&other.table===party.table))continue;
   if(party.table&&!["table-1","table-2",...(state.upgrades.seating?["table-3"]:[])].includes(party.table))continue;
   const tableFree=["arriving","waiting","welcomed"].includes(party.phase);
   if(!tableFree&&!party.table&&!(party.phase==="departing"&&party.walkout===true))continue;
   const guests=Array.isArray(party.guests)&&party.guests.length===party.size?party.guests:[];
   const order=["ordered","prepared"].includes(party.phase)?restoreOrder(party):null;
   state.parties.push({id:party.id,recipe:party.recipe,size:party.size,phase:["ordered","prepared"].includes(party.phase)&&!order?"seated":party.phase,table:tableFree?null:party.table,
    wait:Math.min(2,whole(party.wait)),until:whole(party.until),guests,
    ...(order?{order}:{}),...(production.GRADES.includes(party.grade)?{grade:party.grade}:{}),...(party.walkout===true&&party.phase==="departing"?{walkout:true}:{})});
  }
  state.nextId=Math.max(1,state.nextId,...state.parties.map(party=>party.id+1));
  for(const role of roles)if(raw.staff?.[role]?.hired===true)state.staff[role]={hired:true,paidUntil:whole(raw.staff[role].paidUntil)};
  const ids=new Set(state.parties.map(party=>party.id));
  for(let i=0;i<plateCount;i++){
   const plate=raw.plates?.[i];
   if(plate&&ids.has(plate.party)&&["held","plated","served","dirty","washing"].includes(plate.state))
    state.plates[i]={state:plate.state,party:plate.party};
  }
  for(const id of ["player",...roles]){
   const actor=raw.actors?.[id];
   if(actor&&Array.isArray(actor.pos))state.actors[id]={pos:actor.pos.slice(0,2),facing:whole(actor.facing)%4};
   const claim=raw.claims?.[id],party=claim&&state.parties.find(entry=>entry.id===claim.party);
   const phases=["claimed","moving","working"];
   if(party&&claim.action==="cook"&&party.phase==="ordered"&&claim.state==="working"&&party.order)party.phase="prepared";
   if(party&&actions[claim.action]?.phase===party.phase&&phases.includes(claim.state)&&
    (id==="player"||works(id,claim.action))&&
    !Object.values(state.claims).some(other=>other.party===claim.party)){
    state.claims[id]={party:party.id,action:claim.action,state:claim.state,remaining:whole(claim.remaining),
     ...(typeof claim.table==="string"&&/^table-[123]$/.test(claim.table)?{table:claim.table}:{}),
     ...(claim.carrying===true&&claim.action==="serve"?{carrying:true}:{})};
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
  rules.recordCoins(farm,-cost,"expenses",{label:"Build Sunpatch Restaurant"});
  farm.restaurant.built=true;
  return ok("Sunpatch Restaurant is open.");
 }
 function staffStatus(farm,role){
  const staff=farm.restaurant.staff[role];
  return staff.hired||ops.extraStaff(farm,key(role))?ops.shift(farm,key(role),staff):"available";
 }
 function hire(farm,role){
  if(!roles.includes(role)||!farm.restaurant.built)return fail("Open the restaurant first.");
  if(farm.restaurant.staff[role].hired)return fail("This position is filled.");
  const {hirePrice,dailyWage,name}=catalog.ROLES[role];
  const housing=ops.employmentBlock(farm,key(role));
  if(housing)return fail(housing);
  if(farm.coins<hirePrice+dailyWage+rules.seedReserve(farm))return fail("Save enough for hiring and the first shift.");
  farm.restaurant.staff[role]={hired:true,paidUntil:rules.dayEnd(farm.dayClock)};
  ops.startEmployment(farm,key(role));
  rules.recordCoins(farm,-hirePrice,"expenses",{label:"Recruitment · Restaurant "+name});
  rules.recordCoins(farm,-dailyWage,"wages",{label:"Payroll · Restaurant "+name});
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
  for(const role of roles){
   const staff=farm.restaurant.staff[role];
   if((staff.hired||farm.operations.workforce.extra[key(role)])&&ops.pay(farm,key(role),staff,catalog.ROLES[role].dailyWage,farm.dayClock))changed=true;
  }
  return changed;
 }

 function spawnGuests(farm,map){
  const state=farm.restaurant,offer=menuFor(farm);
  const wait=map.layout.waiting.findIndex((_,i)=>!state.parties.some(p=>["arriving","waiting","welcomed","walking"].includes(p.phase)&&p.wait===i));
  if(wait<0)return;
  const id=state.nextId++,size=id%3===0?1:2;
  state.parties.push({id,size,recipe:offer[(id-1)%offer.length],phase:"arriving",table:null,wait,until:0,
   guests:Array.from({length:size},()=>({pos:[...map.layout.entrance],facing:0}))});
  state.nextPartyAt=state.clock+6500;
 }
 function spawnActor(map,id){
  const points={player:map.layout.playerSpawn,chef:map.fixtures["prep-1"].interact,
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
  if(!next?.length)return false;
  const step=next.shift(),[x,y]=actor.pos;
  actor.facing=step[1]<y?0:step[0]>x?1:step[1]>y?2:3;
  actor.pos=step;
  caches.paths.set(actor,{target,path:next});
  return same(step,target);
 }
 function tickGuests(farm,map,open){
  const state=farm.restaurant;
  let changed=false;
  if(open&&state.clock>=state.nextPartyAt&&state.parties.filter(p=>!p.table).length<2){spawnGuests(farm,map);changed=true;}
  for(const party of [...state.parties]){
   const fixture=map.fixtures[party.table];
   if(party.phase==="eating"&&state.clock>=party.until){party.phase="payment";changed=true;}
   if(!["arriving","walking","departing"].includes(party.phase))continue;
   let arrived=true;
   party.guests.forEach((guest,i)=>{
    const target=party.phase==="departing"?map.layout.entrance:party.phase==="walking"?fixture.seats[i]:
     [map.layout.waiting[party.wait][0],map.layout.waiting[party.wait][1]+i];
    if(!navigate(map,state,guest,target))arrived=false;
   });
   if(!arrived)continue;
   changed=true;
   if(party.phase==="walking")party.guests.forEach((guest,index)=>{guest.facing=index===0?1:3;});
   if(party.walkout&&!party.table)state.parties.splice(state.parties.indexOf(party),1);
   else party.phase=party.phase==="arriving"?"waiting":party.phase==="walking"?"seated":party.walkout?"washed":"dirty";
  }
  return changed;
 }
 function destination(map,party,action,table,carrying=false){
  if(action==="seat"||action==="welcome")return {point:map.layout.waiting[party.wait]};
  if(action==="prepare"||action==="cook"||action==="plate"||action==="serve"&&!carrying||action==="wash"){
   const kind=action==="prepare"?"prep":action==="cook"?catalog.MENU[party.recipe].station:action==="wash"?"wash":"pass";
   const fixture=stationFor(map,kind==="beverage"?"prep":kind);
   return {station:fixture.id,point:action==="plate"?fixture.kitchenInteract:fixture.interact};
  }
  return {point:map.fixtures[table||party.table].interact};
 }
 function taskOptions(farm,map){
  const state=farm.restaurant;
  const claimed=Object.values(state.claims),result=[];
  for(const party of state.parties){
   const action=Object.keys(actions).find(name=>actions[name].phase===party.phase);
   if(!action)continue;
   const fixture=action==="seat"?map.tables.find(table=>!state.parties.some(p=>p.table===table.id)&&
    !claimed.some(claim=>claim.table===table.id)):null;
   const table=fixture?.id||party.table;
   const own=claimed.find(claim=>claim.party===party.id);
   const target=destination(map,party,action,table,own?.carrying);
   const station=target.station;
   let blocker="",supplierCost=0;
   if(own)blocker="In progress";
   else if(action==="seat"&&!table)blocker="Waiting for a clean table";
   else if(station&&claimed.some(claim=>{
    const other=state.parties.find(p=>p.id===claim.party);
    return other&&destination(map,other,claim.action,claim.table,claim.carrying).station===station;
   }))blocker="Station in use";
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
   result.push({id:party.id+":"+action,party:party.id,table,action,label:actions[action].label,point:target.point,station,blocker,supplierCost,amount:action==="collectPayment"?bill(party,production.GRADES):0});
  }
  return result;
 }
 function assign(state,id,task){
  state.claims[id]={party:task.party,action:task.action,table:task.table,state:"claimed",remaining:0};
 }
 function interact(farm,map,taskId){
  prepare(farm,map);
  const task=taskOptions(farm,map).find(option=>option.id===taskId);
  if(!task||task.blocker)return fail(task?.blocker||"That task is no longer available.");
  const state=farm.restaurant;
  if(state.claims.player)return fail("Finish the current task or tap the floor to stop.");
  states.get(state).walk=null;
  assign(state,"player",task);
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
 function dismissParty(farm,id){
  const state=farm.restaurant,party=state.parties.find(entry=>entry.id===id);
  if(!party||!["waiting","welcomed","seated","ordered"].includes(party.phase))return fail("This party already has meals in service.");
  for(const [actor,claim] of Object.entries(state.claims))if(claim.party===id)release(state,actor);
  for(const {from,id:product,lot,ages} of party.order||[]){
   if(from==="supplier")continue;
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
  party.walkout=true;party.phase="departing";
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
   if(cost)rules.recordCoins(farm,-cost,"expenses",{label:"Restaurant supplier · "+catalog.MENU[party.recipe].name});
   break;
  }
  case "cook":{
   const clean=state.plates.filter(plate=>plate.state==="clean").slice(0,party.size);
   if(clean.length!==party.size||!party.order)return false;
   party.grade=production.GRADES[Math.min(...party.order.flatMap(entry=>Object.keys(entry.lot).map(grade=>production.GRADES.indexOf(grade))))]||"standard";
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
   rules.recordCoins(farm,bill(party,production.GRADES),"revenue",{label:"Restaurant · "+catalog.MENU[party.recipe].name});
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
  if(claim.state==="claimed")claim.state="moving";
  if(claim.state==="moving"){
   const target=destination(map,party,claim.action,claim.table,claim.carrying);
   if(!navigate(map,state,actor,target.point))return false;
   claim.state="working";
   const duration=actions[claim.action].ms||Math.round(catalog.MENU[party.recipe].durationMs*(state.upgrades.kitchen?.8:1));
   claim.remaining=id==="player"?duration:Math.max(interval,Math.round(duration*rules.business.metrics(farm,key(id)).speed));
   if(claim.action==="wash")for(const plate of state.plates)if(plate.party===party.id)plate.state="washing";
   return true;
  }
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
    const {station}=destination(map,party,claim.action,claim.table,claim.carrying);
    if(station&&stations.has(station)||claim.action==="seat"&&(!claim.table||tables.has(claim.table)||state.parties.some(entry=>entry.table===claim.table))){
     release(state,actor);continue;
    }
    if(station)stations.add(station);
    if(claim.action==="seat")tables.add(claim.table);
   }
  }
  for(const id of ["player",...roles]){
   if(id!=="player"&&!state.staff[id].hired&&!ops.extraStaff(farm,key(id)))continue;
   if(!map.walkable(state.actors[id]?.pos))state.actors[id]=spawnActor(map,id);
  }
  for(const party of state.parties)for(let i=0;i<party.size;i++){
   const seat=map.fixtures[party.table]?.seats[i];
   if(!map.walkable(party.guests[i]?.pos))party.guests[i]={pos:[...(seat||map.layout.entrance)],facing:0};
  }
 }
 function tick(farm,map,ms,background=false){
  const active=farm.restaurant.claims.player;
  if(background&&active&&roles.some(role=>works(role,active.action)&&staffStatus(farm,role)==="working"))
   release(farm.restaurant,"player");
  const state=farm.restaurant;
  if(!states.has(state))prepare(farm,map);
  const cache=states.get(state);
  cache.time+=Math.min(250,Math.max(0,ms));
  let changed=false;
  while(cache.time>=interval){
   prepare(farm,map);
   cache.time-=interval;state.clock+=interval;
   const available=roles.filter(role=>staffStatus(farm,role)==="working");
   const admitting=ops.opening(farm,"restaurant").open&&(!background||
    ["server","chef","dishwasher"].every(role=>available.includes(role)));
   changed=tickGuests(farm,map,admitting)||changed;
   let tasks;
   for(const role of roles){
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
   for(const id of background?roles:["player",...roles])changed=advanceClaim(farm,map,id)||changed;
   if(!background&&!state.claims.player&&cache.walk&&navigate(map,state,state.actors.player,cache.walk))cache.walk=null;
  }
  return changed;
 }
 return {normalize,activeMap,upgrade,seasonalTheme,menuFor,build,hire,dismiss,payroll,staffStatus,ingredients,taskOptions,interact,move,prepare,dismissParty,tick};
}
const works=(role,action)=>catalog.ROLES[role]?.tasks.includes(action)||
 (role==="host"||role==="manager")&&action==="welcome";
const api={catalog,initial,roles,key,menu,expanded,upgrades,actions,geometry,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchRestaurant=api;
})(typeof window!=="undefined"?window:globalThis);
