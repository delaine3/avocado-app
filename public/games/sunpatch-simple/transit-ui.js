(function(root){
"use strict";
function mount({getFarm,onChange,onStaff}){
 const rules=root.SunpatchSimple,T=rules.transit,{ROUTES,VEHICLES,BUILDS,STAFF,grid}=root.SunpatchTransit;
 const scene=document.createElement("section");
 scene.className="transit-scene";scene.hidden=true;
 scene.setAttribute("aria-label","Willow Lane Transit depot");
 scene.innerHTML='<header class="transit-header"><button data-action="close">← Map</button><div><h2>Willow Lane Transit</h2><span data-clock></span></div><span data-wallet></span><button data-action="manage">Office</button></header><main class="transit-main"></main><div class="transit-note" role="status" aria-live="polite"></div>';
 document.body.append(scene);
 const main=scene.querySelector("main"),note=scene.querySelector(".transit-note");
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const btn=(action,label,id="",off=false)=>`<button type="button" data-action="${action}" data-id="${esc(id)}" ${off?"disabled":""}>${esc(label)}</button>`;
 const gold=value=>value.toLocaleString()+" gold";
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 let panel="",key="",audio=null,sound=false,confirm=null;
 function effect(kind){
  if(!sound||document.hidden||scene.hidden)return;
  // A short synthesized air brake or door signal. No recorded music or samples.
  try{
   audio??=new (root.AudioContext||root.webkitAudioContext)();
   if(audio.state==="suspended")audio.resume().catch(()=>{});
   const at=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
   osc.type=kind==="blocked"?"triangle":"sine";
   osc.frequency.setValueAtTime(kind==="blocked"?152:580,at);
   osc.frequency.exponentialRampToValueAtTime(kind==="blocked"?95:820,at+.11);
   gain.gain.setValueAtTime(.032,at);gain.gain.exponentialRampToValueAtTime(.0001,at+.14);
   osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(at+.15);
  }catch{}
 }
 function status(message,error=false){
  note.textContent=message||"";note.classList.toggle("is-error",error);
 }
 function routeBadge(route){
  const item=ROUTES[route];return `<span class="transit-badge" style="--route:${item.color}" aria-hidden="true">${item.symbol}</span>`;
 }
 function puzzle(f){
  const s=f.transit,p=s.puzzle;
  const arrow={east:"→",west:"←",north:"↑",south:"↓"};
  const counts=Object.fromEntries(Object.keys(ROUTES).map(id=>[id,T.riders(f,id).length]));
  const lanes=Object.entries(ROUTES).map(([id,route])=>`<div class="transit-queue" style="--route:${route.color}">${routeBadge(id)}<span>${route.label}<span class="transit-line" aria-hidden="true">${Array.from({length:Math.min(5,counts[id])},()=>"<i></i>").join("")}</span></span><strong>${counts[id]}</strong></div>`).join("");
  const yard=p?.board.map(bus=>{
   const spec=VEHICLES[bus.type],route=ROUTES[bus.route],across=["east","west"].includes(bus.dir);
   return `<button class="transit-vehicle ${across?"across":"upright"} ${bus.dir} ${bus.type}" type="button" data-action="release" data-id="${bus.id}"
    style="--route:${route.color};grid-area:${bus.y+1} / ${bus.x+1} / span ${across?spec.width:spec.length} / span ${across?spec.length:spec.width}"
    aria-label="${spec.label} · ${route.label} · ${spec.seats} seats · exit ${bus.dir}"><span class="transit-windshield"></span><span class="transit-bus-mark">${route.symbol} <b>${arrow[bus.dir]}</b></span></button>`;
  }).join("")||"";
  const stalls=Array.from({length:T.bays(f)},(_,i)=>{
   const bus=p?.boarding[i],spec=bus&&VEHICLES[bus.type],count=bus?T.boarded(f,bus.id).length:0;
   return `<div class="transit-bay" ${bus?`data-bay-bus="${bus.id}"`:""}>${bus?`<strong>${routeBadge(bus.route)} ${spec.label}</strong><div class="transit-riders" aria-label="${count} waiting to board">${Array.from({length:count},()=>'<i></i>').join("")}</div><small>${count} / ${spec.seats} boarding</small>
    ${btn("send","Depart",bus.id,!count)}${btn("park","Garage",bus.id)}`:`<strong>Bay ${i+1}</strong><small>Available</small>`}</div>`;
  }).join("");
  return `<section class="transit-platform"><div class="transit-roof"><span>Passenger platforms</span><span>${[T.level(f,"shelters")&&"Covered shelters",T.level(f,"workshop")&&"Workshop",T.level(f,"terminal")&&"Regional terminal"].filter(Boolean).join(" · ")||"Open platforms"}</span></div>
   <div class="transit-queues">${lanes}</div><div class="transit-bays">${stalls}</div></section>
   <section class="transit-yard-shell"><div class="transit-yard-head"><strong>Dispatch yard</strong><span>${s.trips.length} on the road</span></div>
   <div class="transit-yard" aria-label="Vehicle dispatch puzzle" style="--cols:${grid.width};--rows:${grid.height}">${yard}
    ${!yard?`<div class="transit-empty">${s.fleet.length?"Yard clear":"The garage is empty"} ${btn(s.fleet.length?"reset":"manage",s.fleet.length?"Arrange buses":"Buy a bus")}</div>`:""}</div></section>
   <footer class="transit-controls">${btn("reset","Reset yard")}${btn("delegate","Hand over to staff")}${btn("sound",sound?"Sound on":"Sound off")}</footer>`;
 }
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
    <div class="transit-office-top"><div><h3>Dispatch office</h3><p>${s.manual?"Personal dispatch":"Employee dispatch"} · ${s.fleet.length} / ${T.fleetLimit(f)} garage spaces</p></div>${installed?btn("manual",s.manual?"Return to yard":"Take over dispatch"):""}</div>
    ${installed?`<div class="transit-metrics"><span><small>Passengers</small><strong>${stats.riders}</strong></span><span><small>Fares</small><strong>${stats.fares.toLocaleString()}</strong></span><span><small>Operating costs</small><strong>${(stats.fuel+stats.maintenance+stats.wages).toLocaleString()}</strong></span><span><small>Reputation</small><strong>${s.reputation}</strong></span></div>
    <p>${pending} employees waiting · ${stats.late} fallback commutes · ${stats.walkers} local walkers · ${stats.shops} shop arrivals</p>
    ${pending?"<p>Dispatch a work or regional route before the fallback departure to avoid a late start.</p>":""}
    ${!s.fleet.length?"<p>Buy a bus before starting service.</p>":""}
    ${!s.manual&&!T.drivers(f)?"<p>Employee service needs a paid driver on this shift.</p>":""}
    ${T.level(f,"terminal")?`<h4>Regional booking</h4><p>${contract?(contract.done?"Group booking completed.":contract.delivered+" / "+contract.target+" visitors carried personally"):"Group bookings open at 8 reputation."}</p>${btn("contract","Open group booking","",s.reputation<8||s.contractDay===rules.dayNumber(f.dayClock))}`:""}`:""}
    <h4>Facilities</h4><div class="transit-cards">${infra}</div>
    ${installed?(()=>{const q=rules.operations.hoursQuote(f,"transit");return q?
     `<p>Service hours ${rules.operations.opening(f,"transit").label} · ${btn("hours",q.label+" · "+gold(q.price),"",Boolean(q.blockers.length))} ${esc(q.blockers.join(" · "))}</p>`:"";})():""}
    ${installed?`<h4>Fleet</h4><div class="transit-cards">${fleet||"<p>No buses in the garage.</p>"}</div><h4>Vehicle sales</h4><div class="transit-cards">${offers}</div>
    <h4>Crew</h4><div class="transit-cards">${crew}</div>${btn("staff","Training and shift coverage")}`:""}</div>`;
 }
 function render(force=false){
  if(scene.hidden||document.hidden)return;
  const f=getFarm(),s=f.transit;
  const clock=rules.operations.clock(f).text,wallet=gold(f.coins);
  for(const [selector,text] of [["[data-clock]",clock],["[data-wallet]",wallet]]){
   const node=scene.querySelector(selector);if(node.textContent!==text)node.textContent=text;
  }
  const next=JSON.stringify([panel,confirm,s.manual,s.puzzle,s.queue.length,s.trips.length,s.stats,s.infrastructure,s.fleet,s.contract,s.window,
   panel?f.dayClock>=s.nextAuto:false,panel?f.coins:0]);
  if(force||next!==key){key=next;main.innerHTML=panel||!s.manual?office(f):puzzle(f);}
 }
 function travelGhost(source,box,dest){
  if(!source||!box||reduced.matches||scene.hidden||document.hidden)return;
  const ghost=source.cloneNode(true);ghost.classList.add("transit-ghost");
  ghost.style.cssText+=`;position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;`;
  ghost.style.gridArea="auto";ghost.removeAttribute("data-action");ghost.setAttribute("aria-hidden","true");ghost.tabIndex=-1;
  scene.append(ghost);
  const x=dest?dest.left+dest.width/2-box.left-box.width/2:box.width+60;
  const y=dest?dest.top-box.top:-20;
  const animation=ghost.animate([{transform:"none",opacity:1},{transform:`translate(${x}px,${y}px)`,opacity:0}],260);
  animation.onfinish=animation.oncancel=()=>ghost.remove();
 }
 function close(delegate=true){
  if(scene.hidden)return;
  if(delegate&&getFarm().transit.manual){T.handOver(getFarm());onChange();}
  scene.hidden=true;scene.getAnimations({subtree:true}).forEach(a=>a.cancel());
 }
 function open(){
  const f=getFarm();
  if(!f.neighborhood.open)return false;
  scene.hidden=false;status("");confirm=null;
  panel=T.level(f,"depot")?"":"office";
  if(!panel){T.resumeManual(f);onChange();}
  render(true);return true;
 }
 scene.addEventListener("click",event=>{
  const button=event.target.closest("[data-action]");if(!button)return;
  const {action,id}=button.dataset,f=getFarm();
  if(action==="close"){close();return;}
  if(action==="staff"){close();onStaff();return;}
  if(action==="manage"){panel=panel&&f.transit.manual?"":"office";confirm=null;render(true);return;}
  if(action==="sound"){sound=!sound;render(true);return;}
  const purchasing=["build","purchase","retire","repair","tune","replace","hours"].includes(action);
  if(purchasing&&confirm!==action+":"+id){confirm=action+":"+id;render(true);return;}
  confirm=null;
  const source=action==="release"?button:action==="send"?button.closest(".transit-bay"):null;
  const box=source?.getBoundingClientRect();
  const actions={build:()=>T.build(f,id),purchase:()=>T.purchase(f,id),contract:()=>T.openContract(f),
   hours:()=>rules.operations.upgradeHours(f,"transit"),hire:()=>root.SunpatchBakery.hireStaff(f,id),manual:()=>T.resumeManual(f),delegate:()=>T.handOver(f),reset:()=>T.resetPuzzle(f),
   release:()=>T.release(f,Number(id)),send:()=>T.send(f,Number(id)),park:()=>T.park(f,Number(id))};
  const result=actions[action]?.()??(purchasing?T.service(f,Number(id),action):null);
  if(!result)return;
  if(!result.ok){
   if(action==="release"&&!reduced.matches)button.animate([{transform:"translateX(-3px)"},{transform:"translateX(3px)"},{transform:"none"}],165);
   effect("blocked");status(result.message,true);if(purchasing)render(true);return;
  }
  if(action==="manual")panel="";
  if(action==="delegate")panel="office";
  status(result.message);onChange();render(true);
  if(action==="release"||action==="send"){
   effect("depart");
   const node=scene.querySelector(action==="release"?".transit-bays":".transit-yard-head");
   if(node&&!reduced.matches)node.animate([{opacity:.45,transform:"translateY(4px)"},{opacity:1,transform:"none"}],210);
   const bay=action==="release"?scene.querySelector(`[data-bay-bus="${Number(id)}"]`):null;
   travelGhost(source,box,bay?.getBoundingClientRect());
  }
 });
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!scene.hidden){e.preventDefault();close();}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)scene.getAnimations({subtree:true}).forEach(a=>a.cancel());else render(true);});
 return {open,close,render,active:()=>!scene.hidden&&!document.hidden};
}
root.SunpatchTransitUI={mount};
})(window);
