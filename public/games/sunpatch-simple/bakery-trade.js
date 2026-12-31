/* Bakery shelf life, service history and explicitly accepted advance orders. */
(function(root){
"use strict";
function create(rules,api){
 const production=rules.production,day=rules.WORKER_DAY_MS,hour=day/24;
 const define=()=>({clock:0,shelf:{},reputation:60,history:[],movements:[],movementTotals:{},repeat:{},lastOrdersDay:0,pausedDay:0,advance:null,refundDue:0,completed:0});
 const state=farm=>farm.bakery.trade??=define();
 const bound=(n,min,max,fallback)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:fallback;
 const dayOf=farm=>rules.dayNumber(farm.dayClock);
 const life=(level,recipe)=>Math.round(day*([.85,1.25,1.85][Math.min(level,2)]||.85)*(api().RECIPES[recipe]?.ingredients.cream ? .82 : 1));
 function shelfStage(farm,id,lot){
  const age=state(farm).clock-lot.at,duration=life(farm.bakery.pantryLevel,id);
  // Finished stock remains saleable at a markdown rather than silently expiring.
   return age<duration?"fresh":age<duration*1.7?"day-old":"last chance";
 }
 const factors={fresh:1,"day-old":.75,"last chance":.5,expired:0};
 function shelf(farm,id){
  const book=state(farm).shelf;
  const existing=book[id]||[],onHand=production.grades(farm,"baked",id),lots=[];
  for(const lot of existing){
   const count=Math.min(lot.count,onHand[lot.grade]||0);
   if(!count)continue;
   lots.push(count===lot.count?lot:{...lot,count});
   onHand[lot.grade]-=count;
  }
  for(const [grade,count] of Object.entries(onHand))if(count)lots.push({grade,count,at:state(farm).clock});
  // Old batches never expire, but their identical grade/age category can be compacted.
  // Use the longest supported shelf life so a later pantry upgrade cannot revive a merged cohort.
  const cutoff=state(farm).clock-Math.ceil(life(2,id)*1.7),aged=new Map(),recent=[];
  for(const lot of lots){
   if(lot.at>cutoff){recent.push(lot);continue;}
   const old=aged.get(lot.grade);
   if(old){old.count+=lot.count;old.at=Math.min(old.at,lot.at);}
   else aged.set(lot.grade,{...lot});
  }
  const compacted=[...aged.values()].sort((a,b)=>a.at-b.at).concat(recent);
  if(compacted.length)book[id]=compacted;
  else delete book[id];
  return compacted;
 }
 function register(farm,id,count,grade,restoredAt){
  const book=state(farm).shelf,lots=book[id]??=[],last=lots.at(-1),at=restoredAt??state(farm).clock;
  // Ovens can finish together. Identical short-lived batches can share a cohort.
  if(last?.grade===grade&&at>=last.at&&at-last.at<5000)last.count+=count;
  else {lots.push({count,grade,at});if(last&&at<last.at)lots.sort((a,b)=>a.at-b.at);}
 }
 function movement(farm,id,qty,from,to,reason){
  if(!Object.hasOwn(api().RECIPES,id)||!Number.isSafeInteger(qty)||qty<=0)return;
  const book=state(farm),rows=book.movements??=[],totals=book.movementTotals??={};
  const key=[id,from,to,reason].join("|");
  totals[key]=(totals[key]||0)+qty;
  const at=Math.floor(farm.dayClock||0),last=rows.at(-1);
  if(last&&last.id===id&&last.from===from&&last.to===to&&last.reason===reason&&last.at===at)last.qty+=qty;
  else rows.push({id,qty,from,to,reason,at});
  if(rows.length>200)rows.splice(0,rows.length-200);
 }
 function remove(farm,id,picks,to="bakery-retail",reason="customer order"){
  const grades={},lots=state(farm).shelf[id];
  let count=0;
  for(const {lot,qty} of picks){
   lot.count-=qty;count+=qty;
   grades[lot.grade]=(grades[lot.grade]||0)+qty;
  }
  if(!count)return;
  production.removeGrades(farm,"baked",id,grades);
  if(!(farm.bakery.products[id]-=count))delete farm.bakery.products[id];
  state(farm).shelf[id]=lots.filter(lot=>lot.count>0);
  movement(farm,id,count,"baked",to,reason);
 }
 function protectedLots(farm,id,lots){
  const order=state(farm).advance,holds=new Map();
  if(!order?.reserve||!order.items[id])return holds;
  let remaining=order.items[id];
  // Hold the youngest eligible stock to give it the best chance of lasting until collection.
  for(const item of [...lots].reverse()){
   if(!remaining)break;
   if(shelfStage(farm,id,item)!=="fresh"||production.GRADES.indexOf(item.grade)<production.GRADES.indexOf(order.minimum))continue;
   const amount=Math.min(item.count,remaining);
   holds.set(item,amount);remaining-=amount;
  }
  return holds;
 }
 function pick(farm,id,count,{minimum="standard",purpose="counter",fresh=false}={}){
  const lots=shelf(farm,id),holds=purpose==="advance"?null:protectedLots(farm,id,lots);
  const picks=[];
  for(const lot of lots){
   if(count<=0)break;
   const stage=shelfStage(farm,id,lot);
   if(stage==="expired"||((fresh||minimum!=="standard")&&stage!=="fresh")||
    (purpose==="clearance"&&stage==="fresh")||production.GRADES.indexOf(lot.grade)<production.GRADES.indexOf(minimum))continue;
   const qty=Math.min(count,lot.count-(holds?.get(lot)||0));
   if(qty){picks.push({lot,qty,stage});count-=qty;}
  }
  return picks;
 }
 const count=picks=>picks.reduce((n,row)=>n+row.qty,0);
 const value=(id,picks,factor)=>picks.reduce((n,{lot,qty,stage})=>
  n+production.proceeds(id,{[stage==="fresh"?lot.grade:"standard"]:qty},factor*factors[stage]),0);
 function listFinished(farm){return [...new Set([...Object.keys(farm.bakery.products),...rules.artisan.lots(farm,"baked").map(lot=>lot.id)])].filter(id=>farm.bakery.licenses[id]&&api().RECIPES[id]);}
 function stockInfo(farm,id){
  const lots=shelf(farm,id),holds=protectedLots(farm,id,lots);
  return lots.reduce((info,lot)=>{
   const stage=shelfStage(farm,id,lot);
   info[stage]+=lot.count;
   if(stage!=="expired")info.saleable+=lot.count-(holds.get(lot)||0);
   info.reserved+=holds.get(lot)||0;
   return info;
  },{fresh:0,"day-old":0,"last chance":0,expired:0,reserved:0,saleable:0});
 }
 function record(farm,type,{gold=0,units=0,customer,score=0}={}){
  const book=state(farm);
  book.reputation=Math.max(15,Math.min(95,book.reputation+score));
  if(Number.isInteger(customer)&&score>0)book.repeat[customer]=Math.min(20,(book.repeat[customer]||0)+1);
  book.history.push({day:dayOf(farm),type,gold,units});
  if(book.history.length>56)book.history.shift();
 }
 function accepting(farm){
  const now=farm.dayClock,ops=rules.operations,hours=ops.opening(farm,"bakery",now),shift=hours.shift.index;
  const closing=[8,13,24][hours.level]*hour;
  return api().openForTrade(farm,now)&&state(farm).pausedDay!==dayOf(farm)&&now%day<closing-.5*hour&&shift<=hours.level;
 }
 function toggle(farm){
  const book=state(farm);
  book.pausedDay=book.pausedDay===dayOf(farm)?0:dayOf(farm);
  return {ok:true,message:book.pausedDay?"New orders paused for today. Waiting orders can still be served.":"New orders can resume during ordering hours."};
 }
 function forecast(farm){
  const book=state(farm),date=dayOf(farm),shift=rules.operations.clock(farm).index;
  const rush=date%6===0||shift===0&&farm.dayClock%day>=4*hour;
  const pace=Math.round((rush?17800:21000)*(1-(book.reputation-60)*.009));
  const recent=book.history.filter(entry=>entry.day>=date-2);
  return {reputation:book.reputation,pace,rush,accepting:accepting(farm),
   sales:recent.reduce((n,e)=>n+e.gold,0),served:recent.filter(e=>e.type==="served"||e.type==="partial").length,
   walked:recent.filter(e=>e.type==="walkout").length,waste:recent.reduce((n,e)=>n+(e.type==="waste"?e.units:0),0)};
 }
 function quoteOrder(farm,order){
  if(api().isCafeOrder?.(order))return api().cafeQuote(farm,order);
  const available={},items={},expired=!order||order.dueAt<=farm.bakery.clock;
  if(expired)return {count:0,earned:0,complete:false,items,available,picks:{}};
  const picks={},artisanPicks=[],requested=production.sum(order.items);
  for(const [id,qty] of Object.entries(order.items)){
   const portion=pick(farm,id,qty,{fresh:order.kind==="premium"});
   picks[id]=portion;
   const normal=count(portion),handmade=rules.artisan.orderStock(farm,id,qty-normal,order.kind==="premium"?"premium":"standard","baked");
   artisanPicks.push(...handmade);
   const supplied=normal+handmade.reduce((sum,lot)=>sum+lot.count,0);
   if(supplied){items[id]=supplied;available[id]=supplied;}
  }
  const total=production.sum(items),complete=total===requested;
  if(!complete&&(!order.partial||total<Math.ceil(requested*.5)))return {count:0,earned:0,complete,items:{},available,picks:{}};
  const base=Object.entries(order.items).reduce((n,[id,qty])=>n+production.unit(id)*qty,0);
  const factor=base?order.reward/base:1;
  let earned=0,hasOlder=false;
  for(const [id,portion] of Object.entries(picks)){
   hasOlder||=portion.some(row=>row.stage!=="fresh");
   const ratio=value(id,portion,1),standard=portion.reduce((n,{qty,stage})=>n+Math.floor(production.unit(id)*factors[stage])*qty,0);
   earned+=Math.round(standard*factor)+Math.max(0,ratio-standard);
  }
  if(complete&&!hasOlder&&!artisanPicks.length)earned=order.reward+Object.entries(picks).reduce((bonus,[id,portion])=>
   bonus+Math.max(0,value(id,portion,1)-production.unit(id)*count(portion)),0);
  earned+=artisanPicks.reduce((sum,lot)=>sum+lot.earned,0);
  return {items,available,picks,artisanPicks,count:total,earned,complete,hasOlder};
 }
 function surplus(farm,olderOnly=false){
  const held={},items={},picks={};
  for(const order of farm.bakery.orders)if(order.dueAt>farm.bakery.clock)
   for(const [id,n] of Object.entries(order.items))held[id]=(held[id]||0)+n;
  let units=0,earned=0;
  for(const id of Object.keys(farm.bakery.products)){
   // Walk-in demand and advance commitments are both protected before clearance.
   const eligible=stockInfo(farm,id).saleable;
   const ordinary=pick(farm,id,Math.max(0,eligible-(held[id]||0)),{purpose:olderOnly?"clearance":"counter"});
   if(!ordinary.length)continue;
   picks[id]=ordinary;items[id]=count(ordinary);
   units+=items[id];earned+=value(id,ordinary,.72);
  }
  return {count:units,earned,items,picks};
 }
 function offer(farm){
  const book=state(farm),date=dayOf(farm);
  if(book.advance)return book.advance;
  if(farm.bakery.level<2||book.lastOrdersDay===date||book.refundDue)return null;
  const recipes=Object.keys(farm.bakery.licenses).filter(id=>api().recipeSupplyReady(farm,id));
  if(!recipes.length)return null;
  const premium=farm.bakery.level>=4&&book.reputation>=68&&date%3!==0;
  const product=recipes[(date+book.completed)%recipes.length],amount=api().RECIPES[product].yield*(farm.bakery.level>=4?3:2);
  const kind=premium?(date%2?"Hotel breakfast":"Reception catering"):date%2?"Community celebration":"Local business lunch";
  const items={[product]:amount};
  if(farm.bakery.level>=4&&recipes.length>1){
   const side=recipes[(recipes.indexOf(product)+1)%recipes.length];
   items[side]=api().RECIPES[side].yield;
  }
  const base=Object.entries(items).reduce((n,[id,qty])=>n+production.unit(id)*qty,0);
  const reward=Math.round(base*(premium?2:1.55));
  return {key:"bakery-"+date,name:kind,items,minimum:premium?"premium":"standard",
   due:Math.round(date*day+4*hour),reward,deposit:Math.round(reward*.20),accepted:false};
 }
 const ingredientsOnHand=(farm,from,id)=>from==="market"?production.availableMarket(farm,id):production.grades(farm,from,id);
 const rawStock=(farm,from,id)=>production.sum(ingredientsOnHand(farm,from,id));
 function takeIngredient(farm,from,id,amount,best){
  const lot=production.allocate(ingredientsOnHand(farm,from,id),amount,"standard",best);
  const used=production.sum(lot),stock=production.stock(farm,from);
  if(used){
   production.removeGrades(farm,from,id,lot);
   if(!(stock[id]-=used))delete stock[id];
  }
  return lot;
 }
 function ingredientHold(farm,recipe,from,id){
  return state(farm).advance?.ingredients?.[recipe]?.[from]?.[id];
 }
 function ingredientAvailable(farm,recipe,from,id){
  return rawStock(farm,from,id)+production.sum(ingredientHold(farm,recipe,from,id)||{});
 }
 function heldSpace(farm,from,id){
  return Object.values(state(farm).advance?.ingredients||{}).reduce((sum,slots)=>
   sum+production.sum(slots[from]?.[id]||{}),0);
 }
 function useHeld(farm,recipe,from,id,amount,best){
  const hold=ingredientHold(farm,recipe,from,id);
  const taken=production.allocate(hold||{},amount,"standard",best);
  for(const [grade,qty] of Object.entries(taken))if(!(hold[grade]-=qty))delete hold[grade];
  return taken;
 }
 function restoreHold(farm,orderKey,recipe,from,id,lot){
  const order=state(farm).advance;
  if(order?.key!==orderKey)return false;
  const section=(order.ingredients[recipe]??={})[from]??={};
  production.merge(section[id]??={},lot);
  return true;
 }
 function returnIngredients(farm,order){
  for(const slots of Object.values(order.ingredients||{}))for(const [from,products] of Object.entries(slots))
   for(const [id,lot] of Object.entries(products)){
    const qty=production.sum(lot),stock=production.stock(farm,from);
    if(qty){production.add(farm,from,id,lot);stock[id]=(stock[id]||0)+qty;}
   }
 }
 function line(farm,order,id){
  return count(pick(farm,id,order.items[id],{minimum:order.minimum,purpose:"advance",fresh:true}));
 }
 function reserve(farm,order){
  order.reserve=true;
  let added=0;
  for(const [recipe,qty] of Object.entries(order.items)){
   const inOven=farm.bakery.jobs.filter(job=>job.recipe===recipe&&production.GRADES.indexOf(job.grade||"standard")>=production.GRADES.indexOf(order.minimum)).length*api().RECIPES[recipe].yield;
   const batches=Math.ceil(Math.max(0,qty-line(farm,order,recipe)-inOven)/api().RECIPES[recipe].yield);
   for(const [index,{id,from,qty:needed}] of api().recipeInputs(recipe).entries()){
    const hold=ingredientHold(farm,recipe,from,id);
    const prep=farm.bakery.prep?.recipe===recipe&&farm.bakery.prep.added.includes(index)?needed:0;
    const amount=Math.min(rawStock(farm,from,id),Math.max(0,needed*batches-prep-production.sum(hold||{})));
    if(!amount)continue;
    const taken=takeIngredient(farm,from,id,amount,order.minimum==="premium");
    restoreHold(farm,order.key,recipe,from,id,taken);
    added+=production.sum(taken);
   }
  }
  return {ok:true,message:added?added+" ingredients reserved. Qualifying baked stock is held for this order.":"Qualifying baked stock is held. No additional ingredients could be set aside."};
 }
 function closeOrder(farm,order,type){
  const book=state(farm);
  returnIngredients(farm,order);
  if(type!=="delivered"){
   book.refundDue+=order.deposit;
   settleRefund(farm);
   record(farm,type,{score:type==="missed advance"?-3:-1});
  }else book.completed++;
  book.advance=null;
 }
 function settleRefund(farm){
  const book=state(farm),amount=Math.min(book.refundDue,farm.coins);
  if(!amount)return false;
  rules.recordCoins(farm,-amount,"expenses",{category:"otherExpense",label:"Bakery advance deposit refunded"});
  book.refundDue-=amount;
  return true;
 }
 function pickupBlock(farm,order){
  if(!order?.accepted)return "Accept the order first.";
  if(!api().openForTrade(farm,farm.dayClock))return "The bakery must be open for pickup.";
  if(farm.dayClock<order.due-hour)return "Pickup opens one game hour before the collection time.";
  if((order.lateTime||0)>=2*hour)return "The late pickup window has passed.";
  if(Object.keys(order.items).some(id=>line(farm,order,id)<order.items[id]))return "More fresh stock at the required grade is needed.";
  return "";
 }
 function advance(farm,action,key){
  const order=offer(farm),book=state(farm);
  const fail=message=>({ok:false,message});
  if(!order||order.key!==key)return fail("This offer is no longer available.");
  if(action==="accept"&&!order.accepted){
   book.advance={...order,accepted:true,ingredients:{}};
   book.lastOrdersDay=dayOf(farm);
   rules.recordCoins(farm,order.deposit,"revenue",{category:"bakery",label:"Bakery advance deposit · "+order.name});
   return {ok:true,message:"Advance order accepted. The deposit is refundable if the order is cancelled or missed."};
  }
  if(!order.accepted)return fail("Accept the order first.");
  if(!["reserve","cancel","fulfil"].includes(action))return fail("Choose an order action.");
  if(action==="reserve")return reserve(farm,order);
  if(action==="cancel"){closeOrder(farm,order,"cancelled advance");return {ok:true,message:"Order cancelled. Reserved stock released and the deposit refunded or payable as cash becomes available."};}
  const blocker=pickupBlock(farm,order);
  if(blocker)return fail(blocker);
  for(const [id,qty] of Object.entries(order.items))remove(farm,id,pick(farm,id,qty,{minimum:order.minimum,purpose:"advance",fresh:true}),"bakery-retail","advance order");
  const late=(order.lateTime||0)>hour/4,earned=Math.max(0,Math.round(order.reward*(late ? .8 : 1))-order.deposit);
  rules.recordCoins(farm,earned,"revenue",{category:"bakery",label:"Bakery advance collection · "+order.name});
  record(farm,"advance delivered",{gold:earned+order.deposit,units:production.sum(order.items),score:late?1:3});
  closeOrder(farm,order,"delivered");
  return {ok:true,earned,message:late?"Picked up late. The agreed late discount was applied.":"Advance order collected."};
 }
 function advanceTime(farm,elapsed,paused){
  if(paused)return; // Paid advance pickup grace and shelf aging use the trade clock.
  const book=state(farm);
  book.clock+=elapsed;
  if(book.advance&&farm.dayClock>book.advance.due)
   book.advance.lateTime=(book.advance.lateTime||0)+Math.min(elapsed,farm.dayClock-book.advance.due);
 }
 function tick(farm){
  const book=state(farm);
  let changed=settleRefund(farm);
  if(book.advance&&(book.advance.lateTime||0)>=hour*2){
   closeOrder(farm,book.advance,"missed advance");changed=true;
  }
  // Finished bakery goods remain in stock until an explicit sale or transfer.
  return changed;
 }
 function restore(raw,bakery){
  const book=define();
  if(!raw)return book;
  book.reputation=Number.isFinite(raw.reputation)?Math.max(15,Math.min(95,Math.round(raw.reputation*4)/4)):60;
  book.clock=bound(raw.clock,0,bakery.clock,bakery.clock);
  book.completed=bound(raw.completed,0,100000,0);
  const routeName=v=>typeof v==="string"&&v.length<=60&&/^[a-z0-9 -]+$/.test(v);
  const routes=["oven","baked","bakery-retail","grocery-reserved","grocery-freight","regional-freight","grocery-transit","grocery-backroom","grocery","grocery-retail","market","reserve","pantry","holding","carried","loaded","waste"];
  for(const row of (Array.isArray(raw.movements)?raw.movements:[]).slice(-200)){
   if(!row||!Object.hasOwn(api().RECIPES,row.id)||!bound(row.qty,1,1e9,0)||!routes.includes(row.from)||!routes.includes(row.to)||!routeName(row.reason)||!Number.isSafeInteger(row.at)||row.at<0)continue;
   book.movements.push({id:row.id,qty:row.qty,from:row.from,to:row.to,reason:row.reason,at:row.at});
  }
  for(const [key,qty] of Object.entries(raw.movementTotals||{})){
   const [id,from,to,reason,...extra]=key.split("|");
   if(!extra.length&&Object.hasOwn(api().RECIPES,id)&&routes.includes(from)&&routes.includes(to)&&routeName(reason)&&bound(qty,1,Number.MAX_SAFE_INTEGER,0))book.movementTotals[key]=qty;
  }
  book.refundDue=bound(raw.refundDue,0,100000,0);
  book.lastOrdersDay=bound(raw.lastOrdersDay,0,1e8,0);
  book.pausedDay=bound(raw.pausedDay,0,1e8,0);
  const mass=(lot,max=100000)=>Object.fromEntries(production.GRADES.flatMap(grade=>bound(lot?.[grade],1,max,0)?[[grade,lot[grade]]]:[]));
  for(const [id,lots] of Object.entries(raw.shelf||{}))if(bakery.products[id]&&Array.isArray(lots)){
   book.shelf[id]=lots.slice(-600).filter(row=>production.GRADES.includes(row?.grade)&&bound(row.at,0,book.clock,-1)>=0&&bound(row.count,1,100000,0))
    .map(({grade,count,at})=>({grade,count,at})).sort((a,b)=>a.at-b.at);
  }
  const types=["served","partial","walkout","waste","clearance","advance delivered","missed advance","cancelled advance"];
  book.history=Array.isArray(raw.history)?raw.history.slice(-56).filter(row=>types.includes(row?.type)).map(row=>({
   type:row.type,day:bound(row.day,1,1e8,1),gold:bound(row.gold,0,1e8,0),units:bound(row.units,0,1e6,0)})):[];
  for(let i=0;i<8;i++)if(bound(raw.repeat?.[i],1,20,0))book.repeat[i]=raw.repeat[i];
  const saved=raw.advance,items=Object.fromEntries(Object.entries(saved?.items||{}).filter(([recipe,qty])=>bakery.licenses[recipe]&&bound(qty,1,32,0)));
  if(saved?.accepted&&/^bakery-\d+$/.test(saved.key)&&Object.keys(items).length&&typeof saved.name==="string"&&
   bound(saved.due,1,1e14,0)&&bound(saved.reward,1,100000,0)){
   const ingredients={};
   for(const recipe of Object.keys(items)){
    for(const {id,from,qty} of api().recipeInputs(recipe)){
     const lot=mass(saved.ingredients?.[recipe]?.[from]?.[id],qty*32);
     if(Object.keys(lot).length)((ingredients[recipe]??={})[from]??={})[id]=lot;
    }
   }
   book.advance={key:saved.key,name:saved.name.slice(0,45),due:saved.due,reward:saved.reward,
    minimum:saved.minimum==="premium"?"premium":"standard",deposit:bound(saved.deposit,0,saved.reward,0),accepted:true,reserve:saved.reserve===true,lateTime:bound(saved.lateTime,0,hour*2,0),items,ingredients};
  }
  return book;
 }
 return {define,restore,life,shelf,register,movement,stockInfo,listFinished,pick,count,value,remove,record,forecast,accepting,toggle,quoteOrder,surplus,
  offer,advance,line,pickupBlock,ingredientAvailable,takeIngredient,heldSpace,useHeld,restoreHold,ingredientHold,advanceTime,tick};
}
if(typeof module==="object"&&module.exports)module.exports={create};
root.SunpatchBakeryTrade={create};
})(typeof window==="undefined"?globalThis:window);
