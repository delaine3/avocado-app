/* DOM projection of the restaurant. The farm owns the only simulation clock. */
(function(root){
"use strict";
const rules=root.SunpatchSimple,restaurant=root.SunpatchRestaurant,simulation=rules.restaurant;
const {catalog}=restaurant;
const assets={
 room:{url:null,kind:"floor"},
 exterior:{url:null,kind:"building"},
 table2:{url:null,kind:"table",label:"Table"},
 fridge:{url:null,kind:"fridge",label:"Fridge"},
 prep:{url:null,kind:"counter",label:"Prep"},
 stove:{url:null,kind:"stove",label:"Stove"},
 sink:{url:null,kind:"sink",label:"Sink"},
 plateRack:{url:null,kind:"rack",label:"Plates"},
 pass:{url:null,kind:"counter",label:"Pass"},
 chair:{url:null,kind:"chair"},
 player:{url:null,kind:"person",label:"You"},
 server:{url:null,kind:"person",label:"Server"},
 chef:{url:null,kind:"person",label:"Chef"},
 dishwasher:{url:null,kind:"person",label:"Dishwasher"},
 guest:{url:null,kind:"person",label:"Guest"},
 food:{url:null,kind:"dish",label:"Meals"},
 plates:{url:null,kind:"dish",label:"Dishes"}
};
const labels={arriving:"Arriving",waiting:"Waiting to be seated",walking:"Walking to table",seated:"Ready to order",
 ordered:"Awaiting meals",cooked:"Ready to plate",ready:"Meals at the pass",eating:"Eating",payment:"Ready to pay",
 departing:"Leaving",dirty:"Needs clearing",cleared:"Dishes at sink",washed:"Ready to reset"};
const safe=value=>String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const cash=value=>value.toLocaleString()+" gold";
const element=(tag,className,parent)=>{
 const node=document.createElement(tag);node.className=className;parent.append(node);return node;
};

function mount({getFarm,resetInput,onSave,onChange,onStaff}){
 const dialog=element("dialog","restaurant-dialog",document.body);
 dialog.setAttribute("aria-labelledby","restaurant-title");
 dialog.innerHTML=`<header class="restaurant-header">
  <button type="button" data-exit aria-label="Back to farm" autofocus>Back</button>
  <h2 id="restaurant-title">Sunpatch Restaurant</h2>
  <output data-wallet aria-label="Wallet"></output><time data-clock></time>
  <button type="button" data-staff>Staff</button>
 </header>
 <div class="restaurant-layout" hidden>
  <div class="restaurant-room" role="group" aria-label="Dining room. Tap the floor to walk."></div>
  <aside class="restaurant-orders" aria-label="Restaurant tasks">
   <div class="restaurant-stats"></div><div class="restaurant-tasks"></div>
  </aside>
 </div>
 <div class="restaurant-panel"></div>
 <p class="restaurant-message" role="status"></p>`;
 const $=selector=>dialog.querySelector(selector);
 const board=$(".restaurant-room"),panel=$(".restaurant-panel"),layout=$(".restaurant-layout");
 const tasks=$(".restaurant-tasks"),stats=$(".restaurant-stats"),status=$(".restaurant-message");
 const scenery=new Map(),guests=new Map(),staffNodes=new Map();
 let map,loading,view="",previousState,taskKey="",staffKey="",lastGameClock=-1,lastPanelClock=-1;
 function load(){
  return loading??=fetch("/games/sunpatch-simple/restaurant-starter-layout.json").then(response=>{
   if(!response.ok)throw new Error("Restaurant floor plan could not load.");
   return response.json();
  }).then(definition=>{
   map=restaurant.geometry(definition);
   drawFixtures();
  }).catch(error=>{
   loading=null;
   if(dialog.open){status.textContent=error.message;panel.innerHTML='<button type="button" data-retry>Retry</button>';}
  });
 }
 function project([x,y]){
  const depth=y/(map.layout.height-1);
  return [50+(x-(map.layout.width-1)/2)*(5.05+depth*.75),8+depth*83];
 }
 function position(node,point){
  if(!point||node.dataset.cell===point.join(","))return;
  const [x,y]=project(point);
  node.style.left=x+"%";node.style.top=y+"%";
  node.dataset.cell=point.join(",");
  node.style.zIndex=String(1+Math.round(point[1]*10));
 }
 function decorate(node,asset){
  node.dataset.asset=asset.kind;
  if(asset.url){const image=element("img","restaurant-sprite",node);image.src=asset.url;image.alt="";}
 }
 function drawFixtures(){
  for(const fixture of Object.values(map.fixtures)){
   const asset=assets[fixture.catalogId],button=element("button","restaurant-fixture",board);
   button.type="button";button.dataset.fixture=fixture.id;
   const table=fixture.id.startsWith("table"),text=asset.label+(table?" "+fixture.id.slice(-1):"");
   button.textContent=text;button.setAttribute("aria-label",text);
   button.style.setProperty("--footprint",fixture.w);
   decorate(button,asset);position(button,[fixture.x+(fixture.w-1)/2,fixture.y+fixture.h-.35]);
   scenery.set(fixture.id,button);
   if(["table2","pass","sink","plateRack"].includes(fixture.catalogId)){
    const dishes=element("span","restaurant-dishes",button);
    dishes.setAttribute("aria-hidden","true");
    decorate(dishes,assets.plates);
   }
   for(const seat of fixture.seats||[]){
    const mark=element("span","restaurant-chair",board);
    mark.setAttribute("aria-hidden","true");decorate(mark,assets.chair);position(mark,seat);
   }
  }
  const entrance=element("span","restaurant-entrance",board);
  entrance.textContent="Entrance";position(entrance,map.layout.entrance);
 }
 function drawPerson(nodes,id,actor,role,title,state){
  let node=nodes.get(id);
  if(!node){
   node=element("span","restaurant-person",board);
   node.setAttribute("aria-hidden","true");node.dataset.role=role;
   decorate(node,assets[role]);nodes.set(id,node);
   element("span","restaurant-person-name",node);
  }
  const label=node.querySelector(".restaurant-person-name");
  if(label.textContent!==title)label.textContent=title;
  position(node,actor.pos);
  node.dataset.facing=actor.facing;node.dataset.activity=state;
 }
 function drawPeople(farm){
  const state=farm.restaurant,seen=new Set();
  for(const party of state.parties)if(!["dirty","cleared","washed"].includes(party.phase)){
   party.guests.forEach((guest,i)=>{
    const id=party.id+":"+i;
    seen.add(id);drawPerson(guests,id,guest,"guest","",party.phase);
   });
  }
  for(const [id,node] of guests)if(!seen.has(id)){node.remove();guests.delete(id);}
  for(const [id,actor] of Object.entries(state.actors)){
   const active=id==="player"||simulation.staffStatus(farm,id)==="working";
   if(!active){staffNodes.get(id)?.remove();staffNodes.delete(id);continue;}
   const claim=state.claims[id];
   drawPerson(staffNodes,id,actor,id,assets[id].label,claim?.carrying?"carrying":claim?.state||"idle");
  }
  for(const [id,node] of staffNodes)if(!state.actors[id]){node.remove();staffNodes.delete(id);}
  scenery.get("pass-1").dataset.dishes=state.parties.some(party=>party.phase==="ready"&&
   !Object.values(state.claims).some(claim=>claim.party===party.id&&claim.carrying))?"meal":"";
  scenery.get("sink-1").dataset.dishes=state.parties.some(party=>party.phase==="cleared")?"dirty":"";
  scenery.get("rack-1").dataset.dishes=state.plates.some(plate=>plate.state==="clean")?"clean":"";
  for(const fixture of map.tables){
   const party=state.parties.find(entry=>entry.table===fixture.id);
   const node=scenery.get(fixture.id);
   node.dataset.state=party?.phase||"clean";
   node.dataset.dishes=party?.phase==="eating"?"meal":["payment","dirty","departing"].includes(party?.phase)?"dirty":"";
   const sign=party?labels[party.phase]:"Clean";
   node.title=sign;
   node.setAttribute("aria-label","Table "+fixture.id.slice(-1)+" · "+sign);
  }
 }
 function drawTasks(farm){
  const state=farm.restaurant,options=simulation.taskOptions(farm,map);
  const inProgress=state.claims.player,minutes=Math.ceil((inProgress?.remaining||0)/1000);
  const open=rules.operations.opening(farm,"restaurant").open;
  const stat=`${state.plates.filter(plate=>plate.state==="clean").length} clean plates · ${state.served} guests served`;
  if(stats.textContent!==stat)stats.textContent=stat;
  const signature=JSON.stringify([options,state.parties.map(({id,phase,recipe})=>[id,phase,recipe]),inProgress?.action,minutes,open]);
  if(signature===taskKey)return;
  taskKey=signature;
  // Keep the same action node and focus when its task is still current.
  const descriptions=state.parties.map(party=>{
   const task=options.find(entry=>entry.party===party.id);
   const name=party.table?"Table "+party.table.slice(-1):"Party of "+party.size;
   return {id:String(party.id),name,detail:catalog.MENU[party.recipe].name+" · "+labels[party.phase],task};
  });
  for(const item of descriptions){
   let row=Array.from(tasks.children).find(node=>node.dataset.party===item.id);
   if(!row){
    row=element("section","restaurant-ticket",tasks);row.dataset.party=item.id;
    row.innerHTML='<strong></strong><small></small><button type="button" data-task></button><small data-blocker></small><button type="button" data-dismiss hidden>Dismiss party</button>';
   }
   row.querySelector("strong").textContent=item.name;row.querySelector("small").textContent=item.detail;
   const button=row.querySelector("button");button.hidden=!item.task;
   if(item.task){
    button.dataset.task=item.task.id;button.textContent=item.task.label;
    button.disabled=Boolean(item.task.blocker||inProgress);
   }
   row.querySelector("[data-blocker]").textContent=item.task?.blocker||"";
   const dismiss=row.querySelector("[data-dismiss]");
   dismiss.dataset.dismiss=item.id;
   dismiss.hidden=item.task?.action!=="takeOrder"||!item.task.blocker||item.task.blocker==="In progress";
  }
  for(const node of Array.from(tasks.children))if(!descriptions.some(item=>item.id===node.dataset.party))node.remove();
  const hint=inProgress?restaurant.actions[inProgress.action].label+(minutes?` · ${minutes}s`:" · On the way"):
   !open?"Closed to arrivals · Existing guests can finish.":!descriptions.length?"Waiting for guests at the entrance.":"";
  status.textContent=hint;
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm(),state=farm.restaurant;
  const clock=rules.operations.clock(farm).text+" · Day "+rules.dayNumber(farm.dayClock);
  if($("[data-clock]").textContent!==clock)$("[data-clock]").textContent=clock;
  const wallet=cash(farm.coins);
  if($("[data-wallet]").textContent!==wallet)$("[data-wallet]").textContent=wallet;
  $("[data-staff]").hidden=!state.built;
  $("[data-staff]").textContent=view==="staff"?"Dining room":"Staff";
  layout.hidden=!state.built||view==="staff"||!map;panel.hidden=!layout.hidden;
  if(!state.built){
   const price=catalog.STARTER.price,quote=rules.affordability(farm,price),signature=JSON.stringify(["build",quote.shortfall]);
   if(staffKey===signature)return;
   staffKey=signature;
   panel.innerHTML=`<h3>Open a restaurant</h3><p>Two dining tables, a stove, prep counter, serving pass, refrigerator, dish rack and sink.</p>
    <button type="button" data-build ${quote.ok?"":"disabled"}>Build restaurant · ${cash(price)}</button>
    ${quote.shortfall?`<p>${cash(quote.shortfall)} short, including the farm’s seed reserve.</p>`:""}`;
   return;
  }
  if(view==="staff"){
   const signature=JSON.stringify(restaurant.roles.map(role=>[state.staff[role].hired,simulation.staffStatus(farm,role),rules.operations.employeeName(farm,restaurant.key(role))]));
   if(staffKey===signature)return;
   staffKey=signature;
   panel.innerHTML='<h3>Restaurant staff</h3><p>Day shift · 09:00–17:00. You seat guests, clear tables and reset them between parties.</p>'+
    restaurant.roles.map(role=>{
     const spec=catalog.ROLES[role],id=restaurant.key(role),hired=state.staff[role].hired;
     const name=hired?rules.operations.employeeName(farm,id,spec.name):"Vacancy";
     const wage=rules.operations.payInfo(farm,id,spec.dailyWage).wage;
     const assignment={server:"Orders, meal service and payments",chef:"Cooking and plating",dishwasher:"Washing dirty dishes"}[role];
     return `<section class="restaurant-staff-row"><div><strong>${spec.name} · ${safe(name)}</strong>
      <small>${assignment} · ${cash(wage)} per day${hired?" · "+simulation.staffStatus(farm,role):""}</small></div>
      <button type="button" data-people="${role}" data-view="${hired?"workforce":"recruitment"}">${hired?"Employee details":"Interview & hire"}</button></section>`;
    }).join("");
   return;
  }
  if(!map){panel.textContent="Loading floor plan…";return;}
  simulation.prepare(farm,map);
  if(previousState!==state){taskKey="";previousState=state;}
  drawPeople(farm);drawTasks(farm);
 }
 function open(next=""){
  resetInput();view=next;taskKey=staffKey="";status.textContent="";
  if(!dialog.open)dialog.showModal();
  render();
  if(getFarm().restaurant.built&&!map)load().then(render);
 }
 function handleTask(id){
  const result=simulation.interact(getFarm(),map,id);
  if(result.ok){onSave();render();}
  else status.textContent=result.message;
 }
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(button?.hasAttribute("data-exit")){dialog.close();return;}
  if(button?.hasAttribute("data-retry")){load().then(render);return;}
  if(button?.hasAttribute("data-staff")){open(view==="staff"?"":"staff");return;}
  if(button?.dataset.people){
   const {people,view}=button.dataset;dialog.close();onStaff(restaurant.key(people),view);return;
  }
  const farm=getFarm();
  if(button?.hasAttribute("data-build")){
   const result=simulation.build(farm);
   status.textContent=result.message;
   if(result.ok){onChange();open();}
   return;
  }
  if(button?.dataset.dismiss){
   const result=simulation.dismissParty(farm,Number(button.dataset.dismiss));
   if(result.ok){onSave();render();}
   status.textContent=result.message;
   return;
  }
  if(button?.dataset.task){handleTask(button.dataset.task);return;}
  const fixture=button?.dataset.fixture&&map?.fixtures[button.dataset.fixture];
  if(fixture){
   const options=simulation.taskOptions(farm,map);
   const local=options.filter(task=>task.station?task.station===fixture.id:task.table===fixture.id&&task.action!=="seat");
   const match=local.find(task=>!task.blocker)||local[0];
   if(match){handleTask(match.id);return;}
   if(simulation.move(farm,map,fixture.interact))onSave();
   return;
  }
  if(map&&board.contains(event.target)){
   const rect=board.getBoundingClientRect();
   const y=Math.round(((event.clientY-rect.top)/rect.height*100-8)*(map.layout.height-1)/83);
   const depth=y/(map.layout.height-1);
   const x=Math.round(((event.clientX-rect.left)/rect.width*100-50)/(5.05+depth*.75)+(map.layout.width-1)/2);
   if(simulation.move(farm,map,[x,y])){onSave();render();}
  }
 });
 dialog.addEventListener("close",()=>{onSave();resetInput();});
 function tick(ms){
  if(!dialog.open)return;
  const farm=getFarm(),state=farm.restaurant;
  if(!state.built||!map||view==="staff"){
   if(farm.dayClock-lastPanelClock>=250||farm.dayClock<lastPanelClock){lastPanelClock=farm.dayClock;render();}
   return;
  }
  const changed=simulation.tick(farm,map,ms);
  if(changed)onSave();
  if(changed||lastGameClock!==state.clock){lastGameClock=state.clock;render();}
 }
 return {open,tick,isOpen:()=>dialog.open};
}
root.SunpatchRestaurantUI={mount,assets};
})(window);
