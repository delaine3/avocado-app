/* Canvas owns the mosaic. Only the selected group, belt parcels and sampled transfers move. */
(function(root){
"use strict";
const STAMP=40, ROWS=5, FLIGHT_LIMIT=20, BELT_PERIOD=24000, BELT_INSET=18, MAX_BOARD_PIXELS=1024;
const release=canvas=>{canvas.width=canvas.height=1;};
const fairyColors=["#a868e1","#21c7e2","#5374dc","#6639b4","#ec5ba9","#f79a32",
 "#ffe179","#19b98d","#087d76","#98cf37","#d23973","#354ea1"];
const colorsFor=palette=>palette.length===fairyColors.length?fairyColors:palette;
const polygon=(ctx,points)=>{
 ctx.beginPath();
 ctx.moveTo(...points[0]);
 for(const point of points.slice(1))ctx.lineTo(...point);
 ctx.closePath();
};
function roundedOctagon(ctx,left,top,right,bottom,corner){
 const k=corner,r=k*.37;
 ctx.beginPath();
 ctx.moveTo(left+k+r,top);ctx.lineTo(right-k-r,top);
 ctx.quadraticCurveTo(right-k,top,right-k+r,top+r);
 ctx.lineTo(right-r,top+k-r);ctx.quadraticCurveTo(right,top+k,right,top+k+r);
 ctx.lineTo(right,bottom-k-r);ctx.quadraticCurveTo(right,bottom-k,right-r,bottom-k+r);
 ctx.lineTo(right-k+r,bottom-r);ctx.quadraticCurveTo(right-k,bottom,right-k-r,bottom);
 ctx.lineTo(left+k+r,bottom);ctx.quadraticCurveTo(left+k,bottom,left+k-r,bottom-r);
 ctx.lineTo(left+r,bottom-k+r);ctx.quadraticCurveTo(left,bottom-k,left,bottom-k-r);
 ctx.lineTo(left,top+k+r);ctx.quadraticCurveTo(left,top+k,left+r,top+k-r);
 ctx.lineTo(left+k-r,top+r);ctx.quadraticCurveTo(left+k,top,left+k+r,top);
 ctx.closePath();
}
function facet(ctx,points,color){polygon(ctx,points);ctx.fillStyle=color;ctx.fill();}
function makeAtlas(palette){
 const sheet=document.createElement("canvas");
 sheet.width=STAMP*palette.length;sheet.height=STAMP*ROWS;
 const ctx=sheet.getContext("2d");
 if(!ctx)throw new Error("Grain artwork canvas is unavailable");
 palette.forEach((color,index)=>{
  ctx.save();ctx.translate(index*STAMP,0);
  for(let style=0;style<ROWS;style++){
   ctx.save();ctx.translate(0,style*STAMP);
   if(style<3){
    roundedOctagon(ctx,4,4,36,36,8);
    ctx.fillStyle=color;ctx.fill();
    ctx.fillStyle=style===0?"#fff2cb14":style===1?"#22183750":"#fff6b6a0";ctx.fill();
    if(style){
     ctx.save();ctx.clip();
     const shade=ctx.createLinearGradient(0,5,0,34);
     shade.addColorStop(0,style===2?"#fff7a6":"#25243665");
     shade.addColorStop(.35,"transparent");
     shade.addColorStop(1,"#fffcdfad");
     ctx.fillStyle=shade;ctx.fillRect(4,4,32,32);ctx.restore();
     if(style===2){ctx.strokeStyle="#fff7b2";ctx.lineWidth=2.6;ctx.stroke();}
    }
   }else{
    if(style===4){
     ctx.beginPath();ctx.ellipse(20,34,15,4,0,0,Math.PI*2);
     ctx.fillStyle="#34203b56";ctx.fill();
    }
    roundedOctagon(ctx,3,2,37,36,9);
    ctx.fillStyle=color;ctx.fill();ctx.save();ctx.clip();
    const rim=ctx.createLinearGradient(6,4,31,34);
    rim.addColorStop(0,"#fffaf898");rim.addColorStop(.44,"#ffffff18");rim.addColorStop(1,"#170b3c91");
    ctx.fillStyle=rim;ctx.fillRect(3,2,34,34);
    facet(ctx,[[3,11],[12,2],[15,9],[9,15],[3,16]],"#fffbe294");
    facet(ctx,[[37,11],[36,27],[27,36],[12,36],[15,29],[27,28],[31,21]],"#29123a40");
    facet(ctx,[[12,9],[27,7],[31,12],[31,22],[25,28],[14,28],[9,22],[9,15]],color);
    const glow=ctx.createRadialGradient(15,12,1,19,16,16);
    glow.addColorStop(0,"#fff8e482");glow.addColorStop(1,"transparent");
    ctx.fillStyle=glow;ctx.fill();
    ctx.restore();
   }
   ctx.restore();
  }
  ctx.restore();
 });
 return sheet;
}

function layer(host,name,opaque=false){
 const canvas=document.createElement("canvas");
 canvas.className=name;canvas.setAttribute("aria-hidden","true");
 release(canvas);
 const ctx=canvas.getContext("2d",{alpha:!opaque});
 if(!ctx)return null;
 host.append(canvas);
 return {canvas,ctx};
}

function beltTrack(width,height){
 const radius=Math.max(1,height/2-BELT_INSET),left=BELT_INSET+radius,right=width-left;
 const points=[[right,BELT_INSET],[left,BELT_INSET]];
 for(let i=1;i<=12;i++){
  const angle=(-.5-i/12)*Math.PI;
  points.push([left+Math.cos(angle)*radius,height/2+Math.sin(angle)*radius]);
 }
 points.push([right,height-BELT_INSET]);
 for(let i=1;i<=12;i++){
  const angle=(.5-i/12)*Math.PI;
  points.push([right+Math.cos(angle)*radius,height/2+Math.sin(angle)*radius]);
 }
 let distance=0;
 const distances=points.map(([x,y],i)=>{
  if(i)distance+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
  return distance;
 });
 return points.map(([x,y],i)=>({offset:distances[i]/distance,transform:`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`}));
}

function mount({host,board,shelf,activate,onIdle,onError}){
 const base=layer(board,"grain-mosaic",true);
 if(!base)throw new Error("Grain board canvas is unavailable");
 let lift=null;
 function ensureLift(){
  if(lift)return lift;
  lift=layer(board,"grain-lift");
  if(!lift)return null;
  scaleLayer(lift);
  return lift;
 }
 function scaleLayer({canvas,ctx}){
  canvas.width=canvas.height=Math.min(MAX_BOARD_PIXELS,Math.ceil(size*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function clearLift(){
  if(!lift)return;
  release(lift.canvas);lift.canvas.remove();lift=null;
 }
 const cargo=shelf.querySelector(".grain-cargo");
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 const tokens=new Map(),beltAnimations=new Map();
 let painting=null,loadingPainting=null;
 const abort=new AbortController(),listeners={signal:abort.signal};
 base.canvas.addEventListener("contextlost",()=>onError(new Error("Grain board canvas lost")),listeners);
 let puzzle,target,palette,atlas,atlasURL,step=0,size=0,dpr=1,painted,frame=0;
 let selection=null,raised=null,liftAnimation,flight=null,cursor=0,boardDirty=true,rail="",track=[];
 const observer=new ResizeObserver(resize);
 function resize(){
  const w=board.clientWidth,h=shelf.clientHeight,trackWidth=shelf.clientWidth;
  if(!puzzle||!w||!h||!trackWidth)return;
  const geometry=trackWidth+"x"+h;
  if(rail!==geometry){
   rail=geometry;track=beltTrack(trackWidth,h);
   for(const [node,entry] of beltAnimations)circulate(node,entry.phase);
   if(flight){stopFlight();onIdle();}
  }
  const resolution=Math.min(devicePixelRatio||1,2,MAX_BOARD_PIXELS/w);
  if(w!==size||dpr!==resolution){
   size=w;dpr=resolution;step=size/puzzle.size;
   scaleLayer(base);
   clearLift();
   painted=new Int16Array(target.length).fill(-1);
   raised=null;boardDirty=true;
  }
  schedule();
 }
 function stamp(ctx,color,kind,x,y,width){
  ctx.drawImage(atlas,color*STAMP,kind*STAMP,STAMP,STAMP,x-width*.5,y-width*.5,width,width);
 }
 function point(index){
  return {x:(index%puzzle.size+.5)*step,y:(Math.floor(index/puzzle.size)+.5)*step};
 }
 function paintBoard(){
  const ctx=base.ctx;
  for(let i=0;i<target.length;i++){
   const goal=target[i],gem=puzzle.board[i],hidden=raised?.indices.has(i)||flight?.hidden.has(i);
   const socket=gem<0||hidden,kind=socket?(selection?.color===goal&&gem<0?2:1):0;
   const state=(gem+1)*8+kind+(hidden?4:0);
   if(painted[i]===state)continue;
   painted[i]=state;
   const {x,y}=point(i);
   // Flush target-color tiles give the painting its silhouette without individual grid borders.
   const col=i%puzzle.size,row=Math.floor(i/puzzle.size);
   const x0=Math.round(col*step*dpr)/dpr,y0=Math.round(row*step*dpr)/dpr;
   const x1=Math.round((col+1)*step*dpr)/dpr,y1=Math.round((row+1)*step*dpr)/dpr;
   if(!socket&&gem===goal){
    if(painting){
     const w=painting.naturalWidth/puzzle.size,h=painting.naturalHeight/puzzle.size;
     ctx.drawImage(painting,col*w,row*h,w,h,x0,y0,x1-x0,y1-y0);
    }else{
     ctx.fillStyle=palette[goal];ctx.fillRect(x0,y0,x1-x0,y1-y0);
    }
    continue;
   }
   ctx.fillStyle="#f5e8c6";ctx.fillRect(x0,y0,x1-x0,y1-y0);
   ctx.globalAlpha=socket ? .33 : .6;ctx.fillStyle=palette[goal];ctx.fillRect(x0,y0,x1-x0,y1-y0);ctx.globalAlpha=1;
   if(socket||gem!==goal)stamp(ctx,goal,kind,x,y,step);
   if(gem>=0&&!hidden)stamp(ctx,gem,3,x,y,step*(gem===goal?1.05:.98));
  }
 }
 function schedule(){if(!frame&&size&&!document.hidden)frame=requestAnimationFrame(render);}
 function render(){
  frame=0;
  if(!puzzle||document.hidden)return;
  const group=selection?.source==="board"?selection:null;
  const key=group?group.color+":"+group.indices.length+":"+group.indices[0]:null;
  if((raised?.key??null)!==key){
   liftAnimation?.cancel();
   if(group&&ensureLift()){
    lift.ctx.clearRect(0,0,size,size);
    for(const i of group.indices){
     const {x,y}=point(i);stamp(lift.ctx,group.color,4,x,y,step*1.2);
    }
    raised={key,indices:new Set(group.indices)};
    lift.canvas.style.transform="translateY(-"+Math.min(step*.42,9)+"px)";
    if(!motion.matches)liftAnimation=lift.canvas.animate(
     [{transform:"translateY(0)"},{transform:lift.canvas.style.transform}],{duration:150,easing:"ease-out"});
   }else if(raised){
    const previous=raised;
    const lower=()=>{
     if(raised!==previous)return;
     raised=null;clearLift();boardDirty=true;schedule();
    };
    if(flight||motion.matches)lower();
    else{
     liftAnimation=lift.canvas.animate(
      [{transform:lift.canvas.style.transform},{transform:"translateY(0)"}],{duration:140,easing:"ease-in",fill:"forwards"});
     liftAnimation.onfinish=lower;
    }
   }
   boardDirty=true;
  }
  if(boardDirty){boardDirty=false;paintBoard();}
 }
 function styleSprite(node,color){
  node.style.backgroundImage=atlasURL;
  node.style.backgroundSize=(palette.length*100)+"% "+(ROWS*100)+"%";
  node.style.backgroundPosition=(100*color/(palette.length-1))+"% 75%";
 }
 function circulate(node,phase){
  beltAnimations.get(node)?.animation?.cancel();
  const animation=track.length?node.animate(track,{duration:BELT_PERIOD,iterations:Infinity,delay:phase}):null;
  if(animation&&(document.hidden||motion.matches||node.matches(":focus-visible"))){animation.currentTime=0;animation.pause();}
  beltAnimations.set(node,{phase,animation});
 }
 function setMotion(){
  for(const [node,{animation}] of beltAnimations){
   if(!animation)continue;
   if(document.hidden||motion.matches||node.matches(":focus-visible"))animation.pause();
   else animation.play();
  }
 }
 motion.addEventListener("change",setMotion);
 function visibility(){
  setMotion();
  if(document.hidden){
   cancelAnimationFrame(frame);frame=0;liftAnimation?.cancel();stopFlight();
  }else if(puzzle){
   // A move is already committed to the puzzle; repaint it rather than replaying a flight.
   raised=null;clearLift();boardDirty=true;
   schedule();onIdle();
  }
 }
 document.addEventListener("visibilitychange",visibility);
 function groups(){
  const byColor=new Map(),next=new Map();
  puzzle.shelf.forEach((color,index)=>{
   if(!byColor.has(color))byColor.set(color,[]);
   byColor.get(color).push(index);
  });
  const spare=Math.max(0,Math.min(16,Math.ceil(puzzle.shelf.length/8))-byColor.size);
  for(const [color,indices] of byColor){
   // Stack larger loads across several physical parcels. Every parcel represents actual saved jewels.
   const parcels=1+Math.floor(indices.length*spare/puzzle.shelf.length);
   for(let i=0;i<parcels;i++){
    const from=Math.floor(i*indices.length/parcels),to=Math.floor((i+1)*indices.length/parcels);
    next.set(color+":"+i,{color,index:indices[from],count:to-from,first:i===0});
   }
  }
  for(const [key,node] of tokens)if(!next.has(key)){
   beltAnimations.get(node)?.animation?.cancel();beltAnimations.delete(node);
   node.remove();tokens.delete(key);
  }
  let slot=0;
  for(const [key,{color,index,count,first}] of next){
   let node=tokens.get(key);
   if(!node){
    node=document.createElement("button");node.type="button";node.className="grain-parcel";
    node.dataset.color=color;node.tabIndex=first?0:-1;
    node.append(document.createElement("i"),document.createElement("b"));
    node.addEventListener("click",()=>activate("shelf",Number(node.dataset.slot)));
    node.addEventListener("focus",setMotion);node.addEventListener("blur",setMotion);
    styleSprite(node.firstElementChild,color);cargo.append(node);tokens.set(key,node);
   }
   const phase=-BELT_PERIOD*slot++/next.size;
   if(beltAnimations.get(node)?.phase!==phase)circulate(node,phase);
   if(node.dataset.slot!==String(index))node.dataset.slot=index;
   const label="Color "+(color+1)+" · "+count+" jewels on conveyor";
   if(node.getAttribute("aria-label")!==label)node.setAttribute("aria-label",label);
   const pressed=String(selection?.source==="shelf"&&selection.color===color);
   if(node.getAttribute("aria-pressed")!==pressed)node.setAttribute("aria-pressed",pressed);
   if(node.lastElementChild.textContent!==String(count))node.lastElementChild.textContent=count;
  }
 }
 function beltPoints(color){
  const bounds=host.getBoundingClientRect();
  const points=[...tokens.values()].filter(node=>Number(node.dataset.color)===color).map(node=>{
   const rect=node.getBoundingClientRect();
   return {index:Number(node.dataset.slot),x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2,size:rect.width};
  });
  if(points.length)return points;
  const rect=shelf.getBoundingClientRect();
  return [{index:0,x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2,size:32}];
 }
 function port(points,index){
  return points.findLast(point=>point.index<=index)||points[0];
 }
 function boardPoint(index){
  const {x,y}=point(index),rect=board.getBoundingClientRect(),bounds=host.getBoundingClientRect();
  return {x:x+rect.left-bounds.left+board.clientLeft,y:y+rect.top-bounds.top+board.clientTop,size:step};
 }
 function stopFlight(){
  if(!flight)return;
  clearTimeout(flight.timer);
  for(const animation of flight.node.getAnimations({subtree:true}))animation.cancel();
  flight.node.remove();flight=null;boardDirty=true;
 }
 function transfer(main,origins){
  if(!main||motion.matches||!size||document.hidden)return;
  const node=document.createElement("div");node.className="grain-flight";node.setAttribute("aria-hidden","true");
  host.append(node);
  const hidden=new Set();
  let duration=0;
  const trips=[main,...(main.returns||[])];
  let budget=FLIGHT_LIMIT;
  for(const [index,trip] of trips.entries()){
   const move=trip,origin=origins.get(trip);
   const delay=trip===main?0:main.destination==="shelf"&&trip.color===main.color?490:145;
   if(move.destination==="board")for(const cell of move.arrivals)hidden.add(cell);
   const arriving=move.destination==="shelf"?beltPoints(move.color):null;
   const n=Math.min(Math.floor(budget/(trips.length-index)),move.arrivals.length);
   budget-=n;
   for(let sample=0;sample<n;sample++){
    const i=Math.floor(sample*move.arrivals.length/n);
    const a=origin?port(origin,move.departures[i]):boardPoint(move.departures[i]);
    const b=arriving?port(arriving,move.arrivals[i]):boardPoint(move.arrivals[i]);
    const jewel=document.createElement("i");styleSprite(jewel,move.color);
    jewel.style.cssText+=`left:${a.x}px;top:${a.y}px;width:${a.size}px;height:${a.size}px`;
    node.append(jewel);
    const x=b.x-a.x,y=b.y-a.y,scale=b.size/a.size;
    jewel.animate([
     {transform:"translate(-50%,-65%) scale(1.15)"},
     {transform:`translate(calc(-50% + ${x*.64}px),calc(-50% + ${y*.58-22}px)) scale(${1+(scale-1)*.65})`,offset:.61},
     {transform:`translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(${scale*1.13})`,offset:.9},
     {transform:`translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(${scale})`}
    ],{duration:350,delay:delay+sample*6,fill:"both",easing:"ease-out"});
   }
   duration=Math.max(duration,delay+365+n*6);
  }
  flight={node,hidden,timer:setTimeout(()=>{
   stopFlight();schedule();onIdle();
  },duration)};
 }
 function update(next,nextTarget,nextPalette,selected,move,imageURL){
  if(puzzle!==next){
   puzzle=next;target=nextTarget;palette=colorsFor(nextPalette);atlas=makeAtlas(palette);
   atlasURL='url("'+atlas.toDataURL()+'")';
   painting=null;
   if(imageURL){
    const image=new Image();
    loadingPainting=image;image.decoding="async";
    image.onload=()=>{
     if(puzzle!==next)return;
     loadingPainting=null;painting=image;painted?.fill(-1);boardDirty=true;schedule();
    };
    image.onerror=()=>{loadingPainting=null;};
    image.src=imageURL;
   }
   cursor=Math.max(0,puzzle.board.findIndex((color,i)=>color>=0&&color!==target[i]));
   size=0;
  }
  selection=selected;
  const origins=new Map();
  if(move)for(const trip of [move,...(move.returns||[])]){
   if(trip.source==="shelf")origins.set(trip,beltPoints(trip.color));
  }
  if(move){stopFlight();liftAnimation?.cancel();}
  groups();
  transfer(move,origins);
  boardDirty=true;schedule();
 }
 shelf.addEventListener("click",event=>{
  if(selection?.source==="board"&&!event.target.closest(".grain-parcel"))activate("shelf",-1);
 },listeners);
 // Use the rendered canvas bounds, including fractional tablet scaling. Touch clicks
 // can report detail=0 in WebKit; keyboard activation is handled separately below.
 board.addEventListener("pointerup",event=>{
  if(!size||!event.isPrimary||event.button!==0)return;
  const rect=base.canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const px=(event.clientX-rect.left)*puzzle.size/rect.width;
  const py=(event.clientY-rect.top)*puzzle.size/rect.height;
  const x=Math.floor(px),y=Math.floor(py);
  if(x<0||y<0||x>=puzzle.size||y>=puzzle.size)return;
  let index=y*puzzle.size+x;
  // A fingertip just outside a tiny matching socket can snap to its nearest
  // eligible neighbor, but a direct matching socket always takes priority.
  if(event.pointerType==="touch"&&selection&&(puzzle.board[index]!==-1||target[index]!==selection.color)){
   let distance=1.25;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const cx=x+dx,cy=y+dy,i=cy*puzzle.size+cx;
    if(cx<0||cy<0||cx>=puzzle.size||cy>=puzzle.size||puzzle.board[i]!==-1||target[i]!==selection.color)continue;
    const d=Math.hypot(px-cx-.5,py-cy-.5);
    if(d<distance){distance=d;index=i;}
   }
  }
  cursor=index;activate("board",cursor);
 },listeners);
 const focus=document.createElement("i");focus.className="grain-cursor";board.append(focus);
 function describe(){
  if(!size)return;
  const position=point(cursor);
  focus.style.cssText=`left:${position.x-step/2}px;top:${position.y-step/2}px;width:${step}px;height:${step}px`;
  const color=puzzle.board[cursor];
  board.setAttribute("aria-label",`Jewel board · Row ${Math.floor(cursor/puzzle.size)+1}, column ${cursor%puzzle.size+1} · ${color<0?"Empty socket for color "+(target[cursor]+1):"Color "+(color+1)}`);
 }
 board.addEventListener("focus",describe,listeners);
 board.addEventListener("keydown",event=>{
  if(!size)return;
  const move={ArrowUp:-puzzle.size,ArrowDown:puzzle.size,ArrowLeft:-1,ArrowRight:1}[event.key];
  if(event.key==="Enter"||event.key===" "){event.preventDefault();activate("board",cursor);describe();}
  else if(move!==undefined){event.preventDefault();cursor=Math.max(0,Math.min(target.length-1,cursor+move));describe();}
 },listeners);
 return {show(){observer.observe(board);observer.observe(shelf);resize();},update,busy:()=>Boolean(flight),
  dispose(){
   puzzle=null;observer.disconnect();cancelAnimationFrame(frame);liftAnimation?.cancel();stopFlight();
   motion.removeEventListener("change",setMotion);document.removeEventListener("visibilitychange",visibility);
   for(const {animation} of beltAnimations.values())animation?.cancel();
   beltAnimations.clear();tokens.clear();abort.abort();
   if(loadingPainting){loadingPainting.onload=loadingPainting.onerror=null;loadingPainting.removeAttribute("src");loadingPainting=null;}
   painting=null;
   clearLift();release(base.canvas);
   if(atlas)release(atlas);
   atlas=null;atlasURL=null;painted=null;
  }};
}
root.SunpatchGrainBoard={mount,colorsFor};
})(window);
