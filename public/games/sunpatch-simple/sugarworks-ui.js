/* Sugarworks: manual artwork-based sand releases, separate from staffed factory production. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,puzzle=window.SunpatchSugarworksPuzzle;
const path="/games/sunpatch-simple/sprites/sugarworks/",emptyBin=path+"containers/blue/00.webp";
const artName=id=>id.split("-").map(x=>x[0].toUpperCase()+x.slice(1)).join(" ");
const btn=(id,label,disabled=false)=>`<button type="button" data-sand="${id}" ${disabled?"disabled":""}>${label}</button>`;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
function mount({host,getFarm,onChange,onRequirement,onBatch}){
 let visible=false,last="",message="",hint=-1,destination="split",frame=0,particles=[];
 const picture=id=>path+"artwork/"+id+".webp";
 const jobOf=farm=>farm.bakery.factories.sugarworks.jobs[0];
 function render(){
  if(!visible)return;
  const farm=getFarm(),job=jobOf(farm),quote=bakery.factoryQuote(farm,"sugar"),run=job?.sand;
  const reason=bakery.processingBlock(farm,"sugar",destination),broken=rules.operations.condition(farm,"sugarworks").broken,paused=Boolean(farm.business.suspended.sugarworks);
  const signature=JSON.stringify([job?.id,job?.ready,run?.moves,run?.retries,quote.count,quote.price,reason?.reason,broken,paused,destination,message,hint]);
  if(last===signature)return;last=signature;
  if(!run){
   const next=puzzle.ART[(farm.bakery.nextProcessId-1)%puzzle.ART.length];
   host.innerHTML=`<section class="sugarworks-welcome"><div class="sugarworks-intro">
    <h3>Crystal Cascade</h3><p>Clear a beautiful sand picture. Release exposed colors into matching bins without filling the conveyor.</p>
    <img class="sugarworks-preview" src="${picture(next)}" alt="${artName(next)}">
    <strong>${artName(next)}</strong><p>${Object.entries(quote.crops).map(([id,n])=>n+" "+rules.CROPS[id].name).join(" + ")} · ${quote.price.toLocaleString()} gold · ${quote.count} sugar</p>
    <label>Deliver to <select data-sand-destination><option value="split" ${destination==="split"?"selected":""}>Pantry and Market</option><option value="pantry" ${destination==="pantry"?"selected":""}>Pantry</option></select></label>
    ${job?btn("batch","Manage current batch"):btn("start","Play a batch",Boolean(reason))}
    ${!job&&reason?`<p class="sugarworks-status">${reason.reason}</p>${reason.requirement?btn("requirement","Get required supplies"):""}`:""}
    ${message?`<p role="status">${message}</p>`:""}</div></section>`;
   return;
  }
  const p=puzzle.plan(run.art),s=puzzle.state(run),blocked=broken||paused;
  const cell=(index)=>{
   const group=p.groups[p.cellGroup[index]],color=puzzle.COLORS[group.color],x=index%puzzle.W,y=Math.floor(index/puzzle.W);
   if(s.removed.has(group.id))return '<span class="sand-cleared"></span>';
   const accessible=s.available.includes(group.id),legal=s.legal.includes(group.id)&&!blocked;
   const first=group.cells.find(i=>i>=puzzle.W*(puzzle.H-1)||s.removed.has(p.cellGroup[i+puzzle.W]))===index;
   return `<button type="button" class="sand-cell${accessible?" exposed":""}${group.id===hint?" hinted":""}" data-sand="move:${group.id}" aria-label="${color[0]} sand, ${group.cells.length} units" tabindex="${legal&&first?0:-1}" ${legal?"":"disabled"} style="--sand:${color[1]};--art:url('${picture(run.art)}');--px:${x/(puzzle.W-1)*100}%;--py:${y/(puzzle.H-1)*100}%"></button>`;
  };
  const bin=(b,i)=>b?`<div class="sugarworks-bin" data-bin="${b.color}" style="--sand:${puzzle.COLORS[b.color][1]};--fill:${b.filled/b.amount}">
   <img src="${emptyBin}" alt=""><span class="sand-fill"></span><span class="bin-label"><i></i>${b.filled}/${b.amount}</span></div>`:'<div class="sugarworks-bin empty-slot" aria-hidden="true"></div>';
  const status=blocked?(broken?"Service the equipment to continue.":"Resume the workshop to continue."):s.won?(message||"Artwork complete!"):!s.legal.length?"Conveyor jammed. Undo or restart this batch.":s.belt.length===puzzle.BELT?"Conveyor full. Release a color that fits a bin.":message||"Tap an exposed color.";
  host.innerHTML=`<section class="sugarworks-stage">
   <div class="sugarworks-hud"><strong>${artName(run.art)}</strong><span>${Math.floor(s.cleared/s.total*100)}% cleared</span><span>${s.belt.length}/${puzzle.BELT} conveyor</span></div>
   <div class="sugarworks-artboard">${s.won?`<img class="sugarworks-complete" src="${picture(run.art)}" alt="${artName(run.art)} completed artwork">`:`<div class="sand-board" role="group" aria-label="Sand artwork; release exposed groups">${p.cells.map((_,i)=>cell(i)).join("")}</div>`}</div>
   <div class="sugarworks-belt" aria-label="Conveyor buffer">${Array.from({length:puzzle.BELT},(_,i)=>{const load=s.belt[i];return `<span class="sand-load" style="--sand:${load?puzzle.COLORS[load.color][1]:"transparent"}">${load?load.amount:""}</span>`}).join("")}</div>
   <div class="sugarworks-bins" aria-label="Collection bins">${Array.from({length:puzzle.BINS},(_,i)=>bin(s.bins[i],i)).join("")}</div>
   <canvas class="sand-particles" aria-hidden="true"></canvas>
   <div class="sugarworks-bottom"><p class="sugarworks-status" role="status">${status}</p>
   ${s.won?`<strong>${job.count} sugar · ${job.grade||"standard"} grade</strong>${btn("collect",job.ready?"Collect sugar":"Finishing batch…",!job.ready)}`:
    `<div class="sugarworks-tools">${btn("undo","↶ Undo",!run.moves.length||blocked)}${btn("hint","Hint",!s.legal.length||blocked)}${btn("restart","Restart",blocked)}${btn("normal","Normal batch")}</div>`}</div>
   </section>`;
 }
 function shower(origin,color,count){
  if(motion.matches||!visible)return;
  const stage=host.querySelector(".sugarworks-stage"),canvas=host.querySelector(".sand-particles");
  if(!stage||!canvas)return;
  const rect=stage.getBoundingClientRect(),target=stage.querySelector("[data-bin='"+color+"']")?.getBoundingClientRect()||stage.querySelector(".sugarworks-belt").getBoundingClientRect();
  const scale=Math.min(2,devicePixelRatio||1),w=rect.width,h=rect.height;
  if(!w||!h)return;canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const ctx=canvas.getContext("2d");if(!ctx)return;ctx.scale(scale,scale);cancelAnimationFrame(frame);
  particles=Array.from({length:Math.min(700,100+count*22)},()=>({sx:origin.x-rect.left+(Math.random()-.5)*20,sy:origin.y-rect.top+(Math.random()-.5)*15,tx:target.left+target.width*(.15+.7*Math.random())-rect.left,ty:target.top+target.height*.45-rect.top,delay:Math.random()*190,duration:330+Math.random()*300,r:.45+Math.random()*.8}));
  const begin=performance.now(),paint=now=>{
   if(!visible||!canvas.isConnected)return;ctx.clearRect(0,0,w,h);ctx.fillStyle=puzzle.COLORS[color][1];
   let alive=false;
   for(const p of particles){const t=(now-begin-p.delay)/p.duration;if(t<0){alive=true;continue;}if(t>=1)continue;alive=true;
    const x=p.sx+(p.tx-p.sx)*t,y=p.sy+(p.ty-p.sy)*t*t;ctx.globalAlpha=Math.min(1,(1-t)*3+.1);ctx.fillRect(x,y,p.r,p.r);}
   ctx.globalAlpha=1;if(alive)frame=requestAnimationFrame(paint);
  };frame=requestAnimationFrame(paint);
 }
 host.addEventListener("change",event=>{if(event.target.hasAttribute("data-sand-destination")){destination=event.target.value;last="";render();}});
 host.addEventListener("click",event=>{
  const button=event.target.closest("[data-sand]");if(!button||button.disabled)return;
  const farm=getFarm(),job=jobOf(farm),verb=button.dataset.sand;let result,origin,color,count;
  if(verb==="batch"){onBatch();return;}
  if(verb==="requirement"){const req=bakery.processingBlock(farm,"sugar",destination)?.requirement;if(req)onRequirement(req);return;}
  if(verb==="hint"){
   const s=puzzle.state(job.sand),p=puzzle.plan(job.sand.art);hint=s.legal.find(id=>s.bins.some(b=>b.color===p.groups[id].color))??s.legal[0]??-1;message="Try the highlighted color.";last="";render();return;
  }
  if(verb==="start")result=bakery.startSandBatch(farm,destination);
  else if(verb==="collect")result=bakery.collectProcess(farm,"sugarworks");
  else if(verb.startsWith("move:")){
   const id=Number(verb.slice(5)),g=puzzle.plan(job.sand.art).groups[id],r=button.getBoundingClientRect();origin={x:r.left+r.width/2,y:r.top+r.height/2};color=g.color;count=g.cells.length;
   result=bakery.sandAction(farm,"move",id);
  }else result=bakery.sandAction(farm,verb);
  if(!result)return;hint=-1;message=result.message||"";last="";
  if(result.ok)onChange(result);
  if(verb==="normal"&&result.ok){onBatch();return;}
  render();if(result.ok&&origin)shower(origin,color,count);
 });
 return {show(){visible=true;host.hidden=false;render();},hide(){visible=false;host.hidden=true;cancelAnimationFrame(frame);},render};
}
window.SunpatchSugarworksUI={mount};
})();
