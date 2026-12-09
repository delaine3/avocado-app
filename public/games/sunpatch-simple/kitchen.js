/* The playable bakery interior. The bakery rules still own ingredients, ovens and sales. */
(function(){
"use strict";
const bakery=window.SunpatchBakery,rules=window.SunpatchSimple,art=window.SunpatchEstateArt,polish=window.SunpatchPolish;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const products={blueberryPie:"pie",strawberryShortcake:"shortcake",carrotCake:"carrot-cake"};
const sheetIngredients=new Set(["blueberry","flour","butter","sugar"]);
const faces=[1,0,4,2,3,7,6,5];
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
 const name=products[id];
 return name?sprite(name+(aged?"-aging":""),size):sheetIngredients.has(id)?sprite(id,size):art.icon(id,size);
}
const ingredientMotion={
 flour:"dust",sugar:"crystals",cornmeal:"grain",milk:"pour",cream:"cream",eggs:"crack",butter:"melt"
};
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
        <button class="kitchen-quality-toggle" type="button" data-kitchen="quality" aria-pressed="false">Standard first</button>
       </div>
      </details>
     </div>
   </div>

  </header>
  <main class="kitchen-interior">
   <div class="kitchen-workstations">
    <section class="kitchen-customer-area" aria-label="Customers at the counter"><div class="kitchen-customers"></div></section>
    <section class="kitchen-cooling" aria-label="Cooling rack"><strong>Cooling rack</strong><div class="kitchen-shelf"></div></section>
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
  recipes=find(".kitchen-recipe-bar"),prep=find(".kitchen-prep-head"),ovens=find(".kitchen-ovens"),shelf=find(".kitchen-shelf"),
  status=find(".kitchen-status"),mixAction=find(".kitchen-prep-action"),recipeBar=find(".kitchen-recipe-bar");
 const burntSlots=new Map();
 const artworkForCustomer=order=>faces[order.customer]??faces[order.avatar]??0;
 let selected="",pendingRecipe="",useBest=false;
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
 function fly(id,from,to,ingredient=false){
  if(!from?.getClientRects().length||!to?.getClientRects().length||motion.matches)return;
  const fromBox=from.getBoundingClientRect(),toBox=to.getBoundingClientRect();
  const piece=id?picture(id,36):from.cloneNode();
  if(!piece)return;
  piece.classList.add("kitchen-flight");piece.setAttribute("aria-hidden","true");
  piece.style.left=fromBox.left+(id?fromBox.width/2-18:0)+"px";
  piece.style.top=fromBox.top+(id?fromBox.height/2-18:0)+"px";
  dialog.append(piece);
  const style=ingredient?ingredientMotion[id]||"drop":"drop";
  const tilt={dust:65,crystals:85,grain:110,pour:76,cream:57,crack:30,melt:-21,drop:-12}[style];
  const x=toBox.left+(toBox.width-fromBox.width)/2-fromBox.left;
  const y=toBox.top+(toBox.height-fromBox.height)/2-fromBox.top;
  if(ingredient){
   const splash=make("span","kitchen-splash");
   splash.dataset.food=style;
   splash.style.left=toBox.left+toBox.width/2-12+"px";
   splash.style.top=toBox.top+toBox.height/2-9+"px";
   dialog.append(splash);
   splash.animate([{transform:"translateY(-12px) scale(.5)",opacity:0},{transform:"translateY(0) scale(1)",opacity:1},
    {transform:"translateY(5px) scale(.88)",opacity:0}],{delay:325,duration:300}).finished.then(()=>splash.remove(),()=>splash.remove());
  }
  piece.animate([{transform:"translate(0,0) scale(.8)"},{transform:`translate(${x*.5}px,${y*.5-26}px) rotate(${tilt}deg) scale(1.05)`},
   {transform:`translate(${x}px,${y}px) rotate(${tilt}deg) scale(.5)`,opacity:.28}],{duration:id?510:360,easing:"ease-out"}).finished.then(()=>piece.remove(),()=>piece.remove());
 }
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
  const owned=Object.keys(bakery.RECIPES).filter(id=>state.licenses[id]);
  if(!state.licenses[selected])selected=state.prep?.recipe||owned.find(id=>state.orders.some(o=>o.items[id]))||owned[0]||"";
  const recipe=bakery.RECIPES[selected],inputs=bakery.recipeInputs(selected);
  const batch=state.prep?.recipe===selected?state.prep:null;
  const added=batch?.added||[],stirs=batch?.stirs||0,phase=batch?.mixed?"pan":"ingredients";
  update(recipes,owned.join(",")||"no-recipes",()=>{
   if(!owned.length)return [Object.assign(touch("manage","kitchen","Unlock a recipe","kitchen-unlock"),{textContent:"Choose a recipe to unlock"})];
   return owned.map(id=>{
    const label=bakery.RECIPES[id].name,choice=touch("recipe",id,label,"kitchen-recipe-choice");
    choice.append(picture(id,40),make("span","",label));
    return choice;
   });
  });
  for(const choice of recipeBar.querySelectorAll("[data-kitchen=recipe]"))
   choice.setAttribute("aria-pressed",String(choice.dataset.value===selected));
  const decision=find(".kitchen-recipe-decision");
  decision.hidden=!pendingRecipe;
  update(decision,pendingRecipe,()=>pendingRecipe?[
   make("p","","Switch to "+bakery.RECIPES[pendingRecipe].name+"? Ingredients go back to their original stock. Mixing progress is lost."),
   Object.assign(touch("recipe-confirm",pendingRecipe,"Return ingredients and switch"),{textContent:"Return ingredients & switch"}),
   Object.assign(touch("recipe-keep",undefined,"Keep this batch"),{textContent:"Keep batch"})
  ]:[]);
  customers.style.setProperty("--customers",Math.max(1,state.orders.length));
  ovens.dataset.count=tier.slots;


  const quotes=state.orders.map(order=>bakery.trade.quoteOrder(farm,order));
  update(customers,JSON.stringify(state.orders.map((o,i)=>[o.id,quotes[i].count,quotes[i].complete])),()=>state.orders.length?state.orders.map((order,index)=>{
   const names=Object.entries(order.items).map(([id,qty])=>qty+" "+bakery.RECIPES[id].name).join(", ");
   const quote=quotes[index],ready=quote.count>0;
   const button=touch("order",order.id,ready?`${quote.complete?"Serve":"Part order for"} ${order.name}, ${names}`:`${order.name} wants ${names}`,"kitchen-customer");
   button.dataset.ready=String(ready);
   button.dataset.partial=String(ready&&!quote.complete);
   const person=sprite("customer-"+artworkForCustomer(order)+"-waiting",84);
   person.className="kitchen-person";
   const bubble=make("span","kitchen-order");bubble.dataset.items=Object.keys(order.items).length;bubble.append(...Object.entries(order.items).map(([id,n])=>{
    const item=make("span","kitchen-quantity");item.append(picture(id,26),make("b","","×"+n));return item;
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
    const person=customer.querySelector(".kitchen-person");
    const face="customer-"+artworkForCustomer(order)+(impatient?"-worried":"-waiting");
    if(person.dataset.face!==face){person.src=sheet+face+".webp";person.dataset.face=face;}
   }
  }

  const bakeSeconds=recipe?polish.seconds(bakery.bakeDuration(farm,selected)):"";
  update(prep,[selected,bakeSeconds,state.products[selected]||0].join(":"),()=>{
   if(!recipe)return [make("span","kitchen-empty","Choose a recipe")];
   const name=make("strong","",recipe.name);
   const details=make("span","kitchen-batch",`×${recipe.yield} · ${bakeSeconds}`);
   details.setAttribute("aria-label",`${recipe.yield} per batch, ${bakeSeconds}`);
   const fee=polish.gold(recipe.bakeFee);
   fee.querySelector("img").src=sheet+"coin.webp";
   const value=make("span","kitchen-batch kitchen-sale-value","Sale ");value.append(polish.gold(recipe.unitValue),document.createTextNode(" each"));
   return [name,details,fee,value];
  });
  const counts=inputs.map(item=>stock(farm,item));
  const lots=inputs.map(({from,id})=>rules.production.grades(farm,from,id));
  update(ingredients,selected,()=>inputs.map(({id,qty},i)=>{
   const name=rules.CROPS[id]?.name||bakery.INGREDIENTS[id].name;
   const button=touch("pour",i,`Add ${qty} ${name}`,"kitchen-ingredient");
   button.dataset.ingredient=id;
   if(sheetIngredients.has(id))button.dataset.sheet="true";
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
   button.title=complete?`${name} in bowl`:`${counts[i]}/${qty} ${name}${grade?" · "+grade:""}`;
   button.setAttribute("aria-label",button.title+(!available&&!complete?" · Missing":""));
   if(grade&&!complete)button.dataset.quality=grade;
   else delete button.dataset.quality;
   const quantity=button.querySelector("b"),label=complete?"✓":`${available?"":"! "}${counts[i]}/${qty}`;
   if(quantity.textContent!==label)quantity.textContent=label;
  });
  const mixState=JSON.stringify([selected,phase,added,stirs]);
  update(mix,mixState,()=>{
   if(!recipe)return [];
   const waiting=phase==="ingredients"&&added.length===inputs.length;
   const bowl=sprite(phase==="pan"?"bowl-mixed":waiting||stirs?"bowl-mixing":added.length?"bowl-filled":"bowl-empty",92);
   bowl.className=phase==="pan"?"kitchen-pan":"kitchen-bowl";
   return [bowl];
  });
  update(mixAction,mixState,()=>{
   if(!recipe)return [];
   const label=phase==="pan"?"Tap an empty oven":stirs?`Mix · ${stirs}/${bakery.MIX_TAPS}`:`Mix batch (×${recipe.yield})`;
   const button=touch("mix",undefined,label,"kitchen-mixer");
   button.disabled=phase==="pan"||added.length!==inputs.length;
   button.textContent=label;
   return [button];
  });

  const jobs=Array.from({length:tier.slots},(_,i)=>state.jobs.find(job=>job.slot===i));
  const stages=jobs.map(job=>job?bakery.bakeStage(state,job):null);
  const free=bakery.freeOvens(farm);
  for(const [slot,until] of burntSlots)if(jobs[slot]||until<=state.clock)burntSlots.delete(slot);
  const ovenBlockers=find(".oven-blockers");
  const fees=recipe?.bakeFee||0,requirements=!free.length?["No working oven available"]:[];
  const quote=rules.affordability(farm,fees,requirements);
  update(ovenBlockers,JSON.stringify([phase,quote.shortfall,quote.reserve,requirements]),()=>
   phase==="pan"&&!quote.ok?[polish.blockerContent(farm,fees,requirements)]:[]);
  update(ovens,JSON.stringify([phase,free,[...burntSlots.keys()],jobs.map((job,i)=>[job?.id,stages[i]?.label,stages[i]?.readyToTend])]),()=>jobs.map((job,i)=>{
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
   const button=ovens.children[index],meter=button.querySelector("progress");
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

  const freshness=Object.keys(state.products).map(id=>[id,bakery.trade.stockInfo(farm,id)]);
  update(shelf,JSON.stringify([state.products,farm.production.lots.baked,freshness]),()=>freshness.map(([id,info])=>{
   const count=state.products[id];
   const item=touch("stock",id,`${count} ${bakery.RECIPES[id].name} on the rack`,"kitchen-stock kitchen-quantity");
   const aged=info["day-old"]+info["last chance"];
   const stack=make("span","kitchen-rack-goods");
   stack.append(picture(id,88,aged>0&&info.fresh===0));
   if(count>=5)stack.append(picture(id,88,aged>0&&info.fresh===0));
   item.append(stack,make("b","","×"+count));
   const lots=rules.production.grades(farm,"baked",id);
   const quality=Object.entries(lots).filter(([grade])=>grade!=="standard").map(([grade,qty])=>qty+" "+grade).join(" · ");
   if(quality)item.title+=" · "+quality;
   if(info["day-old"]||info["last chance"])item.title+=" · "+(info["day-old"]+info["last chance"])+" marked down";
   if(info.reserved)item.title+=" · "+info.reserved+" reserved";
   item.setAttribute("aria-label",item.title);
   if(info["day-old"]||info["last chance"])item.dataset.aged="true";
   if(info.reserved)item.dataset.reserved="true";
   return item;
  }));
 }
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-kitchen]");
  if(!button||button.disabled)return;
  const {kitchen:action,value}=button.dataset;
  const farm=getFarm(),state=farm.bakery;
  const phase=state.prep?.mixed?"pan":"ingredients";
  if(action==="recipe"||action==="recipe-confirm"){
   choose(value,action==="recipe-confirm");render();return;
  }
  if(action==="recipe-keep"){pendingRecipe="";render();return;}
  if(action==="exit"){pendingRecipe="";dialog.close();return;}
  if(action==="manage"){dialog.close();onManage(value);return;}
  let result;
  if(action==="quality"){useBest=!useBest;render();return;}
  if(action==="acceptance"){result=bakery.trade.toggle(farm);find(".kitchen-management").open=false;}

  if(action==="pour"){
   const input=bakery.recipeInputs(selected)[Number(value)];
   if(stock(farm,input)<input.qty){
    onRequirement({type:"resource",id:input.id,from:input.from,amount:input.qty},
     {view:"kitchen",id:selected},bakery.RECIPES[selected].name+" · "+(rules.CROPS[input.id]?.name||bakery.INGREDIENTS[input.id].name));
    return;
   }
   result=bakery.prepareIngredient(farm,selected,Number(value),useBest);
   if(result.ok){fly(bakery.recipeInputs(selected)[Number(value)].id,button,mix,true);note("");}
  }
  if(action==="mix"){
   result=bakery.mixPrep(farm);
   if(result.ok){
    if(result.complete)note("Batter ready · tap an empty oven.");
    onChange(result);render();
    if(!motion.matches){
     const bowl=mix.querySelector(".kitchen-bowl,.kitchen-pan");
     bowl?.animate([{transform:"rotate(-5deg)"},{transform:"rotate(6deg) scale(1.03,.97)"},{transform:"rotate(0)"}],250);
    }
   }
   return;
  }
  if(action==="oven"){
   const job=state.jobs.find(job=>job.slot===Number(value));
   if(job){
    const stage=bakery.bakeStage(state,job);
    if(stage.collecting){
     result=bakery.unloadBake(farm,job.id);
     if(result.ok)fly(job.recipe,button,shelf);
    }else if(stage.readyToTend)result=bakery.tendBake(farm,job.id);
    else note(stage.label+" · "+Math.ceil((job.dueAt-state.clock)/1000)+"s");
   }else if(button.dataset.stage==="broken"){
    dialog.close();onManage("service","oven:"+value);return;
   }else if(phase==="pan"){
    result=bakery.placePreparedBake(farm,Number(value));
    if(result.ok)fly(null,mix.querySelector(".kitchen-pan"),button);
   }else note("Prepare a batch at the workbench first.");
  }
  if(action==="stock"){
   const order=state.orders.find(request=>request.items[value]&&bakery.canServe(farm,request.id));
   if(order)customers.querySelector(`[data-value="${order.id}"]`)?.click();
   else note(button.title+".");
  }
  if(action==="order"){
   const order=state.orders.find(row=>row.id===Number(value));
   if(!order)return;
   const quote=bakery.trade.quoteOrder(farm,order);
   if(quote.count){
    for(const id of Object.keys(quote.items))fly(id,shelf.querySelector(`[data-value="${id}"]`)||shelf,button);
    result=bakery.serve(farm,order.id);
    if(result.ok){
     polish.reward(button,document.getElementById("coin"),dialog);
     if(!motion.matches){
      const reaction=button.querySelector(".kitchen-person").cloneNode();
      reaction.src=sheet+"customer-"+artworkForCustomer(order)+"-happy.webp";
      const bounds=button.querySelector(".kitchen-person").getBoundingClientRect();
      reaction.classList.add("kitchen-flight");
      reaction.style.left=bounds.left+"px";reaction.style.top=bounds.top+"px";
      dialog.append(reaction);
      reaction.animate([{transform:"translateY(0)"},{transform:"translateY(-12px)"},
       {transform:"translate(28px,0)",opacity:0}],{duration:510,easing:"ease-out"}).finished.then(()=>reaction.remove(),()=>reaction.remove());
     }
    }
   }else{
    const recipe=Object.keys(order.items).find(id=>(quote.available[id]||0)<order.items[id]);
    if(known(recipe)&&phase!=="pan")choose(recipe);
    else note("Put the prepared tray in an oven.");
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
  if(recipe&&getFarm().bakery.licenses[recipe])choose(recipe);
  find(".kitchen-management").open=false;
  dialog.showModal();
  render();
 }
 document.body.append(dialog);
 return {open,render,isOpen:()=>dialog.open,isManaging:()=>dialog.open&&find(".kitchen-management").open,close:()=>{if(dialog.open)dialog.close();},
  burnt(slot,id){burntSlots.set(slot,getFarm().bakery.clock+4500);note(`Oven ${slot+1} · ${bakery.RECIPES[id].name} burnt.`);},
  reset(){selected="";pendingRecipe="";useBest=false;burntSlots.clear();note("");}};
}
window.SunpatchKitchen={mount};
})();
