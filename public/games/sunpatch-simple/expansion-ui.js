/* Farm improvement and planting assignments for the selected field. */
(function(){
 "use strict";
 const rules=window.SunpatchSimple,market=window.SunpatchMarket,bakery=window.SunpatchBakery;
 const $=id=>document.getElementById(id);
 const coins=amount=>`${amount.toLocaleString()} gold`;
 const shorter=tier=>Math.round((1-tier.rate)*100);

 function text(id,value){
  const element=$(id);
  if(element.textContent!==value)element.textContent=value;
 }

 function mount({getFarm,getField,onChange,openBakery,openOperations,resetInput}){
  const upgrades=$("farmUpgrades"),planter=$("planterDialog");
  const shortcuts=document.createElement("div");
  shortcuts.className="dialog-actions";
  for(const [tab,label] of [["fields","Fields & fertilizer"],["transport","Tractor & driver"]]){
   const shortcut=document.createElement("button");
   shortcut.type="button";shortcut.textContent=label;shortcut.className="secondary";
   shortcut.addEventListener("click",()=>{upgrades.close();openOperations(tab,String(field));});
   shortcuts.append(shortcut);
  }
  upgrades.querySelector("#farmUpgradeMessage").before(shortcuts);
  const slots=Array.from(planter.querySelectorAll("[data-planter-crop]"));
  let field=0,choicesKey="",confirmDismiss=false;

  function chooseField(index){field=index??getField();}
  function message(id,value){$(id).hidden=!value;text(id,value);}
  function selection(){return slots.map(slot=>slot.value).filter(Boolean);}

  function renderUpgrades(farm){
   const andField=rules.FIELDS[field],irrigation=rules.irrigationTier(farm,field);
   const nextIrrigation=rules.nextIrrigation(farm,field);
   text("irrigationTitle",`${andField.shortName} irrigation`);
   text("irrigationCurrent",irrigation.rate<1?`${irrigation.name} · ${shorter(irrigation)}% less growing time`:irrigation.name);
   text("irrigationNext",nextIrrigation?`${nextIrrigation.name} · ${Math.round(irrigation.rate*100)}% → ${Math.round(nextIrrigation.rate*100)}% growth time · Service ${coins(rules.operations.routinePrice("irrigation",farm.irrigation[field]+1))}`:"Fully upgraded");
   text("upgradeIrrigationBtn",nextIrrigation?coins(nextIrrigation.price):"Maxed");
   $("upgradeIrrigationBtn").disabled=!rules.canUpgradeIrrigation(farm,field);

   const trailer=rules.nextTrailer(farm),hasTractor=rules.CARRIERS[farm.carrier].name==="Tractor";
   text("trailerCurrent",hasTractor?`${farm.trailers} / ${rules.TRAILERS.length} attached · Holds ${rules.capacity(farm)}`:"Buy a tractor to attach trailers");
   text("trailerNext",trailer?`${trailer.name} · ${rules.capacity(farm)} → ${rules.capacity(farm)+trailer.capacity} produce · Service ${coins(rules.operations.routinePrice("trailers",farm.trailers+1))}`:hasTractor?"Fully upgraded":"36 → 54 → 78 → 108 produce");
   text("buyTrailerBtn",trailer?coins(trailer.price):hasTractor?"Maxed":"Locked");
   $("buyTrailerBtn").disabled=!rules.canBuyTrailer(farm);

   const currentMarket=market.MARKET_TIERS[farm.market.tier],nextMarket=market.nextMarketUpgrade(farm);
   text("marketUpgradeCurrent",`${currentMarket.name} · ${currentMarket.orders} customer slots`);
   text("marketUpgradeNext",nextMarket?`${nextMarket.name} · ${currentMarket.orders} → ${nextMarket.orders} slots · Service ${coins(rules.operations.routinePrice("market",farm.market.tier+1))}${farm.unlocked<nextMarket.beds?` · ${nextMarket.beds} beds needed`:""}`:"Fully expanded");
   text("upgradeMarketBtn",nextMarket?coins(nextMarket.price):"Maxed");
   $("upgradeMarketBtn").disabled=!market.canUpgradeMarket(farm);

   text("bakeryUpgradeSummary",farm.bakery.level?bakery.BAKERY_TIERS[farm.bakery.level].name:`Build for ${coins(bakery.BAKERY_TIERS[1].price)}`);
   text("openBakeryBtn",farm.bakery.level?"Bakery":"Bakery plans");
   const worker=rules.PLANTERS[field],status=rules.planterStatus(farm,field);
   text("planterUpgradeTitle",`${andField.shortName} planter`);
   text("planterUpgradeSummary",status==="locked"?`Available at ${worker.unlockAt} beds`:
    farm.planters[field].hired?`${worker.name} · ${status==="working"?"On shift":"Off shift"}`:`${worker.name} · ${coins(worker.dailyWage)} per day`);
   text("openPlanterBtn",farm.planters[field].hired?"Manage planter":"Hire planter");
  }

  function renderPlanter(farm){
   const worker=rules.PLANTERS[field],job=farm.planters[field],status=rules.planterStatus(farm,field);
   text("planterTitle",`${worker.name} · ${rules.FIELDS[field].shortName}`);
   text("planterShift",status==="locked"?`Available after opening ${worker.unlockAt} beds.`:
    status==="training"?"Training":status==="unpaid"?"Off shift":status==="working"?"On shift":"Choose crops after hiring.");
   const wage=rules.operations.payInfo(farm,"planter:"+field,worker.dailyWage).currentWage;
   text("planterCosts",job.hired?`${coins(wage)} / day · Choose 1–3 crops`:`${coins(worker.hirePrice+worker.dailyWage)} to hire · ${coins(wage)} / day`);
   text("hirePlanterBtn",`Hire · ${coins(worker.hirePrice+worker.dailyWage)}`);
   $("hirePlanterBtn").hidden=job.hired;
   $("hirePlanterBtn").disabled=!rules.canHirePlanter(farm,field);
   $("planterCrops").hidden=!job.hired;
   $("assignPlanterBtn").hidden=!job.hired;
   $("dismissPlanterBtn").hidden=!job.hired;
   text("dismissPlanterBtn",confirmDismiss?`Confirm dismissal of ${worker.name}`:"Dismiss planter");
   const unlocked=Object.keys(rules.CROPS).filter(id=>rules.hasCrop(farm,id));
   if(choicesKey!==unlocked.join(",")){
    const picked=slots.map(slot=>slot.value);
    choicesKey=unlocked.join(",");
    slots.forEach((slot,index)=>{
     slot.replaceChildren(new Option("No crop",""),...unlocked.map(id=>{
      const crop=rules.CROPS[id];
      return new Option(`${crop.icon} ${crop.name}`,id);
     }));
     slot.value=unlocked.includes(picked[index])?picked[index]:"";
    });
   }
   const chosen=selection();
   slots.forEach(slot=>Array.from(slot.options).forEach(option=>{
    option.disabled=Boolean(option.value&&option.value!==slot.value&&chosen.includes(option.value));
   }));
   $("assignPlanterBtn").disabled=chosen.join(",")===job.crops.join(",");
  }

  function render(){
   const farm=getFarm();
   if(upgrades.open)renderUpgrades(farm);
   if(planter.open)renderPlanter(farm);
  }
  function showUpgrades(){
   chooseField();resetInput();message("farmUpgradeMessage","");
   renderUpgrades(getFarm());upgrades.showModal();
  }
  function showPlanter(index){
   chooseField(index);resetInput();confirmDismiss=false;message("planterMessage","");
   renderPlanter(getFarm());
   const saved=getFarm().planters[field].crops;
   slots.forEach((slot,i)=>{slot.value=saved[i]||"";});
   planter.showModal();render();
  }
  function act(feedback,action){
   const result=action(getFarm(),field);
   if(result.ok)onChange(result);
   message(feedback,result.message);render();
  }

  $("farmUpgradesBtn").addEventListener("click",showUpgrades);
  $("closeFarmUpgrades").addEventListener("click",()=>upgrades.close());
  $("upgradeIrrigationBtn").addEventListener("click",()=>act("farmUpgradeMessage",rules.upgradeIrrigation));
  $("buyTrailerBtn").addEventListener("click",()=>act("farmUpgradeMessage",rules.buyTrailer));
  $("upgradeMarketBtn").addEventListener("click",()=>act("farmUpgradeMessage",market.upgradeMarket));
  $("openFactoriesBtn").addEventListener("click",()=>{upgrades.close();openBakery("factories");});
  $("openBakeryBtn").addEventListener("click",()=>{upgrades.close();openBakery("upgrades");});
  $("openPlanterBtn").addEventListener("click",()=>{upgrades.close();showPlanter(field);});
  $("closePlanter").addEventListener("click",()=>planter.close());
  $("hirePlanterBtn").addEventListener("click",()=>act("planterMessage",rules.hirePlanter));
  $("assignPlanterBtn").addEventListener("click",()=>act("planterMessage",(farm,index)=>rules.assignPlanter(farm,index,selection())));
  $("dismissPlanterBtn").addEventListener("click",()=>{
   if(!confirmDismiss){confirmDismiss=true;render();return;}
   confirmDismiss=false;
   act("planterMessage",rules.dismissPlanter);
  });
  slots.forEach(slot=>slot.addEventListener("change",render));
  return {render,openPlanter:showPlanter,close(){if(upgrades.open)upgrades.close();if(planter.open)planter.close();},isOpen:()=>upgrades.open||planter.open};
 }
 window.SunpatchExpansionUI={mount};
})();
