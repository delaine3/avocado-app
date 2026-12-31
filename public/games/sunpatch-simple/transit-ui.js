(function(root){
"use strict";
const P=root.SunpatchTransitPuzzle,A=root.SunpatchTransitArt;
const svgNS="http://www.w3.org/2000/svg";
function position(node,x,y,angle=0){
 node.style.transform=`translate(${x}px,${y}px) rotate(${angle}deg)`;
}
function motion(points,angle,followPath){
 const path=[points[0]],mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 for(let i=1;i<points.length-1;i++){
  if(followPath){path.push(points[i]);continue;}
  const a=points[i-1],b=points[i],c=points[i+1];
  const distance=p=>Math.hypot(p[0]-b[0],p[1]-b[1]);
  const u=mix(b,a,Math.min(.46,28/(distance(a)||1))),v=mix(b,c,Math.min(.46,28/(distance(c)||1)));
  for(let n=0;n<=6;n++)path.push(mix(mix(u,b,n/6),mix(b,v,n/6),n/6));
 }
 path.push(points.at(-1));
 let distance=0,heading=angle;
 return path.map(([x,y],i)=>{
  const prev=path[Math.max(0,i-1)],after=path[Math.min(i+1,path.length-1)];
  distance+=Math.hypot(x-prev[0],y-prev[1]);
  const raw=Math.atan2(after[1]-prev[1],after[0]-prev[0])*180/Math.PI;
  if(angle!==null&&i>0)heading+=((raw-heading+540)%360)-180;
  return {x,y,heading:angle===null?0:heading,distance};
 });
}
function move(node,points,angle,duration,done,easing="ease-in-out",followPath=false){
 const frames=motion(points,angle,followPath),end=frames.at(-1);
 position(node,end.x,end.y,end.heading);
 const animation=node.animate(frames.map(({x,y,heading,distance})=>({
  transform:`translate(${x}px,${y}px) rotate(${heading}deg)`,offset:distance/(end.distance||1)
 })),{duration,easing});
 animation.onfinish=done;
 return animation;
}
function mount({getFarm,onDispatch=()=>{},onClose=()=>{}}){
 const scene=document.createElement("section");
 scene.className="transit-scene";scene.hidden=true;
 scene.setAttribute("aria-label","Willow Lane bus puzzle");
 scene.innerHTML=`<header class="transit-top">
  <button data-action="back" aria-label="Back">←</button>
  <div class="transit-level"><strong></strong><progress aria-label="Passengers transported"></progress></div>
  <button data-action="restart" aria-label="Restart level">↻</button>
 </header><div class="transit-stage">
  <svg class="transit-map" role="group" aria-label="Boarding platforms and bus yard"></svg>
  <div class="transit-result" hidden></div><div class="transit-status" role="status"></div>
 </div>`;
 document.body.append(scene);
 const map=scene.querySelector("svg"),result=scene.querySelector(".transit-result"),status=scene.querySelector(".transit-status");
 const title=scene.querySelector("strong"),progress=scene.querySelector("progress");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const preference="sunpatch-transit-arcade-level";
 const storage=()=>{
  try{return Math.max(1,Math.min(999,parseInt(root.localStorage.getItem(preference),10)||1));}catch{return 1;}
 };
 let current=storage(),game,layout,queues,buses,actors,queueMoving=[false,false],noteTimer,revision=0;
 const duration=ms=>reduced.matches?Math.max(25,ms*.22):ms;
 const visible=()=>!scene.hidden&&!document.hidden;
 const animate=(node,path,bearing,ms,next,ease,followPath)=>{
  const generation=revision;
  const animation=move(node,path,bearing,duration(ms),()=>{if(generation===revision)next?.();},ease,followPath);
  if(document.hidden)animation.pause();
  return animation;
 };
 function message(text){
  clearTimeout(noteTimer);status.textContent=text;
  if(text)noteTimer=setTimeout(()=>{status.textContent="";},1100);
 }
 function group(){
  return document.createElementNS(svgNS,"g");
 }
 function stop(){
  revision++;queueMoving.fill(false);message("");
  for(const animation of scene.getAnimations({subtree:true}))animation.cancel();
 }
 function drawQueue(gate,initial=false){
  const queue=queues[gate],remaining=game.queues[gate];
  const side=gate===0?"Left":"Right";
  queue.setAttribute("aria-label",remaining.length?`${side} queue: ${A.paint[remaining[0].color][4]} passenger first, ${remaining.length} waiting`:`${side} queue empty`);
  const nodes=[...queue.children];
  for(const [i,item] of remaining.entries()){
   let node=nodes[i];
   if(initial){
    node=group();node.dataset.rider=item.id;node.dataset.color=item.color;
    node.innerHTML=A.passenger(item,layout.queues[gate].scale);
    queue.append(node);
    position(node,...A.queuePoint(layout,gate,i));
   }else{
    // The previously leading rider is already in the boarding layer.
    const next=i===0?()=>{queueMoving[gate]=false;pump();}:undefined;
    animate(node,A.queueMotion(layout,gate,i+1,i),null,110,next,"linear",true);
   }
   if(i===0)node.dataset.queueHead="";
   else delete node.dataset.queueHead;
  }
 }
 function render(){
  const wide=innerWidth/innerHeight>1.13;
  const [w,h]=wide?[1050,720]:[760,982];
  layout=A.geometry(game,w,h);
  map.setAttribute("viewBox",`0 0 ${w} ${h}`);
  map.innerHTML=A.scenery(layout,game)+'<g data-queue="0" role="group"></g><g data-queue="1" role="group"></g><g data-buses></g><g data-actors></g>';
  queues=[...map.querySelectorAll("[data-queue]")];buses=map.querySelector("[data-buses]");actors=map.querySelector("[data-actors]");
  queues.forEach((_,gate)=>drawQueue(gate,true));
  for(const bus of game.buses){
   if(bus.state==="gone")continue;
   const node=group();
   node.dataset.bus=bus.id;node.classList.add("transit-vehicle");
   node.setAttribute("role","button");node.setAttribute("tabindex","0");
   node.setAttribute("aria-label",`${A.paint[bus.color][4]} bus, ${bus.capacity} seats, ${["right","down","left","up"][bus.dir]}`);
   const groupNode=group();groupNode.classList.add("transit-body");groupNode.innerHTML=A.vehicle(bus,layout);
   node.append(groupNode);buses.append(node);
   position(node,...(bus.state==="yard"?A.busPos(layout,bus,P.directions):A.bay(layout,bus.bay,game.bayCount)),bus.state==="yard"?bus.dir*90:90);
   if(bus.state!=="yard"){node.removeAttribute("tabindex");node.removeAttribute("role");setLamp(bus,true);}
   updateSeats(bus);
  }
  if(game.ending)showResult(game.ending);
 }
 const byBus=bus=>buses.querySelector(`[data-bus="${bus.id}"]`);
 function setLamp(bus,occupied){
  map.querySelector("#transit-lamp-"+bus.bay)?.setAttribute("fill",occupied?A.paint[bus.color][0]:"#81bea6");
 }
 function updateSeats(bus){
  for(const [i,seat] of (byBus(bus)?.querySelectorAll("[data-seat]")||[]).entries()){
   if(i<bus.loaded){seat.setAttribute("fill","#fff7df");seat.setAttribute("opacity","1");}
  }
 }
 function start(level=current){
  current=level;stop();
  game=P.create(P.generate(level));game.estateRun=root.SunpatchSimple.transit.beginPuzzle(getFarm());result.hidden=true;
  title.textContent="Level "+level;progress.max=game.total;progress.value=0;
  render();
 }
 function showResult(outcome){
  game.ending=outcome;
  const won=outcome==="won";
  if(won){
   try{root.localStorage.setItem(preference,String(Math.min(999,current+1)));}catch{}
  }
  result.innerHTML=won?`<div class="transit-result-card"><div class="transit-stars" aria-hidden="true">✦ ★ ✦</div><h2>All aboard!</h2><button data-action="next">Next level →</button></div>`:
   `<div class="transit-result-card"><div class="transit-stars is-lost" aria-hidden="true">↶</div><h2>Yard jammed</h2><p>Neither queue can board with these bays occupied.</p><button data-action="restart">Try again</button></div>`;
  result.hidden=false;
 }
 function check(){
  if(game.ending)return;
  const report=P.outcome(game);
  if(report!=="playing")showResult(report);
 }
 function departure(bus){
  const node=byBus(bus),[x,y]=A.bay(layout,bus.bay,game.bayCount),road=layout.roadY;
 onDispatch(bus.loaded,game.estateRun,bus.id);
 animate(node,[[x,y],[x,road],[layout.w+90,road]],90,610,()=>{
   setLamp(bus,false);P.depart(game,bus);node.remove();
   progress.value=game.sent;check();pump();
  });
 }
 function pump(){
  if(!visible()||game.ending)return;
  for(let next;(next=P.boardNext(game,gate=>!queueMoving[gate]));){
   const {bus,gate}=next,actor=queues[gate].firstElementChild;
   const start=A.queuePoint(layout,gate,0),[x,y]=A.bay(layout,bus.bay,game.bayCount);
   actors.append(actor);delete actor.dataset.queueHead;
   actor.classList.add("transit-walking");
   queueMoving[gate]=game.queues[gate].length>0;drawQueue(gate);
   const door=[x+(gate===0?-14:14),y-10],apron=start[1]+22;
   animate(actor,[start,[start[0],apron],[door[0],apron],door,[x,y-10]],null,
    220+.65*Math.abs(x-start[0]),()=>{
     actor.remove();
     const full=P.seat(bus);updateSeats(bus);
     if(full)departure(bus);
     check();
    },"ease-in-out");
  }
  check();
 }
 function drive(bus,node){
  const g=layout,[x,y]=A.busPos(g,bus,P.directions),[bx,by]=A.bay(g,bus.bay,game.bayCount);
  const [dx,dy]=P.directions[bus.dir],angle=bus.dir*90;
  const exit=[dx?(dx>0?g.laneR:g.laneL):x,dy?(dy>0?g.lower:g.roadY):y];
  const side=dx?exit[0]:x<g.w/2?g.laneL:g.laneR;
  const points=[exit];
  if(dy>0)points.push([side,g.lower]);
  if(dy>=0)points.push([side,g.roadY]);
  // Enter along the side of the assigned space, then turn toward the exit lane.
  const approach=bx+(bx<g.w/2?-48:48);
  points.push([approach,g.roadY],[approach,by-42],[bx,by-42],[bx,by]);
  node.removeAttribute("role");node.removeAttribute("tabindex");
  buses.append(node);setLamp(bus,true);
  animate(node,[[x,y],exit],angle,Math.min(365,160+.33*Math.hypot(exit[0]-x,exit[1]-y)),()=>{
   P.exitYard(bus);
   const body=node.firstElementChild;
   body.style.transform="scale(.74)";
   body.animate([{transform:"scale(1)"},{transform:"scale(.74)"}],{duration:duration(330),easing:"ease-in-out"});
   const distance=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
   animate(node,points,angle,Math.min(790,330+distance*.28),()=>{P.park(bus);pump();},"cubic-bezier(.19,.42,.56,1)");
  },"ease-in");
 }
 function tap(node){
  if(!node||game.ending)return;
  const bus=game.buses.find(bus=>bus.id===Number(node.dataset.bus));
  if(!bus||bus.state!=="yard")return;
  const report=P.stage(game,bus);
  if(report==="move"){message("");drive(bus,node);return;}
  node.firstElementChild.animate([{transform:"translateX(0)"},{transform:"translateX(-5px)"},{transform:"translateX(5px)"},{transform:"translateX(0)"}],
   {duration:duration(165)});
  message(report==="full"?"All boarding spaces are occupied":"This bus is blocked");check();
 }
 function open(){
  if(!getFarm().neighborhood.open)return false;
  if(!scene.hidden)return true;
  scene.hidden=false;start(storage());return true;
 }
 function close(){if(scene.hidden)return;stop();scene.hidden=true;map.replaceChildren();result.hidden=true;onClose();}
 scene.addEventListener("click",event=>{
  const action=event.target.closest("[data-action]")?.dataset.action;
  if(action==="back")close();
  else if(action==="restart")start();
  else if(action==="next"&&game.ending==="won")start(Math.min(999,current+1));
  else tap(event.target.closest("[data-bus]"));
 });
 scene.addEventListener("keydown",event=>{
  if(!event.target.matches("[data-bus]")||![" ","Enter"].includes(event.key))return;
  event.preventDefault();tap(event.target);
 });
 document.addEventListener("keydown",event=>{if(!scene.hidden&&event.key==="Escape"){event.preventDefault();close();}});
 document.addEventListener("visibilitychange",()=>{
  if(scene.hidden)return;
  if(document.hidden){
   for(const animation of scene.getAnimations({subtree:true}))animation.pause();
  }else{
   for(const animation of scene.getAnimations({subtree:true}))if(animation.playState==="paused")animation.play();
   pump();
  }
 });
 root.addEventListener("resize",()=>{
  if(scene.hidden||layout.wide===(innerWidth/innerHeight>1.13))return;
  // Existing animations keep their path until a new round. A static yard may reflow immediately.
  if(!game.buses.some(bus=>!["yard","gone"].includes(bus.state)))render();
 });
 return {open,close,active:visible};
}
root.SunpatchTransitUI={mount};
})(window);
