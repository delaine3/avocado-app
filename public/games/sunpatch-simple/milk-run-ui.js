/* Original responsive Dairy scene, animated milk flow, glass reflections and particles. */
(function(){
"use strict";
const E=window.SunpatchMilkRun,reduce=matchMedia("(prefers-reduced-motion: reduce)"),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function mount({host,dialog,onFinish,onExit,getQuote}){
 host.className="milk-run";host.hidden=true;
 host.innerHTML='<header><div><div class="milk-kicker">Sunpatch Dairy</div><h2>Milk Run</h2></div><div class="milk-actions"><button type="button" data-pause>Pause</button><button type="button" data-exit>Exit</button></div></header><div class="milk-hud"><div class="milk-stat"><small>Containers</small><strong data-progress></strong></div><div class="milk-stat"><small>Perfect streak</small><strong data-combo></strong></div><div class="milk-stat"><small>Score</small><strong data-score></strong></div></div><div class="milk-stage"><canvas aria-label="Moving milk containers and dispensing nozzle"></canvas><div class="milk-tip">Fill to the green band · release before the rim</div></div><footer><button type="button" class="milk-hold" data-held="false">Hold to dispense milk</button><p class="milk-footnote">Hold the button or the conveyor. Keyboard: hold Space.</p></footer><div class="milk-overlay" hidden><div class="milk-card"><h3></h3><p data-description></p><section class="milk-receipt" data-receipt hidden></section><button type="button" data-primary></button><button type="button" data-secondary>Return to Dairy</button><p role="status"></p></div></div>';
 const $=q=>host.querySelector(q),canvas=$("canvas"),ctx=canvas.getContext("2d"),stage=$(".milk-stage"),hold=$(".milk-hold"),overlay=$(".milk-overlay");
 let run=null,frame=0,last=0,paused=false,held=false,pointer=null,particles=[],labels=[],W=1,H=1,t=0,committing=false,screen="";
 function rr(x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
 function rect(x,y,w,h,r,color){rr(x,y,w,h,r);ctx.fillStyle=color;ctx.fill();}
 function grad(x,y,x2,y2,stops){const g=ctx.createLinearGradient(x,y,x2,y2);for(const [p,c] of stops)g.addColorStop(p,c);return g;}
 function ellipse(x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
 function line(x,y,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
 function text(v,x,y,size,color){ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 "+size+"px system-ui";ctx.fillText(v,x,y);}
 function layout(){return {belt:H*.77,nozzle:W*E.NOZZLE,unit:Math.min(W*.145,H*.40),top:H*.13};}
 function resize(){const r=stage.getBoundingClientRect();if(!r.width||!r.height)return;const d=Math.min(2,window.devicePixelRatio||1);W=r.width;H=r.height;canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);if(run)draw();}
 function barn(g){
  ctx.fillStyle=grad(0,0,0,H,[[0,"#f6e8ce"],[.65,"#ecd9b6"],[1,"#b99b73"]]);ctx.fillRect(0,0,W,H);
  const plank=Math.max(36,W/14);for(let x=0;x<W;x+=plank){ctx.fillStyle="#ae8e6330";ctx.fillRect(x,0,2,H);ctx.fillStyle="#fff7df80";ctx.fillRect(x+2,0,1,H);}
  const ww=Math.min(W*.21,H*.42),wh=H*.39,wy=H*.13;
  for(const wx of [W*.075,W*.80-ww*.2]){
   ctx.save();rr(wx,wy,ww,wh,ww*.43);ctx.clip();ctx.fillStyle=grad(0,wy,0,wy+wh,[[0,"#a9d3dc"],[.64,"#e6f0db"],[1,"#acc48b"]]);ctx.fillRect(wx,wy,ww,wh);
   ellipse(wx+ww*.25,wy+wh*.84,ww*.66,wh*.28,"#91ab76");ellipse(wx+ww*.87,wy+wh*.96,ww*.65,wh*.32,"#73935c");
   line(wx+ww/2,wy,wx+ww/2,wy+wh,"#ad8b61",5);line(wx,wy+wh*.56,wx+ww,wy+wh*.56,"#ad8b61",5);ctx.restore();
   rr(wx,wy,ww,wh,ww*.43);ctx.strokeStyle="#b08d60";ctx.lineWidth=5;ctx.stroke();rect(wx-7,wy+wh-2,ww+14,8,3,"#a98253");
  }
  rect(0,H*.60,W,H*.026,0,"#9b774d");rect(0,H*.626,W,H*.15,0,"#81906a");
  for(let x=0;x<W;x+=plank)line(x,H*.632,x,g.belt,"#667955",1.2);
  const y=g.belt;rect(-4,y-8,W+8,H*.115,8,grad(0,y,0,y+H*.115,[[0,"#e1c398"],[.35,"#b78f61"],[1,"#805a36"]]));
  ctx.save();rr(0,y-8,W,H*.055,3);ctx.clip();const gap=Math.max(16,W*.038),off=(run.elapsed*run.settings.speed*W)%gap;
  for(let x=-gap+off;x<W;x+=gap){rect(x,y-6,gap-2,H*.043,2,"#725f4b");line(x+2,y-4,x+gap-5,y-4,"#c0a483",2);}ctx.restore();
  for(let x=W*.04;x<W;x+=W*.16){ellipse(x,y+H*.071,H*.024,H*.024,"#69523b");ellipse(x,y+H*.071,H*.012,H*.012,"#d7bc91");}
  rect(0,y+H*.114,W,H*.025,0,"#664b32");
 }
 function shape(x,y,w,h,type){
  const neck=w*(type===0?.43:type===1?.67:.78),left=x-w/2,top=y-h,shoulder=h*(type===0?.29:.16);
  ctx.beginPath();ctx.moveTo(x-neck/2,top);ctx.lineTo(x+neck/2,top);ctx.lineTo(x+neck/2,top+shoulder*.45);
  ctx.quadraticCurveTo(x+w*.50,top+shoulder*.78,x+w*.50,top+shoulder+5);
  ctx.lineTo(x+w*.50,y-8);ctx.quadraticCurveTo(x+w*.50,y,x+w*.36,y);ctx.lineTo(x-w*.36,y);ctx.quadraticCurveTo(left,y,left,y-8);
  ctx.lineTo(left,top+shoulder+5);ctx.quadraticCurveTo(left,top+shoulder*.78,x-neck/2,top+shoulder*.45);ctx.closePath();
 }
 function metrics(b,g){return {x:b.x*W,y:g.belt-9,w:g.unit*(.78+b.type*.13),h:Math.min(H*.43,g.unit*(1.62+b.type*.12))};}
 function vessel(b,g){
  const {x,y,w,h}=metrics(b,g),top=y-h;
  ellipse(x,y+3,w*.55,5,"#3e352b39");
  ctx.save();shape(x,y,w,h,b.type);ctx.clip();
  ctx.fillStyle=grad(x-w/2,0,x+w/2,0,[[0,"#90b9ad80"],[.17,"#e4f1e6b0"],[.47,"#fffdf650"],[.82,"#d1e6dcb0"],[1,"#759b8c90"]]);ctx.fillRect(x-w/2,top,w,h);
  const f=clamp(b.fill,0,1),liquid=y-5-f*(h-12),wave=reduce.matches?0:Math.sin(t*10+b.id)*Math.min(2.8,b.fill*4);
  if(f>0){ctx.beginPath();ctx.moveTo(x-w/2,liquid);ctx.quadraticCurveTo(x,liquid+wave*2,x+w/2,liquid-wave);ctx.lineTo(x+w/2,y);ctx.lineTo(x-w/2,y);ctx.closePath();ctx.fillStyle=grad(x-w/2,0,x+w/2,0,[[0,"#e5d8b4"],[.22,"#fff8dc"],[.64,"#fffef1"],[1,"#ebddba"]]);ctx.fill();ellipse(x,liquid,w*.49,Math.max(2,h*.018),"#fffdf0");}
  rect(x-w*.36,top+h*.18,w*.075,h*.72,4,"#ffffffa8");rect(x+w*.29,top+h*.24,w*.035,h*.57,3,"#fff9e97d");
  const bandTop=y-5-.98*(h-12),bandBottom=y-5-.86*(h-12);
  ctx.fillStyle="#739a6f66";ctx.fillRect(x-w/2,bandTop,w,bandBottom-bandTop);line(x-w*.48,bandBottom,x+w*.48,bandBottom,"#719464",1.5);
  ctx.restore();shape(x,y,w,h,b.type);ctx.strokeStyle="#678e82";ctx.lineWidth=1.6;ctx.stroke();
  const mouth=w*(b.type===0?.48:b.type===1?.72:.82);ellipse(x,top,mouth/2,Math.max(3,h*.035),"#658e83");ellipse(x,top-1,mouth*.40,Math.max(2,h*.024),"#e7f1e6");
  if(b.type>=2){line(x-w*.5,top+h*.46,x-w*.63,top+h*.35,"#6c8075",4);line(x+w*.5,top+h*.46,x+w*.63,top+h*.35,"#6c8075",4);}
  if(b.result==="perfect"){ellipse(x,top-h*.10,9,9,"#648e55");text("✓",x,top-h*.10,12,"#fff");}
 }
 function machine(g){
  const u=Math.min(W*.15,H*.22),x=g.nozzle,y=g.top;
  rect(x-u*.68,y-u*.12,u*1.36,u*.65,12,grad(x-u*.68,y,x+u*.68,y,[[0,"#778e80"],[.21,"#d7e1cf"],[.52,"#a4b5a1"],[.8,"#eff3de"],[1,"#718678"]]));
  rect(x-u*.57,y,u*1.14,u*.09,4,"#eaf3df");ellipse(x,y+u*.21,u*.18,u*.18,"#5b6d5a");ellipse(x,y+u*.21,u*.14,u*.14,"#fff8e5");line(x,y+u*.21,x+u*.09,y+u*.15,"#9e5838",2);
  rect(x-u*.22,y+u*.48,u*.44,u*.22,5,grad(x-u*.22,y,x+u*.22,y,[[0,"#a37437"],[.45,"#f4d694"],[1,"#a8793c"]]));
  rect(x-u*.10,y+u*.67,u*.20,u*.19,3,"#b48a49");return y+u*.86;
 }
 function emit(x,y,good,n=8){if(reduce.matches)return;for(let i=0;i<n&&particles.length<150;i++)particles.push({x,y,vx:(Math.random()-.5)*(good?160:100),vy:-30-Math.random()*100,life:.35+Math.random()*.35,r:2+Math.random()*3,good});}
 function draw(){
  const g=layout();ctx.clearRect(0,0,W,H);barn(g);
  const start=machine(g),target=run.bottles.find(b=>!b.result&&Math.abs(b.x-E.NOZZLE)<=E.WINDOW);
  if(run.flowing&&!paused){const m=target?metrics(target,g):null,end=m?m.y-m.h+5:g.belt-8,dx=m?m.x:g.nozzle;
   const bend=reduce.matches?0:Math.sin(t*25)*1.8;ctx.beginPath();ctx.moveTo(g.nozzle-4,start);ctx.bezierCurveTo(g.nozzle-5,start+(end-start)*.35,dx-5,end-12,dx-5,end);ctx.lineTo(dx+5,end);ctx.bezierCurveTo(dx+6,end-12,g.nozzle+5+bend,start+(end-start)*.35,g.nozzle+4,start);ctx.closePath();ctx.fillStyle="#fff9e4";ctx.fill();line(g.nozzle-1,start+2,g.nozzle-1,start+Math.min(30,(end-start)*.35),"#ffffff",2);
  }
  for(const b of run.bottles)vessel(b,g);
  for(const p of particles){ctx.globalAlpha=Math.min(1,p.life/.22);if(p.good){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.life*4);rect(-p.r,-p.r,p.r*2,p.r*2,1,"#f7d98d");ctx.restore();}else ellipse(p.x,p.y,p.r,p.r*1.4,"#fff9e5");ctx.globalAlpha=1;}
  for(const l of labels){ctx.globalAlpha=Math.min(1,l.life/.25);text(l.label,l.x,l.y,Math.max(15,Math.min(28,W*.043)),l.color);ctx.globalAlpha=1;}
 }
 function hud(){$("[data-progress]").textContent=run.total+" / "+run.settings.total;$("[data-combo]").textContent="×"+run.combo;$("[data-score]").textContent=run.points.toLocaleString();}
 function release(){held=false;pointer=null;hold.dataset.held="false";if(run)run.flowing=false;}
 function card(type,title,description,primary){$("[data-receipt]").hidden=true;screen=type;paused=true;release();overlay.hidden=false;$("h3").textContent=title;$("[data-description]").textContent=description;$("[data-primary]").textContent=primary;$("[role=status]").textContent="";$("[data-primary]").focus({preventScroll:true});}
 function explain(q){return "Perfect: recover 100% of that container’s share plus another 100% as bonus milk (100+ points). Good: recover 75% plus up to 25% bonus (40 points). Missed or overflow: no milk (0 points). Perfect rounds can double your normal yield, subject to Dairy storage. Bonuses round down to whole units. Feed has already been paid for. A completed round uses the prepared batch even if no milk is recovered.";}
 function receipt(q,finished){
  const box=$("[data-receipt]");box.hidden=false;box.replaceChildren();
  const row=(label,value)=>{const el=document.createElement("div"),k=document.createElement("span"),v=document.createElement("strong");k.textContent=label;v.textContent=value;el.append(k,v);box.append(el);};
  row("Available herd yield",q.base+" milk");
  if(finished){row("Milk recovered",q.recovered+" milk");row("Milk lost to imperfect fills",q.lost+" milk");}
  row(finished?"Precision bonus":"Possible precision bonus",finished?"+"+q.precision+" milk":"Up to +"+q.maxPrecision+" milk");
  if(q.mastery)row("Artisan bonus","+"+q.mastery+" milk");
  if(finished)row("Total usable milk",q.quantity+" milk");
  row("Expected grade",q.grade+" · "+(q.designation==="master"?"Master’s Edition":"Estate Signature"));
  row("Direct sale price",q.unitPrice.toLocaleString()+" gold / milk");
  row("Market on next collection",q.market+" milk");
  row("Potential market revenue",q.marketValue.toLocaleString()+" gold");
  if(q.pantry)row("Bakery / creamery",q.pantry+" milk");
  if(q.reserve)row("Reserve",q.reserve+" milk");
  if(q.remaining)row("Remains at Dairy",q.remaining+" milk");
  if(q.feedName)row(q.feedPrepared?"Feed already paid":"Feed needed",q.feedCount+" "+q.feedName);
  row("Sold now / gold earned","0 milk / 0 gold");
  const note=document.createElement("small");note.textContent="Collection moves stock, not cash. Sell at Market → Stock → Handcrafted stock when open. Customer and contract payouts may differ. Whole milk units are rounded down (minimum one if any container succeeds). Estimates reflect current storage and grade.";box.append(note);
 }
 function complete(){const q=getQuote(run);card("complete",q.quantity?"Batch complete!":"No usable milk recovered",run.perfect+" perfect · "+run.good+" good · "+run.missed+" missed or overflow. "+explain(q),"Finish production");receipt(q,true);}
 function pause(){if(run&&!run.done&&screen==="")card("paused","Milk Run paused","Your round resumes where you stopped.","Resume");}
 function loop(now){
  frame=0;if(!run||paused)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
  if(!paused&&!run.done){t+=dt;E.step(run,dt,held);const g=layout(),target=run.bottles.find(b=>!b.result&&Math.abs(b.x-E.NOZZLE)<=E.WINDOW);
   if(held&&Math.random()<dt*18){const m=target?metrics(target,g):null;emit(m?m.x:g.nozzle,m?m.y-m.h+4:g.belt-8,false,run.spilling?3:1);}
   for(const e of run.events.splice(0)){const good=e.result==="perfect";const x=e.x*W,y=g.belt-Math.min(H*.51,g.unit*2);labels.push({x,y,life:.85,label:good?(e.combo>1?"PERFECT ×"+e.combo:"PERFECT!"):e.result==="good"?"GOOD!":e.result==="spill"?"OVERFLOW":"MISSED",color:good?"#527847":e.result==="good"?"#9c7635":"#ad6445"});emit(x,y+25,good,good?18:4);}
   hud();
  }
  if(!paused){for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*dt;p.life-=dt;}particles=particles.filter(p=>p.life>0);for(const l of labels){l.y-=dt*24;l.life-=dt;}labels=labels.filter(l=>l.life>0);}
  draw();if(run.done&&screen==="")complete();if(!paused)frame=requestAnimationFrame(loop);
 }
 function hide(){cancelAnimationFrame(frame);frame=0;release();run=null;paused=false;screen="";host.hidden=true;overlay.hidden=true;dialog.classList.remove("milk-run-active");}
 function open(settings){hide();run=E.create(settings);host.hidden=false;dialog.classList.add("milk-run-active");particles=[];labels=[];last=0;t=0;hud();resize();const q=getQuote(null);card("ready","Ready to milk?","Fill to the green band. "+explain(q),"Start round");receipt(q,false);}
 function down(e){if(!run||paused||run.done||pointer!==null||e.button>0)return;e.preventDefault();pointer=e.pointerId;held=true;hold.dataset.held="true";try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}
 for(const el of [canvas,hold]){el.addEventListener("pointerdown",down);for(const event of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(event,e=>{if(pointer===e.pointerId)release();});el.addEventListener("contextmenu",e=>e.preventDefault());}
 host.addEventListener("keydown",e=>{if(e.code==="Space"&&!paused&&run&&!run.done&&e.target===hold){e.preventDefault();held=true;hold.dataset.held="true";}});
 host.addEventListener("keyup",e=>{if(e.code==="Space")release();});
 window.addEventListener("blur",pause);document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
 $("[data-pause]").onclick=pause;$("[data-exit]").onclick=()=>{if(run)card("exit","Leave this round?","Your prepared feed stays available until the batch is completed or taken over by staff.","Keep playing");};
 $("[data-secondary]").onclick=()=>{hide();onExit();};
 $("[data-primary]").onclick=()=>{
  if(!run||committing)return;
  if(screen==="complete"){committing=true;try{const result=onFinish(run);if(result?.ok){hide();onExit();}else $("[role=status]").textContent=result?.message||"Unable to complete production. Try again.";}finally{committing=false;}return;}
  if(run.done){complete();return;}overlay.hidden=true;screen="";paused=false;last=0;if(!frame)frame=requestAnimationFrame(loop);hold.focus({preventScroll:true});
 };
 dialog.addEventListener("cancel",e=>{if(run){e.preventDefault();pause();}});
 new ResizeObserver(()=>{if(run)resize();}).observe(stage);
 return {open,hide,isOpen:()=>Boolean(run)};
}
window.SunpatchMilkRunUI={mount};
})();
