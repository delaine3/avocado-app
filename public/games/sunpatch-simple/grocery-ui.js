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
  const tile=root.SunpatchCreameryCatalog?.tile(id);
  if(tile)return `<span class="g-food g-tile" style="background-image:url('${esc(tile.sheet)}');background-position:${tile.index%3*50}% ${Math.floor(tile.index/3)*50}%"></span>`;
  const confection=Object.hasOwn(root.SunpatchConfectionery?.FAMILIES||{},id)||id==="chocolate";
  const src=root.SunpatchBakeryArt?.pastry(id)||(confection?root.SunpatchConfectioneryArt?.stockIcon?.(id):"");
  if(src)return `<img class="g-food" data-product-name="${esc(name(id))}" src="${esc(src)}" alt="" loading="lazy">`;
  const fallback=root.SunpatchBakeryArt?.fallback(id)||((["flour","sugar","cornmeal","chocolate","blueberryPie","celebrationCake","cornbread","pineappleCreamCake"].includes(id)||Object.hasOwn(root.SunpatchJuicery?.PRODUCTS||{},id))?"/games/sunpatch-simple/sprites/estate-icons/"+id+(id==="chocolate"?".svg":".webp"):"");
  if(fallback)return `<img class="g-food" data-product-name="${esc(name(id))}" src="${esc(fallback)}" alt="" loading="lazy">`;
  const icon=rules.production.product(id)?.icon||root.SunpatchBakery?.RECIPES[id]?.icon;
  return `<span class="g-food g-emoji" title="${esc(name(id))}" aria-label="${esc(name(id))}">${esc(icon||name(id).split(/\s+/).map(w=>w[0]).join("").slice(0,4))}</span>`;
 }
 function catalogue(f){
  return [...new Set([...Object.keys(f.market.stock),...Object.keys(f.bakery.pantry),...Object.keys(f.bakery.products),
   ...Object.keys(f.juicery.finished),...Object.keys(f.grocery.backroom),...f.grocery.shelves.map(s=>s.id),
   ...Object.keys(root.SunpatchConfectionery?.FAMILIES||{}).filter(id=>root.SunpatchConfectionery.unlocked(f,id)),
   ...Object.keys(root.SunpatchBakery.RECIPES).filter(id=>f.bakery.licenses[id]),
   ...Object.keys(root.SunpatchBakery.PROCESSING).filter(id=>root.SunpatchBakery.FACILITIES[root.SunpatchBakery.PROCESSING[id].facility]&&f.bakery.factories[root.SunpatchBakery.PROCESSING[id].facility]?.tier),
   ...Object.keys(root.SunpatchJuicery.PRODUCTS).filter(id=>f.juicery.tier)
  ])].filter(G.processed).sort((a,b)=>name(a).localeCompare(name(b)));
 }
 // A dedicated world surface, separate from the optional management dialog.
 const scene=document.createElement("section");
 scene.className="grocery-dialog grocery-scene";scene.hidden=true;scene.setAttribute("aria-label","Grocery Store gameplay");
 scene.innerHTML='<div class="g-camera"><div class="g-walk-world" aria-label="Sunpatch Grocery walkable floor"></div></div><div class="g-hud"><button type="button" data-g-action="exit">← Farm</button><span class="g-hud-gold"><img src="/games/sunpatch-simple/sprites/gold_coin.webp" alt="Gold"> <b></b></span><span class="g-hud-time"></span><span class="g-hud-carry"></span><button type="button" data-g-action="manage">Manage</button></div><div class="g-walk-instructions" role="status"></div><div class="g-joystick" role="group" aria-label="Hold and drag to walk"><div class="g-joystick-knob"></div></div><button class="g-interact" type="button" data-g-action="interact" hidden></button><div class="g-context" hidden></div>';
 document.body.append(scene);
 // Missing or failed artwork remains identifiable on every surface.
 const imageFallback=e=>{const img=e.target;if(!(img instanceof HTMLImageElement)||!img.classList.contains("g-food"))return;
  const replacement=document.createElement("span");replacement.className="g-food g-emoji";replacement.textContent=img.dataset.productName||"📦";img.replaceWith(replacement);};
 scene.addEventListener("error",imageFallback,true);dialog.addEventListener("error",imageFallback,true);

 let position={x:385,y:440},facing="front",flipped=false,route=[],intent=null,timer=0,stepTime=0,lastFrame=0,signature="",lastTruck=false,context=null;
 let lastStaffSync=-Infinity;
 let zoomFactor=1,camX=null,camY=null,stick=null,skipClickUntil=0,pinch=null;
 const touches=new Map(),joystick=scene.querySelector(".g-joystick"),knob=scene.querySelector(".g-joystick-knob"),interact=scene.querySelector(".g-interact");
 const employees=new Map(),actors=new Map(),width=1080,truck={x:108,y:335},bay={x:320,y:330};
 const furniture={
  ambient:{sprite:"shelf",width:112,height:141,half:58,back:20,rows:[[33,35,53,12,3],[33,51,53,12,3],[33,67,53,12,3],[33,84,53,12,3]]},
  cold:{sprite:"refrigerator",width:85,height:129,half:47,back:18,rows:[[36,39,48,6,4],[36,53,48,6,4],[36,67,48,6,4]]},
  freezer:{sprite:"freezer",width:142,height:108,half:72,back:31,rows:[[26,23,53,-13,6],[13,33,62,-18,6]]},
  bakery:{sprite:"display",width:144,height:116,half:73,back:24,rows:[[16,24,54,-11,6],[14,38,54,-11,6]]},
  till:{sprite:"checkout",width:122,height:78,half:63,back:28}
 };
 const footing=pt=>pt.y+34;
 const furnitureStyle=(pt,item)=>at(pt.x,footing(pt))+";width:"+item.width+"px;height:"+item.height+"px;z-index:"+(3+footing(pt));
 const furnitureArt=item=>'<img class="g-furniture-art" src="/games/sunpatch-simple/sprites/grocery/'+item.sprite+'.webp" alt="" draggable="false">';
 function shelfStock(s,qty){
  const rows=furniture[s.type].rows;
  let count=Math.min(12,qty);
  return rows.slice().reverse().map(([x,y,spread,rise,slots])=>{
   const fill=Array.from({length:Math.min(count,slots)},(_,i)=>{
    const offset=i/(slots-1);
    return '<span class="g-stock-slot" style="left:'+(x+spread*offset)+'%;top:'+(y-rise*offset)+'%">'+picture(s.id)+'</span>';
   }).join("");
   count=Math.max(0,count-slots);
   return fill;
  }).join("");
 }
 const aislePitch=152;
 const shelfPoints=f=>f.grocery.shelves.map((s,i)=>({x:475+(i%3)*182,y:172+Math.floor(i/3)*aislePitch}));
 const heightFor=f=>Math.max(700,Math.ceil(f.grocery.shelves.length/3)*aislePitch+350);
 const tillPoints=f=>Array.from({length:G.tier(f).counters},(_,i)=>({x:460+i*158,y:heightFor(f)-115}));
 const storePoints=f=>[{x:330,y:115,type:"dry"},{x:330,y:215,type:"chill"}].filter(p=>f.grocery.equipment?.[p.type]);
 const buildPoint=f=>({x:970,y:heightFor(f)-255});
 const deskPoint=f=>({x:320,y:heightFor(f)-120});
 const entrance=f=>({x:1000,y:heightFor(f)-30});
 const at=(x,y)=>"left:"+x+"px;top:"+y+"px";
 const boxArt=(f,box,extra="")=>box?'<span class="g-crate" '+extra+'>'+picture(box.id)+'<b>'+G.boxCount(f,box)+'</b></span>':"";
 function inbound(f){
  return incoming(f)?f.logistics.groceryOrders.find(o=>o.status==="in-transit"):null;
 }
 function truckArt(f,boxes){
  if(boxes.length)return boxes.slice(0,4).map((box,i)=>boxArt(f,box,'data-g-action="walk-truck" data-value="'+i+'"')).join("");
  const order=inbound(f);if(!order)return "";
  return '<span class="g-crate">'+picture(order.product)+'<b>'+order.qty+'</b></span>';
 }

 const incoming=f=>f.operations.driver.groceryRoute&&f.operations.driver.phase==="hauling";
 const carried=f=>f.grocery.box&&["unloaded","carried"].includes(f.grocery.box.stage)?f.grocery.box:null;
 const boxesAt=(f,stage)=>G.freeBoxes(f,stage);
 function status(f){
  const box=carried(f);
  if(box)return box.stage==="unloaded"?"Carry the box to the receiving bay.":"Carry the box to a shelf or storage room.";
  if(boxesAt(f,"truck").length)return "Walk to the delivery vehicle to unload.";
  if(boxesAt(f,"bay").length)return "Walk to receiving to collect a box.";
  if(f.grocery.queue.some(q=>q.ready))return "Customers are waiting at checkout.";
  return "Drag the joystick or tap to walk.";
 }
 function updateHUD(){
  if(scene.hidden)return;
  const f=getFarm(),box=carried(f);
  const set=(selector,v)=>{const n=scene.querySelector(selector);if(n.textContent!==v)n.textContent=v;};
  set(".g-hud-gold b",f.coins.toLocaleString());
  set(".g-hud-time",rules.operations.clock?.(f)?.text||"");
  set(".g-hud-carry",box?name(box.id)+" × "+G.boxCount(f,box):"Hands free");
 }
 function visibleQty(f,s){
  const picked=f.grocery.queue.reduce((n,q)=>n+(actors.get(q.id)?.collected.includes(s.id)?q.basket[s.id]||0:0),0);
  return Math.max(0,s.qty-picked);
 }
 function updateShelfDisplay(f,id,slot){
  const index=slot??f.grocery.shelves.findIndex(s=>s.id===id);if(index<0)return;
  const s=f.grocery.shelves[index],node=scene.querySelector('[data-g-action="walk-shelf"][data-value="'+index+'"]');if(!node)return;
  const qty=visibleQty(f,s);node.dataset.stockKey=s.id+":"+qty;node.querySelector(".g-shelf-stock").innerHTML=shelfStock(s,qty);
  node.querySelector(".g-shelf-foot").textContent=qty+"/"+G.tier(f).capacity;
 }
 function workingStaff(f){
  const points=tillPoints(f).map((pt,i)=>({id:"groceryCashier"+(i?i+1:""),x:pt.x,y:pt.y+44,index:i}));
  points.push({id:"groceryStocker",x:390,y:268},{id:"groceryClerk",x:bay.x-55,y:bay.y+55},{id:"groceryManager",x:320,y:heightFor(f)-72});
  return points.filter(pt=>!f.business?.suspended?.grocery&&root.SunpatchBakery.staffStatus(f,pt.id)==="working").map(pt=>({...pt,name:rules.operations.employeeName(f,"bakery:"+pt.id,root.SunpatchBakery.STAFF[pt.id].name,true)}));
 }
 const bayPoint={x:bay.x,y:bay.y+55},truckPoint={x:truck.x+12,y:truck.y+65};
 const shelfPoint=(f,i)=>{const pt=shelfPoints(f)[i];return pt&&{x:pt.x,y:footing(pt)+22};};
 const storagePoint=(f,type)=>{const pt=storePoints(f).find(p=>p.type===type);return pt&&{x:pt.x,y:pt.y+55};};
 function wake(){if(!timer&&!scene.hidden&&!document.hidden){lastFrame=performance.now();timer=setTimeout(advance,32);}}
 function go(f,a,point){
  if(!point)return false;
  const next=pathTo(f,a.position,point);if(!next)return false;
  a.route=next;return true;
 }
 function releaseJob(a){G.workerRelease(a.job?.box,a.id);a.job=null;a.route=[];a.wait=0;}
 function targetShelf(f,id){
  const shelves=f.grocery.shelves,match=shelves.findIndex(s=>s.id===id);
  const i=match>=0?match:shelves.findIndex(s=>!s.qty&&G.fits(s.type,id));
  return i>=0&&shelves[i].qty<G.tier(f).capacity&&!([...employees.values()].some(a=>a.job?.duty==="stock"&&a.job.index===i))?i:-1;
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
   if(box&&boxTask("unload",box,truckPoint))return true;
   const stored=boxesAt(f,"bay").find(b=>!busy(b)&&G.storageRoom(f,b.id)>=G.boxCount(f,b)&&(targetShelf(f,b.id)<0||!([...employees.values()].some(other=>!other.leaving&&G.staffCan(f,other.id,"stock")))));
   if(stored&&boxTask("store",stored,bayPoint,G.category(stored.id)==="cold"?"chill":"dry"))return true;
  }
  if(G.staffCan(f,a.id,"stock")){
   const box=boxesAt(f,"bay").find(b=>!busy(b)&&targetShelf(f,b.id)>=0);
   if(box&&boxTask("stock",box,bayPoint,targetShelf(f,box.id)))return true;
   for(const [id,qty] of Object.entries(rules.production.stockTotals(f,"grocery-backroom"))){
    if(!qty||G.allBoxes(f).some(b=>b.id===id))continue;
    const i=targetShelf(f,id);if(i<0||g.shelves[i].qty>g.threshold)continue;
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
    const point=job.duty==="unload"?bayPoint:job.duty==="store"?storagePoint(f,job.index):shelfPoint(f,job.index);
    if(!go(f,a,point))releaseJob(a);
   }else{
    G.workerFinish(f,a.id,job.box,job.duty,job.index);releaseJob(a);changed=true;
   }
  }
  drawEmployees();
  if(changed){onChange({});render();}
 }
 function worldMarkup(f){
  const g=f.grocery,h=heightFor(f),t=G.tier(f);
  const shelves=shelfPoints(f).map((pt,i)=>{
   const s=g.shelves[i],label=s.type==="cold"?"Refrigerator":s.type==="freezer"?"Freezer":s.type==="bakery"?"Bakery display":"Shelf";
   const qty=visibleQty(f,s),fill=shelfStock(s,qty);
   return '<button type="button" class="g-world-shelf '+s.type+'" style="'+furnitureStyle(pt,furniture[s.type])+'" data-g-action="walk-shelf" data-value="'+i+'" aria-label="'+esc(label+" "+(i+1)+(s.id?" "+name(s.id):" empty"))+'">'+furnitureArt(furniture[s.type])+'<span class="g-shelf-stock">'+fill+'</span><span class="g-shelf-foot">'+qty+'/'+t.capacity+'</span></button>';
  }).join("");
  const truckBoxes=boxesAt(f,"truck"),bayBoxes=boxesAt(f,"bay"),onTruck=!!truckBoxes.length||incoming(f),arriving=onTruck&&!lastTruck,leaving=!onTruck&&lastTruck;lastTruck=onTruck;
  return '<div class="g-store-wall" aria-hidden="true"><i></i><strong class="g-shop-sign" aria-label="Sunpatch Grocery"></strong><i></i></div><div class="g-store-floor" aria-hidden="true"></div><div class="g-road" aria-hidden="true"></div><div class="g-yard-landscape" aria-hidden="true"></div><div class="g-loading-roof" aria-hidden="true"><span>Goods receiving</span></div><div class="g-pallets" aria-hidden="true"></div><div class="g-planter" aria-hidden="true"></div><div class="g-divider" aria-hidden="true"></div>'+
   '<div class="g-door" style="'+at(259,370)+'">Service</div><div class="g-customer-door" style="'+at(1000,h-18)+'">Welcome</div>'+
   '<button type="button" class="g-truck '+(onTruck?"arrived":"parked")+(arriving?" arriving":"")+(leaving?" leaving":"")+'" data-g-action="walk-truck" style="'+at(truck.x,truck.y)+'" aria-label="Delivery vehicle"><span class="g-tractor-art"></span><span class="g-truck-boxes">'+truckArt(f,truckBoxes)+'</span><span class="g-world-tag">'+(truckBoxes.length?truckBoxes.length+" boxes":incoming(f)?"Arriving":"Delivery")+'</span></button>'+
   '<button type="button" class="g-receiving" style="'+at(bay.x,bay.y)+'" data-g-action="walk-bay" aria-label="Receiving bay"><span class="g-bay-boxes">'+bayBoxes.slice(0,4).map((box,i)=>boxArt(f,box,'data-g-action="walk-bay" data-value="'+i+'"')).join("")+'</span><span class="g-world-tag">'+bayBoxes.length+' boxes</span></button>'+
   shelves+tillPoints(f).map((pt,i)=>'<button type="button" class="g-till" style="'+furnitureStyle(pt,furniture.till)+'" data-g-action="walk-till" data-value="'+i+'">'+furnitureArt(furniture.till)+'<span class="g-world-tag">Till '+(i+1)+'</span></button>').join("")+
   storePoints(f).map(pt=>'<button class="g-storage '+pt.type+'" type="button" style="'+at(pt.x,pt.y)+'" data-g-action="walk-storage" data-value="'+pt.type+'"><span class="g-world-tag">'+(pt.type==="dry"?"Dry storage":"Cold storage")+'</span></button>').join("")+
   '<button type="button" class="g-build-site" style="'+at(buildPoint(f).x,buildPoint(f).y)+'" data-g-action="walk-build">+ Build</button>'+
   '<button type="button" class="g-desk" style="'+at(deskPoint(f).x,deskPoint(f).y)+'" data-g-action="walk-desk"><span class="g-world-tag">Staff desk</span></button>'+
   '<div class="g-employees"></div>'+'<div class="g-shoppers"></div><div class="g-avatar g-player" aria-label="Your character"><span class="g-avatar-art"></span><span class="g-avatar-cargo"></span></div>';
 }
 function blocked(f,x,y){
  const h=heightFor(f);
  if(x<17||y<64||x>width-17||y>h-15)return true;
  if(Math.abs(x-259)<13&&(y<305||y>445))return true;
  if(Math.abs(x-truck.x)<84&&Math.abs(y-truck.y)<44&&boxesAt(f,"truck").length)return true;
  if(Math.abs(x-bay.x)<50&&Math.abs(y-bay.y)<32)return true;
  const hits=(pt,item)=>Math.abs(x-pt.x)<item.half&&y>pt.y-item.back&&y<footing(pt)+5;
  if(shelfPoints(f).some((pt,i)=>hits(pt,furniture[f.grocery.shelves[i].type])))return true;
  if(tillPoints(f).some(pt=>hits(pt,furniture.till)))return true;
  if(storePoints(f).some(pt=>Math.abs(x-pt.x)<49&&Math.abs(y-pt.y)<39))return true;
  const desk=deskPoint(f);return Math.abs(x-desk.x)<46&&Math.abs(y-desk.y)<30;
 }
 function pathTo(f,start,end){return rules.searchPath(start,end,(x,y)=>blocked(f,x,y),{step:16,width,height:heightFor(f)});}
 function camera(reset=false){
  const viewport=scene.querySelector(".g-camera"),world=scene.querySelector(".g-walk-world");
  const vw=viewport.clientWidth,vh=viewport.clientHeight,h=heightFor(getFarm());
  if(!vw||!vh)return;
  const zoom=Math.min(vw/width,vh/700)*.97*zoomFactor;
  const axis=(center,size,view,old)=>{
   if(size*zoom<=view)return (view-size*zoom)/2;
   const pos=center*zoom,dead=view*.22;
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
  camera();updateInteraction();
 }
 function queuePoint(f,i){
  const tills=tillPoints(f),pt=tills[i%tills.length];
  return {x:pt.x+Math.floor(i/tills.length)%2*55,y:pt.y-48-Math.floor(i/tills.length/2)*65};
 }
 function ensureActors(f){
  const live=new Set(f.grocery.queue.map(q=>q.id));
  for(const [id,actor] of actors)if(!live.has(id)&&!actor.leaving){actor.leaving=true;actor.route=pathTo(f,actor.position,entrance(f))||[];}
  f.grocery.queue.forEach((q,i)=>{
   let actor=actors.get(q.id),target=queuePoint(f,i);
   if(!actor){
    const start=entrance(f),points=[];
    for(const id of Object.keys(q.basket)){
     const pt=shelfPoints(f)[f.grocery.shelves.findIndex(s=>s.id===id)];if(pt)points.push({x:pt.x+((q.id%3)-1)*20,y:footing(pt)+22,collect:id});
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
 function showStatus(message){scene.querySelector(".g-walk-instructions").textContent=message;}
 function stopWalk(){route=[];intent=null;releaseStick();drawPlayer();}
 function halt(){releaseStick();touches.clear();pinch=null;if(timer)clearTimeout(timer);timer=0;route=[];intent=null;actors.clear();lastStaffSync=-Infinity;for(const a of employees.values())releaseJob(a);employees.clear();lastFrame=0;}
 function move(entity,speed,dt){
  let distance=dt*speed;
  while(entity.route.length&&distance>0){
   const pt=entity.route[0],dx=pt.x-entity.position.x,dy=pt.y-entity.position.y,len=Math.hypot(dx,dy);
   if(len>.01){entity.facing=rules.facing(dx,dy,entity.facing);if(entity.facing==="side")entity.flip=dx<0;}
   if(len<=distance){entity.position={x:pt.x,y:pt.y};entity.route.shift();distance-=len;
    if(pt.collect&&entity.collected&&!entity.collected.includes(pt.collect)){entity.collected.push(pt.collect);updateShelfDisplay(getFarm(),pt.collect);}}
   else{entity.position.x+=dx*distance/len;entity.position.y+=dy*distance/len;distance=0;}
  }
 }
 function advance(){
  timer=0;if(scene.hidden||document.hidden){halt();return;}
  const now=performance.now(),dt=Math.min(80,Math.max(1,now-lastFrame));lastFrame=now;stepTime+=dt;
  const player={position,route,facing,flip:flipped};
  if(stick&&(stick.dx||stick.dy)){
   const f=getFarm(),distance=dt*.34,steps=Math.max(1,Math.ceil(distance/4));
   for(let i=0;i<steps;i++){
    const dx=stick.dx*distance/steps,dy=stick.dy*distance/steps,x=player.position.x,y=player.position.y;
    if(!blocked(f,x+dx,y+dy))player.position={x:x+dx,y:y+dy};
    else if(!blocked(f,x+dx,y))player.position.x+=dx;
    else if(!blocked(f,x,y+dy))player.position.y+=dy;
   }
   player.facing=rules.facing(stick.dx,stick.dy,player.facing);if(player.facing==="side")player.flip=stick.dx<0;
  }else move(player,.47,dt);
  position=player.position;facing=player.facing;flipped=player.flip;drawPlayer(route.length>0||Boolean(stick&&(stick.dx||stick.dy)));
  for(const actor of actors.values())if(actor.route.length)move(actor,.32,dt);
  drawCustomers();stepEmployees(getFarm(),dt);
  if(!route.length&&intent){
   const task=intent;intent=null;arrived(task);
  }
  if(stick||route.length||[...actors.values()].some(a=>a.route.length)||[...employees.values()].some(a=>a.route.length||a.job)){if(!timer)timer=setTimeout(advance,32);}
  else if(context?.kind==="till")showContext();
 }
 function nearby(f){
  const targets=[{kind:"truck",x:truck.x+12,y:truck.y+65},{kind:"bay",x:bay.x,y:bay.y+55},
   ...shelfPoints(f).map((pt,index)=>({kind:"shelf",index,x:pt.x,y:footing(pt)+22})),
   ...tillPoints(f).map((pt,index)=>({kind:"till",index,x:pt.x,y:pt.y+50})),
   ...storePoints(f).map(pt=>({kind:"storage",type:pt.type,x:pt.x,y:pt.y+55})),
   {kind:"build",x:buildPoint(f).x-70,y:buildPoint(f).y},{kind:"desk",x:deskPoint(f).x,y:deskPoint(f).y+48}];
  return targets.map(t=>({...t,d:Math.hypot(t.x-position.x,t.y-position.y)})).filter(t=>t.d<56).sort((a,b)=>a.d-b.d)[0];
 }
 function updateInteraction(){
  const f=getFarm(),box=carried(f),task=nearby(f);
  let text="";
  if(task&&!route.length&&!context){
   if(task.kind==="truck")text=!box&&boxesAt(f,"truck").length?"Unload":"Delivery";
   if(task.kind==="bay")text=box?"Put down":boxesAt(f,"bay").length?"Collect box":"Receiving";
   if(task.kind==="shelf")text=box?.stage==="carried"?"Stock shelf":"Shelf";
   if(task.kind==="storage")text=box?.stage==="carried"?"Store box":"Storage";
   if(task.kind==="till")text="Checkout";
   if(task.kind==="build")text="Build";
   if(task.kind==="desk")text="Staff";
  }
  interact.hidden=!text; if(interact.textContent!==text)interact.textContent=text;
 }
 function releaseStick(){
  stick=null;knob.style.transform="";joystick.classList.remove("active");
 }
 function stickMove(e){
  const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
  const len=Math.hypot(dx,dy),rad=r.width*.35,amount=Math.max(0,Math.min(1,(len-5)/(rad-5)));
  stick.dx=len?dx/len*amount:0;stick.dy=len?dy/len*amount:0;
  knob.style.transform="translate("+stick.dx*rad+"px,"+stick.dy*rad+"px)";
 }
 joystick.addEventListener("pointerdown",e=>{
  if(stick||dialog.open||e.button>0)return;e.preventDefault();e.stopPropagation();stopWalk();closeContext();
  stick={id:e.pointerId,dx:0,dy:0};joystick.setPointerCapture(e.pointerId);joystick.classList.add("active");stickMove(e);
  lastFrame=performance.now();if(!timer)advance();
 });
 joystick.addEventListener("pointermove",e=>{if(stick?.id===e.pointerId)stickMove(e);});
 for(const type of ["pointerup","pointercancel","lostpointercapture"])joystick.addEventListener(type,e=>{
  if(stick?.id===e.pointerId){releaseStick();drawPlayer();}
 });
 const view=scene.querySelector(".g-camera");
 view.addEventListener("pointerdown",e=>{
  if(e.pointerType!=="touch")return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===2){const [a,b]=touches.values();pinch={distance:Math.hypot(a.x-b.x,a.y-b.y),zoom:zoomFactor};stopWalk();skipClickUntil=performance.now()+400;}
 });
 view.addEventListener("pointermove",e=>{
  if(!touches.has(e.pointerId))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&touches.size===2){const [a,b]=touches.values();zoomFactor=Math.max(.82,Math.min(1.85,pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.distance)));camera(true);skipClickUntil=performance.now()+400;}
 });
 for(const type of ["pointerup","pointercancel","lostpointercapture"])view.addEventListener(type,e=>{
  touches.delete(e.pointerId);if(pinch){skipClickUntil=performance.now()+400;if(!touches.size)pinch=null;}
 });
 function walkTo(point,task=null){
  const f=getFarm();stopWalk();closeContext();
  if(blocked(f,position.x,position.y))position={x:385,y:440};
  const next=pathTo(f,position,point);
  if(!next){showStatus("That spot is blocked. Tap a clear aisle.");return;}
  route=next;intent=task||{kind:"proximity"};lastFrame=performance.now();if(!timer)advance();
 }
 function walkTarget(action,value){
  const f=getFarm(),index=Number(value),box=carried(f);
  if(action==="walk-truck")return walkTo({x:truck.x+12,y:truck.y+65},{kind:"truck",index:Number.isInteger(index)?index:0});
  if(action==="walk-bay")return walkTo({x:bay.x,y:bay.y+55},{kind:"bay",index:Number.isInteger(index)?index:0});
  if(action==="walk-shelf"){const pt=shelfPoints(f)[index];if(pt)return walkTo({x:pt.x,y:footing(pt)+22},{kind:"shelf",index});}
  if(action==="walk-till"){const pt=tillPoints(f)[index];if(pt)return walkTo({x:pt.x,y:pt.y+50},{kind:"till",index});}
  if(action==="walk-storage"){const pt=storePoints(f).find(pt=>pt.type===value);if(pt)return walkTo({x:pt.x,y:pt.y+55},{kind:"storage",type:value});}
  if(action==="walk-build"){const pt=buildPoint(f);return walkTo({x:pt.x-70,y:pt.y},{kind:"build"});}
  if(action==="walk-desk"){const pt=deskPoint(f);return walkTo({x:pt.x,y:pt.y+48},{kind:"desk"});}
 }
 function arrived(task){
  const f=getFarm(),box=carried(f);let r;
  if(task.kind==="proximity"){task=nearby(f);if(!task)return;}
  if(task.kind==="truck"&&!box&&boxesAt(f,"truck").length)r=G.handleBox(f,"unload",task.index);
  if(task.kind==="bay"){
   if(box)r=G.handleBox(f,"drop");
   else if(boxesAt(f,"bay").length)r=G.handleBox(f,"pick",task.index);
  }
  if(task.kind==="shelf"&&box?.stage==="carried")r=G.handleBox(f,"stock",task.index);
  if(task.kind==="storage"&&box?.stage==="carried")r=G.handleBox(f,"store",task.type);
  if(r){changed(r);showStatus(r.message);if(r.ok)return;}
  context=task;showContext();updateInteraction();
 }
 function closeContext(){context=null;scene.querySelector(".g-context").hidden=true;updateInteraction();}
 function tillCustomer(f,index){
  const tills=tillPoints(f).length;
  return f.grocery.queue.find((q,i)=>i%tills===index&&q.ready&&actors.get(q.id)&&!actors.get(q.id).route.length);
 }
 function showContext(){
  if(!context||scene.hidden)return;
  const f=getFarm(),g=f.grocery,panel=scene.querySelector(".g-context");let html="",title="";
  if(context.kind==="till"){const q=tillCustomer(f,context.index);panel.dataset.checkoutKey=q?q.id+":"+q.scanned:"none";title="Checkout";html=checkout(f,q);}
  if(context.kind==="shelf"){
   const s=g.shelves[context.index];title=s.id?name(s.id):"Empty shelf";
   const options=catalogue(f).filter(id=>G.fits(s.type,id)&&id!==s.id&&!g.shelves.some(other=>other.id===id));
   const assignment=!s.qty&&options.length?`<form data-g-form="assignment" data-index="${context.index}"><label>Product <select name="id">${options.map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("")}</select></label><button>Assign shelf</button></form>`:"";
   html=s.id?'<p>'+s.qty+' units · '+G.price(f,s.id)+' gold</p><form data-g-form="pricing"><input type="hidden" name="id" value="'+esc(s.id)+'"><label>Price <input name="price" type="number" min="1" max="1000000" value="'+(g.prices[s.id]||unit(s.id))+'" required></label><label>Discount % <input name="discount" type="number" min="0" max="80" value="'+(g.discounts[s.id]||0)+'"></label><button>Save price</button></form>':'<p>Collect a box from receiving to stock this shelf.</p>';
   html+=assignment;
  }
  if(context.kind==="bay"||context.kind==="truck"||context.kind==="storage"){
   title=context.kind==="storage"?"Storage":"Receiving";
   const choices=G.deliveryChoices(f);
   const deliveries=(f.logistics.groceryOrders||[]).slice(0,8).map(o=>'<p>#'+o.id+' · '+esc(name(o.product))+' × '+o.qty+' · '+esc(o.requester)+' · '+esc(o.source)+' · '+esc(o.status)+'</p>').join("");
   const stored=context.kind==="storage"?Object.entries(rules.production.stockTotals(f,"grocery-backroom")).map(([id,n])=>'<div class="g-row">'+picture(id)+'<span>'+esc(name(id))+' × '+n+'</span></div>').join("")||"<p>Storage is empty.</p>":"";
   html=stored+(g.box?'<p>Finish the current boxes first.</p>':choices.length?'<label>Product <select id="g-delivery">'+choices.map(row=>'<option value="'+esc(row.from+"|"+row.id)+'">'+esc(name(row.id)+" · "+row.count+" ("+(row.from==="pantry"?"pantry":row.from==="grocery-backroom"?"storage":row.from==="baked"?"bakery":row.from==="juice-finished"?"juicery":"farm")+")")+'</option>').join("")+'</select></label>'+btn("dispatch","Request delivery"):'<p>No compatible stock available. Build another shelf or produce goods.</p>')+'<h3>Delivery requests</h3>'+(deliveries||'<p>No requests yet.</p>')+'<p>Deliveries require the Dispatch Office and a hired tractor contractor.</p>';
  }
  if(context.kind==="build"){
   title="Build equipment";html=Object.entries(G.BUILDS).map(([id,item])=>btn("build",item.name+" · "+item.cost+" gold",id,!rules.affordability(f,item.cost).ok)).join("");
  }
  if(context.kind==="desk"){title="Staff desk";html=btn("staff","Manage staff & training");}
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
  const g=f.grocery,s=g.stats,t=G.tier(f),sum=g.shelves.reduce((n,x)=>n+x.qty,0);
  const table=(values)=>Object.entries(values).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([id,n])=>`<p>${esc(name(id))} · ${n}</p>`).join("")||"<p>None yet.</p>";
  return `<div class="g-metrics">${[["Revenue",s.revenue],["Units sold",s.units],["Customers",s.customers],["Lost units",s.lost],["Shelf utilisation",Math.round(sum/(Math.max(1,g.shelves.length)*t.capacity)*100)+"%"],["Operating expenses",s.expenses],["Net operating profit",s.revenue-s.expenses]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div>
  <h3>Best sellers today</h3>${table(s.sold)}
  <h3>Slow sellers</h3>${g.shelves.filter(x=>x.id).sort((a,b)=>(s.sold[a.id]||0)-(s.sold[b.id]||0)).slice(0,5).map(x=>`<p>${esc(name(x.id))} · ${s.sold[x.id]||0} sold</p>`).join("")||"<p>None yet.</p>"}<h3>Unmet demand today</h3>${table(s.demand)}
  <h3>Low shelves</h3>${g.shelves.filter(s=>s.id&&s.qty<=g.threshold).map(s=>`<p>${esc(name(s.id))} · ${s.qty}</p>`).join("")||"<p>None.</p>"}
  <p>Staff coverage · ${["groceryCashier","groceryStocker","groceryClerk","groceryManager"].map(id=>esc(root.SunpatchBakery.STAFF[id].role)+": "+esc(root.SunpatchBakery.staffStatus(f,id))).join(" · ")}</p>`;
 }
 function settings(f,mode){
  const g=f.grocery,ids=catalogue(f);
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
  if(mode==="pricing")return `<form data-g-form="pricing"><label>Product <select name="id">${ids.map(id=>`<option value="${esc(id)}">${esc(name(id))} · recommended ${unit(id)}</option>`).join("")}</select></label>
   <label>Price <input name="price" type="number" min="1" max="1000000" required placeholder="Gold"></label>
   <label>Discount % <input name="discount" type="number" min="0" max="80" value="0" required></label><button>Save price</button></form>
   <form data-g-form="bulk"><label>All assigned shelves · percent of recommended price <input name="percent" type="number" min="20" max="300" value="100" required></label><button>Apply bulk prices</button></form>
   ${g.shelves.filter(s=>s.id).map(s=>`<p>${esc(name(s.id))} · ${G.price(f,s.id)} gold</p>`).join("")}`;
  return `<p>Protect pantry ingredients before routing factory output to the delivery bay.</p>
   <form data-g-form="routing"><label>Product <select name="id">${ids.filter(id=>!rules.production.isConfectionery(id)).map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("")}</select></label>
   <label>Grocery share of split output % <input name="share" type="number" min="0" max="100" value="50" required></label>
   <label>Minimum pantry reserve <input name="reserve" type="number" min="0" max="1000000000" value="12" required></label><button>Save routing</button></form>
   ${Object.keys(g.routing).filter(id=>!rules.production.isConfectionery(id)).map(id=>`<p>${esc(name(id))} · ${g.routing[id]}% grocery · reserve ${g.reserves[id]??0}</p>`).join("")}
   <h3>Manual pantry transfers</h3>${Object.keys(f.bakery.pantry).filter(id=>rules.production.isConfectionery(id)).concat(rules.artisan.lots(f,"pantry").map(l=>l.id).filter(id=>rules.production.isConfectionery(id))).filter((id,i,a)=>a.indexOf(id)===i).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"pantry")} available</span>${btn("receive-pantry","Request pantry delivery",id)}</div>`).join("")||"<p>No confectionery stock in the pantry.</p>"}
   <h3>Delivery bay</h3>${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"market")} available</span>${btn("receive","Request delivery",id)}${btn("legacy","Wholesale 12",id)}</div>`).join("")||"<p>No processed stock in the delivery bay.</p>"}`;
 }
 function render(){
  if(document.hidden||scene.hidden&&!dialog.open)return;
  const f=getFarm(),g=f.grocery,next=G.UPGRADES[g.level];
  if(!scene.hidden){
   updateHUD();
   const nextSignature=JSON.stringify([g.level,g.equipment,g.shelves.map(s=>s.type)]);
   if(nextSignature!==signature){
    signature=nextSignature;const world=scene.querySelector(".g-walk-world"),h=heightFor(f);
    world.style.width=width+"px";world.style.height=h+"px";
    world.style.setProperty("--door-top","305px");world.style.setProperty("--door-bottom","445px");
    world.innerHTML=worldMarkup(f);
    // Newly built obstacles invalidate existing paths. Cargo remains in the ledger.
    for(const a of employees.values()){releaseJob(a);if(blocked(f,a.position.x,a.position.y))a.position=entrance(f);}
    actors.clear();drawPlayer(route.length>0);
   }
   for(const [i,s] of g.shelves.entries()){
    const node=scene.querySelector('[data-g-action="walk-shelf"][data-value="'+i+'"]'),key=s.id+":"+visibleQty(f,s);
    if(node&&node.dataset.stockKey!==key){node.dataset.stockKey=key;updateShelfDisplay(f,s.id,i);node.setAttribute("aria-label",(s.id?name(s.id):"Empty shelf")+" "+(i+1));}
   }
   for(const [stage,action,selector] of [["truck","walk-truck",".g-truck-boxes"],["bay","walk-bay",".g-bay-boxes"]]){
    const boxes=boxesAt(f,stage),node=scene.querySelector('button[data-g-action="'+action+'"]'),key=JSON.stringify([boxes.map(b=>[b.id,G.boxCount(f,b)]),stage==="truck"?inbound(f)?.id:0]);
    if(node&&node.dataset.boxKey!==key){
     node.dataset.boxKey=key;node.querySelector(selector).innerHTML=stage==="truck"?truckArt(f,boxes):boxes.slice(0,4).map((box,i)=>boxArt(f,box,'data-g-action="'+action+'" data-value="'+i+'"')).join("");
     node.querySelector(".g-world-tag").textContent=boxes.length?boxes.length+" boxes":stage==="truck"?"Delivery":"0 boxes";
     
    }
   }
   const truckNode=scene.querySelector(".g-truck"),truckHere=!!boxesAt(f,"truck").length||!!incoming(f);
   if(truckNode&&truckHere!==lastTruck){
    truckNode.classList.toggle("arrived",truckHere);truckNode.classList.toggle("parked",!truckHere);
    truckNode.classList.toggle("arriving",truckHere);truckNode.classList.toggle("leaving",!truckHere);lastTruck=truckHere;
   }
   ensureActors(f);drawEmployees();drawPlayer(route.length>0);
   if(context?.kind==="till"){const q=tillCustomer(f,context.index),panel=scene.querySelector(".g-context"),key=q?q.id+":"+q.scanned:"none";if(panel.dataset.checkoutKey!==key)showContext();}else showStatus(status(f));
  }
  if(!dialog.open)return;
  if(dialog.contains(document.activeElement)&&document.activeElement.matches("input,select"))return;
  const tabs=["dashboard","pricing","routing","upgrades"];
  root.SunpatchPolish.replaceDialogContent(dialog,`<header class="sunpatch-dialog-bar"><h2>${g.level?"Store management":"Grocery Store"}</h2>${btn("close","Close")}</header>
   <div class="g-body">${!g.level?`<h3>Build the village grocery</h3><p>${next.price} gold · ${next.beds} beds required. Processed goods can still be sold wholesale below.</p>
    ${btn("buy","Purchase Grocery Store","",f.unlocked<next.beds||!rules.affordability(f,next.price).ok)}
    ${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))}</span>${btn("legacy","Wholesale 12",id)}</div>`).join("")}
    ${[...new Set([...Object.keys(f.bakery.pantry),...rules.artisan.lots(f,"pantry").map(l=>l.id)])].filter(id=>rules.production.isConfectionery(id)).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · Pantry</span>${btn("legacy-pantry","Wholesale 12",id)}</div>`).join("")}`:
    `<nav class="g-tabs">${tabs.map(x=>btn("tab",x[0].toUpperCase()+x.slice(1),x,tab===x)).join("")}${btn("staff","Staff & training")}</nav>
    ${tab==="dashboard"?dashboard(f):settings(f,tab)}`}</div>`);
 }
 function changed(result){if(result?.message)onChange(result);render();if(context)showContext();}
 function enter(notify=true){
  if(dialog.open)dialog.close();
  scene.hidden=false;document.body.classList.add("grocery-playing");signature="";context=null;
  position={x:385,y:440};camX=null;camY=null;zoomFactor=1;lastTruck=false;lastStaffSync=-Infinity;render();syncEmployees();showStatus(status(getFarm()));
 }
 function exit(){halt();closeContext();scene.hidden=true;document.body.classList.remove("grocery-playing");signature="";if(dialog.open)dialog.close();}
 function click(e){
  if(e.target.closest(".g-joystick")||e.target.closest(".g-camera")&&performance.now()<skipClickUntil)return;
  const el=e.target.closest("[data-g-action]");
  if(!el){
   const world=e.target.closest(".g-walk-world");
   if(world&&!scene.hidden){
    const rect=world.getBoundingClientRect();
    walkTo({x:(e.clientX-rect.left)/rect.width*width,y:(e.clientY-rect.top)/rect.height*heightFor(getFarm())});
   }
   return;
  }
  const action=el.dataset.gAction,v=el.dataset.value,f=getFarm();
  if(action==="exit"){exit();return;}
  if(action==="interact"){const task=nearby(f);if(task&&!route.length)arrived(task);return;}
  if(action==="dismiss"){closeContext();return;}
  if(action==="manage"){stopWalk();closeContext();tab="dashboard";if(!dialog.open)dialog.showModal();render();return;}
  if(action==="close"){dialog.close();return;}
  if(action==="staff"){exit();onStaff();return;}
  if(action==="tab"){tab=v;render();return;}
  if(action.startsWith("walk-")){walkTarget(action,v);return;}
  let r;
  if(action==="buy"){r=G.buy(f);if(r.ok){enter(false);onChange(r);return;}}
  if(action==="dispatch"){const [from,id]=(scene.querySelector("#g-delivery")?.value||"").split("|");r=G.dispatch(f,id,from,true);if(r.ok)closeContext();}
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
  if(r){changed(r);showStatus(r.message);}
 }
 scene.addEventListener("click",click);dialog.addEventListener("click",click);
 function submit(e){
  const form=e.target;if(!form.dataset.gForm)return;e.preventDefault();
  const f=getFarm(),d=new FormData(form),mode=form.dataset.gForm;let r;
  if(mode==="assignment")r=G.assign(f,Number(form.dataset.index),d.get("id"));
  if(mode==="auto"){f.grocery.threshold=Number(d.get("threshold"));f.grocery.auto=d.has("enabled");r={message:"Replenishment settings saved."};}
  if(mode==="pricing"){const id=d.get("id");r=G.configure(f,id,"prices",Number(d.get("price")));if(r.ok)r=G.configure(f,id,"discounts",Number(d.get("discount")));}
  if(mode==="routing"){const id=d.get("id");r=G.configure(f,id,"routing",Number(d.get("share")));if(r.ok)r=G.configure(f,id,"reserves",Number(d.get("reserve")));}
  if(mode==="bulk"){for(const s of f.grocery.shelves)if(s.id)G.configure(f,s.id,"prices",Math.max(1,Math.round(unit(s.id)*Number(d.get("percent"))/100)));r={message:"Shelf prices updated."};}
  if(r){document.activeElement?.blur();changed(r);}
 }
 scene.addEventListener("submit",submit);dialog.addEventListener("submit",submit);
 window.addEventListener("resize",()=>{if(!scene.hidden)camera(true);});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!scene.hidden&&!dialog.open){e.preventDefault();if(context)closeContext();else exit();}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){halt();}else if(!scene.hidden){signature="";render();syncEmployees();}});
 function open(){if(getFarm().grocery.level){enter();return;}if(!dialog.open)dialog.showModal();render();}
 return {open,close:exit,isOpen:()=>!scene.hidden||dialog.open,active:()=>!scene.hidden&&!document.hidden,render,updateHUD,syncEmployees};
}
root.SunpatchGroceryUI={mount};
})(window);

