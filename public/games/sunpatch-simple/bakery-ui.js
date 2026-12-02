/* Bakery buying, production, and counter controls. */
(function(){
"use strict";

const farmRules=window.SunpatchSimple;
const bakery=window.SunpatchBakery;
const tabs={kitchen:"Kitchen",supplies:"Supplies",orders:"Orders",upgrades:"Upgrades"};
const number=new Intl.NumberFormat();
const coins=amount=>`${number.format(amount)} coins`;
const seconds=duration=>`${Math.ceil(Math.max(0,duration)/1000)}s`;

function make(tag,className="",value=""){
 const node=document.createElement(tag);
 node.className=className;
 node.textContent=value;
 return node;
}
function setText(node,value){
 if(node.textContent!==value)node.textContent=value;
}
function ingredientChips(node,farm,formula){
 const groups=[[formula.crops||{},farmRules.CROPS,farm.market.stock],[formula.ingredients||{},bakery.INGREDIENTS,farm.bakery.pantry]];
 const items=groups.flatMap(([required,defs,stock])=>Object.entries(required).map(([id,qty])=>({
  ...defs[id],qty,onHand:stock[id]||0
 })));
 const key=JSON.stringify(items);
 if(node.dataset.chips===key)return;
 node.dataset.chips=key;
 node.replaceChildren(...items.map(({icon,name,qty,onHand})=>{
  const enough=onHand>=qty,chip=make("span","bakery-chip",`${icon} ${qty} ${enough?"✓":"!"}`);
  chip.dataset.ready=String(enough);
  chip.title=`${name}: ${onHand} available, ${qty} needed`;
  chip.setAttribute("aria-label",chip.title);
  return chip;
 }));
}
function actionButton(action,id){
 const button=make("button");
 button.type="button";
 button.dataset.bakeryAction=action;
 if(id!==undefined)button.dataset.id=id;
 return button;
}
function card(title,icon){
 const element=make("article","bakery-card");
 const heading=make("h3","",`${icon} ${title}`);
 const summary=make("p","bakery-detail");
 const details=make("p","bakery-detail");
 const status=make("p","bakery-status");
 const row=make("div","bakery-actions");
 element.append(heading,summary,details,status,row);
 return {element,heading,summary,details,status,row};
}

function mount({getFarm,onChange,onLivestock}){
 const dialog=make("dialog","farm-dialog bakery-dialog");
 dialog.id="bakeryDialog";
 dialog.setAttribute("aria-labelledby","bakeryTitle");
 dialog.innerHTML=`
  <header class="bakery-heading">
   <div><h2 id="bakeryTitle">Sunpatch Bakery</h2><p class="bakery-subtitle"></p></div>
   <button type="button" class="secondary bakery-close" aria-label="Close bakery" autofocus>×</button>
  </header>
  <nav class="bakery-tabs" aria-label="Bakery sections"></nav>
  <p class="bakery-notice" role="status" hidden></p>
  <div class="bakery-panels"></div>`;
 const subtitle=dialog.querySelector(".bakery-subtitle");
 const message=dialog.querySelector(".bakery-notice");
 const nav=dialog.querySelector(".bakery-tabs");
 const panelContainer=dialog.querySelector(".bakery-panels");
 const panels={};
 const buttons={};
 let activeTab="upgrades";
 for(const [id,label] of Object.entries(tabs)){
  const button=make("button","secondary",label);
  const panel=make("section","bakery-panel");
  button.type="button";
  button.id=`bakery${label}Tab`;
  button.dataset.bakeryTab=id;
  panel.id=`bakery${label}Panel`;
  panel.setAttribute("aria-labelledby",button.id);
  button.setAttribute("aria-controls",panel.id);
  panel.hidden=true;
  nav.append(button);
  panelContainer.append(panel);
  panels[id]=panel;
  buttons[id]=button;
 }

 const ovenStatus=make("p","bakery-band");
 const jobs=make("ul","bakery-jobs");
 jobs.setAttribute("aria-label","Batches in the oven");
 const recipeGrid=make("div","bakery-cards");
 panels.kitchen.append(ovenStatus,jobs,recipeGrid);
 const recipeCards={};
 for(const [id,recipe] of Object.entries(bakery.RECIPES)){
  const entry=card(recipe.name,recipe.icon);
  entry.element.dataset.bakeryRecipe=id;
  const inventory=make("span","bakery-inventory");
  entry.heading.after(inventory);
  const license=actionButton("unlock-recipe",id);
  const bakeButton=actionButton("bake",id);
  entry.row.append(license,bakeButton);
  recipeGrid.append(entry.element);
  entry.summary.classList.add("bakery-chips");
  const info=make("details","bakery-recipe-detail");
  info.append(make("summary","","Batch details"),entry.details);
  entry.summary.after(info);
  setText(entry.details,`${recipe.yield} per batch. Sells for ${coins(recipe.unitValue)} each. Crops are drawn from market stock.`);
  setText(license,`Unlock · ${coins(recipe.licensePrice)}`);
  license.setAttribute("aria-label",`Unlock ${recipe.name} for ${coins(recipe.licensePrice)}`);
  bakeButton.setAttribute("aria-label",`Bake ${recipe.name} for ${coins(recipe.bakeFee)}`);
  recipeCards[id]={...entry,inventory,license,bakeButton};
 }

 const pantry=make("dl","bakery-pantry");
 const pantryCounts={};
 for(const [id,ingredient] of Object.entries(bakery.INGREDIENTS)){
  const item=make("div","bakery-pantry-item");
  const label=make("dt","",`${ingredient.icon} ${ingredient.name}`);
  const count=make("dd");
  item.append(label,count);
  pantry.append(item);
  pantryCounts[id]=count;
 }
 const supplyGrid=make("div","bakery-cards");
 const livestockNav=make("div","dialog-actions");
 for(const [id,spec] of Object.entries(bakery.LIVESTOCK)){
  const button=make("button","secondary",`${spec.icon} ${spec.label}`);
  button.type="button";
  button.addEventListener("click",()=>{dialog.close();onLivestock(id);});
  livestockNav.append(button);
 }
 panels.supplies.append(pantry,livestockNav,supplyGrid);
 const wheatDetails=bakery.SUPPLIES.wheat;
 const wheat=card(bakery.INGREDIENTS.wheat.name,bakery.INGREDIENTS.wheat.icon);
 const wheatButton=actionButton("buy-wheat");
 setText(wheat.summary,`${wheatDetails.quantity} per delivery`);
 setText(wheatButton,`Buy wheat · ${coins(wheatDetails.price)}`);
 wheat.row.append(wheatButton);
 supplyGrid.append(wheat.element);
 const processingCards={};
 for(const [id,settings] of Object.entries(bakery.PROCESSING)){
  const ingredient=bakery.INGREDIENTS[id];
  const entry=card(ingredient.name,ingredient.icon);
  const button=actionButton("process",id);
  entry.row.append(button);
  supplyGrid.append(entry.element);
  entry.summary.classList.add("bakery-chips");
  setText(entry.details,`＋ ${settings.quantity} ${ingredient.icon}`);
  setText(button,`Make ${ingredient.name.toLowerCase()} · ${coins(settings.price)}`);
  processingCards[id]={...entry,button};
 }

 const orderSummary=make("p","bakery-band");
 const orderList=make("div","bakery-cards");
 const emptyOrders=make("p","bakery-detail");
 const surplus=card("Surplus counter stock","🧺");
 const surplusButton=actionButton("wholesale");
 setText(surplus.details,"Goods reserved for waiting customers stay on the shelf.");
 surplus.row.append(surplusButton);
 panels.orders.append(orderSummary,emptyOrders,orderList,surplus.element);
 const orderCards=new Map();

 const upgradeGrid=make("div","bakery-cards");
 panels.upgrades.append(upgradeGrid);
 const upgradeCards={};
 const upgrades={
  bakery:{label:"Bakery",icon:"🥐",tiers:bakery.BAKERY_TIERS,level:"level",
   next:bakery.nextBakeryUpgrade,canBuy:bakery.canUpgradeBakery,buy:bakery.upgradeBakery},
  dairy:{label:"Cattle & dairy",icon:"🐄",tiers:bakery.DAIRY_TIERS,level:"dairyLevel",
   next:bakery.nextDairyUpgrade,canBuy:bakery.canUpgradeDairy,buy:bakery.upgradeDairy},
  coop:{label:"Chicken coop",icon:"🐔",tiers:bakery.COOP_TIERS,level:"coopLevel",
   next:bakery.nextCoopUpgrade,canBuy:bakery.canUpgradeCoop,buy:bakery.upgradeCoop}
 };
 for(const [id,upgrade] of Object.entries(upgrades)){
  const entry=card(upgrade.label,upgrade.icon);
  const button=actionButton(`upgrade-${id}`);
  entry.row.append(button);
  upgradeGrid.append(entry.element);
  upgradeCards[id]={...entry,button};
 }

 function renderKitchen(farm){
  const state=farm.bakery;
  const slots=bakery.BAKERY_TIERS[state.level]?.slots||0;
  setText(ovenStatus,state.level?`${state.jobs.length} / ${slots} oven slots in use`:"Build the bakery to open the kitchen.");
  const activeJobs=state.jobs.map(job=>({...job,seconds:seconds(job.dueAt-state.clock)}));
  const jobKey=activeJobs.map(job=>job.id+":"+job.seconds).join("|");
  if(jobs.dataset.jobs!==jobKey){
   jobs.replaceChildren(...activeJobs.map(job=>{
    const recipe=bakery.RECIPES[job.recipe],item=make("li","bakery-job",`${recipe.icon} ${recipe.name} · ${job.seconds}`);
    const progress=make("progress");
    progress.max=job.dueAt-job.startedAt;progress.value=Math.max(0,state.clock-job.startedAt);
    progress.setAttribute("aria-label",`${recipe.name} baking progress`);
    item.append(progress);
    return item;
   }));
   jobs.dataset.jobs=jobKey;
  }
  for(const [id,entry] of Object.entries(recipeCards)){
   const recipe=bakery.RECIPES[id];
   const unlocked=state.licenses[id]===true;
   const enoughLevel=state.level>=recipe.level;
   ingredientChips(entry.summary,farm,recipe);
   entry.inventory.hidden=!unlocked;
   setText(entry.inventory,`🧺 ${state.products[id]||0}`);
   entry.license.hidden=unlocked;
   entry.license.disabled=!bakery.canUnlockRecipe(farm,id);
   entry.bakeButton.hidden=!unlocked;
   entry.bakeButton.disabled=!bakery.canBake(farm,id);
   const recipeTime=Math.round(recipe.bakeMs*(bakery.BAKERY_TIERS[state.level]?.bakeMultiplier||1));
   setText(entry.bakeButton,`Bake · 🪙 ${recipe.bakeFee}`);
   setText(entry.status,enoughLevel?`⏱ ${seconds(recipeTime)} · ×${recipe.yield} · 🪙 ${recipe.unitValue} each`:
    `Requires ${bakery.BAKERY_TIERS[recipe.level].name}`);
  }
 }

 function renderSupplies(farm){
  const state=farm.bakery;
  for(const [id,count] of Object.entries(pantryCounts))setText(count,String(state.pantry[id]||0));
  wheatButton.disabled=!bakery.canBuySupply(farm,"wheat");

  for(const [id,entry] of Object.entries(processingCards)){
   entry.button.disabled=!bakery.canProcess(farm,id);
   ingredientChips(entry.summary,farm,bakery.PROCESSING[id]);
  }
 }

 function addOrder(order){
  const element=make("article","bakery-card bakery-order");
  element.dataset.bakeryOrder=order.id;
  const heading=make("div","bakery-order-heading");
  const portrait=make("span","bakery-portrait");
  portrait.setAttribute("aria-hidden","true");
  const copy=make("div","bakery-order-customer");
  const name=make("h3");
  const kind=make("p","bakery-detail");
  const timer=make("span","bakery-timer");
  copy.append(name,kind);
  heading.append(portrait,copy,timer);
  const request=make("p","bakery-request");
  const availability=make("p","bakery-status");
  const button=actionButton("serve",order.id);
  element.append(heading,request,availability,button);
  orderList.append(element);
  return {element,portrait,name,kind,timer,request,availability,button};
 }

 function renderOrders(farm){
  const state=farm.bakery;
  setText(orderSummary,`${state.orders.length} waiting · ${state.sold} served`);
  emptyOrders.hidden=state.orders.length>0;
  setText(emptyOrders,!state.level?"Open the bakery to welcome customers.":
   Object.keys(state.licenses).length?"More customers are on the way.":"Customers arrive once you unlock a recipe.");
  const currentIds=new Set(state.orders.map(order=>order.id));
  for(const [id,entry] of orderCards){
   if(currentIds.has(id))continue;
   if(entry.element.contains(document.activeElement))buttons.orders.focus();
   entry.element.remove();
   orderCards.delete(id);
  }
  for(const order of state.orders){
   const entry=orderCards.get(order.id)||addOrder(order);
   orderCards.set(order.id,entry);
   entry.portrait.style.backgroundPosition=`${(order.avatar%4)*100/3}% 50%`;
   setText(entry.name,order.name);
   setText(entry.kind,order.kind==="bulk"?"Bulk bakery order":"Household order");
   const remaining=order.dueAt-state.clock;
   setText(entry.timer,seconds(remaining));
   entry.timer.dataset.urgent=String(remaining<=15000);
   entry.timer.title=`${seconds(remaining).slice(0,-1)} seconds until ${order.name} leaves`;
   setText(entry.request,Object.entries(order.items).map(([id,quantity])=>`${bakery.RECIPES[id].icon} ×${quantity}`).join(" · "));
   const missing=Object.entries(order.items).filter(([id,quantity])=>(state.products[id]||0)<quantity)
    .map(([id,quantity])=>`${bakery.RECIPES[id].icon} ×${quantity-(state.products[id]||0)}`);
   setText(entry.availability,missing.length?`Need ${missing.join(" · ")}`:"Ready to serve");
   entry.availability.dataset.short=String(Boolean(missing.length));
   entry.button.disabled=!bakery.canServe(farm,order.id);
   entry.button.setAttribute("aria-label",`Serve ${order.name} for ${coins(order.reward)}`);
   setText(entry.button,`Serve · ${coins(order.reward)}`);
  }
  const overflow=bakery.wholesaleDetails(farm);
  surplus.element.hidden=!overflow.count;
  setText(surplus.summary,`${overflow.count} spare baked ${overflow.count===1?"good":"goods"}`);
  setText(surplusButton,`Sell surplus · ${coins(overflow.earned)}`);
 }

 function renderUpgrades(farm){
  const state=farm.bakery;
  for(const [id,upgrade] of Object.entries(upgrades)){
   const entry=upgradeCards[id],tier=upgrade.tiers[state[upgrade.level]];
   const next=upgrade.next(farm);
   const owns=Boolean(state[upgrade.level]);
   const isOven=id==="bakery";
   const ingredient=id==="dairy"?"milk":"eggs";
   const clock=id==="dairy"?state.nextMilkAt:state.nextEggAt;
   const capacity=tierInfo=>isOven?`${tierInfo.slots} ${tierInfo.slots===1?"oven":"ovens"}${
    tierInfo.bakeMultiplier<1?` · ${Math.round((1-tierInfo.bakeMultiplier)*100)}% shorter bakes`:""}`:
    `${tierInfo.quantity} ${ingredient} every ${seconds(tierInfo.intervalMs)}`;
   const details=owns?`${tier.name} · ${capacity(tier)}`:isOven?"Open a farm-to-counter bakery.":
    id==="dairy"?"Raise cattle to produce milk for baking and butter.":"Raise hens to collect eggs while you play.";
   setText(entry.summary,details);
   setText(entry.details,next?`Next: ${next.name} · ${capacity(next)}`:"Fully upgraded");
   const gate=[
    next?.beds>farm.unlocked?`${farm.unlocked} / ${next.beds} beds`:"",
    next?.harvests>farm.harvests?`${farm.harvests} / ${next.harvests} harvests`:""
   ].filter(Boolean).join(" · ");
   const status=gate?`Requires ${gate}`:!isOven&&!state.level?"Build the bakery to open the pantry.":
    !isOven&&owns?(clock?`⏳ ${seconds(clock-state.clock)}`:"Manage feeding in Supplies"):"";
   setText(entry.status,status);
   entry.button.hidden=!next;
   entry.button.disabled=!next||!upgrade.canBuy(farm);
   setText(entry.button,next?`${owns?"Upgrade":isOven?"Build bakery":id==="dairy"?"Build dairy":"Build coop"} · ${coins(next.price)}`:"");
  }
 }

 function selectTab(id){
  if(!panels[id])return;
  activeTab=id;
  for(const key of Object.keys(panels)){
   panels[key].hidden=key!==id;
   buttons[key].setAttribute("aria-pressed",String(key===id));
  }
  if(dialog.open){
   dialog.scrollTop=0;
   render();
  }
 }

 function showMessage(value){
  message.hidden=!value;
  setText(message,value||"");
 }

 function render(events=[]){
  if(!dialog.open)return;
  const farm=getFarm();
  const state=farm?.bakery;
  if(!state)return;
  const tier=bakery.BAKERY_TIERS[state.level];
  setText(subtitle,`${state.level?tier.name:"Building unopened"} · ${coins(farm.coins)} available`);
  if(activeTab==="kitchen")renderKitchen(farm);
  if(activeTab==="supplies")renderSupplies(farm);
  if(activeTab==="orders")renderOrders(farm);
  if(activeTab==="upgrades")renderUpgrades(farm);
  const notice=events.find(event=>event.message&&(event.type==="baked"||event.type==="expired"));
  if(notice)showMessage(notice.message);
 }

 const actions={
  "upgrade-bakery":bakery.upgradeBakery,
  "upgrade-dairy":bakery.upgradeDairy,
  "upgrade-coop":bakery.upgradeCoop,
  "unlock-recipe":bakery.unlockRecipe,
  bake:bakery.bake,
  "buy-wheat":farm=>bakery.buySupply(farm,"wheat"),
  process:bakery.process,
  serve:bakery.serve,
  wholesale:bakery.wholesale
 };
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button)return;
  const {bakeryTab,bakeryAction,id}=button.dataset;
  if(bakeryTab){selectTab(bakeryTab);return;}
  const action=actions[bakeryAction];
  if(!action||!dialog.open)return;
  const result=action(getFarm(),id);
  if(result.ok){
   onChange(result);
   if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
    message.animate([{opacity:.55,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],250);
  }
  render();
  showMessage(result.message);
 });
 dialog.querySelector(".bakery-close").addEventListener("click",()=>dialog.close());
 document.body.append(dialog);

 function open(tab){
  const state=getFarm()?.bakery;
  if(!state||!dialog.open&&document.querySelector("dialog[open]"))return;
  showMessage("");
  selectTab(tabs[tab]?tab:state.level?"kitchen":"upgrades");
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  render();
 }
 return {dialog,open,close:()=>dialog.close(),render,isOpen:()=>dialog.open};
}

window.SunpatchBakeryUI={mount};
})();
