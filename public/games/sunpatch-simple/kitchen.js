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
function groupsFor(recipe){
 const base=[],fruit=[],wet=[];
 for(const [id,qty] of Object.entries(recipe.ingredients)){
  (["flour","sugar","cornmeal"].includes(id)?base:wet).push({id,qty,from:"pantry"});
 }
 for(const [id,qty] of Object.entries(recipe.crops))fruit.push({id,qty,from:"market"});
 return [base,fruit,wet].filter(group=>group.length);
}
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
 let selected="",phase="ingredients",added=new Set(),staffTimer=0;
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
  selected=id;phase="ingredients";added=new Set();note("");
 }
 function fly(id,from,to){
  if(!from||!to||motion.matches)return;
  const fromBox=from.getBoundingClientRect(),toBox=to.getBoundingClientRect();
  const piece=id?picture(id,36):from.cloneNode();
  if(!piece)return;
  piece.classList.add("kitchen-flight");piece.setAttribute("aria-hidden","true");
  piece.style.left=fromBox.left+(id?fromBox.width/2-18:0)+"px";
  piece.style.top=fromBox.top+(id?fromBox.height/2-18:0)+"px";
  dialog.append(piece);
  const x=toBox.left+(toBox.width-fromBox.width)/2-fromBox.left;
  const y=toBox.top+(toBox.height-fromBox.height)/2-fromBox.top;
  piece.animate([{transform:"translate(0,0) scale(.8)"},{transform:`translate(${x*.5}px,${y*.5-26}px) scale(1.1)`},
   {transform:`translate(${x}px,${y}px) scale(.92)`}],{duration:360,easing:"ease-out"}).finished.then(()=>piece.remove(),()=>piece.remove());
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm(),state=farm.bakery,tier=bakery.BAKERY_TIERS[state.level];
  if(!tier)return;
  const owned=Object.keys(bakery.RECIPES).filter(id=>state.licenses[id]);
  if(!state.licenses[selected])choose(owned.find(id=>state.orders.some(o=>o.items[id]))||owned[0]||"");
  const recipe=bakery.RECIPES[selected],groups=recipe?groupsFor(recipe):[];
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
  const counts=groups.flat().map(item=>stock(farm,item));
  update(ingredients,JSON.stringify([selected,phase,[...added],counts]),()=>groups.map((group,i)=>{
   const label=group.map(item=>`${item.qty} ${rules.CROPS[item.id]?.name||bakery.INGREDIENTS[item.id].name}`).join(", ");
   const button=touch("pour",i,`Add ${label}`,"kitchen-ingredient");
   const complete=added.has(i),available=group.every(item=>stock(farm,item)>=item.qty);
   button.disabled=complete||!available||phase!=="ingredients";
   button.dataset.added=String(complete);
   button.dataset.missing=String(!available);
   button.title=group.map(item=>`${stock(farm,item)}/${item.qty} ${rules.CROPS[item.id]?.name||bakery.INGREDIENTS[item.id].name}`).join(", ");
   for(const {id,qty} of group){
    const chip=make("span","kitchen-quantity");
    chip.append(picture(id,31),make("b","",String(qty)));button.append(chip);
   }
   return button;
  }));
  update(mix,JSON.stringify([selected,phase,[...added]]),()=>{
   if(!recipe)return [];
   const station=touch("mix",undefined,craft[selected][0],"kitchen-mixer");
   station.dataset.phase=phase;station.disabled=phase!=="ingredients"||added.size!==groups.length;
   const bowl=make("span",phase==="pan"?"kitchen-pan":"kitchen-bowl");bowl.dataset.fill=String(added.size>0);
   if(phase==="pan")bowl.dataset.shape=craft[selected][2];
   station.append(bowl,make("span","",phase==="pan"?"Tap an oven":added.size===groups.length?craft[selected][0]:"Add ingredients"));
   return [station];
  });

  const jobs=Array.from({length:tier.slots},(_,i)=>state.jobs.find(job=>job.slot===i));
  const stages=jobs.map(job=>job?bakery.bakeStage(state,job):null);
  update(ovens,JSON.stringify([phase,jobs.map((job,i)=>[job?.id,stages[i]?.label,stages[i]?.readyToTend])]),()=>jobs.map((job,i)=>{
   const stage=stages[i],ready=stage?.label==="Ready";
   const label=job?(ready?craft[job.recipe][1]:stage.readyToTend?"Tend oven":stage.label):phase==="pan"?"Load oven":"Empty";
   const button=touch("oven",i,`Oven ${i+1}: ${label}`,"kitchen-oven");
   button.dataset.stage=ready?"ready":job?stage.label.toLowerCase():"empty";
   if(stage?.readyToTend)button.dataset.tend="true";
   if(!job&&phase==="pan")button.dataset.accept="true";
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
  staff.hidden=bakery.staffStatus(farm,"baker")!=="working";
 }
 function events(items){
  if(!dialog.open)return;
  for(const event of items){
   if(!event.type.startsWith("staff-")||event.staff!=="baker"||event.type==="staff-paid")continue;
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
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-kitchen]");
  if(!button||button.disabled)return;
  const {kitchen:action,value}=button.dataset;
  const farm=getFarm(),state=farm.bakery;
  if(action==="exit"){dialog.close();return;}
  if(action==="manage"){dialog.close();onManage(value);return;}
  let result;
  if(action==="recipe")choose(value);
  if(action==="pour"){
   const group=groupsFor(bakery.RECIPES[selected])[Number(value)];
   if(!group||phase!=="ingredients"||!group.every(item=>stock(farm,item)>=item.qty))return;
   added.add(Number(value));group.forEach(({id})=>fly(id,button,mix));note("");
  }
  if(action==="mix"&&phase==="ingredients"&&added.size===groupsFor(bakery.RECIPES[selected]).length){
   phase="pan";
   if(!motion.matches)mix.animate([{transform:"rotate(-5deg)"},{transform:"rotate(5deg)"},{transform:"rotate(0)"}],330);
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
   }else if(phase==="pan"){
    result=bakery.placeBake(farm,selected,Number(value));
    if(result.ok){fly(null,mix.querySelector(".kitchen-pan"),button);phase="ingredients";added=new Set();}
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
   note(result.ok&&["bake","unloadBake","tendBake"].includes(result.action)?"":result.message);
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
  reset(){choose("");phase="ingredients";added=new Set();}};
}
window.SunpatchKitchen={mount};
})();
