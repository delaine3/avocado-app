/* Bakery buying, production, and counter controls. */
(function(){
"use strict";

const farmRules=window.SunpatchSimple;
const bakery=window.SunpatchBakery;
const tabs={kitchen:"Kitchen",supplies:"Supplies",orders:"Orders",factories:"Factories",staff:"Staff",upgrades:"Upgrades"};
const number=new Intl.NumberFormat();
const explain=(...args)=>window.SunpatchPolish.explain(...args);
const misses=(farm,inputs)=>inputs.flatMap(({id,from,qty})=>{
 const lack=qty-(farmRules.production.stock(farm,from)[id]||0);
 return lack>0?["Need "+lack+" more "+(farmRules.CROPS[id]?.name||bakery.INGREDIENTS[id]?.name||id)]:[];
});
const gold=amount=>`${number.format(amount)} gold`;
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
function icon(id,size){
 const image=window.SunpatchEstateArt?.icon(id,size);
 if(image)return image;
 return make("span","bakery-resource-fallback",id.slice(0,2));
}
function resourceLabel(node,id,label,size=24){
 node.append(icon(id,size),make("span","",label));
}
function compactFacts(node,items){
 node.replaceChildren(...items.map(([value,caption])=>{
  const item=make("span","bakery-fact");
  item.append(make("strong","",value),make("small","",caption));
  return item;
 }));
}
function ingredientChips(node,farm,formula){
 const groups=[[formula.crops||{},farmRules.CROPS,farm.market.stock],[formula.ingredients||{},bakery.INGREDIENTS,farm.bakery.pantry]];
 const items=groups.flatMap(([required,defs,stock])=>Object.entries(required).map(([id,qty])=>({
  id,name:defs[id].name,qty,onHand:stock[id]||0
 })));
 const key=JSON.stringify(items);
 if(node.dataset.chips===key)return;
 node.dataset.chips=key;
 node.replaceChildren(...items.map(({id,name,qty,onHand})=>{
  const enough=onHand>=qty,chip=make("span","bakery-chip");
  chip.append(icon(id,20),make("span","",String(qty)),make("span","bakery-chip-mark",enough?"✓":"!"));
  chip.dataset.ready=String(enough);
  chip.title=`${name}: ${onHand} available, ${qty} needed`;
  chip.setAttribute("role","img");
  chip.setAttribute("aria-label",chip.title);
  return chip;
 }));
}
function orderItems(node,items,available,missingOnly=false){
 const entries=Object.entries(items).map(([id,count])=>{
  const quantity=missingOnly?Math.max(0,count-(available[id]||0)):count;
  return {id,quantity};
 }).filter(item=>item.quantity>0);
 const key=JSON.stringify(entries);
 if(node.dataset.items===key)return entries.length;
 node.dataset.items=key;
 node.replaceChildren(...entries.map(({id,quantity})=>{
  const chip=make("span","bakery-item");
  chip.setAttribute("role","img");
  chip.setAttribute("aria-label",`${quantity} × ${bakery.RECIPES[id].name}`);
  chip.append(icon(id,24),make("span","",`×${quantity}`));
  return chip;
 }));
 return entries.length;
}
function actionButton(action,id){
 const button=make("button");
 button.type="button";
 button.dataset.bakeryAction=action;
 if(id!==undefined)button.dataset.id=id;
 return button;
}
function card(title,glyph,resource){
 const element=make("article","bakery-card");
 const heading=make("h3","bakery-card-heading");
 if(resource)resourceLabel(heading,resource,title,34);
 else setText(heading,glyph?`${glyph} ${title}`:title);
 const summary=make("p","bakery-detail");
 const details=make("p","bakery-detail");
 const status=make("p","bakery-status");
 const row=make("div","bakery-actions");
 element.append(heading,summary,details,status,row);
 return {element,heading,summary,details,status,row};
}

function mount({getFarm,onChange,onLivestock,onFarmhouse,onService,onProduction,onRequirement}){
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

 const rack=make("div","oven-rack");
 rack.setAttribute("aria-label","Oven slots");
 const ovenStatus=make("p","bakery-band");
 const jobs=make("ul","bakery-jobs");
 jobs.setAttribute("aria-label","Batches in the oven");
 const recipeGrid=make("div","bakery-cards");
 panels.kitchen.append(ovenStatus,rack,jobs,recipeGrid);
 const recipeCards={};
 for(const [id,recipe] of Object.entries(bakery.RECIPES)){
  const entry=card(recipe.name,null,id);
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
  setText(entry.details,"Crops come from market stock. Other ingredients come from your pantry.");
  setText(license,`Unlock · ${gold(recipe.licensePrice)}`);
  license.setAttribute("aria-label",`Unlock ${recipe.name} for ${gold(recipe.licensePrice)}`);
  bakeButton.setAttribute("aria-label",`Bake ${recipe.name} for ${gold(recipe.bakeFee)}`);
  recipeCards[id]={...entry,inventory,license,bakeButton};
 }

 const pantry=make("dl","bakery-pantry");
 const pantryStatus=make("p","bakery-band");
 const pantryCounts={};
 for(const [id,ingredient] of Object.entries(bakery.INGREDIENTS)){
  const item=make("div","bakery-pantry-item");
  const label=make("dt","bakery-resource-label");
  resourceLabel(label,id,ingredient.name,22);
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
 const openFactories=make("button","secondary","Factories");
 openFactories.type="button";
 openFactories.dataset.bakeryTab="factories";
 livestockNav.append(openFactories);
 panels.supplies.append(pantryStatus,pantry,livestockNav,supplyGrid);
 const wheatDetails=bakery.SUPPLIES.wheat;
 const wheat=card("Wheat delivery",null,"wheat");
 const wheatButton=actionButton("buy-wheat");
 setText(wheat.summary,`${wheatDetails.quantity} per delivery`);
 setText(wheatButton,`Buy · ${gold(wheatDetails.price)}`);
 wheatButton.setAttribute("aria-label",`Buy ${wheatDetails.quantity} wheat for ${gold(wheatDetails.price)}`);
 wheat.row.append(wheatButton);
 supplyGrid.append(wheat.element);
 const processingCards={};
 for(const [id,settings] of Object.entries(bakery.PROCESSING)){
  if(!["flour","sugar","butter"].includes(id))continue;
  const ingredient=bakery.INGREDIENTS[id];
  const entry=card(ingredient.name,null,id);
  const button=actionButton("process",id);
  entry.row.append(button);
  supplyGrid.append(entry.element);
  entry.summary.classList.add("bakery-chips");
  setText(entry.details,`Makes ${settings.quantity}`);
  setText(button,`Make · ${gold(settings.price)}`);
  button.setAttribute("aria-label",`Make ${ingredient.name.toLowerCase()} for ${gold(settings.price)}`);
  processingCards[id]={...entry,button};
 }

 const factoryCards={};
 const factoryGrid=make("div","bakery-cards bakery-factory-grid");
 panels.factories.append(factoryGrid);
 for(const [id,factory] of Object.entries(bakery.FACILITIES||{})){
  const entry=card(factory.name,null,factory.products[0]);
  const upgrade=actionButton("upgrade-factory",id);
  const work=make("div","bakery-work");
  const queue=make("ul","bakery-jobs");
  queue.setAttribute("aria-label",`${factory.name} batches in progress`);
  entry.element.tabIndex=-1;
  entry.element.dataset.bakeryFactory=id;
  const service=make("button","secondary","Service");
  service.type="button";
  service.addEventListener("click",()=>{dialog.close();onService(id);});
  const station=make("button","secondary","Work station");
  station.type="button";
  station.addEventListener("click",()=>{dialog.close();onProduction(id);});
  const staffing=make("button","secondary","Workshop staff");
  staffing.type="button";
  staffing.addEventListener("click",()=>open("staff",bakery.operatorIds().find(role=>bakery.STAFF[role].facility===id)));
  entry.row.append(upgrade,service,station,staffing);
  entry.element.append(work,queue);
  factoryGrid.append(entry.element);
  const recipes={};
  for(const product of factory.products){
   const formula=bakery.PROCESSING[product];
   const name=bakery.INGREDIENTS[product].name;
   const row=make("div","bakery-factory-formula");
   const label=make("h4","bakery-resource-label");
   resourceLabel(label,product,name);
   const inputs=make("div","bakery-chips");
   const facts=make("div","bakery-facts");
   const start=actionButton("start-process",product);
   start.setAttribute("aria-label",`Start ${name.toLowerCase()} processing`);
   setText(start,`Start · ${gold(formula.price)}`);
   row.append(label,inputs,facts,start);
   work.append(row);
   recipes[product]={inputs,facts,start};
  }
  factoryCards[id]={...entry,upgrade,service,station,staffing,work,queue,recipes};
 }

 const staffSummary=make("p","bakery-band");
 const staffGrid=make("div","bakery-cards");
 const staffHousing=make("button","secondary bakery-housing-link","Manage bunks");
 staffHousing.type="button";
 staffHousing.hidden=!onFarmhouse;
 staffHousing.addEventListener("click",()=>{dialog.close();onFarmhouse();});
 panels.staff.append(staffSummary,staffGrid,staffHousing);
 const staffCards={};
 for(const [id,role] of Object.entries(bakery.STAFF||{})){
  const entry=card(`${role.name} · ${role.role}`,role.icon);
  entry.element.tabIndex=-1;
  entry.element.dataset.bakeryRole=id;
  const hire=actionButton("hire-staff",id);
  const dismiss=actionButton("dismiss-staff",id);
  setText(hire,`Hire · ${gold(role.hirePrice+role.dailyWage)}`);
  hire.setAttribute("aria-label",`Hire ${role.name} for ${gold(role.hirePrice+role.dailyWage)} including the first shift`);
  setText(dismiss,"Dismiss");
  dismiss.setAttribute("aria-label",`Dismiss ${role.name}`);
  setText(entry.summary,role.purpose);
  setText(entry.details,`Per farm day · ${gold(role.dailyWage)}`);
  entry.row.append(hire,dismiss);
  let assignment=null,target=null,policy=null,projection=null,resolve=null;
  if(id==="baker"||bakery.operatorIds().includes(id)){
   assignment=make("select","bakery-assignment");
   assignment.dataset.bakeryAssignment=id;
   assignment.setAttribute("aria-label",id==="baker"?"Assign recipe":"Assign product");
   const assign=()=>{
    if(target&&!target.reportValidity())return;
    const result=bakery.assignStaff(getFarm(),id,assignment.value,target?.valueAsNumber,policy?.value);
    if(result.ok)onChange(result);
    showMessage(result.message);
    render();
   };
   assignment.addEventListener("change",assign);
   entry.element.append(assignment);
   if(bakery.operatorIds().includes(id)){
    target=make("input","bakery-stock-target");
    target.type="number";
    target.min="0";
    target.max="120";
    target.required=true;
    const label=make("label","bakery-target-label","Keep in bakery pantry");
    label.append(target);
    target.addEventListener("change",assign);
    policy=make("select","bakery-assignment");
    policy.setAttribute("aria-label","Pantry stock policy");
    for(const [value,name] of [["fixed","Fixed pantry goal"],["demand","Current bakery orders"],["combined","Goal + bakery orders"]]){
     const option=make("option","",name);option.value=value;policy.append(option);
    }
    policy.addEventListener("change",assign);
    projection=make("small","bakery-detail");
    resolve=make("button","secondary");
    resolve.type="button";
    resolve.onclick=()=>{
     const work=bakery.operatorWork(getFarm(),id);
     if(work.requirement)onRequirement(work.requirement,{view:"staff",id},role.name);
    };
    entry.element.append(policy,label,projection,resolve);
   }
  }
  staffGrid.append(entry.element);
  staffCards[id]={...entry,hire,dismiss,assignment,target,policy,projection,resolve};
 }

 const automation=make("form","bakery-card");
 automation.innerHTML='<strong>Automatic workshop spending</strong><label>Minimum cash kept <input name="reserve" type="number" min="0" max="10000000" required></label><label>Daily spending limit <input name="budget" type="number" min="0" max="10000000" required></label><small>Set either limit to 0 to disable it. Confirmed requests use their quoted costs.</small><small data-spent></small><button>Save limits</button>';
 automation.addEventListener("submit",event=>{
  event.preventDefault();
  const {reserve,budget}=automation.elements,settings=getFarm().operations.workshops;
  settings.reserve=reserve.valueAsNumber;settings.budget=budget.valueAsNumber;
  onChange({action:"automationLimits"});showMessage("Workshop limits saved.");
 });
 panels.staff.prepend(automation);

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
 if(bakery.PANTRY_TIERS)upgrades.pantry={
  label:"Pantry",icon:"🧺",tiers:bakery.PANTRY_TIERS,level:"pantryLevel",
  next:farm=>bakery.PANTRY_TIERS[(farm.bakery.pantryLevel||0)+1],
  canBuy:bakery.canUpgradePantry,buy:bakery.upgradePantry
 };
 for(const [id,upgrade] of Object.entries(upgrades)){
  const entry=card(upgrade.label,upgrade.icon);
  const button=actionButton(`upgrade-${id}`);
  entry.row.append(button);
  upgradeGrid.append(entry.element);
  upgradeCards[id]={...entry,button};
 }

 function renderJobs(list,active,definitions,clock,ovenState=null){
  const ids=active.map(job=>job.id).join("|");
  const lostFocus=document.activeElement?.closest(".bakery-job");
  if(list.dataset.jobs!==ids){
   const current=new Map(Array.from(list.children,item=>[Number(item.dataset.job),item]));
   const wanted=new Set(active.map(job=>job.id));
   for(const [id,item] of current){
    if(!wanted.has(id)){
     if(item===lostFocus)buttons[activeTab].focus({preventScroll:true});
     item.remove();
    }
   }
   for(const job of active){
    if(current.has(job.id))continue;
    const id=job.recipe||job.product,definition=definitions[id];
    const item=make("li","bakery-job");
    item.dataset.job=job.id;
    const top=make("div","bakery-job-heading");
    const title=make("strong","bakery-resource-label");
    resourceLabel(title,id,definition.name);
    top.append(title,make("span","bakery-timer"));
    const progress=make("progress");
    progress.setAttribute("aria-label",`${definition.name} progress`);
    const formula=ovenState?bakery.RECIPES[id]:bakery.PROCESSING[id];
    const inputs=[...Object.keys(formula.crops),...Object.keys(formula.ingredients)];
    item.append(top,window.SunpatchPolish.processStrip(inputs,id,ovenState?"oven":"mill"),progress,make("small","bakery-job-stage"));

    if(ovenState){
     const tend=actionButton("tend-bake",job.id);
     tend.classList.add("bakery-tend");
     tend.setAttribute("aria-label",`Tend ${definition.name} in the oven`);
     setText(tend,"♨ Tend");
     tend.hidden=true;
     const unload=actionButton("unload-bake",job.id);
     unload.classList.add("bakery-unload");
     setText(unload,"Lift tray");
     unload.hidden=true;
     item.append(tend,unload);
    }
    list.append(item);
   }
   list.dataset.jobs=ids;
  }
  for(const [index,job] of active.entries()){
   const item=list.children[index],duration=Math.max(1,job.dueAt-job.startedAt);
   const stage=ovenState?bakery.bakeStage(ovenState,job):null;
   item.dataset.stage=stage?.label?.toLowerCase()|| (clock>=job.startedAt?"baking":"queued");
   const progress=item.querySelector("progress");
   progress.max=duration;
   progress.value=Math.max(0,Math.min(1,stage?.progress??(clock-job.startedAt)/duration))*duration;
   setText(item.querySelector(".bakery-timer"),seconds(job.dueAt-clock));
   const factoryStage=clock<job.startedAt?"Queued":clock>=job.dueAt?"Waiting for pantry space":"Processing";
   setText(item.querySelector(".bakery-job-stage"),stage?.label||`${factoryStage} · ×${job.count}`);
   if(ovenState){
    item.querySelector(".bakery-tend").hidden=!stage?.readyToTend;
    item.querySelector(".bakery-unload").hidden=!job.manual||stage?.label!=="Ready";
   }
  }
 }

 function renderKitchen(farm){
  const state=farm.bakery;
  const slots=bakery.BAKERY_TIERS[state.level]?.slots||0;
  setText(ovenStatus,state.level?`Ovens ${state.jobs.length} / ${slots}`:"Build the bakery to open the kitchen.");
  const rackKey=[slots,...state.jobs.map(job=>job.id+":"+bakery.bakeStage(state,job).label)].join("|");
  if(rack.dataset.state!==rackKey){
   rack.dataset.state=rackKey;
   rack.replaceChildren(...Array.from({length:slots},(_,index)=>{
    const job=state.jobs.find(job=>job.slot===index),slot=make("span","oven-slot"),label=make("small","",String(index+1));
    slot.dataset.occupied=String(Boolean(job));
    slot.title=job?bakery.RECIPES[job.recipe].name+" · "+bakery.bakeStage(state,job).label:"Oven "+(index+1)+" empty";
    if(job){const product=window.SunpatchEstateArt.icon(job.recipe,25);if(product)slot.append(product);}
    slot.append(label);
    return slot;
   }));
  }
  renderJobs(jobs,state.jobs,bakery.RECIPES,state.clock,state);
  for(const [id,entry] of Object.entries(recipeCards)){
   const recipe=bakery.RECIPES[id];
   const unlocked=state.licenses[id]===true;
   const enoughLevel=state.level>=recipe.level;
   ingredientChips(entry.summary,farm,recipe);
   entry.inventory.hidden=!unlocked;
   setText(entry.inventory,`Stock ${state.products[id]||0}`);
   entry.license.hidden=unlocked;
   entry.license.disabled=!bakery.canUnlockRecipe(farm,id);
   explain(entry.license,farm,recipe.licensePrice,enoughLevel?[]:[`Bakery level ${state.level} / ${recipe.level}`]);
   entry.bakeButton.hidden=!unlocked;
   entry.bakeButton.disabled=!bakery.canBake(farm,id);
   explain(entry.bakeButton,farm,recipe.bakeFee,[...misses(farm,bakery.recipeInputs(id)),
    ...(!bakery.freeOvens(farm).length?["No usable oven free"]:[]),
    ...((state.products[id]||0)>=bakery.finishedCapacity(farm,id)?["Finished rack full"]:[])]);
   const recipeTime=Math.round(recipe.bakeMs*(bakery.BAKERY_TIERS[state.level]?.bakeMultiplier||1));
   setText(entry.bakeButton,`Bake · ${gold(recipe.bakeFee)}`);
   const facts=enoughLevel?[[seconds(recipeTime),"Bake"],[`×${recipe.yield}`,"Batch"],[gold(recipe.unitValue),"Each"]]:null;
   const key=JSON.stringify(facts);
   if(entry.status.dataset.facts!==key){
    entry.status.dataset.facts=key;
    if(facts)compactFacts(entry.status,facts);
    else setText(entry.status,`Requires ${bakery.BAKERY_TIERS[recipe.level].name}`);
   }
  }
 }

 function renderSupplies(farm){
  const state=farm.bakery;
  setText(pantryStatus,`Pantry · ${bakery.pantryCapacity(farm)} per item`);
  for(const [id,count] of Object.entries(pantryCounts))setText(count,String(state.pantry[id]||0));
  wheatButton.disabled=!bakery.canBuySupply(farm,"wheat");
  explain(wheatButton,farm,bakery.SUPPLIES.wheat.price,[!state.level?"Build the bakery":"",bakery.pantryRoom(farm,"wheat")<bakery.SUPPLIES.wheat.quantity?"Pantry needs room for a sack":""].filter(Boolean));

  for(const [id,entry] of Object.entries(processingCards)){
   const facility=bakery.PROCESSING[id].facility;
   entry.element.hidden=Boolean(facility&&state.factories?.[facility]?.tier);
   entry.button.disabled=!bakery.canProcess(farm,id);
   const formula=bakery.factoryQuote(farm,id);
   const inputs=[...Object.entries(formula.ingredients).map(([id,qty])=>({id,qty,from:"pantry"})),
    ...Object.entries(formula.crops).map(([id,qty])=>({id,qty,from:"market"}))];
   explain(entry.button,farm,formula.price,[...misses(farm,inputs),...(bakery.pantryRoom(farm,id)<formula.quantity?["Pantry full"]:[])]);
   ingredientChips(entry.summary,farm,bakery.factoryQuote(farm,id));
  }
 }

 function requirement(entry,requirement,origin,label){
  const key=JSON.stringify([requirement,origin,label]);
  if(entry.dataset.requirement===key)return;
  entry.dataset.requirement=key;
  const button=make("button","secondary",label);
  button.type="button";button.onclick=()=>onRequirement(requirement,origin,label);
  entry.replaceChildren(button);
 }
 function renderFactories(farm){
  const state=farm.bakery;
  for(const [id,entry] of Object.entries(factoryCards)){
   const config=bakery.FACILITIES[id],factory=state.factories[id];
   const tier=config.tiers[factory.tier],next=config.tiers[factory.tier+1];
   const condition=window.SunpatchSimple.operations.condition(farm,id);
   setText(entry.summary,tier?`Queue ${factory.jobs.length} / ${tier.queue} · ${farm.business.suspended[id]?"Paused":condition.label}`:"Construction site");
   entry.service.hidden=!tier;
   entry.station.hidden=!tier;
   entry.staffing.hidden=!tier;
   setText(entry.service,condition.broken?"Repair":"Service");
   if(state.level&&!(next?.beds>farm.unlocked))setText(entry.status,!state.level?"Build the bakery first":next?.beds>farm.unlocked?`Requires ${next.beds} beds`:
    next?`Queue ${tier?.queue||0} → ${next.queue} · Output bonus +${tier?.bonus||0} → +${next.bonus} · Run time ${Math.round((tier?.rate||1)*100)}% → ${Math.round(next.rate*100)}%${next.bonus===3?` · Premium with maintained equipment · 25% less wear per run · Unstaffed: 20% longer · Operator base wage ${gold(bakery.STAFF.processor.dailyWage)}/day`:""}`:"Fully upgraded");
   if(!state.level||next?.beds>farm.unlocked)requirement(entry.status,!state.level?{type:"building",id:"bakery",amount:1}:
    {type:"beds",amount:next.beds},{view:"upgrade",id},!state.level?"Build the bakery first":`Requires ${next.beds} beds`);
   else delete entry.status.dataset.requirement;
   entry.upgrade.hidden=!next;
   entry.upgrade.disabled=!next||!bakery.canUpgradeFactory(farm,id);
   explain(entry.upgrade,farm,next?.price||0,[!state.level?"Build the bakery":"",next?.beds>farm.unlocked?`Beds ${farm.unlocked} / ${next.beds}`:""].filter(Boolean));
   if(next)setText(entry.upgrade,`${tier?"Upgrade":"Build"} · ${gold(next.price)}`);
   entry.work.hidden=!tier;
   renderJobs(entry.queue,factory.jobs,bakery.INGREDIENTS,state.clock);
   if(!tier)continue;
   for(const [product,recipe] of Object.entries(entry.recipes)){
    const quote=bakery.factoryQuote(farm,product);
    ingredientChips(recipe.inputs,farm,quote);
    const facts=[[seconds(quote.durationMs),"Run"],[`×${quote.count}`,"Batch"],
     [String(state.pantry[product]||0),"Stock"]];
    const key=JSON.stringify(facts);
    if(recipe.facts.dataset.facts!==key){
     recipe.facts.dataset.facts=key;
     compactFacts(recipe.facts,facts);
    }
    recipe.start.disabled=false;
    setText(recipe.start,bakery.operator(farm,id,product,true)?"Delegate batch":"Open work station");
   }
  }
 }

 function renderStaff(farm){
  const spending=farm.operations.workshops;
  for(const key of ["reserve","budget"])if(!automation.contains(document.activeElement))automation.elements[key].value=spending[key];
  const spent=automation.querySelector("[data-spent]");
  const paid=bakery.automationSpend(farm);
  if(spent.dataset.paid!==String(paid)){
   spent.dataset.paid=String(paid);
   spent.replaceChildren("Spent today ",window.SunpatchPolish.gold(paid));
  }
  const state=farm.bakery,capacity=bakery.staffCapacity(farm);
  setText(staffSummary,`Bunks ${capacity.used} / ${capacity.capacity}`);
  for(const [id,entry] of Object.entries(staffCards)){
   const status=bakery.staffStatus(farm,id),worker=state.staff[id];
   const wage=window.SunpatchSimple.operations.payInfo(farm,"bakery:"+id,bakery.STAFF[id].dailyWage).currentWage;
   setText(entry.details,`Per farm day · ${gold(wage)}`);
   const labels={working:"On shift",training:"Training",unpaid:"Off shift · wage unpaid",available:"Available",locked:"Needs a bunk or the relevant building"};
   setText(entry.status,labels[status]||status);
   entry.hire.hidden=worker.hired;
   entry.hire.disabled=!bakery.canHireStaff(farm,id);
   explain(entry.hire,farm,bakery.STAFF[id].hirePrice+bakery.STAFF[id].dailyWage,status==="locked"?[farmRules.housingUsed(farm)>=farmRules.housingCapacity(farm)?"No free bunk":"Relevant workplace not available"]:[]);
   entry.dismiss.hidden=!worker.hired;
   if(!entry.assignment)continue;
   entry.assignment.hidden=!worker.hired;
   if(entry.target){
    entry.target.parentElement.hidden=!worker.hired||worker.policy==="demand";
    entry.policy.hidden=!worker.hired;
    entry.policy.value=worker.policy;
    entry.target.max=bakery.PANTRY_TIERS[state.pantryLevel].goal;
    const work=bakery.operatorWork(farm,id),goal=bakery.stockGoal(farm,id);
    if(worker.hired&&status==="working")setText(entry.status,work.reason+(work.facility&&id==="processor"?" · "+bakery.FACILITIES[work.facility].name:""));
    entry.resolve.hidden=!worker.hired||!work.requirement;
    setText(entry.resolve,work.reason);
    entry.projection.hidden=!worker.hired||!goal;
    if(goal){
     const materials=goal.inputs.map(input=>number.format(input.count)+" "+(farmRules.CROPS[input.id]?.name||bakery.INGREDIENTS[input.id].name)).join(" · ");
     const manual=bakery.factoryQuote(farm,goal.product,"");
     const key=[manual.durationMs,goal.quote.durationMs,goal.available,goal.queued,goal.goal,goal.batches,goal.fee,materials,goal.quote.price].join("|");
     if(entry.projection.dataset.summary!==key){
      entry.projection.dataset.summary=key;
      entry.projection.replaceChildren(`${goal.available} available + ${goal.queued} being made · Goal ${goal.goal}. Batch fee `,window.SunpatchPolish.gold(goal.quote.price),". ");
      if(goal.batches)entry.projection.append(`Estimate: ${goal.batches} batches · `,window.SunpatchPolish.gold(goal.fee),` · ${materials}. `);
      if(manual.durationMs!==goal.quote.durationMs)entry.projection.append(`Runtime ${(manual.durationMs/1000).toFixed(1)}s → ${(goal.quote.durationMs/1000).toFixed(1)}s with assigned staff. `);
      entry.projection.append("Batches may go slightly above the reorder goal.");
     }
    }
    if(document.activeElement!==entry.target)entry.target.value=worker.target;
   }
   const options=id==="baker"?Object.entries(bakery.RECIPES).filter(([key])=>state.licenses[key]):
    Object.entries(bakery.INGREDIENTS).filter(([key])=>state.factories[bakery.PROCESSING[key]?.facility]?.tier&&(!bakery.STAFF[id].facility||bakery.STAFF[id].facility===bakery.PROCESSING[key]?.facility));
   const key=options.map(([value])=>value).join(",");
   if(entry.assignment.dataset.choices!==key){
    const idle=make("option","",id==="baker"?"Serve orders only":"No batch assigned");
    idle.value="";
    entry.assignment.replaceChildren(idle,...options.map(([value,definition])=>{
     const option=make("option","",definition.name);
     option.value=value;
     return option;
    }));
    entry.assignment.dataset.choices=key;
   }
   if(entry.assignment.value!==worker.assignment)entry.assignment.value=worker.assignment||"";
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
  const request=make("div","bakery-request");
  request.setAttribute("aria-label","Order items");
  const availability=make("div","bakery-status bakery-shortage");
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
   setText(entry.kind,order.kind==="premium"?"Premium":order.kind==="bulk"?"Bulk":"Household");
   const remaining=order.dueAt-state.clock;
   setText(entry.timer,seconds(remaining));
   entry.timer.dataset.urgent=String(remaining<=15000);
   entry.timer.title=`${seconds(remaining).slice(0,-1)} seconds until ${order.name} leaves`;
   orderItems(entry.request,order.items,state.products);
   const missing=orderItems(entry.availability,order.items,state.products,true)>0;
   entry.availability.dataset.short=String(missing);
   entry.availability.setAttribute("aria-label",missing?"Still needed":"Ready");
   if(!missing)setText(entry.availability,"Ready");
   entry.button.disabled=!bakery.canServe(farm,order.id);
   explain(entry.button,farm,0,[missing?"Rack stock incomplete":remaining<=0?"Customer left":""].filter(Boolean));
   entry.button.setAttribute("aria-label",`Serve ${order.name} for ${gold(bakery.orderReward(farm,order))}`);
   setText(entry.button,`Serve · ${gold(bakery.orderReward(farm,order))}`);
  }
  const overflow=bakery.wholesaleDetails(farm);
  surplus.element.hidden=!overflow.count;
  setText(surplus.summary,`${overflow.count} spare baked ${overflow.count===1?"good":"goods"}`);
  setText(surplusButton,`Sell surplus · ${gold(overflow.earned)}`);
 }

 function renderUpgrades(farm){
  const state=farm.bakery;
  for(const [id,upgrade] of Object.entries(upgrades)){
   const entry=upgradeCards[id],level=state[upgrade.level],tier=upgrade.tiers[level];
   const next=upgrade.next(farm);
   const owns=Boolean(tier);
   const isOven=id==="bakery";
   const isPantry=id==="pantry";
   const ingredient=id==="dairy"?"milk":"eggs";
   const clock=id==="dairy"?state.nextMilkAt:state.nextEggAt;
   const capacity=tierInfo=>isOven?`${tierInfo.slots} ${tierInfo.slots===1?"oven":"ovens"}${
    tierInfo.bakeMultiplier<1?` · ${Math.round((1-tierInfo.bakeMultiplier)*100)}% shorter bakes`:""}`:
    isPantry?`${tierInfo.capacity} per item · Creamery and staffed dairy time ${Math.round(tierInfo.chilled*100)}% · Staff action delay ${Math.round(tierInfo.handling*100)}% · Pantry goals up to ${tierInfo.goal}`:`${tierInfo.quantity} ${ingredient} · ${seconds(tierInfo.intervalMs)}`;
   const details=owns?`${tier.name} · ${capacity(tier)}`:isOven?"Open a farm-to-counter bakery.":
    id==="dairy"?"Raise cattle to produce milk for baking and butter.":"Raise hens to collect eggs while you play.";
   setText(entry.summary,details);
   setText(entry.details,next?`Next: ${next.name} · ${capacity(next)}${isOven?` · ${tier?.slots||0} → ${next.slots} ovens · ${tier?.orderLimit||0} → ${next.orderLimit} orders · Time ${Math.round((tier?.bakeMultiplier||1)*100)}% → ${Math.round(next.bakeMultiplier*100)}% · Recommended staff ${level>=4?2:level?1:0} → ${level+1>=4?2:1}${level===3?` · Counter base wage ${gold(bakery.STAFF.counter.dailyWage)}/day`:""}`:""}`:"Fully upgraded");
   const gate=[
    next?.beds>farm.unlocked?`${farm.unlocked} / ${next.beds} beds`:"",
    next?.harvests>farm.harvests?`${farm.harvests} / ${next.harvests} harvests`:"",
    next?.bakeryLevel>state.level?bakery.BAKERY_TIERS[next.bakeryLevel].name:""
   ].filter(Boolean).join(" · ");
   const status=gate?`Requires ${gate}`:isPantry?"":!isOven&&!state.level?"Build the bakery to open the pantry.":
    !isOven&&owns?(clock?`⏳ ${seconds(clock-state.clock)}`:"Manage feeding in Supplies"):"";
   if(gate||!isOven&&!isPantry&&!state.level)requirement(entry.status,next?.beds>farm.unlocked?{type:"beds",amount:next.beds}:
    next?.harvests>farm.harvests?{type:"harvests",amount:next.harvests}:{type:"building",id:"bakery",amount:next?.bakeryLevel||1},
    {view:"upgrade",id},status);
   else {delete entry.status.dataset.requirement;setText(entry.status,status);}
   entry.button.hidden=!next;
   entry.button.disabled=!next||!upgrade.canBuy(farm);
   explain(entry.button,farm,next?.price||0,gate?[gate]:!isOven&&!state.level?["Build the bakery"]:[]);
   setText(entry.button,next?`${owns?"Upgrade":isOven?"Build bakery":id==="dairy"?"Build dairy":"Build coop"} · ${gold(next.price)}`:"");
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
  setText(subtitle,state.level?tier.name:"Building unopened");
  if(activeTab==="kitchen")renderKitchen(farm);
  if(activeTab==="supplies")renderSupplies(farm);
  if(activeTab==="orders")renderOrders(farm);
  if(activeTab==="factories")renderFactories(farm);
  if(activeTab==="staff")renderStaff(farm);
  if(activeTab==="upgrades")renderUpgrades(farm);
  const notice=events.find(event=>event.message&&["baked","processed","expired","served"].includes(event.type));
  if(notice)showMessage(notice.message);
  const ready=events.find(event=>event.type==="baked"||event.type==="processed");
  if(ready)window.SunpatchPolish.pulse(message,[],ready.recipe||ready.product,"oven");
 }

 const actions={
  ...Object.fromEntries(Object.entries(upgrades).map(([id,upgrade])=>[`upgrade-${id}`,upgrade.buy])),
  "unlock-recipe":bakery.unlockRecipe,
  bake:bakery.bake,
  "tend-bake":bakery.tendBake,
  "unload-bake":bakery.unloadBake,
  "buy-wheat":farm=>bakery.buySupply(farm,"wheat"),
  process:bakery.process,
  "upgrade-factory":bakery.upgradeFactory,
  "start-process":bakery.startProcess,
  "hire-staff":bakery.hireStaff,
  "dismiss-staff":bakery.dismissStaff,
  serve:bakery.serve,
  wholesale:bakery.wholesale
 };
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button)return;
  const {bakeryTab,bakeryAction,id}=button.dataset;
  if(bakeryTab){selectTab(bakeryTab);return;}
  if(bakeryAction==="start-process"){
   const farm=getFarm(),quote=bakery.factoryQuote(farm,id),operator=bakery.operator(farm,quote.facility,id,true);
   if(!operator){dialog.close();onProduction(quote.facility,id);return;}
   onRequirement({type:"resource",id,from:"pantry",amount:(farm.bakery.pantry[id]||0)+quote.count},
    {view:"upgrade",id:quote.facility},"Make "+bakery.INGREDIENTS[id].name);
   return;
  }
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
  if(result.ok&&(bakeryAction==="bake"||bakeryAction==="tend-bake"||bakeryAction==="start-process")){
   const job=result.job,product=job?.recipe||job?.product||id;
   const spec=bakery.RECIPES[product]||bakery.PROCESSING[product];
   if(spec)window.SunpatchPolish.pulse(button.closest(".bakery-card,.bakery-job")||message,[...Object.keys(spec.crops),...Object.keys(spec.ingredients)],product,
    bakeryAction==="start-process"?"mill":bakeryAction==="bake"?"prep":"oven");
  }
 });
 dialog.querySelector(".bakery-close").addEventListener("click",()=>dialog.close());
 document.body.append(dialog);

 function open(tab,id){
  const state=getFarm()?.bakery;
  if(!state||!dialog.open&&document.querySelector("dialog[open]"))return;
  showMessage("");
  selectTab(tabs[tab]?tab:state.level?"kitchen":"upgrades");
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  render();
  const card=tab==="factories"?factoryCards[id]:tab==="staff"?staffCards[id]:tab==="upgrades"?upgradeCards[id]:null;
  if(card){
   card.element.focus({preventScroll:true});
   card.element.scrollIntoView({block:"nearest"});
  }
 }
 return {dialog,open,close:()=>dialog.close(),render,isOpen:()=>dialog.open};
}

window.SunpatchBakeryUI={mount};
})();
