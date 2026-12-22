/* The office and field notices share quotes from the business rules. */
(function(){
"use strict";
const rules=window.SunpatchSimple,ops=rules.operations,business=rules.business,production=rules.production;
const coin=amount=>window.SunpatchPolish.gold(amount).outerHTML;
const path="/games/sunpatch-simple/sprites/";
const atlas={
 expansion:{url:path+"expansion_frames.webp",width:1280,height:832},
 estate:{url:path+"estate_frames.webp",width:1280,height:704},
 carry:{url:path+"carry_frames.webp",width:2048,height:1320},
 farm:{url:"/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",width:768,height:1024}
};
const sprites={bakery:["expansion",0,0,320,320],dairy:["expansion",320,320,320,320],coop:["expansion",640,320,320,320],
 market:["expansion",640,0,320,320],trailers:["expansion",960,320,320,320],tractor:["carry",1110,264,356,177],
 mill:["estate",0,0,320,320],sugarworks:["estate",320,0,320,320],gristmill:["estate",640,0,320,320],
 creamery:["estate",960,0,320,320],house:["farm",0,0,256,256],irrigation:["farm",256,768,256,256]};
function sprite(id){
 const [kind,x,y,w,h]=sprites[id.split(":")[0]]||sprites.bakery;
 const {url,width,height}=atlas[kind],scale=78/Math.max(w,h);
 return `<span aria-hidden="true" class="business-sprite" style="width:${w*scale}px;height:${h*scale}px;background-image:url(${url});background-size:${width*scale}px ${height*scale}px;background-position:${-x*scale}px ${-y*scale}px"></span>`;
}
function mount({getFarm,onChange,onOpen,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog business-notice";
 dialog.setAttribute("aria-labelledby","businessNotice");
 document.body.append(dialog);
 let item=null,after=0;
 const safe=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
 const button=(id,label)=>`<button type="button" data-notice="${id}">${label}</button>`;
 function tick(farm,available,items=[]){
  if(!available||dialog.open||farm.dayClock<after)return;
  const asset=business.nextAlert(farm,true),report=business.nextIncident(farm),cert=production.nextCertificate(farm);
  const day=rules.dayNumber(farm.dayClock),journal=farm.operations.workforce.daily;
  const urgent=ops.unreadBriefing(farm,items).find(entry=>entry.rank===0&&!/^(service|incident):/.test(entry.key));
  const daily=journal.briefed!==day&&items.some(entry=>entry.rank<=1);
  if(!asset&&!report&&!cert&&!urgent&&!daily)return;
  item=asset&&asset.stage>=3?{asset}:report?.serious||report?.estate?{report}:urgent?{urgent}:cert?{cert}:
   asset&&(asset.stage>=2||!report)?{asset}:report?{report}:{daily:true};
  if(item.asset){
   const direct=rules.affordability(farm,asset.service).ok;
   const deal=business.supplierQuote(farm,asset.service);
   window.SunpatchPolish.replaceDialogContent(dialog,`<header class="business-header">${sprite(asset.id)}<div><h2 id="businessNotice" tabindex="-1">${asset.name}</h2>
    <strong>${asset.stage===3?"Breakdown risk":asset.label} · ${asset.condition}%</strong></div></header>
    <p><strong>${asset.issue}</strong></p><p>${asset.consequence} ${asset.downtime}</p>
    <div class="operations-summary"><div>${asset.broken?"Repair now":"Preventive service"} ${coin(asset.service)}</div>
     ${asset.broken?"":`<div>After failure ${coin(asset.repair)}</div>`}</div>
    <div class="dialog-actions">${direct?button("service",asset.broken?"Authorize repair":"Service now"):window.SunpatchPolish.blockerContent(farm,asset.service).outerHTML}
    ${deal.eligible?button("terms","Negotiate"):!direct?button("finance","Funding options"):""}
    ${button("inspect","Inspect equipment")}${button("remind","Remind me later")}${button("ignore","Ignore")}</div>`);
  }else if(item.cert){
   window.SunpatchPolish.replaceDialogContent(dialog,`<h2 id="businessNotice" tabindex="-1">${cert.name}</h2>
    <p>${cert.grace?"Renewal grace period":cert.active?"Renewal approaching":"Check compliance"} · Day ${cert.until}</p>
    <p>Inspection ${coin(cert.fee)} · +${Math.round((production.PREMIUM[cert.grade]-1)*100)}% · ${cert.buyer}</p>
    <ul class="business-checklist">${cert.checks.map(([label,met,progress])=>`<li>${met?"✓":"○"} ${label} · ${progress}</li>`).join("")}</ul>
    <div class="dialog-actions">${button("standards","Inspect & renew")}${button("ignore","Dismiss")}</div>`);
  }else if(item.urgent||item.daily){
   const issue=item.urgent,counts=[0,1].map(rank=>items.filter(entry=>entry.rank===rank).length);
   window.SunpatchPolish.replaceDialogContent(dialog,`<h2 id="businessNotice" tabindex="-1">${issue?safe(issue.title):"Day "+day+" · Farm briefing"}</h2>
    <p>${issue?safe(issue.detail):counts[0]+" urgent · "+counts[1]+" need action"}</p>
    ${issue&&Number.isFinite(issue.cost)?`<p>Next step ${coin(issue.cost)}</p>`:""}
    <div class="dialog-actions">${button("review",issue?safe(issue.action):"Open checklist")}
     ${button("ignore","Later")}</div>`);
  }else{
   window.SunpatchPolish.replaceDialogContent(dialog,`<h2 id="businessNotice" tabindex="-1">${report.serious||report.estate?"Major incident":"Incident report"}</h2>
    <p><strong>${report.department} · ${report.employee}</strong></p><p>${report.issue}</p>
    <p>Resolution cost ${coin(report.amount)}. No payment is due now. There is no forced collection. An open report reduces reputation by 4 starting Day ${report.reputationDay}.</p>
    <p>${report.directCover?`Deductible ${coin(report.deductible)} · Insurance ${coin(report.directCover)} · Your cost ${coin(report.net)}.`:report.covered?"Insurance applies subject to the deductible.":"No insurance applies."} ${report.offer?"Settlement available.":""}</p>
    <div class="dialog-actions">${button("incident","Review incident")}${button("ignore","Defer")}</div>`);
  }
  resetInput();dialog.showModal();dialog.querySelector("#businessNotice").focus();
 }
 function close(){
  if(dialog.open)dialog.close();
  item=null;
 }
 function act(action){
  if(!item)return;
  const farm=getFarm(),{asset,report,cert}=item;
  let next;
  if(item.urgent||item.daily){
   const journal=farm.operations.workforce.daily;
   if(item.urgent){
    journal.seen[item.urgent.key]=item.urgent.rank;
    if(action==="review")next=[item.urgent.tab,item.urgent.id];
   }else{
    journal.briefed=rules.dayNumber(farm.dayClock);
    if(action==="review")next=["overview"];
   }
  }else if(asset){
   if(action==="service"){
    const result=ops.service(farm,asset.id,"service");
    if(!result.ok)next=["terms","service|"+asset.id];
   }else{
    business.acknowledge(farm,asset.id,action==="remind"?"remind":action==="ignore"?"ignore":"inspect");
    if(action==="inspect")next=["service",asset.id];
    if(action==="terms"||action==="finance")next=["terms","service|"+asset.id];
   }
  }else if(cert){
   production.certNotice(farm,cert.id,cert.stage);
   if(action==="standards")next=["standards",cert.id];
  }else{
   business.seeIncident(farm,report.id);
   if(action==="incident")next=["incidents",String(report.id)];
  }
  after=farm.dayClock+(asset?90000:5000);
  close();onChange();
  if(next)onOpen(...next);
 }
 dialog.addEventListener("click",event=>{
  const action=event.target.closest("[data-notice]")?.dataset.notice;
  if(action)act(action);
 });
 dialog.addEventListener("cancel",event=>{event.preventDefault();act("ignore");});
 return {tick,isOpen:()=>dialog.open,close(){
  close();after=0;
 }};
}
window.SunpatchBusinessUI={mount,sprite};
})();
