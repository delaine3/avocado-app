(function(root){
"use strict";
const spec=root.SunpatchConfectionery,rules=root.SunpatchSimple,game=rules.confectionery;
const {W,H,LAUNCH,RADII,FAMILIES,IDS,COLLECTIONS,BATCH_SIZE}=spec;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const art=root.SunpatchConfectioneryArt;
const make=(tag,className="",text="")=>Object.assign(document.createElement(tag),{className,textContent:text});
function icon(assets,id,level=0){
 const el=make("img","confection-icon");
 const data=assets.sprites[id][level];
 art.request(data);
 el.alt="";el.draggable=false;el.src=art.path+data.file;
 return el;
}

function mount({host,getFarm,onChange}){
 host.innerHTML=`
  <div class="confection-workbench">
   <div class="confection-play-slot"><div class="confection-play">
    <div class="confection-board-layer"><img class="confection-board-art" alt="" draggable="false"></div>
    <canvas aria-label="Sliding merge table. Tap to aim, or activate Pack and tap sweets to clear them. With a keyboard, use the arrow keys to move the launcher and Space to shoot." tabindex="0"></canvas>
    <button type="button" data-retry hidden>Retry artwork</button>
   </div></div>
   <div class="confection-tray">
    <label class="confection-table-choice"><span class="confection-sr">Table</span><select data-collection aria-label="Choose confection table"></select></label>
    <div class="confection-recipes" role="group" aria-label="Recipes"></div><small data-progression style="display:block;font-size:.72rem"></small>
   </div>
   <div class="confection-launcher">
    <div class="confection-next" aria-live="polite"></div>
    <div class="confection-ingredients" aria-label="Batch ingredients"></div>
    <button type="button" data-prepare hidden></button>
    <button type="button" data-slide hidden>Slide</button>
    <button type="button" data-pack hidden aria-pressed="false" aria-label="Pack away sweets">Pack</button>
   </div>
   <div class="confection-receipts">
    <p class="confection-pantry" aria-label="Current Bakery pantry stock"></p>
    <p class="confection-feedback" role="status"></p>
    <p class="confection-totals" aria-label="Session production totals"></p>
   </div>
  </div>`;
 const find=selector=>host.querySelector(selector);
 const canvas=find("canvas"),ctx=canvas.getContext("2d"),notice=find("[role=status]"),collection=find("[data-collection]");
 const recipes=find(".confection-recipes"),ingredients=find(".confection-ingredients");
 const next=find(".confection-next"),prepare=find("[data-prepare]"),slide=find("[data-slide]"),packButton=find("[data-pack]"),totals=find(".confection-totals"),retry=find("[data-retry]");
 for(const [index,c] of COLLECTIONS.entries())collection.append(new Option(c.name,index));
 let frame=0,last=0,acc=0,visible=false,aim=null,startX=W/2,pack=false,pointer=null,dragging=false;
 let drawnHits=[];
 let sparks=[],lastUI="",lastSave=0,dirty=false,lastRefresh=0,latestMerge=0,chain=0;
 let assets=null,artRevision=-1,redraw=true,drawnPieces=-1,session={count:0,pantry:0,reserve:0},width=0,height=0;
 const pantryLine=find(".confection-pantry");
 let pantryReadAt=-Infinity;
 function refreshPantry(farm,now=performance.now()){
  const ids=COLLECTIONS[game.state(farm).selected].ids;
  // Match Bakery Supplies: ordinary stock plus handcrafted pantry lots, never reserve or session output.
  const stock=rules.production.stockTotals(farm,"pantry");
  const line="Bakery pantry · "+ids.map(id=>{
   const total=stock[id]||0,handcrafted=total-(farm.bakery.pantry[id]||0);
   return FAMILIES[id].name+" "+total+(handcrafted?" ("+handcrafted+" handcrafted)":"");
  }).join(" · ");
  if(pantryLine.textContent!==line)pantryLine.textContent=line;
  pantryReadAt=now;
 }
 const save=()=>{dirty=false;onChange({ok:true,action:"confectionery"});};
 const say=text=>{if(notice.textContent!==text)notice.textContent=text;};
 function showTotals(){
  totals.textContent=`Sent this session · ${session.pantry} to Pantry · ${session.reserve} to Reserve`;
  totals.classList.toggle("confection-credit",Boolean(session.count));
 }
 totals.addEventListener("animationend",()=>totals.classList.remove("confection-credit"));
 function syncArtwork(){
  if(!assets)return;
  const table=assets.scene.table,element=find(".confection-board-art");
  art.request(table);
  if(table.status==="ready"&&!element.getAttribute("src"))element.src=table.image.src;
  retry.hidden=!art.failed(assets);
 }
 const boardImage=find(".confection-board-art");
 boardImage.addEventListener("load",()=>{redraw=true;});
 boardImage.addEventListener("error",()=>{redraw=true;});
 async function preload(){
  retry.hidden=true;
  if(!assets)say("Opening the confectionery…");
  try{
   if(assets)art.retry(assets);else assets=await art.prepare();
   syncArtwork();
   host.dataset.artwork="ready";lastUI="";redraw=true;
   if(visible)refresh();
  }catch(error){
   console.warn("Confectionery artwork could not be loaded",error);
   if(visible){say("Could not open artwork. Tap Retry artwork.");retry.hidden=false;}
  }
 }
 retry.addEventListener("click",preload);
 const screen=(x,y)=>{
  const p=art.canvasProject(x/W,y/H);
  return {x:p.x*width,y:p.y*height};
 };
 function sprite(family,level,x,y,r,pop=0){
  const data=assets.sprites[family][level];
  art.request(data);
  const ready=data.status==="ready";
  const rect=art.spriteGeometry(data,x/W,y/H,r/W,width,height,pop,ready,H/W);
  if(!ready){
   const radius=rect.radius,cx=rect.x+radius,cy=rect.y+radius;
   ctx.save();ctx.fillStyle=FAMILIES[family].color;ctx.strokeStyle="#fff3da";ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.fillStyle="#392418";ctx.font="bold "+Math.max(10,radius*.8)+"px system-ui";
   ctx.textAlign="center";ctx.fillText(String(level+1),cx,cy+radius*.3);ctx.restore();
  }else ctx.drawImage(data.image,rect.x,rect.y,rect.width,rect.height);
  return rect;
 }
 const resize=new ResizeObserver(([entry])=>{
  width=entry.contentRect.width;height=entry.contentRect.height;
  const ratio=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
  redraw=true;
 });
 resize.observe(canvas);
 function refresh(){
  if(!assets)return;
  const farm=getFarm(),state=game.state(farm),b=game.board(farm),id=game.family(farm),count=game.remaining(farm,id);
  const ids=COLLECTIONS[state.selected].ids,progress=game.progression(farm);
  find("[data-progression]").textContent=progress.next?progress.count+"/"+progress.total+" unlocked · "+FAMILIES[progress.current].name+" "+progress.merges+"/"+progress.target+" merges → "+FAMILIES[progress.next].name:"All "+progress.total+" sweet recipes unlocked";
  const ordinaryBlock=count?"":game.batchBlock(farm,id);
  const useHandcrafted=Boolean(!count&&ordinaryBlock&&!game.batchBlock(farm,id,true));
  const parts=Object.entries(FAMILIES[id].inputs).map(([key,n])=>[key,n,game.available(farm,key,useHandcrafted)]);
  const blocker=count?game.ready(farm,id):useHandcrafted?"":ordinaryBlock;
  const key=JSON.stringify([state.selected,b.next,ids.map(k=>game.remaining(farm,k)),parts,blocker,pack,useHandcrafted,progress.count,progress.merges]);
  if(key===lastUI)return;
  lastUI=key;redraw=true;
  const focused=document.activeElement?.dataset.recipe;
  collection.value=state.selected;
  for(const option of collection.options)option.disabled=!COLLECTIONS[Number(option.value)].ids.some(k=>game.unlocked(farm,k));
  recipes.replaceChildren(...ids.map(k=>{
   const btn=make("button","confection-recipe");
   btn.type="button";btn.dataset.recipe=k;
   const locked=!game.unlocked(farm,k);btn.disabled=locked;btn.title=FAMILIES[k].name+(locked?" · Locked":"");
   btn.setAttribute("aria-label",btn.title);
   btn.setAttribute("aria-pressed",String(k===id));
   btn.append(icon(assets,k),make("span","confection-count",locked?"🔒":String(game.remaining(farm,k))));
   return btn;
  }));
  if(focused)recipes.querySelector(`[data-recipe="${focused}"]`)?.focus({preventScroll:true});
  next.replaceChildren(icon(assets,id),make("span","",count?`Next · ${count} ready`:"Next batch"),make("strong","",assets.sprites[id][0].label));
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
  prepare.dataset.handcrafted=String(useHandcrafted);
  prepare.textContent="Prepare "+BATCH_SIZE+" pieces"+(useHandcrafted?" with handcrafted stock":"");
  prepare.disabled=!count&&!!blocker;
  prepare.title=blocker;
  slide.hidden=!count;
  slide.disabled=!!blocker||pack;
  slide.title=blocker;
  packButton.hidden=false;
  packButton.setAttribute("aria-pressed",String(pack));
  packButton.textContent=pack?"Done":"Pack";
  packButton.setAttribute("aria-label",pack?"Finish packing":"Pack away sweets");
  canvas.classList.toggle("confection-packing",pack);
  if(pack)say("Tap sweets to clear space. Merged goods are already stored.");
  else if(blocker)say(blocker);
  else if(!sparks.length)say(count?"Tap to aim · Start from the gold line to move the launcher.":"Prepare a tray to start.");
 }
 function draw(){
  if(!assets||!width||!height)return;
  redraw=false;
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);ctx.clearRect(0,0,width,height);
  if(!boardImage.complete||!boardImage.naturalWidth){
   // A usable table while the illustrated tray is still downloading.
   const corners=[[0,0],[W,0],[W,H],[0,H]].map(([x,y])=>screen(x,y));
   ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
   ctx.fillStyle="#d9a16b";ctx.fill();ctx.strokeStyle="#87502c";ctx.lineWidth=8;ctx.stroke();
  }
  const farm=getFarm(),b=game.board(farm),id=game.family(farm);
  drawnPieces=b.pieces.length;drawnHits=[];
  function line(points){
   ctx.beginPath();
   points.forEach(({x,y},i)=>{
    const p=screen(x,y);
    if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
   });
   ctx.stroke();
  }
  ctx.setLineDash([7,5]);ctx.lineWidth=2;ctx.strokeStyle="#fff2ca";
  line([{x:RADII[0],y:LAUNCH},{x:W-RADII[0],y:LAUNCH}]);
  if(!pack&&game.remaining(farm,id)){
   const target=aim||{x:startX,y:30},hint=game.guide(farm,target.x,target.y,startX);
   ctx.strokeStyle="#755134c7";ctx.lineWidth=2;ctx.setLineDash([3,6]);ctx.lineCap="round";
   line(hint.points);
   ctx.setLineDash([]);
   if(hint.target&&hint.target.family===id&&hint.target.level===0){
    const {x,y}=hint.target,r=RADII[0]+4;
    ctx.strokeStyle="#fff3bf";
    line(Array.from({length:29},(_,i)=>({x:x+r*Math.cos(i*Math.PI/14),y:y+r*Math.sin(i*Math.PI/14)})));
   }
  }
  ctx.setLineDash([]);
  for(const p of [...b.pieces].sort((a,b)=>a.y-b.y)){
   const r=RADII[p.level],animation=sparks.find(e=>e.family===p.family&&e.level===p.level&&Math.hypot(e.x-p.x,e.y-p.y)<r);
   const pop=animation&&!motion.matches ? .24*Math.sin(Math.min(1,(1-animation.life)*3)*Math.PI) : 0;
   const contact=screen(p.x,p.y+r*.37),size=screen(p.x+r,p.y).x-screen(p.x,p.y).x;
   ctx.save();ctx.translate(contact.x,contact.y);ctx.scale(1,.24);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,Math.max(1,size));
    shadow.addColorStop(0,"#48271380");shadow.addColorStop(.55,"#48271348");shadow.addColorStop(1,"#48271300");
    ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,Math.max(1,size),0,Math.PI*2);ctx.fill();ctx.restore();
   drawnHits.push({id:p.id,rect:sprite(p.family,p.level,p.x,p.y,r,pop)});
  }
  if(game.remaining(farm,id)&&!pack)sprite(id,0,startX,LAUNCH,RADII[0]);
  for(const s of sparks){
   const p=screen(s.x,s.y),age=1-s.life;
   ctx.save();ctx.globalAlpha=Math.min(1,s.life*2);
   if(!motion.matches){
    const dots=s.level>=3?14:8;
    for(let i=0;i<dots;i++){
     const angle=i*Math.PI*2/dots,travel=9+age*55;
     ctx.fillStyle=i%3===0?FAMILIES[s.family].color:"#fff8cc";
     ctx.beginPath();ctx.arc(p.x+Math.cos(angle)*travel,p.y+Math.sin(angle)*travel,2+i%3,0,Math.PI*2);ctx.fill();
    }
   }
   const location=s.deposit.pantry?"Pantry":"Reserve";
   const label=s.deposit.artisan?"+ "+s.deposit.artisan.count+" "+rules.artisan.DESIGNATIONS[s.deposit.artisan.designation].name:s.bonus?`+1 ${location} · +${s.bonus} gold`:s.chain>1?`Chain ×${s.chain} · +1 ${location}`:`+1 ${location}`;
   ctx.font="bold 16px system-ui";ctx.textAlign="center";
   const half=ctx.measureText(label).width/2+4,x=Math.min(width-half,Math.max(half,p.x));
   const y=Math.max(22,p.y-20-(motion.matches?0:age*44));
   ctx.strokeStyle="#fff3dc";ctx.lineWidth=4;ctx.lineJoin="round";ctx.strokeText(label,x,y);
   ctx.fillStyle="#603118";ctx.fillText(label,x,y);
   ctx.restore();
  }
 }
 document.addEventListener("visibilitychange",()=>{
  if(!visible)return;
  if(document.hidden){
   cancelAnimationFrame(frame);frame=0;last=0;
   if(dirty)save();
  }else if(!frame){refreshPantry(getFarm());frame=requestAnimationFrame(tick);}
 });
 function tick(now){
  frame=0;if(!visible||document.hidden)return;
  const elapsed=last?Math.min(.08,(now-last)/1000):0;last=now;
  if(!assets){if(now-pantryReadAt>=1000)refreshPantry(getFarm(),now);frame=requestAnimationFrame(tick);return;}
  if(artRevision!==art.revision()){artRevision=art.revision();syncArtwork();redraw=true;}
  acc+=elapsed;
  const farm=getFarm(),pieces=game.board(farm).pieces,moving=pieces.some(p=>p.vx||p.vy);
  const animated=sparks.length>0;
  let deposited=false;
  while(acc>=1/60){
   for(const event of game.step(farm,1/60)){
    chain=now-latestMerge<700?chain+1:1;latestMerge=now;
    sparks.push({...event,chain,life:1});
    const {pantry,reserve=0,grade}=event.deposit,where=pantry?"Pantry":"Reserve";
    deposited=true;
    session.count+=pantry+reserve;session.pantry+=pantry;session.reserve+=reserve;
    showTotals();
    say(`+${pantry+reserve} ${grade==="standard"?"":grade+" "}${FAMILIES[event.family].name} → ${where}`+
     (event.deposit.artisan?" · "+event.deposit.artisan.message:"")+(event.bonus?` · +${event.bonus} gold`:chain>1?` · Chain ×${chain}`:"")+(event.discovered?" · UNLOCKED: "+FAMILIES[event.discovered].name+"!":""));
    dirty=true;
   }
   acc-=1/60;
  }
  if(deposited||now-pantryReadAt>=1000)refreshPantry(farm,now);
  sparks=sparks.filter(s=>(s.life-=elapsed)>0);
  if(moving)dirty=true;
  if(dirty&&now-lastSave>=900){lastSave=now;save();}
  if(now-lastRefresh>=220){lastRefresh=now;refresh();}
  if(redraw||moving||animated||sparks.length||drawnPieces!==pieces.length)draw();
  frame=requestAnimationFrame(tick);
 }
 function point(e){
  const r=canvas.getBoundingClientRect(),p=art.canvasUnproject((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  return {x:p.x*W,y:p.y*H};
 }
 function moveLauncher(x){startX=Math.max(RADII[0],Math.min(W-RADII[0],x));}
 function fire(target){
 if(!assets||pack)return;
 const farm=getFarm();
 let result=game.launch(farm,target.x,target.y,startX);
 if(!result.ok){
  const id=game.family(farm);
  if(!game.remaining(farm,id)){
   const ordinaryBlock=game.batchBlock(farm,id);
   const useHandcrafted=Boolean(ordinaryBlock&&!game.batchBlock(farm,id,true));
   if(!ordinaryBlock||useHandcrafted){
    const refilled=game.prepare(farm,id,useHandcrafted);
    if(refilled?.ok)result=game.launch(farm,target.x,target.y,startX);
   }
  }
 }
 if(result.ok){chain=0;latestMerge=0;save();lastUI="";refresh();}
 else say(result.message);
 draw();
}
 collection.addEventListener("change",()=>{const farm=getFarm();game.choose(farm,Number(collection.value));refreshPantry(farm);pack=false;startX=W/2;sparks=[];save();refresh();});
 recipes.addEventListener("click",event=>{
  const recipe=event.target.closest("[data-recipe]")?.dataset.recipe;
  if(recipe&&game.selectNext(getFarm(),recipe)){save();refresh();}
 });
 prepare.addEventListener("click",()=>{
  const result=game.prepare(getFarm(),undefined,prepare.dataset.handcrafted==="true");
  if(result.ok){save();refresh();}
  else say(result.message);
 });
 canvas.addEventListener("pointerdown",e=>{
  if(!visible||!assets||pointer!==null)return;
  if(pack){
   const rect=canvas.getBoundingClientRect();
   const id=art.pickSprite(drawnHits,(e.clientX-rect.left)*width/rect.width,(e.clientY-rect.top)*height/rect.height);
   if(id!==null&&game.pack(getFarm(),id)){save();draw();lastUI="";refresh();}
   return;
  }
  const p=point(e);
  pointer=e.pointerId;canvas.setPointerCapture(pointer);dragging=p.y>LAUNCH-44;
  if(dragging)moveLauncher(p.x);
  aim=dragging?{x:startX,y:30}:p;draw();
 });
 canvas.addEventListener("pointermove",e=>{
  if(pointer!==e.pointerId)return;
  const p=point(e);
  if(dragging&&p.y>LAUNCH-35){moveLauncher(p.x);aim={x:startX,y:30};}
  else aim=p;
  redraw=true;
 });
 canvas.addEventListener("pointerup",e=>{if(pointer!==e.pointerId)return;const target=aim;pointer=null;aim=null;if(target)fire(target);});
 canvas.addEventListener("pointercancel",()=>{pointer=null;aim=null;redraw=true;});
 slide.addEventListener("click",()=>fire({x:startX,y:30}));
 packButton.addEventListener("click",()=>{pack=!pack;pointer=null;aim=null;refresh();draw();});
 canvas.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&pack){e.preventDefault();e.stopPropagation();pack=false;refresh();draw();return;}
  if(pack||!["ArrowLeft","ArrowRight"," ","Enter"].includes(e.key))return;
  e.preventDefault();
  if(e.key==="ArrowLeft")moveLauncher(startX-24);
  else if(e.key==="ArrowRight")moveLauncher(startX+24);
  else fire({x:startX,y:30});
  draw();
 });
 return {
  show(){
   if(visible)return;
   visible=true;last=0;acc=0;lastUI="";redraw=true;sparks=[];
   session={count:0,pantry:0,reserve:0};showTotals();refreshPantry(getFarm());
   if(assets)refresh();else preload();
   frame=requestAnimationFrame(tick);
  },
  hide(){
   if(!visible)return;
   visible=false;cancelAnimationFrame(frame);frame=0;pointer=null;aim=null;pack=false;drawnHits=[];
   if(dirty)save();
  }
 };
}
root.SunpatchConfectioneryUI={mount};
})(window);
