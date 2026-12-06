/* A single composited press canvas. Only active pours and feedback request frames. */
(function(root){
"use strict";
const {PALETTE}=root.SunpatchArtisanPuzzle;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const clamp=n=>Math.max(0,Math.min(1,n)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
function sound(){
 let ctx,volume=false;
 function set(next){
  volume=next;
  if(!volume)return;
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   ctx??=new Audio();if(ctx.state==="suspended")void ctx.resume().catch(()=>{});
  }catch{}
 }
 function play(type){
  if(!volume||ctx?.state!=="running")return;
  const now=ctx.currentTime;
  if(type==="pour"){
   const samples=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.36),ctx.sampleRate),values=samples.getChannelData(0);
   for(let i=0;i<values.length;i++)values[i]=(Math.random()*2-1)*(.3+.7*Math.sin(i*.017)**2);
   const stream=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
   stream.buffer=samples;filter.type="lowpass";filter.frequency.value=620;
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.10,now+.065);gain.gain.linearRampToValueAtTime(0,now+.36);
   stream.connect(filter).connect(gain).connect(ctx.destination);stream.start();
   return;
  }
  const notes=type==="batch"?[523,659,784]:type==="seal"?[659,880]:type==="invalid"?[188]:[355];
  for(const [i,hz] of notes.entries()){
   const tone=ctx.createOscillator(),gain=ctx.createGain(),at=now+i*.095;
   tone.type="sine";tone.frequency.value=hz;
   gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(.065,at+.023);gain.gain.exponentialRampToValueAtTime(.001,at+.22);
   tone.connect(gain).connect(ctx.destination);tone.start(at);tone.stop(at+.23);
  }
 }
 return {set,play};
}
function mount(host){
 const canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");host.prepend(canvas);
 const output=canvas.getContext("2d"),staticBoard=document.createElement("canvas"),cached=staticBoard.getContext("2d"),audio=sound();
 let ctx=output,run,selected=-1,hint=[],symbols=false,key="",frame=0,generation=0,resolveFrame;
 let geometry=[],width=0,height=0,dpr=1,staticKey="";
 function layout(){
  const bounds=host.getBoundingClientRect();
  width=bounds.width;height=bounds.height;dpr=Math.min(2,devicePixelRatio||1);
  geometry=Array.from(host.querySelectorAll("[data-tank]"),element=>{
   const r=element.getBoundingClientRect(),h=Math.min(125,r.height*.83);
   const short=run?.caps?.[Number(element.dataset.tank)]<run?.capacity;
   return {x:r.left-bounds.left+r.width/2,y:r.top-bounds.top+r.height*.56+(short?h*.085:0),
    w:Math.min(54,r.width*.80),h:short?h*.83:h};
  });
  staticKey="";
 }
 function glass(x,y,w,h,angle,parts,slots,marked,seal,lock,impact=0){
  const head=-h*.51,base=h*.48,side=w*.46,bottom=base-7,bodyTop=head+20;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  const liquidDepth=bottom-bodyTop;
  const outline=()=>{
   ctx.beginPath();ctx.moveTo(-w*.21,head);ctx.lineTo(w*.21,head);ctx.lineTo(w*.21,head+13);
   ctx.bezierCurveTo(w*.22,head+20,side,head+18,side,head+33);
   ctx.lineTo(side,base-13);ctx.quadraticCurveTo(side,base,side-12,base);
   ctx.lineTo(-side+12,base);ctx.quadraticCurveTo(-side,base,-side,base-13);
   ctx.lineTo(-side,head+33);ctx.bezierCurveTo(-side,head+18,-w*.22,head+20,-w*.21,head+13);
   ctx.closePath();
  };
  outline();
  if(marked){ctx.shadowColor="#dcff88";ctx.shadowBlur=15;}
  const glass=ctx.createLinearGradient(-side,0,side,0);
  glass.addColorStop(0,"rgba(56,105,91,.55)");glass.addColorStop(.12,"rgba(240,255,247,.8)");glass.addColorStop(.34,"rgba(235,255,252,.19)");glass.addColorStop(.80,"rgba(202,235,222,.32)");glass.addColorStop(1,"rgba(65,114,105,.66)");
  ctx.fillStyle=glass;ctx.fill();ctx.shadowBlur=0;
  ctx.save();ctx.clip();
  let level=bottom;
  const segment=liquidDepth/slots;
  for(const [i,part] of parts.entries()){
   if(part.amount<=0)continue;
   const {color,dark,symbol}=part.hidden?{color:"#b9b0d0",dark:"#68617d",symbol:"?"}:part;
   const top=level-part.amount*segment, slope=Math.sin(angle)*side*.72;
   const wash=ctx.createLinearGradient(-side,top,side,level);
   wash.addColorStop(0,dark);wash.addColorStop(.35,color);wash.addColorStop(.83,color);wash.addColorStop(1,dark);
   ctx.globalAlpha=part.hidden?.93:.85;
   ctx.fillStyle=wash;ctx.beginPath();
   ctx.moveTo(-side-1,level+slope);ctx.lineTo(-side-1,top+slope);
   ctx.quadraticCurveTo(0,top-3,side+1,top-slope);ctx.lineTo(side+1,level-slope);
   ctx.quadraticCurveTo(0,level+3,-side-1,level+slope);ctx.fill();
   ctx.globalAlpha=1;
   ctx.strokeStyle="rgba(255,255,246,.56)";ctx.lineWidth=1.1;
   ctx.beginPath();ctx.moveTo(-side+2,top+slope+.6);ctx.quadraticCurveTo(0,top-3,side-2,top-slope+.6);ctx.stroke();
   if((symbols||part.hidden)&&part.amount>.65){
    ctx.fillStyle="#fffdf7";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.font="bold "+Math.max(10,Math.round(segment*.55))+"px sans-serif";
    ctx.shadowColor=dark;ctx.shadowBlur=3;ctx.fillText(symbol,0,top+segment*.55);ctx.shadowBlur=0;
   }
   if(!part.hidden&&part.amount>.85){
    ctx.strokeStyle="#ffffff72";ctx.beginPath();ctx.arc(side*.54,top+segment*.49,1.4+(i%2)*.5,0,Math.PI*2);ctx.stroke();
   }
   level=top;
  }
  const shine=ctx.createLinearGradient(-side,0,side,0);
  shine.addColorStop(0,"#d9fff855");shine.addColorStop(.17,"#ffffff77");shine.addColorStop(.26,"#ffffff00");shine.addColorStop(.78,"#ffffff00");shine.addColorStop(.91,"#d8ffff50");shine.addColorStop(1,"#ffffff38");
  ctx.fillStyle=shine;ctx.fillRect(-side,head,side*2,h);
  if(impact>0){
   ctx.strokeStyle="rgba(255,255,246,"+(1-impact)*.8+")";ctx.lineWidth=1.5;
   ctx.beginPath();ctx.ellipse(0,level+1,2+side*impact,1+3*impact,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();outline();
  ctx.strokeStyle=marked?"#d9fb8a":"#53796d";ctx.lineWidth=marked?2.6:1.35;ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,head,w*.22,3.1,0,0,Math.PI*2);ctx.fillStyle="#e7fff1aa";ctx.fill();ctx.strokeStyle="#56776f99";ctx.stroke();
  ctx.strokeStyle="#fffffccc";ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(-side+5,bodyTop+10);ctx.lineTo(-side+5,base-11);ctx.quadraticCurveTo(-side+6,base-6,-side+12,base-6);ctx.stroke();
  if(seal){
   ctx.fillStyle="#4d6a36";ctx.beginPath();ctx.roundRect(-w*.24,head-7,w*.48,8,3);ctx.fill();
   ctx.fillStyle="#f5ffd1";ctx.beginPath();ctx.ellipse(0,base-10,7,7,0,0,6.29);ctx.fill();
   ctx.strokeStyle="#456742";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-3,base-10);ctx.lineTo(-.5,base-7.5);ctx.lineTo(3.5,base-13);ctx.stroke();
  }
  if(lock){ctx.fillStyle="#254936";ctx.font="18px sans-serif";ctx.textAlign="center";ctx.fillText("🔒",0,bodyTop+liquidDepth*.56);}
  ctx.restore();
 }
 function render(anim=null){
  if(!run||!host.isConnected||!ctx)return;
  if(geometry.length!==run.tanks.length)layout();
  if(width<2||height<2)return;
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const total=root.SunpatchArtisanPuzzle.finished(run);
  const bottles=run.tanks.map((tank,i)=>({i,tank,pos:geometry[i],sealed:run.artisan&&root.SunpatchArtisanPuzzle.sealed(tank,run)}));
  const moving=anim&&(anim.pour?[anim.from,anim.to]:[anim.select?selected:anim.shake??anim.seal]);
  const currentKey=moving?key+":"+moving.join(","):"";
  let airborne;
  if(moving&&cached){
   if(currentKey!==staticKey){
    staticBoard.width=canvas.width;staticBoard.height=canvas.height;
    cached.setTransform(dpr,0,0,dpr,0,0);
    ctx=cached;
    for(const bottle of bottles)if(!moving.includes(bottle.i))drawBottle(bottle);
    ctx=output;staticKey=currentKey;
   }
   ctx.drawImage(staticBoard,0,0,width,height);
   for(const bottle of bottles)if(moving.includes(bottle.i))drawBottle(bottle);
  }else for(const bottle of bottles)drawBottle(bottle);
  function drawBottle({i,tank,pos,sealed}){
   if(!pos)return;
   const {w,h}=pos;
   let x=pos.x,y=pos.y,angle=0,mark=i===selected||hint.includes(i),parts;
   const palette=lot=>PALETTE[run.colors?.[lot]??[0,1,2,4,5,7][lot]];
   const amount=(lot,d,amt=1)=>({...palette(lot),amount:amt,hidden:run.hidden[i]?.[d]});
   parts=tank.map((lot,d)=>amount(lot,d));
   const showSealed=sealed&&!(anim?.pour&&i===anim.to&&anim.t<.82);
   if(anim?.pour&&(i===anim.from||i===anim.to)){
    const {t,n,before,from,to}=anim,f=smooth((t-.28)/.44);
    const origin=bottles[from].pos,dest=bottles[to].pos;
    if(i===from){
     const side=dest.x>=origin.x?-1:1,lift=t<.28?smooth(t/.28):1-smooth((t-.73)/.27);
     x=mix(origin.x,dest.x+side*(w*.7+7),lift);
     y=mix(origin.y,Math.max(h*.27,dest.y-dest.h*.57-9),lift);
     angle=-side*1.19*lift;
     const original=before.tanks[i];
     parts=original.map((lot,d)=>amount(lot,d,clamp(original.length-n*f-d)));
     airborne={x,y,w,h,angle,parts,marked:true,slots:run.caps?.[i]||run.capacity};
     return;
    }
    const original=before.tanks[i],last=tank.at(-1);
    parts=[...original.map((lot,d)=>amount(lot,d)),...Array.from({length:n},(_,d)=>amount(last,original.length+d,clamp(n*f-d)))];
   }
   if(anim?.select&&i===selected)y-=smooth(anim.t)*9;
   else if(i===selected&&!anim?.pour)y-=9;
   if(anim?.shake===i)x+=Math.sin(anim.t*5*Math.PI)*7*(1-anim.t);
   if(anim?.seal===i)y-=Math.sin(Math.PI*anim.t)*9;
   ctx.fillStyle="#4d513a36";ctx.beginPath();ctx.ellipse(pos.x,pos.y+h*.53,w*.43,4,0,0,Math.PI*2);ctx.fill();
   glass(x,y,w,h,angle,parts,run.caps?.[i]||run.capacity,mark,showSealed,run.unlockAt?.[i]>total,
    anim?.pour&&i===anim.to?clamp((anim.t-.33)/.53):0);
   if(anim?.seal===i){
    ctx.fillStyle="#fff3a8";ctx.globalAlpha=1-anim.t;
    for(let p=0;p<7;p++){const a=p*Math.PI*2/7,d=13+anim.t*33;ctx.fillRect(x+Math.cos(a)*d,y+Math.sin(a)*d,2.8,2.8);}
    ctx.globalAlpha=1;
   }
  }
  if(!airborne)return;
  const {t,to,before,from}=anim,dest=bottles[to].pos;
  if(t>.29&&t<.76){
   const ox=airborne.x+Math.sin(airborne.angle)*airborne.h*.51,oy=airborne.y-Math.cos(airborne.angle)*airborne.h*.51;
   const tx=dest.x,ty=dest.y-dest.h*.50;
   const lot=before.tanks[from].at(-1),ink=PALETTE[run.colors?.[lot]??[0,1,2,4,5,7][lot]];
   ctx.lineCap="round";ctx.strokeStyle=ink.color;ctx.globalAlpha=.94;ctx.lineWidth=4;
   ctx.beginPath();ctx.moveTo(ox,oy);ctx.quadraticCurveTo(mix(ox,tx,.83),oy+5,tx,ty+10);ctx.stroke();
   ctx.strokeStyle="#fff8c595";ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(ox-1,oy);ctx.quadraticCurveTo(mix(ox,tx,.83)-1,oy+5,tx-1,ty+10);ctx.stroke();
   ctx.fillStyle=ink.color;
   for(let i=0;i<4;i++){
    const d=(t*12+i*.25)%1;
    ctx.beginPath();ctx.arc(tx+(i-1.5)*7*d,ty+12-12*Math.sin(d*Math.PI),1.4*(1-d),0,Math.PI*2);ctx.fill();
   }
   ctx.globalAlpha=1;
  }
  const {x,y,w,h,angle,parts,slots}=airborne;
  glass(x,y,w,h,angle,parts,slots,true,false,false);
 }
 function stopAnimation(){
  cancelAnimationFrame(frame);
  frame=0;
  const complete=resolveFrame;
  resolveFrame=null;
  complete?.();
 }
 function animate(state,duration){
  stopAnimation();
  const token=++generation;
  if(reduced.matches){render();return Promise.resolve();}
  return new Promise(resolve=>{
   resolveFrame=resolve;
   const start=performance.now();
   function next(now){
    if(token!==generation||!host.isConnected){stopAnimation();return;}
    const t=clamp((now-start)/duration);
    render({...state,t});
    if(t<1)frame=requestAnimationFrame(next);
    else {stopAnimation();render();}
   }
   // Render zero progress on the same frame as the tap.
   render({...state,t:0});frame=requestAnimationFrame(next);
  });
 }
 const resizing=new ResizeObserver(()=>{layout();if(!frame)render();});
 resizing.observe(host);
 return {
  audio,
  update(next,source,marks,help){
   run=next;selected=source;symbols=marks;hint=help||[];
   const id=JSON.stringify([next.tanks,next.hidden,source,marks,help]);
   if(id!==key){key=id;render();}
  },
  select(){audio.play("select");return animate({select:true},120);},
  invalid(index){audio.play("invalid");return animate({shake:index},210);},
  async pour(before,result){
   audio.play("pour");
   await animate({pour:true,before,...result},540);
   if(run&&result.sealed){audio.play("seal");await animate({seal:result.to},230);}
  },
  close(){run=null;resizing.disconnect();++generation;stopAnimation();}
 };
}
root.SunpatchArtisanPress={mount};
})(window);
