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
 return {workforce:{hours:{},extra:{},people:{},inbox:{},personal:{}},fertilizer:{},fertilizerPreference:"standard",irrigationCycles:{},equipment:{},staff:{},tractor:0,cargoBody:0,driver:{day:0,field:-1,arrival:0},nextBreakdownAt:0};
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
  if(role==="field")return farm.fieldWorkers[id];
  if(role==="relief")return farm.relief[id];
 }
 function coverIdentity(farm,key,now=farm.dayClock){
  const record=person(farm,key);
  return clock(farm,now).index===0&&record.leaveUntil>now&&workerAt(farm,record.substitute)?.hired?record.substitute:"";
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
    record.leaveUntil>farm.dayClock?"On leave":"",shift===undefined&&borrowedBy(farm,key)?"Assigned as leave cover":""].filter(Boolean)};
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
 function personalStations(farm){
  const active=Object.entries(farm.operations.workforce.personal).filter(([,until])=>until>farm.dayClock);
  return new Set(active.map(([key])=>station(key)));
 }
 function personalCover(farm,key,until=rules.dayEnd(farm.dayClock)){
  if(!Object.hasOwn(BUSINESS,key)&&!roster(farm).some(row=>row.key===key))return failure("Unknown station.");
  const personal=farm.operations.workforce.personal;
  const active=Object.keys(personal).filter(id=>station(id)===station(key)&&personal[id]>farm.dayClock);
  if(active.length){for(const id of active)delete personal[id];return success("Personal coverage released.");}
  personal[key]=until;return success("You volunteered for this station. Jobs remain manual.");
 }
 function borrowedBy(farm,key,now=farm.dayClock){
  return Object.entries(farm.operations.workforce.people).find(([,record])=>record.substitute===key&&record.leaveUntil>now)?.[0];
 }
 function coverSuggestions(farm,key){
  const rows=roster(farm),row=rows.find(row=>row.key===key),bakery=root.SunpatchBakery;
  if(!row?.worker.hired)return [];
  const target=department(key),site=bakery?.STAFF[key.slice(7)]?.facility;
  const free=other=>other.worker.hired&&other.key!==key&&other.worker.paidUntil>farm.dayClock&&
   Math.max(farm.operations.staff[other.key]?.trainingUntil||0,farm.business.courses[other.key]?.until||0)<=farm.dayClock&&!(person(farm,other.key).leaveUntil>farm.dayClock)&&
   !(person(farm,other.key).skillUntil>farm.dayClock)&&!borrowedBy(farm,other.key)&&!coverIdentity(farm,other.key);
  const regular=rules.business.metrics(farm,key).speed;
  return rows.filter(free).flatMap(other=>{
   const relevant=site?other.assignment.filter(skill=>bakery.PROCESSING[skill]?.facility===site):[];
   const samePen=["dairy","coop"].includes(target)&&department(other.key)===target;
   const fieldHarvest=/^(field|relief):/.test(key)&&/^(field|relief):/.test(other.key)&&station(other.key)===station(key);
   const dedicatedSpare=site&&relevant.length&&department(other.key)&&farm.business.suspended[department(other.key)];
   const freeFloater=site&&relevant.length&&other.key==="bakery:processor"&&
    !Object.entries(bakery.FACILITIES).some(([facility,spec])=>facility!==site&&
     (other.assignment.some(skill=>spec.products.includes(skill))||farm.production.delegated[facility])&&
     farm.bakery.factories[facility].tier&&!farm.business.suspended[facility]&&
     !rows.some(day=>day.key!==key&&free(day)&&department(day.key)===facility&&day.worker.paidUntil>farm.dayClock&&
      (farm.production.delegated[facility]?[farm.production.delegated[facility].product]:other.assignment.filter(skill=>spec.products.includes(skill))).every(skill=>day.assignment.includes(skill))));
   if(!samePen&&!fieldHarvest&&!dedicatedSpare&&!freeFloater)return [];
   const efficiency=Math.round(100*regular/rules.business.metrics(farm,other.key).speed);
   return [{key:other.key,name:other.spec.name,workplace:other.workplace||"Workshops",relevant,
    missing:row.assignment.filter(skill=>!relevant.includes(skill)),availability:"Available for daytime cover",efficiency}];
  }).sort((a,b)=>a.missing.length-b.missing.length||b.efficiency-a.efficiency);
 }
 function extraStaff(farm,key,now=farm.dayClock){
  const index=clock(farm,now).index;
  if(!index&&!(person(farm,key).leaveUntil>now))return null;
  const borrower=coverIdentity(farm,key,now);
  if(borrower)return workerAt(farm,borrower);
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
  const blockers=[staff?"Position already filled":"",index>opening(farm,id).level?"Upgrade the operating hours first":"",
   index===0&&!(person(farm,key).leaveUntil>farm.dayClock)?"Day cover is only needed during approved leave":"",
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
   if(person)state.workforce.people[key]={levels:levels(person.levels),...(workerAt(farm,person.substitute)?.hired?{substitute:person.substitute}:{}),promotion:bound(person.promotion,2),leaveUntil:bound(person.leaveUntil,1e12),
    ...(known(person.skill)?{skillUntil:bound(person.skillUntil,1e12),skill:person.skill}:{}),
    ...(names.has(person.name)?{name:person.name}:{})};
   for(const index of [0,1,2]){
    const e=raw.extra?.[key]?.[index];
    if(e?.hired===true&&department(key))(state.workforce.extra[key]??={})[index]={levels:levels(e.levels),hired:true,paidUntil:bound(e.paidUntil,1e12),nextAt:bound(e.nextAt,1e12),rotation:bound(e.rotation,100),...(e.skillUntil&&known(e.skill)?{skillUntil:bound(e.skillUntil,1e12),skill:e.skill}:{}),skills:Array.isArray(e.skills)?[...new Set(e.skills.filter(known))]:[]};
   }
  }
  for(const [key,value] of Object.entries(raw.personal||{}).slice(0,50))if(Object.hasOwn(BUSINESS,key)||roster(farm).some(row=>row.key===key))
   state.workforce.personal[key]=bound(value,1e12);
  for(const [key,value] of Object.entries(raw.inbox||{}).slice(0,180))state.workforce.inbox[key]=bound(value,1e8);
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
  if(driver?.day===rules.dayNumber(farm.dayClock)){
   state.driver={day:driver.day,field:Number.isInteger(driver.field)&&rules.fieldOpened(farm,driver.field)?driver.field:-1,
    arrival:bound(driver.arrival,1e12),tier:Object.hasOwn(DRIVERS,driver.tier)?driver.tier:"commercial",
    trips:bound(driver.trips,10000)};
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
 function driverActive(farm){return farm.operations.driver.day===rules.dayNumber(farm.dayClock);}
 function driverQuote(farm,id){
  if(!Object.hasOwn(DRIVERS,id))return null;
  const spec=DRIVERS[id],time=rules.WORKER_DAY_MS/3-farm.dayClock%rules.WORKER_DAY_MS;
  const fieldStock=rules.FIELDS.map((field,index)=>({name:field.shortName,count:rules.crateCount(farm,index)})).filter(field=>field.count);
  const trips=Math.max(0,Math.floor((time+spec.rest-1)/(spec.travel+spec.rest)));
  return {...spec,trips,throughput:trips*spec.capacity,fieldStock,waiting:fieldStock.reduce((sum,field)=>sum+field.count,0)};
 }
 function hireDriver(farm,id="commercial"){
  const quote=driverQuote(farm,id);
  if(!quote||!quote.trips||farm.unlocked<quote.beds||!farm.market||driverActive(farm)||
   !spend(farm,quote.price,{category:"otherExpense",label:quote.name+" day hire"}))return failure("A daily contract is unavailable.");
  farm.operations.driver={day:rules.dayNumber(farm.dayClock),field:-1,arrival:0,tier:id,trips:0};
  return success("Driver hired until dawn.");
 }
 function tickDriver(farm,deliver){
  const driver=farm.operations.driver;
  if(!driverActive(farm)||farm.dayClock<driver.arrival)return false;
  const tier=DRIVERS[driver.tier]||DRIVERS.commercial;
  const candidates=rules.FIELDS.map((_,index)=>index).filter(index=>rules.crateCount(farm,index)>0)
   .sort((a,b)=>rules.crateCount(farm,b)-rules.crateCount(farm,a));
  if(driver.field!==-1){
   let amount=deliver(farm,driver.field,tier.capacity);
   for(const field of candidates.filter(index=>index!==driver.field).slice(0,tier.fields-1)){
    if(amount<tier.capacity)amount+=deliver(farm,field,tier.capacity-amount);
   }
   const delayed=amount>0&&rules.business.recordTask(farm,"driver",{value:amount*20});
   driver.field=-1;driver.arrival=Math.floor(farm.dayClock)+tier.rest+(delayed?4000:0);
   driver.trips=(driver.trips||0)+1;
   return true;
  }
  if(!candidates.length||farm.dayClock%rules.WORKER_DAY_MS+tier.travel>=rules.WORKER_DAY_MS/3)return false;
  driver.field=candidates[0];driver.arrival=Math.floor(farm.dayClock)+tier.travel;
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
  if(person(farm,key).skillUntil>farm.dayClock||person(farm,key).leaveUntil>farm.dayClock)return failure("Wait until training or leave ends.");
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
    if(replacement&&replacement!=="personal"&&!coverSuggestions(farm,key).some(candidate=>candidate.key===replacement))
     return failure("That employee is no longer available.");
    record.leaveUntil=rules.dayEnd(farm.dayClock)+rules.WORKER_DAY_MS;
    delete record.substitute;
    if(replacement==="personal")farm.operations.workforce.personal[key]=record.leaveUntil;
    else if(replacement)record.substitute=replacement;
   }
   if(request.kind==="promote")record.promotion=(record.promotion||0)+1;
   if(result&&!result.ok)return result;
  }
  farm.operations.workforce.inbox[code]=rules.dayNumber(farm.dayClock)+(decision==="defer"?2:decision==="decline"?12:request.kind==="leave"?16:6);
  return success(decision==="approve"?"Request approved.":decision==="decline"?"Request declined.":"Request deferred for two days.");
 }
 function payrollForecast(farm){
  return roster(farm).filter(row=>row.worker.hired).reduce((total,{key,spec})=>{
   const primary=workforceWage(farm,key,payInfo(farm,key,spec.dailyWage).wage);
   const coverage=Object.keys(farm.operations.workforce.extra[key]||{}).reduce((sum,index)=>
    sum+(!Number(index)&&!(person(farm,key).leaveUntil>farm.dayClock)?0:Math.round(spec.dailyWage*SHIFTS[index].premium)),0);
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
   if(!(person(farm,key).leaveUntil>now))stats.shifts++;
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
  if(person(farm,key).leaveUntil>now)return "leave";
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
 return {initial,normalize,HOURS,SHIFTS,BUSINESS,clock,department,opening,hoursQuote,upgradeHours,person,extraStaff,workforceWage,coverageQuote,hireCoverage,dismissCoverage,transferEmployee,transferOptions,requests,decideRequest,SKILLS,topics,topicQuote,trainTopic,finishTopics,proficiency,coverSuggestions,coverIdentity,personalStations,personalCover,payrollForecast,assets,fertilizer,fertilize,useFertilizer,condition,wear,use,serviceInfo,service,efficiency,
  routinePrice,CARGO_BODIES,FERTILIZERS,FERTILIZER_TIERS,cargoBody,upgradeCargoBody,tractor,upgradeTractor,recordTrip,DRIVERS,WEAR_RATES,WEAR_GRACE_MS,driverQuote,driverActive,hireDriver,tickDriver,roster,payInfo,startEmployment,dismiss,
  pay,shift,trainedRate,fieldWorkTiming,tractorMotion,trainingPrice,train,UPGRADES,WORK_DELAYS,RAISES,FERTILIZER_USES,DRIVER_PRICE,DRIVER_CAPACITY};
}
const api={create,initial,CARGO_BODIES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchOperations=api;
})(typeof window!=="undefined"?window:globalThis);
