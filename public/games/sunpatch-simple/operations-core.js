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
 local:{name:"Local tractor contractor",price:950,capacity:18,travel:16500,rest:6500,trips:16,fields:1,beds:12},
 commercial:{name:"Commercial hauler",price:2850,capacity:72,travel:8000,rest:3500,trips:38,fields:1,beds:12},
 estate:{name:"Estate logistics crew",price:6700,capacity:180,travel:5200,rest:2400,trips:65,fields:3,beds:30}
};
const WEAR_RATES=[.28,.17,.09];
const WEAR_GRACE_MS=15*60*1000;
const RAISES=[6,15,30],FERTILIZER_USES=18,DRIVER_PRICE=2850,DRIVER_CAPACITY=48;
const bound=(value,max)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
function initial(){
 return {fertilizer:{},fertilizerPreference:"standard",irrigationCycles:{},workshops:{reserve:0,budget:0,day:0,spent:0,configured:false},equipment:{},staff:{},tractor:0,cargoBody:0,driver:{day:0,field:-1,arrival:0},nextBreakdownAt:0};
}
function create(rules){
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
  if(raw?.workshops){
   const legacyDefaults=!raw.workshops.configured&&raw.workshops.reserve===5000&&raw.workshops.budget===1500;
   state.workshops={reserve:legacyDefaults?0:bound(raw.workshops.reserve,1e7),budget:legacyDefaults?0:bound(raw.workshops.budget,1e7),configured:raw.workshops.configured===true,
    day:bound(raw.workshops.day,1e8),spent:bound(raw.workshops.spent,1e8)};
  }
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
    trips:bound(driver.trips,65)};
  }
  for(const {key,worker} of roster(farm)){
   const saved=raw?.staff?.[key];
   if(saved&&worker.hired)state.staff[key]={shifts:bound(saved.shifts,100000),trained:bound(saved.trained,2),
    trainingUntil:bound(saved.trainingUntil,1e12)};
  }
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
  const spec=DRIVERS[id],time=rules.dayEnd(farm.dayClock)-farm.dayClock;
  const fieldStock=rules.FIELDS.map((field,index)=>({name:field.shortName,count:rules.crateCount(farm,index)})).filter(field=>field.count);
  const trips=Math.min(spec.trips,Math.max(0,Math.floor((time+spec.rest-1)/(spec.travel+spec.rest))));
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
  if(!candidates.length||(driver.trips||0)>=tier.trips||farm.dayClock+tier.travel>=rules.dayEnd(farm.dayClock))return false;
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
   if(worker)add("bakery:"+id,worker,spec,spec.role,workplace,worker.assignment==="cream+butter"?["cream","butter"]:worker.assignment?[worker.assignment]:[],
    bakery.staffStatus(farm,id),()=>bakery.hireStaff(farm,id),()=>bakery.dismissStaff(farm,id));
  }
  return rows;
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
  delete farm.business.courses[key];
  delete farm.business.exposure[key];
 }
 function pay(farm,key,worker,base,now){
  const wage=payInfo(farm,key,base).wage;
  if(!worker.hired||worker.paidUntil>now||farm.coins<wage+rules.seedReserve(farm))return 0;
  rules.recordCoins(farm,-wage,"wages",{category:"wages",label:"Payroll · "+(roster(farm).find(row=>row.key===key)?.spec.name||"Staff")});worker.paidUntil=rules.dayEnd(now);
  const stats=farm.operations.staff[key]??={shifts:0,trained:0,trainingUntil:0};
  stats.shifts++;
  return wage;
 }
 function shift(farm,key,worker,now=farm.dayClock){
  if(worker.paidUntil<=now)return "unpaid";
  return Math.max(farm.operations.staff[key]?.trainingUntil||0,farm.business.courses[key]?.until||0)>now?"training":"working";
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
 return {initial,normalize,assets,fertilizer,fertilize,useFertilizer,condition,wear,use,serviceInfo,service,efficiency,
  routinePrice,CARGO_BODIES,FERTILIZERS,FERTILIZER_TIERS,cargoBody,upgradeCargoBody,tractor,upgradeTractor,recordTrip,DRIVERS,WEAR_RATES,WEAR_GRACE_MS,driverQuote,driverActive,hireDriver,tickDriver,roster,payInfo,startEmployment,dismiss,
  pay,shift,trainedRate,fieldWorkTiming,tractorMotion,trainingPrice,train,UPGRADES,WORK_DELAYS,RAISES,FERTILIZER_USES,DRIVER_PRICE,DRIVER_CAPACITY};
}
const api={create,initial,CARGO_BODIES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchOperations=api;
})(typeof window!=="undefined"?window:globalThis);
