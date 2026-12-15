/* The restaurant stores ordinary graded lots; dispatch uses the existing farm stock and ledger. */
(function(root){
"use strict";
const initial=()=>({stock:{},shipments:[],targets:{carrot:12,milk:8,eggs:10,corn:10,butter:6},nextShipment:1,
 finance:{revenue:0,ingredients:0,suppliers:0,wages:0}});
const integer=(value,max=1e9)=>Number.isSafeInteger(value)&&value>=0?Math.min(value,max):0;
function create(rules,catalog){
 const production=rules.production,keys=new Set(Object.values(catalog.MENU).flatMap(meal=>meal.inputs.map(input=>input.id)));
 const sources=["reserve","logistics-warehouse","market","pantry"];
 const counts=lot=>production.sum(lot||{});
 const capacity=state=>90+(state.upgrades.kitchen?90:0)+(state.upgrades.beverage?30:0);
 const count=state=>Object.values(state.stock).reduce((n,lot)=>n+counts(lot),0);
 const room=state=>Math.max(0,capacity(state)-count(state)-state.shipments.reduce((n,trip)=>n+counts(trip.lot),0));
 const label=id=>catalog.SUPPLIERS[id]?.name||production.product(id)?.name||root.SunpatchBakery?.RECIPES[id]?.name||id;
 const sourceLabel={reserve:"Farm reserve","logistics-warehouse":"Dispatch warehouse",market:"Market",pantry:"Farm pantry",supplier:"Supplier"};
 function put(state,id,lot){
  if(counts(lot))production.merge(state.stock[id]??={},lot);
 }
 function take(state,id,lot){
  const target=state.stock[id];
  for(const [grade,amount] of Object.entries(lot))if(!(target[grade]-=amount))delete target[grade];
  if(!counts(target))delete state.stock[id];
 }
 function finance(farm,key,value){
  if(Number.isSafeInteger(value)&&value>0)farm.restaurant.finance[key]+=value;
 }
 function normalize(state,raw){
  const restoreLot=raw=>Object.fromEntries(production.GRADES.map(grade=>[grade,integer(raw?.[grade],500)]).filter(([,n])=>n));
  for(const id of keys){
   if(raw.stock?.[id])put(state,id,restoreLot(raw.stock[id]));
   if(Number.isInteger(raw.targets?.[id]))state.targets[id]=integer(raw.targets[id],120);
  }
  for(const trip of (Array.isArray(raw.shipments)?raw.shipments:[]).slice(0,3)){
   const lot=restoreLot(trip?.lot);
   if(!trip||!keys.has(trip.product)||!Object.hasOwn(sourceLabel,trip.from)||!counts(lot)||!integer(trip.id)||
    state.shipments.some(previous=>previous.id===trip.id))continue;
   state.shipments.push({id:trip.id,product:trip.product,from:trip.from,lot,due:integer(trip.due,1e13)});
  }
  state.nextShipment=Math.max(1,integer(raw.nextShipment),...state.shipments.map(trip=>trip.id+1));
  for(const key of Object.keys(state.finance))state.finance[key]=integer(raw.finance?.[key],Number.MAX_SAFE_INTEGER);
 }
 function eligible(farm,id,from){
  return from==="market"?production.availableMarket(farm,id):production.grades(farm,from,id);
 }
 function quote(farm,id,asked,allowSupplier=true){
  const state=farm.restaurant;
  if(!keys.has(id)||!state.built)return {reason:"Choose an ingredient from the restaurant menu."};
  if(state.shipments.length>=3)return {reason:"Three deliveries are already on the way."};
  const maximum=Math.min(room(state),integer(asked,120));
  if(!maximum)return {reason:"The restaurant stockroom has no free space."};
  for(const from of sources){
   const lot=production.allocate(eligible(farm,id,from),maximum);
   if(counts(lot))return {from,lot,count:counts(lot),cost:0,duration:4500};
  }
  const supplier=catalog.SUPPLIERS[id];
  if(!allowSupplier||!supplier||!state.suppliers)return {reason:"No unreserved farm stock for "+label(id)+"."};
  const affordable=Math.min(maximum,Math.max(0,Math.floor((farm.coins-rules.seedReserve(farm))/supplier.price)));
  if(!affordable)return {reason:"Need "+supplier.price+" gold per "+label(id)+" plus the seed reserve."};
  return {from:"supplier",lot:{standard:affordable},count:affordable,cost:affordable*supplier.price,duration:12000};
 }
 function enqueue(farm,id,amount){
  const state=farm.restaurant,offer=quote(farm,id,amount);
  if(!offer.lot)return {ok:false,message:offer.reason};
  if(offer.from==="supplier"){
   rules.recordCoins(farm,-offer.cost,"expenses",{label:"Restaurant supplier · "+label(id)});
   finance(farm,"suppliers",offer.cost);
  }else{
   const stock=production.stock(farm,offer.from);
   production.removeGrades(farm,offer.from,id,offer.lot);
   if(!(stock[id]-=offer.count))delete stock[id];
  }
  state.shipments.push({id:state.nextShipment++,product:id,from:offer.from,lot:offer.lot,due:Math.floor(farm.dayClock)+offer.duration});
  return {ok:true,message:offer.count+" "+label(id)+" on the way from "+sourceLabel[offer.from]+"."};
 }
 function deliver(farm){
  const state=farm.restaurant;
  if(!state.shipments.some(trip=>trip.due<=farm.dayClock))return false;
  state.shipments=state.shipments.filter(trip=>{
   if(trip.due>farm.dayClock)return true;
   put(state,trip.product,trip.lot);return false;
  });
  return true;
 }
 function target(farm,id,value){
  if(!keys.has(id)||!Number.isSafeInteger(value)||value<0||value>120)return false;
  farm.restaurant.targets[id]=value;return true;
 }
 function plan(farm,priority=[]){
  const state=farm.restaurant;
  for(const id of new Set([...priority,...Object.keys(state.targets)])){
   const onWay=state.shipments.filter(trip=>trip.product===id).reduce((n,trip)=>n+counts(trip.lot),0);
   const desired=Math.max(state.targets[id]||0,priority.includes(id)?4:0);
   const need=desired-counts(state.stock[id])-onWay;
   if(need>0&&enqueue(farm,id,need).ok)return true;
  }
  return false;
 }
 return {capacity,count,room,label,sourceLabel,normalize,put,take,finance,quote,enqueue,deliver,target,plan,counts};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchRestaurantStock=api;
})(typeof globalThis!=="undefined"?globalThis:this);
