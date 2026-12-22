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
  if(root.SunpatchBakeryArt?.needsArt(id))return "";
  const tile=root.SunpatchCreameryCatalog?.tile(id);
  if(tile)return `<span class="g-food g-tile" style="background-image:url('${esc(tile.sheet)}');background-position:${tile.index%3*50}% ${Math.floor(tile.index/3)*50}%"></span>`;
  const confection=Object.hasOwn(root.SunpatchConfectionery?.FAMILIES||{},id)||id==="chocolate";
  const src=root.SunpatchBakeryArt?.pastry(id)||(confection?root.SunpatchConfectioneryArt?.stockIcon?.(id):"");
  if(src)return `<img class="g-food" src="${esc(src)}" alt="" loading="lazy">`;
  const fallback=root.SunpatchBakeryArt?.fallback(id)||(["flour","sugar","cornmeal","chocolate"].includes(id)?"/games/sunpatch-simple/sprites/estate-icons/"+id+(id==="chocolate"?".svg":".webp"):"");
  if(fallback)return `<img class="g-food" src="${esc(fallback)}" alt="" loading="lazy">`;
  return `<span class="g-food g-emoji">${esc(rules.production.product(id)?.icon||root.SunpatchBakery?.RECIPES[id]?.icon||"📦")}</span>`;
 }
 function catalogue(f){
  return [...new Set([...Object.keys(f.market.stock),...Object.keys(f.bakery.pantry),...Object.keys(f.bakery.products),
   ...Object.keys(f.juicery.finished),...Object.keys(f.grocery.backroom),...f.grocery.shelves.map(s=>s.id),
   ...Object.keys(root.SunpatchBakery.RECIPES).filter(id=>f.bakery.licenses[id]),
   ...Object.keys(root.SunpatchBakery.PROCESSING).filter(id=>root.SunpatchBakery.FACILITIES[root.SunpatchBakery.PROCESSING[id].facility]&&f.bakery.factories[root.SunpatchBakery.PROCESSING[id].facility]?.tier),
   ...Object.keys(root.SunpatchJuicery.PRODUCTS).filter(id=>f.juicery.tier)
  ])].filter(G.processed).sort((a,b)=>name(a).localeCompare(name(b)));
 }
 // World coordinates are shared by hit targets, collision checks and the
 // farmhouse pathfinder. The screen is a scaled view of this continuous space.
 let position={x:346,y:430},facing="front",flipped=false,route=[],intent=null,timer=0,stepTime=0,lastFrame=0,signature="",lastBoxStage="";
 const width=1000,truck={x:108,y:335},bay={x:310,y:330};
 const shelfPoints=f=>f.grocery.shelves.map((s,i)=>({x:470+(i%3)*185,y:108+Math.floor(i/3)*112}));
 const heightFor=f=>Math.max(490,Math.ceil(f.grocery.shelves.length/3)*112+120);
 const at=(x,y,h)=>"left:"+(x/width*100)+"%;top:"+(y/h*100)+"%";
 const boxArt=(f)=>f.grocery.box?'<span class="g-crate">'+picture(f.grocery.box.id)+'<b>'+G.boxCount(f)+'</b></span>':"";
 function status(f){
  const box=f.grocery.box;
  if(!box)return "Tap the floor to walk. Request a delivery to stock the store.";
  return ({truck:"Tap the delivery vehicle to walk over and unload.",unloaded:"Tap the receiving bay to put the box down.",bay:"Tap the box at the receiving bay to pick it up.",carried:"Tap a compatible shelf to walk over and stock it."})[box.stage];
 }
 function floor(f,choices){
  const g=f.grocery,h=heightFor(f),box=g.box,t=G.tier(f);
  const shelves=shelfPoints(f).map((pt,i)=>{
   const s=g.shelves[i],label=s.type==="cold"?"Refrigerator":s.type==="bakery"?"Bakery display":"Shelf";
   const fill=s.qty?Array.from({length:Math.min(8,s.qty)},()=>picture(s.id)).join(""):"";
   return '<button type="button" class="g-world-shelf '+s.type+'" style="'+at(pt.x,pt.y,h)+'" data-g-action="walk-shelf" data-value="'+i+'" aria-label="'+esc(label+" "+(i+1)+(s.id?" "+name(s.id):" empty"))+'"><span class="g-shelf-stock">'+fill+'</span><span class="g-shelf-foot">'+esc(s.id?name(s.id):label+" "+(i+1))+' · '+s.qty+'/'+t.capacity+'</span></button>';
  }).join("");
  const shipment=box&&box.stage==="truck",arriving=shipment&&lastBoxStage!=="truck";lastBoxStage=box?.stage||"";
  return '<div class="g-walk-instructions" role="status">'+esc(status(f))+'</div>'+
   '<div class="g-walk-scroll"><div class="g-walk-world" aria-label="Sunpatch Grocery walkable floor" style="aspect-ratio:'+width+'/'+h+';--door-top:'+305/h*100+'%;--door-bottom:'+445/h*100+'%">'+
   '<div class="g-store-wall" aria-hidden="true">Sunpatch Grocery</div><div class="g-store-floor" aria-hidden="true"></div>'+
   '<div class="g-road" aria-hidden="true"></div><div class="g-divider" aria-hidden="true"></div>'+
   '<div class="g-door" style="'+at(240,370,h)+'">Receiving entrance</div>'+
   '<button type="button" class="g-truck '+(shipment?"arrived":"parked")+(arriving?" arriving":"")+'" data-g-action="walk-truck" style="'+at(truck.x,truck.y,h)+'" aria-label="Delivery vehicle'+(shipment?", loaded":"")+'"><span class="g-tractor-art"></span>'+(shipment?boxArt(f):"")+'<span class="g-world-tag">'+(shipment?esc(name(box.id))+" · "+G.boxCount(f):"Delivery vehicle")+'</span></button>'+
   '<button type="button" class="g-receiving" style="'+at(bay.x,bay.y,h)+'" data-g-action="walk-bay" aria-label="Receiving bay'+(box?.stage==="bay"?", box ready":"")+'">'+(box?.stage==="bay"?boxArt(f):"")+'<span class="g-world-tag">Receiving bay</span></button>'+
   shelves+
   '<div class="g-avatar" aria-label="Your character"><span class="g-avatar-art"></span><span class="g-avatar-cargo"></span></div>'+
   '</div></div>'+
   '<div class="g-walk-footer">'+(box?'<span>'+esc(name(box.id))+' · '+G.boxCount(f)+' units · '+(box.stage==="truck"?"on vehicle":box.stage==="bay"?"at receiving bay":"in your hands")+'</span>':
   choices.length?'<label>Delivery <select id="g-delivery">'+choices.map(row=>'<option value="'+esc(row.from+"|"+row.id)+'">'+esc(name(row.id)+" · "+row.count+" ("+(row.from==="pantry"?"pantry":row.from==="grocery-backroom"?"backroom":"farm delivery stock")+")")+'</option>').join("")+'</select></label>'+btn("dispatch","Request box"):
   '<span>No compatible stock ready. Produce goods for the Market or transfer pantry surplus explicitly.</span>')+'</div>';
 }
 function blocked(f,x,y){
  const h=heightFor(f);
  if(x<15||y<62||x>width-17||y>h-17)return true;
  // Wall between outside and shop; the delivery entrance is a real opening.
  if(Math.abs(x-240)<13&&(y<305||y>445))return true;
  if(Math.abs(x-truck.x)<84&&Math.abs(y-truck.y)<44)return true;
  if(Math.abs(x-bay.x)<46&&Math.abs(y-bay.y)<32)return true;
  return shelfPoints(f).some(pt=>Math.abs(x-pt.x)<77&&Math.abs(y-pt.y)<39);
 }
 function drawPlayer(walking=false){
  const avatar=dialog.querySelector(".g-avatar");if(!avatar)return;
  const f=getFarm(),h=heightFor(f),art=avatar.querySelector(".g-avatar-art");
  avatar.style.left=position.x/width*100+"%";avatar.style.top=position.y/h*100+"%";
  avatar.style.zIndex=2+Math.floor(position.y);
  const frame=(walking?Math.floor(stepTime/135)%2+1:0);
  const frames={front:[[0,0],[1,0],[2,0]],side:[[3,0],[4,0],[0,1]],back:[[1,1],[2,1],[3,1]]};
  const [x,y]=frames[facing][frame];
  art.style.backgroundPosition=(x*25)+"% "+(y*100)+"%";
  art.style.transform=flipped&&facing==="side"?"scaleX(-1)":"";
  const cargo=avatar.querySelector(".g-avatar-cargo"),box=f.grocery.box;
  const carried=box&&["unloaded","carried"].includes(box.stage);
  const key=carried?box.id+":"+G.boxCount(f):"";
  if(cargo.dataset.key!==key){cargo.dataset.key=key;cargo.innerHTML=carried?boxArt(f):"";}
 }
 function showStatus(message){const node=dialog.querySelector(".g-walk-instructions");if(node)node.textContent=message;}
 function stopWalk(){if(timer)clearTimeout(timer);timer=0;route=[];intent=null;lastFrame=0;drawPlayer();}
 function advance(){
  timer=0;if(!dialog.open||tab!=="floor"){stopWalk();return;}
  const now=performance.now(),dt=Math.min(80,Math.max(1,now-lastFrame));lastFrame=now;stepTime+=dt;
  let distance=dt*.40;
  while(route.length&&distance>0){
   const pt=route[0],dx=pt.x-position.x,dy=pt.y-position.y,len=Math.hypot(dx,dy);
   if(len>.01){facing=rules.facing(dx,dy,facing);if(facing==="side")flipped=dx<0;}
   if(len<=distance){position={...pt};route.shift();distance-=len;}
   else{position.x+=dx*distance/len;position.y+=dy*distance/len;distance=0;}
  }
  drawPlayer(route.length>0);
  if(route.length)timer=setTimeout(advance,32);
  else{
   const task=intent;intent=null;
   if(task){
    const result=G.handleBox(getFarm(),task.action,task.index);
    if(result.ok){onChange(result);render();}
    showStatus(result.message);
   }
  }
 }
 function walkTo(point,task=null){
  const f=getFarm();stopWalk();
  // Search from the nearest legal point when an existing save adds equipment.
  if(blocked(f,position.x,position.y))position={x:346,y:430};
  const next=rules.searchPath(position,point,(x,y)=>blocked(f,x,y),{step:16,width,height:heightFor(f)});
  if(!next){showStatus("That spot is blocked. Tap a clear aisle.");return;}
  route=next;intent=task;lastFrame=performance.now();advance();
 }
 function walkTarget(action,value){
  const f=getFarm(),box=f.grocery.box;
  if(action==="walk-truck"){
   walkTo({x:truck.x+12,y:truck.y+65},box?.stage==="truck"?{action:"unload"}:null);return;
  }
  if(action==="walk-bay"){
   const next=box?.stage==="bay"?"pick":box&&["unloaded","carried"].includes(box.stage)?"drop":null;
   walkTo({x:bay.x,y:bay.y+55},next?{action:next}:null);return;
  }
  const index=Number(value),pt=shelfPoints(f)[index];if(!pt)return;
  walkTo({x:pt.x,y:pt.y+58},box?.stage==="carried"?{action:"stock",index}:null);
 }
 function autoArrival(notify=true){
  const f=getFarm();if(!f.grocery.level||f.grocery.box)return;
  const next=G.deliveryChoices(f).find(row=>row.from==="market");
  if(next){const result=G.dispatch(f,next.id,next.from);if(result.ok&&notify)onChange(result);}
 }
 function checkout(f){
  const g=f.grocery,q=g.queue.find(q=>q.ready);if(!q)return "<p>No customers waiting. The next shopper will arrive during opening hours.</p>";
  const rows=Object.entries(q.basket),total=rows.reduce((n,[id,qty])=>n+q.quote[id]*qty,0);
  return `<section class="g-panel"><h3>Customer ${q.id} · ${g.queue.length} waiting</h3>
  ${rows.map(([id,qty],i)=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} × ${qty}</span>${i<q.scanned?"✓":btn("scan","Scan",q.id,i!==q.scanned)}</div>`).join("")}
  <p>Scanned total · ${rows.slice(0,q.scanned).reduce((n,[id,qty])=>n+q.quote[id]*qty,0)} / ${total} gold</p>
  ${btn("pay","Accept payment",q.id,q.scanned<rows.length)}</section>`;
 }
 function dashboard(f){
  const g=f.grocery,s=g.stats,t=G.tier(f),sum=g.shelves.reduce((n,x)=>n+x.qty,0);
  const table=(values)=>Object.entries(values).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([id,n])=>`<p>${esc(name(id))} · ${n}</p>`).join("")||"<p>None yet.</p>";
  return `<div class="g-metrics">${[["Revenue",s.revenue],["Units sold",s.units],["Customers",s.customers],["Lost units",s.lost],["Shelf utilisation",Math.round(sum/(t.shelves*t.capacity)*100)+"%"],["Operating expenses",s.expenses],["Net operating profit",s.revenue-s.expenses]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div>
  <h3>Best sellers today</h3>${table(s.sold)}
  <h3>Slow sellers</h3>${g.shelves.filter(x=>x.id).sort((a,b)=>(s.sold[a.id]||0)-(s.sold[b.id]||0)).slice(0,5).map(x=>`<p>${esc(name(x.id))} · ${s.sold[x.id]||0} sold</p>`).join("")||"<p>None yet.</p>"}<h3>Unmet demand today</h3>${table(s.demand)}
  <h3>Low shelves</h3>${g.shelves.filter(s=>s.id&&s.qty<=g.threshold).map(s=>`<p>${esc(name(s.id))} · ${s.qty}</p>`).join("")||"<p>None.</p>"}
  <p>Staff coverage · ${["groceryCashier","groceryStocker","groceryClerk","groceryManager"].map(id=>esc(root.SunpatchBakery.STAFF[id].role)+": "+esc(root.SunpatchBakery.staffStatus(f,id))).join(" · ")}</p>`;
 }
 function settings(f,mode){
  const g=f.grocery,ids=catalogue(f);
  if(mode==="upgrades"){
   const next=G.UPGRADES[g.level],hours=rules.operations.hoursQuote(f,"grocery");
   return `<p>Current · ${esc(G.tier(f).name)} · ${G.tier(f).shelves} shelves · ${G.tier(f).cold} refrigerated · ${G.tier(f).counters} counters</p>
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
  if(!dialog.open)return;
  // Keep in-progress touchscreen form edits intact during simulation ticks.
  if(tab!=="floor"&&dialog.contains(document.activeElement)&&document.activeElement.matches("input,select"))return;
  const f=getFarm(),g=f.grocery,next=G.UPGRADES[g.level];
  const tabs=["floor","checkout","dashboard","pricing","routing","upgrades"];
  const choices=tab==="floor"&&g.level&&!g.box?G.deliveryChoices(f):[];
  const nextSignature=tab==="floor"&&g.level?JSON.stringify([g.level,g.shelves,g.box,G.boxCount(f),choices]):"";
  if(nextSignature&&nextSignature===signature&&dialog.querySelector(".g-walk-world"))return;
  signature=nextSignature;
  root.SunpatchPolish.replaceDialogContent(dialog,`<header class="sunpatch-dialog-bar"><h2>Grocery Store</h2>${btn("close","Close")}</header>
   <div class="g-body">${!g.level?`<h3>Build the village grocery</h3><p>${next.price} gold · ${next.beds} beds required. Processed goods can still be sold wholesale below.</p>
    ${btn("buy","Purchase Grocery Store","",f.unlocked<next.beds||!rules.affordability(f,next.price).ok)}
    ${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))}</span>${btn("legacy","Wholesale 12",id)}</div>`).join("")}
    ${[...new Set([...Object.keys(f.bakery.pantry),...rules.artisan.lots(f,"pantry").map(l=>l.id)])].filter(id=>rules.production.isConfectionery(id)).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · Pantry</span>${btn("legacy-pantry","Wholesale 12",id)}</div>`).join("")}`:
    `<nav class="g-tabs">${tabs.map(x=>btn("tab",x[0].toUpperCase()+x.slice(1),x,tab===x)).join("")}${btn("staff","Staff & training")}</nav>
    ${tab==="floor"?floor(f,choices):tab==="checkout"?checkout(f):tab==="dashboard"?dashboard(f):settings(f,tab)}`}</div>`);
  if(tab==="floor"&&g.level)drawPlayer(route.length>0);
 }
 function changed(result){if(result?.message)onChange(result);render();}
 dialog.addEventListener("click",e=>{
  const el=e.target.closest("[data-g-action]");
  if(!el){
   const world=e.target.closest(".g-walk-world");
   if(world&&tab==="floor"){
    const rect=world.getBoundingClientRect();
    walkTo({x:(e.clientX-rect.left)/rect.width*width,y:(e.clientY-rect.top)/rect.height*heightFor(getFarm())});
   }
   return;
  }
  const action=el.dataset.gAction,v=el.dataset.value,f=getFarm();
  if(action==="close"){stopWalk();dialog.close();return;}
  if(action==="staff"){stopWalk();dialog.close();onStaff();return;}
  if(action==="tab"){stopWalk();signature="";tab=v;render();return;}
  if(action.startsWith("walk-")){walkTarget(action,v);return;}
  let r;
  if(action==="buy"){r=G.buy(f);if(r.ok)autoArrival(false);}
  if(action==="dispatch"){const [from,id]=(dialog.querySelector("#g-delivery")?.value||"").split("|");r=G.dispatch(f,id,from);}
  if(action==="upgrade")r=G.buy(f,true);
  if(action==="receive"){r=G.dispatch(f,v,"market");if(r.ok){tab="floor";signature="";}}
  if(action==="receive-pantry"){r=G.dispatch(f,v,"pantry");if(r.ok){tab="floor";signature="";}}
  if(action==="legacy")r=G.legacySell(f,v,12);
  if(action==="legacy-pantry")r=G.legacySell(f,v,12,"pantry");
  if(action==="scan")r=G.scan(f,Number(v));
  if(action==="pay")r=G.pay(f,Number(v));
  if(action==="automation")r=G.upgradeAutomation(f);
  if(action==="hours")r=rules.operations.upgradeHours(f,"grocery");
  if(r)changed(r);
 });
 dialog.addEventListener("submit",e=>{
  const form=e.target;if(!form.dataset.gForm)return;e.preventDefault();
  const f=getFarm(),d=new FormData(form),mode=form.dataset.gForm;let r;
  if(mode==="auto"){f.grocery.threshold=Number(d.get("threshold"));f.grocery.auto=d.has("enabled");r={message:"Replenishment settings saved."};}
  if(mode==="pricing"){const id=d.get("id");r=G.configure(f,id,"prices",Number(d.get("price")));if(r.ok)r=G.configure(f,id,"discounts",Number(d.get("discount")));}
  if(mode==="routing"){const id=d.get("id");r=G.configure(f,id,"routing",Number(d.get("share")));if(r.ok)r=G.configure(f,id,"reserves",Number(d.get("reserve")));}
  if(mode==="bulk"){for(const s of f.grocery.shelves)if(s.id)G.configure(f,s.id,"prices",Math.max(1,Math.round(unit(s.id)*Number(d.get("percent"))/100)));r={message:"Shelf prices updated."};}
  if(r){document.activeElement?.blur();changed(r);}
 });
 dialog.addEventListener("close",()=>{stopWalk();signature="";});
 function open(){tab="floor";signature="";if(!dialog.open)dialog.showModal();autoArrival();render();}
 return {open,close:()=>{stopWalk();if(dialog.open)dialog.close();},isOpen:()=>dialog.open,render};
}
root.SunpatchGroceryUI={mount};
})(window);
