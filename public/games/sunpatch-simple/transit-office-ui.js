(function(root){
"use strict";
// Business management is available from Willow Lane's operations menu.
function mount({getFarm,onChange,onStaff}){
 const rules=root.SunpatchSimple,T=rules.transit,{VEHICLES,BUILDS,STAFF}=root.SunpatchTransit;
 const scene=document.createElement("section");
 scene.className="transit-business";scene.hidden=true;
 scene.setAttribute("aria-label","Willow Lane Transit office");
 scene.innerHTML='<header class="transit-header"><button data-action="close">← Back</button><h2>Willow Lane Transit</h2><span data-wallet></span></header><main class="transit-main"></main><div class="transit-note" role="status"></div>';
 document.body.append(scene);
 const main=scene.querySelector("main"),note=scene.querySelector(".transit-note");
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const btn=(action,label,id="",off=false)=>`<button type="button" data-action="${action}" data-id="${esc(id)}" ${off?"disabled":""}>${esc(label)}</button>`;
 const gold=value=>value.toLocaleString()+" gold";
 let confirm=null,key="";
 function office(f){
  const s=f.transit,installed=T.level(f,"depot"),stats=s.stats;
  const infra=Object.entries(BUILDS).map(([id,spec])=>{
   const q=T.buildQuote(f,id),owned=T.level(f,id);
   if(!installed&&id!=="depot")return "";
   return `<article><strong>${spec.label}</strong><small>${owned?"Level "+owned:"Available plot"}</small>
    ${q?btn("build",(confirm==="build:"+id?"Confirm · ":owned?"Expand · ":"Build · ")+gold(q.price),id,Boolean(q.blockers.length)):""}
    ${q?.blockers.length?`<small>${esc(q.blockers.join(" · "))}</small>`:""}</article>`;
  }).join("");
  const fleet=s.fleet.map(v=>{
   const spec=VEHICLES[v.type];
   return `<article><strong>${spec.label} ${v.id}</strong><small>${spec.seats} seats · ${v.condition}% condition${v.upgrade?" · Tune "+v.upgrade:""}</small>
    ${["repair","tune","replace","retire"].map(action=>{
     const price=T.vehicleQuote(f,v.id,action);
     return price===null?"":btn(action,(confirm===action+":"+v.id?"Confirm ":"")+action[0].toUpperCase()+action.slice(1)+" · "+gold(price),v.id);
    }).join("")}</article>`;
  }).join("");
  const offers=Object.entries(VEHICLES).map(([id,spec])=>`<article><strong>${spec.label}</strong><small>${spec.seats} seats · ${spec.length} × ${spec.width} · ${spec.fuel} fuel gold · ${spec.wear} wear</small>
   <small>${["Wide turn","Through routes","Local routes","Tight turn"][spec.turn]}</small>${btn("purchase",(confirm==="purchase:"+id?"Confirm · ":"Buy · ")+gold(spec.price),id)}</article>`).join("");
  const crew=Object.entries(STAFF).map(([id,spec])=>`<article><strong>${spec.role}</strong><small>${esc(root.SunpatchBakery.staffStatus(f,id))} · ${gold(spec.dailyWage)} per day</small>
   ${!f.bakery.staff[id]?.hired?btn("hire","Hire · "+gold(spec.hirePrice),id,!T.staffAvailable(f,id)):""}</article>`).join("");
  const pending=s.queue.filter(p=>p.kind==="worker"&&p.until>f.dayClock).length;
  const contract=s.contract;
  return `<div class="transit-office">
    <div class="transit-office-top"><div><h3>Dispatch office</h3><p>Employee dispatch · ${s.fleet.length} / ${T.fleetLimit(f)} garage spaces</p></div></div>
    ${installed?`<div class="transit-metrics"><span><small>Passengers</small><strong>${stats.riders}</strong></span><span><small>Public fares</small><strong>Free</strong></span><span><small>Operating costs</small><strong>${(stats.fuel+stats.maintenance+stats.wages).toLocaleString()}</strong></span><span><small>Reputation</small><strong>${s.reputation}</strong></span></div>
    <p>${pending} employees waiting · ${stats.late} fallback commutes · ${stats.walkers} local walkers · ${stats.shops} shop arrivals</p>
    ${s.arcade.seats?`<p>${s.arcade.seats} passenger places earned in the bus puzzle and available for upcoming journeys.</p>`:""}
    ${!s.fleet.length?"<p>Buy a bus before starting service.</p>":""}
    ${!s.manual&&!T.drivers(f)?"<p>Employee service needs a paid driver on this shift.</p>":""}
    ${contract?`<h4>Regional booking</h4><p>${contract.done?"Group booking completed.":contract.delivered+" / "+contract.target+" visitors carried personally"}</p>`:""}`:""}
    <h4>Facilities</h4><div class="transit-cards">${infra}</div>
    ${installed?(()=>{const q=rules.operations.hoursQuote(f,"transit");return q?
     `<p>Service hours ${rules.operations.opening(f,"transit").label} · ${btn("hours",q.label+" · "+gold(q.price),"",Boolean(q.blockers.length))} ${esc(q.blockers.join(" · "))}</p>`:"";})():""}
    ${installed?`<h4>Fleet</h4><div class="transit-cards">${fleet||"<p>No buses in the garage.</p>"}</div><h4>Vehicle sales</h4><div class="transit-cards">${offers}</div>
    <h4>Crew</h4><div class="transit-cards">${crew}</div>${btn("staff","Training and shift coverage")}`:""}</div>`;
 }
 function render(force=false){
  if(scene.hidden||document.hidden)return;
  const f=getFarm(),s=f.transit;
  const current=JSON.stringify([s.stats,s.infrastructure,s.fleet,s.contract,s.queue.length,s.arcade.seats,f.coins,
   rules.operations.clock(f).index,T.drivers(f),confirm]);
  if(!force&&current===key)return;
  key=current;main.innerHTML=office(f);
  scene.querySelector("[data-wallet]").textContent=gold(f.coins);
 }
 function close(){scene.hidden=true;}
 function open(){
  if(!getFarm().neighborhood.open)return;
  scene.hidden=false;confirm=null;note.textContent="";render(true);
 }
 scene.addEventListener("click",event=>{
  const button=event.target.closest("[data-action]");if(!button)return;
  const {action,id}=button.dataset,f=getFarm();
  if(action==="close"){close();return;}
  if(action==="staff"){close();onStaff();return;}
  const purchasing=["build","purchase","retire","repair","tune","replace","hours"].includes(action);
  if(purchasing&&confirm!==action+":"+id){confirm=action+":"+id;render(true);return;}
  confirm=null;
  const actions={build:()=>T.build(f,id),purchase:()=>T.purchase(f,id),
   hours:()=>rules.operations.upgradeHours(f,"transit"),hire:()=>root.SunpatchBakery.hireStaff(f,id)};
  const result=actions[action]?.()??(purchasing?T.service(f,Number(id),action):null);
  if(!result)return;
  note.textContent=result.message||"";
  if(result.ok)onChange();
  render(true);
 });
 document.addEventListener("keydown",event=>{if(!scene.hidden&&event.key==="Escape"){event.preventDefault();close();}});
 return {open,close,render,active:()=>!scene.hidden&&!document.hidden};
}
root.SunpatchTransitOfficeUI={mount};
})(window);
