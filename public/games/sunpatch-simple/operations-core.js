/* Usage-based service, staff development, and daily contracts. */
(function(root){
"use strict";
const identities=root.SunpatchEmployeeIdentities||require("./employee-identities.js");
const FACTORIES={chocolateFactory:["Confectionery Works",1600],mill:["Grain Mill",900],sugarworks:["Sugarworks",1050],
 creamery:["Creamery",1200]};
const UPGRADES=[
 {name:"Estate engine",price:8500,description:"25% faster trips",speed:1.25,loading:1,wear:1},
 {name:"Hydraulic loader",price:14700,description:"Faster crate and basket loading",speed:1.25,loading:.55,wear:1},
 {name:"Heavy-duty suspension",price:23800,description:"Less wear on the tractor and trailers",speed:1.25,loading:.55,wear:.66},
 {name:"Estate tractor rebuild",price:38500,description:"Faster haulage and a renewed tractor",speed:1.48,loading:.45,wear:.55}
];
const CARGO_BODIES=[
 {name:"Standard tractor bed",capacity:36,price:0,loading:1,beds:0},
 {name:"Extended produce bed",capacity:48,price:9500,loading:.94,beds:24},
 {name:"High-sided harvest body",capacity:68,price:19500,loading:.85,beds:36},
 {name:"Estate cargo body",capacity:96,price:31000,loading:.72,beds:48},
 {name:"High-capacity harvest body",capacity:146,price:71000,loading:.81,wear:1.10,beds:48},
 {name:"Heavy produce rig",capacity:216,price:145000,loading:.92,wear:1.23,beds:48},
 {name:"Estate freight body",capacity:300,price:258000,loading:1.04,wear:1.38,beds:48},
 {name:"512-unit freight rig",capacity:512,price:385000,loading:1.04,wear:1.38,beds:48},
 {name:"1,024-unit freight rig",capacity:1024,price:610000,loading:1.04,wear:1.38,beds:48},
 {name:"2,048-unit freight rig",capacity:2048,price:965000,loading:1.04,wear:1.38,beds:48}
];
const FERTILIZERS={
 standard:{name:"Standard fertilizer",price:1,rate:.8,yield:1,premium:true,beds:3},
 growth:{name:"Growth blend",price:1.22,rate:.62,yield:0,beds:12},
 yield:{name:"Yield blend",price:1.32,rate:.92,yield:3,beds:18},
 quality:{name:"Quality blend",price:1.12,rate:.94,yield:0,premium:true,beds:12,doses:10},
 advanced:{name:"Advanced fertilizer",price:1.32,rate:.73,yield:2,premium:true,beds:18,doses:6},
 estate:{name:"Estate fertilizer",price:1.70,rate:.65,yield:3,premium:true,beds:36,doses:12},
 legacyEstate:{name:"Previous estate application",price:1.92,rate:.72,yield:3,premium:true,beds:36},
 organic:{name:"Approved Organic",price:1.55,rate:.76,yield:2,premium:true,beds:18}
};
const FERTILIZER_TIERS=["standard","advanced","estate","organic"];
const WORK_DELAYS={field:3700,relief:4300,planter:240,hauler:2500,market:2100,baker:1500,counter:1500,processor:1500};
const DRIVERS={
 local:{name:"Local tractor contractor",price:950,capacity:18,travel:16500,rest:6500,fields:1,beds:12},
 commercial:{name:"Commercial hauler",price:2850,capacity:72,travel:8000,rest:3500,fields:1,beds:12},
 estate:{name:"Estate logistics crew",price:6700,capacity:180,travel:5200,rest:2400,fields:3,beds:30},
 freight:{name:"Cold freight crew",price:13200,capacity:360,travel:6200,rest:2450,fields:4,beds:48}
};
const HOURS=[{name:"Standard",label:"09:00–17:00",price:0},{name:"Extended",label:"09:00–22:00",price:4800},{name:"Continuous",label:"24 hours",price:12800}];
const SHIFTS=[{name:"Day",label:"09:00–17:00",premium:1},{name:"Evening",label:"17:00–22:00",premium:1.3},{name:"Overnight",label:"22:00–09:00",premium:1.6}];
const BUSINESS={transit:"Willow Lane Transit",chocolateFactory:"Confectionery Works",logistics:"Dispatch office",juicery:"Juicery",market:"Market",grocery:"Grocery Store",bakery:"Bakery",dairy:"Dairy",coop:"Coop",mill:"Grain Mill",sugarworks:"Sugarworks",creamery:"Creamery"};
const WEAR_RATES=[.28,.17,.09];
const WEAR_GRACE_MS=25*60*1000;
const RAISES=[6,15,30],FERTILIZER_USES=18,DRIVER_PRICE=2850,DRIVER_CAPACITY=48;
const bound=(value,max)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
function initial(){
 return {workforce:{foodSafetyRevision:1,qualificationRevision:1,hours:{},extra:{},people:{},reserve:{},reliefOffice:0,backups:{},bookings:{},life:{people:{},pending:{},history:[],next:0},rota:{day:0,slots:{},tomorrow:{}},development:{pending:{},transfers:{},next:0,checked:0,attempt:-1,history:[]},identities:identities.registry.initial(),inbox:{},personal:{},managers:{},managerHistory:[],observations:{},activity:{},civic:{},daily:{day:0,briefed:0,seen:{},open:{},resolved:[]}},fertilizer:{},fertilizerPreference:"standard",irrigationCycles:{},equipment:{},staff:{},tractor:0,cargoBody:0,driver:{hours:0,used:0,field:-1,arrival:0,trips:0,cursor:0},nextBreakdownAt:0};
}
function create(rules){
 // A Sunpatch day begins at 09:00. The overnight shift ends at the next accounting day.
 // Reuse immutable minute and opening records across all workers and buildings.
 const minutes=[],openings=[];
 function clock(farm,now=farm.dayClock){
  const elapsed=Math.floor((now%rules.WORKER_DAY_MS)*1440/rules.WORKER_DAY_MS),minute=(elapsed+540)%1440;
  const prepared=root.SunpatchTables?.minutes[elapsed];
  if(prepared){
   const index=Number(prepared[5]);
   return minutes[elapsed]??=Object.freeze({text:prepared.slice(0,5),index,...SHIFTS[index]});
  }
  const text=String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
  return {text,index:elapsed<480?0:elapsed<780?1:2,...SHIFTS[elapsed<480?0:elapsed<780?1:2]};
 }
 function department(key){
  const prepared=root.SunpatchTables?.roles[key];
  if(prepared&&Object.hasOwn(prepared,"department"))return prepared.department;
  if(key==="market")return key;
  if(key.startsWith("restaurant:"))return "restaurant";
  if(!key.startsWith("bakery:"))return "";
  const id=key.slice(7);
  return root.SunpatchBakery?.STAFF[id]?.facility||({dairy:"dairy",dairyHand:"dairy",coop:"coop",coopHand:"coop",baker:"bakery",counter:"bakery"})[id]||"";
 }
 function staffingSite(key){
  const prepared=root.SunpatchTables?.roles[key];
  if(prepared&&Object.hasOwn(prepared,"site"))return prepared.site;
  return department(key)||(/^(field|planter|relief):[0-7]$/.test(key)?"field:"+key.split(":")[1]:key==="hauler"?"hauler":"");
 }
 function fieldSite(id){return /^field:[0-7]$/.test(id);}
 function siteLabel(id){return fieldSite(id)?rules.FIELDS[Number(id.slice(6))].shortName:id==="hauler"?"Farm transport":BUSINESS[id];}
 function extraHoursSite(farm,id){
  return fieldSite(id)?rules.fieldOpened(farm,Number(id.slice(6))):id==="hauler"?rules.ownsCarrier(farm,3):false;
 }
 function businessTier(farm,id){
  const b=farm.bakery;
  return id==="transit"?farm.transit?.infrastructure.depot:id==="grocery"?farm.grocery.level:id==="restaurant"?Number(farm.restaurant?.built):id==="logistics"?farm.logistics?.tier:id==="juicery"?farm.juicery.tier:id==="market"?(farm.market?.tier??-1)+1:id==="bakery"?b?.level:
   id==="dairy"?b?.dairyLevel:id==="coop"?b?.coopLevel:b?.factories[id]?.tier;
 }
 function opening(farm,id,now=farm.dayClock){
  const shift=clock(farm,now),level=farm.operations.workforce.hours[id]||0;
  if(root.SunpatchTables&&Object.isFrozen(shift)){
   const cache=openings[level]??=new WeakMap();
   if(!cache.has(shift))cache.set(shift,Object.freeze({...HOURS[level],level,shift,open:shift.index<=level,next:"09:00"}));
   return cache.get(shift);
  }
  return {...HOURS[level],level,shift,open:shift.index<=level,next:"09:00"};
 }
 function hoursQuote(farm,id){
  const tier=businessTier(farm,id),next=opening(farm,id).level+1,plan=HOURS[next];
  if(!plan)return null;
  if(fieldSite(id)||id==="hauler"){
   const field=fieldSite(id)?Number(id.slice(6)):null;
   const roles=field===null?[["Hauler",rules.HAULER]]:[["Harvester",rules.FIELD_WORKERS[field]],["Planter",rules.PLANTERS[field]]];
   const wages=roles.map(([name,role])=>({name,hire:role.hirePrice,daily:Math.round(role.dailyWage*SHIFTS[next].premium)}));
   return {...plan,next,wages,shift:SHIFTS[next],addedHours:next===1?5:11,
    price:Math.round(plan.price*(field===null?1:.76)),
    blockers:[!extraHoursSite(farm,id)?"Open this work area first":"",
     farm.farmhouse<next+1?"Upgrade the farmhouse to level "+(next+1):"",
     field===null&&next===2&&!rules.ownsCarrier(farm,4)?"Own a tractor first":"",
     field!==null&&farm.irrigation[field]<next?"Install "+["Hand watering","Dug channels","Drip lines"][next]:""].filter(Boolean)};
  }
  if(!Object.hasOwn(BUSINESS,id))return null;
  const minimum=id==="bakery"||id==="dairy"||id==="coop"?next+2:next+1;
  const price=plan.price;
  return {...plan,price,next,blockers:[!(tier>=minimum)?`Building level ${tier||0} / ${minimum}`:"",
   farm.farmhouse<next+1?`Farmhouse level ${farm.farmhouse} / ${next+1}`:""].filter(Boolean)};
 }
 function upgradeHours(farm,id){
  const q=hoursQuote(farm,id);
  if(!q)return failure("This business has no further operating-hours upgrade.");
  const blocked=costFailure(farm,q.price,q.blockers);
  if(blocked)return blocked;
  spend(farm,q.price,{label:siteLabel(id)+" "+q.name+" hours"});
  farm.operations.workforce.hours[id]=q.next;return success(siteLabel(id)+" now operates "+q.label+".");
 }
 function person(farm,key){return farm.operations.workforce.people[key]||{};}
 function employeeRecord(){return {levels:{},certifications:[],promotion:0,leaveFrom:0,leaveUntil:0,experience:0,baseWage:0,hiredAt:0,morale:0,fatigue:0,lastReviewShift:0,retentionSince:0,leaveDenials:0,promotionDelays:0,serviceMoraleDay:0};}
 const SKILLS={education:"Education",health:"First aid and care",retail:"Retail service",safety:"Food safety",allergens:"Allergen handling",equipment:"Equipment operation",customers:"Customer service",
  animals:"Animal care",crops:"Crop handling",logistics:"Logistics",supervision:"Supervisory skills"};
 const skillTopics=Object.keys(SKILLS);
 const surnames={Maya:"Thomas",Rosa:"Velásquez",Oren:"Shalev",Celia:"Almeida",Ada:"Eze",Mina:"Park",Ivo:"Horvat",Remy:"Laurent",Nia:"Ndlovu",Hana:"Mori",
  Mateo:"Escobar",Amina:"Onyeka",Leila:"Hariri",Nico:"Vella",Mae:"Kavanagh",Sami:"Korhonen",Ines:"Gouveia",Tariq:"Abbasi",
  Jin:"Kim",Elena:"Martínez",Rui:"Figueira",Inez:"Santos",Kofi:"Adjei",Noa:"Benami",Mari:"Kobayashi",Noah:"Müller",Sofia:"Jovanović",Luca:"Bianchi",Nora:"Larsen",
  Muna:"Al-Hassan",Neha:"Acharya",Hakim:"Bennani",Ingrid:"Hansen",Rojina:"Poudel",Kwadwo:"Boateng",
  Lucía:"Serrano",Amadou:"Sow",Sana:"El-Masri",Pavel:"Sokolov",Yvette:"Beaulieu",Elian:"Mercier"};
 const identityHash=identities.hash;
 const identityState=farm=>farm.operations.workforce.identities;
 const identityFor=(farm,id)=>Object.hasOwn(identityState(farm).people,id)?identityState(farm).people[id]:identities.agencyIdentity(id);
 const offerIdentity=(farm,slot,name)=>identities.registry.offer(identityState(farm),slot,name);
 const acceptIdentity=(farm,slot)=>identities.registry.accept(identityState(farm),slot);
 const identityUnavailable="No applicant is available. Reopen this position to refresh candidates or assign a qualified employee.";
 const candidateSlot=(key,index)=>"applicant:"+key+"|"+index;
 const directSlot=key=>"direct:"+key;
 const legacyFull=name=>Object.hasOwn(surnames,name)?name+" "+surnames[name]:identities.normalizeName(name);
 const migrations=new WeakMap();
 const hiring=new WeakMap();
 function employmentCandidate(farm,key,name=""){
  const slot=hiring.get(farm)||directSlot(key);
  return offerIdentity(farm,slot,legacyFull(name));
 }
 function employmentBlock(farm,key,name=""){
  return employmentCandidate(farm,key,name)?"":identityUnavailable;
 }
 function employeeVisual(name,id,farm){
  return identities.visual(legacyFull(name),farm&&identityFor(farm,id));
 }
 function displayName(name,id,farm){return employeeVisual(name,id,farm).name;}
 function nameAdministrator(farm){
  return offerIdentity(farm,"administrator",legacyFull(farm.neighborhood.administrator?.name));
 }
 function appointAdministrator(farm){
  const person=acceptIdentity(farm,"administrator");
  farm.neighborhood.administrator={identity:person.id,name:person.name};
 }
 function normalizePeople(farm,rawNeighborhood,rawWorkforce){
  const workforce=farm.operations.workforce,entries=[];
  const add=(record,key,defaultName="",legacyKey="")=>{
   if(!record.identity&&legacyKey&&(Object.hasOwn(rawNeighborhood?.membership||{},legacyKey)||
    Object.hasOwn(rawNeighborhood?.households||{},legacyKey)))record.identity=legacyKey;
   const name=identities.normalizeName(record.name||defaultName);
   entries.push({record,key,name:legacyFull(name),legacyName:Object.hasOwn(surnames,name)?name:""});
  };
  for(const row of roster(farm))if(row.worker.hired){
   const record=workforce.people[row.key]??=employeeRecord();
   add(record,row.key,row.spec.name,"legacy:"+row.key);
  }
  for(const [key,slots] of Object.entries(workforce.extra))for(const [index,record] of Object.entries(slots))
   if(!record.until||identities.agencyIdentity(record.identity)?.name!==record.name)add(record,key+"-"+index,"","legacy:shift:"+key+":"+index);
  for(const [key,record] of Object.entries(workforce.people))if(record.agency&&identities.agencyIdentity(record.agency.identity)?.name!==record.agency.name)add(record.agency,key+"-agency");
  for(const [site,manager] of Object.entries(workforce.managers))if(!manager.worker)add(manager,"manager:"+site,"","legacy:manager:"+site);
  if(farm.neighborhood.administrator)add(farm.neighborhood.administrator,"administrator");
  const employed=new Set(entries.map(entry=>entry.record.identity).filter(Boolean));
  for(const [slot,id] of Object.entries(identityState(farm).offers))if(employed.has(id)||identityFor(farm,id)?.kind==="dependent")acceptIdentity(farm,slot);
  const assigned=identities.registry.repair(identityState(farm),entries);
  for(const row of roster(farm))if(row.worker.hired){
   const record=workforce.people[row.key]??=employeeRecord();
   const required=roleTopics(farm,row.key);
   if(required.length&&!certifiedTopics(record).length&&
    !required.some(topic=>(record.levels?.[topic]||0)>0))
    record.certifications=[...required];
  }
  const former=new Map();
  for(const manager of workforce.managerHistory){
   const incumbent=manager.identity&&identityFor(farm,manager.identity);
   if(incumbent){manager.name=incumbent.name||identities.pendingName(incumbent.id);continue;}
   const same=manager.identity&&former.get(manager.identity);
   if(same){manager.identity=same.identity;manager.name=same.name;continue;}
   const previous=manager.identity;
   identities.registry.repair(identityState(farm),[{record:manager,key:"manager-history:"+manager.site,name:legacyFull(manager.name)}]);
   if(previous)former.set(previous,manager);
  }
  // Older saves retained departed names as a token ledger instead of person records.
  const historical=new Map();
  for(const [key,id] of Object.entries(rawWorkforce?.usedNames||{})){
   const name=key.startsWith("full:")?key.slice(5):"";
   if(identities.validId(id)&&identities.validName(name)&&!identityFor(farm,id)&&!historical.has(id)){
    historical.set(id,{record:{identity:id},key:"legacy-history:"+id,
     name:name.replace(/(^|[\s-])\p{L}/gu,letter=>letter.toUpperCase())});
   }
  }
  identities.registry.repair(identityState(farm),[...historical.values()]);
  for(const manager of Object.values(workforce.managers))if(manager.worker){
   const employee=person(farm,manager.worker);
   manager.identity=employee.identity;manager.name=employee.name;
  }
  const previous=new Map(),canonical=new Map();
  for(const entry of assigned){
   if(entry.previous&&entry.previous!==entry.id)previous.set(entry.id,entry.previous);
   if(entry.previous&&!canonical.has(entry.previous))canonical.set(entry.previous,entry.id);
  }
  migrations.set(farm,{previous,canonical});
  normalizeIdentityHistory(farm,rawWorkforce?.life);
  identities.registry.complete(identityState(farm));
 }
 function previousIdentity(farm,id){return migrations.get(farm)?.previous.get(id)||id;}
 function canonicalIdentity(farm,id){return migrations.get(farm)?.canonical.get(id)||id;}
 function normalizeIdentityHistory(farm,raw){
  if(!raw)return;
  const clean=farm.operations.workforce.life,day=rules.dayNumber(farm.dayClock);
  const kinds=["garden","community","study","mentoring","project","retirement"];
  const event=entry=>kinds.includes(entry?.kind)&&identities.validId(canonicalIdentity(farm,entry.identity));
  const resolve=old=>canonicalIdentity(farm,old);
  clean.next=Math.min(bound(raw.next,1e8),day+35);
  clean.history=(Array.isArray(raw.history)?raw.history:[]).filter(entry=>event(entry)&&["approve","decline","defer"].includes(entry.decision))
   .slice(0,64).map(entry=>({identity:resolve(entry.identity),kind:entry.kind,decision:entry.decision,day:bound(entry.day,day)}));
  for(const [code,entry] of Object.entries(raw.pending||{})){
   if(!event(entry)||code!==entry.identity+":"+entry.started||entry.ends<day||entry.ends>day+14)continue;
   const identity=resolve(entry.identity);
   clean.pending[identity+":"+entry.started]={identity,kind:entry.kind,started:bound(entry.started,day),ends:bound(entry.ends,day+14)};
  }
  for(const [id,entry] of Object.entries(raw.people||{}).slice(0,400)){
   const identity=resolve(id);
   if(identities.validId(identity))clean.people[identity]={next:bound(entry?.next,day+35)};
  }
  const referenced=new Set([...clean.history.map(entry=>entry.identity),...Object.values(clean.pending).map(entry=>entry.identity),...Object.keys(clean.people)]);
  identities.registry.repair(identityState(farm),[...referenced].filter(id=>!identityFor(farm,id))
   .map(id=>({record:{identity:id},key:"life-history:"+id,name:""})));
 }
 function clearIdentityMigration(farm){migrations.delete(farm);}
 function householdPerson(farm,id,seed){
  const existing=identityFor(farm,id);
  if(existing?.kind==="dependent")return existing;
  const member={};identities.registry.repair(identityState(farm),[{record:member,key:seed,name:"",kind:"dependent"}]);
  return identityFor(farm,member.identity);
 }
 function employeeName(farm,key,fallback="",onShift=false){
  if(onShift){
   const substitute=coverIdentity(farm,key),cover=extraStaff(farm,key);
   if(substitute)return employeeName(farm,substitute,workerAt(farm,substitute)?.name||rosterRow(farm,substitute)?.spec.name||fallback);
   if(cover)return displayName(cover.name,cover.identity,farm)||(cover===person(farm,key).agency?"Agency cover":SHIFTS[clock(farm).index].name+" cover");
  }
  const employee=person(farm,key);
  return employee.name?displayName(employee.name,employee.identity,farm):fallback;
 }
 function employeeWage(farm,key,base){return person(farm,key).baseWage||base;}
 function lifeProfile(farm,key){
  const who=person(farm,key),profile=identityFor(farm,who.identity)?.profile||identities.profileFor(who.identity||key);
  return {...profile,preference:profile.hours,...farm.operations.workforce.life.people[who.identity]};
 }
 function estateRequests(farm){
  const today=rules.dayNumber(farm.dayClock),rows=roster(farm);
  const byIdentity=new Map(rows.filter(row=>row.worker.hired).map(row=>[person(farm,row.key).identity,row]));
  return Object.entries(farm.operations.workforce.life.pending).flatMap(([code,entry])=>{
   const row=byIdentity.get(entry.identity);
   if(!row||entry.ends<today)return [];
   const spec=estateProject(entry.kind,row);
   return [{...entry,...spec,row,code,profile:lifeProfile(farm,row.key)}];
  });
 }
 function estateProject(kind,row){
  return ({
   garden:{name:"Shared garden project",detail:"Wants time and materials to organize a small garden club. Approval restores two morale points.",fee:360},
   community:{name:"Community afternoon",detail:"Wants to host a local team social. Approval restores two morale points and one fatigue point.",fee:480},
   study:{name:"Study time request",detail:"Wants a day off to explore another craft. Approval schedules paid leave tomorrow.",fee:0},
   mentoring:{name:"Mentoring project",detail:"Wants to mentor new staff off the production floor. Approval improves morale and records the project.",fee:290},
   project:{name:"Personal project",detail:"Wants time and materials for a project outside work. Approval restores two morale points and one fatigue point.",fee:320},
   retirement:{name:"Retirement discussion",detail:row.spec.name+" would like to retire. Agree only when ready to open the position.",fee:0}
  })[kind];
 }
 function progressEstate(farm,rows){
  const life=farm.operations.workforce.life,today=rules.dayNumber(farm.dayClock);
  if(today<(life.next||0)||farm.farmhouse<4)return false;
  life.next=today+5;
  for(const [id,item] of Object.entries(life.pending))if(item.ends<today)delete life.pending[id];
  if(Object.keys(life.pending).length>=3)return true;
  const roster=rows.filter(row=>{
   const who=person(farm,row.key),shifts=farm.operations.staff[row.key]?.shifts||0,profile=lifeProfile(farm,row.key);
   return row.worker.hired&&who.identity&&shifts>=(profile.interest==="retirement"?88:15)&&today>=(profile.next||0)&&
    !Object.values(life.pending).some(entry=>entry.identity===who.identity);
  });
  if(!roster.length)return true;
  const row=roster[identityHash("estate-life:"+today)%roster.length],identity=person(farm,row.key).identity,kind=lifeProfile(farm,row.key).interest;
  life.pending[identity+":"+today]={identity,kind,started:today,ends:today+10};
  return true;
 }
 function decideEstate(farm,code,choice){
  const entry=estateRequests(farm).find(item=>item.code===code);
  if(!entry||!["approve","defer","decline"].includes(choice))return failure("This discussion is no longer open.");
  const life=farm.operations.workforce.life,today=rules.dayNumber(farm.dayClock),record=person(farm,entry.row.key);
  const profile=life.people[entry.identity]??={};
  if(choice==="approve"){
   const blocked=costFailure(farm,entry.fee,entry.kind==="study"&&(reservedDuty(farm,entry.row.key,rules.dayEnd(farm.dayClock)+rules.WORKER_DAY_MS)||
    trainingUntil(farm,entry.row.key)>rules.dayEnd(farm.dayClock))?["Already booked for leave, training or relief"]:[]);
   if(blocked)return blocked;
   if(entry.kind==="retirement"){
    if(reservedDuty(farm,entry.row.key,rules.dayEnd(farm.dayClock)))return failure("Resolve the upcoming shift commitment first.");
    const result=entry.row.dismiss();if(!result.ok)return result;
    rules.prosperity.releasePension(farm,entry.identity);
   }else if(entry.kind==="study"){
    record.leaveFrom=rules.dayEnd(farm.dayClock);record.leaveUntil=record.leaveFrom+rules.WORKER_DAY_MS;
    record.restOnLeave=true;
   }else {
    rules.recordCoins(farm,-entry.fee,"expenses",{label:entry.name+" · "+entry.row.spec.name});
    changeMorale(farm,record,2);
    if(["community","project"].includes(entry.kind))record.fatigue=Math.max(0,(record.fatigue||0)-1);
   }
  }
  life.history.unshift({identity:entry.identity,kind:entry.kind,decision:choice,day:today});
  life.history.length=Math.min(64,life.history.length);
  profile.next=today+(choice==="defer"?12:35);
  delete life.pending[code];
  return success(entry.name+" · "+(choice==="approve"?"agreed":choice==="decline"?"declined":"deferred")+".");
 }
 // A position belongs to a built workplace. Its current shift can be
 // staffed by relief even when there is no permanent employee.
 function positionOpen(farm,key){
  if(key==="market")return Boolean(farm.market);
  if(key==="hauler")return rules.ownsCarrier(farm,3)&&farm.unlocked>=rules.HAULER.unlockAt;
  const [role,id]=key.split(":");
  switch(role){
   case "field":case "planter":case "relief":
    return rules.fieldOpened(farm,Number(id))&&(role==="relief"||farm.unlocked>=(role==="field"?rules.FIELD_WORKERS:rules.PLANTERS)[id].unlockAt);
   case "bakery":return bakeryPosition(farm,key);
   case "restaurant":return farm.restaurant?.built&&rules.restaurant.roleAvailable(farm,id);
   case "civic":return farm.neighborhood.open&&Boolean(farm.neighborhood.services[id]);
   case "reserve":return farm.farmhouse>=4&&Number(id)>=0&&Number(id)<reliefCapacity(farm);
   default:return false;
  }
 }
 function regularVacancy(farm,row){
  return Boolean(row&&!row.worker.hired&&positionOpen(farm,row.key));
 }
 function recruitOptions(farm,key,row=rosterRow(farm,key)){
  if(!regularVacancy(farm,row)||key!==row.key)return [];
  const site=department(key),bakery=root.SunpatchBakery;
  const skill=topics(farm,key)[0];
  const products=!bakery?[]:site==="bakery"&&key==="bakery:baker"?Object.keys(bakery.RECIPES).filter(id=>farm.bakery?.licenses[id]):
   site==="creamery"?["cream","butter",...bakery.FACILITIES.creamery.products.filter(id=>!["cream","butter"].includes(id)&&root.SunpatchCreameryCatalog?.unlocked(farm,id))]:bakery.FACILITIES[site]?.products||(key==="bakery:processor"?Object.keys(bakery.PROCESSING).filter(product=>farm.bakery?.factories[bakery.PROCESSING[product].facility].tier):[]);
  return [0,1].flatMap(index=>{
   const identity=offerIdentity(farm,candidateSlot(key,index));
   if(!identity)return [];
   const {name,profile}=identity,fee=row.spec.hirePrice+(index?Math.ceil(row.spec.hirePrice*.2):0);
   const wage=Math.ceil(row.spec.dailyWage*(index?1.18:1));
   const qualifications=products.slice(0,index?2:1);
   const previous=index?"Worked on a neighboring estate":"Seasonal work across two farms";
   const referral=index===1?roster(farm).find(other=>other.worker.hired&&other.key!==key&&qualifies(farm,other.key,key)):null;
   const minimum=index&&profile.negotiation==="flexible"?Math.ceil(row.spec.dailyWage*1.1):wage;
   return [{id:index,identity:identity.id,name,profile,previous,minimum,referral:referral?.spec?.name||"",fee,wage,experience:index?12:2,levels:{[skill]:index?2:1},qualifications,
    missing:products.filter(product=>!qualifications.includes(product)),strength:index?"Faster trained work and broader qualifications":"Lower hiring and payroll cost"}];
  });
 }
 function costFailure(farm,cost,reasons=[]){
  const quote=rules.affordability(farm,cost,reasons);
  if(quote.ok)return null;
  return {...failure([...reasons,...(quote.shortfall?[`${quote.shortfall.toLocaleString()} gold short${quote.reserve?" · Includes "+quote.reserve+" reserved for seeds":""}`]:[])].join(" · ")),shortfall:quote.shortfall};
 }
 function recruit(farm,key,index,home="",terms=""){
  const row=rosterRow(farm,key);
  if(!regularVacancy(farm,row))return failure(row?.worker.hired?"This position is already filled.":"This position requires an open workplace. Check its equipment and upgrades.");
  const candidate=recruitOptions(farm,key,row).find(option=>option.id===index);
  if(!candidate)return failure(identityUnavailable);
  if(terms==="negotiate")candidate.wage=candidate.minimum;
  if(terms==="referral"&&candidate.referral)candidate.fee=Math.max(candidate.fee-Math.ceil(candidate.fee*.12),rosterRow(farm,key).spec.hirePrice);
  if(terms==="development"&&!candidate.levels[topics(farm,key)[0]])return failure("This position has no role training available.");
  const housing=rules.neighborhood.applicant(farm,key,index,candidate.wage,home);
  const cash=costFailure(farm,candidate.fee+candidate.wage+housing.housingFee,housing.blockers);
  if(cash)return cash;
  let result;
  hiring.set(farm,candidateSlot(key,index));
  try{result=row.hire(housing.home);}finally{hiring.delete(farm);}
  if(!result.ok)return result;
  const fee=candidate.fee-row.spec.hirePrice,wage=candidate.wage-row.spec.dailyWage;
  if(fee)rules.recordCoins(farm,-fee,"expenses",{label:"Recruitment · "+candidate.name});
  if(wage)rules.recordCoins(farm,-wage,"wages",{label:"First-shift supplement · "+candidate.name});
  if(wage&&department(key)==="restaurant")rules.restaurant.reportWage(farm,wage);
  const who=farm.operations.workforce.people[key]??={};
  Object.assign(who,{name:candidate.name,experience:candidate.experience,
   baseWage:candidate.wage,hiredAt:Math.floor(farm.dayClock),levels:candidate.levels});
  if(terms==="development"){
   const today=rules.dayNumber(farm.dayClock),life=farm.operations.workforce.life;
   life.pending[who.identity+":"+today]={identity:who.identity,kind:"study",started:today,ends:today+10};
  }
  rules.neighborhood.unenroll(farm,who.identity);
  rules.neighborhood.enroll(farm,key,who,index,candidate.wage,housing.home).allowance=housing.allowance;
  if(housing.housingFee)rules.recordCoins(farm,-housing.housingFee,"expenses",{category:"housing",label:"Housing agreement · "+candidate.name});
  const worker=workerAt(farm,key);
  if(candidate.qualifications.length&&worker?.skills)worker.skills=candidate.qualifications;
  if(key.startsWith("civic:"))rules.neighborhood.reconcile(farm);
  return {...result,message:candidate.name+" hired as "+row.role+".",spent:candidate.fee+candidate.wage+housing.housingFee};
 }
 function noteAction(farm,key,label){
  if(!farm.operations.workforce.activity)return;
  const employee=coverIdentity(farm,key)||key,staff=extraStaff(farm,key);
  const actor=staff||person(farm,employee);
  farm.operations.workforce.activity[key]={at:Math.floor(farm.dayClock),label,employee,
   ...(actor.identity?{identity:actor.identity}:{}),name:actor.name?displayName(actor.name,actor.identity,farm):""};
  if(employee.startsWith("reserve:"))farm.operations.workforce.activity[employee]=farm.operations.workforce.activity[key];
 }
 const DUTY={working:"Working",waiting:"Waiting for work",blocked:"Blocked",training:"Training",leave:"On leave",
  rest:"Scheduled day off",offshift:"Off shift",closed:"Off shift",unpaid:"Blocked",covering:"Covering another station",available:"Vacancy",locked:"Locked",player:"Vacancy",unqualified:"Needs training",commute:"Delayed commute"};
 function employeeDuty(farm,key,manual="",row=rosterRow(farm,key),transport){
  const {bakery:state}=farm,bakery=root.SunpatchBakery,id=key.slice(7),site=department(key);
  const last=farm.operations.workforce.activity[key],matches=(state,reason,pending=0,requirement)=>
   ({state,label:DUTY[state]||state,reason,pending,last,requirement});
  if(!row)return matches("locked","");
  if(row.status==="commute"){
   const substitute=coverIdentity(farm,key),cover=extraStaff(farm,key);
   const arrival=commuteArrival(farm,substitute||key,farm.dayClock,substitute?person(farm,substitute):cover||person(farm,key));
   return matches("commute","Expected at "+clock(farm,arrival).text);
  }
  if(site==="market"){const work=root.SunpatchMarket.workerDuty(farm,farm.dayClock,manual==="market",key);
   return matches(work.state,work.reason||(work.state==="unpaid"?"Shift wage unpaid":""),work.pending,work.requirement);}
  if(key.startsWith("reserve:")&&row.status==="working")return matches(last?.at>farm.dayClock-12000&&last.label.includes("dispatch")?"working":"waiting",
   last?.at>farm.dayClock-12000&&last.label.includes("dispatch")?last.label:"On relief shift · unassigned. Select a date and role to check availability.");
  if(row.status!=="working")return matches(row.status,({unpaid:"Shift wage unpaid",closed:"Opens at 09:00",covering:reliefAssignment(farm,key)?
   "Relief assignment · "+(BUSINESS[department(reliefAssignment(farm,key))]||station(reliefAssignment(farm,key))):"Assigned to approved leave cover",unqualified:"Requires "+(key.startsWith("civic:")?SKILLS[topics(farm,key)[0]]+" level 1":"training")})[row.status]||"");
  if(site&&manual===site)return matches("blocked","Player is operating this station");
  if(site==="restaurant")return matches(farm.restaurant.claims[key.split(":")[1]]?.state==="working"?"working":"waiting",last?.label||"Restaurant service runs while the dining room is open.");
  if(site==="logistics")return matches(last?.at>farm.dayClock-12000?"working":"waiting",last?.label||"Waiting for compatible stock movements");
  if(site==="juicery"){
   const report=rules.juicery.duty(farm);
   return matches(report.kind==="working"?"working":report.kind==="manual"?"waiting":"blocked",report.message,0,report.requirement);
  }
  if(key.startsWith("bakery:")&&bakery.operatorIds().includes(id)){
   const work=bakery.operatorWork(farm,id,manual),job=Object.values(state.factories).flatMap(line=>line.jobs)
    .find(batch=>!batch.ready&&batch.operator?.name===bakery.staffName(farm,id));
   if(job)return matches("working","Processing "+bakery.qualificationName(job.product),Number(Boolean(work.ready)));
   return matches(work.ready?"working":/queue full|Available for delegated/i.test(work.reason)?"waiting":"blocked",work.reason,Number(Boolean(work.ready)),work.requirement);
  }
  if(site==="bakery"){
   const worker=extraStaff(farm,key)||row.worker;
   const orders=state.orders.filter(order=>bakery.canServe(farm,order.id));
   if(orders.length)return matches("working","Orders ready to serve",orders.length);
   if(id==="counter")return matches(state.orders.length?"blocked":"waiting",state.orders.length?"Waiting for baked goods":"No customers waiting");
   if(state.jobs.length)return matches("working","Ovens running",state.jobs.filter(job=>bakery.bakeStage(state,job).readyToTend||job.ready).length);
   const recipes=(worker.skills||[]).filter(product=>state.licenses[product]);
   const ready=recipes.filter(product=>bakery.canBake(farm,product,true));
   if(ready.length)return matches("working","Can start a bake",ready.length);
   if(!recipes.length)return matches("blocked","No licensed recipe qualification");
   const missing=bakery.recipeInputs(recipes[0]).find(input=>(rules.production.stock(farm,input.from)[input.id]||0)<input.qty);
   if(missing)return matches("blocked","Need "+missing.qty+" "+(rules.CROPS[missing.id]?.name||bakery.qualificationName(missing.id))+" for "+bakery.qualificationName(recipes[0]),0,
    {type:"resource",id:missing.id,from:missing.from,amount:missing.qty});
   return matches("blocked",!bakery.freeOvens(farm).length?"No working oven available":
    !bakery.hasProductSpace(farm,recipes[0])?"Finished rack full":"Insufficient bake funds");
  }
  if(site==="dairy"||site==="coop"){
   const {spec,pen,due,feedCount}=bakery.livestockInfo(farm,site);
   if(condition(farm,site).broken)return matches("blocked","Equipment needs repair",0,{type:"condition",id:site,amount:1});
   if(!pen.animals)return matches("waiting","No animals in this enclosure");
   if(id===site+"Hand"&&bakery.staffStatus(farm,site)==="working")return matches("working","Supporting the lead during feeding and collection");
   const room=rules.production.outputRooms(farm,spec.product);
   if(!room.storage&&!room.market)return matches("blocked","Pantry and market are full");
   if(pen.stored)return matches("working","Ready to collect "+spec.product,1);
   if(due)return matches("working","Animals are producing");
   if(spec.feed.every(crop=>bakery.feedStock(farm,crop)<feedCount))return matches("blocked","Need "+feedCount+" suitable feed");
   return matches("working","Feeding is available",1);
  }
  if(site==="transit")return matches("working","Operating Willow Lane Transit");
  if(key.startsWith("civic:")){
   const service=rules.neighborhood.serviceInfo(farm,key.slice(6),[]);
   return service?.available?matches("working","Running "+service.label):matches("blocked",service?.priority||"Service is unavailable");
  }
  if(key==="hauler"){
   const field=transport?.field;
   if(field===undefined)return matches("waiting","Collects from the field where your vehicle is parked");
   if(transport.driving||transport.parkedField!==field)return matches("blocked","Park the vehicle at the field to load");
   if(!rules.crateCount(farm,field))return matches("waiting","No produce in this field’s crate");
   return rules.crateLoadAmount(farm,field)?matches("working","Loading the parked vehicle",1):matches("blocked","Vehicle is full or unavailable");
  }

  const field=Number(key.split(":")[1]),start=rules.FIELDS[field]?.start??0,beds=farm.plots.slice(start,Math.min(start+rules.STARTER_TOTAL,farm.unlocked));
  if(key.startsWith("planter:")){
   const target=rules.planterTarget(farm,field);
   if(target)return matches("working","Empty beds ready",beds.filter(plot=>plot.phase==="empty").length);
   if(!(extraStaff(farm,key)?.crops||row.assignment).length)return matches("blocked","Choose crops to plant");
   return beds.some(plot=>plot.phase==="empty")?matches("blocked","Assigned seeds are locked or unaffordable"):matches("waiting","No empty beds");
  }
  const target=rules.fieldWorkerTarget(farm,field,Date.now(),key.startsWith("relief:"));
  if(target)return matches("working",target.action==="water"?"Beds need watering":"Harvest ready",1);
  return beds.some(plot=>plot.phase==="ready")?matches("blocked","Field crate is full"):matches("waiting","No crops ready for care");
 }
 function topics(farm,key){
  const required=roleTopics(farm,key);
  const site=department(key),civic=key.startsWith("civic:")?rules.neighborhood.SERVICES[key.slice(6)]:null;
  const useful=civic?[civic.skill,"customers"]:key.startsWith("reserve:")?Object.keys(SKILLS):
   site==="bakery"?["customers","safety","allergens","equipment"]:site==="market"?["customers","retail","logistics","safety"]:
   site==="logistics"?["logistics","equipment","crops","safety"]:["dairy","coop"].includes(site)?["animals","equipment","health","safety"]:
   site==="restaurant"?["customers","safety","allergens","equipment","retail","supervision"]:
   site||key==="bakery:processor"?["equipment","safety"]:key==="hauler"?["logistics","equipment"]:["crops","logistics","equipment"];
  const cross=["customers","retail","safety","allergens","equipment","animals","crops","logistics","supervision"];
  return [...new Set([...required,...useful,...cross])];
 }
 function levels(raw){
  return Object.fromEntries(Object.entries(raw||{}).filter(([key,value])=>
   Number.isSafeInteger(value)&&value>=1&&value<=3&&(Object.hasOwn(SKILLS,key)||
   Object.hasOwn(root.SunpatchBakery?.RECIPES||{},key)||Object.hasOwn(root.SunpatchBakery?.PROCESSING||{},key))));
 }
 function workerAt(farm,key){
  const [role,id]=(key||"").split(":");
  if(role==="bakery")return farm.bakery?.staff[id];
  if(role==="restaurant")return farm.restaurant?.staff[id];
  if(role==="market")return farm.market?.worker;
  if(role==="reserve")return farm.operations.workforce.reserve[id];
  if(role==="civic")return civicWorker(farm,id);
  if(role==="hauler")return farm.hauler;
  if(role==="planter")return farm.planters[id];
  if(role==="field")return farm.fieldWorkers[id];
  if(role==="relief")return farm.relief[id];
 }
 function onLeave(farm,key,now=farm.dayClock){
  const record=person(farm,key);
  return (record.leaveFrom||0)<=now&&record.leaveUntil>now;
 }
 function overlaps(from,until,record){
  return (record.leaveFrom||0)<until&&record.leaveUntil>from;
 }
 function bookingKey(key,index){return index?index+"|"+key:key;}
 function bookingPosition(value){
  const match=/^([12])\|(.+)$/.exec(value);
  return match?{index:Number(match[1]),key:match[2]}:{index:0,key:value};
 }
 function shiftInterval(date,index){
  const start=(date-1)*rules.WORKER_DAY_MS,hour=rules.WORKER_DAY_MS/24;
  return {from:start+[0,8,13][index]*hour,until:start+[8,13,24][index]*hour};
 }
 function bookingsOn(farm,date){
  const {bookings,rota}=farm.operations.workforce;
  return {...(rota.day===date?rota.slots:rota.day+1===date?rota.tomorrow:{}),...bookings[date]};
 }
 function bookedRelief(farm,key,date,index){
  const {bookings,rota}=farm.operations.workforce;
  return bookings[date]?.[bookingKey(key,index)]||(!index?(rota.day===date?rota.slots[key]:rota.day+1===date?rota.tomorrow[key]:""):"");
 }
 function reliefBookings(farm,employee,from=rules.dayNumber(farm.dayClock),to=from+6){
  const view=rosterView?.farm===farm?rosterView:null;
  const result=[];
  for(let date=from;date<=to;date++){
   if(!view){
    for(const [position,who] of Object.entries(bookingsOn(farm,date))){
     if(who===employee)result.push({date,...bookingPosition(position)});
    }
    continue;
   }
   view.bookings??=new Map();
   if(!view.bookings.has(date)){
    const byEmployee=new Map();
    for(const [position,who] of Object.entries(bookingsOn(farm,date))){
     if(!byEmployee.has(who))byEmployee.set(who,[]);
     byEmployee.get(who).push({date,...bookingPosition(position)});
    }
    view.bookings.set(date,byEmployee);
   }
   const bookings=view.bookings.get(date).get(employee);
   if(bookings)result.push(...bookings);
  }
  return result;
 }
 function coverIdentity(farm,key,now=farm.dayClock){
  if(key.startsWith("reserve:"))return "";
  const index=clock(farm,now).index,record=person(farm,key),date=rules.dayNumber(now);
  if(!index&&onLeave(farm,key,now)&&workerAt(farm,record.substitute)?.hired)return record.substitute;
  const relief=bookedRelief(farm,key,date,index);
  if(!relief||!slotAbsence(farm,key,date,index,now,true))return "";
  return reliefBlockers(farm,relief,key,date,index,now,true).length?"":relief;
 }
 function bookedBetween(farm,key,from,until){
  const start=rules.dayNumber(from),finish=Math.min(start+7,rules.dayNumber(until));
  return reliefBookings(farm,key,start,finish).some(booking=>{
   const time=shiftInterval(booking.date,booking.index);
   return time.from<until&&time.until>from;
  });
 }
 function reservedDuty(farm,key,until){
  return bookedBetween(farm,key,farm.dayClock,until)||reservedCover(farm,key,farm.dayClock,until)||overlaps(farm.dayClock,until,person(farm,key));
 }
 function currentTraining(farm,key){
  const extra=extraStaff(farm,key);
  const identity=coverIdentity(farm,key);
  return identity?person(farm,identity):extra||person(farm,key);
 }
 function proficiency(farm,key,topic){return currentTraining(farm,key).levels?.[topic]||0;}
 const isBakeryTraining=key=>key==="bakery:baker"||key==="bakery:counter";
 function bakeryTrainingTime(farm,key,study,index=0){
  const start=farm.dayClock;
  let remaining=study;
  for(let date=rules.dayNumber(start);date<rules.dayNumber(start)+30;date++){
   if(index===0&&scheduledRest(farm,key,date))continue;
   const {from,until}=shiftInterval(date,index),open=Math.max(start,from);
   if(open>=until)continue;
   const available=until-open;
   if(remaining<=available)return Math.ceil(open-start+remaining);
   remaining-=available;
  }
  return study;
 }
 function trainingBlockers(farm,key,duration,shift){
  const record=shift===undefined?person(farm,key):farm.operations.workforce.extra[key]?.[shift];
  if(shift!==undefined)return [record?.skillUntil>farm.dayClock||record?.teamTraining?.until>farm.dayClock||record?.suite?.until>farm.dayClock?"Training in progress":"",
   record?.until&&record.until<=farm.dayClock+duration?"Training would outlast this temporary booking":""].filter(Boolean);
  const booked=person(farm,key).overtimeDay;
  const evening=booked?(booked-1)*rules.WORKER_DAY_MS+rules.WORKER_DAY_MS/3:Infinity;
  const overtime=farm.dayClock<evening+rules.WORKER_DAY_MS*5/24&&farm.dayClock+duration>evening;
  return [trainingUntil(farm,key)>farm.dayClock||person(farm,key).teamTraining?.until>farm.dayClock?"Training in progress":"",
   overtime?"Training overlaps booked evening overtime":"",
   reservedDuty(farm,key,farm.dayClock+duration)?"Training overlaps approved leave or coverage":""].filter(Boolean);
 }
 function topicQuote(farm,key,topic,shift,destination=""){
  const row=rosterRow(farm,key);
  if(!(shift===undefined?row?.worker.hired:farm.operations.workforce.extra[key]?.[shift]?.hired)||!topics(farm,key).includes(topic))return null;
  const record=shift===undefined?person(farm,key):farm.operations.workforce.extra[key]?.[shift];
  if(!record)return null;
  const level=record.levels?.[topic]||0,limit=key.startsWith("civic:")&&topic===topics(farm,key)[0]?1:3;
  const study=isBakeryTraining(key)?rules.WORKER_DAY_MS*(3+level)/24:0;
  const duration=study?bakeryTrainingTime(farm,key,study,shift):60000+level*30000;
  const current=rules.business.metrics(farm,key,0,0,undefined,{record,shift});
  const next=rules.business.metrics(farm,key,0,0,undefined,{record,shift,topic});
  const qualification=key.startsWith("civic:")&&topic===topics(farm,key)[0]&&level===0;
  const cross=shift===undefined&&level===0?trainingRoles(farm,key,topic,destination):[];
  const foundation=level===0&&shift===undefined&&(topic==="safety"&&/^(reserve:|bakery:counter$)/.test(key)&&Object.keys(farm.bakery.licenses).length?
   "Unlocks training for licensed bakery recipes":topic==="equipment"&&/^(reserve:|bakery:(dairy|coop))/.test(key)?
   "Unlocks product training at installed workshops":"");
  const supervision=shift===undefined&&topic==="supervision"&&Boolean(department(key))&&!supervisorLevel(farm,key);
  const measuredBenefit=!["speed","risk","foodRisk"].every(metric=>current[metric]===next[metric]);
  return {level,limit,current,next,qualification,cross,foundation,supervision,measuredBenefit,price:Math.round((650+row.spec.dailyWage*3)*(1+level*.7)),duration,study,
   blockers:[level>=limit?"Fully trained":"",...trainingBlockers(farm,key,duration,shift)].filter(Boolean)};
 }
 function trainTopic(farm,key,topic,shift,{mentored=false}={}){
  const quote=topicQuote(farm,key,topic,shift);
  if(!quote)return failure("Choose an employee and a skill available to their role.");
  const price=mentored?rules.artisan.tuition(quote):quote.price;
  const blocked=costFailure(farm,price,quote.blockers);
  if(blocked)return blocked;
  const record=shift===undefined?(farm.operations.workforce.people[key]??={}):farm.operations.workforce.extra[key][shift];
  record.skill=topic;record.skillUntil=Math.floor(farm.dayClock)+quote.duration;
  spend(farm,price,{category:"training",label:SKILLS[topic]+(mentored?" · Player mentorship":"")});
  return success(SKILLS[topic]+" training started.");
 }
 function activeTraining(farm,key,shift){
  const bakery=root.SunpatchBakery,record=shift===undefined?person(farm,key):farm.operations.workforce.extra[key]?.[shift];
  const stats=farm.operations.staff[key],course=farm.business.courses[key];
  const result=[];
  const add=(name,level,next,until)=>{if(until>farm.dayClock)result.push({name,level,next,remaining:until-farm.dayClock});};
  if(shift===undefined){
   add("Work Practice",stats?.trained||0,stats?.trainingTarget,stats?.trainingUntil);
   if(course?.target&&course.until>farm.dayClock)add(rules.business.metrics(farm,key,0,0,person(farm,key).promotion||0).course+" course",course.level||0,course.target,course.until);
   if(record?.suite?.until>farm.dayClock)add(record.suite.name,0,1,record.suite.until);
  }
  if(record?.teamTraining?.until>farm.dayClock)add("Facility training · "+record.teamTraining.lessons.length+" courses",0,1,record.teamTraining.until);
  if(record?.skill){
   const topic=Object.hasOwn(SKILLS,record.skill);
   const worker=shift===undefined?workerAt(farm,key):record;
   const level=record.levels?.[record.skill]??Number(!topic&&(worker?.skills||[]).includes(record.skill));
   add(record.trainingProducts?.length?record.trainingProducts.length+" product qualifications":topic?SKILLS[record.skill]:bakery.qualificationName(record.skill),level,record.trainingLevel||level+1,record.skillUntil);
  }
  return result;
 }
 function restoreTeamTraining(raw){
  if(!raw||!Number.isFinite(raw.until)||!Array.isArray(raw.lessons))return {};
  const lessons=raw.lessons.filter(item=>item&&levels({[item.id]:item.level})[item.id]===item.level&&
   (Object.hasOwn(SKILLS,item.id)||Object.hasOwn(root.SunpatchBakery?.PROCESSING||{},item.id)||Object.hasOwn(root.SunpatchBakery?.RECIPES||{},item.id)))
   .filter((item,index,all)=>all.findIndex(other=>other.id===item.id)===index).map(({id,level})=>({id,level}));
  return lessons.length?{teamTraining:{until:bound(raw.until,1e12),lessons}}:{};
 }
 function finishTopics(farm,now=farm.dayClock){
  let changed=false;
  const {people,extra}=farm.operations.workforce;
  const completeTeamTraining=(record,worker)=>{
   if(!record.teamTraining||record.teamTraining.until>now)return;
   const values=record.levels??={};
   const products=[];
   for(const {id,level} of record.teamTraining.lessons){
    values[id]=Math.max(values[id]||0,level);
    if(!Object.hasOwn(SKILLS,id))products.push(id);
   }
   if(products.length){
    record.products=levelsForProducts([...(record.products||[]),...products]);
    if(worker)worker.skills=levelsForProducts([...(worker.skills||[]),...products]);
   }
   delete record.teamTraining;changed=true;
  };
  for(const key of Object.keys(people)){
   const record=people[key];
   if(record.teamTraining?.until<=now)completeTeamTraining(record,workerAt(farm,key));
  }
  for(const slots of Object.values(extra))for(const record of Object.values(slots))completeTeamTraining(record,record);
  for(const [key,record] of Object.entries(people))if(record.suite?.until<=now){
   const worker=workerAt(farm,key),values=record.levels??={};
   for(const product of levelsForProducts(record.suite.products)){
    values[product]=Math.max(1,values[product]||0);
    record.products=levelsForProducts([...(record.products||[]),product]);
    if(worker?.skills)worker.skills=levelsForProducts([...(worker.skills||[]),product]);
   }
   delete record.suite;changed=true;
  }
  for(const record of [...Object.values(people),...Object.values(extra).flatMap(slots=>Object.values(slots))]){
   if((Object.hasOwn(SKILLS,record.skill)||record.crossProduct===record.skill&&record.skill)&&record.skillUntil<=now){
    const values=record.levels??={};values[record.skill]=Math.min(3,(values[record.skill]||0)+1);
    if(record.crossProduct===record.skill){
     record.products=levelsForProducts([...(record.products||[]),record.skill]);
     const key=Object.keys(people).find(key=>people[key]===record),employee=key&&workerAt(farm,key);
     if(employee)employee.skills=levelsForProducts([...(employee.skills||[]),record.skill]);
     delete record.crossProduct;
    }
    delete record.skill;delete record.skillUntil;changed=true;
   }
  }
  return changed;
 }
 function station(key){return department(key)||(/^field:|^planter:|^relief:/.test(key)?"field:"+key.split(":")[1]:key);}
 function personalCoverage(farm){
  const rows=roster(farm),active=new Map();
  for(const [key,value] of Object.entries(farm.operations.workforce.personal)){
   const {from=0,until=value}=typeof value==="object"?value:{};
   if(from>farm.dayClock||until<=farm.dayClock||key.startsWith("civic:")&&clock(farm).index!==0)continue;
   const id=station(key),row=rows.find(row=>row.key===key);
   const field=id.startsWith("field:")?rules.FIELDS[Number(id.slice(6))]:null;
   const missing=rows.filter(candidate=>station(candidate.key)===id&&candidate.status!=="working");
   const employee=row||(missing.find(candidate=>candidate.worker.hired));
   const shift=clock(farm);
   const shiftEnd=rules.dayEnd(farm.dayClock)-rules.WORKER_DAY_MS*(shift.index===0?16:shift.index===1?11:0)/24;
   const roles=row?.role||missing.map(candidate=>candidate.role).join(", ")||"Station duties";
   active.set(id,{id,key,name:field?.name||BUSINESS[id]||row?.workplace||"Workshops",role:roles,
    reason:onLeave(farm,employee?.key||"")?"Approved leave":employee?.status==="training"?"Training":
     employee?.status==="unpaid"?"Shift wage unpaid":!employee?.worker.hired?"Unstaffed station":
     shift.index&&employee.status!=="working"?"No staff on this shift":"Player volunteered",
    employee:employee?.worker.hired?employee.spec.name:"",shift,until,shiftEnd});
  }
  return [...active.values()];
 }
 function personalStations(farm){
  return new Set(Object.entries(farm.operations.workforce.personal).flatMap(([key,value])=>{
   const {from=0,until=value}=typeof value==="object"?value:{};
   return from<=farm.dayClock&&until>farm.dayClock&&(!key.startsWith("civic:")||clock(farm).index===0)?[station(key)]:[];
  }));
 }
 function releasePersonal(farm,key){
  const records=farm.operations.workforce.personal;
  for(const id of Object.keys(records))if(station(id)===station(key))delete records[id];
  if(key.startsWith("civic:"))rules.neighborhood.reconcile(farm);
  return success("Personal coverage released.");
 }
 function personalCover(farm,key,until=rules.dayEnd(farm.dayClock)){
  if(!Object.hasOwn(BUSINESS,key)&&!roster(farm).some(row=>row.key===key))return failure("Unknown station.");
  if(personalStations(farm).has(station(key)))return releasePersonal(farm,key);
  if(key.startsWith("civic:")){
   if(clock(farm).index!==0)return failure("Willow Lane emergency cover is available during the day shift.");
   const service=rules.neighborhood.serviceInfo(farm,key.slice(6));
   if(!service.funded||!service.network)return failure(service.priority);
   if(service.onDuty)return failure("A qualified employee is already operating this service.");
   farm.operations.workforce.personal[key]=Math.min(until,rules.dayEnd(farm.dayClock)-rules.WORKER_DAY_MS*16/24);
   rules.neighborhood.reconcile(farm);
   return success("Emergency cover started. The service runs at half capacity through the day shift.");
  }
  farm.operations.workforce.personal[key]=until;
  return success("You volunteered for this station. Jobs remain manual.");
 }
 function leaveSubstitutions(farm,key){
  if(rosterView?.farm!==farm)return Object.keys(farm.operations.workforce.people).filter(id=>person(farm,id).substitute===key);
  if(!rosterView.borrowed){
   rosterView.borrowed=new Map();
   for(const [id,record] of Object.entries(farm.operations.workforce.people)){
    if(!record.substitute)continue;
    if(!rosterView.borrowed.has(record.substitute))rosterView.borrowed.set(record.substitute,[]);
    rosterView.borrowed.get(record.substitute).push(id);
   }
  }
  return rosterView.borrowed.get(key)||[];
 }
 function borrowedBy(farm,key,now=farm.dayClock){
  return leaveSubstitutions(farm,key).find(id=>onLeave(farm,id,now));
 }
 function reservedCover(farm,key,from,until){
  return leaveSubstitutions(farm,key).some(id=>overlaps(from,until,person(farm,id)));
 }
 function commutes(farm,key,record=person(farm,key)){
  return rules.neighborhood.householdFor(farm,record.identity)?.home==="commute";
 }
 function shiftStart(farm,now,index=clock(farm,now).index){
  return rules.dayEnd(now)-rules.WORKER_DAY_MS+[0,8,13][index]*rules.WORKER_DAY_MS/24;
 }
 function commuteArrival(farm,key,now=farm.dayClock,record=person(farm,key)){
  const arrival=rules.transit?.attendance(farm,key,record,now);
  if(arrival!==null&&arrival!==undefined)return arrival;
  if(clock(farm,now).index!==0||!farm.neighborhood.open||!commutes(farm,key,record))return 0;
  const start=shiftStart(farm,now);
  if((record.hiredAt??-1)>=start||now>=start+rules.WORKER_DAY_MS/60)return 0;
  return (rules.dayNumber(now)+identityHash(record.identity))%9===0?start+rules.WORKER_DAY_MS/60:0;
 }
 function overtimeBooked(farm,key,now=farm.dayClock){
  return person(farm,key).overtimeDay===rules.dayNumber(now);
 }
 function overtimePending(farm,key){
  const day=rules.dayNumber(farm.dayClock),booked=person(farm,key).overtimeDay;
  return booked>day||booked===day&&clock(farm).index!==2;
 }
 function overtimeQuote(farm,key,advance=false){
  const id=department(key),spec=key==="market"?root.SunpatchMarket?.MARKET_WORKER:root.SunpatchBakery?.STAFF[key.slice(7)];
  if(!id||!spec||!workerAt(farm,key)?.hired||opening(farm,id).level<1)return null;
  const current=rules.dayNumber(farm.dayClock),day=current+Number(advance);
  const dayStart=(day-1)*rules.WORKER_DAY_MS,from=dayStart+rules.WORKER_DAY_MS/3,until=dayStart+rules.WORKER_DAY_MS*13/24;
  const workforce=farm.operations.workforce,record=person(farm,key),slot=workforce.extra[key]?.[1];
  const fee=workforceWage(farm,key,payInfo(farm,key,spec.dailyWage).wage,1);
  const blockers=[
   !advance&&commutes(farm,key)?"Commuters must book evening overtime at least one day ahead":"",
   !advance&&farm.dayClock>=until?"The evening shift has ended":"",
   !advance&&workerAt(farm,key).paidUntil<=farm.dayClock?"The regular day shift must be paid first":"",
   overtimePending(farm,key)?"Evening overtime is already booked":"",
   !cooperates(farm,key)?"This employee is declining overtime until their employment concerns improve":"",
   farm.business.suspended[id]?"This workplace is paused":"",
   slot&&(!slot.until||slot.from<until&&slot.until>from)||bookingsOn(farm,day)[bookingKey(key,1)]?"This shift already has coverage":"",
   overlaps(dayStart,until,record)||reservedCover(farm,key,dayStart,until)?"Already on leave or booked to cover another role":"",
   trainingUntil(farm,key)>from||record.teamTraining?.until>from?"Training overlaps the evening shift":""
  ].filter(Boolean);
  return {fee,day,blockers};
 }
 function bookOvertime(farm,key,advance=false){
  const quote=overtimeQuote(farm,key,advance);
  if(!quote)return failure("Only an employee in a workplace with extended hours can cover the evening shift.");
  const blocked=costFailure(farm,quote.fee,quote.blockers);
  if(blocked)return blocked;
  rules.recordCoins(farm,-quote.fee,"wages",{category:"wages",label:"Evening overtime · "+BUSINESS[department(key)]});
  (farm.operations.workforce.people[key]??={}).overtimeDay=quote.day;
  return success("Evening overtime booked for Day "+quote.day+" · 17:00–22:00.");
 }
 function trainingUntil(farm,key){
  return Math.max(person(farm,key).skillUntil||0,person(farm,key).suite?.until||0,farm.operations.staff[key]?.trainingUntil||0,farm.business.courses[key]?.until||0);
 }
 function coverSuggestions(farm,key,from=farm.dayClock,until=rules.dayEnd(from)+rules.WORKER_DAY_MS){
  const rows=roster(farm),row=rows.find(row=>row.key===key),bakery=root.SunpatchBakery;
  if(!row?.worker.hired)return [];
  const target=department(key),site=bakery?.STAFF[key.slice(7)]?.facility;
  const free=other=>other.worker.hired&&other.key!==key&&cooperates(farm,other.key)&&(from>farm.dayClock||other.worker.paidUntil>farm.dayClock)&&
   Math.max(farm.operations.staff[other.key]?.trainingUntil||0,farm.business.courses[other.key]?.until||0)<=from&&!overlaps(from,until,person(farm,other.key))&&
   !(person(farm,other.key).teamTraining?.until>from)&&!(person(farm,other.key).skillUntil>from)&&!(person(farm,other.key).suite?.until>from)&&!reservedCover(farm,other.key,from,until);
  const regular=rules.business.metrics(farm,key).speed;
  const canArrive=other=>{
   if(!commutes(farm,other.key))return true;
   if(from<rules.dayEnd(farm.dayClock))return false;
   for(let day=from;day<until;day=rules.dayEnd(day)){
    if(commuteArrival(farm,other.key,day))return false;
   }
   return true;
  };
  return rows.filter(other=>free(other)&&canArrive(other)).flatMap(other=>{
   const relevant=site==="juicery"&&qualifies(farm,other.key,key)?["equipment"]:site?qualifiedProducts(farm,other.key).filter(skill=>bakery.PROCESSING[skill]?.facility===site):[];
   const qualified=qualifies(farm,other.key,key);
   const samePen=["dairy","coop"].includes(target)&&department(other.key)===target&&bakery.staffing(farm,target).required<2&&qualified;
   const fieldHarvest=/^(field|relief):/.test(key)&&/^(field|relief):/.test(other.key)&&station(other.key)===station(key)&&qualified;
   const dedicatedSpare=site&&relevant.length&&department(other.key)&&farm.business.suspended[department(other.key)]&&qualified;
   const freeFloater=site&&relevant.length&&other.key==="bakery:processor"&&qualified&&
    !Object.entries(bakery.FACILITIES).some(([facility,spec])=>facility!==site&&
     (other.assignment.some(skill=>spec.products.includes(skill))||farm.production.delegated[facility])&&
     farm.bakery.factories[facility].tier&&!farm.business.suspended[facility]&&
     !rows.some(day=>day.key!==key&&free(day)&&department(day.key)===facility&&(from>farm.dayClock||day.worker.paidUntil>farm.dayClock)&&
      (farm.production.delegated[facility]?[farm.production.delegated[facility].product]:other.assignment.filter(skill=>spec.products.includes(skill))).every(skill=>day.assignment.includes(skill))));
   const relief=other.key.startsWith("reserve:")&&qualifies(farm,other.key,key)&&
    !bookedBetween(farm,other.key,from,until)&&
    Array.from({length:Math.ceil((until-from)/rules.WORKER_DAY_MS)},(_,i)=>rules.dayNumber(from)+i)
     .every(day=>!scheduledRest(farm,other.key,day));
   if(!samePen&&!fieldHarvest&&!dedicatedSpare&&!freeFloater&&!relief)return [];
   if(Object.values(farm.operations.workforce.managers).some(manager=>manager.worker===other.key))return [];
   const efficiency=Math.round(100*regular/rules.business.metrics(farm,other.key).speed);
   return [{key:other.key,name:other.spec.name,workplace:other.workplace||"Workshops",relevant,
    missing:row.assignment.filter(skill=>!relevant.includes(skill)),local:!commutes(farm,other.key),availability:from>=rules.dayEnd(farm.dayClock)?"Available for the scheduled day shifts":"Available for same-day cover",efficiency}];
  }).sort((a,b)=>a.missing.length-b.missing.length||Number(b.local)-Number(a.local)||b.efficiency-a.efficiency);
 }
 function extraStaff(farm,key,now=farm.dayClock){
  const index=clock(farm,now).index,slot=farm.operations.workforce.extra[key]?.[index];
  if(slot?.until&&slot.from<=now&&slot.until>now)return slot;
  const borrower=coverIdentity(farm,key,now);
  if(borrower){
   const employee=workerAt(farm,borrower);
   return employee;
  }
  if(!index&&!onLeave(farm,key,now))return null;
  if(!index&&person(farm,key).agency)return person(farm,key).agency;
  const id=staffingSite(key);
  return id&&opening(farm,id,now).open&&slot&&!slot.until&&(!slot.fromDay||slot.fromDay<=rules.dayNumber(now))?slot:null;
 }
 function workforceWage(farm,key,base,shift=0){
  return Math.round(base*SHIFTS[shift].premium*(1+(person(farm,key).promotion||0)*.12)*(1+rules.prosperity.supplement(farm)));
 }
 function housingCompensation(farm,key,base){
  if(/^(shift|manager):/.test(key))return base;
  const supplement=Object.values(farm.operations.workforce.managers)
   .filter(manager=>manager.worker===key).reduce((sum,manager)=>sum+manager.wage,0);
  return workforceWage(farm,key,payInfo(farm,key,base).wage)+supplement;
 }
 function coverageQuote(farm,key,index){
  const row=rosterRow(farm,key),id=staffingSite(key);
  if(!id||!row||!positionOpen(farm,key)||!businessTier(farm,id)&&!extraHoursSite(farm,id)||!SHIFTS[index]||(!index&&!row.worker.hired))return null;
  const wage=Math.round(row.spec.dailyWage*SHIFTS[index].premium);
  const fee=row.spec.hirePrice,staff=farm.operations.workforce.extra[key]?.[index];
  const record=person(farm,key);
  const blockers=[index>0&&Object.entries(farm.operations.workforce.bookings).some(([date])=>Number(date)>=rules.dayNumber(farm.dayClock)&&bookedRelief(farm,key,Number(date),index))?"Release booked relief before filling this recurring shift":"",index===1&&overtimePending(farm,key)?"Evening overtime is already booked":"",staff||!index&&onLeave(farm,key)&&(record.agency||record.substitute)?"Position already filled":"",index>opening(farm,id).level?"Upgrade the operating hours first":"",
   index===0&&!(onLeave(farm,key))?"Day cover is only needed during approved leave":"",
   rules.housingUsed(farm)>=rules.housingCapacity(farm)?"No free bunk":""].filter(Boolean);
  const bakery=root.SunpatchBakery,skills=key.startsWith("bakery:")?bakery.qualifications(farm,key.slice(7)).slice():[];
  if(!skills.length){
   if(bakery?.FACILITIES[id])skills.push(bakery.FACILITIES[id].products[0]);
   else if(key==="bakery:baker")skills.push(...Object.keys(farm.bakery.licenses).slice(0,1));
  }
  if(key==="bakery:baker"&&!skills.length)blockers.push("License a recipe first");
  const slot="shift:"+key+"|"+index,offer=staff?null:offerIdentity(farm,slot);
  if(!staff&&!offer)blockers.push(identityUnavailable);
  return {wage,fee,blockers,skills,name:staff?.name||offer?.name||"",identity:staff?.identity||offer?.id,slot};
 }
 function hireCoverage(farm,key,index){
  const q=coverageQuote(farm,key,index);
  if(!q)return failure("This workplace has no eligible shift position.");
  const blocked=costFailure(farm,q.fee,q.blockers);
  if(blocked)return blocked;
  spend(farm,q.fee,{label:SHIFTS[index].name+" cover · "+key});
  const cover={name:q.name,identity:acceptIdentity(farm,q.slot).id,hired:true,paidUntil:0,nextAt:0,rotation:0,skills:q.skills,levels:{},certifications:roleTopics(farm,key),
   ...(key.startsWith("planter:")?{cursor:0,bedCursor:0}:{})};
  (farm.operations.workforce.extra[key]??={})[index]=cover;
  rules.neighborhood.enroll(farm,"shift:"+key+":"+index,cover,0,q.wage,"bunk",true);
  return success("Cover hired. Wages are charged when the shift starts.");
 }
 function dismissCoverage(farm,key,index){
  if(!farm.operations.workforce.extra[key]?.[index])return failure("No cover is hired.");
  rules.neighborhood.unenroll(farm,farm.operations.workforce.extra[key][index].identity);
  delete farm.operations.workforce.extra[key][index];
  return success("Shift cover released.");
 }
 function normalizeWorkforce(raw,farm,state,saveVersion=Infinity){
  if(!raw)return;
  state.workforce.identities=identities.registry.restore(raw.identities);
  const legacyFoodSafety=saveVersion<21||!raw.foodSafetyRevision,legacyQualifications=saveVersion<21||!raw.qualificationRevision;
  state.workforce.foodSafetyRevision=1;state.workforce.qualificationRevision=1;
  const bakery=root.SunpatchBakery,known=id=>Boolean(Object.hasOwn(SKILLS,id)||Object.hasOwn(bakery?.RECIPES||{},id)||Object.hasOwn(bakery?.PROCESSING||{},id));
  const restoredCertifications=(key,values,legacyRole="")=>{
   const result=Array.isArray(values)?values.filter(topic=>Object.hasOwn(SKILLS,topic)):[];
   if(legacyRole===key||legacyQualifications||legacyFoodSafety&&foodSafetyRequired(key))
    result.push(...roleTopics(farm,key));
   return [...new Set(result)];
  };
  for(const id of [...Object.keys(BUSINESS),"hauler",...rules.FIELDS.map((_,index)=>"field:"+index)])
   if(raw.hours?.[id]&&(businessTier(farm,id)||extraHoursSite(farm,id)))state.workforce.hours[id]=bound(raw.hours[id],2);
  for(const [id,worker] of Object.entries(raw.civic||{}))if(rules.neighborhood.SERVICES[id]?.skill&&farm.neighborhood.services[id]&&worker?.hired===true)
   state.workforce.civic[id]={hired:true,paidUntil:bound(worker.paidUntil,1e12)};
  farm.operations.workforce.civic=state.workforce.civic;
  for(const row of roster(farm)){

   const key=row.key,person=raw.people?.[key],civicSkill=key.startsWith("civic:")?rules.neighborhood.SERVICES[key.slice(6)].skill:"";
   if(person&&row.worker.hired){
    const certifications=restoredCertifications(key,person.certifications,person.roleCredential);
    state.workforce.people[key]={levels:levels(person.levels),certifications,...(person.fromDay?{fromDay:bound(person.fromDay,1e8)}:{}),...(workerAt(farm,person.substitute)?.hired?{substitute:person.substitute}:{}),promotion:bound(person.promotion,2),
    ...(Object.hasOwn(SCHEDULES,person.schedule)?{schedule:person.schedule,scheduleOffset:bound(person.scheduleOffset,6)}:{}),
    ...(Array.isArray(person.products)&&person.products.length?{products:levelsForProducts(person.products)}:{}),
    ...(person.crossProduct&&(Object.hasOwn(bakery?.PROCESSING||{},person.crossProduct)||Object.hasOwn(bakery?.RECIPES||{},person.crossProduct))?{crossProduct:person.crossProduct}:{}),morale:mood(person.morale),fatigue:bound(person.fatigue,6),
    lastReviewShift:bound(person.lastReviewShift,100000),leaveDenials:bound(person.leaveDenials,1000),
    promotionDelays:bound(person.promotionDelays,1000),serviceMoraleDay:bound(person.serviceMoraleDay,1e8),retentionSince:bound(person.retentionSince,1e8),leaveFrom:bound(person.leaveFrom,1e12),leaveUntil:bound(person.leaveUntil,1e12),
    ...(person.agency?.hired&&person.leaveUntil>farm.dayClock?{agency:{identity:typeof person.agency.identity==="string"?person.agency.identity.slice(0,80):"",name:typeof person.agency.name==="string"?person.agency.name.slice(0,60):"Agency cover",hired:true,paidUntil:bound(person.leaveUntil,1e12),
     nextAt:bound(person.agency.nextAt,1e12),rotation:bound(person.agency.rotation,100),
     skills:Array.isArray(person.agency.skills)?person.agency.skills.filter(known):[],levels:levels(person.agency.levels??(civicSkill?{[civicSkill]:1}:{})),
     certifications:restoredCertifications(key,person.agency.certifications,person.agency.roleCredential)}}:{}),
    ...(person.restOnLeave===true?{restOnLeave:true}:{}),
    ...(person.overtimeDay>=rules.dayNumber(farm.dayClock)&&person.overtimeDay<=rules.dayNumber(farm.dayClock)+1?{overtimeDay:bound(person.overtimeDay,1e8)}:{}),
    ...(Array.isArray(person.trainingProducts)?{trainingProducts:levelsForProducts(person.trainingProducts),trainingLevel:bound(person.trainingLevel,3)}:{}),...(known(person.skill)?{skillUntil:bound(person.skillUntil,1e12),skill:person.skill}:{}),
    ...restoreTeamTraining(person.teamTraining),
    ...(person.suite?.until>farm.dayClock&&Array.isArray(person.suite.products)?{suite:{
     id:typeof person.suite.id==="string"?person.suite.id.slice(0,80):"suite",
     name:typeof person.suite.name==="string"?person.suite.name.slice(0,80):"Production suite",
     products:levelsForProducts(person.suite.products),until:bound(person.suite.until,1e12)}}:{}),
    ...(typeof person.identity==="string"?{identity:person.identity.slice(0,80)}:{}),
    ...(typeof person.name==="string"?{name:person.name.slice(0,80)}:{}),
    experience:bound(person.experience,50),baseWage:bound(person.baseWage,5000),hiredAt:bound(person.hiredAt,1e12)};
   }
   const action=raw.activity?.[key];
   if(action&&typeof action.label==="string")state.workforce.activity[key]={at:bound(action.at,1e12),label:action.label.slice(0,100),
    employee:typeof action.employee==="string"?action.employee.slice(0,70):key,
    ...(identities.validId(action.identity)?{identity:action.identity}:{}),name:typeof action.name==="string"?action.name.slice(0,70):""};
   for(const index of [0,1,2]){
    const e=raw.extra?.[key]?.[index];
    if(e?.hired===true&&(e.until>farm.dayClock||!e.until&&staffingSite(key)&&(row.worker.hired||Number(index)>0)))(state.workforce.extra[key]??={})[index]={name:typeof e.name==="string"?e.name.slice(0,60):"",levels:levels(e.levels),...(e.fromDay?{fromDay:bound(e.fromDay,1e8)}:{}),
     ...restoreTeamTraining(e.teamTraining),certifications:restoredCertifications(key,e.certifications,e.roleCredential),...(typeof e.identity==="string"?{identity:e.identity.slice(0,80)}:{}),hired:true,paidUntil:bound(e.paidUntil,1e12),nextAt:bound(e.nextAt,1e12),rotation:bound(e.rotation,100),...(Array.isArray(e.trainingProducts)?{trainingProducts:levelsForProducts(e.trainingProducts),trainingLevel:bound(e.trainingLevel,3)}:{}),...(e.skillUntil&&known(e.skill)?{skillUntil:bound(e.skillUntil,1e12),skill:e.skill}:{}),skills:Array.isArray(e.skills)?[...new Set(e.skills.filter(known))]:[],
     ...(e.until>farm.dayClock?{from:bound(e.from,1e12),until:bound(e.until,1e12),
     ...(Array.isArray(e.crops)?{crops:e.crops.filter(id=>rules.hasCrop(farm,id)).slice(0,11)}:{})}:{}),
     ...(key.startsWith("planter:")?{cursor:bound(e.cursor,10),bedCursor:bound(e.bedCursor,5)}:{})};
   }
  }
  for(const [key,value] of Object.entries(raw.personal||{}).slice(0,50))if(Object.hasOwn(BUSINESS,key)||roster(farm).some(row=>row.key===key))
   state.workforce.personal[key]=typeof value==="object"&&value?{from:bound(value.from,1e12),until:bound(value.until,1e12)}:bound(value,1e12);
  for(const [key,value] of Object.entries(raw.inbox||{}).slice(0,180))state.workforce.inbox[key]=bound(value,1e8);
  state.workforce.managerHistory=(Array.isArray(raw.managerHistory)?raw.managerHistory:[]).filter(entry=>
   entry&&Object.hasOwn(BUSINESS,entry.site)&&typeof entry.identity==="string"&&typeof entry.name==="string").slice(0,32).map(entry=>({
    site:entry.site,identity:entry.identity.slice(0,80),name:entry.name.slice(0,60),hiredAt:bound(entry.hiredAt,1e12),
    endedAt:bound(entry.endedAt,1e12),shifts:bound(entry.shifts,100000),wage:bound(entry.wage,5000),levels:levels(entry.levels)}));
  for(const id of Object.keys(BUSINESS)){
   const manager=raw.managers?.[id];
   if(manager&&businessTier(farm,id)&&(!manager.worker||department(manager.worker)===id&&workerAt(farm,manager.worker)?.hired))
    state.workforce.managers[id]={worker:manager.worker||"",wage:bound(manager.wage,5000),paidUntil:bound(manager.paidUntil,1e12),
     name:typeof manager.name==="string"?manager.name.slice(0,60):"",
     identity:typeof manager.identity==="string"?manager.identity.slice(0,80):manager.worker||id+"#external:0",
     hiredAt:bound(manager.hiredAt,1e12),shifts:bound(manager.shifts,100000),experience:bound(manager.experience,50)||4,
     trainingUntil:bound(manager.trainingUntil,1e12),levels:Object.keys(levels(manager.levels)).length?levels(manager.levels):{supervision:1},
     qualifications:Array.isArray(manager.qualifications)?manager.qualifications.filter(known):[]};
   for(const key of [id,id+"-conflict"]){
    const entry=raw.observations?.[key];
    if(entry&&businessTier(farm,id)&&["shortage","equipment","qualification","staff","workload","blocked","conflict","inactivity","orders","storage","commute"].includes(entry.kind)&&
     typeof entry.message==="string"&&typeof entry.key==="string"){
     const req=entry.requirement;
     const requirement=req?.type==="qualification"&&typeof req.id==="string"&&Object.hasOwn(bakery?.STAFF||{},req.id?.slice(7))&&req.id?.startsWith("bakery:")?
      {type:"qualification",id:req.id,amount:1,...(known(req.product)?{product:req.product}:{})}:
      req?.type==="condition"&&(req.id===id||id==="bakery"&&/^oven:(?:[0-9]|1[0-9]|2[0-7])$/.test(req.id)&&Number(req.id.slice(5))<(bakery?.BAKERY_TIERS[farm.bakery.level]?.slots||0))?{type:"condition",id:req.id,amount:1}:
      req?.type==="resource"&&["market","pantry","reserve","juice-intake"].includes(req.from)&&rules.production.product(req.id)?
      {type:"resource",id:req.id,from:req.from,amount:bound(req.amount,100000),...(rules.production.GRADES.includes(req.grade)?{grade:req.grade}:{})}:undefined;
     state.workforce.observations[key]={kind:entry.kind,key:entry.key.slice(0,80),message:entry.message.slice(0,240),
      people:Array.isArray(entry.people)?entry.people.filter(name=>typeof name==="string").slice(0,4).map(name=>name.slice(0,60)):[],
      requirement,available:entry.available===undefined?undefined:bound(entry.available,1000000),required:bound(entry.required,1000000),checked:bound(entry.checked,1e12),
      elapsed:bound(entry.elapsed,rules.WORKER_DAY_MS),dismissed:entry.dismissed===true,threshold:bound(entry.threshold,60000),
      manager:typeof entry.manager==="string"?entry.manager.slice(0,70):"",since:bound(entry.since,1e12)};
    }
   }
  }
 }
 const OBSERVE_INTERVAL=2000,REPORT_DELAY=30000;
 const observationDelay=(level=1)=>REPORT_DELAY-5000*Math.max(0,level-1);
 function managerProfile(farm,id,manager=farm.operations.workforce.managers[id]){
  if(!manager)return null;
  const internal=manager.worker&&rosterRow(farm,manager.worker);
  return {...manager,shift:SHIFTS[0],workplace:BUSINESS[id],
   name:internal?internal.spec.name:displayName(manager.name,manager.identity,farm),
   experience:internal?(farm.operations.staff[manager.worker]?.shifts||0):manager.experience||4,
   levels:internal?{...person(farm,manager.worker).levels,supervision:supervisorLevel(farm,manager.worker)}:manager.levels||{supervision:1},
   qualifications:internal?internal.assignment:manager.qualifications||[],
   hiredAt:manager.hiredAt||0,shifts:manager.shifts||0};
 }
 function supervisorLevel(farm,key){return Math.max(person(farm,key).levels?.supervision||0,Number(person(farm,key).promotion>0));}
 function managerQuote(farm,id){
  const tier=Object.hasOwn(BUSINESS,id)?businessTier(farm,id):0;
  if(!tier)return null;
  const staff=roster(farm).filter(row=>department(row.key)===id&&row.worker.hired&&
   supervisorLevel(farm,row.key)>0).sort((a,b)=>
    (supervisorLevel(farm,b.key)-supervisorLevel(farm,a.key))||
    ((farm.operations.staff[b.key]?.shifts||0)-(farm.operations.staff[a.key]?.shifts||0)));
  const wage=180+35*tier,hire=1600+350*tier;
  const topic=id==="market"?"customers":id==="bakery"?"safety":["dairy","coop"].includes(id)?"animals":"equipment";
  const external=farm.operations.workforce.managers[id]?[]:[0,1].flatMap(index=>{
   const slot=candidateSlot("manager:"+id,index),candidate=offerIdentity(farm,slot);
   if(!candidate)return [];
   return [{key:"external:"+index,slot,name:candidate.name,identity:candidate.id,profile:candidate.profile,
   wage:Math.ceil(wage*(index?1.18:1)),fee:hire+(index?500:0),experience:index?12:4,
   levels:{supervision:index?2:1,...(index?{[topic]:2}:{})},qualifications:[],
   strength:index?"Flags operational problems sooner":"Lower hiring fee and payroll",
   missing:index?[]:[SKILLS[topic]]}];
  });
  return {wage,hire,candidates:staff,external};
 }
 function appointManager(farm,id,key=""){
  const quote=managerQuote(farm,id),managers=farm.operations.workforce.managers;
  if(!quote||managers[id])return failure("This workplace cannot appoint another manager.");
  const external=key.startsWith("external:")||!key?quote.external.find(candidate=>candidate.key===(key||"external:0")):null;
  const row=quote.candidates.find(row=>row.key===key);
  if(!external&&!row)return failure(key&&!key.startsWith("external:")?"Supervisory training is required.":identityUnavailable);
  if(row&&reservedDuty(farm,key,rules.dayEnd(farm.dayClock)))return failure("This employee already has leave or cover booked this shift.");
  const fee=external?.fee||0,wage=external?.wage||Math.ceil(employeeWage(farm,key,row.spec.dailyWage)*.25);
  const blocked=costFailure(farm,fee+wage);
  if(blocked)return blocked;
  const name=row?.spec.name||external.name,identity=row?person(farm,key).identity:acceptIdentity(farm,external.slot).id;
  if(fee)spend(farm,fee,{label:"Recruitment · "+name});
  rules.recordCoins(farm,-wage,"wages",{label:name+" · "+BUSINESS[id]+" supervision"});
  managers[id]={worker:row?key:"",identity,
   name,wage,paidUntil:rules.dayEnd(farm.dayClock),hiredAt:Math.floor(farm.dayClock),shifts:1,
   ...(external?{experience:external.experience,levels:external.levels,qualifications:external.qualifications}:{})};
  if(external){
   rules.neighborhood.enroll(farm,"manager:"+id,managers[id],0,wage,"commute");
  }
  rules.neighborhood.reconcile(farm);
  return success(name+" is now supervising "+BUSINESS[id]+".");
 }
 function managerCourse(farm,id){
  const profile=managerProfile(farm,id);
  if(!profile||profile.worker)return null;
  const level=profile.levels.supervision||1;
  return {level,price:700+level*450,duration:60000,delay:observationDelay(level),nextDelay:observationDelay(Math.min(3,level+1)),
   blockers:[...(level>=3?["Supervision is fully trained"]:[]),...(profile.trainingUntil>farm.dayClock?["Training in progress"]:[])]};
 }
 function trainManager(farm,id){
  const quote=managerCourse(farm,id);
  if(!quote)return failure("Use the employee’s role training for an internal supervisor.");
  const blocked=costFailure(farm,quote.price,quote.blockers);
  if(blocked)return blocked;
  farm.operations.workforce.managers[id].trainingUntil=Math.floor(farm.dayClock)+quote.duration;
  spend(farm,quote.price,{category:"training",label:managerProfile(farm,id).name+" · Supervision"});
  return success("Supervision training started.");
 }
 function releaseManager(farm,id){
  const managers=farm.operations.workforce.managers;
  if(!managers[id])return failure("No manager at this workplace.");
  const {identity,name,hiredAt,shifts,wage,levels}=managerProfile(farm,id);
  const history=farm.operations.workforce.managerHistory;
  history.unshift({site:id,identity,name,hiredAt,endedAt:Math.floor(farm.dayClock),shifts,wage,levels});
  history.length=Math.min(history.length,32);
  if(!managers[id].worker)rules.neighborhood.unenroll(farm,identity);
  delete managers[id];
  delete farm.operations.workforce.observations[id];
  delete farm.operations.workforce.observations[id+"-conflict"];
  rules.neighborhood.reconcile(farm);
  return success("Management duties released.");
 }
 function workplaceBlock(farm,id,rows,manual){
  const bakery=root.SunpatchBakery,building=farm.bakery,asset=assets(farm)[id];
  if(asset&&condition(farm,id).broken)return {kind:"equipment",message:id==="market"?"Market fixtures need repair. Service is slower.":"Equipment is broken. Inspect the workstation.",
   requirement:{type:"condition",id,amount:1}};
  const oven=id==="bakery"?Array.from({length:bakery.BAKERY_TIERS[building.level]?.slots||0},(_,i)=>"oven:"+i).find(key=>condition(farm,key).broken):null;
  if(oven)return {kind:"equipment",message:"Oven "+(Number(oven.slice(5))+1)+" is unavailable. Repair it to restore capacity.",requirement:{type:"condition",id:oven,amount:1}};
  const busy=rows.filter(row=>(farm.operations.staff[row.key]?.busyPrior||0)>=20&&
   farm.operations.staff[row.key]?.busyDay===rules.dayNumber(farm.dayClock)&&(farm.operations.staff[row.key]?.busyToday||0)>=20);
  if(farm.business.suspended[id])return null;
  if(id==="logistics")return rows.some(row=>row.status==="working")?null:{kind:"staff",message:"Dispatch office has no staff on duty."};
  if(id==="juicery"){
   const work=rules.juicery.duty(farm);
   if(work.kind==="manual")return null;
   const worker=rows[0];
   if(!worker||worker.status!=="working")return {kind:"staff",message:"The Juicery has no operator on duty."};
   if(work.kind==="working")return null;
   return {...work,people:[employeeName(farm,worker.key,worker.spec.name,true)]};
  }
  if(manual===id)return null;
  const duties=rows.map(row=>({row,duty:employeeDuty(farm,row.key,manual,row)}));
  const delayed=duties.find(({duty})=>duty.state==="commute");
  if(delayed)return {kind:"commute",threshold:1,message:delayed.row.role+" delayed by their commute. "+delayed.duty.reason+".",
   people:[employeeName(farm,delayed.row.key,delayed.row.spec.name,true)]};
  const stalled=duties.find(({duty})=>duty.state==="working"&&duty.pending>0);
  if(stalled)return {kind:"inactivity",message:`${stalled.duty.pending} eligible tasks waiting. Inspect the workstation and its staffing.`,
   people:[employeeName(farm,stalled.row.key,stalled.row.spec.name,true)],last:stalled.duty.last?.at??0};
  if(id==="market"){
   const market=root.SunpatchMarket,work=market.workerDuty(farm,farm.dayClock);
   const worker=rows[0];
   if(work.state==="blocked"&&work.orders)return {kind:"orders",message:"Customer orders are waiting. "+work.reason,requirement:work.requirement,
    available:work.stock,people:worker?[employeeName(farm,worker.key,worker.spec.name,true)]:[]};
   if((farm.market?.orders||[]).some(order=>market.canServe(farm,order.id))&&(!worker||worker.status!=="working"))
    return {kind:"orders",message:"Stocked customer orders are waiting. Staff the counter or serve manually."};
  }
  if(bakery.FACILITIES[id]){
   const jobs=building.factories[id].jobs;
   const blocked=jobs[0]?.ready?bakery.factoryCollectionBlockers(farm,id):[];
   if(blocked.length)return {kind:"storage",message:blocked.join(" · ")};
   const operator=bakery.operator(farm,id);
   if(operator){
    const work=bakery.operatorWork(farm,operator,manual);
    if(work.facility===id&&work.requirement?.type==="resource"&&!jobs.length)
     return {kind:"shortage",message:bakery.qualificationName(work.product)+" production is blocked.",requirement:work.requirement,people:[bakery.staffName(farm,operator)]};
    if(work.facility===id&&!work.ready&&!jobs.length&&work.reason!=="Queue full")
     return {kind:work.kind==="storage"?"storage":"blocked",message:work.reason,requirement:work.requirement,people:[bakery.staffName(farm,operator)]};
   }
   if(!operator){
    const trainee=rows.find(row=>row.worker.hired&&row.status==="working"&&!row.assignment.some(product=>bakery.FACILITIES[id].products.includes(product)));
    if(trainee)return {kind:"qualification",message:"The on-duty operator needs a qualification for this workshop.",
     requirement:{type:"qualification",id:trainee.key,amount:1,product:bakery.FACILITIES[id].products[0]}};
    return {kind:"staff",message:"No qualified operator is on duty. Review shift coverage."};
   }
  }else if(id==="bakery"&&bakery.staffStatus(farm,"baker")==="working"&&bakery.freeOvens(farm).length){
   const worker=extraStaff(farm,"bakery:baker")||building.staff.baker;
   const recipes=(worker.skills||[]).filter(product=>building.licenses[product]);
   if(recipes.length&&!recipes.some(product=>bakery.canBake(farm,product,true))){
    const recipe=recipes.find(product=>building.orders.some(order=>order.items[product]))||recipes[0];
    const missing=bakery.recipeInputs(recipe).find(item=>(rules.production.stock(farm,item.from)[item.id]||0)<item.qty);
    if(missing)return {kind:"shortage",message:bakery.qualificationName(recipe)+" production is blocked.",people:[bakery.staffName(farm,"baker")],
     requirement:{type:"resource",id:missing.id,from:missing.from,amount:missing.qty}};
    return {kind:"blocked",message:"Authorized recipes cannot start. Check bake fees and the finished rack."};
   }
   if(!recipes.length)return {kind:"qualification",message:"The current baker needs a licensed recipe qualification.",
    requirement:{type:"qualification",id:"bakery:baker",amount:1}};
  }else if(id==="dairy"||id==="coop"){
   const {spec,pen,tier,due,feedCount}=bakery.livestockInfo(farm,id),room=rules.production.outputRooms(farm,spec.product);
   if((pen.stored||pen.animals)&&!room.storage&&!room.market)return {kind:"storage",message:"Pantry and market are full. Sell or move stock."};
   if(rows.some(row=>row.status==="working")&&pen.animals&&!due&&pen.stored<tier.capacity&&spec.feed.every(crop=>bakery.feedStock(farm,crop)<feedCount)){
    const crop=spec.feed.reduce((best,next)=>bakery.feedStock(farm,next)>bakery.feedStock(farm,best)?next:best);
    return {kind:"shortage",message:bakery.qualificationName(spec.product)+" production is waiting for feed.",available:bakery.feedStock(farm,crop),required:feedCount,
     requirement:{type:"resource",id:crop,from:"market",amount:feedCount}};
   }
  }
  const required=["bakery","dairy","coop"].includes(id)?bakery.staffing(farm,id).required:1;
  const working=rows.filter(row=>row.status==="working").length;
  if(working<required)return {kind:"staff",message:`${working} / ${required} on shift. Review vacancies, training or approved leave.`};
  const repeated=rows.find(row=>farm.business.reports.filter(report=>report.worker===row.key&&report.serious&&rules.dayNumber(farm.dayClock)-report.day<=7).length>=2);
  if(repeated)return {kind:"staff",message:"Repeated serious incidents. Review training, reassignment or employment in the incident history.",people:[repeated.spec.name]};
  if(required>1){
   const reluctant=rows.filter(row=>{
    const state=wellbeing(farm,row.key);
    return row.status==="working"&&!state.cooperation&&state.outage?.days>=3;
   });
   if(reluctant.length>=2)return {kind:"conflict",people:reluctant.map(row=>row.spec.name),
    message:"Several staff are declining extra cover during a Willow Lane outage. Restore affected services or arrange relief before approving overlapping leave."};
  }
  if(busy.length){
   const promotion=busy.some(row=>{
    const level=person(farm,row.key).promotion||0;
    return level<2&&(farm.operations.staff[row.key]?.shifts||0)>=12+8*level;
   });
   return {kind:"workload",message:"High workload on consecutive shifts. "+(promotion?
    "Review a promotion or add coverage.":"Review training or add coverage."),people:busy.map(row=>row.spec.name)};
  }
  return null;
 }
 function managerTick(farm,manual=""){
  const changed=tickRota(farm);
  return withRoster(farm,()=>reviewWorkplaces(farm,manual,changed));
 }
 function reviewWorkplaces(farm,manual,changed){
  const {managers,observations}=farm.operations.workforce,now=Math.floor(farm.dayClock);
  const rows=roster(farm);
  if(progressDevelopment(farm,rows))changed=true;
  if(progressEstate(farm,rows))changed=true;
  const findings={};
  const shift=clock(farm).index;
  for(const id of Object.keys(BUSINESS)){
   if(!businessTier(farm,id))continue;
   const manager=managers[id],supervisor=manager?.worker?rosterRow(farm,manager.worker):null;
   if(manager?.worker&&!supervisor?.worker.hired){releaseManager(farm,id);changed=true;}
   if(manager?.trainingUntil&&manager.trainingUntil<=now){
    (manager.levels??={}).supervision=Math.min(3,(manager.levels.supervision||1)+1);
    manager.trainingUntil=0;changed=true;
   }
   const managerWage=manager&&Math.round(manager.wage*(1+rules.prosperity.supplement(farm)));
   if(manager&&!shift&&manager.paidUntil<=now&&(!manager.worker||supervisor?.status==="working")&&farm.coins>=managerWage+rules.seedReserve(farm)){
    const profile=managerProfile(farm,id);
    rules.recordCoins(farm,-managerWage,"wages",{employee:profile.identity,label:profile.name+" · "+BUSINESS[id]+" supervision"});
    manager.paidUntil=rules.dayEnd(now);manager.shifts=(manager.shifts||0)+1;changed=true;
   }
   const profile=!shift&&managers[id]?.paidUntil>now&&!(manager.trainingUntil>now)&&(!manager.worker||supervisor?.status==="working")?managerProfile(farm,id):null;
   const open=opening(farm,id).open;
   const crew=departmentRows(farm,id).filter(row=>row.worker.hired||extraStaff(farm,row.key));
   const finding=workplaceBlock(farm,id,crew,manual);
   if(!finding||!open&&finding.kind!=="equipment")continue;
    if(["storage","shortage"].includes(finding.kind)&&rules.logistics.canResolve(farm,id,finding))continue;
   if(!profile&&!["equipment","shortage","qualification","orders","storage","inactivity","commute"].includes(finding.kind)&&
     !(finding.kind==="staff"&&crew.length))continue;
   if(finding){finding.manager=profile?.name||(manager?managerProfile(farm,id)?.name+" · Farm monitoring while manager is off duty":"Farm monitoring");
    finding.threshold=finding.threshold||(finding.kind==="equipment"?1:observationDelay(profile?.levels.supervision||1));
   }
   if(finding){
    findings[id]=finding;
    const {requirement}=finding;
    // Report a shared-input scheduling conflict when another employee has already committed that input.
    if(finding.kind==="shortage"){
     const stockId=requirement.from+":"+requirement.id;
     const competing=Object.keys(BUSINESS).filter(site=>site!==id).flatMap(site=>{
      const jobs=site==="bakery"?farm.bakery.jobs:farm.bakery.factories[site]?.jobs||[];
      return jobs.filter(job=>job.operator?.inputs.includes(stockId)).map(job=>({site,name:job.operator.name}));
     }).find(job=>!finding.people?.includes(job.name));
     if(competing&&finding.people?.length)findings[id+"-conflict"]={kind:"conflict",requirement,available:finding.available,required:finding.required,
      manager:finding.manager,threshold:finding.threshold,people:[...finding.people,competing.name],message:`${BUSINESS[id]} is waiting while ${BUSINESS[competing.site]} has the same stock committed. Review production priorities or move stock.`};
    }
   }
  }
  for(const [id,entry] of Object.entries(findings)){
   const old=observations[id],key=entry.kind+"|"+(entry.requirement?.id||"")+(entry.last===undefined?"":"|"+entry.last);
   const same=old?.key===key,threshold=entry.threshold||REPORT_DELAY;
   const elapsed=same?old.elapsed+Math.min(OBSERVE_INTERVAL,Math.max(0,now-old.checked)):threshold===1?threshold:0;
   if(!same||old.elapsed<threshold&&elapsed>=threshold)changed=true;
   observations[id]={...entry,key,elapsed,checked:now,since:same?(old.since||Math.max(0,now-old.elapsed)):now,dismissed:same&&old.dismissed};
  }
  for(const id of Object.keys(observations))if(!findings[id]){
   const workplace=id.replace(/-conflict$/,""),entry=observations[id];
   if(workplace===manual&&entry.kind!=="equipment"){delete observations[id];changed=true;continue;}
   if(entry.elapsed>=entry.threshold&&!Object.hasOwn(farm.operations.workforce.daily.open,"manager:"+id+":"+entry.key))rules.notifications?.record(farm,entry.kind==="equipment"?"maintenance":"production",
    BUSINESS[workplace]||workplace,"resolved:manager:"+id+":"+entry.key,"Resolved · "+entry.message,1,{once:true});
   delete observations[id];changed=true;
  }
  return changed;
 }
 function reportStock(farm,workplace,req){
  if(["coop","dairy"].includes(workplace)&&root.SunpatchBakery.LIVESTOCK[workplace].feed.includes(req.id))
   return Math.max(...root.SunpatchBakery.LIVESTOCK[workplace].feed.map(id=>root.SunpatchBakery.feedStock(farm,id)));
  if(workplace==="market"&&req.from==="market")return root.SunpatchMarket.stockForOrder(farm,req.id,req.grade);
  return req.grade?rules.production.sum(rules.production.allocate(rules.production.grades(farm,req.from,req.id),Infinity,req.grade)):
   rules.production.stock(farm,req.from)?.[req.id]||0;
 }
 function managerReports(farm,id="",includeRead=false){
  const source=farm.operations.workforce.observations;
  if(!Object.keys(source).length)return [];
  return withRoster(farm,()=>{
   const sightings=new Map();
   return Object.entries(source).flatMap(([key,entry])=>{
    const workplace=key.replace(/-conflict$/,"");
    if(!includeRead&&entry.dismissed||entry.elapsed<(entry.threshold||REPORT_DELAY)||id&&id!==workplace||
     !businessTier(farm,workplace)||entry.kind!=="equipment"&&!opening(farm,workplace).open)return [];
    const req=entry.requirement;
    const available=req?.type==="resource"?reportStock(farm,workplace,req):0;
    if(req?.type==="resource"&&available>=req.amount)return [];
    if(key.endsWith("-conflict")&&source[workplace]?.requirement?.type==="resource")return [];
    if(!sightings.has(workplace)){
     const crew=departmentRows(farm,workplace).filter(row=>row.worker.hired||extraStaff(farm,row.key));
     sightings.set(workplace,workplaceBlock(farm,workplace,crew,""));
    }
    const current=sightings.get(workplace);
    if(!current||current.kind!==entry.kind||current.requirement?.id!==req?.id||
     current.last!==entry.last&&entry.kind==="inactivity")return [];
    const conflict=source[workplace+"-conflict"],people=[...new Set([...(entry.people||[]),...(req?.type==="resource"?conflict?.people||[]:[])])];
    return [{...entry,people,conflict:conflict?.message,id:key,workplace,available,required:entry.required||req?.amount||0,manager:entry.manager||managerProfile(farm,workplace)?.name||"Farm monitoring"}];
   });
  });
 }
 function reportAction(farm,report){
  const req=report.requirement,site=report.workplace;
  if(req?.type==="resource"){
   const pen=["coop","dairy"].includes(site)&&root.SunpatchBakery.LIVESTOCK[site].feed.includes(req.id)?site:null;
   return {type:"resource",label:pen?"Find suitable feed":"Find missing stock",pen};
  }
  if(req?.type==="condition"||report.kind==="equipment")return {type:"office",tab:"service",id:req?.id||site,label:"Repair or service equipment"};
  if(req?.type==="qualification")return {type:"office",tab:"training",id:req.id,label:"Review qualification training"};
  if(report.kind==="staff"||report.kind==="commute")return {type:"staffing",label:"Review staffing and cover"};
  if(report.kind==="blocked"&&/funds/i.test(report.message))return {type:"office",tab:"finance",id:"",label:"Review operating cash"};
  if(report.kind==="blocked"&&farm.business.suspended[site])return {type:"resume",label:"Resume production"};
  if(report.kind==="storage")return {type:"office",tab:"logistics",id:site,label:"Open storage and transfers"};
  if(report.kind==="orders")return {type:"station",label:"Open sales counter"};
  return {type:"station",label:"Inspect workstation"};
 }
 function dismissReport(farm,id){
  const entry=farm.operations.workforce.observations[id];
  if(!entry||!managerReports(farm,"",true).some(report=>report.id===id))return success("No active report.");
  entry.dismissed=true;
  const item=briefing(farm).find(item=>item.key==="manager:"+id+":"+entry.key);
  if(item)farm.operations.workforce.daily.seen[item.key]=item.rank;
  return success("Report marked read. It stays on the checklist while the issue is open.");
 }
 function uncovered(farm,includePersonal=false){
  return withRoster(farm,()=>{
   const snapshot=staffingSnapshot(farm);
   const gaps=snapshot.gaps??=buildGaps(farm,snapshot);
   return includePersonal?gaps:(snapshot.uncovered??=gaps.filter(slot=>slot.state==="uncovered"));
  });
 }
 function buildGaps(farm,snapshot){
  const {current,today,stations}=snapshot;
  return stations.flatMap(row=>{
   if(department(row.key)==="restaurant"&&!row.worker.hired&&
    !(farm.restaurant.staff.manager.hired&&["restaurant:chef","restaurant:server","restaurant:dishwasher"].includes(row.key)))return [];
   const max=snapshot.hours.get(row.key);
   return SHIFTS.slice(0,max+1).flatMap((_,index)=>{
    const date=today+Number(index<current);
    const slot=staffingEntry(row,cachedCoverageSlot(farm,snapshot,row,date,index));
    if(slot.state==="uncovered")return [slot];
    return slot.name==="Player cover"?[{...slot,reason:"Player covering"}]:[];
   });
  });
 }

 function briefing(farm,{detailed=true}={}){
  return withRoster(farm,()=>{
   const rows=roster(farm);
   return rules.neighborhood.withSnapshot(farm,()=>buildBriefing(farm,rows,detailed),rows);
  });
 }
 function buildBriefing(farm,rows,detailed){
  const today=rules.dayNumber(farm.dayClock),items=[];
  const add=(key,rank,title,detail,tab,id,action,cost)=>items.push({key,rank,title,detail,tab,id,action,cost});
  for(const request of rules.neighborhood.communityRequests(farm)){
   if(request.serviceBlocks.length||request.capacity.length||!(request.kind==="split"?request.divided?.options.length:request.options.length))continue;
   const home=request.options[0],available=home&&!request.capacity.length;
   add("housing-request:"+request.code,1,request.entry.row.spec.name+" · Housing preference",
    available?(farm.neighborhood.administrator?"Administrator recommends ":"Suitable vacancy at ")+home.name+".":"A voluntary housing change is awaiting review.",
    "requests",request.code,"Review housing request");
  }
  if(Object.values(farm.operations.workforce.reserve).some(worker=>worker.hired)||rows.some(row=>row.worker.hired&&["three","four","five"].includes(schedule(farm,row.key)))){
   const snapshot=staffingSnapshot(farm);
   for(const row of snapshot.stations){
    const slot=cachedCoverageSlot(farm,snapshot,row,today+1,0);
    if(slot.state==="uncovered"&&slot.reason!=="Vacancy")add("rota:"+row.key,2,row.workplace+" · Tomorrow’s day shift",row.role+" · "+slot.reason,
     "gap",row.key+"|"+(today+1)+"|0","Review coverage");
   }
  }
  for(const request of estateRequests(farm).filter(entry=>estateApprovalReady(farm,entry)))add("resident:"+request.code,request.kind==="retirement"?1:2,
   request.row.spec.name+" · "+request.name,request.detail,"requests",request.code,"Review request",request.fee);
  const dispatchReports=rules.logistics.reports(farm);
  items.push(...dispatchReports);
  for(const report of rules.neighborhood.administratorReports(farm,rows))
   add(report.key,report.rank,report.title,report.detail,report.tab,report.target,"Review Willow Lane",report.cost);
  for(const entry of rules.neighborhood.active(farm,rows)){
   const issue=rules.neighborhood.retention(farm,entry,rows),name=entry.row.spec.name;
   if(issue.housing.length||issue.privacy){
    const {home,construction}=detailed?rules.neighborhood.housingAdvice(farm,entry,rows):{};
    const quote=construction&&rules.neighborhood.homeQuote(farm,construction);
    add("move:"+entry.id,issue.privacy?3:today>=issue.deadline?0:1,name+" · Housing assignment",
     (issue.housing.join(" · ")||"Would prefer a private home. No work penalty.")+
      (issue.housing.length?" · Work may take 8% longer from Day "+issue.deadline+".":"")+
      (home?" Suitable vacancy at "+home.name+".":""),
     "neighborhood",entry.id,home?"Review move":"Find housing",quote&&!home?quote.price:undefined);
   }
   if(issue.essentialServices.length){
    const service=issue.essentialServices[0],quote=rules.neighborhood.serviceQuote(farm,service);
    add("services:"+entry.id,today>=issue.deadline?0:1,name+" · Essential services",
     issue.essential.filter(message=>!issue.housing.includes(message)).join(" · ")+" · Work may take 8% longer from Day "+issue.deadline+".",
     "neighborhood",entry.id,"Review service needs",quote&&!farm.neighborhood.services[service]?quote.price:undefined);
   }
  }
  for(const report of managerReports(farm,"",true)){
   // Equipment already has an actionable service notice and checklist item.
   if(report.kind==="commute")continue;
   if(report.kind==="storage"&&dispatchReports.some(item=>item.id===report.workplace))continue;
   if(report.kind==="equipment"&&rules.business.alertInfo(farm,report.requirement?.id||report.workplace))continue;
   const urgent=report.kind==="equipment"||(["orders","inactivity","storage","shortage"].includes(report.kind)&&report.elapsed>=120000);
   add("manager:"+report.id+":"+report.key,urgent?0:1,BUSINESS[report.workplace]+" · "+report.manager,
    report.message,"reports",report.id,"Review manager report");
  }
  for(const asset of Object.keys(assets(farm))){
   if(farm.neighborhood.administrator&&asset.startsWith("civic:"))continue;
   const alert=rules.business.alertInfo(farm,asset);
   if(alert)add("service:"+asset,alert.stage>=3?0:alert.stage===2?1:3,alert.name+" · "+alert.label,
    alert.consequence,"service",asset,alert.broken?"Review repair":"Review service",alert.service);
  }
  for(const row of rows){
   const record=person(farm,row.key);
   if(row.worker.hired&&record.retentionSince)add("retention:"+row.key,0,row.spec.name+" · At risk of leaving",
    (wellbeing(farm,row.key).reasons.join(" · ")||"Persistent employment concerns")+" · Review requests before Day "+(record.retentionSince+10)+".",
    "requests","","Review staff requests");
  }
  for(const request of requests(farm).filter(request=>approvalReady(farm,request)))add("request:"+request.code,1,request.employee+" · "+request.label,
   request.description||(request.kind==="promote"?"Review the wage, action time and reliability changes.":""),"requests",request.code,"Review request");
  for(const entry of uncovered(farm).filter(row=>row.current&&row.reason!=="Vacancy")){
   const commuting=entry.reason==="Delayed commute";
   const row=commuting?rows.find(row=>row.key===entry.key):null;
   add("gap:"+entry.key+":"+entry.index,commuting?2:1,entry.workplace+" · "+entry.role,
    entry.reason+" · "+(row?employeeDuty(farm,entry.key,"",row).reason:entry.shift.label),"gaps",entry.place,
    commuting?"View staffing":"Arrange cover");
  }
  for(const loan of farm.business.loans.filter(loan=>loan.overdue||loan.due<=today+1))
   add("loan:"+loan.id,loan.overdue?0:2,loan.overdue?"Payment overdue":"Payment due Day "+loan.due,
    "Review payment or restructuring in Finance.","finance",loan.id,"Review payment",Math.min(loan.payment,loan.balance));
  for(const report of farm.business.reports.filter(item=>!item.resolution)){
   const info=rules.business.incidentQuote(farm,report.id);
   if(info)add("incident:"+report.id,report.serious||report.estate?0:1,info.department+" · Incident",info.issue+
     " · Reputation affected from Day "+info.reputationDay+".","incidents",String(report.id),"Review settlement",info.amount);
  }
  for(const id of Object.keys(farm.production.standards)){
   const cert=rules.production.certification(farm,id);
   if(cert.grace||cert.active&&cert.renewalDay<=today)
    add("standard:"+id,cert.grace?1:2,cert.name+" · Renewal",
     cert.grace?"Grace period ends Day "+cert.graceDay+".":"Certificate expires Day "+cert.until+".",
     "standards",id,"Review renewal",cert.fee);
  }
  for(const order of [farm.production.commercial?.order].filter(order=>order?.accepted)){
   const juice=Object.keys(order.items).find(id=>rules.production.PRODUCTS[id]?.color&&rules.production.contractLine(farm,order,id).missing);
   const detail=juice?"Qualifying "+rules.production.product(juice).name.toLowerCase()+" is still needed in Market. Delivery before dawn Day "+order.due+".":
    "Delivery before dawn Day "+order.due+".";
   add("contract:active",order.due<=today+1?1:2,order.name,detail,"contracts","","Review delivery");
  }
  return items.sort((a,b)=>a.rank-b.rank);
 }
 function trackBriefing(farm,items){
  const journal=farm.operations.workforce.daily,day=rules.dayNumber(farm.dayClock);
  const open=Object.fromEntries(items.map(item=>[item.key,item.title]));
  const newDay=journal.day!==day;
  if(newDay){journal.day=day;journal.resolved=[];}
  const resolved=Object.entries(journal.open).filter(([key])=>!Object.hasOwn(open,key));
  const changed=newDay||resolved.length>0||Object.entries(open).some(([key,title])=>journal.open[key]!==title);
  if(!changed)return false;
  rules.notifications?.observe(farm,items,journal.open);
  journal.resolved.push(...resolved.map(([,title])=>title));
  journal.resolved=journal.resolved.slice(-40);
  for(const [key] of resolved)delete journal.seen[key];
  journal.open=open;
  return true;
 }
 function readBriefing(farm,items){
  trackBriefing(farm,items);
  farm.operations.workforce.daily.briefed=rules.dayNumber(farm.dayClock);
  for(const item of items)farm.operations.workforce.daily.seen[item.key]=item.rank;
 }
 function unreadBriefing(farm,items){
  const seen=farm.operations.workforce.daily.seen;
  return items.filter(item=>item.rank<3&&(!Object.hasOwn(seen,item.key)||item.rank<seen[item.key]));
 }
 function routinePrice(id,level){
  return ({market:440,trailers:420,irrigation:240,dairy:620,coop:440}[id]||0)+
   ({market:240,trailers:240,irrigation:160,dairy:200,coop:180}[id]||0)*level;
 }
 function assets(farm){
  const result={};
  const add=(id,name,price)=>{result[id]={id,name,price};};
  if(farm.farmhouse)add("house","Farmhouse & bunks",600);
  if(farm.market?.tier)add("market","Market fixtures",routinePrice("market",farm.market.tier));
  if(rules.ownsCarrier(farm,4)||tractorRental(farm))add("tractor","Tractor",1000);
  if(rules.ownsCarrier(farm,3))add("wheelbarrow","Wheelbarrow",75);
  if(farm.trailers)add("trailers","Trailer set",routinePrice("trailers",farm.trailers));
  for(const [field,name] of rules.FIELDS.entries())if(farm.irrigation[field])add("irrigation:"+field,name.shortName+" irrigation",routinePrice("irrigation",farm.irrigation[field]));
  for(const [id,spec] of Object.entries(rules.neighborhood.SERVICES))if(farm.neighborhood.services[id])add("civic:"+id,spec.name+" equipment",spec.upkeep*3);
  if(farm.grocery.level)add("grocery","Grocery lighting and refrigeration",870);
  if(farm.logistics.tier)add("logistics","Dispatch handling equipment",750);
  if(farm.restaurant.built)add("restaurant","Restaurant kitchen equipment",1150);
  if(farm.juicery.tier)add("juicery","Juicery press & bottling line",2400+farm.juicery.tier*850);
  if(farm.bakery?.level){
   add("bakery","Bakery equipment",690);
   const bakery=root.SunpatchBakery;
   if(bakery)for(let i=0;i<bakery.BAKERY_TIERS[farm.bakery.level].slots;i++)add("oven:"+i,"Oven "+(i+1),560+i*90);
  }
  if(farm.bakery?.dairyLevel)add("dairy","Dairy equipment",routinePrice("dairy",farm.bakery.dairyLevel));
  if(farm.bakery?.coopLevel)add("coop","Coop equipment",routinePrice("coop",farm.bakery.coopLevel));
  for(const [id,[name,price]] of Object.entries(FACTORIES))if(farm.bakery?.factories[id]?.tier)add(id,name,price);
  return result;
 }
 function normalize(raw,farm,saveVersion=Infinity){
  const state=initial();
  const until=bound(raw?.rental?.until,1e12);
  if(until&&!rules.ownsCarrier(farm,4))state.rental={until,warned:raw.rental.warned===true,notified:raw.rental.notified===true};
  if(state.rental)farm.operations.rental=state.rental;
  // Restore sparse employee records, including positions beyond the original 40-slot campus.
   let slots=0;
   for(const [id,employee] of Object.entries(raw?.workforce?.reserve||{})){
    const i=Number(id);
    if(!Number.isSafeInteger(i)||i<0||String(i)!==id||i>=reliefTier(MAX_RELIEF_LEVEL).slots||employee?.hired!==true)continue;
    state.workforce.reserve[i]={hired:true,paidUntil:bound(employee.paidUntil,1e12),skills:levelsForProducts(employee.skills),nextAt:bound(employee.nextAt,1e12),rotation:bound(employee.rotation,1000)};
    slots=Math.max(slots,i+1);
   }
   farm.operations.workforce.reserve=state.workforce.reserve;
   state.workforce.reliefOffice=Math.max(bound(raw?.workforce?.reliefOffice,MAX_RELIEF_LEVEL),reliefLevelForSlots(slots));
   farm.operations.workforce.reliefOffice=state.workforce.reliefOffice;
  state.nextBreakdownAt=bound(raw?.nextBreakdownAt,1e12);
  for(const id of Object.keys(assets(farm))){
   const item=raw?.equipment?.[id];
   if(item)state.equipment[id]={wear:bound(item.wear,100),age:bound(item.age,10000),grade:bound(item.grade,2),
    ...(bound(item.protectedUntil,1e12)?{protectedUntil:item.protectedUntil}:{}),
    ...(Number.isFinite(item.carry)&&item.carry>0&&item.carry<1?{carry:item.carry}:{})};
  }
  if(FERTILIZER_TIERS.includes(raw?.fertilizerPreference))state.fertilizerPreference=raw.fertilizerPreference;
  for(const [i] of rules.FIELDS.entries()){
   const dose=raw?.fertilizer?.[i];
   if(rules.fieldOpened(farm,i)&&dose)state.fertilizer[i]={remaining:bound(dose.remaining,64),until:bound(dose.until,1e12),...(dose.organic===true?{organic:true}:{}),...(Object.hasOwn(FERTILIZERS,dose.blend)?{blend:dose.blend}:{})};
  }
  for(const [field] of rules.FIELDS.entries()){
   const stamp=bound(raw?.irrigationCycles?.[field],8.64e15);
   if(stamp)state.irrigationCycles[field]=stamp;
  }
  state.tractor=rules.ownsCarrier(farm,4)?bound(raw?.tractor,UPGRADES.length):0;
  state.cargoBody=rules.ownsCarrier(farm,4)?bound(raw?.cargoBody,CARGO_BODIES.length-1):0;
  const driver=raw?.driver;
  if(bound(driver?.hours,10000000)||driver?.day===rules.dayNumber(farm.dayClock)){
   const hour=rules.WORKER_DAY_MS/24,legacy=!driver.hours;
   const hours=legacy?8:bound(driver.hours,10000000);
   const used=legacy?Math.max(0,Math.min(8*hour,Math.floor(farm.dayClock%rules.WORKER_DAY_MS))):bound(driver.used,Math.ceil(hours*hour));
   const field=Number.isInteger(driver.field)&&rules.fieldOpened(farm,driver.field)?driver.field:-1;
   const tier=Object.hasOwn(DRIVERS,driver.tier)?driver.tier:"commercial";
   const phase=field<0?"":legacy?"loading":["loading","hauling","returning"].includes(driver.phase)?driver.phase:"";
   const arrival=phase?bound(driver.arrival,1e12):0;
   state.driver={hours,used,field,phase,arrival,tier,trips:bound(driver.trips,10000),cursor:bound(driver.cursor,rules.FIELDS.length-1),
    started:legacy?Math.max(0,Math.min(Math.floor(farm.dayClock),arrival)):bound(driver.started,1e12),...(driver.groceryRoute===true&&phase?{groceryRoute:true}:driver.regionalRoute===true&&phase?{regionalRoute:true}:{}),warned:driver.warned===true,notified:driver.notified===true,...(driver.delegated===true?{delegated:true,autoCapacity:bound(driver.autoCapacity,10000)}:{})};
  }
  if(state.driver.phase==="hauling"&&Array.isArray(driver?.loads)){
   let remaining=10000;
   state.driver.loads=[];
   for(const load of driver.loads.slice(0,rules.FIELDS.length)){
    if(!Number.isInteger(load?.field)||!rules.fieldOpened(farm,load.field))continue;
    const lots={};
    for(const [id,lot] of Object.entries(load.lots||{})){
     if(!Object.hasOwn(rules.CROPS,id))continue;
     const valid={};
     for(const grade of rules.production.GRADES){
      const count=Math.min(remaining,bound(lot?.[grade],10000));
      if(count){valid[grade]=count;remaining-=count;}
     }
     if(Object.keys(valid).length)lots[id]=valid;
    }
    if(Object.keys(lots).length)state.driver.loads.push({field:load.field,lots});
   }
   state.driver.loadCapacity=bound(driver.loadCapacity,10000)||Math.max(1,10000-remaining);
   state.driver.unloading=driver.unloading===true;
  }
  for(const {key,worker} of roster(farm)){
   const saved=raw?.staff?.[key];
   if(saved&&worker.hired){
    const until=bound(saved.trainingUntil,1e12),level=bound(saved.trained,2);
    const target=bound(saved.trainingTarget,2)||level;
    const pending=until>farm.dayClock&&target>0;
    state.staff[key]={shifts:bound(saved.shifts,100000),trained:pending?Math.min(level,target-1):target,
     trainingUntil:pending?until:0,...(pending?{trainingTarget:target}:{}),
     ...(saved.busy?{busy:bound(saved.busy,1000000),busyDay:bound(saved.busyDay,1e8),busyToday:bound(saved.busyToday,1000000),busyPrior:bound(saved.busyPrior,1000000)}:{})};
   }
  }
  normalizeWorkforce(raw?.workforce,farm,state,saveVersion);
  for(const [key,target] of Object.entries(raw?.workforce?.backups||{}))
   if(/^reserve:\d+$/.test(key)&&workerAt(farm,key)?.hired&&workerAt(farm,target)&&typeof target==="string")state.workforce.backups[key]=target;
  const rota=raw?.workforce?.rota,day=rules.dayNumber(farm.dayClock);
  if(rota&&(rota.day===day||rota.day===day-1)){
   const slots=entries=>{
    const booked=new Set();
    return Object.fromEntries(Object.entries(entries||{}).filter(([key,worker])=>{
     if(!workerAt(farm,key)||booked.has(worker)||!/^reserve:\d+$/.test(worker)||!workerAt(farm,worker)?.hired)return false;
     booked.add(worker);return true;
    }));
   };
   state.workforce.rota={day:rota.day,slots:slots(rota.slots),tomorrow:slots(rota.tomorrow)};
  }
  for(const [date,slots] of Object.entries(raw?.workforce?.bookings||{})){
   if(!/^\d+$/.test(date)||Number(date)<day-1||Number(date)>day+6)continue;
   const occupied=new Set(),valid={};
   for(const [key,replacement] of Object.entries(slots||{})){
    const position=bookingPosition(key);
    if(typeof replacement!=="string"||!workerAt(farm,position.key)||!workerAt(farm,replacement)?.hired||occupied.has(replacement))continue;
    occupied.add(replacement);valid[key]=replacement;
   }
   state.workforce.bookings[date]=valid;
  }
  const development=raw?.workforce?.development;
  if(development){
   for(const [key,proposal] of Object.entries(development.transfers||{}).slice(0,3))
    if(workerAt(farm,key)?.hired&&typeof proposal?.to==="string"&&workerAt(farm,proposal.to))
     state.workforce.development.transfers[key]={to:proposal.to,expires:bound(proposal.expires,1e8)};
   state.workforce.development.checked=bound(development.checked,1e8);
   state.workforce.development.next=bound(development.next,1e8);
   state.workforce.development.attempt=Number.isSafeInteger(development.attempt)?Math.max(-1,Math.min(24e8,development.attempt)):-1;
   state.workforce.development.history=(Array.isArray(development.history)?development.history:[]).filter(entry=>
    entry&&typeof entry.identity==="string"&&typeof entry.subject==="string"&&Number.isSafeInteger(entry.level)&&entry.level>=0&&Number.isSafeInteger(entry.day)&&entry.day>0)
    .slice(-1000).map(entry=>({identity:entry.identity.slice(0,80),subject:entry.subject.slice(0,100),level:bound(entry.level,1000),day:bound(entry.day,1e8)}));
   for(const [key,request] of Object.entries(development.pending||{}))
    if(workerAt(farm,key)?.hired&&["practice","course","topic","product","crossProduct"].includes(request?.kind)&&typeof request.id==="string")
     state.workforce.development.pending[key]={kind:request.kind,id:request.id.slice(0,40),expires:bound(request.expires,1e8),
      ...(Number.isInteger(request.level)?{level:bound(request.level,3)}:{}),...(typeof request.identity==="string"?{identity:request.identity.slice(0,80)}:{})};
  }
  const daily=raw?.workforce?.daily;
  const record=(source,valid)=>Object.fromEntries(Object.entries(source||{}).slice(0,200)
   .filter(([key,value])=>/^[\w:|-]{1,150}$/.test(key)&&valid(value)));
  if(daily)state.workforce.daily={day:bound(daily.day,1e8),briefed:bound(daily.briefed,1e8),
   seen:record(daily.seen,value=>Number.isInteger(value)&&value>=0&&value<=3),
   open:record(daily.open,value=>typeof value==="string"&&value.length<=150),
   resolved:Array.isArray(daily.resolved)?daily.resolved.filter(value=>typeof value==="string"&&value.length<=150).slice(-40):[]};
  return state;
 }
 function fertilizer(farm,field,choice=false,cultivationLevel=farm.cultivation[field]){
  const blend=choice===true?"organic":Object.hasOwn(FERTILIZERS,choice)?choice:"standard";
  const spec=FERTILIZERS[blend],saved=farm.operations.fertilizer[field];
  const beds=Math.max(0,Math.min(rules.STARTER_TOTAL,farm.unlocked-(rules.FIELDS[field]?.start??Infinity)));
  const uses=FERTILIZER_USES+(rules.CULTIVATION[cultivationLevel]?.doses||0)+(spec.doses||0)+
   (blend==="organic"&&farm.specialties[field]==="organic"?10:0);
  const blockers=[beds<3?"Open three beds in this field":"",
   farm.unlocked<spec.beds?`Beds ${farm.unlocked} / ${spec.beds}`:"",
   blend==="organic"&&!rules.production.certification(farm,"organic").active?"Active Organic certification required":"",
   saved?.remaining&&saved.until>farm.dayClock?"Current dose still active":""].filter(Boolean);
  const until=rules.dayEnd(farm.dayClock)+2*rules.WORKER_DAY_MS;
  return {...spec,blend,uses,until,expiresOn:rules.dayNumber(until),activeExpiresOn:saved?rules.dayNumber(saved.until):null,price:Math.ceil((180+field*85+beds*12)*spec.price),remaining:saved&&saved.until>farm.dayClock?saved.remaining:0,
   daysLeft:saved?Math.max(0,rules.dayNumber(saved.until)-rules.dayNumber(farm.dayClock)):0,
   expired:Boolean(saved&&(saved.until<=farm.dayClock||!saved.remaining)),available:beds>=3,blockers};
 }
 function fertilize(farm,field,method="cash",choice=false,remember=true){
  const info=fertilizer(farm,field,choice);
  if(!FERTILIZER_TIERS.includes(info.blend)||info.blockers.length||!rules.business.purchase(farm,info.price,"fertilizer",method,info.name+" · "+rules.FIELDS[field].shortName))return failure(info.blockers.join(" · ")||"More gold needed for fertilizer.");
  if(remember)farm.operations.fertilizerPreference=info.blend;
  farm.operations.fertilizer[field]={remaining:info.uses,until:info.until,
   ...(info.blend!=="standard"?{blend:info.blend}:{}),...(info.blend==="organic"?{organic:true}:{})};
  return success(info.name+" applied.");
 }
 function cargoBody(farm){return CARGO_BODIES[farm?.operations?.cargoBody]||CARGO_BODIES[0];}
 function upgradeCargoBody(farm){
  const next=CARGO_BODIES[farm.operations.cargoBody+1];
  if(!rules.ownsCarrier(farm,4)||!next||farm.unlocked<next.beds||!spend(farm,next.price,{label:next.name}))return failure("Meet the bed and cash requirements for this cargo body.");
  farm.operations.cargoBody++;
  return success(next.name+" fitted.");
 }
 function useFertilizer(farm,field){
  if(!fertilizer(farm,field).remaining)return false;
  farm.operations.fertilizer[field].remaining--;
  return true;
 }
 function condition(farm,id){
  const item=farm?.operations?.equipment[id];
  const wear=item?.wear||0;
  return {condition:100-wear,age:item?.age||0,grade:item?.grade||0,broken:wear>=100,
   label:wear>=100?"Broken":wear>=85?"Critical":wear>=65?"Poor":wear>=40?"Needs service":wear>=18?"Good":"Excellent"};
 }
 function wear(farm,id,amount){
  const item=farm.operations.equipment[id]??={wear:0,age:0,grade:0};
  const ageFactor=1+Math.min(.45,item.age/1200);
  item.age=Math.min(10000,item.age+amount);
  item.wear=Math.min(100,item.wear+Math.max(1,Math.round(amount*ageFactor*(1-.18*item.grade))));
 }
 function use(farm,id,amount,scale=1){
  const item=farm.operations.equipment[id]??={wear:0,age:0,grade:0};
  if(item.wear>=100)return;
  rules.economy?.activity(farm,id,amount);
  item.age=Math.min(10000,item.age+amount);
  if(item.protectedUntil>farm.dayClock)return;
  const rate=WEAR_RATES[item.grade]*(1+Math.min(.45,item.age/1200));
  const wear=(item.carry||0)+amount*rate*scale;
  const whole=Math.floor(wear);
  item.carry=wear-whole;
  const total=item.wear+whole;
  if(total>=100){
   if(farm.dayClock<farm.operations.nextBreakdownAt){item.wear=99;return;}
   const hardship=farm.production.pressure==="struggling"||farm.business.loans.some(loan=>loan.overdue);
   farm.operations.nextBreakdownAt=Math.floor(farm.dayClock)+WEAR_GRACE_MS*(hardship?2:1);
  }
  const previous=item.wear;
  item.wear=Math.min(100,total);
  if(previous<65&&item.wear>=65&&farm.economy&&!rules.economy.arrears(farm))rules.economy.maintain(farm,id);
 }
 function serviceInfo(farm,id){
  const asset=assets(farm)[id];
  if(!asset)return null;
  const state=condition(farm,id);
  const factor=rules.economy?.assetTerms(farm,id).factor??1,price=Math.round(asset.price*factor);
  return {...asset,price,...state,service:Math.round(price*(state.broken?3.2:state.condition<=35?1.65:1)),
   replace:Math.round(price*6),upgrade:Math.round(price*(8+state.grade*4))};
 }
 function service(farm,id,action,method="cash"){
  const asset=serviceInfo(farm,id);
  if(!asset||!["service","replace","upgrade"].includes(action)||method==="civic"&&
   (!id.startsWith("civic:")||action!=="service"||!farm.neighborhood.administrator))return failure("Choose equipment to service.");
  if(action==="replace"&&!asset.age)return failure("This equipment has no accumulated use.");
  if(action==="service"&&asset.condition===100)return failure("This equipment is already serviced.");
  if(action==="upgrade"&&asset.grade===2)return failure("This equipment is fully upgraded.");
  if(!rules.business.purchase(farm,asset[action],action!=="service"?"capital":asset.broken?"repairs":"maintenance",method,asset.name+" "+(asset.broken&&action==="service"?"repair":action)))
   return method==="cash"?costFailure(farm,asset[action])||failure("This service is unavailable."):failure("The supplier’s terms are unavailable. Review Finance.");
  farm.operations.equipment[id]={wear:0,age:action==="service"?asset.age:0,grade:asset.grade+Number(action==="upgrade"),protectedUntil:Math.floor(farm.dayClock)+WEAR_GRACE_MS};
  delete farm.business.alerts[id];
  rules.notifications?.record(farm,"maintenance",asset.name,action+":"+id,
   asset.name+" · "+(action==="service"?"serviced":action==="replace"?"replaced":"upgraded"));
  return success(asset.name+" is ready.");
 }
 function efficiency(farm,id){
  const item=condition(farm,id);
  return (item.condition<=35?1.25:1)*(1-.08*item.grade);
 }
 const RENTAL_HOURS=[8,12,24,72,168];
 function tractorRental(farm){
  const rental=farm.operations.rental;
  if(!rental||rules.ownsCarrier(farm,4))return null;
  const remaining=Math.max(0,rental.until-farm.dayClock);
  return {...rental,remaining,expired:remaining===0,returning:!remaining&&farm.carrier===4&&rules.loadedCount(farm)>0};
 }
 function rentalQuote(farm,hours){
  if(!RENTAL_HOURS.includes(hours))return null;
  const rental=tractorRental(farm),discount={8:1,12:1,24:.98,72:.94,168:.90}[hours];
  const price=Math.ceil(DRIVERS.local.price*hours/8*discount);
  const until=Math.ceil(Math.max(farm.dayClock,rental?.until||0)+hours*gameHour);
  const blockers=[rules.ownsCarrier(farm,4)?"You already own a tractor.":"",
   farm.unlocked<DRIVERS.local.beds?"Requires "+DRIVERS.local.beds+" farm beds opened.":"",
   condition(farm,"tractor").broken?"Service the tractor before renting again.":"",
   farm.business.suspended.tractor?"Resume the tractor before renting.":""].filter(Boolean);
  return {hours,price,until,blockers,...rules.affordability(farm,price,blockers)};
 }
 function rentTractor(farm,hours){
  const quote=rentalQuote(farm,hours);
  if(!quote)return failure("Select an available rental duration.");
  const blocked=costFailure(farm,quote.price,quote.blockers);
  if(blocked)return blocked;
  const extend=tractorRental(farm)?.remaining>0;
  farm.ownedCarriers=rules.CARRIERS.map((_,id)=>id).filter(id=>rules.ownsCarrier(farm,id));
  spend(farm,quote.price,{category:"otherExpense",label:extend?"Tractor rental extension":"Tractor rental"});
  farm.operations.rental={until:quote.until,warned:false,notified:false};
  farm.carrier=4;
  return success(extend?"Tractor rental extended.":"Tractor rented.");
 }
 function rentalNotice(farm){
  const rental=tractorRental(farm);
  if(!rental)return "";
  const flag=rental.expired?!rental.notified&&"expired":rental.remaining<=2*gameHour&&!rental.warned&&"warning";
  return flag||"";
 }
 function markRentalNotice(farm,notice){
  if(rentalNotice(farm)!==notice)return false;
  farm.operations.rental[notice==="expired"?"notified":"warned"]=true;
  return true;
 }
 function tractor(farm){
  const level=farm.operations.tractor;
  const mechanical=UPGRADES[level-1]||{speed:1,loading:1,wear:1};
  return {...mechanical,mechanicalLoading:mechanical.loading,loading:mechanical.loading*cargoBody(farm).loading,level,next:UPGRADES[level]||null,
   broken:condition(farm,"tractor").broken,unavailable:condition(farm,"tractor").broken||farm.business.suspended.tractor===true};
 }
 function upgradeTractor(farm){
  const {next,level}=tractor(farm);
  if(!rules.ownsCarrier(farm,4)||!next||!spend(farm,next.price))return failure("Save for the next tractor upgrade.");
  farm.operations.tractor++;
  if(level===UPGRADES.length-1){
   const grade=condition(farm,"tractor").grade;
   farm.operations.equipment.tractor={wear:0,age:0,grade,protectedUntil:Math.floor(farm.dayClock)+WEAR_GRACE_MS};
  }
  return success(next.name+" fitted.");
 }
 function recordTrip(farm,distance,payload=rules.loadedCount(farm)){
  if(distance<20||farm.carrier<3)return false;
  if(farm.carrier===3){use(farm,"wheelbarrow",Math.max(1,Math.round(distance/650)),.12);return true;}
  const capacity=rules.capacity(farm);
  rules.economy?.transport(farm,distance,capacity,payload);
  const amount=Math.max(1,Math.round(distance/650*tractor(farm).wear*(cargoBody(farm).wear||1)*(1+Math.min(1,payload/capacity)*.24)));
  use(farm,"tractor",amount);
  if(farm.trailers)use(farm,"trailers",amount);
  return true;
 }
 const SERVICE_HOURS=[2,4,8,12,24,72,168],gameHour=rules.WORKER_DAY_MS/24;
 function driverActive(farm){
  const driver=farm.operations.driver;
  return Boolean(driver.phase)||Boolean(driver.hours&&driver.used<driver.hours*gameHour);
 }
 function driverCapacity(farm,id=farm.operations.driver.tier){
  const base=DRIVERS[id]?.capacity||0;
  return Math.max(base,rules.logistics?.autoTractor(farm)?.capacity||0);
 }
 // Use the same timing for quotes, remaining service checks and the route itself.
 function driverTiming(farm,id){
  const spec=DRIVERS[id];
  if(!spec)return null;
  const time=rules.logistics?.autoTractorSpeed(farm)?.time||100;
  const travel=Math.ceil(spec.travel*time/100),rest=Math.ceil(spec.rest*time/100);
  return {travel,rest};
 }
 function driverQuote(farm,id,hours=8){
  if(!Object.hasOwn(DRIVERS,id)||!SERVICE_HOURS.includes(hours))return null;
  const spec=DRIVERS[id],discount=({24:.98,72:.94,168:.90})[hours]||1,price=Math.ceil(spec.price*hours/8*discount);
  const fieldStock=rules.FIELDS.map((field,index)=>({name:field.shortName,count:rules.crateCount(farm,index)})).filter(field=>field.count);
  const timing=driverTiming(farm,id),trips=Math.floor(hours*gameHour/(timing.travel+timing.rest));
  const capacity=driverCapacity(farm,id);
  return {...spec,...timing,capacity,hours,price,hourly:Math.ceil(price/hours),trips,throughput:trips*capacity,
   fieldStock,waiting:fieldStock.reduce((sum,field)=>sum+field.count,0)};
 }
 function hireDriver(farm,id="commercial",hours=8){
  const quote=driverQuote(farm,id,hours),driver=farm.operations.driver;
  const active=driverActive(farm),extend=active&&driver.tier===id;
  if(!quote||farm.unlocked<quote.beds||!farm.market||active&&!extend||
   !spend(farm,quote.price,{category:"otherExpense",label:quote.name+" · "+hours+"h service"}))return failure("A contractor is unavailable or cannot be hired.");
  if(extend){
   driver.hours+=hours;
   driver.warned=false;driver.notified=false;
   return success("Service hours added to the existing contract.");
  }
  farm.operations.driver={hours,used:0,field:-1,phase:"",arrival:0,started:0,tier:id,trips:0,cursor:driver.cursor||0};
  return success("Contractor hired. Only productive time counts against the allowance.");
 }
 function driverUsage(farm){
  const driver=farm.operations.driver,total=(driver.hours||0)*gameHour;
  const current=driver.phase?Math.max(0,Math.min(farm.dayClock,driver.arrival)-driver.started):0;
  const used=Math.min(total,(driver.used||0)+current),remaining=Math.max(0,total-used);
  const tier=driverTiming(farm,driver.tier),needsExtension=Boolean(!driver.phase&&remaining>0&&remaining<(tier?.travel+tier?.rest));
  const status=!driverActive(farm)?"No active contract":needsExtension?"Remaining time is shorter than a round trip":({loading:"Collecting",hauling:driver.groceryRoute?"Hauling to Grocery Store":driver.regionalRoute?"Hauling a regional order":driver.unloading?"Waiting for receiving space":"Hauling to market",returning:"Returning from delivery"})[driver.phase]||
   (clock(farm).index&&!rules.FIELDS.some((_,index)=>opening(farm,"field:"+index).open)?"Paused until field shift at 09:00":"Waiting for a deliverable load");
  return {purchased:driver.hours||0,used:used/gameHour,remaining:remaining/gameHour,status,needsExtension};
 }
 function driverNotice(farm){
  const driver=farm.operations.driver;
  if(!driver.hours||driver.delegated)return "";
  const usage=driverUsage(farm);
  if(!driver.phase&&(!driverActive(farm)||usage.needsExtension))return driver.notified?"":"expired";
  return usage.remaining<=2&&!driver.warned?"warning":"";
 }
 function markDriverNotice(farm,notice){
  if(driverNotice(farm)!==notice)return false;
  farm.operations.driver[notice==="expired"?"notified":"warned"]=true;
  return true;
 }
 function endDriver(farm){
  if(!driverUsage(farm).needsExtension)return failure("Only a balance too short for a trip can be closed.");
  const driver=farm.operations.driver;
  driver.hours=0;driver.used=0;
  return success("Contract closed. The small remaining allowance was forfeited.");
 }
 function driverCargo(farm){
  const cargo={};
  for(const load of farm.operations.driver.loads||[])for(const [id,lot] of Object.entries(load.lots)){
   cargo[id]=(cargo[id]||0)+rules.production.sum(lot);
  }
  return cargo;
 }
 function pickDriverCargo(farm,fields,capacity){
  const production=rules.production,loads=[];
  let remaining=capacity;
  for(const field of fields){
   if(remaining<=0)break;
   const stock=farm.crates[field].cargo,lots={};
   for(const [id,count] of Object.entries(stock)){
    const qty=Math.min(count,remaining);
    if(!qty)continue;
    lots[id]=production.take(farm,"crate:"+field,id,qty);
    stock[id]-=qty;if(!stock[id])delete stock[id];
    remaining-=qty;
   }
   if(Object.keys(lots).length)loads.push({field,lots});
  }
  return loads;
 }
 function unloadDriverCargo(farm,driver){
  const production=rules.production,market=root.SunpatchMarket,open=market.openForTrade(farm);
  const receiving=open?"Market / farm reserve":"After-hours delivery bay";
  let moved=0;
  for(const load of driver.loads){
   const cargo={};
   for(const [id,lot] of Object.entries(load.lots)){
    const available=production.sum(lot);
    const take=qty=>{
     const portion=production.allocate(lot,qty);
     for(const [grade,n] of Object.entries(portion)){lot[grade]-=n;if(!lot[grade])delete lot[grade];}
     return portion;
    };
    let count=0;
    if(open)count=production.distribute(farm,id,available,take,"reserve").count;
    else{
     const stock=farm.production.holding;
     count=Math.min(available,Math.max(0,market.stockCapacity(farm)-(stock[id]||0)));
     if(count){production.add(farm,"holding",id,take(count));stock[id]=(stock[id]||0)+count;}
    }
    if(count){cargo[id]=count;moved+=count;}
    if(!production.sum(lot))delete load.lots[id];
   }
   if(Object.keys(cargo).length)rules.logistics.recordCollection(farm,{field:load.field,cargo,capacity:driver.loadCapacity,receiving,tier:driver.tier,delegated:!!driver.delegated});
  }
  driver.loads=driver.loads.filter(load=>Object.keys(load.lots).length);
  return moved;
 }
 function tickDriver(farm,deliver,canDeliver=(farm,field)=>root.SunpatchMarket.canDeliverCrate(farm,field)){
  const driver=farm.operations.driver;
  if(!driverActive(farm)||farm.dayClock<driver.arrival)return false;
  const tier={...DRIVERS[driver.tier],...driverTiming(farm,driver.tier)},capacity=driverCapacity(farm,driver.tier),now=Math.floor(farm.dayClock);
  const candidates=()=>rules.FIELDS.map((_,index)=>index).filter(index=>
   opening(farm,"field:"+index).open&&rules.crateCount(farm,index)>0&&canDeliver(farm,index)).sort((a,b)=>{
    const size=rules.FIELDS.length,cursor=driver.cursor||0;
    const distance=index=>(index-cursor+size)%size;
    return distance(a)-distance(b)||rules.crateCount(farm,b)-rules.crateCount(farm,a);
   });
  const leg=(phase,duration,start=now)=>{
   driver.phase=phase;driver.started=start;driver.arrival=start+duration;
  };
  if((driver.groceryRoute||driver.regionalRoute)&&driver.phase){
   const arrived=driver.arrival,regional=driver.regionalRoute;
   driver.used=Math.min(driver.hours*gameHour,driver.used+Math.max(0,arrived-driver.started));
   if(driver.phase==="loading"){
    const travel=tier.travel-Math.ceil(tier.travel*.35);
    const count=regional?rules.regional.load(farm,capacity,travel):rules.logistics.loadGrocery(farm,capacity);
    if(!count){leg("returning",tier.rest,arrived);return true;}
    rules.economy?.freight(farm,[],capacity,count,regional?"regional":"grocery");
    leg("hauling",travel,arrived);
   }else if(driver.phase==="hauling"){
    const amount=regional?rules.regional.deliver(farm):rules.logistics.deliverGrocery(farm);
    if(!amount&&!regional){
     rules.logistics.reconcileGrocery(farm);
     if(driver.phase==="hauling"){driver.started=arrived;return true;}
    }
    if(amount){
     driver.trips++;rules.business.recordTask(farm,"driver",{value:amount*20});
     const name=regional?"Regional supply":"Grocery Store";
     rules.notifications?.record(farm,"deliveries",name,"received","Items delivered",amount,{tab:regional?"regional":"logistics"});
    }
    leg("returning",tier.rest,arrived);
   }else{
    driver.phase="";driver.field=-1;driver.arrival=0;driver.started=0;delete driver.groceryRoute;delete driver.regionalRoute;
   }
   return true;
  }
  if(driver.phase){
   const arrived=driver.arrival;
   driver.used=Math.min(driver.hours*gameHour,driver.used+Math.max(0,arrived-driver.started));
   if(driver.phase==="loading"){
    if(!rules.crateCount(farm,driver.field)){
     leg("returning",tier.rest,arrived);
     return true;
    }
    driver.loads=pickDriverCargo(farm,[driver.field,...candidates().filter(index=>index!==driver.field).slice(0,tier.fields-1)],capacity);
    driver.loadCapacity=capacity;
    driver.unloading=false;
    if(!driver.loads.length){delete driver.loads;delete driver.loadCapacity;leg("returning",tier.rest,arrived);return true;}
    rules.economy?.freight(farm,driver.loads.map(load=>load.field),capacity,rules.production.sum(driverCargo(farm)));
    leg("hauling",tier.travel-Math.ceil(tier.travel*.35),arrived);
    if(driver.arrival<=now)return tickDriver(farm,deliver,canDeliver);
   }else if(driver.phase==="hauling"){
    // Old saves may have started a haul before cargo was represented explicitly.
    if(Array.isArray(driver.loads)){
     const wasWaiting=driver.unloading;
     driver.unloading=true;driver.started=arrived;
     const amount=unloadDriverCargo(farm,driver);
     if(amount){
     if(driver.delegated)farm.logistics.delegation.delivered+=amount;
     rules.notifications?.record(farm,"deliveries","Dispatch","field-delivery","Field items received",amount,{tab:"logistics"});
    }
     if(driver.loads.length)return Boolean(amount)||!wasWaiting;
     delete driver.loads;delete driver.loadCapacity;delete driver.unloading;
     driver.trips++;
     const delayed=amount>0&&rules.business.recordTask(farm,"driver",{value:amount*20});
     leg("returning",tier.rest,Math.max(arrived,now)+(delayed?4000:0));
     return true;
    }
    const collect=(field,limit)=>{
     const before={...farm.crates[field].cargo};
     const receiving=root.SunpatchMarket?.openForTrade(farm)?"Market / farm reserve":"After-hours delivery bay";
     const amount=deliver(farm,field,limit);
     const cargo=Object.fromEntries(Object.entries(before).map(([id,count])=>[id,count-(farm.crates[field].cargo[id]||0)]).filter(([,count])=>count>0));
     if(amount>0&&Object.keys(cargo).length)rules.logistics.recordCollection(farm,{field,cargo,capacity,receiving,tier:driver.tier,delegated:!!driver.delegated});
     return amount;
    };
    let amount=collect(driver.field,capacity);
    for(const field of candidates().filter(index=>index!==driver.field).slice(0,tier.fields-1)){
     if(amount<capacity)amount+=collect(field,capacity-amount);
    }
    const delayed=amount>0&&rules.business.recordTask(farm,"driver",{value:amount*20});
    if(amount){
     driver.trips++;
     if(driver.delegated)farm.logistics.delegation.delivered+=amount;
    }
    leg("returning",tier.rest,arrived+(delayed?4000:0));
   }else{
    driver.phase="";driver.field=-1;driver.arrival=0;driver.started=0;
   }
   return true;
  }
  if(driverUsage(farm).needsExtension)return false;
  const grocery=rules.logistics.groceryPending(farm);
  if((!grocery||driver.trips%3===2)&&rules.regional?.pending(farm,tier.travel)){
   driver.regionalRoute=true;driver.field=0;leg("loading",Math.ceil(tier.travel*.35));return true;
  }
  // Continuous automatic replenishment must leave turns for farm produce.
  const fieldTurn=grocery&&grocery.requester!=="Player"&&driver.trips%3===1;
  const field=!grocery||fieldTurn?candidates()[0]:undefined;
  if(grocery&&field===undefined){
   driver.groceryRoute=true;driver.field=0;leg("loading",Math.ceil(tier.travel*.35));return true;
  }
  if(field===undefined)return false;
  driver.field=field;driver.cursor=(field+1)%rules.FIELDS.length;leg("loading",Math.ceil(tier.travel*.35));
  return true;
 }
 function bakeryVacancy(farm,key){
  return bakeryPosition(farm,key)&&!farm.bakery.staff[key.slice(7)].hired;
 }
 function bakeryPosition(farm,key){
  const bakery=root.SunpatchBakery,id=key.slice(7),site=department(key);
  if(!bakery?.STAFF[id]||!farm.bakery.staff[id])return false;
  if(site==="grocery"){
   const level=({groceryCashier2:2,groceryCashier3:3,groceryCashier4:4})[id]||1;
   return farm.grocery.level>0&&(farm.grocery.equipment?.counters||farm.grocery.level)>=level;
  }
  if(site==="logistics")return logisticsPosition(farm,key);
  if(site==="transit")return rules.transit?.staffAvailable(farm,id);
  if(bakery.STAFF[id].expansion)return bakery.extraLineOpen(farm,id);
  if(id==="dairyHand")return farm.bakery.dairyLevel>=4;
  if(id==="coopHand")return farm.bakery.coopLevel>=3;
  if(id==="counter")return farm.bakery.level>=4;
  if(id==="processor")return Object.values(farm.bakery.factories).some(factory=>factory.tier);
  return Boolean(site&&businessTier(farm,site));
 }
 function civicWorker(farm,id){return farm.operations.workforce.civic[id]||{hired:false,paidUntil:0};}
 function civicStatus(farm,key,worker,skill){
  const status=shift(farm,key,worker);
  return status==="working"&&!proficiency(farm,key,skill)?"unqualified":status;
 }
 function civicHire(farm,id){
  const spec=rules.neighborhood.SERVICES[id],key="civic:"+id;
  if(!spec?.skill||!farm.neighborhood.services[id]||civicWorker(farm,id).hired)return failure("This civic position is unavailable.");
  const fee=spec.wage*5,blocked=costFailure(farm,fee+spec.wage,[employmentBlock(farm,key)].filter(Boolean));
  if(blocked)return blocked;
  spend(farm,fee,{label:spec.name+" recruitment"});
  rules.recordCoins(farm,-spec.wage,"wages",{category:"wages",label:spec.name+" first shift"});
  farm.operations.workforce.civic[id]={hired:true,paidUntil:rules.dayEnd(farm.dayClock)};
  startEmployment(farm,key);
  (farm.operations.workforce.people[key].levels??={})[spec.skill]=1;
  return success(spec.name+" worker hired.");
 }
 function civicDismiss(farm,id){
  if(!civicWorker(farm,id).hired)return failure("This post is already vacant.");
  dismiss(farm,"civic:"+id);delete farm.operations.workforce.civic[id];
  return success("Civic employee dismissed.");
 }
 function civicOnCommute(farm,id){return shift(farm,"civic:"+id,civicWorker(farm,id))==="commute";}
 function payCivic(farm,payroll){
  let changed=false;
  const opened=Object.entries(rules.neighborhood.SERVICES).filter(([id,spec])=>spec.skill&&farm.neighborhood.services[id]);
  for(const [id,spec] of (payroll??opened))changed=Boolean(pay(farm,"civic:"+id,civicWorker(farm,id),spec.wage,farm.dayClock))||changed;
  const dawn=rules.dayEnd(farm.dayClock)-rules.WORKER_DAY_MS;
  for(const [id,spec] of opened){
   const key="civic:"+id,service=rules.neighborhood.serviceInfo(farm,id,[]);
   if(service.onDuty&&service.available&&
    (farm.operations.workforce.activity[key]?.at??-1)<dawn){
    noteAction(farm,key,"Opened "+spec.name);changed=true;
   }
  }
  return changed;
 }
 function agencyShiftPrice(wage,index){return Math.ceil(wage*SHIFTS[index].premium*1.65);}
 // Agency workers are external to the estate. Their active commitments are
 // the saved cover records, so reloading or releasing a shift frees the same slots.
 function availableAgency(farm,from,until){
  const workforce=farm.operations.workforce,taken=new Set();
  for(const slots of Object.values(workforce.extra))for(const cover of Object.values(slots))
   if(cover.until&&from<cover.until&&cover.from<until)taken.add(cover.identity);
  for(const record of Object.values(workforce.people))
   if(record.agency&&overlaps(from,until,record))taken.add(record.agency.identity);
  for(let index=0;;index++){
   const person=identities.agencyIdentity(index);
   if(!taken.has(person.id))return person;
  }
 }
 function agencyTerms(farm,key,index,row,gap){
  if(!row||!gap)return null;
  const booked=farm.operations.workforce.extra[key]?.[index],{from,until}=shiftInterval(gap.day,index);
  return {price:agencyShiftPrice(row.spec.dailyWage,index),from,until,shift:SHIFTS[index],blockers:[
   ...(index===1&&overtimeBooked(farm,key,from)?["Evening overtime is already booked"]:[]),
   ...(booked&&(!booked.until||booked.until>farm.dayClock)?[booked.until&&booked.from!==from?
    "Agency cover already booked here on Day "+rules.dayNumber(booked.from)+" · one agency booking per position and shift at a time":
    "This shift already has an assigned employee"]:[]),
   ...(key==="bakery:baker"&&!Object.keys(farm.bakery.licenses).length?["License a recipe first"]:[])]};
 }
 function tempQuote(farm,key,index,row=rosterRow(farm,key),gap=uncovered(farm,true).find(item=>item.key===key&&item.index===index)){
  const terms=agencyTerms(farm,key,index,row,gap);
  if(!terms)return null;
  const bakery=root.SunpatchBakery,site=department(key),civic=key.startsWith("civic:")?rules.neighborhood.SERVICES[key.slice(6)]:null;
  const requiredTopics=roleTopics(farm,key),skill=civic?.skill||requiredTopics[0]||topics(farm,key)[0];
  const licensed=key==="bakery:baker"?Object.keys(farm.bakery.licenses):bakery?.FACILITIES[site]?.products||[];
  const crops=key.startsWith("planter:")?(row.assignment.length?row.assignment.slice():["carrot"]):[];
  const offer=availableAgency(farm,terms.from,terms.until);
  return {...terms,skills:licensed.slice(0,1),crops,skill,topics:requiredTopics,name:offer.name,identity:offer.id};
 }
 function dateTempQuote(farm,key,date,index=0){
  const row=rosterRow(farm,key),gap=gapAt(farm,key,date,index,row);
  return gap?tempQuote(farm,key,index,row,gap):null;
 }
 function hireTemp(farm,key,index,automatic=false,date){
  const q=date===undefined?tempQuote(farm,key,index):dateTempQuote(farm,key,date,index);
  if(!q)return failure("That staffing gap is no longer open.");
  const civic=automatic&&key.startsWith("civic:")&&farm.neighborhood.administrator;
  const blocked=civic?(q.blockers.length||farm.coins<q.price?failure(q.blockers.join(" · ")||"Insufficient cash for cover."):null):
   costFailure(farm,q.price,q.blockers);
  if(blocked)return blocked;
  rules.recordCoins(farm,-q.price,"expenses",{category:"otherExpense",label:"Temporary "+q.shift.name+" cover · "+q.name});
  (farm.operations.workforce.extra[key]??={})[index]={name:q.name,identity:q.identity,hired:true,paidUntil:q.until,from:q.from,until:q.until,
   skills:q.skills,levels:key.startsWith("civic:")?{[q.skill]:1}:{},certifications:roleTopics(farm,key),crops:q.crops,rotation:0,cursor:0,bedCursor:0,nextAt:0};
  if(rosterView?.farm===farm)rosterView.staffing=null;
  return success(q.name+" booked for "+q.shift.label+".");
 }
 function agencyOnly(farm,gap){
  if(gap?.state!=="uncovered")return null;
  return withRoster(farm,()=>{
   const snapshot=staffingSnapshot(farm),{key,day,index,current}=gap,slot=day+"|"+index+"|"+key;
   if(!snapshot.internal.has(slot)){
    const now=current?farm.dayClock:shiftInterval(day,index).from;
    const requirement=roleRequirement(farm,key);
    const group=JSON.stringify([day,index,requirement?.topics,requirement?.products,key==="bakery:baker",/^bakery:(dairy|coop)/.test(key)?key.slice(7,11):/^(field|relief):/.test(key)?"field":"",snapshot.candidateKeys.has(key)?key:""]);
    if(!snapshot.qualified.has(group))snapshot.qualified.set(group,snapshot.candidates.filter(row=>qualifiedForShift(farm,row.key,key,now,current)));
    const candidates=snapshot.qualified.get(group);
    snapshot.internal.set(slot,candidates.some(({key:source})=>source!==key&&
     (day!==snapshot.today||!commutes(farm,source))&&!reliefBlockers(farm,source,key,day,index,now,current,true).length));
   }
   return snapshot.internal.get(slot)?null:agencyTerms(farm,key,index,gap.row,gap);
  });
 }
 function agencyPlan(farm,selection){
  return withRoster(farm,()=>{
   const slots=new Set(),bookings=[];
   for(const id of new Set(selection)){
    const [key,date,shift]=id.split("|"),day=Number(date),index=Number(shift);
    const gap=gapAt(farm,key,day,index),q=agencyOnly(farm,gap),position=key+"|"+index;
    if(!q||q.blockers.length||slots.has(position))return {bookings:[],total:0,message:q?.blockers[0]||"A selected shift changed or already has another booking."};
    slots.add(position);bookings.push({key,day,index,price:q.price});
   }
   return {bookings,total:bookings.reduce((sum,booking)=>sum+booking.price,0)};
  });
 }
 function bookAgencyPlan(farm,selection,quoted){
  return withRoster(farm,()=>{
   const plan=agencyPlan(farm,selection);
   if(!plan.bookings.length||plan.total!==quoted)return failure(plan.message||"Review the updated agency quote.");
   const blocked=costFailure(farm,plan.total,[]);if(blocked)return blocked;
   let booked=0;
   for(const {key,day,index} of plan.bookings)if(hireTemp(farm,key,index,false,day).ok)booked++;
   if(booked)rules.notifications?.record(farm,"staffing","Farm Office","agency coverage","Agency shifts booked",booked,{tab:"gaps"});
   return booked?success(booked+" of "+plan.bookings.length+" agency shifts booked."):failure("The selected shifts are no longer available.");
  });
 }
 const SCHEDULES={standard:{name:"Standard",work:7},five:{name:"5-on / 2-off",work:5},four:{name:"4-on / 3-off",work:4},three:{name:"3-on / 4-off",work:3},pool:{name:"Relief pool",work:7}};
 const RESERVE={hirePrice:3200,dailyWage:190};
 const RELIEF_OFFICES=[
  {name:"Relief office",slots:6,price:0,house:4},
  {name:"Expanded relief office",slots:10,price:36000,house:4},
  {name:"Estate workforce centre",slots:14,price:89000,house:5},
  {name:"Regional workforce centre",slots:20,price:172000,house:6},
  {name:"Estate relief campus",slots:30,price:280000,house:6},
  {name:"Regional relief campus",slots:40,price:460000,house:6}
 ];
 // Existing tiers retain their indices and prices. Subsequent wings add ten positions
  // at the last campus's price, without any gameplay level ceiling.
  const RELIEF_WING_SLOTS=10,RELIEF_WING_PRICE=460000;
  const MAX_RELIEF_LEVEL=RELIEF_OFFICES.length-1+Math.floor((Number.MAX_SAFE_INTEGER-RELIEF_OFFICES.at(-1).slots)/RELIEF_WING_SLOTS);
  function reliefTier(level){
   if(level<RELIEF_OFFICES.length)return RELIEF_OFFICES[level];
   const wings=level-(RELIEF_OFFICES.length-1);
   return {name:"Regional relief campus · Wing "+wings,slots:RELIEF_OFFICES.at(-1).slots+wings*RELIEF_WING_SLOTS,price:RELIEF_WING_PRICE,house:4};
  }
  function reliefLevelForSlots(slots){
   const fixed=RELIEF_OFFICES.findIndex(tier=>tier.slots>=slots);
   return fixed>=0?fixed:RELIEF_OFFICES.length-1+Math.ceil((slots-RELIEF_OFFICES.at(-1).slots)/RELIEF_WING_SLOTS);
  }
  const reliefCapacity=farm=>reliefTier(farm.operations.workforce.reliefOffice||0).slots;
  function reliefOfficeQuote(farm){
   const level=farm.operations.workforce.reliefOffice||0;
   if(level>=MAX_RELIEF_LEVEL)return null; // JavaScript safe integer limit, not a game progression cap.
   const next=reliefTier(level+1);
   return {...next,blockers:farm.farmhouse<4?["Requires "+rules.HOUSE_TIERS[4].name]:[]};
  }
  function expandRelief(farm){
   const next=reliefOfficeQuote(farm);
   if(!next)return failure("The capacity exceeds the supported numeric range.");
   const block=costFailure(farm,next.price,next.blockers);
   if(block)return block;
   spend(farm,next.price,{label:next.name});
   farm.operations.workforce.reliefOffice++;
   return success(next.name+" opened · "+next.slots+" permanent positions.");
  }
  // For large campuses do not materialize thousands of empty roster rows each tick.
  // All hired employees remain represented; vacancies are offered in manageable batches.
  function reliefRosterIndices(farm){
   const capacity=reliefCapacity(farm);
   if(capacity<=40)return Array.from({length:capacity},(_,i)=>i);
   const hired=Object.keys(farm.operations.workforce.reserve).map(Number).filter(i=>Number.isSafeInteger(i)&&i>=0&&i<capacity&&farm.operations.workforce.reserve[i]?.hired);
   const occupied=new Set(hired),vacancies=[];
   for(let i=0;i<capacity&&vacancies.length<10;i++)if(!occupied.has(i))vacancies.push(i);
   return [...hired,...vacancies].sort((a,b)=>a-b);
  }
  function logisticsPosition(farm,key){
  const id=key.slice(7),slot=root.SunpatchLogistics.STAFF.indexOf(id);
  const office=rules.logistics.tier(farm);
  if(id==="ingredientRunner"||id==="storageKeeper")return Boolean(office);
  return !!office&&(Object.values(root.SunpatchLogistics.DELEGATES).includes(id)||slot>=0&&slot<office.staff);
 }
 function assignBackup(farm,key,target){
  const employee=workerAt(farm,key),backups=farm.operations.workforce.backups;
  if(!key.startsWith("reserve:")||!employee?.hired)return failure("Choose a permanent relief employee.");
  if(!target){delete backups[key];tickRota(farm);return success("Permanent backup released.");}
  const row=rosterRow(farm,target);
  if(!row||!stationOpen(farm,row)||!qualifies(farm,key,target))return failure("This employee is not qualified for an operating station.");
  backups[key]=target;
  tickRota(farm);
  return success("Preferred backup noted · "+row.workplace+" · "+row.role+". Book individual shifts on the schedule.");
 }
 function schedule(farm,key){return person(farm,key).schedule||(key.startsWith("reserve:")?"pool":"standard");}
 function scheduledRest(farm,key,date=rules.dayNumber(farm.dayClock)){
  const preset=SCHEDULES[schedule(farm,key)];
  return Boolean(preset&&(date-1+(person(farm,key).scheduleOffset||0))%7>=preset.work);
 }
 function setSchedule(farm,key,preset,offset=0){
  if(!workerAt(farm,key)?.hired||!Object.hasOwn(SCHEDULES,preset)||preset==="pool"&&!key.startsWith("reserve:")||
   !Number.isInteger(offset)||offset<0||offset>6)return failure("Choose a valid schedule for this permanent employee.");
  const record=person(farm,key);
  if(person(farm,key).teamTraining?.until>farm.dayClock||isBakeryTraining(key)&&trainingUntil(farm,key)>farm.dayClock)return failure("Wait for bakery training to finish before changing this schedule.");
  if(scheduledRest(farm,key)&&preset===schedule(farm,key)&&offset===record.scheduleOffset)return failure("That schedule is already selected.");
  if(key.startsWith("reserve:")&&reliefBookings(farm,key).some(booking=>
   shiftInterval(booking.date,booking.index).until>farm.dayClock&&(booking.date-1+offset)%7>=SCHEDULES[preset].work))
   return failure("This schedule conflicts with booked cover. Release those shifts first.");
  record.schedule=preset;record.scheduleOffset=offset;
  return success(SCHEDULES[preset].name+" · salary remains unchanged.");
 }
 function reliefShift(){return -1;}
 function setReliefShift(farm,key){
  if(!/^reserve:\d+$/.test(key)||!workerAt(farm,key)?.hired)return failure("Choose an employed relief worker.");
  delete person(farm,key).reliefShift;
  return success("Permanent relief can cover day, evening, or overnight shifts. No shift pool is required.");
 }
 function levelsForProducts(values){
  const bakery=root.SunpatchBakery;
  return Array.isArray(values)?[...new Set(values.filter(id=>Object.hasOwn(bakery?.PROCESSING||{},id)||Object.hasOwn(bakery?.RECIPES||{},id)))]:[];
 }
 function qualifiedProducts(farm,key){
  return levelsForProducts([...(workerAt(farm,key)?.skills||[]),...(person(farm,key).products||[])]);
 }
 const FOOD_CONTACT_TASKS=new Set(["prepare","cook","plate","serve","carryDishes","prepareDrink","wash","clearTable","resetTable"]);
 const FOOD_PRODUCTION_FACILITIES=new Set(["chocolateFactory","mill","sugarworks","creamery","juicery"]);
 const FOOD_LOGISTICS_ROLES=new Set(["ingredientRunner","storageKeeper","logisticsCoordinator","logisticsAssistant"]);
 function foodSafetyRequired(key){
  const prepared=root.SunpatchTables?.roles[key];
  if(prepared&&Object.hasOwn(prepared,"safety"))return prepared.safety;
  if(key==="market"||key.startsWith("bakery:grocery")||key==="bakery:marketAssistant"||key==="bakery:processor")return true;
  if(key.startsWith("restaurant:")){
   const role=root.SunpatchRestaurant?.catalog?.ROLES?.[key.slice(11)];
   return Boolean(role?.tasks?.some(task=>FOOD_CONTACT_TASKS.has(task)));
  }
  if(!key.startsWith("bakery:"))return false;
  const id=key.slice(7),spec=root.SunpatchBakery?.STAFF[id];
  return ["dairy","dairyHand","coop","coopHand","baker","counter","juiceOperator"].includes(id)||
   FOOD_PRODUCTION_FACILITIES.has(spec?.facility)||FOOD_LOGISTICS_ROLES.has(id);
 }
 function roleRequirement(farm,key){
  if(rosterView?.farm!==farm)return buildRoleRequirement(farm,key);
  const requirements=rosterView.requirements??=new Map();
  if(!requirements.has(key))requirements.set(key,buildRoleRequirement(farm,key));
  return requirements.get(key);
 }
 function buildRoleRequirement(farm,key){
  const prepared=root.SunpatchTables?.roles[key];
  if(prepared&&Object.hasOwn(prepared,"requirement"))return prepared.requirement;
  const bakery=root.SunpatchBakery,id=key.startsWith("bakery:")?key.slice(7):"",site=department(key);
  let topics=[],products;
  if(site==="restaurant"){
   const role=key.slice(11);
   topics=({
    server:["customers","allergens"],secondServer:["customers","allergens"],host:["customers"],
    manager:["supervision","customers"],cashier:["customers","retail"],runner:["customers"],
    chef:["equipment","allergens"],lineChef:["equipment","allergens"],sousChef:["equipment","allergens"],
    beverageAttendant:["equipment"],dishwasher:["equipment"],busser:[],cleaner:[]
   })[role]||[];
  }else if(key.startsWith("bakery:grocery")){
   topics=id.startsWith("groceryCashier")?["customers","retail"]:id==="groceryManager"?["supervision","retail"]:["logistics","retail"];
  }else if(key==="market"||key==="bakery:marketAssistant")topics=["customers","retail"];
  else if(key==="bakery:counter")topics=["customers","retail","allergens"];
  else if(["bakery:dairy","bakery:dairyHand","bakery:coop","bakery:coopHand"].includes(key))topics=["animals"];
  else if(key==="hauler")topics=["logistics","equipment"];
  else if(/^(field|planter|relief):/.test(key))topics=["crops"];
  else if(key.startsWith("civic:")&&rules.neighborhood.SERVICES[key.slice(6)]?.skill)topics=[rules.neighborhood.SERVICES[key.slice(6)].skill];
  else if(key==="bakery:baker"){topics=["allergens"];products=Object.keys(farm.bakery.licenses);}
  else if(key==="bakery:processor")topics=["equipment"];
  else if(key==="bakery:juiceOperator")topics=["equipment"];
  else if(site==="transit")topics=root.SunpatchTransit?.STAFF[id]?.topics||[];
  else if(site==="logistics"){
   topics=id==="fertilizerCoordinator"?["crops","logistics"]:id==="harvestCoordinator"?["crops","logistics"]:["logistics"];
  }else if(bakery?.STAFF[id]?.facility){topics=["equipment"];products=bakery.FACILITIES[bakery.STAFF[id].facility]?.products;}
  if(foodSafetyRequired(key)&&!topics.includes("safety"))topics.push("safety");
  return topics.length||products?.length?{topics:[...new Set(topics)],products:products||[]}:null;
 }
 function roleTopics(farm,key){return roleRequirement(farm,key)?.topics.slice()||[];}
 function certifiedTopics(record){return Array.isArray(record?.certifications)?record.certifications.filter(topic=>Object.hasOwn(SKILLS,topic)):[];}
 function hasTopic(record,topic){return (record?.levels?.[topic]||0)>0||Object.hasOwn(SKILLS,topic)&&Array.isArray(record?.certifications)&&record.certifications.includes(topic);}
 function roleMissing(farm,key,record=person(farm,key),worker=workerAt(farm,key),learning=""){
  const req=roleRequirement(farm,key);
  if(!req)return [];
  // A specialist recruited directly into a post already holds that post's entry credential.
  // Old/manual states with a hired worker but no personnel identity are treated the same way.
  if(worker?.hired&&!(record?.identity||record?.hiredAt))return [];
  const missing=req.topics.filter(topic=>!(hasTopic(record,topic)||learning===topic));
  return missing;
 }
 function roleReady(farm,key,record=person(farm,key),worker=workerAt(farm,key)){return !roleMissing(farm,key,record,worker).length;}
 function foodSafetyReady(farm,key,record=person(farm,key)){return !foodSafetyRequired(key)||hasTopic(record,"safety");}
 function qualifies(farm,source,destination,learning=""){
  const req=roleRequirement(farm,destination);
  if(!req||source===destination)return false;
  const sourceRecord=person(farm,source);
  const topicReady=topic=>{
   if(hasTopic(sourceRecord,topic)||learning===topic)return true;
   if(topic==="animals"&&source.match(/^bakery:(dairy|coop)/)&&source.slice(7,11)===destination.slice(7,11))return true;
   if(topic==="crops"&&/^(field|relief):/.test(source)&&/^(field|relief):/.test(destination))return true;
   return topic==="equipment"&&source.startsWith("bakery:")&&root.SunpatchBakery?.operatorIds().includes(source.slice(7));
  };
  if(!req.topics.every(topicReady))return false;
  if(!req.products?.length)return destination!=="bakery:baker";
  const products=qualifiedProducts(farm,source);
  const productReady=destination==="bakery:baker"?req.products.length>0&&req.products.some(product=>products.includes(product)||product===learning):
   !req.products?.length||req.products.some(product=>products.includes(product)||product===learning);
  return productReady;
 }
 // Course catalogue derived from the same requirements used for staff coverage.
 // Includes future services even when their buildings or individual posts are not yet open.
 function qualificationGuide(farm,kind,id){
  const topic=kind==="topic",product=kind==="product"||kind==="crossProduct";
  if(!topic&&!product)return [];
  const bakery=root.SunpatchBakery;
  const posts=[
   ["field:0","Field worker","Fields"],["planter:0","Planter","Fields"],
   ["hauler","Hauler","Transport"],["market","Market attendant","Market"],
   ...Object.entries(bakery.STAFF).map(([key,spec])=>
    ["bakery:"+key,spec.role,spec.workplace||({dairy:"Dairy",coop:"Chicken coop",baker:"Bakery",counter:"Bakery",processor:"Workshops"})[key]]),
   ...Object.entries(root.SunpatchRestaurant?.catalog?.ROLES||{}).map(([key,spec])=>["restaurant:"+key,spec.name,"Sunpatch Restaurant"]),
   ...Object.entries(rules.neighborhood.SERVICES).filter(([,spec])=>spec.skill).map(([key,spec])=>["civic:"+key,spec.role,spec.name])
  ];
  const result=posts.flatMap(([key,role,workplace])=>{
   const req=roleRequirement(farm,key);
   if(topic&&!req?.topics.includes(id)||product&&!req?.products?.includes(id))return [];
   const otherTopics=req.topics.filter(skill=>!topic||skill!==id).map(skill=>SKILLS[skill]);
   const productRequirement=key==="bakery:baker"?"Any licensed bakery recipe":req.products?.length?req.products.map(bakery.qualificationName).join(" or "):"";
   const requires=topic?[...otherTopics,productRequirement].filter(Boolean).join(" · "):
    req.topics.map(skill=>SKILLS[skill]).join(" · ");
   return [{key,role,workplace,requires}];
  });
  if(topic&&id==="supervision")result.push({key:"manager",role:"Internal departmental manager",workplace:"Estate businesses",requires:""});
  return result;
 }
 function qualifiedRoles(farm,key,learning="",rows=roster(farm)){
  const view=rosterView?.farm===farm&&rosterView.rows===rows?rosterView:null;
  const stations=view?(view.openJobs??=rows.filter(row=>stationOpen(farm,row))):rows.filter(row=>stationOpen(farm,row));
  return stations.filter(row=>qualifies(farm,key,row.key,learning));
 }
 function stationOpen(farm,row){
  const key=row.key,site=department(key);
  if(site==="restaurant")return Boolean(farm.restaurant.built);
  if(key.startsWith("reserve:")||key==="bakery:processor"||/^relief:/.test(key))return false;
  return !farm.business.suspended[site]&&(positionOpen(farm,key)||
   key.startsWith("field:")&&rules.fieldOpened(farm,Number(key.slice(6)))&&(row.worker.hired||extraStaff(farm,key)));
 }
 // Course catalogue derived from the same requirements used for staff coverage.
 // Includes future services even when their buildings or individual posts are not yet open.
 function personalAt(farm,key,now){
  return Object.entries(farm.operations.workforce.personal).some(([position,cover])=>station(position)===station(key)&&
   (typeof cover==="object"?cover.from<=now&&cover.until>now:cover>now));
 }
 function stationAbsence(farm,key,now,forecast=false){
  const worker=workerAt(farm,key),primary=person(farm,key),temp=farm.operations.workforce.extra[key]?.[0];
  const activeTemp=temp?.until>now&&temp.from<=now?temp:null;
  const substitute=primary.substitute&&workerAt(farm,primary.substitute)?.hired?primary.substitute:"";
  const leaveRecord=onLeave(farm,key,now)?primary.agency||(substitute?person(farm,substitute):null):null;
  const leaveWorker=substitute?workerAt(farm,substitute):leaveRecord;
  if(activeTemp||leaveRecord)return roleReady(farm,key,activeTemp||leaveRecord,activeTemp||leaveWorker)?"":"Qualification missing · "+roleQualifications(farm,key);
  if(personalAt(farm,key,now))return "";
  if(!worker?.hired||primary.fromDay>rules.dayNumber(now))return "Vacancy";
  if(onLeave(farm,key,now))return "Approved leave";
  if(scheduledRest(farm,key,rules.dayNumber(now)))return "Scheduled day off";
  if(!roleReady(farm,key,primary,worker))return "Qualification missing · "+roleQualifications(farm,key);
  const civic=key.startsWith("civic:")&&rules.neighborhood.SERVICES[key.slice(6)];
  if(civic?.skill&&!hasTopic(primary,civic.skill))return "Qualification missing";
  if(trainingUntil(farm,key)>now)return "Training";
  if(!forecast&&commuteArrival(farm,key,now,primary))return "Delayed commute";
  if(!forecast&&worker.paidUntil<=now)return "Salary unpaid";
  if(borrowedBy(farm,key,now))return "Covering approved leave";
  return "";
 }
 function slotAbsence(farm,key,date,index,now,actual){
  if(!index)return stationAbsence(farm,key,now,!actual);
  const slot=farm.operations.workforce.extra[key]?.[index];
  if(slot&&(!slot.fromDay||slot.fromDay<=date)&&(!slot.until||slot.from<=now&&slot.until>now)){
   if(slot.skillUntil>now||slot.suite?.until>now)return "Regular shift worker is training";
   if(!roleReady(farm,key,slot,slot))return "Qualification missing · "+roleQualifications(farm,key);
   if(actual&&slot.paidUntil<=now)return "Salary unpaid";
   if(actual&&commuteArrival(farm,key,now,slot))return "Delayed commute";
   return "";
  }
  const worker=workerAt(farm,key);
  if(index===1&&worker?.hired&&overtimeBooked(farm,key,now)&&!onLeave(farm,key,now)&&trainingUntil(farm,key)<=now)
   return roleReady(farm,key,person(farm,key),worker)?"":"Qualification missing · "+roleQualifications(farm,key);
  return "No employee booked";
 }
 function qualifiedForShift(farm,key,destination,now,actual){
  if(qualifies(farm,key,destination))return true;
  const record=person(farm,key);
  return !actual&&record.skill&&record.skillUntil>farm.dayClock&&record.skillUntil<=now&&qualifies(farm,key,destination,record.skill);
 }
 function roleQualifications(farm,key){
  const requirement=roleRequirement(farm,key),bakery=root.SunpatchBakery;
  if(!requirement)return "";
  return [...requirement.topics.map(topic=>SKILLS[topic]),
   requirement.products?.length?(key==="bakery:baker"?"Any licensed bakery recipe":requirement.products.map(bakery.qualificationName).join(" or ")):""].filter(Boolean).join(" · ");
 }
 function reliefBlockers(farm,key,destination,date,index,now,actual,qualified=qualifiedForShift(farm,key,destination,now,actual)){
  const worker=workerAt(farm,key),record=person(farm,key),reserve=key.startsWith("reserve:");
  const {until}=shiftInterval(date,index);
  if(!worker?.hired)return ["Employee is no longer hired"];
  const bookings=reliefBookings(farm,key,date-1,date+1);
  const conflict=bookings.find(item=>item.date===date&&(item.key!==destination||item.index!==index)||
   item.date===date-1&&item.index===2&&index===0||item.date===date+1&&item.index===0&&index===2);
  const ownWork=!reserve&&(!key.startsWith("bakery:")||!farm.business.suspended[department(key)]);
  return [
   ownWork?"Required at their regular workplace":"",
   !reserve&&index?"Regular employees can only provide day relief":"",
   conflict?(conflict.date===date?"Already booked on Day ":"Rest required after or before booked cover on Day ")+conflict.date+" · "+SHIFTS[conflict.index].name+" · "+conflict.key:"",
   overlaps(now,until,record)?"On approved leave":"",
   scheduledRest(farm,key,date)?"Scheduled day off":"",
   trainingUntil(farm,key)>now?"Training until Day "+rules.dayNumber(trainingUntil(farm,key))+" · "+clock(farm,trainingUntil(farm,key)).text:"",
   reservedCover(farm,key,now,until)?"Covering approved leave":"",
   record.overtimeDay===date?"Already booked for overtime":"",
   actual&&worker.paidUntil<=now?"Salary unpaid":"",
   actual&&commuteArrival(farm,key,now,record)?"Delayed commute":"",
   !cooperates(farm,key)?"Not accepting additional coverage":"",
   !qualified?"Qualification missing · "+roleQualifications(farm,destination):""
  ].filter(Boolean);
 }
 function reliefAssignment(farm,key,now=farm.dayClock){
  const date=rules.dayNumber(now),index=clock(farm,now).index;
  return reliefBookings(farm,key,date,date).find(item=>item.index===index&&coverIdentity(farm,item.key,now)===key)?.key||"";
 }
 function coverageSlot(farm,row,date,index){
  const today=rules.dayNumber(farm.dayClock),current=clock(farm).index;
  if(date===today&&index<current)return {date,index,state:"past",reason:"Shift ended"};
  const actual=date===today&&index===current,now=actual?farm.dayClock:shiftInterval(date,index).from;
  const {key}=row,reason=slotAbsence(farm,key,date,index,now,actual);
  const relief=bookedRelief(farm,key,date,index);
  if(relief&&reason){
   const blockers=reliefBlockers(farm,relief,key,date,index,now,actual);
   if(!blockers.length)return {date,index,state:"relief",reason,relief,name:person(farm,relief).name||"Permanent relief",current:actual};
   return {date,index,state:"uncovered",reason,current:actual,booked:relief};
  }
  if(reason)return {date,index,state:"uncovered",reason,current:actual};
  const temp=farm.operations.workforce.extra[key]?.[index],staffed=temp&&(!temp.until||temp.from<=now&&temp.until>now)?temp:null;
  const employee=person(farm,key),substitute=!index&&onLeave(farm,key,now)&&employee.substitute;
  if(substitute)return {date,index,state:"relief",reason:"Approved leave",name:person(farm,substitute).name||"Leave cover",current:actual};
  if(staffed||(!index&&onLeave(farm,key,now)&&employee.agency))
   return {date,index,state:"staffed",...(!index&&onLeave(farm,key,now)?{reason:"Approved leave"}:{}),name:(staffed||employee.agency).name,current:actual};
  if(!index&&personalAt(farm,key,now))return {date,index,state:"staffed",name:"Player cover",current:actual};
  return {date,index,state:"regular",name:row.spec.name,current:actual};
 }
 function cachedCoverageSlot(farm,snapshot,row,date,index){
  const key=date+"|"+index+"|"+row.key;
  if(!snapshot.slots.has(key))snapshot.slots.set(key,coverageSlot(farm,row,date,index));
  return snapshot.slots.get(key);
 }
 function coverageDay(farm,date,rows=roster(farm)){
  const matches={};
  const gaps=rows.filter(row=>stationOpen(farm,row)).flatMap(row=>{
   const slot=coverageSlot(farm,row,date,0);
   if(slot.relief)matches[row.key]=slot.relief;
   return slot.state==="uncovered"||slot.state==="relief"?[{row,reason:slot.reason,relief:slot.relief||"",candidates:[]}]:[];
  });
  return {date,gaps,matches};
 }
 function staffingSlot(farm,key,date,index,row=rosterRow(farm,key)){
  const today=rules.dayNumber(farm.dayClock);
  if(!row||!stationOpen(farm,row)||!Number.isInteger(date)||date<today||date>today+6||
   !Number.isInteger(index)||index<0||index>opening(farm,staffingSite(key)).level)return null;
  return staffingEntry(row,coverageSlot(farm,row,date,index));
 }
 function staffingEntry(row,slot){
  return {...slot,key:row.key,day:slot.date,row,role:row.role,workplace:row.workplace,place:station(row.key),shift:SHIFTS[slot.index]};
 }
 function gapAt(farm,key,date,index,row){
  const slot=staffingSlot(farm,key,date,index,row);
  return slot?.state==="uncovered"?slot:null;
 }
 function reliefTraining(farm,row,key){
  const requirement=roleRequirement(farm,key);
  if(!requirement||!row?.worker.hired)return [];
  const options=[];
  for(const id of topics(farm,row.key).filter(topic=>requirement.topics.includes(topic))){
   options.push(...developmentOptions(farm,row,false,{kind:"topic",id},key).filter(option=>option.level===0));
  }
  for(const id of requirement.products||[]){
   options.push(...developmentOptions(farm,row,false,{kind:"crossProduct",id},key).filter(option=>option.kind==="crossProduct"));
  }
  return options;
 }
 function gapOptions(farm,gap,includeTraining=true){
  if(!gap)return [];
  return withRoster(farm,()=>{
   const snapshot=staffingSnapshot(farm),{day,index,key}=gap,slotKey=day+"|"+index+"|"+key;
   if(!snapshot.options.has(slotKey)){
    const options=snapshot.candidates.filter(row=>row.key!==key).map(row=>gapOption(farm,gap,row))
     .sort((a,b)=>a.blockers.length-b.blockers.length||Number(b.assigned)-Number(a.assigned)||Number(b.qualified)-Number(a.qualified));
    snapshot.options.set(slotKey,options);
    if(snapshot.options.size>8)snapshot.options.delete(snapshot.options.keys().next().value);
   }
   const options=snapshot.options.get(slotKey);
   return includeTraining?options.map(option=>({...option,training:option.qualified?[]:reliefTraining(farm,option.row,gap.key)})):options;
  });
 }
 function reliefEligible(farm,row){
  return row?.worker.hired&&(row.key.startsWith("reserve:")||row.key.startsWith("bakery:")&&farm.business.suspended[department(row.key)]);
 }
 function gapOption(farm,gap,row){
  const {day:date,index,current}=gap,now=current?farm.dayClock:shiftInterval(date,index).from,key=row.key;
  const qualified=qualifiedForShift(farm,key,gap.key,now,current);
  const blockers=reliefBlockers(farm,key,gap.key,date,index,now,current,qualified).map(reason=>
   reason.replace(/ · ([^·]+)$/, (match,stationKey)=>" · "+(rosterRow(farm,stationKey)?.workplace||stationKey)));
  const booked=bookedRelief(farm,gap.key,date,index)===key;
  // A commuter must have advance notice for a new booking.
  if(date===rules.dayNumber(farm.dayClock)&&!booked&&commutes(farm,key))blockers.push("Commuter · book a future shift starting tomorrow");
  return {row,qualified,blockers,assigned:booked,training:[]};
 }
 function chosenRelief(farm,slot,key){
  const row=rosterRow(farm,key);
  return key!==slot.key&&reliefEligible(farm,row)?gapOption(farm,slot,row):null;
 }
 function vacantShift(farm,key,index){
  const slot=farm.operations.workforce.extra[key]?.[index];
  return (!slot||Boolean(slot.until))&&(index>0||!workerAt(farm,key)?.hired);
 }
 function assignGap(farm,key,date,index,replacement){
  if(!vacantShift(farm,key,index))return bookGap(farm,key,date,index,replacement);
  const {slot,option}=checkGapAssignment(farm,key,date,index,replacement);
  if(!slot)return failure("This shift is already staffed or has ended.");
  if(!option||option.blockers.length)return failure(option?.blockers.join(" · ")||"Employee unavailable.");
  if(!index){
   return transferEmployee(farm,replacement,key,true,replacement.startsWith("reserve:"),date);
  }
  const workforce=farm.operations.workforce,record=person(farm,replacement);
  if(!replacement.startsWith("reserve:")||workforce.extra[key]?.[index]||
   trainingUntil(farm,replacement)>farm.dayClock||record.leaveUntil>farm.dayClock||
   reservedCover(farm,replacement,farm.dayClock,1e12)||overtimePending(farm,replacement)||
   Object.values(workforce.managers).some(manager=>manager.worker===replacement))
   return failure("Resolve the existing employment commitment before assigning this recurring shift.");
  const position=bookingKey(key,index),today=rules.dayNumber(farm.dayClock);
  for(let day=today;day<=today+7;day++)for(const [post,who] of Object.entries(bookingsOn(farm,day))){
   if(shiftInterval(day,bookingPosition(post).index).until<=farm.dayClock)continue;
   if(who===replacement&&(post!==position||day<date)||post===position&&who!==replacement&&day>=date)
    return failure("Another shift booking conflicts with this permanent assignment.");
  }
  const worker=workerAt(farm,replacement);
  const cover={...record,hired:true,paidUntil:worker.paidUntil,nextAt:0,rotation:0,skills:qualifiedProducts(farm,replacement),fromDay:date};
  (workforce.extra[key]??={})[index]=cover;
  replaceWorker(farm,replacement,{hired:false,paidUntil:0,nextAt:0,rotation:0,skills:[]});
  for(const slots of Object.values(workforce.bookings))if(slots[position]===replacement)delete slots[position];
  delete workforce.backups[replacement];
  delete workforce.people[replacement];
  delete workforce.activity[replacement];
  delete workforce.development.pending[replacement];
  delete workforce.development.transfers[replacement];
  delete farm.operations.staff[replacement];
  delete farm.business.courses[replacement];
  delete farm.business.exposure[replacement];
  rules.neighborhood.reconcile(farm);
  return success(cover.name+" assigned permanently to "+slot.workplace+" · "+slot.shift.name+".");
 }
 function checkGapAssignment(farm,key,date,index,replacement){
  return withRoster(farm,()=>{
   const slot=staffingSlot(farm,key,date,index);
   if(!slot||slot.state!=="uncovered"&&!slot.relief)return {};
   return {slot,option:chosenRelief(farm,slot,replacement)};
  });
 }
 function bookGap(farm,key,date,index,replacement){
  const {slot,option:candidate}=checkGapAssignment(farm,key,date,index,replacement);
  if(!slot)return failure("This shift is already staffed or has ended.");
  if(!candidate||candidate.blockers.length)return failure(candidate?.blockers.join(" · ")||"This employee is unavailable.");
  (farm.operations.workforce.bookings[date]??={})[bookingKey(key,index)]=replacement;
  const {rota}=farm.operations.workforce;
  if(!index&&date===rota.day)delete rota.slots[key];
  if(!index&&date===rota.day+1)delete rota.tomorrow[key];
  if(rosterView?.farm===farm){rosterView.bookings=undefined;rosterView.staffing=undefined;}
  return success("Coverage booked for Day "+date+" · "+SHIFTS[index].name+".");
 }
 function releaseGap(farm,key,date,index){
  const {bookings,rota}=farm.operations.workforce,booking=bookings[date],position=bookingKey(key,index);
  if(!SHIFTS[index]||!bookedRelief(farm,key,date,index))return failure("There is no player-booked coverage to release for that shift.");
  if(shiftInterval(date,index).until<=farm.dayClock)return failure("This shift has already ended.");
  if(booking)delete booking[position];
  if(!index&&rota.day===date)delete rota.slots[key];
  if(!index&&rota.day+1===date)delete rota.tomorrow[key];
  if(booking&&!Object.keys(booking).length)delete bookings[date];
  if(rosterView?.farm===farm){rosterView.bookings=undefined;rosterView.staffing=undefined;}
  return success("Coverage released.");
 }
 function coverageWeek(farm){
  return withRoster(farm,()=>{
   const snapshot=staffingSnapshot(farm);
   return snapshot.week??=buildCoverageWeek(farm,snapshot);
  });
 }
 function buildCoverageWeek(farm,snapshot){
  const {today,stations,hours}=snapshot;
  return stations.map(row=>{
   const shifts=SHIFTS.slice(0,hours.get(row.key)+1).map((shift,index)=>({index,shift,
    slots:Array.from({length:7},(_,offset)=>cachedCoverageSlot(farm,snapshot,row,today+offset,index))}));
   return {row,shifts,days:shifts[0].slots.filter(slot=>slot.state!=="past"),later:shifts.slice(1).flatMap(({shift,slots})=>
    slots.filter(slot=>slot.state!=="past").map(slot=>({...slot,shift:shift.name})))};
  });
 }
 function tickRota(farm){
  const workforce=farm.operations.workforce,day=rules.dayNumber(farm.dayClock);
  if(!Object.values(workforce.reserve).some(worker=>worker.hired))return false;
  let changed=false;
  for(const [index,worker] of Object.entries(workforce.reserve))if(worker.hired&&pay(farm,"reserve:"+index,worker,RESERVE.dailyWage,farm.dayClock))changed=true;
  for(const date of Object.keys(workforce.bookings))if(Number(date)<day-1){delete workforce.bookings[date];changed=true;}
  if(workforce.rota.day&&workforce.rota.day<day-1){workforce.rota={day:0,slots:{},tomorrow:{}};changed=true;}
  return changed;
 }
 function reserveHire(farm,index){
  if(farm.farmhouse<4||!Number.isInteger(index)||index<0||index>=reliefCapacity(farm)||workerAt(farm,"reserve:"+index)?.hired)return failure("Relief recruiting needs Orchard manor and an open pool position.");
  const blocked=costFailure(farm,RESERVE.hirePrice+RESERVE.dailyWage,[employmentBlock(farm,"reserve:"+index)].filter(Boolean));
  if(blocked)return blocked;
  const key="reserve:"+index,slot=farm.operations.workforce.reserve;
  slot[index]={hired:true,paidUntil:rules.dayEnd(farm.dayClock),skills:[],nextAt:0,rotation:0};
  spend(farm,RESERVE.hirePrice,{label:"Permanent relief recruitment"});
  rules.recordCoins(farm,-RESERVE.dailyWage,"wages",{category:"wages",label:"Relief salary"});
  startEmployment(farm,key);
  (person(farm,key).levels??={}).crops=1;
  return success("Permanent relief employee hired.");
 }
 function dismissReserve(farm,index){
  const key="reserve:"+index;
  if(!workerAt(farm,key)?.hired)return failure("This position is already vacant.");
  dismiss(farm,key);delete farm.operations.workforce.reserve[index];
  return success("Relief employee dismissed.");
 }
 // These reads describe one synchronous view of the farm. Never carry them across a game tick.
 let rosterView;
 function withRoster(farm,read){
  if(rosterView?.farm===farm)return read();
  const previous=rosterView;
  rosterView={farm};
  try{return read();}finally{rosterView=previous;}
 }
 function roster(farm){
  if(rosterView?.farm!==farm)return withRoster(farm,()=>roster(farm));
  return rosterView.rows??=buildRoster(farm);
 }
 function rosterRow(farm,key){
  if(rosterView?.farm!==farm)return withRoster(farm,()=>rosterRow(farm,key));
  rosterView.byKey??=new Map(roster(farm).map(row=>[row.key,row]));
  return rosterView.byKey.get(key);
 }
 function departmentRows(farm,id){
  if(rosterView?.farm!==farm)return withRoster(farm,()=>departmentRows(farm,id));
  if(!rosterView.byDepartment){
   rosterView.byDepartment=new Map();
   for(const row of roster(farm)){
    const site=department(row.key);
    if(!rosterView.byDepartment.has(site))rosterView.byDepartment.set(site,[]);
    rosterView.byDepartment.get(site).push(row);
   }
  }
  return rosterView.byDepartment.get(id)||[];
 }
 // Save data is mutable across subsystems. Compare only the facts that affect
 // staffing, including the time boundaries crossed since the previous read.
 // No inventory, activity counters, or persisted cache fields participate.
 const staffingCache=new WeakMap();
 function staffingSnapshot(farm){
  if(rosterView?.farm!==farm)return withRoster(farm,()=>staffingSnapshot(farm));
  if(rosterView.staffing)return rosterView.staffing;
  const rows=roster(farm),w=farm.operations.workforce,now=farm.dayClock;
  const today=rules.dayNumber(now),current=clock(farm).index;
  const facts=[today,current,farm.neighborhood.open,...Object.keys(farm.bakery.licenses),null];
  const stations=[],hours=new Map(),candidates=[];
  const deadline=value=>facts.push(value||0,value>now);
  const credentials=record=>{
   facts.push(record.identity,record.hiredAt);
   for(const topic of skillTopics)facts.push(hasTopic(record,topic));
   for(const product of record.products||[])facts.push(product);
   facts.push(null);
  };
  const contract=(key,record)=>{
   credentials(record);
   deadline(record.from);deadline(record.until);deadline(record.paidUntil);
   deadline(record.skillUntil);deadline(record.suite?.until);
   facts.push(record.fromDay,commuteArrival(farm,key,now,record));
  };
  for(const row of rows){
   const {key,worker}=row,open=stationOpen(farm,row),eligible=reliefEligible(farm,row);
   const length=w.hours[staffingSite(key)]||0;
   if(open){stations.push(row);hours.set(key,length);}
   if(eligible)candidates.push(row);
   facts.push(key,worker.hired?worker:null,open,length,eligible);
   const record=person(farm,key);
   if(open||eligible||worker.hired){
    credentials(record);
    facts.push(record.name,record.schedule,record.scheduleOffset,record.overtimeDay,record.fromDay,
     record.skill,cooperates(farm,key),commutes(farm,key,record),commuteArrival(farm,key,now,record));
    for(const product of worker.skills||[])facts.push(product);
    facts.push(null);
    deadline(record.skillUntil);deadline(trainingUntil(farm,key));deadline(worker.paidUntil);
   }
   if(record.agency){facts.push(record.agency.name);contract(key,record.agency);}
   for(const [index,cover] of Object.entries(w.extra[key]||{})){
    facts.push(index,cover.name);
    contract(key,cover);
   }
   facts.push(null);
  }
  for(const [key,record] of Object.entries(w.people)){
   if(!record.substitute&&!record.leaveUntil)continue;
   facts.push(key,record.substitute);
   deadline(record.leaveFrom);deadline(record.leaveUntil);
  }
  facts.push(null);
  for(const [key,cover] of Object.entries(w.personal)){
   facts.push(key);deadline(typeof cover==="object"?cover.from:0);deadline(typeof cover==="object"?cover.until:cover);
  }
  facts.push(null);
  for(let date=today-1;date<=today+7;date++){
   for(const [key,employee] of Object.entries(bookingsOn(farm,date)))facts.push(key,employee);
   facts.push(null);
  }
  const previous=staffingCache.get(farm);
  if(previous&&previous.facts.length===facts.length&&facts.every((value,i)=>value===previous.facts[i])){
   return rosterView.staffing=previous;
  }
  const snapshot={facts,today,current,stations,hours,candidates,candidateKeys:new Set(candidates.map(row=>row.key)),options:new Map(),slots:new Map(),internal:new Map(),qualified:new Map()};
  staffingCache.set(farm,snapshot);
  return rosterView.staffing=snapshot;
 }
 function cachedBunkCount(farm,read){
  return rosterView?.farm===farm?(rosterView.bunks??=read()):read();
 }
 function buildRoster(farm){
  const bakery=root.SunpatchBakery,market=root.SunpatchMarket;
  const rows=[];
  const add=(key,worker,spec,role,workplace,assignment,status,hire,dismiss)=>{
   let products;
   rows.push({key,worker,spec:{...spec,get name(){return employeeName(farm,key,spec.name);}},role,workplace,
    get assignment(){return products??=typeof assignment==="function"?assignment():assignment;},
    get status(){return status();},hire,dismiss});
  };
  for(const [i,field] of rules.FIELDS.entries()){
   add("field:"+i,farm.fieldWorkers[i],rules.FIELD_WORKERS[i],"Field worker",field.shortName,[],
    ()=>rules.fieldWorkerStatus(farm,i),()=>rules.hireFieldWorker(farm,i),()=>rules.dismissFieldWorker(farm,i));
   add("planter:"+i,farm.planters[i],rules.PLANTERS[i],"Planter",field.shortName,rules.fieldPlan(farm,i),
    ()=>rules.planterStatus(farm,i),()=>rules.hirePlanter(farm,i),()=>rules.dismissPlanter(farm,i));
   add("relief:"+i,farm.relief[i],{...rules.RELIEF,name:"Relief hand"},"Relief",field.shortName,[],
    ()=>rules.reliefStatus(farm,i),home=>rules.hireRelief(farm,i,undefined,home),()=>rules.dismissRelief(farm,i));
  }
  add("hauler",farm.hauler,rules.HAULER,"Hauler","Field crates",[],()=>rules.haulerStatus(farm),()=>rules.hireHauler(farm),()=>rules.dismissHauler(farm));
  if(market&&farm.market)add("market",farm.market.worker,market.MARKET_WORKER,"Market attendant","Market",[],
   ()=>farm.market.worker.hired||extraStaff(farm,"market")?market.status(farm):"available",()=>market.hire(farm),()=>market.dismiss(farm));
  if(bakery&&farm.bakery)for(const [id,spec] of Object.entries(bakery.STAFF)){
   if(id==="juiceOperator"&&!farm.juicery.tier)continue;
   const worker=farm.bakery.staff[id];
   const workplace=spec.workplace||{dairy:"Dairy",coop:"Chicken coop",baker:"Bakery",processor:"Workshops"}[id];
   if(worker&&(spec.facility!=="logistics"||logisticsPosition(farm,"bakery:"+id)||worker.hired))add("bakery:"+id,worker,spec,spec.role,workplace,()=>bakery.qualifications(farm,id),
    ()=>bakery.staffStatus(farm,id),home=>bakery.hireStaff(farm,id,undefined,home),()=>bakery.dismissStaff(farm,id));
  }
  if(farm.restaurant?.built)for(const role of root.SunpatchRestaurant.crewSlots.filter(role=>rules.restaurant.roleAvailable(farm,role))){
   const key="restaurant:"+role,spec=root.SunpatchRestaurant.catalog.ROLES[role];
   add(key,farm.restaurant.staff[role],{...spec,name:""},spec.name,"Sunpatch Restaurant",[],
    ()=>rules.restaurant.staffStatus(farm,role),()=>rules.restaurant.hire(farm,role),()=>rules.restaurant.dismiss(farm,role));
  }
  for(const [id,spec] of Object.entries(rules.neighborhood.SERVICES)){
   if(!spec.skill||!farm.neighborhood.open||!farm.neighborhood.services[id])continue;
   const key="civic:"+id,worker=civicWorker(farm,id);
   add(key,worker,{name:spec.role,dailyWage:spec.wage,hirePrice:spec.wage*5},spec.role,spec.name,[],
    ()=>worker.hired||extraStaff(farm,key)?civicStatus(farm,key,worker,spec.skill):"available",()=>civicHire(farm,id),()=>civicDismiss(farm,id));
  }
  if(farm.farmhouse>=4||Object.keys(farm.operations.workforce.reserve).length)for(const index of reliefRosterIndices(farm)){
   const key="reserve:"+index,worker=workerAt(farm,key)||{hired:false,paidUntil:0};
   add(key,worker,{...RESERVE,name:"Permanent relief"},"Permanent relief","Relief pool",()=>qualifiedProducts(farm,key),
    ()=>worker.hired?shift(farm,key,worker):"available",()=>reserveHire(farm,index),()=>dismissReserve(farm,index));
  }
  return rows;
 }
 function transferVacancies(farm,key,rows=roster(farm),permanentRelief=false){
  if(department(key)==="restaurant"||!workerAt(farm,key)?.hired||Object.keys(farm.operations.workforce.extra[key]||{}).length)return [];
  const vacancies=rows.filter(row=>!row.worker.hired&&(department(row.key)!=="restaurant"||permanentRelief&&row.status!=="locked")&&stationOpen(farm,row)&&qualifies(farm,key,row.key));
  if(!key.startsWith("reserve:")&&Object.keys(person(farm,key).levels||{}).length){
   const free=rows.find(row=>row.key.startsWith("reserve:")&&!row.worker.hired);
   if(free)vacancies.push(free);
  }
  return vacancies;
 }
 function transferOptions(farm,key){
  return transferVacancies(farm,key).filter(row=>row.key.startsWith("bakery:")).map(row=>row.key.slice(7));
 }
 function transferQuote(farm,key,to,rows=roster(farm),permanentRelief=false,startDay=0){
  const source=rows.find(row=>row.key===key),target=transferVacancies(farm,key,rows,permanentRelief).find(row=>row.key===to);
  if(!source||!target)return null;
  const record=person(farm,key),base=record.baseWage||source.spec.dailyWage;
  const newBase=Math.max(base,target.spec.dailyWage);
  const supplement=Object.values(farm.operations.workforce.managers).some(manager=>manager.worker===key);
  const opensPosition=stationOpen(farm,source)||key.startsWith("relief:");
  const warning=opensPosition?"This opens the "+source.role+" position at "+source.workplace+".":supplement?
   "The current supervisor post will need reassignment.":key.startsWith("reserve:")?"This removes one employee from the permanent relief pool.":"The employee will leave their current assignment.";
  const trainingEnd=trainingUntil(farm,key);
  const blockers=[startDay>rules.dayNumber(farm.dayClock)&&!overtimePending(farm,key)?"":transferTimingBlock(farm,key),trainingEnd>farm.dayClock?"Training ends Day "+rules.dayNumber(trainingEnd)+" at "+clock(farm,trainingEnd).text:"",
   record.leaveUntil>farm.dayClock||reservedCover(farm,key,farm.dayClock,1e12)||
    (permanentRelief?reliefBookings(farm,key,rules.dayNumber(farm.dayClock)-1,rules.dayNumber(farm.dayClock)+7).some(booking=>shiftInterval(booking.date,booking.index).until>farm.dayClock&&(booking.key!==to||booking.index!==0)):
    bookedBetween(farm,key,farm.dayClock,rules.dayEnd(farm.dayClock)+6*rules.WORKER_DAY_MS))?"Approved coverage is already scheduled":""
  ].filter(Boolean);
  const qualification=roleRequirement(farm,to);
  return {source,target,warning,critical:opensPosition||supplement,blockers,newBase,
   oldWage:workforceWage(farm,key,payInfo(farm,key,source.spec.dailyWage).wage),
   newWage:workforceWage(farm,key,Math.round(newBase*(1+RAISES.filter(days=>(farm.operations.staff[key]?.shifts||0)>=days).length*.08))),
   qualification:[...(qualification?.topics||[]).map(topic=>SKILLS[topic]),...(qualification?.products||[]).filter(id=>qualifiedProducts(farm,key).includes(id)).map(root.SunpatchBakery.qualificationName)].filter(Boolean).join(" · ")};
 }
 function vacancyTransfers(farm,to){
  const rows=roster(farm);
  return rows.filter(row=>row.worker.hired&&(row.key.startsWith("reserve:")||farm.business.suspended[department(row.key)])&&
   !Object.values(farm.operations.workforce.managers).some(manager=>manager.worker===row.key)&&
   transferQuote(farm,row.key,to,rows)?.blockers.length===0);
 }
 function transferTimingBlock(farm,key){
  return overtimePending(farm,key)?"Wait until the booked evening shift is complete.":
   commutes(farm,key)&&clock(farm).index===0?"Commuters can transfer after the day shift ends.":"";
 }
 function permanentReliefQuote(farm,from,to,startDay=0){
  if(!from.startsWith("reserve:")||farm.operations.workforce.extra[to]?.[0])return null;
  return transferQuote(farm,from,to,roster(farm),true,startDay);
 }
 function placeRelief(farm,from,to){
  const quote=permanentReliefQuote(farm,from,to);
  if(!quote)return failure("Choose a qualified relief employee and a vacant permanent day post.");
  if(quote.blockers.length)return failure(quote.blockers.join(" · "));
  return transferEmployee(farm,from,to,true,true);
 }
 function replaceWorker(farm,key,worker){
  const [role,id]=key.split(":");
  if(role==="bakery")farm.bakery.staff[id]=worker;
  else if(role==="restaurant")farm.restaurant.staff[id]=worker;
  else if(role==="market")farm.market.worker=worker;
  else if(role==="hauler")farm.hauler=worker;
  else if(role==="civic")farm.operations.workforce.civic[id]=worker;
  else if(role==="reserve")farm.operations.workforce.reserve[id]=worker;
  else if(role==="field")farm.fieldWorkers[id]=worker;
  else if(role==="relief")farm.relief[id]=worker;
  else if(role==="planter")farm.planters[id]=worker;
 }
 function transferEmployee(farm,key,to,confirm=false,permanentRelief=false,startDay=0){
  // Existing workshop callers use the bakery role ID alone.
  const target=to.includes(":")||["market","hauler"].includes(to)?to:"bakery:"+to;
  const quote=permanentRelief?permanentReliefQuote(farm,key,target,startDay):transferQuote(farm,key,target,roster(farm),false,startDay);
  if(!quote)return failure("Requires a vacant position and a matching qualification. Release separately booked cover before transferring.");
  if(quote.blockers.length)return failure(quote.blockers.join(" · "));
  if(quote.critical&&!confirm)return failure(quote.warning+" Confirm the transfer to accept this gap.");
  const workforce=farm.operations.workforce,worker=workerAt(farm,key),record=person(farm,key);
  const products=qualifiedProducts(farm,key),site=department(key);
  if(workforce.managers[site]?.worker===key)releaseManager(farm,site);
  replaceWorker(farm,target,{hired:true,paidUntil:worker.paidUntil,skills:products,nextAt:0,rotation:0,crops:[],cursor:0,bedCursor:0});
  replaceWorker(farm,key,{hired:false,paidUntil:0,skills:[],assignment:"",nextAt:0,rotation:0,crops:[],cursor:0,bedCursor:0});
  workforce.people[target]={...record,fromDay:startDay,products,baseWage:quote.newBase,name:record.name||quote.source.spec.name};
  if(target.startsWith("reserve:")&&schedule(farm,target)==="standard")workforce.people[target].schedule="pool";
  if(!target.startsWith("reserve:")&&workforce.people[target].schedule==="pool")workforce.people[target].schedule="standard";
  delete workforce.people[key];
  if(permanentRelief){
   // Remove only the transferred employee’s obsolete relief bookings; other staff retain theirs.
   for(const slots of [...Object.values(workforce.bookings),workforce.rota.slots,workforce.rota.tomorrow])
    for(const [position,who] of Object.entries(slots))if(who===key||position===target)delete slots[position];
   delete workforce.backups[key];
   delete workforce.development.transfers[key];
  }
  const previousCourse=farm.business.courses[key];
   if(previousCourse){previousCourse.subject??=rules.business.courseSubject(key);previousCourse.completed=rules.business.coursePortfolio(farm,key);}
   delete workforce.development.pending[key];
   for(const ledger of [workforce.activity,farm.operations.staff,farm.business.courses,farm.business.exposure]){
   if(ledger[key]){ledger[target]=ledger[key];delete ledger[key];}
  }
  for(const report of farm.business.reports)if(report.worker===key)report.worker=target;
  rules.neighborhood.reconcile(farm);
  return success(workforce.people[target].name+" transferred to "+quote.target.workplace+". "+quote.warning);
 }
 const mood=value=>Number.isFinite(value)?Math.max(-8,Math.min(8,Math.trunc(value))):0;
 function cooperates(farm,key){return mood(person(farm,key).morale)>-5;}
 function performanceMorale(farm,key){
  const record=person(farm,key),morale=mood(record.morale);
  return {speed:morale<=-4?1.08:1,risk:Number(morale<=-4)+Number(record.fatigue>=5)};
 }
 function employeeOutage(farm,key){
  return rules.neighborhood.serviceOutage(farm,rules.neighborhood.householdFor(farm,person(farm,key).identity));
 }
 function wellbeing(farm,key){
  const record=person(farm,key),morale=mood(record.morale),fatigue=record.fatigue||0;
  const outage=employeeOutage(farm,key);
  const goal=record.promotionDelays?lifeProfile(farm,key).ambition:"";
  const careerConcern=goal==="Lead a team"&&record.promotionDelays>=2?"Waiting for a path to team leadership":"";
  const reasons=[outage?.label,careerConcern,record.leaveDenials?record.leaveDenials+" leave requests declined":"",
   record.promotionDelays?record.promotionDelays+" promotion reviews missed or declined":""].filter(Boolean);
  return {morale,fatigue,reasons,outage,cooperation:morale>-5,speed:morale<=-4?1.08:1,risk:Number(morale<=-4)+Number(fatigue>=5),
   label:morale<=-4||outage?.days>=3?"Dissatisfied":morale>=2?"Well supported":morale<0?"Concerns growing":"Settled"};
 }
 function applyServiceMorale(farm,key,outage){
  const record=farm.operations.workforce.people[key],today=rules.dayNumber(farm.dayClock);
  if(!record)return false;
  if(outage?.days>=3&&(!record.serviceMoraleDay||today>=record.serviceMoraleDay+2)){
   changeMorale(farm,record,-1);record.serviceMoraleDay=today;return true;
  }
  if(!outage&&record.serviceMoraleDay){
   changeMorale(farm,record,1);record.serviceMoraleDay=0;return true;
  }
  return false;
 }
 function leaveImpact(farm,key){
  const {morale,fatigue}=wellbeing(farm,key);
  return {morale,fatigue,approvedMorale:mood(morale+2),declinedMorale:mood(morale-1),restedFatigue:Math.max(0,fatigue-4)};
 }
 function changeMorale(farm,record,amount){
  record.morale=mood((record.morale||0)+amount);
  record.retentionSince=record.morale<=-7?record.retentionSince||rules.dayNumber(farm.dayClock):0;
 }
 function promotionInfo(farm,key,base){
  const level=person(farm,key).promotion||0,wage=payInfo(farm,key,base).wage;
  const current=rules.business.metrics(farm,key,0,0,level),next=rules.business.metrics(farm,key,0,0,level+1);
  return {wage:workforceWage(farm,key,wage),nextWage:Math.round(wage*(1+(level+1)*.12)),
   actionTime:Math.round(100*current.speed),nextActionTime:Math.round(100*next.speed),risk:current.risk,nextRisk:next.risk,
   supervision:level===0&&Boolean(department(key))&&!(person(farm,key).levels?.supervision>0)};
 }
 function crossProductQuote(farm,row,id){
  const bakery=root.SunpatchBakery,formula=bakery.PROCESSING[id],recipe=bakery.RECIPES[id];
  if(qualifiedProducts(farm,row.key).includes(id))return null;
  const record=person(farm,row.key);
  const eligible=recipe?farm.bakery.licenses[id]&&hasTopic(record,"safety")&&!row.key.startsWith("civic:"):
   formula&&farm.bakery.factories[formula.facility].tier&&hasTopic(record,"equipment")&&!row.key.startsWith("civic:");
  if(!eligible)return null;
  const {price,duration:base}=bakery.productTrainingTerms(id);
  const duration=recipe?bakeryTrainingTime(farm,row.key,base):base;
  return {level:0,duration,price,study:recipe?base:0,blockers:trainingBlockers(farm,row.key,duration)};
 }
 function trainingRoles(farm,key,learning,destination){
  const row=destination?rosterRow(farm,destination):null;
  return destination&&!row?[]:qualifiedRoles(farm,key,learning,row?[row]:undefined).filter(position=>!qualifies(farm,key,position.key));
 }
 function developmentOptions(farm,row,includeScheduled=false,wanted,destination=""){
  if(!row?.worker.hired)return [];
  const key=row.key,bakery=root.SunpatchBakery,options=[];
  const add=(kind,id,name,quote,impact="",cross=[])=>{
   if(quote&&!quote.blockers.some(reason=>!includeScheduled||!(/training in progress|must be working|overlaps approved|overlaps booked/i.test(reason))))options.push({kind,id,name,level:quote.level,price:quote.price,duration:quote.duration,study:quote.study,impact,cross});
  };
  const effects=(a,b)=>[a.speed!==b.speed?`Work action time ${Math.round(a.speed*100)}% → ${Math.round(b.speed*100)}%`:"",
   a.risk!==b.risk?`Routine error points ${a.risk} → ${b.risk}`:"",a.foodRisk!==b.foodRisk?`Food-handling risk ${a.foodRisk} → ${b.foodRisk}`:""].filter(Boolean).join(" · ");
  if(!key.startsWith("civic:")&&(!wanted||["practice","course"].includes(wanted.kind))){
   const course=rules.business.courseInfo(farm,key,row.spec.dailyWage),practice=practiceQuote(farm,row);
   add("practice","","Work Practice",practice,effects(course.current,course.nextPractice));
   add("course","",course.current.course+" course",{...course,level:course.current.level,price:course.cost,
    blockers:rules.business.courseBlockers(farm,row,course)},effects(course.current,course.next));
  }
  for(const topic of !wanted?topics(farm,key):wanted.kind==="topic"?[wanted.id]:[]){
   const quote=topicQuote(farm,key,topic,undefined,destination);
   if(!quote)continue;
   add("topic",topic,SKILLS[topic],quote,effects(quote.current,quote.next)||quote.foundation||
    (quote.qualification?"Qualifies for this civic service":quote.supervision?"Qualifies for supervisor appointment":""),quote.cross);
  }
  const products=!wanted?Object.keys(key==="bakery:baker"?bakery.RECIPES:{...bakery.PROCESSING,...bakery.RECIPES}):
   ["product","crossProduct"].includes(wanted.kind)?[wanted.id]:[];
  for(const id of products){
   const quote=key.startsWith("bakery:")?bakery.skillQuote(farm,key.slice(7),id):null;
   if(quote){
    add("product",id,bakery.qualificationName(id),quote,quote.level===0?"Unlocks independent production":
     `Batch time ${Math.round(quote.speed*100)}% → ${Math.round(quote.nextSpeed*100)}%`);
   }else {
    const cross=crossProductQuote(farm,row,id);
    if(cross)add("crossProduct",id,bakery.qualificationName(id),cross,"Adds this production qualification",
     trainingRoles(farm,key,id,destination));
   }
  }
  return options;
 }
 function teamTrainingQuote(farm,site){
  const bakery=root.SunpatchBakery;
  const applicable=new Set(["bakery","dairy","coop","juicery","logistics","restaurant","grocery",...Object.keys(bakery.FACILITIES)]);
  const workers=[],excluded=[];
  if(!applicable.has(site))return {workers,excluded,price:0,courseCount:0};
  const rows=roster(farm).filter(row=>staffingSite(row.key)===site||
   row.key==="bakery:processor"&&bakery.qualifications(farm,"processor").some(id=>bakery.PROCESSING[id]?.facility===site));
  const candidates=[];
  for(const row of rows){
   const key=row.key,id=key.slice(7),req=roleRequirement(farm,key);
   const primary=person(farm,key),slots=farm.operations.workforce.extra[key]||{};
   const employees=[...(row.worker.hired?[{record:primary,worker:row.worker,shift:undefined}]:[]),
    ...Object.entries(slots).filter(([,worker])=>worker.hired).map(([shift,worker])=>({record:worker,worker,shift:Number(shift)}))];
   for(const {record,worker,shift} of employees){
    const name=record.name||worker.name||row.spec.name;
    if(worker.until){excluded.push({name,reason:"Temporary cover cannot study outside its booked shift"});continue;}
    const topics=req?.topics||[];
    const products=(key==="bakery:processor"?(bakery.FACILITIES[site]?.products||[]):req?.products||[]).filter(product=>{
     const facility=bakery.PROCESSING[product]?.facility;
     return !facility||facility===site;
    });
    // Product lists include every unlocked recipe at the assigned workshop.
    const available=new Set(bakery.availableTrainingProducts(site,farm));
    const lessons=[];
    let price=0,duration=0;
    const add=(id,quote,level)=>{
     lessons.push({id,level:level+1});price+=quote.price;duration+=quote.study||quote.duration;
    };
    const busy=trainingBlockers(farm,key,0,shift);
    if(busy.length||record.teamTraining?.until>farm.dayClock||record.suite?.until>farm.dayClock){
     excluded.push({name,reason:busy.join(" · ")||"Training in progress"});continue;
    }
    for(const topic of topics){
     const quote=topicQuote(farm,key,topic,shift);
     if(quote&&quote.level<quote.limit&&!quote.blockers.length)add(topic,quote,quote.level);
    }
    for(const product of products){
     if(!available.has(product)){
      excluded.push({name,reason:bakery.qualificationName(product)+" is not unlocked"});continue;
     }
     const quote=bakery.skillQuote(farm,id,product,shift);
     if(!quote||quote.level>=3)continue;
     const prerequisite=topics.filter(topic=>["safety","equipment"].includes(topic)&&
      !(record.levels?.[topic]>0||certifiedTopics(record).includes(topic)));
     if(prerequisite.length){
      excluded.push({name,reason:bakery.qualificationName(product)+" requires "+prerequisite.map(t=>SKILLS[t]).join(", ")});continue;
     }
     if(quote.blockers.filter(reason=>!reason.includes("Training in progress")).length){
      excluded.push({name,reason:bakery.qualificationName(product)+" is unavailable"});continue;
     }
     add(product,quote,quote.level);
    }
    if(!lessons.length){excluded.push({name,reason:"No remaining eligible courses"});continue;}
    const blockers=trainingBlockers(farm,key,duration,shift);
    if(blockers.length){excluded.push({name,reason:blockers.join(" · ")});continue;}
    candidates.push({key,shift,name,lessons,price,duration,record});
   }
  }
  // Facility courses run outside the employee's assigned shift. Study pauses
  // during duty and resumes afterwards, including across game days.
  for(const candidate of candidates){
   const {key,shift,duration,name}=candidate,index=shift??0;
   let remaining=duration,cursor=farm.dayClock;
   for(let day=rules.dayNumber(cursor),limit=day+365;remaining>0&&day<limit;day++){
    const interval=shiftInterval(day,index),dayEnd=rules.dayEnd((day-1)*rules.WORKER_DAY_MS);
    if(index===0&&scheduledRest(farm,key,day)){
     const available=Math.max(0,dayEnd-cursor);
     if(remaining<=available){cursor+=remaining;remaining=0;break;}
     remaining-=available;cursor=dayEnd;continue;
    }
    for(const [from,until] of [[cursor,interval.from],[Math.max(cursor,interval.until),dayEnd]]){
     const start=Math.max(cursor,from),available=Math.max(0,until-start);
     if(remaining<=available){cursor=start+remaining;remaining=0;break;}
     remaining-=available;cursor=Math.max(cursor,until);
    }
    cursor=Math.max(cursor,dayEnd*(remaining>0));
   }
   const blockers=trainingBlockers(farm,key,Math.ceil(cursor-farm.dayClock),shift);
   if(remaining>0||blockers.length){
    excluded.push({name,reason:remaining>0?"Training exceeds scheduling horizon":blockers.join(" · ")});continue;
   }
   const {record,...entry}=candidate;
   workers.push({...entry,until:Math.ceil(cursor)});
  }
  return {workers,excluded,price:workers.reduce((n,w)=>n+w.price,0),
   courseCount:workers.reduce((n,w)=>n+w.lessons.length,0)};
 }
 function trainFacilityTeam(farm,site,expected){
  const plan=teamTrainingQuote(farm,site);
  const signature=JSON.stringify(plan.workers.map(({key,shift,lessons,price})=>[key,shift,lessons,price]));
  if(expected!==signature)return failure("Training availability changed. Review the updated plan.");
  if(!plan.workers.length)return failure("No employees can start training without leaving a shift uncovered.");
  const blocked=costFailure(farm,plan.price,[]);
  if(blocked)return blocked;
  for(const worker of plan.workers){
   const record=worker.shift===undefined?(farm.operations.workforce.people[worker.key]??={}):farm.operations.workforce.extra[worker.key][worker.shift];
   record.teamTraining={until:worker.until,lessons:worker.lessons};
  }
  spend(farm,plan.price,{category:"training",label:(BUSINESS[site]||(site==="restaurant"?"Sunpatch Restaurant":site))+" · facility training"});
  return success("Started "+plan.courseCount+" courses for "+plan.workers.length+" employees.");
 }
 function teamTrainingSignature(plan){
  return JSON.stringify(plan.workers.map(({key,shift,lessons,price})=>[key,shift,lessons,price]));
 }
 function trainingSuites(farm,row,includeScheduled=false){
  if(!row?.worker.hired||!root.SunpatchBakery?.trainingSuites)return [];
  const options=developmentOptions(farm,row,includeScheduled).filter(option=>
   ["product","crossProduct"].includes(option.kind)&&option.level===0);
  const byProduct=new Map(options.map(option=>[option.id,option]));
  return root.SunpatchBakery.trainingSuites(farm).flatMap(suite=>{
   const items=suite.products.map(id=>byProduct.get(id)).filter(Boolean);
   if(items.length<2)return [];
   const price=items.reduce((sum,item)=>sum+item.price,0),study=items.reduce((sum,item)=>sum+(item.study||0),0);
   const duration=study?bakeryTrainingTime(farm,row.key,study):items.reduce((sum,item)=>sum+item.duration,0);
   return [{kind:"suite",id:suite.id,name:suite.name+" suite",level:0,price,duration,study,
    impact:"Adds "+items.length+" production qualifications in one enrollment",cross:items.flatMap(item=>item.cross||[]),
    products:items.map(item=>item.id),items}];
  });
 }
 function startTrainingSuite(farm,key,id){
  const row=roster(farm).find(row=>row.key===key&&row.worker.hired),suite=trainingSuites(farm,row).find(item=>item.id===id);
  if(!suite)return failure("This course suite is not available to the employee.");
  const blockers=trainingBlockers(farm,key,suite.duration),blocked=costFailure(farm,suite.price,blockers);
  if(blocked)return blocked;
  person(farm,key).suite={id:suite.id,name:suite.name,products:suite.products,until:Math.floor(farm.dayClock)+suite.duration};
  spend(farm,suite.price,{category:"training",label:suite.name});
  return success(suite.name+" training started.");
 }
 function trainingDeveloped(farm,row){return !developmentOptions(farm,row,true).length;}
 function startDevelopment(farm,key,kind,id){
  const row=roster(farm).find(row=>row.key===key&&row.worker.hired);
  if(!row)return failure("Choose an employed team member.");
  if(kind==="practice")return train(farm,row);
  if(kind==="course")return rules.business.train(farm,key);
  if(kind==="topic")return trainTopic(farm,key,id);
  if(kind==="suite")return startTrainingSuite(farm,key,id);
  if(kind==="product"&&key.startsWith("bakery:"))return root.SunpatchBakery.trainSkill(farm,key.slice(7),id);
  const quote=kind==="crossProduct"?crossProductQuote(farm,row,id):null;
  if(!quote)return failure("This qualification is not available to the employee.");
  const blocked=costFailure(farm,quote.price,quote.blockers);
  if(blocked)return blocked;
  const record=person(farm,key);
  record.crossProduct=id;record.skill=id;record.skillUntil=Math.floor(farm.dayClock)+quote.duration;
  spend(farm,quote.price,{category:"training",label:root.SunpatchBakery.qualificationName(id)+" cross-training"});
  return success("Cross-training started.");
 }
 function matchingRequestOption(farm,row,request,includeScheduled=false){
   if(!row?.worker.hired||request.identity&&request.identity!==person(farm,row.key).identity)return null;
   return developmentOptions(farm,row,includeScheduled,request).find(option=>option.kind===request.kind&&option.id===request.id&&(request.level===undefined||request.level===option.level));
  }
  function requestAlreadyStudying(farm,key,request){
   const record=person(farm,key),stats=farm.operations.staff[key],course=farm.business.courses[key];
   return request.kind==="practice"?stats?.trainingUntil>farm.dayClock:request.kind==="course"?course?.until>farm.dayClock:
    record.skill===request.id&&record.skillUntil>farm.dayClock;
  }
  function progressDevelopment(farm,rows=roster(farm)){
  const store=farm.operations.workforce.development,day=rules.dayNumber(farm.dayClock);
  const newDay=store.checked!==day;
  if(newDay){
  store.checked=day;
  for(const [key,proposal] of Object.entries(store.transfers))if(proposal.expires<day||!workerAt(farm,key)?.hired||workerAt(farm,proposal.to)?.hired)delete store.transfers[key];
  if(day%4===1&&Object.keys(store.transfers).length<2){
   const available=rows.filter(row=>row.worker.hired&&!store.transfers[row.key]&&(farm.operations.staff[row.key]?.shifts||0)>=12&&
    (farm.operations.workforce.inbox[row.key+"|transfer"]||0)<=day);
   for(const row of available.sort((a,b)=>identityHash(a.key+day)-identityHash(b.key+day))){
    const openings=transferVacancies(farm,row.key,rows);
    const profile=lifeProfile(farm,row.key);
    const vacancy=profile.ambition==="Learn another trade"?openings.find(other=>department(other.key)!==department(row.key))||openings[0]:openings[0];
    if(vacancy){store.transfers[row.key]={to:vacancy.key,expires:day+9};break;}
   }
  }
  for(const [key,request] of Object.entries(store.pending))if(request.expires<day||!workerAt(farm,key)?.hired)delete store.pending[key];
  }
  // Target ten NEW requests per farm day, independently of yesterday’s inbox.
  // Retry hourly if fewer eligible employees were available at the start of the day.
  store.history??=[];
  const attempt=Math.floor(farm.dayClock*24/rules.WORKER_DAY_MS);
  const today=store.history.filter(entry=>entry.day===day);
  if(store.attempt===attempt)return newDay;
   store.attempt=attempt;
   let cleaned=false;
   const byKey=new Map(rows.map(row=>[row.key,row]));
   for(const [key,request] of Object.entries(store.pending)){
    const row=byKey.get(key);
    if(request.expires<day||requestAlreadyStudying(farm,key,request)||!matchingRequestOption(farm,row,request,true)){
     delete store.pending[key];cleaned=true;
    }
   }
   if(today.length>=10)return newDay||cleaned;
  store.history=store.history.filter(entry=>entry.day>=day-29);
  const recent=new Set(store.history.map(entry=>JSON.stringify([entry.identity,entry.subject,entry.level])));
  const subjects=new Set(today.map(entry=>entry.subject));
  const candidates=rows.filter(row=>row.worker.hired&&!store.pending[row.key]&&(farm.operations.staff[row.key]?.shifts||0)>=3&&
   (farm.operations.workforce.inbox[row.key+"|develop"]||0)<=day).sort((a,b)=>identityHash(a.key+":"+day)-identityHash(b.key+":"+day));
  let added=today.length;
  const rankedOptions=row=>{
   const identity=person(farm,row.key).identity||row.key;
   const options=developmentOptions(farm,row).filter(option=>!recent.has(JSON.stringify([identity,option.name,option.level])));
   if(!options.length)return [];
   const priority=options.filter(option=>option.cross.some(role=>stationAbsence(farm,role.key,farm.dayClock,true)));
   const busy=farm.operations.staff[row.key]?.busyPrior||0;
   const goal=lifeProfile(farm,row.key).development;
   const seed=identityHash(identity+day);
   const score=option=>(priority.includes(option)?4:0)+(busy>=10&&(option.kind==="practice"||option.kind==="topic")?2:0)+
    (option.kind===goal||(goal==="cross"&&option.cross.length)?1:0);
   const ranked=options.map((option,index)=>({option,score:score(option),tie:identityHash(seed+":"+index)}))
    .sort((a,b)=>b.score-a.score||a.tie-b.tie).map(entry=>entry.option);
   return ranked;
  };
  const pool=candidates.map(row=>{
   let options;
   return {row,identity:person(farm,row.key).identity||row.key,get options(){return options??=rankedOptions(row);}};
  });
  // Prefer different subjects across the entire day; only share a subject
  // across distinct employees if no unused eligible subject remains.
  while(added<10&&pool.length){
   let index=pool.findIndex(entry=>entry.options.some(option=>!subjects.has(option.name)));
   if(index<0)index=pool.findIndex(entry=>entry.options.length);
   if(index<0)break;
   const {row,identity,options}=pool.splice(index,1)[0];
   const pick=options.find(option=>!subjects.has(option.name))||options[0];
   store.pending[row.key]={kind:pick.kind,id:pick.id,level:pick.level,identity:person(farm,row.key).identity,expires:day+9};
   store.history.push({identity,subject:pick.name,level:pick.level,day});
   subjects.add(pick.name);
   added++;store.next=day+1;
  }
  return true;
 }
 function requests(farm,employeeKey,summary=false){
  const day=rules.dayNumber(farm.dayClock),bakery=root.SunpatchBakery;
  const rows=employeeKey?[rosterRow(farm,employeeKey)]:roster(farm);
  return rows.filter(row=>row?.worker.hired).flatMap(row=>{
   const key=row.key,id=key.slice(7),stats=farm.operations.staff[key]||{},record=person(farm,key);
   const choices=[],push=(kind,label,description,value="")=>{
    const code=key+"|"+kind;
    if((farm.operations.workforce.inbox[code]||0)<=day)choices.push({code,key,kind,label,description,value});
   };
   if((stats.shifts||0)>=12+8*(record.promotion||0)&&(record.promotion||0)<2){
    const preview=summary?null:promotionInfo(farm,key,row.spec.dailyWage);
    const goal=summary?"":lifeProfile(farm,key).ambition;
    push("promote","Promotion",goal==="Lead a team"?"Career goal · Lead a team.":goal==="Master a craft"?"Career goal · Master a craft.":"",preview);
   }
   if(((stats.shifts||0)>=8||(stats.shifts||0)>=4&&employeeOutage(farm,key)?.days>=5)&&!(record.leaveUntil>farm.dayClock))
    push("leave","Personal leave","Paid leave through the end of the next farm day. Approval improves morale and reduces fatigue. Repeated denials affect cooperation and can put retention at risk.");
   const proposal=farm.operations.workforce.development.transfers[key];
   if(summary&&proposal?.expires>=day&&!workerAt(farm,proposal.to)?.hired)push("transfer","Department transfer","");
   else if(!summary&&proposal?.expires>=day){
    const quote=transferQuote(farm,key,proposal.to);
    if(quote)push("transfer","Department transfer",quote.source.role+" → "+quote.target.role+" · "+quote.target.workplace+
     ". Would like to use their skills in this open position. "+quote.warning,quote);
   }
   const develop=farm.operations.workforce.development.pending[key];
   if(summary&&develop?.expires>=day&&!requestAlreadyStudying(farm,key,develop)&&(!develop.identity||develop.identity===record.identity))push("develop","Training request","");
   else if(!summary&&develop?.expires>=day){
    const option=matchingRequestOption(farm,row,develop);
    if(option)push("develop","Training request",option.name+" L"+option.level+" → L"+(option.level+1)+". "+option.impact,option);
   }
   const business=department(key),load=stats.busyDay===day?stats.busyToday||0:0;
   if(business&&load>=20&&(stats.busyPrior||0)>=20&&(stats.shifts||0)>=3&&opening(farm,business).level&&
    !farm.operations.workforce.extra[key]?.[opening(farm,business).level]){
    const index=opening(farm,business).level,quote=summary?null:coverageQuote(farm,key,index);
    if(summary)push("coworker","Additional shift cover","");
    if(quote)push("coworker","Additional shift cover",SHIFTS[index].name+" · "+quote.fee+" hiring and "+quote.wage+" gold per worked shift.",String(index));
   }
   return choices.map(choice=>({...choice,employee:row.spec.name}));
  });
 }
 function agencyQuote(farm,key,from=farm.dayClock){
  const row=rosterRow(farm,key);
  if(!row?.worker.hired)return null;
  const bakery=root.SunpatchBakery;
  const skills=row.assignment.filter(product=>row.key==="bakery:baker"?farm.bakery.licenses[product]:Boolean(bakery.PROCESSING[product])).slice(0,1);
  const shifts=clock(farm,from).index===0?2:1;
  return {skills,shifts,price:Math.ceil(row.spec.dailyWage*1.8)*shifts,
   blockers:row.key==="bakery:processor"||row.key==="bakery:baker"||bakery.operatorIds().includes(row.key.slice(7))?
    (skills.length?[]:["No entry-level qualification for this assignment"]):[]};
 }
 function openCoverOptions(farm,key){
  const record=person(farm,key);
  if(record.substitute||record.agency||farm.operations.workforce.extra[key]?.[0]||!(record.leaveUntil>farm.dayClock))return [];
  return coverSuggestions(farm,key,Math.max(farm.dayClock,record.leaveFrom||0),record.leaveUntil).filter(candidate=>!candidate.missing.length);
 }
 function assignOpenCover(farm,key,replacement){
  if(!openCoverOptions(farm,key).some(candidate=>candidate.key===replacement))return failure("That employee is already assigned, unavailable, or lacks the needed qualifications.");
  person(farm,key).substitute=replacement;
  delete farm.operations.workforce.personal[key];
  return success("Replacement booked for the remaining approved leave.");
 }
 function laterCoverage(farm,key){
  const tomorrow=rules.dayEnd(farm.dayClock);
  return withRoster(farm,()=>{
   for(let offset=0;offset<7;offset++){
    const from=tomorrow+offset*rules.WORKER_DAY_MS,until=from+2*rules.WORKER_DAY_MS;
    const candidate=coverSuggestions(farm,key,from,until)[0];
    if(candidate)return {from,candidate};
   }
   return null;
  });
 }
 function approvalReady(farm,request){
  if(request.kind==="transfer")return !request.value.blockers.length;
  if(request.kind==="develop")return rules.affordability(farm,request.value.price,request.value.blockers||[]).ok;
  if(request.kind==="coworker"){
   const q=coverageQuote(farm,request.key,Number(request.value));
   return Boolean(q&&rules.affordability(farm,q.fee,q.blockers).ok);
  }
  if(request.kind==="leave"){
   const record=person(farm,request.key),from=farm.dayClock,until=rules.dayEnd(from)+rules.WORKER_DAY_MS;
   return !(record.overtimeDay>=rules.dayNumber(from)&&record.overtimeDay<=rules.dayNumber(until-1))&&
    !reservedCover(farm,request.key,from,until);
  }
  return true;
 }
 function estateApprovalReady(farm,entry){
  const end=rules.dayEnd(farm.dayClock);
  return rules.affordability(farm,entry.fee).ok&&
   !(entry.kind==="study"&&(reservedDuty(farm,entry.row.key,end+rules.WORKER_DAY_MS)||trainingUntil(farm,entry.row.key)>end))&&
   !(entry.kind==="retirement"&&reservedDuty(farm,entry.row.key,end));
 }
 function decideRequest(farm,code,decision,replacement){
  const request=requests(farm,code.split("|")[0]).find(item=>item.code===code);
  if(!request||!["approve","decline","defer"].includes(decision))return failure("This request was already handled, deferred, or no longer applies.");
  const key=request.key,record=farm.operations.workforce.people[key]??=employeeRecord();
  let feedback="";
  if(decision==="approve"){
   let result;
   if(request.kind==="learn")result=root.SunpatchBakery.trainSkill(farm,key.slice(7),request.value);
   if(request.kind==="transfer")result=transferEmployee(farm,key,request.value.target.key,replacement==="confirm");
   if(request.kind==="develop")result=startDevelopment(farm,key,request.value.kind,request.value.id);
   if(request.kind==="coworker")result=hireCoverage(farm,key,Number(request.value));
   if(request.kind==="leave"){
    let from=farm.dayClock;
    let candidate=replacement;
    if(replacement==="agency-later"){from=rules.dayEnd(farm.dayClock);candidate="agency";}
    if(replacement==="later"){
     const next=laterCoverage(farm,key);
     if(!next)return failure("No internal replacement available over the next seven days.");
     from=next.from;candidate=next.candidate.key;
    }
    const until=rules.dayEnd(from)+rules.WORKER_DAY_MS;
    const overtimeDay=record.overtimeDay;
    if(overtimeDay>=rules.dayNumber(from)&&overtimeDay<=rules.dayNumber(until-1))return failure("Leave overlaps booked evening overtime.");
    const booking=Object.entries(farm.operations.workforce.people).find(([,other])=>other.substitute===key&&overlaps(from,until,other));
    if(booking){
     const covering=roster(farm).find(row=>row.key===booking[0]);
     return {...failure("This employee is booked to cover another station during that leave."+
      (covering?" "+covering.workplace+" needs "+covering.role.toLowerCase()+" cover.":"")),scheduling:true};
    }
    if(candidate&&!(["personal","agency"].includes(candidate))&&!coverSuggestions(farm,key,from,until).some(cover=>cover.key===candidate))
     return failure("That employee is no longer available.");
    if(candidate==="agency"){
     const quote=agencyQuote(farm,key,from);
     if(!quote)return failure("Agency cover is unavailable for this role.");
     const blocked=costFailure(farm,quote.price,quote.blockers);
     if(blocked)return blocked;
     const agency=availableAgency(farm,from,until);
     spend(farm,quote.price,{category:"otherExpense",label:"Agency cover · "+key});
     record.agency={name:agency.name,identity:agency.id,hired:true,paidUntil:until,nextAt:0,rotation:0,skills:quote.skills,
      levels:key.startsWith("civic:")?{[roleTopics(farm,key)[0]]:1}:{},certifications:roleTopics(farm,key)};
    }else delete record.agency;
    record.leaveFrom=Math.floor(from);record.leaveUntil=until;
    const impact=leaveImpact(farm,key);
    changeMorale(farm,record,impact.approvedMorale-impact.morale);
    record.leaveDenials=0;
    if(from<=farm.dayClock)record.fatigue=impact.restedFatigue;
    else record.restOnLeave=true;
    feedback=" Paid leave approved. Morale "+impact.morale+" → "+record.morale+". "+
     (from<=farm.dayClock?"Fatigue "+impact.fatigue+" → "+record.fatigue+".":"Fatigue recovers when leave starts.");
    delete record.substitute;
    if(candidate==="personal")farm.operations.workforce.personal[key]={from,until};
    else if(candidate&&candidate!=="agency")record.substitute=candidate;
   }
   if(request.kind==="promote"){
    record.promotion=(record.promotion||0)+1;
    const morale=record.morale||0;
    changeMorale(farm,record,3);
    feedback=" Promotion approved. Morale "+morale+" → "+record.morale+".";
    record.promotionDelays=0;
    record.lastReviewShift=farm.operations.staff[key]?.shifts||0;
    rules.neighborhood.reconcile(farm);
   }
   if(result&&!result.ok)return result;
  }
  if(decision==="decline"&&["leave","promote"].includes(request.kind)){
   const morale=record.morale||0,key=request.kind==="leave"?"leaveDenials":"promotionDelays";
   record[key]=(record[key]||0)+1;
   changeMorale(farm,record,-1);
   feedback=" Morale "+morale+" → "+record.morale+".";
  }
  if(request.kind==="transfer"&&decision!=="defer")delete farm.operations.workforce.development.transfers[key];
  if(request.kind==="develop"&&decision!=="defer")delete farm.operations.workforce.development.pending[key];
  farm.operations.workforce.inbox[code]=rules.dayNumber(farm.dayClock)+(request.kind==="develop"?(decision==="defer"?2:decision==="decline"?2:1):request.kind==="transfer"?(decision==="defer"?4:decision==="decline"?18:12):
   decision==="defer"?2:decision==="decline"?12:request.kind==="leave"?16:6);
  return success(decision==="approve"?feedback.trim()||"Request approved.":decision==="decline"?"Request declined."+feedback:"Request deferred for two days.");
 }
 function payrollForecast(farm){
  const managers=Object.values(farm.operations.workforce.managers).reduce((sum,manager)=>sum+Math.round(manager.wage*(1+rules.prosperity.supplement(farm))),0);
  return roster(farm).reduce((total,{key,spec,worker})=>{
   const primary=worker.hired?workforceWage(farm,key,payInfo(farm,key,spec.dailyWage).wage):0;
   const coverage=Object.entries(farm.operations.workforce.extra[key]||{}).reduce((sum,[index,cover])=>
    sum+(!cover.until&&(Number(index)||onLeave(farm,key))?Math.round(spec.dailyWage*SHIFTS[index].premium*(1+rules.prosperity.supplement(farm))):0),0);
   return total+primary+coverage;
  },managers);
 }
 function payInfo(farm,key,base){
  const stats=farm.operations.staff[key]||{shifts:0,trained:0,trainingUntil:0};
  base=employeeWage(farm,key,base);
  const stage=RAISES.filter(days=>stats.shifts>=days).length;
  const current=RAISES.filter(days=>stats.shifts-1>=days).length;
  return {...stats,wage:Math.round(base*(1+stage*.08)),currentWage:Math.round(base*(1+current*.08)),
   raiseReady:stage>current,next:RAISES[stage]||0,
   nextWage:stage<RAISES.length?Math.round(base*(1+(stage+1)*.08)):0};
 }
 function startEmployment(farm,key){
  farm.operations.staff[key]={shifts:1,trained:0,trainingUntil:0};
  const who=farm.operations.workforce.people[key]??=employeeRecord();
  who.certifications=[...new Set([...certifiedTopics(who),...roleTopics(farm,key)])];
  who.hiredAt=Math.floor(farm.dayClock);
  const row=rosterRow(farm,key);
  const slot=hiring.get(farm)||directSlot(key);
  const identity=acceptIdentity(farm,slot),legacy=row?.spec.name;
  who.identity=identity.id;
  who.name=legacy&&legacyFull(legacy)===identity.name?legacy:identity.name;
  if(!hiring.has(farm))rules.neighborhood.enroll(farm,key,who,0,row?.spec.dailyWage||100,"",true);
 }
 function dismiss(farm,key){
  const site=department(key);
  if(farm.operations.workforce.managers[site]?.worker===key)releaseManager(farm,site);
  delete farm.operations.staff[key];
  rules.neighborhood.unenroll(farm,person(farm,key).identity);
  delete farm.operations.workforce.people[key];
   delete farm.operations.workforce.development.pending[key];
   delete farm.operations.workforce.development.transfers[key];
   for(const cover of Object.values(farm.operations.workforce.extra[key]||{}))rules.neighborhood.unenroll(farm,cover.identity);
  delete farm.operations.workforce.extra[key];
  delete farm.operations.workforce.personal[key];
  delete farm.operations.workforce.activity[key];
  delete farm.business.courses[key];
  delete farm.business.exposure[key];
 }
 function pay(farm,key,worker,base,now){
  const slots=farm.operations.workforce.extra[key];
  if(slots)for(const [index,cover] of Object.entries(slots)){
   if(cover.until?cover.until<=now:index==="0"&&!(person(farm,key).leaveUntil>now)){
    rules.neighborhood.unenroll(farm,cover.identity);delete slots[index];
   }
  }
  const shiftIndex=clock(farm,now).index,cover=extraStaff(farm,key,now);
  let paid=0;
  const due=!shiftIndex&&worker.hired&&worker.paidUntil<=now&&!(person(farm,key).fromDay>rules.dayNumber(now));
  const wage=due?workforceWage(farm,key,payInfo(farm,key,base).wage):0;
  const reserve=due&&!(key.startsWith("civic:")&&farm.neighborhood.administrator)?rules.seedReserve(farm):0;
  if(due&&farm.coins>=wage+reserve){
   rules.recordCoins(farm,-wage,"wages",{category:"wages",employee:person(farm,key).identity,leave:onLeave(farm,key,now),label:"Payroll · "+(person(farm,key).name||rosterRow(farm,key)?.spec.name||"Staff")});
   if(key.startsWith("bakery:grocery"))rules.grocery.expense(farm,wage);
   worker.paidUntil=rules.dayEnd(now);paid+=wage;
   const stats=farm.operations.staff[key]??={shifts:0,trained:0,trainingUntil:0};
   const record=farm.operations.workforce.people[key]??=employeeRecord();
   if(onLeave(farm,key,now)){
    if(record.restOnLeave){record.fatigue=Math.max(0,(record.fatigue||0)-4);delete record.restOnLeave;}
   }else if(scheduledRest(farm,key,rules.dayNumber(now))){
    record.fatigue=Math.max(0,(record.fatigue||0)-2);
   }else{
    stats.shifts++;
    const previousDay=rules.dayNumber(now)-1;
    const exercised=!key.startsWith("reserve:")||reliefBookings(farm,key,previousDay,previousDay).length>0;
    if(exercised&&stats.shifts%3===0)record.fatigue=Math.min(6,(record.fatigue||0)+1);
    const review=12+8*(record.promotion||0);
    if((record.promotion||0)<2&&stats.shifts>=Math.max(review,record.lastReviewShift||0)+8){
     changeMorale(farm,record,-1);
     record.lastReviewShift=stats.shifts;
     record.promotionDelays=(record.promotionDelays||0)+1;
    }
   }
  }
  if(cover&&!cover.until&&!coverIdentity(farm,key,now)){
   const coverWage=Math.round(base*SHIFTS[shiftIndex].premium*(1+rules.prosperity.supplement(farm)));
   if(cover.paidUntil<=now&&farm.coins>=coverWage+rules.seedReserve(farm)){
    rules.recordCoins(farm,-coverWage,"wages",{category:"wages",employee:cover.identity,label:"Payroll · "+SHIFTS[shiftIndex].name+" cover"});
    cover.paidUntil=rules.dayEnd(now);paid+=coverWage;
   }
  }
  return paid;
 }
 function shift(farm,key,worker,now=farm.dayClock){
  const id=staffingSite(key),index=clock(farm,now).index;
  if(index===0&&borrowedBy(farm,key,now)||(key.startsWith("reserve:")||farm.business.suspended[department(key)])&&reliefAssignment(farm,key,now))return "covering";
  if(key.startsWith("reserve:")){
   if(onLeave(farm,key,now))return "leave";
   if(scheduledRest(farm,key,rules.dayNumber(now)))return "rest";
   if(worker.paidUntil<=now)return "unpaid";
   return trainingUntil(farm,key)>now?"training":commuteArrival(farm,key,now)?"commute":"working";
  }
  if(id&&!opening(farm,id,now).open)return department(key)?"closed":"offshift";
  const cover=extraStaff(farm,key,now);
  if(cover){
   const identity=coverIdentity(farm,key,now),record=identity?person(farm,identity):cover,coverWorker=identity?workerAt(farm,identity):cover;
   const training=identity?Math.max(trainingUntil(farm,identity),record.suite?.until||0):Math.max(cover.skillUntil||0,cover.suite?.until||0);
   return cover.paidUntil<=now?"unpaid":training>now?"training":
    commuteArrival(farm,identity||key,now,record)?"commute":!roleReady(farm,key,record,coverWorker)?"unqualified":"working";
  }
  const overtime=index===1&&worker.hired&&overtimeBooked(farm,key,now);
  if(index&&!overtime)return "offshift";
  if(onLeave(farm,key,now))return "leave";
  if(!index&&person(farm,key).fromDay>rules.dayNumber(now))return "offshift";
  if(!index&&scheduledRest(farm,key,rules.dayNumber(now)))return "rest";
  if(worker.paidUntil<=now)return "unpaid";
  return trainingUntil(farm,key)>now?"training":commuteArrival(farm,key,now)?"commute":
   !roleReady(farm,key,person(farm,key),worker)?"unqualified":"working";
 }
 function trainedRate(farm,key){return rules.business.metrics(farm,key).speed;}
 function fieldWorkTiming(farm,key,field,handling=rules.cultivation(farm,field).handling,training=trainedRate(farm,key+":"+field)){
  const rate=handling*training;
  return {rest:WORK_DELAYS[key]*rate,walkingFactor:key==="planter"?1/Math.sqrt(rate):1};
 }
 function tractorMotion(farm){
  const tractorLevel=tractor(farm);
  return {travelSpeed:1320*tractorLevel.speed/efficiency(farm,"tractor")/(farm.trailers?efficiency(farm,"trailers"):1),
   loadAnimation:340*tractorLevel.loading};
 }
 function trainingPrice(base,level){return 450+base*(5+level*3);}
 function practiceQuote(farm,row){
  const level=farm.operations.staff[row.key]?.trained||0,study=isBakeryTraining(row.key)?rules.WORKER_DAY_MS*(3+level)/24:0;
  const duration=study?bakeryTrainingTime(farm,row.key,study):Math.round(60000*efficiency(farm,"house"));
  return {level,duration,study,price:trainingPrice(row.spec.dailyWage,level),blockers:[
   ...trainingBlockers(farm,row.key,duration),row.status!=="working"&&!(row.key.startsWith("reserve:")&&row.status==="covering")?"Employee must be working":"",
   level>=2?"Work Practice is complete":""].filter(Boolean)};
 }
 function train(farm,{key}){
  const entry=roster(farm).find(row=>row.key===key&&row.worker.hired);
  if(!entry)return failure("Choose an employee on shift.");
  const quote=practiceQuote(farm,entry),blocked=costFailure(farm,quote.price,quote.blockers);
  if(blocked)return blocked;
  const stats=farm.operations.staff[key]??={shifts:0,trained:0,trainingUntil:0};
  stats.trainingTarget=quote.level+1;stats.trainingUntil=Math.floor(farm.dayClock)+quote.duration;
  spend(farm,quote.price,{category:"training",label:entry.spec.name+" · Work Practice"});
  return success(entry.spec.name+" started Work Practice.");
 }
 function finishTraining(farm,now=farm.dayClock){
  let changed=finishTopics(farm,now);
  for(const stats of Object.values(farm.operations.staff))if(stats.trainingTarget&&stats.trainingUntil<=now){
   stats.trained=stats.trainingTarget;stats.trainingUntil=0;delete stats.trainingTarget;changed=true;
  }
  for(const course of Object.values(farm.business.courses))if(course.target&&course.until<=now){
   course.level=course.target;course.until=0;
    if(course.subject)(course.completed??={})[course.subject]=course.level;
    delete course.target;changed=true;
  }
  return changed;
 }
 function spend(farm,price,detail){
  if(farm.coins<price+rules.seedReserve(farm))return false;
  rules.recordCoins(farm,-price,"expenses",detail);
  return true;
 }
 function failure(message){return {ok:false,message};}
 function success(message){return {ok:true,message};}
 return {positionOpen,regularVacancy,teamTrainingQuote,trainFacilityTeam,teamTrainingSignature,initial,SCHEDULES,RESERVE,RELIEF_OFFICES,foodSafetyRequired,foodSafetyReady,roleRequirement,roleTopics,roleMissing,roleReady,certifiedTopics,hasTopic,reserveHire,reliefCapacity,reliefOfficeQuote,expandRelief,assignBackup,schedule,scheduledRest,setSchedule,qualifies,qualifiedRoles,qualificationGuide,qualifiedProducts,coverageDay,coverageWeek,tickRota,normalize,normalizePeople,previousIdentity,canonicalIdentity,clearIdentityMigration,householdPerson,identityFor,employmentBlock,employmentCandidate,nameAdministrator,appointAdministrator,briefing,civicOnCommute,staffingSlot,gapAt,gapOptions,reliefTraining,vacantShift,assignGap,bookGap,releaseGap,reliefShift,setReliefShift,reliefBookings,lifeProfile,estateRequests,decideEstate,trackBriefing,readBriefing,unreadBriefing,housingCompensation,employeeRecord,civicWorker,payCivic,agencyShiftPrice,tempQuote,dateTempQuote,hireTemp,agencyOnly,agencyPlan,bookAgencyPlan,bakeryVacancy,uncovered,openCoverOptions,assignOpenCover,reservedDuty,managerProfile,managerCourse,trainManager,recruitOptions,recruit,employeeName,employeeVisual,displayName,workingPerson:currentTraining,employeeDuty,noteAction,costFailure,HOURS,SHIFTS,BUSINESS,clock,department,staffingSite,logisticsPosition,opening,hoursQuote,upgradeHours,person,extraStaff,workforceWage,coverageQuote,hireCoverage,dismissCoverage,transferEmployee,permanentReliefQuote,placeRelief,transferOptions,transferVacancies,transferQuote,transferTimingBlock,developmentOptions,trainingSuites,startTrainingSuite,trainingDeveloped,startDevelopment,progressDevelopment,vacancyTransfers,commutes,commuteArrival,overtimeQuote,bookOvertime,overtimeBooked,overtimePending,requests,approvalReady,estateApprovalReady,decideRequest,promotionInfo,wellbeing,performanceMorale,employeeOutage,applyServiceMorale,leaveImpact,supervisorLevel,SKILLS,topics,topicQuote,trainTopic,trainingBlockers,isBakeryTraining,bakeryTrainingTime,activeTraining,finishTopics,finishTraining,practiceQuote,reliefAssignment,proficiency,coverSuggestions,coverIdentity,onLeave,agencyQuote,laterCoverage,personalCoverage,personalStations,personalCover,releasePersonal,managerQuote,appointManager,releaseManager,withRoster,managerTick,managerReports,reportAction,dismissReport,payrollForecast,assets,cachedBunkCount,fertilizer,fertilize,useFertilizer,condition,wear,use,serviceInfo,service,efficiency,
  routinePrice,CARGO_BODIES,FERTILIZERS,FERTILIZER_TIERS,cargoBody,upgradeCargoBody,tractor,upgradeTractor,recordTrip,RENTAL_HOURS,tractorRental,rentalQuote,rentTractor,rentalNotice,markRentalNotice,DRIVERS,SERVICE_HOURS,WEAR_RATES,WEAR_GRACE_MS,driverQuote,driverCapacity,driverCargo,driverActive,driverUsage,driverNotice,markDriverNotice,hireDriver,endDriver,tickDriver,roster,rosterRow,payInfo,startEmployment,dismiss,
  pay,shift,trainedRate,fieldWorkTiming,tractorMotion,trainingPrice,train,UPGRADES,WORK_DELAYS,RAISES,FERTILIZER_USES,DRIVER_PRICE,DRIVER_CAPACITY};
}
const api={create,initial,CARGO_BODIES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchOperations=api;
})(typeof window!=="undefined"?window:globalThis);
