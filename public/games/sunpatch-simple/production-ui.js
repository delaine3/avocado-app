/* Small hands-on stations. The same rules serve manual and staffed production. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,production=rules.production;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const art=window.SunpatchEstateArt,coin=n=>window.SunpatchPolish.gold(n).outerHTML;
const icon=(id,size=46)=>art.icon(id,size)?.outerHTML||"";
const livestock=["coop","dairy"],workshops={chocolateFactory:"chocolate",mill:"flour",sugarworks:"sugar",creamery:"cream"};
const names={chocolateFactory:"Confectionery Works",coop:"Chicken coop",dairy:"Dairy",mill:"Grain Mill",sugarworks:"Sugarworks",creamery:"Creamery"};
const seconds=window.SunpatchPolish.seconds;
function action(id,label,disabled=false){
 return `<button type="button" data-production="${id}" ${disabled?"disabled":""}>${label}</button>`;
}
function guarded(farm,id,label,reasons=[],cost=0){
 const quote=rules.affordability(farm,cost,reasons);
 return action(id,label,!quote.ok)+(quote.ok?"":window.SunpatchPolish.blockerContent(farm,cost,reasons).outerHTML);
}
function gradeLine(farm,location,id){
 const lots=production.grades(farm,location,id);
 return Object.entries(lots).map(([grade,count])=>`${count} ${grade}`).join(" · ");
}
function mountInventory(host,getFarm,onChange){
 const labels={pantry:"Bakery pantry",market:"Market",reserve:"Reserve storage"};
 host.innerHTML=`<h3 data-inventory-title>Inventory</h3><dl class="inventory-balances"></dl>
  <details data-protected-stock hidden><summary>Handcrafted stock</summary><div></div><small role="status"></small></details>
  <section class="inventory-routing"><h3>Automatic distribution</h3>
   <div class="inventory-split"><span>50% · Bakery pantry</span><span>50% · Market</span></div>
   <small>Overflow goes where there is room. Odd units alternate when both destinations can accept them.</small>
   <p data-routing></p><small data-routing-staff></small></section>
  <form class="inventory-transfer"><h3>Transfer stock</h3>
   <div class="transfer-fields"><label>From <select name="origin"></select></label>
    <label>To <select name="destination"></select></label>
    <label>Quantity <input name="amount" type="number" min="1" max="1000000" step="1" value="1" inputmode="numeric" required></label></div>
   <div class="dialog-actions"><button type="button" data-max>Max</button><button type="submit">Transfer</button></div>
   <p data-preview aria-live="polite"></p><p data-result role="status"></p>
   <details><summary>What is reserve storage?</summary>
    <p>Reserve holds stock you set aside. Collect milk or eggs to Reserve at the work station, or move stock here yourself. Livestock staff and factory batches normally send output to the pantry and market.</p>
   </details></form>`;
 const protectedStock=host.querySelector("[data-protected-stock]");
 const protectedRows=protectedStock.querySelector("div");
 let protectedKey="";
 window.SunpatchArtisanUI.listen(protectedRows,getFarm,result=>{
  protectedStock.querySelector("[role=status]").textContent=result.message;
  if(result.ok)onChange(result);
 });
 const form=host.querySelector("form"),origin=form.elements.origin,destination=form.elements.destination,amount=form.elements.amount;
 const submit=form.querySelector("[type=submit]"),max=form.querySelector("[data-max]"),preview=form.querySelector("[data-preview]");
 let product="",pen="",locations={},available=0,shown=0,isMax=false;
 const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
 function update(){
  if(host.hidden||!product)return;
  const quote=production.transferQuote(getFarm(),product,origin.value,destination.value,amount.valueAsNumber);
  if(isMax&&quote.max)amount.value=quote.max;
  available=quote.max;
  shown=isMax?available:quote.count;
  max.disabled=!available;
  submit.disabled=!shown;
  text(preview,quote.reason||(!shown?"Enter a positive whole quantity.":`Will move ${shown} of ${available} available to transfer.`));
 }
 function destinations(){
  const keep=destination.value;
  destination.replaceChildren(...Object.entries(labels).filter(([key])=>key!==origin.value).map(([key,label])=>new Option(label,key)));
  if([...destination.options].some(option=>option.value===keep))destination.value=keep;
 }
 origin.addEventListener("change",()=>{destinations();update();});
 destination.addEventListener("change",update);
 amount.addEventListener("input",()=>{isMax=false;update();});
 max.addEventListener("click",()=>{isMax=true;update();});
 form.addEventListener("submit",event=>{
  event.preventDefault();
  if(!shown)return;
  const result=production.transferLivestock(getFarm(),product,origin.value,destination.value,shown,true);
  window.SunpatchPolish.actionFeedback(result);
  text(form.querySelector("[data-result]"),result.message);
  if(result.ok){isMax=false;onChange(result);}
  update();
 });
 return function render(id,local="",forecast=0,job){
  host.hidden=!id;
  if(!id)return;
  if(product!==id||pen!==local){
   product=id;pen=local;isMax=false;amount.value=1;
   text(host.querySelector("[data-inventory-title]"),"Inventory · "+production.product(id).name);
   text(host.querySelector("[data-routing-staff]"),pen?"Staff resume feeding and collecting when you leave this screen.":"");

   text(form.querySelector("[data-result]"),"");
   locations=pen?{["pen:"+pen]:"Local storage",...labels}:labels;
   origin.replaceChildren(...Object.entries(locations).map(([key,label])=>new Option(label,key)));
   destinations();destination.value=pen?"pantry":"market";
  }
  const farm=getFarm(),protectedLocations=Object.keys(locations);
  const key=JSON.stringify(protectedLocations.map(place=>rules.artisan.lots(farm,place,id)))+window.SunpatchMarket.openForTrade(farm);
  protectedStock.hidden=!protectedLocations.some(place=>rules.artisan.total(farm,place,id));
  if(!protectedStock.hidden&&key!==protectedKey){
   protectedRows.innerHTML=window.SunpatchArtisanUI.stock(farm,protectedLocations,id);
   protectedKey=key;
  }
  const balances=Object.entries(locations).map(([location,label])=>{
   const item=production.inventory(farm,id,location);
   const {total,handcrafted}=production.stockBalance(farm,location,id);
   return `<div><dt>${label}</dt><dd>${total} / ${item.capacity}${handcrafted?` · ${handcrafted} handcrafted`:""}</dd></div>`;
  }).join("");
  const list=host.querySelector("dl");
  if(list.dataset.rows!==balances){list.dataset.rows=balances;list.innerHTML=balances;}
  const plan=production.distributionQuote(farm,id,forecast,job?.destination||"split",!job);
  const left=forecast-plan.storage-plan.market;
  text(host.querySelector("[data-routing]"),!pen&&left?"The batch waits until both destinations together can hold all "+forecast+" units.":forecast?`${job?.destination==="pantry"?"Pantry-first batch":"With current space"} · ${plan.storage} pantry · ${plan.market} market${left?" · "+left+" without space":""}`:"");
  update();
 };
}
function mount({getFarm,onChange,onProgress,onGrainActive,onNavigate,onRequirement,onFinance,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog production-room";
 dialog.setAttribute("aria-labelledby","productionTitle");
 dialog.innerHTML=`<header class="upgrade-chrome" data-dialog-chrome><div class="sunpatch-dialog-bar">
  <button type="button" data-production="close" aria-label="Close work station" autofocus>×</button>
  <h2 id="productionTitle"></h2><button type="button" data-production="options" aria-label="Factory options" aria-expanded="false">Factory options</button></div><nav class="station-actions" aria-label="Workstation views">
  <button type="button" data-production="work-view" aria-pressed="true">Work station</button>
  <button type="button" data-production="batch-view" aria-pressed="false" hidden>Batch production</button>
  <button type="button" data-production="stock-view" aria-pressed="false">Stock &amp; transfers</button>
  <button type="button" data-production="team-training">Train factory team</button>
  <button type="button" data-production="staff">Staffing</button>
  <button type="button" data-production="service">Service</button>
  <button type="button" data-production="manage">Manage</button></nav></header>
  <div class="inventory-scroll">
  <button type="button" data-production="takeover">Take over</button>
  <section class="confectionery-table" hidden></section><section class="sugarworks-table" hidden></section><section class="milk-market-summary" data-grain-queue hidden></section><section class="grain-diamond-table" hidden></section><section class="production-worktop"></section><label data-confection-routing hidden><input type="checkbox" data-split-output> Split output 50/50 between Bakery pantry and Market</label><div data-confection-stock hidden><label>Product <select data-confection-product></select></label></div><section class="stock-inventory"></section><p aria-live="polite" class="bakery-notice"></p></div>`;
 const milkHost=document.createElement("section"),creameryHost=document.createElement("section");dialog.append(milkHost,creameryHost);document.body.append(dialog);
 const work=dialog.querySelector(".production-worktop"),notice=dialog.querySelector("[aria-live]");
 const inventory=mountInventory(dialog.querySelector(".stock-inventory"),getFarm,result=>{onChange(result);render();});
 let mode="",previous="",destination="split",product="",manual=false,view="work",handmade=false;
 const milkRun=window.SunpatchMilkRunUI.mount({host:milkHost,dialog,getQuote:score=>bakery.milkRunQuote(getFarm(),destination,score),onFinish(score){const result=bakery.finishMilkRun(getFarm(),destination,score);if(result.ok){notice.textContent=result.message;onChange(result);}return result;},onExit(){render();}});
 const creamery=window.SunpatchCreameryDropUI.mount({host:creameryHost,dialog,getFarm,onChange,onProgress,destination:()=>destination,onExit(result){if(result?.message)notice.textContent=result.message;previous="";render();}});
 let grainPick=null,grainNotice="",grainPrevious="",grainArt=null,grainPuzzle=null,grainView=null,grainStat=null;
 const grainThumbs=new Map();
 const grainHost=dialog.querySelector(".grain-diamond-table"),grainQueue=dialog.querySelector("[data-grain-queue]");
 const stockChoice=dialog.querySelector("[data-confection-product]");
 for(const id of bakery.FACILITIES.chocolateFactory.products){const option=document.createElement("option");option.value=id;option.textContent=bakery.INGREDIENTS[id].name;stockChoice.append(option);}
 const merge=window.SunpatchConfectioneryUI.mount({host:dialog.querySelector(".confectionery-table"),getFarm,onChange});
 const sugar=window.SunpatchSugarworksUI.mount({host:dialog.querySelector(".sugarworks-table"),
  getFarm,onChange,onProgress,isVisible:()=>dialog.open&&mode==="sugarworks"&&view==="work",
  onImmersive:active=>dialog.classList.toggle("sugarworks-immersive",active),
  onResolve(action){
   if(action==="stock"){
    view="stock";manual=false;render();return;
   }
   sugar.hide();dialog.close();
   if(action==="leave")return;
   if(action==="finance")onFinance();
   else onNavigate("sugarworks",action,product,"work");
  },
  onRequirement:req=>onRequirement(req,{view:"station",id:"sugarworks",product:"sugar"},"Sugarworks")
 });
 dialog.addEventListener("cancel",event=>{if(creamery.isOpen()){event.preventDefault();creamery.pause();return;}if(sugar.exitImmersive())event.preventDefault();});
 const options=dialog.querySelector("[data-production=options]");
 function closeOptions(){
  dialog.classList.remove("confectionery-options-open");options.setAttribute("aria-expanded","false");
 }
 dialog.addEventListener("close",()=>{closeOptions();merge.hide();sugar.hide();hideGrain();milkRun.hide();creamery.hide();});
 function dairyMarketInfo(farm){
 const lots=rules.artisan.lots(farm,"market","milk"),count=lots.reduce((n,l)=>n+l.count,0),value=lots.reduce((n,l)=>n+rules.artisan.price(l),0);
 return '<div class="milk-market-summary"><strong>Milk sales</strong><small>Handcrafted milk at Market: '+count+' · '+value.toLocaleString()+' gold direct sale value.</small><small>Collecting milk adds stock, not gold. Sell via Market → Stock → Handcrafted stock when open.</small></div>';
 }
 function renderAnimals(farm){
  const {pen,spec,tier,due,feedCount}=bakery.livestockInfo(farm,mode);
  const handmade=rules.artisan.total(farm,"pen:"+mode),stored=pen.stored+handmade;
  const id=spec.product,dairy=mode==="dairy",batch=bakery.livestockCycle(farm,mode).pickup;
  const remaining=Math.max(0,due-farm.bakery.clock);
  const milking=dairy&&Boolean(due),milk=dairy?bakery.milkingInfo(farm,destination):null;
  const nests=Math.min(4,Math.max(2,Math.ceil(stored/Math.max(1,batch))));
  const ready=`<div class="production-stats">${icon(id,38)} <strong>${stored}/${tier.capacity}${handmade?" · "+handmade+" handcrafted":""}</strong>
   <small>${gradeLine(farm,"pen:"+mode,id)}</small></div>`;
  const body=dairy?`<div class="production-bench dairy-bench" data-working="${milking}">
   <div class="milk-equipment">${icon("milk",55)}</div><strong>Milk Run · ${pen.animals} ${pen.animals===1?"cow":"cows"}</strong>
   ${stored?guarded(farm,"collect","Collect "+milk.pickup+" bottles",milk.space?[]:["Selected destination is full"]):
    milking?`<small aria-live="polite">Milk batch in progress · ${seconds(remaining)} remaining</small>`:
    guarded(farm,"pump","Play Milk Run",milk.prepared?milk.blockers:["Feed the cows first"])}
   ${milk.prepared?`<small>${icon(milk.crop,22)} Fed ${milk.prepared.animals} cows · ${milk.feedCount} ${rules.CROPS[milk.crop].name} already paid · Expected ${production.finishedGrade(farm,"milk",milk.prepared.grade)} milk${milk.prepared.animals<pen.animals?" · New cows join next batch":""}</small>`:""}
   ${rules.operations.condition(farm,"dairy").broken?`<small>Repair the milking equipment to play Milk Run.</small>`+action("repair","Service equipment"):""}</div>`:
   `<div class="production-nests">${Array.from({length:nests},(_,index)=>{
    const count=Math.max(0,Math.min(batch,stored-index*batch));
    return action("nest",`<span class="production-nest">${count?icon("eggs",43):""}</span><span>${count?count+" eggs":"Empty"}</span>`,!count);
   }).join("")}</div>`;
  return ready+body+(dairy?dairyMarketInfo(farm):"")+`<div class="production-stats"><label>Collect to
    <select data-production-destination><option value="pantry"${destination==="pantry"?" selected":""}>Bakery / creamery</option>
    <option value="market"${destination==="market"?" selected":""}>Market</option>
    <option value="split"${destination==="split"?" selected":""}>Split</option>
    <option value="reserve"${destination==="reserve"?" selected":""}>Reserve</option></select></label>
    <span class="production-receptacle">${icon(id,30)}</span></div>
    ${dairy?`<section class="milk-market-summary"><strong>Feed cows</strong>${milk.prepared?`<small>Fed and ready. Play Milk Run to collect milk. No additional feed is charged.</small>`:`<small>Choose feed for the next batch. Feeding does not start milking.</small><div class="dialog-actions">${spec.feed.map(crop=>guarded(farm,"feed:"+crop,`${icon(crop,23)} ${rules.CROPS[crop].name} ×${feedCount}`,bakery.feedingBlockers(farm,mode,crop))+`<small>${bakery.feedStock(farm,crop)} available · Expected ${bakery.feedPlan(farm,mode,crop).grade} milk</small>`).join("")}</div>`}<small>Hired dairy staff can use the prepared feed when you leave.</small></section>`:`<details><summary>Feed &amp; production</summary><p>${due?"Feed cycle · "+seconds(remaining)+" · Expected "+production.finishedGrade(farm,id,farm.production.feed[mode])+" "+id:"Ready for feed"}</p>
    <div class="dialog-actions">${spec.feed.map(crop=>{
     const quote=bakery.feedPlan(farm,mode,crop);
     return guarded(farm,"feed:"+crop,`${icon(crop,23)} ${rules.CROPS[crop].name} ×${feedCount}`,bakery.feedingBlockers(farm,mode,crop))+
      `<small>Expected ${quote.grade} ${id}${quote.hasFeed?"":" with standard feed"}</small>`;
    }).join("")}</div></details>`}`;
 }
 function renderCreamery(farm){
  const catalog=window.SunpatchCreameryCatalog,site=farm.bakery.factories.creamery,round=farm.bakery.creameryRound,job=site.jobs[0];
  const available=catalog.ids.filter(id=>catalog.unlocked(farm,id)).length,broken=rules.operations.condition(farm,"creamery").broken;
  const blockers=[broken?"Equipment broken":"",farm.business.suspended.creamery?"Workshop paused":""].filter(Boolean);
  return '<section class="milk-market-summary"><h3>Creamery Drop</h3><p>Drop and merge dairy products to discover recipes, then produce a paid batch from farm ingredients.</p><strong>'+available+' / '+catalog.ids.length+' recipes available</strong>'+
   guarded(farm,"creamery-play",round?"Resume Creamery Drop":"Play Creamery Drop",blockers)+
   '<small>Traditional butter and cream, cheese, cultured dairy, savoury dairy and frozen desserts. No bottled drinks.</small></section>'+
   '<section class="milk-market-summary"><h3>Production queue</h3>'+ (job?'<strong>'+bakery.INGREDIENTS[job.product].name+' ×'+job.count+'</strong><small>'+(job.ready?"Ready to collect":"Processing · "+seconds(Math.max(0,job.dueAt-farm.bakery.clock))+" remaining")+'</small>'+guarded(farm,"collect","Collect batch",bakery.factoryCollectionBlockers(farm,"creamery")):'<small>No batches waiting. Manual Creamery Drop batches are delivered directly when possible.</small>')+
   '<small>'+bakery.staffName(farm,"creamOperator")+' · '+bakery.operatorWork(farm,"creamOperator","").reason+'</small>'+(broken?action("repair","Service equipment"):"")+'</section>';
 }
 function renderFactory(farm){
  if(mode==="creamery")return renderCreamery(farm);
  if(mode==="mill")return "";
  if(mode==="sugarworks")return "";
  const id=product,quote=bakery.factoryQuote(farm,id),site=farm.bakery.factories[mode],job=site.jobs[0],staged=farm.production.staged[mode];
  const broken=rules.operations.condition(farm,mode).broken;
  const stopped=farm.business.suspended[mode]||broken;
  const parts={mill:["Grain store","Hopper","Millstones","Sifter","Finished grain sacks"],
   creamery:["Milk store","Chilled tank","Separator","Cream vessel","Cold storage"],
   chocolateFactory:["Ingredient store","Batch preparation","Confectionery equipment","Finishing vessel","Finished goods"]}[mode];
  const phase=job?.ready?"Ready":job?stopped?"Paused":mode==="creamery"?(job.product==="butter"?"Churning":"Separating"):mode==="chocolateFactory"?(id==="chocolate"?"Roasting & tempering":"Making "+bakery.INGREDIENTS[id].name):"Grinding":"Idle";
  const reasons=[broken?"Equipment broken":farm.business.suspended[mode]?"Workshop paused":"",
   site.jobs.length>=bakery.factoryInfo(farm,mode).tier.queue?"Queue full":"",
   bakery.processingBlock(farm,id,destination,false,handmade)?.reason].filter(Boolean);
  const input=Object.keys(quote.crops)[0]||Object.keys(quote.ingredients)[0]||Object.keys(quote.reserve||{})[0];
  const ingredients=[...Object.entries(quote.crops).map(([id,n])=>["market",id,n]),...Object.entries(quote.ingredients).map(([id,n])=>["pantry",id,n]),...Object.entries(quote.reserve||{}).map(([id,n])=>["reserve",id,n])];

  const collection=bakery.factoryCollectionBlockers(farm,mode);
  const station=(name,body,cls)=>`<section class="workshop-station ${cls}"><strong>${name}</strong>${body}</section>`;
  return `<div class="workshop-floor" data-tier="${site.tier}" data-running="${Boolean(job&&!job.ready&&!stopped)}">
   ${station(parts[0],ingredients.map(([from,key,n])=>action("input:"+from+":"+key+":"+n,icon(key,49)+
    `<span>${rules.production.stock(farm,from)[key]||0}/${n}${handmade?" · "+rules.artisan.total(farm,from,key)+" handcrafted":""}</span>`)).join(""),"production-input")}
   ${station(parts[1],`<div class="workshop-hopper">${staged?icon(input,37):""}</div>`+
    guarded(farm,"stage",staged?"Loaded":"Load",staged?["Hopper already loaded"]:reasons,staged?0:quote.price),"workshop-feed")}
   ${station(parts[2],`<div class="workshop-wheel" aria-hidden="true">⚙</div><span>${phase}</span>`+
    guarded(farm,"run",mode==="creamery"?(id==="butter"?"Start churn":"Start separator"):"Start",staged?reasons:["Load the hopper first",...reasons],quote.price),"production-machine-wrap")}
   ${station(parts[3],`<div class="workshop-vessel">${icon(job?.product||id,40)}</div>`,"workshop-transfer")}
   ${station(parts[4],icon(job?.product||id,62)+guarded(farm,"collect","Collect",collection),"production-receptacle")}
   </div>
   <div class="dialog-actions">${action("handmade",handmade?"Handcrafted ingredients allowed":"Allow handcrafted ingredients")}</div>
   ${mode==="mill"||mode==="creamery"?`<div class="dialog-actions">${bakery.FACILITIES[mode].products.filter(key=>rules.confectionery.unlocked(farm,key)).map(key=>action("product:"+key,bakery.INGREDIENTS[key].name,key===id||Boolean(staged))).join("")}</div>`:""}
   ${mode==="chocolateFactory"?`<div class="dialog-actions">${bakery.FACILITIES[mode].products.map(key=>action("product:"+key,bakery.INGREDIENTS[key].name,key===id||Boolean(staged))).join("")}</div>`:""}
   <p>${coin(quote.price)} · ${seconds(quote.durationMs)} · ×${quote.count} · Queue ${site.jobs.length}/${bakery.factoryInfo(farm,mode).tier.queue}
</p>
   ${mode==="creamery"?`<p>${bakery.staffName(farm,"creamOperator")} · ${bakery.operatorWork(farm,"creamOperator",manual?mode:"").reason}</p>`:""}
   ${broken?action("repair","Service equipment"):""}
   ${job?`<progress max="${job.dueAt-job.startedAt}" aria-label="Batch progress"></progress>`:""}`;
 }

 function hideGrain(){
  if(grainView){grainView.dispose();grainHost.replaceChildren();onGrainActive(false);}
  grainView=null;grainPuzzle=null;grainPrevious="";grainPick=null;
 }
 function renderGrainQueue(farm,visible){
  const jobs=farm.bakery.factories.mill.jobs,job=jobs[0];
  grainQueue.hidden=!visible||!job;
  if(grainQueue.hidden)return;
  const content='<h3>Employee batches</h3>'+
   (job?'<strong>'+bakery.INGREDIENTS[job.product].name+' ×'+job.count+'</strong><small>'+(job.ready?"Ready to collect":"Batch already in progress")+' · '+jobs.length+' batch'+(jobs.length===1?"":"es")+' in queue</small>'+
    guarded(farm,"grain-collect-existing","Collect finished batch",bakery.factoryCollectionBlockers(farm,"mill")):
    '<small>No queued batches awaiting collection.</small>');
  if(grainQueue.dataset.content!==content){grainQueue.dataset.content=content;grainQueue.innerHTML=content;}
 }
 function renderGrain(farm){
  const puzzle=farm.bakery.grainPuzzle;
  if(puzzle){
   if(grainPuzzle===puzzle&&grainView)return;
   hideGrain();grainPuzzle=puzzle;
   grainHost.innerHTML=`<h3>${puzzle.size>=24?"Artwork "+(puzzle.art+1):"Classic artwork"}</h3>
    <div class="grain-progress"><strong></strong><progress aria-label="Artwork progress"></progress><span></span></div>
    <div class="grain-color-checklist" aria-label="Remaining colors"></div>
    <div class="grain-play-layout">
     <div class="grain-board" tabindex="0" role="group" aria-label="Jewel sorting board" aria-describedby="grainHelp"></div>
     <div class="grain-shelf" role="group" aria-label="Collection conveyor" aria-describedby="grainHelp">
      <div class="grain-rail" aria-hidden="true"></div>
      <div class="grain-shelf-head"><small>Collection conveyor</small><strong aria-live="polite"></strong></div>
      <div class="grain-cargo"></div>
     </div>
    </div>
    <div class="grain-tools">${action("grain-park","Load conveyor",true)}
     ${action("grain-clear","Clear selection",true)}</div>
    <small id="grainHelp">Select a misplaced jewel, then a matching empty socket or Load conveyor. Conveyor jewels return automatically when matching sockets open. Use arrow keys and Enter on the board.</small>
    <p class="grain-notice" role="status"></p>`;
   grainView=window.SunpatchGrainBoard.mount({host:grainHost,
    board:grainHost.querySelector(".grain-board"),shelf:grainHost.querySelector(".grain-shelf"),
    activate:(source,index)=>handleGrain("grain-"+source+":"+index),onIdle:showGrainCompletion});
   grainStat=null;
   updateGrain(farm);
   grainView.show();
   // Older saves may already have a return waiting on the belt.
   if(puzzle.shelf.length){
    const target=bakery.grainTarget(puzzle);
    const cell=puzzle.board.findIndex((gem,i)=>gem===-1&&puzzle.shelf.includes(target[i]));
    if(cell>=0){
     const result=bakery.moveGrainJewels(farm,"shelf",puzzle.shelf.indexOf(target[cell]),"board",cell);
     if(result.ok){
      updateGrain(farm,result.grainMove);
      if(result.rewards.length)onChange(result);else onProgress();
     }
    }
   }
   onGrainActive(true);
   showGrainCompletion();
   return;
  }
  if(grainView)hideGrain();
  const selected=product;
  const quote=bakery.factoryQuote(farm,selected),block=bakery.processingBlock(farm,selected,destination,false,handmade,true);
  let html='<h3>Artwork collection</h3>';
  {
   const done=farm.bakery.grainGallery||[],art=grainArt??bakery.grainNext(farm);
   html+='<div class="grain-gallery">'+bakery.FAIRY_GALLERY.map((item,i)=>{
    const complete=done.includes(i),available=bakery.grainUnlocked(farm,i);
    let thumb=grainThumbs.get(i);
    if(complete&&item.image)thumb='<img src="'+item.image+'" alt="" style="display:block;width:100%;aspect-ratio:1;object-fit:contain">';
    if(complete&&!thumb){thumb='<svg viewBox="0 0 48 48" aria-hidden="true" shape-rendering="crispEdges">'+window.SunpatchGrainBoard.colorsFor(item.palette).map((color,c)=>'<path fill="'+color+'" d="'+[...item.pixels].map((v,j)=>parseInt(v,16)===c?'M'+j%48+' '+Math.floor(j/48)+'h1v1h-1z':'').join('')+'"/>').join('')+'</svg>';grainThumbs.set(i,thumb);}
    if(!complete)thumb='<span class="grain-mystery">'+(available?'?':'🔒')+'</span>';
    return '<button type="button" data-production="grain-art:'+i+'" aria-pressed="'+(art===i)+'" '+(available?'':'disabled')+'>'+thumb+'<span>'+(complete?item.name:'Artwork '+(i+1))+'</span><small>'+(complete?'Completed':available?'Ready':'Locked')+'</small></button>';
   }).join('')+'</div>';
   html+='<div class="dialog-actions">'+bakery.FACILITIES.mill.products.map(id=>action("grain-product:"+id,bakery.INGREDIENTS[id].name,id===selected)).join("")+'</div>'+
   '<p>'+coin(quote.price)+' · '+quote.count+' handcrafted units'+(block?' · '+block.reason:'')+'</p>'+
   Object.entries({...quote.crops,...quote.ingredients,...quote.reserve}).map(([id,n])=>'<small>'+icon(id,24)+' '+n+' '+(rules.CROPS[id]?.name||bakery.INGREDIENTS[id]?.name||id)+'</small>').join(" ")+
   guarded(farm,"grain-start",done.includes(art)?"Replay artwork":"Start artwork "+(art+1),block?[block.reason]:[],quote.price);
  }
  if(html!==grainPrevious){
   grainPrevious=html;
   grainHost.innerHTML=html+'<p class="grain-notice" role="status"></p>';
  }
  grainHost.querySelector(".grain-notice").textContent=grainNotice;
 }
 function updateGrain(farm,move){
  const puzzle=farm.bakery.grainPuzzle;
  if(!grainStat||move){
   grainStat=bakery.grainProgress(puzzle);
   const {matched,total,completed,colors,capacity,remaining}=grainStat;
   const progress=grainHost.querySelector(".grain-progress");
   progress.firstElementChild.textContent=matched+" / "+total;
   const meter=progress.querySelector("progress");meter.max=total;meter.value=matched;
   progress.lastElementChild.textContent=completed+"/"+colors+" colors";
   grainHost.querySelector(".grain-color-checklist").innerHTML=window.SunpatchGrainBoard.colorsFor(bakery.grainPalette(puzzle)).map((color,i)=>
    remaining[i]?'<span style="--swatch:'+color+'"><i></i>'+remaining[i]+'</span>':"").join("")+"<strong>"+(total-matched)+" left</strong>";
   grainHost.querySelector(".grain-shelf-head strong").textContent=puzzle.shelf.length+" / "+capacity;
  }
  const sel=grainPick&&bakery.grainSelection(puzzle,grainPick.source,grainPick.index);
  grainHost.querySelector("[data-production=grain-park]").disabled=sel?.source!=="board"||puzzle.shelf.length>=grainStat.capacity;
  grainHost.querySelector("[data-production=grain-clear]").disabled=!sel;
  grainHost.querySelector(".grain-notice").textContent=grainNotice;
  grainView.update(puzzle,bakery.grainTarget(puzzle),bakery.grainPalette(puzzle),sel,move,puzzle.size===48?bakery.FAIRY_GALLERY[puzzle.art].image:null);
  showGrainCompletion();
 }
 function showGrainCompletion(){
  if(!grainView||grainView.busy()||grainStat.matched!==grainStat.total||grainHost.querySelector(".grain-celebration"))return;
  const puzzle=grainPuzzle,palette=bakery.grainPalette(puzzle);
  const title=puzzle.size===48?bakery.FAIRY_GALLERY[puzzle.art].name:puzzle.size===24?bakery.GRAIN_GALLERY[puzzle.art].name:"Mosaic";
  const painting=puzzle.size===48&&bakery.FAIRY_GALLERY[puzzle.art].image;
  const unlock=puzzle.size>=24&&puzzle.art===(getFarm().bakery.grainGallery||[]).length&&puzzle.art+1<bakery.FAIRY_GALLERY.length;
  grainHost.insertAdjacentHTML("beforeend",`<div class="grain-celebration" role="dialog" aria-label="Artwork complete">
   <div class="grain-fireworks" aria-hidden="true">${Array.from({length:48},(_,i)=>'<i style="--angle:'+(i%16*22.5)+'deg;--burst:'+Math.floor(i/16)+';--spark:'+palette[i%palette.length]+'"></i>').join("")}</div>
   <div class="grain-complete" style="max-height:95dvh;overflow:auto">
    ${painting?`<img src="${painting}" alt="${title}" style="width:min(65vw,42dvh,410px);max-width:100%;margin:auto;display:block">`:""}
    <strong>Congratulations!</strong><span>${title} is complete.</span>
    <span>Super batch: ${puzzle.count*3} Master’s Edition units</span>${action("grain-finish",unlock?"Collect super batch & unlock next artwork":"Collect super batch")}</div></div>`);
  grainHost.querySelector("[data-production=grain-finish]").focus({preventScroll:true});
 }
 function handleGrain(verb){
  const farm=getFarm();
  let result;
  if(verb==="grain-collect-existing"){
   result=bakery.collectProcess(farm,"mill");notice.textContent=result.message;grainNotice=result.message;
   if(result.ok)onChange(result);render();return;
  }
  if(verb.startsWith("grain-product:")){product=verb.slice(14);grainNotice="";render();return;}
  if(verb.startsWith("grain-art:")){grainArt=Number(verb.slice(10));grainNotice="";render();return;}
  if(verb==="grain-start"){
   result=bakery.startGrainPuzzle(farm,product,destination,handmade,grainArt??bakery.grainNext(farm));
  }else if(verb==="grain-finish"){
   result=bakery.finishGrainPuzzle(farm);
   if(result.ok)grainArt=null;
  }else if(grainPuzzle&&grainView){
   if(verb==="grain-clear")grainPick=null;
   else {
    const source=verb.startsWith("grain-board:")?"board":"shelf",index=verb==="grain-park"?-1:Number(verb.split(":")[1]);
    const occupied=source==="board"?grainPuzzle.board[index]>=0:grainPuzzle.shelf[index]!==undefined;
    if(occupied&&verb!=="grain-park"){
     if(grainPick?.source===source&&grainPick.index===index)grainPick=null;
     else if(bakery.grainSelection(grainPuzzle,source,index))grainPick={source,index};
     else return;
    }else if(grainPick){
     result=bakery.moveGrainJewels(farm,grainPick.source,grainPick.index,source,index);
     if(result.ok)grainPick=null;
    }
   }
  }
  grainNotice=(result?.message||"").replace("Shelf full","Conveyor full");
  if(grainPuzzle&&farm.bakery.grainPuzzle===grainPuzzle)updateGrain(farm,result?.grainMove);
  else render();
  if(result?.ok){
   if(result.grainMove&&!result.rewards.length)onProgress();
   else onChange(result);
  }
 }
 function render(){
  if(!dialog.open||milkRun.isOpen()||creamery.isOpen())return;
  const farm=getFarm();
  if(mode==="mill"&&view==="batch")view="work";
  if(mode==="sugarworks"&&view!=="stock")view="work";
  const dairyWorkshop=mode==="creamery",confection=mode==="chocolateFactory",sweet=mode==="sugarworks",grain=mode==="mill",grainPlaying=grain&&view==="work",sugarPlaying=sweet&&view==="work",playing=confection&&view==="work";
  dialog.querySelector("[data-production=team-training]").hidden=!bakery.FACILITIES[mode];
  const routing=dialog.querySelector("[data-confection-routing]");
  routing.hidden=!(confection&&view==="stock");
  if(!routing.hidden)routing.firstElementChild.checked=rules.confectionery.state(farm).splitOutput===true;
  renderGrainQueue(farm,grain&&view==="stock");
  grainHost.hidden=!grainPlaying;dialog.classList.toggle("grain-active",grainPlaying&&Boolean(farm.bakery.grainPuzzle));if(grainPlaying)renderGrain(farm);else if(grainView)hideGrain();
  dialog.querySelector("[data-production=batch-view]").hidden=!confection;
  dialog.querySelector("[data-production=work-view]").textContent=confection?"Merge table":sweet?"Sand pour":grain?"Jewel coloring":dairyWorkshop?"Creamery Drop":"Work station";
  dialog.querySelector("[data-production=takeover]").hidden=grain||dairyWorkshop||playing||sugarPlaying||grainPlaying||manual||view==="stock";
  dialog.querySelector(".confectionery-table").hidden=!playing;
  dialog.querySelector("[data-confection-stock]").hidden=!(confection||grain||dairyWorkshop)||view!=="stock";
  if((confection||grain||dairyWorkshop)&&view==="stock"){const list=bakery.FACILITIES[mode].products.filter(id=>(!dairyWorkshop||window.SunpatchCreameryCatalog.unlocked(farm,id))&&(!confection||rules.confectionery.unlocked(farm,id)||rules.artisan.total(farm,"pantry",id)||rules.artisan.total(farm,"market",id)||(farm.bakery.pantry[id]||0)||(farm.market.stock[id]||0)));if(!list.includes(product))product=list[0];if([...stockChoice.options].map(o=>o.value).join()!==list.join())stockChoice.replaceChildren(...list.map(id=>new Option(bakery.INGREDIENTS[id].name,id)));stockChoice.value=product;}
  dialog.classList.toggle("confectionery-playing",playing);
  if(playing)merge.show();else merge.hide();
  dialog.classList.toggle("sugarworks-playing",sugarPlaying);
  if(sugarPlaying)sugar.show();else sugar.hide();
  for(const pane of ["work","stock","batch"])dialog.querySelector("[data-production="+pane+"-view]").setAttribute("aria-pressed",String(view===pane));
  work.hidden=grain||playing||sweet||grainPlaying||view==="stock";
  work.inert=sweet||!manual&&!dairyWorkshop;
  const pen=livestock.includes(mode),job=pen?null:farm.bakery.factories[mode]?.jobs[0];
  const productId=pen?bakery.LIVESTOCK[mode].product:product;
  if(view==="stock")inventory(productId,pen?mode:"",pen?(bakery.livestockInfo(farm,mode).pen.stored||bakery.livestockCycle(farm,mode).storedYield):
   job?.product===productId?job.count:bakery.factoryQuote(farm,productId).count,job?.product===productId?job:null);
  dialog.querySelector(".stock-inventory").hidden=view!=="stock";
  if(playing||sweet||grain)return;
  const html=livestock.includes(mode)?renderAnimals(farm):renderFactory(farm);
  if(html===previous){
   const meter=work.querySelector("progress");
   if(job&&meter)meter.value=Math.max(0,farm.bakery.clock-job.startedAt);
   return;
  }
  const focused=work.contains(document.activeElement)?document.activeElement.dataset.production:null;
  const details=work.querySelector("details")?.open;
  previous=html;work.innerHTML=html;
  const meter=work.querySelector("progress");
  if(job&&meter)meter.value=Math.max(0,farm.bakery.clock-job.startedAt);
  if(details&&work.querySelector("details"))work.querySelector("details").open=true;
  if(focused)[...work.querySelectorAll("button")].find(button=>button.dataset.production===focused&&!button.disabled)?.focus({preventScroll:true});
 }
 function animate(resource,x,y){
  if(motion.matches)return;
  const img=art.icon(resource,42),target=work.querySelector(".production-receptacle,.production-machine-wrap");
  if(!img||!target)return;
  const to=target.getBoundingClientRect();
  img.classList.add("production-flight");
  if(!x&&!y){x=to.left-65;y=to.top;}
  img.style.left=x+"px";img.style.top=y+"px";dialog.append(img);
  img.animate([{transform:"translate(-20px,-20px)"},{transform:"translate(0,-45px) scale(1.15)"},
   {transform:`translate(${to.left+to.width/2-x-20}px,${to.top-y+9}px) scale(.55)`,opacity:.4}],370).finished.then(()=>img.remove(),()=>img.remove());
 }
 dialog.addEventListener("change",event=>{
  if(event.target.matches("[data-split-output]")&&mode==="chocolateFactory"&&view==="stock"){
   rules.confectionery.state(getFarm()).splitOutput=event.target.checked;
   onChange({ok:true,action:"confectionery-routing"});
   return;
  }
  if(event.target===stockChoice){product=stockChoice.value;render();return;}
  if(event.target.hasAttribute("data-production-destination")){destination=event.target.value;render();}
 });
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-production]");
  if(!button||button.disabled)return;
  const verb=button.dataset.production,farm=getFarm();
  if(verb==="team-training"){
   const plan=bakery.factoryTrainingQuote(farm,mode);
   notice.replaceChildren();
   if(!plan.workers.length){notice.textContent=plan.skipped?"Team training unavailable while employees have other commitments.":"No eligible product training remains.";return;}
   notice.textContent=plan.workers.length+" workers · "+plan.workers.reduce((n,w)=>n+w.products.length,0)+" product qualifications · one level each. "+(plan.skipped?plan.skipped+" unavailable. ":"");
   const enroll=document.createElement("button");enroll.type="button";enroll.dataset.production="enroll-team";
   enroll.textContent="Enroll team · "+plan.price.toLocaleString()+" gold";enroll.dataset.price=plan.price;
   notice.append(enroll);notice.scrollIntoView({block:"nearest"});return;
  }
  if(verb==="enroll-team"){
   if(Number(button.dataset.price)!==bakery.factoryTrainingQuote(farm,mode).price){notice.textContent="Staff availability changed. Review team training again.";return;}
   const result=bakery.trainFactoryTeam(farm,mode);notice.textContent=result.message;if(result.ok){onChange(result);render();}return;
  }
  if(verb==="options"){
   options.setAttribute("aria-expanded",String(dialog.classList.toggle("confectionery-options-open")));return;
  }
  if(["work-view","stock-view","batch-view"].includes(verb)){
   closeOptions();
   view=(mode==="mill"||mode==="sugarworks")&&verb==="batch-view"?"work":verb.slice(0,-5);
   dialog.querySelector(".inventory-scroll").scrollTop=0;
   render();
   return;
  }
  if(["staff","service","manage","close"].includes(verb)){
   sugar.hide();dialog.close();
   if(verb!=="close")onNavigate(mode,verb==="staff"?"staffing":verb,product,view);
   return;
  }
  if(verb==="takeover"){if(mode==="mill"||mode==="sugarworks")return;manual=true;render();return;}
  if(mode==="mill"&&verb.startsWith("grain-")){handleGrain(verb);return;}
  if(mode==="mill"&&(["stage","run"].includes(verb)||verb.startsWith("input:")))return;
  if(mode==="sugarworks"&&(["stage","run","heat","handmade"].includes(verb)||verb.startsWith("input:")))return;
  if(verb==="handmade"){handmade=!handmade;render();return;}
  if(verb==="creamery-play"&&mode==="creamery"){creamery.show(destination==="pantry"?product:"");return;}
  if(!manual&&mode!=="creamery")return;
  const pen=livestock.includes(mode),id=pen?bakery.LIVESTOCK[mode].product:product;
  if(verb==="repair"){
   onRequirement({type:"condition",id:mode,amount:1},{view:"station",id:mode,product},names[mode]+" service");
   return;
  }
  if(verb.startsWith("product:")){product=verb.slice(8);render();return;}
  if(verb.startsWith("input:")){
   const [,from,key,amount]=verb.split(":");
   if((production.stock(farm,from)[key]||0)+(handmade?rules.artisan.total(farm,from,key):0)<Number(amount))
    onRequirement({type:"resource",id:key,from,amount:Number(amount)},{view:"station",id:mode,product},names[mode]+" · "+(rules.CROPS[key]?.name||bakery.INGREDIENTS[key].name));
   else {const result=bakery.stageFactory(farm,mode,product,destination,handmade);notice.textContent=result.message;if(result.ok){onChange(result);animate(key,event.clientX,event.clientY);}}
   return;
  }
  let result;
  if(verb.startsWith("feed:"))result=mode==="dairy"?bakery.prepareDairyFeed(farm,verb.slice(5)):bakery.feedAnimals(farm,mode,verb.slice(5),false,undefined,true);
  if(verb==="pump"&&mode==="dairy"){const quote=bakery.milkingInfo(farm,destination);if(!quote.prepared){notice.textContent="Feed the cows first.";return;}if(quote.blockers.length){notice.textContent=quote.blockers.join(" · ");return;}const info=bakery.livestockInfo(farm,"dairy");milkRun.open(window.SunpatchMilkRun.config(info.level,info.pen.animals,farm.bakery.dairyExpansions));return;}
  if(mode==="creamery"&&["stage","run"].includes(verb))return;
  if(verb==="stage")result=bakery.stageFactory(farm,mode,product,destination,handmade);
  if(verb==="heat")result=bakery.heatFactory(farm);
  if(verb==="run")result=bakery.runFactory(farm,mode,true,destination,handmade);
  if(verb==="collect"||verb==="nest"){
   if(pen){
    const limit=bakery.livestockCycle(farm,mode).pickup;
    result=bakery.collectAnimals(farm,mode,{destination,limit,player:true});
    if(result.ok&&mode==="dairy"){delete farm.production.staged.dairy;result.message+=" Collection does not sell milk or earn gold. See Milk sales for current market stock and value.";}
   }else result=bakery.collectProcess(farm,mode);
  }
  if(!result)return;
  notice.textContent=result.message||"";
  if(result.ok){
   onChange(result);render();
   if(["nest","collect","stage"].includes(verb))animate(verb==="stage"?{mill:product==="cornmeal"?"corn":"wheat",sugarworks:"sugarcane",creamery:"milk",chocolateFactory:"cacao"}[mode]:id,event.clientX,event.clientY);
  }
 });
 function open(id,requested,directed,pane="work"){
  if(dialog.open||document.querySelector("dialog[open]")||!Object.hasOwn(names,id))return false;
  const farm=getFarm(),valid=livestock.includes(id)?bakery.livestockInfo(farm,id).tier:farm.bakery.factories[id].tier;
  if(!valid)return false;
  view=id==="mill"?(pane==="stock"?"stock":"work"):id==="sugarworks"?(pane==="stock"?"stock":"work"):id==="chocolateFactory"&&directed&&pane==="work"?"batch":pane;dialog.querySelector(".inventory-scroll").scrollTop=0;
  mode=id;grainPrevious="";grainNotice="";grainPick=null;grainArt=null;handmade=false;manual=livestock.includes(id)||Boolean(directed);previous="";notice.textContent="";
  const staged=farm.production.staged[id];
  product=id==="creamery"&&directed&&bakery.FACILITIES.creamery.products.includes(requested)?requested:id==="mill"?(bakery.FACILITIES.mill.products.includes(requested)?requested:workshops.mill):bakery.FACILITIES[id]?.products.includes(staged)?staged:requested||workshops[id];
  dialog.classList.toggle("workshop-room",!livestock.includes(id));
  destination=directed||"split";
  // Guided manual sugar requests open the sand table, preserving their delivery preference.
  if(id==="sugarworks"&&directed&&["pantry","split"].includes(directed)&&!farm.bakery.factories.sugarworks.jobs.length&&!farm.bakery.sandProgress.receipt&&farm.bakery.sandProgress.destination!==directed){
   farm.bakery.sandProgress.destination=directed;onProgress();
  }
  const name=window.SunpatchWorkplaceNavigation.workplace(id).name;
  dialog.querySelector("h2").textContent=name;
  dialog.querySelector("[data-production=manage]").textContent="Manage "+name;
  dialog.querySelector("[data-production=staff]").textContent="Staff & shifts";
  dialog.querySelector("[data-production=service]").textContent=name+" service";
  resetInput();dialog.showModal();render();
  return true;
 }
 return {open,render,grainPlaying:()=>dialog.open&&Boolean(grainView),isOpen:()=>dialog.open,active:()=>dialog.open&&(mode==="sugarworks"&&view==="work"||manual&&mode!=="creamery"&&mode!=="mill"&&!(["chocolateFactory","mill"].includes(mode)&&view==="work"))?mode:"",close:()=>{merge.hide();sugar.hide();milkRun.hide();creamery.hide();if(dialog.open)dialog.close();}};
}
window.SunpatchProductionUI={mount,mountInventory};
})();
