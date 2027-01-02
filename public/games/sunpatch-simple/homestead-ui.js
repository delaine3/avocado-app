/* Shared livestock controls and the farmhouse ledger. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery;
function mount({artisan,getFarm,getField,onChange,workers,planters,hauler,market,bakeryBook,staff,factories,operations,workplace,play,onRequirement,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog homestead";
 dialog.setAttribute("aria-labelledby","homesteadTitle");
 dialog.innerHTML=`<header class="upgrade-chrome" data-dialog-chrome><div class="sunpatch-dialog-bar">
 <button type="button" data-do="close" aria-label="Close" autofocus>×</button><h2 id="homesteadTitle"></h2></div></header>
 <div class="inventory-scroll"><div id="homesteadBody"></div><details class="local-animal-staff"><summary>Staffing</summary><div data-local-workforce></div></details><section class="stock-inventory"></section><div class="livestock-details"></div>
 <p class="bakery-notice" role="status" hidden></p></div>`;
 document.body.append(dialog);
 const title=dialog.querySelector("h2"),body=dialog.querySelector("#homesteadBody"),notice=dialog.querySelector("[role=status]");
 let mode="house",previous="";
 const details=dialog.querySelector(".livestock-details");
 const inventory=window.SunpatchProductionUI.mountInventory(dialog.querySelector(".stock-inventory"),getFarm,result=>{onChange(result);render();});
 const gold=n=>n.toLocaleString()+" gold";
 const resource=(id,fallback)=>window.SunpatchEstateArt.icon(id,22)?.outerHTML||fallback;
 const button=(action,label,disabled=false)=>`<button type="button" data-do="${action}" ${disabled?"disabled":""}>${label}</button>`;
 const priced=(farm,action,label,cost,reasons=[])=>{
  const quote=rules.affordability(farm,cost,reasons);
  return button(action,label,!quote.ok)+(quote.ok?"":window.SunpatchPolish.blockerContent(farm,cost,reasons).outerHTML);
 };
 const section=(title,contents)=>`<section class="animal-card"><h3>${title}</h3>${contents}</section>`;
 const seconds=window.SunpatchPolish.seconds;
 function renderLivestock(farm){
  const {spec,pen,tier,due,feedCount,limit}=bakery.livestockInfo(farm,mode);
  const product=bakery.INGREDIENTS[spec.product],cycle=bakery.livestockCycle(farm,mode),staffed=bakery.livestockCycle(farm,mode,{assisted:true});

  const split=rules.production.distributionQuote(farm,spec.product,pen.stored);
  const status=!tier?"Build a home for the animals.":due?`Producing ${product.name.toLowerCase()}`:
   pen.stored>=tier.capacity?"Local storage full":mode==="dairy"&&farm.bakery.dairyPrepared?"Fed · ready for Milk Run":"Ready for feed";
  return section("Livestock status",`<strong>${tier?.name||"Unbuilt"} · ${pen.animals}/${limit} ${mode==="dairy"?"cows":"hens"}</strong>
   <p>${status}${due?'<span data-remaining></span>':""}</p>
   ${tier?`<small>${cycle.quantity} ${product.name.toLowerCase()} per cycle with this herd or flock · Tier base ${cycle.base}.
   ${cycle.storedYield<cycle.quantity?`Only ${cycle.storedYield} fits in local storage right now.`:""}</small>
   <small>${mode==="dairy"?"Manual production: Milk Run":`Manual cycle ${seconds(cycle.interval)}`}${staffed.working&&!rules.operations.condition(farm,mode).broken?` · Staffed cycle ${seconds(staffed.interval)} before any delays`:""}.</small>
   <div class="dialog-actions">${button("play",mode==="dairy"?"Open Milk Run":"Work station")}${pen.stored?priced(farm,"collect",`Split pickup · ${split.storage} pantry / ${split.market} market`,0,split.storage+split.market?[]:["Pantry and market are full"]):""}</div>
   ${mode==="dairy"&&farm.bakery.dairyPrepared?`<small>Fed ${farm.bakery.dairyPrepared.animals} cows with ${farm.bakery.dairyPrepared.count} ${rules.CROPS[farm.bakery.dairyPrepared.crop].name}. Ready for Milk Run; no additional feed is charged.</small>`:`<div class="animal-feed">${spec.feed.map(crop=>{const quote=bakery.feedPlan(farm,mode,crop);return `<div>
   ${priced(farm,"feed-"+crop,`Feed ${resource(crop,"")} ${rules.CROPS[crop].name} ×${feedCount}`,0,bakery.feedingBlockers(farm,mode,crop))}
   <small>${bakery.feedStock(farm,crop)} in Market + Reserve · Expected ${quote.grade} ${spec.product}${quote.hasFeed?"":" with standard feed"}</small></div>`;}).join("")}</div>`}`:""}`);
 }
 function renderDetails(farm){
  const {spec,pen,tier,level,limit}=bakery.livestockInfo(farm,mode);
  const next=spec.tiers[level+1],current=bakery.livestockCycle(farm,mode);
  const upgraded=next?bakery.livestockCycle(farm,mode,{level:level+1}):null;
  const staffed=bakery.livestockCycle(farm,mode,{assisted:true});
  const after=next?bakery.livestockCycle(farm,mode,{assisted:true,level:level+1}):null;
  const row=(label,a,b)=>a===b?"":`<div><dt>${label}</dt><dd>${a} → ${b}</dd></div>`;
  const service=rules.operations.serviceInfo(farm,mode);
  const quality=section("Product quality",`<small>Premium needs wheat, Level 2 or higher, and 65% equipment condition. At Level 2, it also needs role training or upgraded equipment. Certified and Organic products follow the Standards requirements.</small>${button("standards","View Standards")}`);
  const maintenance=service?section("Maintenance",`<small>${service.label} · ${service.condition}% condition${service.condition<100?` · ${service.broken?"Repair":"Service"} ${gold(service.service)}`:""}</small>
   ${button("maintenance","Manage service")}`):"";
  const upgrades=section("Upgrades",`${next?`<dl class="inventory-balances">
    ${row("Animal capacity",limit,spec.limits[level+1])}
    ${row("Local storage",tier?.capacity||0,next.capacity)}
    ${row("Base batch",current.base,upgraded.base)}
    ${row("Batch with current animals",current.quantity,upgraded.quantity)}
    ${mode!=="dairy"?row("Manual cycle",tier?seconds(current.interval):"—",seconds(upgraded.interval)):""}
    ${staffed.working&&!service?.broken?row("Staffed cycle before delays",seconds(staffed.interval),seconds(after.interval)):""}
    ${row("Work station pickup per tap",current.pickup,upgraded.pickup)}
    ${row("Staff for full speed",current.required,upgraded.required)}</dl>
    ${tier&&current.required<upgraded.required?`<small>Optional additional assistant · Base wage ${gold(bakery.STAFF[mode+"Hand"].dailyWage)} per day.</small>`:""}
    ${priced(farm,"upgrade",`${tier?"Upgrade to":"Build"} ${next.name} · ${gold(next.price)}`,next.price)}`:"<small>Highest building tier</small>"}
    ${tier?priced(farm,"animal",`Buy ${spec.animal.toLowerCase()} · ${gold(spec.animalPrice)}`,spec.animalPrice,pen.animals>=limit?["Animal capacity reached"]:[]):""}`);
  const run=mode==="coop"?bakery.coopRunQuote(farm):null;
  const extension=mode==="dairy"?bakery.dairyExpansion(farm):null;
  return (tier?quality:"")+maintenance+upgrades+(run?section("Outdoor run",`<small>Hen capacity ${run.current} → ${run.next} · Outdoor places ${run.range} → ${run.nextRange}</small><small>Extra upkeep ${gold(run.upkeep)} per day after this expansion</small>`+
   priced(farm,"expand-run","Expand coop · "+gold(run.price),run.price)):"")+
   (extension?section("Herd expansion",`<dl class="inventory-balances">
    ${row("Cow capacity",extension.current,extension.next)}
    ${row("Local milk storage",extension.storage,extension.nextStorage)}
    ${row("Bottles per cycle with a full herd",extension.quantity,extension.nextQuantity)}
    ${row("Additional upkeep per day",gold(extension.upkeep),gold(extension.nextUpkeep))}</dl>
    <small>${pen.animals} cows today. Expansion adds stalls. Buy cows separately. Full speed still needs ${extension.required} staff (${extension.working} working).</small>`+
    priced(farm,"expand-dairy","Expand herd capacity · "+gold(extension.price),extension.price)):"");
 }
 function renderHouse(farm){
  const tier=rules.HOUSE_TIERS[farm.farmhouse],next=rules.HOUSE_TIERS[farm.farmhouse+1],field=getField(),relief=rules.reliefStatus(farm,field);
  const hired=farm.relief[field].hired,crew=rules.housingUsed(farm),bunks=rules.housingCapacity(farm);
  const needed=next?`Requires ${next.farmBeds} farm beds opened`:"";
  const blocked=next&&farm.unlocked<next.farmBeds;
  const day=rules.ledgerDay(farm),days=[...new Set([day,...Object.keys(farm.ledger)])].sort((a,b)=>rules.ledgerOrder(b)-rules.ledgerOrder(a));
  const rows=days.map(key=>{
   const {revenue=0,wages=0,expenses=0}=farm.ledger[key]||{};
   return `<tr><th scope="row">${key.startsWith("day-")?"Day "+key.slice(4):key}</th><td>${revenue.toLocaleString()} gold</td><td>${wages.toLocaleString()} gold</td><td>${expenses.toLocaleString()} gold</td><td>${(revenue-wages-expenses).toLocaleString()} gold</td></tr>`;
  });
  const residents=rules.neighborhood.active(farm).filter(entry=>entry.household.home==="bunk");
  const occupants=residents.map(({row,id})=>window.SunpatchOperationsUI.escape(rules.operations.displayName(row.spec.name,id,farm))).join(", ");
  return `<p class="bakery-band">${tier.name}</p>
   <p class="bakery-detail">Bunk capacity: ${bunks} people · ${crew} / ${bunks} bunks occupied</p>
   <p class="bakery-detail">${occupants||"No bunk occupants."}</p>
   <div class="dialog-actions">${button("operations","Farm office")}${button("artisan","Artisan Mastery")}${button("hr","Staff & bunks")}</div>
   <h3>Farm ledger</h3><table class="market-stock"><caption>Sunpatch days · older entries use calendar dates</caption>
   <thead><tr><th>Day</th><th>Sales</th><th>Wages</th><th>Costs</th><th>Net</th></tr></thead><tbody>${rows.join("")}</tbody></table>
   <h3>Manage workers</h3><div class="dialog-actions">${button("workers","Field staff")}${button("planters","Planter")}
   ${button("hauler","Hauler",rules.haulerStatus(farm)==="locked")}${button("market","Market attendant")}${button("staff","Bakery staff")}</div>
   <h3>Production</h3><div class="dialog-actions">${button("bakeryBook","Recipe book")}${button("factories","Workshops")}
   ${button("dairy","Dairy")+button("coop","Chicken coop")}</div>
   <h3>${rules.FIELDS[field].shortName} relief hand</h3><p class="bakery-detail">${hired?(relief==="working"?"On shift":"Off shift"):"Adds another worker who waters and harvests in this field."}</p>
   <div class="dialog-actions">${hired?button("dismiss","Dismiss relief hand"):
    priced(farm,"hire",`Hire regular staff · ${crew<bunks?"Bunk":"Commuter"} · ${gold(rules.RELIEF.hirePrice+rules.RELIEF.dailyWage)}`,rules.RELIEF.hirePrice+rules.RELIEF.dailyWage,rules.operations.positionOpen(farm,"relief:"+field)?[]:["Open the field first"])}
   ${blocked?button("require-beds",`Open farm beds · ${farm.unlocked} / ${next.farmBeds}`):""}
   ${next?priced(farm,"upgrade",`${next.name} · ${gold(next.price)}`,next.price,blocked?[needed]:[]):""}</div>
   <p class="bakery-detail">Relief wage ${gold(rules.RELIEF.dailyWage)} per shift.</p>
   ${next?`<p class="bakery-detail">Next bunk capacity: ${bunks} → ${next.slots} people. ${needed}.</p>`:""}`;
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
  const info=mode==="house"?null:bakery.livestockInfo(farm,mode);
  inventory(info?.tier?info.spec.product:null,mode,info?.tier?(info.pen.stored||bakery.livestockCycle(farm,mode).storedYield):0);
  const nextDetails=info?renderDetails(farm):"";
  if(details.dataset.content!==nextDetails){details.dataset.content=nextDetails;details.innerHTML=nextDetails;}
  const timer=body.querySelector("[data-remaining]");
  if(timer){
   const {remaining}=bakery.livestockInfo(farm,mode);
   const label=` · ${Math.ceil(remaining/1000)}s`;
   if(timer.textContent!==label)timer.textContent=label;

  }
 }
 function open(next="house",showStaff=false){
  if(dialog.open||document.querySelector("dialog[open]"))return;
  const staffing=dialog.querySelector(".local-animal-staff");
  staffing.hidden=next==="house";staffing.open=showStaff||next!=="house"&&rules.operations.bakeryVacancy(getFarm(),"bakery:"+next);
  staffing.querySelector("[data-local-workforce]").dataset.localWorkforce=next==="house"?"":next;
  mode=next;previous="";notice.hidden=true;resetInput();
  title.textContent=mode==="house"?"🏡 Farmhouse":bakery.LIVESTOCK[mode].icon+" "+bakery.LIVESTOCK[mode].label;
  dialog.showModal();dialog.querySelector(".inventory-scroll").scrollTop=0;render();
 }
 dialog.addEventListener("click",event=>{
  const action=event.target.closest("[data-do]")?.dataset.do;
  if(action==="require-beds"){
   const next=rules.HOUSE_TIERS[getFarm().farmhouse+1];
   if(next)onRequirement({type:"beds",amount:next.farmBeds},{view:"house"},`Requires ${next.farmBeds} farm beds opened`);
   return;
  }
  if(!action)return;
  const links={artisan,play:()=>play(mode),maintenance:()=>workplace(mode,"service"),standards:()=>operations("standards",mode==="coop"?"range":"dairy",mode),workers,planters,hauler,market,bakeryBook,factories,operations:()=>operations("overview"),hr:()=>operations("residents","bunk","house"),dairy:()=>open("dairy"),coop:()=>open("coop"),
   staff:()=>staff(mode==="house"?undefined:mode)};
  if(action==="close"||links[action]){
   dialog.close();links[action]?.();return;
  }
  const farm=getFarm(),field=getField();
  const houseActions={upgrade:rules.upgradeHouse,hire:()=>rules.housingUsed(farm)<rules.housingCapacity(farm)?rules.hireRelief(farm,field):rules.operations.recruit(farm,"relief:"+field,0,"commute"),dismiss:rules.dismissRelief};
  const animalActions={"expand-dairy":bakery.expandDairy,"expand-run":bakery.expandCoopRun,upgrade:mode==="dairy"?bakery.upgradeDairy:bakery.upgradeCoop,
   animal:bakery.buyAnimal,collect:(farm,id)=>bakery.collectAnimals(farm,id,{destination:"split",player:true})};
  const result=mode==="house"?houseActions[action](farm,field):
   action.startsWith("feed-")?(mode==="dairy"?bakery.prepareDairyFeed(farm,action.slice(5)):bakery.feedAnimals(farm,mode,action.slice(5),false,undefined,true)):animalActions[action](farm,mode);
  window.SunpatchPolish.actionFeedback(result);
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
 return {open,render,department:()=>dialog.open&&mode!=="house"?mode:"",isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchHomesteadUI={mount};
})();
