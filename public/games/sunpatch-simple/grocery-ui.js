/* Touch-friendly grocery floor and management controls. */
(function(root){
"use strict";
function mount({getFarm,onChange,onStaff}){
 const rules=root.SunpatchSimple,G=rules.grocery,dialog=document.createElement("dialog");
 dialog.className="farm-dialog grocery-dialog";dialog.setAttribute("aria-label","Grocery Store");document.body.append(dialog);
 let tab="floor";
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const name=id=>root.SunpatchBakery?.RECIPES[id]?.name||rules.production.product(id)?.name||id;
 const unit=id=>rules.production.unit(id);
 const btn=(action,label,value="",disabled=false)=>`<button type="button" data-g-action="${action}" data-value="${esc(value)}" ${disabled?"disabled":""}>${esc(label)}</button>`;
 function picture(id){
  if(G.processed(id)||id==="milk"){
   const src=root.SunpatchBakeryArt.retail(id);
   return `<img class="g-food" data-product-name="${esc(name(id))}" src="${src}" alt="" loading="lazy" decoding="async">`;
  }
  const icon=rules.production.product(id)?.icon||root.SunpatchBakery?.RECIPES[id]?.icon;
  return `<span class="g-food g-emoji" title="${esc(name(id))}" aria-label="${esc(name(id))}">${esc(icon||name(id).split(/\s+/).map(w=>w[0]).join("").slice(0,4))}</span>`;
 }
 function catalogue(f){
  return [...new Set([...Object.keys(f.market.stock),...Object.keys(f.bakery.pantry),...Object.keys(f.bakery.products),
   ...Object.keys(f.juicery.finished),...Object.keys(f.grocery.backroom),...f.grocery.shelves.flatMap((s,i)=>G.displaySlots(f,i).map(c=>c.id)),
   ...root.SunpatchConfectionery.PRODUCT_IDS.filter(id=>root.SunpatchConfectionery.unlocked(f,id)),
   ...Object.keys(root.SunpatchBakery.RECIPES).filter(id=>f.bakery.licenses[id]),
   ...Object.keys(root.SunpatchBakery.PROCESSING).filter(id=>root.SunpatchBakery.FACILITIES[root.SunpatchBakery.PROCESSING[id].facility]&&f.bakery.factories[root.SunpatchBakery.PROCESSING[id].facility]?.tier),
   ...Object.keys(root.SunpatchJuicery.PRODUCTS).filter(id=>f.juicery.tier)
  ])].filter(G.processed).sort((a,b)=>name(a).localeCompare(name(b)));
 }
 // A dedicated world surface, separate from the optional management dialog.
 const scene=document.createElement("section");
 scene.className="grocery-dialog grocery-scene";scene.hidden=true;scene.setAttribute("aria-label","Grocery Store gameplay");
 scene.innerHTML='<div class="g-camera"><div class="g-walk-world" aria-label="Sunpatch Grocery walkable floor"></div></div><div class="g-hud"><button type="button" data-g-action="exit">← Farm</button><span class="g-hud-gold"><img src="/games/sunpatch-simple/sprites/gold_coin.webp" alt="Gold"> <b></b></span><span class="g-hud-time"></span><span class="g-hud-carry"></span><button type="button" data-g-action="manage">Manage</button></div><div class="g-notice" role="status" hidden></div><div class="g-context" hidden></div><section class="g-layout-tools" aria-label="Layout editor" hidden></section>';
 document.body.append(scene);
 // Missing or failed artwork remains identifiable on every surface.
 const imageFallback=e=>{const img=e.target;if(!(img instanceof HTMLImageElement)||!img.classList.contains("g-food"))return;
  const replacement=document.createElement("span");replacement.className="g-food g-emoji";replacement.textContent=img.dataset.productName||"📦";img.replaceWith(replacement);};
 scene.addEventListener("error",imageFallback,true);dialog.addEventListener("error",imageFallback,true);

 let position={x:385,y:440},facing="front",flipped=false,route=[],intent=null,timer=0,stepTime=0,lastFrame=0,signature="",lastTruck=false,context=null;
 let lastStaffSync=-Infinity;
 let camX=null,camY=null,gesture=null,ignoreClick=false,noticeTimer=0;
 const view=scene.querySelector(".g-camera"),notice=scene.querySelector(".g-notice"),tools=scene.querySelector(".g-layout-tools");
 let edit=null,managementMessage="";
 const employees=new Map(),actors=new Map(),truck={x:111,y:111},bay={x:243,y:157};
 let plan;
 const furniture={
  ambient:{sprite:"shelf",width:112,height:141,half:58,back:20,rows:[[34,38,49,11,3],[34,53,49,11,3],[34,69,49,12,3],[34,85,49,13,3]]},
  cold:{sprite:"refrigerator",width:85,height:129,half:47,back:18,rows:[[41,39,32,4,2],[41,54,32,5,2],[41,68,32,5,2]]},
  freezer:{sprite:"freezer",width:142,height:108,half:72,back:31,rows:[[29,24,52,-15,3],[16,38,52,-17,3]]},
  bakery:{sprite:"display",width:144,height:116,half:73,back:24,rows:[[22,30,47,-10,3],[17,48,48,-12,3]]},
  till:{sprite:"checkout",width:122,height:78,half:63,back:28},
  dry:{sprite:"retail/dryStore",width:82,height:102,half:44,back:21},
  chill:{sprite:"retail/coldStore",width:62,height:92,half:36,back:17}
 };
 const footing=pt=>pt.y+34;
 const furnitureStyle=(pt,item)=>at(pt.x,footing(pt))+";width:"+item.width+"px;height:"+item.height+"px;z-index:"+(3+footing(pt));
 const furnitureArt=item=>'<img class="g-furniture-art" src="/games/sunpatch-simple/sprites/grocery/'+item.sprite+'.webp" alt="" draggable="false">';
 function shelfStock(type,slots){
  // Row coordinates follow the painted shelf lips. Only the facing count is capped.
  const rows=furniture[type].rows.slice().reverse();
  return rows.map(([x,y,spread,rise,places],compartment)=>{
   const c=slots[compartment],count=Math.min(places,c.qty);
   const fill=Array.from({length:count},(_,i)=>{
    const offset=count===1 ? .5 : i/(count-1);
    return '<span class="g-stock-slot" style="left:'+(x+spread*offset)+'%;top:'+(y-rise*offset)+'%">'+picture(c.id)+'</span>';
   }).join("");
   const top=Math.min(y,y-rise)-12,height=Math.max(15,Math.abs(rise)+12);
   return fill+'<span class="g-compartment-hit" data-compartment="'+compartment+'" title="'+esc((c.id&&c.qty?name(c.id):"Empty compartment")+" · "+c.qty+"/"+c.capacity)+'" style="left:'+Math.max(0,x-8)+'%;top:'+top+'%;width:'+Math.min(100-x+8,spread+17)+'%;height:'+height+'%"></span>';
  }).join("");
 }
 const shelfPoints=()=>plan.items.filter(item=>item.key.startsWith("shelf:"));
 const tillPoints=()=>plan.items.filter(item=>item.type==="till");
 const storePoints=()=>plan.items.filter(item=>item.type==="dry"||item.type==="chill");
 const buildPoint=()=>({x:47,y:plan.height-38});
 const deskPoint=()=>({x:plan.width-68,y:155});
 const entrance=()=>({x:plan.width-28,y:plan.height-29});
 const at=(x,y)=>"left:"+x+"px;top:"+y+"px";
 const boxArt=(f,box,extra="")=>box?'<span class="g-crate" '+extra+'>'+picture(box.id)+'<b>'+G.boxCount(f,box)+'</b></span>':"";
 // Animate only unloaded freight. Give the vehicle time to pull in before
 // a waiting clerk can pick up the first box.
 let unloadAt=0;
 function deliveryStatus(f){
  const ops=rules.operations,d=f.operations.driver;
  if(f.grocery.box?.stage==="truck")return "Awaiting unloading";
  if(f.grocery.box?.stage==="bay")return "Receiving stock";
  if(d.groceryRoute&&d.phase==="hauling")return "Tractor en route";
  if(!rules.logistics.groceryPending(f))return "";
  if(!ops.driverActive(f))return "Delivery waiting · hire a tractor contractor";
  if(ops.driverUsage(f).needsExtension)return "Delivery waiting · extend tractor hours";
  return d.groceryRoute&&d.phase==="loading"?"Loading tractor":"Delivery queued";
 }

 const carried=f=>f.grocery.box&&["unloaded","carried"].includes(f.grocery.box.stage)?f.grocery.box:null;
 const boxesAt=(f,stage)=>G.freeBoxes(f,stage);
 // Detailed checks run only in Receiving and the open management dashboard.
 function deliveryList(f){
  return f.logistics.groceryOrders.map(o=>'<p>#'+o.id+' · '+esc(name(o.product))+' × '+o.qty+' · '+esc(o.requester)+' · '+esc(o.source)+' · '+esc(o.status)+'</p>').join("")||"<p>No requests yet.</p>";
 }
 function supplySummary(f,choices){
  const L=rules.logistics,d=f.operations.driver,g=f.grocery,ops=rules.operations;
  const offer=G.customerOffer(f),boxes=G.allBoxes(f);
  const customers=f.business?.suspended?.grocery||!ops.opening(f,"grocery").open?"Store closed":
   g.queue.length>=G.tier(f).customers?"Customer queue full":
   offer.available.length?"Shopping open":!offer.offered.length?"Customers need stocked displays":
   offer.offered.some(id=>offer.displayed.count(id)>(offer.reservedCounts[id]||0))?"Review shelf prices":"Remaining stock in baskets";
  function delivery(){
   const truck=boxes.filter(b=>b.stage==="truck").length;
   const clerk=G.staffCan(f,"groceryClerk","unload")||G.staffCan(f,"groceryManager","unload");
   if(truck)return "Awaiting unloading · "+truck+" boxes"+(clerk?"":" · unload manually or check clerk shift");
   if(boxes.length){
    if(carried(f))return "Place your box on a shelf or in receiving";
    if(boxes.some(b=>offer.displayed.room(b.id)))return G.staffCan(f,"groceryStocker","stock")||G.staffCan(f,"groceryManager","stock")?"Restocking shelves":"Check stocker shift";
    return boxes.some(b=>G.storageRoom(f,b.id)>=G.boxCount(f,b))?"Awaiting backroom storage":"Storage full · free compatible space";
   }
   if(d.groceryRoute&&d.phase==="hauling"){
    const o=f.logistics.groceryOrders.find(o=>o.status==="in-transit");
    if(o)return "Tractor en route · "+name(o.product)+" × "+o.qty;
   }
   if(!f.logistics.tier)return "Build Dispatch Office";
   if(f.business?.suspended?.logistics)return "Resume Dispatch Office";
   if(L.groceryPending(f)){
    if(d.unloading)return "Tractor blocked · free Market or reserve space";
    if(!ops.driverActive(f)||ops.driverUsage(f).needsExtension){
     if(!L.freightCoordinator(f))return "Check freight delegation or book tractor hours";
     return L.freightOption(f).issue||"Awaiting contractor booking";
    }
    return deliveryStatus(f);
   }
   if(!clerk)return "Check receiving clerk shift";
   choices??=G.deliveryChoices(f);
   if(!choices.length)return "Awaiting available surplus";
   const plan=G.receivingPlan(f,offer.displayed);
   if(!choices.some(row=>plan.room(row.id)))return "Storage full · free compatible space";
   return choices.some(row=>plan.shelf(row.id))?"Monitoring replenishment thresholds":"No compatible display space";
  }
  return delivery()+" · "+customers;
 }
 function updateHUD(){
  if(scene.hidden)return;
  const f=getFarm(),box=carried(f);
  const set=(selector,v)=>{const n=scene.querySelector(selector);if(n.textContent!==v)n.textContent=v;};
  set(".g-hud-gold b",f.coins.toLocaleString());
  set(".g-hud-time",rules.operations.clock?.(f)?.text||"");
  set(".g-hud-carry",box?name(box.id)+" × "+G.boxCount(f,box):deliveryStatus(f));
 }
 // Allocate carried-out merchandise once for the entire floor, in shelf order.
 function visibleStock(f){
  const picked=new Map();
  for(const q of f.grocery.queue)for(const id of actors.get(q.id)?.collected||[]){
   picked.set(id,(picked.get(id)||0)+(q.basket[id]||0));
  }
  return f.grocery.shelves.map((_,index)=>G.displaySlots(f,index).map(slot=>{
   const count=Math.min(slot.qty,picked.get(slot.id)||0);
   if(count)picked.set(slot.id,picked.get(slot.id)-count);
   return count?{...slot,qty:slot.qty-count}:slot;
  }));
 }
 const shelfTotal=slots=>slots.reduce((sum,slot)=>sum+slot.qty,0);
 const facesKey=(type,slots)=>furniture[type].rows.slice().reverse().map((row,i)=>{
  const slot=slots[i];
  return slot.qty?slot.id+":"+Math.min(row[4],slot.qty):"";
 }).join("|");
 let shelvesDirty=false;
 function updateShelves(f,stock){
  for(const [index,shelf] of f.grocery.shelves.entries()){
   const slots=stock[index],node=shelfNodes[index];
   if(!node)continue;
   const key=slots.map(c=>c.id+":"+c.qty+":"+c.capacity).join("|");
   if(node.dataset.stockKey===key)continue;
   node.dataset.stockKey=key;
   const facing=facesKey(shelf.type,slots),goods=node.querySelector(".g-shelf-stock");
   if(node.dataset.faces!==facing){
    node.dataset.faces=facing;goods.innerHTML=shelfStock(shelf.type,slots);
   }else{
    const hits=goods.querySelectorAll(".g-compartment-hit");
    for(const [i,slot] of slots.entries())hits[i].title=(slot.id&&slot.qty?name(slot.id):"Empty compartment")+" · "+slot.qty+"/"+slot.capacity;
   }
   node.querySelector(".g-shelf-foot").textContent=shelfTotal(slots)+"/"+G.tier(f).capacity;
   node.setAttribute("aria-label",(shelf.qty?Object.keys(G.productsOn(f,index)).map(name).join(", "):"Empty shelf")+" "+(index+1));
  }
  shelvesDirty=false;
 }
 function workingStaff(f){
  const points=tillPoints(f).map((pt,i)=>({id:"groceryCashier"+(i?i+1:""),x:pt.x,y:pt.y+44,index:i}));
  points.push({id:"groceryStocker",x:34,y:255},{id:"groceryClerk",x:bay.x-55,y:bay.y+58},{id:"groceryManager",x:deskPoint().x,y:deskPoint().y+48});
  return points.filter(pt=>!f.business?.suspended?.grocery&&root.SunpatchBakery.staffStatus(f,pt.id)==="working").map(pt=>({...pt,name:rules.operations.employeeName(f,"bakery:"+pt.id,root.SunpatchBakery.STAFF[pt.id].name,true)}));
 }
 const bayPoint={x:bay.x,y:bay.y+55},truckPoint={x:truck.x+12,y:truck.y+65};
 const shelfPoint=(f,i)=>{const pt=shelfPoints(f)[i];return pt&&{x:pt.x,y:footing(pt)+22};};
 const storagePoint=(f,type,index)=>{const pt=storePoints().find(p=>p.type===type&&(index===undefined||p.index===index));return pt&&{x:pt.x,y:footing(pt)+22};};
 function wake(){if(!timer&&!scene.hidden&&!document.hidden){lastFrame=performance.now();timer=setTimeout(advance,32);}}
 function go(f,a,point){
  if(!point)return false;
  const next=pathTo(f,a.position,point);if(!next)return false;
  a.route=next;return true;
 }
 function releaseJob(a){G.workerRelease(a.job?.box,a.id);a.job=null;a.route=[];a.wait=0;}
 function targetShelf(f,id){
  const shelves=f.grocery.shelves,available=(s,i)=>G.displayRoom(f,id,i)>0&&![...employees.values()].some(a=>a.job?.duty==="stock"&&a.job.index===i);
  const match=shelves.findIndex((s,i)=>G.fits(s.type,id)&&G.displaySlots(f,i).some(c=>c.id===id&&c.qty<c.capacity)&&available(s,i));
  return match>=0?match:shelves.findIndex(available);
 }
 function planEmployee(f,a){
  if(a.job||a.route.length||a.leaving)return false;
  const g=f.grocery,manager=a.id==="groceryManager",busy=(box)=>[...employees.values()].some(other=>other.job?.box===box);
  const boxTask=(duty,box,point,index)=>{
   if(!go(f,a,point))return false;
   a.job={duty,box,index,phase:"pickup"};return true;
  };
  if(G.staffCan(f,a.id,"checkout")){
   const tills=tillPoints(f),index=manager?tills.findIndex((_,i)=>!employees.has("groceryCashier"+(i?i+1:""))&&tillCustomer(f,i)):a.home.index;
   const pt=tills[index];
   if(pt&&tillCustomer(f,index)&&!([...employees.values()].some(other=>other!==a&&other.job?.duty==="checkout"&&other.job.index===index))&&go(f,a,{x:pt.x,y:pt.y+44})){
    a.job={duty:"checkout",index,phase:"serve"};a.wait=350;return true;
   }
  }
  if(G.staffCan(f,a.id,"unload")){
   const box=boxesAt(f,"truck").find(b=>!busy(b));
   if(box&&performance.now()>=unloadAt&&boxTask("unload",box,truckPoint))return true;
   const stored=boxesAt(f,"bay").find(b=>!busy(b)&&G.storageRoom(f,b.id)>=G.boxCount(f,b)&&(targetShelf(f,b.id)<0||!([...employees.values()].some(other=>!other.leaving&&G.staffCan(f,other.id,"stock")))));
   if(stored&&boxTask("store",stored,bayPoint,G.category(stored.id)==="cold"?"chill":"dry"))return true;
  }
  if(G.staffCan(f,a.id,"stock")){
   const box=boxesAt(f,"bay").find(b=>!busy(b)&&targetShelf(f,b.id)>=0);
   if(box&&boxTask("stock",box,bayPoint,targetShelf(f,box.id)))return true;
   for(const [id,qty] of Object.entries(rules.production.stockTotals(f,"grocery-backroom"))){
    if(!qty||G.allBoxes(f).some(b=>b.id===id))continue;
    const i=targetShelf(f,id);if(i<0||G.displayCount(f,id)>g.threshold)continue;
    const point=storagePoint(f,G.category(id)==="cold"?"chill":"dry")||bayPoint;
    if(go(f,a,point)){a.job={duty:"stock",index:i,id,phase:"pack"};return true;}
   }
  }
  // Managers inspect departments when there is no qualified task. A new inspection
  // follows a change to stock/queues rather than an endless random patrol.
  if(manager){
   const mark=JSON.stringify([g.queue.map(q=>q.id),g.shelves.map(s=>s.qty),G.allBoxes(f).length]);
   if(a.inspection!==mark){a.inspection=mark;a.inspect=[bayPoint,...shelfPoints(f).slice(0,3).map((_,i)=>shelfPoint(f,i)),...tillPoints(f).map(pt=>({x:pt.x,y:pt.y+44}))];}
   if(a.inspect?.length){const point=a.inspect.shift();if(go(f,a,point))return true;}
  }
  if(Math.hypot(a.position.x-a.home.x,a.position.y-a.home.y)>2&&go(f,a,a.home))return true;
  return false;
 }
 function syncEmployees(){
  if(scene.hidden||document.hidden)return;
  const now=performance.now();if(now-lastStaffSync<750)return;lastStaffSync=now;
  const f=getFarm(),live=new Map(workingStaff(f).map(pt=>[pt.id,pt]));
  let changed=false,released=false;
  for(const [id,a] of employees){
   if((!live.has(id)||live.get(id).name!==a.home.name)&&!a.leaving){released||=a.job?.phase==="deliver";releaseJob(a);a.leaving=true;go(f,a,entrance(f));changed=true;}
   else if(live.get(id)?.name===a.home.name&&a.leaving){a.leaving=false;a.route=[];changed=true;}
  }
  for(const [id,home] of live){
   let a=employees.get(id);
   if(!a){a={id,home,position:entrance(f),route:[],facing:"back",flip:false,job:null,wait:0};employees.set(id,a);go(f,a,home);changed=true;}
   if(!a.leaving)a.home=home;
  }
  // An empty receiving ledger lets the clerk request real farm deliveries.
  for(const a of employees.values())if(planEmployee(f,a))changed=true;
  if(released)render();
  if(changed)drawEmployees();
  if([...employees.values()].some(a=>a.route.length||a.job))wake();
 }
 function drawEmployees(){
  const f=getFarm(),layer=scene.querySelector(".g-employees");if(!layer)return;
  for(const [id,a] of employees){
   let node=layer.querySelector('[data-employee="'+id+'"]');
   if(a.leaving&&!a.route.length){node?.remove();employees.delete(id);continue;}
   if(!node){
    node=document.createElement("div");node.className="g-avatar g-staffer";node.dataset.employee=id;node.dataset.outfit=Object.keys(root.SunpatchBakery.STAFF).indexOf(id)%4;
    node.setAttribute("aria-label",a.home.name+" · "+root.SunpatchBakery.STAFF[id].role);
    node.innerHTML='<span class="g-avatar-art"></span><span class="g-avatar-cargo"></span><span class="g-staff-scan"></span>';layer.append(node);
   }
   drawCharacter(node,a.position,a.facing,a.flip,a.route.length?Math.floor(stepTime/135)%2+1:0);
   const box=a.job?.phase==="deliver"?a.job.box:null,key=box?box.id+":"+G.boxCount(f,box):"",cargo=node.querySelector(".g-avatar-cargo");
   if(cargo.dataset.key!==key){cargo.dataset.key=key;cargo.innerHTML=box?boxArt(f,box):"";}
   const q=a.job?.duty==="checkout"&&!a.route.length?tillCustomer(f,a.job.index):null;
   const scan=node.querySelector(".g-staff-scan"),product=q?Object.keys(q.basket)[q.scanned]||"": "";
   if(scan.dataset.key!==product){scan.dataset.key=product;scan.innerHTML=product?picture(product):"";}
   if(product)scan.style.transform="translateX("+Math.sin(stepTime/120)*12+"px)";
   node.classList.toggle("scanning",!!q);
  }
 }
 function stepEmployees(f,dt){
  let changed=false;
  for(const a of employees.values()){
   if(a.route.length)move(a,.29,dt);
   const job=a.job;if(a.leaving||!job)continue;
   if(job.box&&!G.allBoxes(f).includes(job.box)){releaseJob(a);changed=true;continue;}
   if(a.route.length)continue;
   if(job.duty==="checkout"){
    const q=tillCustomer(f,job.index);if(!q){releaseJob(a);continue;}
    a.facing="back";a.wait-=dt;if(a.wait>0)continue;
    const result=G.workerCheckout(f,a.id,job.index,q.id,q.scanned);a.wait=480;
    if(result.ok)changed=true;else releaseJob(a);
    continue;
   }
   if(job.phase==="pickup"||job.phase==="pack"){
    if(job.phase==="pack")job.box=G.workerPack(f,a.id,job.id,job.index);
    else if(!G.workerPickup(f,a.id,job.box,job.duty).ok){releaseJob(a);continue;}
    if(!job.box){releaseJob(a);continue;}
    changed=true;job.phase="deliver";
    const point=job.duty==="unload"?bayPoint:job.duty==="store"?(storagePoint(f,job.index)||bayPoint):shelfPoint(f,job.index);
    if(!go(f,a,point))releaseJob(a);
   }else{
    G.workerFinish(f,a.id,job.box,job.duty,job.index);releaseJob(a);changed=true;
   }
  }
  drawEmployees();
  if(changed){onChange({});render();}
 }
 function worldMarkup(f,stock){
  const g=f.grocery,t=G.tier(f);
  const shelves=shelfPoints(f).map((pt,i)=>{
   const s=g.shelves[i],label=s.type==="cold"?"Refrigerator":s.type==="freezer"?"Freezer":s.type==="bakery"?"Bakery display":"Shelf";
   const slots=stock[i],qty=shelfTotal(slots),fill=shelfStock(s.type,slots);
   return '<button type="button" class="g-world-shelf '+s.type+'" style="'+furnitureStyle(pt,furniture[s.type])+'" data-fixture="'+pt.key+'" data-faces="'+esc(facesKey(s.type,slots))+'" data-g-action="walk-shelf" data-value="'+i+'" aria-label="'+esc(label+" "+(i+1)+(s.qty?" "+Object.keys(G.productsOn(f,i)).map(name).join(", "):" empty"))+'">'+furnitureArt(furniture[s.type])+'<span class="g-shelf-stock">'+fill+'</span><span class="g-shelf-foot">'+qty+'/'+t.capacity+'</span></button>';
  }).join("");
  return '<div class="g-store-floor" aria-hidden="true"></div><div class="g-road" aria-hidden="true"></div><div class="g-loading-roof" aria-hidden="true"><span>Goods receiving</span></div>'+
   '<div class="g-store-wall" aria-hidden="true"><i></i><strong class="g-shop-sign" aria-label="Sunpatch Grocery"></strong><i></i></div><div class="g-entry-mat" aria-hidden="true"></div><div class="g-planter" aria-hidden="true"></div>'+
   '<button type="button" class="g-truck parked" data-g-action="walk-truck" style="'+at(truck.x,truck.y)+'" aria-label="Delivery vehicle"><span class="g-tractor-art"></span><span class="g-truck-boxes"></span><span class="g-world-tag"></span></button>'+
   '<button type="button" class="g-receiving" style="'+at(bay.x,bay.y)+'" data-g-action="walk-bay" aria-label="Receiving bay"><span class="g-bay-boxes"></span><span class="g-world-tag"></span></button>'+
   shelves+tillPoints(f).map((pt,i)=>'<button type="button" class="g-till" style="'+furnitureStyle(pt,furniture.till)+'" data-fixture="'+pt.key+'" data-g-action="walk-till" data-value="'+i+'">'+furnitureArt(furniture.till)+'<span class="g-world-tag">Till '+(i+1)+'</span></button>').join("")+
   storePoints().map(pt=>'<button class="g-storage '+pt.type+'" type="button" style="'+furnitureStyle(pt,furniture[pt.type])+'" data-fixture="'+pt.key+'" data-g-action="walk-storage" data-value="'+pt.key+'">'+furnitureArt(furniture[pt.type])+'<span class="g-world-tag">'+G.BUILDS[pt.type].name+'</span></button>').join("")+
   '<button type="button" class="g-build-site" style="'+at(buildPoint(f).x,buildPoint(f).y)+'" data-g-action="walk-build">+ Build</button>'+
   '<button type="button" class="g-desk" style="'+at(deskPoint(f).x,deskPoint(f).y)+'" data-g-action="walk-desk"><span class="g-world-tag">Staff desk</span></button>'+
   '<div class="g-placement-slots"></div><div class="g-employees"></div>'+'<div class="g-shoppers"></div><div class="g-avatar g-player" aria-label="Your character"><span class="g-avatar-art"></span><span class="g-avatar-cargo"></span></div>';
 }
 function blocked(f,x,y){
  if(x<17||y<19||x>plan.width-17||y>plan.height-15)return true;
  if(Math.abs(x-truck.x)<78&&Math.abs(y-truck.y)<40&&boxesAt(f,"truck").length)return true;
  if(Math.abs(x-bay.x)<51&&Math.abs(y-bay.y)<35)return true;
  if(plan.items.some(item=>{
   const art=furniture[item.type];
   return Math.abs(x-item.x)<art.half&&y>item.y-art.back&&y<footing(item)+5;
  }))return true;
  const desk=deskPoint();return Math.abs(x-desk.x)<53&&Math.abs(y-desk.y)<32;
 }
 function pathTo(f,start,end){return rules.searchPath(start,end,(x,y)=>blocked(f,x,y),{step:14,width:plan.width,height:plan.height});}
 function camera(reset=false){
  const viewport=scene.querySelector(".g-camera"),world=scene.querySelector(".g-walk-world");
  const vw=viewport.clientWidth,vh=viewport.clientHeight,{width,height:h}=plan;
  if(!vw||!vh)return;
  const zoom=edit?Math.min(1.26,(vw-24)/width,(vh-100)/h):Math.min(1.45,Math.max(1.25,vw/696));
  const axis=(center,size,view,old)=>{
   if(size*zoom<=view)return (view-size*zoom)/2;
   const pos=center*zoom,dead=view*(edit?.22:.12);
   let target=old===null||reset?view/2-pos:old;
   const screen=target+pos;
   if(screen<view/2-dead)target+=view/2-dead-screen;
   if(screen>view/2+dead)target-=screen-view/2-dead;
   return Math.max(view-size*zoom,Math.min(0,target));
  };
  camX=axis(position.x,width,vw,camX);camY=axis(position.y,h,vh,camY);
  world.style.transform="translate("+camX+"px,"+camY+"px) scale("+zoom+")";
 }
 function drawCharacter(node,pos,dir,flip,frame){
  node.style.left=pos.x+"px";node.style.top=pos.y+"px";node.style.zIndex=3+Math.floor(pos.y);
  const art=node.querySelector(".g-avatar-art");
  if(node.dataset.outfit!==undefined){
   // worker_frames.json: 9 columns (3 directions × 3 frames), 4 outfits.
   art.style.backgroundPosition=((({front:0,side:3,back:6}[dir]+frame)/8)*100)+"% "+(Number(node.dataset.outfit)/3*100)+"%";
  }else{
   const frames={front:[[0,0],[1,0],[2,0]],side:[[3,0],[4,0],[0,1]],back:[[1,1],[2,1],[3,1]]};
   const [x,y]=frames[dir][frame];art.style.backgroundPosition=(x*25)+"% "+(y*100)+"%";
  }
  art.style.transform=flip&&dir==="side"?"scaleX(-1)":"";
 }
 function drawPlayer(walking=false){
  const avatar=scene.querySelector(".g-player");if(!avatar)return;
  drawCharacter(avatar,position,facing,flipped,walking?Math.floor(stepTime/135)%2+1:0);
  const f=getFarm(),cargo=avatar.querySelector(".g-avatar-cargo"),box=carried(f),key=box?box.id+":"+G.boxCount(f,box):"";
  if(cargo.dataset.key!==key){cargo.dataset.key=key;cargo.innerHTML=box?boxArt(f,box):"";}
  camera();
 }
 function queuePoint(f,i){
  const tills=tillPoints(f),pt=tills[i%tills.length];
  const line=Math.floor(i/tills.length),side=(line%5-2)*14;
  return {x:pt.x+side,y:pt.y-37-Math.floor(line/5)*10};
 }
 function ensureActors(f){
  const live=new Set(f.grocery.queue.map(q=>q.id));
  for(const [id,actor] of actors)if(!live.has(id)&&!actor.leaving){actor.leaving=true;actor.route=pathTo(f,actor.position,entrance(f))||[];}
  f.grocery.queue.forEach((q,i)=>{
   let actor=actors.get(q.id),target=queuePoint(f,i);
   if(!actor){
    const start=entrance(f),points=[];
    for(const id of Object.keys(q.basket)){
     const pt=shelfPoints(f)[f.grocery.shelves.findIndex((s,i)=>G.displayCount(f,id,i)>0)];if(pt)points.push({x:pt.x+((q.id%3)-1)*20,y:footing(pt)+22,collect:id});
    }
    points.push(target);
    let cursor=start,full=[];
    for(const pt of points){const path=pathTo(f,cursor,pt);if(path){if(pt.collect&&path.length)path[path.length-1].collect=pt.collect;full.push(...path);cursor=pt;}}
    actor={position:start,route:full,facing:"back",flip:false,target,leaving:false,basket:Object.keys(q.basket),collected:[],ready:false};
    actors.set(q.id,actor);
   }else if(actor.target.x!==target.x||actor.target.y!==target.y){
    actor.target=target;actor.route=(actor.route.length&&!actor.ready?actor.route:[]).concat(pathTo(f,actor.route.at(-1)||actor.position,target)||[]);actor.ready=false;
   }
  });
  drawCustomers();
  if([...actors.values()].some(a=>a.route.length)&&!timer){lastFrame=performance.now();timer=setTimeout(advance,32);}
 }
 function drawCustomers(){
  const layer=scene.querySelector(".g-shoppers");if(!layer)return;
  for(const [id,actor] of actors){
   let node=layer.querySelector('[data-shopper="'+id+'"]');
   if(actor.leaving&&!actor.route.length){node?.remove();actors.delete(id);continue;}
   if(!node){
    node=document.createElement("div");node.className="g-avatar g-customer";node.dataset.shopper=id;node.dataset.outfit=Number(id)%4;node.style.setProperty("--person-scale",String([.91,1.06,.98,1.02][Number(id)%4]));node.dataset.bag=Number(id)%2?"basket":"bag";node.setAttribute("aria-label","Customer "+id);
    node.innerHTML='<span class="g-avatar-art"></span><span class="g-shopping-basket"></span>';
    layer.append(node);
   }
   drawCharacter(node,actor.position,actor.facing,actor.flip,actor.route.length?Math.floor(stepTime/135)%2+1:0);
   const basket=node.querySelector(".g-shopping-basket"),key=actor.collected.join("|");
   if(basket.dataset.key!==key){basket.dataset.key=key;basket.innerHTML=actor.collected.length?picture(actor.collected.at(-1)):"";}
   actor.ready=!actor.route.length&&!actor.leaving;
   node.classList.toggle("queued",actor.ready);
  }
 }
 function clearNotice(){clearTimeout(noticeTimer);notice.hidden=true;}
 function showNotice(message){
  if(!message)return;
  clearNotice();notice.textContent=message;notice.hidden=false;noticeTimer=setTimeout(clearNotice,4200);
 }
 function stopWalk(){route=[];intent=null;}
 function halt(){
  gesture?.ghost?.remove();gesture?.fixture?.classList.remove("g-fixture-dragging");gesture=null;clearNotice();if(timer)clearTimeout(timer);timer=0;stopWalk();
  actors.clear();lastStaffSync=-Infinity;for(const a of employees.values())releaseJob(a);employees.clear();lastFrame=0;
 }
 function move(entity,speed,dt){
  let distance=dt*speed;
  while(entity.route.length&&distance>0){
   const pt=entity.route[0],dx=pt.x-entity.position.x,dy=pt.y-entity.position.y,len=Math.hypot(dx,dy);
   if(len>.01){entity.facing=rules.facing(dx,dy,entity.facing);if(entity.facing==="side")entity.flip=dx<0;}
   if(len<=distance){entity.position={x:pt.x,y:pt.y};entity.route.shift();distance-=len;
    if(pt.collect&&entity.collected&&!entity.collected.includes(pt.collect)){entity.collected.push(pt.collect);shelvesDirty=true;}}
   else{entity.position.x+=dx*distance/len;entity.position.y+=dy*distance/len;distance=0;}
  }
 }
 function advance(){
  timer=0;if(scene.hidden||document.hidden){halt();return;}
  const now=performance.now(),dt=Math.min(80,Math.max(1,now-lastFrame));lastFrame=now;stepTime+=dt;
  const player={position,route,facing,flip:flipped};
  move(player,.47,dt);
  position=player.position;facing=player.facing;flipped=player.flip;drawPlayer(route.length>0);
  if(!edit&&gesture?.dragging)guide(gesture,now);
  for(const actor of actors.values())if(actor.route.length)move(actor,.32,dt);
  drawCustomers();
  const farm=getFarm();
  if(shelvesDirty)updateShelves(farm,visibleStock(farm));
  stepEmployees(farm,dt);
  if(!route.length&&intent){
   const task=intent;intent=null;arrived(task);
  }
  if(route.length||[...actors.values()].some(a=>a.route.length)||[...employees.values()].some(a=>a.route.length||a.job)){if(!timer)timer=setTimeout(advance,32);}
  else if(context?.kind==="till")showContext();
 }
 function updateInteraction(){
  const f=getFarm(),box=carried(f);
  const mark=(selector,test)=>{
   for(const node of view.querySelectorAll(selector))node.classList.toggle("g-task-target",test(node));
  };
  mark(".g-truck",()=>!box&&boxesAt(f,"truck").length>0);
  mark(".g-receiving",()=>box?.stage==="unloaded"||!box&&boxesAt(f,"bay").length>0);
  mark(".g-world-shelf",node=>{
   if(box?.stage!=="carried")return false;
   return G.displayRoom(f,box.id,Number(node.dataset.value))>0;
  });
  mark(".g-storage",node=>box?.stage==="carried"&&node.dataset.value.startsWith(G.category(box.id)==="cold"?"chill:":"dry:")&&G.storageRoom(f,box.id)>0);
 }
 function worldPoint(x,y){
  const rect=view.querySelector(".g-walk-world").getBoundingClientRect();
  return {x:(x-rect.left)*plan.width/rect.width,y:(y-rect.top)*plan.height/rect.height};
 }
 function walkable(f,point){
  const p={x:Math.max(18,Math.min(plan.width-18,point.x)),y:Math.max(20,Math.min(plan.height-16,point.y))};
  if(!blocked(f,p.x,p.y))return p;
  // Touch targets may land on a fixture while dragging. Seek the nearest aisle edge.
  for(let radius=14;radius<=84;radius+=14){
   for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,q={x:p.x+Math.cos(angle)*radius,y:p.y+Math.sin(angle)*radius};
    if(!blocked(f,q.x,q.y))return q;
   }
  }
  return null;
 }
 function guide(input,now){
  if(now-input.checked<75)return;
  input.checked=now;
  const f=getFarm(),point=walkable(f,worldPoint(input.x,input.y));
  if(!point||input.point&&Math.hypot(point.x-input.point.x,point.y-input.point.y)<12)return;
  input.point=point;
  route=pathTo(f,position,point)||[];
  if(route.length)wake();
 }
 view.addEventListener("pointerdown",e=>{
  if(gesture||dialog.open||!e.isPrimary||e.button!==0)return;
  stopWalk();drawPlayer();clearNotice();ignoreClick=false;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,checked:-Infinity};
  if(edit)gesture.fixture=e.target.closest("[data-fixture]");
 });
 view.addEventListener("pointermove",e=>{
  if(gesture?.id!==e.pointerId)return;
  gesture.x=e.clientX;gesture.y=e.clientY;
  if(edit){
   if(gesture.fixture&&Math.hypot(e.clientX-gesture.startX,e.clientY-gesture.startY)>=7){
    if(!gesture.dragging)startFixtureDrag(gesture);
    previewPlacement(gesture);
   }
   return;
  }
  if(!gesture.dragging&&Math.hypot(e.clientX-gesture.startX,e.clientY-gesture.startY)>=7){
   gesture.dragging=true;ignoreClick=true;view.setPointerCapture(e.pointerId);closeContext();
  }
  if(gesture.dragging)guide(gesture,performance.now());
 });
 for(const type of ["pointerup","pointercancel","lostpointercapture"])view.addEventListener(type,e=>{
  if(gesture?.id!==e.pointerId||type==="lostpointercapture"&&e.target!==view)return;
  const input=gesture;gesture=null;
  if(edit&&input.ghost){
   if(type==="pointerup")previewPlacement(input);
   input.ghost.remove();input.fixture.classList.remove("g-fixture-dragging");
   const spot=input.spot;
   if(type==="pointerup"&&spot&&acceptsPlacement(spot))placeFixture(spot);
   else if(type==="pointerup"&&!spotMatchesSelection(spot))showNotice("Choose an open placement.");
   renderEditor();return;
  }
  if(type==="pointerup"&&input.dragging)guide(input,Infinity);
 });
 function selectedFixture(){return plan.items.find(item=>item.key===edit?.selected);}
 function spotMatchesSelection(spot){
  const item=selectedFixture();
  return item&&spot&&item.row===spot.row&&item.col===spot.col;
 }
 function acceptsPlacement(spot){
  const item=selectedFixture();
  return item&&spot&&!spot.occupied&&(item.type==="till")===(spot.row===0);
 }
 function renderEditor(){
  if(!edit)return;
  const item=selectedFixture(),quote=item&&G.removalQuote(getFarm(),item.key);
  for(const fixture of view.querySelectorAll("[data-fixture]")){
   fixture.setAttribute("aria-pressed",String(fixture.dataset.fixture===item?.key));
  }
  const slots=view.querySelector(".g-placement-slots");if(!slots)return;
  slots.innerHTML=item?plan.slots.filter(acceptsPlacement).map(spot=>
   '<button type="button" class="g-placement" data-g-action="place-fixture" data-value="'+spot.row+':'+spot.col+
   '" style="'+at(spot.x,footing(spot))+'" aria-label="'+(spot.row?"Aisle "+spot.row+" · position ":"Checkout position ")+(spot.col+1)+'">+</button>').join(""):"";
  tools.innerHTML='<div class="g-layout-head"><strong>Store layout</strong>'+btn("finish-layout","Done")+'</div>'+
   (!quote?'<p>Drag equipment to a marked position, or select equipment and tap a position.</p>':
    '<p><strong>'+esc(quote.name)+'</strong> · Resale '+quote.price.toLocaleString()+' gold</p>'+
    (quote.qty?'<p>'+quote.qty+(quote.ok?' units will transfer to storage.':' units on shelf.')+'</p>':'')+
    (quote.message?'<p class="g-layout-warning">'+esc(quote.message)+'</p>':'')+
    (edit.confirm&&quote.ok?btn("confirm-removal","Sell for "+quote.price.toLocaleString()+" gold")+btn("cancel-removal","Cancel"):
     btn("quote-removal","Remove equipment","",!quote.ok)));
 }
 function selectFixture(key){
  edit.selected=key;edit.confirm=false;clearNotice();renderEditor();
 }
 function startFixtureDrag(input){
  selectFixture(input.fixture.dataset.fixture);
  const fixture=selectedFixture(),start=worldPoint(input.startX,input.startY);
  input.offset={x:fixture.x-start.x,y:fixture.y-start.y};
  input.ghost=document.createElement("div");
  input.ghost.className="g-placement-ghost";
  input.ghost.setAttribute("aria-hidden","true");
  input.ghost.innerHTML=furnitureArt(furniture[fixture.type]);
  input.fixture.classList.add("g-fixture-dragging");
  input.dragging=true;ignoreClick=true;view.setPointerCapture(input.id);
  view.querySelector(".g-walk-world").append(input.ghost);
 }
 function previewPlacement(input){
  const pointer=worldPoint(input.x,input.y),p={x:pointer.x+input.offset.x,y:pointer.y+input.offset.y};
  // A dragged fixture keeps the same grab offset. Snap only near a legal slot.
  input.spot=plan.slots.find(spot=>Math.abs(spot.x-p.x)<62&&Math.abs(spot.y-p.y)<48);
  const valid=acceptsPlacement(input.spot),art=furniture[selectedFixture().type];
  input.ghost.style.cssText=furnitureStyle(valid?input.spot:p,art);
  input.ghost.classList.toggle("g-placement-valid",Boolean(valid));
 }
 function placeFixture(spot){
  const result=G.moveEquipment(getFarm(),edit.selected,spot.row,spot.col);
  if(!result.ok){showNotice(result.message);return;}
  onChange({});render();renderEditor();syncEmployees();
  view.querySelector('[data-fixture="'+edit.selected+'"]')?.focus({preventScroll:true});
 }
 function setLayout(open){
  stopWalk();closeContext();clearNotice();gesture?.ghost?.remove();gesture=null;ignoreClick=false;
  if(dialog.open)dialog.close();
  edit=open?{selected:null,confirm:false}:null;
  scene.classList.toggle("g-editing",open);tools.hidden=!open;
  if(!open){
   view.querySelector(".g-placement-slots").innerHTML="";
   for(const fixture of view.querySelectorAll("[aria-pressed][data-fixture]"))fixture.removeAttribute("aria-pressed");
  }
  camera(true);renderEditor();drawPlayer();
 }
 function walkTo(point,task=null){
  const f=getFarm();stopWalk();closeContext();clearNotice();
  if(blocked(f,position.x,position.y))position=entrance();
  const target=task?point:walkable(f,point),next=target&&pathTo(f,position,target);
  if(!next){drawPlayer();showNotice("Choose a clear aisle.");return;}
  route=next;intent=task;wake();
 }
 function walkTarget(action,value,compartment){
  const f=getFarm(),index=Number(value);
  if(action==="walk-truck")return walkTo({x:truck.x+12,y:truck.y+65},{kind:"truck",index:Number.isInteger(index)?index:0});
  if(action==="walk-bay")return walkTo({x:bay.x,y:bay.y+55},{kind:"bay",index:Number.isInteger(index)?index:0});
  if(action==="walk-shelf"){const pt=shelfPoints(f)[index];if(pt)return walkTo({x:pt.x,y:footing(pt)+22},{kind:"shelf",index,compartment});}
  if(action==="walk-till"){const pt=tillPoints(f)[index];if(pt)return walkTo({x:pt.x,y:pt.y+50},{kind:"till",index});}
  if(action==="walk-storage"){const [type,index]=value.split(":");const pt=storagePoint(f,type,Number(index));if(pt)return walkTo(pt,{kind:"storage",type});}
  if(action==="walk-build"){const pt=buildPoint(f);return walkTo({x:pt.x,y:pt.y-24},{kind:"build"});}
  if(action==="walk-desk"){const pt=deskPoint(f);return walkTo({x:pt.x,y:pt.y+48},{kind:"desk"});}
 }
 function arrived(task){
  const f=getFarm(),box=carried(f);let r;
  if(task.kind==="truck"&&!box&&boxesAt(f,"truck").length)r=G.handleBox(f,"unload",task.index);
  if(task.kind==="bay"){
   if(box)r=G.handleBox(f,"drop");
   else if(boxesAt(f,"bay").length)r=G.handleBox(f,"pick",task.index);
  }
  if(task.kind==="shelf"&&box?.stage==="carried")r=G.handleBox(f,"stock",{index:task.index,compartment:task.compartment});
  if(task.kind==="storage"&&box?.stage==="carried")r=G.handleBox(f,"store",task.type);
  if(r){changed(r);if(r.ok)return;showNotice(r.message);}
  context=task;showContext();updateInteraction();
 }
 function closeContext(){context=null;scene.querySelector(".g-context").hidden=true;}
 function tillCustomer(f,index){
  const tills=tillPoints(f).length;
  return f.grocery.queue.find((q,i)=>i%tills===index&&q.ready&&actors.get(q.id)&&!actors.get(q.id).route.length);
 }
 function showContext(){
  if(!context||scene.hidden)return;
  const f=getFarm(),g=f.grocery,panel=scene.querySelector(".g-context");let html="",title="";
  if(context.kind==="till"){const q=tillCustomer(f,context.index);panel.dataset.checkoutKey=q?q.id+":"+q.scanned:"none";title="Checkout";html=checkout(f,q);}
  if(context.kind==="shelf"){
   const index=context.index,s=g.shelves[index],slots=G.displaySlots(f,index),selected=context.compartment===undefined?null:slots[context.compartment];
   title=selected?(selected.qty?name(selected.id):"Empty compartment"):s.qty?"Display compartments":"Empty display";
   const options=catalogue(f).filter(id=>G.fits(s.type,id));
   html='<div class="g-compartment-list">'+slots.map((c,i)=>'<div><strong>Compartment '+(i+1)+'</strong><span>'+esc(c.qty?name(c.id):"Empty")+' · '+c.qty+'/'+c.capacity+'</span></div>').join("")+'</div>';
   const active=selected||(!s.compartments&&s.id?{id:s.id,qty:s.qty}:null);
   if(active?.id&&active.qty)html+='<form data-g-form="pricing"><input type="hidden" name="id" value="'+esc(active.id)+'"><label>Price <input name="price" type="number" min="1" max="1000000" value="'+(g.prices[active.id]||unit(active.id))+'" required></label><label>Discount % <input name="discount" type="number" min="0" max="80" value="'+(g.discounts[active.id]||0)+'"></label><button>Save price</button></form>';
   if((selected?!selected.qty:!s.qty)&&options.length)html+=`<form data-g-form="assignment" data-index="${index}" data-compartment="${context.compartment??""}"><label>Product <select name="id">${options.map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("")}</select></label><button>Assign ${selected?"compartment":"display"}</button></form>`;
  }
  if(context.kind==="storage"){
   const info=G.storageInfo(f,context.type),n=value=>value.toLocaleString();
   title=G.BUILDS[context.type].name;
   const stock=list=>list.map(([id,qty])=>'<div class="g-row">'+picture(id)+'<span>'+esc(name(id))+' × '+n(qty)+'</span></div>').join("")||"<p>Empty.</p>";
   html='<p>Level '+info.level+' · '+n(info.used)+' / '+n(info.capacity)+' units</p>'+
    '<p>Shared backroom '+n(info.shared)+' / '+n(info.base)+(info.overflow?' · '+n(info.overflow)+' compatible units in backroom':'')+'</p>'+
    (info.next?btn("storage-upgrade","Upgrade to level "+info.next.level+" · "+n(info.next.capacity)+" places · "+n(info.next.price)+" gold",context.type,!rules.affordability(f,info.next.price).ok):'<p>Maximum capacity.</p>')+
    (context.type==="chill"?'<h3>Refrigerated</h3>'+stock(info.contents.filter(([id])=>!G.fits("freezer",id)))+
     '<h3>Frozen</h3>'+stock(info.contents.filter(([id])=>G.fits("freezer",id))):'<h3>Dry goods and Bakery stock</h3>'+stock(info.contents));
  }
  if(context.kind==="bay"||context.kind==="truck"){
   title="Receiving";
   const choices=G.deliveryChoices(f);
   const sources={"baked":"Bakery","reserve":"Farm Reserve","juice-finished":"Juicery","market":"Market","pantry":"Pantry","logistics-warehouse":"Warehouse"};
   const groupedChoices=Object.entries(sources).map(([source,label])=>{
    const rows=choices.filter(row=>row.from===source).sort((a,b)=>name(a.id).localeCompare(name(b.id)));
    return rows.length?'<optgroup label="'+esc(label)+'">'+rows.map(row=>'<option value="'+esc(row.from+"|"+row.id)+'">'+esc(name(row.id)+" · "+row.count)+'</option>').join("")+'</optgroup>':"";
   }).join("");
   const deliveries=deliveryList(f);
   html='<p class="g-supply">'+esc(supplySummary(f,choices))+'</p>'+(choices.length?'<label>Product <select id="g-delivery">'+groupedChoices+'</select></label>'+btn("dispatch","Request delivery"):'<p>No unreserved farm stock available. Produce goods or review stock reservations.</p>')+'<h3>Delivery requests</h3><div class="g-deliveries">'+deliveries+'</div><p>Deliveries require the Dispatch Office and a hired tractor contractor.</p>';
  }
  if(context.kind==="build"){
   title="Build equipment";html=Object.entries(G.BUILDS).filter(([id])=>!["dry","chill"].includes(id)||!g.equipment[id]).map(([id,item])=>btn("build",item.name+" · "+item.cost+" gold",id,!rules.affordability(f,item.cost).ok)).join("");
  }
  if(context.kind==="desk"){title="Staff desk";html=btn("staff","Manage staff & training");}
  if(context.kind==="help"){
   title="Grocery controls";
   html="<p>Tap where you want to walk, or drag on the floor to steer. Tap a fixture to walk to it and use it.</p><p>To restock, collect a box from receiving and tap a compatible shelf.</p>";
  }
  panel.hidden=false;panel.innerHTML='<div class="g-context-head"><strong>'+esc(title)+'</strong>'+btn("dismiss","×")+'</div>'+html;
 }
 function checkout(f,q){
  const g=f.grocery;if(!q)return "<p>No customers waiting. The next shopper will arrive during opening hours.</p>";
  const rows=Object.entries(q.basket),total=rows.reduce((n,[id,qty])=>n+q.quote[id]*qty,0);
  return `<section class="g-panel"><h3>Customer ${q.id} · ${g.queue.length} waiting</h3>
  ${rows.map(([id,qty],i)=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} × ${qty}</span>${i<q.scanned?"✓":btn("scan","Scan",q.id,i!==q.scanned)}</div>`).join("")}
  <p>Scanned total · ${rows.slice(0,q.scanned).reduce((n,[id,qty])=>n+q.quote[id]*qty,0)} / ${total} gold</p>
  ${btn("pay","Accept payment",q.id,q.scanned<rows.length)}</section>`;
 }
 function dashboard(f){
  const g=f.grocery,s=g.stats,t=G.tier(f),sum=g.shelves.reduce((n,x)=>n+x.qty,0),choices=G.deliveryChoices(f);
  const ids=[...new Set([...catalogue(f),...Object.keys(s.demand),...Object.keys(s.sold),...f.logistics.groceryOrders.filter(o=>o.status!=="delivered").map(o=>o.product)])];
  const arriving=new Map(),display=G.displayTotals(f),sources=new Map();
  for(const box of G.allBoxes(f))arriving.set(box.id,(arriving.get(box.id)||0)+G.boxCount(f,box));
  for(const order of f.logistics.groceryOrders)if(order.status!=="delivered")arriving.set(order.product,(arriving.get(order.product)||0)+order.qty);
  for(const choice of choices)if(!sources.has(choice.id))sources.set(choice.id,choice);
  const rows=ids.map(id=>{
   const displayed=display.count(id),stored=rules.production.stockBalance(f,"grocery-backroom",id).total;
   const incoming=arriving.get(id)||0;
   const sold=s.sold[id]||0,lost=s.demand[id]||0,offered=s.offered?.[id]||0,compatible=display.room(id)>0;
   const status=[lost?"Unmet demand":"",!displayed?"Out of stock":"",incoming?"Awaiting delivery":"",stored&&!displayed?"In storage, not displayed":"",!compatible&&!displayed?"No compatible display space":"",displayed&&offered>=5&&!lost&&sold/offered<.2?"Slow seller":""].filter(Boolean).join(" · ")||"Available / gathering sales history";
   const source=sources.get(id);
   return {id,displayed,stored,incoming,sold,lost,offered,status,source};
  }).sort((a,b)=>b.lost-a.lost||b.sold-a.sold||name(a.id).localeCompare(name(b.id)));
  return `<div class="g-metrics">${[["Revenue",s.revenue],["Units sold",s.units],["Customers",s.customers],["Lost units",s.lost],["Shelf utilisation",Math.round(sum/(Math.max(1,g.shelves.length)*t.capacity)*100)+"%"],["Operating expenses",s.expenses],["Net operating profit",s.revenue-s.expenses]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div>
  <p>${esc(supplySummary(f,choices))}</p>
  <h3>Unmet demand &amp; product performance</h3><p>Products with unavailable stock are not classified as slow sellers. Sales per availability opportunity uses today's customer visits when stock was offered.</p>
  <div class="g-performance">${rows.map(r=>`<article><strong>${esc(name(r.id))}</strong><p>${esc(r.status)}</p><dl><div><dt>Sold</dt><dd>${r.sold}</dd></div><div><dt>Unmet</dt><dd>${r.lost}</dd></div><div><dt>Displayed</dt><dd>${r.displayed}</dd></div><div><dt>Stored</dt><dd>${r.stored}</dd></div><div><dt>Incoming</dt><dd>${r.incoming}</dd></div><div><dt>Sold / visit</dt><dd>${r.offered?(r.sold/r.offered).toFixed(2):"—"}</dd></div></dl>${r.source?btn("replenish","Request stock",r.source.from+"|"+r.id):"<small>No unreserved source stock. Check production or incoming deliveries.</small>"}</article>`).join("")||"<p>None yet.</p>"}</div>
  <h3>Delivery queue</h3><div class="g-performance">${f.logistics.groceryOrders.map(o=>`<article><strong>#${o.id} · ${esc(name(o.product))}</strong><p>${o.qty} units · ${esc(o.status)} · ${esc(o.requester)}</p></article>`).join("")||"<p>No requests yet.</p>"}</div>`;
 }
 function settings(f,mode){
  const g=f.grocery;
  if(mode==="upgrades"){
   const next=G.UPGRADES[g.level],hours=rules.operations.hoursQuote(f,"grocery");
   return `<p>Current · ${esc(G.tier(f).name)} · ${g.shelves.length} shelves · ${g.shelves.filter(s=>s.type==="cold").length} refrigerated · ${G.tier(f).counters} counters</p>
   ${next?`<p>Next · ${esc(next.name)} · ${next.shelves} shelves · ${next.capacity} units per shelf · ${next.cold} refrigerated · ${next.counters} counters · ${next.price} gold · ${next.beds} beds required</p>${btn("upgrade","Purchase upgrade","",f.unlocked<next.beds||!rules.affordability(f,next.price).ok)}`:"<p>Maximum expansion reached.</p>"}
   <p>Opening hours · ${esc(rules.operations.opening(f,"grocery").label)}</p>${hours?`<p>Next hours · ${esc(hours.label)} · ${hours.price} gold · ${esc(hours.blockers.join(" · "))}</p>${btn("hours","Upgrade hours","",Boolean(hours.blockers.length)||!rules.affordability(f,hours.price).ok)}`:""}
   <p>Replenishment level · ${g.automation} / 2</p>
   ${g.automation<2?btn("automation","Upgrade replenishment · "+[4500,11000][g.automation]+" gold","",!rules.affordability(f,[4500,11000][g.automation]).ok):""}
   <p>Automatic replenishment · ${g.auto?"On":"Off"}</p><form data-g-form="auto"><label>Low-stock threshold <input name="threshold" type="number" min="1" max="48" value="${g.threshold}"></label>
   <label><input name="enabled" type="checkbox" ${g.auto?"checked":""}> Enable replenishment</label><button ${g.automation?"":"disabled"}>Save</button></form>
   <p>Checkout efficiency increases with each store expansion.</p>`;
  }
  const ids=catalogue(f);
  if(mode==="pricing")return `<form data-g-form="pricing"><label>Product <select name="id">${ids.map(id=>`<option value="${esc(id)}">${esc(name(id))} · recommended ${unit(id)}</option>`).join("")}</select></label>
   <label>Price <input name="price" type="number" min="1" max="1000000" required placeholder="Gold"></label>
   <label>Discount % <input name="discount" type="number" min="0" max="80" value="0" required></label><button>Save price</button></form>
   <form data-g-form="bulk"><label>All assigned shelves · percent of recommended price <input name="percent" type="number" min="20" max="300" value="100" required></label><button>Apply bulk prices</button></form>
   ${[...new Set(g.shelves.flatMap((s,i)=>Object.keys(G.productsOn(f,i))))].map(id=>`<p>${esc(name(id))} · ${G.price(f,id)} gold</p>`).join("")}`;
  return `<p>Protect pantry ingredients before routing factory output to the delivery bay.</p>
   <form data-g-form="routing"><label>Product <select name="id">${ids.filter(id=>!rules.production.isConfectionery(id)).map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("")}</select></label>
   <label>Grocery share of split output % <input name="share" type="number" min="0" max="100" value="50" required></label>
   <label>Minimum pantry reserve <input name="reserve" type="number" min="0" max="1000000000" value="12" required></label><button>Save routing</button></form>
   ${Object.keys(g.routing).filter(id=>!rules.production.isConfectionery(id)).map(id=>`<p>${esc(name(id))} · ${g.routing[id]}% grocery · reserve ${g.reserves[id]??0}</p>`).join("")}
   <h3>Manual pantry transfers</h3>${Object.keys(f.bakery.pantry).filter(id=>rules.production.isConfectionery(id)).concat(rules.artisan.lots(f,"pantry").map(l=>l.id).filter(id=>rules.production.isConfectionery(id))).filter((id,i,a)=>a.indexOf(id)===i).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"pantry")} available</span>${btn("receive-pantry","Request pantry delivery",id)}</div>`).join("")||"<p>No confectionery stock in the pantry.</p>"}
   <h3>Delivery bay</h3>${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"market")} available</span>${btn("receive","Request delivery",id)}${btn("legacy","Wholesale 12",id)}</div>`).join("")||"<p>No processed stock in the delivery bay.</p>"}`;
 }
 let shelfNodes=[],managementMarkup="";
 function render(){
  if(document.hidden||scene.hidden&&!dialog.open)return;
  const f=getFarm(),g=f.grocery,next=G.UPGRADES[g.level];
  if(!scene.hidden){
   updateHUD();
   const nextSignature=JSON.stringify([g.level,g.equipment,g.shelves.map(s=>s.type),g.layout]);
   if(nextSignature!==signature){
    signature=nextSignature;plan=G.floor(f);lastStaffSync=-Infinity;const world=scene.querySelector(".g-walk-world");
    world.style.width=plan.width+"px";world.style.height=plan.height+"px";
    route=[];intent=null;context=null;scene.querySelector(".g-context").hidden=true;
    if(blocked(f,position.x,position.y))position=entrance();
    actors.clear();
    world.innerHTML=worldMarkup(f,visibleStock(f));
    shelfNodes=[...world.querySelectorAll(".g-world-shelf")];
    lastTruck=false;
    // Newly built obstacles invalidate existing paths. Cargo remains in the ledger.
    for(const a of employees.values()){releaseJob(a);if(blocked(f,a.position.x,a.position.y))a.position=entrance(f);}
    drawPlayer(route.length>0);renderEditor();
   }
   updateShelves(f,visibleStock(f));
   for(const [stage,action,selector] of [["truck","walk-truck",".g-truck-boxes"],["bay","walk-bay",".g-bay-boxes"]]){
    const boxes=boxesAt(f,stage),node=scene.querySelector('button[data-g-action="'+action+'"]'),key=JSON.stringify(boxes.map(b=>[b.id,G.boxCount(f,b)]));
    if(node&&node.dataset.boxKey!==key){
     node.dataset.boxKey=key;node.querySelector(selector).innerHTML=boxes.slice(0,4).map((box,i)=>boxArt(f,box,'data-g-action="'+action+'" data-value="'+i+'"')).join("");
     node.querySelector(".g-world-tag").textContent=boxes.length?boxes.length+(boxes.length===1?" box":" boxes"):stage==="truck"?"Delivery":"0 boxes";
    }
   }
   const truckNode=scene.querySelector(".g-truck"),truckHere=!!boxesAt(f,"truck").length;
   if(truckNode&&truckHere!==lastTruck){
    if(truckHere)unloadAt=performance.now()+1000;
    truckNode.classList.toggle("arrived",truckHere);truckNode.classList.toggle("parked",!truckHere);
    truckNode.classList.toggle("arriving",truckHere);truckNode.classList.toggle("leaving",!truckHere);lastTruck=truckHere;
   }
   ensureActors(f);drawEmployees();drawPlayer(route.length>0);updateInteraction();
   if(context?.kind==="truck"||context?.kind==="bay"){
    const status=scene.querySelector(".g-supply");
    if(status){
     const summary=supplySummary(f);
     if(status.textContent!==summary)status.textContent=summary;
     const list=scene.querySelector(".g-deliveries"),html=deliveryList(f);
     if(list.innerHTML!==html)list.innerHTML=html;
    }
   }
   if(context?.kind==="till"){const q=tillCustomer(f,context.index),panel=scene.querySelector(".g-context"),key=q?q.id+":"+q.scanned:"none";if(panel.dataset.checkoutKey!==key)showContext();}
  }
  if(!dialog.open)return;
  if(dialog.contains(document.activeElement)&&document.activeElement.matches("input,select"))return;
  const tabs=["dashboard","pricing","routing","upgrades"];
  const previousScroll=dialog.querySelector(".g-body")?.scrollTop||0;
  const markup=`<header class="sunpatch-dialog-bar"><h2>${g.level?"Store management":"Grocery Store"}</h2>${btn("close","Close")}</header>
   <div class="g-body">${managementMessage?`<p class="g-management-message" role="status">${esc(managementMessage)}</p>`:""}${!g.level?`<h3>Build the village grocery</h3><p>${next.price} gold · ${next.beds} beds required. Processed goods can still be sold wholesale below.</p>
    ${btn("buy","Purchase Grocery Store","",f.unlocked<next.beds||!rules.affordability(f,next.price).ok)}
    ${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))}</span>${btn("legacy","Wholesale 12",id)}</div>`).join("")}
    ${[...new Set([...Object.keys(f.bakery.pantry),...rules.artisan.lots(f,"pantry").map(l=>l.id)])].filter(id=>rules.production.isConfectionery(id)).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · Pantry</span>${btn("legacy-pantry","Wholesale 12",id)}</div>`).join("")}`:
    `<nav class="g-tabs">${tabs.map(x=>btn("tab",x[0].toUpperCase()+x.slice(1),x,tab===x)).join("")}${btn("staff","Staff & training")}${btn("layout","Edit layout")}${btn("help","Help")}</nav>
    ${tab==="dashboard"?dashboard(f):settings(f,tab)}`}</div>`;
  if(markup===managementMarkup)return;
  managementMarkup=markup;
  root.SunpatchPolish.replaceDialogContent(dialog,markup);
  const body=dialog.querySelector(".g-body");if(body)body.scrollTop=previousScroll;
 }
 function changed(result){if(result?.ok!==false)onChange({});render();if(context)showContext();}
 function enter(){
  if(dialog.open)dialog.close();
  scene.hidden=false;document.body.classList.add("grocery-playing");signature="";context=null;
  plan=G.floor(getFarm());const entry=typeof entrance==="function"?entrance(getFarm()):{x:plan.width-58,y:plan.height-78};position=blocked(getFarm(),entry.x,entry.y)?{x:plan.width-58,y:plan.height-78}:entry;camX=null;camY=null;lastTruck=false;lastStaffSync=-Infinity;render();syncEmployees();
 }
 function exit(){
  if(edit)setLayout(false);
  halt();closeContext();scene.hidden=true;document.body.classList.remove("grocery-playing");
  signature="";shelfNodes=[];scene.querySelector(".g-walk-world").replaceChildren();
  if(dialog.open)dialog.close();
 }
 function click(e){
  if(ignoreClick&&e.detail&&view.contains(e.target)){ignoreClick=false;return;}
  const el=e.target.closest("[data-g-action]");
  if(edit&&view.contains(e.target)){
   if(el?.dataset.gAction==="place-fixture"){
    const [row,col]=el.dataset.value.split(":").map(Number),spot=plan.slots.find(spot=>spot.row===row&&spot.col===col);
    if(acceptsPlacement(spot))placeFixture(spot);
   }else if(el?.dataset.fixture)selectFixture(el.dataset.fixture);
   return;
  }
  if(!el){
   if(view.contains(e.target)&&!scene.hidden)walkTo(worldPoint(e.clientX,e.clientY));
   return;
  }
  const action=el.dataset.gAction,v=el.dataset.value,f=getFarm();
  if(action==="exit"){exit();return;}
  if(action==="layout"){setLayout(true);return;}
  if(action==="finish-layout"){setLayout(false);return;}
  if(action==="quote-removal"||action==="cancel-removal"){edit.confirm=action==="quote-removal";renderEditor();return;}
  if(action==="confirm-removal"){
   const result=G.removeEquipment(f,edit.selected);
   if(result.ok){edit.selected=null;onChange({});render();syncEmployees();}
   else showNotice(result.message);
   edit.confirm=false;renderEditor();return;
  }
  if(action==="help"){
   if(dialog.open)dialog.close();context={kind:"help"};showContext();return;
  }
  if(action==="dismiss"){closeContext();return;}
  if(action==="manage"){stopWalk();closeContext();tab="dashboard";if(!dialog.open)dialog.showModal();render();return;}
  if(action==="close"){dialog.close();return;}
  if(action==="staff"){exit();onStaff();return;}
  if(action==="tab"){tab=v;managementMessage="";const body=dialog.querySelector(".g-body");if(body)body.scrollTop=0;render();return;}
  if(action.startsWith("walk-")){const hit=e.target.closest("[data-compartment]");walkTarget(action,v,hit?Number(hit.dataset.compartment):undefined);return;}
  let r;
  if(action==="buy"){r=G.buy(f);if(r.ok){enter();onChange({});return;}}
  if(action==="dispatch"){const [from,id]=(scene.querySelector("#g-delivery")?.value||"").split("|");r=G.dispatch(f,id,from,true);if(r.ok)closeContext();}
  if(action==="replenish"){const [from,id]=v.split("|");r=G.dispatch(f,id,from,true);managementMessage=r.message;}
  if(action==="storage-upgrade")r=G.upgradeStorage(f,v);
  if(action==="build")r=G.build(f,v);
  if(action==="upgrade")r=G.buy(f,true);
  if(action==="receive"){r=G.dispatch(f,v,"market",true);if(r.ok)dialog.close();}
  if(action==="receive-pantry"){r=G.dispatch(f,v,"pantry",true);if(r.ok)dialog.close();}
  if(action==="legacy")r=G.legacySell(f,v,12);
  if(action==="legacy-pantry")r=G.legacySell(f,v,12,"pantry");
  if(action==="scan"&&context?.kind==="till"&&tillCustomer(f,context.index)?.id===Number(v))r=G.scan(f,Number(v));
  if(action==="pay"&&context?.kind==="till"&&tillCustomer(f,context.index)?.id===Number(v))r=G.pay(f,Number(v));
  if(action==="automation")r=G.upgradeAutomation(f);
  if(action==="hours")r=rules.operations.upgradeHours(f,"grocery");
  if(r){if(dialog.open)managementMessage=r.message||"";changed(r);if(r.ok===false&&!dialog.open)showNotice(r.message);}
 }
 scene.addEventListener("click",click);dialog.addEventListener("click",click);
 function submit(e){
  const form=e.target;if(!form.dataset.gForm)return;e.preventDefault();
  const f=getFarm(),d=new FormData(form),mode=form.dataset.gForm;let r;
  if(mode==="assignment")r=G.assign(f,Number(form.dataset.index),d.get("id"),form.dataset.compartment?Number(form.dataset.compartment):undefined);
  if(mode==="auto"){f.grocery.threshold=Number(d.get("threshold"));f.grocery.auto=d.has("enabled");r={message:"Replenishment settings saved."};}
  if(mode==="pricing"){const id=d.get("id");r=G.configure(f,id,"prices",Number(d.get("price")));if(r.ok)r=G.configure(f,id,"discounts",Number(d.get("discount")));}
  if(mode==="routing"){const id=d.get("id");r=G.configure(f,id,"routing",Number(d.get("share")));if(r.ok)r=G.configure(f,id,"reserves",Number(d.get("reserve")));}
  if(mode==="bulk"){for(const id of new Set(f.grocery.shelves.flatMap((s,i)=>G.displaySlots(f,i).map(c=>c.id)).filter(Boolean)))G.configure(f,id,"prices",Math.max(1,Math.round(unit(id)*Number(d.get("percent"))/100)));r={message:"Shelf prices updated."};}
  if(r){document.activeElement?.blur();changed(r);if(r.ok===false)showNotice(r.message);}
 }
 scene.addEventListener("submit",submit);dialog.addEventListener("submit",submit);
 window.addEventListener("resize",()=>{if(!scene.hidden)camera(true);});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!scene.hidden&&!dialog.open){e.preventDefault();if(edit)setLayout(false);else if(context)closeContext();else exit();}});
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden){
   halt();
   for(const selector of [".g-shoppers",".g-employees"])scene.querySelector(selector)?.replaceChildren();
  }else if(!scene.hidden){render();syncEmployees();}
 });
 dialog.addEventListener("close",()=>{
  if(dialog.open)return;
  managementMarkup="";
  dialog.querySelector(".g-body")?.replaceChildren();
 });
 function open(){if(getFarm().grocery.level){enter();return;}if(!dialog.open)dialog.showModal();render();}
 return {open,close:exit,isOpen:()=>!scene.hidden||dialog.open,active:()=>!scene.hidden&&!document.hidden,render,updateHUD,syncEmployees};
}
root.SunpatchGroceryUI={mount};
})(window);

