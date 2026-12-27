/* Creamery Drop: original food illustration, responsive canvas and persistent sessions. */
(function(){
"use strict";
const E=window.SunpatchCreameryDrop,C=window.SunpatchCreameryCatalog,B=window.SunpatchBakery,reduce=matchMedia("(prefers-reduced-motion: reduce)");
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// One sheet per collection. Only load a sheet once the player uses it.
const sheets=new Map();
function paintedFood(ctx,product){
 const tile=C.tile(product.id);
 if(!tile)return false;
 const {collection,index}=tile;
 let image=sheets.get(collection);
 if(!image){
  image=new Image();
  sheets.set(collection,image);
  image.src=tile.sheet;
 }
 if(!image.complete||!image.naturalWidth)return false;
 const w=image.naturalWidth/3,h=image.naturalHeight/3;
 ctx.save();
 ctx.beginPath();ctx.arc(0,0,.99,0,Math.PI*2);ctx.clip();
 ctx.imageSmoothingQuality="high";
 ctx.drawImage(image,index%3*w+1,Math.floor(index/3)*h+1,w-2,h-2,-1,-1,2,2);
 ctx.restore();
 ctx.beginPath();ctx.arc(0,0,.975,0,Math.PI*2);
 ctx.strokeStyle="#a2758390";ctx.lineWidth=.036;ctx.stroke();
 return true;
}
function mount({host,dialog,getFarm,onChange,onProgress,onExit,destination}){
 host.className="creamery-drop";host.hidden=true;
 host.innerHTML=`<header><div><small>Sunpatch Creamery</small><h2>Creamery Drop</h2></div><div><button type="button" data-pause>Pause</button> <button type="button" data-exit>Back</button></div></header><div class="cd-layout"><aside class="cd-sidebar"><section class="cd-card"><strong data-collection></strong><div class="cd-round-status" data-round-status role="status"></div><div class="cd-stats"><div><small>Score</small><strong data-score>0</strong></div><div><small>Merges</small><strong data-merges>0</strong></div><div><small>Next</small><strong data-next></strong></div></div><div class="cd-guide" data-goal></div><button type="button" data-discard>Finish round</button></section>
   <section class="cd-card"><strong>Bakery pantry</strong><small>Pantry quantities are on the right. Round earnings include all destinations.</small><div class="cd-stock" data-inventory></div></section></aside>
   <div class="cd-board"><canvas class="cd-canvas" tabindex="0" aria-label="Drop dairy products into the cabinet. Use arrow keys to aim, Space to drop."></canvas></div></div>
  <div class="cd-overlay" hidden><section class="cd-menu"><h3 data-menu-title></h3><p data-menu-copy></p><label data-mode-label>Mode <select data-mode><option value="endless">Endless</option><option value="orders">Customer challenge · 40 drops</option></select></label><div class="cd-collection" data-collections></div><div class="cd-receipt" data-receipt hidden></div><section class="cd-card cd-claim" hidden><strong>Optional extra batches</strong><select data-product aria-label="Discovered product"></select><select data-batches aria-label="Number of production batches"><option value="auto">Maximum affordable</option></select><select data-route aria-label="Output destination"><option value="split">Automatic · ingredients split, finished goods to Market</option><option value="pantry">Pantry first</option></select><label><input type="checkbox" data-handmade checked> Allow handcrafted ingredients</label><div class="cd-quote" data-quote></div><button type="button" class="cd-primary" data-claim disabled>Make batch</button><p class="cd-notice" data-notice role="status"></p></section><div class="cd-options"><button type="button" class="cd-primary" data-resume>Resume</button><button type="button" data-menu-back>Back</button></div></section></div>`;
 const $=q=>host.querySelector(q),canvas=$("canvas"),ctx=canvas.getContext("2d"),board=$(".cd-board"),overlay=$(".cd-overlay"),pick=$("[data-product]"),route=$("[data-route]"),handmade=$("[data-handmade]");
 let receipt=null,open=false,paused=false,frame=0,last=0,aim=E.W/2,pointer=null,particles=[],floaters=[],elapsed=0,saveAt=0,dirty=false,quoteAt=0,choiceKey="",menuType="",requestedProduct="";
 const round=()=>getFarm().bakery.creameryRound;
 const themes={honey:["#f7e7c9","#d3a268","#88633f"],amber:["#f2dfb9","#c99558","#825a37"],sage:["#edf0d9","#a6b391","#5e7355"],herb:["#eee7c9","#a6a26c","#667650"],berry:["#f8e6ed","#dca2ae","#a56883"]};
 function resize(){if(!open)return;const r=board.getBoundingClientRect();if(!r.width||!r.height)return;const k=Math.min(r.width/E.W,r.height/E.H),d=Math.min(2,devicePixelRatio||1);canvas.style.width=Math.round(E.W*k)+"px";canvas.style.height=Math.round(E.H*k)+"px";canvas.width=Math.max(1,Math.round(E.W*k*d));canvas.height=Math.max(1,Math.round(E.H*k*d));ctx.setTransform(canvas.width/E.W,0,0,canvas.height/E.H,0,0);draw();}
 function circle(x,y,r,color){ctx.beginPath();ctx.arc(x,y,Math.max(.1,r),0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
 function ellipse(x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
 function rr(x,y,w,h,r,color){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.fillStyle=color;ctx.fill();}
 function shade(color){const g=ctx.createRadialGradient(-.35,-.55,.08,0,0,1.1);g.addColorStop(0,"#fff8e5");g.addColorStop(.32,color);g.addColorStop(.9,color);g.addColorStop(1,"#8d644c");return g;}
 // Render food inside the original circular collision silhouette. Art rotates with the body.
 const butterArt={
  butter:["#fff0a3","#f5c24f","#d99733","#f9e4aa","plain"],
  saltedButter:["#ffe6a0","#edbd56","#bc843b","#f3d1a2","salt"],
  culturedButter:["#fff1b8","#edcb87","#c28b50","#e9d6c8","cultured"],
  whippedButter:["#fff9df","#f4dda0","#d6ad66","#f2e3c5","whipped"],
  seaSaltButter:["#fff4ba","#ecc875","#bb904c","#c8dfe1","sea"],
  pepperButter:["#f9e3a2","#e2bb70","#ad8247","#ded0be","pepper"],
  herbButter:["#f3e7a1","#c4c77c","#8f9b54","#c7d8a9","herb"],
  garlicButter:["#fff0bc","#e7cf91","#bd9859","#f0d6b1","garlic"]
 };
 function polygon(points,fill,stroke){ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.045;ctx.lineJoin="round";ctx.stroke();}}
 function butterFood(product){
  const [light,mid,dark,rim,kind]=butterArt[product.id];
  circle(0,0,1,shade(rim));circle(0,0,.88,rim);
  ellipse(.04,.44,.70,.15,"#80563340");
  if(kind==="whipped"){
   // Piped, soft butter rosette with a curved peak rather than a generic sphere.
   for(let i=0;i<3;i++){const y=.27-i*.27,w=.68-i*.16;ellipse(0,y,w,.29,dark);ellipse(-.035,y-.10,w*.97,.25,mid);ellipse(-.15,y-.17,w*.66,.095,light);}
   ctx.beginPath();ctx.moveTo(-.28,-.27);ctx.bezierCurveTo(-.5,-.47,.18,-.48,.12,-.78);ctx.bezierCurveTo(.46,-.54,.51,-.38,.30,-.23);ctx.closePath();ctx.fillStyle=light;ctx.fill();
  }else{
   // A hand-cut, three-dimensional pat: bright top, golden front and shaded end.
   const top=[[-.68,-.24],[-.22,-.61],[.68,-.39],[.27,-.03]];
   polygon([[-.68,-.24],[.27,-.03],[.27,.43],[-.68,.22]],mid,dark);
   polygon([[.27,-.03],[.68,-.39],[.68,.08],[.27,.43]],dark,dark);
   polygon(top,light,dark);
   ctx.beginPath();ctx.moveTo(-.52,-.24);ctx.lineTo(-.19,-.50);ctx.lineTo(.46,-.34);ctx.strokeStyle="#fffdf0c9";ctx.lineWidth=.07;ctx.lineCap="round";ctx.stroke();
   ctx.beginPath();ctx.moveTo(-.57,.10);ctx.quadraticCurveTo(-.20,.16,.14,.26);ctx.strokeStyle="#fff5ce88";ctx.lineWidth=.055;ctx.stroke();
   if(kind==="cultured"){
    // Broad knife marks suggest soft, tangy cultured butter.
    for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-.32+i*.21,-.40+i*.045);ctx.quadraticCurveTo(-.28+i*.21,-.24+i*.045,-.08+i*.21,-.21+i*.045);ctx.strokeStyle=dark;ctx.lineWidth=.055;ctx.stroke();}
   }
   if(kind==="salt"||kind==="sea"){
    const crystals=kind==="sea"?[[-.34,-.28],[.04,-.42],[.36,-.29],[-.35,.01],[.07,.13]]:[[-.24,-.34],[.25,-.30],[-.20,.07]];
    for(const [x,y] of crystals){const size=kind==="sea"?.10:.075;polygon([[x,y-size],[x+size,y],[x,y+size],[x-size,y]],"#fffdf4","#b79c6e");}
   }
   if(kind==="pepper"||kind==="herb"||kind==="garlic"){
    const flecks=[[-.32,-.32],[-.08,-.43],[.18,-.31],[.38,-.34],[-.44,-.06],[-.18,.01],[.09,.11],[.40,.02]];
    for(let i=0;i<flecks.length;i++){const [x,y]=flecks[i];
     if(kind==="pepper"){circle(x,y,.066,i%2?"#604537":"#382b2a");}
     else if(kind==="herb"){ctx.save();ctx.translate(x,y);ctx.rotate(i*1.7);ellipse(0,0,.105,.042,i%2?"#547745":"#365e39");ctx.restore();}
     else{ellipse(x,y,.086,.049,"#b79053");ellipse(x-.015,y-.025,.065,.034,"#fff6d5");}
    }
   }
  }
  ellipse(-.53,-.72,.19,.055,"#ffffff9c");
 }
 const dairyBowls={
  cream:["#a7c8c0","#5b938b","liquid"],
  clottedCream:["#d1a66e","#9c704c","crust"],
  cremeFraiche:["#b8b3d8","#807ba9","ripple"],
  mascarpone:["#dfb9a4","#af826b","folds"],
  yoghurt:["#a6c7e0","#688fae","ripple"],
  amasi:["#c99f76","#8f6245","liquid"],
  greekYoghurt:["#b4c6e2","#718cb4","folds"],
  culturedCream:["#d9b5a9","#aa776d","ripple"],
  herbCreamCheese:["#b5cba0","#708e60","herbs"]
 };
 function dairyBowl(product){
  const [light,dark,texture]=dairyBowls[product.id];circle(0,0,1,shade(product.color));
  ellipse(0,.40,.86,.51,dark);ellipse(-.04,.31,.82,.43,light);
  ellipse(0,-.13,.94,.61,dark);ellipse(0,-.17,.87,.55,"#fff8ed");ellipse(0,-.19,.75,.43,product.color);
  if(texture==="crust"){for(let i=0;i<7;i++){const x=Math.sin(i*3.2)*.52,y=Math.cos(i*2.6)*.25-.19;ellipse(x,y,.12,.055,"#b7894b");}}
  if(texture==="folds"){for(let i=0;i<3;i++){ellipse(-.33+i*.31,-.16-i%2*.11,.27,.19,"#c6ab76");ellipse(-.35+i*.31,-.22-i%2*.11,.25,.17,"#fff8df");}}
  if(texture==="herbs"){for(let i=0;i<8;i++){const x=Math.sin(i*7.2)*.61,y=Math.cos(i*5.2)*.30-.19;ellipse(x,y,.065,.035,"#557b46");}}
  if(texture==="ripple"||texture==="liquid"){ctx.beginPath();ctx.ellipse(-.09,-.22,.43,.19,-.10,.15,Math.PI*1.6);ctx.strokeStyle=texture==="liquid"?"#fffefa":"#c5b18e";ctx.lineWidth=.075;ctx.lineCap="round";ctx.stroke();}
  ellipse(-.35,-.46,.23,.055,"#ffffffba");
 }
 function food(product,x,y,r,a,ghost=false){
  const shape=product.shape,col=product.color;ctx.save();ctx.translate(x,y);/* stop-creamery-spin */ void(0);ctx.scale(r,r);ctx.globalAlpha=ghost?.65:1;
  if(paintedFood(ctx,product)){ctx.restore();return;}
  if(butterArt[product.id]||dairyBowls[product.id]){ctx.save();ctx.beginPath();ctx.arc(0,0,.98,0,Math.PI*2);ctx.clip();if(butterArt[product.id])butterFood(product);else dairyBowl(product);ctx.restore();ctx.beginPath();ctx.arc(0,0,.97,0,Math.PI*2);ctx.strokeStyle="#8e6c4566";ctx.lineWidth=.035;ctx.stroke();ctx.restore();return;}
  // Circular body silhouette matches physical contact geometry, with detailed surface features.
  circle(0,0,1,shade(col));ctx.save();ctx.beginPath();ctx.arc(0,0,.96,0,Math.PI*2);ctx.clip();
  if(["wheel","butter","speckle"].includes(shape)){
   ellipse(0,.34,.96,.66,"#8c563326");ellipse(0,-.21,.94,.69,col);ellipse(0,-.27,.79,.54,"#fff5d52b");
   if(shape==="wheel"){for(let i=0;i<9;i++){const px=Math.sin(i*2.8)*.72,py=Math.cos(i*3.2)*.45-.14;ellipse(px,py,.10+(i%3)*.02,.065,"#a56d454c");}}
   if(shape==="speckle"){for(let i=0;i<18;i++){const px=Math.sin(i*9.21)*.75,py=Math.cos(i*7.31)*.72;ellipse(px,py,.037,.065,i%3?"#637a45":"#6a4831");}}
   if(shape==="butter"){for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-.7,-.35+i*.23);ctx.quadraticCurveTo(0,-.05+i*.23,.73,-.43+i*.23);ctx.strokeStyle="#fff9d774";ctx.lineWidth=.045;ctx.stroke();}}
  }else if(["bowl","curds","jar"].includes(shape)){
   ellipse(0,.47,.91,.65,"#b1c1a5");ellipse(0,.03,.95,.65,"#6f8c75");ellipse(0,-.08,.89,.59,"#f6eee1");ellipse(0,-.12,.78,.48,col);
   if(shape==="curds")for(let i=0;i<12;i++)circle(Math.sin(i*3.1)*.62,Math.cos(i*2.2)*.35-.10,.13,"#fff8df");
   if(shape==="jar"){rr(-.56,-.73,1.12,.19,.1,"#bb9b64");rr(-.38,.15,.76,.40,.10,"#fbf1d6");}
   ellipse(-.31,-.27,.28,.075,"#fffdf2bd");
  }else if(["scoop","swirl","bombe","ball","burrata"].includes(shape)){
   for(let i=0;i<10;i++){const px=Math.sin(i*2.4)*.74,py=Math.cos(i*3.1)*.70;ellipse(px,py,.11,.08,i%2?"#ffffff35":"#7e54351c");}
   if(shape==="swirl"||shape==="burrata"){ctx.beginPath();ctx.moveTo(-.7,.30);ctx.bezierCurveTo(-.95,-.1,.8,-.1,.25,-.64);ctx.bezierCurveTo(-.10,-.84,-.55,-.35,.12,-.20);ctx.strokeStyle="#fffdf0b8";ctx.lineWidth=.12;ctx.lineCap="round";ctx.stroke();}
   if(shape==="bombe"){for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(Math.sin(i)*.9,-.75);ctx.quadraticCurveTo(Math.sin(i)*.5,.2,Math.sin(i)*.9,.68);ctx.strokeStyle="#fff5de65";ctx.lineWidth=.055;ctx.stroke();}}
  }else if(["sandwich","cake"].includes(shape)){
   for(let i=0;i<4;i++)rr(-1,-.62+i*.30,2,.17,.07,i%2?"#c28a65":"#fff1cd");
   ellipse(0,-.48,.84,.33,col);if(shape==="cake"){for(let i=0;i<6;i++){const px=Math.cos(i*Math.PI/3)*.63,py=Math.sin(i*Math.PI/3)*.27-.5;circle(px,py,.10,"#fff1d5");circle(px,py-.025,.065,"#d17580");}}
  }
  ellipse(-.32,-.58,.30,.10,"#ffffff65");ctx.restore();ctx.beginPath();ctx.arc(0,0,.97,0,Math.PI*2);ctx.strokeStyle="#8e6c4555";ctx.lineWidth=.035;ctx.stroke();ctx.restore();
 }
 function badge(x,y,r,tier){
  const code=String(tier+1),size=Math.max(9,Math.min(15,r*.39)),w=Math.max(16,size+7),h=size+5;
  rr(x-w/2,y+r*.38,w,h,4,"#fff9edeb");
  ctx.font="800 "+size+"px system-ui";ctx.fillStyle="#524830";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(code,x,y+r*.38+h/2);ctx.textBaseline="alphabetic";
 }
 function draw(){
  const s=round(),collection=C.collections[s?.collection]||C.collections.traditional,theme=themes[collection.theme]||themes.honey;
  ctx.clearRect(0,0,E.W,E.H);
  const bg=ctx.createLinearGradient(0,0,0,E.H);bg.addColorStop(0,"#fff7e8");bg.addColorStop(1,theme[0]);ctx.fillStyle=bg;ctx.fillRect(0,0,E.W,E.H);
  for(let y=112;y<E.H;y+=40){ctx.fillStyle="#fffaf244";ctx.fillRect(0,y,E.W,1);}
  rr(0,0,9,E.H,3,theme[1]);rr(E.W-9,0,9,E.H,3,theme[1]);rr(0,E.H-10,E.W,10,4,theme[2]);
  ctx.setLineDash([5,5]);ctx.strokeStyle=s?.overflow?"#bd6850":"#a57a537f";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(9,E.LINE);ctx.lineTo(E.W-9,E.LINE);ctx.stroke();ctx.setLineDash([]);
  ctx.font="700 9px system-ui";ctx.fillStyle="#967657";ctx.textAlign="left";ctx.fillText("FILL LIMIT",15,E.LINE-5);
  if(!s)return;
  if(s.status==="playing"){const r=E.R[s.next],x=clamp(aim,r,E.W-r);ctx.strokeStyle="#a58b6855";ctx.setLineDash([3,7]);ctx.beginPath();ctx.moveTo(x,36+r);ctx.lineTo(x,E.H-12);ctx.stroke();ctx.setLineDash([]);food(collection.products[s.next],x,36,r,0,true);badge(x,36,r,s.next);}
  for(const b of s.bodies){const r=E.R[b.tier];ellipse(b.x,b.y+r*.84,r*.8,r*.14,"#5f422125");food(collection.products[b.tier],b.x,b.y,r,b.a);badge(b.x,b.y,r,b.tier);}
  for(const p of particles){ctx.globalAlpha=clamp(p.life/.25,0,1);circle(p.x,p.y,p.r,p.color);}ctx.globalAlpha=1;
  for(const f of floaters){ctx.globalAlpha=clamp(f.life/.3,0,1);ctx.font="800 15px system-ui";ctx.textAlign="center";ctx.strokeStyle="#fff8e5";ctx.lineWidth=3;ctx.strokeText(f.text,clamp(f.x,71,E.W-71),f.y);ctx.fillStyle="#527044";ctx.fillText(f.text,clamp(f.x,71,E.W-71),f.y);}ctx.globalAlpha=1;
  if(s.status!=="playing"){rr(38,15,284,46,13,"#fff7e9ec");ctx.font="800 15px system-ui";ctx.fillStyle="#526c42";ctx.textAlign="center";ctx.fillText(s.status==="won"?"CHALLENGE WON!":s.status==="overflow"?"CABINET FULL · ROUND OVER":"NO MOVES LEFT · GOAL MISSED",E.W/2,42);}
 }
 function save(){if(dirty){dirty=false;onProgress();}}
 function showMenu(type){
  menuType=type;$(".cd-claim").hidden=true;paused=true;overlay.hidden=false;$("[data-receipt]").hidden=true;$("[data-menu-back]").hidden=false;$("[data-menu-title]").textContent=type==="select"?"Choose a collection":type==="exit"?"Leave Creamery Drop?":"Round paused";
  $("[data-menu-copy]").textContent=type==="select"?"Each merge sends a starter and the new product to the pantry first. New recipes earn bonus units. Extra batches use farm ingredients.":type==="exit"?"Your cabinet is saved.":"Your cabinet is saved. Resume whenever you return.";
  $("[data-mode-label]").hidden=type!=="select";$("[data-collections]").hidden=type!=="select";$("[data-resume]").hidden=type==="select";$("[data-resume]").textContent=type==="exit"?"Keep playing":"Resume";$("[data-menu-back]").textContent=type==="exit"?"Return to Creamery":"Back to Creamery";
  if(type==="select"&&requestedProduct)$("[data-menu-copy]").textContent+=" Requested: "+C.products[requestedProduct]?.name+". Choose its collection.";
  if(type==="select"){const host=$("[data-collections]");host.replaceChildren();for(const [id,c] of Object.entries(C.collections)){const btn=document.createElement("button");btn.type="button";btn.textContent=c.name;const detail=document.createElement("span");detail.textContent=c.products.length+" recipes · "+c.products[0].name+" to "+c.products.at(-1).name;btn.append(detail);btn.onclick=()=>{const result=B.creameryStartRound(getFarm(),id,$("[data-mode]").value);if(!result.ok){$("[data-menu-copy]").textContent=result.message;return;}dirty=true;save();route.value=destination()==="pantry"?"pantry":"split";resume();};host.append(btn);}}
  save();
 }
 function resume(){if(!frame)frame=requestAnimationFrame(tick);overlay.hidden=true;paused=false;last=0;menuType="";choiceKey="";hud();canvas.focus({preventScroll:true});}
 function hud(){
  const s=round();if(!s)return;const col=C.collections[s.collection];$("[data-collection]").textContent=col.name;$("[data-score]").textContent=s.score.toLocaleString();$("[data-merges]").textContent=s.merges;$("[data-next]").textContent=s.status==="playing"?col.products[s.next].name:"Finished";
  const status=$("[data-round-status]");
  status.textContent=s.status==="won"?"Challenge won! Choose a batch to produce.":s.status==="overflow"?"Cabinet full. You can still produce a discovered recipe.":s.status==="ended"?"Out of moves. Goal not reached; discovered recipes are still available.":s.mode==="orders"?"Challenge in progress":"Endless · finish whenever you want";
  status.dataset.state=s.status;
  $("[data-goal]").textContent=s.mode==="orders"?"Reach "+col.products[s.goal].name+" · "+Math.max(0,s.limit-s.drops)+" drops left":"Highest tier "+(s.best+1);
  const inventory=$("[data-inventory]");
  if(inventory.dataset.collection!==s.collection){
   inventory.dataset.collection=s.collection;
   const items=new Map(col.products.map((p,i)=>[p.id,(i+1)+". "+p.name]));
   for(const p of col.products)for(const id of Object.keys(p.ingredients)){
    if(!items.has(id))items.set(id,B.INGREDIENTS[id]?.name||id);
   }
   inventory.replaceChildren(...Array.from(items,([id,name])=>{
    const row=document.createElement("div"),label=document.createElement("span"),qty=document.createElement("strong");
    row.dataset.product=id;label.textContent=name;row.append(label);if(C.products[id])row.append(document.createElement("small"));row.append(qty);return row;
   }));
  }
  const totals=window.SunpatchSimple.production.stockTotals(getFarm(),"pantry");
  for(const row of inventory.children){
   const id=row.dataset.product,counts=s.rewards[id];
   const earned=counts?(counts.pantry||0)+(counts.market||0)+(counts.holding||0):0;
   const tally=row.children[1];
   if(C.products[id]&&tally.textContent!==earned+" earned")tally.textContent=earned+" earned";
   const value=String(totals[id]||0);
   if(row.lastChild.textContent!==value)row.lastChild.textContent=value;
  }
 }
 function batchOptions(){
  const s=round(),choices=E.choices(s);
  const key=s.collection+":"+choices.length;
  if(choiceKey!==key){
   pick.replaceChildren(...choices.map(p=>new Option(p.name,p.id)));
   pick.value=choices.some(p=>p.id===requestedProduct)?requestedProduct:choices.at(-1)?.id||"";
   choiceKey=key;
  }
  if(!choices.length){$("[data-quote]").textContent="Merge two matching products to unlock a batch.";$("[data-claim]").disabled=true;return;}
  const batchSelect=$("[data-batches]"),capacity=E.batchCapacity(s);
  if(batchSelect.dataset.capacity!==String(capacity)){
   const old=batchSelect.value;batchSelect.replaceChildren(new Option("Maximum affordable","auto"),...Array.from({length:capacity},(_,i)=>new Option((i+1)+" batch"+(i?"es":""),String(i+1))));
   batchSelect.value=old&&Number(old)<=capacity?old:"auto";batchSelect.dataset.capacity=String(capacity);
  }
  const quote=n=>B.creameryClaimQuote(getFarm(),pick.value,route.value,handmade.checked,n);
  let q=quote(batchSelect.value==="auto"?capacity:Number(batchSelect.value));
  if(batchSelect.value==="auto")for(let n=capacity-1;!q.ok&&n>=1;n--)q=quote(n);
  batchSelect.dataset.selected=String(q.batches||1);
  const box=$("[data-quote]");box.replaceChildren();
  const lines=q.inputs?["Batches: "+q.batches+" of "+q.capacity+" earned · 2× manual yield","Output: "+q.count+" "+C.products[pick.value].name,"Inputs: "+q.inputs.map(i=>i.count+" "+(C.products[i.id]?.name||window.SunpatchSimple.CROPS[i.id]?.name||B.INGREDIENTS[i.id]?.name||i.id)+" from "+i.from).join(", "),"Processing: "+q.cost+" gold","Pantry: "+q.pantry+" · Market: "+q.market]:[];if(!q.ok)lines.push(q.reason);
  for(const line of lines){const p=document.createElement("div");p.textContent=line;box.append(p);}
  $("[data-claim]").disabled=!q.ok;$("[data-claim]").textContent=q.ok? "Make "+q.count+" "+C.products[pick.value].name:"Batch unavailable";
 }
 function tick(now){
  frame=0;if(!open||paused)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;const s=round();
  if(s&&!paused){elapsed+=dt;const earned=B.stepCreamery(getFarm(),dt,"pantry");for(const ev of earned){dirty=true;floaters.push({x:ev.x,y:ev.y-12,life:1,text:"+"+ev.units+" dairy"+(ev.bonus?" · New!":"")});if(!reduce.matches)for(let i=0;i<16;i++)particles.push({x:ev.x,y:ev.y,vx:(Math.random()-.5)*160,vy:-35-Math.random()*120,life:.45+Math.random()*.35,r:2+Math.random()*2.5,color:i%2?"#f8d790":"#fff5dd"});hud();}
   if(earned.length)save();
   if(s.drops){dirty=true;saveAt+=dt;if(saveAt>2){save();saveAt=0;}}
   if(s.status!=="playing"){dirty=true;save();draw();finishMenu();return;}
   for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=210*dt;p.life-=dt;}particles=particles.filter(p=>p.life>0);
   for(const f of floaters){f.y-=dt*26;f.life-=dt;}floaters=floaters.filter(f=>f.life>0);
   quoteAt+=dt;if(quoteAt>.6){hud();quoteAt=0;}
  }
  draw();frame=requestAnimationFrame(tick);
 }
 function drop(){const s=round();if(!paused&&E.drop(s,aim)){dirty=true;save();hud();}}
 function move(e){const r=canvas.getBoundingClientRect();aim=clamp((e.clientX-r.left)/r.width*E.W,0,E.W);}
 canvas.addEventListener("pointerdown",e=>{if(paused||!round()||e.button>0||pointer!==null)return;e.preventDefault();pointer=e.pointerId;move(e);try{canvas.setPointerCapture(pointer);}catch{}});
 canvas.addEventListener("pointermove",e=>{if(pointer===e.pointerId||e.pointerType==="mouse")move(e);});
 canvas.addEventListener("pointerup",e=>{if(pointer!==e.pointerId)return;move(e);pointer=null;drop();});
 for(const type of ["pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{if(pointer===e.pointerId)pointer=null;});
 canvas.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight","Space","Enter"].includes(e.code)){e.preventDefault();if(e.code==="ArrowLeft")aim-=12;else if(e.code==="ArrowRight")aim+=12;else if(!e.repeat)drop();aim=clamp(aim,0,E.W);}});
 function hide(){if(!open)return;receipt=null;save();open=false;paused=false;pointer=null;cancelAnimationFrame(frame);frame=0;host.hidden=true;overlay.hidden=true;dialog.classList.remove("creamery-drop-active");}
 function show(requested=""){if(open)return;requestedProduct=requested;open=true;host.hidden=false;dialog.classList.add("creamery-drop-active");route.value=destination()==="pantry"?"pantry":"split";last=0;particles=[];floaters=[];choiceKey="";resize();if(!round())showMenu("select");else if(round().status==="playing")resume();else finishMenu();}
 $("[data-pause]").onclick=()=>{if(round())showMenu("pause");};
 $("[data-exit]").onclick=()=>{if(round())showMenu("exit");else showMenu("select");};
 function addRow(box,label,value){
  const row=document.createElement("div"),name=document.createElement("span"),qty=document.createElement("strong");
  name.textContent=label;qty.textContent=value;row.append(name,qty);box.append(row);
 }
 function destinations(counts){
  return [["pantry","Pantry"],["market","Market"],["holding","Holding"],["queued","Creamery queue"]]
   .filter(([key])=>counts[key]>0).map(([key,label])=>counts[key]+" "+label).join(" · ");
 }
 function finishMenu(){
  const s=round(),box=$("[data-receipt]");
  showMenu("finish");
  $("[data-menu-title]").textContent=({won:"Challenge won",overflow:"Cabinet full",ended:"Out of drops"})[s.status]||"Finish this round?";
  $("[data-menu-copy]").textContent=C.collections[s.collection].name+" · "+s.produced+" units earned from merges";
  box.replaceChildren();let recorded=0;
  for(const p of C.collections[s.collection].products){
   const counts=s.rewards[p.id];if(!counts)continue;
   recorded+=Object.values(counts).reduce((sum,n)=>sum+n,0);
   addRow(box,p.name,destinations(counts));
  }
  if(s.produced>recorded)addRow(box,"Earlier in this saved round",(s.produced-recorded)+" units");
  if(s.newRecipes.length)addRow(box,"New recipes",s.newRecipes.map(id=>C.products[id].name).join(", "));
  box.hidden=!box.childElementCount;
  $(".cd-claim").hidden=!E.batchCapacity(s);
  $("[data-notice]").textContent="";
  if(E.batchCapacity(s))batchOptions();
  $("[data-resume]").textContent=E.batchCapacity(s)?"Finish without extra batches":"Finish round";
  $("[data-menu-back]").textContent="Keep playing";$("[data-menu-back]").hidden=s.status!=="playing";
  $("[data-resume]").focus();
 }
 function completed(result){
  receipt=result;menuType="receipt";$(".cd-claim").hidden=true;
  $("[data-menu-title]").textContent="Round complete";
  $("[data-resume]").textContent="New round";$("[data-menu-back]").hidden=false;
  $("[data-menu-back]").textContent="Return to Creamery";
  if(result){
   const d=result.creameryReceipt,box=$("[data-receipt]");box.hidden=false;
   addRow(box,"Extra batch",d.count+" "+C.products[result.product].name);
   addRow(box,"Batch destination",destinations(d));
   addRow(box,"Processing paid",result.spent+" gold");
  }
  $("[data-resume]").focus();
 }
 $("[data-discard]").onclick=()=>{if(round())finishMenu();};
 $("[data-menu-back]").onclick=()=>{if(menuType==="finish"){resume();return;}const result=receipt;hide();onExit(result);};
 $("[data-resume]").onclick=()=>{
  if(menuType==="receipt"){receipt=null;showMenu("select");}
  else if(menuType==="finish"){getFarm().bakery.creameryRound=null;dirty=true;save();completed(null);}
  else resume();
 };
 for(const el of [pick,route,handmade,$("[data-batches]")])el.addEventListener("change",()=>{if(menuType==="finish")batchOptions();});
 $("[data-claim]").onclick=()=>{
  if(menuType!=="finish"||!round())return;
  const result=B.creameryClaim(getFarm(),pick.value,route.value,handmade.checked,Number($("[data-batches]").dataset.selected||1));
  if(result.ok){completed(result);onChange(result);}
  else{batchOptions();$("[data-notice]").textContent=result.message;}
 };
 dialog.addEventListener("cancel",e=>{if(!open)return;e.preventDefault();if(round()&&!paused)showMenu("pause");});
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&open&&round()&&!paused)showMenu("pause");});
 new ResizeObserver(resize).observe(board);
 return {show,hide,isOpen:()=>open,pause(){if(open&&round()&&!paused)showMenu("pause");}};
}
window.SunpatchCreameryDropUI={mount};
})();
