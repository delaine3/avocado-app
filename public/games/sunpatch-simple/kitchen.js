/* The playable bakery interior. The bakery rules still own ingredients, ovens and sales. */
(function(){
"use strict";
const bakery=window.SunpatchBakery,rules=window.SunpatchSimple,art=window.SunpatchEstateArt,polish=window.SunpatchPolish;
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const craft={
 carrotCake:["Whisk batter","Finish & lift","cake"],
 blueberryPie:["Seal pie","Lift pie","pie"],
 strawberryShortcake:["Whisk layers","Top & lift","cake"],
 cornCustard:["Fill tart shell","Lift tart","tart"],
 celebrationCake:["Mix layers","Decorate & lift","cake"],
 pineappleTart:["Arrange pineapple","Lift tart","tart"],
 cornbread:["Pour batter","Lift bread","loaf"],
 pineappleCreamCake:["Mix layers","Cream & lift","cake"]
};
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
function picture(id,size=38){return art.icon(id,size);}
const ingredientMotion={
 flour:"dust",sugar:"crystals",cornmeal:"grain",milk:"pour",cream:"cream",eggs:"crack",butter:"melt"
};
function mount({getFarm,onChange,onManage}){
 const dialog=make("dialog","kitchen-room");
 dialog.id="kitchenRoom";
 dialog.setAttribute("aria-labelledby","kitchenTitle");
 dialog.innerHTML=`
  <div class="kitchen-interior">
   <header class="kitchen-head">
    <button type="button" data-kitchen="exit" aria-label="Back to the farm" autofocus>←</button>
    <h2 id="kitchenTitle">Sunpatch Bakery</h2>
    <div class="kitchen-wallet" aria-label="Balance"></div>
    <nav class="kitchen-tools" aria-label="Bakery management">
     <button type="button" data-kitchen="manage" data-value="kitchen" title="Recipe book" aria-label="Recipe book">▤</button>
     <button type="button" data-kitchen="manage" data-value="supplies" title="Pantry" aria-label="Pantry">▣</button>
     <button type="button" data-kitchen="manage" data-value="staff" title="Staff" aria-label="Staff">♙</button>
     <button type="button" data-kitchen="manage" data-value="upgrades" title="Upgrades" aria-label="Upgrades">⚙</button>
    </nav>
   </header>
   <section class="kitchen-customer-area" aria-label="Customers at the counter">
    <div class="kitchen-customers"></div>
    <div class="kitchen-counter-edge"></div>
   </section>
   <div class="kitchen-stations">
    <section class="kitchen-prep" aria-label="Preparation counter">
     <div class="kitchen-prep-head"></div>
     <div class="kitchen-worktop"><div class="kitchen-ingredients"></div><div class="kitchen-mixing"></div></div>
    </section>
    <section class="kitchen-oven-bank" aria-label="Ovens">
     <div class="kitchen-oven-hood"></div><div class="kitchen-ovens"></div>
    </section>
    <section class="kitchen-cooling" aria-label="Cooling rack"><strong>Cooling rack</strong><div class="kitchen-shelf"></div></section>
    <div class="kitchen-assistant" hidden aria-label="Baker on shift"><span class="kitchen-person"></span><span class="kitchen-carry"></span></div>
   </div>
   <div class="kitchen-recipe-bar" aria-label="Recipes"></div>
   <p class="kitchen-status" role="status" aria-live="polite"></p>
  </div>`;
 const find=selector=>dialog.querySelector(selector);
 const customers=find(".kitchen-customers"),ingredients=find(".kitchen-ingredients"),mix=find(".kitchen-mixing"),
  recipes=find(".kitchen-recipe-bar"),prep=find(".kitchen-prep-head"),ovens=find(".kitchen-ovens"),shelf=find(".kitchen-shelf"),
  wallet=find(".kitchen-wallet"),staff=find(".kitchen-assistant"),status=find(".kitchen-status");
 let selected="",staffTimer=0,mixing=null;
 const known=id=>Object.hasOwn(bakery.RECIPES,id);
 const stock=(farm,item)=>item.from==="market"?farm.market.stock[item.id]||0:farm.bakery.pantry[item.id]||0;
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
 function choose(id){
  if(id===selected)return;
  stopMix();
  const farm=getFarm();
  selected=id;note("");
  if(farm.bakery.prep&&farm.bakery.prep.recipe!==id&&bakery.cancelPrep(farm))onChange({ok:true,action:"cancelPrep"});
 }
 function fly(id,from,to,ingredient=false){
  if(!from||!to||motion.matches)return;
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
  if(!tier)return;
  const owned=Object.keys(bakery.RECIPES).filter(id=>state.licenses[id]);
  if(!state.licenses[selected])selected=state.prep?.recipe||owned.find(id=>state.orders.some(o=>o.items[id]))||owned[0]||"";
  const recipe=bakery.RECIPES[selected],inputs=bakery.recipeInputs(selected);
  const batch=state.prep?.recipe===selected?state.prep:null;
  const added=batch?.added||[],phase=batch?.mixed?"pan":"ingredients";
  update(wallet,String(farm.coins),()=>[polish.gold(farm.coins)]);
  update(recipes,owned.join(",")+":"+selected,()=>owned.length?owned.map(id=>{
   const button=touch("recipe",id,bakery.RECIPES[id].name,"kitchen-recipe");
   button.setAttribute("aria-pressed",String(id===selected));button.append(picture(id,42));
   return button;
  }):[Object.assign(touch("manage","kitchen","Unlock a recipe","kitchen-unlock"),{textContent:"Choose a recipe to unlock"})]);

  update(customers,JSON.stringify(state.orders.map(o=>[o.id,bakery.canServe(farm,o.id)])),()=>state.orders.length?state.orders.map(order=>{
   const names=Object.entries(order.items).map(([id,qty])=>qty+" "+bakery.RECIPES[id].name).join(", ");
   const ready=bakery.canServe(farm,order.id);
   const button=touch("order",order.id,ready?`Serve ${order.name}, ${names}`:`${order.name} wants ${names}`,"kitchen-customer");
   button.dataset.ready=String(ready);
   const person=make("span","kitchen-person");person.style.setProperty("--portrait",order.avatar*100/3+"%");
   const bubble=make("span","kitchen-order");bubble.append(...Object.entries(order.items).map(([id,n])=>{
    const item=make("span","kitchen-quantity");item.append(picture(id,38),make("b","",String(n)));return item;
   }));
   const patience=make("progress","kitchen-patience");
   patience.setAttribute("aria-label",order.name+"'s patience");
   button.append(bubble,person,patience);
   return button;
  }):[make("span","kitchen-empty","Waiting for customers")]);
  for(const [i,order] of state.orders.entries()){
   const meter=customers.children[i]?.querySelector("progress");
   if(meter){meter.max=order.dueAt-order.createdAt;meter.value=Math.max(0,order.dueAt-state.clock);}
  }

  update(prep,[selected,state.level,state.products[selected]||0].join(":"),()=>{
   if(!recipe)return [make("span","kitchen-empty","Choose a recipe")];
   const name=make("strong","",recipe.name);
   const time=Math.ceil(recipe.bakeMs*tier.bakeMultiplier/1000),count=state.products[selected]||0;
   const details=make("span","kitchen-batch",`×${recipe.yield} · ${time}s`);
   details.setAttribute("aria-label",`${recipe.yield} per batch, ${time} seconds`);
   const stock=make("span","kitchen-batch",`${count} on rack`);
   return [picture(selected,40),name,details,polish.gold(recipe.bakeFee),stock];
  });
  const counts=inputs.map(item=>stock(farm,item));
  update(ingredients,JSON.stringify([selected,phase,added,counts]),()=>inputs.map((item,i)=>{
   const {id,qty}=item,complete=added.includes(i),available=counts[i]>=qty;
   const name=rules.CROPS[id]?.name||bakery.INGREDIENTS[id].name;
   const button=touch("pour",i,`Add ${qty} ${name}`,"kitchen-ingredient");
   button.disabled=complete||!available||phase!=="ingredients";
   button.dataset.added=String(complete);
   button.dataset.missing=String(!available&&!complete);
   button.title=complete?`${name} in bowl`:`${counts[i]}/${qty} ${name}`;
   const chip=make("span","kitchen-quantity");
   chip.append(picture(id,34),make("b","",complete?"✓":String(qty)));button.append(chip);
   return button;
  }));
  update(mix,JSON.stringify([selected,phase,added]),()=>{
   if(!recipe)return [];
   const ready=added.length===inputs.length;
   const station=touch("mix",undefined,craft[selected][0]+" · hold or stir","kitchen-mixer");
   station.dataset.phase=phase;station.disabled=phase!=="ingredients"||!ready;
   const bowl=make("span",phase==="pan"?"kitchen-pan":"kitchen-bowl");bowl.dataset.fill=String(added.length>0);
   if(phase==="pan")bowl.dataset.shape=craft[selected][2];
   else{
    const contents=make("span","kitchen-batter");
    contents.append(...added.map(index=>picture(inputs[index].id,17)));
    bowl.append(contents,make("span","kitchen-stir-track"));
   }
   station.append(bowl,make("span","",phase==="pan"?"Tap an oven":ready?"Hold to mix":"Add ingredients"));
   return [station];
  });

  const jobs=Array.from({length:tier.slots},(_,i)=>state.jobs.find(job=>job.slot===i));
  const stages=jobs.map(job=>job?bakery.bakeStage(state,job):null);
  const free=bakery.freeOvens(farm);
  update(ovens,JSON.stringify([phase,free,jobs.map((job,i)=>[job?.id,stages[i]?.label,stages[i]?.readyToTend])]),()=>jobs.map((job,i)=>{
   const stage=stages[i],ready=stage?.label==="Ready";
   const broken=!job&&!free.includes(i);
   const label=job?(ready?craft[job.recipe][1]:stage.readyToTend?"Tend oven":stage.label):broken?"Repair":phase==="pan"?"Load oven":"Empty";
   const button=touch("oven",i,`Oven ${i+1}: ${label}`,"kitchen-oven");
   button.dataset.stage=ready?"ready":job?stage.label.toLowerCase():broken?"broken":"empty";
   if(stage?.readyToTend)button.dataset.tend="true";
   if(!job&&!broken&&phase==="pan")button.dataset.accept="true";
   const window=make("span","kitchen-oven-window");
   if(job)window.append(picture(job.recipe,41));
   const meter=make("progress","kitchen-oven-progress");meter.max=1;meter.hidden=!job;
   meter.setAttribute("aria-label","Bake progress");
   button.append(window,make("span","kitchen-oven-label",label),meter);
   return button;
  }));
  stages.forEach((stage,index)=>{if(stage)ovens.children[index].querySelector("progress").value=stage.progress;});

  update(shelf,JSON.stringify(state.products),()=>Object.entries(state.products).filter(([,count])=>count>0).map(([id,count])=>{
   const item=touch("stock",id,`${count} ${bakery.RECIPES[id].name} on the rack`,"kitchen-stock kitchen-quantity");
   item.append(picture(id,46),make("b","",String(count)));
   return item;
  }));
  staff.hidden=bakery.staffStatus(farm,"baker")!=="working"&&bakery.staffStatus(farm,"counter")!=="working";
 }
 function events(items){
  if(!dialog.open)return;
  for(const event of items){
   if(!["baker","counter"].includes(event.staff)||event.type==="staff-paid")continue;
   const product=event.recipe||Object.keys(event.order?.items||{})[0];
   staff.dataset.task={ "staff-baking":"prep","staff-tended":"oven","staff-unloaded":"shelf","staff-served":"counter" }[event.type]||"";
   const logo=product&&picture(product,31);
   staff.lastElementChild.replaceChildren(...(logo?[logo]:[]));
   if(event.earned)polish.reward(staff,wallet,dialog);
   clearTimeout(staffTimer);
   staffTimer=setTimeout(()=>{staff.dataset.task="";staff.lastElementChild.replaceChildren();},1150);
  }
  render();
 }
 function stopMix(){
  if(!mixing)return;
  cancelAnimationFrame(mixing.frame);
  mixing.button.style.removeProperty("--mix");
  delete mixing.button.dataset.stirring;
  mixing=null;
 }
 function startMix(button,owner){
  if(mixing||button.disabled)return;
  const started=performance.now();
  mixing={button,owner,angle:null,turn:0};
  button.dataset.stirring="true";
  function progress(now){
   if(!mixing||!dialog.open||!button.isConnected){stopMix();return;}
   const amount=Math.min(1,Math.max((now-started)/1550,Math.min((now-started)/1000,mixing.turn/(Math.PI*2))));
   button.style.setProperty("--mix",amount);
   if(amount<1){mixing.frame=requestAnimationFrame(progress);return;}
   stopMix();
   const result=bakery.mixPrep(getFarm());
   if(result.ok){
    onChange(result);render();
    if(!motion.matches)mix.querySelector(".kitchen-pan")?.animate([{transform:"scale(.82)",opacity:.62},{transform:"scale(1)",opacity:1}],280);
   }
  }
  mixing.frame=requestAnimationFrame(progress);
 }
 dialog.addEventListener("pointerdown",event=>{
  const button=event.target.closest("[data-kitchen=mix]");
  if(!button||button.disabled||!event.isPrimary||event.button!==0)return;
  button.setPointerCapture(event.pointerId);
  startMix(button,event.pointerId);
 });
 dialog.addEventListener("pointermove",event=>{
  if(mixing?.owner!==event.pointerId||motion.matches)return;
  const {left,top,width,height}=mixing.button.getBoundingClientRect();
  const dx=event.clientX-left-width/2,dy=event.clientY-top-height/2;
  if(Math.hypot(dx,dy)<9)return;
  const angle=Math.atan2(dy,dx);
  if(mixing.angle!==null)mixing.turn+=Math.abs(Math.atan2(Math.sin(angle-mixing.angle),Math.cos(angle-mixing.angle)));
  mixing.angle=angle;
 });
 for(const name of ["pointerup","pointercancel","lostpointercapture"]){
  dialog.addEventListener(name,event=>{if(mixing?.owner===event.pointerId)stopMix();});
 }
 dialog.addEventListener("keydown",event=>{
  if(event.code!=="Space"||event.target.dataset.kitchen!=="mix"||event.target.disabled)return;
  event.preventDefault();startMix(event.target,"Space");
 });
 dialog.addEventListener("keyup",event=>{if(event.code==="Space"&&mixing?.owner==="Space")stopMix();});
 dialog.addEventListener("close",stopMix);
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-kitchen]");
  if(!button||button.disabled)return;
  const {kitchen:action,value}=button.dataset;
  const farm=getFarm(),state=farm.bakery;
  const phase=state.prep?.mixed?"pan":"ingredients";
  if(action==="exit"){dialog.close();return;}
  if(action==="manage"){dialog.close();onManage(value);return;}
  let result;
  if(action==="recipe")choose(value);
  if(action==="pour"){
   result=bakery.prepareIngredient(farm,selected,Number(value));
   if(result.ok){fly(bakery.recipeInputs(selected)[Number(value)].id,button,mix,true);note("");}
  }
  if(action==="mix"){
   if(event.detail===0)startMix(button,"assistive");
   return;
  }
  if(action==="oven"){
   const job=state.jobs.find(job=>job.slot===Number(value));
   if(job){
    const stage=bakery.bakeStage(state,job);
    if(stage.label==="Ready"){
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
   else note(bakery.RECIPES[value].name+" is on the rack.");
  }
  if(action==="order"){
   const order=state.orders.find(row=>row.id===Number(value));
   if(!order)return;
   if(bakery.canServe(farm,order.id)){
    for(const id of Object.keys(order.items))fly(id,shelf.querySelector(`[data-value="${id}"]`)||shelf,button);
    result=bakery.serve(farm,order.id);
    if(result.ok){
     polish.reward(button,wallet,dialog);
     if(!motion.matches){
      const reaction=button.querySelector(".kitchen-person").cloneNode();
      const bounds=button.querySelector(".kitchen-person").getBoundingClientRect();
      reaction.classList.add("kitchen-flight");
      reaction.style.left=bounds.left+"px";reaction.style.top=bounds.top+"px";
      dialog.append(reaction);
      reaction.animate([{transform:"translateY(0)"},{transform:"translateY(-12px)"},
       {transform:"translate(28px,0)",opacity:0}],{duration:510,easing:"ease-out"}).finished.then(()=>reaction.remove(),()=>reaction.remove());
     }
    }
   }else{
    const recipe=Object.keys(order.items).find(id=>(state.products[id]||0)<order.items[id]);
    if(known(recipe)&&phase!=="pan")choose(recipe);
    else note("Put the prepared tray in an oven.");
   }
  }
  if(result){
   if(result.ok)onChange(result);
   note(result.ok&&["bake","unloadBake","tendBake","addIngredient"].includes(result.action)?"":result.message);
  }
  render();
 });
 function open(){
  if(dialog.open||document.querySelector("dialog[open]")||!getFarm().bakery.level)return;
  dialog.showModal();
  render();
 }
 document.body.append(dialog);
 return {open,render,events,isOpen:()=>dialog.open,close:()=>{if(dialog.open)dialog.close();},
  reset(){stopMix();selected="";note("");}};
}
window.SunpatchKitchen={mount};
})();
