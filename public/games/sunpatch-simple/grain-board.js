/* One visible surface for the jewels and shelf. The save model stays in bakery-core. */
(function(root){
"use strict";
const COLS=36, STAMP=40, BOARD=4096;
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>1-(1-n)**3;
const liftHeight=size=>Math.min(9,size*.39);

function surface(){
 const canvas=document.createElement("canvas");
 return {canvas,ctx:canvas.getContext("2d")};
}

function stamps(palette){
 const {canvas,ctx}=surface();
 canvas.width=STAMP*palette.length;canvas.height=STAMP*5;
 palette.forEach((color,index)=>{
  const x=index*STAMP+STAMP/2;
  for(let kind=0;kind<3;kind++){
   const y=kind*STAMP+STAMP/2;
   circle(ctx,x,y,18,kind===2?"#fff8c6":"#b77a50");
   circle(ctx,x,y,kind===2?15:16,color);
   circle(ctx,x,y,kind===2?15:16,["#f3e5c846","#3220164d","#fff5bd66"][kind]);
   ctx.strokeStyle=kind===2?"#fffce4":"#44231555";ctx.lineWidth=kind===2?2:1.8;
   ctx.beginPath();ctx.arc(x,y,14,Math.PI,Math.PI*2);ctx.stroke();
  }
  for(let kind=3;kind<5;kind++){
   const y=kind*STAMP+17;
   ctx.fillStyle=kind===4?"#3f281356":"#48291342";
   ctx.beginPath();ctx.ellipse(x+1,y+(kind===4?9:11),kind===4?15:14,kind===4?8:5,0,0,Math.PI*2);ctx.fill();
   const glass=ctx.createRadialGradient(x-6,y-7,0,x,y,16);
   glass.addColorStop(0,"#fffef7");glass.addColorStop(.21,"#fffbe5");glass.addColorStop(.48,color);glass.addColorStop(.88,color);glass.addColorStop(1,"#332019cc");
   circle(ctx,x,y,15,glass);
  }
 });
 return canvas;
}

function circle(ctx,x,y,r,color){
 ctx.fillStyle=color;
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}

function mount({host,board,shelf,activate,onIdle}){
 const live=surface(),base=surface();
 base.canvas.className="grain-base";
 live.canvas.className="grain-canvas";
 for(const {canvas} of [base,live])canvas.setAttribute("aria-hidden","true");
 host.prepend(base.canvas,live.canvas);
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 let puzzle,target,atlas,layout,paintedBoard,paintedShelf,frame=0,visible=false,capacity=0,dirty=true;
 let selection=null,lifts=new Map(),flight=null;
 const cursors={board:0,shelf:0};
 const panes={board,shelf},points=[];

 const observer=new ResizeObserver(resize);
 function show(){
  if(visible)return;
  visible=true;
  observer.observe(host);observer.observe(board);observer.observe(shelf);
  resize();
 }
 function hide(){
  visible=false;observer.disconnect();cancelAnimationFrame(frame);frame=0;
  layout=null;points.length=0;flight=null;lifts.clear();selection=null;
  for(const {canvas} of [live,base]){canvas.width=1;canvas.height=1;}
 }
 function resize(){
  if(!visible||!puzzle)return;
  const bounds=host.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  const pane=(node,cols)=>{
   const rect=node.getBoundingClientRect(),inset=node===board?4:3;
   return {x:rect.left-bounds.left+inset,y:rect.top-bounds.top+inset,step:(rect.width-inset*2)/cols,rows:node===board?puzzle.size:Math.ceil(capacity/COLS),cols};
  };
  const next={w:bounds.width,h:bounds.height,dpr:Math.min(2,window.devicePixelRatio||1),board:pane(board,puzzle.size),shelf:pane(shelf,COLS)};
  if(layout&&["w","h","dpr"].every(k=>layout[k]===next[k])&&Object.keys(next.board).every(k=>layout.board[k]===next.board[k]&&layout.shelf[k]===next.shelf[k]))return;
  layout=next;points.length=0;
  for(const {canvas,ctx} of [live,base]){
   canvas.width=Math.ceil(next.w*next.dpr);canvas.height=Math.ceil(next.h*next.dpr);
   ctx.setTransform(next.dpr,0,0,next.dpr,0,0);
  }
  paintedBoard=new Int16Array(target.length).fill(-1);
  paintedShelf=new Int16Array(capacity).fill(-1);
  base.ctx.fillStyle="#f3e5c8";
  base.ctx.fillRect(next.board.x,next.board.y,next.board.step*next.board.cols,next.board.step*next.board.rows);
  base.ctx.fillStyle="#865b39";
  base.ctx.fillRect(next.shelf.x,next.shelf.y,next.shelf.step*COLS,next.shelf.step*next.shelf.rows);
  dirty=true;schedule();
 }
 function point(id){
  const onBoard=id<BOARD,pane=onBoard?layout.board:layout.shelf,i=onBoard?id:id-BOARD;
  return points[id]??={x:pane.x+(i%pane.cols+.5)*pane.step,y:pane.y+(Math.floor(i/pane.cols)+.5)*pane.step,size:pane.step};
 }
 function stamp(ctx,color,kind,x,y,size){
  ctx.drawImage(atlas,color*STAMP,kind*STAMP,STAMP,STAMP,x-size*.5,y-size*.5,size,size);
 }
 function paint(){
  if(!layout)return;
  if(paintedShelf.length!==capacity)paintedShelf=new Int16Array(capacity).fill(-1);
  const ctx=base.ctx;
  for(const [cells,values,offset] of [[paintedBoard,puzzle.board,0],[paintedShelf,puzzle.shelf,BOARD]]){
   for(let i=0;i<cells.length;i++){
    const id=i+offset,gem=values[i]??-1,goal=offset?-1:target[i];
    const kind=goal<0?0:gem===goal?0:gem<0?selection?.color===goal?2:1:0;
    const hide=lifts.has(id)||flight?.hidden.has(id);
    const code=(gem+1)*8+kind+(hide?4:0);
    if(cells[i]===code)continue;
    cells[i]=code;
    const {x,y,size}=point(id);
    ctx.fillStyle=offset?"#865b39":"#f3e5c8";
    ctx.fillRect(x-size*.5,y-size*.5,size+.02,size+.02);
    if(goal>=0&&(gem!==goal||hide))stamp(ctx,goal,kind,x,y,size);
    if(offset&&gem<0)circle(ctx,x,y,size*.39,"#bd956c");
    if(gem>=0&&!hide)stamp(ctx,gem,3,x,y,size*(offset||gem!==goal ? .91 : 1.21));
   }
  }
 }
 function schedule(){if(visible&&layout&&!frame)frame=requestAnimationFrame(draw);}
 function draw(now){
  frame=0;
  if(!visible||!layout)return;
  const {ctx,canvas}=live,{dpr}=layout;
  let animating=false,changed=false;
  for(const [id,pose] of lifts)if(pose.to===0&&now-pose.start>=150){lifts.delete(id);changed=true;}
  if(flight&&now-flight.start>=flight.duration){flight=null;changed=true;}
  if(changed||dirty){dirty=false;paint();}
  ctx.clearRect(0,0,canvas.width/dpr,canvas.height/dpr);
  for(const [id,pose] of lifts){
   const current=liftAt(pose,now),{x,y,size}=point(id);
   stamp(ctx,pose.color,4,x,y-liftHeight(size)*current,size*(.91+.25*current));
   animating||=now-pose.start<150;
  }
  if(flight){
   for(let i=0;i<flight.arrivals.length;i++){
    const a=point(flight.departures[i]),b=point(flight.arrivals[i]);
    const t=clamp((now-flight.start-Math.min(150,i*3))/370),p=ease(t),settled=t>.8;
    const arc=Math.min(27,7+Math.hypot(a.x-b.x,a.y-b.y)*.065)*Math.sin(Math.PI*p);
    const size=a.size+(b.size-a.size)*p;
    stamp(ctx,flight.color,4,a.x+(b.x-a.x)*p,a.y+(b.y-a.y)*p-arc-liftHeight(a.size)*(1-p),size*(settled?1+Math.sin((t-.8)*5*Math.PI)*.12:1.1));
   }
   animating=true;
  }
  for(const source of Object.keys(panes))if(document.activeElement===panes[source]){
   const {x,y,size}=point(cursors[source]+(source==="shelf"?BOARD:0));
   ctx.lineWidth=2;ctx.strokeStyle="#fff8d1";ctx.strokeRect(x-size*.48,y-size*.48,size*.96,size*.96);
  }
  if(animating)schedule();
  else if(changed)onIdle();
 }
 function liftAt(pose,now){return pose.from+(pose.to-pose.from)*ease(clamp((now-pose.start)/150));}
 function update(p,nextTarget,nextPalette,sel,nextCapacity,move){
  if(puzzle!==p){
   puzzle=p;target=nextTarget;atlas=stamps(nextPalette);layout=null;lifts.clear();flight=null;
   cursors.board=Math.max(0,p.board.findIndex((color,i)=>color>=0&&color!==target[i]));cursors.shelf=0;
  }
  capacity=nextCapacity;selection=sel;
  const now=performance.now();
  const desired=new Set(sel?.indices.map(i=>i+(sel.source==="shelf"?BOARD:0)));
  if(!motion.matches&&!move){
   for(const [id,pose] of lifts)if(!desired.has(id)&&pose.to)lifts.set(id,{...pose,from:liftAt(pose,now),to:0,start:now});
  }else lifts.clear();
  for(const id of desired){
   const previous=lifts.get(id);
   if(previous?.to===1)continue;
   lifts.set(id,{color:sel.color,from:motion.matches?1:previous?liftAt(previous,now):0,to:1,start:motion.matches?now-150:now});
  }
  if(move){
   const departures=move.departures.map(i=>i+(move.source==="shelf"?BOARD:0));
   const arrivals=move.arrivals.map(i=>i+(move.destination==="shelf"?BOARD:0));
   flight=motion.matches?null:{color:move.color,departures,arrivals,hidden:new Set(arrivals),start:now,duration:370+Math.min(150,(arrivals.length-1)*3)};
  }
  if(!layout)resize();
  dirty=true;schedule();
 }
 function select(source,index){
  cursors[source]=index;
  activate(source,index);
 }
 function describe(source){
  const index=cursors[source],value=source==="board"?puzzle.board[index]:puzzle.shelf[index];
  const label=source==="shelf"?"Shelf slot "+(index+1):"Board row "+(Math.floor(index/puzzle.size)+1)+", column "+(index%puzzle.size+1);
  panes[source].setAttribute("aria-label",label+(value===undefined?", empty":value<0?", empty socket for color "+(target[index]+1):", color "+(value+1)));
 }
 for(const [source,node] of Object.entries(panes)){
  node.addEventListener("click",event=>{
   if(!puzzle||!layout)return;
   if(event.detail===0){select(source,cursors[source]);describe(source);return;}
   const rect=node.getBoundingClientRect(),cols=source==="board"?puzzle.size:COLS,inset=source==="board"?4:3;
   const step=(rect.width-inset*2)/cols;
   const x=Math.floor((event.clientX-rect.left-inset)/step),y=Math.floor((event.clientY-rect.top-inset)/step);
   const i=y*cols+x;
   if(x>=0&&x<cols&&y>=0&&i<(source==="board"?target.length:capacity))select(source,i);
  });
  node.addEventListener("keydown",event=>{
   if(!puzzle||!layout)return;
   const cols=layout[source].cols,count=source==="board"?target.length:capacity;
   const offset={ArrowUp:-cols,ArrowDown:cols,ArrowLeft:-1,ArrowRight:1}[event.key];
   if(event.key===" "||event.key==="Enter"){event.preventDefault();select(source,cursors[source]);describe(source);return;}
   if(offset===undefined)return;
   event.preventDefault();
   cursors[source]=Math.max(0,Math.min(count-1,cursors[source]+offset));
   describe(source);schedule();
  });
  node.addEventListener("focus",()=>{if(puzzle)describe(source);schedule();});
  node.addEventListener("blur",()=>{schedule();});
 }
 return {show,hide,update,busy:()=>Boolean(flight),dispose(){hide();base.canvas.remove();live.canvas.remove();}};
}
root.SunpatchGrainBoard={mount};
})(window);
