/* DOM projection of the restaurant. The farm owns the only simulation clock. */
(function(root){
"use strict";
const rules=root.SunpatchSimple,restaurant=root.SunpatchRestaurant,simulation=rules.restaurant;
const {catalog}=restaurant;
const artwork="/games/sunpatch-simple/sprites/restaurant/";
// Sprite measurements are in pixels of the 1555 × 1011 room, independent of screen dimensions.
const assets={
 table2:["table","Table",164],booth4:["table","Booth table",170],fridge:["fridge","Refrigerator",82],
 prep:["prep","Preparation counter",170],stove:["stove","Range",157],sink:["sink","Sink",150],
 dishwasher:["commercial-wash","Commercial dishwasher",169],plateRack:["rack","Dish rack",99],
 pass:["pass","Serving pass",184],oven:["oven","Restaurant oven",99],beverage:["beverage","Beverage station",148]
};
const crew={player:"guest-7",server:"server",secondServer:"server",chef:"chef",lineChef:"chef",dishwasher:"dishwasher",host:"guest-8",manager:"manager"};
const visitorArt=["guest-3","guest-5","guest-6"];
const menuArt={butteredCorn:"butteredCorn",kiwiCheesecake:"kiwiCheesecake",chocolateBrownie:"chocolateBrownie",caramelCustard:"caramelCustard",
 orangeJuice:"orangeJuice",creamPasta:"creamPasta",berryJuice:"berryJuice",mushroomRisotto:"mushroomRisotto"};
const ingredientArt={carrotSoup:"chop-carrot",roastCarrots:"chop-carrot",scrambledEggs:"egg-skillet",butteredCorn:"corn-ingredient"};
const kitchenArt={chop:"chop-carrot",add:"egg-skillet",mix:"mix-batter",stir:"cook-pot",finish:"cook-pot",plate:"clean-dish",garnish:"garnish-board",pour:"juice-garnish",chill:"kiwiCheesecake"};
const kitchenLabels={chop:"Chop",add:"Add to bowl",mix:"Fold together",stir:"Stir",finish:"Take off heat",plate:"Place on plate",garnish:"Add garnish",pour:"Pour into glass",chill:"Chill the cheesecake"};
const cookingActions=new Set(["prepare","cook","plate"]);
// Both projections use the same footprint measurements. Their origins put the
// corresponding side of the partition within the visible portion of the room.
const roomWorld={
 dining:{width:1555,height:1011,x:234,y:100,dx:72,dy:75},
 kitchen:{width:1555,height:1011,x:234,y:540,dx:72,dy:100}
};
const diningWorld=roomWorld.dining;
const stockWorld={x:12,y:56,dx:22,dy:12};
const diningFixture=fixture=>fixture.id==="pass-1"||catalog.EQUIPMENT[fixture.catalogId]?.kind==="table";
const cornSteps={
 husk:["Peel the husks","Swipe down across the cob, or tap it to peel."],
 slice:["Slice off the kernels","Swipe down the cob to cut off the kernels."],
 butter:["Add butter","Tap the butter to melt it into the pan."],
 stir:["Stir the sweetcorn","Swipe across the pan to coat the kernels in butter."],
 finish:["Take off the heat","Tap when the heat indicator is in the green zone."],
 plate:["Transfer to the bowl","Tap the serving bowl to transfer the cooked corn."],
 serveReady:["Send to serving pass","Tap the finished bowl to complete the order."]
};
function cornScene(step,thumbnail=false){
 const pan=["butter","stir","finish","plate"].includes(step),bowl=step==="serveReady"||thumbnail;
 const cob=step==="husk"||step==="slice",pieces=step==="slice"||pan||bowl;
 const kernel=(x,y,i,scale=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+(9*scale)+'" ry="'+(6*scale)+'" fill="'+["#f3bf32","#ffd85c","#eaa322","#ffe184"][i%4]+'" stroke="#c78d26" stroke-width=".7" transform="rotate('+((i*29)%65-32)+' '+x+' '+y+')"/>';
 const pile=(x,y,rx,ry,n)=>Array.from({length:n},(_,i)=>{
  const a=i*2.399963,r=Math.sqrt((i+.5)/n);
  return kernel(Math.round(x+Math.cos(a)*rx*r),Math.round(y+Math.sin(a)*ry*r),i,1);
 }).join("");
 const cobArt=(x,y,angle)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')"><rect x="-35" y="-112" width="70" height="224" rx="32" fill="#df9c29" stroke="#b77921" stroke-width="2"/>'+Array.from({length:80},(_,i)=>kernel(-25+(i%5)*12.5,-96+Math.floor(i/5)*12.6,i,.73)).join("")+
 (step==="husk"?'<path d="M-32 101Q-70 43 -50 -65Q-36 -38 -7 77L-5 115Z" fill="url(#leaf)"/><path d="M9 111Q35 10 52 -67Q80 39 28 109Z" fill="url(#leaf)"/>':"")+'</g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 420" aria-hidden="true"><defs><linearGradient id="board" x2="0" y2="1"><stop stop-color="#c98a4a"/><stop offset="1" stop-color="#925322"/></linearGradient><linearGradient id="leaf" x2="1" y2="1"><stop stop-color="#8eaa43"/><stop offset="1" stop-color="#365b30"/></linearGradient><radialGradient id="metal"><stop stop-color="#5c4737"/><stop offset=".8" stop-color="#392b23"/><stop offset="1" stop-color="#b87949"/></radialGradient><radialGradient id="ceramic"><stop stop-color="#fff7db"/><stop offset=".8" stop-color="#f4e1b5"/><stop offset="1" stop-color="#b89c6c"/></radialGradient></defs>'+
 (!thumbnail?'<rect x="30" y="35" width="700" height="350" rx="32" fill="url(#board)" stroke="#79441e" stroke-width="4"/><g opacity=".22" stroke="#6b3d1e" fill="none" stroke-width="2">'+Array.from({length:10},(_,i)=>'<path d="M55 '+(64+i*30)+' Q300 '+(50+i*30)+' 700 '+(72+i*30)+'"/>').join("")+'</g>':"")+
 (cob&&!thumbnail?cobArt(270,205,-24)+(step==="husk"?cobArt(420,205,19):pile(470,245,98,61,65)):"")+
 (step==="slice"&&!thumbnail?'<g transform="translate(558 98) rotate(28)"><path d="M-100 -12H40V12H-100Q-123 0 -100 -12" fill="#d8e2df" stroke="#68716c"/><rect x="40" y="-13" width="75" height="26" rx="10" fill="#51331f"/></g>':"")+
 (pan&&!thumbnail?'<path d="M525 210L686 160" stroke="#8d5935" stroke-width="30" stroke-linecap="round"/><path d="M525 205L686 155" stroke="#cc9660" stroke-width="10" stroke-linecap="round"/><ellipse cx="360" cy="224" rx="205" ry="136" fill="#743e27"/><ellipse cx="360" cy="204" rx="205" ry="132" fill="url(#metal)" stroke="#d79b64" stroke-width="8"/>'+pile(360,208,164,97,185)+(step==="butter"?'<rect x="573" y="295" width="72" height="49" rx="8" fill="#fce5a1" stroke="#d6b24c" stroke-width="3"/><path d="M578 309L638 309" stroke="#fff4c8" stroke-width="3"/>':step==="stir"?'<ellipse cx="360" cy="208" rx="95" ry="42" fill="#efc55b" opacity=".32"/><path d="M350 210L517 72" stroke="#a76a36" stroke-width="20" stroke-linecap="round"/><ellipse cx="343" cy="221" rx="34" ry="20" fill="#b98145" transform="rotate(-35 343 221)"/>':"")+(step==="finish"?'<g fill="none" stroke="#fff8e7" stroke-width="5" opacity=".45"><path d="M280 125Q250 95 280 65T280 15"/><path d="M360 105Q330 75 360 45T360 0"/><path d="M440 125Q410 95 440 65T440 15"/></g>':"")+(step==="plate"?'<ellipse cx="592" cy="295" rx="83" ry="58" fill="url(#ceramic)" stroke="#d4b980" stroke-width="5"/>':""):"")+
 (bowl?'<ellipse cx="380" cy="248" rx="222" ry="144" fill="#a88958"/><ellipse cx="380" cy="218" rx="222" ry="144" fill="url(#ceramic)" stroke="#ead9ae" stroke-width="10"/><ellipse cx="380" cy="218" rx="182" ry="111" fill="#f8e2aa" stroke="#cbb17b" stroke-width="3"/>'+pile(380,218,169,99,210):"")+
 '</svg>';
}
const cornThumbnail="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(cornScene("serveReady",true));
function mealImage(id){return id==="butteredCorn"?cornThumbnail:artwork+(menuArt[id]||ingredientArt[id]||"clean-dish")+".webp";}
const labels={waiting:"Welcome",welcomed:"Seat",seated:"Take order",ordered:"Prepare",prepared:"Cook",cooked:"Plate",ready:"Serve",
 payment:"Collect bill",dirty:"Clear",cleared:"Wash",washed:"Reset"};
const fixtureActivity={prepare:"prep-food",cook:"simmer",plate:"clean-dish",wash:"wash"};
const safe=value=>String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const cash=value=>value.toLocaleString()+" gold";
const element=(tag,className,parent)=>{
 const node=document.createElement(tag);node.className=className;parent.append(node);return node;
};

function mount({getFarm,resetInput,onSave,onChange,onStaff,onVisibility}){
 const dialog=element("dialog","restaurant-dialog",document.body);
 dialog.setAttribute("aria-labelledby","restaurant-title");
 dialog.dataset.noCoins="";
 dialog.innerHTML=`<header class="restaurant-header" data-dialog-chrome><div class="sunpatch-dialog-bar">
  <button type="button" data-exit data-dialog-exit aria-label="Back to farm" autofocus>Back</button>
  <h2 id="restaurant-title">Sunpatch Restaurant</h2>
  <time data-clock></time>
  <button type="button" data-staff>Staff</button><button type="button" data-menu>Manage</button>
 </div></header>
 <div class="restaurant-layout" hidden>
  <nav class="restaurant-zones" aria-label="Restaurant rooms">
   <button type="button" data-zone="dining" aria-pressed="true">Dining room</button>
   <button type="button" data-zone="kitchen" aria-pressed="false">Kitchen</button>
   <button type="button" data-stock>Stockroom</button>
  </nav>
  <div class="restaurant-viewport">
   <div class="restaurant-room" role="group" aria-label="Restaurant floor. Tap to walk."></div>
   <section class="restaurant-kitchen" aria-label="Kitchen orders" hidden>
    <div class="restaurant-kitchen-orders"></div>
    <div class="restaurant-kitchen-idle">
     <div class="restaurant-room restaurant-kitchen-room" role="group" aria-label="Kitchen floor. Tap to walk."></div>
     <p></p>
    </div>
   </section>
   <section class="restaurant-workbench" aria-label="Manual cooking station" hidden>
    <div class="restaurant-recipe"></div><div class="restaurant-worktop"><button type="button" data-gesture><img alt=""><div class="restaurant-corn-scene" hidden></div><span></span></button><button type="button" class="restaurant-corn-tool" data-corn-tool hidden></button></div>
    <div class="restaurant-technique"><strong></strong><small></small>
     <div class="restaurant-heat" aria-label="Cooking temperature" hidden><i></i></div>
     <button type="button" data-close-work>Set aside</button>
    </div>
   </section>
  </div>
  <div class="restaurant-rail" aria-label="Available service actions"></div>
 </div>
 <div class="restaurant-panel"></div>
 <footer class="restaurant-footer"><p class="restaurant-message" role="status"></p><span class="restaurant-stats"></span></footer>`;
 const $=selector=>dialog.querySelector(selector);
 const board=$(".restaurant-room"),kitchenBoard=$(".restaurant-kitchen-room"),panel=$(".restaurant-panel"),layout=$(".restaurant-layout");
 const viewport=$(".restaurant-viewport"),rail=$(".restaurant-rail"),workbench=$(".restaurant-workbench");
 const stockStage=document.createElement("div");
 stockStage.className="restaurant-stockroom-shelves";
 const stockBoard=element("div","restaurant-stockroom-floor",stockStage);
 stockStage.setAttribute("aria-label","Stockroom floor");

 const stats=$(".restaurant-stats"),status=$(".restaurant-message");
 const cameras={};
 let zone="dining",stroke,suppressTap=false;
 const bounds=new ResizeObserver(fitCamera);bounds.observe(viewport);bounds.observe($(".restaurant-kitchen-idle"));
 const scenery=new Map(),guests=new Map(),staffNodes=new Map(),markers=new Map();

 let map,paintedMap,definition,seasonal,loading,loadFailed=false,managerCheck=-Infinity,managerState,managerOnDuty=false,view="",previousState,taskKey="",staffKey="",lastGameClock=-1,lastPanelClock=-1;
 function load(){
  loadFailed=false;
  return loading??=fetch("/games/sunpatch-simple/restaurant-starter-layout.json").then(response=>{
   if(!response.ok)throw new Error("Restaurant floor plan could not load.");
   return response.json();
  }).then(data=>{
   definition=data;
   syncMap(getFarm());
  }).catch(error=>{
   loading=null;loadFailed=true;
   if(dialog.open){status.textContent=error.message;panel.innerHTML='<button type="button" data-retry>Retry</button>';}
  });
 }
 function project([x,y],room="dining"){
  const world=room==="stock"?stockWorld:roomWorld[room];
  if(room==="stock")x-=map.layout.rooms.stockroom.wall;
  return [world.x+x*world.dx,world.y+y*world.dy];
 }
 function fitCamera(){
  if(!map||layout.hidden)return;
  const floor=zone==="kitchen"?kitchenBoard:board;
  const stage=zone==="kitchen"?kitchenBoard.parentElement:viewport;
  const {clientWidth:width,clientHeight:height}=stage,world=roomWorld[zone];
  if(!width||!height)return;
  const scale=Math.max(width/world.width,Math.min(width/1390,height/760));
  const x=width/2-775*scale,y=Math.min(0,height/2-(zone==="kitchen"?760:670)*scale);
  cameras[zone]={scale};
  floor.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
  floor.style.setProperty("--world-scale",scale);
  floor.style.setProperty("--floor-extension",Math.max(560,Math.ceil((height-y)/scale-world.height))+"px");
 }
 function position(node,point,anchor=0,room="dining"){
  if(!point||node.dataset.cell===point.join(",")&&node.dataset.room===room)return;
  const [x,y]=project(point,room);
  node.dataset.room=room;
  const unit=room==="stock"?"%":"px";
  node.style.left=x+unit;node.style.top=y+unit;node.dataset.cell=point.join(",");
  node.style.zIndex=String(Math.round(y+anchor));
 }
 function sprite(node,file,className="restaurant-sprite"){
  const image=element("img",className,node);
  image.alt="";image.draggable=false;
  image.src=artwork+file+".webp";
  return image;
 }
 function changeSprite(image,file){
  if(image.dataset.file===file)return;
  image.dataset.file=file;image.hidden=!file;
  if(file)image.src=file==="butteredCorn"?cornThumbnail:artwork+file+".webp";
 }
 function overlay(file,x,y,width,depth){
  const node=element("span","restaurant-decor",board);
  node.style.cssText=`left:${x}px;top:${y}px;width:${width}px;z-index:${depth}`;
  return sprite(node,file);
 }
 function syncMap(farm){
  if(!definition)return;
  map=simulation.activeMap(farm,definition);
  if(!dialog.open||paintedMap===map)return;
  paintedMap=map;taskKey="";
  for(const collection of [scenery,guests,staffNodes,markers])collection.clear();
  board.replaceChildren();
  const [hostX,hostY]=project([1,10]),[benchX,benchY]=project([14.5,8]);
  overlay("host-stand",hostX,hostY,92,hostY);
  overlay("bench",benchX,benchY,150,benchY);
  overlay("chalkboard",hostX-74,hostY-65,59,hostY-65);
  seasonal=[
   overlay("spring",775,370,83,25),
   overlay("spring-garland",552,178,181,24),
   overlay("spring-vase",1430,490,66,490)
  ];
  kitchenBoard.replaceChildren();
  // Service doors and the serving pass use the same cells as the collision partition.
  for(const column of map.layout.rooms.serviceDoors){
   for(const [room,floor,label] of [["dining",board,"Kitchen"],["kitchen",kitchenBoard,"Dining room"]]){
    const door=element("button","restaurant-door",floor);
    door.type="button";door.dataset.roomDoor=String(column);door.dataset.destination=room==="dining"?"kitchen":"dining";
    door.textContent=label;door.setAttribute("aria-label","Walk to "+label.toLowerCase());
    position(door,[column,room==="dining"?4.6:4],0,room);
   }
  }
  const annex=map.layout.rooms.stockroom;
  const supplies=element("button","restaurant-door",kitchenBoard);
  supplies.type="button";supplies.dataset.stock="";supplies.textContent="Stockroom";
  supplies.setAttribute("aria-label","Walk to stockroom");
  position(supplies,[15,annex.door],0,"kitchen");
  const pass=map.fixtures["pass-1"];
  const crossings=new Set([...map.layout.rooms.serviceDoors,...Array.from({length:pass.w},(_,i)=>pass.x+i)]);
  for(let from=0;from<annex.wall;){
   if(crossings.has(from)){from++;continue;}
   let end=from+1;
   while(end<annex.wall&&!crossings.has(end))end++;
   for(const [room,floor] of [["dining",board],["kitchen",kitchenBoard]]){
    const wall=element("span","restaurant-partition",floor),world=roomWorld[room];
    wall.setAttribute("aria-hidden","true");
    position(wall,[(from+end-1)/2,map.layout.rooms.partition],0,room);
    wall.style.width=(end-from)*world.dx+"px";
   }
   from=end;
  }
  for(const fixture of Object.values(map.fixtures)){
   const rooms=fixture.id==="pass-1"?["dining","kitchen"]:[diningFixture(fixture)?"dining":"kitchen"];
   for(const room of rooms){
    const [file,label,scale]=assets[fixture.catalogId];
    const button=element("button","restaurant-fixture",room==="dining"?board:kitchenBoard),table=fixture.id.startsWith("table");
    button.type="button";button.dataset.fixture=fixture.id;
    button.setAttribute("aria-label",label+(table?" "+fixture.id.slice(-1):""));
    button.style.setProperty("--sprite-width",scale+"px");
    sprite(button,file);
    const dish=element("img","restaurant-surface",button);dish.alt="";dish.hidden=true;dish.draggable=false;
    if(table||fixture.id==="pass-1"){
     const extra=element("img","restaurant-surface restaurant-extra-dish",button);extra.alt="";extra.hidden=true;extra.draggable=false;
    }
    const fx=element("img","restaurant-effect",button);fx.alt="";fx.hidden=true;fx.draggable=false;
    position(button,[fixture.x+(fixture.w-1)/2,fixture.y+(table?.70:fixture.h-.27)],0,room);
    if(fixture.catalogId==="booth4"){
     const [x,y]=project([fixture.x+.5,fixture.y-.69]);
     overlay("booth",x,y,162,y-1);
    }
    scenery.set(room==="kitchen"&&fixture.id==="pass-1"?"kitchen-pass":fixture.id,button);
    if(table)overlay("rug",project([fixture.x+.5,fixture.y+.6])[0],project([fixture.x+.5,fixture.y+.6])[1]+16,183,10);
    for(const [index,seat] of (fixture.seats||[]).entries()){
     if(fixture.catalogId==="booth4"&&index<2)continue;
     const chair=element("span","restaurant-chair",board);
     sprite(chair,"chair");chair.dataset.facing=index?"left":"right";position(chair,[seat[0],seat[1]+.12]);
     chair.style.zIndex=String(Math.round(project(seat)[1])-1);
    }
   }
  }
  fitCamera();
 }
 function drawPerson(nodes,id,actor,role,file,state){
  let node=nodes.get(id);
  if(!node){
   node=element("span","restaurant-person",board);nodes.set(id,node);
   node.setAttribute("aria-hidden","true");node.dataset.role=role;
   sprite(node,file);const dish=element("img","restaurant-carried",node);dish.alt="";dish.hidden=true;
   if(role==="player"){const badge=element("span","restaurant-person-name",node);badge.textContent="You";}
  }
  const room=map.room(actor.pos);
  const floor=room==="stock"?stockBoard:room==="kitchen"?kitchenBoard:board;
  if(node.parentElement!==floor)floor.append(node);
  node.hidden=!room;
  const cell=actor.pos.join(",");
  const moving=Boolean(node.dataset.actorCell&&node.dataset.actorCell!==cell);
  node.dataset.actorCell=cell;
  const seated=role==="guest"&&["seated","ordered","prepared","cooked","ready","eating","payment"].includes(state);
  node.dataset.walking=String(moving);node.dataset.seated=String(seated);
  position(node,seated?[actor.pos[0],actor.pos[1]-.54]:actor.pos,seated?diningWorld.dy*.54:0,room);
  node.dataset.facing=actor.facing;node.dataset.activity=state;
  const person=node.firstElementChild;
  const animationRole=file==="server"?"server":file==="chef"?"chef":file==="manager"?"manager":"";
  const frame=Math.floor(getFarm().restaurant.clock/100)%4;
  changeSprite(person,seated?file+"-seated":moving&&animationRole?animationRole+"-walk-"+frame:state==="carrying"&&file==="server"?"carry":file);
 }
 function drawPeople(farm,tasks){
  const state=farm.restaurant,seen=new Set(),busy=new Map();
  for(const claim of Object.values(state.claims)){
   const task=tasks.find(entry=>entry.id===claim.party+":"+claim.action);
   if(task?.station&&claim.state==="working")busy.set(task.station,claim.action);
  }
  for(const party of state.parties)if(!["dirty","cleared","washed"].includes(party.phase)){
   party.guests.forEach((guest,i)=>{
    const id=party.id+":"+i,art=visitorArt[(party.id*2+i)%visitorArt.length];
    seen.add(id);drawPerson(guests,id,guest,"guest",art,party.phase);
   });
  }
  for(const [id,node] of guests)if(!seen.has(id)){node.remove();guests.delete(id);}
  for(const [id,actor] of Object.entries(state.actors)){
   const active=id==="player"||simulation.staffStatus(farm,id)==="working";
   if(!active)continue;
   const claim=state.claims[id],party=claim&&state.parties.find(entry=>entry.id===claim.party);
   drawPerson(staffNodes,id,actor,id,crew[id],claim?.carrying?"carrying":claim?.state||"idle");
   changeSprite(staffNodes.get(id).querySelector(".restaurant-carried"),claim?.carrying&&party?claim.action==="wash"?"dirty-dish":menuArt[party.recipe]||"clean-dish":"");
  }
  for(const [id,node] of staffNodes)if(id!=="player"&&simulation.staffStatus(farm,id)!=="working"){node.remove();staffNodes.delete(id);}
  const pass=state.parties.find(party=>party.phase==="ready"&&!Object.values(state.claims).some(claim=>claim.party===party.id&&claim.carrying));
  for(const [key,node] of scenery){
   const id=key==="kitchen-pass"?"pass-1":key;
   const party=state.parties.find(entry=>entry.table===id);
   const action=busy.get(id);
   const file=fixtureActivity[action]||
    (id==="pass-1"&&pass?(menuArt[pass.recipe]||"clean-dish"):id==="sink-1"&&state.plates.some(plate=>plate.state==="washing")?"dirty-dish":
     party?.phase==="eating"?menuArt[party.recipe]||"clean-dish":["payment","dirty","departing"].includes(party?.phase)?"dirty-dish":"");
   changeSprite(node.querySelector(".restaurant-surface"),file);
   const extra=node.querySelector(".restaurant-extra-dish");
   if(extra){
    const double=Boolean(file&&(party?.size===2||id==="pass-1"&&pass?.size===2));
    node.toggleAttribute("data-two-dishes",double);changeSprite(extra,double?file:"");
   }
   changeSprite(node.querySelector(".restaurant-effect"),action==="cook"?(id==="stove-1"?"flame":"steam"):action==="wash"?"wash":"");
  }
  const theme=simulation.seasonalTheme(farm);
  seasonal.forEach((image,index)=>changeSprite(image,theme+(["","-garland","-vase"][index])));

 }
 function drawTasks(farm,tasks){
  const state=farm.restaurant,player=state.claims.player;
  const stat=`${state.plates.filter(plate=>plate.state==="clean").length} clean plates · ${state.served} served`;
  if(stats.textContent!==stat)stats.textContent=stat;
  const open=rules.operations.opening(farm,"restaurant").open;
  const rows=tasks.filter(task=>task.blocker!=="In progress"&&task.blocker!=="Station in use");
  const signature=JSON.stringify([rows,player?.action,zone,open,state.parties.length]);
  if(signature===taskKey)return;
  taskKey=signature;
  const active=new Set();
  for(const task of rows){
   const party=state.parties.find(entry=>entry.id===task.party);
   const kitchen=cookingActions.has(task.action)||task.action==="wash";
   if(task.blocker||player||kitchen||zone!=="dining"||active.size>=2)continue;
   const point=task.station?task.point:party.table?[map.fixtures[party.table].x+.5,map.fixtures[party.table].y-.2]:
    [party.guests[0].pos[0],party.guests[0].pos[1]-.45];
   let marker=markers.get(task.party);
   if(!marker){
    marker=element("button","restaurant-marker",board);marker.type="button";markers.set(task.party,marker);
   }
   active.add(task.party);
   marker.dataset.task=task.id;
   marker.textContent=labels[party.phase]+(task.amount?" · "+task.amount+"g":"");
   position(marker,point);
  }
  for(const [id,node] of markers)if(!active.has(id)){node.remove();markers.delete(id);}
  const nextRail=document.createElement("div");
  nextRail.innerHTML=rows.map(task=>{
   const party=state.parties.find(entry=>entry.id===task.party);
   const name=party.table?"Table "+party.table.slice(-1)+(party.recipe?" · "+catalog.MENU[party.recipe].name:""):"Reception";
   if(task.blocker){
    const action=task.alternative?`<button type="button" data-alternative="${party.id}">Offer another dish</button>`:
     task.action==="takeOrder"||task.action==="prepare"?'<button type="button" data-stock>Find ingredients</button>':"";
    return `<span class="restaurant-blocker" data-item="blocked-${party.id}"><small>${safe(name+" · "+task.blocker)}</small>${action}</span>`;
   }
   return `<span data-party="${party.id}" data-item="party-${party.id}"><button type="button" data-task="${task.id}" ${player?"disabled":""}>
    <small>${name}</small>${safe(task.label)}${task.amount?` · ${task.amount}g`:task.supplierCost?` · ${task.supplierCost}g`:""}</button></span>`;
  }).join("")||(!open?"<small>Closed to new arrivals</small>":"<small>Waiting for the next guest</small>");
  if(!state.parties.length&&open&&!simulation.availableMenu(farm,1).length)
   nextRail.innerHTML='<span class="restaurant-blocker"><small>No stocked dishes</small><button type="button" data-stock>Replenish kitchen</button></span>';
  root.SunpatchPolish.syncControls(rail,nextRail);
  const hint=player?restaurant.actions[player.action].label+(player.state==="moving"?" · Walking":""):"";
  if(status.textContent!==hint)status.textContent=hint;
 }
 function drawWorkbench(farm){
  const task=simulation.manualTask(farm);
  const kitchen=$(".restaurant-kitchen"),inKitchen=zone==="kitchen";
  viewport.dataset.zone=zone;
  board.hidden=inKitchen;
  kitchen.hidden=!inKitchen;
  rail.hidden=inKitchen;
  if(inKitchen){
   const state=farm.restaurant,options=simulation.taskOptions(farm,map);
   const orders=state.parties.filter(p=>["ordered","prepared","cooked","ready","cleared"].includes(p.phase));
   const html=orders.map(p=>{
    const meal=catalog.MENU[p.recipe],next=options.find(t=>t.party===p.id),claim=Object.entries(state.claims).find(([,v])=>v.party===p.id);
    return '<button type="button" data-item="kitchen-'+p.id+'" '+(next&&!next.blocker&&!state.claims.player&&p.phase!=="ready"?'data-task="'+safe(next.id)+'"':'disabled')+'><img alt="" src="'+mealImage(p.recipe)+'"><span><strong>'+safe(meal.name)+'</strong><small>Table '+safe(p.table?.split("-").pop()||"–")+' · '+safe(claim?(claim[0]==="player"?"Your order":"Staff preparing"):next?.blocker||(p.phase==="ready"?"Ready to serve":labels[p.phase])||p.phase)+'</small></span></button>';
   }).join("");
   const list=kitchen.querySelector(".restaurant-kitchen-orders");
   if(list.dataset.signature!==html){list.dataset.signature=html;list.innerHTML=html||"<p>No kitchen orders yet.</p>";}
   kitchen.querySelector(".restaurant-kitchen-idle").hidden=Boolean(task);
   const kitchenHint=kitchen.querySelector(".restaurant-kitchen-idle p");
   const message=state.claims.player?"Moving to workstation…":orders.some(p=>p.phase==="ready")?"Meals ready at the serving pass.":"Select an order or tap a workstation.";
   if(kitchenHint.textContent!==message)kitchenHint.textContent=message;
  }
  workbench.hidden=!task||zone!=="kitchen";
  if(workbench.hidden)return;
  const button=workbench.querySelector("[data-gesture]"),heat=workbench.querySelector(".restaurant-heat");
  const meal=catalog.MENU[task.recipe],title=meal.name,corn=task.recipe==="butteredCorn",caption=corn?cornSteps[task.gesture]?.[0]:kitchenLabels[task.gesture];
  const party=farm.restaurant.parties.find(p=>p.id===farm.restaurant.claims.player?.party);
  const recipe=workbench.querySelector(".restaurant-recipe");
  const details='<strong>'+safe(title)+'</strong><small>Table '+safe(party?.table?.split("-").pop()||"–")+' · '+safe(task.action)+' · '+(party?.size||1)+' portions</small><div>'+meal.inputs.map(i=>'<span>'+safe((i.quantity*(party?.size||1))+" × "+simulation.stockroom.label(i.id))+'</span>').join("")+'</div>';
  if(recipe.dataset.signature!==details){recipe.dataset.signature=details;recipe.innerHTML=details;}
  button.dataset.gesture=task.gesture;
  if(button.lastElementChild.textContent!==caption)button.lastElementChild.textContent=caption;
  const course=catalog.MENU[task.recipe].course;
  const scene=button.querySelector(".restaurant-corn-scene"),tool=workbench.querySelector("[data-corn-tool]");
  scene.hidden=!corn;tool.hidden=!corn||!["butter","plate","serveReady"].includes(task.gesture);
  if(corn){
   const steps=Object.keys(cornSteps),progress=steps.indexOf(task.gesture);
   const bar=recipe.querySelector(".restaurant-corn-progress");
   if(!bar||bar.dataset.progress!==String(progress)){
    bar?.remove();
    const node=element("div","restaurant-corn-progress",recipe);
    node.dataset.progress=String(progress);
    node.innerHTML=["Prepare","Cook","Plate"].map((name,i)=>'<span data-current="'+(i===["prepare","cook","plate"].indexOf(task.action))+'">'+name+'</span>').join("")+'<small>Step '+(progress+1)+' / '+steps.length+'</small>';
   }
   if(scene.dataset.step!==task.gesture){scene.dataset.step=task.gesture;scene.innerHTML=cornScene(task.gesture);}
   button.firstElementChild.hidden=true;tool.dataset.cornTool=task.gesture;tool.textContent=caption;
   workbench.dataset.recipe="corn";
  }else{
   delete workbench.dataset.recipe;
   recipe.querySelector(".restaurant-corn-progress")?.remove();
   changeSprite(button.firstElementChild,["stir","finish"].includes(task.gesture)&&task.recipe==="scrambledEggs"?"cook-pan":task.gesture==="garnish"&&course!=="main"?menuArt[task.recipe]||"clean-dish":kitchenArt[task.gesture]);button.firstElementChild.hidden=false;}
  workbench.querySelector(".restaurant-technique strong").textContent=caption;
  workbench.querySelector(".restaurant-technique small").textContent=corn?cornSteps[task.gesture]?.[1]:task.gesture==="finish"?"Lift the pan in the green zone":["chop","mix"].includes(task.gesture)?`Step ${task.step+1} / ${task.total} · Swipe or tap`:`Step ${task.step+1} / ${task.total}`;
  heat.hidden=task.gesture!=="finish";
  heat.querySelector("i").style.left=task.heat*100+"%";
 }
 function render(){
  if(!dialog.open)return;
  const farm=getFarm(),state=farm.restaurant;
  const clock=rules.operations.clock(farm).text+" · Day "+rules.dayNumber(farm.dayClock);
  if($("[data-clock]").textContent!==clock)$("[data-clock]").textContent=clock;
  $("[data-staff]").hidden=!state.built;
  $("[data-staff]").textContent=view==="staff"?"Dining room":"Staff";
  $("[data-menu]").textContent=view==="stock"?(zone==="kitchen"?"Back to kitchen":"Back to dining room"):view&&view!=="staff"?"Dining room":"Manage";
  $("[data-menu]").hidden=!state.built;
  syncMap(farm);
  layout.hidden=!state.built||Boolean(view)||!map;panel.hidden=!layout.hidden;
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
   const roles=restaurant.crewSlots.filter(role=>simulation.roleAvailable(farm,role));
   const signature=JSON.stringify(roles.map(role=>[state.staff[role].hired,simulation.staffStatus(farm,role),rules.operations.employeeName(farm,restaurant.key(role))]));
   if(staffKey===signature)return;
   staffKey=signature;
   panel.innerHTML='<h3>Restaurant staff</h3><button type="button" data-team-site="restaurant">Train All Staff</button><p>Day shift · 09:00–17:00</p>'+
    roles.map(role=>{
     const spec=catalog.ROLES[role],id=restaurant.key(role),hired=state.staff[role].hired;
     const name=hired?rules.operations.employeeName(farm,id,spec.name):"Vacancy";
     const wage=rules.operations.payInfo(farm,id,spec.dailyWage).wage;
     const assignment={lineChef:"Works the second production line",secondServer:"Serves and clears the expanded dining room",server:"Orders, meal service, bills and table resets",chef:"Preparation, cooking and plating",dishwasher:"Washes dirty dishes",host:"Welcomes and seats guests",manager:"Helps reception and tables. Keeps staffed service running while you’re away."}[role];
     return `<section class="restaurant-staff-row"><div><strong>${spec.name} · ${safe(name)}</strong>
      <small>${assignment} · ${cash(wage)} per day${hired?" · "+simulation.staffStatus(farm,role):""}</small></div>
      <button type="button" data-people="${role}" data-view="${hired?"workforce":"recruitment"}">${hired?"Employee details":"Interview & hire"}</button>
      <button type="button" data-people="${role}" data-view="coverage">Coverage</button></section>`;
    }).join("");
   return;
  }
  if(view==="menu"){
   const available=simulation.menuFor(farm),theme=state.theme;
   const signature=JSON.stringify([state.upgrades,state.expandedMenu,state.suppliers,theme,available,
    Object.values(restaurant.upgrades).map(spec=>rules.affordability(farm,spec.price).shortfall)]);
   if(staffKey===signature)return;
   staffKey=signature;
   panel.innerHTML=`<h3>Dining room upgrades</h3><div class="restaurant-upgrades">${Object.entries(restaurant.upgrades).map(([id,spec])=>{
    const quote=rules.affordability(farm,spec.price);
    return `<section><strong>${spec.name}</strong><small>${spec.description}</small>${state.upgrades[id]?"Installed":
     `<button type="button" data-upgrade="${id}" ${quote.ok?"":"disabled"}>Buy · ${cash(spec.price)}</button>${quote.shortfall?`<small>${cash(quote.shortfall)} short</small>`:""}`}</section>`;
   }).join("")}</div>
   <h3>Menu</h3><div class="restaurant-menu-controls">
    ${state.upgrades.kitchen?`<button type="button" data-expanded aria-pressed="${state.expandedMenu}">${state.expandedMenu?"Expanded menu on":"Enable expanded menu"}</button>
     <button type="button" data-supplier aria-pressed="${state.suppliers}">${state.suppliers?"Supplier orders on":"Allow supplier orders"}</button>
     <small>Mushrooms 34 gold · Rice 22 gold per portion, ordered from the stockroom.</small>`:""}
    <button type="button" data-stock>Stockroom</button><button type="button" data-finance>Accounts</button><label>Decor <select data-theme>${["auto",...catalog.SEASONS,"festival"].map(id=>`<option value="${id}" ${theme===id?"selected":""}>${id==="auto"?"Seasonal":id==="festival"?"Sunflower Festival":id}</option>`).join("")}</select></label>
   </div>
   <div class="restaurant-menu-grid">${[...restaurant.menu,...(state.upgrades.kitchen?restaurant.expanded:[])].map(id=>{
    const meal=catalog.MENU[id];
    const quote=simulation.ingredients(farm,id,1);
    const details=meal.inputs.map(({id,quantity})=>quantity+" "+(catalog.SUPPLIERS[id]?.name||rules.production.product(id)?.name||root.SunpatchBakery.RECIPES[id]?.name||id)).join(" · ");
    return `<section><img src="${mealImage(id)}" alt=""><strong>${safe(meal.name)}</strong><small>${safe(details)}</small>
     <small>${available.includes(id)?cash(meal.price):meal.season?"Seasonal · "+meal.season:"Unavailable on the active menu"}${quote.missing.length&&available.includes(id)?" · Ingredients missing":""}${!menuArt[id]?" · Ingredient preview":""}</small></section>`;
   }).join("")}</div>`;
   return;
  }
  if(view==="stock"){
   if(map){
    simulation.prepare(farm,map);
    drawPeople(farm,[]);
   }
   if(panel.contains(document.activeElement)&&document.activeElement.matches("[data-target]"))return;
   const stock=simulation.stockroom;
   const products=new Set([...Object.keys(state.targets),...simulation.menuFor(farm).flatMap(recipe=>catalog.MENU[recipe].inputs.filter(input=>input.source!=="bakery").map(input=>input.id))]);
   const items=[...products].map(id=>({id,name:stock.label(id),have:stock.counts(state.stock[id]),target:state.targets[id]||0,
    offer:stock.quote(farm,id,Math.max(4,(state.targets[id]||0)-stock.counts(state.stock[id])))}));
   const signature=JSON.stringify([view,items,state.shipments,state.suppliers]);
   if(signature===staffKey)return;
   staffKey=signature;
   if(!panel.querySelector(".restaurant-stockroom")){
    const room=document.createElement("section");
    room.className="restaurant-stockroom";
    room.setAttribute("aria-label","Restaurant stockroom");
    if(stockStage.children.length===1)sprite(stockStage,"pantry-shelves");
    room.append(stockStage);
    element("div","restaurant-stockroom-inventory",room);
    panel.replaceChildren(room);
   }
   panel.querySelector(".restaurant-stockroom-inventory").innerHTML=`<h3>Restaurant stockroom</h3><p>${stock.count(state)} / ${stock.capacity(state)} in stock · ${state.shipments.length} / 3 deliveries</p>
    <div class="restaurant-menu-controls"><button type="button" data-stock-return>Return to ${zone==="kitchen"?"kitchen":"dining room"}</button><button type="button" data-supplier aria-pressed="${state.suppliers}">${state.suppliers?"Supplier orders on":"Allow supplier orders"}</button></div>
    <ul class="restaurant-deliveries">${state.shipments.map(trip=>`<li>${stock.counts(trip.lot)} ${safe(stock.label(trip.product))} · ${stock.sourceLabel[trip.from]} · arrives at ${rules.operations.clock(farm,trip.due).text}</li>`).join("")}</ul>
    <div class="restaurant-menu-grid">${items.map(({id,name,have,target,offer})=>`<section><strong>${safe(name)} · ${have}</strong>
     <label>Target <input type="number" min="0" max="120" data-target="${id}" value="${target}"></label>
     ${offer.lot?`<button type="button" data-transfer="${id}" data-amount="${offer.count}">Order ${offer.count}${offer.cost?" · "+cash(offer.cost):""}</button><small>${stock.sourceLabel[offer.from]}</small>`:
      `<small>${safe(offer.reason)}</small>`}</section>`).join("")}</div>`;
   return;
  }
  if(view==="finance"){
   const accounting=state.finance,profit=accounting.revenue-accounting.ingredients-accounting.suppliers-accounting.wages;
   const signature=JSON.stringify([view,accounting]);
   if(signature===staffKey)return;
   staffKey=signature;
   panel.innerHTML=`<h3>Restaurant accounts</h3><dl class="restaurant-accounts">
    <dt>Dining revenue</dt><dd>${cash(accounting.revenue)}</dd><dt>Farm ingredients at estate value</dt><dd>${cash(accounting.ingredients)}</dd>
    <dt>External supplies paid</dt><dd>${cash(accounting.suppliers)}</dd><dt>Restaurant wages</dt><dd>${cash(accounting.wages)}</dd>
    <dt>Operating profit</dt><dd>${cash(profit)}</dd></dl><p>Totals since this upgrade. Capital purchases stay in the farm ledger.</p>`;
   return;
  }
  if(!map){if(!loadFailed)panel.textContent="Loading floor plan…";return;}
  simulation.prepare(farm,map);
  if(previousState!==state){taskKey="";previousState=state;}
  const options=simulation.taskOptions(farm,map);
  drawPeople(farm,options);drawTasks(farm,options);drawWorkbench(farm);
 }
 function open(next=""){
  resetInput();view=next;taskKey=staffKey="";status.textContent="";
  if(!dialog.open){dialog.showModal();onVisibility(true);}
  if(getFarm().restaurant.claims.player?.manual&&!next)zone="kitchen";
  render();syncZone();
  if(getFarm().restaurant.built&&!map)load().then(render);
 }
 function handleTask(id){
  const action=id.split(":")[1];
  const result=simulation.interact(getFarm(),map,id,true);
  if(result.ok&&(cookingActions.has(action)||action==="wash")){zone="kitchen";syncZone();}
  if(result.ok){onSave();render();}
  else status.textContent=result.message;
 }
 function syncZone(){
  for(const button of dialog.querySelectorAll("[data-zone]"))button.setAttribute("aria-pressed",String(zone===button.dataset.zone));
  taskKey="";fitCamera();
 }
 const toolSurface=workbench.querySelector("[data-gesture]");
 toolSurface.addEventListener("pointerdown",event=>{
  suppressTap=false;
  if(!["chop","mix","husk","slice","stir"].includes(toolSurface.dataset.gesture))return;
  stroke={x:event.clientX,y:event.clientY,id:event.pointerId,gesture:toolSurface.dataset.gesture};
  toolSurface.setPointerCapture?.(event.pointerId);
 });
 toolSurface.addEventListener("pointercancel",()=>{stroke=null;});
 toolSurface.addEventListener("pointerup",event=>{
  if(stroke?.id!==event.pointerId)return;
  const {x,y,gesture}=stroke;stroke=null;
  const distance=["chop","husk","slice"].includes(gesture)?event.clientY-y:Math.hypot(event.clientX-x,event.clientY-y);
  if(distance<18)return;
  suppressTap=true;
  performGesture(gesture);
 });
 function performGesture(input){
  const result=simulation.gesture(getFarm(),input,map);
  if(result.ok){onSave();render();}
  else status.textContent=result.message;
 }
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(button?.hasAttribute("data-exit")){dialog.close();return;}
  if(button?.hasAttribute("data-retry")){load().then(render);return;}
  if(button?.dataset.destination){
   if(getFarm().restaurant.claims.player?.manual){status.textContent="Finish or set aside your kitchen order before walking.";return;}
   const next=button.dataset.destination,x=Number(button.dataset.roomDoor);
   if(simulation.move(getFarm(),map,[x,next==="dining"?5:3])){
    zone=next;syncZone();onSave();render();
   }
   return;
  }
  if(button?.dataset.zone){zone=button.dataset.zone;syncZone();render();return;}
  if(button?.hasAttribute("data-stock-return")||view==="stock"&&button?.hasAttribute("data-menu")){
   const farm=getFarm(),annex=map?.layout.rooms.stockroom;
   if(annex&&!farm.restaurant.claims.player){
    const exit=zone==="kitchen"?[annex.wall-1,annex.door]:[map.layout.rooms.serviceDoors.at(-1),map.layout.rooms.diningStart];
    simulation.move(farm,map,exit);
   }
   open();return;
  }
  if(button?.hasAttribute("data-menu")){open(view?"":"menu");return;}
  if(button?.hasAttribute("data-stock")){
   if(map&&dialog.querySelector(".restaurant-layout")?.contains(button)&&!getFarm().restaurant.claims.player){
    simulation.move(getFarm(),map,map.layout.rooms.stockroom.entry);
   }
   open("stock");return;
  }

  if(button?.hasAttribute("data-finance")){open("finance");return;}
  if(button?.hasAttribute("data-staff")){open(view==="staff"?"":"staff");return;}
  if(button?.dataset.people){
   const {people,view}=button.dataset;dialog.close();onStaff(view==="coverage"?"restaurant":restaurant.key(people),view);return;
  }
  const farm=getFarm();
  if(button?.dataset.cornTool){performGesture(button.dataset.cornTool);return;}
  if(button?.dataset.gesture){
   if(!suppressTap)performGesture(button.dataset.gesture);
   suppressTap=false;
   return;
  }
  if(button?.hasAttribute("data-close-work")){simulation.cancelPlayer(farm);onSave();render();return;}
  if(button?.dataset.alternative){
   const result=simulation.alternative(farm,Number(button.dataset.alternative));
   if(result.ok){onSave();render();}status.textContent=result.message;return;
  }
  if(button?.dataset.transfer){
   const result=simulation.stockroom.enqueue(farm,button.dataset.transfer,Number(button.dataset.amount));
   if(result.ok){onSave();render();}status.textContent=result.message;return;
  }
  if(button?.hasAttribute("data-build")){
   const result=simulation.build(farm);
   status.textContent=result.message;
   if(result.ok){onChange();open();}
   return;
  }
  if(button?.dataset.upgrade){
   const result=simulation.upgrade(farm,button.dataset.upgrade);onChange();render();status.textContent=result.message;return;
  }
  if(button?.hasAttribute("data-expanded")||button?.hasAttribute("data-supplier")){
   const flag=button.hasAttribute("data-expanded")?"expandedMenu":"suppliers";
   farm.restaurant[flag]=!farm.restaurant[flag];onChange();render();return;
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
   const local=options.filter(task=>task.station?task.station===fixture.id&&
    (fixture.id!=="pass-1"||(zone==="kitchen"?task.action==="plate":task.action==="serve")):task.table===fixture.id&&task.action!=="seat");
   const match=local.find(task=>!task.blocker)||local[0];
   if(match){handleTask(match.id);return;}
   if(farm.restaurant.claims.player?.manual){status.textContent="Finish or set aside your kitchen order before walking.";return;}
   if(simulation.move(farm,map,zone==="kitchen"&&fixture.kitchenInteract||fixture.interact))onSave();
   return;
  }
  const floor=zone==="kitchen"?kitchenBoard:board;
  if(map&&cameras[zone]&&floor.contains(event.target)){
   const rect=floor.getBoundingClientRect(),world=roomWorld[zone],camera=cameras[zone];
   const x=Math.round(((event.clientX-rect.left)/camera.scale-world.x)/world.dx);
   const y=Math.round(((event.clientY-rect.top)/camera.scale-world.y)/world.dy);
   if(map.room([x,y])!==zone)return;
   if(farm.restaurant.claims.player?.manual){status.textContent="Finish or set aside your kitchen order before walking.";return;}
   if(simulation.move(farm,map,[x,y])){onSave();render();}
  }
 });
 dialog.addEventListener("change",event=>{
  if(event.target.matches("[data-target]")){if(simulation.stockroom.target(getFarm(),event.target.dataset.target,Number(event.target.value)))onSave();return;}
  if(event.target.matches("[data-theme]")){getFarm().restaurant.theme=event.target.value;onSave();}
 });
 dialog.addEventListener("close",()=>{if(!dialog.open)onVisibility(false);onSave();resetInput();});
 let backgroundService=false;
 function tick(ms){
  const farm=getFarm(),state=farm.restaurant;
  const playerPresent=dialog.open&&(!view||view==="stock");
  if(managerState!==state||farm.dayClock<managerCheck||farm.dayClock-managerCheck>=250){
   managerState=state;managerCheck=farm.dayClock;
   managerOnDuty=state.built&&simulation.staffStatus(farm,"manager")==="working";
   backgroundService=state.built&&(managerOnDuty||["server","chef","dishwasher"].every(role=>simulation.staffStatus(farm,role)==="working")||
    state.parties.length&&["host","server","chef","dishwasher"].some(role=>simulation.staffStatus(farm,role)==="working"));
  }
  const manager=managerOnDuty;
  if(state.built&&simulation.supplyTick(farm,manager))onSave();
  if(!playerPresent&&!backgroundService){
   if(simulation.expireWaiting(farm,ms))onSave();
   if(dialog.open&&farm.dayClock-lastPanelClock>=250){lastPanelClock=farm.dayClock;render();}
   return;
  }
  if(!map){if(state.built&&!loading&&!loadFailed)load().then(render);return;}
  syncMap(farm);
  const changed=simulation.tick(farm,map,ms,!playerPresent);
  if(changed)onSave();
  if(dialog.open&&(changed||lastGameClock!==state.clock)){lastGameClock=state.clock;render();}
 }
 return {open,tick,isOpen:()=>dialog.open};
}
root.SunpatchRestaurantUI={mount,assets};
})(window);

