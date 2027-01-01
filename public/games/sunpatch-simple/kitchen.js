/* The playable bakery interior. The bakery rules still own ingredients, ovens and sales. */
(function(){
"use strict";
const bakery=window.SunpatchBakery,rules=window.SunpatchSimple,polish=window.SunpatchPolish;
const bakeryArt=window.SunpatchBakeryArt;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const MIX_FRAME_MS=120;
const sheet="/games/sunpatch-simple/sprites/bakery/";
const make=(tag,name="",text="")=>Object.assign(document.createElement(tag),{className:name,textContent:text});
function touch(action,value,label,style=""){
 const button=make("button",style);
 button.type="button";
 button.dataset.kitchen=action;
 if(value!==undefined)button.dataset.value=value;
 button.setAttribute("aria-label",label);
 button.title=label;
 return button;
}
function sprite(name,size){
 return Object.assign(make("img"),{src:sheet+name+".webp",alt:"",width:size,height:size,draggable:false});
}
function picture(id,size=38,aged=false){
 if(id==="blueberryPie"&&aged)return sprite("pie-aging",size);
 return bakeryArt.icon(id,size)||make("span","kitchen-fallback-icon",bakery.RECIPES[id]?.icon||bakery.INGREDIENTS[id]?.icon||rules.CROPS[id]?.icon||"•");
}
function mount({getFarm,onChange,onManage,onRequirement}){
 const dialog=make("dialog","kitchen-room");
 dialog.id="kitchenRoom";
 dialog.setAttribute("aria-labelledby","kitchenTitle");
 dialog.innerHTML=`
  <header class="kitchen-head" data-dialog-chrome>
   <div class="sunpatch-dialog-bar">
    <button type="button" data-kitchen="exit" aria-label="Back to the farm" autofocus>←</button>
    <h2 id="kitchenTitle">Sunpatch Bakery</h2>
     <div class="kitchen-prep-tools">
      <details class="kitchen-management"><summary>Manage</summary>
       <div class="kitchen-tools" aria-label="Bakery management">
        <button type="button" data-kitchen="manage" data-value="kitchen">Recipes</button>
        <button type="button" data-kitchen="manage" data-value="supplies">Pantry</button>
        <button type="button" data-kitchen="manage" data-value="staff">Staff</button>
        <button type="button" data-kitchen="manage" data-value="upgrades">Upgrades</button>
        <button type="button" data-kitchen="acceptance">Pause orders</button>
        <button type="button" data-kitchen="artisan-sale" aria-pressed="false">Serve handcrafted orders</button>
        <button type="button" data-kitchen="handcrafted" aria-pressed="false">Use handcrafted ingredients</button>
        <button class="kitchen-quality-toggle" type="button" data-kitchen="quality" aria-pressed="false">Standard first</button>
       </div>
      </details>
     </div>
   </div>

  </header>
  <main class="kitchen-interior">
   <div class="kitchen-workstations">
    <section class="kitchen-customer-area" aria-label="Customers at the counter"><div class="kitchen-customers"></div></section>
    <section class="kitchen-cooling" aria-label="Cooling rack"><strong>Cooling rack</strong><div class="kitchen-shelf-stage"><img class="kitchen-rack-art" alt="" draggable="false"><div class="kitchen-shelf" tabindex="0" aria-label="Swipe across cooling rack products"><div class="kitchen-shelf-goods"></div></div></div></section>
    <section class="kitchen-prep" aria-label="Preparation counter">
     <div class="kitchen-recipe-bar" aria-label="Recipes"></div>
     <div class="kitchen-recipe-decision" hidden></div>
     <div class="kitchen-prep-head"></div>
     <div class="kitchen-worktop"><div class="kitchen-ingredients"></div><div class="kitchen-mixing"></div></div>
     <div class="kitchen-prep-action"></div>
    </section>
    <section class="kitchen-oven-bank" aria-label="Ovens">
     <strong class="kitchen-oven-hood">Ovens</strong><div class="kitchen-ovens"></div>
     <div class="oven-blockers"></div>
     <p class="kitchen-status" role="status" aria-live="polite"></p>
    </section>
   </div>
  </main>`;
 const find=selector=>dialog.querySelector(selector);
 const customers=find(".kitchen-customers"),ingredients=find(".kitchen-ingredients"),mix=find(".kitchen-mixing"),
  recipes=find(".kitchen-recipe-bar"),prep=find(".kitchen-prep-head"),ovens=find(".kitchen-ovens"),shelf=find(".kitchen-shelf-goods"),
  status=find(".kitchen-status"),mixAction=find(".kitchen-prep-action"),recipeBar=find(".kitchen-recipe-bar");
 const burntSlots=new Map(),rackCards=new Map();
 const portraits=new Map();
 const mixer=touch("mix",undefined,"Mix batter","kitchen-bowl-button"),bowl=make("img","kitchen-bowl");
 bowl.alt="";bowl.draggable=false;mixer.disabled=true;mixer.append(bowl);mix.append(mixer);
 let selected="",pendingRecipe="",useBest=false,mixing=null,mixTimer=0;
 let lastMenuDay=null;
 const menuContainer=make("div","kitchen-menu-container");
 const dailyHeader=make("div","kitchen-daily-header");
 const dailyTitle=make("strong","kitchen-daily-title");
 dailyHeader.append(dailyTitle);
 recipeBar.before(menuContainer);
 menuContainer.append(dailyHeader,recipeBar);
 const known=id=>Object.hasOwn(bakery.RECIPES,id);
 const stock=(farm,item)=>bakery.recipeStock(farm,selected,item);
 function update(node,key,build){
  if(node.dataset.render===key)return;
  const active=document.activeElement;
  const focused=node.contains(active)?[active.dataset.kitchen,active.dataset.value]:null;
  node.dataset.render=key;
  node.replaceChildren(...build());
  if(focused){
   const replacement=Array.from(node.querySelectorAll("button")).find(button=>
    button.dataset.kitchen===focused[0]&&button.dataset.value===focused[1]&&!button.disabled);
   replacement?.focus({preventScroll:true});
  }
 }
 function note(message){if(status.textContent!==message)status.textContent=message;}
 function choose(id,confirmed=false){
  const farm=getFarm(),batch=farm.bakery.prep;
  if(!farm.bakery.licenses[id])return;
  if(batch&&batch.recipe!==id){
   if(!confirmed){
    pendingRecipe=id;selected=batch.recipe;return;
   }
   if(bakery.cancelPrep(farm))onChange({ok:true,action:"cancelPrep"});
  }
  pendingRecipe="";selected=id;note("");
 }
 function customerPortraits(orders){
  const queued=new Set(orders.map(order=>order.id));
  for(const id of portraits.keys())if(!queued.has(id))portraits.delete(id);
  const used=new Set(portraits.values());
  for(const order of orders){
   if(portraits.has(order.id))continue;
   const start=(order.id-1)%bakeryArt.customers.length;
   const next=bakeryArt.customers.map((_,offset)=>(start+offset)%bakeryArt.customers.length)
    .find(index=>!used.has(index))??start;
   portraits.set(order.id,next);used.add(next);
  }
 }
 function finishMix(){
  clearTimeout(mixTimer);mixTimer=0;mixing=null;
 }
 function animateMix(sequence){
  mixTimer=setTimeout(()=>{
   if(mixing!==sequence||!dialog.open||getFarm().bakery.prep!==sequence.batch){finishMix();return;}
   if(++sequence.frame<sequence.frames.length){
    render();animateMix(sequence);return;
   }
   finishMix();note("Batter ready · tap an empty oven.");render();
  },MIX_FRAME_MS);
 }
 let handcrafted=false,artisanSale=false;
 function render(){
  if(!dialog.open)return;
  const farm=getFarm(),state=farm.bakery,tier=bakery.BAKERY_TIERS[state.level];
  const acceptance=find("[data-kitchen=acceptance]"),paused=state.trade.pausedDay===rules.dayNumber(farm.dayClock);
  const label=paused?"Resume orders":"Pause orders";
  if(acceptance.textContent!==label)acceptance.textContent=label;
  const qualityButton=find("[data-kitchen=quality]");
  qualityButton.setAttribute("aria-pressed",String(useBest));
  qualityButton.textContent=useBest?"Best grades first":"Standard first";
  if(!tier)return;
  const menu=bakery.dailyMenu(farm);
  const featured=menu.recipes.slice(0,8);
  const unlocked=featured.filter(id=>state.licenses[id]);
  const licensed=Object.keys(bakery.RECIPES).filter(id=>state.licenses[id]);
  if(lastMenuDay!==menu.day){
   lastMenuDay=menu.day;
   if(!state.prep&&!pendingRecipe&&!mixing){
    selected=unlocked.includes(selected)?selected:unlocked[0]||"";
   }
  }
  if(!state.licenses[selected]){
   selected=state.prep?.recipe||unlocked[0]||licensed[0]||"";
  }
  if(!unlocked.includes(selected)&&!state.prep&&!pendingRecipe&&!mixing){
   selected=unlocked[0]||"";
  }
  const offMenuBatch=state.prep&&!unlocked.includes(state.prep.recipe);
  const heading=menu.theme+" | "+featured.length+" featured recipes"+(offMenuBatch?" | Off-menu batch in progress":"");
  if(dailyTitle.textContent!==heading)dailyTitle.textContent=heading;
  const recipe=bakery.RECIPES[selected],inputs=bakery.recipeInputs(selected);
  const batch=state.prep?.recipe===selected?state.prep:null;
  if(mixing&&mixing.batch!==batch)finishMix();
  const added=batch?.added||[],phase=mixing?"stirring":batch?.mixed?"pan":"ingredients";
  const handcrafted=typeof bakery.handcrafted==="function"?bakery.handcrafted(farm):false;const availability=featured.map(id=>{if(!state.licenses[id])return false;const hasSpace=typeof bakery.hasProductSpace==="function"?bakery.hasProductSpace(farm,id):true;return hasSpace&&bakery.recipeInputs(id).every(input=>bakery.manualRecipeStock(farm,id,input,handcrafted)>=input.qty);});
 update(recipes,JSON.stringify([menu.day,featured,featured.map(id=>Boolean(state.licenses[id])),availability]),()=>{
   const choices=featured.map((id,index)=>{
    const isLocked=!state.licenses[id];
    const available=availability[index];
    const isUnavailable=!isLocked&&!available;
    const label=bakery.RECIPES[id].name+(isLocked?" (Locked)":"");
    const cls="kitchen-recipe-choice"+(isLocked?" is-locked":"")+(isUnavailable?" is-unavailable":"");
    const choice=isLocked
     ?Object.assign(touch("manage","kitchen",label,cls),{title:"Unlock licence in Recipe licences"})
     :Object.assign(touch("recipe",id,label,cls),{title:isUnavailable?label+" · Missing ingredients or rack space":label});
    choice.setAttribute("aria-disabled",String(isUnavailable));
    choice.append(picture(id,40),make("span","",label));
    return choice;
   });
   if(!unlocked.length){
    choices.push(Object.assign(touch("manage","kitchen","Recipe licences","kitchen-unlock"),{textContent:"Recipe licences"}));
   }
   return choices;
  });
  for(const choice of recipeBar.querySelectorAll("[data-kitchen=recipe]")){
   choice.setAttribute("aria-pressed",String(choice.dataset.value===selected));
   choice.disabled=Boolean(mixing);
  }
  const decision=find(".kitchen-recipe-decision");
  decision.hidden=!pendingRecipe;
  update(decision,pendingRecipe,()=>pendingRecipe?[
   make("p","","Switch to "+bakery.RECIPES[pendingRecipe].name+"? Ingredients go back to their original stock. Mixing progress is lost."),
   Object.assign(touch("recipe-confirm",pendingRecipe,"Return ingredients and switch"),{textContent:"Return ingredients & switch"}),
   Object.assign(touch("recipe-keep",undefined,"Keep this batch"),{textContent:"Keep batch"})
  ]:[]);
  customers.style.setProperty("--customers",Math.max(1,state.orders.length));
  const visibleOvens=6;


  customerPortraits(state.orders);
  const service=find("[data-kitchen=artisan-sale]");
  service.setAttribute("aria-pressed",String(artisanSale));
  service.textContent=artisanSale?"Prefer handcrafted · On":"Prefer handcrafted";
  const quotes=state.orders.map(order=>bakery.orderQuote(farm,order,artisanSale));
  update(customers,JSON.stringify(state.orders.map((o,i)=>[o.id,portraits.get(o.id),quotes[i].count,quotes[i].complete,quotes[i].available])),()=>state.orders.length?state.orders.map((order,index)=>{
   const names=Object.entries(order.items).map(([id,qty])=>qty+" "+bakery.orderItemName(id)).join(", ");
   const quote=quotes[index],ready=quote.count>0;
   const button=touch("order",order.id,ready?`${quote.complete?"Serve":"Part order for"} ${order.name}, ${names}`:`${order.name} wants ${names}`,"kitchen-customer");
   button.dataset.ready=String(ready);
   button.title=ready?(quote.complete?"Ready to serve":"Partial order available"):
    Object.entries(order.items).map(([id,n])=>bakery.orderItemName(id)+": "+(quote.available?.[id]||0)+"/"+n+" eligible").join(" · ");
   button.dataset.partial=String(ready&&!quote.complete);
   const look=portraits.get(order.id),person=make("img");
   person.alt="";person.draggable=false;
   bakeryArt.use(person,bakeryArt.customers[look],sheet+"customer-"+look+"-waiting.webp");
   person.className="kitchen-person";
   const bubble=make("span","kitchen-order");bubble.dataset.items=Object.keys(order.items).length;bubble.append(...Object.entries(order.items).map(([id,n])=>{
    const item=make("span","kitchen-quantity");const available=quote.complete?n:(quote.available?.[id]||0);
    item.title=bakery.orderItemName(id)+" · "+available+"/"+n+" available";item.dataset.missing=String(available<n);
    item.append(picture(id,26),make("b","","×"+n));return item;
   }));
   const patience=make("progress","kitchen-patience");
   patience.setAttribute("aria-label",order.name+"'s patience");
   button.append(bubble,person,patience);
   return button;
  }):[make("span","kitchen-empty","Waiting for customers")]);
  for(const [i,order] of state.orders.entries()){
   const meter=customers.children[i]?.querySelector("progress");
   if(meter){
    meter.max=order.dueAt-order.createdAt;meter.value=Math.max(0,order.dueAt-state.clock);
    const impatient=meter.value<=15000,customer=customers.children[i];
    customer.dataset.hurry=String(impatient);
   }
  }

  const bakeSeconds=recipe?polish.seconds(bakery.bakeDuration(farm,selected)):"";
  update(prep,[selected,bakeSeconds,(state.products[selected]||0)+rules.artisan.total(farm,"baked",selected)].join(":"),()=>{
   if(!recipe)return [make("span","kitchen-empty","Choose a recipe")];
   const name=make("strong","",recipe.name);
   const details=make("span","kitchen-batch",`×${recipe.yield} · ${bakeSeconds}`);
   details.setAttribute("aria-label",`${recipe.yield} per batch, ${bakeSeconds}`);
   const fee=polish.gold(recipe.bakeFee);
   fee.querySelector("img").src=sheet+"coin.webp";
   const value=make("span","kitchen-batch kitchen-sale-value","Sale ");value.append(polish.gold(recipe.unitValue),document.createTextNode(" each"));
   const preview=make("details","kitchen-value-preview"),summary=make("summary","","Batch value"),body=make("p","","");body.dataset.valuePreview="";preview.append(summary,body);
   return [name,details,fee,preview];
  });
  const butterPlans=inputs.map(item=>item.from==="pantry"&&Object.hasOwn(window.SunpatchCreameryCatalog.products,item.id)?bakery.butterPlan(farm,selected,item,handcrafted):null);
  const choices=inputs.map((item,i)=>butterPlans[i]?null:(handcrafted||stock(farm,item)<item.qty)?rules.artisan.ingredient(farm,item.id,item.qty):null);
  const handButton=find("[data-kitchen=handcrafted]");
  handButton.setAttribute("aria-pressed",String(handcrafted));
  handButton.textContent=handcrafted?"Prefer handcrafted ingredients · On":"Prefer handcrafted ingredients";
  const counts=inputs.map(item=>bakery.manualRecipeStock(farm,selected,item,handcrafted));
  const preview=bakery.bakeryValuePreview(farm,selected,useBest,handcrafted),valueNode=find("[data-value-preview]");
  const gold=n=>n.toLocaleString()+" gold";
  if(valueNode){
  valueNode.parentElement.querySelector("summary").textContent=preview?.complete?"Batch: "+gold(preview.sale):"Batch value";
  const estimate=preview?(preview.complete?"Estimated "+preview.count+" "+rules.artisan.DESIGNATIONS[preview.designation].name+" · "+preview.grade+" · Sale "+gold(preview.sale)+" · Ingredient value "+gold(preview.value)+" · Bake fee "+gold(preview.fee)+" · Artisan ingredient uplift +"+gold(preview.bonus)+" · Value after ingredients and fee "+gold(preview.net):"Production estimate appears when all ingredients are available."):"";
  if(valueNode.textContent!==estimate)valueNode.textContent=estimate;
  }
  const lots=inputs.map(({from,id})=>rules.production.grades(farm,from,id));
  update(ingredients,selected,()=>inputs.map(({id,qty},i)=>{
   const name=rules.CROPS[id]?.name||bakery.INGREDIENTS[id].name;
   const button=touch("pour",i,`Add ${qty} ${name}`,"kitchen-ingredient");
   button.dataset.ingredient=id;
   const chip=make("span","kitchen-quantity");
   chip.append(picture(id,34),make("b"));button.append(chip);
   return button;
  }));
  inputs.forEach(({id,qty},i)=>{
   const button=ingredients.children[i],complete=added.includes(i),available=counts[i]>=qty;
   const name=rules.CROPS[id]?.name||bakery.INGREDIENTS[id].name;
   button.disabled=complete||phase!=="ingredients";
   button.dataset.added=String(complete);
   button.dataset.missing=String(!available&&!complete);
   const mustUse=rules.production.allocate(lots[i],qty,"standard",useBest);
   const grade=Object.keys(mustUse).filter(id=>id!=="standard").join(", ");
   const butter=butterPlans[i];
   button.title=complete?`${name} in bowl`:butter?`${counts[i]}/${qty} ${name} · ${butter.picks.map(p=>p.count+" "+bakery.INGREDIENTS[p.id].name+(p.handmade?" (handcrafted)":"")).join(", ")||"None available"}`:choices[i]?`${name} · ${rules.artisan.DESIGNATIONS[choices[i].designation].name} · ${choices[i].grade} · ${rules.artisan.LOCATIONS[choices[i].location]}`:`${counts[i]}/${qty} ${name}${grade?" · "+grade:""}`;
   button.setAttribute("aria-label",button.title+(!available&&!complete?" · Missing":""));
   if(grade&&!complete)button.dataset.quality=grade;
   else delete button.dataset.quality;
   const quantity=button.querySelector("b"),label=complete?"✓":`${available?"":"! "}${counts[i]}/${qty}${choices[i]||butter?.picks.some(p=>p.handmade)?" ✦":""}`;
   if(quantity.textContent!==label)quantity.textContent=label;
  });
  const shade=bakeryArt.shade(selected),filled=added.length>0;
  const frames=bakeryArt.frames(shade);
  if(recipe&&selected!==bowl.dataset.recipe){
   bowl.dataset.recipe=selected;
   [bakeryArt.bowl(shade),...(!motion.matches?frames:[])].forEach(bakeryArt.preload);
  }
  const rest=!filled?bakeryArt.bowl("empty"):phase==="ingredients"&&!motion.matches?frames[(added.length+frames.length-2)%frames.length]:bakeryArt.bowl(shade);
  const frame=mixing?.frames[mixing.frame%frames.length],frameImage=frame&&bakeryArt.preload(frame);
  const visibleFrame=frameImage?.naturalWidth?frame:rest;
  if(bowl.dataset.source!==visibleFrame){
   bowl.dataset.source=visibleFrame;
   bakeryArt.use(bowl,visibleFrame,sheet+(filled?"bowl-filled":"bowl-empty")+".webp");
  }
  const canMix=Boolean(recipe&&phase==="ingredients"&&added.length===inputs.length);
  mixer.disabled=!canMix;
  mixer.dataset.phase=phase;
  const instruction=phase==="pan"?"Tap an empty oven":phase==="stirring"?"Mixing batter…":canMix?"Tap the bowl to mix":"Add each ingredient";
  mixer.setAttribute("aria-label",canMix?"Mix batter":instruction);
  if(mixAction.textContent!==instruction)mixAction.textContent=instruction;

  const jobs=Array.from({length:tier.slots},(_,i)=>state.jobs.find(job=>job.slot===i));
  const stages=jobs.map(job=>job?bakery.bakeStage(state,job):null);
  const free=bakery.freeOvens(farm);
  for(const [slot,until] of burntSlots)if(jobs[slot]||until<=state.clock)burntSlots.delete(slot);
  const ovenBlockers=find(".oven-blockers");
  const fees=recipe?.bakeFee||0,requirements=!free.length?["No working oven available"]:[];
  const quote=rules.affordability(farm,fees,requirements);
  update(ovenBlockers,JSON.stringify([phase,quote.shortfall,quote.reserve,requirements]),()=>
   phase==="pan"&&!quote.ok?[polish.blockerContent(farm,fees,requirements)]:[]);
  update(ovens,JSON.stringify([phase,tier.slots,free,[...burntSlots.keys()],jobs.slice(0,visibleOvens).map((job,i)=>[job?.id,stages[i]?.label,stages[i]?.readyToTend])]),()=>Array.from({length:visibleOvens},(_,i)=>{
   const locked=i>=tier.slots;
   if(locked){
    const button=touch("oven",i,`Oven ${i+1}: Locked`,"kitchen-oven is-locked");
    button.dataset.stage="locked";
    button.disabled=true;
    const window=make("span","kitchen-oven-window");
    const meter=make("progress","kitchen-oven-progress");meter.max=1;meter.hidden=true;
    const face=make("span","kitchen-oven-face");
    face.append(window,make("span","kitchen-oven-label","Locked"),meter);
    button.append(face);
    return button;
   }
   const job=jobs[i];
   const stage=stages[i],ready=stage?.collecting;
   const broken=!job&&!free.includes(i);
   const burnt=!job&&!broken&&burntSlots.has(i);
   const label=job?(ready?(stage.label==="Overbaked"?"Salvage":stage.label==="Held warm"?"Lift · Off":"Lift"):stage.readyToTend?"Tend":stage.label):broken?"Repair":phase==="pan"?"Load oven":burnt?"Burnt":"Empty";
   const button=touch("oven",i,`Oven ${i+1}: ${label}`,"kitchen-oven");
   button.dataset.stage=job?stage.label.toLowerCase().replace(" ","-"):broken?"broken":burnt?"burnt":"empty";
   if(stage?.readyToTend)button.dataset.tend="true";
   if(!job&&!broken&&phase==="pan")button.dataset.accept="true";
   const window=make("span","kitchen-oven-window");
   if(job)window.append(picture(job.recipe,55,stage.label==="Overbaked"));
   else if(burnt)window.append(sprite("burnt-cake",55));
   const meter=make("progress","kitchen-oven-progress");meter.max=1;meter.hidden=!job;
   meter.setAttribute("aria-label","Bake progress");
   const face=make("span","kitchen-oven-face");
   face.append(window,make("span","kitchen-oven-label",label+(job?.grade&&ready?" · "+job.grade:"")),meter);
   button.append(face);
   return button;
  }));
  stages.forEach((stage,index)=>{
   if(!stage)return;
   const button=ovens.children[index];if(!button)return;
   const meter=button.querySelector("progress");
   meter.value=stage.collecting?stage.remaining/stage.window:stage.progress;
   if(!stage.collecting){
    if(!stage.readyToTend){
     const job=jobs[index],label=button.querySelector(".kitchen-oven-label");
     const remaining=Math.ceil((job.dueAt-state.clock)/1000)+"s left";
     if(label.textContent!==remaining)label.textContent=remaining;
     button.setAttribute("aria-label",`Oven ${index+1}: ${stage.label} · ${remaining}`);
    }
   }else{
    const caption=stage.label==="Held warm"?"Auto shutoff":Math.ceil(stage.remaining/1000)+"s left";
    const text=stage.label==="Overbaked"?"Salvage · "+caption:stage.label==="Held warm"?caption:"Lift · "+caption;
    const label=button.querySelector(".kitchen-oven-label");
    if(label.textContent!==text)label.textContent=text;
    button.setAttribute("aria-label","Oven "+(index+1)+": "+stage.label+" · "+caption);
    meter.setAttribute("aria-label",stage.label==="Overbaked"?"Time before burning":"Collection window");
   }
  });

  const handmadeShelf={};
  for(const {id,count} of rules.artisan.lots(farm,"baked"))handmadeShelf[id]=(handmadeShelf[id]||0)+count;
  const stocked=new Set([...Object.keys(state.products),...Object.keys(handmadeShelf)].filter(id=>known(id)&&(state.products[id]||handmadeShelf[id])));
  for(const [id,item] of rackCards)if(!stocked.has(id)){item.remove();rackCards.delete(id);}
  for(const id of stocked){
   const info=bakery.trade.stockInfo(farm,id),handcrafted=handmadeShelf[id]||0;
   const count=(state.products[id]||0)+handcrafted,aged=info["day-old"]+info["last chance"];
   let item=rackCards.get(id);
   if(!item){
    item=touch("stock",id,"","kitchen-stock kitchen-quantity");
    item.append(make("span","kitchen-rack-goods"),make("b"));
    rackCards.set(id,item);shelf.append(item);
   }
   const aging=String(id==="blueberryPie"&&aged>0&&info.fresh===0);
   if(item.dataset.agingSprite!==aging){
    const art=picture(id,128,aging==="true");
    if(art.tagName==="IMG")art.loading="lazy";
    item.firstElementChild.replaceChildren(art);
    item.dataset.agingSprite=aging;
   }
   const badge="×"+count;
   if(item.lastElementChild.textContent!==badge)item.lastElementChild.textContent=badge;
   const quality=Object.entries(rules.production.grades(farm,"baked",id)).filter(([grade])=>grade!=="standard")
    .map(([grade,qty])=>qty+" "+grade).join(" · ");
   const title=[count+" "+bakery.RECIPES[id].name+" on the rack",quality,handcrafted?handcrafted+" handcrafted · ready for eligible Bakery customers":"",
    aged?aged+" marked down":"",info.reserved?info.reserved+" reserved":""].filter(Boolean).join(" · ");
   if(item.title!==title){item.title=title;item.setAttribute("aria-label",title);}
   item.toggleAttribute("data-aged",Boolean(aged));
   item.toggleAttribute("data-reserved",Boolean(info.reserved));
  }
 }
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-kitchen]");
  if(!button||button.disabled)return;
  const {kitchen:action,value}=button.dataset;
  const farm=getFarm(),state=farm.bakery;
  const phase=mixing?"stirring":state.prep?.mixed?"pan":"ingredients";
  if(action==="recipe"||action==="recipe-confirm"){
   choose(value,action==="recipe-confirm");render();return;
  }
  if(action==="recipe-keep"){pendingRecipe="";render();return;}
  if(action==="exit"){pendingRecipe="";dialog.close();return;}
  if(action==="manage"){dialog.close();onManage(value);return;}
  let result;
  if(action==="quality"){useBest=!useBest;render();return;}
  if(action==="acceptance"){result=bakery.trade.toggle(farm);find(".kitchen-management").open=false;}

  if(action==="artisan-sale"){artisanSale=!artisanSale;note(artisanSale?"Handcrafted stock preferred for complete orders.":"Ordinary stock first, handcrafted stock fills shortages.");render();return;}
  if(action==="handcrafted"){handcrafted=!handcrafted;note(handcrafted?"Prefer handcrafted lots where available.":"Regular stock first; handcrafted lots cover missing ingredients.");render();return;}
  if(action==="pour"){
   const input=bakery.recipeInputs(selected)[Number(value)];
   if(bakery.manualRecipeStock(farm,selected,input,handcrafted)<input.qty){
    onRequirement({type:"resource",id:input.id,from:input.from,amount:input.qty,recipe:selected},
     {view:"kitchen",id:selected},bakery.RECIPES[selected].name+" · "+(rules.CROPS[input.id]?.name||bakery.INGREDIENTS[input.id].name));
    return;
   }
   result=bakery.prepareIngredient(farm,selected,Number(value),useBest,handcrafted);
   if(result.ok)note(result.message||"");
  }
  if(action==="mix"){
   if(mixing)return;
   result=bakery.mixPrep(farm);
   if(result.ok){
    if(!motion.matches){
     mixing={batch:state.prep,frame:0,frames:bakeryArt.frames(bakeryArt.shade(selected))};
     animateMix(mixing);
    }
    note(mixing?"":"Batter ready · tap an empty oven.");
    onChange(result);
   }else note(result.message);
   render();return;
  }
  if(action==="oven"){
   const job=state.jobs.find(job=>job.slot===Number(value));
   if(job){
    const stage=bakery.bakeStage(state,job);
    if(stage.collecting){
     result=bakery.unloadBake(farm,job.id);
    }else if(stage.readyToTend)result=bakery.tendBake(farm,job.id);
    else note(stage.label+" · "+Math.ceil((job.dueAt-state.clock)/1000)+"s");
   }else if(button.dataset.stage==="broken"){
    dialog.close();onManage("service","oven:"+value);return;
   }else if(phase==="pan"){
    result=bakery.placePreparedBake(farm,Number(value));
   }else note(mixing?"The batter is still mixing.":"Prepare a batch at the workbench first.");
  }
  if(action==="stock"){
   const order=state.orders.find(request=>request.items[value]&&bakery.canServe(farm,request.id));
   if(order)customers.querySelector(`[data-value="${order.id}"]`)?.click();
   else note(button.title+".");
  }
  if(action==="order"){
   const order=state.orders.find(row=>row.id===Number(value));
   if(!order)return;
   const special=artisanSale&&bakery.artisanOrder(farm,order);
   const quote=bakery.orderQuote(farm,order,artisanSale);
   if(quote.count){
    result=bakery.serve(farm,order.id,undefined,"",Boolean(special));
   }else{
    const missing=Object.entries(order.items).filter(([id,n])=>(quote.available?.[id]||0)<n);
    const recipe=missing[0]?.[0];
    if(known(recipe)&&phase==="ingredients"&&!mixing)choose(recipe);
    const pantry=missing.some(([id])=>!Object.hasOwn(bakery.RECIPES,id));
    note(missing.length?"Still needed: "+missing.map(([id,n])=>(n-(quote.available?.[id]||0))+" "+bakery.orderItemName(id)).join(", ")+(order.kind==="premium"?" · Premium customer needs eligible stock.":"")+(pantry?" · Check Pantry or Market.":""):"This order is not ready yet.");
   }
  }
  if(result){
   if(result.ok)onChange(result);
   note(result.ok&&["bake","tendBake","addIngredient"].includes(result.action)?"":result.message);
  }
  render();
 });
 function open(recipe){
  if(dialog.open||document.querySelector("dialog[open]")||!getFarm().bakery.level)return;
  const farm=getFarm(),menu=bakery.dailyMenu(farm);
  lastMenuDay=menu.day;
  if(recipe&&farm.bakery.licenses[recipe]){
   choose(recipe);
  }else if(farm.bakery.prep){
   selected=farm.bakery.prep.recipe;
  }else{
   selected=menu.recipes[0]||"";
  }
  find(".kitchen-management").open=false;
  const rack=find(".kitchen-rack-art");
  if(!rack.hasAttribute("src"))bakeryArt.use(rack,bakeryArt.rack,sheet+"rack.webp");
  dialog.showModal();
  render();
 }
 dialog.addEventListener("close",finishMix);
 document.body.append(dialog);
 return {open,render,isOpen:()=>dialog.open,isManaging:()=>dialog.open&&find(".kitchen-management").open,close:()=>{if(dialog.open)dialog.close();},
  burnt(slot,id){burntSlots.set(slot,getFarm().bakery.clock+4500);note(`Oven ${slot+1} · ${bakery.RECIPES[id].name} burnt.`);},
  reset(){finishMix();selected="";pendingRecipe="";useBest=false;portraits.clear();burntSlots.clear();rackCards.clear();shelf.replaceChildren();shelf.closest(".kitchen-shelf").scrollLeft=0;note("");}};
}
window.SunpatchKitchen={mount};
})();
