(function(root){
"use strict";
const spec=root.SunpatchConfectionery,rules=root.SunpatchSimple,game=rules.confectionery;
const {W,H,LAUNCH,RADII,FAMILIES,IDS,COLLECTIONS,BATCH_SIZE}=spec;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const atlas=new Image(),sprites=new Map();
atlas.onload=()=>{
 const source=document.createElement("canvas");
 source.width=atlas.naturalWidth;source.height=atlas.naturalHeight;
 const context=source.getContext("2d",{willReadFrequently:true});
 context.drawImage(atlas,0,0);
 const {data}=context.getImageData(0,0,source.width,source.height),cell=source.width/5;
 for(const [row,id] of IDS.entries())for(let level=0;level<RADII.length;level++){
  const x=level*cell,y=row*cell;
  let left=cell,top=cell,right=-1,bottom=-1;
  for(let py=0;py<cell;py++)for(let px=0;px<cell;px++)if(data[((y+py)*source.width+x+px)*4+3]>128){
   left=Math.min(left,px);top=Math.min(top,py);right=Math.max(right,px);bottom=Math.max(bottom,py);
  }
  if(right>=left)sprites.set(id+":"+level,[x+left,y+top,right-left+1,bottom-top+1]);
 }
};
atlas.src=root.SunpatchConfectioneryAtlas;
const make=(tag,className="",text="")=>Object.assign(document.createElement(tag),{className,textContent:text});
const money=new Intl.NumberFormat();
function icon(id,level=0){
 const el=make("span","confection-icon");
 el.setAttribute("aria-hidden","true");
 el.style.setProperty("--column",level);
 el.style.setProperty("--row",IDS.indexOf(id));
 el.style.backgroundImage="url("+root.SunpatchConfectioneryAtlas+")";
 return el;
}

function mount({host,getFarm,onChange}){
 host.innerHTML=`
  <div class="confection-workbench">
   <div class="confection-tray">
    <label class="confection-table-choice"><span class="confection-sr">Table</span><select data-collection aria-label="Choose confection table"></select></label>
    <div class="confection-recipes" role="group" aria-label="Recipes"></div>
    <button type="button" data-sound aria-pressed="false">Sound off</button>
   </div>
   <div class="confection-play">
    <canvas width="840" height="1020" aria-label="Sliding merge table. Tap to aim. With a keyboard, use the arrow keys to move the launcher and Space to shoot." tabindex="0"></canvas>
   </div>
   <aside class="confection-orders" aria-label="Tasting orders"></aside>
   <div class="confection-launcher">
    <div class="confection-next" aria-live="polite"></div>
    <div class="confection-ingredients" aria-label="Batch ingredients"></div>
    <button type="button" data-prepare></button>
    <button type="button" data-slide hidden>Slide</button>
    <button type="button" data-pack aria-pressed="false" aria-label="Pack away a sweet">Pack</button>
    <p class="confection-feedback" role="status"></p>
   </div>
  </div>`;
 const find=selector=>host.querySelector(selector);
 const canvas=find("canvas"),ctx=canvas.getContext("2d"),notice=find("[role=status]"),collection=find("[data-collection]");
 const recipes=find(".confection-recipes"),ingredients=find(".confection-ingredients"),orders=find(".confection-orders");
 const next=find(".confection-next"),prepare=find("[data-prepare]"),slide=find("[data-slide]"),packButton=find("[data-pack]"),soundButton=find("[data-sound]");
 for(const [index,c] of COLLECTIONS.entries())collection.append(new Option(c.name,index));
 let frame=0,last=0,acc=0,visible=false,aim=null,startX=W/2,pack=false,pointer=null,dragging=false;
 let sparks=[],lastUI="",lastSave=0,dirty=false,lastRefresh=0,latestMerge=0,chain=0,sound=null;
 const save=()=>{dirty=false;onChange({ok:true,action:"confectionery"});};
 const say=text=>{if(notice.textContent!==text)notice.textContent=text;};
 function sprite(family,level,x,y,r){
  const data=sprites.get(family+":"+level);
  if(data){
   const [sx,sy,w,h]=data,scale=r*1.95/Math.max(w,h);
   ctx.drawImage(atlas,sx,sy,w,h,x-w*scale/2,y-h*scale/2,w*scale,h*scale);
  }else if(atlas.complete&&atlas.naturalWidth){
   const cell=atlas.naturalWidth/5;
   ctx.drawImage(atlas,level*cell,IDS.indexOf(family)*cell,cell,cell,x-r,y-r,2*r,2*r);
  }
 }
 function refresh(){
  const farm=getFarm(),state=game.state(farm),b=game.board(farm),id=game.family(farm),count=game.remaining(farm,id);
  const ids=COLLECTIONS[state.selected].ids,tickets=ids.map(k=>game.order(farm,k));
  const parts=Object.entries(FAMILIES[id].inputs).map(([key,n])=>[key,n,game.available(farm,key)]);
  const blocker=count?game.ready(farm,id):game.batchBlock(farm,id);
  const key=JSON.stringify([state.selected,b.next,ids.map(k=>game.remaining(farm,k)),tickets,parts,blocker,pack]);
  if(key===lastUI)return;
  lastUI=key;
  const focused=document.activeElement?.dataset.recipe;
  collection.value=state.selected;
  recipes.replaceChildren(...ids.map(k=>{
   const btn=make("button","confection-recipe");
   btn.type="button";btn.dataset.recipe=k;
   btn.setAttribute("aria-label",FAMILIES[k].name);
   btn.setAttribute("aria-pressed",String(k===id));
   btn.append(icon(k),make("span","confection-count",String(game.remaining(farm,k))));
   return btn;
  }));
  if(focused)recipes.querySelector(`[data-recipe="${focused}"]`)?.focus({preventScroll:true});
  orders.replaceChildren(...ids.map((k,i)=>{
   const t=tickets[i],advanced=t.best>=t.stage,label=FAMILIES[k].name;
   const el=make("article","confection-order");
   el.setAttribute("aria-label",`${label} tasting order${t.completed?": "+t.completed+" filled":""}`);
   el.classList.toggle("confection-order-complete",sparks.some(e=>e.family===k&&e.bonus));
   const art=icon(k,t.stage),line=make("strong","",label);
   const terms=make("small","",`${t.count}/${t.target} · ${money.format(t.reward)} gold`);
   const milestone=make("small","confection-milestone",advanced?"✓ Showcase made":"Make "+FAMILIES[k].stages[t.stage]);
   const meter=make("progress");meter.value=t.count;meter.max=t.target;meter.setAttribute("aria-label",label+" order progress");
   el.append(art,line,terms,milestone,meter);
   return el;
  }));
  next.replaceChildren(icon(id),make("span","",count?`Next · ${count} ready`:"Next batch"),make("strong","",FAMILIES[id].name));
  ingredients.replaceChildren(...parts.map(([key,need,have])=>{
   const name=rules.production.product(key)?.name||key;
   const el=make("span","confection-ingredient");
   el.title=`${name}: ${have} free, ${need} needed`;el.setAttribute("aria-label",el.title);
   if(have<need)el.classList.add("confection-short");
   const sprite=root.SunpatchEstateArt.icon(key,25);
   if(sprite)el.append(sprite);
   el.append(make("b","",`${have}/${need}`));
   return el;
  }));
  ingredients.hidden=!!count;
  prepare.hidden=!!count;
  prepare.textContent="Prepare "+BATCH_SIZE+" pieces";
  prepare.disabled=!count&&!!blocker;
  prepare.title=blocker;
  slide.hidden=!count;
  slide.disabled=!!blocker;
  slide.title=blocker;
  packButton.setAttribute("aria-pressed",String(pack));
  if(pack)say("Tap a piece to clear space.");
  else if(blocker)say(blocker);
  else if(!sparks.length)say(count?"Tap to aim · Start from the gold line to move the launcher.":"Prepare a tray to start.");
 }
 function draw(){
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,W,H);
  const felt=ctx.createRadialGradient(W/2,H*.42,16,W/2,H*.5,H*.66);
  felt.addColorStop(0,"#fff4e5");felt.addColorStop(1,"#edc7ad");
  ctx.fillStyle="#b27353";ctx.fillRect(0,0,W,H);
  ctx.beginPath();ctx.roundRect(5,5,W-10,H-10,19);ctx.fillStyle="#f5cf9f";ctx.fill();
  ctx.beginPath();ctx.roundRect(11,11,W-22,H-22,14);ctx.fillStyle=felt;ctx.fill();
  ctx.strokeStyle="#9a66463c";ctx.lineWidth=2;ctx.stroke();
  ctx.setLineDash([6,6]);ctx.strokeStyle="#aa715e";ctx.beginPath();ctx.moveTo(12,LAUNCH);ctx.lineTo(W-12,LAUNCH);ctx.stroke();ctx.setLineDash([]);
  const farm=getFarm(),b=game.board(farm),id=game.family(farm);
  if(!pack&&game.remaining(farm,id)){
   const target=aim||{x:startX,y:30},hint=game.guide(farm,target.x,target.y,startX);
   ctx.strokeStyle="#806247b0";ctx.lineWidth=2.5;ctx.setLineDash([3,7]);ctx.lineCap="round";
   ctx.beginPath();
   hint.points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.stroke();ctx.setLineDash([]);
   if(hint.target&&hint.target.family===id&&hint.target.level===0){
    ctx.strokeStyle="#b47825";ctx.beginPath();ctx.arc(hint.target.x,hint.target.y,RADII[0]+4,0,Math.PI*2);ctx.stroke();
   }
  }
  for(const p of b.pieces){
   const r=RADII[p.level],animation=sparks.find(e=>e.family===p.family&&e.level===p.level&&Math.hypot(e.x-p.x,e.y-p.y)<r);
   const pop=animation&&!motion.matches ? .22*Math.sin(Math.min(1,(1-animation.life)*3)*Math.PI):0;
   ctx.fillStyle="#5d371b2c";ctx.beginPath();ctx.ellipse(p.x,p.y+r*.72,r*.76,r*.24,0,0,Math.PI*2);ctx.fill();
   sprite(p.family,p.level,p.x,p.y,r*(1+pop));
  }
  if(game.remaining(farm,id)&&!pack)sprite(id,0,startX,LAUNCH,RADII[0]);
  for(const s of sparks){
   ctx.save();ctx.globalAlpha=Math.min(1,s.life*2);
   if(!motion.matches)for(let i=0;i<(s.level>=3?14:8);i++){
    const angle=i*Math.PI*2/(s.level>=3?14:8),travel=14+(1-s.life)*56;
    ctx.fillStyle=i%3===0?FAMILIES[s.family].color:"#fff8cc";
    ctx.beginPath();ctx.arc(s.x+Math.cos(angle)*travel,s.y+Math.sin(angle)*travel,2+i%3,0,Math.PI*2);ctx.fill();
   }
   ctx.fillStyle="#6f3627";ctx.font="bold 17px sans-serif";ctx.textAlign="center";
   ctx.fillText(s.bonus?"Order · +"+s.bonus+" gold":s.chain>1?"Chain ×"+s.chain+" · +1":s.level>=3?"Premium · +1":"+1",s.x,Math.max(31,s.y-15-(1-s.life)*38));
   ctx.restore();
  }
 }
 function chime(level,chain){
  if(!sound||sound.state!=="running")return;
  for(const [i,ratio] of [1,1.5].entries()){
   const note=sound.createOscillator(),volume=sound.createGain(),start=sound.currentTime+i*.07;
   note.frequency.value=(390+45*level+22*Math.min(5,chain))*ratio;
   volume.gain.setValueAtTime(.045,start);volume.gain.exponentialRampToValueAtTime(.001,start+.19);
   note.connect(volume).connect(sound.destination);note.start(start);note.stop(start+.2);
  }
 }
 function tick(now){
  frame=0;if(!visible)return;
  const elapsed=last?Math.min(.08,(now-last)/1000):0;last=now;acc+=elapsed;
  const farm=getFarm(),moving=game.board(farm).pieces.some(p=>p.vx||p.vy);
  while(acc>=1/60){
   for(const event of game.step(farm,1/60)){
    chain=now-latestMerge<700?chain+1:1;latestMerge=now;
    sparks.push({...event,chain,life:1});
    chime(event.level,chain);
    say(event.bonus?`Tasting order complete · +${event.bonus} gold`:
     `+1 ${event.level>=3?"premium ":""}${FAMILIES[event.family].name.toLowerCase()}${chain>1?" · Chain ×"+chain:""}`);
    dirty=true;
   }
   acc-=1/60;
  }
  sparks=sparks.filter(s=>(s.life-=elapsed)>0);
  if(moving)dirty=true;
  if(dirty&&now-lastSave>=900){lastSave=now;save();}
  if(now-lastRefresh>=220){lastRefresh=now;refresh();}
  draw();frame=requestAnimationFrame(tick);
 }
 function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
 function moveLauncher(x){startX=Math.max(RADII[0],Math.min(W-RADII[0],x));}
 function fire(target){
  const result=game.launch(getFarm(),target.x,target.y,startX);
  if(result.ok){chain=0;latestMerge=0;save();lastUI="";refresh();}
  else say(result.message);
  draw();
 }
 collection.addEventListener("change",()=>{game.choose(getFarm(),Number(collection.value));pack=false;startX=W/2;sparks=[];save();refresh();});
 recipes.addEventListener("click",event=>{
  const recipe=event.target.closest("[data-recipe]")?.dataset.recipe;
  if(recipe&&game.selectNext(getFarm(),recipe)){save();refresh();}
 });
 prepare.addEventListener("click",()=>{
  const result=game.prepare(getFarm());
  if(result.ok){save();refresh();}
  else say(result.message);
 });
 soundButton.addEventListener("click",async()=>{
  if(sound){await sound.close();sound=null;}
  else{
   const Audio=root.AudioContext||root.webkitAudioContext;
   if(!Audio)return;
   try{sound=new Audio();await sound.resume();}catch{sound=null;}
  }
  soundButton.textContent=sound?"Sound on":"Sound off";soundButton.setAttribute("aria-pressed",String(!!sound));
 });
 canvas.addEventListener("pointerdown",e=>{
  if(!visible||pointer!==null)return;
  const p=point(e);
  if(pack){
   const piece=game.board(getFarm()).pieces.slice().reverse().find(x=>Math.hypot(x.x-p.x,x.y-p.y)<=RADII[x.level]);
   if(piece){game.pack(getFarm(),piece.id);save();pack=false;refresh();draw();}
   return;
  }
  pointer=e.pointerId;canvas.setPointerCapture(pointer);dragging=p.y>LAUNCH-44;
  if(dragging)moveLauncher(p.x);
  aim=dragging?{x:startX,y:30}:p;draw();
 });
 canvas.addEventListener("pointermove",e=>{
  if(pointer!==e.pointerId)return;
  const p=point(e);
  if(dragging&&p.y>LAUNCH-35){moveLauncher(p.x);aim={x:startX,y:30};}
  else aim=p;
 });
 canvas.addEventListener("pointerup",e=>{if(pointer!==e.pointerId)return;const target=aim;pointer=null;aim=null;if(target)fire(target);});
 canvas.addEventListener("pointercancel",()=>{pointer=null;aim=null;});
 slide.addEventListener("click",()=>fire({x:startX,y:30}));
 packButton.addEventListener("click",()=>{pack=!pack;refresh();});
 canvas.addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight"," ","Enter"].includes(e.key))return;
  e.preventDefault();
  if(e.key==="ArrowLeft")moveLauncher(startX-24);
  else if(e.key==="ArrowRight")moveLauncher(startX+24);
  else fire({x:startX,y:30});
  draw();
 });
 return {
  show(){
   if(visible)return;
   visible=true;last=0;acc=0;lastUI="";refresh();frame=requestAnimationFrame(tick);
  },
  hide(){
   if(!visible)return;
   visible=false;cancelAnimationFrame(frame);frame=0;pointer=null;aim=null;pack=false;
   if(dirty)save();
  }
 };
}
root.SunpatchConfectioneryUI={mount};
})(window);
