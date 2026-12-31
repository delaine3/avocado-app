/* The farmhouse operations book uses the existing farm dialogs for workplace details. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,ops=rules.operations;
const polish=window.SunpatchPolish,art=window.SunpatchEstateArt,business=rules.business,production=rules.production;
const nav=window.SunpatchWorkplaceNavigation;
const lane=rules.neighborhood,logistics=rules.logistics;
const sections={
 overview:["Management",{overview:"Today",requests:"Approvals",reports:"Manager reports",notifications:"Notification history"}],
 workforce:["People",{workforce:"Directory",gaps:"Vacancies",recruitment:"Recruitment",shifts:"Shifts & managers",coverage:"7-day coverage",reliefPool:"Relief pool",training:"Academy",personal:"My coverage"}],
 fields:["Operations",{fields:"Fields",workshops:"Production",logistics:"Dispatch & storage",transport:"Transport",service:"Maintenance"}],
 neighborhood:["Willow Lane",{neighborhood:"Housing actions",residents:"Who lives where?",laneBuildings:"Homes & services",laneDevelopment:"Development",communityDevelopment:"Community projects"}],
 finance:["Finance",{finance:"Accounts & transactions",incidents:"Settlements"}],
 contracts:["Commerce",{contracts:"Contracts",regional:"Regional supply",customers:"Customers",standards:"Certifications"}]
};
const sectionFor=view=>["gap","workplace"].includes(view)?"workforce":Object.keys(sections).find(key=>Object.hasOwn(sections[key][1],view))||(view==="terms"?"finance":view==="rental"?"fields":"overview");
const coinMarkup=new Map();
function coin(amount){
 if(!coinMarkup.has(amount)){
  coinMarkup.set(amount,polish.gold(amount).outerHTML);
  if(coinMarkup.size>256)coinMarkup.delete(coinMarkup.keys().next().value);
 }
 return coinMarkup.get(amount);
}
const resource=id=>art.icon(id,23)?.outerHTML||"";
const safe=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function button(action,value,label,disabled=false,style=""){
 return `<button type="button" class="${style}" data-op="${action}" data-value="${safe(value)}" ${disabled?"disabled":""}>${label}</button>`;
}
function mount({getFarm,getField,getManual=()=>"",getTransport=()=>null,onChange,onWorkplace,onPlanter,onStation,onLocalOpen,onVisitLane,onVisitTransit,onTransitOffice,onArtisan,onClose,onRequirement,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog operations-dialog";
 dialog.setAttribute("aria-labelledby","operationsTitle");
 dialog.innerHTML=`<header class="upgrade-chrome" data-dialog-chrome>
  <div class="sunpatch-dialog-bar"><button autofocus type="button" data-op="close" aria-label="Close farm office">×</button>
  <h2 id="operationsTitle">Farm office</h2></div>
  <div class="office-navigation"><span class="office-back"></span><details class="office-menu"><summary>Farm office</summary>
  <nav class="office-shortcuts" aria-label="Farm status">${button("tab","personal","Cover")}${button("tab","gaps","Gaps")}${button("tab","overview","Today")}</nav>
  <nav class="management-sections" aria-label="Farm office">${Object.entries(sections).map(([id,[label]])=>button("tab",id,label)).join("")}</nav>
  <nav class="management-subsections" aria-label="Section views"></nav></details></div></header>
  <section class="operations-content" aria-label="Farm operations" tabindex="0"></section>`;
 document.body.append(dialog);
 const content=dialog.querySelector(".operations-content");
 let tab="overview",target="",previous="",confirmDismiss="",confirmSale="",externalBack=false;
 const history=[];
 let peopleFilter="",staffingReport=null,residentSearch="",notificationSearch="";
 let coveragePlace="",coverageShift="",coverageMissing=false,selectedShift="",scheduleScroll=0,coverageDayOffset=0;
 let reliefSearch="",preferredRelief="";
  let academyView="overview",academyDepartment="",academyFamily="required",academyCourse="",academyPercent=25;
 const development={type:"",beds:"",quality:"",occupancy:"",kind:"quality",target:"3",mode:"percent",priority:"quality"};
 const developmentAmounts={percent:"25",count:"1",budget:"10000"};
 let developmentPreview="",developmentComplete=false;
 const developmentRequest=()=>({...development,amount:developmentAmounts[development.mode]});
 const expandedDetails=new Map(),pressedPointers=new Set();
 const pageSize=24;
 let peopleLimit=pageSize,peopleSearch="",candidateLimit=pageSize;
 const batchObserver=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting&&entry.target.isConnected){
   batchObserver.unobserve(entry.target);
   if(dialog.open)expandList(entry.target.dataset.officeBatch);
  }
 },{root:content});
 function expandList(list){
  if(list==="people"&&tab==="workforce")peopleLimit+=pageSize;
  else if(list==="candidates"&&(tab==="gap"||tab==="coverage"))candidateLimit+=pageSize;
  else return;
  render(true);
 }
 let decisionPending=false;
 const agencySelection=new Set();
 let agencyConfirmation=null,agencyFarm;
 const decisionActions=new Set(["workforce-request","leave-approve","transfer-request","estate-request","community",
  "academy-enroll","agency-quick","agency-confirm","gap-train-all","replace-cover","coverage-agency","temp-hire","cover",
  "bulk-housing","right-size-housing","development-confirm","home-move","workforce-hire"]);
 const contextualRead=(farm,read)=>ops.withRoster(farm,()=>lane.withSnapshot(farm,read));
 const detailKey=(key,type)=>key+":"+type;
 function lazyDetails(key,label,body,initiallyOpen=false,item="",style=""){
  const open=expandedDetails.get(key)??initiallyOpen;
  return `<details ${style?`class="${style}"`:""} data-rendered-open="${open}" data-detail-key="${safe(key)}" ${item?`data-item="${safe(item)}"`:""} ${open?"open":""}><summary>${label}</summary>${open?body():""}</details>`;
 }
 const commuteLabel="Commutes · scheduled shifts only · limited emergency/overtime availability";
 const localBenefit="Living locally enables same-day cover, flexible reassignment and emergency staffing.";
 const seconds=window.SunpatchPolish.seconds;
 const trainingDuration=(farm,quote)=>quote.study?
  `${Number((quote.study*24/rules.WORKER_DAY_MS).toFixed(1))} scheduled game hours · Ends Day ${rules.dayNumber(farm.dayClock+quote.duration)} ${ops.clock(farm,farm.dayClock+quote.duration).text}`:
  seconds(quote.duration)+" active farm time";
 const change=(label,before,after)=>before===after?"":`<small>${label} <b>${before} → ${after}</b></small>`;
 const secondary=(value,label)=>button("alert",value,label,false,"operations-secondary");
 const affordable=(farm,cost)=>rules.affordability(farm,cost).ok;
 const priced=(farm,action,value,label,cost,reasons=[])=>{
  const quote=rules.affordability(farm,cost,reasons);
  return button(action,value,label,!quote.ok)+(quote.ok?"":polish.blockerContent(farm,cost,reasons).outerHTML);
 };
 function status(label){return `<span class="operations-badge">${label}</span>`;}
 function card(title,details,actions="",id="",style=""){
  return `<article class="operations-card ${style}" data-item="${safe(id)}"><div><strong>${title}</strong>${details}</div>
   ${actions?`<div class="operations-actions">${actions}</div>`:""}</article>`;
 }
 const homeQuantities=new Map();
 function syncHomeQty(input){
  const id=input.dataset.homeBuildQty,qty=Number(input.value),escape=CSS.escape(id);
  homeQuantities.set(id,input.value);
  const quote=lane.constructionQuote(getFarm(),id,qty);
  const build=dialog.querySelector(`button[data-op="home-construct"][data-value="${escape}"]`);
  if(build){
   build.disabled=!quote.ok;
   build.innerHTML=quote.price?`Build ${qty} · ${coin(quote.price)}`:"Build";
  }
  dialog.querySelector(`[data-home-blocker="${escape}"]`).textContent=quote.message;
  const upkeep=dialog.querySelector(`[data-home-upkeep="${escape}"]`);
  if(upkeep&&quote.upkeep)upkeep.innerHTML=coin(quote.upkeep*(quote.price?qty:1))+" / day";
 }
 dialog.addEventListener("change",event=>{
  if(!event.target.matches("[data-regional-product]"))return;
  const input=dialog.querySelector("[data-regional-reserve]");
  input.value=reserveValue(getFarm(),event.target.value);
 });
 const reserveValue=(farm,id)=>rules.regional.reserveFloor(farm,id);
 dialog.addEventListener("input",event=>{
  const input=event.target.closest("[data-home-build-qty]");
  if(input)syncHomeQty(input);
 });
 dialog.addEventListener("click",event=>{
  const max=event.target.closest("[data-home-build-max]");
  if(!max)return;
  const id=max.dataset.homeBuildMax,input=dialog.querySelector(`[data-home-build-qty="${CSS.escape(id)}"]`);
  if(!input)return;
  const quote=lane.constructionQuote(getFarm(),id,1);
  if(quote.max)input.value=String(quote.max);
  syncHomeQty(input);
 });
 function personHeading(name,identity,role,workplace){
  const registry=window.SunpatchEmployeeIdentities;
  const visual=ops.employeeVisual(name,identity,getFarm());
  return `<span class="person-heading"><span class="person-portrait identity-portrait" style="${safe(registry.portraitStyle(visual))}" aria-hidden="true">${visual.look?"":safe(registry.initials(visual))}</span>
   <span class="person-label"><span class="person-name">${safe(visual.name)}</span><span class="person-role">${[role,workplace].filter(Boolean).map(safe).join(" · ")}</span></span></span>`;
 }
 function serviceCard(farm,id){
  const site=ops.serviceInfo(farm,id);
  if(!site)return "";
  const severity=site.broken?"broken":site.condition<=35?"poor":site.condition<=60?"warning":"good";
  const explanation=site.broken?({coop:"Manual care is slower.",dairy:"Milk Run and automated dairy production require working milking equipment.",house:"Training takes longer.",
   market:"Market service is slower.",bakery:"Batches take longer."}[id]||
   (id.startsWith("irrigation:")?"Irrigation bonus paused.":id==="trailers"?"Wagons slow the tractor.":"Operation paused.")):
   site.condition<=35?"Affected work takes longer.":site.condition<=60?"Service due after regular use.":"";
  return card(site.name,`<div class="operations-state" data-condition="${severity}">${status(site.label)}
   <meter min="0" max="100" value="${site.condition}" aria-label="${site.name} condition"></meter></div>
   ${site.condition<=60?`<small>${business.alertInfo(farm,id)?.issue||""}</small>`:""}
   ${explanation?`<small>${explanation}</small>`:""}<small>${id.startsWith("irrigation:")?"Installed irrigation: "+rules.irrigationTier(farm,Number(id.slice(11))).name+" · Irrigation equipment durability grade":"Equipment grade"} ${site.grade+1}</small>
   ${change("Condition after service",site.condition+"%","100%")}<small>Service protects against wear for one active day. Replacement resets accumulated use.</small>
   ${site.grade<2?`<small>Next grade takes ${Math.round((1-ops.WEAR_RATES[site.grade+1]/ops.WEAR_RATES[site.grade])*100)}% less wear for the same use at the same age</small>`:""}`,
   priced(farm,"service",id,(site.broken?"Repair":"Service")+" "+coin(site.service),site.service,site.condition===100?["Condition already 100%"]:[])+
   priced(farm,"replace",id,"Replace "+coin(site.replace),site.replace,!site.age?["No accumulated use"]:[])+
   (site.grade<2?priced(farm,"upgrade",id,"Fit "+(id.startsWith("irrigation:")?"durability ":"")+"grade "+(site.grade+2)+" equipment "+coin(site.upgrade),site.upgrade):"")+
   (site.condition<100?secondary("terms|service|"+id,"Service payment plan"):"")+
   (site.age?secondary("terms|replace|"+id,"Replacement payment plan"):"")+
   (business.canSuspend(id)?button("suspend",id,farm.business.suspended[id]?"Resume":"Pause operation"):""),id);
 }
 function renderOverview(farm){
  const items=ops.briefing(farm),journal=farm.operations.workforce.daily;
  const {revenue=0,wages=0,expenses=0}=farm.ledger[rules.ledgerDay(farm)]||{};
  const groups=["Urgent","Action required","Upcoming","Optional"];
  const list=(rank)=>items.filter(item=>item.rank===rank).map(item=>card(safe(item.title),
   `<small>${safe(item.detail)}</small>${Number.isFinite(item.cost)?`<small>Estimated cost ${coin(item.cost)}</small>`:""}`,
   button("alert",item.tab+"|"+item.id,safe(item.action)),item.key)).join("");
  return `<h3>Day ${rules.dayNumber(farm.dayClock)} · Daily briefing</h3>
   ${button("artisan","","Artisan Mastery")}
   <div class="operations-summary"><div>Sales ${coin(revenue)}</div><div>Wages ${coin(wages)}</div>
   <div>Costs ${coin(expenses)}</div><div>Net ${coin(revenue-wages-expenses)}</div></div>
   ${items.length?groups.map((label,rank)=>{const html=list(rank);return html?
    (rank===3?`<details data-item="optional"><summary>Optional</summary>${html}</details>`:`<h3>${label}</h3>${html}`):"";}).join(""):"<p>No decisions need your attention.</p>"}
   ${journal.day===rules.dayNumber(farm.dayClock)&&journal.resolved.length?`<details data-item="resolved"><summary>Resolved · ${journal.resolved.length}</summary>
    ${journal.resolved.map(label=>`<small>✓ ${safe(label)}</small>`).join("")}</details>`:""}`;
 }
 function renderPersonalCoverage(farm){
  const coverage=ops.personalCoverage(farm);
  return `<h3>${coverage.length} stations covered</h3>`+(coverage.map(entry=>{
   const left=Math.max(0,Math.ceil((Math.min(entry.until,entry.shiftEnd)-farm.dayClock)*1440/rules.WORKER_DAY_MS));
   return card(safe(entry.name),`<small>${safe(entry.role)} · ${entry.reason}</small>
    <small>${entry.shift.name} shift · ${Math.floor(left/60)}h ${left%60}m left this shift</small>
    ${entry.employee?`<small>Usually covered by ${safe(entry.employee)}</small>`:""}
    ${entry.until>entry.shiftEnd?`<small>Coverage ends Day ${rules.dayNumber(entry.until)} at ${ops.clock(farm,entry.until).text}</small>`:""}`,
    button("go-station",entry.id,"Go to station")+button("release-personal",entry.id,"Release coverage"),entry.id);
  }).join("")||"<p>No personal coverage volunteered.</p>");
 }
 function staffingGroups(entries,renderEntry){
  const workplaces=new Map();
  for(const entry of entries){
   if(!workplaces.has(entry.workplace))workplaces.set(entry.workplace,[]);
   workplaces.get(entry.workplace).push(entry);
  }
  return [...workplaces].map(([workplace,positions])=>`<section><h3>${safe(workplace)}</h3>${positions.map(renderEntry).join("")}</section>`).join("");
 }
 function emergencyCover(farm,entry,quick=false){
  if(!entry.current)return "";
  const covered=ops.personalStations(farm).has(entry.place);
  const service=entry.key.startsWith("civic:")?lane.serviceInfo(farm,entry.key.slice(6)):null;
  const blocker=service&&(!service.funded||!service.network)?service.priority:"";
  return `${quick?"":`<details><summary>Emergency options</summary><small>${service?"Cover this service until 17:00 at half capacity, rounded up.":"Travel to the station and do the work yourself this shift."}</small>`}
   ${covered?button("release-personal",entry.key,"Release personal coverage"):
    button("personal",entry.key,"Cover personally",Boolean(blocker))+(blocker?`<small>${safe(blocker)}</small>`:"")}
   ${!service?button("go-station",entry.place,"Go to station"):""}${quick?"":"</details>"}`;
 }
 function renderGaps(farm){
  if(agencyFarm!==farm){agencyFarm=farm;agencySelection.clear();agencyConfirmation=null;}
  const rows=ops.roster(farm);
  const activeReport=staffingReport&&target==="report:"+staffingReport.id;
  const local=activeReport?staffingReport.workplace:target;
  const scope=local?rows.filter(row=>row.key===local||ops.staffingSite(row.key)===local):rows;
  const keys=new Set(scope.map(row=>row.key)),gaps=ops.uncovered(farm,true).filter(entry=>keys.has(entry.key));
  const visible=activeReport?gaps.filter(entry=>entry.index===staffingReport.shift):gaps;
  const funds=farm.coins-rules.affordability(farm,1).reserve;
  const renderCard=entry=>quickGap(entry,farm,funds);
  const shown=new Set(visible.map(entry=>entry.key+"|"+entry.day+"|"+entry.index));
  const selected=[...agencySelection].filter(id=>shown.has(id));
  const plan=selected.length?ops.agencyPlan(farm,selected):null;
  const bulk=plan?`<p role="status">${selected.length} selected · ${plan.message?safe(plan.message):coin(plan.total)}
   ${agencyConfirmation===selected.join(",")+"#"+plan.total
    ?priced(farm,"agency-confirm",agencyConfirmation,"Confirm agency cover · "+coin(plan.total),plan.total)
    :button("agency-review",selected.join(",")+"#"+plan.total,"Review selected cover",!plan.bookings.length)}
   ${button("agency-clear","","Clear selection")}</p>`:"";
  if(local){
   const live=activeReport&&ops.managerReports(farm,"",true).find(report=>report.id===staffingReport.id&&report.key===staffingReport.key);
   const title=scope[0]?.workplace||ops.BUSINESS[local]||local;
   const current=scope.filter(row=>row.status==="working"||row.worker.hired);
   const details=current.map(row=>{
    const duty=ops.employeeDuty(farm,row.key,getManual(),row,getTransport());
    return card(safe(row.role),`<small>${safe(row.workplace)} · ${safe(duty.label)}${duty.reason?" · "+safe(duty.reason):""}</small>`,
     row.worker.hired?trainingProgress(farm,row.key)+button("alert","training|"+row.key,"Review training"):"");
   }).join("");
   const service=local.startsWith("civic:")?lane.serviceInfo(farm,local.slice(6)):null;
   const serviceStatus=service?`<p>${service.available?service.available+" places available":safe(service.priority||"Service unavailable")}
    ${service.onDuty?" · Employee on duty":service.personal?" · Emergency coverage":" · Day shift 09:00–17:00"}</p>
    ${button("alert","laneBuildings|"+local.slice(6),"Review service requirements")}`:"";
   const alreadyCovered=service&&!visible.some(entry=>entry.index===0)&&scope.find(row=>!row.worker.hired);
   const recruitment=alreadyCovered?interview(farm,alreadyCovered):"";
   return `<h3>${safe(title)} · Staffing</h3>${activeReport?
    `<p><strong>${staffingReport.label} · ${ops.SHIFTS[staffingReport.shift].label}</strong></p>
     <p>${safe(staffingReport.message)}</p><p role="status">${visible.length?"Coverage still needed for this shift.":live?
      "No open staffing gaps on this shift. The reported problem is still being monitored.":"Report cleared. No open staffing gaps on this shift."}</p>
     ${live?.requirement?button("manager-requirement",live.id,live.requirement.type==="resource"?"Find missing resources":"Open equipment service"):""}`:""}
    ${serviceStatus}
    ${!visible.length&&!activeReport&&!recruitment?"<p>No open positions or coverage gaps here.</p>":""}
    ${bulk}${visible.map(renderCard).join("")}${recruitment}${details}`;
  }
  const reports=Object.keys(farm.operations.workforce.observations).length;
  const current=visible.filter(entry=>entry.current),upcoming=visible.filter(entry=>!entry.current);
  return `<p role="status"><strong>${visible.filter(entry=>entry.state==="uncovered").length} shifts need coverage</strong> · Choose a shift to find a replacement.</p>`+bulk+
   "<h3>Current staffing gaps</h3>"+(staffingGroups(current,renderCard)||"<p>No current gaps.</p>")+
   "<h3>Upcoming shifts</h3>"+(staffingGroups(upcoming,renderCard)||"<p>No upcoming gaps.</p>")+
   (reports?lazyDetails("gap-operational-reports","Operational alerts",()=>ops.managerReports(farm,"",true).map(entry=>managerReport(farm,entry)).join("")||"<p>No open operational reports.</p>"):"");
 }
 function permanentPlacement(farm,slot,from,label){
  if(slot.index!==0||slot.row.worker.hired||!from?.startsWith("reserve:"))return "";
  const quote=ops.permanentReliefQuote(farm,from,slot.key);
  return quote&&!quote.blockers.length?button("place-relief",from+"|"+slot.key,label+" · "+coin(quote.newWage)+"/day"):"";
 }
 function quickGap(entry,farm,funds){
  const {key,day,index,row}=entry,value=key+"|"+day+"|"+index;
  const agency=ops.agencyOnly(farm,entry),price=agency?.price;
  const direct=agency&&!agency.blockers.length?
   button("agency-quick",value+"#"+price,"Book agency cover · "+coin(price),price>funds)+
   button("agency-select",value,agencySelection.has(value)?"Remove from bulk booking":"Select for bulk booking"):"";
  const recruit=index===0&&!row.worker.hired?button("alert","recruitment|"+key,"Recruit with housing"):"";
  return `<article class="operations-card" data-item="quick-gap:${safe(value)}">
   <div><strong>${safe(entry.role)} · ${safe(entry.workplace)}</strong><small>Day ${day} · ${safe(entry.shift.name)} · ${safe(entry.shift.label)} · ${safe(entry.reason)}</small></div>
   <div class="operations-actions">${direct}${button("alert","gap|"+value,entry.state==="uncovered"?(direct?"Review options":"Find replacement"):"Review coverage")}${recruit}</div></article>`;
 }
 function renderGap(farm){
  return renderShiftPanel(farm,target);
 }
 function gapTrainingPlan(farm,slot,options){
  return options.filter(o=>!o.qualified&&!o.assigned).map(o=>{
   const courses=ops.reliefTraining(farm,o.row,slot.key).slice().sort((a,b)=>a.price-b.price||a.duration-b.duration);
   return {...o,course:courses[0]};
  }).sort((a,b)=>Number(!a.course)-Number(!b.course)||
   a.blockers.filter(b=>!b.startsWith("Qualification missing")).length-b.blockers.filter(b=>!b.startsWith("Qualification missing")).length);
 }
 function renderShiftPanel(farm,value,inline=false){
  const [key,date,shift]=value.split("|"),day=Number(date),index=Number(shift);
  const slot=ops.staffingSlot(farm,key,day,index);
  if(!slot)return "<p>This position is no longer available.</p>";
  const reassign="gap-reassign:"+value;
  const {row}=slot,canBook=slot.state==="uncovered"||Boolean(slot.relief&&expandedDetails.get(reassign));
  const options=canBook?ops.gapOptions(farm,slot,false):[];
  const available=options.filter(o=>o.qualified&&!o.assigned&&!o.blockers.length).sort((a,b)=>Number(b.row.key===preferredRelief)-Number(a.row.key===preferredRelief));
  const needsTraining=options.filter(o=>!o.qualified&&!o.assigned);
  const unavailable=options.filter(o=>o.qualified&&o.blockers.length);
  const permanent=ops.vacantShift(farm,slot.key,slot.index);
  const training=()=> {
   const plan=gapTrainingPlan(farm,slot,needsTraining),ready=plan.filter(o=>o.course);
   const total=ready.reduce((sum,o)=>sum+o.course.price,0);
   return `${ready.length?priced(farm,"gap-train-all",value,"Train all "+ready.length+" · "+coin(total),total):""}
    <ul class="shift-candidates">${plan.map(o=>shiftCandidate(farm,o,slot,value,permanent)).join("")}</ul>
    ${plan.length>ready.length?`<small>${plan.length-ready.length} cannot start training now.</small>`:""}`;
  };
  const label=slot.state==="uncovered"?slot.reason:slot.name?slot.name+" · "+(slot.state==="regular"?"Regular assignment":"Covered"):slot.reason;
  const bookings=slot.relief||slot.booked;
  const agency=slot.state==="uncovered"&&!available.length?ops.tempQuote(farm,key,index,row,slot):null;
  const primaryAgency=Boolean(agency);
  const candidateList=()=>`<h4>Available for this shift · ${available.length}</h4>
   ${available.length?`<ul class="shift-candidates">${available.slice(0,candidateLimit).map(o=>shiftCandidate(farm,o,slot,value,permanent)).join("")}</ul>`:"<small>No qualified staff available for this shift.</small>"}
   ${available.length>candidateLimit?`<div data-office-batch="candidates" data-item="candidate-more">${button("show-more","candidates","Show more replacements")}</div>`:""}
   ${needsTraining.length?lazyDetails("gap-training:"+value,"Needs training · "+needsTraining.length,training):"<small>No missing qualifications.</small>"}
   ${unavailable.length?lazyDetails("unavailable:"+value,"Qualified but unavailable · "+unavailable.length,()=>
    `<ul class="shift-candidates">${unavailable.map(o=>shiftCandidate(farm,o,slot,value,permanent)).join("")}</ul>`):""}`;
  return `<section class="shift-resolution" data-item="shift:${safe(value)}" aria-labelledby="staffingShiftTitle">
   <header><div><h3 id="staffingShiftTitle" tabindex="-1">${safe(slot.workplace+" · "+slot.role)}</h3>
   <small>Day ${day} · ${safe(slot.shift.name)} · ${slot.shift.label}</small></div>
   ${inline?button("shift-close","","Close shift panel"):""}</header>
   <p role="status">${safe(label||"No open gap for this shift.")}${slot.state==="uncovered"&&row.worker.hired&&index===0?" · "+safe(row.spec.name):""}</p>
   ${slot.state==="uncovered"?`<div class="shift-alternatives">${index===0&&!row.worker.hired?button("alert","recruitment|"+key,"Recruit with housing"):""}
    ${lazyDetails("alternatives:"+value,"Other staffing options",()=>vacancyOptions(farm,slot,row,true,true))}
    </div>`:""}
   ${primaryAgency?`<section class="agency-primary"><span class="agency-primary-copy"><strong>Agency relief available</strong><small>Temporary cover for this shift</small></span>${priced(farm,"temp-hire",key+"|"+index+"|"+day,"Agency cover "+coin(agency.price),agency.price,agency.blockers)}</section>`:""}
   ${bookings?permanentPlacement(farm,slot,bookings,"Make "+safe(ops.employeeName(farm,bookings))+" permanent")+button("release-gap",value,"Release booked relief",false,"secondary"):""}
   ${slot.relief?lazyDetails(reassign,"Review other replacements",candidateList):canBook?candidateList():""}
    ${slot.state==="uncovered"&&(!primaryAgency||slot.current)?lazyDetails("agency:"+value,primaryAgency?"Emergency options":"Emergency &amp; agency cover",()=>{
     const fallback=!primaryAgency?ops.tempQuote(farm,key,index,row,slot):null;
     return `<div class="shift-alternatives">${emergencyCover(farm,slot,true)}
      ${fallback?priced(farm,"temp-hire",key+"|"+index+"|"+day,"Agency cover "+coin(fallback.price),fallback.price,fallback.blockers):""}</div>`;
    },false,"","agency-fallback"):""}
    ${!inline?button("alert","coverage|"+key,"Open seven-day schedule",false,"secondary"):""}
   </section>`;
 }
 function shiftCandidate(farm,{row,blockers,qualified,assigned,course},slot,value,permanent){
  const key=row.key,record=ops.person(farm,key);
  const extra=blockers.filter(b=>!b.startsWith("Qualification missing"));
  const reason=assigned?"Booked":qualified?(blockers.length?blockers.join(" · "):"Qualified"):course?course.name+(extra.length?" · Not available for this shift":""):(extra.find(b=>b.startsWith("Training until"))||"Training not available now");
  return `<li data-item="${safe(key)}">${personHeading(row.spec.name,record.identity,"","")}
  <small>${safe(reason)}</small>
  ${qualified&&!blockers.length&&!assigned?button("book-gap",value+"|"+key,permanent?"Assign permanently":slot.relief?"Reassign":"Cover shift"):course?button("develop",key+"|"+course.kind+"|"+course.id,"Train "+coin(course.price),!affordable(farm,course.price)):""}
  ${qualified&&blockers.length?lazyDetails("shift-employee:"+value+":"+key,"Schedule",()=>button("alert","reliefPool|"+key,"Review relief schedule")+reliefBookingLinks(farm,key,"shift-jump")):""}</li>`;
 }
 function vacancyOptions(farm,entry,row,context=false,quick=false){
  const {key,index}=entry,quote=ops.tempQuote(farm,key,index,row,entry);
  const temporary=quote? `<small>Agency relief · ${safe(quote.name)} · ${quote.shift.label} ·
   ${quote.skills.map(bakery.qualificationName).join(", ")||safe(ops.SKILLS[quote.skill]||"Core duties")}</small>
   ${priced(farm,"temp-hire",key+"|"+index+"|"+entry.day,"Book one shift "+coin(quote.price),quote.price,quote.blockers)}`:"";
  const replacement=index===0&&!context?ops.openCoverOptions(farm,key).map(candidate=>`<small>${safe(candidate.name)} ·
   ${safe(candidate.availability)} · ${candidate.efficiency}% action pace · No recruitment fee</small>
   ${button("replace-cover",key+"|"+candidate.key,"Book "+safe(candidate.name))}`).join(""):"";
  const permanent=index===0&&!row.worker.hired?interview(farm,row,true):index>0?(()=>{
   const offer=ops.coverageQuote(farm,key,index);
   return offer?personHeading(offer.name,offer.identity,row.role,row.workplace)+
    `<small>${entry.shift.label} · ${coin(offer.wage)} per shift · ${offer.skills.map(bakery.qualificationName).join(", ")||"Core duties"} · Farmhouse bunk required</small>`+
    priced(farm,"cover",key+"|"+index,"Hire regular shift staff "+coin(offer.fee),offer.fee,offer.blockers):"";
  })():"";
  const transfers=index===0&&!row.worker.hired?ops.vacancyTransfers(farm,key).map(from=>
   `<small>${safe(ops.displayName(from.spec.name,ops.person(farm,from.key).identity,farm))} · ${from.key.startsWith("reserve:")?"Permanent relief pool":safe(from.workplace)+" is paused"}</small>
   ${button("vacancy-transfer",from.key+"|"+key,"Transfer qualified employee")}`).join(""):"";
  const train=index===0&&entry.reason==="Qualification missing"?button("alert","training|"+key,"Review training"):"";
  const wage=entry.reason==="Wage unpaid"?index>0?ops.coverageQuote(farm,key,index)?.wage:
   ops.workforceWage(farm,key,ops.payInfo(farm,key,row.spec.dailyWage).wage):undefined;
  const reinforcement=!context&&index===0&&farm.farmhouse>=4?button("alert","coverage|"+key,"Review permanent relief and backups")+
   button("alert","training","Train qualified relief"):"";
  const funding=wage!==undefined?`<small>Shift wage ${coin(wage)} · Payroll retries when funds are available.</small>`+
   button("alert","finance","Review payroll funds"):"";
  return replacement+transfers+permanent+(index===1&&row.worker.hired?eveningOptions(farm,key):"")+reinforcement+(quick?"":temporary)+train+funding+
   (!permanent&&!replacement&&!transfers&&!temporary?`<small>No eligible recruitment, replacement or agency booking for this shift. ${safe(entry.reason)}.</small>`:"")+
   (quick?"":emergencyCover(farm,entry));
 }
 function interview(farm,row,expanded=false){
  return lazyDetails(detailKey(row.key,"interview"),"Interview "+safe(row.role)+" candidates",()=>{
   const options=ops.recruitOptions(farm,row.key,row);
   if(!options.length)return "<small>No unused identities are available for this interview.</small>";
   return options.map(candidate=>{
   const offer=lane.applicant(farm,row.key,candidate.id,candidate.wage),household=offer.household;
   const price=candidate.fee+candidate.wage;
   const describe=values=>Object.entries(values).map(([id,level])=>lane.SERVICES[id].name+" · Quality "+level).join(" · ");
   const offers=lane.applicantHomes(farm,row.key,candidate.id,candidate.wage);
   const bunk=lane.applicant(farm,row.key,candidate.id,candidate.wage,"bunk");
   const offerAction=home=>{
    const total=price+home.offer.housingFee;
    return housingChoice(home,(home.offer.housingFee?`<small>Includes a one-time housing grant of ${coin(home.offer.housingFee)}</small>`:"")+
     priced(farm,"recruit",row.key+"|"+candidate.id+"|"+home.id,"Hire with "+safe(home.name)+" "+coin(total),total));
   };
   const negotiated=lane.applicant(farm,row.key,candidate.id,candidate.minimum);
   const offered=candidate.fee+candidate.minimum;
   const referral=candidate.referral&&Math.max(candidate.fee-Math.ceil(candidate.fee*.12),row.spec.hirePrice)+candidate.wage;
   const profile=candidate.profile;
   const homes=offers.map(offerAction).join("")+(bunk&&!bunk.blockers.length?offerAction({id:"bunk",name:"Farmhouse bunk",
    vacant:rules.housingCapacity(farm)-rules.housingUsed(farm),offer:bunk}):"");

   const directHousing=homes?`<section class="recruit-housing" aria-label="Housing offers"><h4>Hire with housing</h4><div class="recruit-home-grid">${homes}</div></section>`:"";
    return `<div class="workforce-slot" data-item="${safe(row.key)}:interview:${candidate.id}">${personHeading(candidate.name,candidate.identity,row.role,row.workplace)}
    <small>${ops.SHIFTS[0].label} · ${candidate.experience} prior shifts · ${coin(candidate.wage)} per day · ${coin(candidate.fee)} recruitment</small>
    <small><b>Qualifications</b> · ${Object.entries(candidate.levels).map(([skill,level])=>ops.SKILLS[skill]+" skill · Level "+level).join(" · ")}
     ${candidate.qualifications.length?" · "+candidate.qualifications.map(bakery.qualificationName).join(", "):""}</small>
    <small>${safe(candidate.strength)}${candidate.missing.length?" · Missing "+candidate.missing.map(bakery.qualificationName).join(", "):""}</small>
    <small>${household.type} · Needs ${bedrooms(household.beds)} · Quality ${household.minQuality}+ · Budget ${coin(household.budget)} / day</small>
    ${household.commute?`<small>${commuteLabel}</small>`:""}
    ${directHousing}
     ${household.commute?priced(farm,"recruit",row.key+"|"+candidate.id,"Hire commuter "+coin(price),price,offer.blockers):""}
     ${!homes&&!household.commute?`<small>${safe(offer.blockers.join(" · "))}</small>`:""}
     ${!homes&&farm.neighborhood.open?button("alert","laneBuildings","Build or improve housing"):""}
     ${!homes?lane.capacityBlockers(farm,household).map(id=>button("alert","laneBuildings|"+id,"Expand capacity · "+safe(lane.SERVICES[id].name))).join(""):""}
     <details><summary>Interview questions, requirements and other offers</summary>
      <small><b>Employment requirements</b> · ${household.commute?"Commute accepted":household.beds+" bedrooms · Housing quality "+household.minQuality}</small>
      ${!household.commute&&Object.keys(household.essentials).length?`<small><b>Infrastructure required</b> · ${safe(describe(household.essentials))}</small>`:""}
      <small><b>Preferences</b> · ${describe(household.preferences)||"None"}</small>
      <details><summary>What did you do before this?</summary><small>${safe(candidate.previous)} · ${candidate.experience} shifts of experience</small></details>
     <details><summary>What matters most in this job?</summary><small>${safe(profile.personality)} · ${safe(profile.hours)} · ${safe(profile.temperament)} · ${safe(profile.ambition)}</small></details>
     <details><summary>What shift and housing can you accept?</summary><small>Day shift offered · ${household.commute?"Can commute":"Needs estate housing"} · Prefers ${safe(profile.hours.toLowerCase())} and ${safe(profile.housing.toLowerCase())}</small></details>
     ${candidate.minimum<candidate.wage?priced(farm,"recruit",row.key+"|"+candidate.id+"||negotiate","Offer "+coin(candidate.minimum)+" daily · Hire "+coin(offered),offered,negotiated.blockers):"<small>Asking wage is firm.</small>"}
     ${referral?priced(farm,"recruit",row.key+"|"+candidate.id+"||referral","Hire through "+safe(candidate.referral)+" "+coin(referral),referral,offer.blockers):""}
     ${priced(farm,"recruit",row.key+"|"+candidate.id+"||development","Hire with a study-time agreement "+coin(price),price,offer.blockers)}
    </details>
    </div>`;
   }).join("");
  },expanded,"interviews:"+row.key);
 }
 const bedrooms=count=>count+" bedroom"+(count===1?"":"s");
 function housingChoice(home,action){
  if(home.id==="bunk")return `<div class="workforce-slot"><strong>${safe(home.name)}</strong>
   <small>Single-person accommodation · No rent · ${home.vacant} vacant ${home.vacant===1?"bunk":"bunks"}</small>${action}</div>`;
  return `<div class="workforce-slot"><strong>${safe(home.name)}</strong>
   <small>${bedrooms(home.beds)} · Quality ${home.quality} · Rent ${coin(home.rent)} / day · ${home.vacant} vacant</small>
   ${home.spareBedrooms?`<small class="action-blockers">Larger than needed · ${home.spareBedrooms} spare bedroom${home.spareBedrooms===1?"":"s"}. Uses a larger home that could serve another household.</small>`:
    "<small><b>Exact fit</b></small>"}${action}</div>`;
 }
 function eveningOptions(farm,key){
  const today=ops.overtimeQuote(farm,key),tomorrow=ops.overtimeQuote(farm,key,true);
  if(!today)return "";
  const day=ops.person(farm,key).overtimeDay;
  if(ops.overtimePending(farm,key))return `<small>Evening overtime booked · Day ${day} · 17:00–22:00</small>`;
  const commuter=ops.commutes(farm,key);
  return `<details><summary>Evening overtime</summary>
   <small>${commuter?"Commuters must arrange overtime a day ahead.":"Local employees can take a same-day evening shift when available."} One evening, 17:00–22:00.</small>
   ${commuter?"":priced(farm,"overtime",key+"|today","Cover this evening "+coin(today.fee),today.fee,today.blockers)}
   ${priced(farm,"overtime",key+"|tomorrow","Book tomorrow evening "+coin(tomorrow.fee),tomorrow.fee,tomorrow.blockers)}</details>`;
 }
 function serviceList(values){
  return Object.entries(values).map(([id,quality])=>safe(lane.SERVICES[id].label)+" (quality "+quality+"+)").join(" · ");
 }
 function residenceOptions(farm,entry,rows){
  const {row,household,id}=entry,options=lane.housingOptions(farm,entry,rows);
  const housingLink=options.construction?
   button("alert","laneBuildings|"+(farm.neighborhood.open?options.construction:"district"),"Build suitable housing"):
   button("alert","laneBuildings","Browse housing");
  const grant=household.allowance?null:lane.grantQuote(farm,entry,rows,options);
  const workplaceKey=row.key.startsWith("shift:")?row.key.slice(6,row.key.lastIndexOf(":")):
   row.key.startsWith("manager:")?row.key.slice(8):row.key;
  const noOptions="<small>No affordable private vacancy.</small>"+
   button("alert","workforce|"+(ops.department(workplaceKey)||workplaceKey),"Review workplace staffing and pay");
  const bunkAvailable=household.home!=="bunk"&&!lane.moveBlockers(farm,household,"bunk",id,rows).length;
  const commuteAvailable=household.home!=="commute"&&!lane.moveBlockers(farm,household,"commute",id,rows).length;
  const vacancies=options.suitable.map(home=>housingChoice(home,button("home-move",id+"|"+home.id,"Move here"))).join("");
  const bunk=bunkAvailable?housingChoice({id:"bunk",name:"Farmhouse bunk",
   vacant:rules.housingCapacity(farm)-rules.housingUsed(farm)},
   button("home-move",id+"|bunk","Move to bunk")):"";

  return `${household.home==="commute"?`<small>${localBenefit}</small>`:""}
   ${vacancies||housingLink+noOptions}
   ${options.capacityBlocks.map(id=>button("alert","laneBuildings|"+id,"Expand capacity · "+safe(lane.SERVICES[id].name))).join("")}
   ${bunk}
   ${commuteAvailable?`<small>${commuteLabel}</small>${button("home-move",id+"|commute","Move off-estate and commute")}`:""}
   ${grant?`<small>Affordability ${coin(grant.before)} → ${coin(grant.after)} per day</small>
    ${priced(farm,"home-allowance",id,"Approve one-time housing grant "+coin(grant.price),grant.price)}`:""}`;
 }
 function residenceCard(farm,entry,rows){
  const {household,id}=entry,issues=lane.retention(farm,entry,rows),budget=lane.housingBudget(farm,household,entry);
  const lodging=household.home==="bunk"?"Farmhouse bunk":lane.homeInfo(farm,household.home)?.name||commuteLabel;
  const today=rules.dayNumber(farm.dayClock),outage=lane.serviceOutage(farm,household);
  const home=lane.homeInfo(farm,household.home);
  const appearances=(entry.members||[entry]).map(member=>personHeading(member.row.spec.name,member.id,member.row.role||"Household",member.row.workplace)).join("");
  const dependents=(household.dependents||[]).map(id=>ops.displayName("",id,farm)).join(", ");
  const preferences=Object.values(farm.neighborhood.community.pending).filter(request=>request.expires>=today&&
   entry.members.some(member=>request.first===member.id||request.second===member.id));
  return card(appearances,`<small><b>Household</b> · ${household.type} · ${household.adults+household.children} people</small>
    ${home?`<small>Bedrooms needed ${household.beds} / ${home.beds} available · Quality ${home.quality}</small>`:""}
    ${preferences.length?button("alert","requests","Review open housing preference"):""}
    <small><b>Lives</b> · ${safe(lodging)}</small>
    ${household.children||household.adults>entry.members.length?`<small>Other household members · ${household.adults-entry.members.length} adults · ${household.children} children${dependents?" · "+safe(dependents):""}</small>`:""}
    <small><b>Needs ${bedrooms(household.beds)} · Quality ${household.minQuality}+</b></small>
    <small>Can afford up to ${coin(budget)} / day${household.allowance?" · Includes housing grant":""}</small>
    <small><b>Essential services</b> · ${household.home==="commute"&&household.commute?"None while commuting":serviceList({utilities:1,...household.essentials})+" for private homes"}</small>
    <small><b>Preferences</b> · ${serviceList(household.preferences)||"None"}${household.home==="commute"?" if living locally":""}</small>
    ${outage?`<small class="action-blockers">${outage.days>=3?"Dissatisfied":"Service interrupted"} · ${safe(outage.label)}</small>`:""}
    ${issues.essential.length?`<small class="action-blockers"><b>Essential gaps</b> · ${issues.essential.map(safe).join(" · ")}</small>`:""}
    ${issues.preferences.length?`<small><b>Unmet preferences</b> · ${issues.preferences.map(safe).join(" · ")}</small>`:""}
    ${household.notice?`<small>Open since Day ${issues.essential.length?household.essentialSince||today:household.notice} · ${Math.max(0,issues.essential.length?today-(household.essentialSince||today):today-household.notice)} game days unresolved.
     ${issues.essential.length?(today>=issues.deadline?"Work currently takes 8% longer.":"Work may take 8% longer from Day "+issues.deadline+"."):"Preferences alone do not slow work."}</small>`:""}
    ${issues.services.map(service=>button("alert","neighborhood|"+service,lane.SERVICES[service].name)).join("")}
    ${target==="bunk"?entry.members.map(member=>button("alert","workforce|"+member.row.key,"Employee · "+safe(member.row.spec.name))).join(""):""}
    ${lazyDetails(detailKey(id,"residence"),"Move household",()=>residenceOptions(farm,entry,rows),tab==="neighborhood"&&(issues.privacy||Boolean(issues.housing.length)))}
    `,"",id,"lane-household");
 }
 function laneArt(frame){
  return `<span class="lane-art" data-frame="${frame}" aria-hidden="true"></span>`;
 }
 function renderDevelopment(farm){
  if(!farm.neighborhood.open)return card("Willow Lane development","<small>Open Willow Lane to upgrade groups of homes.</small>",
   button("alert","laneBuildings","Open Homes & services"));
  const quote=lane.bulkHomeQuote(farm,developmentRequest()),{mode,kind}=development;
  developmentPreview=quote.signature;
  const choice=(key,label,options)=>`<label>${label}<select data-development="${key}" aria-label="${label}">${options.map(([value,name])=>
   `<option value="${value}" ${value===development[key]?"selected":""}>${name}</option>`).join("")}</select></label>`;
  const numbers=(n,format)=>Array.from({length:n},(_,i)=>[String(i+1),format(i+1)]);
  const count=quote.selected.length,format=new Intl.NumberFormat("en",{maximumFractionDigits:4});
  const rounding=quote.share?`<small>${safe(developmentAmounts.percent)}% of ${quote.matching} matching properties =
   ${quote.share.rounded&&quote.share.exact<.0001?"less than 0.0001":format.format(quote.share.exact)}.
   ${quote.share.rounded?"Rounded up to "+quote.requested+(quote.requested===1?" property.":" properties."):"No rounding needed."}</small>`:"";
  const limit=mode!=="budget"&&count<quote.requested?`<small>Only ${quote.eligible} matching properties can reach this target.</small>`:"";
  const funds=quote.shortfall?`<p class="action-blockers">${coin(quote.shortfall)} short for the ${mode==="budget"?"budget-only plan":"selected upgrades"}.
   ${mode==="budget"?"The total below is limited to what you can afford.":""}</p>`:"";
  const budget=mode==="budget"&&quote.requested<quote.eligible?"The spending cap takes projects in priority order. Choose Cheapest eligible upgrades first to fit more.":"";
  const amountLabel={percent:"Percentage",count:"Property count",budget:"Spending budget (gold)"}[mode];
  return `<section class="operations-card lane-development" aria-label="Bulk housing upgrades">
   <h3>Bulk housing upgrades</h3><p>Filter existing properties and approve the selected upgrades together. Apartment buildings count once.</p>
   <fieldset><legend>Match properties</legend><div class="development-controls">
   ${choice("quality","Current quality",[["","Any quality"],...numbers(3,n=>"Quality "+n)])}
   ${choice("type","Property type",[["","Any type"],["House","House"],["Apartment","Apartment building"]])}
   ${choice("beds","Current bedrooms",[["","Any bedroom count"],...numbers(4,bedrooms)])}
   ${choice("occupancy","Occupancy",[["","Any occupancy"],["occupied","Occupied"],["vacant","Vacant"]])}
   </div><small>An apartment building is occupied if at least one unit has a household.</small></fieldset>
   <fieldset><legend>Plan the upgrade</legend><div class="development-controls">
   ${choice("kind","Upgrade",[["quality","Housing quality"],["bedrooms","Bedroom capacity"]])}
   ${choice("target",kind==="quality"?"Target quality":"Target bedrooms",kind==="quality"?numbers(3,n=>"Quality "+n):numbers(4,bedrooms))}
   ${choice("priority","Prioritization",[["quality","Lowest quality first"],["occupied","Occupied properties first"],["vacant","Vacant properties first"],["cheapest","Cheapest eligible upgrades first"]])}
   ${choice("mode","Select properties by",[["percent","Percentage"],["count","Property count"],["budget","Spending budget"]])}
   </div><small>${kind==="bedrooms"?"Bedroom expansions use the difference between existing plans at the same quality. Houses can reach four bedrooms and apartments two per unit.":"Each quality step uses the individual upgrade price."}
   Household housing costs stay fixed. The farm pays any additional upkeep.</small>
   ${mode==="percent"?`<div class="development-presets" aria-label="Percentage presets">${[10,25,50,75,100].map(n=>
    `<button type="button" data-op="development-percent" data-value="${n}" aria-pressed="${Number(developmentAmounts.percent)===n}">${n}%</button>`).join("")}</div>`:""}
   <label>${amountLabel}<input type="number" data-development-amount="${mode}" data-input="${mode}" min="${mode==="percent"?0:1}" ${mode==="percent"?'max="100" step="any"':'step="1"'}
   inputmode="${mode==="percent"?"decimal":"numeric"}" value="${safe(developmentAmounts[mode])}"></label></fieldset>
   <div class="development-quote" aria-live="polite">
   <dl>
    <div><dt>Matching properties</dt><dd data-development-result="matching">${quote.matching}</dd></div>
    <div><dt>Eligible for target</dt><dd>${quote.eligible}</dd></div>
    <div><dt>Selected for upgrade</dt><dd data-development-result="selected">${count}</dd></div>
    <div><dt>Total cost</dt><dd data-development-result="cost">${coin(quote.cost)}</dd></div>
    <div><dt>Wallet after purchase</dt><dd data-development-result="wallet">${coin(quote.walletAfter)}</dd></div>
    <div><dt>Additional upkeep per day</dt><dd>${coin(quote.upkeep)}</dd></div>
   </dl>
   ${rounding}${limit}${funds}
   <small>Maximum affordable among eligible properties: <b data-development-result="affordable">${quote.affordable}</b>${quote.reserve?` · ${coin(quote.reserve)} reserved for seeds`:""}.
    ${quote.shortfall?`${quote.priorityAffordable} fit the current priority order.`:""} ${budget}</small>
   ${quote.blocker?`<p class="action-blockers">${safe(quote.blocker)}</p>`:""}
   </div>
   ${count?`<details><summary>Preview selected properties</summary><ul>${quote.selected.slice(0,12).map(project=>`<li>${safe(project.name)} ·
    ${kind==="quality"?`Quality ${project.current.quality} → ${project.quality}`:`${project.current.beds} → ${bedrooms(project.beds)}`} · ${coin(project.price)}</li>`).join("")}
    </ul>${count>12?`<small>And ${count-12} more in the selected group.</small>`:""}</details>`:""}
   <div class="operations-actions">${developmentComplete?button("development-plan","","Plan another batch"):
    button("development-confirm","","Confirm "+count+" "+(count===1?"upgrade":"upgrades"),!quote.ok)}
   ${button("alert","laneBuildings","Homes & services",false,"secondary")}</div>
   </section>`;
 }
 function bulkHousingCard(farm,rows,plan=lane.bulkMovePlan(farm,rows)){
  if(!farm.neighborhood.open)return "";
  const count=plan.moves.length,unmatched=plan.unmatched.length,repair=lane.rightSizePlan(farm);
  return card("Auto-assign suitable housing",`<small>${count} household${count===1?"":"s"} ready to move · ${unmatched} unmatched</small>
   <small>Automatic assignments use the household’s required bedroom count.</small>
   <small>Housing assistance paid over the last 7 game days · ${coin(lane.recentAssistance(farm))}</small>
   ${farm.neighborhood.administrator?"<small>The administrator reviews housing daily after essential bills and can approve one-time grants.</small>":""}`,
   (count?button("bulk-housing",plan.signature,"Confirm "+count+" housing move"+(count===1?"":"s")):"")+
   (repair.moves.length?button("right-size-housing",repair.signature,"Reassign oversized housing ("+repair.moves.length+")"):""),"bulk-housing");
 }
 function residentResults(farm,rows){
  const query=residentSearch.trim().toLocaleLowerCase();
  const results=lane.active(farm,rows).filter(entry=>{
   if(!query)return entry.id===target;
   return entry.members.some(member=>ops.displayName(member.row.spec.name,member.id,farm).toLocaleLowerCase().includes(query))||
    entry.household.dependents?.some(id=>ops.displayName("",id,farm).toLocaleLowerCase().includes(query));
  });
  const details=results.slice(0,8).map(entry=>residenceCard(farm,entry,rows)).join("");
  return `${details||(query?"<p>No matching households.</p>":"<p>Search for a resident to see their household and housing details.</p>")}
   ${results.length>8?`<small>${results.length} households match. Enter more of the resident’s name to narrow the results.</small>`:""}`;
 }
 function renderNeighborhood(farm,view="neighborhood"){
  const district=farm.neighborhood,offer=lane.districtQuote(farm);
  const rows=ops.roster(farm);
  if(view==="residents"){
   return `${target==="bunk"?card("Farmhouse bunks",`<small>Bunk capacity: ${rules.housingCapacity(farm)} people · ${rules.housingUsed(farm)} of ${rules.housingCapacity(farm)} bunks occupied</small>`,
    button("go-station","house","Farmhouse upgrades")+button("alert","neighborhood","Willow Lane housing")):""}
    <h3>Who lives where?</h3>${bulkHousingCard(farm,rows)}
    <label>Resident name <input type="search" data-resident-search value="${safe(residentSearch)}"></label>
    <div data-resident-results>${residentResults(farm,rows)}</div>`;
  }
  const active=lane.active(farm,rows),resident=lane.residents(farm,rows);
  const evaluated=active.map(entry=>({entry,issue:lane.retention(farm,entry,rows)}));
  const essential=evaluated.filter(({issue})=>issue.essential.length).sort((a,b)=>a.issue.deadline-b.issue.deadline);
  const requests=evaluated.filter(({issue})=>issue.privacy&&!issue.essential.length);
  const group=(id,label,entries,expanded=false)=>entries.length?`<details data-item="${id}" ${expanded?"open":""}>
   <summary>${label} · ${entries.length}</summary>${entries.map(({entry})=>residenceCard(farm,entry,rows)).join("")}</details>`:"";
  const actions=()=>group("essential-housing","Essential concerns",essential,true)+group("housing-requests","Housing requests",requests,true);
  if(!district.open)return card("Willow Lane","<small>Open a residential district beside Sunset Ridge.</small>",
   priced(farm,"district-open","","Open Willow Lane "+coin(offer.price),offer.price,offer.blockers),"district")+(view==="laneBuildings"?"":actions());
  const types=view==="laneBuildings"?lane.housingTypes(farm):[];
  const homes=view==="laneBuildings"?lane.housingSummary(farm,rows).map(type=>`<div>
   <strong>${safe(type.name)}</strong><br><small>${type.buildings} built · ${type.capacity} total homes<br>
   ${type.occupied} occupied · ${type.vacancies} vacant</small></div>`).join(""):"";
  const selectedHome=view==="laneBuildings"?lane.homeInfo(farm,target):null;
  const upgrade=selectedHome?.tier?lane.homeQuote(farm,target):null;
  const selectedUpgrade=selectedHome?.tier?card(safe(selectedHome.name),
   `<small>${bedrooms(selectedHome.beds)} / unit · Quality ${selectedHome.quality}/3 · Upkeep ${coin(selectedHome.upkeep)} / day</small>`,
   upgrade?priced(farm,"home-build",target,"Upgrade to quality "+upgrade.next.quality+" · "+coin(upgrade.price),upgrade.price,upgrade.blockers):"",target):"";
  const construction=types.map(({spec,homes,nextId})=>{
   const quantity=homeQuantities.get(nextId)??"1";
   const quote=lane.constructionQuote(farm,nextId,Number(quantity));
   if(!quote.unitPrice)return "";
   return card(safe(spec.name),`<small>${spec.type} · ${bedrooms(spec.beds)} / unit · ${spec.units} ${spec.units===1?"unit":"units"} · ${homes.length} built · streets expand as needed</small>
    <small>Quality 1 · Estate upkeep <span data-home-upkeep="${safe(nextId)}">${coin(quote.upkeep*(quote.price?Number(quantity):1))} / day</span></small>`,
    `<div class="home-build-controls"><label>Qty <input type="number" min="1" max="100" step="1" value="${safe(quantity)}" data-home-build-qty="${safe(nextId)}" style="width:4.2rem"></label>
    <button type="button" data-home-build-max="${safe(nextId)}" ${quote.max?"":"disabled"}>Max (${quote.max})</button></div>
    <small data-home-blocker="${safe(nextId)}" role="status">${safe(quote.message)}</small>`+
    button("home-construct",nextId,quote.price?"Build "+quantity+" · "+coin(quote.price):"Build",!quote.ok),nextId);
  }).join("");
  const services=(view==="laneBuildings"?Object.keys(lane.SERVICES):[]).map(id=>{
   const service=lane.serviceInfo(farm,id,rows),quote=lane.serviceQuote(farm,id),expansion=lane.expansionQuote(farm,id);
   return card(laneArt(id==="shops"||id==="park"?"market-awning":id==="school"?"bakery":"dairy")+service.name,`<small>${service.label} · Quality ${service.quality}/3</small>
    <small>${service.skill?(service.onDuty?"Staff on duty":service.personal?"Emergency cover":"Day shift · 09:00–17:00"):""}</small>
    <small>Capacity ${service.capacity} · Residents using service ${service.used} · Spare places ${Math.max(0,service.available-service.used)} · ${coin(service.operating)} / day</small>
    ${service.tier&&service.priority?`<small class="action-blockers">${safe(service.priority)}</small>`:""}
    ${service.tier&&service.skill?`<small>Day shift · ${ops.SKILLS[service.skill]} L1 · From ${coin(service.wage)} / shift</small>`:""}
    ${quote?`<small>Capacity ${service.capacity} → ${quote.next.capacity} · Quality ${service.quality} → ${quote.next.quality}
      · Operations ${coin(service.operating)} → ${coin(quote.next.operating)} / day</small>`:
    expansion?`<small>Expanded capacity ${service.capacity} → ${expansion.capacity} · Upkeep ${coin(service.operating)} → ${coin(expansion.upkeep)} / day</small>`:"<small>Capacity fully expanded</small>"}`,
    (quote?priced(farm,"service-build",id,(service.tier?"Upgrade":"Build")+" "+coin(quote.price),quote.price,quote.blockers):"")+
    (expansion?priced(farm,"service-expand",id,"Expand capacity to "+expansion.capacity+" "+coin(expansion.price),expansion.price):"" )+
    (service.tier&&service.skill?button("alert","gaps|civic:"+id,"Staff this service"):"")+
    (service.broken||!farm.neighborhood.administrator&&ops.condition(farm,"civic:"+id).condition<=60?
     button("alert","service|civic:"+id,"Open equipment service"):"")+
    (!service.funded&&!farm.neighborhood.administrator?priced(farm,"service-fund",id,"Fund today "+coin(service.operating),service.operating):""),id);
  }).join("");
  const essentialCount=evaluated.filter(({issue})=>issue.essential.length).length;
  const bulkPlan=lane.bulkMovePlan(farm,rows);
  const bedroom=[1,2,3,4].map(size=>bulkPlan.needs.filter(entry=>entry.beds===size).length);
  const readyIds=new Set(bulkPlan.moves.map(item=>item.id));
  const fitHouseholds=bulkPlan.needs.filter(entry=>readyIds.has(entry.id)).length;
  const vacancies=bulkPlan.availability.reduce((total,home)=>total+home.vacant,0);
  const bunk=resident.filter(entry=>entry.household.home==="bunk").length;
  const recommended=Object.keys(lane.SERVICES).map(id=>({id,service:lane.serviceInfo(farm,id,rows),quote:lane.serviceQuote(farm,id)}))
   .filter(({service,quote})=>quote&&!quote.blockers.length&&service.used>service.capacity);
  const advice=recommended.slice(0,3).map(({id,service,quote})=>button("alert","neighborhood|"+id,service.name+" "+coin(quote.price))).join("");
  const population=lane.demand(farm,rows);
  const localEmployees=resident.reduce((total,entry)=>total+entry.members.length,0);
  const commutingEmployees=active.filter(entry=>entry.household.home==="commute").reduce((total,entry)=>total+entry.members.length,0);
  const summary=card("Willow Lane",`<small><b>Population</b> · ${population.people} residents · ${population.people-population.children} adults · ${population.children} children</small>
   <small><b>Employees</b> · ${localEmployees} living locally · ${commutingEmployees} commuting</small>
   <small><b>Households</b> · ${active.length-resident.length} commuting · ${bunk} in bunks · ${resident.length-bunk} in private homes</small>
   <small>${essentialCount} with essential gaps · ${active.filter(({household})=>household.notice).length} retention reviews</small>
   <small><b>Homes needed by bedroom count</b> · ${bedroom.map((count,i)=>`${i+1} BR ${count}`).join(" · ")}</small>
   <small>${vacancies} vacant homes · ${fitHouseholds} fit households seeking a move</small>
   <details><summary>How housing works</summary><small>The daily affordability limit is a housing eligibility check. It does not come out of payroll.
   Housing upgrades improve quality. The farm pays upkeep, and the household housing cost stays fixed.
   Commuting households live off-estate and need no Willow Lane home or services.</small></details>`,
   button("visit-lane","","Walk to Willow Lane")+(view==="laneBuildings"?"":button("alert","laneBuildings","Build homes"))+
   button("alert","laneDevelopment","Bulk housing upgrades")+advice+
   (district.unfunded.housing&&!district.administrator?priced(farm,"service-fund","housing","Fund housing upkeep "+coin(lane.housingUpkeep(farm)),lane.housingUpkeep(farm)):""))+
   "";
  const plan=lane.fundingPlan(farm),admin=district.administrator;
  const adminCard=card(admin?.name?personHeading(admin.name,admin.identity,"Willow Lane Administrator","Willow Lane"):"Willow Lane Administrator",`<small>Tomorrow’s recurring Willow Lane cost ${coin(plan.total)}</small>
   <small>${plan.items.every(item=>item.funded)?"Current cash covers the plan":"May be unfunded: "+safe(plan.items.filter(item=>!item.funded).map(item=>(lane.SERVICES[item.id]?.name||item.id)+(item.payroll?" payroll":"")).join(", "))}</small>
   ${Object.keys(district.unfunded).length?`<small class="action-blockers">Unfunded today: ${safe(Object.keys(district.unfunded).map(id=>lane.SERVICES[id]?.name||id).join(", "))}</small>`:""}
   ${admin?`<small>Handles daily bills, service, housing assignments and one-time grants. You approve capital upgrades.</small>`:
   `<small>Automatically funds essential services first and uses available farm cash. Wage ${coin(lane.ADMIN.wage)} per day.</small>`}`,
   admin?"":priced(farm,"lane-admin","","Hire administrator "+coin(lane.ADMIN.price),lane.ADMIN.price),"administrator");
  const prosperity=rules.neighborhood.withSnapshot(farm,()=>{
   const local=rules.neighborhood.residents(farm).filter(group=>group.household.home!=="bunk");
   if(!local.length)return "";
   const homes=local.map(group=>rules.prosperity.household(farm,group));
   return `<details><summary>Household prosperity</summary>
    <div class="operations-summary"><div>Affordable homes ${homes.filter(home=>home.affordable).length}/${homes.length}</div>
    <div>Daily household income ${coin(homes.reduce((n,home)=>n+home.income,0))}</div>
    <div>Household savings ${coin(homes.reduce((n,home)=>n+home.savings,0))}</div>
    <div>Food access ${homes.filter(home=>home.food).length}/${homes.length}</div>
    <div>Public transport access ${homes.filter(home=>home.transport).length}/${homes.length}</div>
    <div>Average available services ${(homes.reduce((n,home)=>n+home.services,0)/homes.length).toFixed(1)}/5</div></div></details>`;
  });
  return summary+prosperity+(onVisitTransit?button("visit-transit","","Bus puzzle"):"")+(onTransitOffice?button("transit-office","","Transit office"):"")+bulkHousingCard(farm,rows,bulkPlan)+(view==="laneBuildings"?`<h3>Built homes</h3>${homes?`<div class="operations-summary">${homes}</div>`:"<p>No private homes built yet.</p>"}${selectedUpgrade}<h3>Build housing</h3><p>Build homes on available residential lots. New homes start at quality 1. Select a home on the Willow Lane map for individual upgrades.</p>${construction}<h3>Neighborhood services</h3>${adminCard}${services}`:
   "<h3>Households needing attention</h3>"+(actions()||"<p>No households need an assignment or essential support.</p>"));

 }
 function managerCard(farm,id){
  const quote=ops.managerQuote(farm,id);
  if(!quote)return "";
  const former=farm.operations.workforce.managerHistory.filter(entry=>entry.site===id);
  const history=former.length?`<details><summary>Management history</summary>${former.map(entry=>
   `<small>${safe(entry.name)} · Day ${rules.dayNumber(entry.hiredAt)}–${rules.dayNumber(entry.endedAt)} ·
    ${entry.shifts} supervised shifts · ${coin(entry.wage)} / day</small>`).join("")}</details>`:"";
  const manager=ops.managerProfile(farm,id);
  if(manager){
   const employee=manager.worker?ops.roster(farm).find(row=>row.key===manager.worker):null;
   const available=manager.paidUntil>farm.dayClock&&ops.clock(farm).index===0&&(!manager.worker||employee?.status==="working");
   const training=ops.managerCourse(farm,id);
   return `<details><summary>${personHeading(manager.name,employee?ops.person(farm,employee.key).identity:manager.identity,
     "Manager",manager.trainingUntil>farm.dayClock?"Training":available?"On duty":"Off duty")}</summary>
    <small>${manager.workplace} · ${manager.shift.label} · ${coin(manager.wage)} / day${manager.worker?" supplement":""}</small>
    <small>${manager.experience} experience shifts · Appointed Day ${rules.dayNumber(manager.hiredAt)} · ${manager.shifts} supervised shifts</small>
    <small>${Object.entries(manager.levels).map(([skill,level])=>(ops.SKILLS[skill]||bakery.qualificationName(skill))+" L"+level).join(" · ")}
    ${manager.qualifications.length?" · "+manager.qualifications.map(bakery.qualificationName).join(", "):""}</small>
    ${training?change("Observation time before routine manager report",seconds(training.delay),seconds(training.nextDelay))+
     (manager.trainingUntil>farm.dayClock?trainingBadge({name:"Supervision course",level:training.level,next:training.level+1,remaining:manager.trainingUntil-farm.dayClock}):"")+
     priced(farm,"manager-train",id,"Start "+trainingLevel("Supervision course",training.level,Math.min(training.level+1,3))+" "+coin(training.price),training.price,training.blockers):""}
    ${button("manager-release",id,"Release management duties")}${history}</details>`;
  }
  const staff=quote.candidates.map(row=>{
   const record=ops.person(farm,row.key),wage=Math.ceil((record.baseWage||row.spec.dailyWage)*.25);
   return `<div class="workforce-slot">${personHeading(row.spec.name,record.identity,"Internal candidate",row.workplace)}
    <small>Supervision L${record.levels.supervision} · ${ops.payInfo(farm,row.key,row.spec.dailyWage).shifts} paid shifts · ${coin(wage)} daily supplement</small>
    <small>Retains current role and qualifications. No recruitment fee.</small>
    ${priced(farm,"manager-appoint",id+"|"+row.key,"Promote "+safe(row.spec.name)+" "+coin(wage),wage,
     ops.reservedDuty(farm,row.key,rules.dayEnd(farm.dayClock))?["Scheduled leave or cover overlaps this shift"]:[])}</div>`;
  }).join("");
  const external=quote.external.map(candidate=>`<div class="workforce-slot">${personHeading(candidate.name,candidate.identity,"Applicant","")}
   <small>${ops.SHIFTS[0].label} · ${candidate.experience} prior shifts · ${coin(candidate.wage)} per day · ${coin(candidate.fee)} recruitment</small>
   <small>${Object.entries(candidate.levels).map(([skill,level])=>ops.SKILLS[skill]+" L"+level).join(" · ")}</small>
   <small>${safe(candidate.strength)}${candidate.missing.length?" · Missing "+candidate.missing.join(", "):""}</small>
   <small>${safe(candidate.profile.personality)} · ${safe(candidate.profile.ambition)} · Prefers ${safe(candidate.profile.hours.toLowerCase())}</small>
   ${priced(farm,"manager-appoint",id+"|"+candidate.key,"Hire "+safe(candidate.name)+" "+coin(candidate.wage+candidate.fee),candidate.wage+candidate.fee)}</div>`).join("");
  return `<details><summary>Management candidates</summary>${staff||"<small>No internal candidate has supervision training.</small>"}
   <details><summary>Interview external managers</summary>${external||"<small>No unused identities are available for this interview.</small>"}</details>${history}</details>`;
 }

 function managerReport(farm,entry){
  const req=entry.requirement,action=ops.reportAction(farm,entry),labels={shortage:"Ingredient shortage",equipment:"Equipment failure",staff:"Staffing gap",qualification:"Missing qualification",workload:"Workload",blocked:"Production blocked",conflict:"Shared stock conflict",inactivity:"Eligible work waiting",orders:"Unserved orders",storage:"Storage bottleneck",commute:"Delayed commute"};
  const time=Math.floor(entry.elapsed/1000);
  const manager=ops.managerProfile(farm,entry.workplace),reportName=entry.manager.split(" · ")[0];
  const title=(ops.BUSINESS[entry.workplace]||entry.workplace)+" · "+(labels[entry.kind]||"Operational alert");
  return card(reportName==="Farm monitoring"?safe(title):personHeading(reportName,manager?.identity||reportName,"Manager",title),
   `<small>${safe(entry.message)}</small>
   <details><summary>Report details</summary><small>Open while this condition persists · ${safe(entry.manager)} · ${time}s observed</small>
   ${entry.conflict?`<small>${safe(entry.conflict)}</small>`:""}
   ${entry.people?.length?`<small>${entry.people.map(name=>safe(ops.displayName(name))).join(" · ")}</small>`:""}
   ${req?.type==="resource"?`<small>${resource(req.id)} ${safe(production.product(req.id).name)} · ${entry.available} on hand / ${entry.required} needed</small>`:""}</details>`,
   (action.pen?button("alert","report-feed|"+entry.id,action.label):
    action.type==="resource"?button("manager-requirement",entry.id,action.label)+button("alert","report-stock|"+entry.id,"Check stock by location"):
    action.type==="office"?button("alert",action.tab+"|"+action.id,action.label):
    action.type==="staffing"?button("staffing-report",entry.id,action.label):
    action.type==="resume"?button("suspend",entry.workplace,action.label):
    button(action.stock?"go-stock":"go-station",entry.workplace,action.label))+
   (entry.workplace==="juicery"&&req?.type==="resource"?button("go-stock","juicery","Open intake and routing"):"")+
   (entry.dismissed?"":button("manager-dismiss",entry.id,"Mark read")),entry.id,"person-card");
 }
 function renderFeedReport(farm){
  const entry=ops.managerReports(farm,"",true).find(report=>report.id===target);
  if(!entry)return "<p>This report has cleared.</p>";
  const pen=ops.reportAction(farm,entry).pen;
  if(!pen)return managerReport(farm,entry);
  const {spec,feedCount}=bakery.livestockInfo(farm,pen);
  return card(spec.label+" feed",`<small>Need ${feedCount} of one suitable crop. Market and Reserve both count.</small>`+
   spec.feed.map(crop=>{
    const market=farm.market.stock[crop]||0,reserve=farm.production.reserve[crop]||0;
    return `<small>${resource(crop)} ${rules.CROPS[crop].name} · Market ${market} · Reserve ${reserve} · ${Math.max(0,feedCount-market-reserve)} more needed</small>`+
     (market+reserve<feedCount?button("report-feed-crop",entry.id+"|"+crop,"Find "+rules.CROPS[crop].name):"");
   }).join(""),button("go-station",pen,"Open feeding station"),entry.id);
 }
 function renderReportStock(farm){
  const entry=ops.managerReports(farm,"",true).find(item=>item.id===target),req=entry?.requirement;
  if(!entry||req?.type!=="resource")return "<p>No active stock shortage.</p>";
  const plant=rules.CROPS[req.id],locations=[["market","Market"],["reserve","Reserve"],["logistics-warehouse","Warehouse"],
   ["pantry","Pantry"],["juice-intake","Juicery intake"],["pen:dairy","Dairy"],["pen:coop","Coop"]];
  const options=locations.filter(([id])=>id!==req.from&&production.transferQuote(farm,req.id,id,req.from).max>0)
   .map(([id,name])=>button("logistics-transfer",req.id+"|"+id+"|"+req.from,"Move from "+name));
  const fields=plant?rules.FIELDS.flatMap((field,i)=>{
   const plots=farm.plots.slice(field.start,field.start+rules.STARTER_TOTAL);
   const ready=plots.filter(plot=>plot.crop===req.id&&plot.phase==="ready").reduce((n,plot)=>n+plot.remaining,0);
   const crate=farm.crates[i].cargo[req.id]||0;
   return ready||crate?[button("go-station","field:"+i,"Visit "+safe(field.shortName)+" · "+ready+" ready · "+crate+" crated")]:[];
  }):[];
  return card(safe(production.product(req.id).name)+" · "+entry.available+" of "+entry.required,
   `<small>${safe(entry.message)} · Production resumes after the required stock arrives.</small>
    ${locations.flatMap(([id,name])=>{const qty=production.stock(farm,id)?.[req.id];return qty?[`<small>${name} · ${qty}</small>`]:[];}).join("")}`,
   [...options,...fields,button("go-stock",entry.workplace,"Open affected work area")].join(""));
 }
 function collectionHistory(farm){
  const state=farm.logistics,day=rules.dayNumber(farm.dayClock);
  const total=cargo=>Object.values(cargo||{}).reduce((a,b)=>a+b,0);
  const breakdown=cargo=>Object.entries(cargo).map(([id,n])=>safe(rules.CROPS[id]?.name||id)+" "+n).join(" · ");
  const days=Object.entries(state.collectionDays||{}).filter(([date])=>Number(date)>=day-29).sort((a,b)=>Number(b[0])-Number(a[0]));
  const trips=(state.collections||[]).filter(entry=>rules.dayNumber(entry.at)>=day-29);
  return card("Tractor collection history",`<small>Today · ${Object.values(state.collectionDays?.[day]||{}).reduce((n,cargo)=>n+total(cargo),0)} items collected</small>
   <small>Daily totals for the last 30 farm days; up to 400 recent field pickups. Records begin with this update.</small>
   ${days.length?days.map(([date,fields])=>`<details ${Number(date)===day?"open":""}><summary>Day ${date} · ${Object.values(fields).reduce((n,cargo)=>n+total(cargo),0)} items</summary>
    ${Object.entries(fields).map(([field,cargo])=>`<div class="workforce-slot"><strong>${safe(rules.FIELDS[field].name)} · ${total(cargo)}</strong><small>${breakdown(cargo)}</small></div>`).join("")}
    <details><summary>Individual pickups</summary>${trips.filter(entry=>rules.dayNumber(entry.at)===Number(date)).map(entry=>`<div class="workforce-slot"><strong>${ops.clock(farm,entry.at).text} · ${safe(rules.FIELDS[entry.field].name)} · ${total(entry.cargo)} items</strong>
     <small>${breakdown(entry.cargo)}</small><small>${safe(entry.receiving)} · ${entry.delegated?"Automatic collection":safe(ops.DRIVERS[entry.tier]?.name||"Contractor")} · Trip capacity ${entry.capacity} (actual pickup shown above)</small></div>`).join("")||"<small>Detailed pickups no longer retained for this day.</small>"}</details></details>`).join(""):"<small>No collections recorded yet.</small>"}`,"","collection-history");
 }
 function renderLogistics(farm){
  const state=farm.logistics,current=logistics.tier(farm),offer=logistics.quote(farm),hours=current?ops.hoursQuote(farm,"logistics"):null;
  const dispatchHours=current?`<small>${safe(hoursSummary(farm,"logistics"))}</small>`+(hours?priced(farm,"hours","logistics",`Open ${safe(hours.label)} ${coin(hours.price)}`,hours.price,hours.blockers):"<small>Dispatch office is open for every available shift.</small>"):"";
  const stock=Object.entries(state.warehouse).filter(([,count])=>count);
  const transfers=stock.map(([id,count])=>{
   const qty=production.transferQuote(farm,id,"logistics-warehouse","market").max;
   return `<small>${resource(id)} ${safe(production.product(id).name)} · ${count} stored</small>`+
    button("logistics-transfer",id+"|logistics-warehouse|market","Move up to "+qty+" to Market",!qty)+
    (!qty?"<small>Market has no available space.</small>":"");
  }).join("");
  const pending=logistics.reports(farm).map(entry=>`<small role="status">${safe(entry.detail)}</small>`).join("");
  const incoming=["market","pantry","reserve"].flatMap(from=>Object.entries(production.stock(farm,from)||{}).map(([id])=>{
   const qty=production.transferQuote(farm,id,from,"logistics-warehouse").max;
   return qty?button("logistics-transfer",id+"|"+from+"|logistics-warehouse","Store up to "+qty+" "+safe(production.product(id).name)+
    " from "+({market:"Market",pantry:"Pantry",reserve:"Reserve"})[from]):"";
  })).filter(Boolean).join("");
  const routes=button("go-stock","market","Market inventory")+button("go-stock","juicery","Juicery inventory")+
   button("tab","regional","Regional supply")+
   (target&&target!=="logistics"&&Object.hasOwn(ops.BUSINESS,target)?button("go-stock",target,"Open "+safe(ops.BUSINESS[target])+" storage"):"");
  const office=card(current?.name||"Dispatch & storage",
   "<small>Paid dispatch staff replenish inputs and clear output. Field crates still need a physical haul.</small>"+
   (current?`<small>${current.capacity-logistics.room(farm)} / ${current.capacity} stored · Up to ${current.work} units per trained round before bonuses</small>`:""),
   (offer?priced(farm,"logistics-upgrade","","Build "+offer.next.name+" · "+coin(offer.next.price),offer.next.price,offer.blockers)+
    `<small>Storage ${current?.capacity||0} → ${offer.next.capacity} · Units per employee ${current?.work||0} → ${offer.next.work} · Paid dispatch positions ${current?.staff||0} → ${offer.next.staff}</small>`+
     (offer.next.staff===1?"<small>Also unlocks an ingredient distributor and a warehouse keeper.</small>":""):"")+
   (current?dispatchHours+button("department-staff","logistics","Hire and manage dispatch staff"):"")+routes);
  const reserveNext=production.reserveQuote(farm),reserveCap=production.reserveCapacity(farm);
  const reserveCard=card("Managed reserve",`<small>${reserveCap} units per product · ${Object.values(farm.production.reserve).reduce((a,b)=>a+b,0)} total stored</small>
   <small>On-duty market staff replenish shelves. Dispatch staff supply production and fulfill stock requests.</small>
   <details><summary>Reserve inventory</summary>${Object.entries(farm.production.reserve).map(([id,n])=>`<small>${resource(id)} ${safe(production.product(id)?.name||id)} · ${n} / ${reserveCap}</small>`).join("")||"<small>Empty</small>"}</details>`,
   reserveNext?change("Capacity per product",reserveCap,reserveNext.capacity)+priced(farm,"reserve-upgrade","","Build "+reserveNext.name+" · "+coin(reserveNext.price),reserveNext.price,reserveNext.blockers):"<small>Maximum capacity</small>");
  if(!current)return office+reserveCard+collectionHistory(farm);
  const delegated=state.delegation;
  const roles=card("Field logistics",
   `<small>Fertilizer · ${delegated.fields} field applications · ${coin(delegated.spentFertilizer)} spent</small>
    <small>Freight · ${delegated.delivered} units delivered · ${coin(delegated.spentFreight)} in bookings</small>
    ${Object.values(delegated.issues).map(issue=>`<small>${safe(issue)}</small>`).join("")}`,
   button("logistics-delegate","fertilizer",delegated.fertilizer?"Pause automatic fertilizer":"Enable automatic fertilizer")+
   button("logistics-delegate","harvest",delegated.harvest?"Pause contractor bookings":"Enable contractor bookings")+
   button("department-staff","logistics","Recruit coordinators"),"field-logistics");
  const autoBody=logistics.autoTractor(farm),autoNext=logistics.autoTractorQuote(farm);
  const autoCard=card("Automatic tractor cargo",`<small>${safe(autoBody.name)} · ${autoBody.capacity} items per trip</small>`+(autoNext?change("Capacity per trip",autoBody.capacity,autoNext.capacity):"<small>Fully upgraded</small>"),autoNext?priced(farm,"auto-tractor-upgrade","",safe(autoNext.name)+" "+coin(autoNext.price),autoNext.price,autoNext.blockers):"");
  const speed=logistics.autoTractorSpeed(farm),nextSpeed=logistics.autoTractorSpeedQuote(farm);
  const speedLabel=level=>level.time===100?"Standard trip time":(100-level.time)+"% shorter trips";
  const speedCard=card("Automatic tractor speed",`<small>${speedLabel(speed)} compared with standard service</small>`+
   (nextSpeed?change("Travel and return time",speed.time+"% of standard",nextSpeed.time+"% of standard"):"<small>Fully upgraded</small>"),
   nextSpeed?priced(farm,"auto-tractor-speed","",safe(nextSpeed.name)+" "+coin(nextSpeed.price),nextSpeed.price,nextSpeed.blockers):"");
  return office+reserveCard+roles+autoCard+speedCard+collectionHistory(farm)+card("Routing policies",'<small>Accepted contract stock is protected. On-duty dispatch staff replenish eligible ingredients up to pantry capacity as stock allows. Retail staff replenish shelves while protecting accepted contracts.</small>'+
   button("logistics-policy","auto",state.auto?"Pause transfers":"Resume transfers")+
   button("logistics-policy","rare",state.rare?"Protect graded stock":"Allow graded stock for routine work")+
   button("logistics-policy","reserves",state.reserves?"Pause reserve supply to production":"Resume reserve supply to production"))+
   card("Warehouse · "+(current.capacity-logistics.room(farm))+" / "+current.capacity,
    pending+(transfers||"<small>Warehouse empty.</small>")+(incoming?`<details><summary>Store stock in warehouse</summary>${incoming}</details>`:""),"")+
   card("Recent dispatch activity",state.history.slice(0,8).map(entry=>`<small>Day ${rules.dayNumber(entry.at)} · ${safe(entry.message)}</small>`).join("")||"<small>No stock movements yet.</small>","");
 }
 function trainingBadge(training){
  return `<small class="training-progress"><b>Training in progress</b> ·
   ${safe(training.name)} L${training.level} → L${training.next} · ${Math.ceil(training.remaining/1000)}s active farm time · Unavailable for work</small>`;
 }
 function trainingProgress(farm,key,shift){return ops.activeTraining(farm,key,shift).map(trainingBadge).join("");}
 const trainingLevel=(name,level,next)=>safe(name)+" L"+level+" → L"+next;
 function trainingEffects(current,next){
  return change("Work action time",Math.round(current.speed*100)+"%",Math.round(next.speed*100)+"%")+
   change("Routine error points per task",current.risk,next.risk)+
   change("Food-handling risk points per task",current.foodRisk,next.foodRisk);
 }
 function trainingControls(farm,key,index,expanded=false){
  const id=key.slice(7),suffix=index===undefined?"":"|"+index;
  const products=key.startsWith("bakery:")?(id==="baker"?Object.keys(bakery.RECIPES):Object.keys(bakery.PROCESSING)):[];
  const productRows=products.flatMap(product=>{
   const quote=bakery.skillQuote(farm,id,product,index);
   if(!quote)return [];
   const name=bakery.qualificationName(product),next=Math.min(3,quote.level+1);
   return `<div class="workforce-slot"><small>${safe(name)} qualification · Level ${quote.level}/3</small>
    ${!quote.level?`<small>Unlocks independent ${safe(name)} production.</small>`:""}
    ${expanded?qualificationGuideMarkup(farm,"product",product):""}
    ${change("Batch time multiplier",Math.round(quote.speed*100)+"%",Math.round(quote.nextSpeed*100)+"%")}
    ${quote.level===1?`<small>${id==="baker"?"Premium needs 25% high-grade ingredients at mastery level 2 in a healthy bakery.":"A level 2 operator can produce Premium output from standard ingredients at 65% equipment condition or better."}</small>`:""}
    <small>${trainingDuration(farm,quote)}</small>
    ${id==="baker"&&!farm.bakery.licenses[product]?button("training-license",key+"|"+product,"Open recipe license"):""}
    ${priced(farm,"skill",id+"|"+product+suffix,"Train "+trainingLevel(name,quote.level,next)+" "+coin(quote.price),quote.price,quote.blockers)}</div>`;
  }).join("");
  const requiredTopics=ops.roleRequirement(farm,key)?.topics||[];
  const topicRows=ops.topics(farm,key).map(topic=>{
   const quote=ops.topicQuote(farm,key,topic,index);
   if(!quote)return null;
   const name=ops.SKILLS[topic],next=quote.level>=quote.limit?quote.level:quote.level+1,required=requiredTopics.includes(topic);
   return {required,level:quote.level,html:`<div class="workforce-slot ${required&&!quote.level?"academy-prerequisite":""}"><small>${required?"<b>Required for current role</b> · ":""}${safe(name)} · Level ${quote.level}/${Math.max(quote.level,quote.limit)}</small>
    ${trainingEffects(quote.current,quote.next)}
    ${quote.qualification?"<small>Level 1 qualifies this employee to operate the service.</small>":""}
    ${quote.supervision?"<small>Qualifies for supervisor appointment.</small>":""}
    ${quote.foundation?`<small>${safe(quote.foundation)}</small>`:""}
    ${expanded?qualificationGuideMarkup(farm,"topic",topic):""}
    ${expanded&&index===undefined&&quote.cross.length?`<small><b>Newly eligible after this course:</b> ${safe(quote.cross.map(role=>role.role+" · "+role.workplace).join(", "))}</small>`:""}
    <small>${trainingDuration(farm,quote)}</small>
    ${priced(farm,"role-train",key+"|"+topic+suffix,"Train "+trainingLevel(name,quote.level,next)+" "+coin(quote.price),quote.price,quote.blockers)}</div>`};
  }).filter(Boolean).sort((a,b)=>Number(b.required&&!b.level)-Number(a.required&&!a.level)||Number(b.required)-Number(a.required)).map(entry=>entry.html).join("");
  return (productRows?`<details ${expanded?"open":""}><summary>Product qualifications</summary>${productRows}</details>`:"")+
   (topicRows?`<details ${expanded?"open":""}><summary>Role skills &amp; cross-department training</summary>${topicRows}</details>`:"");
 }
 function scheduleControls(farm,key){
  const current=ops.schedule(farm,key);
  const options=Object.entries(ops.SCHEDULES).filter(([id])=>id!=="pool"||key.startsWith("reserve:"));
  return `<details><summary>Schedule · ${ops.SCHEDULES[current].name}</summary>
   <small>Regular rest days are paid. Relief can cover qualified gaps on any shift.</small>
   <div class="operations-actions">${options.map(([id,preset])=>button("schedule",key+"|"+id,preset.name,id===current)).join("")}</div>
   ${["three","four","five"].includes(current)?button("schedule-stagger",key,"Shift rest days by one day"):""}</details>`;
 }
 function reliefQualifications(farm,key){
  const record=ops.person(farm,key);
  const skills=Object.entries(record.levels||{}).filter(([id])=>Object.hasOwn(ops.SKILLS,id))
   .map(([id,level])=>ops.SKILLS[id]+" L"+level);
  const certificates=ops.certifiedTopics(record).filter(id=>!((record.levels||{})[id]>0)).map(id=>ops.SKILLS[id]+" · certified");
  return [...certificates,...skills,...ops.qualifiedProducts(farm,key).map(bakery.qualificationName)].join(" · ")||"No cross-qualifications yet";
 }
 function reliefBookingLinks(farm,key,action="shift-jump"){
  const current=ops.clock(farm).index,today=rules.dayNumber(farm.dayClock),rows=ops.roster(farm);
  const bookings=ops.reliefBookings(farm,key).filter(({date,index})=>date>today||index>=current);
  return bookings.length?`<small>Bookings</small><div class="relief-bookings">${bookings.map(({key,date,index})=>{
   const role=rows.find(row=>row.key===key);
   return button(action,key+"|"+date+"|"+index,`Day ${date} · ${ops.SHIFTS[index].name} · ${safe(role?.workplace||key)}`,false,"secondary");
  }).join("")}</div>`:"<small>No upcoming bookings</small>";
 }
 function renderReliefPool(farm){
  const pool=ops.roster(farm).filter(row=>row.key.startsWith("reserve:")&&row.worker.hired),slots=ops.reliefCapacity(farm),next=ops.reliefOfficeQuote(farm);
  const search=reliefSearch.trim().toLocaleLowerCase();
  const matches=pool.filter(row=>ops.displayName(row.spec.name,ops.person(farm,row.key).identity,farm).toLocaleLowerCase().includes(search));
  return `<div class="relief-head" data-item="relief-head"><div><h3>Permanent relief</h3><small>${pool.length} / ${slots} salaried employees</small></div>
   <label>Find employee <input data-relief-search data-input="relief-search" type="search" value="${safe(reliefSearch)}"></label>
   ${pool.length<slots&&farm.farmhouse>=4?button("alert","recruitment|reserve","Hire relief employee"):""}
   ${next?priced(farm,"expand-relief","","Add "+(next.slots-slots)+" positions · "+coin(next.price),next.price,next.blockers):""}</div>
    <small>${next?"Next capacity: "+next.slots.toLocaleString()+" · Expand again whenever funds allow.":""}</small>
   <small>Unassigned means no current booking. Eligibility depends on the selected date, shift and role.</small>
   <ul class="relief-directory" aria-label="Permanent relief employees">${matches.map(row=>{
    const key=row.key,record=ops.person(farm,key),assigned=ops.reliefAssignment(farm,key);
    const workplace=assigned&&ops.roster(farm).find(other=>other.key===assigned)?.workplace;
    const status=workplace?"Covering "+workplace:({working:"On shift · Unassigned",offshift:"Off shift",leave:"Approved leave",rest:"Scheduled day off",
     unpaid:"Salary unpaid",training:"In training",commute:"Delayed commute",covering:"Covering approved leave"})[row.status]||"Unassigned";
    
    return `<li data-item="${safe(key)}"><div>${personHeading(row.spec.name,record.identity,"Flexible relief","")}
     <small>${safe(status)} · ${ops.SCHEDULES[ops.schedule(farm,key)].name}</small>
     <small>${safe(reliefQualifications(farm,key))}</small>${reliefBookingLinks(farm,key)}</div>
     <div class="relief-actions">${button("relief-find",key,"Find shifts")}
      ${button("alert","training|"+key,"Training",false,"secondary")}
      ${button("alert","workforce|"+key,"Employee",false,"secondary")}
      ${lazyDetails("relief-schedule:"+key,"Schedule",()=>scheduleControls(farm,key),target===key)}</div></li>`;
   }).join("")}</ul>${matches.length?"":"<p>"+(search?"No names match this search.":"No relief employees hired yet.")+"</p>"}`;
 }
 function renderCoverage(farm){
  const today=rules.dayNumber(farm.dayClock),week=ops.coverageWeek(farm);
  const workplaces=[...new Set(week.map(({row})=>row.workplace))].sort();
  const place=coveragePlace||week.find(({row})=>row.key===target||ops.staffingSite(row.key)===target)?.row.workplace||"";
  const groups=new Map();
  for(const {row,shifts} of week){
   if(place&&row.workplace!==place)continue;
   for(const line of shifts){
    if(coverageShift!==""&&Number(coverageShift)!==line.index||coverageMissing&&!line.slots.some(slot=>slot.state==="uncovered"))continue;
    if(!groups.has(row.workplace))groups.set(row.workplace,[]);
    groups.get(row.workplace).push({row,...line});
   }
  }
  const missing=week.reduce((total,{shifts})=>total+shifts.reduce((sum,line)=>sum+line.slots.filter(slot=>slot.state==="uncovered").length,0),0);
  const dayGaps=[];
  if(coverageMissing)for(const lines of groups.values())for(const {row,index,slots} of lines){
   const slot=slots[coverageDayOffset];
   if(slot?.state==="uncovered"){
    const entry=ops.staffingSlot(farm,row.key,slot.date,index,row);
    if(entry)dayGaps.push(entry);
   }
  }
  const marks={regular:"●",relief:"✓",staffed:"✓",uncovered:"!",past:"–"};
  const names={regular:"Regular assignment",relief:"Permanent relief",staffed:"Covered",uncovered:"Uncovered",past:"Shift ended"};
  return `<div class="coverage-tools" data-item="coverage-tools">
   <label>Workplace <select data-coverage-place data-input="workplace"><option value="">All workplaces</option>${workplaces.map(name=>
      `<option ${name===place?"selected":""}>${safe(name)}</option>`).join("")}</select></label>
    <label>Shift <select data-coverage-shift data-input="shift"><option value="">All shifts</option>${ops.SHIFTS.map((shift,index)=>
      `<option value="${index}" ${coverageShift===String(index)?"selected":""}>${shift.name}</option>`).join("")}</select></label>
    <label><input type="checkbox" data-coverage-missing data-input="missing" ${coverageMissing?"checked":""}> Uncovered only · resolve in list</label>
    ${button("alert","reliefPool","Relief pool",false,"secondary")}
   </div>
   ${preferredRelief?`<small>Reviewing shifts for ${safe(ops.employeeName(farm,preferredRelief))}. Choose a gap to check eligibility.</small>${button("relief-reset","","Clear worker focus",false,"secondary")}`:""}
   ${selectedShift?renderShiftPanel(farm,selectedShift,true):""}
   ${coverageMissing?`<section data-item="coverage-gap-list">
    <label>Resolve gaps for <select data-coverage-day data-input="coverage-day">${Array.from({length:7},(_,i)=>`<option value="${i}" ${i===coverageDayOffset?"selected":""}>Day ${today+i}${i===0?" (today)":""}</option>`).join("")}</select></label>
    <h3>${dayGaps.length} uncovered shifts · Day ${today+coverageDayOffset}</h3>
    ${staffingGroups(dayGaps,quickGap)||"<p>No uncovered shifts match these filters for this day.</p>"}
   </section>`:""}
   <p class="coverage-key" aria-label="Schedule legend">● Regular · ✓ Covered · ! Uncovered · L Leave <b>${missing} uncovered across the estate</b></p>
   <table class="staffing-calendar" data-item="schedule"><caption>Seven-day estate staffing schedule</caption>
    <colgroup><col class="calendar-role"><col span="7"></colgroup>
    <thead><tr><th scope="col">Role / shift</th>${Array.from({length:7},(_,i)=>`<th scope="col">Day <b>${today+i}</b></th>`).join("")}</tr></thead>
    ${[...groups].map(([workplace,lines])=>`<tbody data-item="${safe(workplace)}"><tr class="calendar-workplace"><th scope="rowgroup" colspan="8">${safe(workplace)}</th></tr>
      ${lines.sort((a,b)=>a.index-b.index).map(({row,shift,slots,index})=>`<tr data-item="${safe(row.key)}|${index}">
       <th scope="row">${safe(row.role)}<small>${shift.name}</small></th>
       ${slots.map(slot=>{
        const value=row.key+"|"+slot.date+"|"+slot.index,leave=slot.reason==="Approved leave";
        const label=`Day ${slot.date}, ${shift.name}, ${workplace}, ${row.role}. ${names[slot.state]}. ${[slot.name,slot.reason].filter(Boolean).join(" · ")}`;
        return `<td>${slot.state==="past"?'<span aria-label="Shift ended">–</span>':`<button type="button" data-op="shift-open" data-value="${safe(value)}"
         data-state="${slot.state}" ${leave?"data-leave":""} aria-pressed="${selectedShift===value}" aria-label="${safe(label)}" title="${safe(label)}">
         ${leave?"L":marks[slot.state]}${leave&&slot.state!=="uncovered"?"✓":""}</button>`}</td>`;
       }).join("")}</tr>`).join("")}</tbody>`).join("")}
   </table>${groups.size?"":"<p>No shifts match these filters.</p>"}`;
 }
 function residentProjects(farm,historyVisible=true,blockedOnly=false){
  const history=farm.operations.workforce.life.history;
  const names=new Map(ops.roster(farm).map(row=>[ops.person(farm,row.key).identity,row.spec.name]));
  const cards=ops.estateRequests(farm).filter(entry=>blockedOnly?!ops.estateApprovalReady(farm,entry):historyVisible||ops.estateApprovalReady(farm,entry)).map(entry=>card(personHeading(entry.row.spec.name,entry.identity,entry.row.role,entry.row.workplace)+
   `<small>${safe(entry.name)}</small>`,`<p>${safe(entry.detail)}</p><small>${safe(entry.profile.ambition)} · Open until Day ${entry.ends}</small>`,
   priced(farm,"estate-request",entry.code+"|approve",entry.kind==="retirement"?"Agree to retirement":"Approve "+(entry.fee?coin(entry.fee):""),entry.fee)+
   button("estate-request",entry.code+"|defer","Defer")+button("estate-request",entry.code+"|decline","Decline"),entry.code,"person-card")).join("");
  return cards+(historyVisible&&history.length?lazyDetails("resident-decisions","Resident decision history",()=>history.slice(0,16).map(entry=>
   `<small>Day ${entry.day} · ${safe(names.get(entry.identity)||"Former employee")} · ${safe(entry.kind)} · ${safe(entry.decision)}</small>`).join("")):"");
 }
 function housingRequests(farm,actionableOnly=false,blockedOnly=false){
  const title={local:"Move closer to work",privacy:"Private home request",move:"Move to a different home",share:"Shared home request",split:"Separate homes request"};
  return lane.communityRequests(farm).filter(request=>(!actionableOnly&&!blockedOnly)||Boolean(!request.serviceBlocks.length&&!request.capacity.length&&(request.kind==="split"?request.divided?.options.length:request.options.length))!==blockedOnly).map(request=>{
   const {entry,second,shared,divided,options}=request,h=shared?.household||entry.household;
   const name=member=>safe(member.row.spec.name);
   const current=member=>member.household.home==="commute"?"Commutes":member.household.home==="bunk"?"Farmhouse bunk":lane.homeInfo(farm,member.household.home)?.name;
   const action=(home,b="")=>request.serviceBlocks.length?"":button("community",request.code+"|approve|"+home.id+"|"+b,
    "Offer "+safe(home.name)+(b?" and second home":""));
   const choices=divided?divided.options.slice(0,8).map(({first,second})=>`<small>${safe(first.name)} and ${safe(second.name)} · Separate units · Housing cost ${coin(first.rent+second.rent)} / day</small>`+action(first,second.id)).join(""):
    options.map(home=>`<small>${safe(home.name)} · ${bedrooms(home.beds)} · Quality ${home.quality} · ${coin(home.rent)} / day · ${home.vacant} available</small>`+
     (!request.capacity.length&&!request.serviceBlocks.length?action(home):"")).join("");
   const relief=entry.members.flatMap(member=>member.row.key.startsWith("reserve:")?ops.qualifiedRoles(farm,member.row.key):[]);
   const grant=!shared&&!divided?lane.grantQuote(farm,entry):null;
   const construction=!options.length&&!divided?.options.length&&request.construction&&lane.homeQuote(farm,request.construction);
   const requirements=Object.entries(h.essentials).map(([id,level])=>lane.SERVICES[id].name+" L"+level).join(", ");
   return card(title[request.kind]+" · "+(second?[name(entry),name(second)]:entry.members.map(name)).join(" & "),`
    <small>Current housing · ${safe(current(entry))}${second?" and "+safe(current(second)):""}</small>
    <small>${h.type} · ${h.adults+h.children} residents · Needs ${bedrooms(h.beds)} · Quality ${h.minQuality}+ · Affordable up to ${coin(request.budget)} / day</small>
    <small>${safe(request.preference)} · ${farm.operations.staff[entry.row.key]?.shifts||0} shifts worked</small>
    <small>Private housing requires operating utilities${requirements?" and "+safe(requirements):""}. Preference only · Open through Day ${request.expires}.</small>
    ${relief.length?`<small>Living locally enables same-day relief for ${safe([...new Set(relief.map(role=>role.workplace))].join(", "))}.</small>`:""}
    ${request.capacity.map(id=>button("alert","laneBuildings|"+id,"Expand "+safe(lane.SERVICES[id].name)+" capacity")).join("")}
    ${request.serviceBlocks.map(issue=>`<small>${safe(issue.message)}</small>`+button("alert","laneBuildings|"+issue.id,"Review "+safe(lane.SERVICES[issue.id].name))).join("")}
    ${choices||"<small>No suitable vacant units at present.</small>"}
    ${grant?priced(farm,"home-allowance",entry.id,"Offer housing grant "+coin(grant.price),grant.price):""}
    ${construction?`<small>${safe(construction.next.name)} · ${coin(construction.price)} to build or improve · ${coin(construction.next.upkeep)} estate upkeep per day</small>`+
     button("alert","laneBuildings|"+request.construction,"Build suitable housing"):""}
    `,button("community",request.code+"|defer","Defer")+button("community",request.code+"|decline","Decline"),request.code);
  }).join("");
 }
 function hoursSummary(farm,id){
  const info=ops.opening(farm,id);
  const active=ops.roster(farm).filter(row=>ops.staffingSite(row.key)===id&&
   ops.employeeDuty(farm,row.key,getManual(),row,getTransport()).label==="Working").length;
  return info.label+" · "+(info.open?info.shift.name+" shift · "+active+" on duty":"Closed · next opens "+info.next);
 }
 function fieldManagement(farm,site){
  const index=Number(site.id.slice(6)),start=rules.FIELDS[index].start;
  const plots=farm.plots.slice(start,Math.min(farm.unlocked,start+rules.STARTER_TOTAL));
  const count=phase=>plots.filter(plot=>plot.phase===phase).length;
  const empty=count("empty"),ready=count("ready"),growing=count("growing"),planted=count("planted");
  const planter=farm.planters[index],crops=rules.fieldPlan(farm,index),dose=ops.fertilizer(farm,index,farm.operations.fertilizerPreference);
  const gaps=ops.uncovered(farm).filter(slot=>ops.staffingSite(slot.key)===site.id);
  const irrigation=rules.irrigationTier(farm,index),irrigationAsset=ops.serviceInfo(farm,"irrigation:"+index);
  const crate=rules.crateCount(farm,index),capacity=rules.crateCapacity(farm,index);
  const issues=[gaps.length?`${gaps.length} uncovered ${gaps.length===1?"shift":"shifts"}`:"",
   crate>=capacity?"Collection crate is full":"",irrigationAsset?.broken?"Irrigation needs repair":""].filter(Boolean);
  const chips=crops.length?crops.map(id=>`<span class="field-crop-chip">${resource(id)} ${safe(rules.CROPS[id].name)}</span>`).join(""):"No crops assigned";
  return `<section class="field-management-summary" aria-label="${safe(site.name)} status">
   <p><b>${plots.length-empty} / ${plots.length} farm beds occupied</b> · ${empty} available</p>
   <p>${growing} growing · ${ready} ready · ${empty} empty${planted?" · "+planted+" awaiting water":""}</p>
   <p>${safe(irrigation.name)} · ${dose.remaining?`${dose.remaining} fertilizer doses left · until Day ${dose.activeExpiresOn}`:"No fertilizer remaining"}</p>
   ${issues.length?`<p class="action-blockers">${issues.join(" · ")}</p>`:""}</section>
   <section class="field-plan-controls"><h3>Planter crops</h3><div class="field-crop-list">${chips}</div>
   ${button("field-planter",index,planter.hired?"Change planter crops":"Hire planter")}</section>
   ${renderWorkforce(farm,site.id,"field")}
   ${gaps.length?button("alert","gaps|"+site.id,"Review field vacancies ("+gaps.length+")"):""}
   ${lazyDetails(detailKey(site.id,"operations"),"Field operations",()=>shiftHoursCard(farm,site.id)+
    button("go-stock",site.id,`Field crate · ${crate} / ${capacity}`)+
    button("artisan","field","Field production mastery")+
    button("workplace-link",site.id+"|upgrade","Irrigation, fertilizer & cultivation")+
    button("alert","coverage|"+site.id,"Field coverage")+button("go-station",site.id,"Go to "+safe(site.name)))}
   `;
 }
 function renderWorkplace(farm){
  const site=nav.workplace(target);
  if(!site)return "<p>This workplace is unavailable.</p>";
  if(site.id.startsWith("field:"))return fieldManagement(farm,site);
  if(site.id==="restaurant")return card(site.name,farm.restaurant.built?`<small>${safe(hoursSummary(farm,site.id))}</small>`:"<small>Two tables and a starter kitchen.</small>",
   button("go-station",site.id,farm.restaurant.built?"Open dining room":"Restaurant plans")+
   (farm.restaurant.built?button("workplace-link","restaurant|staffing","Restaurant staff"):""));
  const factory=bakery.FACILITIES[site.id]?bakery.factoryInfo(farm,site.id):null;
  const next=factory?.spec.tiers[factory.level+1];
  const condition=site.service&&ops.serviceInfo(farm,site.service[2]);
  const name=safe(site.name);
  const field=site.id.startsWith("field:")||site.id==="hauler";
  const shortcuts=button("go-station",site.id,site.id==="logistics"?"Open Dispatch & Storage":"Go to "+name+(field?"":" workstation"),factory?.level===0)+
   (site.service&&condition?button("alert","service|"+site.service[2],name+" service"):"")+
   (factory?(next?priced(farm,"upgrade-factory",site.id,(factory.level?"Upgrade to ":"Build ")+safe(next.name)+" "+coin(next.price),next.price,
    [!farm.bakery.level?"Build the bakery first":"",farm.unlocked<next.beds?`Beds ${farm.unlocked} / ${next.beds}`:""].filter(Boolean)):""):
    button("workplace-link",site.id+"|upgrade","Open "+name+" upgrades"))+
   button("alert","coverage|"+site.id,"7-day coverage")+button("go-stock",site.id,name+" inventory")+
   (Object.hasOwn(rules.artisan.PROFESSIONS,site.id)?button("artisan",site.id,"Artisan Mastery"):"");
  const gaps=ops.uncovered(farm).filter(entry=>ops.staffingSite(entry.key)===site.id);
  const vacancies=gaps.length?card("Staffing gaps",
   gaps.map(entry=>`<small>${safe(entry.role)} · ${safe(entry.shift.name)} · Day ${entry.day}</small>`).join(""),
   button("alert","gaps|"+site.id,"Review vacancies ("+gaps.length+")")):"";
  return card(name,`<small>${condition?condition.condition+"% equipment condition":""}</small>
   ${factory?`<small>Building level ${factory.level} · ${factory.level?safe(factory.tier.name):"Available to build"}</small>`:""}`,shortcuts)+
   renderWorkforce(farm,site.id,"local")+vacancies;
 }
 function renderWorkforce(farm,local="",view="local"){
  const clock=ops.clock(farm),matches=key=>!local||key===local||ops.department(key)===local||
   local.startsWith("field:")&&["field","planter","relief"].some(role=>key===role+":"+local.split(":")[1]);
  const showPeople=["workforce","local","field"].includes(view),showVacancies=["recruitment","local","field"].includes(view);
  const showHours=view==="shifts"||view==="local",showRequests=view==="requests"||view==="local";
  const all=ops.roster(farm).filter(row=>matches(row.key));
  const directory=all.filter(row=>row.worker.hired);
  const recurring=all.flatMap(row=>Object.entries(farm.operations.workforce.extra[row.key]||{}).filter(([index,worker])=>Number(index)>0&&!worker.until).map(([index,worker])=>({row,index,worker})));
  const workplaces=[...new Set([...directory,...recurring.map(entry=>entry.row)].map(row=>row.workplace||"Farm"))];
  const personTarget=view==="workforce"&&target&&all.some(entry=>entry.key===target);
  const search=peopleSearch.trim().toLocaleLowerCase();
  const rows=directory.filter(row=>!personTarget||target===row.key).filter(row=>view!=="workforce"||local||
   (!peopleFilter||(row.workplace||"Farm")===peopleFilter)&&(!search||[row.spec.name,row.workplace,row.role].some(value=>value?.toLocaleLowerCase().includes(search))));
  const paginate=view==="workforce"&&!local&&!personTarget;
  const peopleRows=paginate?rows.slice(0,peopleLimit):rows;
  const choices=!showVacancies?[]:all.filter(row=>!row.worker.hired&&
   (view!=="recruitment"||!target||target==="reserve"&&row.key.startsWith("reserve:")||row.key===target)&&
   (row.status==="available"||ops.recruitOptions(farm,row.key,row).length));
   const targetedRecruitment=view==="recruitment"&&target&&target!=="reserve";
   const recruitmentChoices=targetedRecruitment?choices.filter(row=>row.key===target):choices;
  const businesses=!showHours?[]:Object.entries(ops.BUSINESS).filter(([id])=>(!local||local===id)&&(local||ops.hoursQuote(farm,id)?.blockers.every(text=>!text.startsWith("Building level 0"))||ops.opening(farm,id).level>0));
  const hours=(showHours&&(local==="hauler"||local.startsWith("field:"))?shiftHoursCard(farm,local):"")+businesses.map(([id,name])=>{
   const quote=ops.hoursQuote(farm,id);
   return card(name,`<small>${safe(hoursSummary(farm,id))}</small>`,
    (quote?priced(farm,"hours",id,`Open ${quote.label} ${coin(quote.price)}`,quote.price,quote.blockers):"")+managerCard(farm,id),id);
  }).join("");
  const requests=showRequests?ops.requests(farm):[];
  const requestsByKey=showPeople&&showRequests?new Map(requests.map(request=>[request.key,request])):null;
  const people=!showPeople?"":peopleRows.map(row=>{
   const {key,spec,role,workplace,assignment}=row,record=ops.person(farm,key);
   const business=ops.staffingSite(key),hours=business?ops.opening(farm,business):null;
   const duty=()=>{
    const stationDuty=ops.employeeDuty(farm,key,getManual(),row,getTransport());
    return !key.startsWith("reserve:")&&clock.index!==0&&!(clock.index===1&&ops.overtimeBooked(farm,key))?{...stationDuty,label:"Off shift",reason:"",pending:0}:
     ops.onLeave(farm,key)?{...stationDuty,label:"On leave",reason:"",pending:0}:stationDuty;
   };
   const transfers=()=>ops.transferVacancies(farm,key).map(to=>{
    const quote=ops.transferQuote(farm,key,to.key);
    return `<small>${safe(quote.target.workplace)} · ${safe(quote.target.role)} · ${coin(quote.oldWage)} → ${coin(quote.newWage)} / day. ${safe(quote.warning)} ${safe(quote.blockers.join(" · "))}</small>`+
     button("employee-transfer",key+"|"+to.key+"|confirm",quote.critical?"Confirm transfer and open vacancy":"Transfer employee",Boolean(quote.blockers.length));
   }).join("");
   const coverage=()=>hours?ops.SHIFTS.flatMap((shift,index)=>{
    if(index===0&&!ops.onLeave(farm,key)&&!farm.operations.workforce.extra[key]?.[index])return [];
    if(index>hours.level)return [];
    const hired=farm.operations.workforce.extra[key]?.[index],quote=ops.coverageQuote(farm,key,index);
    if(index>0&&hired&&!hired.until)return [];
    if(index===0&&(record.agency||record.substitute)){
     const cover=record.agency||ops.person(farm,record.substitute);
     const name=cover.name||ops.employeeName(farm,record.substitute);
     return [`<small>Day cover · ${record.agency?"Temporary agency":"Internal cover"}</small>${personHeading(name,cover.identity,role,workplace)}`];
    }
    return [`<div class="workforce-slot"><small>${shift.name} · ${shift.label} · ${coin(quote.wage)} / shift
     ${hired?(hired.paidUntil>farm.dayClock?" · Paid":""):" · Vacancy"}</small>
     ${hired?personHeading(hired.name,hired.identity||hired.name,shift.name+" cover",workplace):""}
     ${hired?.skills?.length?`<small>Qualified · ${hired.skills.map(bakery.qualificationName).join(", ")}</small>`:""}
     ${hired?trainingProgress(farm,key,index)+trainingControls(farm,key,index):""}
     ${hired?button("cover-dismiss",key+"|"+index,"Release cover"):
      priced(farm,"cover",key+"|"+index,"Hire cover "+coin(quote.fee),quote.fee,quote.blockers)}</div>`];
   }).join(""):"";
   const request=requestsByKey?.get(key)||(!showRequests&&ops.requests(farm,key,true).at(-1));
   const state=()=>({working:key.startsWith("reserve:")?"On standby":"On shift",training:"In training",leave:"On leave",rest:"Scheduled day off",
    unpaid:"Salary unpaid",offshift:"Off shift",closed:"Off shift",commute:"Delayed commute",covering:"Covering approved leave",
    unqualified:"Qualification missing",paused:"Workplace paused"})[row.status]||"Assigned";
   const detail=()=>{
    const wellbeing=ops.wellbeing(farm,key),household=lane.householdFor(farm,record.identity);
    const wage=ops.workforceWage(farm,key,ops.payInfo(farm,key,spec.dailyWage).wage),activity=duty();
    return `<small class="person-duty">${safe(activity.label)}${activity.reason?" · "+safe(activity.reason):""}</small>
    ${scheduleControls(farm,key)}
    ${lazyDetails(detailKey(key,"relief"),"Qualified relief roles",()=>`<small>${safe(ops.qualifiedRoles(farm,key).map(row=>row.role+" · "+row.workplace).join(", ")||"No additional roles yet")}</small>`)}
    ${wellbeing.reasons.length?`<small>${wellbeing.label} · ${wellbeing.reasons.map(safe).join(" · ")}</small>`:""}
    ${lazyDetails(detailKey(key,"life"),"Ambitions & preferences",()=>{const profile=ops.lifeProfile(farm,key);return `<small>${safe(profile.personality)} · ${safe(profile.temperament)} · ${safe(profile.ambition)} · ${safe(profile.hours)} · ${safe(profile.housing)}</small>`;})}
    <details><summary>Employment & activity</summary><small>${coin(wage)} / day · Promotion ${record.promotion||0}/2</small>
    <small>Morale ${wellbeing.morale}/8 · Fatigue ${wellbeing.fatigue}/6
    ${wellbeing.speed>1?" · Actions take 8% longer from low morale":""}
    ${wellbeing.cooperation?"":" · Declining extra cover and overtime"}</small>
    ${record.retentionSince?`<small class="action-blockers">May leave on or after Day ${record.retentionSince+10}. Approve leave or review a promotion to address concerns.</small>`:""}
    <small>Eligible work ${activity.pending} · ${activity.last?"Last: "+safe(activity.last.label)+" at "+ops.clock(farm,activity.last.at).text+(activity.last.name?" · "+safe(activity.last.name):""):"No completed actions recorded"}</small>
    ${record.experience?`<small>${record.experience} prior shifts · Joined Day ${rules.dayNumber(record.hiredAt)}</small>`:""}
    <small class="workforce-qualifications" aria-label="Qualifications">${assignment.length?assignment.map(product=>
     `<span role="img" aria-label="${bakery.qualificationName(product)}, level ${record.levels?.[product]||1}">${resource(product)} L${record.levels?.[product]||1}</span>`).join(""):"Core duties"}</small>
    <small>${farm.operations.staff[key]?.shifts||0} paid shifts · ${farm.operations.staff[key]?.busy||0} tracked tasks</small>
    ${record.leaveUntil>farm.dayClock?`<small>Leave ${ops.onLeave(farm,key)?"ends":"scheduled · Day "+rules.dayNumber(record.leaveFrom)+" through"} Day ${rules.dayNumber(record.leaveUntil)} at 09:00${record.agency?" · Agency cover":""}</small>`:""}

    </details>
    ${hours&&(hours.level>0||ops.onLeave(farm,key)||farm.operations.workforce.extra[key]?.[0])?lazyDetails(detailKey(key,"cover"),"Shift cover",()=>coverage()||"<small>No temporary cover booked.</small>"):""}
    ${household?`<small>${household.type} · ${household.home==="commute"?commuteLabel:household.home==="bunk"?"Farmhouse bunk":lane.homeInfo(farm,household.home)?.name||"Housing"}
    ${button("alert","neighborhood|"+record.identity,"View household")}</small>`:""}
    ${lazyDetails(detailKey(key,"training"),"Training & overtime",()=>eveningOptions(farm,key)+trainingControls(farm,key))}
    ${lazyDetails(detailKey(key,"employment"),"Manage employment",()=>button("alert","training|"+key,"Work practice")+transfers()+button("workforce-dismiss",key,"Dismiss…"))}`;
   };
   return card(personHeading(spec.name,record.identity||key,role,workplace||"Farm"),`
    <small class="person-duty">${safe(state())}</small>
    ${request?`<small>${safe(request.label)} · ${button("alert","requests|"+request.code,"Review request")}</small>`:""}
    ${record.retentionSince?`<small class="action-blockers">Retention review due from Day ${record.retentionSince+10}</small>`:""}
    ${trainingProgress(farm,key)}
    ${lazyDetails(detailKey(key,"employee"),"Employee details",detail,Boolean(personTarget))}`,"",key,"person-card");
  }).join("");
  const laterStaff=!showPeople&&!showHours?"":recurring.filter(({row,worker})=>view!=="workforce"||(!personTarget||row.key===target)&&(local||(!peopleFilter||(row.workplace||"Farm")===peopleFilter)&&(!search||[worker.name,row.workplace,row.role].some(value=>value?.toLocaleLowerCase().includes(search)))))
   .map(({row,index,worker})=>{
    const shift=ops.SHIFTS[index],quote=ops.coverageQuote(farm,row.key,Number(index));
    if(!quote)return "";
    const duty=ops.employeeDuty(farm,row.key,getManual(),row,getTransport());
    return card(personHeading(worker.name,worker.identity||worker.name,row.role,row.workplace),
     `<small>${shift.name} · ${shift.label} · ${clock.index===Number(index)?safe(duty.label):"Off shift"}</small>
      ${trainingProgress(farm,row.key,Number(index))}
      ${lazyDetails(detailKey(row.key+"|"+index,"employment"),"Employee details",()=>`${worker.identity?button("alert","neighborhood|"+worker.identity,"View household"):""}<small>${coin(quote.wage)} / shift</small>
      <small>${worker.skills?.map(bakery.qualificationName).join(" · ")||"Core duties"}</small>${trainingProgress(farm,row.key,Number(index))}${trainingControls(farm,row.key,Number(index))}
      ${button("cover-dismiss",row.key+"|"+index,"Release cover")}`)}`,"","shift:"+row.key+":"+index,"person-card");
   }).join("");
  const byKey=showRequests?new Map(all.map(row=>[row.key,row])):null;
  const requestCards=blockedOnly=>!showRequests?"":requests.filter(request=>matches(request.key)).filter(request=>view!=="requests"||ops.approvalReady(farm,request)!==blockedOnly).map(request=>{
   const row=byKey.get(request.key),record=ops.person(farm,row.key),training=farm.operations.staff[row.key];
   const leave=request.kind==="leave"?lazyDetails(detailKey(request.code,"cover"),"Review leave coverage",()=>{
    const suggestions=ops.coverSuggestions(farm,row.key);
    const agency=ops.agencyQuote(farm,row.key),later=ops.laterCoverage(farm,row.key);
    const futureAgency=agency&&!later?ops.agencyQuote(farm,row.key,rules.dayEnd(farm.dayClock)):null;
    const compare=suggestions.map((candidate,i)=>`<div class="workforce-slot"><strong>${i===0?(candidate.missing.length?"Best partial cover · ":"Best qualified cover · "):""}${safe(candidate.name)}</strong>
     <small>${safe(candidate.workplace)} · ${candidate.availability} · ${candidate.efficiency}% of regular action pace</small>
     <small>Qualified: ${candidate.relevant.map(bakery.qualificationName).join(", ")||"Core duties"} · Missing: ${candidate.missing.map(bakery.qualificationName).join(", ")||"None"}</small>
     ${button("leave-approve",request.code+"|"+candidate.key,i?"Approve with this employee":"Approve with suggested cover")}</div>`).join("");
    const leave=`<small>${safe(row.workplace||"Farm")} · ${safe(row.role)}
     · Paid leave now through Day ${rules.dayNumber(farm.dayClock)+1} at close</small>
     <small>Work practice ${training?.trained||0} · Role course ${farm.business.courses[row.key]?.level||0} · ${[...row.assignment.map(skill=>bakery.qualificationName(skill)+" L"+(record.levels?.[skill]||1)),...Object.entries(record.levels||{}).filter(([skill])=>Object.hasOwn(ops.SKILLS,skill)).map(([skill,level])=>ops.SKILLS[skill]+" L"+level)].join(", ")||"Core duties"}</small>
     ${suggestions.length>1?"<small>Choose a replacement below.</small>":""}${compare||"<small>No qualified replacement can cover at short notice. Commuters need a booking for a future day.</small>"}`;
    const temporary=agency?`<div class="workforce-slot"><strong>Temporary agency cover</strong>
     <small>${agency.shifts} shifts · ${agency.skills.map(bakery.qualificationName).join(", ")||"Core duties"} · Entry-level pace</small>
     ${priced(farm,"leave-approve",request.code+"|agency","Approve with agency "+coin(agency.price),agency.price,agency.blockers)}</div>`:"";
    const scheduled=later?`<div class="workforce-slot"><small>Day ${rules.dayNumber(later.from)} · ${safe(later.candidate.name)} ·
     ${later.candidate.missing.length?"Missing "+later.candidate.missing.map(bakery.qualificationName).join(", "):"Fully qualified"}</small>
     ${button("leave-approve",request.code+"|later","Schedule with this cover")}</div>`:futureAgency?
     `<div class="workforce-slot"><small>Day ${rules.dayNumber(farm.dayClock)+1} · Temporary agency · 2 shifts</small>
     ${priced(farm,"leave-approve",request.code+"|agency-later","Schedule with agency "+coin(futureAgency.price),futureAgency.price,futureAgency.blockers)}</div>`:"";
    return leave+(!suggestions.length&&temporary?`<section class="agency-primary" aria-label="Immediate agency cover"><strong>${later?"Only immediate replacement":"Only replacement option"}</strong>${temporary}</section>`:"")+
     (later?scheduled:"")+(suggestions.length&&temporary||!later&&scheduled?`<details class="agency-fallback"><summary>Agency cover alternatives</summary>${suggestions.length?temporary:""}${later?"":scheduled}</details>`:"");
   }):"";
   const civicCover=request.kind==="leave"&&row.key.startsWith("civic:")&&farm.neighborhood.administrator;
   const coverNote=civicCover?`<small>Assign qualified relief after approving leave. Agency cover costs ${coin(ops.agencyShiftPrice(row.spec.dailyWage,0))} per covered shift.</small>`:"";
   const impact=request.kind==="leave"?ops.leaveImpact(farm,row.key):null;
   const effects=impact?`<small>Approve · Morale ${impact.morale} → ${impact.approvedMorale} · Fatigue ${impact.fatigue} → ${impact.restedFatigue} after rest</small>
    <small>Decline · Morale ${impact.morale} → ${impact.declinedMorale} · A single denial has little effect.</small>`:"";
   const promo=request.kind==="promote"?request.value:null;
   const development=request.kind==="develop"?request.value:null,transfer=request.kind==="transfer"?request.value:null;
   const terms=development?`<small>${coin(development.price)} · ${trainingDuration(farm,development)}</small>
    ${development.cross.length?`<small>Qualifies for ${safe(development.cross.map(role=>role.role+" · "+role.workplace).join(", "))}</small>`:""}`:
    transfer?`<small>Current ${safe(transfer.source.workplace)} → ${safe(transfer.target.workplace)} · Wage ${coin(transfer.oldWage)} → ${coin(transfer.newWage)} / day</small>
    <small>Qualification: ${safe(transfer.qualification||"Compatible duties")} · ${safe(transfer.blockers.join(" · ")||transfer.warning)}</small>`:"";
   const promotion=promo?`<small>Daily wage ${coin(promo.wage)} → ${coin(promo.nextWage)}</small>
    <small>Action time ${promo.actionTime}% → ${promo.nextActionTime}% of base time</small>
    ${promo.risk!==promo.nextRisk?`<small>Routine error exposure ${promo.risk} → ${promo.nextRisk} per task</small>`:""}
    ${promo.supervision?"<small>Eligible for a supervisor appointment</small>":""}`:"";
   return card(personHeading(request.employee,record.identity||row.key,row.role,row.workplace)+`<small>${safe(request.label)}</small>`,`<small>${safe(request.description)}</small>${terms}${promotion}${effects}${leave}${coverNote}`,
    (request.kind==="leave"?button("leave-approve",request.code+"|",civicCover?"Approve · review coverage":"Approve short-staffed")+`<details><summary>Emergency option</summary>${button("leave-approve",request.code+"|personal","Approve and cover personally")}</details>`:transfer?button("transfer-request",request.code,transfer.critical?"Approve transfer and open vacancy":"Approve transfer",Boolean(transfer.blockers.length)):
     development?priced(farm,"workforce-request","approve|"+request.code,"Approve training "+coin(development.price),development.price):
     button("workforce-request","approve|"+request.code,"Approve"))+
    ["decline","defer"].map(action=>button("workforce-request",action+"|"+request.code,action[0].toUpperCase()+action.slice(1))).join(""),request.code);
  }).join("");
  const inbox=requestCards(false);
  const urgent=new Set(showVacancies?ops.uncovered(farm).filter(entry=>entry.current).map(entry=>entry.key):[]);
  const blocked=new Set(!showVacancies?[]:ops.managerReports(farm,"",true).filter(report=>["staff","orders","inactivity"].includes(report.kind)).map(report=>report.workplace));
  const priority=row=>Number(urgent.has(row.key))+(urgent.has(row.key)&&blocked.has(ops.department(row.key))?1:0);
  const vacancies=staffingGroups(recruitmentChoices.sort((a,b)=>priority(b)-priority(a)),row=>
   card(safe(row.role)+" · Vacancy",`<small>${safe(row.workplace)} · Day shift ${ops.SHIFTS[0].label}</small>`+interview(farm,row,Boolean(targetedRecruitment)),
    ops.recruitOptions(farm,row.key,row).length?"":priced(farm,"workforce-hire",row.key,"Hire "+safe(row.spec.name)+" "+coin(row.spec.hirePrice+row.spec.dailyWage),
     row.spec.hirePrice+row.spec.dailyWage),row.key));
  const bookings=!showHours?"":all.flatMap(row=>Object.entries(farm.operations.workforce.extra[row.key]||{}).filter(([,staff])=>staff.until>farm.dayClock).map(([index,staff])=>
   card(personHeading(staff.name,staff.identity||staff.name,row.role,row.workplace),`<small> ${ops.SHIFTS[index].label} · Day ${rules.dayNumber(staff.from)}</small>
    <small>Prepaid relief · ${staff.from>farm.dayClock?"Booked":ops.employeeDuty(farm,row.key,getManual(),row,getTransport()).label}
    ${staff.skills?.length?" · "+staff.skills.map(bakery.qualificationName).join(", "):""}</small>`,
    button("cover-dismiss",row.key+"|"+index,"Release booking · no refund"),"booking:"+row.key+":"+index))).join("");

  const heading=`<h3 data-workforce-clock>${clock.text} · ${clock.name} shift</h3>`;
  const teamButton=local&&["bakery","dairy","coop","juicery","logistics","restaurant","grocery",...Object.keys(bakery.FACILITIES)].includes(local)?
   `<button type="button" class="secondary" data-team-site="${safe(local)}">Train All Staff</button>`:"";

  if(view==="requests")return ((inbox+residentProjects(farm,false)+housingRequests(farm,true))||"<p>No actionable approvals.</p>")+lazyDetails("blocked-approvals","Waiting for prerequisites",()=>requestCards(true)+residentProjects(farm,false,true)+housingRequests(farm,false,true)||"<p>No blocked requests.</p>");
  if(view==="recruitment"&&target==="reserve")return choices.filter(row=>row.key.startsWith("reserve:"))
   .slice(0,1).map(row=>card("Permanent relief recruitment",`<small>Salaried standby between assignments. Train for additional roles and cover staff absences.</small>`+interview(farm,row,true))).join("")||
   "<p>Relief recruitment needs Orchard manor and an open position.</p>";
  if(view==="recruitment")return (targetedRecruitment?button("alert","recruitment","All vacancies"):"")+(vacancies||"<p>No open positions to recruit for.</p>");
  if(view==="shifts")return heading+hours+laterStaff+bookings;
  if(view==="field")return "<h3>Field staff</h3>"+(people+laterStaff||"<p>No employees hired.</p>")+vacancies;
  const more=paginate&&rows.length>peopleLimit?`<div data-office-batch="people" data-item="people-more">${button("show-more","people","Show more employees")}<small>${peopleRows.length} of ${rows.length} employees</small></div>`:"";
  const searchControl=paginate?`<label class="people-workplace-filter" data-item="people-search">Employee search
   <input type="search" data-people-search data-input="people-search" value="${safe(peopleSearch)}" placeholder="Name, job or workplace"></label>`:"";
  if(view==="workforce")return heading+teamButton+searchControl+(!local&&workplaces.length>1?`<label class="people-workplace-filter">Workplace <select data-people-filter>
   <option value="">All workplaces</option>${workplaces.map(place=>`<option value="${safe(place)}" ${peopleFilter===place?"selected":""}>${safe(place)}</option>`).join("")}</select></label>`:"")+(local.startsWith("field:")?
   button("workplace","planter:"+local.split(":")[1],"Set planter crops"):"")+(people+more+laterStaff||`<p>${search?"No employees match this search.":"No employees hired."}</p>`);
  return heading+teamButton+(inbox?"<h3>Approvals</h3>"+inbox:"")+
   (hours?"<h3>Operating hours</h3>"+hours:"")+(bookings?"<h3>Temporary shift bookings</h3>"+bookings:"")+
   "<h3>Employees and coverage</h3>"+(people+laterStaff||"<p>No employees hired.</p>")+vacancies+
   (local.startsWith("field:")?button("workplace","planter:"+local.split(":")[1],"Set planter crops"):"");

 }
 function checks(list){
  return `<details><summary>Eligibility</summary><ul class="business-checklist">${list.map(([label,met])=>
   `<li data-met="${met}">${met?"✓":"○"} ${label}</li>`).join("")}</ul></details>`;
 }
 function qualificationGuideMarkup(farm,kind,id){
  const paths=ops.qualificationGuide(farm,kind,id);
  if(!paths.length)return "<small>No additional service or job qualification. This training improves existing skills or production.</small>";
  const groups=new Map();
  for(const path of paths){
   const label=path.workplace+"|"+path.requires,group=groups.get(label)||{workplace:path.workplace,requires:path.requires,roles:[]};
   group.roles.push(path.role);groups.set(label,group);
  }
  return "<small><b>Service &amp; job pathways (Level 1)</b></small>"+
   [...groups.values()].map(group=>"<small><b>"+safe(group.workplace)+"</b> · "+safe(group.roles.join(", "))+
    (group.requires?"<br>Also requires: "+safe(group.requires):"")+"</small>").join("")+
   "<small>Includes future buildings and posts. Training does not open a building or guarantee a vacancy or available shift. Existing workshop operators may already meet the equipment prerequisite.</small>";
 }
 function developmentAction(farm,row,option){
  return `<div class="workforce-slot" data-item="${row.key}|${option.kind}|${option.id}">
   <small><b>${trainingLevel(option.name,option.level,option.level+1)}</b></small>
   <small>${safe(option.impact)} · ${trainingDuration(farm,option)}</small>
   ${option.cross.length?`<small><b>Newly eligible after this course:</b> ${safe(option.cross.map(role=>role.role+" · "+role.workplace).join(", "))}</small>`:`<small>No additional open post unlocked for this employee by this level alone.</small>`}
   ${priced(farm,"develop",row.key+"|"+option.kind+"|"+option.id,"Start "+safe(option.name)+" "+coin(option.price),option.price)}</div>`;
 }
 function developmentCard(farm,row,option){
  return card(personHeading(row.spec.name,ops.person(farm,row.key).identity,row.role,row.workplace),developmentAction(farm,row,option),"",row.key,"person-card");
 }
 function academyRows(farm){
   return ops.roster(farm).filter(row=>row.worker.hired&&(!academyDepartment||row.workplace===academyDepartment));
  }
  function academyOptionFamily(farm,option){
   if(option.kind==="suite")return "suites";
   if(["product","crossProduct"].includes(option.kind))return "production";
   if(option.kind==="topic"&&option.level===0&&ops.qualificationGuide(farm,option.kind,option.id).length)return "required";
   return "development";
  }
  const academyFamilies={
   required:["Required qualifications","Skills that open jobs and make employees eligible for their current posts."],
   suites:["Course suites","Train a related production collection in one enrollment."],
   production:["Individual recipes","Train one recipe or production qualification at a time."],
   development:["Advanced development","Work practice, role courses and higher skill levels."]
  };
  function academyOptions(farm){
   return academyRows(farm).flatMap(row=>[
    ...ops.developmentOptions(farm,row),
    ...ops.trainingSuites(farm,row)
   ].map(option=>({row,option,family:academyOptionFamily(farm,option),code:[option.kind,option.id,option.name,option.level].join("|")})));
  }
  function academyPlan(farm,options=academyOptions(farm)){
   const candidates=options.filter(entry=>entry.code===academyCourse);
   const selected=candidates.slice(0,Math.ceil(candidates.length*academyPercent/100));
   return {candidates,selected,total:selected.reduce((sum,entry)=>sum+entry.option.price,0),
    affected:selected.filter(entry=>entry.row.status==="working"&&!entry.row.key.startsWith("reserve:")).length};
  }
  function academyTranscript(farm,row){
   const record=ops.person(farm,row.key),skills=record.levels||{},products=ops.qualifiedProducts(farm,row.key);
   const certificates=ops.certifiedTopics(record).filter(id=>!(skills[id]>0));
   const entries=[...Object.entries(rules.business.coursePortfolio(farm,row.key)).map(([name,level])=>name+" course L"+level),
    ...Object.entries(skills).filter(([id])=>Object.hasOwn(ops.SKILLS,id)).map(([id,level])=>ops.SKILLS[id]+" L"+level),
    ...products.map(id=>bakery.qualificationName(id)+" L"+(skills[id]||1))];
   const missing=ops.roleMissing(farm,row.key);
   return "<small>Work practice L"+(farm.operations.staff[row.key]?.trained||0)+"/2 · "+(farm.operations.staff[row.key]?.shifts||0)+" shifts</small>"+
    (certificates.length?"<small><b>Entry certificates:</b> "+safe(certificates.map(id=>ops.SKILLS[id]).join(" · "))+"</small>":"")+
    (missing.length?"<small class=\"academy-missing\"><b>Current post needs:</b> "+safe(ops.roleRequirement(farm,row.key)?.topics.filter(id=>missing.includes(id)).map(id=>ops.SKILLS[id]).join(" · ")||"Production qualification")+"</small>":"<small class=\"academy-ready\">Current post prerequisites complete.</small>")+
    (entries.length?"<small>"+safe(entries.join(" · "))+"</small>":"<small>No formal qualifications recorded yet.</small>")+
    "<small>Additional eligible posts: "+safe(ops.qualifiedRoles(farm,row.key).map(role=>role.role+" · "+role.workplace).join(", ")||"None yet")+"</small>";
  }
  function academyFilterBar(places){
   return '<div class="academy-filter"><small><b>Department</b></small><div class="academy-chip-row">'+
    button("academy-filter","","All",false,!academyDepartment?"academy-chip is-selected":"academy-chip")+
    places.map(place=>button("academy-filter",place,place,false,academyDepartment===place?"academy-chip is-selected":"academy-chip")).join("")+"</div></div>";
  }
  function academyCourseGuide(farm,option){
   if(option.kind==="suite")return "<small><b>Includes</b></small>"+option.products.map(id=>"<small>"+safe(bakery.qualificationName(id))+"</small>").join("")+
    "<small>Same total tuition and study time as the included first-level courses. The suite only removes repeated enrollment clicks.</small>";
   return qualificationGuideMarkup(farm,option.kind,option.id);
  }
  function trainingDashboard(farm){
   const all=ops.roster(farm).filter(row=>row.worker.hired),rows=academyRows(farm),places=[...new Set(all.map(row=>row.workplace))].sort();
   const requests=new Map(ops.requests(farm).filter(request=>request.kind==="develop").map(request=>[request.key,request]));
   const navBar='<h3>Sunpatch Academy</h3><div class="dialog-actions academy-main-tabs">'+[["overview","Overview"],["courses","Courses"],["people","People"]].map(([id,label])=>button("academy-view",id,label,false,academyView===id?"secondary":"")).join("")+button("artisan","field","Player development")+"</div>"+
    academyFilterBar(places);
   if(academyView==="overview"){
    const active=rows.filter(row=>ops.activeTraining(farm,row.key).length).length,unqualified=rows.filter(row=>ops.roleMissing(farm,row.key).length).length;
    return navBar+card("Workforce development","<small>"+rows.length+" employees · "+active+" studying · "+unqualified+" need current-role training · "+rows.filter(row=>requests.has(row.key)).length+" training requests</small>",
      button("academy-view","courses","Open courses")+button("alert","requests","Review requests"))+
     (places.filter(place=>!academyDepartment||place===academyDepartment).map(place=>{
      const team=rows.filter(row=>row.workplace===place),open=ops.roster(farm).filter(row=>row.workplace===place&&row.status!=="locked"&&!row.worker.hired);
      const gaps=team.filter(row=>ops.roleMissing(farm,row.key).length).length;
      return card(safe(place),"<small>"+team.length+" employed · "+gaps+" need prerequisites · "+team.filter(row=>ops.activeTraining(farm,row.key).length).length+" studying · "+open.length+" listed vacancies</small>",
       button("academy-department",place,"View people"),place);
     }).join("")||"<p>No employees yet.</p>");
   }
   if(academyView==="courses"){
    const options=academyOptions(farm),groups=new Map();
    for(const entry of options){const group=groups.get(entry.code)||[];group.push(entry);groups.set(entry.code,group);}
    const familyCounts=Object.fromEntries(Object.keys(academyFamilies).map(id=>[id,[...groups.values()].filter(entries=>entries[0].family===id).length]));
    const familyNav='<div class="academy-family-grid">'+Object.entries(academyFamilies).map(([id,[label,help]])=>
     '<button type="button" class="academy-family '+(academyFamily===id?"is-selected":"")+'" data-op="academy-family" data-value="'+id+'"><strong>'+label+'</strong><small>'+familyCounts[id]+' courses · '+help+'</small></button>').join("")+'</div>';
    const groupList=[...groups].filter(([,entries])=>entries[0].family===academyFamily).sort((a,b)=>{
     const aa=a[1][0].option,bb=b[1][0].option;
     return aa.level-bb.level||b[1].length-a[1].length||aa.name.localeCompare(bb.name);
    });
    const courseGrid='<div class="academy-course-grid">'+groupList.map(([code,entries])=>{
     const option=entries[0].option,selected=academyCourse===code,unlocks=option.level===0&&option.kind!=="suite"?ops.qualificationGuide(farm,option.kind,option.id).length:0;
     const detail=option.kind==="suite"?option.products.length+" recipes in one enrollment":
      "L"+option.level+" → L"+(option.level+1)+" · "+entries.length+" eligible"+(unlocks?" · opens "+unlocks+" pathways":"");
     return '<article class="academy-course-card '+(selected?"is-selected":"")+'"><div><strong>'+safe(option.name)+'</strong><small>'+safe(detail)+'</small></div>'+
      button("academy-course",code,selected?"Selected":"Open course",false,selected?"secondary":"")+"</article>";
    }).join("")+"</div>";
    const plan=academyPlan(farm,options);
    const selectedPanel=plan.candidates.length?(()=>{
     const option=plan.candidates[0].option;
     return card(option.name,academyCourseGuide(farm,option))+
      card("Enroll staff","<small>"+plan.candidates.length+" eligible · "+plan.selected.length+" selected · "+plan.affected+" currently working posts affected</small>"+
      '<div class="dialog-actions">'+[25,50,75,100].map(n=>button("academy-percent",String(n),n+"%",false,academyPercent===n?"secondary":"")).join("")+'</div>'+
      (plan.affected?"<small>Training takes these employees off their posts until it finishes.</small>":"")+
      "<small>Selected: "+safe(plan.selected.map(entry=>entry.row.spec.name).join(", "))+"</small>",
      priced(farm,"academy-enroll",academyCourse,"Start "+plan.selected.length+" · "+coin(plan.total),plan.total))+
      plan.candidates.map(({row,option})=>developmentCard(farm,row,option)).join("");
    })():"<p class=\"academy-hint\">Open a course above to see who can take it, what it unlocks and the total tuition.</p>";
    return navBar+familyNav+(groupList.length?courseGrid:"<p>No courses in this family for the current department filter.</p>")+selectedPanel;
   }
   return navBar+(rows.map(row=>card(personHeading(row.spec.name,ops.person(farm,row.key).identity,row.role,row.workplace),
    trainingProgress(farm,row.key)+academyTranscript(farm,row)+(requests.has(row.key)?"<small>"+safe(requests.get(row.key).description)+"</small>":""),
    button("alert","training|"+row.key,"Review training"),row.key,"person-card")).join("")||"<p>No employees to train.</p>");
  }
  function renderTraining(farm){
  const row=ops.roster(farm).find(row=>row.key===target);
  if(!row?.worker.hired)return trainingDashboard(farm);
  const heading=`<h3>${personHeading(row.spec.name,ops.person(farm,row.key).identity,row.role,row.workplace)}</h3>`+trainingProgress(farm,row.key)+
   (ops.reliefAssignment(farm,row.key)?"<p>Starting training opens the current relief assignment.</p>":"");
  const transcript=card("Qualifications",academyTranscript(farm,row));
   if(row.key.startsWith("civic:"))return heading+transcript+trainingControls(farm,row.key,undefined,true);
  const wage=row.spec.dailyWage,practice=ops.practiceQuote(farm,row);
  const info=business.courseInfo(farm,row.key,wage),{current,next,nextPractice,cost}=info;
  const role=business.role(row.key),[group,assignment]=row.key.split(":");
  const delay=speed=>["field","relief","planter"].includes(group)?
   ops.fieldWorkTiming(farm,group,Number(assignment),undefined,speed).rest:group==="market"?
   window.SunpatchMarket.serviceDelay(farm,undefined,speed):
   group==="bakery"&&["processor","counter","baker"].includes(role)?bakery.staffDelay(farm,assignment,speed):null;
  const before=delay(current.speed),after=delay(nextPractice.speed);
  return heading+transcript+card("Work Practice",`
    ${before&&after?change("Pause between work actions",seconds(before),seconds(after)):""}
    ${trainingEffects(current,nextPractice)}<small>${trainingDuration(farm,practice)} · Completed L${practice.level}/2</small>`,
    priced(farm,"train",row.key,"Start "+trainingLevel("Work Practice",practice.level,Math.min(2,practice.level+1))+" "+coin(practice.price),practice.price,practice.blockers))+
   card(safe(current.course)+" course",`${trainingEffects(current,next)}
    <small>${trainingDuration(farm,info)} · Completed L${current.level}/2</small>`,
    priced(farm,"course",row.key,"Start "+trainingLevel(current.course+" course",current.level,next.level)+" "+coin(cost),cost,business.courseBlockers(farm,row,info)))+
   trainingControls(farm,row.key,undefined,true)+
   ops.trainingSuites(farm,row).map(option=>card(safe(option.name),academyCourseGuide(farm,option)+developmentAction(farm,row,option),"",row.key,"academy-suite-card")).join("")+
   ops.developmentOptions(farm,row).filter(option=>option.kind==="crossProduct").map(option=>card(safe(option.name),qualificationGuideMarkup(farm,option.kind,option.id)+developmentAction(farm,row,option),"",row.key)).join("");
 }
 function renderIncidents(farm){
  const reports=[...farm.business.reports].reverse().filter(report=>!report.resolution&&(!target||/^\d+$/.test(target)||report.worker===target));
  return reports.length?reports.map(item=>{
   const report=business.incidentQuote(farm,item.id),id=String(report.id);
   const [action,label]=report.serious||report.type==="commercial"?["compensation","Pay compensation"]:
    ["market","counter"].includes(report.type)?["refund","Refund customer"]:["replace","Cover replacement"];
   const course=ops.roster(farm).find(row=>row.key===report.worker)?.worker.hired;
   return card(report.department+" · "+report.employee,`<small>Day ${report.day} · ${report.serious?"Serious food handling":"Operational error"}</small>
    <p>${report.issue} ${report.consequence}</p>
    ${report.resolution?"":`<small>No payment is due now. There is no forced collection. An open report reduces reputation by 4 starting Day ${report.reputationDay}. ${report.covered?"Insurance applies subject to the deductible.":"No insurance applies."}</small>`}<small>Relevant training · ${report.course}</small>
    <small>${report.resolution?"Closed · "+report.resolution+" "+coin(report.paid):"Outstanding "+coin(report.amount)}
    ${report.claim?" · Reimbursed "+coin(report.claim):""}</small>
    ${report.directCover||report.claim?`<small>Loss ${coin(report.amount)} · Deductible ${coin(report.deductible)} · Insurance ${coin(report.claim||report.directCover)} · Your cost ${coin(report.resolution?report.paid-report.claim:report.net)}</small>`:""}`,
    (report.resolution?"":priced(farm,"resolution",id+"|"+action,label+" "+coin(report.amount),report.amount)+
     (report.offer?priced(farm,"resolution",id+"|settlement","Settle "+coin(report.offer),report.offer):"")+
     (report.directCover?priced(farm,"resolution",id+"|"+action+"|insured","Settle with cover "+coin(report.amount-report.directCover),report.amount-report.directCover):"")+
     (!affordable(farm,report.amount)?button("alert","finance|","Funding options"):""))+
    (report.claimable?button("claim",id,"Claim "+coin(report.claimable)):"")+
    (course?button("alert","training|"+report.worker,"Training"):""),id);
  }).join(""):"<p>No incidents recorded.</p>";
 }
 function renderNotifications(farm){
  const journal=rules.notifications;
  const rows=journal.history(farm,notificationSearch);
  const days=rows.reduce((groups,row)=>{
   (groups[row.day]??=[]).push(row);return groups;
  },{});
  const allowed=new Set(["finance","incidents","service","transport","logistics","regional","reports","workshops","gaps","requests","neighborhood"]);
  const preferences=Object.entries(journal.modes).map(([mode,label])=>button("notification-setting",mode,label,farm.notifications.mode===mode)).join("");
  const filters=Object.entries(journal.categories).map(([id,label])=>
   button("notification-setting",id,safe(label)+(farm.notifications.muted[id]?" · Muted":" · Included"))).join("");
  return `<label>Search notification history <input type="search" data-notification-search value="${safe(notificationSearch)}" placeholder="Department, issue or day"></label>`+
   lazyDetails("notification-settings","Briefing preferences",()=>
    `<p>Urgent alerts stay enabled. Muted categories remain in the history.</p>
     <div class="operations-summary" aria-label="Briefing frequency">${preferences}</div>
     <div class="operations-summary" aria-label="Routine categories">${filters}</div>`)+
   (Object.entries(days).sort(([a],[b])=>Number(b)-Number(a)).map(([day,entries],index)=>lazyDetails((notificationSearch?"notice-search:":"notice-day:")+day,
    "Day "+day+" · "+entries.length+(entries.length===1?" summary":" summaries"),()=>{
     const departments=new Map();
     for(const row of entries){
      const heading=journal.categories[row.category]+(row.department===journal.categories[row.category]?"":" · "+row.department);
      if(!departments.has(heading))departments.set(heading,[]);
      departments.get(heading).push(row);
     }
     return [...departments].map(([heading,group])=>card(safe(heading),group.map(row=>`<small>${row.urgent?"<b>Urgent</b> · ":""}${safe(row.label)}${row.amount>1?" · "+row.amount:""}${row.locations?.length?" · "+row.locations.map(safe).join(", "):""} ${allowed.has(row.tab)?button("alert",row.tab+"|"+row.target,"Review"):""}</small>`).join(""),
      "",heading)).join("");
    },index===0||Boolean(notificationSearch),"notice-day:"+day)).join("")||"<p>No notifications match.</p>");
 }
 function renderFinance(farm){
  const {by,ledger,wages,debt,bills,value,net,cashChange}=production.summary(farm);
  const revenueKeys=["market","bakery","grocery","wholesale","livestock","commercial","otherRevenue"];
  const expenseKeys=["wages","capital","businessFixed","businessUsage","transportUsage","transitFuel","welfare","pensions","maintenance","repairs","fertilizer","supplies","training","premiums","repayments","supplier","incidents","housing","infrastructure","otherExpense"];
  const breakdown={...by};
  breakdown.wages=ledger.wages;
  breakdown.otherRevenue=(by.otherRevenue||0)+Math.max(0,ledger.revenue-revenueKeys.reduce((sum,key)=>sum+(by[key]||0),0));
  breakdown.otherExpense=(by.otherExpense||0)+Math.max(0,ledger.expenses-expenseKeys.filter(key=>key!=="wages").reduce((sum,key)=>sum+(by[key]||0),0));
  const summary={Cash:farm.coins,"Wallet limit":rules.WALLET_LIMIT,"Distributions today":ledger.distributions||0,"Today’s revenue":ledger.revenue,"Today’s expenses":ledger.expenses+ledger.wages,
   "Operating net":net,"Cash change":cashChange,"Inventory estimate":value,Debt:debt,"Bills by tomorrow":bills,"Daily payroll":wages};
  const panel=(label,keys)=>`<details><summary>${label}</summary><div class="operations-summary">${keys.map(key=>
   `<div>${production.CASH[key]} ${coin(breakdown[key]||0)}</div>`).join("")}</div></details>`;
  const forecast=rules.economy?.forecast(farm,wages);
  const overview=forecast?card("Daily operating forecast",
   `<div class="operations-summary"><div>Expected revenue ${forecast.revenueDays?coin(forecast.revenue):"—"}</div>
    <div>Fixed costs ${coin(forecast.fixed)}</div><div>Variable costs ${forecast.variableDays?coin(forecast.variable):"—"}</div>
    <div>Operating surplus ${forecast.revenueDays&&forecast.variableDays?coin(forecast.surplus):"—"}</div><div>Unpaid operating bills ${coin(forecast.arrears)}</div>
    <div>Capital spent today ${coin(ledger.capital||0)}</div></div>
    <small>Approved paid leave in the latest payroll ${coin(farm.economy.lastLeave)}. Revenue and variable costs use up to seven completed days.</small>
    <small>Estimated daily allowance for equipment replacement ${coin(forecast.provision)}. Actual replacements are charged when authorized.</small>`+
   lazyDetails("major-outgoings","Upcoming service, replacement and repayments",()=>forecast.capital.map(item=>
    `<small>Day ${item.day} · ${safe(item.name)} · ${safe(item.action)} ${coin(item.cost)}</small>`).join("")||"<small>No major expense is estimated within the listed period.</small>"),
   `<div class="operations-summary">${button("economy-auto","",farm.economy.auto?"Pause automatic servicing":"Resume automatic servicing")}</div>`,
   "","operating-forecast"):"";
  return overview+`<h3>Day ${rules.dayNumber(farm.dayClock)} · Reputation ${business.score(farm)}/100</h3>
   <div class="operations-summary business-finance">${Object.entries(summary).map(([label,amount])=>`<div>${label} ${coin(amount)}</div>`).join("")}</div>
   ${panel("Revenue by source",revenueKeys)}
   ${panel("Public dividends and distributions",["wealthDistribution","employeeDividend","residentDividend"])}
   <details><summary>How dividends are funded</summary><p>Earned payroll supplement ${Math.round(rules.prosperity.supplement(farm)*100)}%. Recent daily operating surplus ${coin(farm.prosperity.average)}. Eligible profit supports a 12% employee share and a 6% resident share after payroll and essential reserves.</p><p>Gold above the wallet limit goes to employees and residents. Pending community allocation ${coin(farm.prosperity.held)}.</p></details>${panel("Expenses by source",expenseKeys)}${panel("Financing and other cash",["finance","assetSales","claims","seedAssistance"])}
   <h3>Recent transactions</h3><ul class="production-feed">${farm.production.cash.recent.slice(0,12).map(entry=>
    `<li><span>${resource(entry.product)}${safe(entry.label)} <small>· Day ${entry.day}</small></span>
    <strong>${entry.delta>0?"+":"−"} ${coin(Math.abs(entry.delta))}</strong></li>`).join("")||"<li>New transactions will appear here.</li>"}</ul>
   ${farm.production.cash.recent.length>12?`<details><summary>More transactions</summary><ul class="production-feed">${farm.production.cash.recent.slice(12).map(entry=>
    `<li><span>${resource(entry.product)}${safe(entry.label)} · Day ${entry.day}</span><strong>${entry.delta>0?"+":"−"} ${coin(Math.abs(entry.delta))}</strong></li>`).join("")}</ul></details>`:""}
   <details><summary>Daily history</summary>${Object.entries(farm.ledger).sort(([a],[b])=>rules.ledgerOrder(b)-rules.ledgerOrder(a)).map(([date,entry])=>
    `<small>${date.replace("day-","Day ")} · Sales ${coin(entry.revenue)} · Payroll ${coin(entry.wages)} · Expenses ${coin(entry.expenses)} · Distributions ${coin(entry.distributions||0)}</small>`).join("")}</details>
   <h3>Accounts</h3>${farm.business.loans.map(loan=>{
    const posted=loan.id==="supplier"?"Supplier account":business.collateral(farm).find(asset=>asset.id===loan.id)?.name;
    return card(posted,`<small>Balance ${coin(loan.balance)} · Next payment ${coin(Math.min(loan.balance,loan.payment))} · Day ${loan.due}</small>
     <small>${loan.overdue?"Overdue since Day "+loan.overdue+" · New credit paused":"Collateral stays in use"}</small>`,
     priced(farm,"payment",loan.id,"Pay installment",Math.min(loan.balance,loan.payment))+
     priced(farm,"settle",loan.id,"Pay balance",loan.balance)+
     (loan.overdue&&!loan.extended?button("restructure",loan.id,"Extend schedule"):""),loan.id);
   }).join("")||"<p>No open accounts.</p>"}
   <h3>Asset-backed financing</h3>${business.collateral(farm).map(({id})=>{
    const offer=business.financeQuote(farm,id);
    return card(offer.name,`<small>Receive ${coin(offer.principal)} · Interest ${offer.rate}% · Total ${coin(offer.total)}</small>
     <small>Up to ${coin(offer.payment)} at dawn on each of the next four days.</small>
     <small>Asset pledged until payoff. Missed payments restrict new credit. One extension available.</small>${checks(offer.checks)}`,
     priced(farm,"borrow",id,"Accept financing",0,offer.checks.filter(([,met])=>!met).map(([label])=>label)),id);
   }).join("")||"<p>Eligible collateral appears here after expansion.</p>"}
   <h3>Asset sales</h3>${["trailers","tractor","dairy","coop"].map(id=>{
    const sale=business.saleQuote(farm,id);
    if(!sale)return "";
    return card(sale.name,`<small>Original price ${coin(sale.original)} · Sale proceeds ${coin(sale.proceeds)}</small>
     <small>${sale.effect}</small>
     ${sale.payoff?`<small>Lien payoff ${coin(sale.payoff)} · Cash after payoff ${coin(Math.max(0,sale.net))}</small>`:""}
     ${sale.eligible?"":`<small>${sale.net<0?"Proceeds cannot cover the lien.":"Unload surplus cargo or wait for the current batch."}</small>`}`,
     button("sale",id,confirmSale===id?"Confirm sale":"Sell asset",!sale.eligible),id);
   }).join("")||"<p>No eligible assets to sell.</p>"}
   <h3>Insurance</h3>${Object.entries(business.POLICIES).map(([id,policy])=>{
    const current=farm.business.policies[id],family=policy.family||id,exposure=business.accidentExposure(farm,family);
    const activity={liability:"Customer and product-handling claims",equipment:"Workshop and dairy accidents",vehicle:"Delivery and cargo-body accidents"}[family];
    const recoverable=business.policyPayout(id,exposure.limit);
    return card(policy.name,`<small>${coin(policy.premium)} / day · Deductible ${coin(policy.deductible)} · Limit ${coin(policy.limit)} per claim</small>
     <small>${business.covered(farm,id)?"Covered today":current?.renew?"Waiting until dawn":"Inactive"} · ${activity}</small>
     ${family==="vehicle"?`<small>Loaded cargo value ${coin(exposure.cargo)}</small>`:""}
     ${exposure.limit?`<small>Estimated estate exposure up to ${coin(exposure.limit)} · Potential payout up to ${coin(recoverable)}${!business.covered(farm,id)&&policy.family?" · No active cover on this tier":""}</small>`:""}
     <small>Cover begins next active day. Routine wear, prior damage and prior incidents are excluded.</small>`,
     current?.renew?button("cancelPolicy",id,"Stop renewal"):priced(farm,"enroll",id,"Enroll "+coin(business.policyCost(farm,id)),business.policyCost(farm,id),business.policyBlockers(farm,id)),id);
   }).join("")}`;
 }
 function renderTerms(farm){
  const [action,id,blend]=target.split("|");
  const site=action==="fertilize"?null:ops.serviceInfo(farm,id);
  const dose=action==="fertilize"?ops.fertilizer(farm,Number(id),blend):null;
  const price=dose?.price??site?.[action];
  if(!price)return "<p>Choose an eligible expense.</p>";
  const offer=business.supplierQuote(farm,price);
  const title=site?.name||dose.name+" · "+rules.FIELDS[Number(id)].name;
  return card(title,`<small>Pay in full ${coin(price)}</small>
   <small>Deposit ${coin(offer.deposit)} · Total ${coin(offer.total)}</small>
   <small>Up to ${coin(offer.payment)} on each of the next three active days</small>
   <small>Work begins immediately. Missed payments pause new agreements.</small>${checks(offer.checks)}`,
   priced(farm,"terms",target,"Accept supplier terms",offer.deposit,[...(dose?.blockers||[]),...offer.checks.filter(([,met])=>!met).map(([label])=>label)])+button("alert","finance|","Other funding options")+
   (site&&business.canSuspend(id)?button("suspend",id,farm.business.suspended[id]?"Resume":"Pause operation"):""));
 }
 function shiftHoursCard(farm,site){
  const hours=ops.opening(farm,site),quote=ops.hoursQuote(farm,site);
  const label=site==="hauler"?"Hauling crew":"Field crew";
  const field=site==="hauler"?null:Number(site.slice(6));
  const details=quote?`<small>${[8,13][hours.level]} → ${[13,24][hours.level]} staffed hours a day with separate ${quote.shift.name.toLowerCase()} workers.</small>
   ${field!==null?`<small>Up to ${rules.harvestThroughput(farm,field)} produce per harvest action. Extra hours help when beds and crate space are available.</small>`:"<small>Extra loading hours help when a vehicle is parked at the field and has space.</small>"}
   ${quote.wages.map(row=>`<small>${safe(row.name)} · ${coin(row.hire)} to hire · ${coin(row.daily)} per shift</small>`).join("")}`:"";
  return card(label+" · "+hours.label,`<small>Now ${hours.shift.label} · ${hours.open?"Operating window":"Closed"}</small>`+details,
   (quote?priced(farm,"hours",site,"Open "+quote.label+" "+coin(quote.price),quote.price,quote.blockers):"")+
   button("alert","gaps|"+site,"Schedule and hire crew")+button("alert","coverage|"+site,"7-day coverage"),site+"-hours");
 }
 function renderFields(farm,scope){
  return rules.FIELDS.map(({name},index)=>{
   if(scope!==undefined&&scope!==index)return "";
   if(!rules.fieldOpened(farm,index))return "";
   const tier=rules.cultivation(farm,index),next=rules.nextCultivation(farm,index),irrigation=rules.cultivationIrrigation(farm,index);
   const active=farm.operations.fertilizer[index];
   const selected=ops.fertilizer(farm,index,farm.operations.fertilizerPreference);
   const blend=selected.remaining?(active.blend||"standard"):null;
   const activeDose=blend?ops.fertilizer(farm,index,blend):null;
   const crops=rules.previewCrops(farm,index);
   const rows=(before,after)=>crops.map(crop=>{
    const from=rules.cropPreview(farm,crop,index,before.blend,before.setup);
    const to=rules.cropPreview(farm,crop,index,after.blend,after.setup);
    const effects=change("Per bed",from.yield,to.yield)+change("Growing time",seconds(from.ms),seconds(to.ms));
    return effects?`<li><span>${resource(crop)} ${rules.CROPS[crop].name}</span><div>${effects}</div></li>`:"";
   }).join("");
   const list=rows=>rows?`<ul class="field-preview">${rows}</ul>`:"";
   const previewNotice=crops.length?"":"<small>Plant a crop or assign a planter to see its preview.</small>";
   const current={blend};
   const upgraded={blend,setup:{cultivationLevel:farm.cultivation[index]+1}};
   const workTimes=next?[["field","Field worker",farm.fieldWorkers[index]],["planter","Planter",farm.planters[index]],["relief","Relief worker",farm.relief[index]]]
    .filter(([, ,worker])=>worker.hired).map(([key,label])=>change(label+" pause after each action",
     seconds(ops.fieldWorkTiming(farm,key,index,tier.handling).rest),seconds(ops.fieldWorkTiming(farm,key,index,next.handling).rest))).join(""):"";
   const choices=`<label>Fertilizer <select data-fertilizer="${index}">${ops.FERTILIZER_TIERS.map(id=>{
    const spec=ops.FERTILIZERS[id],locked=farm.unlocked<spec.beds;
    return `<option value="${id}" ${id===selected.blend?"selected":""} ${locked?"disabled":""}>${spec.name}${locked?" · "+spec.beds+" beds":""}</option>`;
   }).join("")}</select></label>`;
   const specialties=()=>Object.entries(rules.SPECIALTIES).filter(([id])=>id!==farm.specialties[index]).map(([id,spec])=>{
    const effects=rows(current,{blend,setup:{specialty:id}});
    const scope=id==="organic"?"Approved Organic covers 10 more bed waterings per application":
     spec.crops.length?"Applies to "+spec.crops.map(crop=>rules.CROPS[crop].name.toLowerCase()).join(", "):"General-purpose field";
    return `<div class="field-specialty"><strong>${spec.name}</strong><small>${scope}</small>${list(effects)}
     ${priced(farm,"specialize",index+"|"+id,"Switch to "+spec.name+" "+coin(rules.SPECIALTY_PRICE),rules.SPECIALTY_PRICE)}</div>`;
   }).join("");
   const statusLabel=activeDose?`${active.organic&&!active.blend?"Approved Organic (legacy)":activeDose.name} · ${selected.remaining} doses left · Expires at dawn on Day ${selected.activeExpiresOn}`:"No fertilizer remaining";
   return `<article class="field-upgrade" data-item="${index}">
    <header><div><h3>${name}</h3><p>${tier.name}</p></div></header>
    <p class="field-status">${statusLabel}</p>
    ${lazyDetails("field-hours:"+index,"Staff shifts · "+ops.opening(farm,"field:"+index).label,()=>shiftHoursCard(farm,"field:"+index))}
    <small>Crop previews apply at the next watering. Growing and ready crops keep their yield and timing.</small>
    <section><h4>Cultivation</h4>${next?`<small>Preview keeps the current ${blend?activeDose?.name||"fertilizer":"no-fertilizer"} setup while comparing ${tier.name} → ${next.name}.</small>`+list(rows(current,upgraded))+previewNotice+workTimes+
     change("Harvest limit per worker action",tier.harvest||32,next.harvest||32)+
     change("Bed waterings per fertilizer application",selected.uses,ops.fertilizer(farm,index,selected.blend,farm.cultivation[index]+1).uses)+
     priced(farm,"cultivate",index,"Upgrade to "+next.name+" "+coin(next.price),next.price,rules.cultivationBlockers(farm,index)):
     "<small>Highest cultivation tier</small>"}
     ${irrigation?`<small>Installed: ${rules.irrigationTier(farm,index).name} · Required for ${next.name}: ${rules.IRRIGATION[irrigation.amount].name}</small>`+
      button("field-irrigation",index,"Open irrigation requirement"):""}
    </section>
    <section><h4>Irrigation</h4>${(()=>{
     const currentIrr=rules.irrigationTier(farm,index),nextIrr=rules.nextIrrigation(farm,index);
     const broken=Boolean(farm.irrigation[index]&&ops.condition(farm,"irrigation:"+index).broken);
     const blockers=!nextIrr?[]:[
      !rules.canUpgradeIrrigation(farm,index)?`Need ${coin(nextIrr.price+rules.seedReserve(farm))} (incl. seed reserve)`:"",
      broken?"Repair broken irrigation lines first":""
     ].filter(Boolean);
     return `<small>Current: ${currentIrr.name} · ${currentIrr.labor}</small>`+
      (nextIrr?change("Cycle rate",Math.round(currentIrr.rate*100)+"%",Math.round(nextIrr.rate*100)+"%")+
       priced(farm,"upgrade-irrigation",index,"Upgrade to "+nextIrr.name+" "+coin(nextIrr.price),nextIrr.price,blockers):
       "<small>Highest irrigation tier installed</small>");
    })()}
     ${farm.cultivation[index]>=2?lazyDetails("field-specialty:"+index,"Specialization · "+rules.SPECIALTIES[farm.specialties[index]].name,specialties):""}
    </section>
    <section><h4>Collection space</h4>${(()=>{
     const nextCrate=rules.nextCrateUpgrade(farm,index);
     return nextCrate?change("Produce capacity",rules.crateCapacity(farm,index),nextCrate.capacity)+
      priced(farm,"crate-upgrade",index,"Build "+(nextCrate.name||"larger crate")+" "+coin(nextCrate.price),nextCrate.price,
      farm.unlocked<(nextCrate.beds||0)?["Open "+nextCrate.beds+" beds"]:[]):"<small>Cold collection depot · "+rules.crateCapacity(farm,index)+" produce</small>";
    })()}</section>
    <section><h4>Fertilizer</h4>${choices}<small>Preview compares no fertilizer → ${safe(selected.name)} at the current ${safe(tier.name)} tier.</small>${list(rows({blend:null},{blend:selected.blend}))}${previewNotice}
     <small>${selected.uses} bed waterings · ${coin(Math.round(selected.price/selected.uses*100)/100)} per watering if all doses are used · Expires at dawn on Day ${selected.expiresOn}</small>
     ${priced(farm,"blend",index+"|"+selected.blend,"Apply "+selected.name+" "+coin(selected.price),selected.price,selected.blockers)}
     ${selected.blend==="organic"&&!production.certification(farm,"organic").active?secondary("standards|organic","Organic requirements"):""}
    </section>
    <footer>${farm.irrigation[index]?secondary("service|irrigation:"+index,"Irrigation service"):""}
     ${!selected.blockers.length&&farm.unlocked>=18?secondary("terms|fertilize|"+index+"|"+selected.blend,"See payment plan for "+selected.name):""}</footer>
   </article>`;
  }).join("");
 }
 function renderRental(farm){return renderTransport(farm);}
 function renderTransport(farm){
  const tractor=ops.tractor(farm),body=ops.cargoBody(farm),cargo=ops.CARGO_BODIES[farm.operations.cargoBody+1],active=ops.driverActive(farm),driver=farm.operations.driver;
  const motion=ops.tractorMotion(farm);
  const afterUpgrade=changes=>ops.tractorMotion({...farm,operations:{...farm.operations,...changes}});
  const rebuild=tractor.next===ops.UPGRADES.at(-1);
  const nextMotion=afterUpgrade({tractor:farm.operations.tractor+1,
   ...(rebuild?{equipment:{...farm.operations.equipment,tractor:{grade:ops.condition(farm,"tractor").grade}}}:{})});
  const cargoMotion=afterUpgrade({cargoBody:farm.operations.cargoBody+1});
  const travelImprovement=Math.round(100*(1-motion.travelSpeed/nextMotion.travelSpeed));
  const hired=active?ops.DRIVERS[driver.tier]||ops.DRIVERS.commercial:null;
  const usage=ops.driverUsage(farm);
  const options=(active?[driver.tier]:Object.keys(ops.DRIVERS)).map(id=>{
   const tier=ops.driverQuote(farm,id);
   return card(tier.name,`<small>${tier.capacity} per trip · up to ${tier.fields} field${tier.fields===1?"":"s"} per run</small>`,
    ops.SERVICE_HOURS.map(hours=>{
     const quote=ops.driverQuote(farm,id,hours);
     return priced(farm,"driver",id+"|"+hours,`${active?"Add ":"Book "}${hours}h ${coin(quote.price)}`,quote.price,
      farm.unlocked<tier.beds?[`Beds ${farm.unlocked} / ${tier.beds}`]:[]);
    }).join("")+`<small>Productive collection hours only · longer bookings include a discount</small>`,id);
  }).join("");
  const waiting=ops.driverQuote(farm,"local");
  const cargoRisk=business.accidentExposure(farm,"vehicle");
  const uninsured=farm.loaded>=80&&cargoRisk.limit&&!business.covered(farm,"vehicle")&&!business.covered(farm,"estate-vehicle");
  const queue=waiting.fieldStock.map(field=>field.name+" "+field.count).join(" · ");
  const carriers=rules.CARRIERS.map((carrier,id)=>rules.ownsCarrier(farm,id)?
   button("carrier",id,carrier.name+(farm.carrier===id?" · In use":!rules.carrierUsable(farm,id)?" · Unavailable":""),farm.carrier===id||!rules.carrierUsable(farm,id)):"").join("");
  const rental=ops.tractorRental(farm),minutes=rental?Math.ceil(rental.remaining*1440/rules.WORKER_DAY_MS):0;
  return (rental?card("Existing tractor rental",`<small>${minutes?`${Math.floor(minutes/60)}h ${minutes%60}m remaining`:rental.returning?"Expired · deliver or unload remaining cargo":"Rental ended"}</small>`,
   minutes&&farm.carrier!==4?button("carrier",4,"Use rented tractor",!rules.carrierUsable(farm,4)):""):"")+shiftHoursCard(farm,"hauler")+card("Owned transport",`<small>Using ${rules.CARRIERS[farm.carrier].name} · Capacity ${rules.capacity(farm)}</small>
   ${uninsured?`<small>Uninsured loaded cargo · ${coin(cargoRisk.cargo)} · ${button("alert","finance|estate-vehicle","View cover")}</small>`:""}
   ${farm.loaded>rules.capacity(farm)?`<small>Deliver the existing ${farm.loaded}-item load to the market before loading more.</small>`:""}`,
   carriers+(rules.ownsCarrier(farm,3)?button("alert","service|wheelbarrow","Wheelbarrow service"):""))+card("Crates waiting",`<small>${waiting.waiting} items · ${queue||"No fields queued"}</small>
   ${hired?`<small>${hired.name} · ${usage.status}</small>
    <small>Actual cargo capacity: ${ops.driverCapacity(farm,driver.tier)} items per trip · limited by available produce and receiving space</small>
    <small>${usage.purchased}h purchased · ${usage.used.toFixed(2)}h used · ${usage.remaining.toFixed(2)}h left</small>
    <small>${driver.trips||0} trips · About ${coin(ops.driverQuote(farm,driver.tier).hourly)} / productive hour</small>
    ${usage.needsExtension?button("end-driver","","End contract and forfeit "+usage.remaining.toFixed(2)+"h"):""}`:
    "<small>Unused hours carry forward. Collection starts during the 09:00–17:00 field shift.</small>"}`)+options+collectionHistory(farm)+
   (rules.ownsCarrier(farm,4)?card(tractor.name||"Farm tractor",tractor.next?`
     ${travelImprovement>0?`<small>${travelImprovement}% less time on the same route</small>`:""}
     ${change("Load animation",seconds(motion.loadAnimation),seconds(nextMotion.loadAnimation))}
     ${tractor.next.wear<tractor.wear?"<small>Less wear on long trips</small>":""}
     ${rebuild?"<small>Restores tractor condition to 100%</small>":""}`:"<small>Fully upgraded</small>",
    (tractor.next?priced(farm,"tractor","","Fit "+tractor.next.name+" "+coin(tractor.next.price),tractor.next.price):"")+
    secondary("service|tractor",tractor.broken?"Repair tractor":"Tractor service")+(farm.trailers?secondary("service|trailers","Trailer service"):""))+
    card("Cargo body",`<small>${body.name} · ${rules.capacity({...farm,carrier:4})} items with current trailers</small>
     ${cargo?change("Total capacity",rules.capacity({...farm,carrier:4}),rules.capacity({...farm,carrier:4,operations:{...farm.operations,cargoBody:farm.operations.cargoBody+1}}))+
      change("Load animation",seconds(motion.loadAnimation),seconds(cargoMotion.loadAnimation))+change("Trip wear multiplier",body.wear||1,cargo.wear||1):"<small>Fully upgraded</small>"}`,
     cargo?priced(farm,"cargoBody","",cargo.name+" "+coin(cargo.price),cargo.price,farm.unlocked<cargo.beds?[`Beds ${farm.unlocked} / ${cargo.beds}`]:[]):""):"");
 }
 function renderStandards(farm){
  const day=rules.dayNumber(farm.dayClock);
  return Object.keys(production.STANDARDS).map(id=>{
   const line=production.certification(farm,id);
   const example=id==="organic"?"strawberry":id==="range"?"eggs":"milk";
   const ordinary=production.unit(example),premium=production.proceeds(example,{[line.grade]:1});
   const tooEarly=line.until&&day<line.renewalDay;
   const phase=line.grace?`Certification expired · Grace ends Day ${line.graceDay}`:
    line.until>day?`Certified until Day ${line.until}${line.active?"":" · Production qualification paused"}`:
    line.until?"Certification expired":"New application";
   const rows=line.checks.map(([label,pass,progress],index)=>`<li data-met="${pass}">${pass?
    `<span>✓ ${label}</span><strong>${progress}</strong>`:
    button("standard-requirement",id+"|"+index,`○ ${label} · ${progress}${label==="Outdoor space"?" · Expand coop":""}`)}</li>`).join("");
   return card(line.name,`<small>${phase}</small>
    <ul class="standards-rows" aria-label="Application requirements">${rows}</ul>
    <small>${production.product(example).name} ${coin(ordinary)} → ${coin(premium)} · ${line.term} active days per inspection</small>
    <small>${line.products} · Buyer: ${line.buyer}</small>
    ${id==="organic"?"<small>Organic production needs approved fertilizer, qualifying feed and processed inputs, and active certification. Every bakery ingredient must qualify.</small>":""}`,
    tooEarly?`<small>Renewal opens Day ${line.renewalDay}</small>`:
    priced(farm,"certify",id,(line.until?"Renew":"Apply")+" "+coin(line.fee),line.fee,line.ready?[]:["Not eligible yet"]),id);
  }).join("");
 }
 function renderContracts(farm){
  const eligibility=production.contractEligibility(farm),{thresholds:t}=eligibility;
  const marks=(text,pass)=>`<small>${pass?"✓":"○"} ${text}</small>`;
  const history=eligibility.days.map(row=>`<small><b>Day ${row.day} · ${row.qualifies?"Qualified":"Did not qualify"}</b></small>`+
   marks("Revenue "+coin(row.revenue)+" / "+coin(t.revenue),row.revenue>=t.revenue)+
   marks("Net profit "+coin(row.net)+" / "+coin(t.net),row.net>=t.net)+
   marks("Active departments "+row.departments+" / "+t.departments,row.departments>=t.departments)+
   marks("Operational stress "+row.stress+" / maximum "+t.stress,row.stress<=t.stress)+marks(row.arrears?"Overdue payments":"No serious arrears",!row.arrears)).join("");
  const panel=card("Commercial buyer eligibility",marks("Beds "+farm.unlocked+" / "+t.beds,farm.unlocked>=t.beds)+
   marks("Reputation "+eligibility.reputation+" / "+eligibility.requiredReputation,eligibility.reputation>=eligibility.requiredReputation)+
   `<small>Active departments now ${eligibility.departments} · Completed contracts ${eligibility.done}</small>`+
   (eligibility.done?"<small>Returning buyers can offer contracts outside the qualifying-day window.</small>":
    marks("Recent qualifying days "+eligibility.qualifying+" / "+t.days,eligibility.pressure==="thriving")+
    marks("Completed days in window "+eligibility.days.length+" / "+t.window,eligibility.days.length>=t.window))+
   (eligibility.today<eligibility.nextDay?`<small>Next offers from Day ${eligibility.nextDay}</small>`:"")+
   `<details ${eligibility.ready?"":"open"}><summary>Last ${t.window} completed farm days</summary>${history||"<small>Completed days will appear here.</small>"}</details>`);
  const open=window.SunpatchMarket.openForTrade(farm),names={pantry:"Bakery pantry","pen:dairy":"Dairy","pen:coop":"Coop",reserve:"Reserve","juice-finished":"Juicery bottling rack","logistics-warehouse":"Dispatch warehouse"};
  return panel+production.contractOffers(farm).map(order=>{
   const lines=Object.keys(order.items).map(id=>{
    const {required,minimum,market,elsewhere,missing}=production.contractLine(farm,order,id),label=production.product(id).name;
    const hint=minimum==="certified"&&id==="milk"?"Certified dairy milk requires active Specialty dairy certification and wheat feed.":
     minimum==="certified"&&id==="eggs"?"Certified eggs require active Free-range certification and wheat feed.":"";
    return {missing,html:`<div class="workforce-slot"><strong>${resource(id)} ${label} · ${market.qualified} / ${required} · ${minimum} minimum</strong>
     <small>Market total ${market.total} · ${market.qualified} qualifying for delivery</small>
     ${elsewhere.filter(row=>row.total||id==="milk"||id==="eggs").map(row=>`<small>${names[row.location]} · ${row.qualified} qualifying</small>`+
      (missing&&row.qualified?button("contract-stock",id+"|"+row.location+"|"+order.key,"Move qualifying "+label.toLowerCase()+" to Market",
       !production.transferQuote(farm,id,row.location,"market",missing,minimum).count)+
       (!production.transferQuote(farm,id,row.location,"market",missing,minimum).count?"<small>Market has no free space for this product.</small>":""):"")).join("")}
     ${missing?`<small>${missing} more required in Market. ${hint}</small>`+(production.PRODUCTS[id]?.color?button("go-station","juicery|"+id,"Press "+safe(label.toLowerCase())):""):""}</div>`};
   });
   const outstanding=lines.some(line=>line.missing);
   const handmade=order.accepted&&outstanding?production.handcraftedContract(farm,order):null;
   return card(safe(order.name),`<small>Delivery before dawn Day ${order.due} · ${coin(order.reward)}</small>`+lines.map(line=>line.html).join(""),
    (order.accepted?button("contract","fulfil","Deliver order",!open||outstanding)+
     (handmade?button("contract","handcrafted|"+order.key,"Deliver with handcrafted lots · +"+coin(handmade.supplement),!open):"")+button("contract","cancel","Release order"):
     button("contract","accept|"+order.key,"Accept order",!open))+
    (open?"":"<small>Market closed. The next staffed opening is scheduled from 09:00.</small>"));
  }).join("");
 }
 let lastRefresh=-Infinity;
 let interactionUntil=0;
 function render(immediate=false){
  if(!dialog.open||decisionPending&&!immediate)return;
  const now=performance.now(),farm=getFarm();
  const clockNode=content.querySelector("[data-workforce-clock]");
  if(clockNode){
   const clock=ops.clock(farm),label=clock.text+" · "+clock.name+" shift";
   if(clockNode.textContent!==label)clockNode.textContent=label;
  }
  if(!immediate&&(pressedPointers.size||now<interactionUntil))return;
  if(!immediate&&now-lastRefresh<(tab==="requests"?5000:2000))return;
  lastRefresh=now;
  contextualRead(farm,()=>renderContent(farm));
 }
 function renderRegional(farm){
  const regional=rules.regional,state=farm.regional;
  if(!state.enabled)return card("Regional supply",
   "<small>Supply schools, hospitals, regional shops and neighbouring communities. Open 36 beds, build Orchard manor and Willow Lane, and upgrade Dispatch to tier 2.</small>",
   button("regional-open","","Open regional supply",!regional.ready(farm)),"regional-start");
  const line=(id,qty,grade="standard",progress="")=>"<small>"+safe(regional.name(id))+" · "+progress+qty+" · "+grade+"</small>";
  const order=state.active;
  const trips=ops.driverUsage(farm),driver=farm.operations.driver,book=!ops.driverActive(farm)||trips.needsExtension;
  const booking=book&&(trips.needsExtension?[driver.tier]:["estate","commercial"]).map(tier=>{
   const quote=ops.driverQuote(farm,tier,8);
   return priced(farm,"regional-driver",tier,safe(quote.name)+" · 8 hours · "+coin(quote.price),quote.price);
  }).join("");
  const review=card("Regional supply",
   `<small>Reputation ${state.reputation} / 100 · ${state.fulfilled} completed · ${state.missed} missed or released</small>
    <small>Community fund ${coin(state.fund)} · Contracts pay into the Willow Lane fund.</small>`,
   button("tab","communityDevelopment","Community projects"),"regional-status");
  const offers=regional.offers(farm);
  const shipments=order?card(regional.buyers[order.key].name,
   `<small>Deliver before Day ${order.due} · ${safe(trips.status)}</small>`+
   Object.entries(order.items).map(([id,qty])=>line(id,qty,order.grades[id],(order.shipped[id]||0)+" / ")).join("")+
   Object.entries(regional.cargo(farm)).map(([id,qty])=>`<small>In transit · ${qty} ${safe(regional.name(id))}</small>`).join("")+
   "<small>On-duty Dispatch staff load surplus onto the contracted tractor. Existing orders and reserved Pantry ingredients have priority.</small>"+
   (order.pantry?"<small>Unreserved Pantry surplus is enabled for this order.</small>":""),
   (booking||"")+
   (Object.keys(order.items).some(id=>bakery.INGREDIENTS[id])?button("regional-pantry","",order.pantry?"Keep all Pantry stock":"Allow unreserved Pantry surplus"):"")+
   button("regional-cancel","","Release commitment",Boolean(state.cargo.length)),"regional-active"):
   offers.map(offer=>card(regional.buyers[offer.key].name,
    `<small>Deliver before Day ${offer.due}</small>`+Object.entries(offer.items).map(([id,qty])=>line(id,qty,offer.grades[id])).join(""),
    button("regional-accept",offer.key,"Accept order"),"regional-offer:"+offer.key)).join("")||
    card("Next round of buyers",`<small>New offers from Day ${Math.max(1,(state.cycle+1)*4+1)}. Buyers return in four-day rounds.</small>`,"","regional-next");
  return review+shipments+card("Surplus and stock reserves",
   `<small>${state.planning?"Production follows confirmed demand, ingredient needs and stock reserves.":"Production follows the current department settings."}</small>`+
   lazyDetails("regional-stock","Manage surplus and reserves",()=>{
    const surplus=regional.surplus(farm),catalogue=regional.catalogue(farm);
    const ids=[...new Set([...surplus.map(row=>row.id),...Object.values(catalogue).flat(),...Object.keys(bakery.PROCESSING)])]
     .sort((a,b)=>regional.name(a).localeCompare(regional.name(b)));
    const options=ids.map(id=>`<option value="${safe(id)}">${safe(regional.name(id))}</option>`).join("");
    const foods=surplus.map(({id,count})=>`<option value="${safe(id)}">${safe(regional.name(id))} · ${count} available</option>`).join("");
    return `<div class="workforce-slot"><label>Product <select data-regional-product>${options}</select></label>
     <label>Retain units <input data-regional-reserve type="number" min="0" max="1200" value="${reserveValue(farm,ids[0])}"></label>`+
     button("regional-reserve","","Save reserve")+
     "</div>"+(foods?`<div class="workforce-slot"><label>Surplus food <select data-regional-food>${foods}</select></label>
      <label>Donation quantity <input data-regional-donation type="number" min="1" max="160" value="40"></label>`+
      button("regional-donate","","Donate to Willow Lane")+"</div>":"<small>No surplus food is available after confirmed commitments.</small>");
   }),
   button("regional-toggle","",state.planning?"Resume department targets":"Enable demand planning"),"regional-management")+
   lazyDetails("regional-ledger","Recent activity",()=>state.history.map(row=>`<small>Day ${row.day} · ${safe(row.text)}</small>`).join("")||"<small>No activity yet.</small>");
 }
 function renderCommunity(farm){
  const regional=rules.regional,state=farm.regional;
  if(!state.enabled)return card("Community projects","<small>Open regional supply to start the Willow Lane food programme and community projects.</small>",button("tab","regional","Open regional supply"),"community-intro");
  const supplies=(items,progress)=>Object.entries(items).map(([id,qty])=>
   `<small>${safe(regional.name(id))} · ${progress[id]||0} / ${qty}</small>`).join("");
  const programme=card("Willow Lane food programme",
   `<small>${state.served} / ${state.population} residents reached in the latest daily review · ${state.food} food units available</small>
    <small>${state.donated} units directly donated · ${coin(state.livingSavings)} saved by households</small>
    <small>Community fund ${coin(state.fund)} · ${coin(state.paid)} spent on projects and services</small>`,
   button("tab","regional","Manage food donations")+priced(farm,"regional-fund","","Contribute "+coin(10000),10000),"community-food");
  const event=regional.event(farm);
  return programme+Object.entries(regional.projects).map(([id,project])=>{
   const progress=regional.getStage(farm,id);
   return card(project.name,`<small>${safe(project.benefit)}</small>`+supplies(project.items,progress.items)+
    (progress.day?`<small>Completed on Day ${progress.day}</small>`:`<small>Completion requires ${coin(project.price)} from the community fund.</small>`),
    progress.day?"":button("regional-project",id,"Contribute supplies or complete project"),"community-project:"+id);
  }).join("")+card(event.name,
   "<small>Seasonal event supplies feed the community and improve regional reputation.</small>"+supplies(event.items,event.supplied),
   event.cycle<=state.lastEvent?status("Supplied"):button("regional-event","","Contribute event supplies"),"community-event");
 }
 function renderContent(farm){
  const local=/^field:\d+$/.test(target)||target==="hauler"||target.startsWith("civic:")||Object.hasOwn(ops.BUSINESS,target)?target:"";
  const views={workplace:renderWorkplace,overview:renderOverview,neighborhood:renderNeighborhood,residents:renderNeighborhood,laneBuildings:renderNeighborhood,laneDevelopment:renderDevelopment,
   personal:renderPersonalCoverage,logistics:renderLogistics,gaps:renderGaps,gap:renderGap,coverage:renderCoverage,reliefPool:renderReliefPool,fields:farm=>renderFields(farm,target!==""?Number(target):undefined),transport:renderTransport,rental:renderRental,finance:renderFinance,
   notifications:renderNotifications,incidents:renderIncidents,training:renderTraining,terms:renderTerms,standards:renderStandards,contracts:renderContracts,regional:renderRegional,communityDevelopment:renderCommunity,
   "report-feed":renderFeedReport,"report-stock":renderReportStock,reports:farm=>{
    const reports=ops.managerReports(farm,"",true);
    return (target&&!reports.some(entry=>entry.id===target)?"<p>The selected report has cleared.</p>":"")+
     (reports.map(entry=>managerReport(farm,entry)).join("")||"<p>No open manager reports.</p>");
   },
   workshops:farm=>Object.entries(nav.groups).map(([group,sites])=>`<h3>${group}</h3>`+sites.map(id=>{
    const site=nav.workplace(id),line=bakery.lineQuote(farm,id);
    const built=id==="restaurant"?farm.restaurant.built:!bakery.FACILITIES[id]||farm.bakery.factories[id].tier>0;
    return card(site.name,`<small>${built?safe(hoursSummary(farm,id)):"Available to build"}</small>`,
     (built?button("go-station",id,id==="logistics"?"Open Dispatch & Storage":"Open "+site.name):"")+
     button("department-staff",id,"Manage "+site.name)+
     (line?priced(farm,"factory-line",id,(id==="mill"?"Build line "+(bakery.grainLines(farm.bakery.factories.mill)+1):"Build second line")+" "+coin(line.price),line.price,line.blockers):""),id);
   }).join("")).join(""),
   customers:farm=>{
    const market=window.SunpatchMarket,quote=market.counterQuote(farm),staff=bakery.STAFF.marketAssistant;
    return card("Market customers",quote?
     `<small>Service counters 1 → 2. Each staffed counter can serve an order on its own timer.</small>
      <small>Additional attendant · ${coin(staff.hirePrice)} to recruit · ${coin(staff.dailyWage)} per day</small>`:
     "<small>Two counters installed. Each attendant can serve independently.</small>",
     (quote?priced(farm,"market-counter","","Build second counter "+coin(quote.price),quote.price,quote.blockers):
      button("department-staff","market","Staff the second counter"))+
     button("go-station","market","Open market")+button("go-station","bakery","Open bakery"));
   }};
  const html=["workforce","recruitment","requests","shifts"].includes(tab)?renderWorkforce(farm,tab==="workforce"?local:"",tab):
   views[tab]?views[tab](farm,tab):(tab==="service"&&target?[target]:Object.keys(ops.assets(farm))).map(id=>serviceCard(farm,id)).join("");
  const result=html||"<p>Equipment appears here after you buy it.</p>";
  if(result===previous)return;
  batchObserver.disconnect();
  previous=result;
  const patch=content.dataset.view===tab&&content.hasChildNodes();
  const active=document.activeElement,focus=patch&&content.contains(active)?{...active.dataset}:null;
  const template=document.createElement("template");
  template.innerHTML=result;
  if(patch){
   const top=content.scrollTop;
   syncStaffControls(content,template.content);
   if(top!==content.scrollTop)content.scrollTop=top;
  }else content.replaceChildren(template.content);
  content.dataset.view=tab;
  for(const more of content.querySelectorAll("[data-office-batch]"))batchObserver.observe(more);
  if(tab==="laneDevelopment")for(const input of content.querySelectorAll("[data-development]")){
   if(input.value!==development[input.dataset.development])input.value=development[input.dataset.development];
  }
  if(tab==="residents"&&residentSearch)content.querySelectorAll('details[data-item^="residence:"]').forEach(group=>group.open=true);
  for(const el of dialog.querySelectorAll("[data-op=tab]")){
   const pressed=String(el.dataset.value===(el.closest(".management-sections")?sectionFor(tab):tab));
   if(el.getAttribute("aria-pressed")!==pressed)el.setAttribute("aria-pressed",pressed);
  }
  if(focus&&!active.isConnected){
   const replacement=focus.fertilizer!==undefined?
    content.querySelector(`[data-fertilizer="${focus.fertilizer}"]`):
    [...content.querySelectorAll("button")].find(el=>el.dataset.op===focus.op&&el.dataset.value===focus.value);
   const cardKey=active.closest("[data-item]")?.dataset.item?.split("|")[0]||focus.value?.split("|")[0];
   const fallback=tab==="training"&&Array.from(content.querySelectorAll("button[data-value]")).find(button=>button.dataset.value==="training|"+cardKey);
   (replacement||fallback)?.focus?.({preventScroll:true});
  }
 }
 function select(next,id="",remember=true){
  if(remember&&(tab!==next||target!==id)){history.push({tab,id:target,scroll:content.scrollTop});if(history.length>20)history.shift();}
  if(next==="staff")next="workforce";
  if(next==="workforce"&&(tab!==next||target!==id))peopleLimit=pageSize;
  if(next!==tab||id!==target)candidateLimit=pageSize;
  if(id&&next==="workforce"){peopleFilter="";peopleSearch="";}
  if(next==="neighborhood"&&id&&id!=="district"){
   if(lane.homeInfo(getFarm(),id)||Object.hasOwn(lane.SERVICES,id))next="laneBuildings";
   else next="residents";
  }
  if(next==="residents"&&id){
   residentSearch="";
   const entry=lane.active(getFarm()).find(entry=>entry.id===id||entry.members.some(member=>member.id===id));
   if(entry){
    id=entry.id;
    expandedDetails.set(detailKey(id,"residence"),true);
   }
  }
  if(next==="coverage"&&id&&id!==target)coveragePlace="";
  if(next==="reliefPool"&&id)reliefSearch="";
  tab=next;target=id;
  dialog.dataset.managementSection=next==="requests"?"workforce":sectionFor(next);
  const section=sectionFor(tab),[label,views]=sections[section];
  const site=next==="workplace"?nav.workplace(id):null;
  dialog.querySelector("#operationsTitle").textContent=site?site.name+" management":next==="service"&&id?(ops.serviceInfo(getFarm(),id)?.name||"Farm")+" maintenance":next==="rental"?"Tractor rental":views[next]||label;
  dialog.querySelector(".office-back").innerHTML=history.length||externalBack?button("back","","← Back"):"";
  const subnav=dialog.querySelector(".management-subsections");
  if(subnav.dataset.section!==section){
   subnav.dataset.section=section;
   subnav.innerHTML=Object.entries(views).map(([view,name])=>button("tab",view,name)).join("");
  }
  confirmDismiss="";confirmSale="";previous="";
  if(target||remember)content.scrollTop=0;
  render(true);
  const card=target&&next!=="workplace"?content.querySelector('[data-item="'+CSS.escape(target)+'"]'):null;
  if(card){
   for(let parent=card.parentElement;parent&&parent!==content;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;
   card.scrollIntoView({block:"nearest"});
  }
  if(tab==="overview"){ops.readBriefing(getFarm(),ops.briefing(getFarm()));onChange();}
 }
 function open(next,id,hasOrigin=false){
  const dashboard=["overview","personal","gaps","finance"].includes(next);
  if(dialog.open){if(dashboard)select(next,id);return;}
  if(!dashboard&&document.querySelector("dialog[open]"))return;
  resetInput();history.length=0;externalBack=hasOrigin;dialog.querySelector(".office-menu").open=false;dialog.showModal();
  select(next,id??(next==="fields"?String(getField()):""),false);
 }
 dialog.addEventListener("close",()=>{
  if(!dialog.open){batchObserver.disconnect();content.replaceChildren();previous="";}
  onClose();
 });
 dialog.addEventListener("input",event=>{
  if(event.target.matches("[data-development-amount]")){
   developmentAmounts[development.mode]=event.target.value;developmentComplete=false;render(true);return;
  }
  if(event.target.matches("[data-notification-search]")){notificationSearch=event.target.value;render(true);return;}
  if(event.target.matches("[data-people-search]")){peopleSearch=event.target.value;peopleLimit=pageSize;render(true);return;}
  if(event.target.matches("[data-relief-search]")){reliefSearch=event.target.value;render(true);return;}
  if(event.target.matches("[data-resident-search]")){
   residentSearch=event.target.value;
   const farm=getFarm(),results=content.querySelector("[data-resident-results]");
   if(results)results.innerHTML=contextualRead(farm,()=>residentResults(farm,ops.roster(farm)));
   previous="";
  }
 });
 dialog.addEventListener("change",event=>{
  if(event.target.matches("[data-development]")){
   const {development:key}=event.target.dataset;
   development[key]=event.target.value;developmentComplete=false;
   if(key==="kind")development.target=development.kind==="quality"?"3":"4";
   render(true);return;
  }
  if(event.target.matches("[data-coverage-place],[data-coverage-shift],[data-coverage-missing],[data-coverage-day]")){
   if(event.target.matches("[data-coverage-place]")){coveragePlace=event.target.value;target="";}
   if(event.target.matches("[data-coverage-shift]"))coverageShift=event.target.value;
   if(event.target.matches("[data-coverage-missing]")){coverageMissing=event.target.checked;selectedShift="";}
   if(event.target.matches("[data-coverage-day]")){coverageDayOffset=Number(event.target.value);selectedShift="";}
   render(true);return;
  }
  if(event.target.matches("[data-academy-department]")){academyDepartment=event.target.value;academyCourse="";render(true);return;}
   if(event.target.matches("[data-academy-course]")){academyCourse=event.target.value;render(true);return;}
   if(event.target.matches("[data-people-filter]")){peopleFilter=event.target.value;peopleLimit=pageSize;render(true);return;}
  if(!event.target.matches("[data-fertilizer]"))return;
  const farm=getFarm(),id=event.target.value;
  if(!ops.FERTILIZER_TIERS.includes(id)||farm.unlocked<ops.FERTILIZERS[id].beds)return;
  farm.operations.fertilizerPreference=id;
  onChange();render(true);
 });
 function workforceAction(farm,op,value){
  let result;
  if(op==="agency-quick"||op==="agency-confirm"){
   const [ids,price]=value.split("#");
   result=ops.bookAgencyPlan(farm,ids.split(","),Number(price));
   if(result.ok){for(const id of ids.split(","))agencySelection.delete(id);agencyConfirmation=null;}
  }
  if(op==="development-confirm"&&!developmentComplete){
   result=lane.upgradeHomes(farm,developmentRequest(),developmentPreview);
   developmentComplete=result.ok;
  }
  if(op==="bulk-housing")result=lane.bulkMove(farm,value);
  if(op==="right-size-housing")result=lane.rightSizeHousing(farm,value);
  if(op==="home-move")result=lane.move(farm,...value.split("|"));
  if(op==="course")result=business.train(farm,value);
  if(op==="hours")result=ops.upgradeHours(farm,value);
  if(op==="market-counter")result=window.SunpatchMarket.expandCounter(farm);
  if(op==="overtime"){const [key,when]=value.split("|");result=ops.bookOvertime(farm,key,when==="tomorrow");}
  if(op==="cover"||op==="cover-dismiss"){
   const [key,index]=value.split("|");
   result=(op==="cover"?ops.hireCoverage:ops.dismissCoverage)(farm,key,Number(index));
  }
  if(op==="place-relief"){const [from,to]=value.split("|");result=ops.placeRelief(farm,from,to);}
  if(op==="employee-transfer"){const [key,to,confirmation]=value.split("|");result=ops.transferEmployee(farm,key,to,confirmation==="confirm");}
  if(op==="transfer-request")result=ops.decideRequest(farm,value,"approve","confirm");
  if(op==="develop")result=ops.startDevelopment(farm,...value.split("|"));
   if(op==="academy-enroll"){
    if(value!==academyCourse)return {ok:false,message:"Select the course again."};
    const plan=academyPlan(farm);
    if(!plan.selected.length)return {ok:false,message:"No eligible employees."};
    if(!affordable(farm,plan.total))return {ok:false,message:"Not enough gold for the selected enrollment."};
    let started=0;const failed=[];
    for(const {row,option} of plan.selected){const outcome=ops.startDevelopment(farm,row.key,option.kind,option.id);if(outcome.ok)started++;else failed.push(row.spec.name+": "+outcome.message);}
    return {ok:started>0,message:"Started "+started+" of "+plan.selected.length+" enrollments."+(failed.length?" "+failed.join("; "):"")};
   }
  if(op==="gap-train-all"){
   const [key,date,index]=value.split("|"),slot=ops.staffingSlot(farm,key,Number(date),Number(index));
   if(!slot||(slot.state!=="uncovered"&&!slot.relief))return {ok:false,message:"This shift no longer needs coverage."};
   const plan=gapTrainingPlan(farm,slot,ops.gapOptions(farm,slot,false)),ready=plan.filter(o=>o.course);
   const total=ready.reduce((sum,o)=>sum+o.course.price,0);
   if(!ready.length)return {ok:false,message:"No employees can start training now."};
   if(!affordable(farm,total))return {ok:false,message:"Not enough gold for all eligible training."};
   let started=0;
   for(const {row,course} of ready){if(ops.startDevelopment(farm,row.key,course.kind,course.id).ok)started++;}
   result={ok:started>0,message:`Training started for ${started} of ${plan.length} employees.${started<plan.length?" Others cannot start now.":""}`};
  }
  if(op==="schedule"){const [key,id]=value.split("|");result=ops.setSchedule(farm,key,id,ops.person(farm,key).scheduleOffset||0);}
  if(op==="schedule-stagger")result=ops.setSchedule(farm,value,ops.schedule(farm,value),((ops.person(farm,value).scheduleOffset||0)+1)%7);
  if(op==="community")result=lane.decideCommunity(farm,...value.split("|"));
  if(op==="vacancy-transfer"){
   const [from,to]=value.split("|");
   result=ops.vacancyTransfers(farm,to).some(row=>row.key===from)?ops.transferEmployee(farm,from,to,true):
    {ok:false,message:"This employee is needed at their current station or unavailable."};
  }
  if(op==="replace-cover")result=ops.assignOpenCover(farm,...value.split("|"));
  if(op==="skill"){
   const [employee,product,shift]=value.split("|");
   result=bakery.trainSkill(farm,employee,product,shift===undefined?undefined:Number(shift));
  }
  if(op==="workforce-request"){
   const [decision,...code]=value.split("|");
   result=ops.decideRequest(farm,code.join("|"),decision);
  }
  if(op==="leave-approve"){
   const [key,type,replacement]=value.split("|");
   result=ops.decideRequest(farm,key+"|"+type,"approve",replacement);
  }
  if(op==="role-train"){
   const [key,topic,shift]=value.split("|");
   result=ops.trainTopic(farm,key,topic,shift===undefined?undefined:Number(shift));
  }
  if(op==="personal")result=ops.personalCover(farm,value);
  if(op==="release-personal")result=ops.releasePersonal(farm,value);
  if(op==="manager-appoint")result=ops.appointManager(farm,...value.split("|"));
  if(op==="manager-release")result=ops.releaseManager(farm,value);
  if(op==="manager-train")result=ops.trainManager(farm,value);
  if(op==="recruit"){const [key,index,home,terms]=value.split("|");result=ops.recruit(farm,key,Number(index),home,terms);}
  if(op==="estate-request")result=ops.decideEstate(farm,...value.split("|"));
  if(op==="coverage-agency"){const [key,date]=value.split("|");result=ops.hireTemp(farm,key,0,false,Number(date));}
  if(op==="temp-hire"){const [key,index,date]=value.split("|");result=ops.hireTemp(farm,key,Number(index),false,date?Number(date):undefined);}
  if(op==="release-gap"){const [key,date,index]=value.split("|");result=ops.releaseGap(farm,key,Number(date),Number(index));}
  if(op==="book-gap"){const [key,date,index,person]=value.split("|");result=ops.assignGap(farm,key,Number(date),Number(index),person);}
  if(op==="manager-dismiss")result=ops.dismissReport(farm,value);
  if(op==="workforce-hire")result=ops.roster(farm).find(row=>row.key===value)?.hire();
  if(op==="workforce-dismiss"){
   if(confirmDismiss!==value){confirmDismiss=value;return {ok:false,message:"Press Dismiss again to confirm."};}
   confirmDismiss="";result=ops.roster(farm).find(row=>row.key===value)?.dismiss();
  }
  return result;
 }
 const syncStaffControls=polish.syncControls;
 const localRefresh=new WeakMap();
 function renderLocal(immediate=false){
  const now=performance.now();
  if(!immediate&&(decisionPending||pressedPointers.size||now<interactionUntil))return;
  const farm=getFarm();
  for(const host of document.querySelectorAll("dialog[open] [data-local-workforce]")){
   if(!host.dataset.localWorkforce||host.closest("[hidden]")||host.closest("details:not([open])"))continue;
   const clockNode=host.querySelector("[data-workforce-clock]");
   if(clockNode){
    const clock=ops.clock(farm),label=clock.text+" · "+clock.name+" shift";
    if(clockNode.textContent!==label)clockNode.textContent=label;
   }
   if(!immediate&&now-(localRefresh.get(host)??-Infinity)<2000)continue;
   localRefresh.set(host,now);
   const html=contextualRead(farm,()=>renderWorkforce(farm,host.dataset.localWorkforce));
   if(host.dataset.html===html)continue;
   const panel=host.closest(".bakery-panels, .inventory-scroll, #marketDialog"),top=panel?.scrollTop;
   const template=document.createElement("template");
   template.innerHTML=html;
   host.dataset.html=html;syncStaffControls(host,template.content);
   if(panel&&top!==panel.scrollTop)panel.scrollTop=top;
  }
 }
 const managing=target=>target instanceof Element&&target.closest(".operations-dialog, [data-local-workforce]");
 document.addEventListener("pointerdown",event=>{
  if(managing(event.target))pressedPointers.add(event.pointerId);
 },true);
 for(const type of ["pointerup","pointercancel"])document.addEventListener(type,event=>{
  if(pressedPointers.delete(event.pointerId))interactionUntil=performance.now()+300;
 },true);
 window.addEventListener("blur",()=>pressedPointers.clear());
 document.addEventListener("scroll",event=>{
  if(managing(event.target))interactionUntil=performance.now()+150;
 },true);
 document.addEventListener("toggle",event=>{
  const details=event.target;
  if(!details.isConnected||!details.closest("dialog[open]"))return;
  const key=details.dataset?.detailKey;
  if(key&&details.open!==(details.dataset.renderedOpen==="true")&&details.open!==expandedDetails.get(key)){
   expandedDetails.set(key,details.open);
   if(expandedDetails.size>512)expandedDetails.delete(expandedDetails.keys().next().value);
   if(dialog.contains(details)){if(!decisionPending)render(true);}
   else renderLocal(true);
  }
  if(details.open&&details.querySelector("[data-local-workforce]"))renderLocal(true);
 },true);
 const teamDialog=document.createElement("dialog");
 teamDialog.className="farm-dialog operations-dialog";
 teamDialog.setAttribute("aria-label","Facility staff training");
 document.body.append(teamDialog);
 let teamSite="",teamSignature="";
 function showTeamPlan(message=""){
  const farm=getFarm(),plan=ops.withRoster(farm,()=>ops.teamTrainingQuote(farm,teamSite));
  teamSignature=ops.teamTrainingSignature(plan);
  const name=ops.BUSINESS[teamSite]||(teamSite==="restaurant"?"Sunpatch Restaurant":teamSite);
  const funds=rules.affordability(farm,plan.price);
  window.SunpatchPolish.replaceDialogContent(teamDialog,`<header class="sunpatch-dialog-bar"><h2>Train All Staff · ${safe(name)}</h2>
   <button type="button" data-team-close aria-label="Close training">×</button></header>
   <div class="inventory-scroll">
   <p role="status">${safe(message)}</p>
   <p>${plan.workers.length} eligible employees · ${plan.courseCount} courses · ${coin(plan.price)} total</p>
   <p>Each qualification advances one level. Study takes place outside assigned shifts. Prerequisites must be completed before dependent products can be included.</p>
   ${plan.workers.length?`<details><summary>Included employees and courses</summary>${plan.workers.map(w=>
    `<p><strong>${safe(w.name)}${w.shift===undefined?"":" · "+safe(ops.SHIFTS[w.shift].name)}</strong> · ${coin(w.price)}<br>
     ${w.lessons.map(l=>safe(ops.SKILLS[l.id]||bakery.qualificationName(l.id))+" L"+l.level).join(" · ")}</p>`).join("")}</details>`:""}
   ${plan.excluded.length?`<details><summary>Skipped or deferred (${plan.excluded.length})</summary>
    ${plan.excluded.map(e=>`<p>${safe(e.name)} · ${safe(e.reason)}</p>`).join("")}</details>`:""}
   ${!funds.ok?`<p>${safe(funds.shortfall+" gold short")}</p>`:""}
   <button type="button" data-team-confirm ${!plan.workers.length||!funds.ok?"disabled":""}>Confirm training · ${coin(plan.price)}</button>
   <button type="button" data-team-close>Cancel</button></div>`);
 }
 document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-team-site]");
  if(!trigger)return;
  event.stopPropagation();
  teamSite=trigger.dataset.teamSite;showTeamPlan();
  if(!teamDialog.open)teamDialog.showModal();
 });
 teamDialog.addEventListener("click",event=>{
  if(event.target.closest("[data-team-close]")){teamDialog.close();return;}
  const confirm=event.target.closest("[data-team-confirm]");
  if(!confirm||confirm.disabled)return;
  confirm.disabled=true;
  const result=ops.withRoster(getFarm(),()=>ops.trainFacilityTeam(getFarm(),teamSite,teamSignature));
  if(result.ok){teamDialog.close();onChange(result);renderLocal(true);if(dialog.open)render(true);}
  else showTeamPlan(result.message);
 });
 document.addEventListener("click",event=>{
  const button=event.target.closest("[data-local-workforce] [data-op]");
  if(!button||button.disabled)return;
  event.stopPropagation();
  const {op,value}=button.dataset;
  if(op==="alert"){
   const [next,...parts]=value.split("|");
   const site=button.closest("[data-local-workforce]").dataset.localWorkforce;
   button.closest("dialog").close();onLocalOpen(site,next,parts.join("|"));return;
  }
  if(op==="tab"){const site=button.closest("[data-local-workforce]").dataset.localWorkforce;
   button.closest("dialog").close();onLocalOpen(site,value);return;}
  if(op==="training-license"){openTrainingLicense(value);return;}
  if(op==="workplace"){button.closest("dialog").close();onWorkplace(value);return;}
  if(op==="go-station"||op==="go-stock"||op==="department-staff"||op==="manager-requirement"){
   button.closest("dialog").close();
   if(op==="go-station"||op==="go-stock")onStation(value,op==="go-stock");
   else if(op==="department-staff")open("workplace",value);
   else openManagerRequirement(getFarm(),value);
   return;
  }
  if(decisionActions.has(op)){queueDecision(button,true);return;}
  const result=workforceAction(getFarm(),op,value);
  if(!result)return;
  if(result.ok)onChange(result);
  decisionFeedback(result);renderLocal(true);
 });
 function queueDecision(button,local=false){
  if(decisionPending)return;
  decisionPending=true;
  const {op,value}=button.dataset,farm=getFarm(),label=button.innerHTML;
  button.disabled=true;
  button.setAttribute("aria-busy","true");
  button.textContent="Processing…";
  // Give touch or keyboard input one paint before working on the farm.
  requestAnimationFrame(()=>setTimeout(()=>{
   try{
    const result=farm===getFarm()?workforceAction(farm,op,value):{ok:false,message:"The farm changed. Review the latest request."};
    if(!result)return;
    if(result.ok)onChange(result,{decision:true});
    decisionFeedback(result);
   }finally{
    decisionPending=false;
    if(button.isConnected){
     button.disabled=false;
     button.removeAttribute("aria-busy");
     button.innerHTML=label;
    }
    if(local)renderLocal(true);
    else render(true);
   }
  },0));
 }
 function decisionFeedback(result){
  const action=!result.ok?(result.shortfall?{label:"Open Finance",run:()=>open("finance")}:
   result.scheduling?{label:"Review staffing",run:()=>open("gaps")}:undefined):undefined;
  polish.actionFeedback(result,action);
 }
 function openTrainingLicense(value){
  const [key,id]=value.split("|");
  onRequirement({type:"recipeLicence",id,amount:1},{view:"office",tab:"training",id:key},bakery.qualificationName(id)+" license");
 }
 function openManagerRequirement(farm,id){
  const entry=ops.managerReports(farm,"",true).find(report=>report.id===id);
  if(!entry){render(true);return;}
  if(!entry.requirement||!onRequirement(entry.requirement,{view:"office",tab:"reports",id},ops.BUSINESS[entry.workplace]))
   select("report-stock",id);
 }
 dialog.addEventListener("click",event=>{
  const el=event.target.closest("[data-op]");
  if(!el||el.disabled)return;
  const {op,value}=el.dataset,farm=getFarm();
  if(op==="agency-select"||op==="agency-clear"||op==="agency-review"){
   if(op==="agency-select"){if(agencySelection.has(value))agencySelection.delete(value);else agencySelection.add(value);}
   if(op==="agency-clear")agencySelection.clear();
   agencyConfirmation=op==="agency-review"?value:null;
   render(true);return;
  }
  if(decisionActions.has(op)){queueDecision(el);return;}
  if(op==="close"){dialog.close();return;}
  if(op==="show-more"){expandList(value);return;}
  if(op==="artisan"){const origin=[tab,target];dialog.close();onArtisan(value,...origin);return;}
  if(op==="academy-view"){academyView=value;academyCourse="";render(true);return;}
   if(op==="academy-department"){academyDepartment=value;academyView="people";academyCourse="";render(true);return;}
   if(op==="academy-filter"){academyDepartment=value;academyCourse="";render(true);return;}
   if(op==="academy-family"){academyFamily=value;academyCourse="";render(true);return;}
   if(op==="academy-course"){academyCourse=value;render(true);return;}
   if(op==="academy-percent"){academyPercent=Number(value);render(true);return;}
   if(op==="tab"){select(value);return;}
  if(op==="field-planter"){dialog.close();onPlanter(Number(value));return;}
  if(op==="relief-reset"){preferredRelief="";render(true);return;}
  if(op==="relief-find"){
   preferredRelief=value;coveragePlace="";coverageShift="";coverageMissing=true;
   selectedShift="";select("coverage");return;
  }
  if(op==="shift-open"||op==="shift-jump"){
   if(tab!=="coverage")select("coverage");
   scheduleScroll=content.scrollTop;selectedShift=value;candidateLimit=pageSize;render(true);
   content.querySelector("#staffingShiftTitle")?.focus({preventScroll:true});
   content.querySelector(".shift-resolution")?.scrollIntoView({block:"start"});
   return;
  }
  if(op==="shift-close"){
   const previous=selectedShift;selectedShift="";render(true);content.scrollTop=scheduleScroll;
   [...content.querySelectorAll('[data-op="shift-open"]')].find(item=>item.dataset.value===previous)?.focus({preventScroll:true});
   return;
  }
  if(op==="back"){const last=history.pop();if(last){select(last.tab,last.id,false);content.scrollTop=last.scroll;}else if(externalBack)dialog.close();return;}
  if(op==="alert"){
   const [next,...parts]=value.split("|"),id=parts.join("|");
   if(next==="workplace"){dialog.close();onWorkplace(id);return;}
   select(next,id);return;
  }
  if(op==="workplace"){dialog.close();onWorkplace(value);return;}
  if(op==="go-station"||op==="go-stock"){
   const action=op==="go-stock"?"stock":"work",site=nav.workplace(value),destination=site?.[action];
   if(destination?.[0]==="office"){select(destination[1],destination[2]);return;}
   const origin=site&&(action==="stock"||tab==="reports"||tab==="workshops")?[tab,target]:null;
   dialog.close();onStation(value,action,origin);return;
  }
  if(op==="visit-transit"){dialog.close();onVisitTransit?.();return;}
  if(op==="transit-office"){dialog.close();onTransitOffice?.();return;}
  if(op==="visit-lane"){dialog.close();onVisitLane();return;}
  if(op==="department-staff"){select("workplace",value);return;}
  if(op==="workplace-link"){
   const [id,action]=value.split("|"),destination=nav.workplace(id)?.[action];
   if(destination?.[0]==="office"){select(destination[1],destination[2]);return;}
   dialog.close();onStation(id,action,[tab,target]);return;
  }
  if(op==="staffing-report"){
   const report=ops.managerReports(farm,"",true).find(item=>item.id===value);
   if(report){
    staffingReport={...report,shift:ops.clock(farm,report.since??farm.dayClock).index,label:report.kind==="staff"?"Staffing gap":"Operational report"};
    select("gaps","report:"+report.id);
   }else render(true);
   return;
  }
  if(op==="manager-requirement"){openManagerRequirement(farm,value);return;}
  if(op==="training-license"){openTrainingLicense(value);return;}
  if(op==="report-feed-crop"){
   const [id,crop]=value.split("|"),entry=ops.managerReports(farm,"",true).find(report=>report.id===id);
   const pen=entry&&ops.reportAction(farm,entry).pen;
   if(pen&&bakery.LIVESTOCK[pen].feed.includes(crop)){
    const amount=bakery.livestockInfo(farm,pen).feedCount;
    if(amount>bakery.feedStock(farm,crop))onRequirement({type:"resource",id:crop,from:"market",amount,feed:true},{view:"office",tab:"report-feed",id},bakery.LIVESTOCK[pen].label+" feed");
   }
   return;
  }
  if(op==="field-irrigation"){
   const field=Number(value),requirement=rules.cultivationIrrigation(farm,field);
   if(requirement)onRequirement(requirement,{view:"office",tab:"fields",id:value},rules.FIELDS[field].shortName+" irrigation");
   return;
  }
  if(op==="standard-requirement"){
   const [id,index]=value.split("|"),check=production.certification(farm,id).checks[index]?.[3];
   if(check)onRequirement(check,{view:"office",tab:"standards",id},production.certification(farm,id).name);
   return;
  }
  let result=workforceAction(farm,op,value);
  if(op==="notification-setting")result=rules.notifications.configure(farm,value);
  if(op==="economy-auto"){
   farm.economy.auto=!farm.economy.auto;
   result={ok:true,message:farm.economy.auto?"Automatic servicing enabled for administrators and paid managers.":"Automatic servicing paused."};
  }
  const regional=rules.regional;
  if(op==="regional-open")result=regional.activate(farm);
  if(op==="regional-accept")result=regional.accept(farm,Number(value));
  if(op==="regional-cancel")result=regional.cancel(farm);
  if(op==="regional-pantry")result=regional.allowPantry(farm);
  if(op==="regional-driver")result=ops.hireDriver(farm,value,8);
  if(op==="regional-toggle")result=regional.toggle(farm);
  if(op==="regional-fund")result=regional.fund(farm);
  if(op==="regional-project")result=regional.contribute(farm,value);
  if(op==="regional-event")result=regional.sponsor(farm);
  if(op==="regional-donate")result=regional.donate(farm,dialog.querySelector("[data-regional-food]")?.value,
   Number(dialog.querySelector("[data-regional-donation]")?.value));
  if(op==="regional-reserve")result=regional.reserve(farm,dialog.querySelector("[data-regional-product]")?.value,
   Number(dialog.querySelector("[data-regional-reserve]")?.value));
  if(op==="expand-relief")result=ops.expandRelief(farm);
  if(op==="relief-shift"){const [key,index]=value.split("|");result=ops.setReliefShift(farm,key,Number(index));}
  if(op==="relief-backup")result=ops.assignBackup(farm,...value.split("|"));
  if(op==="upgrade-factory")result=bakery.upgradeFactory(farm,value);
  if(op==="factory-line")result=bakery.expandLine(farm,value);
  if(op==="logistics-upgrade")result=logistics.upgrade(farm);
  if(op==="logistics-delegate")result=logistics.configure(farm,{[value]:!farm.logistics.delegation[value]});
  if(op==="logistics-policy")result=logistics.configure(farm,{[value]:!farm.logistics[value]});
  if(op==="logistics-transfer")result=production.transferLivestock(farm,...value.split("|"),1000000);
  if(op==="district-open")result=lane.buyDistrict(farm);
  if(op==="home-build")result=lane.buildHome(farm,value);
  if(op==="home-construct"){
   const input=dialog.querySelector(`[data-home-build-qty="${CSS.escape(value)}"]`);
   result=lane.constructHomes(farm,value,Number(input?.value));
   if(result.ok)homeQuantities.delete(value);
  }
  if(op==="development-percent"){
   developmentAmounts.percent=value;developmentComplete=false;
   content.querySelector("[data-development-amount]").value=value;
   render(true);return;
  }
  if(op==="development-plan"){developmentComplete=false;render(true);return;}


  if(op==="home-allowance")result=lane.allowance(farm,value);
  if(op==="service-build")result=lane.buildService(farm,value);
  if(op==="service-expand")result=lane.expandService(farm,value);
  if(op==="lane-admin")result=lane.hireAdministrator(farm);
  if(op==="service-fund")result=lane.fundService(farm,value);
  if(op==="borrow")result=business.borrow(farm,value);
  if(op==="payment"||op==="settle")result=business.payLoan(farm,value,op==="settle");
  if(op==="restructure")result=business.restructure(farm,value);
  if(op==="claim")result=business.claim(farm,value);
  if(op==="enroll")result=business.enroll(farm,value);
  if(op==="cancelPolicy")result=business.cancelPolicy(farm,value);
  if(op==="suspend")result=business.suspend(farm,value);
  if(op==="terms"){
   const [kind,id,blend]=value.split("|");
   result=kind==="fertilize"?ops.fertilize(farm,Number(id),"terms",blend):ops.service(farm,id,kind,"terms");
  }
  if(op==="resolution"){
   const [id,action,insured]=value.split("|");
   result=business.resolve(farm,id,action,insured==="insured");
  }
  if(op==="sale"){
   if(confirmSale!==value){confirmSale=value;polish.actionFeedback({ok:true,message:"Review the sale terms and confirm to proceed."});render(true);return;}
   confirmSale="";result=business.sellAsset(farm,value);
  }
  if(op==="certify")result=production.certify(farm,value);
  if(op==="contract")result=production.contract(farm,...value.split("|"));
  if(op==="contract-stock")result=production.moveContractStock(farm,...value.split("|"));
  if(op==="organic")result=ops.fertilize(farm,Number(value),"cash",true);
  if(op==="fertilize")result=ops.fertilize(farm,Number(value));
  if(op==="blend"){const [index,id]=value.split("|");result=ops.fertilize(farm,Number(index),"cash",id);}
  if(op==="cultivate")result=rules.improveCultivation(farm,Number(value));
  if(op==="upgrade-irrigation")result=rules.upgradeIrrigation(farm,Number(value));
  if(op==="crate-upgrade")result=rules.upgradeCrate(farm,Number(value));
  if(op==="specialize"){const [index,id]=value.split("|");result=rules.specialize(farm,Number(index),id);}
  if(op==="reserve-upgrade")result=production.upgradeReserve(farm);
  if(op==="auto-tractor-upgrade")result=rules.logistics.upgradeAutoTractor(farm);
  if(op==="auto-tractor-speed")result=rules.logistics.upgradeAutoTractorSpeed(farm);
  if(op==="cargoBody")result=ops.upgradeCargoBody(farm);
  if(op==="rent-tractor")result={ok:false,message:"Self-drive rentals are no longer offered. Book a collection contractor in Transport."};
  if(op==="driver"){const [id,hours]=value.split("|");result=ops.hireDriver(farm,id,Number(hours));}
  if(op==="end-driver")result=ops.endDriver(farm);
  if(op==="carrier")result=rules.selectCarrier(farm,Number(value));
  if(op==="tractor")result=ops.upgradeTractor(farm);
  if(["service","replace","upgrade"].includes(op))result=ops.service(farm,value,op);
  if(["hire","dismiss","train"].includes(op)){
   const row=ops.roster(farm).find(entry=>entry.key===value);
   if(!row)return;
   if(op==="dismiss"&&confirmDismiss!==value){confirmDismiss=value;polish.actionFeedback({ok:true,message:"Press Confirm dismissal to proceed."});render(true);return;}
   result=op==="train"?ops.train(farm,row):row[op]();
   confirmDismiss="";
  }
  if(!result)return;
  decisionFeedback(result);
  if(result.ok)onChange(result,{staffing:op==="book-gap"||op==="release-gap"});
  render(true);
 });
 return {open,render,renderLocal,isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchOperationsUI={mount,escape:safe};
})();

