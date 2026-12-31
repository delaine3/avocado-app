/* Activity invoices and capital planning. Work records counters; dawn settles accounts. */
(function(root){
"use strict";
const overhead={market:12,bakery:27,mill:14,sugarworks:16,creamery:25,chocolateFactory:28,
 dairy:12,coop:8,juicery:25,logistics:28,grocery:32,restaurant:36,transit:12};
const unitCosts={market:3,bakery:24,mill:9,sugarworks:11,creamery:19,chocolateFactory:22,dairy:13,coop:9,
 juicery:20,logistics:2,grocery:6,restaurant:22};
const consumption={utilities:20,roads:7,daycare:29,school:32,health:18,safety:6,fire:5,park:4,shops:5};
const accounts={
 businessFixed:["Business premises and standing costs","fixed"], businessUsage:["Workshop, handling and shop consumption","variable"],
 transportUsage:["Tractor and freight operating costs","variable"], welfare:["Employee welfare contributions","fixed"],
 pensions:["Employee pension contributions","fixed"]
};
const count=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,1e9):0;
const initial=()=>({day:0,auto:true,work:{},use:{},rates:{},pensions:{},welfare:0,road:0,lastRoad:0,volumes:{},
 homes:{},due:{},behind:{},last:{fixed:0,variable:0},leave:0,lastLeave:0});
function create(rules){
 const O=rules.operations,N=rules.neighborhood;
 const date=f=>rules.dayNumber(f.dayClock);
 const track=(bag,id,n)=>{if(n>0)bag[id]=(bag[id]||0)+n;};
 const forecastCache=new WeakMap();
 function tier(f,id){
  const bakery=f.bakery;
  return bakery?.factories[id]?.tier||({bakery:bakery?.level,dairy:bakery?.dairyLevel,coop:bakery?.coopLevel,market:f.market?.tier,
   logistics:f.logistics.tier,juicery:f.juicery.tier,grocery:f.grocery.level,restaurant:f.restaurant.level||Number(f.restaurant.built),
   transit:f.transit?.infrastructure?.depot||Number(Boolean(f.transit?.fleet.length)),house:f.farmhouse,
   tractor:f.operations.tractor+1,trailers:f.trailers})[id]||0;
 }
 function fixed(f,storage=rules.grocery.storageCosts(f)){
  return Object.entries(overhead).reduce((total,[id,base])=>{
   const level=tier(f,id);
   if(!level)return total;
   const hours=[8,13,24][f.operations.workforce.hours[id]||0]||8;
   const open=f.business.suspended[id] ? .35 : 1;
   return total+Math.ceil(base*(1+(level-1)*.46)*hours/8*open);
  },storage.fixed);
 }
 function produce(f,site,units){
  if(!unitCosts[site]||!units||!f.economy||site==="market"&&!f.market.tier)return;
  if(["grocery","logistics","restaurant"].includes(site))O.use(f,site,Math.max(1,Math.ceil(units/12)),.45);
  track(f.economy.volumes,site,units);
  track(f.economy.work,"businessUsage",Math.round(units*(unitCosts[site]+Math.max(0,tier(f,site)-1)*3)));
 }
 function transport(f,distance,capacity,payload,contract=false){
  if(!f.economy||distance<=0||capacity<=0)return;
  const load=Math.min(1,Math.max(0,payload/capacity));
  track(f.economy.work,"transportUsage",Math.round(distance/650*(40+capacity*.8)*(1+load*.45)*(contract?.8:1)));
  f.economy.road+=Math.round(distance/650*(1+load)*Math.max(1,capacity/24));
 }
 function freight(f,fields,capacity,quantity,route){
  const distance=route==="regional"?5300:route==="grocery"?2200:fields.reduce((sum,index,i)=>{
   const a=rules.FIELDS[index],b=i?rules.FIELDS[fields[i-1]]:null;
   return sum+(b?Math.hypot(a.offsetX-b.offsetX,a.offsetY-b.offsetY):1900+Math.hypot(a.offsetX,a.offsetY)*.62);
  },0)*2;
  transport(f,distance,capacity,quantity,true);
 }
 function busFuel(base,route,seats,passengers){
  return Math.ceil(base*(route==="regional"?1.45:route==="work"?1.08:.92)*(1+.16*passengers/seats));
 }
 function activity(f,id,n){if(f.economy)track(f.economy.use,id,n);}
 function payroll(f,amount,employee,leave){
  if(!f.economy)return;
  if(leave)f.economy.leave+=amount;
  if(f.unlocked<18)return;
  f.economy.welfare+=Math.round(amount*.020);
  if(employee)track(f.economy.pensions,employee,Math.max(1,Math.round(amount*.027)));
 }
 function noteHomes(f,ids){
  if(f.economy)for(const id of ids)f.economy.homes[id]=date(f);
 }
 function housing(f,homes,groups){
  const residents={};
  for(const {household} of groups)track(residents,household.home,household.adults+household.children);
  return homes.reduce((sum,home)=>{
   const age=date(f)-(f.economy.homes[home.id]||date(f));
   return sum+Math.ceil(home.units*(2+home.beds)*Math.min(3,Math.floor(age/20))+(residents[home.id]||0)*(1+home.quality));
  },0);
 }
 function civic(f,id,used,capacity){
  if(!capacity)return 0;
  const traffic=id==="roads"?f.economy.lastRoad:0;
  return Math.ceil((Math.min(used,capacity)*(consumption[id]||0)+traffic*3)/10);
 }
 function assetTerms(f,id){
  const family=id.split(":")[0],level=family==="civic"?f.neighborhood.services[id.split(":")[1]]||1:
   family==="irrigation"?f.irrigation[Number(id.split(":")[1])]||1:family==="oven"?f.bakery.level:tier(f,family);
  const duty=family==="tractor"?1120:family==="oven"?830:family==="wheelbarrow"?1000:1000;
  return {factor:1+Math.max(0,level-1)*.18,life:Math.ceil(duty*(1+Math.max(0,level-1)*.12))};
 }
 function managed(f,id){
  if(!f.economy?.auto)return false;
  const site=id.startsWith("oven:")?"bakery":id;
  const supervisor=f.operations.workforce.managers[site];
  return Boolean(f.neighborhood.administrator||
   supervisor?.paidUntil>f.dayClock&&!(supervisor.trainingUntil>f.dayClock));
 }
 function maintain(f,id,projected=0){
  if(!managed(f,id)||f.business.suspended[id])return false;
  const item=O.condition(f,id),{life}=assetTerms(f,id);
  const action=item.age>=life?"replace":item.condition<=64||item.condition<82&&item.condition-projected*.28<=35?"service":"";
  if(!action)return false;
  // Finance uses the same quotes and cash reserve as a manual repair or replacement.
  const result=O.service(f,id,action);
  if(!result.ok)return false;
  f.economy.rates[id]=projected;
  return true;
 }
 function arrears(f){return Object.values(f.economy.due).reduce((a,b)=>a+b,0);}
 function settle(f){
  const s=f.economy,today=date(f);
  if(!s||s.day>=today)return false;
  f.economy.day=today;forecastCache.delete(f);
  if(f.neighborhood.open){
   for(const id of Object.keys(f.neighborhood.homes))if(!s.homes[id])s.homes[id]=today;
  }
  s.lastRoad=s.road;s.road=0;s.lastLeave=s.leave;s.leave=0;
  if(s.lastLeave)rules.notifications?.record(f,"staffing","Payroll","paid-leave","Gold paid during approved leave",s.lastLeave,{tab:"finance"});
  const storage=rules.grocery.storageCosts(f);
  const fresh={businessFixed:fixed(f,storage),businessUsage:Math.round((s.work.businessUsage||0)/10)+storage.variable,
   transportUsage:Math.round((s.work.transportUsage||0)/10),welfare:s.welfare};
  s.last={fixed:fresh.businessFixed+fresh.welfare,variable:fresh.businessUsage+fresh.transportUsage};
  for(const [id,n] of Object.entries(fresh))track(s.due,id,n);
  for(const [site,quantity] of Object.entries(s.volumes))rules.notifications?.record(f,"production",O.BUSINESS[site]||site,
   "activity:"+site,site==="logistics"?"Items handled last shift":"Units processed or sold last shift",
   quantity,{tab:site==="logistics"?"logistics":"workshops",onDay:Math.max(1,today-1)});
  s.welfare=0;s.work={};s.volumes={};
  s.due.pensions=Object.values(s.pensions).reduce((sum,n)=>sum+n,0);
  s.last.fixed+=s.due.pensions;
  for(const [id,[label,type]] of Object.entries(accounts)){
   const amount=s.due[id];
   if(!amount){delete s.due[id];continue;}
   if(!rules.affordability(f,amount).ok){s.behind[id]??=today;continue;}
   rules.recordCoins(f,-amount,"expenses",{category:id,label,classification:type});
   if(id==="pensions"){
    for(const [employee,amount] of Object.entries(s.pensions))rules.prosperity.pension(f,employee,amount);
    s.pensions={};
   }
   delete s.due[id];delete s.behind[id];
  }
  for(const id of Object.keys(O.assets(f))){
   const measured=s.use[id]||0;
   s.rates[id]=Math.round(((s.rates[id]??measured)*2+measured)/3);
   if(!arrears(f))maintain(f,id,s.rates[id]);
  }
  s.use={};
  rules.transit?.maintain?.(f);
  return true;
 }
 function classify(kind,detail){
  if(kind==="wages")return "fixed";
  if(kind!=="expenses")return "";
  if(detail?.classification)return detail.classification;
  if(["capital","assetPurchase"].includes(detail?.category))return "capital";
  if(["repayments","supplier"].includes(detail?.category))return "financing";
  if(["housing","infrastructure","premiums"].includes(detail?.category))return "fixed";
  return "variable";
 }
 function forecast(f,payrollForecast){
  const now=f.dayClock,cached=forecastCache.get(f);
  if(cached&&now-cached.at<rules.WORKER_DAY_MS/96)return cached.info;
  const today=date(f),prior=[];
  for(let day=Math.max(1,today-7);day<today;day++){
   const row=f.ledger["day-"+day];
   if(row)prior.push(row);
  }
  const mean=(rows,measure)=>rows.length?Math.round(rows.reduce((sum,row)=>sum+measure(row),0)/rows.length):0;
  const civic=f.neighborhood.open?N.fundingPlan(f).items.filter(row=>!row.payroll):[];
  const localBill=row=>row.cost-(rules.regional?.civicContribution(f,row.id,row.cost)||0);
  const publicCosts=civic.reduce((sum,row)=>sum+Math.max(0,localBill(row)-(row.variable||0)),0);
  const civicArrears=civic.filter(row=>f.neighborhood.unfunded[row.id]).reduce((sum,row)=>sum+localBill(row),0);
  const premiums=Object.entries(f.business.policies).reduce((sum,[id,row])=>sum+(row.renew?rules.business.POLICIES[id].premium:0),0);
  const fixedCost=payrollForecast+fixed(f)+publicCosts+premiums+(f.unlocked>=18?Math.round(payrollForecast*.047):0);
  const measured=prior.filter(row=>row.variable!==undefined||row.expenses===0);
  const variable=mean(measured,row=>row.variable||0);
  const revenue=mean(prior,row=>row.revenue);
  const capital=[];let provision=0;
  for(const [id,asset] of Object.entries(O.assets(f))){
   const state=O.condition(f,id),usage=f.economy.rates[id]||0,terms=assetTerms(f,id);
   if(!usage&&state.condition>64&&state.age<terms.life)continue;
   const quote=O.serviceInfo(f,id);
   provision+=quote.replace*usage/terms.life;
   const replace=today+Math.ceil(Math.max(0,terms.life-state.age)/Math.max(usage,1));
   const service=today+Math.ceil(Math.max(0,state.condition-64)/Math.max(usage*.28,1));
   if(replace<=service||replace<=today+14)capital.push({id,name:asset.name,day:replace,cost:quote.replace,action:"Replacement"});
   if(service<replace&&service<=today+14)capital.push({id,name:asset.name,day:service,cost:quote.service,action:"Service"});
  }
  for(const loan of f.business.loans)capital.push({id:loan.id,name:loan.id==="supplier"?"Supplier account":loan.id,day:loan.due,cost:Math.min(loan.balance,loan.payment),action:"Installment"});
  for(const item of rules.transit?.maintenancePlan?.(f)||[])capital.push(item);
  const info={fixed:fixedCost,variable,revenue,surplus:revenue-fixedCost-variable,arrears:arrears(f)+civicArrears,
   revenueDays:prior.length,variableDays:measured.length,
   provision:Math.round(provision),capital:capital.sort((a,b)=>a.day-b.day||b.cost-a.cost).slice(0,8)};
  forecastCache.set(f,{at:now,info});
  return info;
 }
 function normalize(raw,f){
  const s=f.economy,today=date(f);
  if(!raw){s.day=today;return;}
  for(const key of ["road","lastRoad","leave","lastLeave","welfare"])s[key]=count(raw[key]);
  s.day=Math.min(today,count(raw.day));s.auto=raw.auto!==false;
  for(const bucket of ["work","use","rates","pensions","homes","due","behind","volumes"]){
   for(const [key,value] of Object.entries(raw[bucket]||{})){
    if(/^[\w:-]{1,120}$/.test(key)&&!Object.hasOwn(Object.prototype,key)&&count(value))s[bucket][key]=count(value);
   }
  }
  for(const key of ["fixed","variable"])s.last[key]=count(raw.last?.[key]);
 }
 return {produce,transport,freight,busFuel,activity,payroll,noteHomes,housing,civic,assetTerms,managed,maintain,settle,arrears,classify,forecast,normalize};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchEstateEconomy=api;
})(typeof globalThis==="undefined"?this:globalThis);
