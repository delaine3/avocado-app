/* A bounded Farm Office journal fed by the existing simulation checkpoints. */
(function(root){
"use strict";
const categories={maintenance:"Maintenance",staffing:"Staffing",production:"Production",deliveries:"Deliveries",finance:"Finances",willow:"Willow Lane"};
const modes={daily:"Daily briefing",weekly:"Weekly briefing",quiet:"Urgent alerts only"};
const limit=240;
const initial=()=>({rows:[],urgent:{},lastDigest:0,mode:"daily",muted:{}});
const safeText=(text,max)=>typeof text==="string"?text.slice(0,max):"";
const positive=n=>Number.isSafeInteger(n)&&n>0?n:0;
function create(rules){
 const date=f=>rules.dayNumber(f.dayClock);
 function record(f,category,department,key,label,amount=1,{urgent=false,tab="",target="",once=false,location="",locations=[],onDay=date(f)}={}){
  const s=f.notifications;
  if(!s||!Object.hasOwn(categories,category)||!positive(amount))return false;
  const places=[...new Set([location,...locations].filter(Boolean))].slice(0,12);
  const day=onDay,row=s.rows.find(item=>item.day===day&&item.key===key&&item.category===category&&item.department===department);
  if(row){
   if(!once)row.amount+=amount;
   row.urgent||=urgent;
   if(places.length)row.locations=[...new Set([...(row.locations||[]),...places])].slice(0,12);
   return !once;
  }
  s.rows.unshift({day,category,department,key,label,amount,urgent,tab,target,...(places.length?{locations:places}:{})});
  s.rows.length=Math.min(s.rows.length,limit);
  return true;
 }
 function group(item){
  const [prefix,site,detail]=item.key.split(":");
  const location=item.title.split(" · ")[0];
  if(prefix==="rota"||prefix==="gap")return {category:"staffing",department:location,key:prefix,
   label:prefix==="rota"?"Upcoming shifts needing review":"Shifts needing cover",tab:"gaps"};
  if(prefix==="retention"||prefix==="request"||prefix==="resident")return {category:"staffing",department:"People",
   key:prefix,label:"Employee requests and staffing concerns",tab:"requests"};
  if(["services","move","housing-request","willow","community"].includes(prefix)||["neighborhood","laneBuildings"].includes(item.tab))
   return {category:"willow",department:"Willow Lane",key:prefix,
    label:prefix==="move"||prefix==="housing-request"?"Households needing housing review":"Community services needing review",tab:"neighborhood",
    location:prefix==="willow"?location:""};
  if(prefix==="service")return {category:"maintenance",department:"Equipment",key:"condition",label:"Equipment needing service",tab:"service",target:item.id,location};
  if(prefix==="loan")return {category:"finance",department:"Accounts",key:"payment",label:"Account payments needing review",tab:"finance",location};
  if(prefix==="manager")return {category:"production",department:location,key:"manager:"+site+":"+(detail||"").split("|")[0],
   label:item.detail||"Manager report",tab:"reports",target:item.id};
  if(item.tab==="contracts"||item.tab==="regional"||item.tab==="logistics"||item.tab==="transport"||/^(contract|dispatch|freight)/.test(prefix))
   return {category:"deliveries",department:"Dispatch",key:prefix,label:item.detail||"Dispatch updates",tab:item.tab||"logistics"};
  return {category:"production",department:location,key:prefix,label:item.detail||item.title,tab:item.tab,target:item.id};
 }
 function observe(f,items,previous=f.operations.workforce.daily.open){
  if(!f.notifications)return false;
  const active=new Set(items.map(item=>item.key)),batches=new Map();
  function add(item,resolved){
   const row=group(item);
   if(resolved)row.key="resolved:"+row.key;
   const key=[row.category,row.department,row.key].join("|");
   if(!batches.has(key))batches.set(key,{...row,resolved,amount:0,locations:new Set()});
   const bucket=batches.get(key);
   bucket.amount++;
   if(row.location)bucket.locations.add(row.location);
  }
  for(const item of items)if(!Object.hasOwn(previous,item.key)&&!item.key.startsWith("incident:"))add(item,false);
  for(const [key,title] of Object.entries(previous))if(!active.has(key)&&!key.startsWith("incident:"))add({key,title},true);
  for(const row of batches.values())record(f,row.category,row.department,row.key,
   row.resolved?"Resolved · "+row.label:row.label,row.amount,{tab:row.tab,target:row.target,locations:[...row.locations]});
  return batches.size>0;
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
  for(const [key,value] of Object.entries(raw.urgent||{}).slice(0,limit))if(validKey(key)&&value===true)s.urgent[key]=true;
 }
 return {categories,modes,record,observe,incident,alert,digest,configure,history,normalize};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchEstateNotifications=api;
})(typeof globalThis==="undefined"?this:globalThis);
