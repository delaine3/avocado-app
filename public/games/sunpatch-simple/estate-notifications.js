/* A bounded Farm Office journal fed by the existing simulation checkpoints. */
(function(root){
"use strict";
const categories={maintenance:"Maintenance",staffing:"Staffing",production:"Production",deliveries:"Deliveries",finance:"Finances",willow:"Willow Lane"};
const modes={daily:"Daily briefing",weekly:"Weekly briefing",quiet:"Urgent alerts only"};
const limit=240;
const initial=()=>({rows:[],open:{},urgent:{},lastDigest:0,mode:"daily",muted:{}});
const safeText=(text,max)=>typeof text==="string"?text.slice(0,max):"";
const positive=n=>Number.isSafeInteger(n)&&n>0?n:0;
function create(rules){
 const date=f=>rules.dayNumber(f.dayClock);
 function record(f,category,department,key,label,amount=1,{urgent=false,tab="",target="",once=false,location="",onDay=date(f)}={}){
  const s=f.notifications;
  if(!s||!Object.hasOwn(categories,category)||!positive(amount))return false;
  const day=onDay,row=s.rows.find(item=>item.day===day&&item.key===key&&item.category===category&&item.department===department);
  if(row){
   if(!once)row.amount+=amount;
   row.urgent||=urgent;
   if(location&&!(row.locations??=[]).includes(location)&&row.locations.length<12)row.locations.push(location);
   return !once;
  }
  s.rows.unshift({day,category,department,key,label,amount,urgent,tab,target,...(location?{locations:[location]}:{})});
  s.rows.length=Math.min(s.rows.length,limit);
  return true;
 }
 function classify(item){
  const prefix=item.key.split(":")[0];
  if(prefix==="service"||item.tab==="service")return "maintenance";
  if(prefix==="loan"||item.tab==="finance"||prefix==="incident")return "finance";
  if(["contracts","regional","transport","logistics"].includes(item.tab))return "deliveries";
  if(["requests","gaps","personal","staff","coverage"].includes(item.tab)&&!item.key.startsWith("housing-"))return "staffing";
  return /^(services|housing|community)/.test(item.key)||item.tab==="neighborhood"?"willow":"production";
 }
 function observe(f,items){
  const s=f.notifications;
  if(!s)return false;
  const open={};
  let changed=false;
  for(const item of items){
   // Incidents are recorded with their actual type and location when they occur.
   if(item.key.startsWith("incident:"))continue;
   const category=classify(item);
   const department=item.tab==="reports"?item.title.split(" · ")[0]:categories[category];
   open[item.key]=[category,department,safeText(item.title,100)];
   if(!Object.hasOwn(s.open,item.key)){
    changed=record(f,category,department,item.key,safeText(item.title+" · "+item.detail,200),1,
     {tab:item.tab,target:item.id,once:true})||changed;
   }
  }
  for(const [key,[category,department,label]] of Object.entries(s.open))if(!Object.hasOwn(open,key)){
   changed=record(f,category,department,"resolved:"+key,"Resolved · "+label)||changed;
  }
  if(changed)s.open=open;
  return changed;
 }
 function incident(f,report,department,issue){
  return record(f,"finance",department,report.type+":"+Number(report.serious||report.estate),issue,1,
   {urgent:report.serious||report.estate,tab:"incidents",target:String(report.id),location:safeText(rules.operations.BUSINESS[report.asset]||rules.operations.assets(f)[report.asset]?.name,100)});
 }
 function alert(f,items){
  const s=f.notifications;
  if(!s)return null;
  const candidates=[];
  for(const loan of f.business.loans)if(loan.overdue)candidates.push({key:"loan:"+loan.id+":"+loan.overdue,
   category:"finance",label:"A payment is overdue",tab:"finance",target:loan.id});
  if(Object.values(f.economy?.behind||{}).some(d=>d<date(f)))candidates.push({
   key:"accounts:"+Math.min(...Object.values(f.economy.behind)),category:"finance",label:"Operating bills remain unpaid",tab:"finance",target:""});
  for(const id of ["utilities","health","fire"])if(f.neighborhood.unfunded[id]&&f.neighborhood.services[id])
   candidates.push({key:"public-funding:"+id,category:"willow",label:rules.neighborhood.SERVICES[id].name+" is unfunded",tab:"laneBuildings",target:id});
  for(const row of f.business.reports)if(!row.resolution&&(row.serious||row.estate))candidates.push({key:"incident:"+row.id,
   category:"finance",label:"A serious incident requires review",tab:"incidents",target:String(row.id)});
  for(const item of items){
   if(item.key.startsWith("retention:")){
    const key=item.key.slice("retention:".length),since=rules.operations.person(f,key).retentionSince;
    if(since&&since+10<=date(f)+1)candidates.push({key:item.key,category:"staffing",label:item.title,tab:"requests",target:""});
   }
   if(item.rank!==0||!item.key.startsWith("service:")||!rules.operations.condition(f,item.id).broken)continue;
   if(rules.economy?.managed(f,item.id)&&rules.affordability(f,item.cost).ok&&!rules.economy.arrears(f))continue;
   candidates.push({key:item.key,category:"maintenance",label:item.title,tab:"service",target:item.id});
  }
  const active=new Set(candidates.map(row=>row.key));
  for(const key of Object.keys(s.urgent))if(!active.has(key))delete s.urgent[key];
  const pending=candidates.filter(item=>!Object.hasOwn(s.urgent,item.key));
  if(!pending.length)return null;
  for(const row of pending){
   s.urgent[row.key]=true;
   const previous=s.rows.find(item=>item.key===row.key||item.tab==="incidents"&&row.tab==="incidents"&&item.target===row.target);
   if(previous)previous.urgent=true;
   else record(f,row.category,categories[row.category],row.key,row.label,1,{urgent:true,once:true,tab:row.tab,target:row.target});
  }
  return pending.length===1?pending[0]:{label:pending.length+" urgent estate issues",tab:"notifications",target:""};
 }
 function digest(f){
  const s=f.notifications,today=date(f);
  if(!s||s.mode==="quiet"||s.lastDigest>=today||s.mode==="weekly"&&today%7!==1)return null;
  const from=Math.max(1,today-(s.mode==="weekly"?7:1),s.lastDigest);
  const rows=s.rows.filter(row=>row.day>=from&&row.day<today&&!s.muted[row.category]);
  if(!rows.length)return null;
  s.lastDigest=today;
  return {label:(s.mode==="weekly"?"Weekly estate briefing":"Daily estate briefing")+" · "+rows.length+" summaries",
   tab:"notifications",target:""};
 }
 function configure(f,option){
  const s=f.notifications;
  if(Object.hasOwn(modes,option))s.mode=option;
  else if(Object.hasOwn(categories,option))s.muted[option]=!s.muted[option];
  else return {ok:false,message:"Choose a notification preference."};
  return {ok:true,message:"Notification preferences saved."};
 }
 function history(f,query=""){
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return f.notifications.rows.filter(row=>{
   const text=[row.label,row.department,categories[row.category],"day "+row.day,...(row.locations||[])].join(" ").toLowerCase();
   return terms.every(term=>text.includes(term));
  });
 }
 function normalize(raw,f){
  if(!raw)return;
  const s=f.notifications;
  if(Object.hasOwn(modes,raw.mode))s.mode=raw.mode;
  s.lastDigest=Math.min(date(f),positive(raw.lastDigest));
  for(const key of Object.keys(categories))if(raw.muted?.[key]===true)s.muted[key]=true;
  const validKey=key=>typeof key==="string"&&key.length<=180&&!Object.hasOwn(Object.prototype,key);
  if(Array.isArray(raw.rows))for(const row of raw.rows.slice(0,limit)){
   if(!row||!Object.hasOwn(categories,row.category)||!validKey(row.key)||!positive(row.day)||!positive(row.amount)||row.day>date(f))continue;
   s.rows.push({day:row.day,category:row.category,department:safeText(row.department,100),key:row.key,label:safeText(row.label,200),
    amount:row.amount,urgent:row.urgent===true,tab:safeText(row.tab,30),target:safeText(row.target,160),
    ...(Array.isArray(row.locations)?{locations:row.locations.slice(0,12).map(value=>safeText(value,100)).filter(Boolean)}:{})});
  }
  for(const [key,value] of Object.entries(raw.open||{}).slice(0,1500))if(validKey(key)&&Array.isArray(value)&&Object.hasOwn(categories,value[0]))
   s.open[key]=[value[0],safeText(value[1],100),safeText(value[2],100)];
  for(const [key,value] of Object.entries(raw.urgent||{}).slice(0,limit))if(validKey(key)&&value===true)s.urgent[key]=true;
 }
 return {categories,modes,record,observe,incident,alert,digest,configure,history,normalize};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchEstateNotifications=api;
})(typeof globalThis==="undefined"?this:globalThis);
