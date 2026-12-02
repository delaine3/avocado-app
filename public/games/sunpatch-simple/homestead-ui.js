/* Shared livestock controls and the farmhouse ledger. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery;
function mount({getFarm,getField,onChange,workers,planters,hauler,market,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog homestead";
 dialog.setAttribute("aria-labelledby","homesteadTitle");
 dialog.innerHTML=`<header class="bakery-heading"><h2 id="homesteadTitle"></h2><button type="button" class="secondary" data-do="close" aria-label="Close" autofocus>×</button></header>
 <div id="homesteadBody"></div><p class="bakery-notice" role="status" hidden></p>`;
 document.body.append(dialog);
 const title=dialog.querySelector("h2"),body=dialog.querySelector("#homesteadBody"),notice=dialog.querySelector("[role=status]");
 let mode="house",previous="";
 const coins=n=>n.toLocaleString()+" coins";
 const button=(action,label,disabled=false)=>`<button type="button" data-do="${action}" ${disabled?"disabled":""}>${label}</button>`;
 const progress=(value,max,label)=>`<progress value="${value}" max="${max}" aria-label="${label}"></progress>`;
 function renderLivestock(farm){
  const {spec,pen,tier,due,feedCount,limit,level}=bakery.livestockInfo(farm,mode);
  const next=spec.tiers[level+1],product=bakery.INGREDIENTS[spec.product],farmStock=farm.market.stock;
  const affordable=price=>farm.coins>=price+rules.seedReserve(farm);
  const status=!tier?"Build a home for the animals.":due?`Preparing ${product.name.toLowerCase()}`:
   pen.stored>=tier.capacity?"Storage full":"Ready for feed";
  return `<p class="bakery-band">${spec.icon} ${pen.animals}/${limit} · ${product.icon} ${pen.stored}/${tier?.capacity||0} stored</p>
   <p>${status}${due?'<span data-remaining></span>':""}</p>${due?progress(0,tier.intervalMs,"Production progress"):""}
   <div class="dialog-actions">${button("collect",`Collect ${product.icon} ${pen.stored}`,!pen.stored||(farm.bakery.pantry[spec.product]||0)>=120)}
   ${tier?spec.feed.map(crop=>button("feed-"+crop,`Feed ${rules.CROPS[crop].icon} ×${feedCount}`,!!due||pen.stored>=tier.capacity||(farmStock[crop]||0)<feedCount)).join(""):""}</div>
   ${tier?`<p class="bakery-detail">Feed comes from market stock. ${spec.feed.map(crop=>rules.CROPS[crop].icon+" "+(farmStock[crop]||0)).join(" · ")}</p>`:""}
   <div class="dialog-actions">${next?button("upgrade",`${tier?"Upgrade":"Build"} · ${coins(next.price)}`,!farm.bakery.level||!affordable(next.price)):""}
   ${tier?button("animal",`Buy ${spec.animal.toLowerCase()} · ${coins(spec.animalPrice)}`,pen.animals>=limit||!affordable(spec.animalPrice)):""}
   ${tier?button("automatic",pen.automatic?"Automation installed":`Automate · ${coins(spec.automation)}`,pen.automatic||level<2||!affordable(spec.automation)):""}</div>
   ${tier&&!pen.automatic?`<p class="bakery-detail">Automation feeds from market stock and collects into the pantry. Requires a level 2 building.</p>`:""}`;
 }
 function renderHouse(farm){
  const tier=rules.HOUSE_TIERS[farm.farmhouse],next=rules.HOUSE_TIERS[farm.farmhouse+1],field=getField(),relief=rules.reliefStatus(farm,field);
  const hired=farm.relief[field].hired,crew=farm.relief.filter(worker=>worker.hired).length;
  const day=new Date().toISOString().slice(0,10),days=[...new Set([day,...Object.keys(farm.ledger)])].sort().reverse();
  const rows=days.map(key=>{
   const {revenue=0,wages=0,expenses=0}=farm.ledger[key]||{};
   return `<tr><th scope="row">${key===day?"Today":key.slice(5)}</th><td>${revenue.toLocaleString()}</td><td>${wages.toLocaleString()}</td><td>${expenses.toLocaleString()}</td><td>${(revenue-wages-expenses).toLocaleString()}</td></tr>`;
  });
  return `<p class="bakery-band">${tier.name} · ${crew}/${tier.slots} relief bunks used</p>
   <h3>Farm ledger</h3><table class="market-stock"><caption>Daily totals in coins · UTC</caption>
   <thead><tr><th>Day</th><th>Sales</th><th>Wages</th><th>Costs</th><th>Net</th></tr></thead><tbody>${rows.join("")}</tbody></table>
   <h3>Manage workers</h3><div class="dialog-actions">${button("workers","Field worker")}${button("planters","Planter")}
   ${button("hauler","Hauler",rules.haulerStatus(farm)==="locked")}${button("market","Market attendant")}</div>
   <h3>${rules.FIELDS[field].shortName} relief hand</h3><p class="bakery-detail">${hired?(relief==="working"?"On shift":"Off shift"):"Adds another worker who waters and harvests in this field."}</p>
   <div class="dialog-actions">${hired?button("dismiss","Dismiss relief hand"):
    button("hire",`Hire · ${coins(rules.RELIEF.hirePrice+rules.RELIEF.dailyWage)}`,relief!=="available"||farm.coins<rules.RELIEF.hirePrice+rules.RELIEF.dailyWage+rules.seedReserve(farm))}
   ${next?button("upgrade",`${next.name} · ${coins(next.price)}`,farm.unlocked<next.beds||farm.coins<next.price+rules.seedReserve(farm)):""}</div>
   <p class="bakery-detail">Relief wage ${coins(rules.RELIEF.dailyWage)} per 24-hour shift.${next?` Next upgrade requires ${next.beds} beds.`:""}</p>`;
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
  if(!action)return;
  const links={workers,planters,hauler,market};
  if(action==="close"||links[action]){
   dialog.close();links[action]?.();return;
  }
  const farm=getFarm(),field=getField();
  const houseActions={upgrade:rules.upgradeHouse,hire:rules.hireRelief,dismiss:rules.dismissRelief};
  const animalActions={upgrade:mode==="dairy"?bakery.upgradeDairy:bakery.upgradeCoop,
   collect:bakery.collectAnimals,animal:bakery.buyAnimal,automatic:bakery.automateAnimals};
  const result=mode==="house"?houseActions[action](farm,field):
   action.startsWith("feed-")?bakery.feedAnimals(farm,mode,action.slice(5)):animalActions[action](farm,mode);
  notice.textContent=result.message;notice.hidden=false;
  if(result.ok){
   onChange({...result,building:mode});
   if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    notice.animate([{opacity:.55,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],250);
  }
  render();
 });
 return {open,render,isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();}};
}
window.SunpatchHomesteadUI={mount};
})();
