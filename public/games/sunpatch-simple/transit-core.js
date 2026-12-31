/* Willow Lane Transit. Trips, fares and passenger identities are independent of depot art. */
(function(root){
"use strict";
const ROUTES={
 work:{label:"Workplaces",symbol:"◆",color:"#416d92"},
 town:{label:"Willow Lane",symbol:"✚",color:"#537744"},
 shops:{label:"Farm shops",symbol:"●",color:"#9b5a36"},
 regional:{label:"Regional",symbol:"★",color:"#765789"}
};
const VEHICLES={
 mini:{label:"Minibus",seats:4,length:2,width:1,price:2500,fuel:13,wear:2,turn:3},
 shuttle:{label:"Shuttle",seats:6,length:3,width:1,price:4100,fuel:22,wear:3,turn:2},
 city:{label:"City bus",seats:9,length:4,width:1,price:7400,fuel:36,wear:4,turn:1},
 articulated:{label:"Articulated bus",seats:15,length:5,width:1,price:13900,fuel:63,wear:7,turn:0},
 deck:{label:"Double-decker",seats:12,length:4,width:2,price:15500,fuel:49,wear:6,turn:1}
};
const BUILDS={
 depot:{label:"Transit depot",prices:[12000,17500,28000]},
 bays:{label:"Boarding bays",prices:[4200,8500]},
 shelters:{label:"Bus shelters",prices:[2100,3800]},
 workshop:{label:"Maintenance workshop",prices:[3900,7100]},
 dispatch:{label:"Dispatch office",prices:[4500,7900]},
 terminal:{label:"Regional terminal",prices:[9700,15900]}
};
const STAFF={
 transitDriver:{name:"Inez",role:"Bus driver",hirePrice:1100,dailyWage:145,topics:["logistics"]},
 transitDriver2:{name:"Tariq",role:"Second bus driver",hirePrice:1100,dailyWage:145,topics:["logistics"],depot:2},
 transitDriver3:{name:"Pia",role:"Third bus driver",hirePrice:1100,dailyWage:145,topics:["logistics"],depot:3},
 transitDispatcher:{name:"Caleb",role:"Bus dispatcher",hirePrice:1450,dailyWage:115,topics:["logistics","customers"]},
 transitMechanic:{name:"Naledi",role:"Bus mechanic",hirePrice:1400,dailyWage:120,topics:["equipment"]},
 transitManager:{name:"Jules",role:"Transit manager",hirePrice:2200,dailyWage:175,topics:["supervision","logistics"]}
};
const DEST=["market","bakery","grocery","restaurant"],CAP=96;
const CREDIT_LIMIT=72,DAILY_PUZZLE_SEATS=120;
const success=message=>({ok:true,message}),fail=message=>({ok:false,message});
const number=(n,max=1e12)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,max):0;
const initial=()=>({infrastructure:{},fleet:[],vehicleSerial:0,window:-1,shift:-1,queue:[],trips:[],admissions:[],
 attendance:{},stats:{fares:0,fuel:0,maintenance:0,wages:0,riders:0,visitors:0,late:0,missed:0,shops:0,walkers:0,returned:0,community:0},reputation:0,
 puzzle:null,sessions:0,commuterVisits:{},serial:0,nextAuto:0,manual:false,contract:null,contractDay:0,walk:{},demand:{people:0,budget:100},arcade:{run:0,claimed:[],day:0,earned:0,seats:0}});
const grid={width:9,height:7};
const offsets={east:[1,0],west:[-1,0],south:[0,1],north:[0,-1]};
const horizontal=dir=>dir==="east"||dir==="west";
function cells(bus){
 const car=VEHICLES[bus.type],width=horizontal(bus.dir)?car.length:car.width,height=horizontal(bus.dir)?car.width:car.length;
 return Array.from({length:width*height},(_,i)=>[bus.x+i%width,bus.y+Math.floor(i/width)]);
}
const key=([x,y])=>x+","+y;
const inside=([x,y])=>x>=0&&x<grid.width&&y>=0&&y<grid.height;
function clearExit(board,bus){
 const other=new Set(board.filter(item=>item.id!==bus.id).flatMap(cells).map(key));
 const [dx,dy]=offsets[bus.dir];
 for(let step=1;step<=grid.width;step++){
  const live=cells(bus).map(([x,y])=>[x+step*dx,y+step*dy]).filter(inside);
  if(!live.length)return true;
  if(live.some(cell=>other.has(key(cell))))return false;
 }
 return false;
}
// Insert from an empty yard in reverse exit order. The last insertion can
// always leave first, even after the player chooses a different legal exit.
function generate(fleet,routes,seed){
 const board=[],directions=Object.keys(offsets);
 for(const vehicle of fleet){
  const taken=new Set(board.flatMap(cells).map(key)),choices=[];
  const exposed=board.filter(other=>clearExit(board,other));
  for(const dir of directions)for(let y=0;y<grid.height;y++)for(let x=0;x<grid.width;x++){
   const bus={id:vehicle.id,type:vehicle.type,...(vehicle.fleetId?{fleetId:vehicle.fleetId}:{}),...(vehicle.transfer?{transfer:true}:{}),route:vehicle.route||routes[board.length%routes.length]||"work",x,y,dir};
   if(cells(bus).some(cell=>!inside(cell)||taken.has(key(cell)))||!clearExit(board,bus))continue;
   const blocks=exposed.reduce((n,other)=>n+Number(!clearExit([...board,bus],other)),0);
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   choices.push({bus,score:blocks*2+seed/4294967296});
  }
  if(choices.length){choices.sort((a,b)=>b.score-a.score);board.push(choices[0].bus);}
 }
 return board;
}
function create(rules){
 const S=f=>f.transit,ops=()=>rules.operations;
 const hour=rules.WORKER_DAY_MS/24;
 const level=(f,id)=>S(f)?.infrastructure[id]||0;
 const fleetLimit=f=>level(f,"depot")?3+level(f,"depot")*2:0;
 const bays=f=>1+level(f,"bays");
 const crew=(f,id)=>root.SunpatchBakery?.staffStatus(f,id)==="working";
 const drivers=f=>["transitDriver","transitDriver2","transitDriver3"].filter(id=>crew(f,id)).length;
 const staffAvailable=(f,id)=>level(f,"depot")>=(STAFF[id]?.depot||1);
 function buyable(f,price,blockers=[]){
  return ops().costFailure(f,price,blockers);
 }
 function buildQuote(f,id){
  const spec=BUILDS[id],next=level(f,id)+1;if(!spec?.prices[next-1])return null;
  const blockers=[];
  if(!f.neighborhood.open)blockers.push("Open Willow Lane first");
  if(id!=="depot"&&!level(f,"depot"))blockers.push("Build the transit depot first");
  if((id==="terminal"||next===2&&id==="bays")&&level(f,"depot")<2)blockers.push("Upgrade the transit depot to level 2");
  if(id==="terminal"&&!level(f,"dispatch"))blockers.push("Build the dispatch office");
  return {price:spec.prices[next-1],next,blockers};
 }
 function build(f,id){
  const q=buildQuote(f,id);if(!q)return fail("No further expansion is available here.");
  const blocked=buyable(f,q.price,q.blockers);if(blocked)return blocked;
  S(f).infrastructure[id]=q.next;
  rules.recordCoins(f,-q.price,"expenses",{category:"capital",label:BUILDS[id].label+" · level "+q.next});
  return success(BUILDS[id].label+" is ready.");
 }
 function purchase(f,type){
  const spec=VEHICLES[type];if(!spec||!level(f,"depot"))return fail("Build the depot and choose a bus.");
  if(S(f).fleet.length>=fleetLimit(f))return fail("No garage space. Upgrade the depot or retire a vehicle.");
  if((type==="articulated"||type==="deck")&&level(f,"depot")<2)return fail("This bus requires a level 2 depot.");
  const blocked=buyable(f,spec.price);if(blocked)return blocked;
  S(f).fleet.push({id:++S(f).vehicleSerial,type,condition:100,upgrade:0,readyAt:0,distance:0});
  rules.recordCoins(f,-spec.price,"expenses",{category:"capital",label:"Purchased "+spec.label});
  return success(spec.label+" added to the fleet.");
 }
 const vehicle=(f,id)=>S(f).fleet.find(v=>v.id===id);
 const parked=(f,id)=>!S(f).trips.some(t=>t.bus===id)&&!S(f).puzzle?.board.some(b=>!b.transfer&&(b.fleetId??b.id)===id)&&!S(f).puzzle?.boarding.some(b=>(b.fleetId??b.id)===id);
 function vehicleQuote(f,id,action){
  const v=vehicle(f,id);if(!v||!parked(f,id))return null;
  const spec=VEHICLES[v.type];
  if(action==="retire")return Math.floor(spec.price*(.18+v.condition/650));
  if(action==="tune"&&v.upgrade<2)return Math.round(spec.price*(.16+v.upgrade*.12));
  if(action==="repair"&&v.condition<100)return Math.ceil((100-v.condition)*(2+spec.wear*.6)/(1+level(f,"workshop")*.22));
  if(action==="replace")return spec.price-Math.floor(spec.price*(.18+v.condition/650));
  return null;
 }
 function service(f,id,action){
  const v=vehicle(f,id),cost=vehicleQuote(f,id,action);
  if(cost===null)return fail("That service is unavailable while the bus is assigned or already at its limit.");
  const spec=VEHICLES[v.type];
  if(action==="retire"){
   S(f).fleet=S(f).fleet.filter(bus=>bus!==v);
   rules.recordCoins(f,cost,"revenue",{category:"assetSales",label:"Retired "+spec.label});
  }else{
   const blocked=buyable(f,cost);if(blocked)return blocked;
   if(action==="tune")v.upgrade++;
   else{v.condition=100;if(action==="replace"){v.upgrade=0;v.distance=0;}}
   rules.recordCoins(f,-cost,"expenses",{category:action==="repair"?"maintenance":"capital",label:spec.label+" · "+action});
   rules.notifications?.record(f,"maintenance","Transit fleet",action+":"+id,spec.label+" "+id+" · "+action,1,{tab:"transport"});
  }
  return success(spec.label+" · "+action+" complete.");
 }

 const replacementDue=bus=>(bus.distance||0)>=260+VEHICLES[bus.type].seats*12;
 function maintain(f){
  if(!f.transit||!f.economy?.auto||!f.neighborhood.administrator||rules.economy.arrears(f))return false;
  let changed=false;
  for(const bus of f.transit.fleet){
   if(!parked(f,bus.id))continue;
   if(replacementDue(bus)||bus.condition<55)changed=service(f,bus.id,replacementDue(bus)?"replace":"repair").ok||changed;
  }
  return changed;
 }
 function maintenancePlan(f){
  const today=rules.dayNumber(f.dayClock);
  return (f.transit?.fleet||[]).filter(bus=>bus.condition<65||replacementDue(bus)).map(bus=>{
   const action=replacementDue(bus)?"replace":"repair",spec=VEHICLES[bus.type];
   const cost=action==="replace"?spec.price-Math.floor(spec.price*(.18+bus.condition/650)):
    Math.ceil((100-bus.condition)*(2+spec.wear*.6)/(1+level(f,"workshop")*.22));
   return {id:"bus:"+bus.id,name:spec.label+" "+bus.id,day:bus.condition<55||replacementDue(bus)?today:today+1,cost,action:action==="replace"?"Replacement":"Service"};
  });
 }
 function available(f,id,at=f.dayClock){
  if(f.business.suspended[id]||!ops().opening(f,id,at).open)return false;
  if(id==="market")return root.SunpatchMarket?.openForTrade(f,at);
  if(id==="bakery")return f.bakery.level>0&&root.SunpatchBakery?.openForTrade(f,at);
  if(id==="grocery")return f.grocery.level>0;
  return Boolean(f.restaurant.built);
 }
 function room(f,id){
  if(id==="market")return Math.max(0,(root.SunpatchMarket?.MARKET_TIERS[f.market.tier]?.orders||0)-f.market.orders.length);
  if(id==="bakery")return Math.max(0,(root.SunpatchBakery?.BAKERY_TIERS[f.bakery.level]?.orderLimit||0)-f.bakery.orders.length);
  if(id==="grocery")return Math.max(0,(rules.grocery.tier(f)?.customers||0)-f.grocery.queue.length);
  return Math.max(0,2-f.restaurant.parties.filter(p=>!p.table).length);
 }
 function takeAdmission(f,dest){
  const admissions=S(f)?.admissions;if(!admissions||!available(f,dest))return false;
  const index=admissions.findIndex(row=>row.dest===dest&&row.until>f.dayClock);
  if(index<0)return false;
  admissions.splice(index,1);return true;
 }
 function walkingPace(f,dest,interval,appeal=1){
  const {people,budget}=S(f).demand;
  const population=Math.min(2.1,Math.sqrt(people/58)),access=f.neighborhood.services.roads ? .16 : 0;
  const purchasing=Math.max(.65,Math.min(1.23,budget/155));
  return interval*Math.max(.42,1.22/(1+population*purchasing+access)/Math.max(.65,appeal));
 }
 function customerAccess(f,dest,interval=6000,appeal=1){
  if(!f.neighborhood.open)return true;
  if(!available(f,dest)||!room(f,dest))return false;
  if(takeAdmission(f,dest))return true;
  const s=S(f);
  if((s.walk[dest]||0)>f.dayClock)return false;
  s.walk[dest]=Math.ceil(f.dayClock+walkingPace(f,dest,interval,appeal));
  s.stats.walkers++;return true;
 }
 function hasAdmission(f,dest){return S(f).admissions.some(row=>row.dest===dest&&row.until>f.dayClock);}
 function plausibleStock(f,id){
  if(id==="market")return Object.values(f.market.stock).some(Boolean)||rules.artisan.total(f,"market")>0;
  if(id==="bakery")return Object.values(f.bakery.products).some(Boolean)||rules.artisan.total(f,"baked")>0||f.bakery.jobs.some(job=>job.operator);
  if(id==="grocery")return Object.values(f.grocery.stock).some(Boolean)||rules.artisan.total(f,"grocery")>0;
  return Boolean(f.restaurant.built);
 }
 const shiftKey=(f,now)=>rules.dayNumber(now)*3+ops().clock(f,now).index;
 function attendance(f,key,record,now){
  const entry=S(f)?.attendance[key];
  if(!entry||entry.shift!==shiftKey(f,now)||entry.person!==record.identity)return null;
  return entry.arrived?0:entry.until>now?entry.until:0;
 }
 function add(f,row){
  const state=S(f);
  if(state.queue.length<CAP)state.queue.push({id:++state.serial,...row});
 }
 function workers(f,shift,until){
  const s=S(f),previous=s.attendance,opsApi=ops();
  s.attendance={};
  for(const [job,row] of Object.entries(previous)){
   if(row.onsite&&!row.arrived&&row.until<=f.dayClock)s.stats.late++;
   if(row.arrived&&!row.external&&row.onsite&&opsApi.person(f,job).identity===row.person)
    add(f,{kind:"return",route:"town",person:row.person,job,until:f.dayClock+hour});
   else if(row.arrived&&row.external&&row.onsite&&opsApi.person(f,job).identity===row.person)
    add(f,{kind:"return",route:"regional",person:row.person,job,until:f.dayClock+hour});
  }
  const seen=new Set();
  for(const row of opsApi.roster(f)){
   const job=row.key,site=opsApi.staffingSite(job);
   if(site==="transit"||job.startsWith("reserve:")||!["working","commute"].includes(row.status))continue;
   const cover=opsApi.extraStaff(f,job),coveredBy=opsApi.coverIdentity(f,job);
   const record=coveredBy?opsApi.person(f,coveredBy):cover||opsApi.person(f,job);
   if(!record.identity||seen.has(record.identity))continue;
   const household=rules.neighborhood.householdFor(f,record.identity);
   if(!household||household.home==="bunk")continue;
   const external=household.home==="commute";
   if(!external&&(job.startsWith("civic:")||f.neighborhood.services.roads&&["market","bakery","grocery","restaurant"].includes(site)||
    !s.fleet.some(bus=>bus.condition>=18))){s.stats.walkers++;continue;}
   seen.add(record.identity);
   // A shift already in progress is never interrupted when service starts.
   const offset=[0,8,13][opsApi.clock(f).index]*hour;
   const start=rules.dayEnd(f.dayClock)-rules.WORKER_DAY_MS+offset;
   const hold=Math.min(until,start+hour*.45);
   if(hold<=f.dayClock||s.queue.length>=CAP)continue;
   const entry={shift,person:record.identity,until:hold,arrived:false,onsite:true,external};
   s.attendance[job]=entry;
   if(coveredBy)s.attendance[coveredBy]={...entry,onsite:false};
   add(f,{kind:"worker",route:external?"regional":"work",job,person:record.identity,shift,until:hold});
  }
 }
 function shopping(f,stamp,until){
  const destinations=DEST.filter(id=>available(f,id)&&room(f,id)>0&&plausibleStock(f,id));
  const s=S(f);
  const counts=Object.fromEntries(destinations.map(id=>[id,Math.max(0,room(f,id)-
   s.queue.filter(p=>p.dest===id).length-s.trips.reduce((n,t)=>n+t.passengers.filter(p=>p.dest===id).length,0)-
   s.admissions.filter(p=>p.dest===id&&p.until>f.dayClock).length)]));
  const offers=()=>destinations.filter(id=>counts[id]>0);
  const committed=new Set([...s.queue,...s.trips.flatMap(trip=>trip.passengers),...s.admissions]
   .filter(p=>p.person&&p.until>f.dayClock&&(p.dest||p.facility||p.kind==="return")).map(p=>p.person));
  const visit=(kind,route,person,options)=>{
   if(committed.has(person))return true;
   if(!options.length)return false;
   committed.add(person);
   const dest=options[(stamp+sCount++)%options.length];counts[dest]--;
   if(kind==="walk"){
    if(s.admissions.length<CAP){s.admissions.push({id:++s.serial,dest,person,until});s.stats.walkers++;}
   }else add(f,{kind,route,person,dest,until});
   return true;
  };
  let sCount=0;
  const dayShift=ops().clock(f).index===0;
  const population=rules.neighborhood.active(f);
  const residents=population.filter(row=>row.household.home!=="commute");
  let people=0,spending=0;
  for(const {household,members} of residents){
   people+=household.adults+household.children;
   const wages=members.reduce((sum,{row})=>sum+(row.spec.dailyWage||0),0);
   spending+=Math.max(0,wages-(household.budget||0))+.25*(household.allowance||0);
  }
  s.demand={people,budget:people?Math.ceil(2*spending/people):100};
  const travelling=new Set(S(f).queue.filter(p=>p.kind==="worker").map(p=>p.person));
  for(const {household,members} of residents){
   if(household.home==="commute")continue;
   const visitors=[...members.filter(member=>!travelling.has(member.id)&&member.row.status!=="working").map(member=>member.id),...household.dependents||[]];
   for(const id of visitors){
    if((sCount+stamp)%4===0&&dayShift&&(f.neighborhood.services.park||f.neighborhood.services.shops)){
     S(f).stats.walkers++;sCount++;continue;
    }
    // Farmhouse residents walk the estate. Willow Lane residents can walk to
    // nearby retail when the street connection is available.
    const walk=household.home==="bunk"||f.neighborhood.services.roads?offers():offers().filter(id=>id==="grocery"||id==="market");
    if(dayShift&&walk.length&&(!s.fleet.length||household.home==="bunk"||f.neighborhood.services.roads||(sCount+stamp)%3===0)){
     visit("walk","shops",id,walk);continue;
    }
    if(s.fleet.length&&s.queue.length<CAP-12){
     if(!visit("customer","shops",id,offers()))break;
    }
   }
  }
  const event=Object.values(f.neighborhood.community.pending).some(row=>row.expires>=rules.dayNumber(f.dayClock));
  const civic=dayShift&&["school","health","park"].find(id=>f.neighborhood.services[id]&&rules.neighborhood.serviceInfo(f,id).available);
  // External families visiting a live service use the town route. Local
  // families are already on foot and are never added to this queue.
  if(civic)for(const {household,members} of population.filter(entry=>entry.household.home==="commute").slice(0,event?6:3)){
   if(civic==="school"&&!household.children||committed.has(members[0].id))continue;
   add(f,{kind:"community",route:"town",person:members[0].id,facility:civic,until});
  }
  if(!level(f,"terminal")||!s.fleet.length)return;
  const terminal=level(f,"terminal"),quota=2*terminal+Math.min(4,Math.floor(S(f).reputation/12));
  for(let i=0;i<quota;i++)if(!visit("visitor","regional","region:"+stamp+":"+i,offers()))break;
 }
 function isLive(f,p){
  if(p.until<=f.dayClock)return false;
  if(p.dest)return available(f,p.dest);
  if(p.facility)return Boolean(f.neighborhood.services[p.facility]&&rules.neighborhood.serviceInfo(f,p.facility).available);
  if(p.kind==="worker"){
   const entry=S(f).attendance[p.job];
   const assignment=ops().coverIdentity(f,p.job);
   const person=assignment?ops().person(f,assignment):ops().extraStaff(f,p.job)||ops().person(f,p.job);
   return entry?.person===p.person&&entry.shift===p.shift&&!entry.arrived&&person.identity===p.person;
  }
  return p.kind==="return"&&!p.job?Boolean(p.person):Boolean(ops().person(f,p.job).identity===p.person);
 }
 function refresh(f){
  if(!f.neighborhood.open)return false;
  const s=S(f),stamp=Math.floor(f.dayClock/(hour*2)),shift=shiftKey(f,f.dayClock);
  if(stamp===s.window&&shift===s.shift)return false;
  const next=(stamp+1)*hour*2;
  if(stamp!==s.window||shift!==s.shift){
   const old=s.queue.length;
   s.queue=s.queue.filter(p=>p.until>f.dayClock&&isLive(f,p));
   s.stats.missed+=old-s.queue.length;
   s.admissions=s.admissions.filter(p=>p.until>f.dayClock);
  }
  if(shift!==s.shift){s.shift=shift;workers(f,shift,next);}
  if(stamp!==s.window){
   s.window=stamp;
   shopping(f,stamp,Math.ceil(next+level(f,"shelters")*hour*.25));
  }
  return true;
 }
 const ready=(f,v)=>v&&v.condition>=18&&v.readyAt<=f.dayClock&&!S(f).trips.some(t=>t.bus===v.id);
 function seats(v){return VEHICLES[v.type].seats;}
 function riders(f,route){return S(f).queue.filter(p=>p.route===route&&(!p.from||p.from<=f.dayClock)&&isLive(f,p));}
 function boarded(f,id){
  const used=new Set();
  for(const slot of S(f).puzzle?.boarding||[]){
   const bus=vehicle(f,slot.fleetId??slot.id);
   if(!bus)continue;
   const assigned=sessionRiders(f,slot.route).filter(p=>!used.has(p.id)).slice(0,seats(bus));
   if(slot.id===id)return assigned;
   assigned.forEach(p=>used.add(p.id));
  }
  return [];
 }
 function sessionRiders(f,route){
  const session=S(f).puzzle?.session,live=riders(f,route);
  return session?live.filter(p=>session.wave.includes(p.id)):live;
 }
 function sessionInfo(f){
  const session=S(f).puzzle?.session;
  if(!session)return null;
  const live=S(f).queue.filter(p=>session.wave.includes(p.id)&&isLive(f,p));
  return {...session,left:live.length,done:session.sent>=session.goal};
 }
 function scheduleWave(f,session){
  const s=S(f),fleet=s.fleet.filter(v=>v.condition>=18);
  const waiting=s.queue.filter(p=>session.ids.includes(p.id)&&isLive(f,p));
  session.wave=waiting.slice(0,14+level(f,"depot")*2).map(p=>p.id);
  session.waveNumber++;
  const jobs=[],chosen=waiting.filter(p=>session.wave.includes(p.id));
  for(const route of Object.keys(ROUTES)){
   let remaining=chosen.filter(p=>p.route===route).length;
   for(let i=0;remaining>0&&fleet.length;i++){
    const v=fleet[i%fleet.length];
    jobs.push({id:++s.serial,fleetId:v.id,type:v.type,route});
    remaining-=seats(v);
   }
  }
  // Transfer tickets are yard positioning moves only, with no riders or fare.
  const minimum=Math.min(13,9+Math.floor(s.sessions/2)+level(f,"depot"));
  const roadTypes=["mini","shuttle","city","mini","shuttle"];
  for(let i=jobs.length;i<minimum&&jobs.length;i++){
   jobs.push({id:++s.serial,type:roadTypes[i%roadTypes.length],route:Object.keys(ROUTES)[i%4],transfer:true});
  }
  const board=generate(jobs,[],session.seed+session.waveNumber*997);
  s.puzzle={board,boarding:[],session};
 }
 function startSession(f,reset=false){
  const s=S(f);
  if(!level(f,"depot"))return fail("Build the transit depot first.");
  refresh(f);
  const old=s.puzzle?.session;
  if(old&&!reset&&sessionInfo(f).left&&(s.puzzle.board.length||s.puzzle.boarding.length))return success("Dispatch session resumed.");
  if(!s.fleet.some(v=>v.condition>=18))return fail("Buy or service a bus to start dispatch.");
  const wait=s.queue.filter(p=>isLive(f,p)).sort((a,b)=>a.until-b.until).slice(0,36);
  if(!wait.length)return fail("No journeys are due. Staff can take the next shift.");
  const shift=ops().clock(f).index;
  const title=wait.some(p=>p.kind==="worker")?(shift===0?"Morning commute":shift===1?"Evening commute":"Overnight relief"):
   wait.some(p=>p.kind==="visitor")?"Regional arrivals":wait.some(p=>p.kind==="community")?"Community shuttle":
   wait.some(p=>p.kind==="return")?"Homebound service":"Shopping rush";
  const session=reset&&old&&wait.some(p=>old.ids.includes(p.id))?old:
   {ids:wait.map(p=>p.id),wave:[],goal:wait.length,sent:0,waveNumber:0,seed:++s.serial,title};
  s.manual=true;scheduleWave(f,session);
  return success(reset?"Yard reset. Dispatch progress kept.":title);
 }
 function advanceSession(f){
  const s=S(f),info=sessionInfo(f);
  if(!info||info.left||info.done)return false;
  const remains=s.queue.some(p=>info.ids.includes(p.id)&&isLive(f,p));
  if(!remains)return false;
  scheduleWave(f,s.puzzle.session);return true;
 }
 function depart(f,bus,route,manual,ticket,limit,credit=0){
  const s=S(f),spec=VEHICLES[bus?.type];
  if(!spec||!ready(f,bus)||!Object.hasOwn(ROUTES,route))return fail("This bus is not ready for service.");
  const passengers=manual&&limit===undefined?boarded(f,ticket?.id??bus.id):riders(f,route).slice(0,Math.min(seats(bus),limit??Infinity));
  if(!passengers.length)return fail("No passengers are waiting for this route.");
  if(s.trips.length>=bays(f)+level(f,"dispatch"))return fail("Wait for a route to finish before dispatching another bus.");
  const full=passengers.length===seats(bus),trained=crew(f,"transitMechanic")?1:0;
  const skill=Math.max(0,...["transitDriver","transitDriver2","transitDriver3"].filter(id=>crew(f,id))
   .map(id=>ops().proficiency(f,"bakery:"+id,"logistics")));
  const fuel=Math.max(1,Math.ceil(spec.fuel*(100-bus.upgrade*9-trained*5-skill*3-(manual?(full?12:limit!==undefined?6:0):6*Math.min(credit,passengers.length)/passengers.length))/100));
  const cost=rules.economy?.busFuel(fuel,route,seats(bus),passengers.length)||fuel;
  const blocked=buyable(f,cost);if(blocked)return blocked;
  if(rules.economy)rules.economy.road+=Math.ceil((route==="regional"?3:1)*seats(bus)/3+passengers.length/4);
  bus.distance=(bus.distance||0)+(route==="regional"?3:1);
  const ids=new Set(passengers.map(p=>p.id)),due=Math.floor(f.dayClock+hour*(route==="regional"?.12:.065));
  const trip={bus:bus.id,route,passengers,due,manual,full,...(ticket&&{ticket:ticket.id})};
  s.queue=s.queue.filter(p=>!ids.has(p.id));s.trips.push(trip);
  bus.condition=Math.max(0,bus.condition-Math.max(1,spec.wear-trained-level(f,"workshop")));
  bus.readyAt=Math.ceil(due+hour*(.04+(.02*(3-spec.turn))));
  const session=s.puzzle?.session;
  if(manual&&limit===undefined&&session){
   session.sent+=passengers.length;
   if(session.sent===session.goal){s.sessions++;s.reputation=Math.min(100,s.reputation+3);}
  }
  s.stats.fuel+=cost;
  rules.recordCoins(f,-cost,"expenses",{category:"transitFuel",label:spec.label+" · "+ROUTES[route].label});
  return {...success(spec.label+" departed with "+passengers.length+" passengers."),count:passengers.length};
 }
 function settle(f){
  const s=S(f),due=s.trips.filter(trip=>trip.due<=f.dayClock);
  if(!due.length)return false;
  s.trips=s.trips.filter(trip=>trip.due>f.dayClock);
  for(const trip of due){
   for(const p of trip.passengers){
    s.stats.riders++;
    if(p.kind==="worker"&&isLive(f,p)){
     s.attendance[p.job].arrived=true;
     for(const entry of Object.values(s.attendance))if(entry.person===p.person)entry.arrived=true;
     if(p.route==="regional"){
      delete s.commuterVisits[p.person];
      s.commuterVisits[p.person]=rules.dayNumber(f.dayClock);
      const ids=Object.keys(s.commuterVisits);
      if(ids.length>CAP)delete s.commuterVisits[ids[0]];
     }
    }
    if(p.dest&&available(f,p.dest)&&s.admissions.length<CAP){
     s.admissions.push({id:p.id,dest:p.dest,person:p.person,until:Math.ceil(f.dayClock+hour*.75)});
     s.stats.shops++;
    }
    if((p.dest||p.facility)&&s.queue.length<CAP-12){
     add(f,{kind:"return",route:p.kind==="visitor"?"regional":"town",person:p.person,
      from:Math.ceil(f.dayClock+hour),until:Math.ceil(f.dayClock+hour*3)});
    }
    if(p.kind==="return")s.stats.returned++;
    if(p.kind==="community"&&isLive(f,p))s.stats.community++;
    if(p.kind==="visitor")s.stats.visitors++;
    if(s.contract&&!s.contract.done&&p.kind==="visitor"&&trip.manual)s.contract.delivered++;
   }
   if(trip.manual&&trip.full)s.reputation=Math.min(100,s.reputation+2);
   if(s.contract&&!s.contract.done&&s.contract.delivered>=s.contract.target){
    s.contract.done=true;s.reputation=Math.min(100,s.reputation+8);
   }
  }
  return true;
 }
 function openContract(f){
  const state=S(f),today=rules.dayNumber(f.dayClock);
  if(!level(f,"terminal")||state.reputation<8||state.contractDay===today)return fail("Regional group bookings require a terminal, 8 reputation, and an open booking day.");
  state.contract={target:3+level(f,"terminal"),delivered:0,done:false};state.contractDay=today;
  for(const id of DEST.filter(id=>available(f,id)&&room(f,id)>0&&plausibleStock(f,id))){
   add(f,{kind:"visitor",route:"regional",person:"booking:"+today+":"+id,dest:id,until:Math.ceil(f.dayClock+hour*2)});
  }
  return success("Regional booking accepted. Public transportation is free.");
 }
 function resetPuzzle(f){
  const s=S(f);
  if(!level(f,"depot"))return fail("Build the transit depot first.");
  refresh(f);
  const routes=Object.keys(ROUTES).sort((a,b)=>riders(f,b).length-riders(f,a).length).filter(route=>riders(f,route).length);
  const fleet=s.fleet.filter(v=>ready(f,v));
  s.manual=true;s.puzzle={board:generate(fleet,routes,++s.serial+s.window*19),boarding:[]};
  return success("Yard rearranged. Waiting passengers kept their places.");
 }
 function syncBoarding(f){
  const boarding=S(f).puzzle?.boarding||[];
  for(const bus of [...boarding]){
   const v=vehicle(f,bus.fleetId??bus.id);
   const timed=bus.boardAt!==undefined&&f.dayClock>=bus.boardAt+1400;
   const count=v?boarded(f,bus.id).length:0;
   const last=Boolean(S(f).puzzle.session)&&count>0&&sessionRiders(f,bus.route).length<=count;
   if(v&&(bus.boardAt===undefined||timed)&&(count>=seats(v)||last)&&depart(f,v,bus.route,true,bus).ok)boarding.splice(boarding.indexOf(bus),1);
  }
 }
 function release(f,id){
  const s=S(f),p=s.puzzle,bus=p?.board.find(row=>row.id===id);
  if(!s.manual||!bus||!bus.transfer&&!vehicle(f,bus.fleetId??id))return fail("That bus is not in the yard.");
  if(!clearExit(p.board,bus))return fail("Blocked. Move the bus in its path first.");
  if(bus.transfer){p.board=p.board.filter(row=>row!==bus);return success("Yard transfer cleared.");}
  if(p.boarding.length>=bays(f))return fail("All boarding bays are occupied.");
  if(!p.session&&!ready(f,vehicle(f,id)))return fail("That bus is on the road.");
  p.board=p.board.filter(row=>row!==bus);
  if(p.session)bus.boardAt=Math.floor(f.dayClock);
  p.boarding.push(bus);
  syncBoarding(f);
  return success("Bus released to a boarding bay.");
 }
 function send(f,id){
  const s=S(f),p=s.puzzle,bus=p?.boarding.find(row=>row.id===id);
  if(!s.manual||!bus)return fail("Choose a bus in a boarding bay.");
  const result=depart(f,vehicle(f,bus.fleetId??id),bus.route,true,bus);
  if(result.ok){p.boarding=p.boarding.filter(row=>row!==bus);advanceSession(f);}
  return result;
 }
 function park(f,id){
  const s=S(f),board=s.puzzle?.boarding;
  if(!s.manual||!board?.some(v=>v.id===id))return fail("Choose a bus in a boarding bay.");
  s.puzzle.boarding=board.filter(v=>v.id!==id);
  return success("Bus returned to the garage. Passengers kept their places.");
 }
 function handOver(f){S(f).manual=false;S(f).puzzle=null;return success("Employees now control the depot.");}
 function resumeManual(f){return S(f).manual&&S(f).puzzle?success("Resumed depot dispatch."):resetPuzzle(f);}
 function tick(f){
  if(!f.neighborhood.open)return false;
  const s=S(f);
  let changed=refresh(f);
  changed=settle(f)||changed;
  if(s.manual){
   const count=s.trips.length;syncBoarding(f);return advanceSession(f)||changed||count!==s.trips.length;
  }
  if(f.dayClock<s.nextAuto)return changed;
  const dispatcher=crew(f,"transitDispatcher");
  const training=dispatcher?ops().proficiency(f,"bakery:transitDispatcher","logistics"):0;
  s.nextAuto=Math.ceil(f.dayClock+hour*Math.max(.08,(dispatcher?.15:.22)-.015*training-.02*level(f,"dispatch")));
  const driversFree=Math.max(0,drivers(f)-s.trips.length);
  if(!driversFree)return changed;
  const mechanic=crew(f,"transitMechanic");
  const candidates=Object.keys(ROUTES).map(route=>({route,people:riders(f,route)})).filter(row=>row.people.length);
  // Commuters at risk of being late have priority. Otherwise compare real passengers waiting on each route.
  candidates.sort((a,b)=>Number(b.people.some(p=>p.kind==="worker"&&p.until-f.dayClock<hour*.28))-
   Number(a.people.some(p=>p.kind==="worker"&&p.until-f.dayClock<hour*.28))||a.people[0].until-b.people[0].until);
  if(mechanic&&f.economy?.auto!==false){
   const bus=s.fleet.find(v=>(v.condition<42||replacementDue(v))&&parked(f,v.id));
   if(bus)changed=service(f,bus.id,replacementDue(bus)?"replace":"repair").ok||changed;
  }
  for(const {route,people} of candidates.slice(0,Math.min(driversFree,crew(f,"transitManager")?3:2))){
   const fleet=s.fleet.filter(v=>ready(f,v)).sort((a,b)=>{
    const fit=v=>Math.min(seats(v),people.length)*8-VEHICLES[v.type].fuel*.5;
    return fit(b)-fit(a);
   });
   const credit=s.arcade.seats;
   const result=fleet.length&&depart(f,fleet[0],route,false,null,undefined,credit);
   if(result?.ok&&credit){
    s.arcade.seats=Math.max(0,s.arcade.seats-result.count);
    s.nextAuto=Math.min(s.nextAuto,Math.ceil(f.dayClock+hour*.08));
   }
   changed=result?.ok||changed;
  }
  return changed;
 }
 // An arcade departure commits its earned seats before the visual animation ends.
 function beginPuzzle(f){
  const state=S(f).arcade;state.claimed=[];return ++state.run;
 }
 function puzzleDispatch(f,capacity,run,bus){
  if(!f.neighborhood.open||!Number.isSafeInteger(capacity)||capacity<1||capacity>32)return false;
  const s=S(f),state=s.arcade;
  if(run!==undefined){
   if(run!==state.run||!Number.isInteger(bus)||bus<0||state.claimed.includes(bus)||state.claimed.length>=80)return false;
   state.claimed.push(bus);
  }
  const today=rules.dayNumber(f.dayClock);
  if(state.day!==today){state.day=today;state.earned=0;}
  if(s.manual)handOver(f);
  let sent=0;
  if(level(f,"depot")&&s.fleet.length){
   refresh(f);settle(f);
   const waiting=Object.keys(ROUTES).map(route=>({route,people:riders(f,route)})).filter(row=>row.people.length)
    .sort((a,b)=>Number(b.people.some(p=>p.kind==="worker"))-Number(a.people.some(p=>p.kind==="worker"))||a.people[0].until-b.people[0].until);
   if(waiting.length){
    const {route,people}=waiting[0],target=Math.min(capacity,people.length);
    const fleet=s.fleet.filter(bus=>ready(f,bus)).sort((a,b)=>
     Math.min(seats(b),target)-Math.min(seats(a),target)||VEHICLES[a.type].fuel-VEHICLES[b.type].fuel);
    if(fleet.length)sent=depart(f,fleet[0],route,true,null,capacity).count||0;
   }
  }
  const retained=Math.min(capacity-sent,DAILY_PUZZLE_SEATS-state.earned);
  state.earned+=retained;
  state.seats=Math.min(CREDIT_LIMIT,state.seats+retained);
  if(sent)s.nextAuto=Math.max(s.nextAuto,Math.ceil(f.dayClock+hour*.08));
  return Boolean(sent||retained);
 }
 function releasePuzzleDispatch(f){if(S(f))S(f).nextAuto=Math.min(S(f).nextAuto,f.dayClock);}
 function snapshot(f,now=Date.now()){return S(f)?{...S(f),savedAt:Math.floor(now)}:null;}
 function normalize(raw,f,now){
  const s=initial();if(!raw||!f.neighborhood.open)return s;
  for(const [id,spec] of Object.entries(BUILDS)){
   const n=number(raw.infrastructure?.[id],spec.prices.length);if(n)s.infrastructure[id]=n;
  }
  const owned=new Set(),seen=new Set(),travelling=new Set(),sites=new Set(DEST);
  for(const v of (Array.isArray(raw.fleet)?raw.fleet:[]).slice(0,3+s.infrastructure.depot*2)){
   if(!number(v?.id)||owned.has(v.id)||!Object.hasOwn(VEHICLES,v.type))continue;
   owned.add(v.id);s.fleet.push({id:v.id,type:v.type,condition:number(v.condition,100),upgrade:number(v.upgrade,2),readyAt:number(v.readyAt),distance:number(v.distance,10000000)});
  }
  s.vehicleSerial=Math.max(number(raw.vehicleSerial),...owned);
  const state=raw.arcade;
  if(state){
   s.arcade={run:number(state.run,Number.MAX_SAFE_INTEGER),claimed:[...new Set((Array.isArray(state.claimed)?state.claimed:[])
    .filter(id=>Number.isInteger(id)&&id>=0&&id<10000))].slice(0,80),
    day:number(state.day,rules.dayNumber(f.dayClock)),earned:number(state.earned,DAILY_PUZZLE_SEATS),seats:number(state.seats,CREDIT_LIMIT)};
  }
  for(const dest of DEST)if(number(raw.walk?.[dest]))s.walk[dest]=Math.min(raw.walk[dest],f.dayClock+hour);
  if(raw.demand)s.demand={people:number(raw.demand.people,1e7),budget:number(raw.demand.budget,1e7)};
  const passengers=list=>(Array.isArray(list)?list:[]).slice(0,CAP).filter(p=>{
   if(!number(p?.id)||seen.has(p.id)||!Object.hasOwn(ROUTES,p.route)||!number(p.until)||
    !["worker","return","visitor","customer","community"].includes(p.kind)||typeof p.person!=="string")return false;
   if(p.dest&&!sites.has(p.dest)||p.facility&&!Object.hasOwn(rules.neighborhood.SERVICES,p.facility))return false;
   seen.add(p.id);return true;
  }).map(p=>({id:p.id,person:p.person.slice(0,100),kind:p.kind,route:p.route,until:p.until,job:typeof p.job==="string"?p.job.slice(0,100):"",
   dest:p.dest,facility:p.facility,shift:number(p.shift),...(number(p.from)&&{from:p.from})}));
  const offline=Math.min(hour*.25,Math.max(0,(number(now,Number.MAX_SAFE_INTEGER)||0)-(number(raw.savedAt,Number.MAX_SAFE_INTEGER)||number(now,Number.MAX_SAFE_INTEGER))));
  for(const t of (Array.isArray(raw.trips)?raw.trips:[]).slice(0,1+(s.infrastructure.bays||0)+(s.infrastructure.dispatch||0))){
   if(!owned.has(t?.bus)||travelling.has(t.bus)||!Object.hasOwn(ROUTES,t.route)||!number(t.due))continue;
   const v=s.fleet.find(v=>v.id===t.bus),rows=passengers(Array.isArray(t.passengers)?t.passengers.slice(0,seats(v)):[]);
   if(!rows.length)continue;
   travelling.add(t.bus);s.trips.push({bus:t.bus,route:t.route,passengers:rows,due:Math.max(0,t.due-offline),manual:t.manual===true,full:rows.length===seats(v)});
   v.readyAt=Math.max(0,v.readyAt-offline);
  }
  s.queue=passengers(raw.queue).filter(p=>p.until>f.dayClock);
  for(const item of (Array.isArray(raw.admissions)?raw.admissions:[]).slice(0,CAP)){
   if(!number(item?.id)||seen.has(item.id)||!sites.has(item.dest)||number(item.until)<=f.dayClock)continue;
   seen.add(item.id);s.admissions.push({id:item.id,dest:item.dest,until:item.until,...(typeof item.person==="string"&&{person:item.person.slice(0,100)})});
  }
  for(const [job,a] of Object.entries(raw.attendance||{}).slice(0,CAP))if(typeof a?.person==="string"&&number(a.shift)&&number(a.until))
   s.attendance[job]={person:a.person,shift:a.shift,until:a.until,arrived:a.arrived===true,onsite:a.onsite===true,external:a.external===true};
  for(const [id,day] of Object.entries(raw.commuterVisits||{}).slice(0,CAP))if(id.length<=100&&number(day))s.commuterVisits[id]=day;
  for(const key of Object.keys(s.stats))s.stats[key]=number(raw.stats?.[key]);
  for(const key of ["window","shift","nextAuto","contractDay","sessions"])if(Number.isSafeInteger(raw[key])&&raw[key]>=0)s[key]=raw[key];
  s.serial=Math.max(number(raw.serial),...seen);s.reputation=number(raw.reputation,100);
  if(number(raw.contract?.target,5))s.contract={target:number(raw.contract.target,5),delivered:number(raw.contract.delivered,CAP),done:raw.contract.done===true};
  if(raw.manual===true&&raw.puzzle){
   const session=raw.puzzle.session;
   const scheduled=Array.isArray(session?.ids)&&Array.isArray(session.wave);
   const placed=new Set(scheduled?[]:travelling),occupied=new Set();
   const rows=(list,board)=>Array.isArray(list)?list.slice(0,scheduled?18:7).flatMap(b=>{
    if(!number(b?.id)||!(scheduled&&b.transfer===true&&board||owned.has(b.fleetId??b.id))||placed.has(b.id)||!Object.hasOwn(offsets,b.dir)||!Object.hasOwn(ROUTES,b.route)||
     !Number.isInteger(b.x)||!Number.isInteger(b.y))return [];
    const v=s.fleet.find(v=>v.id===(b.fleetId??b.id)),type=v?.type??b.type;
    if(!Object.hasOwn(VEHICLES,type))return [];
    const bus={id:b.id,type,route:b.route,x:b.x,y:b.y,dir:b.dir,
     ...(scheduled?(b.transfer?{transfer:true}:{fleetId:v.id,...(!board&&{boardAt:number(b.boardAt)})}):{})};
    if(board&&cells(bus).some(c=>!inside(c)||occupied.has(key(c))))return [];
    placed.add(bus.id);if(board)cells(bus).forEach(c=>occupied.add(key(c)));
    return [bus];
   }):[];
   s.manual=true;s.puzzle={board:rows(raw.puzzle.board,true),boarding:rows(raw.puzzle.boarding,false).slice(0,1+(s.infrastructure.bays||0))};
   if(scheduled){
    const ids=[...new Set(session.ids.filter(id=>number(id)))].slice(0,36);
    s.puzzle.session={ids,wave:[...new Set(session.wave.filter(id=>ids.includes(id)))],goal:ids.length,
     sent:number(session.sent,ids.length),waveNumber:number(session.waveNumber,36),seed:number(session.seed),title:String(session.title||"Dispatch session").slice(0,40)};
    s.serial=Math.max(s.serial,...ids,...s.puzzle.board.map(b=>b.id),...s.puzzle.boarding.map(b=>b.id));
   }
  }
  return s;
 }
 return {maintain,maintenancePlan,normalize,level,drivers,staffAvailable,buildQuote,build,fleetLimit,bays,purchase,vehicleQuote,service,available,room,takeAdmission,hasAdmission,customerAccess,attendance,beginPuzzle,puzzleDispatch,releasePuzzleDispatch,
  refresh,tick,openContract,boarded,sessionInfo,sessionRiders,startSession,resetPuzzle,resumeManual,release,send,park,handOver,riders,snapshot};
}
const api={ROUTES,VEHICLES,BUILDS,STAFF,grid,cells,clearExit,generate,initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchTransit=api;
})(typeof window==="undefined"?globalThis:window);
