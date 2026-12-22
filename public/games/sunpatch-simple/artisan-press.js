/* A single composited press canvas. Only active pours and feedback request frames. */
(function(root){
"use strict";
const {PALETTE}=root.SunpatchArtisanPuzzle;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const clamp=n=>Math.max(0,Math.min(1,n)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
function mount(host){
 const canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");host.prepend(canvas);
 const output=canvas.getContext("2d"),staticBoard=document.createElement("canvas"),cached=staticBoard.getContext("2d");
 let ctx=output,run,selected=-1,hint=[],symbols=false,key="",frame=0,generation=0,resolveFrame;
 let geometry=[],width=0,height=0,dpr=1,staticKey="";
 const mattePath="/games/sunpatch-simple/sprites/juicery-matte/bottles/";
 const matteCanvas=document.createElement("canvas");matteCanvas.width=115;matteCanvas.height=192;
 const liquid=matteCanvas.getContext("2d"),matte={};
 const matteReady=()=>liquid&&["glass","mask","cork"].every(id=>matte[id]?.complete&&matte[id].naturalWidth===115&&matte[id].naturalHeight===192);
 for(const [id,file] of Object.entries({glass:"glass-overlay.webp",mask:"liquid-mask.png",cork:"cork-overlay.webp"})){
  const image=matte[id]=new Image();
  image.onload=()=>{staticKey="";if(matteReady())host.dataset.matteArtwork="ready";if(!frame)render();};
  image.src=mattePath+file;
 }
 function layout(){
  const bounds=host.getBoundingClientRect();
  width=bounds.width;height=bounds.height;dpr=Math.min(2,devicePixelRatio||1);
  if(!run||width<2||height<2){geometry=[];staticKey="";return;}
  const room=host.closest(".juice-dialog")?.getBoundingClientRect(),workshop=host.parentElement?.getBoundingClientRect();
  let rearSurface=height*.39,frontSurface=height*.76;
  if(room&&workshop&&room.height>0&&room.width>0){
   const scale=Math.max(room.width/1536,room.height/1024),imageHeight=1024*scale;
   const imageTop=room.top+(room.height-imageHeight)/2;
   rearSurface=imageTop+imageHeight*.45-bounds.top;
   frontSurface=imageTop+imageHeight*.735-bounds.top;
  }
  rearSurface=clamp(rearSurface/Math.max(1,height))*height;
  frontSurface=clamp(frontSurface/Math.max(1,height))*height;
  if(frontSurface-rearSurface<110){rearSurface=height*.38;frontSurface=height*.76;}
  const gap=frontSurface-rearSurface,cols=Math.max(1,Math.ceil(run.tanks.length/2));
  const rearH=Math.max(100,Math.min(138,gap*.35)),frontH=Math.max(118,Math.min(158,gap*.42));
  const buttons=[...host.querySelectorAll("[data-tank]")];
  geometry=buttons.map((element,i)=>{
   const row=i<cols?0:1,col=i%cols,surface=row?frontSurface:rearSurface;
   const baseH=row?frontH:rearH,short=run?.caps?.[i]<run?.capacity,h=short?baseH*.83:baseH;
   const x=width*(col+.5)/cols,y=surface-h*.48,w=Math.min(h*.45,width/cols*.52);
   const targetW=Math.max(64,w*1.65),targetH=Math.max(104,h*1.12);
   element.style.position="absolute";
   element.style.left=Math.round(x-targetW/2)+"px";
   element.style.top=Math.round(y-targetH*.52)+"px";
   element.style.width=Math.round(targetW)+"px";
   element.style.height=Math.round(targetH)+"px";
   return {x,y,w,h};
  });
  staticKey="";
 }
 function matteGlass(x,y,w,h,angle,parts,slots,marked,seal,lock,impact){
  const height=h*.99/(.965-.13),wide=Math.min(w*1.23,height*115/192),left=-wide/2,top=-h*.51-height*.13;
  const sy=height/192,segment=120/Math.max(1,slots),slope=Math.sin(angle)*35;
  liquid.clearRect(0,0,115,192);
  let level=178;const marks=[];
  for(const [i,part] of parts.entries()){
   if(part.amount<=0)continue;
   const {color,dark,symbol}=part.hidden?{color:"#b9b0d0",dark:"#68617d",symbol:"?"}:part;
   const upper=level-part.amount*segment;
   liquid.globalAlpha=part.hidden?.94:.96;liquid.fillStyle=color;
   liquid.beginPath();liquid.moveTo(0,level+slope);liquid.lineTo(0,upper+slope);
   liquid.quadraticCurveTo(57.5,upper-2,115,upper-slope);liquid.lineTo(115,level-slope);
   liquid.quadraticCurveTo(57.5,level+2,0,level+slope);liquid.fill();
   liquid.globalAlpha=1;liquid.strokeStyle="#fff8df44";liquid.lineWidth=1;
   liquid.beginPath();liquid.moveTo(0,upper+slope);liquid.quadraticCurveTo(57.5,upper-2,115,upper-slope);liquid.stroke();
   if((symbols||part.hidden)&&part.amount>.65)marks.push({symbol,dark,y:upper+segment*.5});
   if(!part.hidden&&part.amount>.85){
    liquid.strokeStyle="#ffffff8a";liquid.lineWidth=.7;
    for(let b=0;b<5;b++){const bx=18+((b*31+i*13)%80),by=upper+segment*(.30+((b*19+i*7)%42)/100),r=.7+(b+i)%3*.3;liquid.beginPath();liquid.arc(bx,by,r,0,Math.PI*2);liquid.stroke();}
    liquid.strokeStyle="#fff9e985";liquid.beginPath();liquid.moveTo(19,upper+1);liquid.quadraticCurveTo(57.5,upper-1.5,96,upper+1);liquid.stroke();
   }
   level=upper;
  }
  liquid.globalCompositeOperation="destination-in";liquid.drawImage(matte.mask,0,0);liquid.globalCompositeOperation="source-over";
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  if(marked){ctx.shadowColor="#fff0ad";ctx.shadowBlur=9;}
  ctx.drawImage(matteCanvas,left,top,wide,height);
  ctx.drawImage(matte.glass,left,top,wide,height);
  ctx.shadowBlur=0;
  if(seal)ctx.drawImage(matte.cork,left,top,wide,height);
  for(const mark of marks){ctx.fillStyle="#fffdf7";ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold "+Math.max(10,Math.round(segment*sy*.55))+"px sans-serif";ctx.shadowColor=mark.dark;ctx.shadowBlur=3;ctx.fillText(mark.symbol,0,top+mark.y*sy);ctx.shadowBlur=0;}
  if(impact>0){ctx.strokeStyle="rgba(255,255,246,"+(1-impact)*.5+")";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(0,top+level*sy,2+wide*.27*impact,1+3*impact,0,0,Math.PI*2);ctx.stroke();}
  if(seal){const base=h*.48-10;ctx.fillStyle="#f5f2d7";ctx.beginPath();ctx.arc(0,base,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#456742";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-3,base);ctx.lineTo(-.5,base+2.5);ctx.lineTo(3.5,base-3);ctx.stroke();}
  if(lock){ctx.fillStyle="#254936";ctx.font="18px sans-serif";ctx.textAlign="center";ctx.fillText("🔒",0,top+120*sy);}
  ctx.restore();
 }
 function glass(x,y,w,h,angle,parts,slots,marked,seal,lock,impact=0){
  const head=-h*.51,base=h*.48,side=w*.47,bottom=base-7,bodyTop=head+19;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  const liquidDepth=bottom-bodyTop;
  const outline=()=>{
   ctx.beginPath();ctx.moveTo(-w*.20,head);ctx.quadraticCurveTo(0,head-2,w*.20,head);ctx.lineTo(w*.20,head+10);
   ctx.bezierCurveTo(w*.20,head+19,side,head+15,side,head+39);
   ctx.bezierCurveTo(side*1.03,base-41,side,base-11,side-5,base-4);ctx.quadraticCurveTo(side-8,base,side-15,base);
   ctx.lineTo(-side+15,base);ctx.quadraticCurveTo(-side+8,base,-side+5,base-4);
   ctx.bezierCurveTo(-side,base-11,-side*1.03,base-41,-side,head+39);ctx.bezierCurveTo(-side,head+15,-w*.20,head+19,-w*.20,head+10);
   ctx.closePath();
  };
  outline();
  if(marked){ctx.shadowColor="#fff0ad";ctx.shadowBlur=15;}
  const glass=ctx.createLinearGradient(-side,0,side,0);
  glass.addColorStop(0,"rgba(56,105,91,.55)");glass.addColorStop(.12,"rgba(240,255,247,.8)");glass.addColorStop(.34,"rgba(235,255,252,.19)");glass.addColorStop(.80,"rgba(202,235,222,.32)");glass.addColorStop(1,"rgba(65,114,105,.66)");
  ctx.fillStyle=glass;ctx.fill();ctx.shadowBlur=0;
  ctx.save();ctx.clip();
  let level=bottom;
  const segment=liquidDepth/slots;
  for(const [i,part] of parts.entries()){
   if(part.amount<=0)continue;
   const {color,dark,symbol}=part.hidden?{color:"#b9b0d0",dark:"#68617d",symbol:"?"}:part;
   const top=level-part.amount*segment, slope=Math.sin(angle)*side*.90;
   const wash=ctx.createLinearGradient(-side,0,side,0);
   wash.addColorStop(0,dark);wash.addColorStop(.22,color);wash.addColorStop(.63,color);wash.addColorStop(1,dark);
   ctx.globalAlpha=part.hidden?.94:.90;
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
    for(let b=0;b<6;b++){
     const cx=side*(-.58+((b*37+i*11)%100)/88),cy=top+segment*(.28+((b*23+i*9)%47)/100),r=.7+(b+i)%3*.34;
     ctx.strokeStyle=b%2?"#fffdf07a":"#ffffff9a";ctx.lineWidth=.72;
     ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
    }
    ctx.strokeStyle="#fff9e98c";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(-side*.68,top+1);ctx.quadraticCurveTo(0,top-1.5,side*.68,top+1);ctx.stroke();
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
  ctx.fillStyle="#193c3650";ctx.beginPath();ctx.ellipse(0,base-2,side*.88,3.2,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#f5ffff9c";ctx.beginPath();ctx.ellipse(0,base-4,side*.69,1.2,0,0,Math.PI*2);ctx.fill();
  ctx.restore();outline();
  ctx.strokeStyle=marked?"#fff1a7":"#345555";ctx.lineWidth=marked?2.4:1.45;ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,head,w*.22,3.1,0,0,Math.PI*2);ctx.fillStyle="#e7fff1aa";ctx.fill();ctx.strokeStyle="#56776f99";ctx.stroke();
  ctx.strokeStyle="#fffffccc";ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(-side+5,bodyTop+10);ctx.lineTo(-side+5,base-11);ctx.quadraticCurveTo(-side+6,base-6,-side+12,base-6);ctx.stroke();
  if(seal){
   const lid=ctx.createLinearGradient(0,head-8,0,head);
   lid.addColorStop(0,"#ffdeb0");lid.addColorStop(.35,"#b97853");lid.addColorStop(1,"#683e39");
   ctx.fillStyle=lid;ctx.beginPath();ctx.roundRect(-w*.24,head-8,w*.48,8,3);ctx.fill();
   ctx.fillStyle="#f5ffd1";ctx.beginPath();ctx.ellipse(0,base-10,7,7,0,0,6.29);ctx.fill();
   ctx.strokeStyle="#456742";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-3,base-10);ctx.lineTo(-.5,base-7.5);ctx.lineTo(3.5,base-13);ctx.stroke();
  }
  if(lock){ctx.fillStyle="#254936";ctx.font="18px sans-serif";ctx.textAlign="center";ctx.fillText("🔒",0,bodyTop+liquidDepth*.56);}
  ctx.restore();
 }
 function render(anim=null){
  if(!run||document.hidden||!host.isConnected||!ctx)return;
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
   const bottom=pos.y+h*.473,lift=clamp((pos.y-y)/18);
   const shadow=ctx.createRadialGradient(pos.x,bottom,1,pos.x,bottom,Math.max(10,w*.77));
   shadow.addColorStop(0,`rgba(79,38,20,${.55-lift*.24})`);shadow.addColorStop(1,"#30271900");
   ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(pos.x,bottom,w*.64,Math.min(9,h*.056)+lift*2,0,0,Math.PI*2);ctx.fill();
   glass(x,y,w,h,angle,parts,run.caps?.[i]||run.capacity,mark,showSealed,run.unlockAt?.[i]>total,
    anim?.pour&&i===anim.to?clamp((anim.t-.33)/.53):0);
   if(anim?.seal===i){
    ctx.fillStyle="#fff3a8";ctx.globalAlpha=1-anim.t;
    for(let p=0;p<8;p++){
     const a=p*Math.PI/4,d=11+anim.t*39,px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;
     ctx.beginPath();ctx.moveTo(px-4,py);ctx.quadraticCurveTo(px,py-1,px,py-5);
     ctx.quadraticCurveTo(px+1,py,px+4,py);ctx.quadraticCurveTo(px,py+1,px,py+5);
     ctx.quadraticCurveTo(px-1,py,px-4,py);ctx.fill();
    }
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
  if(document.hidden||reduced.matches){render();return Promise.resolve();}
  return new Promise(resolve=>{
   resolveFrame=resolve;
   const start=performance.now();
   function recover(error){
    console.error("Sunpatch Juicery animation failed",error);
    ctx=output;staticKey="";
    stopAnimation();
    try{render();}catch(redrawError){console.error("Sunpatch Juicery redraw failed",redrawError);}
   }
   function next(now){
    if(token!==generation)return;
    if(document.hidden||!host.isConnected){stopAnimation();return;}
    const t=clamp((now-start)/duration);
    try{
     render({...state,t});
     if(t<1)frame=requestAnimationFrame(next);
     else {stopAnimation();render();}
    }catch(error){recover(error);}
   }
   // Render zero progress on the same frame as the tap.
   try{render({...state,t:0});frame=requestAnimationFrame(next);}
   catch(error){recover(error);}
  });
 }
 function visibility(){
  if(document.hidden){++generation;stopAnimation();}
  else if(run&&host.isConnected){layout();render();}
 }
 document.addEventListener("visibilitychange",visibility);
 const resizing=new ResizeObserver(()=>{if(!document.hidden){layout();if(!frame)render();}});
 resizing.observe(host);
 return {
  update(next,source,marks,help){
   run=next;selected=source;symbols=marks;hint=help||[];
   const id=JSON.stringify([next.tanks,next.hidden,source,marks,help]);
   if(id!==key){key=id;render();}
  },
  select(){return animate({select:true},120);},
  invalid(index){return animate({shake:index},210);},
  async pour(before,result){
   await animate({pour:true,before,...result},650);
   if(run&&result.sealed){await animate({seal:result.to},340);}
  },
  close(){run=null;resizing.disconnect();document.removeEventListener("visibilitychange",visibility);++generation;stopAnimation();}
 };
}
root.SunpatchArtisanPress={mount};
})(window);
