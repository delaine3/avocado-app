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
 {id:"townhouse",name:"Willow townhouse",type:"Townhouse",beds:2,units:1,price:8300},
 {id:"meadow",name:"Meadow house",type:"House",beds:4,units:1,price:19000}
];
const LOTS_PER_STREET=24,STREET_WIDTH=1110;
const homePlot=i=>({x:6590+Math.floor(i/LOTS_PER_STREET)*STREET_WIDTH+i%6*185,y:389+Math.floor(i%LOTS_PER_STREET/6)*226});
const HOME_PLOTS=Array.from({length:LOTS_PER_STREET},(_,i)=>homePlot(i));
const usesPlot=id=>id.includes(":")||id==="townhouse";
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
const housingUpkeepFor=(beds,units,tier)=>(18+beds*8)*units*tier;
const homeTierPrice=(price,tier)=>Math.round(price*[0,1,.64,.92][tier]);
const expansionSpec=(spec,beds)=>HOMES.find(home=>home.type===spec.type&&home.units===spec.units&&home.beds===beds);
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const initial=()=>({open:false,homes:{},homePlots:{},homeBedrooms:{},services:{},households:{},membership:{},community:{pending:{},next:0,checked:0},serial:0,paidDay:0,housingReviewDay:0,unfunded:{},expansions:{},outages:{},administrator:null});
function create(rules){
 const fail=message=>({ok:false,message});
 const pass=message=>({ok:true,message});
 const state=farm=>farm.neighborhood;
 const day=farm=>rules.dayNumber(farm.dayClock);
 function districtQuote(farm){
  return {price:DISTRICT.price,blockers:state(farm).open?["Willow Lane is already open"]:farm.unlocked<DISTRICT.beds?["Open Sunset Ridge first · "+farm.unlocked+"/"+DISTRICT.beds+" beds"]:[]};
 }
 function spend(farm,price,blockers,label,category="capital",variablePart=0){
  const blocked=rules.operations.costFailure(farm,price,blockers);
  if(blocked)return blocked;
  if(price)rules.recordCoins(farm,-price,"expenses",{label,category,variablePart});
  return null;
 }
 function buyDistrict(farm){
  const quote=districtQuote(farm),blocked=spend(farm,quote.price,quote.blockers,"Opened "+DISTRICT.name);
  if(blocked)return blocked;
  state(farm).open=true;
  return pass(DISTRICT.name+" is open.");
 }
 function employees(farm,rows){
  const byKey=new Map(rows.map(row=>[row.key,row]));
  return [...rows.filter(row=>row.worker.hired).map(row=>({row,who:rules.operations.person(farm,row.key)})),
   ...Object.entries(farm.operations.workforce.managers).filter(([,manager])=>!manager.worker).map(([site,who])=>({
    row:{key:"manager:"+site,workplace:rules.operations.BUSINESS[site],spec:{name:who.name,dailyWage:who.wage}},who})),
   ...Object.entries(farm.operations.workforce.extra).flatMap(([key,slots])=>Object.entries(slots).filter(([,cover])=>cover.hired&&!cover.until)
    .map(([index,who])=>{
     const position=byKey.get(key);
     return {row:{key:"shift:"+key+":"+index,workplace:position?.workplace||key,
      spec:{name:who.name,dailyWage:Math.round((position?.spec.dailyWage||100)*rules.operations.SHIFTS[index].premium)}},who};
    }))];
 }
 function householdId(farm,id){return state(farm).membership[id]||id;}
 function householdFor(farm,id){return state(farm).households[householdId(farm,id)];}
 let neighborhoodView;
 function withSnapshot(farm,read,rows){
  if(neighborhoodView?.farm===farm)return read();
  const previous=neighborhoodView;
  neighborhoodView={farm,rows,services:new Map()};
  try{return read();}finally{neighborhoodView=previous;}
 }
 function currentView(farm,rows){
  if(neighborhoodView?.farm!==farm||rows&&neighborhoodView.rows&&rows!==neighborhoodView.rows)return null;
  neighborhoodView.rows??=rows;
  return neighborhoodView;
 }
 function active(farm,rows){
  const view=currentView(farm,rows);
  if(view)return view.groups??=buildHouseholds(farm,view.rows??=rules.operations.roster(farm));
  return buildHouseholds(farm,rows??rules.operations.roster(farm));
 }
 function buildHouseholds(farm,rows){
  const groups=new Map();
  for(const {row,who} of employees(farm,rows)){
   const key=householdId(farm,who.identity),household=state(farm).households[key];
   if(!household)continue;
   const member={row,who,id:who.identity};
   if(!groups.has(key))groups.set(key,{...member,id:key,household,members:[]});
   groups.get(key).members.push(member);
  }
  return [...groups.values()].map(entry=>({...entry,id:entry.members.length===1?entry.members[0].id:entry.id,householdId:entry.id}));
 }
 function residents(farm,rows){
  const groups=active(farm,rows),view=currentView(farm,rows);
  if(view)return view.residents??=groups.filter(entry=>entry.household.home!=="commute");
  return groups.filter(entry=>entry.household.home!=="commute");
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
   minQuality:index===1?2:1,commute:!local,essentials,preferences,notice:0,essentialSince:0,allowance:0,strain:0,review:0};
 }
 function attachHousehold(farm,identity,household,home){
  const district=state(farm),id="home:"+identity;
  district.membership[identity]=id;
  district.households[id]={...household,home:home??household.home};
  return district.households[id];
 }
 function identifyDependents(farm,household,owner,saved=[],claimed=new Set([owner])){
  const amount=Math.max(0,household.adults+household.children-1),ops=rules.operations;
  if(!amount)return;
  household.dependents=Array.from({length:amount},(_,index)=>{
   const previous=Array.isArray(saved)?saved[index]:null;
   const person=ops.householdPerson(farm,!claimed.has(previous)?previous:null,"family:"+owner+":"+index);
   claimed.add(person.id);
   return person.id;
  });
 }
 function enroll(farm,key,who,index,wage,home,legacy=false){
  const current=householdFor(farm,who.identity);
  if(current)return current;
  const household=attachHousehold(farm,who.identity,profile(farm,key,index,wage,legacy),home||undefined);
  identifyDependents(farm,household,who.identity);
  return household;
 }
 function unenroll(farm,identity){
  const district=state(farm),key=householdId(farm,identity),household=district.households[key];
  delete district.membership[identity];
  if(!household)return;
  delete district.households[key];
  for(const [id,profile] of Object.entries(household.partners||{}))
   if(id!==identity&&district.membership[id]===key)attachHousehold(farm,id,profile,household.home);
 }
 const homesById=new Map(HOMES.map(home=>[home.id,home]));
 function homeSpec(id){
  if(typeof id!=="string")return;
  const colon=id.indexOf(":");
  if(colon<0)return homesById.get(id);
  const number=id.slice(colon+1);
  if(/^[1-9]\d{0,8}$/.test(number)&&Number(number)>=2)return homesById.get(id.slice(0,colon));
 }
 function buildHousingTypes(farm){
  const groups=new Map(HOMES.map(spec=>[spec.id,{spec,homes:[],last:0}]));
  for(const [id,level] of Object.entries(state(farm).homes)){
   if(!level)continue;
   const home=homeInfo(farm,id),group=groups.get(home?.typeId);
   if(!group)continue;
   group.last=Math.max(group.last,home.number);
   group.homes.push(home);
  }
  return Array.from(groups.values(),({spec,homes,last})=>({spec,homes,nextId:last?spec.id+":"+(last+1):spec.id}));
 }
 function housingTypes(farm){
  const view=currentView(farm);
  if(view)return view.types??=buildHousingTypes(farm);
  return buildHousingTypes(farm);
 }
 function builtHomes(farm){
  const view=currentView(farm);
  if(view)return view.homes??=housingTypes(farm).flatMap(type=>type.homes);
  return housingTypes(farm).flatMap(type=>type.homes);
 }
 function housingSummary(farm,rows){
  const occupied=new Map();
  for(const {household} of residents(farm,rows)){
   occupied.set(household.home,(occupied.get(household.home)||0)+1);
  }
  return housingTypes(farm).filter(({homes})=>homes.length).map(({spec,homes})=>{
   const capacity=homes.reduce((sum,home)=>sum+home.units,0);
   const used=homes.reduce((sum,home)=>sum+(occupied.get(home.id)||0),0);
   return {name:spec.name,buildings:homes.length,capacity,occupied:used,vacancies:capacity-used};
  });
 }
 function homeInfo(farm,id){
  const view=currentView(farm);
  if(!view)return readHome(farm,id);
  const homes=view.homeInfo??=new Map();
  if(!homes.has(id))homes.set(id,readHome(farm,id));
  return homes.get(id);
 }
 function readHome(farm,id){
  const spec=homeSpec(id);
  if(!spec)return null;
  const tier=state(farm).homes[id]||0;
  const number=Number(id.split(":")[1]||1);
  const expanded=tier&&expansionSpec(spec,state(farm).homeBedrooms?.[id]);
  const {beds,price}=expanded||spec;
  return {...spec,beds,price,id,typeId:spec.id,number,name:spec.name+(number>1?" "+number:""),tier,quality:tier,rent:tier?housingCost(spec.beds):0,
   upkeep:housingUpkeepFor(beds,spec.units,tier)};
 }
 function homeQuote(farm,id){
  const current=homeInfo(farm,id);
  if(!current||current.tier===3)return null;
  if(!current.tier&&!housingTypes(farm).some(type=>type.nextId===id))return null;
  const tier=current.tier+1;
  const next={...current,tier,quality:tier,rent:current.tier?current.rent:housingCost(current.beds),
   upkeep:housingUpkeepFor(current.beds,current.units,tier)};
  return {current,next,price:homeTierPrice(current.price,tier),blockers:state(farm).open?[]:["Open Willow Lane first"]};
 }
 // The first property of each type has its original lot; numbered properties
 // share the residential extension. Repair legacy or invalid coordinates deterministically.
 function homePlacements(farm,saved=state(farm).homePlots){
  const ids=Object.keys(state(farm).homes).filter(id=>usesPlot(id)&&homeSpec(id)&&state(farm).homes[id]);
  const used=new Set(),plots={};
  for(const id of ids){
   const slot=saved?.[id];
   if(Number.isSafeInteger(slot)&&slot>=0&&slot<ids.length+LOTS_PER_STREET&&!used.has(slot)){plots[id]=slot;used.add(slot);}
  }
  let next=0;
  for(const id of ids)if(!Object.hasOwn(plots,id)){
   while(used.has(next))next++;
   plots[id]=next++;
  }
  return plots;
 }
 function constructionQuote(farm,id,qty){
  const district=state(farm),type=housingTypes(farm).find(type=>type.nextId===id);
  if(!type)return {ok:false,message:"This construction quote changed. Review the current lots before building."};
  const plots=homePlacements(farm),used=new Set(Object.values(plots));
  let next=0;
  const unitPrice=type.spec.price,available=100;
  const max=Math.min(available,Math.floor(Math.max(0,farm.coins-rules.affordability(farm,unitPrice).reserve)/unitPrice));
  const valid=Number.isSafeInteger(qty)&&qty>=1&&qty<=available;
  const price=valid?unitPrice*qty:0,shortfall=valid?rules.affordability(farm,price).shortfall:0;
  const message=!district.open?"Open Willow Lane first.":!valid?"Enter a whole construction quantity from 1 to 100.":
   shortfall?"Need "+shortfall.toLocaleString()+" more gold for this construction.":"";
  const ids=[];
  if(!message){
   const start=Number(id.split(":")[1]||1);
   for(let n=0;n<qty;n++){
    const number=start+n,key=number===1?type.spec.id:type.spec.id+":"+number;
    if(!homeSpec(key)||district.homes[key])return {ok:false,message:"The requested property IDs are unavailable."};
    ids.push(key);
    if(usesPlot(key)){while(used.has(next))next++;plots[key]=next++;}
   }
  }
  return {ok:!message,message,ids,plots,price,unitPrice,upkeep:housingUpkeepFor(type.spec.beds,type.spec.units,1),available,max};
 }
 function constructHomes(farm,id,qty){
  const quote=constructionQuote(farm,id,qty);
  if(!quote.ok)return fail(quote.message);
  const district=state(farm),homes={...district.homes};
  for(const key of quote.ids)homes[key]=1;
  // All IDs and lots have been allocated before either ledger is changed.
  const blocked=spend(farm,quote.price,[],"Built "+qty+" Willow Lane "+(qty===1?"property":"properties"),"capital");
  if(blocked)return blocked;
  district.homes=homes;district.homePlots=quote.plots;
  rules.economy?.noteHomes(farm,quote.ids);
  reconcile(farm);
  return {...pass("Built "+qty+" "+(qty===1?"property":"properties")+" for "+quote.price.toLocaleString()+" gold."),count:qty,cost:quote.price};
 }
 function buildHome(farm,id){
  const quote=homeQuote(farm,id);
  if(!quote)return fail("This home has no further upgrade.");
  if(!quote.current.tier)return constructHomes(farm,id,1);
  const blocked=spend(farm,quote.price,quote.blockers,quote.current.name+" · level "+quote.next.tier,"capital");
  if(blocked)return blocked;
  state(farm).homes[id]=quote.next.tier;
  reconcile(farm);
  return pass(quote.current.name+(quote.current.tier?" improved.":" built."));
 }
 function housingProjects(farm,request){
  const occupied=new Set(residents(farm).map(entry=>entry.household.home));
  const matches=builtHomes(farm).filter(home=>
   (!request.type||home.type===request.type)&&(!request.beds||home.beds===Number(request.beds))&&
   (!request.quality||home.quality===Number(request.quality))&&
   (!request.occupancy||occupied.has(home.id)===(request.occupancy==="occupied")));
  const goal=Number(request.target);
  const projects=matches.flatMap(home=>{
   let price=0,beds=home.beds,quality=home.quality;
   if(request.kind==="bedrooms"){
    const target=Number.isInteger(goal)&&goal>beds&&expansionSpec(home,goal);
    if(!target)return [];
    // Charge only the difference between equivalent plans at the installed quality.
    for(let tier=1;tier<=quality;tier++)price+=homeTierPrice(target.price,tier)-homeTierPrice(home.price,tier);
    beds=goal;
   }else{
    if(!Number.isInteger(goal)||goal<=quality||goal>3)return [];
    for(let tier=quality+1;tier<=goal;tier++)price+=homeTierPrice(home.price,tier);
    quality=goal;
   }
   return [{id:home.id,name:home.name,occupied:occupied.has(home.id),current:home,beds,quality,price,
    upkeep:housingUpkeepFor(beds,home.units,quality)-home.upkeep}];
  });
  const compare={
   quality:(a,b)=>a.current.quality-b.current.quality,
   occupied:(a,b)=>Number(b.occupied)-Number(a.occupied),
   vacant:(a,b)=>Number(a.occupied)-Number(b.occupied),
   cheapest:(a,b)=>a.price-b.price
  };
  projects.sort((a,b)=>(compare[request.priority]||compare.quality)(a,b));
  return {projects,matching:matches.length};
 }
 function projectLimit(projects,budget){
  let count=0,cost=0;
  for(const project of projects){
   if(cost+project.price>budget)break;
   cost+=project.price;count++;
  }
  return count;
 }
 function percentageSize(matching,amount){
  // Round the player's decimal percentage, rather than its binary floating-point approximation.
  const [number,exponent="0"]=String(amount).split("e");
  const [whole,fraction=""]=number.split(".");
  const divisor=10n**BigInt(fraction.length+2-Number(exponent));
  const scaled=BigInt(matching)*BigInt(whole+fraction);
  return {exact:matching*amount/100,requested:Number((scaled+divisor-1n)/divisor),rounded:scaled%divisor!==0n};
 }
 function bulkHomeQuote(farm,request){
  const {projects,matching}=housingProjects(farm,request);
  const amount=Number(request.amount),percentage=request.mode==="percent",budgeted=request.mode==="budget";
  const valid=amount>0&&(percentage?amount<=100:Number.isSafeInteger(amount));
  const share=percentage&&valid?percentageSize(matching,amount):null;
  const reserve=rules.affordability(farm,1).reserve,wallet=farm.coins,available=Math.max(0,wallet-reserve);
  const budget=budgeted&&valid?amount:Infinity;
  const affordable=projectLimit([...projects].sort((a,b)=>a.price-b.price),Math.min(available,budget));
  const requested=!valid?0:percentage?share.requested:budgeted?projectLimit(projects,budget):amount;
  const planned=projects.slice(0,requested),total=planned.reduce((sum,project)=>sum+project.price,0);
  const shortfall=total?rules.affordability(farm,total).shortfall:0;
  const selected=budgeted?planned.slice(0,projectLimit(planned,available)):planned;
  const cost=selected.reduce((sum,project)=>sum+project.price,0),upkeep=selected.reduce((sum,project)=>sum+project.upkeep,0);
  const blocker=!state(farm).open?"Open Willow Lane first.":!valid?"Enter a valid "+(percentage?"percentage from above 0 to 100.":budgeted?"whole-gold budget.":"whole property count."):
   !matching?"No built properties match these filters.":!projects.length?"No matching properties can reach this target.":
   !selected.length?(budgeted?"No project fits the budget and available gold in this priority order.":"Choose more properties."):
   !budgeted&&shortfall?"Insufficient gold for this selection.":"";
  const signature=JSON.stringify(selected.map(({id,beds,quality,price})=>[id,beds,quality,price]));
  return {matching,eligible:projects.length,requested,share,selected,cost,upkeep,walletAfter:wallet-cost,reserve,
   shortfall,affordable,priorityAffordable:projectLimit(planned,available),signature,blocker,ok:!blocker};
 }
 function upgradeHomes(farm,request,expected){
  const quote=bulkHomeQuote(farm,request);
  if(!quote.ok)return {...fail(quote.blocker),shortfall:quote.shortfall};
  if(expected!==quote.signature)return fail("The development selection changed. Review the updated quote before confirming.");
  const count=quote.selected.length,label=count+" Willow Lane "+(count===1?"property":"properties");
  const blocked=spend(farm,quote.cost,[],"Developed "+label,"capital");
  if(blocked)return blocked;
  const district=state(farm);
  for(const project of quote.selected){
   district.homes[project.id]=project.quality;
   if(project.beds!==project.current.beds)(district.homeBedrooms??={})[project.id]=project.beds;
  }
  withSnapshot(farm,()=>reconcile(farm));
  return pass("Upgraded "+label+" for "+quote.cost.toLocaleString()+" gold.");
 }
 function demand(farm,rows){
  const view=currentView(farm,rows);
  if(view)return view.demand??=countDemand(farm,rows);
  return countDemand(farm,rows);
 }
 function countDemand(farm,rows){
  const groups=residents(farm,rows).map(entry=>entry.household);
  return groups.reduce((sum,household)=>({
   people:sum.people+household.adults+household.children,
   young:sum.young+household.young,children:sum.children+household.children
  }),{people:0,young:0,children:0});
 }
 function serviceUpkeep(spec,tier,expansions){return tier?spec.upkeep*(tier+expansions)+Math.ceil(spec.upkeep*expansions/2):0;}
 function serviceInfo(farm,id,rows,previewLevel){
  const cache=previewLevel===undefined?currentView(farm,rows)?.services:null;
  if(!cache)return calculateService(farm,id,rows,previewLevel);
  if(!cache.has(id))cache.set(id,calculateService(farm,id,rows));
  return cache.get(id);
 }
 function calculateService(farm,id,rows,previewLevel){
  const spec=SERVICES[id];
  if(!spec)return null;
  const tier=previewLevel??state(farm).services[id]??0,key="civic:"+id;
  const ops=rules.operations,worker=ops.civicWorker(farm,id),cover=ops.extraStaff(farm,key,
   ops.clock(farm).index===0?farm.dayClock:farm.dayClock-farm.dayClock%rules.WORKER_DAY_MS);
  const onDayShift=ops.clock(farm).index===0;
  const qualified=ops.hasTopic(ops.person(farm,key),spec.skill)||ops.hasTopic(cover,spec.skill);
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
  const capacity=tier?spec.capacity*(tier+expansions):0,used=tier?demand(farm,rows)[spec.demand]:0;
  const consumption=rules.economy?.civic(farm,id,used,capacity)||0;
  return {...spec,tier,quality:tier,expansions,capacity,used,available:staffed&&funded&&network&&!broken?(personal?Math.ceil(capacity/2):capacity):0,
   staffed,funded,network,personal,onDuty:!spec.skill||onDayShift&&ready,dependencies,
   broken,operating:serviceUpkeep(spec,tier,expansions)+consumption,priority:broken?"Service equipment is broken":!funded?"Today’s operating cost is unpaid":!network?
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
  const spec=SERVICES[id],tier=state(farm).services[id]||0,expansions=state(farm).expansions[id]||0;
  if(!tier)return 0;
  return serviceUpkeep(spec,tier,expansions)+billVariable(farm,id);
 }
 function billVariable(farm,id){
  const view=currentView(farm);
  if(id==="housing"){
   const homes=builtHomes(farm);
   return rules.economy?.housing(farm,homes,residents(farm))||0;
  }
  if(id==="administrator")return 0;
  const spec=SERVICES[id],tier=state(farm).services[id]||0,expansions=state(farm).expansions[id]||0;
  if(!tier||!rules.economy)return 0;
  const amount=()=>rules.economy.civic(farm,id,demand(farm)[spec.demand],spec.capacity*(tier+expansions));
  if(!view)return amount();
  const charges=view.consumption??={};
  return charges[id]??=(amount());
 }
 function civicWage(farm,id){
  const ops=rules.operations,key="civic:"+id;
  return ops.civicWorker(farm,id).hired?ops.workforceWage(farm,key,ops.payInfo(farm,key,SERVICES[id].wage).wage):0;
 }
 function fundingPlan(farm){return withSnapshot(farm,()=>computeFundingPlan(farm));}
 function computeFundingPlan(farm){
  const district=state(farm),items=fundingOrder.flatMap(id=>{
   const cost=bill(farm,id),wage=SERVICES[id]?.skill?civicWage(farm,id):0;
   return [...(cost?[{id,cost,variable:billVariable(farm,id)}]:[]),...(wage?[{id,cost:wage,payroll:true}]:[])];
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
  const blocked=spend(farm,ADMIN.price,rules.operations.nameAdministrator(farm)?[]:["No new identities are available in the estate catalogue."],"Hire Willow Lane Administrator","otherExpense");
  if(blocked)return blocked;
  rules.operations.appointAdministrator(farm);
  return pass("Willow Lane Administrator hired. Routine bills, service and housing assistance are handled automatically.");
 }
 function capacityBlockers(farm,household,rows){
  if(household.home!=="commute"&&household.home!=="bunk"&&household.incoming===undefined)return [];
  return Object.keys(SERVICES).filter(id=>{
   const service=serviceInfo(farm,id,rows);
   const added=service.demand==="people"?household.incoming??(household.adults+household.children):household[service.demand];
   return service.tier&&added>0&&service.used+added>service.capacity;
  });
 }
 function housingBudget(farm,household,entry){
  const view=entry&&currentView(farm);
  if(view){
   const budgets=view.budgets??=new Map();
   if(!budgets.has(household))budgets.set(household,calculateHousingBudget(farm,household,entry));
   return budgets.get(household);
  }
  return calculateHousingBudget(farm,household,entry);
 }
 function calculateHousingBudget(farm,household,entry){
  const base=entry?(entry.members||[entry]).reduce((sum,member)=>sum+Math.round(
   rules.operations.housingCompensation(farm,member.row.key,member.row.spec.dailyWage)*(household.minQuality>=2?.52:.43)),0):household.budget||0;
  return base+(household.allowance||0)+(rules.regional?.housingSupport(farm)||0);
 }
 function occupancy(farm,rows){
  const view=currentView(farm,rows);
  if(view?.occupancy)return view.occupancy;
  const occupied=new Map();
  for(const entry of residents(farm,rows)){
   const home=entry.household.home;
   if(!occupied.has(home))occupied.set(home,new Set());
   occupied.get(home).add(entry.householdId);
  }
  if(view)view.occupancy=occupied;
  return occupied;
 }
 function vacantUnits(farm,unit,rows,except=""){
  const occupants=occupancy(farm,rows).get(unit.id);
  let used=occupants?.size||0;
  if(used&&except){
   const excluded=Array.isArray(except)?new Set(except.map(id=>householdId(farm,id))):[householdId(farm,except)];
   for(const id of excluded)if(occupants.has(id))used--;
  }
  return Math.max(0,unit.units-used);
 }
 function vacancies(farm,home,rows,except=""){
  const unit=homeInfo(farm,home);
  return unit?.tier?vacantUnits(farm,unit,rows,except):0;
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
  const limit=budget??housingBudget(farm,household,identity?active(farm,rows).find(entry=>entry.householdId===householdId(farm,identity)):null);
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
  return withSnapshot(farm,()=>{
   const {household,id}=entry,budget=housingBudget(farm,household,entry);
   const capacityBlocks=capacityBlockers(farm,household,rows);
   const serviceBlocks=capacityBlocks.map(id=>SERVICES[id].name+" needs more places");
   const built=builtHomes(farm).filter(home=>home.id!==household.home).map(home=>{
    const vacant=vacantUnits(farm,home,rows);
    const blockers=[home.beds<household.beds?"Needs "+household.beds+" bedrooms":"",
     home.quality<household.minQuality?"Needs housing quality "+household.minQuality:"",
     home.rent>budget?"Housing cost exceeds this household’s affordability limit":"",
     !vacant?"No vacant unit":"",...serviceBlocks].filter(Boolean);
    return {...home,vacant,blockers};
   });
   const suitable=rankHomes(household,built.filter(home=>!home.blockers.length));
   return {budget,built,suitable,capacityBlocks,construction:housingConstruction(farm,household,budget,rows)};
  },rows);
 }
 function housingConstruction(farm,household,budget,rows){
  const quality=household.minQuality;
  let best,price=Infinity;
  for(const type of housingTypes(farm)){
   for(const unit of [...type.homes,homeInfo(farm,type.nextId)]){
    if(unit.beds<household.beds||housingCost(unit.beds)>budget||unit.tier&&
     (unit.quality>=quality||unit.id!==household.home&&!vacantUnits(farm,unit,rows)))continue;
    const cost=Math.round(unit.price*[0,1,.64,.92].slice(unit.tier+1,quality+1).reduce((sum,rate)=>sum+rate,0));
    if(cost<price||cost===price&&unit.beds<best.beds){best=unit;price=cost;}
   }
  }
  return best?.id||"";
 }
 // Notifications only need the best vacancy or construction quote. Leave full options
 // and their per-property explanations to the household's housing panel.
 function housingAdvice(farm,entry,rows){
  const h=entry.household,budget=housingBudget(farm,h,entry);
  let home;
  if(!capacityBlockers(farm,h,rows).length){
   for(const unit of builtHomes(farm)){
    if(unit.id===h.home||unit.beds<h.beds||unit.quality<h.minQuality||unit.rent>budget||
     !vacantUnits(farm,unit,rows))continue;
    if(!home||unit.beds<home.beds||unit.beds===home.beds&&
     (unit.rent<home.rent||unit.rent===home.rent&&unit.name.localeCompare(home.name)<0))home=unit;
   }
  }
  return {home,construction:home?"":housingConstruction(farm,h,budget,rows)};
 }
 function move(farm,identity,home){
  const household=householdFor(farm,identity);
  if(!household||!active(farm).some(entry=>entry.household===household))return fail("Choose an active employee household.");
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
 // Plan against virtual vacancies and demand so a batch cannot overbook a home or service.
 function bulkMovePlan(farm,rows,administrative=false){
  if(!state(farm).open)return {moves:[],unmatched:[],needs:[],signature:""};
  const ops=rules.operations;
  return ops.withRoster(farm,()=>{
   const roster=rows??ops.roster(farm);
   return withSnapshot(farm,()=>planHousing(farm,roster,administrative),roster);
  });
 }
 function planHousing(farm,rows,administrative){
  const entries=active(farm,rows),homes=builtHomes(farm),district=state(farm);
  let grantFunds=administrative?Math.max(0,farm.coins-rules.seedReserve(farm)):0;
  const availability=homes.map(home=>({id:home.id,name:home.name,beds:home.beds,quality:home.quality,
   vacant:vacantUnits(farm,home,rows),rent:home.rent}));
  const rooms=new Map(availability.map(home=>[home.id,home.vacant]));
  const groups=new Map(),groupFor=new Map();
  for(const home of homes){
   const key=home.beds+":"+home.quality+":"+home.rent;
   if(!groups.has(key))groups.set(key,{homes:[],open:0,beds:home.beds,quality:home.quality,rent:home.rent});
   const group=groups.get(key);
   group.homes.push(home);
   if(rooms.get(home.id))group.open++;
   groupFor.set(home.id,group);
  }
  const byName=(a,b)=>a.name.localeCompare(b.name);
  for(const group of groups.values()){
   group.homes.sort(byName);
   group.first=group.homes.find(home=>rooms.get(home.id));
  }
  const changeRooms=(id,delta)=>{
   if(!rooms.has(id))return;
   const before=rooms.get(id),after=before+delta,group=groupFor.get(id);
   rooms.set(id,after);
   if(Boolean(before)===Boolean(after))return;
   group.open+=after?1:-1;
   group.first=group.homes.find(home=>rooms.get(home.id));
  };
  const services=Object.entries(SERVICES).map(([id])=>[id,serviceInfo(farm,id,rows)]);
  const used={...demand(farm,rows)};
  const localRequests=new Set(Object.values(district.community.pending)
   .filter(request=>request.kind==="local"&&request.expires>=day(farm)).map(request=>request.first));
  const needs=entries.filter(entry=>{
   const h=entry.household;
   if(h.home==="commute")return !h.commute||entry.members.some(member=>localRequests.has(member.id));
   return h.home==="bunk"||retention(farm,entry,rows).housing.length;
  });
  const neededIds=new Set(needs.map(entry=>entry.id));
  const candidates=administrative?needs:entries.filter(entry=>entry.household.home==="commute"||neededIds.has(entry.id));
  const serviceBlockers=entry=>{
   const h=entry.household,added=h.home==="commute"?{people:h.adults+h.children,young:h.young,children:h.children}:{people:0,young:0,children:0};
   const requirements={utilities:1,...h.essentials};
   return services.filter(([id,service])=>{
    const count=used[service.demand]+(added[service.demand]||0);
    return (requirements[id]&&(service.tier<requirements[id]||!service.available||count>service.available))||
     (added[service.demand]>0&&service.tier&&count>service.capacity);
   }).map(([id])=>SERVICES[id].name+" needs capacity or service");
  };
  const originRank=home=>home==="bunk"?0:home==="commute"?1:2;
  const pending=candidates.map(entry=>{
   const h=entry.household,budget=housingBudget(farm,h,entry),current=homeInfo(farm,h.home);
   const grantLimit=administrative&&!h.allowance?budget+GRANT_INCREASE:budget;
   const choices=[...groups.values()].filter(group=>group.beds===h.beds&&group.quality>=h.minQuality&&
    group.rent<=grantLimit&&(group.homes.length>1||group.homes[0].id!==h.home));
   const stay=administrative&&current?.tier&&current.beds>=h.beds&&current.quality>=h.minQuality&&
    current.rent>budget&&current.rent<=grantLimit?current:null;
   return {entry,budget,choices,stay,origin:originRank(h.home),blockers:serviceBlockers(entry)};
  });
  const compare=(a,b)=>Number(a.grant)-Number(b.grant)||a.item.origin-b.item.origin||
   a.count-b.count||b.item.entry.household.beds-a.item.entry.household.beds||a.item.entry.id.localeCompare(b.item.entry.id);
  function proposal(item,index){
   if(item.blockers.length)return;
   const {entry,budget,choices,stay}=item,current=entry.household.home,canGrant=grantFunds>=GRANT_COST;
   let home=canGrant?stay:null,count=Number(Boolean(home));
   for(const group of choices){
    if(!group.open||group.rent>budget&&!canGrant)continue;
    const first=group.first?.id===current?group.homes.find(unit=>unit.id!==current&&rooms.get(unit.id)):group.first;
    if(!first)continue;
    count+=group.open-Number(groupFor.get(current)===group&&rooms.get(current)>0);
    if(!home||home===stay&&first.rent<=budget||home!==stay&&
     (first.rent<home.rent||first.rent===home.rent&&byName(first,home)<0))home=first;
   }
   if(home)return {item,index,home,count,grant:home.rent>budget};
  }
  const nameOf=entry=>entry.members.map(member=>rules.operations.displayName(member.row.spec.name,member.id,farm)).join(" & ");
  const moves=[],unmatched=[],totalVacancies=availability.reduce((sum,home)=>sum+home.vacant,0);
  while(pending.length){
   let best;
   for(let index=0;index<pending.length;index++){
    const candidate=proposal(pending[index],index);
    if(candidate&&(!best||compare(candidate,best)<0))best=candidate;
   }
   if(!best){
    for(const {entry,budget,choices,stay} of pending)unmatched.push({id:entry.id,name:nameOf(entry),
     reason:[...serviceBlockers(entry),totalVacancies===0?"0 vacant units":!choices.length&&!stay?"No home matches the required bedroom count, budget, and quality":
      "No vacant home matches the required bedroom count",entry.household.home+" · "+entry.household.beds+"BR · max "+entry.household.minQuality+"Q · budget "+budget+"/d"].join(" · ")});
    break;
   }
   const {item:{entry,budget},index,home,grant}=best,h=entry.household;
   pending.splice(index,1);
   if(grant)grantFunds-=GRANT_COST;
   if(home.id!==h.home){changeRooms(home.id,-1);changeRooms(h.home,1);}
   if(h.home==="commute"){
    used.people+=h.adults+h.children;used.young+=h.young;used.children+=h.children;
    // Service use only increases, so already blocked households stay blocked.
    for(const item of pending)if(!item.blockers.length)item.blockers=serviceBlockers(item.entry);
   }
   moves.push({id:entry.id,name:nameOf(entry),from:h.home,to:home.id,home:home.name,rent:home.rent,grant,
    needs:{beds:h.beds,quality:h.minQuality,budget,essentials:{...h.essentials}},assigned:{beds:home.beds,quality:home.quality}});
  }
  return {moves,unmatched,availability,needs:needs.map(({id,household})=>({id,beds:household.beds})),
   signature:JSON.stringify(moves.map(({id,from,to,rent})=>[id,from,to,rent]))};
 }
 function rightSizePlan(farm){
  if(!state(farm).open)return {moves:[],signature:""};
  const rows=rules.operations.roster(farm),entries=active(farm,rows),homes=builtHomes(farm);
  const rooms=new Map(homes.map(home=>[home.id,vacancies(farm,home.id,rows)])),moves=[];
  const oversized=entries.filter(entry=>{const home=homeInfo(farm,entry.household.home);return home&&home.beds>entry.household.beds;})
   .sort((a,b)=>(homeInfo(farm,b.household.home).beds-b.household.beds)-(homeInfo(farm,a.household.home).beds-a.household.beds)||a.id.localeCompare(b.id));
  for(const entry of oversized){
   const h=entry.household,budget=housingBudget(farm,h,entry),from=homeInfo(farm,h.home);
   const exact=rankHomes(h,homes.filter(home=>home.id!==h.home&&home.beds===h.beds&&home.quality>=h.minQuality&&home.rent<=budget&&rooms.get(home.id)>0&&!capacityBlockers(farm,h,rows).length))[0];
   if(exact){
    rooms.set(exact.id,rooms.get(exact.id)-1);rooms.set(from.id,(rooms.get(from.id)||0)+1);
    moves.push({id:entry.id,name:entry.members.map(member=>rules.operations.displayName(member.row.spec.name,member.id,farm)).join(" & "),from:from.id,to:exact.id,fromName:from.name,toName:exact.name,reason:"Exact bedroom count"});
   }else if(h.commute){
    rooms.set(from.id,(rooms.get(from.id)||0)+1);
    moves.push({id:entry.id,name:entry.members.map(member=>rules.operations.displayName(member.row.spec.name,member.id,farm)).join(" & "),from:from.id,to:"commute",fromName:from.name,toName:"Commuter",reason:"No exact-size suitable vacancy"});
   }
  }
  return {moves,signature:JSON.stringify(moves.map(({id,from,to})=>[id,from,to]))};
 }
 function rightSizeHousing(farm,signature){
  const ops=rules.operations;
  const plan=ops.withRoster(farm,()=>withSnapshot(farm,()=>rightSizePlan(farm),ops.roster(farm)));
  if(!plan.moves.length)return fail("No oversized automatic housing assignments can be corrected right now.");
  if(plan.signature!==signature)return fail("Housing availability changed. Review the refreshed plan before confirming.");
  for(const item of plan.moves){const h=householdFor(farm,item.id);h.home=item.to;h.essentialSince=0;h.notice=0;h.strain=0;}
  reconcile(farm);
  return pass("Right-sized "+plan.moves.length+" household"+(plan.moves.length===1?"":"s")+".");
 }
 function bulkMove(farm,signature){
  const ops=rules.operations;
  const plan=ops.withRoster(farm,()=>withSnapshot(farm,()=>bulkMovePlan(farm),ops.roster(farm)));
  if(!plan.moves.length)return fail("No suitable vacant housing is available.");
  if(plan.signature!==signature)return fail("Housing availability changed. Review the refreshed plan before confirming.");
  applyHousingPlan(farm,plan);
  reconcile(farm);
  return pass("Moved "+plan.moves.length+" households. "+plan.unmatched.length+" remain unmatched.");
 }
 function applyHousingPlan(farm,plan){
  for(const item of plan.moves){
   const h=householdFor(farm,item.id);
   if(item.grant)approveGrant(farm,h,item.name);
   h.home=item.to;h.essentialSince=0;h.notice=0;h.strain=0;
  }
 }
 function sharedProfile(partners){
  const pair=Object.values(partners);
  const combined=key=>Object.fromEntries(Object.keys(SERVICES).map(id=>[id,Math.max(...pair.map(item=>item[key]?.[id]||0))]).filter(([,level])=>level));
  return {archetype:0,type:"Shared household",adults:2,children:0,young:0,beds:2,minQuality:Math.max(...pair.map(h=>h.minQuality)),
   home:"commute",commute:pair.every(h=>h.commute),budget:pair.reduce((sum,h)=>sum+h.budget,0),allowance:pair.reduce((sum,h)=>sum+h.allowance,0),
   essentials:combined("essentials"),preferences:combined("preferences"),notice:0,essentialSince:0,strain:0,review:0,partners};
 }
 function sharedQuote(farm,first,second){
  const rows=rules.operations.roster(farm),activeHomes=active(farm,rows);
  const pair=[first,second].map(id=>activeHomes.find(entry=>entry.id===id));
  if(first===second||pair.some(entry=>!entry||entry.members.length!==1||entry.household.adults!==1||entry.household.children))return null;
  const partners=Object.fromEntries(pair.map(({id,household})=>[id,{...household}]));
  const household=sharedProfile(partners),ids=pair.map(entry=>entry.householdId);
  const budget=housingBudget(farm,household,{members:pair.flatMap(entry=>entry.members)});
  const incoming=pair.filter(entry=>entry.household.home==="commute").length;
  const options=builtHomes(farm).map(home=>({...home,vacant:vacancies(farm,home.id,rows,ids)}))
   .filter(home=>home.vacant&&home.beds>=household.beds&&home.quality>=household.minQuality&&home.rent<=budget);
  return {pair,partners,household,budget,options:rankHomes(household,options),capacity:capacityBlockers(farm,{...household,incoming},rows)};
 }
 function share(farm,first,second,home){
  const quote=sharedQuote(farm,first,second),district=state(farm);
  if(!quote?.options.some(option=>option.id===home)||quote.capacity.length)return fail("Choose a suitable shared home with enough service capacity.");
  const key="shared:"+(++district.serial);
  district.households[key]={...quote.household,home,review:day(farm)+24};
  for(const entry of quote.pair){
   delete district.households[entry.householdId];
   district.membership[entry.id]=key;
  }
  reconcile(farm);
  return pass("The employees now share "+homeInfo(farm,home).name+". Both previous allocations were released.");
 }
 function splitQuote(farm,id){
  const entry=active(farm).find(entry=>entry.householdId===householdId(farm,id));
  if(!entry?.household.partners||entry.members.length!==2)return null;
  const [a,b]=entry.members;
  const homeRows=builtHomes(farm);
  const options=member=>{
   const profile=entry.household.partners[member.id];
   const budget=housingBudget(farm,profile,member);
   return rankHomes(profile,homeRows.map(row=>({...row,vacant:vacancies(farm,row.id,undefined,entry.householdId)}))
    .filter(row=>row.vacant&&row.beds>=profile.beds&&row.quality>=profile.minQuality&&row.rent<=budget));
  };
  const left=options(a),right=options(b);
  return {entry,options:left.flatMap(first=>right.filter(second=>first.id!==second.id||first.vacant>=2)
   .map(second=>({first,second})))};
 }
 function split(farm,id,first,second){
  const quote=splitQuote(farm,id);
  if(!quote?.options.some(pair=>pair.first.id===first&&pair.second.id===second))return fail("Choose two suitable, available units.");
  const {entry}=quote;
  for(const [index,member] of entry.members.entries())
   attachHousehold(farm,member.id,{...entry.household.partners[member.id],review:day(farm)+24},[first,second][index]);
  delete state(farm).households[entry.householdId];
  reconcile(farm);
  return pass("Both employees now have separate homes.");
 }
 function communityRequests(farm){
  const entries=active(farm),byMember=id=>entries.find(entry=>entry.members.some(member=>member.id===id));
  return Object.entries(state(farm).community.pending).flatMap(([code,request])=>{
   const entry=byMember(request.first),second=request.second&&byMember(request.second);
   if(request.expires<day(farm)||!entry||request.second&&!second)return [];
   if(request.kind==="share"&&(entry===second||entry.members.length!==1||second.members.length!==1))return [];
   if(request.kind==="split"&&entry.members.length!==2)return [];
   if(request.kind==="local"&&entry.household.home!=="commute"||request.kind==="privacy"&&entry.household.home!=="bunk")return [];
   const shared=request.kind==="share"?sharedQuote(farm,request.first,request.second):null;
   const divided=request.kind==="split"?splitQuote(farm,entry.id):null;
   const initial=housingOptions(farm,entry),current=homeInfo(farm,entry.household.home);
   const suitable=request.kind==="move"&&current?initial.suitable.filter(home=>home.beds<current.beds||home.quality>current.quality):initial.suitable;
   const profile=shared?.household||entry.household;
   const serviceBlocks=serviceNeeds(farm,profile,{utilities:1,...profile.essentials});
   return [{...request,code,entry,second,shared,divided,options:shared?.options||suitable,serviceBlocks,
    preference:request.kind==="move"&&current?(current.beds>profile.beds?"Would prefer fewer bedrooms or a higher-quality home.":"Would prefer higher housing quality."):
     request.kind==="local"?"Would prefer a shorter commute and a home on the estate.":request.kind==="privacy"?"Would like a private home.":
     request.kind==="share"?"Would like to share a two-bedroom home.":"Would prefer two separate homes.",
    construction:shared?housingTypes(farm).find(type=>type.spec.beds===2)?.nextId:initial.construction,
    capacity:shared?.capacity||initial.capacityBlocks,budget:shared?.budget??initial.budget}];
  });
 }
 function progressCommunity(farm){
  const district=state(farm),today=day(farm),community=district.community;
  if(!district.open||community.checked===today)return false;
  community.checked=today;
  const live=new Set(communityRequests(farm).filter(request=>request.expires>=today).map(request=>request.code));
  for(const code of Object.keys(community.pending))if(!live.has(code))delete community.pending[code];
  if(today<community.next||live.size>=2)return true;
  const entries=active(farm).filter(entry=>(entry.household.review||0)<=today&&
   entry.members.every(member=>{
    const localInterest=farm.transit?.infrastructure.terminal&&farm.transit.commuterVisits[member.id]>=today-4;
    return (farm.operations.staff[member.row.key]?.shifts||member.who.shifts||0)>=(localInterest?8:12);
   })&&
   !Object.values(community.pending).some(r=>entry.members.some(member=>[r.first,r.second].includes(member.id))));
  const candidates=[];
  for(const entry of entries){
   const {household,members}=entry,first=members[0].id,home=homeInfo(farm,household.home);
   if(members.length===2&&today>=(household.review||0)+12)candidates.push({kind:"split",first});
   if(members.length!==1)continue;
   if(household.home==="commute")candidates.push({kind:"local",first});
   else if(household.home==="bunk")candidates.push({kind:"privacy",first});
   else if(home&&(home.beds>household.beds||home.quality<3))candidates.push({kind:"move",first});
  }
  const singles=entries.filter(entry=>entry.members.length===1&&entry.household.adults===1&&!entry.household.children);
  if(singles.length>=2&&today>=12){
   const offset=hash("estate"+today)%singles.length;
   candidates.push({kind:"share",first:singles[offset].id,second:singles[(offset+1)%singles.length].id});
  }
  if(!candidates.length)return true;
  const preferred=candidates.filter(candidate=>{
   const profile=rules.operations.identityFor(farm,candidate.first)?.profile;
   return profile&&(candidate.kind==="local"&&profile.housing==="A shorter commute"||
    candidate.kind==="privacy"&&profile.housing==="Private space"||
    candidate.kind==="move"&&profile.housing==="Local amenities");
  });
  const choices=preferred.length&&hash("housing-preference:"+today)%3===0?preferred:candidates;
  const selected=choices[hash("community:"+today)%choices.length],code=selected.kind+":"+selected.first+":"+today;
  community.pending[code]={...selected,second:selected.second||"",since:today,expires:today+14};
  community.next=today+7;
  for(const id of [selected.first,selected.second])if(id)householdFor(farm,id).review=today+32;
  return true;
 }
 function decideCommunity(farm,code,decision,home,other){
  const district=state(farm),request=communityRequests(farm).find(item=>item.code===code);
  if(!request)return fail("This housing request is no longer open.");
  if(decision==="defer"||decision==="decline"){
   if(decision==="defer"){
    delete district.community.pending[code];
    for(const id of [request.first,request.second?.id])if(id)householdFor(farm,id).review=day(farm)+12;
   }else delete district.community.pending[code];
   return pass(decision==="defer"?"Housing discussion deferred.":"Housing request declined. Current accommodation is retained.");
  }
  if(decision!=="approve")return fail("Choose a housing decision.");
  if(request.serviceBlocks.length)return fail(request.serviceBlocks.map(issue=>issue.message).join(" · "));
  const result=request.kind==="share"?share(farm,request.first,request.second.id,home):request.kind==="split"?split(farm,request.entry.id,home,other):
   request.options.some(option=>option.id===home)?move(farm,request.entry.id,home):fail("Choose an eligible home for this request.");
  if(result.ok)delete district.community.pending[code];
  return result;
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
 function applicantHomes(farm,key,index,wage,unavailable){
  if(!state(farm).open)return [];
  const household=profile(farm,key,index,wage);
  const homes=builtHomes(farm).flatMap(home=>{
   const offer=applicant(farm,key,index,wage,home.id);
   if(offer.blockers.length){
    unavailable?.push({name:home.name,blockers:offer.blockers});
    return [];
   }
   return [{...home,vacant:vacancies(farm,home.id),offer}];
  });
  return rankHomes(household,homes);
 }
 function retention(farm,entry,rows){
  const view=currentView(farm,rows);
  if(!view)return householdRetention(farm,entry,rows);
  const assessments=view.retention??=new Map();
  if(!assessments.has(entry.household))assessments.set(entry.household,householdRetention(farm,entry,rows));
  return assessments.get(entry.household);
 }
 function householdRetention(farm,entry,rows){
  const {household,id}=entry;
  if(household.home==="commute"&&household.commute){
   const wishes=Object.values(state(farm).community.pending).some(request=>request.expires>=day(farm)&&entry.members?.some(member=>request.first===member.id));
   return {essential:[],housing:[],preferences:wishes?["Would prefer to live in Willow Lane"]:[],services:[],essentialServices:[],deadline:0};
  }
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
 function grantQuote(farm,entry,rows,options=housingOptions(farm,entry,rows)){
  const budget=options.budget;
  const current=homeInfo(farm,entry.household.home);
  const costs=[current?.rent||0,...options.built.filter(home=>home.vacant&&home.beds>=entry.household.beds&&home.quality>=entry.household.minQuality).map(home=>home.rent)];
  return !entry.household.allowance&&costs.some(cost=>cost>budget&&cost<=budget+GRANT_INCREASE)?
   {price:GRANT_COST,before:budget,after:budget+GRANT_INCREASE}:null;
 }
 function allowance(farm,id){
  const entry=active(farm).find(entry=>entry.householdId===householdId(farm,id));
  if(!entry)return fail("This household is no longer employed.");
  const quote=grantQuote(farm,entry);
  if(!quote)return fail("No suitable home would become affordable with this grant.");
  const blocked=rules.operations.costFailure(farm,quote.price,[]);
  if(blocked)return blocked;
  approveGrant(farm,entry.household,entry.row.spec.name);
  reconcile(farm);
  return pass("One-time housing grant approved. The household’s affordability limit increased.");
 }
 function approveGrant(farm,household,name){
  rules.recordCoins(farm,-GRANT_COST,"expenses",{label:"Housing grant · "+name,category:"housingAssistance"});
  rules.notifications?.record(farm,"willow","Housing","assistance","Housing allowances approved",1,{tab:"neighborhood"});
  household.allowance=GRANT_INCREASE;
 }
 function recentAssistance(farm){
  const today=day(farm);
  return Object.entries(farm.production.cash.days).reduce((total,[date,entry])=>{
   const billed=Number(date.slice(4));
   return billed>=today-6&&billed<=today?total+(entry.housingAssistance||0):total;
  },0);
 }
 function workRate(farm,key,cover){
  const household=householdFor(farm,cover?.identity||rules.operations.person(farm,key).identity);
  return state(farm).open&&household&&household.home!=="commute"?1+(household.strain||0):1;
 }
 function housingUpkeep(farm){
  return withSnapshot(farm,()=>{
   const view=currentView(farm);
   if(view.upkeep!==undefined)return view.upkeep;
   const homes=builtHomes(farm);
   return view.upkeep=homes.reduce((sum,home)=>sum+home.upkeep,0)+(rules.economy?.housing(farm,homes,residents(farm))||0);
  });
 }
 function fundService(farm,id){
  if(id!=="housing"&&!Object.hasOwn(SERVICES,id))return fail("Choose an estate service.");
  if(!state(farm).unfunded[id])return fail("This service is already funded.");
  const service=serviceInfo(farm,id),housing=id==="housing";
  const blocked=spend(farm,housing?housingUpkeep(farm):service.operating,[],housing?"Willow Lane housing upkeep":service.name+" operations",
   housing?"housing":"infrastructure",billVariable(farm,id));
  if(blocked)return blocked;
  delete state(farm).unfunded[id];
  reconcile(farm);
  return pass((housing?"Housing upkeep":service.name)+" funded for today.");
 }
 function reconcile(farm,rows){
  if(!state(farm).open)return;
  const ops=rules.operations;
  return ops.withRoster(farm,()=>withSnapshot(farm,()=>reconcileHouseholds(farm,rows),rows));
 }
 function reconcileHouseholds(farm,rows){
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
  const {outages,services}=state(farm);
  let id="",since=Infinity;
  for(const service of ["utilities",...Object.keys(household.essentials),"health","safety","fire"]){
   if(!outages[service]||outages[service]>=since)continue;
   if(service!=="utilities"&&!Object.hasOwn(household.essentials,service)&&!services[service])continue;
   id=service;since=outages[service];
  }
  if(!id)return null;
  const days=day(farm)-since+1;
  return {id,days,label:SERVICES[id].name+" unavailable for "+days+" game days"};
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
  for(const {members,household} of residents){
   const outage=serviceOutage(farm,household);
   if(staffedHours||!outage)for(const {row} of members)if(ops.applyServiceMorale(farm,row.key,outage))changed=true;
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
  const invoices=newDay?withSnapshot(farm,()=>Object.fromEntries(order.map(id=>[id,[bill(farm,id),billVariable(farm,id)]]))):null;
  if(newDay){
   district.paidDay=today;
   district.unfunded=Object.fromEntries(order.filter(id=>invoices[id][0]>0).map(id=>[id,true]));
  }
  if(newDay||admin)for(const id of order){
   const essential=essentials.includes(id);
   if(admin){
    if(!essential&&essentialPending)continue;
    if(Object.keys(SERVICES[id]?.needs||{}).some(feeder=>district.unfunded[feeder])){essentialPending||=essential;continue;}
   }
   if(district.unfunded[id]){
    const [billDue,variablePart]=invoices?.[id]||withSnapshot(farm,()=>[bill(farm,id),billVariable(farm,id)]),community=rules.regional?.civicContribution(farm,id,billDue)||0,cost=billDue-community;
    if(farm.coins<cost+(admin?0:rules.seedReserve(farm))){essentialPending||=essential;continue;}
    if(community){farm.regional.fund-=community;farm.regional.paid+=community;}
    const label=id==="housing"?"Willow Lane housing upkeep":id==="administrator"?"Willow Lane Administrator":SERVICES[id].name+" operations";
    rules.recordCoins(farm,-cost,id==="administrator"?"wages":"expenses",
     {label,variablePart,category:id==="housing"?"housing":id==="administrator"?"wages":"infrastructure"});
    delete district.unfunded[id];changed=true;
   }
   if(!admin||!district.services[id])continue;
   const asset="civic:"+id,worker=ops.civicWorker(farm,id);
   const equipment=ops.condition(farm,asset);
   if(equipment.condition<=60&&farm.economy?.auto!==false){
    const serviced=ops.service(farm,asset,"service","civic");
    if(serviced.ok)changed=true;
    else if(equipment.broken)essentialPending||=essential;
   }
   if(SERVICES[id].skill){
    if(ops.pay(farm,asset,worker,SERVICES[id].wage,farm.dayClock))changed=true;
    if(ops.clock(farm).index===0&&worker.hired&&worker.paidUntil<=farm.dayClock){essentialPending||=essential;continue;}
    if(essential&&ops.onLeave(farm,asset)&&ops.clock(farm).index===0&&!ops.extraStaff(farm,asset)&&!ops.personalStations(farm).has(asset))
     essentialPending=true;
   }
  }
  // Only record wear for a funded day on which a built service is actually serving residents.
  const rows=ops.roster(farm);
  if(newDay&&admin)for(const id of Object.keys(district.services)){
   if(!district.services[id])continue;
   const service=serviceInfo(farm,id,rows);
   if(service.available&&service.used){
    const consumption=Math.ceil(Math.min(service.used,service.available)/24);
    const traffic=id==="roads"?Math.min(14,Math.ceil((farm.economy?.lastRoad||0)/36)):0;
    ops.use(farm,"civic:"+id,2+consumption+traffic);
   }
  }
  if(ops.payCivic(farm,admin?[]:undefined))changed=true;
  if(admin&&!essentialPending&&!district.unfunded.administrator&&district.housingReviewDay!==today){
   const plan=withSnapshot(farm,()=>bulkMovePlan(farm,rows,true),rows);
   applyHousingPlan(farm,plan);
   district.housingReviewDay=today;
   changed=true;
  }
  if(withSnapshot(farm,()=>recordOutages(farm,rows),rows))changed=true;
  if(progressCommunity(farm))changed=true;
  if(changed)reconcile(farm,rows);
  return changed;
 }
 function restoreLayout(raw,farm){
  const district=state(farm);
  district.open=raw?.open===true&&farm.unlocked>=DISTRICT.beds;
  district.serial=integer(raw?.serial);
  district.paidDay=Math.min(day(farm),integer(raw?.paidDay));
  district.housingReviewDay=Math.min(day(farm),integer(raw?.housingReviewDay));
  if(district.open){
   if(raw?.administrator)district.administrator={
    ...(typeof raw.administrator.identity==="string"?{identity:raw.administrator.identity.slice(0,80)}:{}),
    ...(typeof raw.administrator.name==="string"?{name:raw.administrator.name.slice(0,60)}:{})};
   if(raw?.unfunded?.administrator===true)district.unfunded.administrator=true;
   for(const {id} of HOMES)district.homes[id]=level(raw?.homes?.[id]);
   for(const [id,value] of Object.entries(raw?.homes||{}))if(id.includes(":")&&homeSpec(id)&&level(value))district.homes[id]=level(value);
   district.homePlots=homePlacements(farm,raw?.homePlots);
   for(const [id,value] of Object.entries(raw?.homeBedrooms||{})){
    const spec=homeSpec(id);
    if(spec&&district.homes[id]&&value>spec.beds&&expansionSpec(spec,value))district.homeBedrooms[id]=value;
   }
   if(raw?.unfunded?.housing===true)district.unfunded.housing=true;
   for(const id of Object.keys(SERVICES)){
    district.services[id]=level(raw?.services?.[id]);
    if(integer(raw?.outages?.[id]))district.outages[id]=Math.min(day(farm),raw.outages[id]);
    if(district.services[id]===3&&integer(raw?.expansions?.[id]))district.expansions[id]=Math.min(30,raw.expansions[id]);
    if(raw?.unfunded?.[id]===true)district.unfunded[id]=true;
   }
  }
 }
 function savedProfile(saved,fallback,today){
  if(!saved)return fallback;
  const archetype=Number.isInteger(saved.archetype)&&HOUSEHOLDS[saved.archetype]?saved.archetype:0;
  const known=table=>Object.fromEntries(Object.entries(table||{}).filter(([id,value])=>Object.hasOwn(SERVICES,id)&&level(value)===value&&value>0));
  return {...fallback,...HOUSEHOLDS[archetype],archetype,commute:saved.commute!==false,minQuality:level(saved.minQuality)||1,
   budget:integer(saved.budget)||fallback.budget,essentials:known(saved.essentials),preferences:known(saved.preferences),
   notice:Math.min(today,integer(saved.notice)),essentialSince:Math.min(today,integer(saved.essentialSince??(saved.strain>0?saved.notice:0))),
   allowance:Math.min(120,integer(saved.allowance)),strain:[-.04,0,.08].includes(saved.strain)?saved.strain:0,review:integer(saved.review)};
 }
 function normalize(raw,farm){
  const district=state(farm),rows=rules.operations.roster(farm),today=day(farm);
  for(const row of rows.filter(row=>row.worker.hired))farm.operations.workforce.people[row.key]??=rules.operations.employeeRecord();
  const groups=new Map(),occupants=employees(farm,rows),claimed=new Set(occupants.map(({who})=>who.identity));
  for(const {row,who} of occupants){
   const oldId=rules.operations.previousIdentity(farm,who.identity);
   const from=Object.hasOwn(raw?.membership||{},oldId)?raw.membership[oldId]:oldId;
   const saved=typeof from==="string"&&Object.hasOwn(raw?.households||{},from)?raw.households[from]:null;
   const fallback=profile(farm,row.key,0,row.spec.dailyWage,!saved);
   const original=saved?.partners?.[oldId]||saved;
   const individual=savedProfile(original,fallback,today);
   identifyDependents(farm,individual,who.identity,original?.dependents,claimed);
   attachHousehold(farm,who.identity,individual);
   if(!groups.has(from))groups.set(from,{saved,members:[]});
   groups.get(from).members.push(who.identity);
  }
  // Restored profiles start in bunks or commuting. Claim private units once,
  // in save order, while restoring households and shared leases.
  const rooms=new Map(builtHomes(farm).map(home=>[home.id,home.units]));
  for(const [old,{saved,members}] of groups){
   if(!saved)continue;
   const home=saved.home,unit=homeInfo(farm,home);
   const [first,second]=members;
   if(members.length===2&&saved.partners&&unit?.beds>=2&&rooms.get(home)>0){
    const partners=Object.fromEntries(members.map(id=>[id,householdFor(farm,id)]));
    if(Object.values(partners).every(h=>h.adults===1&&!h.children)){
     const key=typeof old==="string"&&/^shared:[a-zA-Z0-9:_-]{1,160}$/.test(old)?old:"shared:"+first+":"+second;
     const shared=sharedProfile(partners);
     district.households[key]={...shared,home:saved.home,
      allowance:Math.min(240,integer(saved.allowance??shared.allowance)),
      notice:Math.min(today,integer(saved.notice)),essentialSince:Math.min(today,integer(saved.essentialSince)),
      strain:[-.04,0,.08].includes(saved.strain)?saved.strain:0,review:integer(saved.review)};
     for(const id of members){delete district.households[district.membership[id]];district.membership[id]=key;}
     rooms.set(home,rooms.get(home)-1);
     continue;
    }
   }
   for(const id of members){
    const household=householdFor(farm,id);
    if(home==="bunk"&&household.adults+household.children===1)household.home=home;
    else if(rooms.get(home)>0&&household.beds<=unit.beds){
     household.home=home;
     rooms.set(home,rooms.get(home)-1);
    }
   }
  }
  const community=raw?.community;
  if(community){
   district.community.next=integer(community.next);
   district.community.checked=Math.min(today,integer(community.checked));
   for(const [id,request] of Object.entries(community.pending||{}).slice(0,2)){
    const first=rules.operations.canonicalIdentity(farm,request?.first),second=rules.operations.canonicalIdentity(farm,request?.second)||"";
    if(request&&["local","privacy","move","share","split"].includes(request.kind)&&integer(request.since)&&integer(request.expires)>=today&&
     Object.hasOwn(district.membership,first)&&(!second||second!==first&&Object.hasOwn(district.membership,second)))
     district.community.pending[id]={kind:request.kind,first,second,since:request.since,expires:request.expires};
   }
  }
  reconcile(farm,rows);
 }
 return {DISTRICT,HOMES,HOME_PLOTS,homePlot,LOTS_PER_STREET,STREET_WIDTH,homePlacements,constructionQuote,constructHomes,SERVICES,active,residents,householdId,householdFor,profile,enroll,unenroll,districtQuote,buyDistrict,restoreLayout,homeInfo,homeQuote,buildHome,housingTypes,builtHomes,bulkHomeQuote,upgradeHomes,serviceInfo,serviceQuote,buildService,expansionQuote,expandService,ADMIN,fundingPlan,hireAdministrator,administratorReports,serviceOutage,capacityBlockers,
  withSnapshot,demand,applicant,applicantHomes,retention,move,bulkMovePlan,bulkMove,rightSizePlan,rightSizeHousing,moveBlockers,housingBudget,housingSummary,vacancies,housingOptions,housingAdvice,sharedQuote,share,splitQuote,split,communityRequests,progressCommunity,decideCommunity,grantQuote,allowance,recentAssistance,tick,normalize,workRate,fundService,reconcile,housingUpkeep};
}
const api={create,initial,SERVICES};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchNeighborhood=api;
})(typeof window!=="undefined"?window:globalThis);
