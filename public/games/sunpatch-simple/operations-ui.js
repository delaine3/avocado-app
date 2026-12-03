/* The farmhouse operations book uses the existing farm dialogs for workplace details. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,ops=rules.operations;
const polish=window.SunpatchPolish,art=window.SunpatchEstateArt,business=rules.business,production=rules.production;
const tabs={overview:"Overview",staff:"Staff",fields:"Fields",transport:"Transport",service:"Service",finance:"Finance",contracts:"Commercial",standards:"Standards",incidents:"Incidents"};
const statusNames={working:"On shift",training:"Training",unpaid:"Off shift",available:"Vacancy",locked:"Locked"};
const coin=amount=>polish.gold(amount).outerHTML;
const resource=id=>art.icon(id,23)?.outerHTML||"";
const safe=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function button(action,value,label,disabled=false){
 return `<button type="button" data-op="${action}" data-value="${value}" ${disabled?"disabled":""}>${label}</button>`;
}
function mount({getFarm,getField,onChange,onWorkplace,onClose,onRequirement,resetInput}){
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
 let tab="overview",target="",previous="",confirmDismiss="",confirmSale="",showVacancies=false;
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
   ${site.condition<=60?`<small>${business.alertInfo(farm,id)?.issue||""}</small>`:""}
   ${explanation?`<small>${explanation}</small>`:""}<small>Usage ${site.age} · Equipment grade ${site.grade+1}</small>
   <small>Condition ${site.condition}% → 100% · One active day protected · Replacement resets usage</small>
   ${site.grade<2?`<small>Upgrade: wear factor ${Math.round(ops.WEAR_RATES[site.grade]*100)}% → ${Math.round(ops.WEAR_RATES[site.grade+1]*100)}% · Delay factor ${100-site.grade*8}% → ${92-site.grade*8}%</small>`:""}`,
   button("service",id,(site.broken?"Repair":"Service")+" "+coin(site.service),site.condition===100||!affordable(farm,site.service))+
   button("replace",id,"Replace "+coin(site.replace),!site.age||!affordable(farm,site.replace))+
   (site.grade<2?button("upgrade",id,"Upgrade "+coin(site.upgrade),!affordable(farm,site.upgrade)):"")+
   (site.condition<100?button("alert","terms|service|"+id,"Service terms"):"")+
   (site.age?button("alert","terms|replace|"+id,"Replacement terms"):"")+
   (business.canSuspend(id)?button("suspend",id,farm.business.suspended[id]?"Resume":"Pause operation"):""),id);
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
    !bakery.operator(farm,id)){
    alerts.push({rank:2,label:name+" · operator improves speed",tab:"staff",id:"bakery:"+(bakery.operatorIds().find(key=>bakery.STAFF[key].facility===id)||"processor")});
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
  for(const loan of farm.business.loans){
   if(loan.overdue||loan.due<=rules.dayNumber(farm.dayClock)+1)alerts.push({rank:loan.overdue?0:1,
    label:loan.overdue?"Payment overdue":"Payment due next day",tab:"finance",id:loan.id});
  }
  for(const report of farm.business.reports.filter(item=>!item.resolution))
   alerts.push({rank:report.serious?0:2,label:"Incident · "+business.incidentQuote(farm,report.id).department,tab:"incidents",id:String(report.id)});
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
    const skill=business.metrics(farm,key),canAssign=key.startsWith("planter:")||(key==="bakery:baker"||bakery.operatorIds().includes(key.slice(7)));
    return card(spec.name,`<small>${role} · ${workplace}</small>${status(statusNames[row.status])}
     <small>${coin(worker.hired?pay.currentWage:spec.dailyWage)} / day ${worker.hired?` · ${pay.shifts} shifts · Training ${pay.trained}/2`:""}</small>
     ${worker.hired?`<small>${due}</small><small>Work delay ${Math.round(skill.speed*100)}% · Exposure ${skill.risk} per task</small>`:""}${assignment.length?`<small>${assignment.map(resource).join("")}</small>`:""}`,
     worker.hired?
      (canAssign?button("workplace",key,"Assignment"): "")+
      button("alert","training|"+key,"Training")+
      (farmHistory(worker,key,farm)?button("alert","incidents|"+key,"History"):"")+
      button("dismiss",key,confirmDismiss===key?"Confirm dismissal":"Dismiss"):
      button("hire",key,"Hire "+coin(spec.hirePrice+spec.dailyWage),row.status!=="available"||!affordable(farm,spec.hirePrice+spec.dailyWage)),key);
   }).join("");
 }
 function farmHistory(worker,key,farm){
  return worker.hired&&farm.business.reports.some(report=>report.worker===key);
 }
 function checks(list){
  return `<details><summary>Eligibility</summary><ul class="business-checklist">${list.map(([label,met])=>
   `<li data-met="${met}">${met?"✓":"○"} ${label}</li>`).join("")}</ul></details>`;
 }
 function renderTraining(farm){
  const row=ops.roster(farm).find(row=>row.key===target);
  if(!row?.worker.hired)return "<p>Choose a hired employee.</p>";
  const wage=row.spec.dailyWage,pay=ops.payInfo(farm,row.key,wage);
  const {current,next,nextPractice,cost,duration}=business.courseInfo(farm,row.key,wage);
  const generalCost=ops.trainingPrice(wage,pay.trained),generalTime=Math.round(60000*ops.efficiency(farm,"house"));
  const role=business.role(row.key),baseDelay=ops.WORK_DELAYS[row.key.startsWith("relief:")?"relief":role];
  const effect={processor:"Machine settings and rework",baker:"Batch handling and food safety",counter:"Order packing",
   market:"Order service and accuracy",field:"Harvest handling",planter:"Seed handling",hauler:"Loading and crate handling",
   dairy:"Feed handling",coop:"Egg collection"}[role];
  const seconds=ms=>(ms/1000).toLocaleString(undefined,{maximumFractionDigits:2})+"s";
  return `<h3>${row.spec.name} · ${row.role}</h3>`+
   card("Work practice",`
    ${baseDelay?`<small>${seconds(baseDelay*current.speed)} → ${seconds(baseDelay*nextPractice.speed)} between work actions</small>`:""}
    <small>Routine error exposure ${current.risk} → ${nextPractice.risk} per task · ${seconds(generalTime)} off shift</small>`,
    button("train",row.key,"Train "+coin(generalCost),row.status!=="working"||pay.trained>=2||!affordable(farm,generalCost)))+
   card(current.course,`${effect?`<small>${effect}</small>`:""}<small>Routine error exposure per task ${current.risk} → ${next.risk}</small>
    ${current.foodRisk?`<small>Food-handling risk points per task ${current.foodRisk} → ${next.foodRisk}</small>`:""}
    <small>${seconds(duration)} off shift · Completed ${current.level}/2</small>`,
    button("course",row.key,"Train "+coin(cost),row.status!=="working"||current.level>=2||!affordable(farm,cost)));
 }
 function renderIncidents(farm){
  const reports=[...farm.business.reports].reverse().filter(report=>!target||/^\d+$/.test(target)||report.worker===target);
  return reports.length?reports.map(item=>{
   const report=business.incidentQuote(farm,item.id),id=String(report.id);
   const [action,label]=report.serious?["compensation","Pay compensation"]:
    ["market","counter"].includes(report.type)?["refund","Refund customer"]:["replace","Cover replacement"];
   const course=ops.roster(farm).find(row=>row.key===report.worker)?.worker.hired;
   return card(report.department+" · "+report.employee,`<small>Day ${report.day} · ${report.serious?"Serious food handling":"Operational error"}</small>
    <p>${report.issue} ${report.consequence}</p><small>Relevant training · ${report.course}</small>
    <small>${report.resolution?"Closed · "+report.resolution+" "+coin(report.paid):"Outstanding "+coin(report.amount)}
    ${report.claim?" · Reimbursed "+coin(report.claim):""}</small>`,
    (report.resolution?"":button("resolution",id+"|"+action,label+" "+coin(report.amount),!affordable(farm,report.amount))+
     (report.offer?button("resolution",id+"|settlement","Settle "+coin(report.offer),!affordable(farm,report.offer)):"")+
     (report.directCover?button("resolution",id+"|"+action+"|insured","Settle with cover "+coin(report.amount-report.directCover),
      !affordable(farm,report.amount-report.directCover)):"")+
     (!affordable(farm,report.amount)?button("alert","finance|","Funding options"):""))+
    (report.claimable?button("claim",id,"Claim "+coin(report.claimable)):"")+
    (course?button("alert","training|"+report.worker,"Training"):""),id);
  }).join(""):"<p>No incidents recorded.</p>";
 }
 function renderFinance(farm){
  const {by,ledger,wages,debt,bills,value,net,cashChange}=production.summary(farm);
  const revenueKeys=["market","bakery","wholesale","livestock","commercial","otherRevenue"];
  const expenseKeys=["wages","maintenance","repairs","fertilizer","supplies","training","premiums","repayments","supplier","incidents","otherExpense"];
  const breakdown={...by};
  breakdown.wages=ledger.wages;
  breakdown.otherRevenue=(by.otherRevenue||0)+Math.max(0,ledger.revenue-revenueKeys.reduce((sum,key)=>sum+(by[key]||0),0));
  breakdown.otherExpense=(by.otherExpense||0)+Math.max(0,ledger.expenses-expenseKeys.filter(key=>key!=="wages").reduce((sum,key)=>sum+(by[key]||0),0));
  const summary={Cash:farm.coins,"Today’s revenue":ledger.revenue,"Today’s expenses":ledger.expenses+ledger.wages,
   "Operating net":net,"Cash change":cashChange,"Inventory estimate":value,Debt:debt,"Bills by tomorrow":bills,"Daily payroll":wages};
  const panel=(label,keys)=>`<details><summary>${label}</summary><div class="operations-summary">${keys.map(key=>
   `<div>${production.CASH[key]} ${coin(breakdown[key]||0)}</div>`).join("")}</div></details>`;
  return `<h3>Day ${rules.dayNumber(farm.dayClock)} · Reputation ${business.score(farm)}/100</h3>
   <div class="operations-summary business-finance">${Object.entries(summary).map(([label,amount])=>`<div>${label} ${coin(amount)}</div>`).join("")}</div>
   ${panel("Revenue by source",revenueKeys)}${panel("Expenses by source",expenseKeys)}${panel("Financing and other cash",["finance","assetSales","claims"])}
   <h3>Recent transactions</h3><ul class="production-feed">${farm.production.cash.recent.slice(0,12).map(entry=>
    `<li><span>${resource(entry.product)}${safe(entry.label)} <small>· Day ${entry.day}</small></span>
    <strong>${entry.delta>0?"+":"−"} ${coin(Math.abs(entry.delta))}</strong></li>`).join("")||"<li>New transactions will appear here.</li>"}</ul>
   ${farm.production.cash.recent.length>12?`<details><summary>More transactions</summary><ul class="production-feed">${farm.production.cash.recent.slice(12).map(entry=>
    `<li><span>${resource(entry.product)}${safe(entry.label)} · Day ${entry.day}</span><strong>${entry.delta>0?"+":"−"} ${coin(Math.abs(entry.delta))}</strong></li>`).join("")}</ul></details>`:""}
   <details><summary>Daily history</summary>${Object.entries(farm.ledger).sort(([a],[b])=>rules.ledgerOrder(b)-rules.ledgerOrder(a)).map(([date,entry])=>
    `<small>${date.replace("day-","Day ")} · Sales ${coin(entry.revenue)} · Payroll ${coin(entry.wages)} · Expenses ${coin(entry.expenses)}</small>`).join("")}</details>
   <h3>Accounts</h3>${farm.business.loans.map(loan=>{
    const posted=loan.id==="supplier"?"Supplier account":business.collateral(farm).find(asset=>asset.id===loan.id)?.name;
    return card(posted,`<small>Balance ${coin(loan.balance)} · Next payment ${coin(Math.min(loan.balance,loan.payment))} · Day ${loan.due}</small>
     <small>${loan.overdue?"Overdue since Day "+loan.overdue+" · New credit paused":"Collateral stays in use"}</small>`,
     button("payment",loan.id,"Pay installment",!affordable(farm,Math.min(loan.balance,loan.payment)))+
     button("settle",loan.id,"Pay balance",!affordable(farm,loan.balance))+
     (loan.overdue&&!loan.extended?button("restructure",loan.id,"Extend schedule"):""),loan.id);
   }).join("")||"<p>No open accounts.</p>"}
   <h3>Asset-backed financing</h3>${business.collateral(farm).map(({id})=>{
    const offer=business.financeQuote(farm,id);
    return card(offer.name,`<small>Receive ${coin(offer.principal)} · Interest ${offer.rate}% · Total ${coin(offer.total)}</small>
     <small>Up to ${coin(offer.payment)} at dawn on each of the next four days.</small>
     <small>Asset pledged until payoff. Missed payments restrict new credit. One extension available.</small>${checks(offer.checks)}`,
     button("borrow",id,"Accept financing",!offer.eligible),id);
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
    const current=farm.business.policies[id];
    return card(policy.name,`<small>${coin(policy.premium)} / day · Deductible ${coin(policy.deductible)} · Limit ${coin(policy.limit)} per claim</small>
     <small>${business.covered(farm,id)?"Covered today":current?.renew?"Waiting until dawn":"Inactive"}. Covers eligible incidents during paid cover. Routine wear and prior incidents excluded.</small>`,
     current?.renew?button("cancelPolicy",id,"Stop renewal"):button("enroll",id,"Enroll",farm.unlocked<18||!affordable(farm,policy.premium)),id);
   }).join("")}`;
 }
 function renderTerms(farm){
  const [action,id]=target.split("|");
  const site=action==="fertilize"?null:ops.serviceInfo(farm,id);
  const price=action==="fertilize"?ops.fertilizer(farm,Number(id)).price:site?.[action];
  if(!price)return "<p>Choose an eligible expense.</p>";
  const offer=business.supplierQuote(farm,price);
  const title=site?.name||"Field fertilizer";
  return card(title,`<small>Standard price ${coin(price)}</small>
   <small>Deposit ${coin(offer.deposit)} · Total ${coin(offer.total)}</small>
   <small>Up to ${coin(offer.payment)} on each of the next three active days</small>
   <small>Work begins immediately. Missed payments pause new agreements.</small>${checks(offer.checks)}`,
   button("terms",target,"Accept supplier terms",!offer.eligible)+button("alert","finance|","Other funding options")+
   (site&&business.canSuspend(id)?button("suspend",id,farm.business.suspended[id]?"Resume":"Pause operation"):""));
 }
 function renderFields(farm){
  return rules.FIELDS.map(({shortName},index)=>{
   if(!rules.fieldOpened(farm,index))return "";
   const info=ops.fertilizer(farm,index);
   const message=info.remaining?`${farm.operations.fertilizer[index]?.organic?"Organic":"🌿"} ${info.remaining} cycles · ${info.daysLeft}d`:info.expired?"Fertilizer spent":"Unfertilized";
   const approved=ops.fertilizer(farm,index,true);
   const growing=[...new Set(farm.plots.slice(rules.FIELDS[index].start,rules.FIELDS[index].start+rules.STARTER_TOTAL)
    .filter(plot=>plot.phase!=="empty").map(plot=>plot.crop))];
   const crops=rules.fieldPlan(farm,index).length?rules.fieldPlan(farm,index):growing.length?growing:["carrot"];
   const values=crops.map(id=>`<small>${resource(id)} ${rules.CROPS[id].name} · Standard ${coin(production.proceeds(id,{standard:1}))}
    → Premium ${coin(production.proceeds(id,{premium:1}))} → Organic ${coin(production.proceeds(id,{organic:1}))}</small>`).join("");
   return card(shortName,`${status(message)}<small>Both doses: 20% faster growth · +1 per harvest</small>
    <small>Standard ${coin(info.price)} → Premium grade · Approved ${coin(approved.price)} → Organic grade with active certification</small>
    <small>Approved fertilizer buys organic qualification and sale grade. Growth and yield are the same.</small>${values}`,
    button("fertilize",index,"Fertilize "+coin(info.price),!info.available||info.remaining>0||!affordable(farm,info.price))+
    (production.certification(farm,"organic").active?button("organic",index,"Approved fertilizer "+coin(ops.fertilizer(farm,index,true).price),
     !info.available||info.remaining>0||!affordable(farm,ops.fertilizer(farm,index,true).price)):button("alert","standards|organic","Organic requirements"))+
    (farm.irrigation[index]?button("alert","service|irrigation:"+index,"Irrigation service"):"")+
    (info.available&&!info.remaining&&farm.unlocked>=18?button("alert","terms|fertilize|"+index,"Supplier terms"):""),String(index));
  }).join("");
 }
 function renderTransport(farm){
  const tractor=ops.tractor(farm),active=ops.driverActive(farm),driver=farm.operations.driver;
  const hired=active?ops.DRIVERS[driver.tier]||ops.DRIVERS.commercial:null;
  const options=Object.keys(ops.DRIVERS).map(id=>{
   const tier=ops.driverQuote(farm,id);
   return card(tier.name,`<small>${tier.capacity} per trip · ${tier.travel/1000}s transport · up to ${tier.fields} field${tier.fields===1?"":"s"}</small>
    <small>${tier.trips} possible trips today · up to ${tier.throughput} produce</small>`,
    button("driver",id,"Hire "+coin(tier.price),active||!tier.trips||farm.unlocked<tier.beds||!affordable(farm,tier.price)),id);
  }).join("");
  const waiting=ops.driverQuote(farm,"local");
  const queue=waiting.fieldStock.map(field=>field.name+" "+field.count).join(" · ");
  const carriers=rules.CARRIERS.map((carrier,id)=>rules.ownsCarrier(farm,id)?
   button("carrier",id,carrier.name+(farm.carrier===id?" · In use":!rules.carrierUsable(farm,id)?" · Unavailable":""),farm.carrier===id||!rules.carrierUsable(farm,id)):"").join("");
  return card("Owned transport",`<small>Using ${rules.CARRIERS[farm.carrier].name} · Capacity ${rules.capacity(farm)}</small>
   ${farm.loaded>rules.capacity(farm)?`<small>Deliver the existing ${farm.loaded}-item load to the market before loading more.</small>`:""}`,
   carriers+(rules.ownsCarrier(farm,3)?button("alert","service|wheelbarrow","Wheelbarrow service"):""))+card("Crates waiting",`<small>${waiting.waiting} items · ${queue||"No fields queued"}</small>
   ${hired?`<small>${hired.name} · ${driver.trips||0} trips completed · on shift until dawn</small>`:"<small>Daily contracts end at dawn.</small>"}`)+options+
   (rules.ownsCarrier(farm,4)?card(tractor.name||"Farm tractor",tractor.next?`<small>${tractor.next.description}</small>
     <small>Travel speed ${tractor.speed}× → ${tractor.next.speed}× · Loading time ${tractor.loading}× → ${tractor.next.loading}×</small>
     <small>Wear per trip ${tractor.wear}× → ${tractor.next.wear}× · Tractor capacity stays ${rules.capacity({...farm,carrier:4})}</small>`:"<small>Fully upgraded</small>",
    (tractor.next?button("tractor","",tractor.next.name+" "+coin(tractor.next.price),!affordable(farm,tractor.next.price)):"")+
    button("alert","service|tractor",tractor.broken?"Repair tractor":"Tractor service")+(farm.trailers?button("alert","service|trailers","Trailer service"):"")):"");
 }
 const standardsRoutes={
  organic:[{type:"beds",amount:18},{type:"irrigation",amount:1}],
  range:[{type:"building",id:"coop",amount:3},{type:"condition",id:"coop",amount:75}],
  dairy:[{type:"building",id:"dairy",amount:4},{type:"trainedDairy",id:"bakery:dairy",amount:1},{type:"condition",id:"dairy",amount:80}]
 };
 function renderStandards(farm){
  return Object.keys(production.STANDARDS).map(id=>{
   const line=production.certification(farm,id);
   const example=id==="organic"?"strawberry":id==="range"?"eggs":"milk";
   const ordinary=production.unit(example),premium=production.proceeds(example,{[line.grade]:1});
   return card(line.name,`<small>${line.active?"Certified until Day "+line.until:line.grace?"Renewal grace · output qualification paused":line.until?"Certification inactive":"Application available"}</small>
    <small>${line.products} · Buyer: ${line.buyer}</small>
    <small>${production.product(example).name} ${coin(ordinary)} → ${coin(premium)} · ${line.term} active days per inspection</small>
    <small>${id==="organic"?"Approved fertilizer costs 55% more. Animals need organic feed. All bakery inputs must qualify.":
     id==="range"?"Wheat feed. Stocking limit 70% to qualify.":"Wheat feed, trained staff and maintained equipment."}</small>${checks(line.checks)}<div class="dialog-actions">${line.checks.map(([label,pass],index)=>!pass&&standardsRoutes[id]?.[index]?button("standard-requirement",id+"|"+index,label):"").join("")}</div>`,
    button("certify",id,(line.until?"Renew":"Apply")+" "+coin(line.fee),!line.canRenew||!affordable(farm,line.fee)),id);
  }).join("");
 }
 function renderContracts(farm){
  const offers=production.contractOffers(farm);
  const done=farm.production.commercial.done;
  if(!offers.length)return card("Commercial buyers",`<small>Completed ${done} · Reputation ${business.score(farm)}/100</small>
   <small>Qualify with 24 beds, reputation 60+, and sustained profitable trading across at least three departments.</small>`);
  return offers.map(order=>{
  const lines=Object.entries(order.items).map(([id,qty])=>{
   const minimum=production.contractGrades(order,id),stock=production.sum(production.allocate(production.grades(farm,"market",id),qty,minimum));
   return `<small>${resource(id)} ${production.product(id).name} · ${stock}/${qty} · ${minimum}</small>`;
  }).join("");
  return card(safe(order.name),`<small>Delivery before dawn Day ${order.due} · ${coin(order.reward)}</small>${lines}`,
   order.accepted?button("contract","fulfil","Deliver order")+button("contract","cancel","Release order"):button("contract","accept|"+order.key,"Accept order"));
  }).join("");
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm();
  const views={overview:renderOverview,staff:renderStaff,fields:renderFields,transport:renderTransport,finance:renderFinance,incidents:renderIncidents,training:renderTraining,terms:renderTerms,standards:renderStandards,contracts:renderContracts};
  const html=views[tab]?views[tab](farm):Object.keys(ops.assets(farm)).map(id=>serviceCard(farm,id)).join("");
  const result=html||"<p>Equipment appears here after you buy it.</p>";
  if(result===previous)return;
  previous=result;
  const focus=content.contains(document.activeElement)?{...document.activeElement.dataset}:null;
  const expanded=content.dataset.view===tab?Array.from(content.querySelectorAll("details"),el=>el.open):[];
  content.dataset.view=tab;
  content.innerHTML=result;
  content.querySelectorAll("details").forEach((el,index)=>{if(expanded[index])el.open=true;});
  dialog.querySelectorAll("[data-op=tab]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.value===tab)));
  if(focus) [...content.querySelectorAll("button")].find(el=>el.dataset.op===focus.op&&el.dataset.value===focus.value)?.focus({preventScroll:true});
 }
 function select(next,id=""){
  tab=Object.hasOwn(tabs,next)||["training","terms"].includes(next)?next:"overview";target=id;confirmDismiss="";confirmSale="";previous="";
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
   const [next,...parts]=value.split("|"),id=parts.join("|");
   if(next==="workplace"){dialog.close();onWorkplace(id);return;}
   select(next,id);return;
  }
  if(op==="workplace"){dialog.close();onWorkplace(value);return;}
  if(op==="standard-requirement"){
   const [id,index]=value.split("|"),check=standardsRoutes[id]?.[index];
   if(check)onRequirement(check,{view:"office",tab:"standards",id},production.certification(farm,id).name);
   return;
  }
  let result;
  if(op==="borrow")result=business.borrow(farm,value);
  if(op==="payment"||op==="settle")result=business.payLoan(farm,value,op==="settle");
  if(op==="restructure")result=business.restructure(farm,value);
  if(op==="claim")result=business.claim(farm,value);
  if(op==="enroll")result=business.enroll(farm,value);
  if(op==="cancelPolicy")result=business.cancelPolicy(farm,value);
  if(op==="course")result=business.train(farm,value);
  if(op==="suspend")result=business.suspend(farm,value);
  if(op==="terms"){
   const [kind,id]=value.split("|");
   result=kind==="fertilize"?ops.fertilize(farm,Number(id),"terms"):ops.service(farm,id,kind,"terms");
  }
  if(op==="resolution"){
   const [id,action,insured]=value.split("|");
   result=business.resolve(farm,id,action,insured==="insured");
  }
  if(op==="sale"){
   if(confirmSale!==value){confirmSale=value;render();return;}
   confirmSale="";result=business.sellAsset(farm,value);
  }
  if(op==="certify")result=production.certify(farm,value);
  if(op==="contract")result=production.contract(farm,...value.split("|"));
  if(op==="organic")result=ops.fertilize(farm,Number(value),"cash",true);
  if(op==="fertilize")result=ops.fertilize(farm,Number(value));
  if(op==="driver")result=ops.hireDriver(farm,value);
  if(op==="carrier")result=rules.selectCarrier(farm,Number(value));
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
