/* Sunpatch Farm • simple illustrated Phaser experience.  No real AvoLog data. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const managed=new URLSearchParams(location.search).get("managed")==="1"&&window.parent!==window;
let managedRun=null,gameStarted=false,gameReady=false,gameFailed=false;
let contextLostAt=0,contextWatch;
let renderStage="Load game scripts",rendererType="Not initialized",renderDiagnostic=null,startManaged;
function reportRender(type,detail={}){
 if(managedRun)window.parent.postMessage({type,run:managedRun,...detail},location.origin);
}
function stage(name){
 renderStage=name;
 if(!gameReady)reportRender("AVO_FARM_RENDER_STAGE",{stage:name,renderer:rendererType});
}
function setRenderer(game){
 rendererType=game.renderer?.type===Phaser.CANVAS?"Canvas":game.renderer?.type===Phaser.WEBGL?"WebGL":rendererType;
}
function renderFailure(error,reason="runtime"){
 if(gameFailed)return;
 gameFailed=true;
 const trace=window.SunpatchRenderDiagnostics?.describe(error,renderStage,rendererType)||
  "Stage · "+renderStage+"\nRenderer · "+rendererType;
 renderDiagnostic={reason,trace};
 console.error("Sunpatch could not render the farm.\n"+trace);
 $("loading").style.display="none";$("fatal").style.display="flex";
 $("fatalText").textContent=managed?"The farm could not render. Use Farm Settings above the game.":"The farm could not render.";
 $("renderTrace").textContent=trace;$("renderDetails").hidden=false;
 reportRender("AVO_FARM_RENDER_FAILED",renderDiagnostic);
}
window.addEventListener("error",event=>{
 // Willow Lane is optional, including its independently loaded script.
 if(event.error&&!/\/neighborhood-scene\.js(?:[?#]|$)/.test(event.filename))renderFailure(event.error);
});
if(managed)window.addEventListener("message",event=>{
 if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=="AVO_FARM_LOAD_SAVE"||
    typeof event.data.run!=="string"||gameStarted)return;
 managedRun=event.data.run;
 if(renderDiagnostic)reportRender("AVO_FARM_RENDER_FAILED",renderDiagnostic);
 else startManaged(event.data.text,event.data.canvas===true);
});
const rules=window.SunpatchSimple;
const ops=rules?.operations,business=rules?.business,production=rules?.production;
const marketRules=window.SunpatchMarket;
const bakeryRules=window.SunpatchBakery;
const expansionScene=window.SunpatchExpansionScene;
const estateArt=window.SunpatchEstateArt;
const guideDialog=$("guide");
const settingsDialog=$("settings");
const resetDialog=$("resetFarm");
const workerDialog=$("workers");
const crateDialog=$("fieldCrate");
const haulerDialog=$("hauler");
const seedDialog=$("seedLicenses");
if(!window.Phaser||!rules?.neighborhood||!marketRules||!bakeryRules||!expansionScene||!estateArt||!window.SunpatchExpansionUI||!window.SunpatchHomesteadUI||!window.SunpatchBakeryUI||!window.SunpatchKitchen||!window.SunpatchOperationsUI||!window.SunpatchBusinessUI||!window.SunpatchProductionUI||!window.SunpatchWorkers||!window.SunpatchMarketUI||!window.SunpatchMarketScene){
 renderFailure(new Error("Game files did not load."),"asset");return;
}
const FARM_WIDTH=rules.FIELDS.at(-1).offsetX+1400,FARM_HEIGHT=1440,H=1630,S=rules.PLOTS,STAGE=$("stage");
const FARM_START={x:540,y:958};
const RESTAURANT={
 // Meadow immediately south of Clover Grove.
 x:510,y:1545,approach:{x:510,y:1574},
 hit:{left:399,right:621,top:1401,bottom:1550},
 footprint:{left:418,right:602,top:1466,bottom:1550},
 gate:{left:620,right:710}
};
const MARKET={
 x:1172,y:493,approach:{x:1088,y:550},alternate:{x:1118,y:556},
 hit:{left:1045,right:1320,top:244,bottom:574}
};
const FIELD_TRANSIT=[
 {bay:{x:570,y:599},gate:{x:510,y:623},lane:{x:630,y:553}},
 {bay:{x:505,y:984},gate:{x:553,y:989},lane:{x:511,y:970}},
 {bay:{x:1790,y:620},gate:{x:1835,y:608},lane:{x:1780,y:588}},
 {bay:{x:1780,y:984},gate:{x:1830,y:982},lane:{x:1768,y:986}},
 ...rules.FIELDS.slice(4).map(({offsetX,offsetY})=>({
  bay:{x:offsetX+493,y:offsetY+606},
  gate:{x:offsetX+550,y:offsetY+611},
  lane:{x:offsetX+461,y:offsetY+576}
 }))
];
const MARKET_VEHICLE_BAY={x:1010,y:583};
const UPGRADE={
 x:450,y:585,approach:{x:487,y:633},alternate:{x:440,y:654},
 hit:{left:365,right:519,top:480,bottom:620}
};
const BED_WIDTH=180,BED_HEIGHT=122,BED_FRONT=40;
const CROP_GROUND=175/192;
const MOTION=window.matchMedia("(prefers-reduced-motion: reduce)");
const polish=window.SunpatchPolish;
const LABEL_FONT="Trebuchet MS,system-ui,sans-serif";
const SPRITES="/games/sunpatch-simple/sprites/";
// The new atlas frames share fixed contact rows for boots and stall bases.
const FARMER_GROUND=262/272;
const STALL_GROUND=297/320;
const VENDOR_GROUND=301/320;
const FARMER_SCALE=.465;
const CARRY_FRAME_PADDING=6;
const CARRIER_ART=["hands","basket","large-basket","wheelbarrow","tractor"];
// Fractional coordinates in the empty artwork: center, front lip, width, stack height.
const CARGO_SPOTS={
 wheelbarrow:{park:[.65,.315,.50,.43],front:[.69,.734,.48,.23],side:[.753,.621,.37,.23],back:[.772,.537,.43,.20]},
 tractor:{park:[.195,.374,.325,.29],front:[.195,.426,.31,.22],side:[.195,.543,.325,.26],back:[.217,.650,.40,.21]}
};
const storage={
 get(k){try{return localStorage.getItem(k)}catch{return null}},
 set(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}}
};
const saver=$("batterySaver"),saverKey="sunpatch-battery-saver";
saver.checked=storage.get(saverKey)==="1";
saver.addEventListener("change",()=>storage.set(saverKey,saver.checked?"1":"0"));

const visualLifecycle=window.SunpatchVisualLifecycle.create();
// Counters contain no save data and add no timers or logging.
window.SunpatchPerformance=Object.freeze({snapshot:()=>visualLifecycle.snapshot()});

// Phaser binds step after postBoot. Keep its input, scene and renderer lifecycle
// together and pass through elapsed time from frames we didn't draw.
function paceFarm(game){
 const step=game.step.bind(game);
 let elapsed=0,activeUntil=0,credit=0,nextBackdrop=0;
 const controller=new AbortController(),{signal}=controller;
 game.events.once(Phaser.Core.Events.DESTROY,()=>controller.abort());
 const wake=()=>{activeUntil=performance.now()+1500;};
 for(const event of ["pointerdown","pointermove","keydown","wheel"])
  window.addEventListener(event,wake,{passive:true,signal});
 document.addEventListener("visibilitychange",()=>{
  elapsed=credit=0;if(scene)scene.economyTime=undefined;
  wake();document.documentElement.toggleAttribute("data-sunpatch-tab-hidden",document.hidden);
  if(document.hidden)visualLifecycle.sync({hidden:true});
 },{signal});
 game.step=(time,delta)=>{
  if(game.pendingDestroy)return step(time,delta);
  if(document.hidden||gameFailed){if(document.hidden)visualLifecycle.hiddenStep();elapsed=credit=0;return;}
  const covered=gameReady&&mapCovered();
  const backdrop=gameReady&&!covered&&modalOpen()&&!marketUI.atCounter();
  const idle=!scene?.isWalking&&!scene?.destination&&!scene?.pointerDrag&&
   (performance.now()>activeUntil||productionRoom.isOpen());
  const interval=1000/30;
  elapsed+=delta;
  if(gameReady&&(saver.checked||idle||covered||backdrop)){
   // Carry fractional frames on displays whose refresh rate isn't a multiple of 30.
   if(elapsed+credit<interval-.5)return;
   credit=Math.max(0,Math.min(interval/2,credit+elapsed-interval));
  }else credit=0;
  // Keep the economy clock separate from the bounded player movement step.
  const dt=Math.min(elapsed,250);
  elapsed-=dt;
  // Keep stepping the simulation while the map is covered. A visible backdrop
  // only needs occasional redraws while its decorative motion is paused.
  if((covered||backdrop&&time<nextBackdrop)&&typeof game.headlessStep==="function"){
   visualLifecycle.headlessStep();game.headlessStep(time,dt);
  }else{
   nextBackdrop=backdrop?time+250:0;
   step(time,dt);
  }
 };
}
let key="avolog-sunpatch-simple-guest-v1",state=rules.initial(),scene=null;
let feedbackTimer=0,uiClock=0,resetId,selectedCrop="carrot";
let dialogField=0,confirmDismiss=false;
const fieldButtons=["starterFieldBtn","southFieldBtn","eastFieldBtn","southeastFieldBtn"];
const fieldRail=document.createElement("div");
fieldRail.id="fieldRail";
$("fieldNav").prepend(fieldRail);
fieldButtons.forEach(id=>fieldRail.append($(id)));
for(let i=fieldButtons.length;i<rules.FIELDS.length;i++){
 const button=document.createElement("button");
 button.type="button";button.id="estateFieldBtn"+i;button.hidden=true;
 fieldRail.append(button);
 fieldButtons.push(button.id);
}
const cropOrder=Object.keys(rules.CROPS).sort((a,b)=>rules.CROPS[a].unlockAt-rules.CROPS[b].unlockAt);
const seedSelect=$("seedSelect");
const {cropTexture,produceFrame}=estateArt;
const rentalAlert=document.createElement("dialog");
rentalAlert.className="farm-dialog tractor-rental-alert";
rentalAlert.setAttribute("aria-labelledby","rentalAlertTitle");
rentalAlert.innerHTML=`<header class="sunpatch-chrome" data-dialog-chrome><div class="sunpatch-dialog-bar">
 <button type="button" data-rental-dismiss aria-label="Close contractor notice">×</button><h2 id="rentalAlertTitle"></h2></div></header>
 <div class="dialog-scroll"><p></p><div class="dialog-actions">
 <button type="button" data-rental-action></button><button type="button" data-rental-dismiss autofocus></button></div></div>`;
document.body.append(rentalAlert);
rentalAlert.addEventListener("click",event=>{
 const control=event.target.closest("[data-rental-action],[data-rental-dismiss]");
 if(!control)return;
 rentalAlert.close();
 if(control.hasAttribute("data-rental-action"))operationsUI.open("transport");
});
const dialogs=[guideDialog,settingsDialog,resetDialog,workerDialog,crateDialog,haulerDialog,seedDialog,rentalAlert];
function notifyCollectionContract(){
 if(modalOpen()||scene?.vehicleActive||scene?.destination||scene?.pointerDrag)return;
 const notice=ops.driverNotice(state);
 if(!notice)return;
 const usage=ops.driverUsage(state),ending=notice==="warning";
 const name=ops.DRIVERS[state.operations.driver.tier]?.name||"Collection contractor";
 rentalAlert.querySelector("h2").textContent=ending?"Collection contract ending soon":"Collection contract needs renewal";
 rentalAlert.querySelector("p").textContent=ending?
  name+" has "+usage.remaining.toFixed(2)+" productive hours remaining. Extend the existing contract without losing unused time.":
  name+(usage.remaining>0?" has "+usage.remaining.toFixed(2)+" hours left, too little for another round trip. Extend to keep the unused balance.":" has used all purchased collection hours. Book more hours to resume deliveries.");
 rentalAlert.querySelector("[data-rental-action]").textContent=ending||usage.remaining>0?"Extend contract":"Renew contract";
 rentalAlert.querySelector(".dialog-actions [data-rental-dismiss]").textContent=ending?"Not now":"Dismiss";
 rentalAlert.showModal();
 ops.markDriverNotice(state,notice);save();
}
const marketUI=window.SunpatchMarketUI.mount({
 getFarm:()=>state,
 onChange(result){
  if(result.order&&result.action==="serve")scene?.customers.depart(result.order.id,false);
  if(result.earned)polish.reward(marketUI.dialog.querySelector("[data-market-action]:focus")||marketUI.dialog);
  save();renderHUD();
 },
 onGoMarket:()=>scene?.goToMarket(),onContracts:()=>operationsUI.open("contracts"),
 onStaff:()=>navigateWorkplace("market","staffing",marketUI.openStaff)
});
const groceryUI=window.SunpatchGroceryUI.mount({getFarm:()=>state,onChange(result){if(result?.message)feedback(result.message);save();renderHUD();},
 onStaff:()=>navigateWorkplace("grocery","staffing",()=>groceryUI.open())});
let returnToKitchen=false,returnFromService=false,returnFromStaff=null;
function onBakeryChange(result){
 if(result.action==="bake"||result.action==="upgradeBakery"||result.action==="tendBake")scene?.buildingEffect("bakery",result.action==="upgradeBakery"?"✨":"♨");
 if(result.order&&result.earned)scene?.bakeryCustomers?.depart(result.order.id,false);
 if(result.earned&&!kitchen.isOpen())polish.reward(document.activeElement);
 save();renderHUD();
}
const bakeryUI=window.SunpatchBakeryUI.mount({
 getFarm:()=>state,onLivestock:id=>{returnToKitchen=false;homestead.open(id);},
 onFarmhouse:()=>{returnToKitchen=false;homestead.open("house");},
 onService:id=>factoryCardRoute(id,"service"),
 onStaff:id=>factoryCardRoute(id,"staffing"),
 onRequirement:(...args)=>guided.begin(...args),
 onProduction:(id,product)=>{returnToKitchen=false;navigateWorkplace(id,"work",null,product);},onChange:onBakeryChange
});
const kitchen=window.SunpatchKitchen.mount({
 getFarm:()=>state,onChange:onBakeryChange,onRequirement:(...args)=>guided.begin(...args),
 onManage:(tab,id)=>{
  if(tab==="service"){returnFromService=true;operationsUI.open(tab,id);return;}
  if(tab==="staff"){navigateWorkplace("bakery","staffing",()=>kitchen.open());return;}
  returnToKitchen=true;bakeryUI.open(tab);
 }
});
bakeryUI.dialog.addEventListener("close",()=>{
 if(returnToKitchen){returnToKitchen=false;kitchen.open();}
});
function resetInput(){
 if(!scene)return;
 scene.pointerDrag=null;
 scene.input.keyboard?.resetKeys();
}
function openBakery(tab,id){
 resetInput();
 if(!tab&&state.bakery.level)kitchen.open();
 else bakeryUI.open(tab,id);
}
function factoryCardRoute(id,action){
 const cameFromKitchen=returnToKitchen;
 returnToKitchen=false;
 navigateWorkplace(id,action,()=>{returnToKitchen=cameFromKitchen;openBakery("factories",id);});
}
const workplaceNav=window.SunpatchWorkplaceNavigation;
function navigateWorkplace(id,action="work",back,product,directed){
 const destination=workplaceNav.workplace(id)?.[action];
 if(!destination)return false;
 const [screen,view,focus]=destination;
 switch(screen){
  case "office":
   if(back)returnFromStaff=back;
   operationsUI.open(view,focus,Boolean(back));
   break;
  case "production":
  case "production-stock":
   return productionRoom.open(view,product,directed,screen==="production-stock"?"stock":"work");
  case "bakery-factory":openBakery("factories",view);break;
  case "bakery":openBakery(view);break;
  case "juice":juiceryUI.open(view,product);break;
  case "restaurant":restaurantUI.open(view);break;
  case "grocery":groceryUI.open();break;
  case "homestead":homestead.open(view);break;
  case "market-upgrade":
   expansionUI.openUpgrades(scene?.fieldPage??0);
   $("upgradeMarketBtn").scrollIntoView({block:"nearest"});
   break;
  case "market-stock":marketUI.inspect();break;
  case "market":
   if(scene){
    if(Math.hypot(scene.heroX-MARKET.approach.x,scene.heroY-MARKET.approach.y)>136)scene.travelToField(0,true);
    scene.goToStation("cover-market",MARKET);
   }
   break;
  case "field":scene?.travelToField(view,true);break;
  case "crate":showFieldDialog(crateDialog,view??scene?.fieldPage??0);break;
  case "hauler":openHauler();break;
  default:return false;
 }
 return true;
}
const artisanUI=window.SunpatchArtisanUI.mount({
 getFarm:()=>state,resetInput,onChange(){save();renderHUD();},
 onEmployee(key,profession){
  returnFromStaff=()=>artisanUI.open(profession);
  operationsUI.open("training",key,true);
 }
});
const operationsUI=window.SunpatchOperationsUI.mount({
 onArtisan:(id,origin,target)=>artisanUI.open(id,()=>operationsUI.open(origin,target)),
 onRequirement:(...args)=>guided.begin(...args),
 getFarm:()=>state,getField:()=>scene?.fieldPage??0,resetInput,
 getManual:()=>marketUI.atCounter()?"market":kitchen.isOpen()?"bakery":productionRoom.active()||homestead.department(),
 getTransport:()=>({field:scene?.fieldPage,parkedField:scene?.vehicleField,driving:scene?.vehicleActive}),
 onVisitLane:()=>scene?.visitNeighborhood(),
 onVisitTransit:()=>{resetInput();transitUI.open();},
 onTransitOffice:()=>{resetInput();transitOffice.open();},
 onPlanter(field){
  expansionUI.openPlanter(field,()=>navigateWorkplace("field:"+field,"manage"));
 },
 onLocalOpen(site,view,id){
  const back={market:()=>marketUI.openStaff(),bakery:()=>openBakery("staff"),
   dairy:()=>homestead.open("dairy",true),coop:()=>homestead.open("coop",true)}[site];
  if(back)returnFromStaff=back;
  operationsUI.open(view,id,Boolean(back));
 },
 onChange(_result,{decision=false,staffing=false}={}){
  if(staffing){
   if(scene)scene.nextManagementCounts=0;
   save({duringInput:true});
   return;
  }
  save();
  if(decision)requestAnimationFrame(()=>{scene?.drawBeds();renderHUD();});
  else{scene?.drawBeds();renderHUD();}
 },
 onClose(){
  const back=returnFromStaff;returnFromStaff=null;
  if(back)back();
  else if(returnFromService){returnFromService=false;kitchen.open();}
 },
 onStation(id,action="work",origin){
  returnToKitchen=false;returnFromService=false;returnFromStaff=null;
  for(const dialog of document.querySelectorAll("dialog[open]"))dialog.close();
  if(id==="house"){homestead.open("house");return;}
  if(id.startsWith("civic:")){operationsUI.open("laneBuildings",id.slice(6));return;}
  if(id==="lane"){scene?.visitNeighborhood();return;}
  if(id==="bakery:processor"){openBakery("factories");return;}
  const [site,product]=id.split("|");
  const routed=navigateWorkplace(site,action===true?"stock":action===false?"work":action,null,product);
  if(!routed&&["dairy","coop"].includes(site))homestead.open(site);
  if(origin){
   const target=document.querySelector("dialog[open]");
   target?.addEventListener("close",()=>{
    if(!document.querySelector("dialog[open]"))operationsUI.open(...origin);
   },{once:true});
  }
 },
 onWorkplace(id){
  if(id.startsWith("planter:"))expansionUI.openPlanter(Number(id.split(":")[1]));
  else if(id.startsWith("bakery:"))openBakery("staff",id.split(":")[1]);
  else homestead.open(id);
 }
});
const juiceryUI=window.SunpatchJuiceryUI.mount({
 getFarm:()=>state,resetInput,onChange(){save();renderHUD();},
 onStaff:view=>navigateWorkplace("juicery","staffing",()=>juiceryUI.open(view)),
 onService:view=>navigateWorkplace("juicery","service",()=>juiceryUI.open(view)),
 onCommerce:()=>operationsUI.open("contracts"),
 onFind(id,need,product){guided.begin({type:"resource",id,from:"juice-intake",amount:need},{view:"juicery",id:product},"Juicery intake");}
});
const restaurantUI=window.SunpatchRestaurantUI.mount({
 getFarm:()=>state,resetInput,onSave:save,
 onVisibility(){/* The shared map lifecycle resolves all overlapping covers on the next update. */},
 onChange(){save();renderHUD();if(scene?.fieldPage===1)scene.fitCamera();},
 onStaff(id,view){operationsUI.open(view,id,true);returnFromStaff=()=>restaurantUI.open("staff");}
});
$("groceryBtn").addEventListener("click",()=>groceryUI.open());
$("restaurantBtn").addEventListener("click",()=>restaurantUI.open());
$("restaurantPlans").addEventListener("click",()=>{$("farmUpgrades").close();restaurantUI.open();});
const productionRoom=window.SunpatchProductionUI.mount({
 onRequirement:(...args)=>guided.begin(...args),getFarm:()=>state,resetInput,onProgress:save,onChange(){save();renderHUD();},
 // The mill covers the map. Leave the farm simulation running without drawing the covered scene.
 onGrainActive(active){
  if(!active)queueMicrotask(()=>{
   checkGraphicsRecovery();
   if(!gameFailed)renderHUD();
  });
 },
 onFinance:()=>operationsUI.open("finance"),
 onNavigate:(id,action,product,view)=>navigateWorkplace(id,action,()=>productionRoom.open(id,product,undefined,view))
});
const notices=window.SunpatchBusinessUI.mount({
 getFarm:()=>state,resetInput,onOpen:operationsUI.open,onChange(){save();scene?.drawBeds();renderHUD();}
});
const expansionUI=window.SunpatchExpansionUI.mount({
 getFarm:()=>state,getField:()=>scene?.fieldPage??0,openBakery,openJuicery:()=>juiceryUI.open("plans"),openSeeds:showSeedDialog,openOperations:operationsUI.open,resetInput,
 onChange(){save();scene?.drawBeds();renderHUD();}
});
const homestead=window.SunpatchHomesteadUI.mount({
 artisan:()=>artisanUI.open("",()=>homestead.open()),
 onRequirement:(...args)=>guided.begin(...args),
 getFarm:()=>state,getField:()=>scene?.fieldPage??0,resetInput,
 workers:()=>navigateWorkplace("field:"+(scene?.fieldPage??0),"staffing",()=>homestead.open("house")),
 planters:()=>expansionUI.openPlanter(scene.fieldPage),
 hauler:()=>{resetInput();renderHaulerDialog();$("haulerMessage").hidden=true;haulerDialog.showModal();},
 market:()=>marketUI.openStaff(),
 bakeryBook:()=>openBakery("kitchen"),
 staff:(id)=>openBakery("staff",id),
 factories:()=>openBakery("factories"),
 operations:(view,id,origin)=>{
  if(origin)returnFromStaff=()=>homestead.open(origin);
  operationsUI.open(view,id,Boolean(origin));
 },
 workplace:(id,action)=>navigateWorkplace(id,action,()=>homestead.open(id)),
 play:id=>navigateWorkplace(id),
 onChange(result){
  save();renderHUD();
  const badge={feed:"🌾",collectAnimal:result.pen==="dairy"?"🥛":"🥚",buyAnimal:"✨"}[result.action]||"✨";
  if(result.action==="feed"&&scene?.mapDrawing())scene.expansions.feed(result.pen,result.crop,scene.time.now);
  const product=result.action==="collectAnimal"?(result.pen==="dairy"?"milk":"eggs"):null;
  scene?.buildingEffect(result.building,badge,product);
 }
});
function closeGuidedView(){
 returnToKitchen=false;returnFromService=false;returnFromStaff=null;
 document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close());
}
const crateGuide=window.SunpatchGuidance.create(rules,bakeryRules);
function openHauler(){
 crateDialog.close();
 $("haulerMessage").hidden=true;
 renderHaulerDialog();
 haulerDialog.showModal();
}
function actOnCrate(step){
 if(!scene||scene.vehicleActive)return;
 if(step.view==="manage-crate-hauler"){openHauler();return;}
 crateDialog.close();
 switch(step.view){
  case "market":scene.goToMarket();break;
  case "market-stock":navigateWorkplace("market","stock");break;
  case "load-crate":scene.goToWorkerCrate(step.field,true);break;
  case "collect-crate":scene.goToWorkerCrate(step.field);break;
  case "unload-crate-vehicle":scene.goToLoad();break;
  case "repair-crate-vehicle":operationsUI.open("service","tractor");break;
  case "leave-crate":scene.travelToField(step.field);break;
 }
}
const crateActions=new Set(["market-stock","load-crate","collect-crate","unload-crate-vehicle","repair-crate-vehicle","leave-crate"]);
const guided=window.SunpatchGuidance.mount({
 getFarm:()=>state,close:closeGuidedView,onChange(){save();renderHUD();},
 canReturn:()=>!scene?.vehicleActive&&!scene?.pointerDrag&&!scene?.destination,
 contextStep(step){
  if(step.view==="crate"&&crateDialog.open&&dialogField===step.field){
   return {...crateGuide.crateStep(state,step.field,{guided:true}),reason:""};
  }
  if(step.view==="market"&&!marketRules.canAcceptDelivery(state,state.carrier===4&&ops.tractor(state).unavailable)){
   return {view:"market-stock",label:"Inspect market",reason:"No space for this delivery. Check market stock and orders.",wait:marketUI.isOpen()};
  }
  return step;
 },
 open(step){
  if(crateActions.has(step.view)){actOnCrate(step);return;}
  if(step.view==="bakery-recipe"){openBakery("kitchen",step.id);return;}
  if(step.view==="kitchen"){if(state.bakery.licenses[step.id])kitchen.open(step.id);return;}
  if(step.view==="station"){if(!navigateWorkplace(step.id,"work",null,step.product,step.destination))navigateWorkplace(step.id,"upgrade");return;}
  if(step.view==="upgrade"){
   if(!navigateWorkplace(step.id,"upgrade"))openBakery("upgrades",step.id);
   return;
  }
  if(step.view==="staff"){openBakery("staff",step.id);return;}
  if(step.view==="juicery-stock"){navigateWorkplace("juicery","stock");return;}
  if(step.view==="juicery"){juiceryUI.open("press",step.id);return;}
  if(step.view==="house"){homestead.open("house");return;}
  if(step.view==="workforce"){navigateWorkplace(step.id,"staffing");return;}
  if(step.view==="artisan"){artisanUI.open(step.id||"");return;}
  if(step.view==="office"){operationsUI.open(step.tab,step.id);return;}
  if(step.view==="supplies"){navigateWorkplace("bakery","stock");return;}
  if(step.view==="irrigation"){expansionUI.openUpgrades(step.field);return;}
  if(step.view==="seeds"){showSeedDialog();return;}
  if(step.view==="market"){scene?.goToMarket();return;}
  if(step.view==="beds"){
   const index=state.unlocked;
   if(index>=rules.TOTAL)return;
   const field=Math.floor(index/rules.STARTER_TOTAL);
   if(rules.fieldOpened(state,field))scene?.travelToField(field);
   else document.getElementById(fieldButtons[field])?.focus();
   return;
  }
  if(step.field!==undefined){
   scene?.travelToField(step.field);
   if(step.id&&rules.hasCrop(state,step.id)){selectedCrop=step.id;renderSeeds();}
   if(step.view==="crate")showFieldDialog(crateDialog,step.field);
   if(step.view==="planter")expansionUI.openPlanter(step.field);
   scene?.drawBeds();
  }
 }
});
const transitUI=window.SunpatchTransitUI.mount({
 getFarm:()=>state,
 onDispatch:capacity=>{if(rules.transit.puzzleDispatch(state,capacity)){save();renderHUD();}},
 onClose:()=>rules.transit.releasePuzzleDispatch(state)
});
const transitOffice=window.SunpatchTransitOfficeUI.mount({
 getFarm:()=>state,onChange:()=>{save();renderHUD();},
 onStaff:()=>operationsUI.open("workforce","transit")
});
function savePayload(){
 const {operations}=state,workforce=operations.workforce;
 const identities=window.SunpatchEmployeeIdentities.registry.snapshot(workforce.identities);
 return {...state,resetId,operations:{...operations,workforce:{...workforce,identities}},transit:rules.transit.snapshot(state)};
}
function mapCovered(){return transitUI.active()||transitOffice.active()||groceryUI.active()||restaurantUI.isOpen()||productionRoom.grainPlaying();}
function modalOpen(){return transitUI.active()||transitOffice.active()||groceryUI.isOpen()||restaurantUI.isOpen()||Boolean(document.querySelector(".guide-task[open]"))||dialogs.some(dialog=>dialog.open)||marketUI.isOpen()||bakeryUI.isOpen()||kitchen.isOpen()||operationsUI.isOpen()||productionRoom.isOpen()||juiceryUI.isOpen()||notices.isOpen()||expansionUI.isOpen()||homestead.isOpen()||artisanUI.isOpen();}
marketUI.dialog.addEventListener("close",()=>scene?.fitCamera());
let lastGuestText=null,lastGuestReset;
function readSaved(savedKey){
 const text=storage.get(savedKey);
 try{
  const saved=JSON.parse(text);
  lastGuestText=text;lastGuestReset=saved?.resetId;
  return saved;
 }catch{return null;}
}
let nextCheckpoint=0,checkpointTimer,checkpointRejected=false,checkpointsPaused=false;
function captureCheckpoint(force=false){
 clearTimeout(checkpointTimer);checkpointTimer=undefined;
 if(!gameReady||gameFailed||checkpointsPaused&&!force)return;
 try{
  if(!managed){
   // A delayed guest checkpoint must never overwrite a reset from another tab.
   if(storage.get(key)!==lastGuestText)readSaved(key);
   if(lastGuestReset!==resetId){
    const activeKey=key;
    queueMicrotask(()=>{if(key===activeKey)openSaved(activeKey);});
    return false;
   }
   const text=JSON.stringify(savePayload());
   if(!storage.set(key,text))return false;
   lastGuestText=text;lastGuestReset=resetId;
   if(scene)scene.daySavedAt=state.dayClock;
   return true;
  }
  const text=JSON.stringify(savePayload());
  const submit=window.parent.sunpatchCheckpoint;
  if(submit){
   if(!submit(window,managedRun,text))throw new Error("Checkpoint was rejected");
   checkpointRejected=false;
   if(scene)scene.daySavedAt=state.dayClock;
   return true;
  }
 }catch(error){
  if(!checkpointRejected&&document.visibilityState!=="hidden"){
   console.error("Sunpatch could not capture a checkpoint",error);
   feedback("Could not capture a new save. Your last complete save is still available in Settings.",5000);
   checkpointRejected=true;
  }
  return false;
 }finally{
  nextCheckpoint=performance.now()+(managed?2000:1000);
 }
}
if(managed){
 window.sunpatchCapture=()=>captureCheckpoint(true);
 window.sunpatchPauseCheckpoints=paused=>{
  checkpointsPaused=paused;
  if(paused){clearTimeout(checkpointTimer);checkpointTimer=undefined;}
 };
}
function save({duringInput=false}={}){
 if(checkpointsPaused||gameFailed)return;
 if(!gameReady){
  // Migrations requested during boot are captured once the renderer is ready.
  checkpointTimer??=setTimeout(captureCheckpoint,1000);
  return;
 }
 const remaining=nextCheckpoint-performance.now();
 if(remaining<=0&&!duringInput)captureCheckpoint();
 else checkpointTimer??=setTimeout(captureCheckpoint,Math.max(duringInput?100:0,remaining));
}
function openSaved(next){
 clearTimeout(checkpointTimer);checkpointTimer=undefined;nextCheckpoint=0;
 const raw=readSaved(next);
 const restart=next!==key||raw?.resetId!==resetId;
 if(restart){transitUI.close();transitOffice.close();groceryUI.close();}
 key=next;
 resetId=raw?.resetId;
 state=rules.normalize(raw,Date.now(),stage);
 if(raw&&Number.isInteger(raw.version)&&raw.version<state.version)save();
 $("feedback").classList.remove("show");
 if(scene){
  if(restart){
   dialogs.forEach(dialog=>{if(dialog.open)dialog.close();});
   groceryUI.close();marketUI.close();
   returnToKitchen=false;returnFromService=false;returnFromStaff=null;
   guided.reset();productionRoom.close();juiceryUI.close();notices.close();operationsUI.close();kitchen.close();kitchen.reset();bakeryUI.close();expansionUI.close();homestead.close();
   scene.restoreFarmStart();
  }
  scene.resetTransport();
  scene.crew.reset();
  scene.planters.reset();scene.relief.reset();
  scene.hauler.reset();
  scene.customers.reset();
  scene.bakeryCustomers?.reset();
  scene.marketElapsed=0;
  scene.marketSavedAt=state.market.clock;scene.daySavedAt=state.dayClock;
  scene.keepHeroOnPath();
  scene.drawHeroPose();
  scene.drawBeds();
  scene.renderHUD();
  scene.fitCamera();
 }
}
function feedback(text,duration=2000){
 $("feedback").textContent=text;$("feedback").classList.add("show");
 clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>$("feedback").classList.remove("show"),duration);
}
function newSeedMilestone(harvests){
 return cropOrder.find(id=>!rules.hasCrop(state,id)&&rules.CROPS[id].unlockAt>harvests&&rules.cropMilestoneMet(state,id));
}
function announceMilestone(id){
 const crop=rules.CROPS[id];
 feedback(`${crop.icon} ${crop.name} ready to unlock · ${crop.unlockPrice} gold`,4800);
}
function setText(id,value){
 const element=$(id);
 const text=String(value);
 if(element.textContent!==text)element.textContent=text;
}
function renderSeeds(){
 const earned=cropOrder.filter(id=>rules.hasCrop(state,id));
 const choices=earned.join(",");
 if(!earned.includes(selectedCrop))selectedCrop="carrot";
 if(seedSelect.dataset.choices!==choices){
  const options=earned.map(id=>{
   const crop=rules.CROPS[id];
   const option=new Option(crop.icon,id);
   option.setAttribute("aria-label",`${crop.name}, ${crop.seedCost} gold`);
   return option;
  });
  seedSelect.replaceChildren(...options);
  seedSelect.dataset.choices=choices;
 }
 if(seedSelect.value!==selectedCrop)seedSelect.value=selectedCrop;
 const selected=rules.CROPS[selectedCrop];
 seedSelect.title=selected.name;
 seedSelect.setAttribute("aria-label",`Choose seeds. ${selected.name}, ${selected.seedCost} gold`);
 const unowned=cropOrder.filter(id=>!rules.hasCrop(state,id));
 const available=unowned.filter(id=>rules.cropMilestoneMet(state,id));
 $("seedLicensesBtn").hidden=!available.length;
 $("seedLicensesBtn").dataset.attention=String(available.some(id=>rules.canUnlockCrop(state,id)));
 $("seedProgress").hidden=!unowned.length;
 if(available.length)setText("seedProgress",`${available.length} ${available.length===1?"crop is":"crops are"} ready to unlock.`);
 else if(unowned.length){
  const crop=rules.CROPS[unowned[0]],more=crop.unlockAt-state.harvests;
  setText("seedProgress",more<=0?"Open all 48 beds for orchard licences.":`Finish ${more} more ${more===1?"harvest":"harvests"} for ${crop.icon} ${crop.name}.`);
 }
 if(seedDialog.open)renderLicenses();
}
function renderLicenses(){
 for(const button of $("seedLicenseList").querySelectorAll("[data-crop-license]")){
  const id=button.dataset.cropLicense,crop=rules.CROPS[id],owned=rules.hasCrop(state,id);
  const eligible=rules.cropMilestoneMet(state,id),remaining=Math.max(0,crop.unlockAt-state.harvests);
  const label=owned?"Unlocked":`${crop.unlockPrice} gold`;
  if(button.textContent!==label)button.textContent=label;
  button.disabled=owned||!rules.canUnlockCrop(state,id);
  polish.explain(button,state,owned?0:crop.unlockPrice,owned?["Already unlocked"]:eligible?[]:[...(window.SunpatchJuicery.FRUIT[id]&&state.unlocked<48?["Open 48 beds"]:[]),...(remaining?[`Harvests ${state.harvests} / ${crop.unlockAt}`]:[])]);
  button.setAttribute("aria-label",owned?`${crop.name} unlocked`:`Unlock ${crop.name} for ${crop.unlockPrice} gold`);
  setText(`licenseProgress-${id}`,owned?`${crop.seedCost} gold per planting`:
   eligible?"Harvest goal reached":`${remaining} ${remaining===1?"harvest":"harvests"} to qualify`);
 }
}
function renderFieldActions(field,now=state.dayClock){
 const status=rules.fieldWorkerStatus(state,field,now),worker=rules.FIELD_WORKERS[field];
 const button=$("fieldWorkerBtn"),crate=$("fieldCrateBtn");
 button.hidden=status==="locked";
 button.dataset.attention=String(status==="available"||status==="unpaid");
 setText("fieldWorkerBtn",status==="available"?"＋":status==="unpaid"?"👤!":"👤");
 button.setAttribute("aria-label",status==="available"?`Hire worker for ${rules.FIELDS[field].name}`:
  `Manage ${worker.name} in ${rules.FIELDS[field].name}`);
 button.title=button.getAttribute("aria-label");
 const stock=rules.crateCount(state,field),capacity=rules.crateCapacity(state,field);
 crate.setAttribute("aria-label",`${rules.FIELDS[field].name} crate, ${stock} of ${capacity} produce`);
 setText("fieldCrateBtn",`📦 ${stock} / ${capacity}`);
 if(workerDialog.open)renderWorkerDialog(now);
 if(crateDialog.open)renderCrateDialog();
 if(haulerDialog.open)renderHaulerDialog(now);
}
function renderWorkerDialog(now){
 const field=dialogField,worker=rules.FIELD_WORKERS[field],status=rules.fieldWorkerStatus(state,field,now);
 const hired=state.fieldWorkers[field].hired;
 const cost=worker.hirePrice+worker.dailyWage;
 const key="field:"+field,actor=ops.workingPerson(state,key);
 const name=ops.employeeName(state,key,worker.name,true);
 setText("workersTitle",name);
 window.SunpatchEmployeeIdentities.paintPortrait($("workerPortrait"),ops.employeeVisual(name,actor.identity,state));
 setText("workerField",rules.FIELDS[field].name);
 setText("workerPay",hired?`${ops.payInfo(state,"field:"+field,worker.dailyWage).currentWage} gold per Sunpatch day`:
  `${worker.hirePrice} gold to hire · ${worker.dailyWage} gold per Sunpatch day`);
 const nextPay=state.fieldWorkers[field].paidUntil;
 const statusText=status==="working"?`On shift until the end of Day ${rules.dayNumber(Math.max(0,nextPay-1))}.`:
  status==="unpaid"?"Off shift. Wages renew once per Sunpatch day while you play.":
  `Includes this day’s wages.`;
 setText("workerStatus",statusText);
 $("hireFieldWorker").hidden=hired;
 $("hireFieldWorker").disabled=!rules.canHireFieldWorker(state,field,now);
 polish.explain($("hireFieldWorker"),state,cost,state.unlocked<worker.unlockAt?[`Beds ${state.unlocked} / ${worker.unlockAt}`]:[]);
 setText("hireFieldWorker",`Hire ${worker.name} · ${cost} gold`);
 $("dismissFieldWorker").hidden=!hired;
 setText("dismissFieldWorker",confirmDismiss?`Confirm dismissal of ${name}`:`Dismiss ${name}`);
}
function renderCrateDialog(){
 const field=dialogField,amount=rules.crateCount(state,field),capacity=rules.crateCapacity(state,field);
 const task=guided.top(),route=task&&guided.route(task.requirement);
 const following=route?.view==="crate"&&route.field===field;
 const choice=crateGuide.crateStep(state,field,{guided:following});
 setText("crateHelp",choice.reason);
 setText("crateNext",choice.label);
 $("crateNext").hidden=following;
 $("crateNext").disabled=!scene||scene.vehicleActive;
 const next=rules.nextCrateUpgrade(state,field),cargo=state.crates[field].cargo;
 setText("crateTitle",`${rules.FIELDS[field].shortName} crate`);
 setText("crateStock",`${amount} / ${capacity} produce`);
 setText("crateContents",cropOrder.filter(id=>cargo[id]).map(id=>`${rules.CROPS[id].icon} ${rules.CROPS[id].name} ×${cargo[id]}`).join(" · ")||"This crate is empty.");
 const collect=Math.min(amount,rules.harvestSpace(state));
 setText("collectBtn",collect?`Collect · ${collect}`:"Collect");
 $("collectBtn").disabled=!scene||!amount||rules.harvestSpace(state)<=0||scene.vehicleActive;
 const vehicle=rules.CARRIERS[state.carrier],transfer=rules.crateLoadAmount(state,field);
 const hasVehicle=rules.hasVehicle(state),haulStatus=rules.haulerStatus(state);
 $("loadCrateBtn").hidden=!hasVehicle;
 $("loadCrateBtn").disabled=!scene||scene.vehicleActive||!transfer;
 setText("loadCrateBtn",`Load ${vehicle.name.toLowerCase()}${transfer?` · ${transfer}`:""}`);
 $("haulerBtn").hidden=haulStatus==="locked";
 setText("haulerBtn",haulStatus==="available"?"Hire hauler":"Manage hauler");
 setText("upgradeCrateBtn",next?`${next.name||"Upgrade crate"} · ${capacity} → ${next.capacity} items · ${next.price} gold`:"Fully upgraded");
 $("upgradeCrateBtn").disabled=!next||!rules.canUpgradeCrate(state,field);
 polish.explain($("upgradeCrateBtn"),state,next?.price||0,next?(state.unlocked<(next.beds||0)?[`Beds ${state.unlocked} / ${next.beds}`]:[]):["Collection bay at maximum capacity"]);
 polish.explain($("loadCrateBtn"),state,0,rules.tractorLoadingBlocked(state)?["Tractor cannot accept new cargo"]:[]);
}
function renderHaulerDialog(now=state.dayClock){
 const {hirePrice,dailyWage}=rules.HAULER,status=rules.haulerStatus(state,now);
 const hired=state.hauler.hired;
 setText("haulerPay",state.hauler.hired?`${ops.payInfo(state,"hauler",dailyWage).currentWage} gold per Sunpatch day`:`${hirePrice} gold to hire · ${dailyWage} gold per Sunpatch day`);
 const detail=status==="working"?`On shift until the end of Day ${rules.dayNumber(Math.max(0,state.hauler.paidUntil-1))}.`:
  status==="unpaid"?"Off shift. The next shift starts when you can cover wages while playing.":
  `Includes this day’s wages.`;
 setText("haulerStatus",detail);
 $("hireHaulerBtn").hidden=hired;
 $("hireHaulerBtn").disabled=!rules.canHireHauler(state,now);
 polish.explain($("hireHaulerBtn"),state,hirePrice+dailyWage,status==="locked"?["Requires a wheelbarrow and six beds"]:[]);
 setText("hireHaulerBtn",`Hire hauler · ${hirePrice+dailyWage} gold`);
 $("dismissHaulerBtn").hidden=!hired;
}
function renderHUD(){
 uiClock=0;
 if(productionRoom.grainPlaying()){
  polish.wallet(state.coins);
  polish.showDay(state.dayClock,rules.WORKER_DAY_MS);
  return;
 }
 return ops.withRoster(state,updateHUD);
}
function updateHUD(){
 groceryUI.updateHUD();
 if(mapCovered()){
  polish.wallet(state.coins);
  polish.showDay(state.dayClock,rules.WORKER_DAY_MS);
  operationsUI.render();operationsUI.renderLocal();
  return;
 }
 $("restaurantBtn").hidden=!state.restaurant.built;
 $("restaurantPlans").hidden=true; // Standalone restaurant plans temporarily retired.
 if(scene?.mapDrawing())scene.syncRestaurantGround();
 polish.wallet(state.coins);
 const windows=polish.showDay(state.dayClock,rules.WORKER_DAY_MS);
 if(scene?.mapDrawing())scene.lightBuildings(windows);
 const hasVehicle=rules.hasVehicle(state);
 const total=rules.totalProduce(state);
 const broken=state.carrier===4&&ops.tractor(state).unavailable;
 const unloadOnly=broken||state.carrier===4&&ops.tractorRental(state)?.expired;
 setText("beds",`Beds ${state.unlocked} / ${rules.TOTAL}`);
 setText("carry",`${state.carrier?"Basket":"Produce"} ${rules.carriedCount(state)} / ${rules.carryCapacity(state)}`);
 const equipment=rules.CARRIERS[state.carrier];
 $("vehicleLoad").hidden=!hasVehicle&&!rules.loadedCount(state);
 setText("vehicleLoad",hasVehicle?`${equipment.name} ${rules.loadedCount(state)} / ${rules.capacity(state)}`:`Transport cargo ${rules.loadedCount(state)} · take to market`);
 rules.FIELDS.forEach((field,index)=>{
  const id=fieldButtons[index],button=$(id),owned=state.unlocked>field.start;
  button.hidden=index===0?state.unlocked<rules.STARTER_TOTAL:state.unlocked<field.start;
  button.disabled=!scene||scene.vehicleActive||(!owned&&!rules.canExpand(state,index));
  polish.explain(button,state,!owned?field.price:0,!owned&&state.unlocked<field.start?[`Beds ${state.unlocked} / ${field.start}`]:[]);
  button.setAttribute("aria-pressed",String(owned&&(scene?.fieldPage??0)===index));
  const fertilized=owned&&ops.fertilizer(state,index).remaining;
  const assigned=owned?rules.fieldPlan(state,index):[];
  const growing=owned?[...new Set(state.plots.slice(field.start,field.start+rules.STARTER_TOTAL)
   .filter(plot=>plot.phase!=="empty").map(plot=>plot.crop))]:[];
  const crops=assigned.length?assigned:growing;
  button.setAttribute("aria-label",owned?field.name+(crops.length?(assigned.length?", assigned ":", growing ")+crops.map(crop=>rules.CROPS[crop].name).join(", "):", no crops")+(fertilized?`, ${fertilized} fertilized cycles`:""):`Buy ${field.name} for ${field.price} gold`);
  const label=owned?field.shortName+(fertilized?" 🌿":""):`${field.shortName} · ${field.price} gold`;
  const key=label+"|"+crops.join(",")+"|"+owned;
  if(button.dataset.plan===key)return;
  button.dataset.plan=key;
  if(!owned){button.textContent=label;return;}
  const name=document.createElement("span"),plan=document.createElement("span");
  name.textContent=label;
  plan.className="field-plan";plan.setAttribute("aria-hidden","true");
  if(!crops.length)plan.textContent="–";
  for(const crop of crops){
   const icon=estateArt.icon(crop,14);if(icon)plan.append(icon);
  }
  button.replaceChildren(name,plan);
 });
 renderSeeds();
 renderFieldActions(scene?.fieldPage??0);
 const route=scene?.destination?.kind;
 const movingCargo=scene?.vehicleActive||route==="board-vehicle"||route==="load-vehicle"||route==="unload-vehicle";
 const next=rules.nextCarrier(state);
 $("loadBtn").hidden=!hasVehicle;
 $("loadBtn").disabled=!scene||movingCargo||(unloadOnly?!rules.loadedCount(state)||rules.carriedCount(state)>=rules.carryCapacity(state):!rules.canLoad(state));

 setText("loadBtn",unloadOnly?"Unload":"Load");
 $("loadBtn").setAttribute("aria-label",unloadOnly?"Unload tractor into basket":`Load ${equipment.name.toLowerCase()}`);
 $("vehicleLoad").title=state.carrier===4?(state.business.suspended.tractor?"Paused":ops.condition(state,"tractor").label):"";
 $("sellBtn").disabled=!scene||movingCargo||!total;
 $("marketViewBtn").disabled=!scene||movingCargo;
 $("sellBtn").setAttribute("aria-label",total?`Take ${total} produce to market`:"Go to market");
 $("upgradeBtn").hidden=!next;
 $("upgradeBtn").disabled=!scene||movingCargo||!rules.canUpgrade(state);
 polish.explain($("upgradeBtn"),state,next?.price||0);
 if(next){
  setText("upgradeName",next.name);
  setText("upgradePrice",`${next.price} gold`);
  $("upgradeBtn").setAttribute("aria-label",`Buy ${next.name} for ${next.price} gold. Holds ${next.capacity} produce.`);
 }
 const unavailable=rules.CARRIERS.findLastIndex((_,id)=>id>state.carrier&&rules.ownsCarrier(state,id)&&!rules.carrierUsable(state,id));
 const repair=$("transportRepair"),brokenAsset=unavailable===4?"tractor":unavailable===3?"wheelbarrow":"";
 repair.hidden=!brokenAsset;
 if(brokenAsset&&repair.dataset.asset!==brokenAsset){
  repair.dataset.asset=brokenAsset;repair.textContent="Inspect "+rules.CARRIERS[unavailable].name.toLowerCase();
 }
 setText("settingsEquipment",`${unavailable>=0?rules.CARRIERS[unavailable].name+" unavailable · Using ":""}${equipment.name} · Capacity ${rules.capacity(state)}`);
 $("bakeryBtn").hidden=state.bakery.level===0;
 if(scene?.mapDrawing())scene.updateStations();
 marketUI.render();
 bakeryUI.render();kitchen.render();
 expansionUI.render();homestead.render();operationsUI.render();productionRoom.render();juiceryUI.render();operationsUI.renderLocal();
 const coverage=ops.personalStations(state).size;
 $("neighborhoodBtn").hidden=state.unlocked<30;
 $("neighborhoodBtn").disabled=Boolean(scene?.vehicleActive);
 setText("neighborhoodBtn",scene?.laneView?"Farm fields":"Willow Lane");
 $("transitBtn").hidden=!state.neighborhood.open||!scene?.laneView;
 $("transitBtn").disabled=Boolean(scene?.vehicleActive);
 const {gaps,reports}=scene?.managementCounts()??{gaps:0,reports:0};
 const pending=ops.unreadBriefing(state,scene?.briefingItems||[]).length;
 setText("managementHud","Today"+(pending?" · "+pending:""));
 $("managementHud").setAttribute("aria-label","Management checklist · "+pending+" unread items");
 $("managementHud").disabled=Boolean(scene?.vehicleActive);
 setText("uncoveredHud","Gaps "+gaps+(reports?" · !"+reports:""));
 $("uncoveredHud").setAttribute("aria-label",gaps+" currently uncovered staff positions and "+reports+" operational alerts");
 $("uncoveredHud").disabled=Boolean(scene?.vehicleActive);
 setText("personalCoverHud","Cover "+coverage);
 polish.staffing(coverage,gaps,reports,pending);
 $("personalCoverHud").disabled=Boolean(scene?.vehicleActive);
 $("personalCoverHud").setAttribute("aria-label","Personally covering "+coverage+" stations");guided.tick();polish.wallet(state.coins);
}
function showFieldDialog(dialog,field){
 if(modalOpen()||!scene||!rules.FIELDS[field]||state.unlocked<=rules.FIELDS[field].start)return;
 dialogField=field;
 scene.pointerDrag=null;
 scene.input.keyboard?.resetKeys();
 if(dialog===workerDialog){
  confirmDismiss=false;
  $("workerMessage").hidden=true;
  renderWorkerDialog(state.dayClock);
 }else{
  $("crateMessage").hidden=true;
  renderCrateDialog();
 }
 dialog.showModal();
}
function showSeedDialog(){
 if(settingsDialog.open)settingsDialog.close();
 if(modalOpen())return;
 $("seedLicenseMessage").hidden=true;
 scene?.input.keyboard?.resetKeys();
 renderLicenses();
 seedDialog.showModal();
}
function showResult(id,result){
 polish.actionFeedback(result);
 $(id).hidden=false;
 setText(id,result.message);
 if(result.ok){save();renderHUD();}
}
$("fieldWorkerBtn").addEventListener("click",()=>showFieldDialog(workerDialog,scene?.fieldPage));
$("fieldCrateBtn").addEventListener("click",()=>showFieldDialog(crateDialog,scene?.fieldPage));
$("seedLicensesBtn").addEventListener("click",showSeedDialog);
$("manageSeedsBtn").addEventListener("click",showSeedDialog);
$("closeSeeds").addEventListener("click",()=>seedDialog.close());
$("closeCrate").addEventListener("click",()=>crateDialog.close());
$("closeWorkers").addEventListener("click",()=>workerDialog.close());
$("collectBtn").addEventListener("click",()=>{
 crateDialog.close();
 scene?.goToWorkerCrate(dialogField);
});
$("loadCrateBtn").addEventListener("click",()=>{
 crateDialog.close();
 scene?.goToWorkerCrate(dialogField,true);
});
$("haulerBtn").addEventListener("click",openHauler);
$("crateNext").addEventListener("click",()=>actOnCrate(crateGuide.crateStep(state,dialogField)));
$("closeHauler").addEventListener("click",()=>{
 haulerDialog.close();
 showFieldDialog(crateDialog,dialogField);
});
$("hireHaulerBtn").addEventListener("click",()=>showResult("haulerMessage",rules.hireHauler(state)));
$("dismissHaulerBtn").addEventListener("click",()=>showResult("haulerMessage",rules.dismissHauler(state)));
$("upgradeCrateBtn").addEventListener("click",()=>showResult("crateMessage",rules.upgradeCrate(state,dialogField)));
$("hireFieldWorker").addEventListener("click",()=>showResult("workerMessage",rules.hireFieldWorker(state,dialogField)));
$("dismissFieldWorker").addEventListener("click",()=>{
 if(!confirmDismiss){
  confirmDismiss=true;
  renderWorkerDialog(state.dayClock);
  return;
 }
 confirmDismiss=false;
 showResult("workerMessage",rules.dismissFieldWorker(state,dialogField));
});
for(const id of cropOrder){
 const crop=rules.CROPS[id];
 if(!crop.unlockPrice)continue;
 const row=document.createElement("div"),name=document.createElement("h3"),details=document.createElement("p");
 const description=document.createElement("div"),button=document.createElement("button");
 row.className="seed-license";
 name.textContent=`${crop.icon} ${crop.name}`;
 details.id=`licenseProgress-${id}`;
 button.type="button";
 button.dataset.cropLicense=id;
 button.addEventListener("click",()=>{
  const result=rules.unlockCrop(state,id);
  if(result.ok)selectedCrop=id;
  showResult("seedLicenseMessage",result);
 });
 description.append(name,details);
 row.append(description,button);
 $("seedLicenseList").append(row);
}
$("loadBtn").addEventListener("click",()=>scene?.goToLoad());
$("transportRepair").addEventListener("click",()=>operationsUI.open("service",$("transportRepair").dataset.asset));
$("manageTransport").addEventListener("click",()=>{settingsDialog.close();operationsUI.open("transport");});
$("openFarmhouse").addEventListener("click",()=>{settingsDialog.close();homestead.open();});
$("bakeryBtn").addEventListener("click",()=>openBakery());
$("fieldStaffBtn").addEventListener("click",()=>navigateWorkplace("field:"+(scene?.fieldPage??0),"staffing"));
$("personalCoverHud").addEventListener("click",()=>operationsUI.open("personal"));
$("managementHud").addEventListener("click",()=>operationsUI.open("overview"));
$("uncoveredHud").addEventListener("click",()=>operationsUI.open("gaps"));
$("neighborhoodBtn").addEventListener("click",()=>{
 if(!state.neighborhood.open){operationsUI.open("neighborhood");return;}
 if(scene?.laneView){scene.travelToField(7,true);return;}
 scene?.visitNeighborhood();
});
$("transitBtn").addEventListener("click",()=>{resetInput();transitUI.open();});
document.addEventListener("click",event=>{
 const view=event.target.closest("[data-staff-view]")?.dataset.staffView;
 if(view)operationsUI.open(view);
});
$("sellBtn").addEventListener("click",()=>scene?.goToMarket());
$("marketViewBtn").addEventListener("click",()=>scene?.inspectMarket());
$("upgradeBtn").addEventListener("click",()=>scene?.goToUpgrade());
fieldButtons.forEach((id,index)=>$(id).addEventListener("click",()=>scene?.openField(index)));
seedSelect.addEventListener("focus",()=>scene?.input.keyboard?.resetKeys());
for(const type of ["keydown","keyup"])seedSelect.addEventListener(type,event=>event.stopPropagation());
seedSelect.addEventListener("change",event=>{
 selectedCrop=event.currentTarget.value;
 scene?.drawBeds();
 renderHUD();
 const crop=rules.CROPS[selectedCrop];
 feedback(`${crop.icon} ${crop.seedCost} gold per bed`);
});
$("settingsBtn").addEventListener("click",()=>{
 if(scene){
  scene.pointerDrag=null;
  scene.input.keyboard?.resetKeys();
 }
 settingsDialog.showModal();
});
$("closeSettings").addEventListener("click",()=>settingsDialog.close());
$("helpBtn").addEventListener("click",()=>{
 settingsDialog.close();
 guideDialog.showModal();
});
$("closeGuide").addEventListener("click",()=>guideDialog.close());
$("resetBtn").hidden=managed;
$("resetBtn").addEventListener("click",()=>{
 if(managed)return;
 settingsDialog.close();
 $("resetError").hidden=true;
 resetDialog.showModal();
});
$("cancelReset").addEventListener("click",()=>resetDialog.close());
$("confirmReset").addEventListener("click",()=>{
 if(managed)return;
 const fresh={...rules.initial(),resetId:`${Date.now()}-${Math.random().toString(36).slice(2)}`};
 if(!storage.set(key,JSON.stringify(fresh))){
  const error=$("resetError");
  error.hidden=false;
  error.textContent="This browser couldn’t save the reset. Try again.";
  return;
 }
 openSaved(key);
 feedback("Your new farm is ready.");
});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&!e.repeat&&!modalOpen()&&window.parent!==window){
  window.parent.postMessage({type:"AVO_FARM_EXIT_FULLSCREEN"},location.origin);
 }
 if(e.key==="Enter"&&!e.repeat&&!modalOpen()&&document.activeElement===STAGE){
  e.preventDefault();
  scene?.workNearestBed();
 }
});
window.addEventListener("message",e=>{
 if(window.parent===window||e.source!==window.parent||e.origin!==location.origin)return;
 if(managed)return;
 if(e.data?.type!=="AVO_FARM_INIT")return;
 const id=String(e.data.accountId||"").replace(/[^a-zA-Z0-9-]/g,"").slice(0,120);
 const next=id?"avolog-sunpatch-simple-"+id+"-v1":"avolog-sunpatch-simple-guest-v1";
 if(next!==key){
  if(gameStarted)window.SunpatchEmployeeIdentities.ready.then(()=>openSaved(next));
  else key=next;
 }
});
function flushCheckpoint(){
 if(checkpointTimer!==undefined||scene&&scene.daySavedAt!==state.dayClock)captureCheckpoint();
}
window.addEventListener("pagehide",flushCheckpoint);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&!managed)flushCheckpoint();});
window.addEventListener("storage",e=>{if(!managed&&e.key===key)window.SunpatchEmployeeIdentities.ready.then(()=>openSaved(key));});
STAGE.addEventListener("contextmenu",e=>e.preventDefault());
const controlsResize=new ResizeObserver(()=>{
 const bottom=window.innerHeight-$("footer").getBoundingClientRect().top+10;
 document.body.style.setProperty("--feedback-bottom",`${bottom}px`);
 document.body.style.setProperty("--field-tools-top",`${$("fieldNav").getBoundingClientRect().bottom+5}px`);
 scene?.fitCamera();
});
for(const id of ["fieldNav","fieldTools","footer"])controlsResize.observe($(id));
class LittleFarm extends Phaser.Scene{
 constructor(){
  super({key:"LittleFarm"});
  this.heroX=FARM_START.x;this.heroY=FARM_START.y;
  this.fieldPage=0;this.laneView=false;
  this.facing="front";this.sideFlipped=false;this.isWalking=false;this.walkCycle=0;
  this.route=[];this.destination=null;this.pointerDrag=null;
  this.vehicleActive=false;this.tripDistance=0;this.vehicleField=0;this.vehicleParkedAt=FIELD_TRANSIT[0].bay;
  this.bedViews=[];this.hero=null;this.shadow=null;
  this.actionPoseUntil=0;this.tintClock=0;this.stuckTime=0;
  this.payrollAt=0;
  this.actionType=null;this.actionFacingX=0;
  this.trees=[[83,310,.9],[195,209,.63],[360,186,.88],[505,213,.71],
   [673,166,.64],[870,207,.88],[1045,157,.72],[1290,218,1.05],
   [111,982,1.05],[1305,910,1]];
 }
 restoreFarmStart(){
  this.pointerDrag=null;
  this.input.keyboard?.resetKeys();
  this.heroX=FARM_START.x;this.heroY=FARM_START.y;
  this.fieldPage=0;this.laneView=false;
  this.facing="front";this.sideFlipped=false;this.walkCycle=0;
  this.actionType=null;this.actionPoseUntil=0;
 }
 preload(){
  setRenderer(this.game);
  stage("Load textures and atlases");
  expansionScene.preload(this);
  window.SunpatchJuiceryScene.preload(this);
  estateArt.preload(this);
  this.load.image("restaurantExterior",SPRITES+"restaurant/exterior.webp");
  this.load.spritesheet("farmArt","/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.atlas("farmer",SPRITES+"farmer_frames.webp",SPRITES+"farmer_frames.json");
  for(const [id,look] of Object.entries(window.SunpatchEmployeeIdentities.installed))this.load.atlas(id,look.world,look.frames);
  this.load.atlas("workerArt",SPRITES+"worker_frames.webp",SPRITES+"worker_frames.json");
  this.load.atlas("market",SPRITES+"market_frames.webp",SPRITES+"market_frames.json");
  this.load.atlas("carry",SPRITES+"carry_frames.webp",SPRITES+"carry_frames.json");
  this.load.atlas("cropArt",SPRITES+"crop_frames.webp",SPRITES+"crop_frames.json");
  this.load.spritesheet("carrotArt","/games/sunpatch-simple/sprites/carrot_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.spritesheet("carrotRemaining","/games/sunpatch-simple/sprites/remaining_carrots.webp",{frameWidth:256,frameHeight:256});
  this.load.image("goldCoin","/games/sunpatch-simple/sprites/gold_coin.webp");
  this.load.on("loaderror",file=>{
   if(file.key.startsWith("estate-resource-")||file.key.startsWith("orchard-resource-")||["chocolate-factory-building","juicery-annex","juicery-building"].includes(file.key)){
    console.warn("Sunpatch optional artwork unavailable: "+file.key);
    return;
   }
   renderFailure(new Error("Artwork could not load: "+file.key),"asset");
  });
 }
 create(){
  if(gameFailed)return;
  scene=this;
  // Only change what the renderer submits. Movement, hit tests and the display
  // list still use the complete farm and all of its objects.
  const {worldBounds,inWorldBounds}=window.SunpatchVisualLifecycle;
  this.cameras.getVisibleChildren=(children,camera)=>{
   const viewport=worldBounds(camera,48);
   return children.filter(object=>object.willRender(camera)&&(camera.rotation||inWorldBounds(object,viewport)));
  };
  stage("Build crop textures");
  // These cells share a soil footprint. Trim every frame to the same rectangle
  // so the front rail stays put as leaves grow or individual carrots are picked.
  for(const [key,count] of [["carrotArt",4],["carrotRemaining",8]]){
   const texture=this.textures.get(key);
   for(let i=0;i<count;i++){
    const cell=texture.get(i);
    texture.add("bed-"+i,0,cell.cutX+14,cell.cutY+42,227,154);
   }
  }
  // Use the woven fronts below the painted carrots as separate basket layers.
  const carrotArt=this.textures.get("carrotArt");
  for(const [frame,source,rim] of [["small-basket-front",8,150],["large-basket-front",10,136]]){
   const cell=carrotArt.get(source);
   carrotArt.add(frame,0,cell.cutX,cell.cutY+rim,cell.cutWidth,cell.cutHeight-rim);
  }
  stage("Build farm scenery and beds");
  this.drawWorld();
  this.buildBeds();
  stage("Create farmer and vehicles");
  this.shadow=this.add.ellipse(this.heroX,this.heroY-3,56,17,0x405d2f,.25);
  this.hero=this.add.image(this.heroX,this.heroY,"farmer","front-idle")
   .setOrigin(.5,FARMER_GROUND).setScale(FARMER_SCALE).setDepth(this.heroY+9);
  this.parkedVehicle=this.add.image(0,0,"carry","wheelbarrow-park")
   .setScale(FARMER_SCALE).setVisible(false);
  this.contractVehicle=this.add.image(0,0,"carry","tractor-park").setOrigin(.5,1).setScale(.39).setTint(0xf4cd9a).setVisible(false);
  this.contractShadow=this.add.ellipse(0,0,90,14,0x405d2f,.22).setVisible(false);
  this.parkedShadow=this.add.ellipse(0,0,110,18,0x405d2f,.18).setVisible(false);
  const cargoSprites=()=>Array.from({length:3},()=>this.add.image(0,0,"carrotArt",7)
   .setOrigin(.5,.9).setVisible(false));
  this.contractCargo=cargoSprites();
  this.vehicleCargo=cargoSprites();
  this.handCargo=cargoSprites();
  this.handBasket=this.add.image(0,0,"carrotArt","small-basket-front").setOrigin(.5,0).setVisible(false);
  stage("Create workers and customers");
  this.crew=new window.SunpatchWorkers.WorkerCrew(this,(result,field,index)=>{
   save();
   this.bedsDirty=true;
   if(result.action==="harvest"&&state.plots[index].phase!=="ready"){
    const milestone=newSeedMilestone(state.harvests-1);
    if(milestone)announceMilestone(milestone);
   }
  });
  this.planters=new window.SunpatchWorkers.WorkerCrew(this,()=>{save();this.bedsDirty=true;},"plant");
  this.relief=new window.SunpatchWorkers.WorkerCrew(this,()=>{save();this.bedsDirty=true;},"relief");
  this.customers=new window.SunpatchMarketScene.CustomerLine(this);
  this.bakeryCustomers=new window.SunpatchMarketScene.CustomerLine(this,{
   entry:{x:2260,y:505},stops:[{x:2020,y:484},{x:2076,y:484},{x:2132,y:484},{x:2188,y:484},{x:2035,y:523},{x:2155,y:523}],
   catalog:bakeryRules.RECIPES
  });
  this.hauler=new window.SunpatchMarketScene.CrateHauler(this,result=>{
   save();
   feedback(`Hauler loaded ${result.count}${result.count===1?" item":" items"}`);
  });
  this.marketElapsed=0;
  this.marketSavedAt=state.market.clock;
  this.daySavedAt=state.dayClock;
  stage("Build farmhouses and production buildings");
  this.buildStations();
  this.restaurantBuilding=this.add.image(RESTAURANT.x,RESTAURANT.y,"restaurantExterior")
   .setDisplaySize(236,177).setOrigin(.5,.90).setDepth(RESTAURANT.y).setVisible(state.restaurant.built);
  this.expansions=new expansionScene.ExpansionScenery(this);
  this.estate=estateArt.create(this);
  this.juicery=window.SunpatchJuiceryScene.create(this);
  this.nightLights=Object.fromEntries(Object.entries({...expansionScene.anchors,market:MARKET}).map(([id,point])=>{
   const shade=this.add.ellipse(point.x+58,point.y+3,135,25,0x554566,.08).setDepth(point.y-2);
   const x=point.x+(id==="house"?30:id==="market"?-70:36),y=point.y-(id==="house"?71:49);
   const halo=this.add.ellipse(x,y,43,37,0xffc368).setDepth(point.y+1);
   const window=this.add.rectangle(x,y,10,13,0xffda8d).setDepth(point.y+2);
   return [id,{shade,halo,window}];
  }));

  stage("Draw restored crops");
  this.drawBeds();
  stage("Configure controls and camera");
  this.input.on("pointerdown",pointer=>{
   if(modalOpen())return;
   STAGE.focus({preventScroll:true});
   this.pointerDrag={id:pointer.id,x:pointer.x,y:pointer.y,
    moved:false,dx:0,dy:0};
  });
  this.input.on("pointermove",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id||!pointer.isDown)return;
   d.dx=pointer.x-d.x;d.dy=pointer.y-d.y;
   if(!d.moved&&Math.hypot(d.dx,d.dy)>16){
    d.moved=true;
    this.cancelWalk();
   }
  });
  this.input.on("pointerup",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id)return;
   this.pointerDrag=null;
   if(!d.moved&&!modalOpen()){
    const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
    this.onTap(p.x,p.y);
   }
  });
  this.input.on("pointerupoutside",()=>{this.pointerDrag=null;});
  this.input.on("gameout",()=>{this.pointerDrag=null;});
  this.keys=this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT");
  const fit=()=>this.fitCamera();
  const overlaySize=new ResizeObserver(fit);
  overlaySize.observe($("top"));
  overlaySize.observe($("footer"));
  if($("fieldNav"))overlaySize.observe($("fieldNav"));
  this.scale.on("resize",fit);
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
   overlaySize.disconnect();
   this.scale.off("resize",fit);
  });
  stage("Draw farmer and buildings");
  this.drawHeroPose();
  stage("Draw farm controls");
  this.renderHUD();
  stage("Position camera");
  fit();
  stage("Render first frame");
  this.game.events.once(Phaser.Core.Events.POST_RENDER,()=>{
   if(gameFailed)return;
   gameReady=true;
   if(checkpointTimer!==undefined)captureCheckpoint();
   stage("Run farm simulation");
   $("loading").style.display="none";
   reportRender("AVO_FARM_RENDER_READY");
   estateArt.loadConfectioneryGoods(this);
  });
 }
 // The scattered grass and flowers are static. Batch the painted marks from
 // a small atlas instead of triangulating hundreds of ellipses every frame.
 groundDetails(){
  const tile=16,columns=16;
  const atlas=this.detailAtlas??=this.textures.createCanvas("sunpatch-ground-marks",tile*columns,tile*16);
  const frames=this.detailFrames??=new Map(),ctx=atlas.getContext();
  const layer=this.add.blitter(0,0,atlas.key).setDepth(-6900);
  let color=0,alpha=1;
  const paint={
   layer,
   fillStyle(next,opacity=1){color=next;alpha=opacity;return paint;},
   fillCircle(x,y,r){return paint.fillEllipse(x,y,r*2,r*2);},
   fillEllipse(x,y,w,h){
    const key=[color,alpha,w,h].join(":");
    if(!frames.has(key)){
     const i=frames.size,left=i%columns*tile,top=Math.floor(i/columns)*tile;
     ctx.fillStyle="#"+color.toString(16).padStart(6,"0");
     ctx.globalAlpha=alpha;
     ctx.beginPath();ctx.ellipse(left+tile/2,top+tile/2,w/2,h/2,0,0,Math.PI*2);ctx.fill();
     atlas.add(key,0,left,top,tile,tile);
     frames.set(key,true);
    }
    layer.create(x-tile/2,y-tile/2,key);
    return paint;
   }
  };
  return paint;
 }
 stampScenery(depth,left,top,width,height,paint){
  const key="sunpatch-scenery-"+(this.sceneryTextures??=[]).length;
  const brush=this.make.graphics({add:false});
  brush.translateCanvas(-left,-top);
  paint(brush);
  brush.generateTexture(key,width,height);
  brush.destroy();
  this.sceneryTextures.push(key);
  return this.add.image(left,top,key).setOrigin(0).setDepth(depth);
 }
 drawWorld(){
  this.add.graphics().setDepth(-10000).fillStyle(0xa9cd7b).fillRect(0,0,FARM_WIDTH,H);
  const bg=this.add.graphics().setDepth(-10000);
  bg.fillStyle(0xbad98b,.85);bg.fillEllipse(490,68,1450,420);
  bg.fillStyle(0x8fb65b,.44);bg.fillEllipse(206,946,610,400);bg.fillEllipse(1320,899,540,560);
  bg.fillStyle(0xc3db89,.6);bg.fillEllipse(760,940,930,298);
  bg.fillStyle(0x83a952,.18);bg.fillRoundedRect(510,614,606,303,58);
  bg.fillStyle(0xc2d884,.52);bg.fillRoundedRect(506,607,606,300,61);

  const paintPaths=(depth,type,paths,blend)=>window.SunpatchRoadSurfaces.create(this,[{type,paths,blend}],depth).image;
  paintPaths(-7000,"estate",[
   [[346,501],[440,540],[544,558],[690,561],[850,560],[1011,549],[1128,507]],
   [[525,553],[485,679],[483,797],[526,936]],
  ]);
  this.vehicleBays=[...FIELD_TRANSIT,{bay:MARKET_VEHICLE_BAY,lane:{x:999,y:552}}].map(({bay,lane},index)=>{
   const dx=bay.x-lane.x,dy=bay.y-lane.y,length=Math.hypot(dx,dy)||1;
   const end=[bay.x+22*dx/length,bay.y+22*dy/length];
   const type=index===FIELD_TRANSIT.length?"commercial":"track";
   return paintPaths(-6995,type,[[[lane.x,lane.y],[bay.x,bay.y],end]],
    {type:"estate",from:[lane.x,lane.y],to:end}).setVisible(false);
  });

  const rand=new Phaser.Math.RandomDataGenerator(["sunpatch-small-farm"]);
  const ground=this.groundDetails();
  for(let i=0;i<170;i++){
   const x=rand.integerInRange(30,1370),y=rand.integerInRange(105,1030);
   if(x>430&&x<1135&&y>490&&y<920)continue;
   if(i%5===0){
    const petal=[0xffe595,0xfff6dd,0xf5acac][Math.floor(i/5)%3];
    ground.fillStyle(petal,.9);ground.fillCircle(x,y,3.5);ground.fillCircle(x+5,y+4,3);
    ground.fillStyle(0xe5a347);ground.fillCircle(x,y,1.3);
   }else{
    ground.fillStyle(0x648f45,.30);
    ground.fillEllipse(x,y,rand.integerInRange(3,9),3);
   }
  }

  function paintSideFence(fence,x,top,bottom){
   fence.lineStyle(8,0xd9c89b);
   fence.lineBetween(x,top,x,bottom);
   fence.lineStyle(6,0xfff4cc);
   fence.lineBetween(x-7,top+1,x-7,bottom);
   for(let y=top+1;y<bottom+10;y+=66){
    fence.fillStyle(0xfff3ce);fence.fillRoundedRect(x-10,y-16,17,31,5);
    fence.fillStyle(0xe1c998);fence.fillRoundedRect(x+3,y-13,4,28,2);
   }
  }
  const westFence=this.stampScenery(-6000,30,287,34,680,fence=>paintSideFence(fence,47,309,935));
  this.starterDetails=[bg,ground.layer,westFence];
  this.eastGateClosed=this.stampScenery(-6000,1332,287,35,680,fence=>paintSideFence(fence,1350,309,935));
  this.eastGateOpen=this.stampScenery(-6000,1332,287,35,680,fence=>{
   paintSideFence(fence,1350,309,480);paintSideFence(fence,1350,615,935);
  });
  for(const [x,y,size] of this.trees){
   this.add.ellipse(x,y-4,122*size,30*size,0x507743,.22).setDepth(y-7);
   this.add.image(x,y,"farmArt",2).setOrigin(.5,1).setDisplaySize(197*size,197*size).setDepth(y);
  }
  this.add.image(196,848,"farmArt",9).setOrigin(.5,.88).setDisplaySize(292,292).setDepth(820);
  this.add.image(338,837,"farmArt",10).setOrigin(.5,.882).setDisplaySize(147,147).setDepth(837);
  this.add.image(1234,942,"farmArt",11).setOrigin(.5,.876).setDisplaySize(171,171).setDepth(942);
  const meadow=this.add.graphics().setDepth(-9999);
  meadow.fillStyle(0x8fb65b,.48);meadow.fillEllipse(195,1244,626,345);
  meadow.fillEllipse(1350,1310,557,307);
  meadow.fillStyle(0xc9de94,.58);meadow.fillEllipse(764,1349,874,203);
  meadow.fillStyle(0x83a952,.2);meadow.fillRoundedRect(510,989,606,308,62);
  meadow.fillStyle(0xc6dc8c,.79);meadow.fillRoundedRect(505,982,607,305,60);
  const southPath=paintPaths(-6999,"track",[
   [[526,936],[485,1045],[480,1203],[551,1316],[711,1329]],
   [[551,1316],[741,1319],[933,1318],[1089,1275]],
  ],{type:"estate",from:[526,958],to:[485,1060]});
  const drawSouthFence=open=>this.stampScenery(-5980,397,1335,793,58,fence=>{
   for(const y of [1359,1368]){
    fence.lineStyle(y===1359?8:6,y===1359?0xd9c89b:0xfff4cc);
    if(open){
     fence.lineBetween(413,y,RESTAURANT.gate.left,y);
     fence.lineBetween(RESTAURANT.gate.right,y,1165,y);
    }else fence.lineBetween(413,y,1165,y);
   }
   for(const x of [...Array.from({length:12},(_,i)=>416+i*65),...(open?[RESTAURANT.gate.left,RESTAURANT.gate.right]:[])]){
    if(open&&x>RESTAURANT.gate.left-18&&x<RESTAURANT.gate.right+18&&x!==RESTAURANT.gate.left&&x!==RESTAURANT.gate.right)continue;
    fence.fillStyle(0xfff3ce);fence.fillRoundedRect(x-7,1346,15,36,5);
    fence.fillStyle(0xe1c998);fence.fillRoundedRect(x+4,1349,4,28,2);
   }
  });
  this.southFenceClosed=drawSouthFence(false);
  this.southFenceOpen=drawSouthFence(true);
  this.restaurantPath=paintPaths(-6998,"footpath",[[[665,1320],[665,1410],[665,1510],[650,1574],[510,1574]]],
   {type:"track",from:[665,1346],to:[665,1420]});
  const southGround=this.groundDetails();
  for(let i=0;i<102;i++){
   const x=rand.integerInRange(55,1342),y=rand.integerInRange(980,1370);
   if(x>435&&x<1130&&y<1360)continue;
   southGround.fillStyle(i%4===0?0xffe9a5:0x6d9849,i%4===0?.92:.39);
   if(i%4===0){
    southGround.fillCircle(x,y,4);southGround.fillCircle(x+6,y+3,2.6);
   }else southGround.fillEllipse(x,y,rand.integerInRange(3,10),3);
  }
  this.southTrees=[[117,1193,.8],[280,1086,.69],[339,1351,.93],[1177,1282,.61],[1299,1178,.84],[1311,1404,1]];
  this.southTerrain=[meadow,southPath,southGround.layer];
  this.syncRestaurantGround();
  for(const [x,y,size] of this.southTrees){
   this.southTerrain.push(
    this.add.ellipse(x,y-4,122*size,30*size,0x507743,.22).setDepth(y-7),
    this.add.image(x,y,"farmArt",2).setOrigin(.5,1).setDisplaySize(197*size,197*size).setDepth(y)
   );
  }
  this.drawEasternFields(paintPaths,paintSideFence);
  this.drawEstateFields(paintPaths,paintSideFence);
  this.detailAtlas.refresh();
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
   for(const key of this.sceneryTextures)this.textures.remove(key);
   this.sceneryTextures=[];this.textures.remove(this.detailAtlas.key);this.detailAtlas=null;this.detailFrames=null;
  });
 }
 drawEasternFields(paintPaths,paintSideFence){
  const orchard=this.add.graphics().setDepth(-9999);
  orchard.fillStyle(0xbad98b,.84);orchard.fillEllipse(2033,196,1240,427);
  orchard.fillStyle(0x8eb45b,.37);orchard.fillEllipse(2499,575,550,605);
  orchard.fillEllipse(1434,823,323,561);
  orchard.fillStyle(0x87ab54,.24);orchard.fillRoundedRect(1810,613,606,309,61);
  orchard.fillStyle(0xc2d884,.64);orchard.fillRoundedRect(1805,607,608,305,60);
  const eastPath=paintPaths(-6998,"estate",[
   [[1128,507],[1242,562],[1350,550],[1518,541],[1688,564],[1785,605]],
   [[1785,605],[1751,748],[1760,890],[1848,935],[2116,935],[2403,906],[2498,823]],
  ]);
  const eastPond=this.add.image(2452,451,"farmArt",9).setOrigin(.5,.88).setDisplaySize(272,272).setDepth(425);
  const eastBarrel=this.add.image(2571,457,"farmArt",10).setOrigin(.5,.882).setDisplaySize(127,127).setDepth(457);
  const eastCrates=this.add.image(2499,764,"farmArt",11).setOrigin(.5,.876).setDisplaySize(154,154).setDepth(764);

  const pasture=this.add.graphics().setDepth(-9998);
  pasture.fillStyle(0xc6de91,.66);pasture.fillEllipse(2045,1343,1090,313);
  pasture.fillStyle(0x8fb65b,.41);pasture.fillEllipse(1460,1328,570,247);
  pasture.fillEllipse(2621,1260,451,392);
  pasture.fillStyle(0x87ab54,.25);pasture.fillRoundedRect(1810,989,606,314,63);
  pasture.fillStyle(0xc6dc8c,.68);pasture.fillRoundedRect(1805,982,608,311,60);
  const southeastPath=paintPaths(-6999,"track",[
   [[1089,1275],[1221,1234],[1352,1158],[1491,1129],[1656,1117],[1775,1066]],
   [[1760,890],[1766,973],[1775,1066],[1755,1175],[1788,1281],[1923,1327],[2194,1327],[2411,1273]],
  ]);
  const southeastFence=this.stampScenery(-5980,1747,1335,726,58,fence=>{
   fence.lineStyle(8,0xd9c89b);
   fence.lineBetween(1762,1359,2450,1359);
   fence.lineStyle(6,0xfff4cc);
   fence.lineBetween(1762,1368,2450,1368);
   for(let x=1764;x<=2450;x+=65){
    fence.fillStyle(0xfff3ce).fillRoundedRect(x-7,1346,15,36,5);
    fence.fillStyle(0xe1c998).fillRoundedRect(x+4,1349,4,31,2);
   }
  });
  const southeastSide=this.stampScenery(-5980,2632,968,36,380,fence=>paintSideFence(fence,2650,990,1320));

  this.eastTrees=[[1499,365,.68],[1607,260,.92],[1789,223,.73],[1981,194,.89],
   [2165,262,.71],[2363,225,.91],[2562,310,.72],[2625,823,.87],[1518,899,.86]];
  this.southeastTrees=[[1488,1264,.68],[1646,1351,.93],[2492,1300,.68],[2576,1390,.94],[2608,1030,.83]];
  this.eastTerrain=[orchard,eastPath,eastPond,eastBarrel,eastCrates];
  this.southeastTerrain=[pasture,southeastPath,southeastFence,southeastSide];
  const rand=new Phaser.Math.RandomDataGenerator(["sunpatch-eastern-fields"]);
  for(const [terrain,trees,top,bottom] of [
   [this.eastTerrain,this.eastTrees,190,960],
   [this.southeastTerrain,this.southeastTrees,985,1400],
  ]){
   const details=this.groundDetails();
   for(let i=0;i<132;i++){
    const x=rand.integerInRange(1405,2661),y=rand.integerInRange(top,bottom);
    if(x>1710&&x<2455&&y>top+120)continue;
    if(i%5===0){
     details.fillStyle(i%2===0?0xffeb9d:0xf6b8ad,.9).fillCircle(x,y,3.5);
     details.fillStyle(0xfff3c9,.8).fillCircle(x+5,y+3,2.4);
    }else{
     details.fillStyle(0x648d48,.33).fillEllipse(x,y,rand.integerInRange(4,9),3);
    }
   }
   terrain.push(details.layer);
   for(const [x,y,size] of trees){
    terrain.push(
     this.add.ellipse(x,y-4,122*size,30*size,0x507743,.22).setDepth(y-7),
     this.add.image(x,y,"farmArt",2).setOrigin(.5,1).setDisplaySize(197*size,197*size).setDepth(y)
    );
   }
  }
 }
 drawEstateFields(paintPaths,paintSideFence){
  const palettes=[
   {ground:0xc4da88,shade:0xa1bf63,flowers:0xffdaa1,tint:0xe6edb0},
   {ground:0xcadd9a,shade:0x98b864,flowers:0xf5adad,tint:0xf2dcae},
   {ground:0xbdda94,shade:0x91b877,flowers:0xc3dce0,tint:0xdcf0c9},
   {ground:0xd4d898,shade:0xa7bb72,flowers:0xffbc8d,tint:0xf3d9ad}
  ];
  const rand=new Phaser.Math.RandomDataGenerator(["sunpatch-estate-fields"]);
  this.estateFields=rules.FIELDS.slice(4).map((field,i)=>{
   const {offsetX:x,offsetY:y}=field,south=y>0,palette=palettes[i%palettes.length];
   const backdrop=this.add.graphics().setDepth(-9997);
   backdrop.fillStyle(palette.ground,.62).fillEllipse(x+772,y+(south?885:550),1245,south?399:975);
   backdrop.fillStyle(palette.shade,.38).fillEllipse(x+1225,y+817,321,323);
   backdrop.fillRoundedRect(x+506,y+614,611,306,61);
   backdrop.fillStyle(palette.ground,.81).fillRoundedRect(x+514,y+622,596,290,58);
   const translate=points=>points.map(([xp,yp])=>[xp+x,yp+y]);
   const lanes=south?[
    [[461,523],[465,575],[493,606],[480,756],[520,887],[650,936],[890,938],[1095,898]]
   ]:[
    [[50,550],[235,555],[456,570],[681,559],[897,552],[1140,550],[1350,550]],
    [[456,570],[468,649],[461,782],[468,903]]
   ];
   if(south){
    // Join the two parcels just below the planted beds.
    lanes[0].unshift([468,477]);
   }else if(i===0){
    lanes.push([[-811,605],[-650,573],[-433,550],[-205,553],[50,550]]);
   }
   const road=paintPaths(-6996,south?"track":"estate",lanes.map(translate));
   const scenery=[backdrop,road];
   if(field.start===42){
    const {x:shopX,entrance}=estateArt.confectionery;
    const access=[[shopX,y+937],[shopX,y+1004],[entrance.x,entrance.y]];
    scenery.push(paintPaths(-6995,"commercial",[access],{type:"track",from:[shopX,y+960],to:access[1]}));
   }
   const details=this.groundDetails();
   for(let n=0;n<85;n++){
    const xp=rand.integerInRange(100,1297),yp=rand.integerInRange(south?575:145,994);
    if(xp>416&&xp<1170&&yp>520&&yp<929)continue;
    if(n%4===0){
     details.fillStyle(palette.flowers,.84).fillCircle(x+xp,y+yp,3.6);
     details.fillStyle(0xfff2ca,.86).fillCircle(x+xp+4,y+yp-2,2.5);
    }else details.fillStyle(0x648d48,.29).fillEllipse(x+xp,y+yp,rand.integerInRange(4,9),3);
   }
   scenery.push(details.layer);
   if(south){
    const barrier=this.stampScenery(-5980,x+409,1335,805,58,fence=>{
     for(const [offset,color,width] of [[0,0xd9c89b,8],[9,0xfff4cc,6]]){
      fence.lineStyle(width,color);
      if(field.start===42){
       const {left,right}=estateArt.confectionery.gate;
       fence.lineBetween(x+427,1359+offset,left,1359+offset).lineBetween(right,1359+offset,x+1190,1359+offset);
      }else fence.lineBetween(x+427,1359+offset,x+1190,1359+offset);
     }
     for(let xp=429;xp<=1190;xp+=65){
      const {left,right}=estateArt.confectionery.gate;
      if(field.start===42&&x+xp>left&&x+xp<right)continue;
      fence.fillStyle(0xfff3ce).fillRoundedRect(x+xp-7,1346,15,36,5);
      fence.fillStyle(0xe1c998).fillRoundedRect(x+xp+4,1349,4,31,2);
     }
    });
    scenery.push(barrier);
   }
   const landmarks=south?
    [[239,762,.91],[374,890,.72],[1191,921,.8],[1262,656,.71],[1300,991,.68]]:
    [[203,325,.84],[380,260,.75],[265,800,.79],[1267,410,.82],[1280,914,.91]];
   const trees=landmarks.map(([xp,yp,scale])=>[x+xp,y+yp,scale]);
   for(const [xp,yp,scale] of trees){
    scenery.push(
     this.add.ellipse(xp,yp-4,121*scale,29*scale,0x507743,.23).setDepth(yp-7),
     this.add.image(xp,yp,"farmArt",2).setOrigin(.5,1).setDisplaySize(197*scale,197*scale)
      .setTint(palette.tint).setDepth(yp)
    );
   }
   return {field,scenery,trees};
  });
  this.estateGates=[];
  for(let parcel=2;parcel<rules.FIELDS.length;parcel+=2){
   const x=rules.FIELDS[parcel].offsetX+1350;
   const closed=this.stampScenery(-5999,x-18,293,35,677,fence=>paintSideFence(fence,x,315,936));
   const open=this.stampScenery(-5999,x-18,293,35,677,fence=>{
    paintSideFence(fence,x,315,483);paintSideFence(fence,x,617,936);
   });
   this.estateGates.push({x,parcel,closed,open});
  }
 }
 buildBeds(){
  this.bedViews=S.map(pos=>({
   shade:this.add.graphics().setDepth(pos.y-45),
   art:this.add.image(pos.x,pos.y+BED_FRONT,"carrotArt","bed-0")
    .setOrigin(.5,1).setDisplaySize(BED_WIDTH,BED_HEIGHT).setDepth(pos.y+BED_FRONT),
   cropArt:this.add.image(pos.x,pos.y+15,"cropArt","strawberry-seed")
    .setOrigin(.5,CROP_GROUND).setScale(.49).setDepth(pos.y+BED_FRONT+1).setVisible(false),
   progress:this.add.graphics().setDepth(pos.y+BED_FRONT+1),
   marker:this.add.text(pos.x,pos.y-73,"",{
    fontFamily:LABEL_FONT,fontSize:"30px",fontStyle:"bold",
    color:"#fff9da",stroke:"#466139",strokeThickness:5,
   }).setOrigin(.5).setDepth(pos.y+BED_FRONT+2),
   priceCoin:this.add.image(pos.x-28,pos.y,"goldCoin").setDisplaySize(23,23).setDepth(pos.y+BED_FRONT+3).setVisible(false),
   count:this.add.text(pos.x+66,pos.y+21,"",{
    fontFamily:LABEL_FONT,fontSize:"25px",fontStyle:"bold",
    color:"#fff9da",stroke:"#593b24",strokeThickness:5
   }).setOrigin(.5).setDepth(pos.y+BED_FRONT+3)
  }));
 }
 syncRestaurantGround(){
  const south=rules.fieldOpened(state,1),built=state.restaurant.built;
  this.southFenceClosed?.setVisible(south&&!built);
  this.southFenceOpen?.setVisible(south&&built);
  this.restaurantPath?.setVisible(south&&built);
  this.restaurantBuilding?.setVisible(south&&built);
 }
 drawBeds(){
  if(!this.mapDrawing())return;
  this.bedCamera=window.SunpatchVisualLifecycle.cameraStamp(this.cameras.main);
  const now=Date.now();
  const [,southField,eastField,southeastField]=rules.FIELDS;
  // Phaser Graphics stores absolute drawing commands, so the camera cannot
  // infer their bounds. Cull parcel scenery while preserving the overlapping roads.
  const visible=window.SunpatchVisualLifecycle.worldBounds(this.cameras.main,240);
  const intersects=(left,top,right,bottom)=>visible.left<right&&visible.right>left&&visible.top<bottom&&visible.bottom>top;
  const parcel=(field,padding=100)=>intersects(field.offsetX-padding,field.offsetY+70,
   field.offsetX+1410+padding,field.offsetY+1080);
  const south=state.unlocked>southField.start&&parcel(southField);
  const eastOwned=state.unlocked>eastField.start;
  const east=eastOwned&&parcel(eastField,280);
  const southeast=state.unlocked>southeastField.start&&parcel(southeastField,310);
  for(const object of this.starterDetails)object.setVisible(intersects(-180,-160,1580,1180));
  for(const scenery of this.southTerrain)scenery.setVisible(south);
  this.syncRestaurantGround();
  for(const scenery of this.eastTerrain)scenery.setVisible(east);
  for(const scenery of this.southeastTerrain)scenery.setVisible(southeast);
  for(const {field,scenery} of this.estateFields){
   const inView=state.unlocked>field.start&&parcel(field,field.start===24?815:180);
   for(const object of scenery)object.setVisible(inView);
  }
  for(const {x,parcel,closed,open} of this.estateGates){
   const inView=intersects(x-22,292,x+22,955);
   closed.setVisible(inView&&rules.fieldOpened(state,parcel)&&!rules.fieldOpened(state,parcel+2));
   open.setVisible(inView&&rules.fieldOpened(state,parcel+2));
  }
  const eastGate=intersects(1325,292,1372,955);
  this.eastGateClosed.setVisible(eastGate&&!eastOwned);
  this.eastGateOpen.setVisible(eastGate&&eastOwned);
  const unlockCost=rules.nextCost(state);
  this.bedViews.forEach(({shade,art,cropArt,progress,marker,count,priceCoin},i)=>{
   const {x,y}=S[i],plot=state.plots[i];
   const visible=this.visualAt(x,y,300);
   if(!visible){
    if(shade.visible)for(const object of [shade,art,cropArt,progress,marker,count,priceCoin])object.setVisible(false);
    return;
   }
   shade.setVisible(true);progress.setVisible(true);
   const open=i<state.unlocked;
   const cultivation=state.cultivation[Math.floor(i/rules.STARTER_TOTAL)];
   art.setTint(cultivation>=4?0xe4efae:cultivation>=2?0xf4dfb9:0xffffff);
   const next=i===state.unlocked&&i%rules.STARTER_TOTAL!==0;
   const planted=open&&plot.phase==="planted";
   const growing=open&&plot.phase==="growing",ready=open&&plot.phase==="ready";
   const duration=rules.growthDuration(plot,state,Math.floor(i/rules.STARTER_TOTAL));
   const ratio=growing?Phaser.Math.Clamp((now-plot.wateredAt)/duration,0,1):0;
   const orchard=Object.hasOwn(window.SunpatchJuicery.FRUIT,plot.crop);
   const visualBlock=orchard||state.specialties[Math.floor(i/rules.STARTER_TOTAL)]==="orchard"&&plot.phase==="empty";
   const specialty=plot.crop!=="carrot"&&Boolean(rules.CROPS[plot.crop]);
   const frame=specialty?0:ready?Math.min(8,plot.remaining)-1:growing?(ratio<.53?2:3):planted?1:0;
   art.setVisible(!visualBlock&&(open||next)).setAlpha(open?1:unlockCost!==null?.7:.39);
   if(open||next)art.setTexture(ready&&!specialty?"carrotRemaining":"carrotArt","bed-"+frame);
   cropArt.setVisible(visualBlock?open:specialty&&(planted||growing||ready));
   if(cropArt.visible){
    if(visualBlock){
     const texture=window.SunpatchJuiceryScene.blockTexture(this,orchard?plot.crop:"grape",plot.phase,cultivation,ratio,orchard&&(plot.waitingRegrowth||plot.regrows<rules.CROPS[plot.crop].regrows));
     cropArt.setTexture(texture).setPosition(x,y+8).setOrigin(.5).setDisplaySize(176,110);
    }else {
     const stage=ready?"ripe":growing?"growing":"seed";
     cropArt.setTexture(cropTexture(plot.crop),plot.crop+"-"+stage).setPosition(x,y+15).setOrigin(.5,CROP_GROUND).setScale(.49);
    }
   }
   shade.clear();
   progress.clear();
   if(open||next){
    shade.fillStyle(0x4d5831,.2);
    shade.fillEllipse(x+2,y+14,179,75);
    const requirement=guided.top()?.requirement;
    if(requirement?.type==="resource"&&requirement.from==="market"&&plot.crop===requirement.id&&plot.phase!=="empty"){
     shade.lineStyle(5,0xffe975).strokeRoundedRect(x-91,y-53,182,104,14);
    }
   }
   if(growing){
    progress.fillStyle(0x436335,.8);progress.fillRoundedRect(x-40,y+46,80,8,4);
    progress.fillStyle(0xf6dd83);progress.fillRoundedRect(x-39,y+47,78*ratio,6,3);
   }
   const markerText=next?(unlockCost===null?"＋":unlockCost.toLocaleString()):
    growing?Math.max(1,Math.ceil((1-ratio)*duration/1000))+"s":planted?"💧":"";
   marker.setText(markerText).setVisible(Boolean(markerText)).setY(next?y:y-74);
   const priced=next&&unlockCost!==null;
   marker.setX(priced?x+11:x);
   priceCoin.setVisible(priced);
   if(priced)priceCoin.setX(marker.x-marker.width/2-15);
   count.setText(ready?String(plot.remaining):"").setVisible(ready);
  });
 }
 renderHUD(){renderHUD();}
 viewField(page){
  const field=rules.FIELDS[page];
  if(!field||state.unlocked<=field.start)return;
  if(this.fieldPage===page)return;
  this.fieldPage=page;
  this.renderHUD();
  $(fieldButtons[page]).scrollIntoView({block:"nearest",inline:"nearest"});
  this.fitCamera();
 }
 travelToField(page,returnFromMarket=false){
  const marketReturn=returnFromMarket&&this.vehicleParkedAt===MARKET_VEHICLE_BAY;
  if(!rules.fieldOpened(state,page)||this.vehicleActive||(this.fieldPage===page&&!marketReturn&&!this.laneView))return;
  const fromLane=this.laneView;
  this.laneView=false;
  const {bay,gate}=FIELD_TRANSIT[page];
  this.cancelWalk();
  this.pointerDrag=null;
  this.input.keyboard?.resetKeys();
  this.heroX=gate.x;this.heroY=gate.y;
  if(!(state.carrier===4&&ops.tractor(state).unavailable)){
   if(ops.recordTrip(state,Math.hypot(this.vehicleParkedAt.x-bay.x,this.vehicleParkedAt.y-bay.y)))save();
   this.vehicleField=page;this.vehicleParkedAt=bay;
  }
  this.facing="front";this.sideFlipped=false;
  this.actionType=null;this.actionPoseUntil=0;
  this.keepHeroOnPath();
  this.viewField(page);
  if(fromLane){this.fitCamera();this.renderHUD();}
  this.drawHeroPose();
 }
 openField(page){
  const field=rules.FIELDS[page];
  if(!field||this.vehicleActive)return;
  if(state.unlocked>field.start){this.travelToField(page,true);return;}
  const result=rules.expand(state,page);
  feedback(result.message);
  if(!result.ok)return;
  save();
  this.drawBeds();
  this.travelToField(page);
  const {gate}=FIELD_TRANSIT[page];
  if(!MOTION.matches)this.burst(gate.x,gate.y-36,"✦");
 }
 visitNeighborhood(){
  if(!state.neighborhood.open||this.vehicleActive)return;
  if(!this.ensureNeighborhood()){
   feedback("Willow Lane artwork is unavailable. You can keep farming or reload to try again.");
   return;
  }
  const laneArt=window.SunpatchNeighborhoodScene;
  resetInput();this.cancelWalk();
  if(this.heroX<laneArt.START)this.travelToField(7,true);
  this.laneView=true;this.fitCamera();this.renderHUD();
  if(this.heroX<laneArt.START){
   const point=laneArt.entrance,route=this.safePath(point);
   if(route?.length)this.startRoute({kind:"lane-approach"},{route,point});
   else feedback("Follow the road east from Sunset Ridge to Willow Lane.");
  }
 }
 // Keep the farm playable while the optional neighborhood art loads or fails.
 ensureNeighborhood(){
  const art=window.SunpatchNeighborhoodScene;
  if(!art||this.laneArtFailed)return false;
  if(this.neighborhood)return true;
  const first=this.children.list.length;
  const previousStage=renderStage;
  stage("Build Willow Lane artwork");
  try{
   const neighborhood=art.create(this);
   neighborhood.update(state);
   this.neighborhood=neighborhood;
   return true;
  }catch(error){
   this.children.list.slice(first).forEach(child=>child.destroy());
   this.laneArtFailed=true;
   console.error(window.SunpatchRenderDiagnostics?.describe(error,renderStage,rendererType));
   return false;
  }finally{stage(previousStage);}
 }
 fitCamera(){
  const w=this.scale.width,h=this.scale.height;
  if(!w||!h)return;
  if(this.laneView){
   const laneArt=window.SunpatchNeighborhoodScene;
   const camera=this.cameras.main,end=laneArt.end(state),zoom=Math.min((w-10)/(end-laneArt.START+30),(h-171)/1110,1.15);
   this.laneExtent=end;
   camera.setZoom(Math.max(.12,zoom));
   camera.centerOn((laneArt.START+end)/2,700);
   this.visibleGround={left:laneArt.START-85,right:end-16,top:195,bottom:1180};
   return;
  }
  const topEdge=$("fieldTools").getBoundingClientRect().bottom;
  const camera=this.cameras.main;
  if(w<=570&&h>=600&&marketUI.isOpen()&&marketUI.dialog.dataset.mode==="counter"){
   // Keep the stall and the customer line in the window above the mobile counter sheet.
   const visibleTop=topEdge+8,sheetTop=h*.45-10;
   const zoom=Math.min((w-26)/480,(sheetTop-visibleTop)/430);
   if(zoom>=.2){
    camera.setZoom(zoom);
    camera.centerOn(MARKET.x+36,485+(h-visibleTop-sheetTop)/(2*zoom));
    return;
   }
  }
  const narrow=w<620,short=h<530;
  const topInset=Math.min(h*.32,topEdge+10);
  const bottomInset=Math.min(h*.36,h-$("footer").getBoundingClientRect().top+13);
  const selectedField=rules.FIELDS[this.fieldPage];
  const field=selectedField&&state.unlocked>selectedField.start?selectedField:rules.FIELDS[0];
  const south=field.offsetY>0;
  const northLeft=narrow?(field===rules.FIELDS[0]?250:352):52;
  const left=(south?(narrow?383:155):northLeft)+field.offsetX;
  const right=(south?1313:1351)+field.offsetX;
  const top=south?906:this.fieldPage===expansionScene.livestockField?144:short?256:narrow?191:86;
  const bottom=this.fieldPage===estateArt.confectionery.field?H-18:
   this.fieldPage===1&&state.restaurant.built?H-18:south?1390:short?967:1010;
  const safeHeight=h-topInset-bottomInset;
  const zoom=Math.min((w-16)/(right-left),safeHeight/(bottom-top),1.5);
  const centerX=(left+right)/2,centerY=(top+bottom)/2;
  this.visibleGround={
   left:centerX-w/(2*zoom)+34,right:centerX+w/(2*zoom)-34,
   top:centerY-safeHeight/(2*zoom)+90,bottom:centerY+safeHeight/(2*zoom)-13
  };
  camera.setZoom(zoom);
  camera.centerOn(centerX,centerY+(bottomInset-topInset)/(2*zoom));
  camera.setBackgroundColor("#a9cd7b");
 }
 followMarketTrip(delta){
  const camera=this.cameras.main;
  const width=this.worldWidth;
  const offsetX=Math.min(width/2,camera.width/(camera.zoom*2));
  const offsetY=Math.min(H/2,camera.height/(camera.zoom*2));
  const x=Phaser.Math.Clamp(this.heroX,offsetX,width-offsetX);
  const y=Phaser.Math.Clamp(this.heroY-38,offsetY,H-offsetY);
  const blend=1-Math.exp(-delta/105);
  camera.centerOn(Phaser.Math.Linear(camera.midPoint.x,x,blend),
   Phaser.Math.Linear(camera.midPoint.y,y,blend));
 }
 blocked(x,y){
  const [,southField,eastField,southeastField]=rules.FIELDS;
  const south=state.unlocked>southField.start;
  const east=state.unlocked>eastField.start;
  const southeast=state.unlocked>southeastField.start;
  const frontier=rules.FIELDS[Math.floor((state.unlocked-1)/rules.STARTER_TOTAL)];
  const laneArt=window.SunpatchNeighborhoodScene;
  if(state.neighborhood.open&&laneArt&&x>=laneArt.START)return this.neighborhood?.blocked(state,x,y)??true;
  const {field:shopField,x:shopX}=estateArt.confectionery;
  const shopGround=rules.fieldOpened(state,shopField)&&Math.abs(x-shopX)<=320;
  const restaurantGround=state.restaurant.built&&south&&x>=365&&x<=760;
  if(x<35||x>frontier.offsetX+1365||y<90||y>(shopGround||restaurantGround?H-28:south?FARM_HEIGHT-28:1052))return true;
  if(frontier.offsetX>0&&!frontier.offsetY&&x>=frontier.offsetX+100&&y>1032)return true;
  const footprint=RESTAURANT.footprint;
  if(state.restaurant.built&&x>footprint.left&&x<footprint.right&&y>footprint.top&&y<footprint.bottom)return true;
  // Only the occupied footprint of decorative art blocks passage.

  if(x>1030&&x<1315&&y>405&&y<493)return true; // market counter
  if(Math.hypot((x-196)/1.95,y-798)<66)return true; // pond
  if(Math.hypot(x-338,y-828)<26)return true; // water barrel
  if(Math.hypot(x-1260,y-525)<22)return true; // vendor
  if(Math.hypot((x-1234)/1.4,y-924)<45)return true; // hay and crates
  if(rules.canUpgrade(state)&&Math.hypot(x-UPGRADE.x,y-UPGRADE.y)<32)return true;
  if(this.crew?.blocksCrate(state,x,y))return true;
  if(this.expansions?.blocked(state,x,y))return true;
  if(this.estate?.blocked(state,x,y)||this.juicery?.blocked(state,x,y))return true;
  for(const [tx,ty,size] of this.trees){
   if(Math.hypot(x-tx,y-ty)<26*size)return true;
  }
  if(south){
   for(const [tx,ty,size] of this.southTrees){
    if(Math.hypot(x-tx,y-ty)<26*size)return true;
   }
   if(x>407&&x<1173&&y>1350&&y<1378&&
    (!state.restaurant.built||x<=RESTAURANT.gate.left||x>=RESTAURANT.gate.right))return true; // south fence
  }
  if(east){
   for(const [tx,ty,size] of this.eastTrees){
    if(Math.hypot(x-tx,y-ty)<26*size)return true;
   }
   if(x>1334&&x<1360&&((y>298&&y<487)||(y>604&&y<949)))return true; // field gate
   if(Math.hypot((x-2452)/1.95,y-405)<61)return true; // east pond
   if(Math.hypot(x-2571,y-449)<23)return true; // east barrel
   if(Math.hypot((x-2499)/1.4,y-752)<39)return true; // east crates
  }
  if(southeast){
   for(const [tx,ty,size] of this.southeastTrees){
    if(Math.hypot(x-tx,y-ty)<26*size)return true;
   }
   if(x>1756&&x<2458&&y>1350&&y<1378)return true; // southeast fence
  }
  for(const {field,trees} of this.estateFields){
   if(state.unlocked<=field.start)continue;
   if(field.offsetY&&x>field.offsetX+421&&x<field.offsetX+1200&&y>1350&&y<1378){
    const {left,right}=estateArt.confectionery.gate;
    if(field.start!==42||x<=left||x>=right)return true;
   }
   for(const [tx,ty,size] of trees){
    if(Math.hypot(x-tx,y-ty)<26*size)return true;
   }
  }
  for(const gate of this.estateGates){
   if(!rules.fieldOpened(state,gate.parcel)||Math.abs(x-gate.x)>13||y<304||y>948)continue;
   if(!rules.fieldOpened(state,gate.parcel+2)||y<489||y>611)return true;
  }
  // Future beds are walkable until their placeholder is shown.
  const shownBeds=state.unlocked+(state.unlocked%rules.STARTER_TOTAL===0?0:1);
  for(let i=0;i<shownBeds;i++){
   const p=S[i];
   if(y>p.y-42&&y<p.y+BED_FRONT&&Math.abs(x-p.x)<BED_WIDTH/2-4)return true;
  }
  return false;
 }
 keepHeroOnPath(){
  if(!this.blocked(this.heroX,this.heroY))return;
  // Expansion or a loaded save can place a new object at the farmer's feet.
  for(let radius=8;radius<=160;radius+=8){
   for(let direction=0;direction<8;direction++){
    const angle=direction*Math.PI/4;
    const x=this.heroX+Math.cos(angle)*radius,y=this.heroY+Math.sin(angle)*radius;
    if(this.blocked(x,y))continue;
    this.heroX=x;
    this.heroY=y;
    return;
   }
  }
  this.heroX=540;
  this.heroY=958;
 }
 // Check the full segment so a large frame step cannot jump through a bed.
 canStep(x,y){
  const distance=Math.hypot(x-this.heroX,y-this.heroY);
  const count=Math.max(1,Math.ceil(distance/2));
  for(let i=1;i<=count;i++){
   const t=i/count;
   if(this.blocked(this.heroX+(x-this.heroX)*t,this.heroY+(y-this.heroY)*t))return false;
  }
  return true;
 }
 resetTransport(){
  this.vehicleActive=false;
  this.tripDistance=0;
  this.vehicleField=this.fieldPage;
  this.vehicleParkedAt=FIELD_TRANSIT[this.vehicleField].bay;
  this.vehicleFlipped=false;
  this.cancelWalk();
 }
 cancelWalk(){
  if(this.vehicleActive)return;
  const wasUsingBay=["board-vehicle","load-vehicle"].includes(this.destination?.kind);
  const wasWalkingToMarket=this.destination?.kind==="market";
  this.destination=null;this.route=[];this.isWalking=false;this.stuckTime=0;
  this.waterTask?.remove();
  this.waterTask=null;
  if(wasUsingBay)this.renderHUD();
  if(wasWalkingToMarket)this.fitCamera();
 }
 onTap(x,y){
  if(this.vehicleActive)return;
  if(this.neighborhood&&state.neighborhood.open&&x>=window.SunpatchNeighborhoodScene.START){
   const site=this.neighborhood.hit(x,y);
   if(site){this.goToNeighborhoodSite(site);return;}
   this.goToGround(x,y);return;
  }
  const door=RESTAURANT.hit;
  if(state.restaurant.built&&rules.fieldOpened(state,1)&&x>=door.left&&x<=door.right&&y>=door.top&&y<=door.bottom){
   restaurantUI.open();return;
  }
  const juiceStation=this.juicery?.hit(state,x,y);
  if(juiceStation){
   if(juiceStation==="crew")navigateWorkplace("juicery","staffing");
   else juiceryUI.open(juiceStation);
   return;
  }
  const workshop=this.estate.hit(x,y);
  if(workshop==="chocolateFactory"){
   const {entrance}=estateArt.confectionery;
   this.goToStation("confectionery",{approach:entrance,alternate:{x:entrance.x+65,y:entrance.y-9}});
   return;
  }
  if(workshop){if(!productionRoom.open(workshop))openBakery("factories",workshop);return;}
  const expansion=this.expansions.hit(x,y);
  if(expansion){if(expansion==="bakery")openBakery();else if(!productionRoom.open(expansion))homestead.open(expansion);return;}
  const worker=this.crew.hitWorker(x,y);
  if(worker>=0){
   showFieldDialog(workerDialog,worker);
   return;
  }
  const crate=this.crew.hitCrate(x,y);
  if(crate>=0){
   showFieldDialog(crateDialog,crate);
   return;
  }
  if(this.parkedVehicle.visible&&this.parkedVehicle.getBounds().contains(x,y)){
   this.goToLoad();
   return;
  }
  const bed=S.findIndex((p,i)=>this.bedAvailable(i)&&
   Math.abs(x-p.x)<95&&y>p.y-79&&y<p.y+56);
  if(bed>=0){this.goToBed(bed,bed===state.unlocked?"unlock":"farm");return;}
  const contains=({hit})=>x>=hit.left&&x<=hit.right&&y>=hit.top&&y<=hit.bottom;
  if(contains(MARKET)){this.inspectMarket();return;}
  if(rules.canUpgrade(state)&&contains(UPGRADE)){this.goToUpgrade();return;}
  this.goToGround(x,y);
 }
 bedAvailable(index){
  return index<state.unlocked||(index===state.unlocked&&index%rules.STARTER_TOTAL!==0);
 }
 openLaneSite(id){
  if(id==="transit"){resetInput();transitUI.open();return;}
  operationsUI.open("neighborhood",id);
 }
 goToNeighborhoodSite(site){
  const point={x:site.x,y:site.y+58};
  if(Math.hypot(this.heroX-point.x,this.heroY-point.y)<95){this.openLaneSite(site.id);return;}
  const route=this.safePath(point);
  if(!route?.length){feedback("Walk to the building from the lane.");return;}
  this.startRoute({kind:"lane-site",id:site.id},{route,point});
 }
 workNearestBed(){
  if(this.vehicleActive)return;
  if(this.laneView){
   const site=this.neighborhood.near(this.heroX,this.heroY);
   if(site)this.goToNeighborhoodSite(site);
   else feedback("Walk to a building to inspect it.");
   return;
  }
  let index=-1,distance=145;
  const field=rules.FIELDS[this.fieldPage];
  for(let i=field.start;i<field.start+rules.STARTER_TOTAL;i++){
   if(!this.bedAvailable(i))continue;
   const next=Math.hypot(S[i].x-this.heroX,S[i].y-this.heroY);
   if(next<distance){index=i;distance=next;}
  }
  if(index<0){feedback("Walk beside a bed to work it.");return;}
  this.goToBed(index,index===state.unlocked?"unlock":"farm");
 }
 safePath(point,start={x:this.heroX,y:this.heroY}){
  return rules.searchPath(start,point,
   (x,y)=>this.blocked(x,y),{step:24,width:this.worldWidth,height:H});
 }
 get worldWidth(){return this.neighborhood&&state.neighborhood.open?window.SunpatchNeighborhoodScene.end(state):FARM_WIDTH;}
 get worldHeight(){return H;}
 approachFor(index,exclude=[]){
  const p=S[index];
  // Test every side automatically, not just a single entry point.
  const candidates=[];
  for(const radius of [105,125,145,166]){
   for(let t=0;t<16;t++){
    const angle=t*Math.PI/8;
    candidates.push({x:p.x+radius*Math.cos(angle),y:p.y+radius*Math.sin(angle)});
   }
  }
  candidates.sort((a,b)=>Math.hypot(a.x-this.heroX,a.y-this.heroY)-
                            Math.hypot(b.x-this.heroX,b.y-this.heroY));
  let best=null,shortest=Infinity,found=0;
  for(const point of candidates){
   if(this.blocked(point.x,point.y)||
     exclude.some(e=>Math.hypot(e.x-point.x,e.y-point.y)<22))continue;
   const route=this.safePath(point);
   if(!route||!route.length)continue;
   let length=0,prev={x:this.heroX,y:this.heroY};
   for(const node of route){length+=Math.hypot(node.x-prev.x,node.y-prev.y);prev=node;}
   if(length<shortest){shortest=length;best={route,point};}
   if(++found>=3)break;
  }
  return best;
 }
 buildStations(){
  this.marketGlow=this.add.ellipse(MARKET.x,MARKET.y+24,296,64,0xffe296,0).setDepth(490);
  this.add.ellipse(MARKET.x,MARKET.y+4,274,47,0x5d713d,.24).setDepth(492);
  this.marketImage=this.add.image(MARKET.x,MARKET.y,"market","empty")
   .setOrigin(.5,STALL_GROUND).setDisplaySize(348,348).setDepth(MARKET.y);
  this.vendorShadow=this.add.ellipse(1260,525,53,16,0x53653a,.24).setDepth(521);
  this.vendor=this.add.image(1260,525,"market","vendor")
   .setOrigin(.5,VENDOR_GROUND).setDisplaySize(108,108).setDepth(525);
  this.marketText=this.add.text(MARKET.x,MARKET.y-166,"",{
   fontFamily:LABEL_FONT,fontSize:"32px",fontStyle:"bold",
   color:"#fff7cf",stroke:"#6c4227",strokeThickness:7
  }).setOrigin(.5).setDepth(610);
  this.stationShadow=this.add.ellipse(UPGRADE.x,UPGRADE.y+1,56,16,0x53653a,.24).setDepth(UPGRADE.y-4);
  this.stationImage=this.add.image(UPGRADE.x,UPGRADE.y,"carrotArt",14)
   .setOrigin(.5,.94).setDisplaySize(65,65).setDepth(UPGRADE.y);
  this.stationText=this.add.text(UPGRADE.x,UPGRADE.y-74,"",{
   fontFamily:LABEL_FONT,fontSize:"26px",fontStyle:"bold",
   color:"#fff7cf",stroke:"#587147",strokeThickness:6
  }).setOrigin(.5).setDepth(UPGRADE.y+1);
 }
 updateStations(){
  if(!this.stationImage)return;
  const canUpgrade=rules.canUpgrade(state);
  this.stationImage.setVisible(canUpgrade);
  this.stationText.setVisible(canUpgrade);
  this.stationShadow.setVisible(canUpgrade);
  if(canUpgrade)this.stationText.setText(rules.nextCarrier(state).name);
  const stock=Object.values(state.market.stock).reduce((total,count)=>total+count,0);
  this.marketImage.setFrame(stock===0?"empty":stock<12?"stocked":"full");
  const onShift=marketRules.status(state)==="working";
  this.vendor.setVisible(onShift);this.vendorShadow.setVisible(onShift);
  const queue=state.market.orders.length;
  this.marketText.setText(queue?`Market · ${queue}`:"Market");
  this.marketGlow.setFillStyle(0xffe296,queue>0?.42:0);
 }
 goToUpgrade(){
  if(this.vehicleActive)return;
  if(!rules.nextCarrier(state))return;
  if(!rules.canUpgrade(state)){feedback("Save more gold to upgrade.");return;}
  this.travelToField(0);
  this.goToStation("upgrade",UPGRADE);
 }
 goToWorkerCrate(field,loadVehicle=false){
  if(this.vehicleActive)return;
  if(!rules.crateCount(state,field)){feedback("The field crate is empty.");return;}
  if(loadVehicle?!rules.crateLoadAmount(state,field):rules.harvestSpace(state)<=0){
   feedback(`Make room in your ${loadVehicle?"vehicle":"basket"} first.`);
   return;
  }
  this.travelToField(field);
  this.goToStation(loadVehicle?"load-crate":"collect",this.crew.crateStation(field),field);
 }
 inspectMarket(){
  if(Math.hypot(this.heroX-MARKET.approach.x,this.heroY-MARKET.approach.y)<=136)marketUI.open();
  else marketUI.inspect();
 }
 goToMarket(){
  if(this.vehicleActive||this.destination?.kind==="board-vehicle")return;
  const marketDistance=Math.hypot(this.heroX-MARKET.approach.x,this.heroY-MARKET.approach.y);
  if(rules.hasVehicle(state)&&!(state.carrier===4&&ops.tractor(state).unavailable)&&(this.vehicleParkedAt!==MARKET_VEHICLE_BAY||marketDistance>136)){
   this.goToVehicle("board-vehicle");return;
  }
  this.goToStation("market",MARKET);
 }
 goToLoad(resumeBed){
  if(rules.tractorLoadingBlocked(state)){
   if(rules.loadedCount(state))this.goToVehicle("unload-vehicle");
   else operationsUI.open("service","tractor");
   return;
  }
  if(!rules.canLoad(state)){
   feedback(rules.loadedCount(state)>=rules.capacity(state)?"Take the full load to market.":"Pick some produce to load here.");
   return;
  }
  this.goToVehicle("load-vehicle",resumeBed);
 }
 goToVehicle(kind,resumeBed){
  if(this.vehicleActive||this.destination?.kind===kind)return;
  const point=this.vehicleParkedAt;
  $("feedback").classList.remove("show");
  if(Math.hypot(point.x-this.heroX,point.y-this.heroY)<=26){
   this.destination={kind,resumeBed};
   this.finishWalk();
   return;
  }
  const route=this.safePath(point);
  if(!route?.length){feedback("Try approaching by the path.");return;}
  this.startRoute({kind,resumeBed},{route,point});
  this.renderHUD();
 }
 startMarketDrive(){
  if(!rules.hasVehicle(state)){this.goToMarket();return;}
  if(state.carrier===4&&ops.tractor(state).unavailable){this.goToMarket();return;}
  this.tripDistance=0;
  this.heroX=this.vehicleParkedAt.x;this.heroY=this.vehicleParkedAt.y;
  const route=this.marketDriveRoute();
  if(!route){feedback("Try approaching by the path.");return;}
  if(!route.length){this.arriveAtMarket();return;}
  this.vehicleActive=true;
  this.destination={kind:"haul-market",attempts:0};
  this.route=route;
  this.stuckTime=0;
  this.renderHUD();
 }
 marketDriveRoute(){
  const waypoints=this.estateGates.filter(({x})=>x<this.heroX-10)
   .map(({x})=>({x,y:550})).reverse();
  waypoints.push(MARKET_VEHICLE_BAY);
  const route=[];
  let start={x:this.heroX,y:this.heroY};
  for(const goal of waypoints){
   const segment=this.safePath(goal,start);
   if(!segment)return null;
   route.push(...segment);
   start=goal;
  }
  return route;
 }
 arriveAtMarket(){
  this.vehicleActive=false;
  this.cancelWalk();
  if(rules.hasVehicle(state)&&!(state.carrier===4&&ops.tractor(state).unavailable)){
   this.vehicleField=0;this.vehicleParkedAt=MARKET_VEHICLE_BAY;
   this.heroX=MARKET.approach.x;this.heroY=MARKET.approach.y;
   this.facing="back";
  }
  if(this.tripDistance>=20){
   const incident=rules.business.recordEstateRisk(state,"haul",{asset:"tractor"});
   if(incident)rules.business.seeIncident(state,incident.id);
  }
  if(ops.recordTrip(state,this.tripDistance))save();
  this.tripDistance=0;
  this.viewField(0);
  this.fitCamera();
  this.drawHeroPose();
  this.renderHUD();
  this.sellAtMarket();
 }
 goToStation(kind,station,field){
  if(this.destination?.kind===kind&&this.destination.field===field)return;
  const point=[station.approach,station.alternate].find(p=>
   Math.hypot(p.x-this.heroX,p.y-this.heroY)<=26);
  if(point){
   this.destination={kind,field};
   this.finishWalk();
   return;
  }
  const next=this.approachStation(station);
  if(!next){feedback("Try approaching by the path.");return;}
  this.startRoute({kind,station,field},next);
 }
 approachStation(station,excluded=[]){
  for(const point of [station.approach,station.alternate]){
   if(excluded.includes(point))continue;
   const route=this.safePath(point);
   if(route?.length)return {route,point};
  }
  return null;
 }
 startRoute(intent,{route,point}){
  this.cancelWalk();
  this.route=route;
  this.destination={...intent,attempts:0,excluded:[point]};
 }
 goToBed(index,kind){
  const plot=S[index];
  if(!plot)return;
  if(kind==="unlock"&&!rules.canUnlock(state)){
   feedback(state.harvests<state.unlocked?"Finish harvesting a bed to expand.":"Save more gold to unlock this bed.");
   return;
  }
  if(kind==="farm"&&state.plots[index].phase==="ready"&&rules.harvestSpace(state)<=0){
   if(rules.canLoad(state)&&rules.totalProduce(state)<rules.capacity(state))this.goToLoad(index);
   else feedback("Sell your produce to make room.");
   return;
  }
  if(this.destination?.kind===kind&&this.destination.index===index){
   if(kind==="farm"&&state.plots[index].phase==="empty")this.destination.waterAfterPlant=true;
   return;
  }
  const crop=selectedCrop;
  this.travelToField(Math.floor(index/rules.STARTER_TOTAL));
  if(Math.hypot(plot.x-this.heroX,plot.y-this.heroY)<=145&&!this.blocked(this.heroX,this.heroY)){
   this.destination={kind,index,crop};
   this.finishWalk();
   return;
  }
  const next=this.approachFor(index);
  if(!next){feedback("Try approaching between the beds.");return;}
  this.startRoute({kind,index,crop},next);
 }
 retryApproach(){
  const intent=this.destination;
  if(this.vehicleActive){
   const route=this.marketDriveRoute();
   if(route?.length&&intent.attempts<2){
    intent.attempts++;
    this.route=route;this.stuckTime=0;
    return;
   }
   this.resetTransport();
   this.fitCamera();
   this.renderHUD();
   feedback("Try approaching by the path.");
   return;
  }
  if(!intent||intent.kind==="walk"){this.cancelWalk();return;}
  if((intent.index!==undefined||intent.station)&&intent.attempts<3){
   const next=intent.station?this.approachStation(intent.station,intent.excluded):
    this.approachFor(intent.index,intent.excluded);
   if(next){
    intent.attempts++;
    intent.excluded.push(next.point);
    this.route=next.route;this.stuckTime=0;
    return;
   }
  }
  this.cancelWalk();
  feedback("Try approaching by the path.");
 }
 burst(x,y,text){
  const fx=this.add.text(x,y,text,{
   fontFamily:LABEL_FONT,fontSize:"39px",fontStyle:"bold",
   color:"#fff1a2",stroke:"#88501f",strokeThickness:6
  }).setOrigin(.5).setDepth(2000);
  if(MOTION.matches){
   this.time.delayedCall(1050,()=>fx.destroy());
   return;
  }
  this.tweens.add({targets:fx,y:y-77,alpha:0,scale:1.16,duration:1100,
   ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
  for(let i=0;i<6;i++){
   const coin=this.add.image(x,y,"goldCoin").setDisplaySize(25,25).setDepth(2100);
   const a=Math.PI*(1+i/5);
   this.tweens.add({targets:coin,x:x+Math.cos(a)*95,y:y+Math.sin(a)*78,
    alpha:0,duration:710+i*25,ease:"Sine.easeOut",onComplete:()=>coin.destroy()});
  }
 }
 goToGround(x,y){
  const point={x,y},route=this.safePath(point);
  if(route?.length)this.startRoute({kind:"walk"},{route,point});
 }
 finishWalk(){
  const intent=this.destination;
  if(intent?.kind==="haul-market"){
   this.arriveAtMarket();
   return;
  }
  this.cancelWalk();
  if(!intent||intent.kind==="walk")return;
  if(intent.kind==="unload-vehicle"){
   const result=rules.unloadTractor(state);
   if(result.ok){save();renderHUD();}
   feedback(result.message);return;
  }
  if(intent.kind==="load-vehicle"||intent.kind==="board-vehicle"){
   const packed=rules.loadVehicle(state);
   if(packed.ok){
    save();
    this.drawBeds();
    this.renderHUD();
   }
   if(intent.kind==="board-vehicle"){
    this.startMarketDrive();
    return;
   }
   if(packed.ok){
    this.animateVehicleLoad(packed.count,packed.cargo);
    if(intent.resumeBed!==undefined)this.goToBed(intent.resumeBed,"farm");
   }
   feedback(packed.message);
   return;
  }
  if(intent.kind==="upgrade"){
   const result=rules.upgrade(state);
   feedback(result.message);
   if(result.ok){
    save();this.renderHUD();this.drawBeds();
    this.actionType="upgrade";this.actionFacingX=UPGRADE.x-this.heroX;
    this.actionPoseUntil=this.time.now+460;
    this.burst(UPGRADE.x,UPGRADE.y-100,"✨ "+result.capacity);
   }
   return;
  }
  if(intent.kind==="lane-site"){this.openLaneSite(intent.id);return;}
  if(intent.kind==="confectionery"){
   if(!productionRoom.open("chocolateFactory"))openBakery("factories","chocolateFactory");
   return;
  }
  if(intent.kind==="cover-market"){marketUI.open();return;}
  if(intent.kind==="market"){
   this.arriveAtMarket();
   return;
  }
  if(intent.kind==="load-crate"){
   if(this.vehicleField!==intent.field||this.vehicleActive)return;
   const result=rules.loadCrateIntoVehicle(state,intent.field);
   if(result.ok){
    save();this.renderHUD();
    this.animateVehicleLoad(result.count,result.cargo);
   }
   feedback(result.message);
   return;
  }
  if(intent.kind==="collect"){
   const result=rules.collectCrate(state,intent.field);
   if(result.ok){
    save();
    this.renderHUD();
   }
   feedback(result.message);
   return;
  }
  const index=intent.index,now=Date.now();
  const harvests=state.harvests;
  const matured=rules.update(state,now);
  const result=intent.kind==="unlock"?rules.unlock(state,index):
   rules.plotAction(state,index,now,intent.crop,true);
  if(result.action==="unlock")this.keepHeroOnPath();
  if(result.ok||matured){save();this.drawBeds();this.renderHUD();}
  if(!result.ok){feedback(result.message);return;}

  const full=result.action==="harvest"&&rules.totalProduce(state)>=rules.capacity(state);
  const milestone=newSeedMilestone(harvests);
  if(milestone)announceMilestone(milestone);
  if(result.artisan||!milestone)feedback(full?result.message+". Ready to take to Market!":result.message);
  const p=S[index];
  if(result.action==="harvest")this.animateProducePickup(p,result.picked,result.crop);
  const marker=result.action==="harvest"?rules.CROPS[result.crop].icon+" +"+result.picked:
   {water:"💦",unlock:"✨",plant:"🌱"}[result.action];
  const fx=this.add.text(p.x,p.y-61,marker,{
   fontFamily:"Trebuchet MS,system-ui",fontSize:"35px",fontStyle:"bold",
   color:"#fff7c0",stroke:"#8c6434",strokeThickness:3
  }).setOrigin(.5).setDepth(2000);
  const drift=MOTION.matches?0:60;
  this.tweens.add({targets:fx,y:fx.y-drift,alpha:0,duration:760,
   ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
  this.actionType=result.action;this.actionFacingX=p.x-this.heroX;
  this.actionPoseUntil=this.time.now+460;

  if(result.action==="plant"&&intent.waterAfterPlant&&state.plots[index].phase==="planted"){
   this.waterTask=this.time.delayedCall(260,()=>{
    this.waterTask=null;
     this.destination={kind:"farm",index,crop:intent.crop};
    this.finishWalk();
   });
  }
 }
 sellAtMarket(){
  let message="";
  if(rules.totalProduce(state)){
   const delivery=marketRules.deposit(state,state.carrier===4&&ops.tractor(state).unavailable&&this.vehicleParkedAt!==MARKET_VEHICLE_BAY);
   message=delivery.message;
   if(delivery.ok){
    save();this.renderHUD();this.drawBeds();this.drawHeroPose();
   }
  }
  this.pointerDrag=null;
  this.input.keyboard?.resetKeys();
  if(message)feedback(message);
  this.fitCamera();
 }
 lightBuildings(alpha){
  if(!this.nightLights)return;
  const business=state.bakery;
  for(const [id,lights] of Object.entries(this.nightLights)){
   const owned=id==="house"||id==="market"||(id==="bakery"?business.level:
    rules.fieldOpened(state,expansionScene.livestockField)&&business[id==="coop"?"coopLevel":"dairyLevel"]);
   const phase=((state.dayClock%rules.WORKER_DAY_MS)/rules.WORKER_DAY_MS+9/24)%1;
   const sunset=Math.max(0,1-Math.abs(phase-.72)*10);
   lights.shade.setVisible(Boolean(owned)).setAlpha(.12*sunset).setScale(1+.58*sunset,.85);
   lights.halo.setVisible(Boolean(owned)).setAlpha(alpha*.27);
   lights.window.setVisible(Boolean(owned)).setAlpha(alpha*.8);
  }
  this.estate.setLight(alpha);
 }
 buildingEffect(building,icon,resource){
  if(!this.mapDrawing())return;
  const point=this.estate?.anchor(building)||this.expansions.anchor(building);
  if(!this.visualAt(point.x,point.y))return;
  const pastry=window.SunpatchBakeryArt.pastry(resource);
  if(pastry&&!this.textures.exists("estate-resource-"+resource)){
   const image=window.SunpatchBakeryArt.preload(pastry);
   // The optional effect never stalls the render or production loop.
   if(!image.naturalWidth)return;
   this.textures.addImage("estate-resource-"+resource,image);
  }
  const effect=resource?this.add.image(point.x,point.y-65,Object.hasOwn(window.SunpatchJuicery.FRUIT,resource)?cropTexture(resource):"estate-resource-"+resource).setDisplaySize(46,46):
   this.add.text(point.x,point.y-65,icon,{fontSize:"39px",stroke:"#5f432e",strokeThickness:4});
  if(pastry)effect.setScale(46/Math.max(effect.width,effect.height));
  effect.setOrigin(.5).setDepth(2500);
  this.tweens.add({targets:effect,y:effect.y-(MOTION.matches?0:52),alpha:0,duration:760,onComplete:()=>effect.destroy()});
 }
 updateMarket(t,dt,now,active){
  if(active){
   this.marketElapsed+=dt;
   if(this.marketElapsed>=250)ops.withRoster(state,()=>{
    const changes=marketRules.tick(state,this.marketElapsed,now,marketUI.atCounter());
    const baking=bakeryRules.tick(state,this.marketElapsed,now,kitchen.isOpen(),productionRoom.active()||homestead.department(),kitchen.isManaging()||modalOpen()&&!kitchen.isOpen()&&!bakeryUI.isServing());
    const groceryChanged=rules.grocery.tick(state,this.marketElapsed,groceryUI.active());
    const juicy=rules.juicery.tick(state,this.marketElapsed,juiceryUI.holdsLine());
    this.marketElapsed=0;
    const transferred=rules.logistics.tick(state);
    if(groceryChanged)groceryUI.render();
    groceryUI.syncEmployees();
    if(juicy||transferred)juiceryUI.render();
    for(const event of changes.events){
     if(event.type==="expired"||event.type==="served"){
      this.customers.depart(event.order.id,event.type==="expired");
      if(event.type==="served"&&this.mapDrawing()&&this.fieldPage===0&&!marketUI.isOpen())polish.reward($("stage"));
     }
    }
    for(const event of baking.events){
     if(event.type==="expired")this.bakeryCustomers.depart(event.order.id,true);
     if(event.type==="staff-served"){
      this.bakeryCustomers.depart(event.order.id,false);
      this.estate.staffAction(event.staff,Object.keys(event.order.items)[0],t);
      if(this.mapDrawing()&&this.fieldPage===2&&!bakeryUI.isOpen()&&!kitchen.isOpen())polish.reward($("stage"));
     }
     if(event.type==="staff-baking"||event.type==="staff-tended"||event.type==="staff-unloaded")this.estate.staffAction("baker",event.recipe,t);
     if(event.type==="process-start")this.estate.staffAction(event.staff,event.product,t,event.facility);
     if(event.type==="ingredient")this.estate.staffAction(event.staff,event.ingredient,t);
     if(event.type==="processed")this.buildingEffect(event.facility,"✨",event.product);
     if(event.type==="oven-burnt"&&kitchen.isOpen())kitchen.burnt(event.slot,event.recipe);
     if(event.type==="baked")this.buildingEffect("bakery","",event.recipe);
     if(event.type==="feed"){
      if(this.mapDrawing()&&this.visualAt(this.expansions.anchor(event.pen).x,this.expansions.anchor(event.pen).y))this.expansions.feed(event.pen,event.crop,t);
      this.estate.staffAction(event.staff,event.crop,t);
     }
     if(event.artisan&&!(event.facility==="sugarworks"&&productionRoom.isOpen()))feedback(event.message);
     if(event.type==="livestock-ready"||event.type==="ingredient")this.buildingEffect(event.pen,"",event.pen==="dairy"?"milk":"eggs");
    }
    if(groceryChanged||juicy||transferred||changes.changed||baking.changed||state.market.clock-this.marketSavedAt>=8000){
     save();this.marketSavedAt=state.market.clock;
    }
    if(changes.events.length&&marketUI.isOpen())marketUI.render(changes.events);
   });
  }
  this.customers.update(state.market,t,dt,active);
  this.bakeryCustomers.update(state.bakery,t,dt,active);
 }
 animateProducePickup(plot,count,crop){
  if(MOTION.matches)return;
  const x=this.heroX,y=this.heroY-55;
  for(let i=0;i<Math.min(3,count);i++){
   const startX=plot.x+(i-1)*16,startY=plot.y-16;
   const carrot=this.add.image(startX,startY,cropTexture(crop),produceFrame(crop))
    .setScale(.13).setDepth(1999);
   this.tweens.addCounter({from:0,to:1,duration:330,delay:i*55,ease:"Sine.InOut",
    onUpdate:tween=>{
     const progress=tween.getValue();
     carrot.setPosition(Phaser.Math.Linear(startX,x,progress),
      Phaser.Math.Linear(startY,y,progress)-Math.sin(progress*Math.PI)*65);
     carrot.setScale(.13-.055*progress).setAlpha(1-progress*progress);
    },
    onComplete:()=>carrot.destroy()});
  }
 }
 cargoSpot(gear,vehicle,view){
  const [center,lip,width,height]=CARGO_SPOTS[gear][view];
  return {
   x:vehicle.x+(vehicle.flipX?.5-center:center-.5)*vehicle.displayWidth,
   y:vehicle.y+(lip-vehicle.originY)*vehicle.displayHeight,
   width:width*vehicle.displayWidth,height:height*vehicle.displayHeight
  };
 }
 drawVehicleCargo(gear,vehicle,view){
  this.drawCargo(this.vehicleCargo,this.cargoSpot(gear,vehicle,view),rules.artisan.cargo(state,"loaded",state.loadedByCrop),
   rules.loadedCount(state),rules.capacity(state),vehicle.depth+1);
 }
 drawCargo(sprites,spot,inventory,quantity,capacity,depth){
  const produce=Object.entries(inventory).filter(([,count])=>count>0)
   .sort((a,b)=>b[1]-a[1]).map(([crop])=>crop);
  if(!produce.length)produce.push("carrot");
  // Cargo can exceed the currently equipped carrier's capacity after a save is restored.
  // Clamp only the illustration, never the farm's actual inventory.
  if(!Number.isFinite(quantity)||quantity<=0){
   sprites.forEach(item=>item.setVisible(false));
   return;
  }
  const fill=Number.isFinite(capacity)&&capacity>0?Math.min(1,quantity/capacity):1;
  const count=Math.min(3,Math.ceil(quantity),Math.max(Math.ceil(fill*3),produce.length));
  const slots=count===3?[[0,-.12],[-.29,0],[.29,.025]]:count===2?[[-.19,0],[.19,.025]]:[[0,0]];
  const size=spot.height*(.67+Math.min(fill,1)*.33);
  sprites.forEach((item,i)=>{
   if(i>=count){item.setVisible(false);return;}
   const crop=produce[i%produce.length],packaged=sprites===this.contractCargo&&(state.operations.driver.groceryRoute||state.operations.driver.regionalRoute&&!Object.hasOwn(rules.CROPS,crop));
   const resource="estate-resource-"+crop;
   if(packaged&&!this.textures.exists(resource)){item.setVisible(false);return;}
   const texture=packaged?resource:cropTexture(crop),frame=packaged?undefined:produceFrame(crop);
   if(item.texture.key!==texture||String(item.frame.name)!==String(frame))item.setTexture(texture,frame);
   const [offset,rise]=slots[i];
   item.setPosition(spot.x+offset*spot.width,spot.y+rise*spot.height)
    .setScale(size/item.frame.height).setDepth(depth+i*.01).setVisible(true);
  });
 }
 drawHandCargo(visible){
  if(!visible){
   this.handBasket.setVisible(false);
   this.handCargo.forEach(item=>item.setVisible(false));
   return;
  }
  const basket=state.carrier>0;
  const width=state.carrier>1?55:44;
  const x=this.hero.x+(this.facing==="side"?(this.hero.flipX?-16:16):0);
  const y=this.hero.y-(basket?55:48);
  const depth=this.hero.depth+(this.facing==="back"?-1:1);
  this.handBasket.setVisible(basket);
  if(basket){
   const frame=state.carrier>1?"large-basket-front":"small-basket-front";
   if(this.handBasket.frame.name!==frame)this.handBasket.setFrame(frame);
   this.handBasket.setPosition(x,y-3).setScale(width/this.handBasket.frame.width).setDepth(depth+.1);
  }
  this.drawCargo(this.handCargo,{x,y,width,height:basket?48:52},rules.artisan.cargo(state,"carried",state.carriedByCrop),
   rules.carriedCount(state),rules.carryCapacity(state),depth);
 }
 animateVehicleLoad(count,byCrop){
  if(MOTION.matches)return;
  const gear=CARRIER_ART[state.carrier];
  const spot=this.cargoSpot(gear,this.parkedVehicle,"park");
  const produce=Object.entries(byCrop||state.loadedByCrop||{}).filter(([,qty])=>qty>0).map(([crop])=>crop);
  const startX=this.heroX,startY=this.heroY-56;
  for(let i=0;i<Math.min(3,count);i++){
   const crop=produce[i%produce.length]||"carrot",carrot=crop==="carrot";
   const item=this.add.image(startX,startY,cropTexture(crop),produceFrame(crop))
    .setScale(.11).setDepth(2000);
   this.tweens.addCounter({from:0,to:1,duration:state.carrier===4?ops.tractorMotion(state).loadAnimation:340,delay:i*50,ease:"Sine.InOut",
    onUpdate:tween=>{
     const progress=tween.getValue();
     item.setPosition(Phaser.Math.Linear(startX,spot.x,progress),
      Phaser.Math.Linear(startY,spot.y-8,progress)-Math.sin(progress*Math.PI)*46);
     item.setScale(.11-.045*progress).setAlpha(1-progress*progress);
    },
    onComplete:()=>item.destroy()});
  }
 }
 drawParkedVehicle(gear){
  const hasVehicle=rules.hasVehicle(state);
  this.vehicleBays.forEach((bay,index)=>{
   bay.setVisible(hasVehicle&&(index===rules.FIELDS.length||rules.fieldOpened(state,index)));
  });
  const visible=hasVehicle&&!this.vehicleActive&&this.visualAt(this.vehicleParkedAt.x,this.vehicleParkedAt.y,300);
  this.parkedVehicle.setVisible(visible);
  const tractor=state.carrier===4?ops.tractor(state):null;
  this.parkedVehicle.setTint(tractor?.unavailable?0xc2b5a1:tractor?.level===4?0xffda96:tractor?.level?0xdff0ba:0xffffff);
  this.parkedShadow.setVisible(visible);
  if(!visible)return;
  const {x,y}=this.vehicleParkedAt;
  const frame=gear+"-park";
  if(this.parkedVehicle.frame.name!==frame)this.parkedVehicle.setFrame(frame);
  const height=this.parkedVehicle.frame.height;
  this.parkedVehicle.setScale(gear==="tractor"?1+state.operations.cargoBody*.055:1,1).setOrigin(.5,1-CARRY_FRAME_PADDING/height).setPosition(x,y).setDepth(y);
  this.parkedShadow.setPosition(x,y-4).setDepth(y-1)
   .setScale(gear==="tractor"?1.42:.69,1);
  if(rules.loadedCount(state)>0)this.drawVehicleCargo(gear,this.parkedVehicle,"park");
 }
 drawHeroPose(dx=0,dy=0){
  if(!this.mapDrawing())return;
  if(Math.abs(dx)+Math.abs(dy)>.05){
   this.facing=rules.facing(dx,dy,this.facing);
   if(this.facing==="side")this.sideFlipped=dx<0;
  }
  const step=Math.floor(this.walkCycle/150)%2+1;
  const watering=this.actionType==="water"&&this.actionPoseUntil>this.time.now&&!this.isWalking;
  const gear=CARRIER_ART[state.carrier];
  const driving=state.carrier>=3&&this.vehicleActive;
  const carrying=rules.carriedCount(state)>0&&!watering;
  const showHandCargo=carrying&&!driving&&rules.carriedCount(state)>(rules.artisan.cargo(state,"carried",state.carriedByCrop).carrot||0);
  const partial=rules.carriedCount(state)*2<=rules.carryCapacity(state);
  const showMixedCargo=driving&&rules.loadedCount(state)>0&&Object.entries(rules.artisan.cargo(state,"loaded",state.loadedByCrop))
   .some(([crop,count])=>crop!=="carrot"&&count>0);
  let texture="farmer",frame,flip=this.facing==="side"&&this.sideFlipped;
  if(driving){
   texture="carry";
   const load=!rules.loadedCount(state)||showMixedCargo?"empty":rules.loadedCount(state)*2<=rules.capacity(state)?"partial":"loaded";
   frame=gear+"-"+load+"-"+this.facing;
   if(Math.abs(dx)>.05)this.vehicleFlipped=dx<0;
   flip=this.vehicleFlipped??false;
  }else if(carrying&&!showHandCargo){
   texture="carry";
   const carrier=state.carrier>=3?"large-basket":gear;
   const phase=Math.floor(this.walkCycle/116)%4;
   const stride=this.isWalking&&phase%2===1;
   const load=carrier!=="hands"&&partial?"-partial":"";
   frame=carrier+load+"-"+this.facing+(stride?"-walk":"-idle");
   if(stride&&this.facing!=="side")flip=phase===3;
  }else{
   frame=watering?"watering":this.facing+(this.isWalking?"-step-"+step:"-idle");
   if(watering)flip=this.actionFacingX<0;
  }
  if(this.hero.texture.key!==texture||this.hero.frame.name!==frame){
   this.hero.setTexture(texture,frame);
   const height=this.hero.frame.height;
   this.hero.setOrigin(.5,texture==="farmer"?FARMER_GROUND:1-CARRY_FRAME_PADDING/height);
  }
  const suspension=driving&&this.isWalking&&!MOTION.matches?
   1-.012*Math.abs(Math.sin(this.walkCycle/46)):1;
  this.hero.setFlipX(flip).setScale(FARMER_SCALE,FARMER_SCALE*suspension);
  this.hero.setPosition(this.heroX,this.heroY).setDepth(this.heroY+6);
  this.shadow.setPosition(this.heroX,this.heroY-3).setDepth(this.heroY-5)
   .setScale(driving?(gear==="tractor"?2.6:1.9):1,driving?1.25:1);
  this.vehicleCargo.forEach(item=>item.setVisible(false));
  this.drawParkedVehicle(gear);
  if(showMixedCargo)this.drawVehicleCargo(gear,this.hero,this.facing);
  this.drawHandCargo(showHandCargo);
  this.hero.setTint(driving&&state.carrier===4&&ops.tractor(state).level?0xffe0a7:0xffffff);
  this.expansions?.draw(state,this.time.now);
  this.estate?.update(state,this.time.now);
  const juiceSite=window.SunpatchJuiceryScene.SITE;
  const juiceVisible=this.visualAt(juiceSite.x,juiceSite.y,280);
  if(juiceVisible)this.juicery?.update(state,this.time.now);
  else this.juicery?.hide();
  if(this.neighborhood&&this.laneView&&this.visualAt(this.heroX,this.heroY)&&this.time.now>=(this.nextLaneDraw||0)){
   this.nextLaneDraw=this.time.now+250;
   this.neighborhood.update(state);
   if(this.laneExtent!==this.worldWidth)this.fitCamera();
  }
 }
 drawContract(){
  if(!this.mapDrawing())return;
  const driver=state.operations.driver,field=driver.field;
  const show=ops.driverActive(state)&&field>=0;
  const hide=()=>{
   if(!this.contractDrawn)return;
   this.contractDrawn=false;this.contractVehicle.setVisible(false);this.contractShadow.setVisible(false);
   this.contractCargo.forEach(item=>item.setVisible(false));
  };
  if(!show){hide();return;}
  const bay=FIELD_TRANSIT[field].bay,gate=FIELD_TRANSIT[field].lane;
  const p=driver.unloading?1:Phaser.Math.Clamp((state.dayClock-driver.started)/Math.max(1,driver.arrival-driver.started),0,1);
  const loading=driver.phase==="loading",returning=driver.phase==="returning";
  const points=driver.regionalRoute?(loading?[MARKET.approach,MARKET_VEHICLE_BAY]:returning?[MARKET.approach,MARKET_VEHICLE_BAY]:[MARKET_VEHICLE_BAY,MARKET.approach]):driver.groceryRoute?(returning?[MARKET_VEHICLE_BAY,MARKET.approach]:[MARKET.approach,MARKET_VEHICLE_BAY]):returning?[MARKET_VEHICLE_BAY,{x:MARKET_VEHICLE_BAY.x,y:gate.y},gate,bay]:
   loading?[gate,bay]:[bay,gate,{x:MARKET_VEHICLE_BAY.x,y:gate.y},MARKET_VEHICLE_BAY];
  const fraction=loading?Math.min(1,p/.65):p;
  const distances=points.slice(1).map((point,i)=>Math.hypot(point.x-points[i].x,point.y-points[i].y));
  let left=fraction*distances.reduce((a,b)=>a+b,0),i=0;
  while(i<distances.length-1&&left>distances[i]){left-=distances[i];i++;}
  const a=points[i],b=points[i+1],t=distances[i]?left/distances[i]:1;
  const x=Phaser.Math.Linear(a.x,b.x,t),y=Phaser.Math.Linear(a.y,b.y,t),dx=b.x-a.x,dy=b.y-a.y;
  if(!this.visualAt(x,y,220)){hide();return;}
  if(!this.contractDrawn){this.contractDrawn=true;this.contractVehicle.setVisible(true);this.contractShadow.setVisible(true);}
  this.contractCargo.forEach(item=>item.setVisible(false));
  const stationary=loading&&p>=.65,view=stationary?"park":rules.facing(dx,dy,"side");
  const capacity=driver.loadCapacity||ops.driverCapacity(state,driver.tier);
  const cargo=driver.regionalRoute?rules.regional.cargo(state):driver.groceryRoute&&driver.phase==="hauling"?rules.production.stockTotals(state,"grocery-freight"):
   Array.isArray(driver.loads)?ops.driverCargo(state):{};
  let quantity=Object.values(cargo).reduce((n,count)=>n+count,0);
  if(!driver.groceryRoute&&!driver.regionalRoute&&!Array.isArray(driver.loads)&&!returning&&(!loading||stationary)){
   const allowance=loading?Math.floor(capacity*(p-.65)/.35):capacity;
   for(const [crop,n] of Object.entries(state.crates[field].cargo)){
    const take=Math.min(n,allowance-quantity);if(take>0){cargo[crop]=take;quantity+=take;}
   }
  }
  const scale=.53+Math.min(4,state.logistics.autoTractor||0)*.035;
  const frame=stationary?"tractor-park":"tractor-empty-"+view;
  const bounce=stationary||MOTION.matches?0:Math.sin(this.time.now/68)*1.5;
  this.contractVehicle.setFrame(frame).setOrigin(.5,1-CARRY_FRAME_PADDING/this.contractVehicle.frame.height)
   .setScale(scale,scale*(1-bounce*.009)).setTint(driver.delegated?0xd1e9b8:0xf4cd9a).setFlipX(dx<0).setPosition(x,y+bounce).setDepth(y+2);
  this.contractShadow.setPosition(x,y-3).setDepth(y-1).setScale(scale*1.6,1);
  if(quantity)this.drawCargo(this.contractCargo,this.cargoSpot("tractor",this.contractVehicle,view),cargo,quantity,capacity,y+3);
 }
 mapDrawing(){return !document.hidden&&this.mapGraphics!==false;}
 visualAt(x,y,padding){return this.mapDrawing()&&window.SunpatchVisualLifecycle.intersects(this.cameras.main,x,y,padding);}
 performanceCount(name){visualLifecycle.count(name);}
 syncMapVisuals(){
  // The Market counter intentionally shares the exterior view. Small dialogs
  // retain the background artwork, but stop its decorative animation.
  const covered=mapCovered();
  const marketCounter=marketUI.isOpen()&&marketUI.dialog.dataset.mode==="counter";
  const foreground=covered||modalOpen()&&!marketCounter;
  const previous=this.mapGraphics;
  const current=visualLifecycle.sync({hidden:document.hidden,covered,foreground});
  this.mapGraphics=current.drawMap;
  if(this.sys.settings.visible!==current.renderMap)this.sys.setVisible(current.renderMap);
  if(current.drawMap&&previous===false){this.drawBeds();renderHUD();}
  visualLifecycle.step();
 }
 managementCounts(){
  const now=performance.now();
  if(this.managementFarm!==state||now>=(this.nextManagementCounts||0)){
   this.managementFarm=state;
   this.nextManagementCounts=now+2000;
   this.staffingCounts={
    gaps:ops.uncovered(state).filter(entry=>entry.current).length,
    reports:ops.managerReports(state).length
   };
  }
  return this.staffingCounts;
 }
 stepEconomy(t,elapsed,focused){
  const dawn=rules.advanceDay(state,elapsed*(25/12),focused);
  if(focused){
   this.restaurantElapsed=(this.restaurantElapsed||0)+elapsed;
   if(this.restaurantElapsed>=100){
    ops.withRoster(state,()=>restaurantUI.tick(this.restaurantElapsed));
    this.restaurantElapsed=0;
   }
  }
  const groceryRoute=state.operations.driver.groceryRoute;
  if(focused&&t>=(this.nextDriverCheck||0)){
   this.nextDriverCheck=t+100;
   if(ops.tickDriver(state,marketRules.deliverCrate)){
    if(groceryRoute||state.operations.driver.groceryRoute)groceryUI.render();
    save();
   }
  }
  renderStage="Run market, bakery and factories";
  this.updateMarket(t,elapsed,state.dayClock,focused);
  renderStage="Run payroll and operations";
  if(focused&&t>=(this.nextManagerCheck||0)){
   this.nextManagerCheck=t+2000;
   const updated=ops.managerTick(state,marketUI.atCounter()?"market":kitchen.isOpen()?"bakery":productionRoom.active()||homestead.department());
   if(updated){this.nextManagementCounts=0;save();}
  }
  if(focused&&(dawn||t>=(this.nextBriefing||0))){
   this.nextBriefing=t+5000;
   this.briefingItems=ops.briefing(state,{detailed:false});
   if(ops.trackBriefing(state,this.briefingItems))save();
  }
  if(dawn){production.tickDay(state);rules.regional?.review(state);}
  if(focused&&(dawn||t>=this.payrollAt)){
   this.payrollAt=t+500;
   const beforeLoans=state.business.loans.filter(loan=>loan.overdue).length;
   const accountsChanged=business.tickDay(state);
   const arrears=state.business.loans.filter(loan=>loan.overdue).length;
   if(arrears>beforeLoans)feedback("Payment overdue · Review Finance in the farm office",4800);
   else if(dawn&&state.business.loans.some(loan=>loan.due===rules.dayNumber(state.dayClock)+1))
    feedback("Financing payment due tomorrow · Farm office",3600);
   const fieldPaid=rules.payFieldWorkers(state);
   const haulerPaid=rules.payHauler(state);
   const plantersPaid=rules.payPlanters(state);
   const reliefPaid=rules.payRelief(state);
   const marketPaid=marketRules.payWorker(state),bakeryPaid=bakeryRules.tickPayroll(state),restaurantPaid=rules.restaurant.payroll(state);
   // Legacy manual yards no longer control the ledger. Keep their live trip manifests.
   const legacyYard=state.transit.manual;
   if(legacyYard)rules.transit.handOver(state);
   const transitChanged=rules.transit.tick(state)||legacyYard;
   if(transitOffice.active())transitOffice.render();
   const shift=ops.clock(state).index;
   let laneChanged=false;
   if(state.neighborhood.open&&(dawn||shift!==this.lastLaneShift||t>=(this.nextLaneReview||0))){
    this.lastLaneShift=shift;this.nextLaneReview=t+2000;
    laneChanged=rules.neighborhood.tick(state);
   }
   const prosperityChanged=rules.prosperity.tick(state);
   if(dawn||accountsChanged||laneChanged||prosperityChanged||transitChanged||fieldPaid||haulerPaid||plantersPaid||reliefPaid||marketPaid||bakeryPaid||restaurantPaid){
    if(dawn&&!accountsChanged&&(state.ledger[rules.ledgerDay(state)]?.wages||0)>0)feedback("Wages · "+state.ledger[rules.ledgerDay(state)].wages+" gold");
    save();
   }else if(state.dayClock-this.daySavedAt>=5000)save();
  }
 }
 update(t,delta){
  if(gameFailed)return;
  this.syncMapVisuals();
  renderStage="Update restored crops and farm controls";
  const dt=Math.min(50,delta);
  this.tintClock+=dt;uiClock+=dt;
  if(document.hidden)return;
  const now=Date.now();
  const carrier=state.carrier;
  // Crop deadlines use wall time. Direct interactions still check immediately.
  if(t>=(this.nextCropCheck||0)){
   this.nextCropCheck=t+200;
   if(rules.update(state,now)){
    if(carrier!==state.carrier)feedback(`${rules.CARRIERS[carrier].name} unavailable. Using ${rules.CARRIERS[state.carrier].name} · capacity ${rules.capacity(state)}.`);
    save();this.bedsDirty=true;
   }
  }
  if(this.mapDrawing()&&window.SunpatchVisualLifecycle.cameraChanged(this.bedCamera,this.cameras.main))this.drawBeds();
  if(this.tintClock>=500){
   this.tintClock=0;
   if(this.mapDrawing()&&state.plots.slice(0,state.unlocked).some(p=>p.phase==="growing"))this.drawBeds();
  }
  if(uiClock>=(saver.checked?1000:500))renderHUD();
  const focused=document.hasFocus();
  const elapsed=this.economyTime===undefined?delta:Math.min(250,Math.max(0,t-this.economyTime));
  this.economyTime=t;
  if(focused&&t>=(this.nextBusinessNotice||0)){
   this.nextBusinessNotice=t+900;
   notifyCollectionContract();
   notices.tick(state,!modalOpen()&&!this.destination&&!this.pointerDrag&&!this.vehicleActive&&!this.isWalking,this.briefingItems||[]);
  }
  this.stepEconomy(t,elapsed,focused);
  this.drawContract();
  renderStage="Run field workers and haulers";
  ops.withRoster(state,()=>{
   this.crew.update(state,t,dt,focused,now);
   this.planters.update(state,t,dt,focused,now);
   this.relief.update(state,t,dt,focused,now);
   this.hauler.update(state,t,dt,focused,now);
  });
  if(this.bedsDirty&&this.mapDrawing()){this.bedsDirty=false;this.drawBeds();}
  renderStage="Run farm navigation and draw sprites";
  if(modalOpen()){this.isWalking=false;this.drawHeroPose();return;}
  let dx=0,dy=0,free=false;
  if(this.keys&&!this.vehicleActive){
   const k=this.keys;
   dx=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown);
   dy=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
   if(dx||dy){this.cancelWalk();free=true;}
  }
  if(this.pointerDrag?.moved&&!this.vehicleActive){
   dx=this.pointerDrag.dx;dy=this.pointerDrag.dy;
   this.cancelWalk();free=true;
  }
  if(!free&&this.route.length){
   dx=this.route[0].x-this.heroX;dy=this.route[0].y-this.heroY;
  }
  this.isWalking=false;
  const length=Math.hypot(dx,dy);
  if(length>.03){
   const startX=this.heroX,startY=this.heroY;
   const kind=this.destination?.kind;
   const speed=this.vehicleActive?(state.carrier===4?ops.tractorMotion(state).travelSpeed:1060):free?330:
    kind==="walk"?455:kind==="market"||kind==="cover-market"||kind==="board-vehicle"||kind==="lane-approach"?880:620;
   const step=free?speed*dt/1000:Math.min(length,speed*dt/1000);
   let nx=startX+dx/length*step,ny=startY+dy/length*step;
   if(free&&this.visibleGround){
    const {left,right,top,bottom}=this.visibleGround;
    nx=Phaser.Math.Clamp(nx,Math.min(startX,left),Math.max(startX,right));
    ny=Phaser.Math.Clamp(ny,Math.min(startY,top),Math.max(startY,bottom));
   }
   const laneStart=window.SunpatchNeighborhoodScene?.START;
   if(!this.neighborhood&&state.neighborhood.open&&nx>=laneStart)this.ensureNeighborhood();
   if(this.canStep(nx,ny)){
    this.heroX=nx;this.heroY=ny;
   }else if(free){
    if(this.canStep(nx,this.heroY))this.heroX=nx;
    else if(this.canStep(this.heroX,ny))this.heroY=ny;
   }
   if(this.neighborhood&&state.neighborhood.open&&(startX>=laneStart)!==(this.heroX>=laneStart)){
    const inLane=this.heroX>=laneStart;
    if(this.laneView!==inLane){
     this.laneView=inLane;this.fitCamera();this.renderHUD();
    }
   }
   const movedX=this.heroX-startX,movedY=this.heroY-startY;
   if(this.vehicleActive)this.tripDistance+=Math.hypot(movedX,movedY);
   if(Math.hypot(movedX,movedY)>.01){
    this.isWalking=true;this.walkCycle+=dt;
    this.drawHeroPose(movedX,movedY);
   }
  }
  if(!this.isWalking)this.drawHeroPose();
  if(this.destination?.kind==="haul-market"||this.destination?.kind==="market")this.followMarketTrip(dt);
  if(!free&&this.route.length){
   const target=this.route[0];
   if(Math.hypot(target.x-this.heroX,target.y-this.heroY)<1){
    this.route.shift();
    this.stuckTime=0;
    if(!this.route.length)this.finishWalk();
   }else if(this.isWalking){
    this.stuckTime=0;
   }else{
    this.stuckTime+=dt;
    if(this.stuckTime>420)this.retryApproach();
   }
  }

 }
}
function checkGraphicsRecovery(){
 if(!contextLostAt||productionRoom.grainPlaying()||performance.now()<contextLostAt+8000)return;
 captureCheckpoint(true);
 renderFailure(new Error("WebGL context could not be restored."),"context");
}
async function bootGame(text,canvas=false){
 if(gameStarted)return;
 gameStarted=true;
 try{
  stage("Load employee identity catalogue");
  await window.SunpatchEmployeeIdentities.ready;
  rendererType=canvas?"Canvas requested":"Automatic";
  if(managed){
   stage("Read save JSON");
   const raw=text===null?null:JSON.parse(text);
   if(raw&&(!Number.isInteger(raw.version)||raw.version>state.version))
    throw new Error("This save requires a newer version of Sunpatch.");
   stage("Normalize save");
   state=rules.normalize(raw,Date.now(),stage);
   resetId=raw?.resetId;
  }else{
   stage("Read and normalize browser save");
   openSaved(key);
  }
  stage("Start Phaser renderer");
  new Phaser.Game({type:canvas?Phaser.CANVAS:Phaser.AUTO,parent:"stage",width:Math.max(320,STAGE.clientWidth),
   height:Math.max(380,STAGE.clientHeight),backgroundColor:"#9cca76",
   scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},
   render:{pixelArt:false,antialias:true,roundPixels:false},input:{activePointers:1},
   callbacks:{postBoot(game){
    setRenderer(game);
    paceFarm(game);
    game.canvas.addEventListener("webglcontextlost",event=>{
     event.preventDefault();
     if(!gameReady){renderFailure(new Error("WebGL context lost during startup."),"context");return;}
     contextLostAt=performance.now();
     clearTimeout(contextWatch);
     contextWatch=setTimeout(checkGraphicsRecovery,8100);
    });
    game.canvas.addEventListener("webglcontextrestored",()=>{
     contextLostAt=0;clearTimeout(contextWatch);scene?.drawBeds();
    });
   }},
   scene:[LittleFarm]});
 }catch(error){renderFailure(error);}
}
startManaged=bootGame;
if(!managed&&!gameFailed)bootGame();
})();

