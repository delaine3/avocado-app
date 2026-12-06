/* Touch-first press controls. The rules module owns every move, grade and stock change. */
(function(root){
"use strict";
const catalog=root.SunpatchJuicery,rules=root.SunpatchSimple,press=rules.juicery,production=rules.production;
const {TIERS,PRODUCTS,CROP_MARKS}=catalog;
const html=value=>String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const coins=value=>value.toLocaleString()+" gold";
const total=stock=>Object.values(stock).reduce((a,b)=>a+b,0);
const names={"juice-intake":"Intake","juice-finished":"Bottling rack",market:"Market",reserve:"Reserve"};
const button=(action,label,disabled=false)=>`<button type="button" data-press="${action}" ${disabled?"disabled":""}>${label}</button>`;
function mount({getFarm,onChange,onStaff,onService,onCommerce,onFind,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog juice-dialog";dialog.setAttribute("aria-labelledby","juiceHeading");
 dialog.innerHTML=`<header data-dialog-chrome class="juice-header"><div class="sunpatch-dialog-bar">
 <button type="button" data-press="close" aria-label="Close Juicery">×</button><h2 id="juiceHeading">Juicery</h2></div>
 <nav aria-label="Juicery sections">${button("tab:press","Press floor")}${button("tab:stock","Stock & routing")}${button("tab:plans","Building plans")}</nav></header>
 <div class="juice-content"><p class="juice-response" role="status" aria-live="polite"></p><div class="juice-view"></div></div>`;
 document.body.append(dialog);
 const panel=dialog.querySelector(".juice-view"),response=dialog.querySelector(".juice-response"),scroller=dialog.querySelector(".juice-content");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 let tab="press",chosen="",selected=-1,markup="",held=false,nextRefresh=0,source="market",target="juice-intake",stockId="",amount=1,pouring=false,queuedAnimation;
 function report(result){
  response.textContent=result.message;
  response.dataset.ok=String(result.ok);
  if(result.ok||result.changed)onChange();
 }
 function icon(id,size=25){return root.SunpatchEstateArt.icon(id,size)?.outerHTML||"";}
 function stats(farm){
  const j=farm.juicery,tier=press.tier(farm);
  return `<div class="juice-stats">
    <span>Fruit intake <b>${total(j.intake)} / ${tier.input}</b></span>
    <span>Bottling rack <b>${total(j.finished)} / ${tier.output}</b></span></div>`;
 }
 function plans(farm){
  const quote=press.quoteUpgrade(farm);
  if(!quote)return "<h3>Cold Press Works</h3><p>The press is fully upgraded.</p>"+stats(farm);
  const {current,next}=quote,format=(a,b)=>`${a??"–"} → ${b}`;
  return `<div class="juice-blueprint"><div class="juice-mini-plant" aria-hidden="true">PRESS<br><i></i><i></i><i></i></div>
  <div><p class="juice-kicker">HONEYBROOK PROCESSING DISTRICT</p><h3>${next.name}</h3>
  <dl><div><dt>Intake fruit</dt><dd>${format(current?.input,next.input)}</dd></div>
  <div><dt>Finished bottles</dt><dd>${format(current?.output,next.output)}</dd></div>
  <div><dt>Fruit per batch</dt><dd>${format(current?.batch,next.batch)}</dd></div>
  <div><dt>Base staff run</dt><dd>${format(current&&current.time/1000,next.time/1000)}s</dd></div>
  <div><dt>Staff bottles per single-fruit run</dt><dd>${format(current&&Math.floor(current.batch*(1-current.loss)),Math.floor(next.batch*(1-next.loss)))}</dd></div>
  <div><dt>Automatic pressing loss</dt><dd>${format(current&&Math.round(current.loss*100),Math.round(next.loss*100))}%</dd></div>
  <div><dt>Manual lots</dt><dd>${format(current?.lanes,next.lanes)}</dd></div>
  <div><dt>Undo moves</dt><dd>${format(current?.undo,next.undo)}</dd></div></dl>
  <p>${next===TIERS[1]?"Single-fruit recipes. Fruit licences open new juices.":next===TIERS[2]?"Four-layer tanks and a faster press.":next===TIERS[3]?"Berry, Tropical and Orchard blends, hidden layers and hotel orders.":"Green juice and more hidden layers. Manual Premium can qualify at 58% press condition instead of 72%."}</p>
  <p class="juice-blocker">${html([...quote.blockers,quote.shortfall?coins(quote.shortfall)+" short":""].filter(Boolean).join(" · "))}</p>
  ${button("upgrade",(current?"Build ":"Construct ")+next.name+" · "+coins(next.price),!quote.ok)}</div></div>`;
 }
 function stockView(farm){
  const j=farm.juicery,q=press.quote(farm,chosen),recipe=PRODUCTS[chosen];
  const routes=source==="juice-finished"?["market","reserve"]:["market","reserve","juice-intake"].filter(id=>id!==source);
  if(!routes.includes(target))target=routes[0];
  const sourceStock=production.stock(farm,source);
  const items=Object.keys(sourceStock).filter(id=>source==="juice-finished"?PRODUCTS[id]:CROP_MARKS[id]||target!=="juice-intake"&&PRODUCTS[id]);
  if(!items.includes(stockId))stockId=items[0]||"";
  const transfer=stockId?production.transferQuote(farm,stockId,source,target,amount):{count:0,max:0,reason:"No eligible stock at this source."};
  const grade=id=>Object.entries(production.grades(farm,"juice-finished",id)).map(([grade,count])=>count+" "+grade).join(" · ");
  return stats(farm)+`<div class="juice-card">
   <h3>Operator instructions</h3>
   <label>Juice <select data-input="assignment">${press.unlocked(farm).map(id=>`<option value="${id}" ${j.assignment===id?"selected":""}>${PRODUCTS[id].name}</option>`).join("")}</select></label>
   <label>Draw fruit from <select data-input="policy">
   <option value="intake" ${j.source==="intake"?"selected":""}>Juicery intake only</option>
   <option value="market" ${j.source==="market"?"selected":""}>Use intake first, then Market</option></select></label>
   <label>Send finished bottles to <select data-input="destination">
   <option value="rack" ${j.destination==="rack"?"selected":""}>Bottling rack only</option>
   <option value="split" ${j.destination==="split"?"selected":""}>Split between bottling rack and Market</option></select></label>
   ${button("auto",j.auto?"Pause automatic batches":"Enable automatic batches")} ${button("staff","Staff & shifts")} ${button("service","Press service")}
   </div>
   <div class="juice-card"><h3>Transfer stock</h3><p>Deliver field crates to Market using your farm transport first.</p>
   <div class="juice-form"><label>From <select data-input="source">${Object.entries(names).map(([id,label])=>`<option value="${id}" ${source===id?"selected":""}>${label}</option>`).join("")}</select></label>
   <label>To <select data-input="target">${routes.map(id=>`<option value="${id}" ${target===id?"selected":""}>${names[id]}</option>`).join("")}</select></label>
   <label>Product <select data-input="item">${items.map(id=>`<option value="${id}" ${stockId===id?"selected":""}>${production.product(id).name} · ${sourceStock[id]}</option>`).join("")||"<option>No stock here</option>"}</select></label>
   <label>Quantity <input type="number" min="1" max="${Math.max(1,transfer.max)}" inputmode="numeric" data-input="amount" value="${amount}"></label></div>
   <p class="juice-blocker">${transfer.count?"Ready to move "+transfer.count+" · Maximum "+transfer.max:html(transfer.reason)}</p>
   ${button("transfer","Move "+transfer.count,!transfer.count)} ${button("max","Move maximum ("+transfer.max+")",!transfer.max)}
   </div><div class="juice-card"><h3>Finished bottles</h3>${Object.keys(j.finished).map(id=>`<p>${icon(id)} <b>${PRODUCTS[id].name}</b> · ${grade(id)}</p>`).join("")||"<p>No bottles waiting.</p>"}
   ${button("commerce","Commercial contracts")}</div>
   ${q?.input?.missing&&recipe?`<small>${recipe.name} needs more ${rules.CROPS[q.input.missing].name.toLowerCase()}.</small>`:""}`;
 }
 function floor(farm){
  const j=farm.juicery,run=j.run,job=j.job;
  const duty=press.duty(farm);
  const shift=rules.operations.opening(farm,"juicery");
  const staffing=root.SunpatchBakery.staffStatus(farm,catalog.OPERATOR),staffed=staffing==="working";
  const blocker={training:"Operator training",leave:"Operator on leave",rest:"Operator on a scheduled rest day",
   unpaid:"Operator wage unpaid",commute:"Operator delayed in transit",covering:"Operator covering another station"}[staffing];
  const q=press.quote(farm,chosen),recipe=PRODUCTS[chosen];
  const brief=`<p class="juice-shift">${staffed?shift.shift.name+" shift · "+html(duty.message):shift.open?(blocker||"No operator on duty")+" · manual work available":"Closed · opens 09:00 · manual work available"}</p>`;
  if(!run){
   const controls=`<div class="juice-card"><h3>Open a manual batch</h3>
     <label>Recipe <select data-input="recipe">${press.unlocked(farm).map(id=>`<option value="${id}" ${chosen===id?"selected":""}>${PRODUCTS[id].name}</option>`).join("")}</select></label>
     <label class="juice-hold"><input type="checkbox" data-input="hold" ${held?"checked":""}> Reserve the line for manual play while this window is open</label>
     ${recipe?`<div class="juice-inputs">${Object.entries(q.inputs).map(([id,need])=>{
      const stocked=j.intake[id]||0,short=Math.max(0,need-stocked);
      return `<div><b>${icon(id)} ${rules.CROPS[id].name} ${stocked} / ${need}</b>
       ${short?["market","reserve"].map(from=>{
        const qty=production.transferQuote(farm,id,from,"juice-intake",short).count;
        return qty?button("intake:"+from+":"+id+":"+qty,"Move "+qty+" from "+names[from]):"";
       }).join("")+button("find:"+id+":"+need,"Find fruit"):""}</div>`;
     }).join("")}</div>
     <p>${coins(q.fee)} · ${q.committed} fruit · Up to ${q.committed} bottles · Best possible grade <b>${q.best||"check fruit lots"}</b></p>
     <p class="juice-blocker">${html(q.reason)}</p>
     ${button("start","Commit fruit and start puzzle",Boolean(q.reason))}`:"<p>Unlock a fruit recipe first.</p>"}
     </div>`;
   return stats(farm)+brief+(job?`<div class="juice-card juice-pressing"><b>${icon(job.id)} ${PRODUCTS[job.id].name}</b>
     <span>${job.remaining?Math.ceil(job.remaining/1000)+"s left":"Ready to unload"} · ${job.count} bottles</span>
     <progress max="${job.duration}" value="${Math.max(0,job.duration-job.remaining)}"></progress></div>`:"")+controls;
  }
  const state=press.status(run),blend=state==="solved"&&press.blendNeeded(run),count=run.tanks.filter(tank=>tank.length===run.capacity&&tank.every(lot=>lot===tank[0])).length;
  const score=Math.min(100,run.freshness),outcome=score>=88?"Excellent":score>=72?"Good":score>48?"Rough":"Failed";
  const available=press.room(farm,"juice-finished"),recovery=Math.max(1,Math.floor(run.committed*.58));
  const result=Math.max(1,Math.floor(run.committed*(score>=88?1:score>=72?.92:.77)));
  return `<div class="juice-score"><div>${icon(run.id)} <strong>${PRODUCTS[run.id].name} · ${run.committed} fruit</strong>
     <small>${count}/${run.marks.length} lots sorted · ${run.turns} pours</small></div>
     <div><strong>Freshness ${score}% · ${outcome}</strong><meter min="0" max="100" low="49" high="87" optimum="100" value="${score}"></meter>
     <small>${run.freshness>100?Math.floor((run.freshness-100)/run.handling)+" pours before freshness drops":"Each pour costs 3 freshness points"}</small></div></div>
   <div class="juice-machine" aria-label="Juice sorting tanks">
    <div class="juice-rafter"><span>FRUIT HOPPER</span><span>PROCESSING MANIFOLD</span><span>BOTTLING LINE</span></div>
    <div class="juice-tanks" style="--tank-count:${run.tanks.length}">
    ${run.tanks.map((tank,i)=>{
     const layers=tank.map((lot,depth)=>{
      if(run.hidden[i][depth])return `<span class="juice-liquid hidden-lot" aria-hidden="true">?</span>`;
      const {color,mark}=CROP_MARKS[run.marks[lot]];
      return `<span class="juice-liquid" data-lot="${lot}" style="--liquid:color-mix(in srgb,${color} ${95-(lot%3)*9}%,#423746);--stripe:${45+lot*17}deg" aria-hidden="true">${mark}${lot+1}</span>`;
     }).join("");
     const label=tank.length?tank.map((lot,depth)=>run.hidden[i][depth]?"hidden":rules.CROPS[run.marks[lot]].name+" lot "+(lot+1)).reverse().join(", "):"empty";
     return `<button type="button" class="juice-tank" data-press="tank:${i}" data-tank="${i}"
      aria-pressed="${selected===i}" aria-label="Tank ${i+1}, ${tank.length} of ${run.capacity} layers, top to bottom: ${label}" ${state!=="sorting"&&!blend?"disabled":""}>
      <span class="juice-valve" aria-hidden="true"></span><span class="juice-glass" style="--volume:${run.capacity}">${layers}</span>
      <span class="juice-pedestal" aria-hidden="true"></span><b>${i+1}</b></button>`;
    }).join("")}</div><div class="juice-conveyor" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>
   <p class="juice-prompt">${state==="failed"?"No usable path remains, or the freshness limit was reached. Use an undo if available, or salvage.":state==="solved"?
    (blend?"Blend valve · Tap a full "+rules.CROPS[blend].name.toLowerCase()+" tank to route it at the measured recipe ratio.":
     "All lots are sorted. "+(available<result?"Clear space in Stock & routing to bottle.":"The bottling line is ready.")):
    selected===-1?"Tap a source tank, then a tank with the same top lot marker or an empty glass.":"Tank "+(selected+1)+" selected. Tap the destination or tap it again to cancel."}</p>
   <div class="juice-options">${button("undo","Undo pour ("+run.undo+")",!run.undo||!run.history.length)}
   ${state==="solved"&&!blend?button("bottle","Bottle "+result,available<result):""}
   ${button("salvage","Salvage "+recovery+" mixed · "+(run.committed-recovery)+" lost",available<recovery)}
   </div>`;
 }
 function render(force=false){
  if(!dialog.open||pouring&&!force)return;
  const farm=getFarm(),j=farm.juicery,now=performance.now();
  // Never write to the board during an input or pour. Clock and progress updates are polled separately.
  if(!force&&(now<nextRefresh||panel.contains(document.activeElement)&&/INPUT|SELECT/.test(document.activeElement.tagName)))return;
  nextRefresh=now+600;
  const options=press.unlocked(farm);
  if(!options.includes(chosen))chosen=options.includes(j.assignment)?j.assignment:options[0]||"";
  const next=tab==="plans"||!j.tier?plans(farm):tab==="stock"?stockView(farm):floor(farm);
  const y=scroller.scrollTop;
  if(next!==markup){panel.innerHTML=next;markup=next;if(Math.abs(scroller.scrollTop-y)>2)scroller.scrollTop=y;}
  dialog.querySelectorAll("[data-press^='tab:']").forEach(node=>{
   const active=node.dataset.press==="tab:"+tab;
   if(node.getAttribute("aria-pressed")!==String(active))node.setAttribute("aria-pressed",String(active));
   node.disabled=!j.tier&&node.dataset.press!=="tab:plans";
  });
 }
 function animate(from,to,color){
  if(reduced.matches||!Element.prototype.animate)return;
  const bounds=index=>panel.querySelector('[data-tank="'+index+'"] .juice-glass')?.getBoundingClientRect();
  const a=bounds(from),b=bounds(to);
  if(!a||!b)return;
  const splash=document.createElement("span");splash.className="juice-pour";splash.style.background=color;dialog.append(splash);
  const ax=a.left+a.width/2,ay=a.top+14,bx=b.left+b.width/2,by=b.top+19;
  const span=Math.hypot(bx-ax,by-ay),angle=Math.atan2(by-ay,bx-ax);
  splash.style.cssText+=`;left:${ax}px;top:${ay}px;width:${span}px;transform:rotate(${angle}rad);transform-origin:left center`;
  const animation=splash.animate([{clipPath:"inset(0 100% 0 0)",opacity:.5},{clipPath:"inset(0 0 0 0)",opacity:1,offset:.65},{clipPath:"inset(0 0 0 100%)",opacity:0}],{duration:370,easing:"ease-out"});
  pouring=true;queuedAnimation=animation;
  animation.finished.catch(()=>{}).finally(()=>{
   splash.remove();
   if(queuedAnimation===animation){pouring=false;queuedAnimation=null;render(true);}
  });
 }
 function bottleAnimation(id){
  if(reduced.matches||!Element.prototype.animate)return;
  const belt=document.createElement("div");belt.className="juice-bottle-run";belt.setAttribute("aria-hidden","true");
  belt.innerHTML=Array.from({length:6},()=>icon(id,31)).join("");panel.prepend(belt);
  belt.animate([{transform:"translateX(-40%)",opacity:0},{opacity:1,offset:.2},{transform:"translateX(50%)",opacity:0}],{duration:940}).finished.catch(()=>{}).finally(()=>belt.remove());
 }
 function open(view="press",product=""){
  resetInput();
  tab=getFarm().juicery.tier?view:"plans";chosen=product||chosen;selected=-1;response.textContent="";markup="";
  if(!dialog.open)dialog.showModal();
  scroller.scrollTop=0;render(true);
 }
 dialog.addEventListener("close",()=>{held=false;queuedAnimation?.cancel();queuedAnimation=null;pouring=false;});
 dialog.addEventListener("click",event=>{
  const key=event.target.closest("[data-press]")?.dataset.press;if(!key)return;
  const farm=getFarm(),j=farm.juicery;
  let result,animation;
  if(key==="close"){dialog.close();return;}
  if(key.startsWith("tab:")){tab=key.slice(4);scroller.scrollTop=0;render(true);return;}
  if(key==="staff"||key==="service"||key==="commerce"){dialog.close();({staff:onStaff,service:onService,commerce:onCommerce})[key]();return;}
  if(key.startsWith("find:")){
   const [,id,need]=key.split(":");
   onFind(id,Number(need),chosen);return;
  }
  if(key==="upgrade"){result=press.upgrade(farm);if(result.ok)tab="press";}
  if(key==="start"){result=press.start(farm,chosen);selected=-1;}
  if(key==="undo"){result=press.rewind(farm);selected=-1;}
  if(key==="bottle"||key==="salvage"){result=press.finish(farm,key==="salvage");selected=-1;}
  if(key==="auto")result=press.configure(farm,j.assignment,j.source,!j.auto);
  if(key==="transfer"||key==="max"){
   const n=production.transferQuote(farm,stockId,source,target,key==="max"?Infinity:amount).count;
   result=production.transferLivestock(farm,stockId,source,target,n,true);
  }
  if(key.startsWith("intake:")){
   const [,from,id,count]=key.split(":");result=production.transferLivestock(farm,id,from,"juice-intake",Number(count),true);
  }
  if(key.startsWith("tank:")&&j.run&&!pouring){
   const to=Number(key.slice(5)),top=j.run.tanks[to].at(-1);
   if(press.status(j.run)==="solved"&&press.blendNeeded(j.run))result=press.blendLot(farm,to);
   else if(selected===-1||selected===to){
    selected=selected===to||top===undefined?-1:to;
   }else{
    const from=selected,lot=j.run.tanks[from].at(-1);
    result=press.move(farm,from,to);
    if(result.ok){selected=-1;animation=[from,to,CROP_MARKS[j.run.marks[lot]].color];}
    else if(top!==undefined)selected=to;
   }
  }
  // Refresh before committing the repaint into the HUD so the tapped element stays
  // in place for the duration of the animation.
  if(animation)animate(...animation);
  if(result)report(result);
  if(!pouring){render(true);if(result?.ok&&(key==="bottle"||key==="salvage"))bottleAnimation(result.id);}
 });
 dialog.addEventListener("change",event=>{
  const node=event.target,farm=getFarm(),j=farm.juicery;
  let result;
  if(node.dataset.input==="recipe")chosen=node.value;
  else if(node.dataset.input==="hold")held=node.checked;
  else if(node.dataset.input==="source"){source=node.value;stockId="";}
  else if(node.dataset.input==="target")target=node.value;
  else if(node.dataset.input==="item")stockId=node.value;
  else if(node.dataset.input==="amount")amount=Number(node.value);
  else if(node.dataset.input==="assignment")result=press.configure(farm,node.value,j.source,j.auto);
  else if(node.dataset.input==="policy")result=press.configure(farm,j.assignment,node.value,j.auto);
  else if(node.dataset.input==="destination")result=press.configure(farm,j.assignment,j.source,j.auto,node.value);
  if(result)report(result);
  render(true);
 });
 return {open,render,isOpen:()=>dialog.open,holdsLine:()=>dialog.open&&held,close:()=>dialog.close()};
}
root.SunpatchJuiceryUI={mount};
})(window);
