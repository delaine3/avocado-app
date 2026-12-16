/* Farm improvement and planting assignments for the selected field. */
(function(){
 "use strict";
 const rules=window.SunpatchSimple,market=window.SunpatchMarket,bakery=window.SunpatchBakery;
 const $=id=>document.getElementById(id);
 const coins=amount=>`${amount.toLocaleString()} gold`;

 function text(id,value){
  const element=$(id);
  if(element.textContent!==value)element.textContent=value;
 }

 function mount({getFarm,getField,onChange,openBakery,openJuicery,openSeeds,openOperations,resetInput}){
  const upgrades=$("farmUpgrades"),planter=$("planterDialog");
  const shortcuts=document.createElement("div");
  shortcuts.className="dialog-actions";
  for(const [tab,label] of [["fields","Fields & fertilizer"],["transport","Tractor & driver"]]){
   const shortcut=document.createElement("button");
   shortcut.type="button";shortcut.textContent=label;shortcut.className="secondary";
   shortcut.addEventListener("click",()=>{upgrades.close();openOperations(tab,String(field));});
   shortcuts.append(shortcut);
  }
  const late=document.createElement("section");
  let juiceryPlans;
  late.className="dialog-actions";
  for(const [label,open] of [["Juicery plans",openJuicery],["Orchard fruit licences",openSeeds]]){
   const action=document.createElement("button");
   action.type="button";action.textContent=label;
   action.addEventListener("click",()=>{upgrades.close();open();});
   if(label==="Juicery plans")juiceryPlans=action;
   late.append(action);
  }
  upgrades.querySelector("#farmUpgradeMessage").before(late,shortcuts);
  const rotation=document.createElement("button");
  rotation.type="button";rotation.className="secondary";
  const slotUpgrade=document.createElement("button");
  slotUpgrade.type="button";slotUpgrade.className="secondary";
  $("planterCrops").before(rotation,slotUpgrade);
  let field=0,choicesKey="",confirmDismiss=false,draft=[];

  function chooseField(index){field=index??getField();}
  function message(id,value){$(id).hidden=!value;text(id,value);}

  function renderUpgrades(farm){
   late.hidden=farm.unlocked<30;
   juiceryPlans.hidden=Boolean(farm.juicery.tier);
   $("openBakeryBtn").closest(".farm-upgrade-row").hidden=Boolean(farm.bakery.level);
   const andField=rules.FIELDS[field],irrigation=rules.irrigationTier(farm,field);
   const nextIrrigation=rules.nextIrrigation(farm,field);
   const broken=Boolean(farm.irrigation[field]&&rules.operations.condition(farm,"irrigation:"+field).broken);
   text("irrigationTitle",`${andField.shortName} irrigation`);
   const crops=rules.previewCrops(farm,field);
   const seconds=window.SunpatchPolish.seconds;
   const currentCrop=rules.operations.fertilizer(farm,field).remaining?farm.operations.fertilizer[field].blend||"standard":null;
   const cropBenefits=!nextIrrigation?[]:crops.flatMap(crop=>{
    const current=rules.cropPreview(farm,crop,field,currentCrop),next=rules.cropPreview(farm,crop,field,currentCrop,{irrigation:farm.irrigation[field]+1});
    return current.ms===next.ms?[]:[`${rules.CROPS[crop].name} ${seconds(current.ms)} → ${seconds(next.ms)}`];
   });
   text("irrigationCurrent",`${irrigation.name} · ${broken?"Broken · water each bed":irrigation.labor}`);
   text("irrigationNext",nextIrrigation?`${nextIrrigation.name} · ${broken?"Repair to restore irrigation benefits":nextIrrigation.labor}${cropBenefits.length?" · "+cropBenefits.join(" · "):""} · Service ${coins(rules.operations.routinePrice("irrigation",farm.irrigation[field]+1))}`:"Fully upgraded");
   text("upgradeIrrigationBtn",nextIrrigation?`Build ${nextIrrigation.name} · ${coins(nextIrrigation.price)}`:"Maxed");
   $("upgradeIrrigationBtn").disabled=!rules.canUpgradeIrrigation(farm,field);
   window.SunpatchPolish.explain($("upgradeIrrigationBtn"),farm,nextIrrigation?.price||0,nextIrrigation?[]:["Fully upgraded"]);

   const trailer=rules.nextTrailer(farm),hasTractor=rules.CARRIERS[farm.carrier].name==="Tractor";
   text("trailerCurrent",hasTractor?`${farm.trailers} / ${rules.TRAILERS.length} attached · Holds ${rules.capacity(farm)}`:"Buy a tractor to attach trailers");
   text("trailerNext",trailer?`${trailer.name} · ${rules.capacity(farm)} → ${rules.capacity(farm)+trailer.capacity} produce · Service ${coins(rules.operations.routinePrice("trailers",farm.trailers+1))}`:hasTractor?"Fully upgraded":"");
   text("buyTrailerBtn",trailer?coins(trailer.price):hasTractor?"Maxed":"Locked");
   $("buyTrailerBtn").disabled=!rules.canBuyTrailer(farm);
   window.SunpatchPolish.explain($("buyTrailerBtn"),farm,trailer?.price||0,trailer?(farm.unlocked<(trailer.beds||0)?["Open "+trailer.beds+" beds"]:[]):[hasTractor?"All trailers attached":"Select your tractor to attach trailers"]);

   const currentMarket=market.MARKET_TIERS[farm.market.tier],nextMarket=market.nextMarketUpgrade(farm);
   text("marketUpgradeCurrent",`${currentMarket.name} · ${currentMarket.orders} customer slots · ${currentMarket.storage}/item`);
   text("marketUpgradeNext",nextMarket?`${nextMarket.name} · ${currentMarket.orders} → ${nextMarket.orders} slots · ${currentMarket.storage} → ${nextMarket.storage}/item · Bulk max ${currentMarket.bulk} → ${nextMarket.bulk} · Attendant pause ${seconds(market.serviceDelay(farm))} → ${seconds(market.serviceDelay(farm,farm.market.tier+1))} · Service ${coins(rules.operations.routinePrice("market",farm.market.tier+1))}${farm.unlocked<nextMarket.beds?` · ${nextMarket.beds} beds needed`:""}`:"Fully expanded");
   text("upgradeMarketBtn",nextMarket?`Build ${nextMarket.name} · ${coins(nextMarket.price)}`:"Maxed");
   $("upgradeMarketBtn").disabled=!market.canUpgradeMarket(farm);
   window.SunpatchPolish.explain($("upgradeMarketBtn"),farm,nextMarket?.price||0,!nextMarket?["Market Hall built"]:farm.unlocked<nextMarket.beds?[`Beds ${farm.unlocked} / ${nextMarket.beds}`]:[]);

   text("bakeryUpgradeSummary",farm.bakery.level?bakery.BAKERY_TIERS[farm.bakery.level].name:`Build for ${coins(bakery.BAKERY_TIERS[1].price)}`);
   text("openBakeryBtn",farm.bakery.level?"Bakery":"Bakery plans");

  }

  function renderPlanter(farm){
   const worker=rules.PLANTERS[field],job=farm.planters[field],status=rules.planterStatus(farm,field);
   const ops=rules.operations,staffKey="planter:"+field,cover=ops.extraStaff(farm,staffKey);
    const hire=rules.planterHireQuote(farm,field);
    const name=job.hired?ops.employeeName(farm,staffKey,worker.name):"Planter vacancy";
    text("planterTitle",`${name} · ${rules.FIELDS[field].shortName}`);
    const shiftLabels={working:"On shift",training:"Training",unpaid:"Wages unpaid",offshift:"Off shift",leave:"On approved leave",rest:"Scheduled day off",commute:"Commuting",covering:"Covering another post",closed:"Closed"};
    const shift=shiftLabels[status]||"Off shift";
    text("planterShift",status==="locked"?`Available after opening ${worker.unlockAt} beds.`:
     cover?`${job.hired?"Covered shift":"Permanent post vacant"} · ${ops.employeeName(farm,staffKey,"Temporary cover",true)}: ${shift}. ${!job.hired?"You can hire a permanent planter; prepaid cover is retained.":""}`:
     job.hired?shift:"Permanent post vacant. Choose crops after hiring.");
    const wage=job.hired?ops.payInfo(farm,staffKey,worker.dailyWage).currentWage:worker.dailyWage;
    const capacity=rules.planterCapacity(farm,field),quote=rules.planterSlotQuote(farm,field);
   text("planterCosts",job.hired?`${coins(wage)} / day · ${draft.length} / ${capacity} crop slots selected · No crops pauses planting`:`${coins(hire.cost)} upfront (includes first day’s wages) · ${coins(wage)} / day thereafter`);
   slotUpgrade.hidden=!job.hired||!quote;
   if(quote){slotUpgrade.textContent=`Unlock crop slot ${quote.next} · ${coins(quote.price)}`;slotUpgrade.disabled=!quote.ok;window.SunpatchPolish.explain(slotUpgrade,farm,quote.price,quote.blockers);}
   text("hirePlanterBtn",`Hire · ${coins(worker.hirePrice+worker.dailyWage)}`);
   $("hirePlanterBtn").hidden=job.hired;
   $("hirePlanterBtn").disabled=!hire.ok;
   window.SunpatchPolish.explain($("hirePlanterBtn"),farm,hire.cost,hire.blockers);
   $("planterCrops").hidden=!job.hired;
   $("assignPlanterBtn").hidden=!job.hired;
   $("dismissPlanterBtn").hidden=!job.hired;
   text("dismissPlanterBtn",confirmDismiss?`Confirm dismissal of ${worker.name}`:"Dismiss planter");
   rotation.hidden=!job.hired||!rules.SPECIALTIES[farm.specialties[field]].crops.length;
   rotation.textContent=job.category?"Restore manual crop picks":"Rotate category crops (up to "+capacity+")";
   const unlocked=job.category?rules.categoryCrops(farm,field):Object.keys(rules.CROPS).filter(id=>rules.hasCrop(farm,id));
   const key=job.category+":"+capacity+":"+unlocked.join(",")+":"+draft.join(",");
   if(choicesKey!==key){
    choicesKey=key;
    const container=$("planterCrops"),focused=document.activeElement?.dataset.planterCrop;
    container.replaceChildren(...unlocked.map(id=>{
     const crop=rules.CROPS[id],button=document.createElement("button");
     button.type="button";button.dataset.planterCrop=id;
     button.setAttribute("aria-pressed",String(draft.includes(id)));
     button.disabled=draft.length>=capacity&&!draft.includes(id);
     const icon=window.SunpatchEstateArt.icon(id,23);if(icon)button.append(icon);
     button.append(crop.name);
     return button;
    }));
    if(focused)container.querySelector(`[data-planter-crop="${focused}"]`)?.focus({preventScroll:true});
   }
   $("assignPlanterBtn").disabled=draft.join(",")===rules.fieldPlan(farm,field).join(",");
   window.SunpatchPolish.explain($("assignPlanterBtn"),farm,0,$("assignPlanterBtn").disabled?["Crop plan unchanged"]:[]);
  }

  function render(){
   const farm=getFarm();
   if(upgrades.open)renderUpgrades(farm);
   if(planter.open)renderPlanter(farm);
  }
  function showUpgrades(index){
   chooseField(Number.isInteger(index)?index:undefined);resetInput();message("farmUpgradeMessage","");
   renderUpgrades(getFarm());upgrades.showModal();
   if(Number.isInteger(index))$("irrigationTitle").scrollIntoView({block:"nearest"});
  }
  function showPlanter(index,back){
   if(typeof back==="function")planter.addEventListener("close",()=>{
    if(!document.querySelector("dialog[open]"))back();
   },{once:true});
   chooseField(index);resetInput();confirmDismiss=false;message("planterMessage","");
   draft=[...rules.fieldPlan(getFarm(),field)];
   renderPlanter(getFarm());
   planter.showModal();render();
  }
  function act(feedback,action){
   const result=action(getFarm(),field);
   if(result.ok)onChange(result);
  window.SunpatchPolish.actionFeedback(result);
   message(feedback,result.message);render();
  }

  $("farmUpgradesBtn").addEventListener("click",showUpgrades);
  $("closeFarmUpgrades").addEventListener("click",()=>upgrades.close());
  $("upgradeIrrigationBtn").addEventListener("click",()=>act("farmUpgradeMessage",rules.upgradeIrrigation));
  $("buyTrailerBtn").addEventListener("click",()=>act("farmUpgradeMessage",rules.buyTrailer));
  $("upgradeMarketBtn").addEventListener("click",()=>act("farmUpgradeMessage",market.upgradeMarket));
  $("openFactoriesBtn").addEventListener("click",()=>{upgrades.close();openBakery("factories");});
  $("openBakeryBtn").addEventListener("click",()=>{upgrades.close();openBakery("upgrades");});
  $("closePlanter").addEventListener("click",()=>planter.close());
  $("hirePlanterBtn").addEventListener("click",()=>act("planterMessage",rules.hirePlanter));
  rotation.addEventListener("click",()=>{
   const farm=getFarm(),result=rules.useCropCategory(farm,field,!farm.planters[field].category);
   draft=[...rules.fieldPlan(farm,field)];
   message("planterMessage",result.message);
   if(result.ok)onChange();
   render();
  });
  slotUpgrade.addEventListener("click",()=>{
   const farm=getFarm(),result=rules.buyPlanterSlot(farm,field);
   if(result.ok){if(farm.planters[field].category)draft=[...rules.fieldPlan(farm,field)];onChange(result);}
   window.SunpatchPolish.actionFeedback(result);message("planterMessage",result.message);render();
  });
  $("assignPlanterBtn").addEventListener("click",()=>act("planterMessage",(farm,index)=>rules.assignPlanter(farm,index,draft)));
  $("dismissPlanterBtn").addEventListener("click",()=>{
   if(!confirmDismiss){confirmDismiss=true;render();return;}
   confirmDismiss=false;
   act("planterMessage",rules.dismissPlanter);
  });
  $("planterCrops").addEventListener("click",event=>{
   const crop=event.target.closest("[data-planter-crop]")?.dataset.planterCrop;
   if(!crop)return;
   if(draft.includes(crop))draft=draft.filter(id=>id!==crop);
   else if(draft.length<rules.planterCapacity(getFarm(),field))draft=[...draft,crop];
   render();
  });
  return {render,openUpgrades:showUpgrades,openPlanter:showPlanter,close(){if(upgrades.open)upgrades.close();if(planter.open)planter.close();},isOpen:()=>upgrades.open||planter.open};
 }
 window.SunpatchExpansionUI={mount};
})();
