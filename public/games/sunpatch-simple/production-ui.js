/* Small hands-on stations. The same rules serve manual and staffed production. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,production=rules.production,market=window.SunpatchMarket;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const art=window.SunpatchEstateArt,coin=n=>window.SunpatchPolish.gold(n).outerHTML;
const icon=(id,size=46)=>art.icon(id,size)?.outerHTML||"";
const livestock=["coop","dairy"],workshops={mill:"flour",sugarworks:"sugar",creamery:"cream",gristmill:"cornmeal"};
const names={coop:"Chicken coop",dairy:"Dairy",mill:"Flour mill",sugarworks:"Sugarworks",creamery:"Creamery",gristmill:"Gristmill"};
const seconds=ms=>Math.max(0,Math.ceil(ms/1000))+"s";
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
function mount({getFarm,onChange,onManage,onRequirement,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog production-room";
 dialog.setAttribute("aria-labelledby","productionTitle");
 dialog.innerHTML=`<header class="business-header"><span class="production-building"></span><div><h2 id="productionTitle"></h2>
  <button type="button" data-production="manage">Manage</button> <button type="button" data-production="close" autofocus>Back</button></div></header>
  <button type="button" data-production="takeover">Take over</button>
  <section class="production-worktop"></section><p aria-live="polite" class="bakery-notice"></p>`;
 document.body.append(dialog);
 const work=dialog.querySelector(".production-worktop"),notice=dialog.querySelector("[aria-live]");
 let mode="",previous="",destination="split",product="",manual=false;
 function renderAnimals(farm){
  const {pen,spec,tier,level,due,feedCount}=bakery.livestockInfo(farm,mode);
  const id=spec.product,dairy=mode==="dairy",jars=level*4+3;
  const batch=dairy?jars:level*5+6+rules.operations.condition(farm,mode).grade*3;
  const remaining=Math.max(0,due-farm.bakery.clock);
  const chosen=farm.production.staged.dairy===true;
  const at=farm.production.milkingAt||0,milking=at>farm.dayClock,pumped=chosen&&at>0&&!milking;
  const nests=Math.min(4,Math.max(2,Math.ceil(pen.stored/Math.max(1,batch))));
  const ready=`<div class="production-stats">${icon(id,38)} <strong>${pen.stored}/${tier.capacity}</strong>
   <small>${gradeLine(farm,"pen:"+mode,id)}</small></div>`;
  const body=dairy?`<div class="production-bench dairy-bench" data-working="${milking}">
   <div class="milk-equipment">${window.SunpatchBusinessUI.sprite("dairy")}<span class="milk-stream" aria-hidden="true"></span>${icon("milk",55)}</div>
   ${!chosen?action("select","Select "+Math.min(pen.animals,Math.max(1,level*2))+" cows",!pen.stored):
    !pumped?action("pump",milking?"Milking…":"Start milking",milking||!pen.stored):action("collect","Collect "+Math.min(batch,pen.stored)+" bottles",!pen.stored)}</div>`:
   `<div class="production-nests">${Array.from({length:nests},(_,index)=>{
    const count=Math.max(0,Math.min(batch,pen.stored-index*batch));
    return action("nest",`<span class="production-nest">${count?icon("eggs",43):""}</span><span>${count?count+" eggs":"Empty"}</span>`,!count);
   }).join("")}</div>`;
  return ready+body+`<div class="production-stats"><label>Collect to
    <select data-production-destination><option value="pantry"${destination==="pantry"?" selected":""}>Bakery / creamery</option>
    <option value="market"${destination==="market"?" selected":""}>Market</option>
    <option value="split"${destination==="split"?" selected":""}>Split</option>
    <option value="reserve"${destination==="reserve"?" selected":""}>Reserve</option></select></label>
    <span class="production-receptacle">${icon(id,30)}</span></div>
    <details><summary>Feed &amp; production</summary><p>${due?"Feed cycle · "+seconds(remaining):"Ready for feed"}</p>
    <div class="dialog-actions">${spec.feed.map(crop=>guarded(farm,"feed:"+crop,`${icon(crop,23)} ×${feedCount}`,bakery.feedingBlockers(farm,mode,crop))).join("")}</div></details>`;
 }
 function renderFactory(farm){
  const id=product,quote=bakery.factoryQuote(farm,id),site=farm.bakery.factories[mode],job=site.jobs[0],staged=farm.production.staged[mode];
  const broken=rules.operations.condition(farm,mode).broken;
  const stopped=farm.business.suspended[mode]||broken;
  const heat=bakery.needsHeat(farm,job);
  const parts={mill:["Wheat store","Hopper","Millstones","Sifter","Flour sacks"],
   sugarworks:["Cane rack","Cane feeder","Crusher rollers","Juice heater","Crystal bins"],
   creamery:["Milk store","Chilled tank","Separator","Cream vessel","Cold storage"],
   gristmill:["Corn store","Hopper","Grinding wheel","Sifter","Cornmeal sacks"]}[mode];
  const phase=job?.ready?"Ready":job?stopped?"Paused":heat?"Juice ready":mode==="sugarworks"?(job.heat?"Boiling":"Crushing"):mode==="creamery"?(job.product==="butter"?"Churning":"Separating"):"Grinding":"Idle";
  const reasons=[broken?"Equipment broken":farm.business.suspended[mode]?"Workshop paused":"",
   site.jobs.length>=bakery.FACILITIES[mode].tiers[site.tier].queue?"Queue full":"",
   bakery.processingBlock(farm,id,destination)?.reason].filter(Boolean);
  const input=Object.keys(quote.crops)[0]||Object.keys(quote.ingredients)[0]||Object.keys(quote.reserve||{})[0];
  const ingredients=[...Object.entries(quote.crops).map(([id,n])=>["market",id,n]),...Object.entries(quote.ingredients).map(([id,n])=>["pantry",id,n]),...Object.entries(quote.reserve||{}).map(([id,n])=>["reserve",id,n])];
  for(const [from,key,n] of ingredients){
   const lack=n-(production.stock(farm,from)[key]||0);
   if(lack>0)reasons.push(`Need ${lack} more ${rules.CROPS[key]?.name||bakery.INGREDIENTS[key].name}`);
  }
  const collection=bakery.factoryCollectionBlockers(farm,mode);
  const station=(name,body,cls)=>`<section class="workshop-station ${cls}"><strong>${name}</strong>${body}</section>`;
  return `<div class="workshop-floor" data-tier="${site.tier}" data-running="${Boolean(job&&!job.ready&&!stopped&&!heat)}">
   ${station(parts[0],ingredients.map(([from,key,n])=>action("input:"+from+":"+key+":"+n,icon(key,49)+
    `<span>${rules.production.stock(farm,from)[key]||0}/${n}</span>`)).join(""),"production-input")}
   ${station(parts[1],`<div class="workshop-hopper">${staged?icon(input,37):""}</div>`+
    guarded(farm,"stage",staged?"Loaded":"Load",staged?["Hopper already loaded"]:reasons,staged?0:quote.price),"workshop-feed")}
   ${station(parts[2],`<div class="workshop-wheel" aria-hidden="true">⚙</div><span>${phase}</span>`+
    guarded(farm,"run",mode==="creamery"?(id==="butter"?"Start churn":"Start separator"):"Start",staged?reasons:["Load the hopper first",...reasons],quote.price),"production-machine-wrap")}
   ${station(parts[3],`<div class="workshop-vessel">${mode==="sugarworks"?'<span class="cane-juice"></span>':icon(job?.product||id,40)}</div>`+
    (mode==="sugarworks"?action("heat","Heat juice",!heat||stopped):""),"workshop-transfer")}
   ${station(parts[4],icon(job?.product||id,62)+guarded(farm,"collect","Collect",collection),"production-receptacle")}
   </div>
   ${mode==="creamery"?`<div class="dialog-actions">${["cream","butter"].map(key=>action("product:"+key,bakery.INGREDIENTS[key].name,key===id||Boolean(staged))).join("")}</div>`:""}
   <p>${coin(quote.price)} · ${seconds(quote.durationMs)} · ×${quote.count} · Queue ${site.jobs.length}/${bakery.FACILITIES[mode].tiers[site.tier].queue}
   · Pantry ${farm.bakery.pantry[id]||0}/${bakery.pantryCapacity(farm)}
   · Market ${farm.market.stock[id]||0}/${market.stockCapacity(farm)}</p>
   ${mode==="creamery"?`<p>Ada · ${bakery.operatorWork(farm,"creamOperator",manual?mode:"").reason}</p>`:""}
   ${broken?action("repair","Service equipment"):""}
   ${job?`<progress max="${job.dueAt-job.startedAt}" aria-label="Batch progress"></progress>`:""}`;
 }

 function render(){
  if(!dialog.open)return;
  const farm=getFarm();
  dialog.querySelector("[data-production=takeover]").hidden=manual;
  work.inert=!manual;
  const html=livestock.includes(mode)?renderAnimals(farm):renderFactory(farm);
  if(html===previous){
   const job=farm.bakery.factories[mode]?.jobs[0],meter=work.querySelector("progress");
   if(job&&meter)meter.value=Math.max(0,farm.bakery.clock-job.startedAt);
   return;
  }
  const focused=work.contains(document.activeElement)?document.activeElement.dataset.production:null;
  const details=work.querySelector("details")?.open;
  previous=html;work.innerHTML=html;
  const job=farm.bakery.factories[mode]?.jobs[0],meter=work.querySelector("progress");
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
  if(event.target.hasAttribute("data-production-destination"))destination=event.target.value;
 });
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-production]");
  if(!button||button.disabled)return;
  const verb=button.dataset.production,farm=getFarm();
  if(verb==="close"||verb==="manage"){
   dialog.close();
   if(verb==="manage")onManage(mode);
   return;
  }
  if(verb==="takeover"){manual=true;render();return;}
  if(!manual)return;
  const pen=livestock.includes(mode),id=pen?bakery.LIVESTOCK[mode].product:product;
  if(verb==="repair"){
   onRequirement({type:"condition",id:mode,amount:1},{view:"station",id:mode,product},names[mode]+" service");
   return;
  }
  if(verb.startsWith("product:")){product=verb.slice(8);render();return;}
  if(verb.startsWith("input:")){
   const [,from,key,amount]=verb.split(":");
   if((production.stock(farm,from)[key]||0)<Number(amount))
    onRequirement({type:"resource",id:key,from,amount:Number(amount)},{view:"station",id:mode,product},names[mode]+" · "+(rules.CROPS[key]?.name||bakery.INGREDIENTS[key].name));
   else {const result=bakery.stageFactory(farm,mode,product,destination);notice.textContent=result.message;if(result.ok){onChange(result);animate(key,event.clientX,event.clientY);}}
   return;
  }
  let result;
  if(verb.startsWith("feed:"))result=bakery.feedAnimals(farm,mode,verb.slice(5));
  if(verb==="select"){farm.production.staged.dairy=true;result={ok:true,message:"Cows selected."};}
  if(verb==="pump"){farm.production.milkingAt=Math.floor(farm.dayClock)+950;result={ok:true,message:"Milking station started."};}
  if(verb==="stage")result=bakery.stageFactory(farm,mode,product,destination);
  if(verb==="heat")result=bakery.heatFactory(farm);
  if(verb==="run")result=bakery.runFactory(farm,mode,true,destination);
  if(verb==="collect"||verb==="nest"){
   if(pen){
    const {level}=bakery.livestockInfo(farm,mode);
    const limit=mode==="dairy"?level*4+3:level*5+6+rules.operations.condition(farm,mode).grade*3;
    result=bakery.collectAnimals(farm,mode,{destination,limit});
    if(result.ok&&mode==="dairy"){delete farm.production.staged.dairy;farm.production.milkingAt=0;}
   }else result=bakery.collectProcess(farm,mode);
  }
  if(!result)return;
  notice.textContent=result.message||"";
  if(result.ok){
   onChange(result);render();
   if(["nest","collect","stage"].includes(verb))animate(verb==="stage"?{mill:"wheat",sugarworks:"sugarcane",creamery:"milk",gristmill:"corn"}[mode]:id,event.clientX,event.clientY);
  }
 });
 function open(id,requested,directed){
  if(dialog.open||document.querySelector("dialog[open]")||!Object.hasOwn(names,id))return false;
  const farm=getFarm(),valid=livestock.includes(id)?bakery.livestockInfo(farm,id).tier:farm.bakery.factories[id].tier;
  if(!valid)return false;
  mode=id;manual=livestock.includes(id)||Boolean(directed);previous="";notice.textContent="";
  const staged=farm.production.staged[id];
  product=bakery.FACILITIES[id]?.products.includes(staged)?staged:requested||workshops[id];
  dialog.classList.toggle("workshop-room",!livestock.includes(id));
  destination=directed||"split";
  dialog.querySelector("h2").textContent=names[id];
  dialog.querySelector(".production-building").innerHTML=window.SunpatchBusinessUI.sprite(id);
  resetInput();dialog.showModal();render();
  return true;
 }
 return {open,render,isOpen:()=>dialog.open,active:()=>dialog.open&&manual?mode:"",close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchProductionUI={mount};
})();
