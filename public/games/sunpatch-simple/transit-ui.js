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
 const art=root.SunpatchTransitArt;
 const ground=art.terrain(grid);
 function puzzle(f){
  const s=f.transit,p=s.puzzle,session=T.sessionInfo(f);
  const lanes=Object.entries(ROUTES).map(([id,route])=>{
   const count=T.sessionRiders(f,id).length;
   return `<div class="transit-queue" style="--route:${route.color}">${routeBadge(id)}<span>${route.label}</span><strong>${count}</strong>
    <div class="transit-people">${Array.from({length:Math.min(8,count)},(_,i)=>art.person(i,id)).join("")}</div></div>`;
  }).join("");
  const yard=[...(p?.board||[])].sort((a,b)=>a.x*.27+a.y-b.x*.27-b.y).map(bus=>{
   const spec=VEHICLES[bus.type],route=ROUTES[bus.route];
   return `<g class="transit-bus" data-action="release" data-id="${bus.id}" tabindex="0" role="button"
    aria-label="${bus.transfer?"Clear yard transfer":spec.label+" · "+route.label} · exit ${bus.dir}">${art.bus(bus,spec,route.symbol)}</g>`;
  }).join("");
  const stalls=Array.from({length:T.bays(f)},(_,i)=>{
   const bus=p?.boarding[i],spec=bus&&VEHICLES[bus.type],count=bus?T.boarded(f,bus.id).length:0;
   const fleet=bus&&s.fleet.find(v=>v.id===(bus.fleetId??bus.id)),busy=fleet&&(fleet.readyAt>f.dayClock||s.trips.some(t=>t.bus===fleet.id));
   return `<div class="transit-bay" ${bus?`data-bay-bus="${bus.id}"`:""}>
    ${bus?`<svg class="transit-bay-vehicle" viewBox="148 19 ${spec.length*60+52} ${spec.length*13+85}" aria-hidden="true">${art.bus({...bus,x:0,y:0,dir:"east"},spec,ROUTES[bus.route].symbol)}</svg>
     <strong>${routeBadge(bus.route)} ${busy?"Bus returning":spec.label} · ${count}/${spec.seats}</strong><div class="transit-seats" aria-hidden="true">${Array.from({length:spec.seats},(_,n)=>`<i class="${n<count?"taken":""}"></i>`).join("")}</div>
     ${btn("send","Depart",bus.id,!count||busy)}${btn("park","Clear bay",bus.id)}`:`<strong>Bay ${i+1}</strong><span class="transit-empty-bay">Available</span>`}</div>`;
  }).join("");
  const ready=s.fleet.filter(v=>v.condition>=18&&v.readyAt<=f.dayClock&&!s.trips.some(t=>t.bus===v.id)).length;
  const completed=session?.done,waiting=session&&!session.left;
  const needsBus=!s.fleet.some(v=>v.condition>=18);
  return `<section class="transit-mission">${session?`<div><strong>${esc(session.title)}</strong><small>Wave ${session.waveNumber}</small></div><progress max="${session.goal}" value="${session.sent}"></progress><b>${session.sent} / ${session.goal}</b>`:"<strong>Dispatch yard</strong>"}<span>${ready} buses ready</span></section>
   <section class="transit-platform" aria-label="Passenger platforms"><div class="transit-queues">${lanes}</div><div class="transit-bays">${stalls}</div></section>
   <section class="transit-yard-shell"><svg class="transit-map" viewBox="0 0 760 535" aria-label="Bus dispatch yard">
    <defs><linearGradient id="yard-grass" x2="0" y2="1"><stop stop-color="#c8dfa3"/><stop offset="1" stop-color="#8db887"/></linearGradient></defs>
    <rect width="760" height="535" fill="url(#yard-grass)"/>${ground}${yard}</svg>
    ${completed||waiting||(!yard&&!p?.boarding.length)?`<div class="transit-finish"><strong>${completed?"✦ Service complete":waiting?"Wave closed":"Yard ready"}</strong>
     ${needsBus?btn("manage","Fleet office"):btn("next","Next service")}</div>`:""}</section>
   <footer class="transit-controls">${btn("reset","Reset yard")}${btn("delegate","Hand over")}${btn("sound",sound?"Sound on":"Sound off")}</footer>`;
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
  const next=JSON.stringify([panel,confirm,s.manual,s.puzzle,T.sessionInfo(f)?.left,s.queue.length,s.trips.length,s.stats,s.infrastructure,s.fleet,s.contract,s.window,s.fleet.map(v=>v.readyAt<=f.dayClock),
   panel?f.dayClock>=s.nextAuto:false,panel?f.coins:0]);
  if(force||next!==key){
   if(!panel)for(const node of main.querySelectorAll("[data-bay-bus]")){
    if(s.trips.some(trip=>trip.ticket===Number(node.dataset.bayBus)))departAnimation(node);
   }
   key=next;main.innerHTML=panel||!T.level(f,"depot")?office(f):puzzle(f);
  }
 }
 function departAnimation(bay){
  effect("depart");
  const source=bay.querySelector(".transit-bay-vehicle");
  if(!source||reduced.matches)return;
  const bounds=source.getBoundingClientRect(),ghost=source.cloneNode(true);
  ghost.classList.add("transit-flyover");
  Object.assign(ghost.style,{left:bounds.left+"px",top:bounds.top+"px",width:bounds.width+"px",height:bounds.height+"px"});
  scene.append(ghost);
  const animation=ghost.animate([{transform:"none",opacity:1},{transform:"translate(55px, 11px) rotate(5deg)",opacity:1,offset:.6},
   {transform:"translate(125px, 23px) rotate(7deg)",opacity:0}],{duration:480,easing:"ease-in"});
  animation.onfinish=animation.oncancel=()=>ghost.remove();
 }
 function travelGhost(source,bus,dest){
  if(!source||!bus||reduced.matches||scene.hidden||document.hidden)return;
  const svg=scene.querySelector(".transit-map"),ghost=source.cloneNode(true);
  ghost.removeAttribute("data-action");ghost.removeAttribute("role");ghost.removeAttribute("tabindex");
  ghost.classList.add("transit-moving");ghost.setAttribute("aria-hidden","true");
  const layer=document.createElementNS("http://www.w3.org/2000/svg","svg");
  const bounds=svg.getBoundingClientRect();
  layer.setAttribute("viewBox",svg.getAttribute("viewBox"));
  layer.setAttribute("aria-hidden","true");
  layer.classList.add("transit-flyover");
  Object.assign(layer.style,{left:bounds.left+"px",top:bounds.top+"px",width:bounds.width+"px",height:bounds.height+"px"});
  layer.append(ghost);scene.append(layer);
  const [dx,dy]=art.face[bus.dir],distance=({east:grid.width-bus.x,west:bus.x+2,south:grid.height-bus.y,north:bus.y+2})[bus.dir];
  const [startX,startY]=art.project(bus.x,bus.y),[x,y]=art.project(bus.x+dx*distance,bus.y+dy*distance);
  const coords=dest?.getBoundingClientRect();
  const end=coords&&new DOMPoint(coords.left+coords.width/2,coords.top+9).matrixTransform(svg.getScreenCTM().inverse());
  const points=[{transform:"translate(0,0)",opacity:1},{transform:`translate(${x-startX}px,${y-startY}px)`,opacity:.95,offset:.68},
   {transform:end?`translate(${end.x-startX}px,${end.y-startY}px) rotate(3deg)`:`translate(${x-startX+12}px,${y-startY-20}px)`,opacity:0}];
  const animation=ghost.animate(points,{duration:500,easing:"ease-in-out"});
  animation.onfinish=animation.oncancel=()=>layer.remove();
 }
 function boardAnimation(route,dest,count){
  if(!dest||!count||reduced.matches||document.hidden)return;
  const start=scene.querySelectorAll(".transit-queue")[Object.keys(ROUTES).indexOf(route)];
  if(!start)return;
  const a=start.getBoundingClientRect(),b=dest.getBoundingClientRect();
  for(let i=0;i<Math.min(count,9);i++){
   const actor=document.createElement("div");actor.className="transit-walker";actor.innerHTML=art.person(i,route);
   actor.style.left=a.left+a.width/2+"px";actor.style.top=a.bottom-30+"px";scene.append(actor);
   const animation=actor.animate([{transform:"translate(0,0)",opacity:0},{opacity:1,offset:.15},
    {transform:`translate(${b.left+b.width/2-a.left-a.width/2}px,${b.top-a.bottom+34}px)`,opacity:0}],
    {duration:260,delay:390+i*55,fill:"both",easing:"ease-out"});
   animation.onfinish=animation.oncancel=()=>actor.remove();
  }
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
  if(!panel&&!T.sessionInfo(f)){const result=T.startSession(f);status(result.message,!result.ok);if(result.ok)onChange();}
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
  const source=action==="release"?button:null;
  const ticket=action==="release"?f.transit.puzzle?.board.find(b=>b.id===Number(id)):null;
  const actions={build:()=>T.build(f,id),purchase:()=>T.purchase(f,id),contract:()=>T.openContract(f),
   hours:()=>rules.operations.upgradeHours(f,"transit"),hire:()=>root.SunpatchBakery.hireStaff(f,id),manual:()=>f.transit.puzzle?.session?{ok:true,message:""}:T.startSession(f),delegate:()=>T.handOver(f),reset:()=>T.startSession(f,true),next:()=>T.startSession(f),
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
  if(action==="release"){
   effect("depart");
   const node=scene.querySelector(".transit-bays");
   if(node&&!reduced.matches)node.animate([{opacity:.45,transform:"translateY(4px)"},{opacity:1,transform:"none"}],210);
   const bay=scene.querySelector(`[data-bay-bus="${Number(id)}"]`);
   travelGhost(source,ticket,bay);
   if(ticket)boardAnimation(ticket.route,bay,T.boarded(f,ticket.id).length);
  }
 });
 scene.addEventListener("keydown",e=>{if(e.target.matches("g[data-action]")&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.target.dispatchEvent(new MouseEvent("click",{bubbles:true}));}});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!scene.hidden){e.preventDefault();close();}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)scene.getAnimations({subtree:true}).forEach(a=>a.cancel());else render(true);});
 return {open,close,render,active:()=>!scene.hidden&&!document.hidden};
}
root.SunpatchTransitUI={mount};
})(window);
