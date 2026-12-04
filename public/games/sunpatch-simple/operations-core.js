/* Usage-based service, staff development, and daily contracts. */
(function(root){
"use strict";
const FACTORIES={mill:["Flour mill",900],sugarworks:["Sugarworks",1050],
 gristmill:["Gristmill",1000],creamery:["Creamery",1200]};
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
 {name:"Estate cargo body",capacity:96,price:31000,loading:.72,beds:48}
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
 estate:{name:"Estate logistics crew",price:6700,capacity:180,travel:5200,rest:2400,fields:3,beds:30}
};
const HOURS=[{name:"Standard",label:"09:00–17:00",price:0},{name:"Extended",label:"09:00–22:00",price:4800},{name:"Continuous",label:"24 hours",price:12800}];
const SHIFTS=[{name:"Day",label:"09:00–17:00",premium:1},{name:"Evening",label:"17:00–22:00",premium:1.3},{name:"Overnight",label:"22:00–09:00",premium:1.6}];
const BUSINESS={market:"Market",bakery:"Bakery",dairy:"Dairy",coop:"Coop",mill:"Flour mill",sugarworks:"Sugarworks",creamery:"Creamery",gristmill:"Gristmill"};
const WEAR_RATES=[.28,.17,.09];
const WEAR_GRACE_MS=25*60*1000;
const RAISES=[6,15,30],FERTILIZER_USES=18,DRIVER_PRICE=2850,DRIVER_CAPACITY=48;
const bound=(value,max)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
function initial(){
 return {workforce:{hours:{},extra:{},people:{},inbox:{},personal:{},managers:{},observations:{}},fertilizer:{},fertilizerPreference:"standard",irrigationCycles:{},equipment:{},staff:{},tractor:0,cargoBody:0,driver:{hours:0,used:0,field:-1,arrival:0,trips:0},nextBreakdownAt:0};
}
function create(rules){
 // A Sunpatch day begins at 09:00. The overnight shift ends at the next accounting day.
 function clock(farm,now=farm.dayClock){
  const elapsed=Math.floor((now%rules.WORKER_DAY_MS)*1440/rules.WORKER_DAY_MS),minute=(elapsed+540)%1440;
  const text=String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
  return {text,index:elapsed<480?0:elapsed<780?1:2,...SHIFTS[elapsed<480?0:elapsed<780?1:2]};
 }
 function department(key){
  if(key==="market")return key;
  if(!key.startsWith("bakery:"))return "";
  const id=key.slice(7);
  return root.SunpatchBakery?.STAFF[id]?.facility||({dairy:"dairy",dairyHand:"dairy",coop:"coop",coopHand:"coop",baker:"bakery",counter:"bakery"})[id]||"";
 }
 function businessTier(farm,id){
  const b=farm.bakery;
  return id==="market"?(farm.market?.tier??-1)+1:id==="bakery"?b?.level:
   id==="dairy"?b?.dairyLevel:id==="coop"?b?.coopLevel:b?.factories[id]?.tier;
 }
 function opening(farm,id,now=farm.dayClock){
  const shift=clock(farm,now),level=farm.operations.workforce.hours[id]||0;
  return {...HOURS[level],level,shift,open:shift.index<=level,next:"09:00"};
 }
 function hoursQuote(farm,id){
  const tier=businessTier(farm,id),next=opening(farm,id).level+1,plan=HOURS[next];
  if(!Object.hasOwn(BUSINESS,id)||!plan)return null;
  const minimum=id==="bakery"||id==="dairy"||id==="coop"?next+2:next+1;
  const price=plan.price;
  return {...plan,price,next,blockers:[!(tier>=minimum)?`Building level ${tier||0} / ${minimum}`:"",
   farm.farmhouse<next+1?`Farmhouse level ${farm.farmhouse} / ${next+1}`:""].filter(Boolean)};
 }
 function upgradeHours(farm,id){
  const q=hoursQuote(farm,id);
  if(!q||q.blockers.length||!spend(farm,q.price,{label:BUSINESS[id]+" "+q.name+" hours"}))return failure("Meet the infrastructure and cash requirements.");
  farm.operations.workforce.hours[id]=q.next;return success(BUSINESS[id]+" now opens "+q.label+".");
 }
 function person(farm,key){return farm.operations.workforce.people[key]||{};}
 const SKILLS={safety:"Food safety",allergens:"Allergen handling",equipment:"Equipment operation",customers:"Customer service",
  animals:"Animal care",crops:"Crop handling",logistics:"Logistics",supervision:"Supervisory skills"};
 function topics(farm,key){
  const site=department(key);
  return [...(site==="bakery"?["safety","allergens","customers"]:site==="market"?["customers"]:
   ["dairy","coop"].includes(site)?["animals","equipment"]:site||key==="bakery:processor"?["equipment"]:
   key==="hauler"?["logistics"]:["crops"]),"supervision"];
 }
 function levels(raw){
  return Object.fromEntries(Object.entries(raw||{}).filter(([key,value])=>
   Number.isSafeInteger(value)&&value>=1&&value<=3&&(Object.hasOwn(SKILLS,key)||
   Object.hasOwn(root.SunpatchBakery?.RECIPES||{},key)||Object.hasOwn(root.SunpatchBakery?.PROCESSING||{},key))));
 }
 function workerAt(farm,key){
  const [role,id]=(key||"").split(":");
  if(role==="bakery")return farm.bakery?.staff[id];
  if(role==="market")return farm.market?.worker;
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
 function coverIdentity(farm,key,now=farm.dayClock){
  const record=person(farm,key);
  return clock(farm,now).index===0&&onLeave(farm,key,now)&&workerAt(farm,record.substitute)?.hired?record.substitute:"";
 }
 function currentTraining(farm,key){
  const extra=extraStaff(farm,key);
  const identity=coverIdentity(farm,key);
  return identity?person(farm,identity):extra||person(farm,key);
 }
 function proficiency(farm,key,topic){return currentTraining(farm,key).levels?.[topic]||0;}
 function topicQuote(farm,key,topic,shift){
  const row=roster(farm).find(row=>row.key===key);
  if(!row?.worker.hired||!topics(farm,key).includes(topic))return null;
  const record=shift===undefined?person(farm,key):farm.operations.workforce.extra[key]?.[shift];
  if(!record)return null;
  const level=record.levels?.[topic]||0;
  return {level,price:Math.round((650+row.spec.dailyWage*3)*(1+level*.7)),duration:60000+level*30000,
   blockers:[level>=3?"Fully trained":"",Math.max(record.skillUntil||0,shift===undefined?farm.operations.staff[key]?.trainingUntil||0:0,
    shift===undefined?farm.business.courses[key]?.until||0:0)>farm.dayClock?"Training in progress":"",
    onLeave(farm,key)?"On leave":"",shift===undefined&&borrowedBy(farm,key)?"Assigned as leave cover":""].filter(Boolean)};
 }
 function trainTopic(farm,key,topic,shift){
  const quote=topicQuote(farm,key,topic,shift);
  if(!quote||quote.blockers.length||!spend(farm,quote.price,{category:"training",label:SKILLS[topic]}))return failure("Training requirements are not met.");
  const record=shift===undefined?(farm.operations.workforce.people[key]??={}):farm.operations.workforce.extra[key][shift];
  record.skill=topic;record.skillUntil=Math.floor(farm.dayClock)+quote.duration;
  return success(SKILLS[topic]+" training started.");
 }
 function finishTopics(farm,now=farm.dayClock){
  let changed=false;
  const {people,extra}=farm.operations.workforce;
  for(const record of [...Object.values(people),...Object.values(extra).flatMap(slots=>Object.values(slots))]){
   if(Object.hasOwn(SKILLS,record.skill)&&record.skillUntil<=now){
    const values=record.levels??={};values[record.skill]=Math.min(3,(values[record.skill]||0)+1);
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
   if(from>farm.dayClock||until<=farm.dayClock)continue;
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
   return from<=farm.dayClock&&until>farm.dayClock?[station(key)]:[];
  }));
 }
 function releasePersonal(farm,key){
  const records=farm.operations.workforce.personal;
  for(const id of Object.keys(records))if(station(id)===station(key))delete records[id];
  return success("Personal coverage released.");
 }
 function personalCover(farm,key,until=rules.dayEnd(farm.dayClock)){
  if(!Object.hasOwn(BUSINESS,key)&&!roster(farm).some(row=>row.key===key))return failure("Unknown station.");
  if(personalStations(farm).has(station(key)))return releasePersonal(farm,key);
  farm.operations.workforce.personal[key]=until;
  return success("You volunteered for this station. Jobs remain manual.");
 }
 function borrowedBy(farm,key,now=farm.dayClock){
  return Object.entries(farm.operations.workforce.people).find(([id,record])=>record.substitute===key&&onLeave(farm,id,now))?.[0];
 }
 function reservedCover(farm,key,from,until){
  return Object.values(farm.operations.workforce.people).some(record=>record.substitute===key&&overlaps(from,until,record));
 }
 function coverSuggestions(farm,key,from=farm.dayClock,until=rules.dayEnd(from)+rules.WORKER_DAY_MS){
  const rows=roster(farm),row=rows.find(row=>row.key===key),bakery=root.SunpatchBakery;
  if(!row?.worker.hired)return [];
  const target=department(key),site=bakery?.STAFF[key.slice(7)]?.facility;
  const free=other=>other.worker.hired&&other.key!==key&&(from>farm.dayClock||other.worker.paidUntil>farm.dayClock)&&
   Math.max(farm.operations.staff[other.key]?.trainingUntil||0,farm.business.courses[other.key]?.until||0)<=from&&!overlaps(from,until,person(farm,other.key))&&
   !(person(farm,other.key).skillUntil>from)&&!reservedCover(farm,other.key,from,until);
  const regular=rules.business.metrics(farm,key).speed;
  return rows.filter(free).flatMap(other=>{
   const relevant=site?other.assignment.filter(skill=>bakery.PROCESSING[skill]?.facility===site):[];
   const samePen=["dairy","coop"].includes(target)&&department(other.key)===target&&bakery.staffing(farm,target).required<2;
   const fieldHarvest=/^(field|relief):/.test(key)&&/^(field|relief):/.test(other.key)&&station(other.key)===station(key);
   const dedicatedSpare=site&&relevant.length&&department(other.key)&&farm.business.suspended[department(other.key)];
   const freeFloater=site&&relevant.length&&other.key==="bakery:processor"&&
    !Object.entries(bakery.FACILITIES).some(([facility,spec])=>facility!==site&&
     (other.assignment.some(skill=>spec.products.includes(skill))||farm.production.delegated[facility])&&
     farm.bakery.factories[facility].tier&&!farm.business.suspended[facility]&&
     !rows.some(day=>day.key!==key&&free(day)&&department(day.key)===facility&&(from>farm.dayClock||day.worker.paidUntil>farm.dayClock)&&
      (farm.production.delegated[facility]?[farm.production.delegated[facility].product]:other.assignment.filter(skill=>spec.products.includes(skill))).every(skill=>day.assignment.includes(skill))));
   if(!samePen&&!fieldHarvest&&!dedicatedSpare&&!freeFloater)return [];
   const efficiency=Math.round(100*regular/rules.business.metrics(farm,other.key).speed);
   return [{key:other.key,name:other.spec.name,workplace:other.workplace||"Workshops",relevant,
    missing:row.assignment.filter(skill=>!relevant.includes(skill)),availability:from>farm.dayClock?"Available for the scheduled day shifts":"Available for daytime cover",efficiency}];
  }).sort((a,b)=>a.missing.length-b.missing.length||b.efficiency-a.efficiency);
 }
 function extraStaff(farm,key,now=farm.dayClock){
  const index=clock(farm,now).index;
  if(!index&&!onLeave(farm,key,now))return null;
  const borrower=coverIdentity(farm,key,now);
  if(borrower)return workerAt(farm,borrower);
  if(!index&&person(farm,key).agency)return person(farm,key).agency;
  const id=department(key);
  return id&&opening(farm,id,now).open?farm.operations.workforce.extra[key]?.[index]||null:null;
 }
 function workforceWage(farm,key,base,shift=0){
  return Math.round(base*SHIFTS[shift].premium*(1+(person(farm,key).promotion||0)*.12));
 }
 function coverageQuote(farm,key,index){
  const row=roster(farm).find(r=>r.key===key),id=department(key);
  if(!id||!row?.worker.hired||!SHIFTS[index])return null;
  const wage=Math.round(row.spec.dailyWage*SHIFTS[index].premium);
  const fee=row.spec.hirePrice,staff=farm.operations.workforce.extra[key]?.[index];
  const record=person(farm,key);
  const blockers=[staff||!index&&onLeave(farm,key)&&(record.agency||record.substitute)?"Position already filled":"",index>opening(farm,id).level?"Upgrade the operating hours first":"",
   index===0&&!(onLeave(farm,key))?"Day cover is only needed during approved leave":"",
   rules.housingUsed(farm)>=rules.housingCapacity(farm)?"No free bunk":""].filter(Boolean);
  return {wage,fee,blockers};
 }
 function hireCoverage(farm,key,index){
  const q=coverageQuote(farm,key,index);
  if(!q||q.blockers.length||!spend(farm,q.fee,{label:SHIFTS[index].name+" cover · "+key}))return failure("Coverage is unavailable or unaffordable.");
  (farm.operations.workforce.extra[key]??={})[index]={hired:true,paidUntil:0,nextAt:0,rotation:0,skills:key.startsWith("bakery:")?root.SunpatchBakery.qualifications(farm,key.slice(7)).slice():[]};
  return success("Cover hired. Wages are charged when the shift starts.");
 }
 function dismissCoverage(farm,key,index){
  if(!farm.operations.workforce.extra[key]?.[index])return failure("No cover is hired.");
  delete farm.operations.workforce.extra[key][index];
  return success("Shift cover released.");
 }
 function normalizeWorkforce(raw,farm,state){
  if(!raw)return;
  const bakery=root.SunpatchBakery,known=id=>Boolean(Object.hasOwn(SKILLS,id)||Object.hasOwn(bakery?.RECIPES||{},id)||Object.hasOwn(bakery?.PROCESSING||{},id));
  const names=new Set(Object.values(bakery?.STAFF||{}).map(spec=>spec.name));
  for(const id of Object.keys(BUSINESS))if(businessTier(farm,id))if(raw.hours?.[id])state.workforce.hours[id]=bound(raw.hours[id],2);
  for(const row of roster(farm)){
   if(!row.worker.hired)continue;
   const key=row.key,person=raw.people?.[key];
   if(person)state.workforce.people[key]={levels:levels(person.levels),...(workerAt(farm,person.substitute)?.hired?{substitute:person.substitute}:{}),promotion:bound(person.promotion,2),leaveFrom:bound(person.leaveFrom,1e12),leaveUntil:bound(person.leaveUntil,1e12),
    ...(person.agency?.hired&&person.leaveUntil>farm.dayClock?{agency:{hired:true,paidUntil:bound(person.leaveUntil,1e12),
     nextAt:bound(person.agency.nextAt,1e12),rotation:bound(person.agency.rotation,100),
     skills:Array.isArray(person.agency.skills)?person.agency.skills.filter(known):[]}}:{}),
    ...(known(person.skill)?{skillUntil:bound(person.skillUntil,1e12),skill:person.skill}:{}),
    ...(names.has(person.name)?{name:person.name}:{})};
   for(const index of [0,1,2]){
    const e=raw.extra?.[key]?.[index];
    if(e?.hired===true&&department(key))(state.workforce.extra[key]??={})[index]={levels:levels(e.levels),hired:true,paidUntil:bound(e.paidUntil,1e12),nextAt:bound(e.nextAt,1e12),rotation:bound(e.rotation,100),...(e.skillUntil&&known(e.skill)?{skillUntil:bound(e.skillUntil,1e12),skill:e.skill}:{}),skills:Array.isArray(e.skills)?[...new Set(e.skills.filter(known))]:[]};
   }
  }
  for(const [key,value] of Object.entries(raw.personal||{}).slice(0,50))if(Object.hasOwn(BUSINESS,key)||roster(farm).some(row=>row.key===key))
   state.workforce.personal[key]=typeof value==="object"&&value?{from:bound(value.from,1e12),until:bound(value.until,1e12)}:bound(value,1e12);
  for(const [key,value] of Object.entries(raw.inbox||{}).slice(0,180))state.workforce.inbox[key]=bound(value,1e8);
  for(const id of Object.keys(BUSINESS)){
   const manager=raw.managers?.[id];
   if(manager&&businessTier(farm,id)&&(!manager.worker||department(manager.worker)===id&&workerAt(farm,manager.worker)?.hired))
    state.workforce.managers[id]={worker:manager.worker||"",wage:bound(manager.wage,5000),paidUntil:bound(manager.paidUntil,1e12)};
   for(const key of [id,id+"-conflict"]){
    const entry=raw.observations?.[key];
    if(entry&&state.workforce.managers[id]&&["shortage","equipment","staff","workload","blocked","conflict"].includes(entry.kind)&&
     typeof entry.message==="string"&&typeof entry.key==="string"){
     const req=entry.requirement;
     const requirement=req?.type==="condition"&&req.id===id?{type:"condition",id,amount:1}:
      req?.type==="resource"&&["market","pantry","reserve"].includes(req.from)&&rules.production.product(req.id)?
      {type:"resource",id:req.id,from:req.from,amount:bound(req.amount,100000)}:undefined;
     state.workforce.observations[key]={kind:entry.kind,key:entry.key.slice(0,80),message:entry.message.slice(0,240),
      people:Array.isArray(entry.people)?entry.people.filter(name=>typeof name==="string").slice(0,4).map(name=>name.slice(0,60)):[],
      requirement,available:entry.available===undefined?undefined:bound(entry.available,1000000),required:bound(entry.required,1000000),checked:bound(entry.checked,1e12),
      elapsed:bound(entry.elapsed,rules.WORKER_DAY_MS),dismissed:entry.dismissed===true};
    }
   }
  }
 }
 const OBSERVE_INTERVAL=2000,REPORT_DELAY=30000;
 function managerQuote(farm,id){
  const tier=Object.hasOwn(BUSINESS,id)?businessTier(farm,id):0;
  if(!tier)return null;
  const staff=roster(farm).filter(row=>department(row.key)===id&&row.worker.hired&&
   (person(farm,row.key).levels?.supervision||0)>0);
  return {wage:180+35*tier,hire:1600+350*tier,candidates:staff};
 }
 function appointManager(farm,id,key=""){
  const quote=managerQuote(farm,id),managers=farm.operations.workforce.managers;
  if(!quote||managers[id])return failure("This workplace cannot appoint another manager.");
  const row=quote.candidates.find(row=>row.key===key);
  if(key&&!row)return failure("Supervisory training is required.");
  const fee=key?0:quote.hire;
  const wage=key?Math.ceil(row.spec.dailyWage*.25):quote.wage;
  if(farm.coins<fee+wage+rules.seedReserve(farm))return failure("Not enough cash for the appointment and first shift.");
  if(fee)spend(farm,fee,{label:BUSINESS[id]+" manager recruitment"});
  rules.recordCoins(farm,-wage,"wages",{label:BUSINESS[id]+" manager · first shift"});
  managers[id]={worker:key,wage,paidUntil:rules.dayEnd(farm.dayClock)};
  return success(BUSINESS[id]+" now has a supervisor.");
 }
 function releaseManager(farm,id){
  const managers=farm.operations.workforce.managers;
  if(!managers[id])return failure("No manager at this workplace.");
  delete managers[id];
  delete farm.operations.workforce.observations[id];
  delete farm.operations.workforce.observations[id+"-conflict"];
  return success("Management duties released.");
 }
 function workplaceBlock(farm,id,rows,manual){
  const bakery=root.SunpatchBakery,building=farm.bakery,asset=assets(farm)[id];
  if(asset&&condition(farm,id).broken)return {kind:"equipment",message:"Equipment is broken. Work has stopped.",requirement:{type:"condition",id,amount:1}};
  const busy=rows.filter(row=>(farm.operations.staff[row.key]?.busyPrior||0)>=20&&
   farm.operations.staff[row.key]?.busyDay===rules.dayNumber(farm.dayClock)&&(farm.operations.staff[row.key]?.busyToday||0)>=20);
  if(manual===id)return null;
  if(bakery.FACILITIES[id]){
   const jobs=building.factories[id].jobs;
   const operator=bakery.operator(farm,id);
   if(operator){
    const work=bakery.operatorWork(farm,operator,manual);
    if(work.facility===id&&work.requirement?.type==="resource"&&!jobs.length)
     return {kind:"shortage",message:bakery.qualificationName(work.product)+" production is blocked.",requirement:work.requirement,people:[bakery.staffName(farm,operator)]};
    if(work.facility===id&&!work.ready&&!jobs.length&&work.reason!=="Queue full")
     return {kind:"blocked",message:work.reason,people:[bakery.staffName(farm,operator)]};
   }
   if(!operator)return {kind:"staff",message:"No working operator is qualified for this workshop. Review staffing and product training."};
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
   if(!recipes.length)return {kind:"staff",message:"The current baker needs a licensed recipe qualification."};
  }else if(id==="dairy"||id==="coop"){
   const {spec,pen,tier,due,feedCount}=bakery.livestockInfo(farm,id);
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
  const {managers,observations}=farm.operations.workforce,now=Math.floor(farm.dayClock);
  if(!Object.keys(managers).length)return false;
  if(clock(farm).index)return false;
  const rows=roster(farm);
  let changed=false;
  const findings={};
  for(const [id,manager] of Object.entries(managers)){
   const supervisor=rows.find(row=>row.key===manager.worker);
   if(manager.worker&&!supervisor?.worker.hired){delete managers[id];changed=true;continue;}
   if(manager.paidUntil<=now&&(!manager.worker||supervisor.status==="working")&&farm.coins>=manager.wage+rules.seedReserve(farm)){
    rules.recordCoins(farm,-manager.wage,"wages",{label:BUSINESS[id]+" manager"});
    manager.paidUntil=rules.dayEnd(now);changed=true;
   }
   if(manager.paidUntil<=now||manager.worker&&supervisor.status!=="working")continue;
   const crew=rows.filter(row=>department(row.key)===id&&row.worker.hired);
   const finding=workplaceBlock(farm,id,crew,manual);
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
      people:[...finding.people,competing.name],message:`${BUSINESS[id]} is waiting while ${BUSINESS[competing.site]} has the same stock committed. Review production priorities or move stock.`};
    }
   }
  }
  for(const [id,entry] of Object.entries(findings)){
   const old=observations[id],key=entry.kind+"|"+(entry.requirement?.id||"");
   const elapsed=old?.key===key?old.elapsed+Math.min(OBSERVE_INTERVAL,Math.max(0,now-old.checked)):0;
   if(old?.key!==key||old.elapsed<REPORT_DELAY&&elapsed>=REPORT_DELAY)changed=true;
   observations[id]={...entry,key,elapsed,checked:now,dismissed:old?.key===key&&old.dismissed};
  }
  for(const id of Object.keys(observations))if(!findings[id]){
   const workplace=id.replace(/-conflict$/,""),manager=managers[workplace];
   if(manager&&(manager.paidUntil<=now||workplace===manual||manager.worker&&rows.find(row=>row.key===manager.worker)?.status!=="working"))continue;
   delete observations[id];changed=true;
  }
  return changed;
 }
 function managerReports(farm,id=""){
  return Object.entries(farm.operations.workforce.observations).flatMap(([key,entry])=>{
   const workplace=key.replace(/-conflict$/,"");
   if(entry.dismissed||entry.elapsed<REPORT_DELAY||id&&id!==workplace)return [];
   const req=entry.requirement;
   const available=req?(entry.available??rules.production.stock(farm,req.from)[req.id]??0):0;
   return [{...entry,id:key,workplace,available,required:entry.required||req?.amount||0}];
  });
 }
 function dismissReport(farm,id){
  const entry=farm.operations.workforce.observations[id];
  if(!entry)return failure("This report has cleared.");
  entry.dismissed=true;
  return success("Report archived until the issue changes.");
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
  if(rules.ownsCarrier(farm,4))add("tractor","Tractor",1000);
  if(rules.ownsCarrier(farm,3))add("wheelbarrow","Wheelbarrow",75);
  if(farm.trailers)add("trailers","Trailer set",routinePrice("trailers",farm.trailers));
  for(const [field,name] of rules.FIELDS.entries())if(farm.irrigation[field])add("irrigation:"+field,name.shortName+" irrigation",routinePrice("irrigation",farm.irrigation[field]));
  if(farm.bakery?.level){
   add("bakery","Bakery equipment",690);
   const bakery=root.SunpatchBakery;
   if(bakery)for(let i=0;i<bakery.BAKERY_TIERS[farm.bakery.level].slots;i++)add("oven:"+i,"Oven "+(i+1),560+i*90);
   if(farm.bakery.dairyLevel)add("dairy","Dairy equipment",routinePrice("dairy",farm.bakery.dairyLevel));
   if(farm.bakery.coopLevel)add("coop","Coop equipment",routinePrice("coop",farm.bakery.coopLevel));
   for(const [id,[name,price]] of Object.entries(FACTORIES))if(farm.bakery.factories[id]?.tier)add(id,name,price);
  }
  return result;
 }
 function normalize(raw,farm){
  const state=initial();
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
   if(rules.fieldOpened(farm,i)&&dose)state.fertilizer[i]={remaining:bound(dose.remaining,52),until:bound(dose.until,1e12),...(dose.organic===true?{organic:true}:{}),...(Object.hasOwn(FERTILIZERS,dose.blend)?{blend:dose.blend}:{})};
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
   state.driver={hours,used,field,phase,arrival,tier,trips:bound(driver.trips,10000),
    started:legacy?Math.max(0,Math.min(Math.floor(farm.dayClock),arrival)):bound(driver.started,1e12)};
  }
  for(const {key,worker} of roster(farm)){
   const saved=raw?.staff?.[key];
   if(saved&&worker.hired)state.staff[key]={shifts:bound(saved.shifts,100000),trained:bound(saved.trained,2),
    trainingUntil:bound(saved.trainingUntil,1e12),...(saved.busy?{busy:bound(saved.busy,1000000),busyDay:bound(saved.busyDay,1e8),busyToday:bound(saved.busyToday,1000000),busyPrior:bound(saved.busyPrior,1000000)}:{})};
  }
  normalizeWorkforce(raw?.workforce,farm,state);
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
 function fertilize(farm,field,method="cash",choice=false){
  const info=fertilizer(farm,field,choice);
  if(!FERTILIZER_TIERS.includes(info.blend)||info.blockers.length||!rules.business.purchase(farm,info.price,"fertilizer",method,info.name+" · "+rules.FIELDS[field].shortName))return failure(info.blockers.join(" · ")||"More gold needed for fertilizer.");
  farm.operations.fertilizerPreference=info.blend;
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
  if(item.wear>=100||item.protectedUntil>farm.dayClock)return;
  const rate=WEAR_RATES[item.grade]*(1+Math.min(.45,item.age/1200));
  const wear=(item.carry||0)+amount*rate*scale;
  const whole=Math.floor(wear);
  item.carry=wear-whole;
  item.age=Math.min(10000,item.age+amount);
  const total=item.wear+whole;
  if(total>=100){
   if(farm.dayClock<farm.operations.nextBreakdownAt){item.wear=99;return;}
   const hardship=farm.production.pressure==="struggling"||farm.business.loans.some(loan=>loan.overdue);
   farm.operations.nextBreakdownAt=Math.floor(farm.dayClock)+WEAR_GRACE_MS*(hardship?2:1);
  }
  item.wear=Math.min(100,total);
 }
 function serviceInfo(farm,id){
  const asset=assets(farm)[id];
  if(!asset)return null;
  const state=condition(farm,id);
  return {...asset,...state,service:Math.round(asset.price*(state.broken?3.2:state.condition<=35?1.65:1)),
   replace:Math.round(asset.price*6),upgrade:Math.round(asset.price*(8+state.grade*4))};
 }
 function service(farm,id,action,method="cash"){
  const asset=serviceInfo(farm,id);
  if(!asset||!["service","replace","upgrade"].includes(action))return failure("Choose equipment to service.");
  if(action==="replace"&&!asset.age)return failure("This equipment has no accumulated use.");
  if(action==="service"&&asset.condition===100)return failure("This equipment is already serviced.");
  if(action==="upgrade"&&asset.grade===2)return failure("This equipment is fully upgraded.");
  if(!rules.business.purchase(farm,asset[action],asset.broken&&action==="service"?"repairs":"maintenance",method,asset.name+" "+(asset.broken&&action==="service"?"repair":action)))return failure("Keep enough funds for seeds and this service.");
  farm.operations.equipment[id]={wear:0,age:action==="service"?asset.age:0,grade:asset.grade+Number(action==="upgrade"),protectedUntil:Math.floor(farm.dayClock)+WEAR_GRACE_MS};
  delete farm.business.alerts[id];
  return success(asset.name+" is ready.");
 }
 function efficiency(farm,id){
  const item=condition(farm,id);
  return (item.condition<=35?1.25:1)*(1-.08*item.grade);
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
 function recordTrip(farm,distance){
  if(distance<20||farm.carrier<3)return false;
  if(farm.carrier===3){use(farm,"wheelbarrow",Math.max(1,Math.round(distance/650)),.12);return true;}
  const amount=Math.max(1,Math.round(distance/650*tractor(farm).wear));
  use(farm,"tractor",amount);
  if(farm.trailers)use(farm,"trailers",amount);
  return true;
 }
 const SERVICE_HOURS=[2,4,8],gameHour=rules.WORKER_DAY_MS/24;
 function driverActive(farm){
  const driver=farm.operations.driver;
  return Boolean(driver.phase)||Boolean(driver.hours&&driver.used<driver.hours*gameHour);
 }
 function driverQuote(farm,id,hours=8){
  if(!Object.hasOwn(DRIVERS,id)||!SERVICE_HOURS.includes(hours))return null;
  const spec=DRIVERS[id],price=Math.ceil(spec.price*hours/8);
  const fieldStock=rules.FIELDS.map((field,index)=>({name:field.shortName,count:rules.crateCount(farm,index)})).filter(field=>field.count);
  const trips=Math.floor(hours*gameHour/(spec.travel+spec.rest));
  return {...spec,hours,price,hourly:Math.ceil(price/hours),trips,throughput:trips*spec.capacity,
   fieldStock,waiting:fieldStock.reduce((sum,field)=>sum+field.count,0)};
 }
 function hireDriver(farm,id="commercial",hours=8){
  const quote=driverQuote(farm,id,hours),driver=farm.operations.driver;
  const active=driverActive(farm),extend=active&&driver.tier===id&&driverUsage(farm).needsExtension;
  if(!quote||farm.unlocked<quote.beds||!farm.market||active&&!extend||
   !spend(farm,quote.price,{category:"otherExpense",label:quote.name+" · "+hours+"h service"}))return failure("A contractor is unavailable or cannot be hired.");
  if(extend){
   driver.hours+=hours;
   return success("Service hours added to the existing contract.");
  }
  farm.operations.driver={hours,used:0,field:-1,phase:"",arrival:0,started:0,tier:id,trips:0};
  return success("Contractor hired. Only productive time counts against the allowance.");
 }
 function driverUsage(farm){
  const driver=farm.operations.driver,total=(driver.hours||0)*gameHour;
  const current=driver.phase?Math.max(0,Math.min(farm.dayClock,driver.arrival)-driver.started):0;
  const used=Math.min(total,(driver.used||0)+current),remaining=Math.max(0,total-used);
  const tier=DRIVERS[driver.tier],needsExtension=Boolean(!driver.phase&&remaining>0&&remaining<(tier?.travel+tier?.rest));
  const status=!driverActive(farm)?"No active contract":needsExtension?"Remaining time is shorter than a round trip":({loading:"Collecting",hauling:"Hauling to market",returning:"Returning from delivery"})[driver.phase]||
   (clock(farm).index?"Paused until field shift at 09:00":"Waiting for a deliverable load");
  return {purchased:driver.hours||0,used:used/gameHour,remaining:remaining/gameHour,status,needsExtension};
 }
 function endDriver(farm){
  if(!driverUsage(farm).needsExtension)return failure("Only a balance too short for a trip can be closed.");
  const driver=farm.operations.driver;
  driver.hours=0;driver.used=0;
  return success("Contract closed. The small remaining allowance was forfeited.");
 }
 function tickDriver(farm,deliver,canDeliver=(farm,field)=>root.SunpatchMarket.canDeliverCrate(farm,field)){
  const driver=farm.operations.driver;
  if(!driverActive(farm)||farm.dayClock<driver.arrival)return false;
  const tier=DRIVERS[driver.tier],now=Math.floor(farm.dayClock);
  const candidates=()=>rules.FIELDS.map((_,index)=>index).filter(index=>
   rules.crateCount(farm,index)>0&&canDeliver(farm,index)).sort((a,b)=>rules.crateCount(farm,b)-rules.crateCount(farm,a));
  const leg=(phase,duration,start=now)=>{
   driver.phase=phase;driver.started=start;driver.arrival=start+duration;
  };
  if(driver.phase){
   const arrived=driver.arrival;
   driver.used=Math.min(driver.hours*gameHour,driver.used+Math.max(0,arrived-driver.started));
   if(driver.phase==="loading"){
    if(!rules.crateCount(farm,driver.field)){
     leg("returning",tier.rest,arrived);
     return true;
    }
    leg("hauling",tier.travel-Math.ceil(tier.travel*.35),arrived);
    if(driver.arrival<=now)return tickDriver(farm,deliver,canDeliver);
   }else if(driver.phase==="hauling"){
    let amount=deliver(farm,driver.field,tier.capacity);
    for(const field of candidates().filter(index=>index!==driver.field).slice(0,tier.fields-1)){
     if(amount<tier.capacity)amount+=deliver(farm,field,tier.capacity-amount);
    }
    const delayed=amount>0&&rules.business.recordTask(farm,"driver",{value:amount*20});
    if(amount)driver.trips++;
    leg("returning",tier.rest,arrived+(delayed?4000:0));
   }else{
    driver.phase="";driver.field=-1;driver.arrival=0;driver.started=0;
   }
   return true;
  }
  if(clock(farm).index||driverUsage(farm).needsExtension)return false;
  const field=candidates()[0];
  if(field===undefined)return false;
  driver.field=field;leg("loading",Math.ceil(tier.travel*.35));
  return true;
 }
 function roster(farm){
  const bakery=root.SunpatchBakery,market=root.SunpatchMarket;
  const rows=[];
  const add=(key,worker,spec,role,workplace,assignment,status,hire,dismiss)=>{
   rows.push({key,worker,spec,role,workplace,assignment,status,hire,dismiss});
  };
  for(const [i,field] of rules.FIELDS.entries()){
   add("field:"+i,farm.fieldWorkers[i],rules.FIELD_WORKERS[i],"Field worker",field.shortName,[],
    rules.fieldWorkerStatus(farm,i),()=>rules.hireFieldWorker(farm,i),()=>rules.dismissFieldWorker(farm,i));
   add("planter:"+i,farm.planters[i],rules.PLANTERS[i],"Planter",field.shortName,farm.planters[i].crops,
    rules.planterStatus(farm,i),()=>rules.hirePlanter(farm,i),()=>rules.dismissPlanter(farm,i));
   add("relief:"+i,farm.relief[i],{...rules.RELIEF,name:"Relief hand"},"Relief",field.shortName,[],
    rules.reliefStatus(farm,i),()=>rules.hireRelief(farm,i),()=>rules.dismissRelief(farm,i));
  }
  add("hauler",farm.hauler,rules.HAULER,"Hauler","Field crates",[],rules.haulerStatus(farm),()=>rules.hireHauler(farm),()=>rules.dismissHauler(farm));
  if(market&&farm.market)add("market",farm.market.worker,market.MARKET_WORKER,"Market attendant","Market",[],
   farm.market.worker.hired?market.status(farm):"available",()=>market.hire(farm),()=>market.dismiss(farm));
  if(bakery&&farm.bakery)for(const [id,spec] of Object.entries(bakery.STAFF)){
   const worker=farm.bakery.staff[id];
   const workplace=spec.workplace||{dairy:"Dairy",coop:"Chicken coop",baker:"Bakery",processor:"Workshops"}[id];
   if(worker)add("bakery:"+id,worker,{...spec,name:person(farm,"bakery:"+id).name||spec.name},spec.role,workplace,bakery.qualifications(farm,id),
    bakery.staffStatus(farm,id),()=>bakery.hireStaff(farm,id),()=>bakery.dismissStaff(farm,id));
  }
  return rows;
 }
 function transferOptions(farm,key){
  if(!key.startsWith("bakery:"))return [];
  const bakery=root.SunpatchBakery,id=key.slice(7),staff=farm.bakery.staff[id];
  if(!staff?.hired||!bakery.operatorIds().includes(id)||Object.keys(farm.operations.workforce.extra[key]||{}).length)return [];
  const skills=bakery.qualifications(farm,id);
  return bakery.operatorIds().filter(to=>to!==id&&!farm.bakery.staff[to].hired&&bakery.STAFF[to].facility&&
   farm.bakery.factories[bakery.STAFF[to].facility].tier&&skills.some(skill=>bakery.PROCESSING[skill]?.facility===bakery.STAFF[to].facility));
 }
 function transferEmployee(farm,key,to){
  if(!transferOptions(farm,key).includes(to))return failure("Requires a vacant workplace and a matching qualification. Release existing shift cover before transferring.");
  const id=key.slice(7),target="bakery:"+to,bakery=root.SunpatchBakery,workforce=farm.operations.workforce;
  if(person(farm,key).skillUntil>farm.dayClock||person(farm,key).leaveUntil>farm.dayClock||
   reservedCover(farm,key,farm.dayClock,1e12))return failure("Wait until training, leave or scheduled coverage ends.");
  const staff=farm.bakery.staff;
  staff[to]=staff[id];staff[id]={hired:false,paidUntil:0,assignment:"",skills:[],nextAt:0,rotation:0};
  workforce.people[target]={...person(farm,key),name:person(farm,key).name||bakery.STAFF[id].name};
  delete workforce.people[key];
  for(const ledger of [farm.operations.staff,farm.business.courses,farm.business.exposure]){
   if(ledger[key]){ledger[target]=ledger[key];delete ledger[key];}
  }
  for(const report of farm.business.reports)if(report.worker===key)report.worker=target;
  return success(workforce.people[target].name+" transferred to "+bakery.STAFF[to].workplace+".");
 }
 function requests(farm){
  const day=rules.dayNumber(farm.dayClock),bakery=root.SunpatchBakery;
  return roster(farm).filter(row=>row.worker.hired).flatMap(row=>{
   const key=row.key,id=key.slice(7),stats=farm.operations.staff[key]||{},record=person(farm,key);
   const choices=[],push=(kind,label,description,value="")=>{
    const code=key+"|"+kind;
    if((farm.operations.workforce.inbox[code]||0)<=day)choices.push({code,key,kind,label,description,value});
   };
   if((stats.shifts||0)>=12+8*(record.promotion||0)&&(record.promotion||0)<2)
    push("promote","Promotion",`Wage ${workforceWage(farm,key,payInfo(farm,key,row.spec.dailyWage).wage)} → ${Math.round(payInfo(farm,key,row.spec.dailyWage).wage*(1+((record.promotion||0)+1)*.12))} per day. Shorter action pauses and fewer routine errors.`);
   if((stats.shifts||0)>=8&&!(record.leaveUntil>farm.dayClock))
    push("leave","Personal leave","Paid leave through the end of the next farm day. Plan cover or work the station yourself.");
   const to=transferOptions(farm,key)[0];
   if(to&&(stats.shifts||0)>=4)push("transfer","Department transfer","Move to "+bakery.STAFF[to].workplace+". Existing qualifications and tenure follow the employee.",to);
   if(key.startsWith("bakery:")&&(stats.shifts||0)>=3&&bakery){
    const products=id==="baker"?Object.keys(farm.bakery.licenses):Object.keys(bakery.PROCESSING);
    const skill=products.find(product=>{const quote=bakery.skillQuote(farm,id,product);return quote&&!quote.blockers.length;});
    if(skill){
     const quote=bakery.skillQuote(farm,id,skill);
     push("learn","Sponsored training",bakery.qualificationName(skill)+" · "+quote.price+" gold · "+Math.round(quote.duration/1000)+" seconds of active farm time.",skill);
    }
   }
   const business=department(key),load=stats.busyDay===day?stats.busyToday||0:0;
   if(business&&load>=20&&(stats.busyPrior||0)>=20&&(stats.shifts||0)>=3&&opening(farm,business).level&&
    !farm.operations.workforce.extra[key]?.[opening(farm,business).level]){
    const index=opening(farm,business).level,quote=coverageQuote(farm,key,index);
    if(quote)push("coworker","Additional shift cover",SHIFTS[index].name+" · "+quote.fee+" hiring and "+quote.wage+" gold per worked shift.",String(index));
   }
   return choices.map(choice=>({...choice,employee:row.spec.name}));
  });
 }
 function agencyQuote(farm,key,from=farm.dayClock){
  const row=roster(farm).find(row=>row.key===key);
  if(!row?.worker.hired)return null;
  const bakery=root.SunpatchBakery;
  const skills=row.assignment.filter(product=>row.key==="bakery:baker"?farm.bakery.licenses[product]:Boolean(bakery.PROCESSING[product])).slice(0,1);
  const shifts=clock(farm,from).index===0?2:1;
  return {skills,shifts,price:Math.ceil(row.spec.dailyWage*1.8)*shifts,
   blockers:row.key==="bakery:processor"||row.key==="bakery:baker"||bakery.operatorIds().includes(row.key.slice(7))?
    (skills.length?[]:["No entry-level qualification for this assignment"]):[]};
 }
 function laterCoverage(farm,key){
  const tomorrow=rules.dayEnd(farm.dayClock);
  for(let offset=0;offset<7;offset++){
   const from=tomorrow+offset*rules.WORKER_DAY_MS,until=from+2*rules.WORKER_DAY_MS;
   const candidate=coverSuggestions(farm,key,from,until)[0];
   if(candidate)return {from,candidate};
  }
  return null;
 }
 function decideRequest(farm,code,decision,replacement){
  const request=requests(farm).find(item=>item.code===code);
  if(!request||!["approve","decline","defer"].includes(decision))return failure("This request is no longer pending.");
  if(decision==="approve"){
   const key=request.key,record=farm.operations.workforce.people[key]??={};
   let result;
   if(request.kind==="learn")result=root.SunpatchBakery.trainSkill(farm,key.slice(7),request.value);
   if(request.kind==="transfer")result=transferEmployee(farm,key,request.value);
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
    if(reservedCover(farm,key,from,until))return failure("This employee is booked to cover another station during that leave.");
    if(candidate&&!(["personal","agency"].includes(candidate))&&!coverSuggestions(farm,key,from,until).some(cover=>cover.key===candidate))
     return failure("That employee is no longer available.");
    if(candidate==="agency"){
     const quote=agencyQuote(farm,key,from);
     if(!quote||quote.blockers.length||!spend(farm,quote.price,{category:"otherExpense",label:"Agency cover · "+key}))return failure("Agency cover cannot be booked.");
     record.agency={hired:true,paidUntil:until,nextAt:0,rotation:0,skills:quote.skills};
    }else delete record.agency;
    record.leaveFrom=Math.floor(from);record.leaveUntil=until;
    delete record.substitute;
    if(candidate==="personal")farm.operations.workforce.personal[key]={from,until};
    else if(candidate&&candidate!=="agency")record.substitute=candidate;
   }
   if(request.kind==="promote")record.promotion=(record.promotion||0)+1;
   if(result&&!result.ok)return result;
  }
  farm.operations.workforce.inbox[code]=rules.dayNumber(farm.dayClock)+(decision==="defer"?2:decision==="decline"?12:request.kind==="leave"?16:6);
  return success(decision==="approve"?"Request approved.":decision==="decline"?"Request declined.":"Request deferred for two days.");
 }
 function payrollForecast(farm){
  return Object.values(farm.operations.workforce.managers).reduce((sum,manager)=>sum+manager.wage,0)+roster(farm).filter(row=>row.worker.hired).reduce((total,{key,spec})=>{
   const primary=workforceWage(farm,key,payInfo(farm,key,spec.dailyWage).wage);
   const coverage=Object.keys(farm.operations.workforce.extra[key]||{}).reduce((sum,index)=>
    sum+(!Number(index)&&!(onLeave(farm,key))?0:Math.round(spec.dailyWage*SHIFTS[index].premium)),0);
   return total+primary+coverage;
  },0);
 }
 function payInfo(farm,key,base){
  const stats=farm.operations.staff[key]||{shifts:0,trained:0,trainingUntil:0};
  const stage=RAISES.filter(days=>stats.shifts>=days).length;
  const current=RAISES.filter(days=>stats.shifts-1>=days).length;
  return {...stats,wage:Math.round(base*(1+stage*.08)),currentWage:Math.round(base*(1+current*.08)),
   raiseReady:stage>current,next:RAISES[stage]||0,
   nextWage:stage<RAISES.length?Math.round(base*(1+(stage+1)*.08)):0};
 }
 function startEmployment(farm,key){farm.operations.staff[key]={shifts:1,trained:0,trainingUntil:0};}
 function dismiss(farm,key){
  delete farm.operations.staff[key];
  delete farm.operations.workforce.people[key];
  delete farm.operations.workforce.extra[key];
  delete farm.operations.workforce.personal[key];
  delete farm.business.courses[key];
  delete farm.business.exposure[key];
 }
 function pay(farm,key,worker,base,now){
  if(!(person(farm,key).leaveUntil>now)&&farm.operations.workforce.extra[key]?.[0])delete farm.operations.workforce.extra[key][0];
  const shiftIndex=clock(farm,now).index,cover=extraStaff(farm,key,now);
  let paid=0;
  const wage=workforceWage(farm,key,payInfo(farm,key,base).wage);
  if(!shiftIndex&&worker.hired&&worker.paidUntil<=now&&farm.coins>=wage+rules.seedReserve(farm)){
   rules.recordCoins(farm,-wage,"wages",{category:"wages",label:"Payroll · "+(person(farm,key).name||roster(farm).find(row=>row.key===key)?.spec.name||"Staff")});
   worker.paidUntil=rules.dayEnd(now);paid+=wage;
   const stats=farm.operations.staff[key]??={shifts:0,trained:0,trainingUntil:0};
   if(!onLeave(farm,key,now))stats.shifts++;
  }
  if(cover&&!coverIdentity(farm,key,now)){
   const coverWage=Math.round(base*SHIFTS[shiftIndex].premium);
   if(cover.paidUntil<=now&&farm.coins>=coverWage+rules.seedReserve(farm)){
    rules.recordCoins(farm,-coverWage,"wages",{category:"wages",label:"Payroll · "+SHIFTS[shiftIndex].name+" cover"});
    cover.paidUntil=rules.dayEnd(now);paid+=coverWage;
   }
  }
  return paid;
 }
 function shift(farm,key,worker,now=farm.dayClock){
  const id=department(key),index=clock(farm,now).index;
  if(index===0&&borrowedBy(farm,key,now))return "covering";
  if(id&&!opening(farm,id,now).open)return "closed";
  const cover=extraStaff(farm,key,now);
  if(cover)return cover.paidUntil<=now?"unpaid":cover.skillUntil>now?"training":"working";
  if(!index&&onLeave(farm,key,now))return "leave";
  if(index)return "offshift";
  if(worker.paidUntil<=now)return "unpaid";
  return Math.max(farm.operations.staff[key]?.trainingUntil||0,farm.business.courses[key]?.until||0,person(farm,key).skillUntil||0)>now?"training":"working";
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
 function train(farm,{key}){
  const entry=roster(farm).find(row=>row.key===key);
  if(!entry)return failure("Choose an employee on shift.");
  const {trained}=payInfo(farm,entry.key,entry.spec.dailyWage);
  if(!entry.worker.hired||entry.status!=="working"||trained>=2||
    !spend(farm,trainingPrice(entry.spec.dailyWage,trained),{category:"training",label:entry.spec.name+" work practice"}))return failure("Training needs an on-shift worker and available funds.");
  const stats=farm.operations.staff[entry.key]??={shifts:0,trained:0,trainingUntil:0};
  stats.trained++;
  stats.trainingUntil=Math.floor(farm.dayClock)+Math.round(60000*efficiency(farm,"house"));
  return success(entry.spec.name+" is training.");
 }
 function spend(farm,price,detail){
  if(farm.coins<price+rules.seedReserve(farm))return false;
  rules.recordCoins(farm,-price,"expenses",detail);
  return true;
 }
 function failure(message){return {ok:false,message};}
 function success(message){return {ok:true,message};}
 return {initial,normalize,HOURS,SHIFTS,BUSINESS,clock,department,opening,hoursQuote,upgradeHours,person,extraStaff,workforceWage,coverageQuote,hireCoverage,dismissCoverage,transferEmployee,transferOptions,requests,decideRequest,SKILLS,topics,topicQuote,trainTopic,finishTopics,proficiency,coverSuggestions,coverIdentity,onLeave,agencyQuote,laterCoverage,personalCoverage,personalStations,personalCover,releasePersonal,managerQuote,appointManager,releaseManager,managerTick,managerReports,dismissReport,payrollForecast,assets,fertilizer,fertilize,useFertilizer,condition,wear,use,serviceInfo,service,efficiency,
  routinePrice,CARGO_BODIES,FERTILIZERS,FERTILIZER_TIERS,cargoBody,upgradeCargoBody,tractor,upgradeTractor,recordTrip,DRIVERS,SERVICE_HOURS,WEAR_RATES,WEAR_GRACE_MS,driverQuote,driverActive,driverUsage,hireDriver,endDriver,tickDriver,roster,payInfo,startEmployment,dismiss,
  pay,shift,trainedRate,fieldWorkTiming,tractorMotion,trainingPrice,train,UPGRADES,WORK_DELAYS,RAISES,FERTILIZER_USES,DRIVER_PRICE,DRIVER_CAPACITY};
}
const api={create,initial,CARGO_BODIES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchOperations=api;
})(typeof window!=="undefined"?window:globalThis);
