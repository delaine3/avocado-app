(function(root){
"use strict";
const spec=root.SunpatchConfectionery, rules=root.SunpatchSimple, game=rules.confectionery;
const {W,H,LAUNCH,RADII,FAMILIES,IDS,COLLECTIONS}=spec;
const atlas=new Image();atlas.src=root.SunpatchConfectioneryAtlas;

function mount({host,getFarm,onChange}){
 host.innerHTML='<style>.confectionery-table{max-width:720px;margin:auto}.confectionery-tools{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center}.confectionery-tools button{min-height:40px}.confectionery-tools button[aria-pressed=true]{background:#e1edcb;border-color:#53794c}.confectionery-canvas{display:block;width:100%;max-width:480px;height:auto;margin:8px auto;border-radius:14px;touch-action:none;box-shadow:0 4px 16px #47351d26}.confectionery-orders{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:6px 0}.confectionery-order{background:#fff5db;border:1px solid #d7c29a;padding:4px 9px;border-radius:10px;text-align:center;font-size:12px}.confectionery-order img{vertical-align:middle}.candy-icon{display:inline-block;vertical-align:middle;flex-shrink:0;background-repeat:no-repeat}.candy-catalog{background:#fff7e5;border:1px solid #d7c29a;border-radius:12px;margin:10px 0;padding:8px}.candy-chain{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:5px 0;border-bottom:1px solid #ead9b8}.candy-chain strong{flex:1;min-width:110px;font-size:12px}.candy-inputs{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;font-size:12px;padding:6px}.candy-inputs span{background:#fff7e5;padding:3px 7px;border-radius:9px}.confectionery-order{display:flex;align-items:center;gap:3px}.confectionery-tools button{display:flex;align-items:center;gap:4px}.confectionery-notice{min-height:1.3em;text-align:center;font-size:13px}.confectionery-table .confectionery-help{text-align:center;font-size:12px;color:#51634b;margin:4px}</style><div class="confectionery-tools" data-collections></div><div class="confectionery-orders"></div><div class="candy-inputs"></div><canvas class="confectionery-canvas" width="840" height="1020" aria-label="Confectionery sliding merge table" tabindex="0"></canvas><div class="confectionery-tools" data-pieces></div><p class="confectionery-notice" role="status"></p><div class="confectionery-tools"><button type="button" data-launch>Slide sweet</button><button type="button" data-pack aria-pressed="false">Pack away a piece</button></div><p class="confectionery-help">Aim with your finger, then release. Matching sweets grow together and add one finished item to your farm. Pack away a piece if you need space.</p><details class="candy-catalog"><summary>Confection progressions &amp; stock</summary><div data-catalog></div></details>';
 const canvas=host.querySelector("canvas"),ctx=canvas.getContext("2d"),notice=host.querySelector("[role=status]"),orders=host.querySelector(".confectionery-orders"),collections=host.querySelector("[data-collections]"),choices=host.querySelector("[data-pieces]"),launchButton=host.querySelector("[data-launch]"),packButton=host.querySelector("[data-pack]");
 let frame=0,last=0,acc=0,visible=false,aim=null,startX=W/2,pack=false,pointer=null,sparks=[],lastUI="",lastSave=0,dirty=false,lastRefresh=0;
 const save=()=>{dirty=false;onChange({ok:true,action:"confectionery"});};
 function sprite(family,level,x,y,r){
  if(atlas.complete&&atlas.naturalWidth){
   const cell=atlas.naturalWidth/5,row=IDS.indexOf(family);
   ctx.drawImage(atlas,level*cell,row*cell,cell,cell,x-r*1.25,y-r*1.25,r*2.5,r*2.5);
  }else{
   ctx.fillStyle=FAMILIES[family].color;ctx.beginPath();ctx.roundRect(x-r,y-r,2*r,2*r,r*.35);ctx.fill();
   ctx.fillStyle="#fff9e9";ctx.font="bold "+Math.max(10,r*.7)+"px sans-serif";ctx.textAlign="center";ctx.fillText(String(level+1),x,y+4);
  }
 }
 function button(label,pressed,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-pressed",String(pressed));b.addEventListener("click",fn);return b;}
 function icon(id,level=2,size=30){
  const el=document.createElement("span");el.className="candy-icon";el.setAttribute("aria-hidden","true");
  Object.assign(el.style,{width:size+"px",height:size+"px",backgroundImage:"url("+root.SunpatchConfectioneryAtlas+")",backgroundSize:(size*5)+"px "+(size*8)+"px",backgroundPosition:(-size*level)+"px "+(-size*IDS.indexOf(id))+"px"});
  return el;
 }
 function refresh(){
  const farm=getFarm(),s=game.state(farm),b=game.board(farm),id=game.family(farm),error=game.ready(farm,id);
  const key=JSON.stringify([s.selected,b.next,b.earned,b.goals,error,pack,...IDS.map(k=>[farm.market.stock[k]||0,farm.bakery.pantry[k]||0,farm.production.reserve[k]||0,farm.logistics.warehouse[k]||0]),...COLLECTIONS[s.selected].ids.map(k=>[game.ready(farm,k),...Object.keys(FAMILIES[k].inputs).map(x=>game.available(farm,x))])]);
  if(key===lastUI)return;lastUI=key;
  collections.replaceChildren(...COLLECTIONS.map((c,i)=>button(c.name,i===s.selected,()=>{game.choose(farm,i);pack=false;startX=W/2;sparks=[];save();refresh();})));
  choices.replaceChildren(...COLLECTIONS[s.selected].ids.map(k=>{const btn=button(FAMILIES[k].name,k===id,()=>{game.selectNext(farm,k);save();refresh();});btn.prepend(icon(k,0,24));btn.title=Object.entries(FAMILIES[k].inputs).map(([x,n])=>x+" "+n+" ("+game.available(farm,x)+" available)").join(", ");return btn;}));
  orders.replaceChildren(...COLLECTIONS[s.selected].ids.map(k=>{const el=document.createElement("div");el.className="confectionery-order";el.append(icon(k),document.createTextNode(((b.goals[k]||0)%5)+"/5"));el.title=FAMILIES[k].name+" order";return el;}));
  const inputs=[...new Set(COLLECTIONS[s.selected].ids.flatMap(k=>Object.keys(FAMILIES[k].inputs)))];
  host.querySelector(".candy-inputs").replaceChildren(...inputs.map(k=>{const el=document.createElement("span");el.textContent=(rules.production.product(k)?.name||k)+" "+game.available(farm,k);return el;}));
  host.querySelector("[data-catalog]").replaceChildren(...IDS.map(k=>{
   const row=document.createElement("div");row.className="candy-chain";
   const title=document.createElement("strong");title.textContent=FAMILIES[k].name+" · "+((farm.market.stock[k]||0)+(farm.bakery.pantry[k]||0)+(farm.production.reserve[k]||0)+(farm.logistics.warehouse[k]||0))+" in stock";row.append(title);
   for(let level=0;level<RADII.length;level++){if(level)row.append(document.createTextNode("›"));const item=icon(k,level,34);item.title=FAMILIES[k].stages[level];row.append(item);}
   return row;
  }));
  launchButton.disabled=!!error;
  packButton.setAttribute("aria-pressed",String(pack));
  notice.textContent=pack?"Tap a piece to clear it. No extra inventory is awarded.":error||("Next: "+FAMILIES[id].name+" · "+Object.entries(FAMILIES[id].inputs).map(([k,n])=>n+" "+(rules.production.product(k)?.name||k)).join(" + ")+" · "+b.earned+" goods made");
 }
 function draw(){
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,W,H);
  const gradient=ctx.createLinearGradient(0,0,0,H);gradient.addColorStop(0,"#f4d6a5");gradient.addColorStop(1,"#d99a59");ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
  for(let y=28;y<H;y+=48){
   ctx.strokeStyle="#96603918";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(7,y);ctx.bezierCurveTo(W*.25,y-4,W*.7,y+5,W-7,y);ctx.stroke();
   for(let i=0;i<3;i++){const x=(y*7+i*131)%W;ctx.strokeStyle="#fff3cb2a";ctx.beginPath();ctx.moveTo(x,y+7+i*4);ctx.quadraticCurveTo(x+30,y+3+i*4,x+70,y+8+i*4);ctx.stroke();}
  }
  ctx.strokeStyle="#f8dfaa";ctx.lineWidth=3;ctx.strokeRect(9,9,W-18,H-18);
  ctx.strokeStyle="#926039";ctx.lineWidth=8;ctx.strokeRect(4,4,W-8,H-8);
  ctx.setLineDash([8,7]);ctx.lineWidth=2;ctx.strokeStyle="#fff5da";ctx.beginPath();ctx.moveTo(12,LAUNCH-36);ctx.lineTo(W-12,LAUNCH-36);ctx.stroke();ctx.setLineDash([]);
  const farm=getFarm(),b=game.board(farm);
  for(const p of b.pieces){const r=RADII[p.level];ctx.fillStyle="#5d371b24";ctx.beginPath();ctx.ellipse(p.x,p.y+r*.75,r*.85,r*.26,0,0,Math.PI*2);ctx.fill();sprite(p.family,p.level,p.x,p.y,r);}
  sprite(game.family(farm),0,startX,LAUNCH,RADII[0]);
  if(aim){ctx.strokeStyle="#fff9eb";ctx.lineWidth=3;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(startX,LAUNCH);ctx.lineTo(aim.x,Math.min(aim.y,LAUNCH-70));ctx.stroke();ctx.setLineDash([]);}
  for(const s of sparks){ctx.save();ctx.globalAlpha=Math.max(0,s.life);ctx.fillStyle="#fff7d1";ctx.font="bold 17px sans-serif";ctx.textAlign="center";ctx.shadowColor="#825325";ctx.shadowBlur=3;ctx.fillText(s.bonus?"+1 · "+s.bonus+" gold":"+1",s.x,s.y-(1-s.life)*36);ctx.restore();}
 }
 function tick(now){
  frame=0;if(!visible)return;
  const elapsed=last?Math.min(.1,(now-last)/1000):0;last=now;acc+=elapsed;
  const farm=getFarm(),moving=game.board(farm).pieces.some(p=>p.vx||p.vy);
  while(acc>=1/60){const events=game.step(farm,1/60);for(const e of events)sparks.push({...e,life:1});if(events.length)dirty=true;acc-=1/60;}
  sparks=sparks.filter(s=>(s.life-=elapsed)>0);
  if(moving)dirty=true;
  if(dirty&&now-lastSave>=1000){lastSave=now;save();}
  if(now-lastRefresh>=180){lastRefresh=now;refresh();}draw();frame=requestAnimationFrame(tick);
 }
 function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
 function fire(target){const result=game.launch(getFarm(),target.x,target.y,startX);if(result.ok){save();lastUI="";refresh();}else notice.textContent=result.message;draw();}
 canvas.addEventListener("pointerdown",e=>{if(!visible||pointer!==null)return;const p=point(e);if(pack){const piece=game.board(getFarm()).pieces.slice().reverse().find(x=>Math.hypot(x.x-p.x,x.y-p.y)<=RADII[x.level]*1.3);if(piece){game.pack(getFarm(),piece.id);save();pack=false;refresh();draw();}return;}pointer=e.pointerId;canvas.setPointerCapture(pointer);if(p.y>LAUNCH-40)startX=Math.max(15,Math.min(W-15,p.x));aim=p;draw();});
 canvas.addEventListener("pointermove",e=>{if(pointer!==e.pointerId)return;const p=point(e);if(p.y>LAUNCH-25)startX=Math.max(15,Math.min(W-15,p.x));aim=p;});
 canvas.addEventListener("pointerup",e=>{if(pointer!==e.pointerId)return;const p=point(e);pointer=null;aim=null;fire(p.y>LAUNCH-40?{x:startX,y:90}:p);});
 canvas.addEventListener("pointercancel",()=>{pointer=null;aim=null;});
 launchButton.addEventListener("click",()=>fire({x:startX,y:90}));
 packButton.addEventListener("click",()=>{pack=!pack;lastUI="";refresh();});
 canvas.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight"," ","Enter"].includes(e.key)){e.preventDefault();if(e.key==="ArrowLeft")startX=Math.max(15,startX-25);else if(e.key==="ArrowRight")startX=Math.min(W-15,startX+25);else fire({x:startX,y:90});draw();}});
 return {show(){if(visible)return;visible=true;last=0;acc=0;lastUI="";refresh();frame=requestAnimationFrame(tick);},hide(){if(!visible)return;visible=false;cancelAnimationFrame(frame);frame=0;pointer=null;aim=null;pack=false;if(dirty)save();}};
}
root.SunpatchConfectioneryUI={mount};
})(window);