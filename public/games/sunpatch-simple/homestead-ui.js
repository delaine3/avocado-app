/* Shared livestock controls and the farmhouse ledger. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery;
function mount({getFarm,getField,onChange,workers,planters,hauler,market,bakeryBook,staff,factories,operations,play,onRequirement,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog homestead";
 dialog.setAttribute("aria-labelledby","homesteadTitle");
 dialog.innerHTML=`<header class="bakery-heading"><h2 id="homesteadTitle"></h2><button type="button" class="secondary" data-do="close" aria-label="Close" autofocus>×</button></header>
 <div id="homesteadBody"></div><p class="bakery-notice" role="status" hidden></p>`;
 document.body.append(dialog);
 const title=dialog.querySelector("h2"),body=dialog.querySelector("#homesteadBody"),notice=dialog.querySelector("[role=status]");
 let mode="house",previous="";
 const gold=n=>n.toLocaleString()+" gold";
 const resource=(id,fallback)=>window.SunpatchEstateArt.icon(id,22)?.outerHTML||fallback;
 const button=(action,label,disabled=false)=>`<button type="button" data-do="${action}" ${disabled?"disabled":""}>${label}</button>`;
 const priced=(farm,action,label,cost,reasons=[])=>{
  const quote=rules.affordability(farm,cost,reasons);
  return button(action,label,!quote.ok)+(quote.ok?"":window.SunpatchPolish.blockerContent(farm,cost,reasons).outerHTML);
 };
 const progress=(value,max,label)=>`<progress value="${value}" max="${max}" aria-label="${label}"></progress>`;
 function renderLivestock(farm){
  const {spec,pen,tier,due,feedCount,limit,level}=bakery.livestockInfo(farm,mode);
  const next=spec.tiers[level+1],product=bakery.INGREDIENTS[spec.product],farmStock=farm.market.stock;
  const status=!tier?"Build a home for the animals.":due?`Preparing ${product.name.toLowerCase()}`:
   pen.stored>=tier.capacity?"Storage full":"Ready for feed";
  const role=bakery.STAFF[mode],shift=bakery.staffStatus(farm,mode);
  const quality=level=>"Wheat + "+(level>=3?"maintained equipment":"training or equipment grade");
  const stationBatch=level=>mode==="dairy"?level*4+3:level*5+6+rules.operations.condition(farm,mode).grade*3;
  const upgrade=next?`<small>Animals ${limit} → ${spec.limits[level+1]} · Storage ${tier?.capacity||0} → ${next.capacity}
   · Batch ${tier?.quantity||0} → ${next.quantity} base · Manual pickup ${tier?stationBatch(level):0} → ${stationBatch(level+1)} per tap · ${(tier?.intervalMs||0)/1000}s → ${next.intervalMs/1000}s</small>
   <small>Staff for full speed ${tier? (tier.staff||1):0} → ${next.staff||1} · Routine service ${gold(rules.operations.routinePrice(mode,level+1))}${next.staff>(tier?.staff||1)?` · Assistant base wage ${gold(bakery.STAFF[mode+"Hand"].dailyWage)}/day`:""}</small>`:"";
  return `<p class="bakery-band">${spec.icon} ${pen.animals}/${limit} · ${resource(spec.product,product.icon)} ${pen.stored}/${tier?.capacity||0} stored</p>
   <p>${status}${due?'<span data-remaining></span>':""}</p>${due?progress(0,tier.intervalMs,"Production progress"):""}
   ${tier?button("play","Work station"):""}
   <div class="dialog-actions">${priced(farm,"collect",`Collect ${resource(spec.product,product.icon)} ${pen.stored}`,0,pen.stored?[]:["No products ready"])}
   ${tier?spec.feed.map(crop=>priced(farm,"feed-"+crop,`Feed ${resource(crop,rules.CROPS[crop].icon)} ×${feedCount}`,0,bakery.feedingBlockers(farm,mode,crop))).join(""):""}</div>
   ${tier?`<p class="bakery-detail">Feed stock ${spec.feed.map(crop=>resource(crop,rules.CROPS[crop].icon)+" "+(farmStock[crop]||0)).join(" · ")}</p>`:""}
   ${tier?`<div class="production-stats"><label>Staff sends ${resource(spec.product,product.icon)} to
     <select data-routing>${Object.entries(rules.production.ROUTES).map(([id,label])=>
      `<option value="${id}"${farm.production.routing[mode]===id?" selected":""}>${label}</option>`).join("")}</select>
     </label></div>`:""}
   ${tier?`<div class="dialog-actions">
     ${button("stock-market","Pantry → market",!(farm.bakery.pantry[spec.product]||0))}
     ${button("reserve-market","Reserve → market",!(farm.production.reserve[spec.product]||0))}
     ${button("reserve-pantry","Reserve → bakery",!(farm.production.reserve[spec.product]||0))}
     </div>`:""}
   ${tier?`<small>Premium: ${quality(level)} · See Standards for certification and prices.</small>`:""}
   ${upgrade}<div class="dialog-actions">${next?priced(farm,"upgrade",`${tier?"Upgrade":"Build"} · ${gold(next.price)}`,next.price,!farm.bakery.level?["Build the bakery"]:[]):""}
   ${tier?priced(farm,"animal",`Buy ${spec.animal.toLowerCase()} · ${gold(spec.animalPrice)}`,spec.animalPrice,pen.animals>=limit?["Animal capacity reached"]:[]):""}
   ${tier?button("maintenance","Service"):""}
   ${tier?button("staff",`${role.name} · ${shift==="working"?"On shift":"Staff"}`):""}</div>
   ${pen.equipment?`<p class="bakery-detail">${spec.equipmentName} · 30% shorter batches with staff</p>`:""}`;
 }
 function renderHouse(farm){
  const tier=rules.HOUSE_TIERS[farm.farmhouse],next=rules.HOUSE_TIERS[farm.farmhouse+1],field=getField(),relief=rules.reliefStatus(farm,field);
  const hired=farm.relief[field].hired,crew=rules.housingUsed(farm),bunks=rules.housingCapacity(farm);
  const day=rules.ledgerDay(farm),days=[...new Set([day,...Object.keys(farm.ledger)])].sort((a,b)=>rules.ledgerOrder(b)-rules.ledgerOrder(a));
  const rows=days.map(key=>{
   const {revenue=0,wages=0,expenses=0}=farm.ledger[key]||{};
   return `<tr><th scope="row">${key.startsWith("day-")?"Day "+key.slice(4):key}</th><td>${revenue.toLocaleString()} gold</td><td>${wages.toLocaleString()} gold</td><td>${expenses.toLocaleString()} gold</td><td>${(revenue-wages-expenses).toLocaleString()} gold</td></tr>`;
  });
  return `<p class="bakery-band">${tier.name} · ${crew}/${bunks} staff bunks used</p>
   <div class="dialog-actions">${button("operations","Farm office")}${button("hr","Staff & bunks")}</div>
   <h3>Farm ledger</h3><table class="market-stock"><caption>Sunpatch days · older entries use calendar dates</caption>
   <thead><tr><th>Day</th><th>Sales</th><th>Wages</th><th>Costs</th><th>Net</th></tr></thead><tbody>${rows.join("")}</tbody></table>
   <h3>Manage workers</h3><div class="dialog-actions">${button("workers","Field worker")}${button("planters","Planter")}
   ${button("hauler","Hauler",rules.haulerStatus(farm)==="locked")}${button("market","Market attendant")}${button("staff","Specialists")}</div>
   <h3>Production</h3><div class="dialog-actions">${button("bakeryBook","Recipe book")}${button("factories","Workshops")}
   ${farm.bakery.level?button("dairy","Dairy")+button("coop","Chicken coop"):""}</div>
   <h3>${rules.FIELDS[field].shortName} relief hand</h3><p class="bakery-detail">${hired?(relief==="working"?"On shift":"Off shift"):"Adds another worker who waters and harvests in this field."}</p>
   <div class="dialog-actions">${hired?button("dismiss","Dismiss relief hand"):
    priced(farm,"hire",`Hire · ${gold(rules.RELIEF.hirePrice+rules.RELIEF.dailyWage)}`,rules.RELIEF.hirePrice+rules.RELIEF.dailyWage,relief==="available"?[]:["Field or housing requirement incomplete"])}
   ${next&&farm.unlocked<next.beds?button("require-beds",`Open ${next.beds} beds`):""}
   ${next?priced(farm,"upgrade",`${next.name} · ${gold(next.price)}`,next.price,farm.unlocked<next.beds?[`Beds ${farm.unlocked} / ${next.beds}`]:[]):""}</div>
   <p class="bakery-detail">Relief wage ${gold(rules.RELIEF.dailyWage)} per shift.${next?` Next tier: ${next.slots} bunks at ${next.beds} beds.`:""}</p>`;
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm(),html=mode==="house"?renderHouse(farm):renderLivestock(farm);
  if(html!==previous){
   previous=html;
   const focused=body.contains(document.activeElement)?document.activeElement.dataset.do:null;
   body.innerHTML=html;
   if(focused){
    const target=Array.from(body.querySelectorAll("[data-do]")).find(el=>el.dataset.do===focused);
    if(target&&!target.disabled)target.focus({preventScroll:true});
    else dialog.querySelector("[data-do=close]").focus({preventScroll:true});
   }
  }
  const timer=body.querySelector("[data-remaining]");
  if(timer){
   const {remaining,tier}=bakery.livestockInfo(farm,mode);
   const label=` · ${Math.ceil(remaining/1000)}s`;
   if(timer.textContent!==label)timer.textContent=label;
   body.querySelector("progress").value=Math.max(0,tier.intervalMs-remaining);
  }
 }
 function open(next="house"){
  if(dialog.open||document.querySelector("dialog[open]"))return;
  mode=next;previous="";notice.hidden=true;resetInput();
  title.textContent=mode==="house"?"🏡 Farmhouse":bakery.LIVESTOCK[mode].icon+" "+bakery.LIVESTOCK[mode].label;
  dialog.showModal();render();
 }
 dialog.addEventListener("click",event=>{
  const action=event.target.closest("[data-do]")?.dataset.do;
  if(action==="require-beds"){
   const next=rules.HOUSE_TIERS[getFarm().farmhouse+1];
   if(next)onRequirement({type:"beds",amount:next.beds},{view:"house"},next.name);
   return;
  }
  if(!action)return;
  const links={play:()=>play(mode),maintenance:()=>operations("service",mode),workers,planters,hauler,market,bakeryBook,factories,operations:()=>operations("overview"),hr:()=>operations("staff"),dairy:()=>open("dairy"),coop:()=>open("coop"),
   staff:()=>staff(mode==="house"?undefined:mode)};
  if(action==="close"||links[action]){
   dialog.close();links[action]?.();return;
  }
  const farm=getFarm(),field=getField();
  const houseActions={upgrade:rules.upgradeHouse,hire:rules.hireRelief,dismiss:rules.dismissRelief};
  const animalActions={upgrade:mode==="dairy"?bakery.upgradeDairy:bakery.upgradeCoop,
   collect:bakery.collectAnimals,animal:bakery.buyAnimal,
   "stock-market":(farm,id)=>rules.production.transferLivestock(farm,bakery.LIVESTOCK[id].product,"pantry","market",240),
   "reserve-market":(farm,id)=>rules.production.transferReserve(farm,bakery.LIVESTOCK[id].product,"market",240),
   "reserve-pantry":(farm,id)=>rules.production.transferReserve(farm,bakery.LIVESTOCK[id].product,"pantry",240)};
  const result=mode==="house"?houseActions[action](farm,field):
   action.startsWith("feed-")?bakery.feedAnimals(farm,mode,action.slice(5)):animalActions[action](farm,mode);
  notice.textContent=result.message;notice.hidden=false;
  if(result.ok){
   onChange({...result,building:mode});
   if(result.action==="feed"||result.action==="collectAnimal"){
    const product=bakery.LIVESTOCK[mode].product;
    window.SunpatchPolish.pulse(notice,result.crop?[result.crop]:[],product,"animals");
   }
   if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    notice.animate([{opacity:.55,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],250);
  }
  render();
 });
 dialog.addEventListener("change",event=>{
  if(!event.target.hasAttribute("data-routing"))return;
  const result=rules.production.setRouting(getFarm(),mode,event.target.value);
  if(result.ok){onChange(result);render();}
 });
 return {open,render,department:()=>dialog.open&&mode!=="house"?mode:"",isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchHomesteadUI={mount};
})();
