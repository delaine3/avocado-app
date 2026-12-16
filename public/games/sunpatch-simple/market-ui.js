/* Sunpatch Market counter and farm-side stock forecast. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const rules=window.SunpatchSimple,market=window.SunpatchMarket;
const CROP_ORDER=market.goods,production=rules.production;
const TABS={orders:"Orders",stock:"Stock",staff:"Staff"};

function text(node,value){
 if(node.textContent!==value)node.textContent=value;
}
function attribute(node,name,value){
 if(node.getAttribute(name)!==value)node.setAttribute(name,value);
}
function make(tag,className,value){
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(value)node.textContent=value;
 return node;
}
function itemList(items){
 return CROP_ORDER.filter(id=>items[id]>0).map(id=>{
  const crop=production.product(id);
  return `${crop.icon} ${items[id]} ${items[id]===1?crop.singular:crop.plural}`;
 }).join(" · ");
}
function lowStock(row){return row.stock>0&&row.stock<=2;}

function mount({getFarm,onChange,onGoMarket,onContracts,onStaff}){
 const dialog=$("marketDialog"),demandButton=$("marketDemand"),queue=$("marketOrders");
 const message=$("marketMessage"),stockRows=$("marketStockRows"),contracts=make("button","secondary","Commercial orders");
 contracts.type="button";contracts.hidden=true;
 contracts.addEventListener("click",()=>{dialog.close();onContracts();});
 message.before(contracts);
 const handcrafted=make("details","artisan-row"),handmadeContent=make("div");
 handcrafted.append(make("summary",null,"Handcrafted stock"),handmadeContent);
 stockRows.closest("table").before(handcrafted);
 let handmadeKey="";
 window.SunpatchArtisanUI.listen(handmadeContent,getFarm,result=>run(()=>result));
 handcrafted.addEventListener("toggle",()=>{if(handcrafted.open)render();});
 const handmadeLink=make("button","secondary","Handcrafted stock");
 handmadeLink.type="button";handmadeLink.hidden=true;
 handmadeLink.addEventListener("click",()=>{handcrafted.open=true;selectTab("stock");});
 queue.before(handmadeLink);
 const takeover=make("button","secondary","Work counter yourself");
 takeover.type="button";
 takeover.addEventListener("click",()=>{manualCounter=!manualCounter;render();});
 $("marketSummary").after(takeover);
 const cards=new Map();
 const arrangeCover=make("button","secondary","Arrange market coverage");
 arrangeCover.type="button";arrangeCover.hidden=true;
 arrangeCover.addEventListener("click",()=>{dialog.close();onStaff();});
 const shifts=document.createElement("button");
 shifts.type="button";shifts.textContent="Market hours & coverage";
 shifts.addEventListener("click",()=>{dialog.close();onStaff();});
 $("marketStaffPanel").insertBefore(shifts,$("marketStaffPanel").querySelector("[data-local-workforce]"));
 let counter=false,staffAccess=false,tab="orders",stockKey="",wholesalePayout=0,confirmDismiss=false,manualCounter=false;
 const stockPointers=new Set();let stockInteractionUntil=0;
 stockRows.addEventListener("pointerdown",event=>stockPointers.add(event.pointerId));
 for(const type of ["pointerup","pointercancel"])window.addEventListener(type,event=>{
  if(stockPointers.delete(event.pointerId))stockInteractionUntil=performance.now()+350;
 },true);
 window.addEventListener("blur",()=>stockPointers.clear());
 dialog.addEventListener("scroll",event=>{
  if(tab==="stock"&&event.target.matches?.(".sunpatch-scroll"))stockInteractionUntil=performance.now()+250;
 },true);
 dialog.addEventListener("close",()=>{stockPointers.clear();stockInteractionUntil=0;});

 function showMessage(value){
  message.hidden=!value;
  text(message,value||"");
 }
 function artisanStock(farm,locations){
  const wrap=make("div");
  wrap.innerHTML=window.SunpatchArtisanUI.stock(farm,locations);
  return wrap;
 }
 function run(action,staffAction=false){
  if(!(counter||staffAccess&&staffAction)||!dialog.open)return;
  const result=action(getFarm());
  if(result.ok)onChange(result);
  render();
  window.SunpatchPolish.actionFeedback(result);
  showMessage(result.message);
 }
 function selectTab(next){
  if(tab!==next)confirmDismiss=false;
  tab=next;
  for(const [id,suffix] of Object.entries(TABS)){
   $("market"+suffix+"Tab").setAttribute("aria-pressed",String(id===next));
   $("market"+suffix+"Panel").hidden=id!==next;
  }
  render();
 }
 function show(atCounter,note,staffOnly=false,manageStaff=false){
  if(!getFarm()?.market)return;
  if(!dialog.open&&document.querySelector("dialog[open]"))return;
  counter=atCounter;manualCounter=false;staffAccess=staffOnly||manageStaff;
  dialog.dataset.mode=counter?"counter":"forecast";
  confirmDismiss=false;
  showMessage(note);
  selectTab(staffOnly?"staff":counter?"orders":"stock");
  if(!dialog.open)dialog.showModal();
  render();
 }
 function addOrder(order){
  const card=make("article","market-order");
  card.dataset.marketOrder=order.id;
  const header=make("div","market-order-header");
  const avatar=make("span","market-order-portrait");
  avatar.setAttribute("aria-hidden","true");
  const who=make("div","market-order-who");
  const name=make("h3");
  name.id=`marketCustomer-${order.id}`;
  const kind=make("p","market-order-kind");
  who.append(name,kind);
  card.setAttribute("aria-labelledby",name.id);
  const clock=make("span","market-order-clock");
  header.append(avatar,who,clock);
  const request=make("p","market-request");
  const availability=make("p","market-order-status");
  const actions=make("div","market-order-actions");
  const serve=make("button");
  serve.type="button";
  serve.dataset.marketAction="serve";
  serve.addEventListener("click",()=>run(farm=>market.serve(farm,order.id)));
  actions.append(serve);
  const special=make("button","secondary");
  special.type="button";special.hidden=true;
  special.addEventListener("click",()=>run(farm=>market.serve(farm,order.id,"",true)));
  actions.append(special);
  const incentives={};
  for(const [id,details] of Object.entries(market.INCENTIVES)){
   const button=make("button","secondary",`${details.label} · ${details.price} gold`);
   button.type="button";
   button.dataset.marketAction=id;
   button.title=`Adds ${details.extraMs/1000} seconds of patience`;
   button.addEventListener("click",()=>run(farm=>market.incentivize(farm,order.id,id)));
   incentives[id]=button;
   actions.append(button);
  }
  card.append(header,request,availability,actions);
  queue.append(card);
  const view={card,avatar,name,kind,clock,request,availability,actions,serve,special,incentives};
  cards.set(order.id,view);
  return view;
 }
 function renderOrders(farm){
  const {orders,stock,clock}=farm.market;
  $("marketQueueEmpty").hidden=orders.length>0;
  const active=new Set(orders.map(order=>order.id));
  for(const [id,view] of cards){
   if(active.has(id))continue;
   if(view.card.contains(document.activeElement))$("marketOrdersTab").focus();
   view.card.remove();
   cards.delete(id);
  }
  for(const order of orders){
   const view=cards.get(order.id)||addOrder(order);
   if(view.avatarIndex!==order.avatar){
    view.avatar.style.backgroundPosition=`${order.avatar*100/3}% 50%`;
    view.avatarIndex=order.avatar;
   }
   text(view.name,order.name);
   text(view.kind,order.kind==="premium"?(order.grade?"Specialty buyer · Premium required":"Specialty buyer"):order.kind==="bulk"?"Shop order · Bulk":"Household");
   const request=itemList(order.items);
   if(view.request.dataset.items!==request){
    view.request.dataset.items=request;
    view.request.replaceChildren(...Object.entries(order.items).map(([id,qty])=>{
     const chip=make("span","production-market-item"),resource=window.SunpatchEstateArt.icon(id,22);
     if(resource)chip.append(resource);
     chip.append(qty+" "+production.product(id)[qty===1?"singular":"plural"]);
     return chip;
    }));
   }
   const seconds=Math.max(0,Math.ceil((order.dueAt-clock)/1000));
   text(view.clock,`${seconds}s`);
   attribute(view.clock,"title",`${seconds} seconds of patience left`);
   attribute(view.clock,"data-urgent",String(seconds<=15));
   const missing={};
   for(const [crop,quantity] of Object.entries(order.items)){
    const eligible=market.stockForOrder(farm,crop,order.grade);
    if(quantity>eligible)missing[crop]=quantity-eligible;
   }
   const summary=itemList(missing);
   const incentive=market.INCENTIVES[order.incentive];
   const payout=market.orderReward(farm,order),reward=counter?"":` · ${payout} gold`;
   const receipt=incentive?` · ${incentive.receipt}`:"";
   text(view.availability,(summary?`Needs ${summary}`:"Ready to serve")+reward+receipt);
   const special=market.artisanOrder(farm,order);
   view.special.hidden=!special;
   if(special)text(view.special,"Serve with handcrafted stock · "+special.earned.toLocaleString()+" gold");
   view.actions.hidden=!counter;
   view.serve.disabled=!counter||!market.canServe(farm,order.id);
   text(view.serve,`Serve · ${payout} gold`);
   window.SunpatchPolish.explain(view.serve,farm,0,summary?["Needs "+summary]:farm.market.clock>=order.dueAt?["Customer left"]:[]);
   attribute(view.serve,"aria-label",`Serve ${order.name} for ${payout} gold`);
   for(const [id,button] of Object.entries(view.incentives)){
    button.hidden=!counter||Boolean(incentive);
    button.disabled=!counter||!market.canIncentivize(farm,order.id,id);
    const {label,price,extraMs}=market.INCENTIVES[id];
    window.SunpatchPolish.explain(button,farm,price,farm.market.clock>=order.dueAt?["Customer left"]:[]);
    attribute(button,"aria-label",`${label} for ${order.name}, ${price} gold. Adds ${extraMs/1000} seconds.`);
   }
  }
 }
 function renderStock(farm,demand){
  // Sort the display only; preserve demand/shortage priorities elsewhere.
  const sorted=[...demand].sort((a,b)=>b.stock-a.stock||production.product(a.crop).name.localeCompare(production.product(b.crop).name));
  if(stockPointers.size||performance.now()<stockInteractionUntil)return;
  const key=JSON.stringify([farm.market.tier,sorted,farm.production.reserve,market.wholesaleValue(farm),farm.production.lots.market]);
  if(stockKey!==key){
   stockKey=key;
   wholesalePayout=market.wholesaleValue(farm);
   const next=document.createElement("tbody");
   next.append(...sorted.map(row=>{
    const crop=production.product(row.crop);
    const entry=make("tr");entry.dataset.item=row.crop;
    const name=make("th",null,crop.name);
    const icon=window.SunpatchEstateArt.icon(row.crop,21);if(icon)name.prepend(icon);
    name.scope="row";
    const balance=make("td",null,row.shortage?`Short ${row.shortage}`:row.surplus?`Surplus ${row.surplus}`:"Even");
    balance.dataset.tone=row.shortage?"short":row.surplus?"surplus":"neutral";
    const grades=production.grades(farm,"market",row.crop);
    const detail=Object.entries(grades).filter(([grade])=>grade!=="standard").map(([grade,count])=>count+" "+grade).join(" · ");
    entry.append(name,make("td",null,`${row.stock} / ${market.stockCapacity(farm)}${lowStock(row)?" · Low":""}${detail?" · "+detail:""}`),make("td",null,String(row.requested)),balance);
    const stored=farm.production.reserve[row.crop]||0;
    if(stored){
     const note=make("small",null,`Reserve: ${stored} · Staff restock automatically`);
     name.append(note);
     const release=make("button","secondary",`Manual restock (${stored})`);
     release.type="button";
     release.disabled=!market.stockRoom(farm,row.crop);
     release.addEventListener("click",()=>{
      const live=getFarm();
      const result=production.transferReserve(live,row.crop,"market",live.production.reserve[row.crop]||0);
      if(result.ok)onChange(result);
      showMessage(result.message);render();
     });
     const manual=make("details");
     manual.append(make("summary",null,"Manual override"),release);
     name.append(manual);
    }
    return entry;
   }));
   const scroll=dialog.querySelector(".sunpatch-scroll"),top=scroll?.scrollTop;
   window.SunpatchPolish.syncControls(stockRows,next);
   if(scroll&&top!==undefined&&scroll.scrollTop!==top)scroll.scrollTop=top;
  }
  $("marketWholesale").hidden=!counter||!wholesalePayout;
  $("sellMarketSurplus").disabled=!counter||!wholesalePayout;
  text($("sellMarketSurplus"),wholesalePayout?`Sell surplus · ${wholesalePayout} gold`:"Sell surplus");
 }
 function renderStaff(farm,now){
  const {hirePrice,dailyWage}=market.MARKET_WORKER;
  const name=rules.operations.employeeName(farm,"market",market.MARKET_WORKER.name);
  const duty=rules.operations.employeeDuty(farm,"market",manualCounter&&tab==="orders"?"market":"");
  const ops=rules.operations,actor=ops.workingPerson(farm,"market");
  window.SunpatchEmployeeIdentities.paintPortrait($("marketStaffPanel").querySelector(".market-staff-portrait"),
   ops.employeeVisual(name,actor.identity,farm));
  const hired=farm.market.worker.hired,cover=rules.operations.extraStaff(farm,"market",now);
  text($("marketStaffStatus"),hired||cover?`${rules.operations.employeeName(farm,"market",name,true)} · ${duty.label}${duty.reason?" · "+duty.reason:""}`:"You’re running the counter");
  text($("marketStaffPay"),cover?.until?"Temporary coverage · prepaid for this shift":hired?`${rules.operations.workforceWage(farm,"market",rules.operations.payInfo(farm,"market",dailyWage).currentWage)} gold per Sunpatch day`:
   `${hirePrice} gold to hire ${name} · ${dailyWage} gold per shift`);
  const hire=$("hireMarketWorker"),dismiss=$("dismissMarketWorker");
  hire.hidden=!(counter||staffAccess)||hired;
  hire.disabled=!(counter||staffAccess)||!market.canHire(farm,now);
  window.SunpatchPolish.explain(hire,farm,hirePrice+dailyWage);
  text(hire,`Hire ${name} · ${hirePrice+dailyWage} gold`);
  dismiss.hidden=!(counter||staffAccess)||!hired;
  text(dismiss,confirmDismiss?`Confirm dismissal of ${name}`:`Dismiss ${name}`);
 }
 function render(events=[]){
  const farm=getFarm();
  if(!farm?.market)return;
  const demand=market.demand(farm);
  const shortage=demand.reduce((max,row)=>row.shortage>(max?.shortage||0)?row:max,null);
  const low=demand.find(lowStock);
  const surplus=demand.reduce((max,row)=>row.surplus>(max?.surplus||0)?row:max,null);
  const focus=shortage||low||surplus;
  const crop=focus&&production.product(focus.crop);
  demandButton.disabled=false;
  attribute(demandButton,"data-tone",shortage?"short":low?"low":surplus?"surplus":"neutral");
  text(demandButton,shortage?`Need ${crop.icon} ×${shortage.shortage}`:
   low?`Low ${crop.icon} ×${low.stock}`:surplus?`Extra ${crop.icon} ×${surplus.surplus}`:"Market stock");
  const signal=shortage?`Market demand. ${crop.name}, ${shortage.shortage} short.`:
   low?`Market stock is low. ${crop.name}, ${low.stock} left.`:
   surplus?`Market stock. ${crop.name}, ${surplus.surplus} in surplus.`:"";
  attribute(demandButton,"aria-label",signal||"Market stock and demand");
  text($("marketSignal"),signal);
  if(!dialog.open)return;
  let schedule=dialog.querySelector(".market-schedule");
  if(!schedule){
   schedule=document.createElement("p");schedule.className="market-schedule";
   dialog.querySelector(".market-tabs")?.after(schedule,arrangeCover);
  }
  const availability=market.tradeAvailability(farm),hours=availability.hours,waiting=Object.values(farm.production.holding).reduce((a,b)=>a+b,0)+rules.artisan.total(farm,"holding");
  const staffingGap=availability.code==="staffing";
  text(schedule,`${hours.shift.text} · ${hours.label} · ${availability.label}${waiting?" · Delivery bay "+waiting+" waiting":""}`);
  arrangeCover.hidden=!staffingGap||tab==="staff";
  text(shifts,staffingGap?"Arrange market coverage":"Market hours & coverage");
  contracts.hidden=farm.unlocked<24;
  const count=farm.market.orders.length;
  const now=farm.dayClock;
  const onDuty=market.status(farm,now)==="working";
  takeover.hidden=!counter||tab!=="orders"||!onDuty;
  takeover.setAttribute("aria-pressed",String(manualCounter));
  text(takeover,manualCounter?"Hand counter back":"Work counter yourself");
  const action=market.workerDuty(farm,now,manualCounter&&tab==="orders");
  text($("marketSummary"),`${count} waiting · ${counter?(onDuty?
   rules.operations.employeeName(farm,"market",market.MARKET_WORKER.name,true)+" · "+(action.reason||action.state):"At the counter"):"Market forecast"}`);

  $("marketGo").hidden=counter||!rules.totalProduce(farm);
  handmadeLink.hidden=!rules.artisan.total(farm,"market");
  if(tab==="orders")renderOrders(farm);
  if(tab==="stock"){
   renderStock(farm,demand);
   const locations=["market","pantry","reserve","baked","juice-finished"];
   const key=JSON.stringify(locations.map(id=>farm.artisan.lots[id]))+market.openForTrade(farm);
   if(handcrafted.open&&key!==handmadeKey){
    handmadeKey=key;
    window.SunpatchPolish.syncControls(handmadeContent,artisanStock(farm,locations));
   }
  }
  if(tab==="staff")renderStaff(farm,now);
  const update=events.findLast?.(event=>event.type==="expired"||event.type==="served");
  if(update?.message)showMessage(update.message);
 }

 for(const [id,suffix] of Object.entries(TABS))$("market"+suffix+"Tab").addEventListener("click",()=>selectTab(id));
 demandButton.addEventListener("click",()=>show(false));
 $("closeMarket").addEventListener("click",()=>dialog.close());
 $("marketGo").addEventListener("click",()=>{dialog.close();onGoMarket();});
 $("hireMarketWorker").addEventListener("click",()=>run(farm=>market.hire(farm),true));
 $("dismissMarketWorker").addEventListener("click",()=>{
  if(!confirmDismiss){confirmDismiss=true;render();return;}
  confirmDismiss=false;
  run(market.dismiss,true);
 });
 $("sellMarketSurplus").addEventListener("click",()=>run(market.wholesale));
 render();
 return {dialog,inspect:()=>show(false,undefined,false,true),atCounter:()=>dialog.open&&counter&&tab==="orders"&&manualCounter,openStaff:()=>show(false,undefined,true),open:note=>show(true,note),close:()=>dialog.close(),render,isOpen:()=>dialog.open,blocksPlay:()=>dialog.open};
}

window.SunpatchMarketUI={mount};
})();
