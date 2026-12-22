/* Touch-friendly grocery floor and management controls. */
(function(root){
"use strict";
function mount({getFarm,onChange,onStaff}){
 const rules=root.SunpatchSimple,G=rules.grocery,dialog=document.createElement("dialog");
 dialog.className="farm-dialog grocery-dialog";dialog.setAttribute("aria-label","Grocery Store");document.body.append(dialog);
 let tab="floor",selected=-1;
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
  const fallback=root.SunpatchBakeryArt?.fallback(id);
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
 function floor(f){
  const g=f.grocery,t=G.tier(f),ids=catalogue(f);
  const shelves=g.shelves.map((s,i)=>`<button type="button" class="g-shelf ${s.type} ${i===selected?"selected":""}" data-g-action="select" data-value="${i}">
   ${g.queue.filter(q=>!q.ready&&Object.keys(q.basket)[0]===s.id).map((q,j)=>`<span class="g-browse-person"><img src="${esc(root.SunpatchBakeryArt.customers[(q.id+j)%root.SunpatchBakeryArt.customers.length])}" alt=""></span>`).join("")}
   <span class="g-shelf-title">${esc(s.type==="cold"?"Chilled":s.type==="bakery"?"Bakery":"Grocery")} ${i+1}</span>
   <span class="g-display">${s.id&&s.qty?Array.from({length:Math.min(4,s.qty)},()=>picture(s.id)).join(""):"<i>Empty</i>"}</span>
   <span>${s.id?esc(name(s.id)):"Assign product"} · ${s.qty}/${t.capacity}${s.id&&s.qty<=g.threshold?" · Low":""}</span></button>`).join("");
  const s=g.shelves[selected];
  const panel=s?`<section class="g-panel"><h3>Shelf ${selected+1}</h3>
   <label>Product <select id="g-product" ${s.qty?"disabled":""}><option value="">Select a product</option>${ids.filter(id=>G.fits(s.type,id)&&!g.shelves.some((x,i)=>i!==selected&&x.id===id)).map(id=>`<option value="${esc(id)}" ${id===s.id?"selected":""}>${esc(name(id))}</option>`).join("")}</select></label>
   ${btn("assign","Assign shelf","",s.qty>0)}
   <p>${s.id?`Backroom ${rules.production.stockBalance(f,"grocery-backroom",s.id).total} · Delivery bay ${G.available(f,s.id,"market")}`:"Choose a compatible product."}</p>
   ${btn("restock","Restock from backroom","grocery-backroom",!s.id)}
   ${btn("restock","Restock from delivery bay","market",!s.id)}
   ${btn("return","Return stock to backroom","",!s.qty)}
   ${s.type==="bakery"?btn("restock","Collect fresh bakery stock","baked",!s.id):""}
   ${s.type==="cold"?btn("restock","Collect bottled stock","juice-finished",!s.id):""}</section>`:"";
  const people=g.queue.filter(q=>q.ready).slice(0,t.customers).map((q,i)=>`<span class="g-person" title="Customer ${q.id}"><img src="${esc(root.SunpatchBakeryArt.customers[i%root.SunpatchBakeryArt.customers.length])}" alt=""><small>🧺</small></span>`).join("");
  return `<div class="g-room"><div class="g-wall"><strong>Sunpatch Grocery</strong><span>Backroom · ${Object.values(g.backroom).reduce((a,b)=>a+b,0)+rules.artisan.total(f,"grocery-backroom")}/${[180,420,900,1800][g.level-1]}</span></div>
   <div class="g-shelves">${shelves}</div>
   <div class="g-browsers">${g.queue.filter(q=>!q.ready).map((q,i)=>`<span class="g-person"><img src="${esc(root.SunpatchBakeryArt.customers[i%root.SunpatchBakeryArt.customers.length])}" alt=""><small>🧺</small></span>`).join("")}
   ${["groceryCashier","groceryStocker","groceryClerk","groceryManager"].filter(id=>root.SunpatchBakery.staffStatus(f,id)==="working").map((id,i)=>`<span class="g-employee" title="${esc(root.SunpatchBakery.STAFF[id].role)}"><img src="${esc(root.SunpatchBakeryArt.customers[(i+2)%root.SunpatchBakeryArt.customers.length])}" alt="">${esc(root.SunpatchBakery.STAFF[id].role)}</span>`).join("")}</div><div class="g-front"><span>Entrance / Exit</span><span class="g-people">${people}</span><span class="g-counters">${Array.from({length:t.counters},(_,i)=>`<span class="g-counter" title="Checkout ${i+1}">🧾</span>`).join("")}</span></div></div>
   ${panel}<p>${btn("receive-all","Receive delivery stock")}</p>`;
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
   <h3>Manual pantry transfers</h3>${Object.keys(f.bakery.pantry).filter(id=>rules.production.isConfectionery(id)).concat(rules.artisan.lots(f,"pantry").map(l=>l.id).filter(id=>rules.production.isConfectionery(id))).filter((id,i,a)=>a.indexOf(id)===i).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"pantry")} available</span>${btn("receive-pantry","Transfer 12 to grocery",id)}</div>`).join("")||"<p>No confectionery stock in the pantry.</p>"}
   <h3>Delivery bay</h3>${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · ${G.available(f,id,"market")} available</span>${btn("receive","Receive",id)}${btn("legacy","Wholesale 12",id)}</div>`).join("")||"<p>No processed stock in the delivery bay.</p>"}`;
 }
 function render(){
  if(!dialog.open)return;
  // Keep in-progress touchscreen form edits intact during simulation ticks.
  if(dialog.contains(document.activeElement)&&document.activeElement.matches("input,select"))return;
  const f=getFarm(),g=f.grocery,next=G.UPGRADES[g.level];
  const tabs=["floor","checkout","dashboard","pricing","routing","upgrades"];
  root.SunpatchPolish.replaceDialogContent(dialog,`<header class="sunpatch-dialog-bar"><h2>Grocery Store</h2>${btn("close","Close")}</header>
   <div class="g-body">${!g.level?`<h3>Build the village grocery</h3><p>${next.price} gold · ${next.beds} beds required. Processed goods can still be sold wholesale below.</p>
    ${btn("buy","Purchase Grocery Store","",f.unlocked<next.beds||!rules.affordability(f,next.price).ok)}
    ${Object.keys(f.market.stock).filter(G.processed).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))}</span>${btn("legacy","Wholesale 12",id)}</div>`).join("")}
    ${[...new Set([...Object.keys(f.bakery.pantry),...rules.artisan.lots(f,"pantry").map(l=>l.id)])].filter(id=>rules.production.isConfectionery(id)).map(id=>`<div class="g-row">${picture(id)}<span>${esc(name(id))} · Pantry</span>${btn("legacy-pantry","Wholesale 12",id)}</div>`).join("")}`:
    `<nav class="g-tabs">${tabs.map(x=>btn("tab",x[0].toUpperCase()+x.slice(1),x,tab===x)).join("")}${btn("staff","Staff & training")}</nav>
    ${tab==="floor"?floor(f):tab==="checkout"?checkout(f):tab==="dashboard"?dashboard(f):settings(f,tab)}`}</div>`);
 }
 function changed(result){if(result?.message)onChange(result);render();}
 dialog.addEventListener("click",e=>{
  const el=e.target.closest("[data-g-action]");if(!el)return;
  const action=el.dataset.gAction,v=el.dataset.value,f=getFarm();
  if(action==="close"){dialog.close();return;}
  if(action==="staff"){dialog.close();onStaff();return;}
  if(action==="tab"){tab=v;render();return;}
  if(action==="select"){selected=Number(v);render();return;}
  let r;
  if(action==="buy")r=G.buy(f);
  if(action==="upgrade")r=G.buy(f,true);
  if(action==="assign")r=G.assign(f,selected,dialog.querySelector("#g-product")?.value);
  if(action==="restock")r=G.restock(f,selected,v);
  if(action==="return")r=G.returnShelf(f,selected);
  if(action==="receive")r=G.receive(f,v);
  if(action==="receive-pantry")r=G.receive(f,v,12,"pantry");
  if(action==="receive-all"){let n=0;for(const id of Object.keys(f.market.stock)){if(G.processed(id)){const x=G.receive(f,id);n+=x.count||0;}}r={message:n+" units received."};}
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
 function open(){tab="floor";selected=-1;if(!dialog.open)dialog.showModal();render();}
 return {open,close:()=>{if(dialog.open)dialog.close();},isOpen:()=>dialog.open,render};
}
root.SunpatchGroceryUI={mount};
})(window);
