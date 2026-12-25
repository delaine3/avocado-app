/* Requirement progress and return addresses are independent of the active scene. */
(function(root){
"use strict";
function create(rules,bakery){
 function progress(farm,r){
  const key=r.id;
  switch(r.type){
   case "resource":return r.recipe?bakery.manualRecipeStock(farm,r.recipe,{id:key,from:r.from,qty:r.amount}):r.feed?bakery.feedStock(farm,key):r.grade?rules.production.sum(rules.production.allocate(rules.production.grades(farm,r.from,key),Infinity,r.grade)):
    rules.production.stock(farm,r.from)?.[key]||0;
   case "flock":return bakery.freeRangeCapacity(farm.bakery);
   case "beds":return farm.unlocked;
   case "fieldIrrigation":return farm.irrigation[r.field]||0;
   case "qualification":return Number(bakery.qualifications(farm,key.slice(7)).some(product=>!r.product||product===r.product));
   case "irrigation":return farm.irrigation.filter(level=>level>0).length;
   case "trainedDairy":return Number(["dairy","dairyHand"].some(role=>farm.bakery.staff[role]?.hired&&
    Math.max(farm.operations.staff["bakery:"+role]?.trained||0,farm.business.courses["bakery:"+role]?.level||0)>0));
   case "harvests":return farm.harvests;
   case "building":return key==="bakery"?farm.bakery.level:key==="dairy"||key==="coop"?farm.bakery[key+"Level"]:farm.bakery.factories[key]?.tier||0;
   case "certification":return Number(rules.production.certification(farm,key).active);
   case "employee":return Number(bakery.staffStatus(farm,key)==="working");
   case "training":return Math.max(farm.operations.staff[key]?.trained||0,farm.business.courses[key]?.level||0);
   case "condition":return rules.operations.condition(farm,key).condition;
   case "contracts":return farm.production.commercial.done;
   case "capacity":return bakery.pantryCapacity(farm);
   case "recipe-progression":{
    const requirement=bakery.recipeRequirements(farm,r.recipe)
     .find(item=>item.id===key);
    return Number(requirement?.met===true);
   }
   case "recipeLicence":return Number(farm.bakery.licenses[key]);
   case "licence":return Number(rules.hasCrop(farm,key));
   default:return 0;
  }
 }
 function route(farm,r){
  const id=r.id;
  if(r.type!=="resource"){
   if(r.type==="fieldIrrigation")return {view:"irrigation",field:r.field};
   if(r.type==="recipe-progression"){
    const requirement=bakery.recipeRequirements(farm,r.recipe)
     .find(item=>item.id===id);
    if(!requirement||requirement.met)return null;

    const [kind,target,product]=id.split(":");

    if(kind==="population"){
     return {view:"office",tab:"neighborhood"};
    }
    if(kind==="serviceLevel"||kind==="serviceCapacity"){
     return {view:"office",tab:"neighborhood",id:target};
    }
    if(kind==="artisanRank"){
     return {view:"artisan",id:""};
    }
    if(kind==="professionRank"||kind==="competency"){
     return {view:"artisan",id:target};
    }
    if(kind==="workforce"){
     return {view:"workforce",id:target};
    }
    if(kind==="bakeryLevel"){
     return {view:"upgrade",id:"bakery"};
    }
    if(kind==="recipe"&&Object.hasOwn(bakery.RECIPES,target)){
     return {view:"bakery-recipe",id:target};
    }
    if(kind==="discovery"&&
     ["creamery","chocolateFactory"].includes(target)&&
     Object.hasOwn(bakery.INGREDIENTS,product)){
     return {
      view:farm.bakery.factories[target]?.tier?"station":"upgrade",
      id:target,product
     };
    }
    return null;
   }
   if(r.type==="recipeLicence")return {view:"bakery-recipe",id};
   if(r.type==="qualification")return {view:"office",tab:"training",id};
   return {flock:{view:"upgrade",id:"coop"},irrigation:{view:"irrigation"},trainedDairy:farm.bakery.staff.dairy.hired||farm.bakery.staff.dairyHand.hired?
    {view:"office",tab:"training",id:farm.bakery.staff.dairy.hired?"bakery:dairy":"bakery:dairyHand"}:{view:"staff",id:"dairy"},beds:{view:"beds"},harvests:{view:"beds"},building:{view:"upgrade",id},
    certification:{view:"office",tab:"standards",id},employee:{view:"office",tab:"staff",id:"bakery:"+id},
    training:{view:"office",tab:"training",id}, condition:{view:"office",tab:"service",id},
    contracts:{view:"office",tab:"contracts"},capacity:{view:"upgrade",id:"pantry"},licence:{view:"seeds"}}[r.type];
  }
  if(progress(farm,r)>=r.amount)return null;
  if(r.from==="juice-intake"){
   const missing=r.amount-progress(farm,r);
   if(rules.juicery.room(farm,"juice-intake")<missing)return {view:"juicery-stock",id:r.id};
   for(const source of ["market","reserve"])
    if(rules.production.transferQuote(farm,id,source,"juice-intake",missing,r.grade).count)
     return {view:"retrieve",id,from:source,to:"juice-intake"};
   return route(farm,{...r,from:"market",amount:missing});
  }
  if(r.from==="market"&&!r.feed&&rules.production.transferQuote(farm,id,"reserve","market",Infinity,r.grade).max)
   return {view:"retrieve",id,from:"reserve",to:"market"};
  if(r.from==="pantry"&&bakery.INGREDIENTS[id]){
   const source=["reserve","market"].find(from=>rules.production.transferQuote(farm,id,from,"pantry",Infinity,r.grade).max>0);
   if(source)return {view:"retrieve",id,from:source,to:"pantry"};
  }
  if(r.feed&&id==="wheat"){
   if(rules.production.transferQuote(farm,id,"pantry","market").max)return {view:"retrieve",id,from:"pantry",to:"market"};
   if(!rules.hasCrop(farm,id)&&farm.bakery.level)return {view:"supplies",id};
  }
  if(r.from==="market"&&rules.CROPS[id]){
   if((farm.carriedByCrop[id]||0)+(farm.loadedByCrop[id]||0)>0)return {view:"market",id};
   const crates=farm.crates.map((crate,field)=>({field,count:crate.cargo[id]||0})).sort((a,b)=>b.count-a.count);
   if(crates[0]?.count)return {...crates[0],view:"crate",id};
   const plots=farm.plots.map((plot,index)=>({plot,index})).filter(item=>item.index<farm.unlocked&&item.plot.crop===id&&item.plot.phase!=="empty");
   for(const phase of ["ready","growing","planted"]){
    const matching=plots.filter(item=>item.plot.phase===phase);
    if(!matching.length)continue;
    const fields=rules.FIELDS.map((_,field)=>matching.filter(item=>Math.floor(item.index/rules.STARTER_TOTAL)===field));
    const best=fields.reduce((best,items,field)=>items.reduce((n,item)=>n+(item.plot.remaining||1),0)>
     fields[best].reduce((n,item)=>n+(item.plot.remaining||1),0)?field:best,0);
    return {view:"field",field:best,id,phase,beds:fields[best].map(item=>item.index)};
   }
   if(!rules.hasCrop(farm,id))return {view:"seeds",id};
   const field=farm.planters.findIndex((_,field)=>rules.fieldPlan(farm,field).includes(id));
   if(field>=0)return {view:"field",field,id,phase:"planter",beds:[]};
   let candidate=farm.planters.findIndex(planter=>planter.hired);
   if(candidate<0)candidate=farm.planters.findIndex((_,field)=>rules.planterStatus(farm,field)==="available");
   return candidate>=0?{view:"planter",field:candidate,id}:{view:"field",field:0,id,phase:"plant",beds:[]};
  }
  if(id==="milk"||id==="eggs"){
   const pen=id==="milk"?"dairy":"coop";
   const source=["reserve","pantry","pen:"+pen].find(from=>rules.production.transferQuote(farm,id,from,r.from,Infinity,r.grade).max);
   if(source)return {view:"retrieve",id,from:source,to:r.from};
   return {view:farm.bakery[pen+"Level"]?"station":"upgrade",id:pen,destination:r.from};
  }
  const factory=bakery.PROCESSING[id]?.facility;
  if(factory)return {view:farm.bakery.factories[factory].tier?"station":"upgrade",id:factory,product:id,destination:r.from};
  if(id==="wheat")return {view:"supplies",id};
  return null;
 }
 function crateStep(farm,field,{guided=false}={}){
  const count=rules.crateCount(farm,field),capacity=rules.crateCapacity(farm,field);
  const carrier=rules.CARRIERS[farm.carrier].name,vehicle=rules.hasVehicle(farm);
  const broken=farm.carrier===4&&rules.operations.tractor(farm).unavailable;
  const full=rules.totalProduce(farm)>=rules.capacity(farm);
  const basketFull=farm.carried>=rules.carryCapacity(farm);
  const transfer=rules.crateLoadAmount(farm,field);
  const step=(view,label,reason)=>({view,field,label,reason});
  const deliver=reason=>root.SunpatchMarket.canAcceptDelivery(farm,broken)?
   step("market","Deliver produce",reason):
   step("market-stock","Inspect market",reason+" "+(root.SunpatchMarket.openForTrade(farm)?
    "Market and reserve have no room for this load. Serve an order or move stock.":"The after-hours bay has no room for this load. Deliver when it reopens."));
  if(!count)return step("leave-crate","Return to field","This crate is empty. Come back after the next harvest.");
  if(broken&&farm.loaded&&!basketFull)return step("unload-crate-vehicle","Unload tractor","Your tractor is unavailable. Unload cargo into your basket.");
  if(broken&&farm.loaded&&!farm.carried)return step("repair-crate-vehicle","Inspect tractor","Your tractor is unavailable. Repair it to deliver this load.");
  if(full||basketFull&&!vehicle)return deliver("Your "+carrier.toLowerCase()+" is full. Deliver the load before collecting more.");
  if(basketFull&&transfer)return step("load-crate","Load "+carrier.toLowerCase(),"Your basket is full. Load the crate directly into your "+carrier.toLowerCase()+".");
  if(basketFull)return deliver("Your basket is full. Deliver it before collecting more.");
  if(count>=capacity&&!guided&&rules.haulerStatus(farm)!=="locked"&&transfer)
   return step("manage-crate-hauler","Manage hauler","This crate is full. A hauler can load your parked "+carrier.toLowerCase()+".");
  if(transfer)return step("load-crate","Load "+carrier.toLowerCase(),(count>=capacity?"This crate is full. ":"")+"Load directly into your "+carrier.toLowerCase()+".");
  return step("collect-crate","Collect produce",(count>=capacity?"This crate is full. ":"")+"Collect produce to make space for the next harvest.");
 }
 function stack(limit=6){
  const tasks=[];
  const key=r=>[r.type,r.from,r.id,r.field,r.grade,r.feed,r.product,r.type==="recipe-progression"?r.recipe:undefined].join(":");
  return {
   push(requirement,origin,label){
    if(tasks.length>=limit||tasks.some(task=>key(task.requirement)===key(requirement)))return false;
    tasks.push({requirement,origin,label});return true;
   },
   top:()=>tasks.at(-1),
   complete(farm){
    const task=tasks.at(-1);
    return task&&progress(farm,task.requirement)>=task.requirement.amount?tasks.pop():null;
   },
   cancel:()=>tasks.pop(), reset:()=>{tasks.length=0;}
  };
 }
 return {progress,route,crateStep,stack};
}
if(typeof module==="object"&&module.exports)module.exports={create};
root.SunpatchGuidance={create};
})(typeof window!=="undefined"?window:globalThis);

(function(root){
"use strict";
if(!root.document)return;
root.SunpatchGuidance.mount=function({getFarm,open,close,canReturn,canAdvance=canReturn,contextStep,onChange}){
 const rules=root.SunpatchSimple,bakery=root.SunpatchBakery;
 const model=root.SunpatchGuidance.create(rules,bakery),tasks=model.stack();
 const prompt=document.createElement("dialog"),badge=document.createElement("aside");
 prompt.className="farm-dialog guide-task";badge.className="guide-task-badge";
 document.body.append(prompt,badge);badge.hidden=true;
 const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
 function button(parent,label,run){
  const el=make("button",label);el.type="button";el.onclick=run;parent.append(el);
 }
 function currentStep(farm,requirement){
  const route=model.route(farm,requirement);
  return route&&contextStep?contextStep(route):route;
 }
 function follow(){
  const task=tasks.top();if(!task||!canAdvance())return;
  const farm=getFarm(),r=task.requirement,step=currentStep(farm,r);
  if(!step)return;
  if(step.view==="retrieve"){
   const result=rules.production.transferLivestock(farm,step.id,step.from,step.to,r.amount-model.progress(farm,r),false,r.grade);
   if(result.ok)onChange();
   return;
  }
  close();open(step);
 }
 function tick(){
  const task=tasks.top();
  badge.hidden=!task||prompt.open;
  if(!task)return;
  const farm=getFarm(),r=task.requirement,current=model.progress(farm,r);
  if(current>=r.amount&&!prompt.open&&canReturn()){
   tasks.complete(farm);close();open(task.origin);badge.hidden=!tasks.top();return;
  }
  const host=document.querySelector("dialog[open]")||document.body;
  if(badge.parentElement!==host)host.append(badge);
  const step=currentStep(farm,r);
  const advance=canAdvance();
  const detail=step?.phase==="ready"?" · Harvest highlighted beds":step?.phase==="growing"?" · Crop growing":"";
  const label=task.label+" · "+Math.min(current,r.amount)+"/"+r.amount+detail+(step?.reason?" · "+step.reason:"");
  let displayLabel=label;
  if(r.type==="recipe-progression"){
   const condition=bakery.recipeRequirements(farm,r.recipe)
    .find(item=>item.id===r.id);

   if(condition){
    const status=condition.met?"Completed":
     condition.currentLabel!==undefined?
      condition.currentLabel+" / "+condition.targetLabel:
     condition.target!==undefined?
      condition.current.toLocaleString()+" / "+condition.target.toLocaleString():
      "Not yet completed";

    displayLabel=task.label+" · "+status;
   }
  }
  const key=[displayLabel,step?.view,advance].join("|");
  if(badge.dataset.label===key)return;
  badge.dataset.label=key;
  badge.replaceChildren(make("span",displayLabel));
  if(step&&advance&&!step.wait)button(badge,step.label||"Next step",follow);
  button(badge,"Cancel",()=>{tasks.cancel();tick();});
 }
 function begin(requirement,origin,label){
  if(!tasks.push(requirement,origin,label))return false;
  const farm=getFarm(),step=model.route(farm,requirement);
  if(!step){tasks.cancel();return false;}
  if(requirement.type==="recipe-progression"){
   const condition=bakery.recipeRequirements(farm,requirement.recipe)
    .find(item=>item.id===requirement.id);

   close();
   prompt.replaceChildren(
    make("h2",label),
    make("p",condition.message)
   );

   const destinations={
    office:"Open community management",
    artisan:"Open Artisan Mastery",
    workforce:"Manage employees",
    upgrade:"Open upgrades",
    station:"Visit production facility",
    "bakery-recipe":"Open prerequisite recipe"
   };

   button(prompt,destinations[step.view]||"Go to requirement",()=>{
    prompt.close();follow();tick();
   });

   button(prompt,"Cancel",()=>{
    prompt.close();tasks.cancel();open(origin);tick();
   });

   prompt.showModal();tick();return true;
  }
  if(requirement.type!=="resource"){follow();tick();return true;}
  close();
  prompt.replaceChildren(make("h2",label),make("p",model.progress(farm,requirement)+" / "+requirement.amount));
  const quote=step.view==="station"&&step.product?bakery.delegation(farm,step.product,requirement.amount):null;
  if(quote?.batches){
   const line=make("p","Total batch fees ");
   line.append(root.SunpatchPolish.gold(quote.price));prompt.append(line);
  }
  if(quote?.ok)button(prompt,quote.batches?"Queue "+quote.batches+" batches · "+quote.seconds+"s":"Wait for existing batches",()=>{
   const result=bakery.delegation(getFarm(),step.product,requirement.amount,true);
   if(result.ok){prompt.close();onChange();tick();}
   else (prompt.querySelector(".dialog-scroll")||prompt).append(make("p",result.message));
  });
  if(quote&&!quote.ok)prompt.append(make("p",quote.message));
  const names={station:"Make it myself",retrieve:"Retrieve stock",market:"Take produce to market",crate:"Open field crate",
   field:"Go to field",planter:"Open planter",seeds:"Open seed shop",upgrade:"Open upgrades",beds:"Find next farm bed",office:"Open requirement",supplies:"Open wheat supplies"};
  button(prompt,names[step.view]||"Open source",()=>{prompt.close();follow();tick();});
  button(prompt,"Cancel",()=>{prompt.close();tasks.cancel();open(origin);tick();});
  prompt.showModal();tick();return true;
 }
 prompt.addEventListener("cancel",()=>{const task=tasks.cancel();if(task)queueMicrotask(()=>open(task.origin));});
 return {begin,tick,top:tasks.top,route:r=>model.route(getFarm(),r),reset(){tasks.reset();if(prompt.open)prompt.close();badge.hidden=true;}};
};
})(typeof window!=="undefined"?window:globalThis);
