/* The farmhouse operations book uses the existing farm dialogs for workplace details. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,ops=rules.operations;
const polish=window.SunpatchPolish,art=window.SunpatchEstateArt;
const tabs={overview:"Overview",staff:"Staff",fields:"Fields",transport:"Transport",service:"Service"};
const statusNames={working:"On shift",training:"Training",unpaid:"Off shift",available:"Vacancy",locked:"Locked"};
const coin=amount=>polish.gold(amount).outerHTML;
const resource=id=>art.icon(id,23)?.outerHTML||"";
function button(action,value,label,disabled=false){
 return `<button type="button" data-op="${action}" data-value="${value}" ${disabled?"disabled":""}>${label}</button>`;
}
function mount({getFarm,getField,onChange,onWorkplace,onClose,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog operations-dialog";
 dialog.setAttribute("aria-labelledby","operationsTitle");
 dialog.innerHTML=`<header class="bakery-heading"><h2 id="operationsTitle">Farm office</h2>
  <button autofocus type="button" data-op="close" aria-label="Close">×</button></header>
  <nav aria-label="Farm office">${Object.entries(tabs).map(([id,label])=>button("tab",id,label)).join("")}</nav>
  <section class="operations-content" aria-label="Farm operations"></section>
  <p class="bakery-notice" aria-live="polite"></p>`;
 document.body.append(dialog);
 const content=dialog.querySelector(".operations-content"),notice=dialog.querySelector("[aria-live]");
 let tab="overview",target="",previous="",confirmDismiss="",showVacancies=false;
 const affordable=(farm,cost)=>farm.coins>=cost+rules.seedReserve(farm);
 function status(label){return `<span class="operations-badge">${label}</span>`;}
 function card(title,details,actions="",id=""){
  return `<article class="operations-card" data-item="${id}"><div><strong>${title}</strong>${details}</div>
   ${actions?`<div class="operations-actions">${actions}</div>`:""}</article>`;
 }
 function serviceCard(farm,id){
  const site=ops.serviceInfo(farm,id);
  if(!site)return "";
  const severity=site.broken?"broken":site.condition<=35?"poor":site.condition<=60?"warning":"good";
  const explanation=site.broken?({coop:"Manual care is slower.",dairy:"Manual care is slower.",house:"Training takes longer.",
   market:"Market service is slower.",bakery:"Batches take longer."}[id]||
   (id.startsWith("irrigation:")?"Irrigation bonus paused.":id==="trailers"?"Wagons slow the tractor.":"Operation paused.")):
   site.condition<=35?"Efficiency reduced.":site.condition<=60?"Service due after regular use.":"";
  return card(site.name,`<div class="operations-state" data-condition="${severity}">${status(site.label)}
   <meter min="0" max="100" value="${site.condition}" aria-label="${site.name} condition"></meter></div>
   ${explanation?`<small>${explanation}</small>`:""}<small>Usage ${site.age} · Equipment grade ${site.grade+1}</small>`,
   button("service",id,(site.broken?"Repair":"Service")+" "+coin(site.service),site.condition===100||!affordable(farm,site.service))+
   button("replace",id,"Replace "+coin(site.replace),!site.age||!affordable(farm,site.replace))+
   (site.grade<2?button("upgrade",id,"Upgrade "+coin(site.upgrade),!affordable(farm,site.upgrade)):""),id);
 }
 function renderOverview(farm){
  const alerts=[];
  for(const site of Object.values(ops.assets(farm)).map(({id})=>ops.serviceInfo(farm,id))){
   if(site.condition<=60)alerts.push({rank:site.broken?0:1,label:site.name+" · "+site.label,tab:"service",id:site.id});
  }
  for(const id of ["dairy","coop","bakery"]){
   const {required,working}=bakery.staffing(farm,id);
   const label={dairy:"Dairy",coop:"Chicken coop",bakery:"Bakery"}[id];
   if(required>=2&&working<required)alerts.push({rank:2,label:label+" · "+(required-working)+" staff short",tab:"staff",
    id:"bakery:"+({dairy:"dairyHand",coop:"coopHand",bakery:"counter"}[id])});
   if(id!=="bakery"){
    const {tier,pen}=bakery.livestockInfo(farm,id);
    if(tier&&pen.stored>=tier.capacity*.8)alerts.push({rank:2,label:label+" · storage nearly full",tab:"workplace",id});
   }
  }
  for(const [id,{name}] of Object.entries(bakery.FACILITIES)){
   if(farm.bakery.factories[id].tier>=3&&
    (bakery.staffStatus(farm,"processor")!=="working"||
     bakery.PROCESSING[farm.bakery.staff.processor.assignment]?.facility!==id)){
    alerts.push({rank:2,label:name+" · operator improves speed",tab:"staff",id:"bakery:processor"});
   }
  }
  for(const [field,{shortName}] of rules.FIELDS.entries()){
   if(ops.fertilizer(farm,field).expired)alerts.push({rank:4,label:shortName+" · fertilizer spent",tab:"fields",id:String(field)});
  }
  for(const row of ops.roster(farm).filter(({worker})=>worker.hired)){
   const info=ops.payInfo(farm,row.key,row.spec.dailyWage);
   if(row.status==="unpaid")alerts.push({rank:2,label:row.spec.name+" · off shift",tab:"staff",id:row.key});
   if(info.raiseReady)alerts.push({rank:3,label:row.spec.name+" · raise next shift",tab:"staff",id:row.key});
  }
  alerts.sort((a,b)=>a.rank-b.rank);
  const {revenue=0,wages=0,expenses=0}=farm.ledger[rules.ledgerDay(farm)]||{};
  return `<div class="operations-summary"><div>Sales ${coin(revenue)}</div><div>Wages ${coin(wages)}</div>
   <div>Costs ${coin(expenses)}</div><div>Net ${coin(revenue-wages-expenses)}</div></div>
   <h3>Needs attention</h3>${alerts.length?alerts.map(({label,tab,id})=>
    button("alert",tab+"|"+id,"<span>"+label+"</span><span aria-hidden=true>›</span>")).join(""):"<p>Everything is running smoothly.</p>"}`;
 }
 function renderStaff(farm){
  const eligible=ops.roster(farm).filter(row=>row.status!=="locked"||row.worker.hired||row.key===target);
  const rows=eligible.filter(row=>row.key===target||row.worker.hired!==showVacancies);
  const vacancies=eligible.filter(row=>!row.worker.hired).length;
  return `<div class="operations-summary"><p class="bakery-band">${rules.housingUsed(farm)} / ${rules.housingCapacity(farm)} bunks used</p>
   ${button("vacancies","",showVacancies?"Show employees":"Vacancies · "+vacancies)}</div>`+
   (rows.length?"":`<p>${showVacancies?"No open roles.":"No employees hired yet."}</p>`)+
   rows.map(row=>{
    const {key,worker,spec,role,workplace,assignment}=row;
    const pay=ops.payInfo(farm,key,spec.dailyWage);
    const due=pay.raiseReady?"Next shift "+coin(pay.wage):pay.next?`Raised after ${pay.next} shifts ${coin(pay.nextWage)}`:"Top wage tier";
    const canAssign=key.startsWith("planter:")||["bakery:baker","bakery:processor"].includes(key);
    return card(spec.name,`<small>${role} · ${workplace}</small>${status(statusNames[row.status])}
     <small>${coin(worker.hired?pay.currentWage:spec.dailyWage)} / day ${worker.hired?` · ${pay.shifts} shifts · Training ${pay.trained}/2`:""}</small>
     ${worker.hired?`<small>${due}</small>`:""}${assignment.length?`<small>${assignment.map(resource).join("")}</small>`:""}`,
     worker.hired?
      (canAssign?button("workplace",key,"Assignment"): "")+
      (pay.trained<2?button("train",key,"Train "+coin(ops.trainingPrice(spec.dailyWage,pay.trained)),
       row.status!=="working"||!affordable(farm,ops.trainingPrice(spec.dailyWage,pay.trained))):"")+
      button("dismiss",key,confirmDismiss===key?"Confirm dismissal":"Dismiss"):
      button("hire",key,"Hire "+coin(spec.hirePrice+spec.dailyWage),row.status!=="available"||!affordable(farm,spec.hirePrice+spec.dailyWage)),key);
   }).join("");
 }
 function renderFields(farm){
  return rules.FIELDS.map(({shortName},index)=>{
   if(!rules.fieldOpened(farm,index))return "";
   const info=ops.fertilizer(farm,index);
   const message=info.remaining?`🌿 ${info.remaining} cycles · ${info.daysLeft}d`:info.expired?"Fertilizer spent":"Unfertilized";
   return card(shortName,`${status(message)}<small>20% faster growth · +1 per harvest</small>`,
    button("fertilize",index,"Fertilize "+coin(info.price),!info.available||info.remaining>0||!affordable(farm,info.price))+
    (farm.irrigation[index]?button("alert","service|irrigation:"+index,"Irrigation service"):""),String(index));
  }).join("");
 }
 function renderTransport(farm){
  const tractor=ops.tractor(farm),active=ops.driverActive(farm),driver=farm.operations.driver;
  return card("Tractor & driver",`<small>${active?(driver.field>=0?"Hauling from "+rules.FIELDS[driver.field].shortName:"Waiting for full or partial field crates"):"Delivers field crates to shared market stock."}</small>
   ${status(active?"On shift until dawn":"Day hire")}`,
   button("driver","","Hire "+coin(ops.DRIVER_PRICE),active||farm.unlocked<12||!affordable(farm,ops.DRIVER_PRICE)))+
   (farm.carrier===4?card(tractor.name||"Farm tractor",`<small>${tractor.next?.description||"Fully upgraded"}</small>`,
    (tractor.next?button("tractor","",tractor.next.name+" "+coin(tractor.next.price),!affordable(farm,tractor.next.price)):"")+
    button("alert","service|tractor","Tractor service")+(farm.trailers?button("alert","service|trailers","Trailer service"):"")):"");
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm();
  const views={overview:renderOverview,staff:renderStaff,fields:renderFields,transport:renderTransport};
  const html=views[tab]?views[tab](farm):Object.keys(ops.assets(farm)).map(id=>serviceCard(farm,id)).join("");
  const result=html||"<p>Equipment appears here after you buy it.</p>";
  if(result===previous)return;
  previous=result;
  const focus=content.contains(document.activeElement)?{...document.activeElement.dataset}:null;
  content.innerHTML=result;
  dialog.querySelectorAll("[data-op=tab]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.value===tab)));
  if(focus) [...content.querySelectorAll("button")].find(el=>el.dataset.op===focus.op&&el.dataset.value===focus.value)?.focus({preventScroll:true});
 }
 function select(next,id=""){
  tab=Object.hasOwn(tabs,next)?next:"overview";target=id;confirmDismiss="";previous="";
  if(tab==="staff")showVacancies=!ops.roster(getFarm()).some(row=>row.worker.hired);
  render();
  const card=[...content.querySelectorAll("[data-item]")].find(el=>el.dataset.item===target);
  if(card)card.scrollIntoView({block:"nearest"});
  else dialog.scrollTop=0;
 }
 function open(next,id){
  if(dialog.open||document.querySelector("dialog[open]"))return;
  resetInput();notice.textContent="";dialog.showModal();
  select(next,id??(next==="fields"?String(getField()):""));
 }
 dialog.addEventListener("close",onClose);
 dialog.addEventListener("click",event=>{
  const el=event.target.closest("[data-op]");
  if(!el||el.disabled)return;
  const {op,value}=el.dataset,farm=getFarm();
  if(op==="close"){dialog.close();return;}
  if(op==="tab"){select(value);return;}
  if(op==="vacancies"){showVacancies=!showVacancies;target="";render();return;}
  if(op==="alert"){
   const [next,id]=value.split("|");
   if(next==="workplace"){dialog.close();onWorkplace(id);return;}
   select(next,id);return;
  }
  if(op==="workplace"){dialog.close();onWorkplace(value);return;}
  let result;
  if(op==="fertilize")result=ops.fertilize(farm,Number(value));
  if(op==="driver")result=ops.hireDriver(farm);
  if(op==="tractor")result=ops.upgradeTractor(farm);
  if(["service","replace","upgrade"].includes(op))result=ops.service(farm,value,op);
  if(["hire","dismiss","train"].includes(op)){
   const row=ops.roster(farm).find(entry=>entry.key===value);
   if(!row)return;
   if(op==="dismiss"&&confirmDismiss!==value){confirmDismiss=value;render();return;}
   result=op==="train"?ops.train(farm,row):row[op]();
   confirmDismiss="";
  }
  if(!result)return;
  notice.textContent=result.message;
  if(result.ok)onChange(result);
  render();
 });
 return {open,render,isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchOperationsUI={mount};
})();
