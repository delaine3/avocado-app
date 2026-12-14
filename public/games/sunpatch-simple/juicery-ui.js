/* Touch-first press controls. The rules module owns every move, grade and stock change. */
(function(root){
"use strict";
const catalog=root.SunpatchJuicery,rules=root.SunpatchSimple,press=rules.juicery,production=rules.production;
const {TIERS,PRODUCTS,CROP_MARKS}=catalog,puzzle=root.SunpatchArtisanPuzzle;
const html=value=>String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const coins=value=>value.toLocaleString()+" gold";
const total=stock=>Object.values(stock).reduce((a,b)=>a+b,0);
const artwork="/games/sunpatch-simple/sprites/juicery-matte/";
const workshopBackground=artwork+"scene/shop-background.webp";
const names={"juice-intake":"Intake","juice-finished":"Bottling rack",market:"Market",reserve:"Reserve"};
const button=(action,label,disabled=false)=>`<button type="button" data-press="${action}" ${disabled?"disabled":""}>${label}</button>`;
function mount({getFarm,onChange,onStaff,onService,onCommerce,onFind,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog juice-dialog";dialog.setAttribute("aria-labelledby","juiceHeading");
 dialog.innerHTML=`<header data-dialog-chrome class="juice-header"><div class="sunpatch-dialog-bar">
 <button type="button" data-press="close" aria-label="Close Juicery">×</button><h2 id="juiceHeading">Juicery</h2></div>
 <nav aria-label="Juicery sections">${button("tab:press","Play a batch")}${button("tab:production","Juice production")}${button("tab:stock","Stock & deliveries")}${button("staff","Staff")}${button("tab:plans","Upgrades")}</nav></header>
 <div class="juice-content"><p class="juice-response" role="status" aria-live="polite"></p><div class="juice-view"></div></div>`;
 document.body.append(dialog);
 const panel=dialog.querySelector(".juice-view"),response=dialog.querySelector(".juice-response"),scroller=dialog.querySelector(".juice-content");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 let workspace,canvas,feedback,visual,preload,help=[],symbols=false,phase="",mode="routine",second="",receipt=null;
 let handmade=false;
 let tab="press",chosen="",selected=-1,markup="",nextRefresh=0,source="market",target="juice-intake",stockId="",amount=1,pouring=false;
 const managementPointers=new Set();let managementQuietUntil=0;
 panel.addEventListener("pointerdown",event=>{if(tab!=="press"||!workspace)managementPointers.add(event.pointerId);});
 for(const type of ["pointerup","pointercancel"])window.addEventListener(type,event=>{
  if(managementPointers.delete(event.pointerId))managementQuietUntil=performance.now()+300;
 },true);
 window.addEventListener("blur",()=>managementPointers.clear());
 scroller.addEventListener("scroll",()=>{if(!workspace)managementQuietUntil=performance.now()+200;},{passive:true});
 function report(result){
  response.textContent=result.message;
  if(feedback)feedback.textContent=result.message;
  response.dataset.ok=String(result.ok);
  if(result.ok||result.changed)onChange();
 }
 function icon(id,size=25){return root.SunpatchEstateArt.icon(id,size)?.outerHTML||"";}
 function stats(farm){
  const j=farm.juicery,tier=press.tier(farm);
  return `<div class="juice-stats">
    <span>Fruit intake <b>${total(j.intake)} / ${tier.input}</b></span>
    <span>Bottling rack <b>${total(j.finished)+rules.artisan.total(farm,"juice-finished")} / ${tier.output}</b></span></div>`;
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
  <p>${farm.juicery.tier>=4?"Storage expansion only. Existing pressing equipment and recipes are retained.":next===TIERS[1]?"Single-fruit recipes. Fruit licences open new juices.":next===TIERS[2]?"Four-layer tanks and a faster press.":next===TIERS[3]?"Berry, Tropical and Orchard blends, hidden layers and hotel orders.":"Green juice and more hidden layers. Manual Premium can qualify at 58% press condition instead of 72%."}</p>
  ${quote.ok?"":`<p class="juice-blocker">${html([...quote.blockers,quote.shortfall?coins(quote.shortfall)+" short":""].filter(Boolean).join(" · "))}</p>`}
  ${button("upgrade",(current?"Upgrade to ":"Construct ")+next.name+" · "+coins(next.price),!quote.ok)}</div></div>`;
 }
 function productionView(farm){
  const j=farm.juicery,recipes=press.unlocked(farm),duty=press.duty(farm),ops=rules.operations;
  const worker=ops.employeeDuty(farm,catalog.KEY,""),hours=ops.opening(farm,"juicery");
  const operator=ops.employeeName(farm,catalog.KEY,"Juice operator",true);
  const strategies=[["specific","Make one juice"],["rotate","Rotate my selected juices"],["any","Make any available juice"],["contracts","Prioritize commercial orders"],["target","Keep stock at my targets"]];
  const selected=press.automaticChoices(farm),quotes=selected.map(id=>press.quote(farm,id,false)),next=quotes.find(q=>!q.reason)||quotes[0];
  const job=j.job,plan=job?press.plan(farm,job.id):next,recipe=plan&&PRODUCTS[plan.id];
  const inputs=plan?.inputs||{},status=job?job.remaining?"Pressing now":"Waiting to unload":!j.auto?"Automatic production paused":j.run?"Manual batch in progress":duty.kind==="working"&&worker.reason?worker.label:duty.message;
  const showBlocker=!job&&j.auto&&!j.run&&next?.reason;
  const readyList=recipes.map(id=>{
   const q=press.plan(farm,id),available=Object.entries(q.inputs).every(([crop,n])=>{
    const intake=j.intake[crop]||0;
    return intake+(j.source==="market"?production.sum(production.availableMarket(farm,crop)):0)>=n;
   });
   const count=(j.finished[id]||0)+(farm.market.stock[id]||0);
   return `<article class="juice-recipe-row" data-item="production:${id}">
    ${icon(id,38)}<div><strong>${PRODUCTS[id].name}</strong><small>${count} bottles on rack + Market · ${available?"Fruit ready":"Needs fruit"}</small></div>
    ${j.strategy==="specific"?`<button type="button" data-press="produce:${id}" aria-pressed="${j.assignment===id}">${j.assignment===id?"Selected":"Make this"}</button>`:
      j.strategy==="rotate"?`<button type="button" data-press="recipe-enable:${id}" aria-pressed="${j.enabled.includes(id)}">${j.enabled.includes(id)?"Included":"Include"}</button>`:
      button("recipe-exclude:"+id,j.excluded?.includes(id)?"Include":"Exclude")}
    ${j.strategy==="target"?`<label>Stock target <input type="number" min="0" max="1200" inputmode="numeric" data-input="target-count" data-product="${id}" aria-label="${PRODUCTS[id].name} stock target" value="${j.targets[id]||0}"></label>`:""}
    </article>`;
  }).join("");
  return `<section class="juice-card juice-management-lead" data-item="production-status">
    <div class="juice-section-head"><div><small>YOUR JUICERY · ${html(press.tier(farm).name)}</small><h3>${html(status)}</h3></div>
    ${button("auto",j.auto?"Pause auto production":"Start auto production")}</div>
    <p><b>${html(operator)}</b> · ${html(worker.label)}${worker.reason?" · "+html(worker.reason):""} · ${html(hours.label)}</p>
    ${job?`<div class="juice-running-batch">${icon(job.id,48)}<div><strong>${PRODUCTS[job.id].name}</strong><small>${job.count} bottles · ${job.remaining?Math.ceil(job.remaining/1000)+"s remaining":"Ready to unload"}</small><progress aria-label="Current batch progress" max="${Math.max(1,job.duration)}" value="${Math.max(0,job.duration-job.remaining)}"></progress></div></div>`:
      recipe?`<div class="juice-running-batch">${icon(plan.id,48)}<div><strong>${recipe.name}</strong><small>Next planned batch · ${plan.quantity} bottles · ${coins(plan.fee)} pressing cost</small></div></div>`:"<p>No recipe is currently scheduled.</p>"}
    ${showBlocker?`<p class="juice-blocker">${html(next.reason)}</p>`:""}
    ${!job&&plan?`<div class="juice-ingredients">${Object.entries(inputs).map(([id,n])=>`<span>${icon(id)} <b>${j.intake[id]||0} / ${n}</b><small>${html(rules.CROPS[id].name)} in intake</small></span>`).join("")}</div>`:""}
    <div class="juice-actions">${button("bulk-refill","Refill fruit intake")}${button("bulk-send","Send bottles to Market")}${button("staff","Manage operator")}${button("service","Service press")}</div>
   </section>`+stats(farm)+`<section class="juice-card" data-item="production-recipes">
    <div class="juice-section-head"><div><h3>What should we make?</h3><small>Choose how your operator works. Changes apply to the next batch.</small></div></div>
    <label>Production plan <select data-input="strategy">${strategies.map(([id,label])=>`<option value="${id}" ${j.strategy===id?"selected":""}>${label}</option>`).join("")}</select></label>
    <div class="juice-recipe-list">${readyList||"<p>No unlocked recipes.</p>"}</div>
   </section>
   <section class="juice-card" data-item="production-routing"><h3>Supply & deliveries</h3>
    <div class="juice-form"><label>Operator gets fruit from <select data-input="policy"><option value="intake" ${j.source==="intake"?"selected":""}>Intake only</option><option value="market" ${j.source==="market"?"selected":""}>Intake and Market</option></select></label>
    <label>Send finished juice to <select data-input="destination"><option value="rack" ${j.destination==="rack"?"selected":""}>Bottling rack</option><option value="split" ${j.destination==="split"?"selected":""}>Split between rack and Market</option></select></label></div>
    <details><summary>Manual play supply settings</summary><label>Get fruit for manual batches from <select data-input="manualSupply">
    ${[["estate","Accessible estate stores"],["intake","Intake only"],["market","Intake and Market"],...(farm.logistics.tier?[["warehouse","Intake, Market and warehouse"]]:[]),["reserve","Intake, Market and Reserve"]].map(([id,label])=>`<option value="${id}" ${j.manualSupply===id?"selected":""}>${label}</option>`).join("")}</select></label></details>
   </section>`;
 }
 function stockView(farm){
  const j=farm.juicery;
  const locationNames=farm.logistics.tier?{...names,"logistics-warehouse":"Dispatch warehouse"}:names;
  if(!Object.hasOwn(locationNames,source))source="market";
  const routes=["market","reserve",...(farm.logistics.tier?["logistics-warehouse"]:[]),...(source==="juice-finished"?[]:["juice-intake"])].filter(id=>id!==source);
  if(!routes.includes(target))target=routes[0];
  const sourceStock=production.stock(farm,source);
  const items=Object.keys(sourceStock).filter(id=>source==="juice-finished"?PRODUCTS[id]:CROP_MARKS[id]||target!=="juice-intake"&&PRODUCTS[id]);
  if(!items.includes(stockId))stockId=items[0]||"";
  const transfer=stockId?production.transferQuote(farm,stockId,source,target,amount):{count:0,max:0,reason:"No eligible stock at this source."};
  const grade=id=>Object.entries(production.grades(farm,"juice-finished",id)).map(([grade,count])=>count+" "+grade).join(" · ");
  const rows=(stock,finished=false)=>Object.entries(stock).filter(([,count])=>count>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([id,count])=>`<div class="juice-inventory-row" data-item="stock:${id}">${icon(id,32)}<div><strong>${html(production.product(id).name)}</strong>${finished?`<small>${html(grade(id))}</small>`:""}</div><b>${count.toLocaleString()}</b></div>`).join("");
  return stats(farm)+`<div class="juice-stock-grid">
   <section class="juice-card" data-item="fruit-intake"><div class="juice-section-head"><div><h3>Fruit intake</h3><small>Ingredients waiting to be pressed</small></div></div>
    ${rows(j.intake)||"<p>No fruit in intake yet.</p>"}<div class="juice-actions">${button("bulk-refill","Refill for production")}${button("bulk-excess","Return excess to Market")}</div></section>
   <section class="juice-card" data-item="bottling-rack"><div class="juice-section-head"><div><h3>Bottling rack</h3><small>Finished juice ready to deliver</small></div></div>
    ${rows(j.finished,true)||"<p>No finished bottles waiting.</p>"}<div class="juice-actions">${button("bulk-send","Send all to Market",!total(j.finished))}${button("bulk-contract","Send contract stock")}${button("commerce","Commercial contracts")}</div></section>
   </div>
   ${rules.artisan.total(farm,"juice-finished")?`<details class="juice-card" data-item="handcrafted"><summary>Handcrafted juice</summary>
    ${root.SunpatchArtisanUI.stock(farm,["juice-finished"])}</details>`:""}
   <section class="juice-card" data-item="manual-transfer"><h3>Move a specific product</h3><p>Use farm transport to deliver field crates to Market first.</p>
   <div class="juice-form"><label>From <select data-input="source">${Object.entries(locationNames).map(([id,label])=>`<option value="${id}" ${source===id?"selected":""}>${label}</option>`).join("")}</select></label>
   <label>To <select data-input="target">${routes.map(id=>`<option value="${id}" ${target===id?"selected":""}>${locationNames[id]}</option>`).join("")}</select></label>
   <label>Product <select data-input="item">${items.map(id=>`<option value="${id}" ${stockId===id?"selected":""}>${production.product(id).name} · ${sourceStock[id]}</option>`).join("")||"<option>No stock here</option>"}</select></label>
   <label>Quantity <input type="number" min="1" max="${Math.max(1,transfer.max)}" inputmode="numeric" data-input="amount" value="${amount}"></label></div>
   <p class="${transfer.count?"":"juice-blocker"}">${transfer.count?"Ready to move "+transfer.count+" · Maximum "+transfer.max:html(transfer.reason)}</p>
   <div class="juice-actions">${button("transfer","Move "+transfer.count,!transfer.count)} ${button("max","Move maximum ("+transfer.max+")",!transfer.max)}</div>
   </section>`;

 }
 function floor(farm){
  const j=farm.juicery,choices=press.unlocked(farm),q=press.quoteArtisan(farm,chosen,mode,second,handmade),recipe=PRODUCTS[chosen];
  if(receipt)return `<section class="artisan-receipt"><div class="artisan-stars" aria-hidden="true">✦ ✧ ✦</div>
    <h3>${receipt.score>=88&&receipt.grade!=="standard"?"Excellent batch":receipt.id==="mixedJuice"?"Batch recovered":"Bottling complete"}</h3>
    <div class="artisan-bottles">${Array.from({length:5},()=>icon(receipt.id,56)).join("")}</div>
    ${receipt.results.map(item=>`<p><b>${item.count} ${item.grade} ${PRODUCTS[item.id].name}</b>${item.artisan?`<small>${rules.artisan.DESIGNATIONS[item.artisan.designation].name} · +${item.artisan.xp} XP</small>`:""}<small>${item.committed} fruit pressed${item.lost?" · "+item.lost+" lost":" · Full yield"} · ${item.score}% efficiency</small></p>`).join("")}
    <div class="artisan-options">${button("receipt","Replay")}${button("close","Exit")}</div></section>`;
  return `<section class="artisan-prep"><div class="artisan-welcome"><img src="/games/sunpatch-simple/sprites/estate-icons/strawberryJuice.webp" alt="">
   <div><h3>Make a batch yourself</h3><p>Pick a recipe, sort the bottles by colour and earn finished juice for your estate.</p></div></div>
   ${j.recovery?button("claim","Collect "+j.recovery.count+" recovered Mixed Juice"):""}
   ${j.job?`<div class="juice-card"><b>${icon(j.job.id)} ${PRODUCTS[j.job.id].name}</b> · ${j.job.remaining?Math.ceil(j.job.remaining/1000)+"s left":"Ready to unload"}
    <progress max="${j.job.duration}" value="${Math.max(0,j.job.duration-j.job.remaining)}"></progress></div>`:""}
   <div class="artisan-recipes" aria-label="Juice recipes">${choices.map(id=>
    `<button type="button" data-press="recipe:${id}" aria-pressed="${id===chosen}">${icon(id,34)}<span>${PRODUCTS[id].name}</span></button>`).join("")}</div>
   <div class="artisan-options">${Object.entries(press.modes).filter(([,spec])=>spec.minTier<=j.tier).map(([id,spec])=>
    `<button type="button" data-press="mode:${id}" aria-pressed="${mode===id}">${spec.label}</button>`).join("")}</div>
   ${mode==="rush"&&j.tier>=4?`<label>Second stage <select data-input="second">${choices.filter(id=>id!==chosen).map(id=>`<option value="${id}" ${second===id?"selected":""}>${PRODUCTS[id].name}</option>`).join("")}</select></label>`:""}
   ${button("handmade",handmade?"Handcrafted fruit allowed":"Allow handcrafted fruit")}
   ${q.inputs?`<div class="artisan-fruit">${Object.entries(q.inputs).map(([id,count])=>{
    const locations=press.manualAvailability(farm,id);
    const available=locations.reduce((sum,row)=>sum+row.count,0);
    const extras=handmade?press.manualSources(farm).reduce((sum,from)=>sum+rules.artisan.total(farm,from,id),0):0;
    const missing=available+extras<count;
    return `<span>${icon(id,33)} <b>${rules.CROPS[id].name} ${available+extras} / ${count}</b>
     ${locations.length?`<small>${locations.map(({from,count})=>(names[from]||(from==="holding"?"Delivery holding":from.startsWith("crate:")?rules.FIELDS[Number(from.slice(6))].shortName+" crate":"Warehouse"))+" "+count).join(" · ")}</small>`:""}
     ${extras?`<small>${extras} handcrafted in estate stock</small>`:""}
     ${missing?button("find:"+id+":"+count,"Find fruit"):""}</span>`;
   }).join("")}</div>
    <p><b>${q.difficulty}</b> · ${q.committed} bottles maximum · ${coins(q.fee)}<br>
    Best grade ${q.grades.map(grade=>grade||"pending fruit").join(" + ")}${q.minimum!=="standard"?" · Contract needs "+q.minimum:""}</p>`:""}
   ${q.minimum&&q.grades?.[0]&&production.GRADES.indexOf(q.grades[0])<production.GRADES.indexOf(q.minimum)?
    '<p class="juice-blocker">This batch cannot reach the contract grade with the current fruit and equipment.</p>':""}
   ${q.reason?`<p class="juice-blocker">${html(q.reason)}</p>`:""}
   ${recipe?button("start","Play "+recipe.name+" batch",Boolean(q.reason)):""}
   </section>`;
 }
 function destroyPlay(){
  canvas?.close();canvas=null;workspace=null;feedback=null;visual=null;phase="";
  dialog.classList.remove("artisan-playing");
 }
 function ensurePlay(){
  if(workspace)return;
  dialog.classList.add("artisan-playing");
  dialog.style.setProperty("--artisan-workshop-image",`url("${workshopBackground}")`);
  panel.innerHTML=`<section class="artisan-workshop">
   <div class="artisan-game-head"></div>
   <div class="artisan-glasses"></div><section class="juice-blend-station" hidden aria-label="Measured blending station"></section>
   <footer class="artisan-workshop-footer"><div class="artisan-game-actions"></div>
   <p class="artisan-toast" role="status" aria-live="polite"></p></footer></section>`;
  workspace=panel.querySelector(".artisan-workshop");
  visual=workspace.querySelector(".artisan-glasses");
  feedback=workspace.querySelector(".artisan-toast");
  canvas=root.SunpatchArtisanPress.mount(visual);
 }
 function syncPlay(farm){
  ensurePlay();
  const run=farm.juicery.run,state=press.status(run),need=state==="solved"&&press.blendNeeded(run),count=puzzle.finished(run);
  const grade=press.efficiency(run),total=run.marks.length;
  const station=workspace.querySelector(".juice-blend-station");
  station.hidden=!need;visual.hidden=Boolean(need);
  if(need){
   const ingredients=Object.keys(catalog.RECIPES[run.id].inputs),done=run.blend||[];
   const index=run.tanks.findIndex(tank=>tank.length&&run.marks[tank[0]]===need);
   const blendMarkup=`<h3>✓ Sorting complete!</h3><p>Make ${html(PRODUCTS[run.id].name.toLowerCase())}</p><div class="juice-blend-recipe">${ingredients.map(id=>`<span class="${done.includes(id)?"done":id===need?"next":""}">${icon(id,44)}<b>${html(rules.CROPS[id].name)}</b><small>${done.includes(id)?"✓ Added":id===need?"Add next":"Waiting"}</small></span>`).join("")}</div><div class="juice-mixing-jug" aria-hidden="true"><i style="height:${done.length/ingredients.length*80}%"></i><b>${done.length}/${ingredients.length}</b></div>${button("tank:"+index,icon(need,32)+" Pour "+html(rules.CROPS[need].name)+" into jug",index<0||pouring)}`;
   if(station.dataset.markup!==blendMarkup){station.innerHTML=blendMarkup;station.dataset.markup=blendMarkup;}
  }
  const label=grade>=88?"Excellent":grade>=72?"Good":grade>=48?"Rough":"Salvage";
  const head=`<span>${icon(run.id,38)} <b>${PRODUCTS[run.id].name}</b>${need?"<small>Blend ingredients</small>":run.queue?.length||run.index?"<small>Batch "+(run.index+1)+"/2 · Sort</small>":"<small>Sort bottles</small>"}</span>
   <span aria-label="${count} of ${total} lots finished"><b>${count}/${total}</b><small>sealed</small></span>
   <span><b>${label}</b><small>${run.turns}${run.target?"/"+run.target:""} pours</small></span>`;
  const h=workspace.querySelector(".artisan-game-head");
  if(h.dataset.markup!==head){h.innerHTML=head;h.dataset.markup=head;}
  const shape=run.tanks.length+":"+run.capacity;
  if(shape!==phase){
   phase=shape;visual.style.setProperty("--columns",Math.ceil(run.tanks.length/2));
   visual.querySelectorAll("button").forEach(node=>node.remove());
   for(let i=0;i<run.tanks.length;i++){
    const tile=document.createElement("button");tile.type="button";tile.className="artisan-vessel";tile.dataset.press="tank:"+i;tile.dataset.tank=String(i);
    visual.append(tile);
   }
  }
  [...visual.querySelectorAll("button")].forEach((tile,i)=>{
   const tank=run.tanks[i],locked=run.unlockAt?.[i]>count,seal=run.artisan&&puzzle.sealed(tank,run);
   const layers=tank.map((lot,depth)=>run.hidden[i][depth]?"hidden":puzzle.PALETTE[run.colors?.[lot]??[0,1,2,4,5,7][lot]].name);
   const name="Bottle "+(i+1)+", "+(locked?"locked until "+run.unlockAt[i]+" bottles seal":(seal?"sealed, ":"")+(layers.reverse().join(", ")||"empty"));
   if(tile.getAttribute("aria-label")!==name)tile.setAttribute("aria-label",name);
   tile.setAttribute("aria-pressed",String(selected===i));
   tile.disabled=pouring||Boolean(locked)||!need&&(state!=="sorting"||seal);
  });
  if(!need)canvas.update(run,selected,symbols,help);
  const row=workspace.querySelector(".artisan-game-actions"),stock=press.room(farm,"juice-finished");
  const totalFruit=run.committed+(run.queue||[]).reduce((sum,item)=>sum+item.committed,0);
  const recovery=Math.max(1,Math.floor(totalFruit*.58)),result=Math.max(1,Math.floor(run.committed*(grade>=88?1:grade>=72?.92:.77)));
  const controls=`${need?"":button("undo","↶ "+run.undo,!run.undo||!run.history.length||pouring)}
   ${!need&&run.artisan?button("hint","✧ Hint",!run.hint||state!=="sorting"||pouring):""}
   ${need?"":button("symbols",symbols?"Hide symbols":"Show symbols",pouring)}
   <details><summary>Batch options</summary><div class="artisan-batch-actions">${button("staff","Staff & shifts",pouring)} ${button("tab:plans","Building upgrades",pouring)} ${run.recover?button("recover:buffer","Add buffer · 120 gold",pouring)+button("recover:restart","Restart batch · 75 gold",pouring):""}
   ${button("salvage","Salvage "+recovery+" · lose "+(totalFruit-recovery),stock<recovery||pouring)}
   ${stock<result?button("stock","Clear rack space",pouring):""}</div></details>`;
  if(row.dataset.markup!==controls){
   const expanded=row.querySelector("details")?.open;
   row.innerHTML=controls;row.dataset.markup=controls;
   if(expanded)row.querySelector("details").open=true;
  }
  workspace.dataset.frozen=String(pouring);
  if(need)feedback.textContent="Tap the highlighted ingredient to add it.";
  else if(!feedback.textContent)feedback.textContent=
   state==="failed"?"Deadlock · Undo, recover or salvage":state==="solved"?"Bottling your batch…":count?"":"Pick a bottle, then pour.";
 }
 function completeBatch(farm){
  const result=press.settleSolved(farm);
  if(!result)return;
  if(!result.ok){
   if(feedback)feedback.textContent=result.message;
   return;
  }
  selected=-1;help=[];
  if(!result.next)receipt=result;
  else phase="";
  report(result);
  render(true);
  if(!result.next)bottleAnimation(result.id);
 }
 function render(force=false){
  if(!dialog.open||pouring&&!force)return;
  const farm=getFarm(),j=farm.juicery,now=performance.now();
  // Never write to the board during an input or pour. Clock and progress updates are polled separately.
  if(!force&&(now<nextRefresh||managementPointers.size||now<managementQuietUntil||panel.contains(document.activeElement)&&/INPUT|SELECT/.test(document.activeElement.tagName)))return;
  nextRefresh=now+600;
  if(j.run&&tab==="press"){
   syncPlay(farm);
   if(!pouring&&press.status(j.run)==="solved"&&!press.blendNeeded(j.run))completeBatch(farm);
   return;
  }
  if(workspace){destroyPlay();markup="";}
  const options=press.unlocked(farm);
  if(!options.includes(chosen))chosen=options.includes(j.assignment)?j.assignment:options[0]||"";
  if(second===chosen||!options.includes(second))second=options.find(id=>id!==chosen)||"";
  const next=tab==="plans"||!j.tier?plans(farm):tab==="stock"?stockView(farm):tab==="production"?productionView(farm):floor(farm);
  const y=scroller.scrollTop;
  if(next!==markup){
   const template=document.createElement("template");
   template.innerHTML=next;
   if(panel.dataset.tab===tab&&!receipt)root.SunpatchPolish.syncControls(panel,template.content);
   else panel.replaceChildren(template.content);
   panel.dataset.tab=tab;markup=next;
   if(scroller.scrollTop!==y)scroller.scrollTop=y;
  }
  dialog.querySelector('.juice-header [data-press="staff"]').disabled=!j.tier;
  dialog.querySelectorAll(".juice-header [data-press^='tab:']").forEach(node=>{
   const active=node.dataset.press==="tab:"+tab;
   if(node.getAttribute("aria-pressed")!==String(active))node.setAttribute("aria-pressed",String(active));
   node.disabled=!j.tier&&node.dataset.press!=="tab:plans";
  });
 }
 function bottleAnimation(id){
  if(reduced.matches||!Element.prototype.animate)return;
  const belt=document.createElement("div");belt.className="juice-bottle-run";belt.setAttribute("aria-hidden","true");
  belt.innerHTML=Array.from({length:6},()=>icon(id,31)).join("");panel.prepend(belt);
  belt.animate([{transform:"translateX(-40%)",opacity:0},{opacity:1,offset:.2},{transform:"translateX(50%)",opacity:0}],{duration:940}).finished.catch(()=>{}).finally(()=>belt.remove());
 }
 function open(view="press",product=""){
  if(!preload&&view==="press"&&getFarm().juicery.tier)preload=[workshopBackground].map(src=>Object.assign(new Image(),{src}));
  resetInput();
  tab=getFarm().juicery.tier?view:"plans";chosen=product||chosen;selected=-1;help=[];receipt=null;response.textContent="";markup="";
  if(!dialog.open)dialog.showModal();
  scroller.scrollTop=0;render(true);
 }
 dialog.addEventListener("close",()=>{managementPointers.clear();managementQuietUntil=0;pouring=false;destroyPlay();panel.replaceChildren();});
 root.SunpatchArtisanUI.listen(panel,getFarm,result=>{report(result);if(result.ok)render(true);});
 dialog.addEventListener("click",event=>{
  const key=event.target.closest("[data-press]")?.dataset.press;if(!key)return;
  const farm=getFarm(),j=farm.juicery;
  let result;
  if(pouring&&key!=="close")return;
  if(key==="close"){dialog.close();return;}
  if(key==="stock"){tab="stock";render(true);return;}
  if(key==="receipt"){receipt=null;render(true);return;}
  if(key.startsWith("tab:")){tab=key.slice(4);scroller.scrollTop=0;render(true);return;}
  if(key==="staff"||key==="service"||key==="commerce"){dialog.close();({staff:onStaff,service:onService,commerce:onCommerce})[key](tab);return;}
  if(key.startsWith("find:")){
   const [,id,need]=key.split(":");
   onFind(id,Number(need),chosen);return;
  }
  if(key==="upgrade"){result=press.upgrade(farm);if(result.ok)tab="press";}
  if(key.startsWith("recipe:")){chosen=key.slice(7);render(true);return;}
  if(key.startsWith("mode:")){mode=key.slice(5);render(true);return;}
  if(key==="handmade"){handmade=!handmade;render(true);return;}
  if(key==="start"){result=press.startArtisan(farm,chosen,mode,second,handmade);selected=-1;help=[];}
  if(key==="claim")result=press.claimRecovery(farm);
  if(key==="symbols"){symbols=!symbols;syncPlay(farm);return;}
  if(key==="hint"){result=press.recoveryHint(farm);if(result.ok)help=result.move;}
  if(key.startsWith("recover:")){result=press.recover(farm,key.slice(8));selected=-1;help=[];}
  if(key.startsWith("produce:"))result=press.configure(farm,key.slice(8),j.source,j.auto,j.destination,{strategy:"specific"});
  if(key.startsWith("strategy:"))result=press.configure(farm,j.assignment,j.source,j.auto,j.destination,{strategy:key.slice(9)});
  if(key.startsWith("recipe-")){
   const [action,id]=key.split(":"),field=action==="recipe-enable"?"enabled":"excluded";
   const list=j[field]||[];
   result=press.configure(farm,j.assignment,j.source,j.auto,j.destination,{[field]:list.includes(id)?list.filter(item=>item!==id):[...list,id]});
  }
  if(key.startsWith("bulk-"))result=bulk(farm,key);
  if(key==="undo"){result=press.rewind(farm);selected=-1;}
  if(key==="salvage"){result=press.finish(farm,true);selected=-1;help=[];if(result.ok)receipt=result;}
  if(key==="auto")result=press.configure(farm,j.assignment,j.source,!j.auto);
  if(key==="transfer"||key==="max"){
   const n=production.transferQuote(farm,stockId,source,target,key==="max"?Infinity:amount).count;
   result=production.transferLivestock(farm,stockId,source,target,n,true);
  }
  if(key.startsWith("intake:")){
   const [,from,id,count]=key.split(":");result=production.transferLivestock(farm,id,from,"juice-intake",Number(count),true);
  }
  if(key.startsWith("tank:")&&j.run){
   const to=Number(key.slice(5)),top=j.run.tanks[to].at(-1);
   if(press.status(j.run)==="solved"&&press.blendNeeded(j.run)){
    result=press.blendLot(farm,to);
    if(result.ok){report(result);pouring=true;const active=workspace;const jug=workspace.querySelector(".juice-mixing-jug");
     const animation=!reduced.matches&&jug.animate?jug.animate([{transform:"scale(1)"},{transform:"scale(1.08)",filter:"brightness(1.2)"},{transform:"scale(1)"}],{duration:420}):null;
     Promise.resolve(animation?.finished).catch(()=>{}).then(()=>{if(active!==workspace)return;pouring=false;if(feedback)feedback.textContent="";render(true);});return;}
   }
   else if(selected===-1||selected===to){
    selected=selected===to||top===undefined?-1:to;
    syncPlay(farm);if(selected>=0)void canvas.select();return;
   }else {
    const from=selected,before={tanks:j.run.tanks.map(tank=>tank.slice())};
    result=press.move(farm,from,to);
    if(!result.ok){void canvas.invalid(to);report(result);return;}
    selected=-1;help=[];pouring=true;syncPlay(farm);report(result);
    const active=canvas;
    void active.pour(before,result).then(()=>{
     if(active!==canvas){if(!dialog.open){const completed=press.settleSolved(farm);if(completed?.ok)onChange();}return;}
     pouring=false;
     if(feedback)feedback.textContent="";
     render(true);
    });
    return;
   }
  }
  if(result)report(result);
  render(true);
  if(result?.ok&&key==="salvage"&&!result.next)bottleAnimation(result.id);
 });
 function bulk(farm,action){
  const j=farm.juicery,order=farm.production.commercial.order;
  let moved=0;
  function transfer(id,from,to,amount,minimum="standard"){
   const qty=production.transferQuote(farm,id,from,to,amount,minimum).count;
   if(qty&&production.transferLivestock(farm,id,from,to,qty,true,minimum).ok)moved+=qty;
  }
  const wanted={};
  for(const id of press.automaticChoices(farm))for(const [crop,count] of Object.entries(press.plan(farm,id)?.inputs||{}))
   wanted[crop]=Math.max(wanted[crop]||0,count);
  if(action==="bulk-refill")for(const [id,count] of Object.entries(wanted)){
   let remaining=Math.max(0,count-(j.intake[id]||0));
   for(const from of ["logistics-warehouse","market"]){
    if(!remaining)break;
    const available=from==="market"?production.availableMarket(farm,id):production.grades(farm,from,id);
    const amount=Math.min(remaining,production.transferQuote(farm,id,from,"juice-intake").max);
    const lot=production.allocate(available,amount);
    if(!production.sum(lot))continue;
    const result=production.transferLots(farm,id,from,"juice-intake",lot);
    if(result.count){remaining-=result.count;moved+=result.count;}
   }
  }
  if(action==="bulk-excess")for(const [id,count] of Object.entries(j.intake))transfer(id,"juice-intake","market",Math.max(0,count-(wanted[id]||0)));
  if(action==="bulk-send")for(const id of Object.keys(j.finished))transfer(id,"juice-finished","market",Infinity);
  if(action==="bulk-contract"&&order?.accepted&&order.due>rules.dayNumber(farm.dayClock))for(const id of Object.keys(order.items)){
   if(!PRODUCTS[id])continue;
   const line=production.contractLine(farm,order,id);
   for(const from of ["juice-finished","logistics-warehouse","reserve"]){
    const remaining=production.contractLine(farm,order,id).missing;
    transfer(id,from,"market",remaining,line.minimum);
   }
  }
  return {ok:moved>0,message:moved?"Moved "+moved+" units.":"No eligible stock can move on this route."};
 }
 dialog.addEventListener("change",event=>{
  const node=event.target,farm=getFarm(),j=farm.juicery;
  let result;
  if(node.dataset.input==="recipe")chosen=node.value;
  else if(node.dataset.input==="second")second=node.value;
  else if(node.dataset.input==="source"){source=node.value;stockId="";}
  else if(node.dataset.input==="target")target=node.value;
  else if(node.dataset.input==="item")stockId=node.value;
  else if(node.dataset.input==="amount")amount=Number(node.value);
  else if(node.dataset.input==="strategy")result=press.configure(farm,j.assignment,j.source,j.auto,j.destination,{strategy:node.value});
  else if(node.dataset.input==="assignment")result=press.configure(farm,node.value,j.source,j.auto);
  else if(node.dataset.input==="policy")result=press.configure(farm,j.assignment,node.value,j.auto);
  else if(node.dataset.input==="destination")result=press.configure(farm,j.assignment,j.source,j.auto,node.value);
  else if(node.dataset.input==="manualSupply")result=press.configure(farm,j.assignment,j.source,j.auto,j.destination,{manualSupply:node.value});
  else if(node.dataset.input==="target-count")result=press.configure(farm,j.assignment,j.source,j.auto,j.destination,{targets:{...j.targets,[node.dataset.product]:Math.round(Number(node.value))}});
  if(result)report(result);
  render(true);
 });
 return {open,render,isOpen:()=>dialog.open,holdsLine:()=>false,close:()=>dialog.close()};
}
root.SunpatchJuiceryUI={mount};
})(window);
