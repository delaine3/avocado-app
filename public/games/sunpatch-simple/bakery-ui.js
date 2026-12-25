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
const exactTime=ms=>window.SunpatchPolish.seconds(ms);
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
 if(window.SunpatchBakeryArt?.needsArt(id)){const node=make("span");node.hidden=true;return node;}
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
function ingredientChips(node,farm,formula,recipe){
 const groups=[[formula.crops||{},farmRules.CROPS,farm.market.stock],[formula.ingredients||{},bakery.INGREDIENTS,farm.bakery.pantry],[formula.reserve||{},farmRules.CROPS,farm.production.reserve]];
 const items=groups.flatMap(([required,defs,stock],index)=>Object.entries(required).map(([id,qty])=>({
  id,from:["market","pantry","reserve"][index],name:(defs[id]||bakery.INGREDIENTS[id]).name,qty,onHand:recipe?bakery.manualRecipeStock(farm,recipe,{id,qty,from:["market","pantry","reserve"][index]}):stock[id]||0
 })));
 const key=JSON.stringify(items);
 if(node.dataset.chips===key)return;
 node.dataset.chips=key;
 node.replaceChildren(...items.map(({id,from,name,qty,onHand})=>{
  const enough=onHand>=qty,interactive=recipe&&!enough,chip=make(interactive?"button":"span","bakery-chip");
  if(interactive){
   chip.type="button";chip.dataset.bakeryAction="find-ingredient";chip.dataset.id=id;
   chip.dataset.recipe=recipe;chip.dataset.from=from;
   chip.append(make("small","",name));
  }
  chip.append(icon(id,32),make("span","bakery-chip-count",`${onHand}/${qty}`),make("span","bakery-chip-mark",enough?"✓":"!"));
  chip.dataset.ready=String(enough);
  chip.title=`${name}: ${onHand} available, ${qty} needed`;
  if(!interactive)chip.setAttribute("role","img");
  chip.setAttribute("aria-label",chip.title);
  return chip;
 }));
}
function orderItems(node,items,available){
 const entries=Object.entries(items).map(([id,required])=>({id,required,count:available[id]||0}));
 const key=JSON.stringify(entries);
 if(node.dataset.items!==key){
  node.dataset.items=key;
  node.replaceChildren(...entries.map(({id,required,count})=>{
   const chip=make("span","bakery-chip");
   chip.dataset.ready=String(count>=required);
   chip.title=`${bakery.orderItemName(id)}: ${count} of ${required} available`;
   chip.setAttribute("role","img");
   chip.setAttribute("aria-label",chip.title);
   chip.append(icon(id,38),make("span","bakery-chip-count",`${count}/${required}`),make("span","bakery-chip-mark",count>=required?"✓":"!"));
   return chip;
  }));
 }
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

function mount({getFarm,onChange,onLivestock,onFarmhouse,onService,onProduction,onRequirement,onStaff}){
 const dialog=make("dialog","farm-dialog bakery-dialog");
 dialog.id="bakeryDialog";
 dialog.setAttribute("aria-labelledby","bakeryTitle");
 dialog.innerHTML=`
  <header class="upgrade-chrome bakery-chrome" data-dialog-chrome>
   <div class="sunpatch-dialog-bar">
    <button type="button" class="secondary bakery-close" aria-label="Close bakery" autofocus>×</button>
    <div class="bakery-title"><h2 id="bakeryTitle">Sunpatch Bakery</h2><p class="bakery-subtitle"></p></div>
   </div>
   <nav class="bakery-tabs" aria-label="Bakery sections"></nav>
  </header>
  <div class="bakery-panels"></div>
  <p class="bakery-action-status" role="status"></p>`;
 const subtitle=dialog.querySelector(".bakery-subtitle");
 const message=dialog.querySelector(".bakery-action-status");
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
 let showAllRecipes=false;
 const dailyHeader=make("div","bakery-daily-header");
 const dailyTitle=make("strong","bakery-daily-title");
 const dailyToggle=make("button","bakery-daily-toggle");
 dailyToggle.type="button";
 dailyToggle.textContent="All Recipes";
 dailyToggle.setAttribute("aria-pressed","false");
 dailyToggle.addEventListener("click",()=>{
  showAllRecipes=!showAllRecipes;
  render();
 });
 dailyHeader.append(dailyTitle,dailyToggle);
 panels.kitchen.append(ovenStatus,jobs,dailyHeader,recipeGrid);
 const recipeCards={};
 for(const [id,recipe] of Object.entries(bakery.RECIPES)){
  const entry=card(recipe.name);
  entry.element.dataset.bakeryRecipe=id;
  entry.element.tabIndex=-1;
  const hero=make("div","bakery-recipe-hero");
  hero.append(entry.heading);entry.element.prepend(hero);
  const inventory=make("span","bakery-inventory");
  hero.append(inventory);
  const license=actionButton("unlock-recipe",id);
  const bakeButton=actionButton("bake",id);
  entry.row.append(license,bakeButton);
  recipeGrid.append(entry.element);
  entry.summary.classList.add("bakery-chips");
  const info=make("details","bakery-recipe-detail");
  info.append(make("summary","","Batch details"),entry.details);
  entry.element.append(info);
  setText(entry.details,"Crops come from market stock. Other ingredients come from your pantry.");
  setText(license,`Unlock · ${gold(recipe.licensePrice)}`);
  license.setAttribute("aria-label",`Unlock ${recipe.name} for ${gold(recipe.licensePrice)}`);
  bakeButton.setAttribute("aria-label",`Bake ${recipe.name} for ${gold(recipe.bakeFee)}`);
  const progression=make("details","bakery-progression");
  const progressionSummary=make("summary","","Licence requirements");
  const progressionList=make("div","bakery-progression-list");
  progression.append(progressionSummary,progressionList);
  progression.hidden=true;
  if(recipe.progression)entry.element.append(progression);
  recipeCards[id]={...entry,hero,inventory,license,bakeButton,
   progression,progressionSummary,progressionList,progressionRows:new Map()};
 }

 const pantry=make("dl","bakery-pantry");
 const pantryStatus=make("p","bakery-band");
 const pantryCounts={};
 for(const [id,ingredient] of Object.entries(bakery.INGREDIENTS)){
  const item=make("div","bakery-pantry-item");
  const label=make("dt","bakery-resource-label");
  resourceLabel(label,id,ingredient.name,36);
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
  const hours=make("small","factory-operating-hours");
  entry.details.append(hours);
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
  staffing.addEventListener("click",()=>{dialog.close();onStaff(id);});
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
  factoryCards[id]={hours,...entry,upgrade,service,station,staffing,work,queue,recipes};
 }

 const staffSummary=make("p","bakery-band");
 const staffGrid=make("div","bakery-cards");
 const staffHousing=make("button","secondary bakery-housing-link","Manage bunks");
 staffHousing.type="button";
 staffHousing.hidden=!onFarmhouse;
 staffHousing.addEventListener("click",()=>{dialog.close();onFarmhouse();});
 const bakeryStaffing=make("section","bakery-card");
 bakeryStaffing.dataset.localWorkforce="bakery";
 panels.staff.append(bakeryStaffing,staffSummary,staffGrid,staffHousing);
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
  let assignment=null,projection=null,resolve=null;
  if(id==="baker"||bakery.operatorIds().includes(id)){
   assignment=make("small","bakery-detail");
   entry.element.append(assignment);
   if(bakery.operatorIds().includes(id)){
    projection=make("small","bakery-detail");
    resolve=make("button","secondary");
    resolve.type="button";
    resolve.onclick=()=>{
     const work=bakery.operatorWork(getFarm(),id);
     if(work.requirement)onRequirement(work.requirement,{view:"staff",id},role.name);
    };
    entry.element.append(projection,resolve);
   }
  }
  staffGrid.append(entry.element);
  staffCards[id]={...entry,hire,dismiss,assignment,projection,resolve};
 }

 const orderSummary=make("p","bakery-band");
 const accepting=actionButton("acceptance");
 const forecast=make("p","bakery-detail");
 const bookings=card("Advance orders");
 const history=make("details","bakery-history");
 history.append(make("summary","","Sales and service history"),make("ul",""));
 const movementHistory=make("details","bakery-history");movementHistory.append(make("summary","","Finished-goods movement history"),make("ul",""));
 const discount=actionButton("sell-aged");
 const orderList=make("div","bakery-cards");
 const emptyOrders=make("p","bakery-detail");
 const surplus=card("Surplus counter stock","🧺");
 const surplusButton=actionButton("wholesale");
 setText(surplus.details,"Older goods sell at a markdown. Stock held for customers and advance orders stays on the rack.");
 surplus.row.append(discount,surplusButton);
 panels.orders.append(orderSummary,accepting,forecast,emptyOrders,orderList,bookings.element,surplus.element,history,movementHistory);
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

 function renderJobs(list,active,definitions,clock,slots,ovenState=null,farm){
  if(list.children.length!==slots){
   list.replaceChildren(...Array.from({length:slots},(_,index)=>{
    const item=make("li","bakery-job");
    const iconSlot=make("span","bakery-job-sprite");
    const top=make("div","bakery-job-heading");
    top.append(make("strong","bakery-job-name"),make("span","bakery-timer"));
    const progress=make("progress");
    const actions=make("div","bakery-job-actions");
    if(ovenState)actions.append(actionButton("tend-bake"),actionButton("unload-bake"));
    item.append(iconSlot,top,progress,make("small","bakery-job-stage"),actions);
    item.dataset.slot=index;
    return item;
   }));
  }
  for(const [index,item] of [...list.children].entries()){
   const job=ovenState?active.find(batch=>batch.slot===index):active[index];
   const id=job?.recipe||job?.product||"",sprite=item.querySelector(".bakery-job-sprite");
   if(sprite.dataset.product!==id){sprite.dataset.product=id;sprite.replaceChildren(...(id?[icon(id,48)]:[]));}
   const stage=ovenState&&job?bakery.bakeStage(ovenState,job):null;
   const progress=item.querySelector("progress");
   progress.hidden=!job;
   const name=id?definitions[id].name:ovenState?"Oven "+(index+1):"Queue "+(index+1);
   setText(item.querySelector(".bakery-job-name"),name);
   setText(item.querySelector(".bakery-timer"),job?(stage?.collecting?(stage.label==="Held warm"?"Off":seconds(stage.remaining)):seconds(job.dueAt-clock)):"");
   if(job){
    progress.max=Math.max(1,job.dueAt-job.startedAt);
    progress.value=progress.max*Math.max(0,Math.min(1,stage?.collecting?stage.remaining/stage.window:stage?.progress??(clock-job.startedAt)/progress.max));
    progress.setAttribute("aria-label",name+" progress");
   }
   let label="Empty";
   if(ovenState)label=stage?.label||(bakery.freeOvens(farm).includes(index)?"Empty":"Needs repair");
   else if(job){
    const facility=bakery.PROCESSING[id].facility;
    label=farmRules.operations.condition(farm,facility).broken||farm.business.suspended[facility]?"Paused":
     bakery.needsHeat(farm,job)?"Needs heat":job.ready?"Ready to collect":clock<job.startedAt?"Queued":"Processing";
   }
   setText(item.querySelector(".bakery-job-stage"),label);
   item.dataset.occupied=String(Boolean(job));
   item.hidden=!ovenState&&!job;
   if(ovenState)for(const button of item.querySelectorAll("button")){
    const tend=button.dataset.bakeryAction==="tend-bake";
    button.dataset.id=job?.id||"";
    const available=Boolean(tend?stage?.readyToTend:stage?.collecting);
    if(!available&&button===document.activeElement)buttons[activeTab].focus({preventScroll:true});
    button.hidden=!available;
    setText(button,tend?"Tend":"Lift tray");
    button.setAttribute("aria-label",(tend?"Tend ":"Lift ")+name);
   }
  }
 }

 function renderKitchen(farm){
  const state=farm.bakery;
  const slots=bakery.BAKERY_TIERS[state.level]?.slots||0;
  setText(ovenStatus,state.level?`Ovens ${state.jobs.length} / ${slots}`:"Build the bakery to open the kitchen.");
  renderJobs(jobs,state.jobs,bakery.RECIPES,state.clock,slots,state,farm);
  const menu=bakery.dailyMenu(farm);
  const featured=menu.recipes.filter(id=>state.licenses[id]).slice(0,8);
  const featuredIds=new Set(featured);
  setText(dailyTitle,menu.theme+" | "+featured.length+" featured recipes");
  setText(dailyToggle,showAllRecipes?"Today's Menu":"All Recipes");
  dailyToggle.setAttribute("aria-pressed",String(showAllRecipes));
  for(const [id,entry] of Object.entries(recipeCards)){
   entry.element.hidden=!showAllRecipes&&!featuredIds.has(id);
   if(entry.element.hidden)continue;
   if(!entry.hero.dataset.art){entry.hero.dataset.art="true";entry.hero.prepend(icon(id,76));}
   const recipe=bakery.RECIPES[id];
   const unlocked=state.licenses[id]===true;
   const enoughLevel=state.level>=recipe.level;
   ingredientChips(entry.summary,farm,recipe,id);
   entry.inventory.hidden=!unlocked;
   const shelf=bakery.trade.stockInfo(farm,id),older=shelf["day-old"]+shelf["last chance"];
   setText(entry.inventory,`${state.products[id]||0} on rack${older?" · "+older+" marked down":""}${shelf.reserved?" · "+shelf.reserved+" reserved":""}`);
   entry.license.hidden=unlocked;
   const requirements=unlocked?[]:bakery.recipeRequirements(farm,id);
   entry.license.disabled=unlocked||!requirements.every(item=>item.met);
   entry.progression.hidden=unlocked||!recipe.progression;

   if(!entry.progression.hidden){
    const visible=requirements.filter(item=>item.id!=="licence");
    const completed=visible.filter(item=>item.met).length;
    setText(entry.progressionSummary,
     `Licence requirements (${completed}/${visible.length})`);

    for(const requirement of visible){
     let item=entry.progressionRows.get(requirement.id);

     if(!item){
      const row=make("div","bakery-progression-row");
      const heading=make("strong","bakery-progression-label");
      const value=make("div","bakery-progression-value");
      const next=make("button","","Go to requirement");
      next.type="button";
      next.hidden=true;

      const task={
       type:"recipe-progression",
       recipe:id,
       id:requirement.id,
       amount:1
      };

      next.addEventListener("click",()=>{
       onRequirement(task,{view:"bakery-recipe",id},item.label);
      });

      row.append(heading,value,next);
      item={row,heading,value,next,task,label:requirement.label};
      entry.progressionRows.set(requirement.id,item);
      entry.progressionList.append(row);
     }

     item.label=requirement.label;
     item.row.dataset.met=String(requirement.met);

     setText(item.heading,
      `${requirement.met?"✓":"○"} ${requirement.label}`);

     const progress=requirement.currentLabel!==undefined?
      `${requirement.currentLabel} / ${requirement.targetLabel}`:
      requirement.target!==undefined?
       `${requirement.current.toLocaleString()} / ${requirement.target.toLocaleString()}`:
       requirement.met?"Completed":requirement.message;

     setText(item.value,progress);

     if(item.met!==requirement.met){
      item.met=requirement.met;
      const guide=window.SunpatchGuidance.create(farmRules,bakery);
      item.next.hidden=requirement.met||!guide.route(farm,item.task);
     }
    }

    const activeIds=new Set(visible.map(item=>item.id));
    for(const [key,item] of entry.progressionRows){
     if(!activeIds.has(key)){
      item.row.remove();
      entry.progressionRows.delete(key);
     }
    }
   }
   const blockers=requirements.filter(item=>
    !item.met&&item.id!=="gold"&&item.id!=="licence");
   const reasons=recipe.progression&&blockers.length?
    ["Complete the outstanding licence requirements below."]:
    blockers.map(item=>item.message);
   explain(entry.license,farm,recipe.licensePrice,reasons);
   entry.bakeButton.hidden=!unlocked;
   entry.bakeButton.disabled=!bakery.canBake(farm,id);
   entry.summary.setAttribute("aria-label","Available / required ingredients");
   explain(entry.bakeButton,farm,recipe.bakeFee,[...bakery.recipeInputs(id).flatMap(input=>{
    const lack=input.qty-bakery.manualRecipeStock(farm,id,input);
    return lack>0?[`Need ${lack} more ${farmRules.CROPS[input.id]?.name||bakery.INGREDIENTS[input.id]?.name||input.id}`]:[];
   }),
    ...(!bakery.freeOvens(farm).length?["No usable oven free"]:[]),
    ...(!bakery.hasProductSpace(farm,id)?["Finished rack full"]:[])]);
   const recipeTime=bakery.bakeDuration(farm,id);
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
  const hasHandcrafted=farmRules.artisan.total(farm,"pantry")>0;
  setText(pantryStatus,`Pantry · ${bakery.pantryCapacity(farm)} per item${hasHandcrafted?" · Handcrafted stock available for manual baking":""}`);
  const totals=farmRules.production.stockTotals(farm,"pantry");
  for(const [id,count] of Object.entries(pantryCounts)){
   const total=totals[id]||0,ordinary=state.pantry[id]||0,handcrafted=total-ordinary;
   setText(count,handcrafted?`${total} · ${handcrafted} handcrafted`:String(total));
  }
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
  const state=farm.bakery,ops=farmRules.operations;
  for(const [id,entry] of Object.entries(factoryCards)){
   const config=bakery.FACILITIES[id],factory=state.factories[id];
   const opening=farmRules.operations.opening(farm,id);
   const count=Object.keys(bakery.STAFF).filter(role=>ops.department("bakery:"+role)===id&&bakery.staffStatus(farm,role)==="working").length;
   const line=opening.label+" · "+(opening.open?opening.shift.name+" shift · "+count+" on duty":"Closed · next opens "+opening.next);
   setText(entry.hours,factory.tier?line:"Available to build");
   const tier=config.tiers[factory.tier],next=config.tiers[factory.tier+1];
   const condition=window.SunpatchSimple.operations.condition(farm,id);
   setText(entry.summary,tier?`Queue ${factory.jobs.length} / ${tier.queue} · ${farm.business.suspended[id]?"Paused":condition.label}`:"Construction site");
   entry.service.hidden=!tier;
   entry.station.hidden=!tier;
   entry.staffing.hidden=!tier;
   setText(entry.service,condition.broken?"Repair":"Service");
   if(state.level&&!(next?.beds>farm.unlocked)){
    const benefits=next?[
     tier?`Queue ${tier.queue} → ${next.queue}`:`${next.queue} queue slots`,
     ...config.products.map(product=>{
      const current=bakery.factoryQuote(farm,product),upgraded=bakery.factoryQuote(farm,product,undefined,{tier:next});
      const count=tier?`${current.count} → ${upgraded.count}`:String(upgraded.count);
      const runtime=tier?`${exactTime(current.durationMs)} → ${exactTime(upgraded.durationMs)}`:exactTime(upgraded.durationMs);
      return `${bakery.INGREDIENTS[product].name} · ${count} per batch · ${runtime}`;
     }),
     ...(next.bonus===3?["Less wear per batch · Premium output with maintained equipment"]:[])
    ]:[];
    setText(entry.status,next?benefits.join("\n"):"Fully upgraded");
   }
   if(!state.level||next?.beds>farm.unlocked)requirement(entry.status,!state.level?{type:"building",id:"bakery",amount:1}:
    {type:"beds",amount:next.beds},{view:"upgrade",id},!state.level?"Build the bakery first":`Requires ${next.beds} beds`);
   else delete entry.status.dataset.requirement;
   entry.upgrade.hidden=!next;
   entry.upgrade.disabled=!next||!bakery.canUpgradeFactory(farm,id);
   explain(entry.upgrade,farm,next?.price||0,[!state.level?"Build the bakery":"",next?.beds>farm.unlocked?`Beds ${farm.unlocked} / ${next.beds}`:""].filter(Boolean));
   if(next)setText(entry.upgrade,`${tier?"Upgrade to":"Build"} ${next.name} · ${gold(next.price)}`);
   entry.work.hidden=!tier;
   renderJobs(entry.queue,factory.jobs,bakery.INGREDIENTS,state.clock,tier?.queue||0,null,farm);
   if(!tier)continue;
   for(const [product,recipe] of Object.entries(entry.recipes)){
    const quote=bakery.factoryQuote(farm,product);
    ingredientChips(recipe.inputs,farm,quote);
    const facts=[[seconds(quote.durationMs),"Run"],[`×${quote.count}`,"Batch"],
     [String(farmRules.production.stockBalance(farm,"pantry",product).total),"Pantry"],[String(farmRules.production.stockBalance(farm,"market",product).total),"Market"]];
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
  const state=farm.bakery,capacity=bakery.staffCapacity(farm);
  setText(staffSummary,`${capacity.used} / ${capacity.capacity} bunks occupied`);
  for(const [id,entry] of Object.entries(staffCards)){
   const status=bakery.staffStatus(farm,id),worker=state.staff[id];
   const ops=farmRules.operations,key="bakery:"+id,coverage=ops.extraStaff(farm,key);
   const base=bakery.STAFF[id].dailyWage;
   const wage=coverage?Math.round(base*ops.clock(farm).premium):ops.workforceWage(farm,key,ops.payInfo(farm,key,base).currentWage);
   if(entry.heading.textContent!==bakery.staffName(farm,id))setText(entry.heading,bakery.staffName(farm,id));
   setText(entry.details,`Per farm day · ${gold(wage)}`);
   const labels={working:"On shift",training:"Training",unqualified:"Required training missing",closed:"Closed · opens at 09:00",offshift:"No employee on this shift",leave:"On leave",unpaid:"Off shift · wage unpaid",available:"Available",locked:"Needs a bunk or the relevant building"};
   setText(entry.status,labels[status]||status);
   entry.hire.hidden=worker.hired;
   entry.hire.disabled=!bakery.canHireStaff(farm,id);
   explain(entry.hire,farm,bakery.STAFF[id].hirePrice+bakery.STAFF[id].dailyWage,status==="locked"?[farmRules.housingUsed(farm)>=farmRules.housingCapacity(farm)?"No free bunk":"Relevant workplace not available"]:[]);
   entry.dismiss.hidden=!worker.hired;
   if(!entry.assignment)continue;
   entry.assignment.hidden=!worker.hired;
   if(entry.projection){
    const work=bakery.operatorWork(farm,id);
    const job=state.factories[work.facility]?.jobs[0];
    const activity=job&&!job.ready?"Making "+bakery.INGREDIENTS[job.product].name+" · ":"";
    if(worker.hired&&status==="working")setText(entry.status,activity+work.reason+(work.facility&&id==="processor"?" · "+bakery.FACILITIES[work.facility].name:""));
    entry.resolve.hidden=!worker.hired||!work.requirement;
    setText(entry.resolve,work.reason);
    entry.projection.hidden=!worker.hired||!work.quote;
    if(work.quote){
     const key=JSON.stringify([work.product,work.quote.count,work.quote.price,work.quote.durationMs]);
     if(entry.projection.dataset.summary!==key){
      entry.projection.dataset.summary=key;
      entry.projection.replaceChildren(`${bakery.INGREDIENTS[work.product].name} ×${work.quote.count} · ${(work.quote.durationMs/1000).toFixed(1)}s · `,
       window.SunpatchPolish.gold(work.quote.price)," per batch · Pantry / market");
     }
    }
   }
   const skills=bakery.qualifications(farm,id);
   const skillKey=skills.join(",");
   if(entry.assignment.dataset.skills!==skillKey){
    entry.assignment.dataset.skills=skillKey;
    entry.assignment.replaceChildren(...skills.map(id=>{
     const item=make("span","bakery-item");item.append(icon(id,36));item.title=bakery.qualificationName(id);
     item.setAttribute("role","img");item.setAttribute("aria-label",item.title);return item;
    }));
    if(!skills.length)setText(entry.assignment,"No product qualifications");
   }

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
  const button=actionButton("serve",order.id);
  element.append(heading,request,button);
  return {element,portrait,name,kind,timer,request,button};
 }

 function renderOrders(farm){
  if(!bookings.heading.dataset.art){
   bookings.heading.dataset.art="true";bookings.heading.prepend(icon("carrotCake",34));
  }
  const state=farm.bakery;
  const outlook=bakery.trade.forecast(farm);
  setText(orderSummary,`${state.orders.length} waiting · Bakery reputation ${Math.round(outlook.reputation)}/100`);
  setText(accepting,state.trade.pausedDay===farmRules.dayNumber(farm.dayClock)?"Resume new orders":"Stop taking new orders");
  accepting.hidden=!state.level;
  setText(forecast,state.level?`${outlook.accepting?(outlook.rush?"Rush · ":"Steady · ")+"About one order every "+seconds(outlook.pace):"New orders closed or paused"} · ${farmRules.operations.opening(farm,"bakery").label} · Recent sales ${gold(outlook.sales)} · ${outlook.served} served · ${outlook.walked} left · ${outlook.waste} wasted`:"");
  emptyOrders.hidden=state.orders.length>0;
  setText(emptyOrders,!state.level?"Open the bakery to welcome customers.":
   Object.keys(state.licenses).length?"More customers are on the way.":"Customers arrive once you unlock a recipe.");
  const capacity=bakery.BAKERY_TIERS[state.level]?.orderLimit||0;
  if(orderList.children.length!==capacity){
   orderCards.clear();
   orderList.replaceChildren(...Array.from({length:capacity},()=>make("div","bakery-order-place")));
  }
  const currentIds=new Set(state.orders.map(order=>order.id));
  for(const [id,entry] of orderCards){
   if(currentIds.has(id))continue;
   if(entry.element.contains(document.activeElement))buttons.orders.focus({preventScroll:true});
   entry.element.remove();
   orderCards.delete(id);
  }
  for(const order of state.orders){
   let entry=orderCards.get(order.id);
   if(!entry){
    entry=addOrder(order);
    [...orderList.children].find(slot=>!slot.firstChild)?.append(entry.element);
    orderCards.set(order.id,entry);
   }
   entry.portrait.style.backgroundPosition=`${(order.avatar%4)*100/3}% 50%`;
   setText(entry.name,order.name);
   setText(entry.kind,order.kind==="premium"?"Premium":order.kind==="bulk"?"Bulk":"Household");
   const remaining=order.dueAt-state.clock;
   setText(entry.timer,seconds(remaining));
   entry.timer.dataset.urgent=String(remaining<=15000);
   entry.timer.title=`${seconds(remaining).slice(0,-1)} seconds until ${order.name} leaves`;
   const quote=bakery.orderQuote(farm,order);
   orderItems(entry.request,order.items,quote.available);
   entry.button.disabled=!quote.count;
   const label=quote.count?(quote.complete?"Serve":"Offer "+quote.count+" now")+" · "+gold(quote.earned):
    order.partial?"Need at least half the order":order.kind==="premium"?"Needs fresh stock":"Needs full order";
   entry.button.setAttribute("aria-label",label);
   setText(entry.button,label);
  }
  const overflow=bakery.wholesaleDetails(farm),aged=bakery.wholesaleDetails(farm,true);
  surplus.element.hidden=!state.level;
  surplusButton.disabled=!overflow.count;
  discount.disabled=!aged.count;
  setText(surplus.summary,`${overflow.count} spare baked ${overflow.count===1?"good":"goods"} · ${aged.count} older surplus`);
  setText(surplusButton,`Sell surplus · ${gold(overflow.earned)}`);
  setText(discount,`Sell older goods · ${gold(aged.earned)}`);
  const order=bakery.trade.offer(farm);
  const selected=order?Object.entries(order.items).map(([id,n])=>[id,n,bakery.trade.line(farm,order,id)]):[];
  const time=order?farmRules.operations.clock(farm,order.due).text:"";
  const status=order?.accepted?bakery.trade.pickupBlock(farm,order):"";
  const holdings=order?.accepted?Object.values(order.ingredients).reduce((n,locations)=>n+
   Object.values(locations).flatMap(Object.values).reduce((sum,lot)=>sum+farmRules.production.sum(lot),0),0):0;
  const key=JSON.stringify([order?.key,order?.accepted,order?.reserve,status,selected,holdings,state.trade.refundDue]);
  if(bookings.element.dataset.order!==key){
   bookings.element.dataset.order=key;
   setText(bookings.summary,order?order.name:state.trade.refundDue?"Deposit refund due · "+gold(state.trade.refundDue):
    state.level<2?"Advance orders open at the Stone Oven Bakery.":"Check again tomorrow.");
   setText(bookings.details,order?`Day ${farmRules.dayNumber(order.due)} at ${time} · Fresh ${order.minimum} or better · Payment ${gold(order.reward)} including a refundable ${gold(order.deposit)} deposit.${order.accepted?` · ${holdings} ingredients reserved.`:""} After 15 active game minutes, pickup pays 20% less. Missed after two active game hours. Missing or cancelling refunds the deposit.`:"");
   const goods=make("ul","bakery-advance-lines");
   for(const [id,qty,ready] of selected){
    const item=make("li");
    item.append(icon(id,28),make("span","",`${bakery.RECIPES[id].name} ${ready}/${qty} qualifying`));goods.append(item);
   }
   bookings.status.replaceChildren(goods);
   const controls=[];
   if(order){
    const put=(verb,label)=>{
     const button=actionButton("advance-"+verb,order.key);
     setText(button,label);controls.push(button);return button;
    };
    if(!order.accepted)put("accept","Accept advance order");
    else{
     put("reserve",order.reserve?"Update reservations":"Reserve stock & ingredients");
     put("fulfil","Hand over order").disabled=Boolean(status);
     if(status)controls.push(make("small","action-blockers",status));
     put("cancel","Cancel & refund deposit");
    }
   }
   const active=document.activeElement;
   const focus=bookings.row.contains(active)?active.dataset.bakeryAction:null;
   bookings.row.replaceChildren(...controls);
   if(focus)controls.find(el=>el.dataset.bakeryAction===focus&&!el.disabled)?.focus({preventScroll:true});
  }
  const moves=(state.trade.movements||[]).slice(-50).reverse(),moveList=movementHistory.lastElementChild,moveKey=JSON.stringify(moves);
  if(moveList.dataset.history!==moveKey){moveList.dataset.history=moveKey;moveList.replaceChildren(...moves.map(m=>make("li","",`${bakery.RECIPES[m.id]?.name||m.id} × ${m.qty} · ${m.from} → ${m.to} · ${m.reason}`)));}
  const rows=state.trade.history.slice(-10).reverse(),list=history.lastElementChild;
  const historyKey=JSON.stringify(rows);
  if(list.dataset.history!==historyKey){
   list.dataset.history=historyKey;
   list.replaceChildren(...rows.map(e=>make("li","",`Day ${e.day} · ${e.type} · ${e.units} items${e.gold?" · "+gold(e.gold):""}`)));
  }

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
    isPantry?`${tierInfo.capacity} of each ingredient`:`${tierInfo.quantity} ${ingredient} · ${seconds(tierInfo.intervalMs)}`;
   const window=isOven?bakery.ovenWindow(state):null;
   const details=owns?`${tier.name} · ${capacity(tier)}${window?` · ${seconds(window.collect)} collection window${window.shutoff?" · Automatic shutoff":""}`:""}`:isOven?"Open a farm-to-counter bakery.":
    id==="dairy"?"Raise cattle to produce milk for baking and butter.":"Raise hens to collect eggs while you play.";
   setText(entry.summary,details);
   setText(entry.details,next?`Next: ${next.name} · ${capacity(next)}${isOven?` · ${tier?.slots||0} → ${next.slots} ovens · ${tier?.orderLimit||0} → ${next.orderLimit} orders · Time ${Math.round((tier?.bakeMultiplier||1)*100)}% → ${Math.round(next.bakeMultiplier*100)}% · Recommended staff ${level>=4?2:level?1:0} → ${level+1>=4?2:1}${level===3?` · Counter base wage ${gold(bakery.STAFF.counter.dailyWage)}/day`:""}`:""}`:"Fully upgraded");
   if(isPantry&&next){
    const cream=bakery.factoryQuote(farm,"cream"),chilled=bakery.factoryQuote(farm,"cream",undefined,{pantryLevel:level+1});
    const pause=bakery.staffDelay(farm,"baker"),nextPause=bakery.staffDelay(farm,"baker",undefined,level+1);
    setText(entry.details,[`Storage per ingredient · ${tier.capacity} → ${next.capacity}`,
     `Freshness · ${(bakery.trade.life(level,"carrotCake")/farmRules.WORKER_DAY_MS).toFixed(2)} → ${(bakery.trade.life(level+1,"carrotCake")/farmRules.WORKER_DAY_MS).toFixed(2)} farm days for ordinary baked goods`,
     `Pause between staff actions · ${exactTime(pause)} → ${exactTime(nextPause)}`,
     ...(state.factories.creamery.tier?[`Cream run · ${exactTime(cream.durationMs)} → ${exactTime(chilled.durationMs)}`]:[])].join("\n"));
   }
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
   setText(entry.button,next?`${owns?"Upgrade to":"Build"} ${next.name} · ${gold(next.price)}`:"");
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
   render();
   panelContainer.scrollTop=0;
  }
 }

 function showMessage(value){
  setText(message,value||"");
  message.title=value||"";
 }

 function render(){
  if(!dialog.open)return;
  const farm=getFarm();
  const state=farm?.bakery;
  if(!state)return;
  const top=panelContainer.scrollTop;
  const tier=bakery.BAKERY_TIERS[state.level];
  const hours=farmRules.operations.opening(farm,"bakery");
  setText(subtitle,state.level?`${tier.name} · ${hours.label}${hours.open?"":" · Closed"}`:"Building unopened");
  if(activeTab==="kitchen")renderKitchen(farm);
  if(activeTab==="supplies")renderSupplies(farm);
  if(activeTab==="orders")renderOrders(farm);
  if(activeTab==="factories")renderFactories(farm);
  if(activeTab==="staff")renderStaff(farm);
  if(activeTab==="upgrades")renderUpgrades(farm);
  if(panelContainer.scrollTop!==top)panelContainer.scrollTop=top;

 }

 const actions={
  ...Object.fromEntries(Object.entries(upgrades).map(([id,upgrade])=>[`upgrade-${id}`,upgrade.buy])),
  "unlock-recipe":bakery.unlockRecipe,
  bake:(farm,recipe)=>bakery.placeBake(farm,recipe,bakery.freeOvens(farm)[0]),
  "tend-bake":bakery.tendBake,
  "unload-bake":bakery.unloadBake,
  "buy-wheat":farm=>bakery.buySupply(farm,"wheat"),
  process:bakery.process,
  "upgrade-factory":bakery.upgradeFactory,
  "start-process":bakery.startProcess,
  "hire-staff":bakery.hireStaff,
  "dismiss-staff":bakery.dismissStaff,
  serve:bakery.serve,
  wholesale:farm=>bakery.wholesale(farm),
  "sell-aged":farm=>bakery.wholesale(farm,true),
  acceptance:bakery.trade.toggle,
  ...Object.fromEntries(["accept","reserve","fulfil","cancel"].map(action=>["advance-"+action,(farm,id)=>bakery.trade.advance(farm,action,id)]))
 };
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button)return;
  const {bakeryTab,bakeryAction,id}=button.dataset;
  if(bakeryTab){selectTab(bakeryTab);return;}
  if(bakeryAction==="find-ingredient"){
   const recipe=button.dataset.recipe,from=button.dataset.from;
   const requirement=bakery.recipeInputs(recipe).find(input=>input.id===id&&input.from===from);
   if(requirement)onRequirement({type:"resource",id,from,amount:requirement.qty},
    {view:"bakery-recipe",id:recipe},bakery.RECIPES[recipe].name+" · "+(farmRules.CROPS[id]||bakery.INGREDIENTS[id]).name);
   return;
  }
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
  if(result.ok)onChange(result);
  render();
  window.SunpatchPolish.actionFeedback(result);
  showMessage(result.message);
  if(result.ok&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
   const sprite=button.closest(".bakery-recipe-hero,.bakery-card,.bakery-job")?.querySelector("img");
   sprite?.animate([{transform:"scale(.9)"},{transform:"scale(1.08)"},{transform:"scale(1)"}],280);
  }
 });
 dialog.querySelector(".bakery-close").addEventListener("click",()=>dialog.close());
 document.body.append(dialog);

 function open(tab,id){
  const state=getFarm()?.bakery;
  if(!state||!dialog.open&&document.querySelector("dialog[open]"))return;
  showMessage("");
  if(!dialog.open)showAllRecipes=false;
  if(tab==="kitchen"&&id&&recipeCards[id]){
   showAllRecipes=!bakery.dailyMenu(getFarm()).recipes.includes(id);
  }
  selectTab(tabs[tab]?tab:state.level?"kitchen":"upgrades");
  if(!dialog.open)dialog.showModal();
  panelContainer.scrollTop=0;
  render();
  const card=tab==="kitchen"?recipeCards[id]:tab==="factories"?factoryCards[id]:tab==="staff"?staffCards[id]:tab==="upgrades"?upgradeCards[id]:null;
  if(card){
   card.element.focus({preventScroll:true});
   card.element.scrollIntoView({block:"nearest"});
  }
 }
 return {dialog,open,close:()=>dialog.close(),render,isOpen:()=>dialog.open,isServing:()=>dialog.open&&activeTab==="orders"};
}

window.SunpatchBakeryUI={mount};
})();
