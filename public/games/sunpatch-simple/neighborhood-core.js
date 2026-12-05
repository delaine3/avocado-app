/* Household and neighborhood rules. Employment lives in the shared workforce. */
(function(root){
"use strict";
const DISTRICT={beds:43,price:9600,name:"Willow Lane"};
const HOMES=[
 {id:"flats",name:"Garden apartments",type:"Apartment",beds:1,units:2,price:4800},
 {id:"terrace",name:"Willow apartments",type:"Apartment",beds:2,units:2,price:8500},
 {id:"cottage",name:"Pear cottage",type:"House",beds:1,units:1,price:6700},
 {id:"orchard",name:"Orchard house",type:"House",beds:2,units:1,price:9800},
 {id:"maple",name:"Maple house",type:"House",beds:3,units:1,price:14200},
 {id:"meadow",name:"Meadow house",type:"House",beds:4,units:1,price:19000}
];
const SERVICES={
 utilities:{name:"Utilities station",label:"Water, power & sanitation",demand:"people",capacity:16,price:5200,upkeep:90},
 roads:{name:"Road depot",label:"Roads & transport",demand:"people",capacity:18,price:4200,upkeep:70},
 daycare:{role:"Daycare worker",name:"Daycare",label:"Early care",demand:"young",capacity:5,price:5600,upkeep:65,skill:"education",wage:155,needs:{utilities:1}},
 school:{role:"Teacher",name:"Willow school",label:"Education",demand:"children",capacity:8,price:8900,upkeep:110,skill:"education",wage:240,needs:{utilities:1,safety:1}},
 health:{role:"Healthcare worker",name:"Health clinic",label:"Healthcare",demand:"people",capacity:14,price:8900,upkeep:100,skill:"health",wage:225,needs:{utilities:1}},
 safety:{role:"Security officer",name:"Watch house",label:"Streetlights, security & police",demand:"people",capacity:16,price:6800,upkeep:95,skill:"safety",wage:190,needs:{utilities:1}},
 fire:{role:"Emergency responder",name:"Fire station",label:"Fire & emergency response",demand:"people",capacity:18,price:7400,upkeep:105,skill:"health",wage:210,needs:{utilities:1,roads:1}},
 park:{name:"Willow commons",label:"Parks, recreation & community",demand:"people",capacity:18,price:4400,upkeep:55},
 shops:{role:"Grocer",name:"Lane grocer",label:"Shops & groceries",demand:"people",capacity:16,price:5700,upkeep:75,skill:"retail",wage:160,needs:{roads:1}}
};
const HOUSEHOLDS=[
 {type:"Single adult",adults:1,children:0,young:0,beds:1},
 {type:"Couple",adults:2,children:0,young:0,beds:1},
 {type:"Family with one child",adults:2,children:1,young:1,beds:2},
 {type:"Family with two children",adults:2,children:2,young:1,beds:3},
 {type:"Family with three children",adults:2,children:3,young:1,beds:4}
];
const hash=value=>Array.from(value).reduce((sum,char)=>(Math.imul(sum,31)+char.charCodeAt(0))>>>0,0);
const level=value=>Number.isInteger(value)&&value>0?Math.min(value,3):0;
const housingCost=beds=>22+beds*12;
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const initial=()=>({open:false,homes:{},services:{},households:{},serial:0,paidDay:0,unfunded:{},expansions:{},outages:{},administrator:null});
function create(rules){
 const fail=message=>({ok:false,message});
 const pass=message=>({ok:true,message});
 const state=farm=>farm.neighborhood;
 const day=farm=>rules.dayNumber(farm.dayClock);
 function districtQuote(farm){
  return {price:DISTRICT.price,blockers:state(farm).open?["Willow Lane is already open"]:farm.unlocked<DISTRICT.beds?["Open Sunset Ridge first · "+farm.unlocked+"/"+DISTRICT.beds+" beds"]:[]};
 }
 function spend(farm,price,blockers,label,category="infrastructure"){
  const blocked=rules.operations.costFailure(farm,price,blockers);
  if(blocked)return blocked;
  if(price)rules.recordCoins(farm,-price,"expenses",{label,category});
  return null;
 }
 function buyDistrict(farm){
  const quote=districtQuote(farm),blocked=spend(farm,quote.price,quote.blockers,"Opened "+DISTRICT.name);
  if(blocked)return blocked;
  state(farm).open=true;
  return pass(DISTRICT.name+" is open.");
 }
 function employees(farm,rows){
  return [...rows.filter(row=>row.worker.hired).map(row=>({row,who:rules.operations.person(farm,row.key)})),
   ...Object.entries(farm.operations.workforce.managers).filter(([,manager])=>!manager.worker).map(([site,who])=>({
    row:{key:"manager:"+site,workplace:rules.operations.BUSINESS[site],spec:{name:who.name,dailyWage:who.wage}},who})),
   ...Object.entries(farm.operations.workforce.extra).flatMap(([key,slots])=>Object.entries(slots).filter(([,cover])=>cover.hired&&!cover.until)
    .map(([index,who])=>{
     const position=rows.find(row=>row.key===key);
     return {row:{key:"shift:"+key+":"+index,workplace:position?.workplace||key,
      spec:{name:who.name,dailyWage:Math.round((position?.spec.dailyWage||100)*rules.operations.SHIFTS[index].premium)}},who};
    }))];
 }
 function active(farm,rows=rules.operations.roster(farm)){
  return employees(farm,rows).flatMap(({row,who})=>{
   const household=state(farm).households[who.identity];
   return household?[{row,who,household,id:who.identity}]:[];
  });
 }
 function residents(farm,rows){
  return active(farm,rows).filter(entry=>entry.household.home!=="commute");
 }
 function profile(farm,key,index,wage,legacy=false){
  const bunk=/^(bakery|relief|shift):/.test(key);
  const archetype=legacy&&bunk?0:index===0?hash(key)%3:1+hash(key)%4;
  const data=HOUSEHOLDS[archetype];
  const local=state(farm).open&&index===1&&hash(key)%3!==0;
  const essentials=local?{utilities:1,...(data.children?{school:1}:{})}:{};
  const preferences=index===1?{health:2,safety:1,...(hash(key)%2?{park:1}:{fire:1}),...(data.young?{daycare:1}:{})}:
   {roads:1,...(data.children?{school:1}:{shops:1}),...(hash(key)%3===0?{park:1}:{})};
  return {archetype,...data,home:legacy&&bunk?"bunk":"commute",budget:Math.round(wage*(index===1?.52:.43)),
   minQuality:index===1?2:1,commute:!local,essentials,preferences,notice:0,essentialSince:0,allowance:0,strain:0};
 }
 function enroll(farm,key,who,index,wage,home,legacy=false){
  if(!who.identity)who.identity="resident-"+(++state(farm).serial);
  const current=state(farm).households[who.identity];
  if(current)return current;
  const household=profile(farm,key,index,wage,legacy);
  if(home)household.home=home;
  state(farm).households[who.identity]=household;
  return household;
 }
 function homeSpec(id){
  return typeof id==="string"?HOMES.find(home=>id===home.id||id.startsWith(home.id+":")&&/^[1-9]\d{0,8}$/.test(id.slice(home.id.length+1))&&Number(id.slice(home.id.length+1))>=2):undefined;
 }
 function housingTypes(farm){
  return HOMES.map(spec=>{
   const homes=Object.keys(state(farm).homes).filter(id=>homeSpec(id)===spec&&state(farm).homes[id]>0).map(id=>homeInfo(farm,id));
   const number=homes.length?Math.max(...homes.map(home=>home.number))+1:1;
   return {spec,homes,nextId:number===1?spec.id:spec.id+":"+number};
  });
 }
 function builtHomes(farm){return housingTypes(farm).flatMap(type=>type.homes);}
 function homeInfo(farm,id){
  const spec=homeSpec(id);
  if(!spec)return null;
  const tier=state(farm).homes[id]||0;
  const number=Number(id.split(":")[1]||1);
  return {...spec,id,typeId:spec.id,number,name:spec.name+(number>1?" "+number:""),tier,quality:tier,rent:tier?housingCost(spec.beds):0,
   upkeep:tier?Math.round((18+spec.beds*8)*spec.units*tier):0};
 }
 function homeQuote(farm,id){
  const current=homeInfo(farm,id);
  if(!current||current.tier===3)return null;
  if(!current.tier&&!housingTypes(farm).some(type=>type.nextId===id))return null;
  const tier=current.tier+1;
  const next={...current,tier,quality:tier,rent:housingCost(current.beds),
   upkeep:Math.round((18+current.beds*8)*current.units*tier)};
  return {current,next,price:Math.round(current.price*[0,1,.64,.92][tier]),blockers:state(farm).open?[]:["Open Willow Lane first"]};
 }
 function buildHome(farm,id){
  const quote=homeQuote(farm,id);
  if(!quote)return fail("This home has no further upgrade.");
  const blocked=spend(farm,quote.price,quote.blockers,quote.current.name+" · level "+quote.next.tier,"housing");
  if(blocked)return blocked;
  state(farm).homes[id]=quote.next.tier;
  reconcile(farm);
  return pass(quote.current.name+(quote.current.tier?" improved.":" built."));
 }
 function demand(farm,rows){
  const groups=residents(farm,rows).map(entry=>entry.household);
  return groups.reduce((sum,household)=>({
   people:sum.people+household.adults+household.children,
   young:sum.young+household.young,children:sum.children+household.children
  }),{people:0,young:0,children:0});
 }
 function serviceUpkeep(spec,tier,expansions){return tier?spec.upkeep*(tier+expansions)+Math.ceil(spec.upkeep*expansions/2):0;}
 function serviceInfo(farm,id,rows,previewLevel){
  const spec=SERVICES[id];
  if(!spec)return null;
  const tier=previewLevel??state(farm).services[id]??0,key="civic:"+id;
  const ops=rules.operations,worker=ops.civicWorker(farm,id),cover=ops.extraStaff(farm,key,
   ops.clock(farm).index===0?farm.dayClock:farm.dayClock-farm.dayClock%rules.WORKER_DAY_MS);
  const onDayShift=ops.clock(farm).index===0;
  const qualified=ops.proficiency(farm,key,spec.skill)>0||(cover?.levels?.[spec.skill]||0)>0;
  const scheduled=Boolean(qualified&&((cover?.paidUntil>farm.dayClock&&!(cover.skillUntil>farm.dayClock))||
   (worker.hired&&worker.paidUntil>farm.dayClock&&!ops.onLeave(farm,key)&&!(ops.person(farm,key).skillUntil>farm.dayClock)&&
    !(farm.operations.staff[key]?.trainingUntil>farm.dayClock)&&!(farm.business.courses[key]?.until>farm.dayClock))));
  const ready=onDayShift?qualified&&ops.shift(farm,key,worker)==="working":scheduled;
  const personal=Boolean(spec.skill&&onDayShift&&!ready&&ops.personalStations(farm).has(key));
  const funded=!(state(farm).paidDay===day(farm)&&state(farm).unfunded[id]);
  const dependencies=Object.entries(spec.needs||{}).filter(([dependency,minimum])=>{
   const feeder=serviceInfo(farm,dependency,rows);
   return feeder.quality<minimum||!feeder.available;
  });
  const network=!dependencies.length,staffed=!spec.skill||ready||personal;
  const broken=Boolean(tier&&ops.condition(farm,key).broken);
  const expansions=state(farm).expansions[id]||0;
  const capacity=tier?spec.capacity*(tier+expansions):0,used=demand(farm,rows)[spec.demand];
  return {...spec,tier,quality:tier,expansions,capacity,used,available:staffed&&funded&&network&&!broken?(personal?Math.ceil(capacity/2):capacity):0,
   staffed,funded,network,personal,onDuty:!spec.skill||onDayShift&&ready,dependencies,
   broken,operating:serviceUpkeep(spec,tier,expansions),priority:broken?"Service equipment is broken":!funded?"Today’s operating cost is unpaid":!network?
    dependencies.map(([dependency,minimum])=>SERVICES[dependency].name+" must be operating at quality "+minimum+" or higher").join(" · "):
    !staffed?(qualified?"Needs a paid "+spec.role.toLowerCase()+" on the day shift":"Needs "+ops.SKILLS[spec.skill]+" skill at level 1 or higher"):
    personal?"Emergency personal cover · half capacity":""};
 }
 function serviceQuote(farm,id){
  const current=serviceInfo(farm,id);
  if(!current||current.tier>=3)return null;
  const tier=current.tier+1,next=serviceInfo(farm,id,undefined,tier);
  const blockers=Object.entries(current.needs||{}).flatMap(([dependency,minimum])=>
   (state(farm).services[dependency]||0)>=minimum?[]:[SERVICES[dependency].name+" level "+minimum+" required"]);
  if(!state(farm).open)blockers.unshift("Open Willow Lane first");
  return {current,next,price:Math.round(current.price*[0,1,1.36,1.88][tier]),blockers};
 }
 function buildService(farm,id){
  const quote=serviceQuote(farm,id);
  if(!quote)return fail("This service has no further upgrade.");
  const blocked=spend(farm,quote.price,quote.blockers,quote.current.name+" · level "+quote.next.tier);
  if(blocked)return blocked;
  state(farm).services[id]=quote.next.tier;
  reconcile(farm);
  return pass(quote.current.name+(quote.current.tier?" upgraded.":" built."));
 }
 function expansionQuote(farm,id){
  const service=serviceInfo(farm,id);
  if(!service||service.tier!==3||service.expansions>=30)return null;
  return {price:Math.round(service.price*(1.5+service.expansions*.65)),
   capacity:service.capacity+SERVICES[id].capacity,upkeep:serviceUpkeep(SERVICES[id],service.tier,service.expansions+1)};
 }
 function expandService(farm,id){
  const quote=expansionQuote(farm,id);
  if(!quote)return fail(state(farm).expansions[id]>=30?"This service is at maximum capacity.":"Upgrade the service to quality 3 before expanding capacity.");
  const blocked=spend(farm,quote.price,[],SERVICES[id].name+" capacity expansion");
  if(blocked)return blocked;
  state(farm).expansions[id]=(state(farm).expansions[id]||0)+1;
  reconcile(farm);
  return pass(SERVICES[id].name+" expanded to "+quote.capacity+" places.");
 }
 const ADMIN={price:6800,wage:180};
 const essentials=["utilities","roads","safety","health","school","daycare","fire","housing"];
 const fundingOrder=[...essentials,"shops","park","administrator"];
 function bill(farm,id){
  if(id==="housing")return housingUpkeep(farm);
  if(id==="administrator")return state(farm).administrator?ADMIN.wage:0;
  return serviceUpkeep(SERVICES[id],state(farm).services[id]||0,state(farm).expansions[id]||0);
 }
 function civicWage(farm,id){
  const ops=rules.operations,key="civic:"+id;
  return ops.civicWorker(farm,id).hired?ops.workforceWage(farm,key,ops.payInfo(farm,key,SERVICES[id].wage).wage):0;
 }
 function fundingPlan(farm){
  const district=state(farm),items=fundingOrder.flatMap(id=>{
   const cost=bill(farm,id),wage=SERVICES[id]?.skill?civicWage(farm,id):0;
   return [...(cost?[{id,cost}]:[]),...(wage?[{id,cost:wage,payroll:true}]:[])];
  });
  let cash=farm.coins,essentialPending=false;
  for(const item of items){
   const essential=essentials.includes(item.id);
   item.funded=cash-item.cost>=(district.administrator?0:rules.seedReserve(farm))&&(essential||!essentialPending);
   if(item.funded)cash-=item.cost;
   else if(essential)essentialPending=true;
  }
  return {items,total:items.reduce((sum,item)=>sum+item.cost,0)};
 }
 function hireAdministrator(farm){
  const district=state(farm);
  if(!district.open||district.administrator)return fail("Open Willow Lane to hire one administrator.");
  const blocked=spend(farm,ADMIN.price,[],"Hire Willow Lane Administrator");
  if(blocked)return blocked;
  district.administrator={};
  rules.operations.nameAdministrator(farm);
  return pass("Willow Lane Administrator hired. Routine bills, payroll, service and approved leave cover are handled automatically.");
 }
 function capacityBlockers(farm,household,rows){
  if(household.home!=="commute"&&household.home!=="bunk")return [];
  return Object.keys(SERVICES).filter(id=>{
   const service=serviceInfo(farm,id,rows);
   const added=service.demand==="people"?household.adults+household.children:household[service.demand];
   return service.tier&&added>0&&service.used+added>service.capacity;
  });
 }
 function housingBudget(farm,household,entry){
  const base=entry?Math.round(rules.operations.housingCompensation(farm,entry.row.key,entry.row.spec.dailyWage)*
   (household.minQuality>=2?.52:.43)):household.budget||0;
  return base+(household.allowance||0);
 }
 function vacancies(farm,home,rows,except=""){
  const unit=homeInfo(farm,home);
  return unit?.tier?Math.max(0,unit.units-residents(farm,rows).filter(entry=>entry.id!==except&&entry.household.home===home).length):0;
 }
 function moveBlockers(farm,household,home,identity="",rows,budget){
  if(home==="commute")return household.commute?[]:["This household needs estate housing"];
  if(home==="bunk"){
   if(household.adults!==1||household.children)return ["Farmhouse bunks are single-person accommodation"];
   if(household.minQuality>1)return ["This household requires private housing at quality "+household.minQuality+" or higher"];
   return rules.housingUsed(farm)>=rules.housingCapacity(farm)&&household.home!=="bunk"?["No spare farmhouse bunk"]:[];
  }
  const unit=homeInfo(farm,home);
  if(!unit?.tier)return ["Build this home first"];
  const limit=budget??housingBudget(farm,household,identity?active(farm,rows).find(entry=>entry.id===identity):null);
  return [unit.beds<household.beds?"Needs "+household.beds+" bedrooms":"",
   unit.quality<household.minQuality?"Needs housing quality "+household.minQuality:"",
   unit.rent>limit?"Housing cost exceeds this household’s affordability limit":"",
   !vacancies(farm,home,rows,identity)?"No vacant unit":"",
   ...capacityBlockers(farm,household,rows).map(id=>SERVICES[id].name+" needs more places")].filter(Boolean);
 }
 function rankHomes(household,homes){
  return homes.map(home=>({...home,spareBedrooms:home.beds-household.beds}))
   .sort((a,b)=>a.spareBedrooms-b.spareBedrooms||a.rent-b.rent||a.name.localeCompare(b.name));
 }
 function housingOptions(farm,entry,rows){
  const {household,id}=entry,budget=housingBudget(farm,household,entry);
  const built=builtHomes(farm).filter(home=>home.id!==household.home)
   .map(home=>({...home,vacant:vacancies(farm,home.id,rows),blockers:moveBlockers(farm,household,home.id,id,rows,budget)}));
  const suitable=rankHomes(household,built.filter(home=>!home.blockers.length));
  const future=housingTypes(farm).flatMap(type=>[...type.homes,homeInfo(farm,type.nextId)]).filter(unit=>
   unit&&unit.beds>=household.beds&&housingCost(unit.beds)<=budget&&
   (!unit.tier||unit.quality<household.minQuality&&(unit.id===household.home||vacancies(farm,unit.id,rows))));
  const totalPrice=unit=>Math.round(unit.price*[0,1,.64,.92].slice(unit.tier+1,household.minQuality+1).reduce((sum,rate)=>sum+rate,0));
  future.sort((a,b)=>totalPrice(a)-totalPrice(b)||a.beds-b.beds);
  return {budget,built,suitable,capacityBlocks:capacityBlockers(farm,household,rows),construction:future[0]?.id||""};
 }
 function move(farm,identity,home){
  const household=state(farm).households[identity];
  if(!household||!active(farm).some(entry=>entry.id===identity))return fail("Choose an active employee household.");
  if(household.home===home)return fail("This household already uses that accommodation.");
  const blockers=moveBlockers(farm,household,home,identity);
  if(blockers.length)return fail(blockers.join(" · "));
  household.home=home;
  household.essentialSince=0;
  household.notice=0;
  household.strain=0;
  if(home==="commute")household.notice=0;
  reconcile(farm);
  return pass(home==="commute"?"Household will commute.":home==="bunk"?"Farmhouse bunk assigned.":"Household moved to "+homeInfo(farm,home).name+".");
 }
 function serviceNeeds(farm,household,requirements,rows,demandExtra=false){
  return Object.entries(requirements).flatMap(([id,minimum])=>{
   const service=serviceInfo(farm,id,rows);
   const added=demandExtra?(service.demand==="people"?household.adults+household.children:household[service.demand]):0;
   return service.tier<minimum||!service.available||service.used+added>service.available?[{id,message:
    service.label+" needs "+(service.tier<minimum?"quality "+minimum:!service.available?(service.priority||"an operating service"):"more places")}]:[];
  });
 }
 function applicant(farm,key,index,wage,home=""){
  const household=profile(farm,key,index,wage),selected=home||(household.commute?"commute":"");
  const allowance=Math.max(0,(homeInfo(farm,selected)?.rent||0)-household.budget);
  const blockers=selected?moveBlockers(farm,{...household,allowance},selected):["Offer suitable private housing"];
  if(!household.commute)blockers.push(...serviceNeeds(farm,household,household.essentials,undefined,true).map(issue=>issue.message));
  return {household,home:selected,blockers,allowance,housingFee:allowance*20};
 }
 function applicantHomes(farm,key,index,wage){
  if(!state(farm).open)return [];
  const household=profile(farm,key,index,wage);
  const homes=builtHomes(farm).flatMap(home=>{
   const offer=applicant(farm,key,index,wage,home.id);
   return offer.blockers.length?[]:[{...home, vacant:vacancies(farm,home.id),offer}];
  });
  return rankHomes(household,homes);
 }
 function retention(farm,entry,rows){
  const {household,id}=entry;
  if(household.home==="commute"&&household.commute)return {essential:[],housing:[],preferences:[],services:[],essentialServices:[],deadline:0};
  const essential=moveBlockers(farm,household,household.home,id,rows,housingBudget(farm,household,entry));
  const housing=essential.slice();
  const needed=household.home!=="bunk"?serviceNeeds(farm,household,{utilities:1,...household.essentials},rows):[];
  essential.push(...needed.map(issue=>issue.message));
  const privacy=household.home==="bunk"&&(farm.operations.staff[entry.row.key]?.shifts||0)>=12&&hash(id)%3===0;
  const preferred=household.home!=="bunk"&&state(farm).open?serviceNeeds(farm,household,household.preferences,rows):[];
  const preferences=privacy?["Would like a private home"]:preferred.map(issue=>issue.message);
  return {essential,housing,preferences,privacy,essentialServices:needed.map(issue=>issue.id),
   deadline:essential.length?(household.essentialSince||day(farm))+4:0,
   services:[...new Set([...needed,...preferred].map(issue=>issue.id))]};
 }
 const GRANT_COST=600,GRANT_INCREASE=30;
 function grantQuote(farm,entry,rows){
  const budget=housingBudget(farm,entry.household,entry);
  const options=housingOptions(farm,entry,rows);
  const current=homeInfo(farm,entry.household.home);
  const costs=[current?.rent||0,...options.built.filter(home=>home.vacant&&home.beds>=entry.household.beds&&home.quality>=entry.household.minQuality).map(home=>home.rent)];
  return !entry.household.allowance&&costs.some(cost=>cost>budget&&cost<=budget+GRANT_INCREASE)?
   {price:GRANT_COST,before:budget,after:budget+GRANT_INCREASE}:null;
 }
 function allowance(farm,id){
  const entry=active(farm).find(entry=>entry.id===id);
  if(!entry)return fail("This household is no longer employed.");
  const quote=grantQuote(farm,entry);
  if(!quote)return fail("No suitable home would become affordable with this grant.");
  const blocked=spend(farm,quote.price,[],"Housing grant · "+entry.row.spec.name,"housing");
  if(blocked)return blocked;
  entry.household.allowance=GRANT_INCREASE;
  reconcile(farm);
  return pass("One-time housing grant approved. The household’s affordability limit increased.");
 }
 function workRate(farm,key,cover){
  const household=state(farm).households[cover?.identity||rules.operations.person(farm,key).identity];
  return state(farm).open&&household&&household.home!=="commute"?1+(household.strain||0):1;
 }
 function housingUpkeep(farm){return builtHomes(farm).reduce((sum,home)=>sum+home.upkeep,0);}
 function fundService(farm,id){
  if(id!=="housing"&&!Object.hasOwn(SERVICES,id))return fail("Choose an estate service.");
  if(!state(farm).unfunded[id])return fail("This service is already funded.");
  const service=serviceInfo(farm,id),housing=id==="housing";
  const blocked=spend(farm,housing?housingUpkeep(farm):service.operating,[],housing?"Willow Lane housing upkeep":service.name+" operations",
   housing?"housing":"infrastructure");
  if(blocked)return blocked;
  delete state(farm).unfunded[id];
  reconcile(farm);
  return pass((housing?"Housing upkeep":service.name)+" funded for today.");
 }
 function reconcile(farm,rows=rules.operations.roster(farm)){
  if(!state(farm).open)return;
  const today=day(farm);
  for(const entry of active(farm,rows)){
   const issue=retention(farm,entry,rows);
   const household=entry.household;
   if(issue.essential.length||issue.preferences.length>=2||issue.privacy)household.notice||=today;
   else household.notice=0;
   if(issue.essential.length)household.essentialSince||=today;
   else household.essentialSince=0;
   household.strain=household.essentialSince&&today>=household.essentialSince+4?.08:
    !issue.essential.length&&!issue.preferences.length&&household.home!=="bunk"?-.04:0;
  }
 }
 function serviceOutage(farm,household){
  if(!household||household.home==="commute"||household.home==="bunk")return null;
  const district=state(farm),ids=new Set(["utilities",...Object.keys(household.essentials),
   ...["health","safety","fire"].filter(id=>district.services[id])]);
  const id=[...ids].filter(id=>district.outages[id]).sort((a,b)=>district.outages[a]-district.outages[b])[0];
  return id?{id,days:day(farm)-district.outages[id]+1,label:SERVICES[id].name+" unavailable for "+(day(farm)-district.outages[id]+1)+" game days"}:null;
 }
 function recordOutages(farm,rows){
  const district=state(farm),today=day(farm),ops=rules.operations;
  const staffedHours=ops.clock(farm).index===0;
  const residents=active(farm,rows);
  const required=new Set(residents.filter(({household})=>household.home!=="commute"&&household.home!=="bunk")
   .flatMap(({household})=>["utilities",...Object.keys(household.essentials)]));
  let changed=false;
  for(const id of Object.keys(SERVICES)){
   const service=serviceInfo(farm,id,rows);
   const affected=service.used>0&&(required.has(id)||["health","safety","fire"].includes(id)&&service.tier);
   // Scheduled commuter delays are already reported in staffing.
   const commute=service.skill&&staffedHours&&ops.civicOnCommute(farm,id);
   const unavailable=!service.available||service.capacity<service.used;
   if(affected&&unavailable){
    if((staffedHours||!service.skill)&&!commute&&!district.outages[id]){district.outages[id]=today;changed=true;}
   }else if(district.outages[id]){delete district.outages[id];changed=true;}
  }
  for(const {row,household} of residents){
   const outage=serviceOutage(farm,household);
   if((staffedHours||!outage)&&ops.applyServiceMorale(farm,row.key,outage))changed=true;
  }
  return changed;
 }
 function administratorReports(farm,rows){
  const district=state(farm),reports=[];
  if(!district.administrator)return reports;
  const ops=rules.operations,today=day(farm);
  const push=(id,type,title,detail,cost,tab="laneBuildings",target=id,urgent=false)=>
   reports.push({key:"willow:"+id+":"+type,title,detail,cost,tab,target,rank:urgent?0:1});
  const billingDay=district.paidDay===today;
  for(const id of fundingOrder){
   const service=SERVICES[id]?serviceInfo(farm,id,rows):null;
   const name=service?.name||(id==="housing"?"Housing upkeep":"Administrator wages");
   const impact=service?service.used+" "+(service.demand==="people"?"residents":"children")+" use this service.":
    id==="housing"?residents(farm,rows).filter(({household})=>household.home!=="bunk").reduce((sum,{household})=>sum+household.adults+household.children,0)+" private-home residents may be affected.":"The administrator keeps essential bills first.";
   const funding=(type,label,cost)=>push(id,type,name+" · "+label,
    "Needs "+cost.toLocaleString()+" total. "+(cost>farm.coins?(cost-farm.coins).toLocaleString()+" short. ":"Waiting behind other essential costs. ")+impact,
    cost,"laneBuildings",id,essentials.includes(id));
   if(billingDay&&district.unfunded[id])funding("funding","Operating cost unpaid",bill(farm,id));
   if(!service)continue;
   const worker=ops.civicWorker(farm,id);
   if(billingDay&&worker.hired&&worker.paidUntil<=farm.dayClock&&ops.clock(farm).index===0)
    funding("payroll","Civic wage unpaid",civicWage(farm,id));
   const equipment=service.tier&&ops.serviceInfo(farm,"civic:"+id);
   if(equipment&&equipment.condition<=60)
    push(id,"repair",name+(service.broken?" · Equipment offline":" · Maintenance due"),
     impact+" "+(service.broken?"Repair":"Service")+" costs "+equipment.service.toLocaleString()+
     " · "+Math.max(0,equipment.service-farm.coins).toLocaleString()+" short.",equipment.service,"laneBuildings",id,service.broken);
   if(service.tier&&service.used>=service.capacity){
    const quote=expansionQuote(farm,id)||serviceQuote(farm,id);
    if(quote)push(id,"capacity",name+" · Capacity reached",
     service.used+" using "+service.capacity+" places. Approve the expansion to add capacity.",quote.price);
   }
   if(district.outages[id]){
    const days=today-district.outages[id]+1;
    push(id,"outage",name+" · Service interrupted",
     impact+" Unavailable for "+days+" game days. "+(service.priority||"Requires more capacity or investment.")+
     (days<3?" Morale starts to decline on the third game day.":" Residents are affected by the prolonged outage."),
     undefined,"laneBuildings",id,days>=3);
   }
   if(worker.hired&&service.skill&&ops.onLeave(farm,"civic:"+id)&&ops.clock(farm).index===0&&!ops.extraStaff(farm,"civic:"+id)&&!service.personal){
    const quote=ops.tempQuote(farm,"civic:"+id,0);
    push(id,"cover",name+" · Leave cover needed",impact+" "+(quote?"Qualified agency cover costs "+quote.price.toLocaleString()+".":"No qualified cover is available this shift."),
     quote?.price,"gaps","civic:"+id,essentials.includes(id));
   }
  }
  return reports;
 }
 function tick(farm){
  const district=state(farm),ops=rules.operations;
  if(!district.open)return false;
  const today=day(farm),newDay=district.paidDay!==today,admin=district.administrator;
  let changed=newDay,essentialPending=false;
  const order=admin?fundingOrder:[...Object.keys(SERVICES),"housing"];
  if(newDay){
   district.paidDay=today;
   district.unfunded=Object.fromEntries(order.filter(id=>bill(farm,id)>0).map(id=>[id,true]));
  }
  if(newDay||admin)for(const id of order){
   const essential=essentials.includes(id);
   if(admin){
    if(!essential&&essentialPending)continue;
    if(Object.keys(SERVICES[id]?.needs||{}).some(feeder=>district.unfunded[feeder])){essentialPending||=essential;continue;}
   }
   if(district.unfunded[id]){
    const cost=bill(farm,id);
    if(farm.coins<cost+(admin?0:rules.seedReserve(farm))){essentialPending||=essential;continue;}
    const label=id==="housing"?"Willow Lane housing upkeep":id==="administrator"?"Willow Lane Administrator":SERVICES[id].name+" operations";
    rules.recordCoins(farm,-cost,id==="administrator"?"wages":"expenses",
     {label,category:id==="housing"?"housing":id==="administrator"?"wages":"infrastructure"});
    delete district.unfunded[id];changed=true;
   }
   if(!admin||!district.services[id])continue;
   const asset="civic:"+id,worker=ops.civicWorker(farm,id);
   const equipment=ops.condition(farm,asset);
   if(equipment.condition<=60){
    const serviced=ops.service(farm,asset,"service","civic");
    if(serviced.ok)changed=true;
    else if(equipment.broken)essentialPending||=essential;
   }
   if(SERVICES[id].skill){
    if(ops.pay(farm,asset,worker,SERVICES[id].wage,farm.dayClock))changed=true;
    if(ops.clock(farm).index===0&&worker.hired&&worker.paidUntil<=farm.dayClock){essentialPending||=essential;continue;}
    if(ops.arrangeCivicCover(farm,id))changed=true;
    else if(essential&&ops.onLeave(farm,asset)&&ops.clock(farm).index===0&&!ops.extraStaff(farm,asset)&&!ops.personalStations(farm).has(asset))
     essentialPending=true;
   }
  }
  // Only record wear for a funded day on which a built service is actually serving residents.
  const rows=ops.roster(farm);
  if(newDay&&admin)for(const id of Object.keys(district.services)){
   if(!district.services[id])continue;
   const service=serviceInfo(farm,id,rows);
   if(service.available&&service.used)ops.use(farm,"civic:"+id,4);
  }
  if(ops.payCivic(farm,admin?[]:undefined))changed=true;
  if(recordOutages(farm,rows))changed=true;
  if(changed)reconcile(farm,rows);
  return changed;
 }
 function restoreLayout(raw,farm){
  const district=state(farm);
  district.open=raw?.open===true&&farm.unlocked>=DISTRICT.beds;
  district.serial=integer(raw?.serial);
  district.paidDay=Math.min(day(farm),integer(raw?.paidDay));
  if(district.open){
   if(raw?.administrator)district.administrator={
    ...(typeof raw.administrator.identity==="string"?{identity:raw.administrator.identity.slice(0,80)}:{}),
    ...(typeof raw.administrator.name==="string"?{name:raw.administrator.name.slice(0,60)}:{})};
   if(raw?.unfunded?.administrator===true)district.unfunded.administrator=true;
   for(const {id} of HOMES)district.homes[id]=level(raw?.homes?.[id]);
   for(const [id,value] of Object.entries(raw?.homes||{}))if(id.includes(":")&&homeSpec(id)&&level(value))district.homes[id]=level(value);
   if(raw?.unfunded?.housing===true)district.unfunded.housing=true;
   for(const id of Object.keys(SERVICES)){
    district.services[id]=level(raw?.services?.[id]);
    if(integer(raw?.outages?.[id]))district.outages[id]=Math.min(day(farm),raw.outages[id]);
    if(district.services[id]===3&&integer(raw?.expansions?.[id]))district.expansions[id]=Math.min(30,raw.expansions[id]);
    if(raw?.unfunded?.[id]===true)district.unfunded[id]=true;
   }
  }
 }
 function normalize(raw,farm){
  const district=state(farm),rows=rules.operations.roster(farm);
  for(const row of rows.filter(row=>row.worker.hired))farm.operations.workforce.people[row.key]??=rules.operations.employeeRecord();
  for(const {row,who} of employees(farm,rows)){
   if(!who.identity){
    if(!row.key.startsWith("shift:"))Object.assign(who,{...rules.operations.employeeRecord(),...who});
    who.identity="legacy:"+row.key;who.name=row.spec.name;
   }
   const saved=raw?.households?.[who.identity];
   const household=enroll(farm,row.key,who,0,row.spec.dailyWage,"",!saved);
   if(!saved)continue;
   const archetype=Number.isInteger(saved.archetype)&&HOUSEHOLDS[saved.archetype]?saved.archetype:0;
   const known=table=>Object.fromEntries(Object.entries(table||{}).filter(([id,value])=>Object.hasOwn(SERVICES,id)&&level(value)===value&&value>0));
   Object.assign(household,HOUSEHOLDS[archetype],{archetype,commute:saved.commute!==false,minQuality:level(saved.minQuality)||1,
    budget:integer(saved.budget)||household.budget,essentials:known(saved.essentials),preferences:known(saved.preferences),
    notice:Math.min(day(farm),integer(saved.notice)),
    essentialSince:Math.min(day(farm),integer(saved.essentialSince??(saved.strain>0?saved.notice:0))),allowance:Math.min(120,integer(saved.allowance)),strain:[-.04,0,.08].includes(saved.strain)?saved.strain:0});
   const home=saved.home;
   if(home==="bunk"&&household.adults+household.children===1)household.home=home;
   else if(homeInfo(farm,home)?.tier&&residents(farm,rows).filter(entry=>entry.id!==who.identity&&entry.household.home===home).length<homeInfo(farm,home).units&&
    household.beds<=homeInfo(farm,home).beds)household.home=home;
  }
  reconcile(farm,rows);
 }
 return {DISTRICT,HOMES,SERVICES,active,residents,profile,enroll,districtQuote,buyDistrict,restoreLayout,homeInfo,homeQuote,buildHome,housingTypes,builtHomes,serviceInfo,serviceQuote,buildService,expansionQuote,expandService,ADMIN,fundingPlan,hireAdministrator,administratorReports,serviceOutage,capacityBlockers,
  demand,applicant,applicantHomes,retention,move,moveBlockers,housingBudget,vacancies,housingOptions,grantQuote,allowance,tick,normalize,workRate,fundService,reconcile,housingUpkeep};
}
const api={create,initial,SERVICES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchNeighborhood=api;
})(typeof window!=="undefined"?window:globalThis);
