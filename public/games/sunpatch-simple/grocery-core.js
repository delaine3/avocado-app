/* Grocery Store. Market's delivery ledger holds processed goods until a shelf receives them. */
(function(root){
"use strict";
const UPGRADES=[
 {name:"Village grocery",price:14000,beds:18,shelves:6,capacity:12,cold:2,counters:1,customers:4},
 {name:"Town grocery",price:26000,beds:24,shelves:10,capacity:20,cold:4,counters:2,customers:7},
 {name:"Estate grocery",price:48000,beds:36,shelves:16,capacity:30,cold:7,counters:3,customers:10},
 {name:"Sunpatch food hall",price:86000,beds:48,shelves:24,capacity:48,cold:10,counters:4,customers:14},
 ...Array.from({length:8},(_,i)=>({name:"Food hall expansion "+(i+1),price:110000+i*35000,beds:48,shelves:32+i*8,capacity:48,cold:10,counters:4,customers:14}))
];
const STORAGE=[null,...[[120,1e6],[360,1e6],[720,1.5e6],[1500,2e6],[3000,2.75e6],[6000,3.5e6],[12000,4.5e6]]
 .map(([capacity,price],i)=>({level:i+1,capacity,price}))];
const storageTypes=["dry","chill"];
const legacyPrices={dry:1600,chill:2400};
const DEPARTMENTS=["dry","chill","cold","freezer","bakery","ambient"];
const shelfLimit=level=>48+Math.max(0,level-4)*16;
const roles={cashier:"Cashier",stocker:"Shelf stocker",clerk:"Inventory clerk",manager:"Grocery Store manager"};
const amount=(n,max=1e9)=>Number.isSafeInteger(n)&&n>0?Math.min(n,max):0;
const ok=message=>({ok:true,message}),fail=message=>({ok:false,message});
function initial(){return {level:0,stock:{},backroom:{},transit:{},box:null,boxes:[],equipment:null,storage:{},shelves:[],layout:{},prices:{},discounts:{},reserves:{},routing:{},queue:[],serial:1,elapsed:0,day:0,stats:{revenue:0,units:0,customers:0,lost:0,expenses:0,sold:{},demand:{},offered:{}},auto:false,automation:0,backroomExpiry:{},threshold:4};}
function create(rules){
 const carrying=new WeakMap(); // Transient employee cargo; saves retain the actual box at receiving.
 const p=()=>rules.production,b=()=>root.SunpatchBakery,a=()=>rules.artisan;
 const spec=id=>b()?.RECIPES[id]||p().product(id);
 function category(id){
  if(Object.hasOwn(rules.CROPS,id)||id==="milk"||id==="eggs")return "farm";
  if(Object.hasOwn(b()?.RECIPES||{},id))return "bakery";
  if(Object.hasOwn(root.SunpatchJuicery?.PRODUCTS||{},id)||Object.hasOwn(root.SunpatchCreameryCatalog?.products||{},id))return "cold";
  if(root.SunpatchConfectionery?.PRODUCTS[id]?.chilled||b()?.PROCESSING[id]?.facility==="creamery")return "cold";
  if(p().isConfectionery(id)||Object.hasOwn(b()?.PROCESSING||{},id)||Object.hasOwn(p().MARKET_INGREDIENTS,id))return "ambient";
  return "";
 }
 const processed=id=>["bakery","cold","ambient"].includes(category(id));
 function shelfType(id){
  const group=category(id);
  if(group==="cold")return root.SunpatchCreameryCatalog?.tile(id)?.collection==="frozen"?"freezer":"cold";
  return group==="bakery"||group==="ambient"?group:"";
 }
 const fits=(type,id)=>Boolean(type)&&shelfType(id)===type;
 const tier=f=>{
  const g=f.grocery,t=UPGRADES[g.level-1];if(!t)return null;
  return {...t,shelves:Math.max(t.shelves,g.shelves.length),counters:g.equipment?.counters||t.counters,
   cold:Math.max(t.cold,g.shelves.filter(s=>s.type==="cold").length)};
 };
 // A fixture remains a single piece of furniture; each physical row is a stock compartment.
 const compartmentCount=type=>({ambient:4,cold:3,freezer:2,bakery:2})[type]||1;
 function slotsFor(s,capacity){
  const rows=compartmentCount(s.type),base=Math.floor(capacity/rows),remainder=capacity%rows;
  let left=s.qty||0;
  return Array.from({length:rows},(_,i)=>{
   const limit=base+Number(i<remainder);
   if(Array.isArray(s.compartments)){
    const raw=s.compartments[i]||{},id=processed(raw.id)&&fits(s.type,raw.id)?raw.id:"";
    return {id,qty:id?Math.min(limit,amount(raw.qty)):0,expires:amount(raw.expires,Number.MAX_SAFE_INTEGER),capacity:limit};
   }
   const qty=Math.min(left,limit);left-=qty;
   return {id:s.id||"",qty,expires:s.expires||0,capacity:limit};
  });
 }
 function commitSlots(s,slots,keep=false){
  const occupied=slots.filter(c=>c.qty>0),ids=new Set(occupied.map(c=>c.id));
  s.qty=occupied.reduce((n,c)=>n+c.qty,0);
  s.id=occupied[0]?.id||slots.find(c=>c.id)?.id||"";
  s.expires=Math.min(...occupied.filter(c=>c.expires).map(c=>c.expires),Infinity);
  if(!Number.isFinite(s.expires))s.expires=0;
  if(keep||ids.size>1||Array.isArray(s.compartments))s.compartments=slots.map(({id,qty,expires})=>({id,qty,expires:expires||0}));
  else delete s.compartments;
 }
 function displaySlots(f,index){
  const shelf=f.grocery.shelves[index],storage=UPGRADES[f.grocery.level-1];
  return shelf&&storage?slotsFor(shelf,storage.capacity):[];
 }
 function productsOn(f,index){const result={};for(const c of displaySlots(f,index))if(c.qty&&c.id)result[c.id]=(result[c.id]||0)+c.qty;return result;}
 function displayCount(f,id,index){
  if(index!==undefined)return displaySlots(f,index).filter(c=>c.id===id).reduce((n,c)=>n+c.qty,0);
  return f.grocery.shelves.reduce((n,s,i)=>n+displayCount(f,id,i),0);
 }
 function displayRoom(f,id,index,compartment){
  if(index===undefined)return f.grocery.shelves.reduce((n,s,i)=>n+displayRoom(f,id,i),0);
  const s=f.grocery.shelves[index];if(!s||!fits(s.type,id))return 0;
  return displaySlots(f,index).reduce((n,c,i)=>n+((compartment===undefined||i===compartment)&&(!c.qty||c.id===id)?c.capacity-c.qty:0),0);
 }
 // One batched read for catalogue and dispatch tables. The caller takes a
 // new snapshot after a stock movement or layout change.
 function displayTotals(f){
  const stock=new Map(),open=new Map(),remaining=new Map(),assigned=new Set();
  const capacity=UPGRADES[f.grocery.level-1]?.capacity||0;
  for(const shelf of f.grocery.shelves)for(const slot of slotsFor(shelf,capacity)){
   if(slot.qty){
    stock.set(slot.id,(stock.get(slot.id)||0)+slot.qty);
    if(fits(shelf.type,slot.id))remaining.set(slot.id,(remaining.get(slot.id)||0)+slot.capacity-slot.qty);
   }else{
    if(slot.id)assigned.add(slot.id);
    open.set(shelf.type,(open.get(shelf.type)||0)+slot.capacity);
   }
  }
  return {assigned,products:()=>[...stock.keys()],empty:id=>open.get(shelfType(id))||0,partial:id=>remaining.get(id)||0,count:id=>stock.get(id)||0,room:id=>(remaining.get(id)||0)+(open.get(shelfType(id))||0)};
 }
 function groceryDemand(farm){
  const demand={};
  if(!farm.grocery.level)return demand;
  for(const index of farm.grocery.shelves.keys())for(const slot of displaySlots(farm,index)){
   if(slot.id)demand[slot.id]=(demand[slot.id]||0)+Math.max(0,slot.capacity-slot.qty);
  }
  for(const from of ["grocery-reserved","grocery-freight","grocery-transit","grocery-backroom"]){
   const stock=p().stockTotals(farm,from);
   for(const id of Object.keys(demand))demand[id]=Math.max(0,demand[id]-(stock[id]||0));
  }
  return demand;
 }
 function putDisplay(f,index,id,qty,expires=0,compartment){
  const s=f.grocery.shelves[index],slots=displaySlots(f,index);let left=qty;
  const choices=slots.map((c,i)=>({c,i})).filter(({c,i})=>(compartment===undefined||compartment===i)&&(!c.qty||c.id===id)).sort((a,b)=>Number(b.c.id===id)-Number(a.c.id===id)||Number(b.c.qty>0)-Number(a.c.qty>0)||a.i-b.i);
  for(const {c} of choices){const n=Math.min(left,c.capacity-c.qty);if(!n)continue;c.id=id;c.qty+=n;c.expires=expires?Math.min(c.expires||Infinity,expires):c.expires;left-=n;}
  commitSlots(s,slots,compartment!==undefined);return qty-left;
 }
 function takeDisplay(f,index,id,qty){
  const s=f.grocery.shelves[index],slots=displaySlots(f,index);let left=qty;
  for(const c of slots)if(c.id===id&&c.qty){const n=Math.min(left,c.qty);c.qty-=n;left-=n;if(!c.qty)c.expires=0;if(!left)break;}
  commitSlots(s,slots);return qty-left;
 }
 const BUILDS={ambient:{name:"Standard shelf",cost:900},bakery:{name:"Bakery display",cost:1200},cold:{name:"Refrigerator",cost:1800},freezer:{name:"Freezer",cost:2100},till:{name:"Checkout till",cost:2200},dry:{name:"Dry storage",cost:STORAGE[1].price},chill:{name:"Cold storage",cost:STORAGE[1].price}};
 function fixtureList(g){
  const fixtures=g.shelves.map((s,index)=>({key:"shelf:"+index,type:s.type,index}));
  for(const [type,count] of [["dry",g.equipment?.dry],["chill",g.equipment?.chill],["till",g.equipment?.counters]]){
   for(let index=0;index<(count||0);index++)fixtures.push({key:type+":"+index,type,index});
  }
  return fixtures;
 }
 function floor(f){
  const g=f.grocery,fixtures=fixtureList(g),retail=fixtures.filter(item=>item.type!=="till");
  const saved=g.layout||{};
  const savedColumns=items=>Math.max(0,...items.map(item=>{
   const col=saved[item.key]?.col;return Number.isInteger(col)&&col>=0&&col<8?col+1:0;
  }));
  const columns=Math.max(retail.length>48?8:retail.length>30?6:retail.length>20?5:retail.length>9?4:3,savedColumns(retail));
  const maxRows=Math.max(12,Math.ceil((retail.length+columns)/columns),...retail.map(item=>Math.min(200,amount(saved[item.key]?.row))));
  const tills=Math.max(4,(g.equipment?.counters||0)+1,savedColumns(fixtures.filter(item=>item.type==="till")));
  const width=Math.max(610+(columns-3)*150,180+(tills-1)*134+86);
  const used=new Set(),positions={};
  const keyFor=(row,col)=>row+":"+col;
  for(const item of fixtures){
   const spot=saved[item.key],checkout=item.type==="till";
   if(!spot||!Number.isInteger(spot.row)||!Number.isInteger(spot.col)||spot.col<0||
    (checkout?spot.row!==0||spot.col>=tills:spot.row<1||spot.row>maxRows||spot.col>=columns)||
    used.has(keyFor(spot.row,spot.col)))continue;
   positions[item.key]={row:spot.row,col:spot.col};used.add(keyFor(spot.row,spot.col));
  }
  // The automatic layout sorts each department into contiguous positions along the aisles.
  for(const item of fixtures.slice().sort((a,b)=>DEPARTMENTS.indexOf(a.type)-DEPARTMENTS.indexOf(b.type))){
   if(positions[item.key])continue;
   const checkout=item.type==="till";
   for(let i=0;i<(checkout?tills:columns*maxRows);i++){
    const row=checkout?0:1+Math.floor(i/columns),col=checkout?tills-i-1:i%columns,slot=keyFor(row,col);
    if(used.has(slot))continue;
    positions[item.key]={row,col};used.add(slot);break;
   }
  }
  const rows=Math.max(Math.ceil((retail.length+1)/columns),...Object.values(positions).map(spot=>spot.row));
  const height=500+(rows-1)*120;
  const point=(row,col)=>row===0?
   {x:(width-(tills-1)*134)/2+col*134,y:height-99}:
   {x:(width-((columns-1)*150+53))/2+col*150+(col?53:0),y:292+(row-1)*120};
  const items=fixtures.map(item=>({...item,...positions[item.key],...point(positions[item.key].row,positions[item.key].col)}));
  const slots=Array.from({length:rows*columns+tills},(_,i)=>{
   const row=i<tills?0:1+Math.floor((i-tills)/columns),col=i<tills?i:(i-tills)%columns;
   return {row,col,...point(row,col),occupied:used.has(keyFor(row,col))};
  });
  return {width,height,items,slots,positions};
 }
 function moveEquipment(f,key,row,col){
  const plan=floor(f),item=plan.items.find(item=>item.key===key);
  if(!item)return fail("Choose installed equipment.");
  if(item.row===row&&item.col===col)return ok("Equipment position unchanged.");
  const spot=plan.slots.find(spot=>spot.row===row&&spot.col===col);
  if(!spot||spot.occupied||(item.type==="till")!==(row===0))return fail(item.type==="till"?"Choose a free checkout position.":"Choose a free position in the aisles.");
  f.grocery.layout={...plan.positions,[key]:{row,col}};
  return ok("Equipment moved.");
 }
 function stockIn(f,location){
  return Object.values(p().stockTotals(f,location)).reduce((total,qty)=>total+qty,0);
 }
 function committedStorage(f){
  return ["grocery-backroom","grocery-transit","grocery-reserved","grocery-freight"].reduce((sum,loc)=>sum+stockIn(f,loc),0);
 }
 function storageType(id){return category(id)==="cold"?"chill":"dry";}
 const baseStorage=f=>f.grocery.level?([180,420,900,1800][f.grocery.level-1]||1800+(f.grocery.level-4)*600):0;
 const storageCapacityFor=(f,type)=>{
  const unit=f.grocery.storage?.[type];
  return unit?Math.max(STORAGE[unit.level].capacity,unit.legacy||0):(f.grocery.equipment?.[type]||0)*120;
 };
 function storageSnapshot(f){
  const contents=p().stockTotals(f,"grocery-backroom"),used={dry:0,chill:0},capacity={};
  for(const [id,qty] of Object.entries(contents))used[storageType(id)]+=qty;
  let shared=0;
  for(const type of storageTypes){
   capacity[type]=storageCapacityFor(f,type);
   shared+=Math.max(0,used[type]-capacity[type]);
  }
  return {contents,used,capacity,base:baseStorage(f),shared};
 }
 function storageInfo(f,type){
  if(!storageTypes.includes(type))return null;
  const {contents,used,capacity,base,shared}=storageSnapshot(f),level=f.grocery.storage?.[type]?.level||0;
  return {level,capacity:capacity[type],used:Math.min(used[type],capacity[type]),
   overflow:Math.max(0,used[type]-capacity[type]),base,shared,next:STORAGE[level+1],
   contents:Object.entries(contents).filter(([id])=>storageType(id)===type)};
 }
 function upgradeStorage(f,type){
  const g=f.grocery,unit=g.storage[type],offer=STORAGE[(unit?.level||0)+1];
  if(!g.level||!storageTypes.includes(type)||!offer)return fail("Storage is fully upgraded or unavailable.");
  if(!rules.affordability(f,offer.price).ok)return fail("Not enough gold for this storage upgrade.");
  rules.recordCoins(f,-offer.price,"expenses",{category:"capital",label:BUILDS[type].name+" · level "+offer.level});
  g.equipment[type]=1;
  g.storage[type]={level:offer.level,paid:(unit?.paid||0)+offer.price};
  return ok(BUILDS[type].name+" level "+offer.level+" · "+offer.capacity.toLocaleString()+" units.");
 }
 function storageCosts(f){
  const {contents,capacity}=storageSnapshot(f);
  let frozen=0,chilled=0;
  for(const [id,n] of Object.entries(contents))if(storageType(id)==="chill"){
   if(shelfType(id)==="freezer")frozen+=n;else chilled+=n;
  }
  const used=Math.min(capacity.chill,chilled+frozen);
  const fraction=used/Math.max(1,chilled+frozen);
  return {fixed:Math.ceil(capacity.dry/60+capacity.chill/24),
   variable:Math.ceil(fraction*(chilled/45+frozen/25))};
 }
 function removalQuote(f,key){
  const g=f.grocery,item=fixtureList(g).find(item=>item.key===key);
  if(!item)return null;
  const {type,index}=item,isStorage=storageTypes.includes(type);
  const price=Math.floor((isStorage?(g.storage?.[type]?.paid??legacyPrices[type]):BUILDS[type].cost)/2);
  const shelf=key.startsWith("shelf:")?g.shelves[index]:null;
  let shortfall=0,message="";
  if(type==="till"&&g.equipment.counters===1)message="Keep one checkout open for shoppers.";
  if(isStorage){
   const {used,shared,capacity,base}=storageSnapshot(f);
   shortfall=Math.max(0,shared+Math.min(used[type],capacity[type])-base,committedStorage(f)-(storageCapacity(f)-capacity[type]));
   if(shortfall)message="Free "+shortfall+" units of compatible storage or cancel this removal.";
  }
  if(shelf?.qty){
   const id=Object.keys(productsOn(f,index))[0]||shelf.id;
   const space=Math.max(0,Math.min(storageRoom(f,id),storageCapacity(f)-committedStorage(f)));
   shortfall=Math.max(0,shelf.qty-space);
   if(Object.keys(productsOn(f,index)).some(id=>reserved(f,id)))message="Finish the waiting shoppers’ purchases before removing this shelf.";
   else if(shortfall)message="Need space for "+shortfall+" more units in "+(storageType(id)==="chill"?"cold":"dry")+" storage.";
  }
  return {name:BUILDS[type].name,price,qty:shelf?.qty||0,shortfall,ok:!message,message};
 }
 function removeEquipment(f,key){
  const quote=removalQuote(f,key);
  if(!quote?.ok)return fail(quote?.message||"Choose installed equipment.");
  const g=f.grocery,layout=floor(f).positions,[kind,value]=key.split(":"),index=Number(value);
  if(kind==="shelf"){
   if(quote.qty){const result=returnShelf(f,index);if(!result.ok)return result;}
   g.shelves.splice(index,1);
  }else{
   g.equipment[kind==="till"?"counters":kind]--;
   if(storageTypes.includes(kind))delete g.storage[kind];
  }
  delete layout[key];
  g.layout=Object.fromEntries(Object.entries(layout).map(([other,spot])=>{
   const [group,number]=other.split(":"),i=Number(number);
   return [group===kind&&i>index?group+":"+(i-1):other,spot];
  }));
  rules.recordCoins(f,quote.price,"revenue",{category:"assetSales",label:"Sold "+quote.name});
  return ok(quote.name+" sold for "+quote.price+" gold.");
 }
 function build(f,type){
  const g=f.grocery,item=BUILDS[type];if(!g.level||!item)return fail("Equipment unavailable.");
  const e=g.equipment||(g.equipment={counters:tier(f).counters,dry:0,chill:0});
  if(storageTypes.includes(type))return e[type]?fail("Upgrade the installed storage unit."):upgradeStorage(f,type);
  if((type==="till"&&e.counters>=4)||(["ambient","cold","bakery","freezer"].includes(type)&&g.shelves.length>=shelfLimit(g.level)))return fail("No more construction space.");
  if(!rules.affordability(f,item.cost).ok)return fail("Not enough gold.");
  rules.recordCoins(f,-item.cost,"expenses",{category:"otherExpense",label:item.name});
  if(type==="till")e.counters++;else g.shelves.push({type,id:"",qty:0,expires:0});
  return ok(item.name+" installed.");
 }
 function storageCapacity(f){return baseStorage(f)+storageTypes.reduce((sum,type)=>sum+storageCapacityFor(f,type),0);}

 function normalize(raw,farm){
  const g=initial();if(!raw)return g;
  g.level=amount(raw.level,UPGRADES.length);const t=UPGRADES[g.level-1];
  if(!t)return g;
  for(const field of ["stock","backroom","transit"])for(const [id,n] of Object.entries(raw[field]||{}))if(processed(id)&&amount(n))g[field][id]=amount(n);
  // The transit ledger, including handcrafted lots, is authoritative.
  g.equipment={counters:raw.layout&&typeof raw.layout==="object"?(amount(raw.equipment?.counters,4)||t.counters):Math.max(t.counters,amount(raw.equipment?.counters,4)),dry:amount(raw.equipment?.dry,4),chill:amount(raw.equipment?.chill,4)};
  for(const type of storageTypes){
   const old=g.equipment[type],saved=raw.storage?.[type];
   const migrated=old*120;
   const level=amount(saved?.level,7)||(old?(migrated>=360?2:1):0);
   g.equipment[type]=Number(level>0);
   if(level)g.storage[type]={level,paid:saved?amount(saved.paid,30e6):old*legacyPrices[type],
    ...(saved?.legacy||!saved&&migrated>STORAGE[level].capacity?{legacy:amount(saved?.legacy||migrated,480)}:{})};
  }
  const cargo=farm?a().cargo(farm,"grocery-transit",g.transit):g.transit;
  const remaining={...cargo};
  const boxes=[];
  for(const box of [raw.box,...(Array.isArray(raw.boxes)?raw.boxes:[])]){
   if(!box||!processed(box.id)||!remaining[box.id])continue;
   const qty=Math.min(remaining[box.id],amount(box.qty)||remaining[box.id]);
   let stage=["truck","bay","unloaded","carried"].includes(box.stage)?box.stage:"bay";
   if(["unloaded","carried"].includes(stage)&&boxes.length)stage="bay";
   boxes.push({id:box.id,qty,stage,expires:amount(box.expires,Number.MAX_SAFE_INTEGER)});remaining[box.id]-=qty;
  }
  for(const [id,qty] of Object.entries(remaining))if(processed(id)&&qty)boxes.push({id,qty,stage:"bay",expires:0});
  g.box=boxes.shift()||null;g.boxes=boxes;
  for(const s of (Array.isArray(raw.shelves)?raw.shelves:[])){
   if(!s||!["ambient","cold","bakery","freezer"].includes(s.type))continue;
   const id=processed(s.id)&&fits(s.type,s.id)?s.id:"";
   
   const restored={type:s.type,id,qty:id?amount(s.qty,t.capacity):0,expires:amount(s.expires,Number.MAX_SAFE_INTEGER)};
   if(Array.isArray(s.compartments)){restored.compartments=s.compartments.slice(0,compartmentCount(s.type));commitSlots(restored,slotsFor(restored,t.capacity),true);}
   g.shelves.push(restored);
  }
  if(raw.layout&&typeof raw.layout==="object"){
   const layout={...raw.layout};
   for(const type of storageTypes)if(!layout[type+":0"]){
    const existing=Object.keys(layout).filter(key=>key.startsWith(type+":")).sort()[0];
    if(existing)layout[type+":0"]=layout[existing];
   }
   g.layout=Object.fromEntries(fixtureList(g).map(item=>[item.key,layout[item.key]]).filter(([,spot])=>spot&&typeof spot==="object"));
   if(Object.keys(g.layout).length)g.layout=floor({grocery:g}).positions;
  }
  // Stock is authoritative. Reconcile shelf counts without creating products.
  const balances=farm?a().cargo(farm,"grocery",g.stock):{...g.stock};
  const restoredFarm={grocery:g};
  for(const s of g.shelves){
   const slots=slotsFor(s,t.capacity);
   for(const c of slots)if(c.id){c.qty=Math.min(c.qty,balances[c.id]||0);balances[c.id]=(balances[c.id]||0)-c.qty;}
   commitSlots(s,slots);
  }
  for(const [id,qty] of Object.entries(balances)){
   if(!processed(id)||!qty)continue;
   let left=qty;
   for(let i=0;i<g.shelves.length&&left;i++){
    const n=Math.min(left,displayRoom(restoredFarm,id,i));if(n)left-=putDisplay(restoredFarm,i,id,n);
   }
  }
  for(const field of ["prices","discounts","reserves","routing"])for(const [id,n] of Object.entries(raw[field]||{})){
   if(!processed(id))continue;
   if(field==="prices"&&amount(n,1000000)||field==="discounts"&&Number.isInteger(n)&&n>=0&&n<=80||field==="reserves"&&Number.isSafeInteger(n)&&n>=0&&n<=1e9||field==="routing"&&Number.isInteger(n)&&n>=0&&n<=100)g[field][id]=n;
  }
  for(const [id,at] of Object.entries(raw.backroomExpiry||{}))if(processed(id)&&amount(at,1e12))g.backroomExpiry[id]=at;
  g.serial=Math.max(1,amount(raw.serial,Number.MAX_SAFE_INTEGER));g.elapsed=amount(raw.elapsed,60000);g.day=amount(raw.day,1e9);
  g.automation=amount(raw.automation,2);g.auto=raw.auto===true&&g.automation>0;g.threshold=Math.min(t.capacity,amount(raw.threshold,48)||4);
  for(const k of ["revenue","units","customers","lost","expenses"])g.stats[k]=amount(raw.stats?.[k]);
  for(const k of ["sold","demand","offered"])for(const [id,n] of Object.entries(raw.stats?.[k]||{}))if(processed(id)&&amount(n))g.stats[k][id]=amount(n);
  // Only restore baskets that can still be fulfilled in queue order.
  const held={};
  for(const q of (Array.isArray(raw.queue)?raw.queue:[]).slice(0,t.customers)){
   if(!q||!Number.isSafeInteger(q.id)||q.id<1)continue;
   const readyAt=amount(q.readyAt,1e12),expiresAt=amount(q.expiresAt,1e12)||readyAt+17000;
   if(farm&&expiresAt<=farm.dayClock){
    g.stats.lost+=Object.values(q.basket||{}).reduce((sum,n)=>sum+amount(n,10),0);
    continue;
   }
   const basket={};for(const [id,n] of Object.entries(q.basket||{})){
    const qty=amount(n,10);
    if(qty&&qty<=displayCount({grocery:g},id)-(held[id]||0)){basket[id]=qty;held[id]=(held[id]||0)+qty;}
    else g.stats.lost+=qty;
   }
   if(Object.keys(basket).length)g.queue.push({id:q.id,basket,scanned:Math.min(Object.keys(basket).length,amount(q.scanned,100)),ready:q.ready===true,readyAt,expiresAt,quote:Object.fromEntries(Object.keys(basket).map(id=>[id,amount(q.quote?.[id],1000000)||price({grocery:g},id)]))});
  }
  g.serial=Math.max(g.serial,...g.queue.map(q=>q.id+1));return g;
 }
  function reconcileDisplays(f){
  const g=f.grocery;if(!g.level)return;
  const prod=p();
  for(const [id,qty] of Object.entries(prod.stockTotals(f,"grocery"))){
   let excess=qty-displayCount(f,id);const original=excess;
   if(excess<=0)continue;
   const plain=Math.min(excess,g.stock[id]||0),lot=prod.allocate(prod.grades(f,"grocery",id),plain);
   if(plain){prod.removeGrades(f,"grocery",id,lot);g.stock[id]-=plain;if(!g.stock[id])delete g.stock[id];prod.add(f,"grocery-backroom",id,lot);g.backroom[id]=(g.backroom[id]||0)+plain;excess-=plain;}
   for(const l of a().lots(f,"grocery",id)){const n=Math.min(excess,l.count);if(!n)break;if(a().take(f,"grocery",l.code,n)){a().put(f,"grocery-backroom",id,l.designation,l.grade,n,l.bonus);excess-=n;}}
   b()?.trade.movement(f,id,original-excess,"grocery","grocery-backroom","save reconciliation");
  }
 }
 function buy(f,upgrade=false){
  const g=f.grocery;
  if(!upgrade&&g.level)return fail("Grocery Store already purchased.");
  if(upgrade&&!g.level)return fail("Purchase the Grocery Store first.");
  const next=UPGRADES[g.level];if(!next)return fail("Store is fully upgraded.");
  if(f.unlocked<next.beds||!rules.affordability(f,next.price).ok)return fail("Requires "+next.beds+" beds and "+next.price+" gold.");
  rules.recordCoins(f,-next.price,"expenses",{category:"capital",label:next.name});
  g.level++;g.equipment ||= {counters:1,dry:0,chill:0};g.equipment.counters=Math.max(g.equipment.counters,next.counters);if(!upgrade)g.shelves=[{type:"ambient",id:"",qty:0}];
  else while(g.shelves.length<next.shelves)g.shelves.push({type:g.shelves.filter(s=>s.type==="cold").length<next.cold?"cold":g.shelves.filter(s=>s.type==="bakery").length<Math.ceil(next.shelves/3)?"bakery":"ambient",id:"",qty:0});
  return ok(next.name+" opened.");
 }
 function price(f,id){const g=f.grocery;return Math.max(1,Math.round((g.prices[id]||p().unit(id))*(100-(g.discounts[id]||0))/100));}
 const patienceEnd=q=>q.expiresAt??((q.readyAt??0)+19000);
 function reserved(f,id){return f.grocery.queue.reduce((n,q)=>n+(patienceEnd(q)>f.dayClock?q.basket[id]||0:0),0);}
 function marketPlain(f,id){
  const orders=f.market.orders.reduce((n,o)=>n+(o.dueAt>f.market.clock?(o.items[id]||0):0),0);
  return Math.min(p().sum(p().availableMarket(f,id)),Math.max(0,(f.market.stock[id]||0)-orders));
 }
 function receive(f,id,requested=1e9,from="market",destination="grocery-backroom"){
  if(!["grocery-backroom","grocery-transit"].includes(from)||!["grocery-backroom","grocery-transit"].includes(destination)||from===destination)return fail("Choose a delivery source.");
  const g=f.grocery,t=tier(f);if(!t||!processed(id)||!Number.isSafeInteger(requested)||requested<=0)return fail("Choose processed stock.");
  const capacity=storageCapacity(f),used=Object.values(g.backroom).reduce((n,x)=>n+x,0)+a().total(f,"grocery-backroom");
  const transit=Object.values(g.transit).reduce((n,x)=>n+x,0)+a().total(f,"grocery-transit");
  const n=Math.min(requested,available(f,id,from),["grocery-backroom","grocery-transit"].includes(from)?Infinity:Math.max(0,capacity-used-transit));if(!n)return fail("No unreserved delivery stock or backroom space.");
  const prod=p();
  let baked=0,expires=0;
  if(from==="baked"){
   const tradeApi=b()?.trade;
   const shelfLots=tradeApi?.shelf?tradeApi.shelf(f,id):[];
   const totalBaked=shelfLots.reduce((sum,row)=>sum+(row.count||0),0);
   const keep=Math.ceil(totalBaked/2);
   const expiringPicks=tradeApi?.pick?tradeApi.pick(f,id,n,{purpose:"clearance"}):[];
   const expiringCount=tradeApi?.count?tradeApi.count(expiringPicks):0;
   const freshCap=Math.max(0,Math.min(n-expiringCount,totalBaked-keep));
   const freshPicks=freshCap&&tradeApi?.pick?tradeApi.pick(f,id,freshCap,{fresh:true}):[];
   const picks=[...expiringPicks,...freshPicks];
   baked=tradeApi?.count?tradeApi.count(picks):0;
   if(baked){
    const lot=prod.allocate(prod.grades(f,"baked",id),baked);
    tradeApi.remove(f,id,picks,destination,"grocery storage transfer");
    prod.add(f,destination,id,lot);
    const target=prod.stock(f,destination);target[id]=(target[id]||0)+baked;
    expires=f.dayClock+Math.round(rules.WORKER_DAY_MS*.85);
   }
  }
  const plain=from==="baked"?0:Math.min(n,from==="market"?marketPlain(f,id):prod.stockBalance(f,from,id).ordinary),
   lot=prod.allocate(from==="market"?prod.availableMarket(f,id):prod.grades(f,from,id),plain);
  if(plain){prod.removeGrades(f,from,id,lot);const ledger=prod.stock(f,from);ledger[id]-=plain;if(!ledger[id])delete ledger[id];
   prod.add(f,destination,id,lot);const target=prod.stock(f,destination);target[id]=(target[id]||0)+plain;}
  let moved=plain+baked;
  for(const l of a().lots(f,from,id)){
   const k=Math.min(n-moved,l.count);if(!k)break;
   if(a().take(f,from,l.code,k)){a().put(f,destination,id,l.designation,l.grade,k,l.bonus);moved+=k;}
  }
  b()?.trade.movement(f,id,moved,from,destination,"grocery storage transfer");
  return moved?{...ok("Received "+moved+" units."),count:moved,expires:from==="baked"?expires||f.dayClock+Math.round(rules.WORKER_DAY_MS*.85):expires}:fail("No stock moved.");
 }
 function assign(f,index,id,compartment){
  const g=f.grocery,s=g.shelves[index];if(!s||!processed(id)||!fits(s.type,id))return fail("Choose a compatible product.");
  if(compartment!==undefined){
   const slots=displaySlots(f,index),c=slots[compartment];
   if(!c||c.qty)return fail("Choose an empty compartment.");
   c.id=id;c.expires=0;commitSlots(s,slots,true);return ok("Compartment assigned.");
  }
  if(s.qty)return fail("Sell or return the remaining shelf stock first.");
  s.id=id;s.expires=0;delete s.compartments;return ok("Shelf assigned.");
 }
 function available(f,id,from){
  const total=p().stockBalance(f,from,id).total;
  if(from==="baked"){const waiting=f.bakery.orders.reduce((sum,o)=>sum+(o.dueAt>f.bakery.clock?(o.items[id]||0):0),0);return Math.max(0,b().trade.count(b().trade.pick(f,id,total))+a().total(f,"baked",id)-waiting);}
  if(from==="grocery-backroom"||from==="grocery-transit"||from==="juice-finished")return total;
  if(from==="market"){
   const orders=f.market.orders.reduce((n,o)=>n+(o.dueAt>f.market.clock?(o.items[id]||0):0),0);
   const contract=f.production.commercial.order;
   return Math.max(0,total-orders-(contract?.accepted&&contract.due>rules.dayNumber(f.dayClock)?contract.items[id]||0:0));
  }
  if(from!=="pantry"&&from!=="reserve")return total;
  const confectionery=p().isConfectionery(id);
  if(from==="reserve"&&!confectionery)return total;
  const bakeryFloor=confectionery?(b()?.confectioneryProtectedStock(f,id)||0):0;
  const protectedStock=Math.max(bakeryFloor,b()?.heldIngredient(f,"pantry",id)||0);
  if(from==="reserve")return Math.max(0,total-(bakeryFloor?Math.max(0,protectedStock-p().stockBalance(f,"pantry",id).total):0));
  const reusable=p().reusable(id),creameryFloor=reusable?(b()?.creameryPantryTarget(f,id)||0):0;
  const held=Math.max(protectedStock,creameryFloor,f.grocery.reserves[id]??(reusable&&!confectionery?12:0));
  return Math.max(0,total-held);
 }
 function restock(f,index,from="market",requested=Infinity,boxTransfer=false,id=f.grocery.shelves[index]?.id,compartment,expires=0){
  const g=f.grocery,s=g.shelves[index];if(!s||!id||from!=="grocery-transit"||!boxTransfer||!fits(s.type,id))return fail("Choose a compatible display and delivery.");
  const n=Math.min(requested,displayRoom(f,id,index,compartment),available(f,id,from));if(!(n>0))return fail("No compatible stock or compartment space.");
  const prod=p(),stock=prod.stock(f,from),plain=Math.min(n,stock[id]||0),lot=prod.allocate(prod.grades(f,from,id),plain);
  const q=prod.sum(lot);
  if(q){prod.removeGrades(f,from,id,lot);stock[id]-=q;if(!stock[id])delete stock[id];prod.add(f,"grocery",id,lot);g.stock[id]=(g.stock[id]||0)+q;}
  let moved=q;
  for(const l of a().lots(f,from,id)){
   const k=Math.min(n-moved,l.count);if(!k)break;
   if(a().take(f,from,l.code,k)){a().put(f,"grocery",id,l.designation,l.grade,k,l.bonus);moved+=k;}
  }
  if(!moved)return fail("No stock moved.");
  putDisplay(f,index,id,moved,expires,compartment);
  b()?.trade.movement(f,id,moved,from,"grocery","display restocked");return {...ok("Restocked "+moved+" units."),count:moved};
 }
 // Box metadata partitions real transit inventory; the ledger retains grades.
 function allBoxes(f){return [f.grocery.box,...f.grocery.boxes].filter(Boolean);}
 function boxCount(f,box=f.grocery.box){return box?Math.min(box.qty||Infinity,p().stockBalance(f,"grocery-transit",box.id).total):0;}
 function storageRoom(f,id,snapshot=storageSnapshot(f)){
  const type=storageType(id),{used,capacity,base,shared}=snapshot;
  return Math.max(0,capacity[type]-used[type])+Math.max(0,base-shared);
 }
 // Incoming goods can go straight to a compatible display. Count each
 // empty compartment once, even when several products could use it.
 function receivingPlan(f,display=displayTotals(f)){
  const snapshot=storageSnapshot(f),incoming={},claimed={};
  for(const loc of ["grocery-transit","grocery-reserved","grocery-freight"]){
   for(const [id,qty] of Object.entries(p().stockTotals(f,loc)))incoming[id]=(incoming[id]||0)+qty;
  }
  for(const [id,qty] of Object.entries(incoming)){
   const type=shelfType(id),storage=storageType(id);
   const remaining=Math.max(0,qty-display.partial(id));
   const onShelf=Math.min(remaining,display.empty(id)-(claimed[type]||0));
   claimed[type]=(claimed[type]||0)+onShelf;
   snapshot.used[storage]+=remaining-onShelf;
  }
  snapshot.shared=storageTypes.reduce((n,type)=>n+Math.max(0,snapshot.used[type]-snapshot.capacity[type]),0);
  const shelf=id=>display.empty(id)-(claimed[shelfType(id)]||0)+Math.max(0,display.partial(id)-(incoming[id]||0));
  return {shelf,room:id=>shelf(id)+storageRoom(f,id,snapshot)};
 }
 function deliveryChoices(f,automatic=false){
  const g=f.grocery,t=tier(f);if(!t)return [];
  const rows=[],blocked=new Set();
  if(automatic){
   for(const order of f.logistics.groceryOrders||[])if(order.status!=="delivered")blocked.add(order.product);
   for(const box of allBoxes(f))blocked.add(box.id);
  }
  for(const from of ["market","pantry","baked","juice-finished","reserve","logistics-warehouse"]){
   const stock=p().stockTotals(f,from);
   for(const id of Object.keys(stock)){
    if(blocked.has(id)||!processed(id))continue;
    const n=available(f,id,from);
    if(n>0)rows.push({id,from,count:n});
   }
  }
  return rows;
 }
 function dispatch(f,id,from="market",multiple=false,append=false){
  return rules.logistics.requestGrocery(f,id,from,multiple?24:12,"Player",multiple?6:12);
 }
 function selectBox(f,stage,index=0){
  const g=f.grocery;if(g.box&&["unloaded","carried"].includes(g.box.stage))return false;
  const target=allBoxes(f).filter(b=>b.stage===stage&&!carrying.has(b))[index];if(!target)return false;
  if(target!==g.box){g.boxes=g.boxes.filter(b=>b!==target);if(g.box)g.boxes.push(g.box);g.box=target;}
  return true;
 }
 function finishBox(g){g.box=g.boxes.shift()||null;}
 function removeBox(g,box){if(g.box===box)finishBox(g);else g.boxes=g.boxes.filter(b=>b!==box);}
 function staffCan(f,worker,duty){
  if(f.business?.suspended?.grocery||b()?.staffStatus(f,worker)!=="working")return false;
  const role=duty==="checkout"?"groceryCashier":duty==="stock"?"groceryStocker":"groceryClerk";
  if(worker===role||duty==="checkout"&&/^groceryCashier[234]$/.test(worker))return true;
  if(worker!=="groceryManager")return false;
  const key="bakery:"+worker,source=rules.operations.coverIdentity(f,key)||key;
  // Agency cover has no persistent qualifications beyond its assigned role.
  if(source===key&&rules.operations.extraStaff(f,key))return false;
  return rules.operations.qualifies(f,source,"bakery:"+role);
 }
 function freeBoxes(f,stage){return allBoxes(f).filter(box=>box.stage===stage&&!carrying.has(box));}
 function workerPickup(f,worker,box,duty){
  if(!staffCan(f,worker,duty)||!freeBoxes(f,duty==="unload"?"truck":"bay").includes(box)||!boxCount(f,box))return fail("Box no longer available.");
  box.stage="bay";carrying.set(box,{worker,duty});
  return ok("Box collected.");
 }
 function packBox(f,id,index){
  const g=f.grocery,s=g.shelves[index],t=tier(f);
  if(!s||!displayRoom(f,id,index)||allBoxes(f).some(box=>box.id===id))return null;
  const expires=g.backroomExpiry[id]||0;
  const result=receive(f,id,Math.min(6,displayRoom(f,id,index)),"grocery-backroom","grocery-transit");
  if(!result.ok)return null;
  if(!available(f,id,"grocery-backroom"))delete g.backroomExpiry[id];
  const box={id,qty:result.count,stage:"bay",expires};
  if(!g.box)g.box=box;else g.boxes.push(box);
  return box;
 }
 function workerPack(f,worker,id,index){
  if(!staffCan(f,worker,"stock"))return null;
  const box=packBox(f,id,index);if(box)carrying.set(box,{worker,duty:"stock"});return box;
 }
 function workerRelease(box,worker){if(box&&carrying.get(box)?.worker===worker)carrying.delete(box);}
 function workerFinish(f,worker,box,duty,target){
  const owner=carrying.get(box);
  if(owner?.worker!==worker||owner.duty!==duty||!staffCan(f,worker,duty)||!allBoxes(f).includes(box))return fail("Task no longer available.");
  carrying.delete(box);
  if(duty==="unload")return ok("Delivery box placed in receiving.");
  return placeBox(f,box,duty,target);
 }
 function workerCheckout(f,worker,index,id,scanned){
  const t=tier(f),g=f.grocery;
  if(!t||!staffCan(f,worker,"checkout")||index<0||index>=t.counters)return fail("Checkout unavailable.");
  if(worker!=="groceryManager"&&worker!==("groceryCashier"+(index?index+1:"")))return fail("Wrong till.");
  const q=g.queue.find((q,i)=>i%t.counters===index&&q.ready);
  if(!q||q.id!==id||q.scanned!==scanned)return fail("Checkout has changed.");
  return scanned<Object.keys(q.basket).length?scan(f,id):pay(f,id);
 }
 function handleBox(f,action,index){
  const g=f.grocery;
  if(action==="unload"&&!selectBox(f,"truck",index||0))return fail("Put your carried box down first.");
  if(action==="pick"&&!selectBox(f,"bay",index||0))return fail("Put your carried box down first.");
  const box=g.box;if(!box||!boxCount(f))return fail("There is no delivery box.");
  if(action==="unload"&&box.stage==="truck"){box.stage="unloaded";return ok("Carry the box to the receiving bay.");}
  if(action==="drop"&&["unloaded","carried"].includes(box.stage)){box.stage="bay";return ok("Box placed in the receiving bay.");}
  if(action==="pick"&&box.stage==="bay"){box.stage="carried";return ok("Carry the box to a compatible shelf.");}
  if(["store","stock"].includes(action)&&box.stage==="carried")return placeBox(f,box,action,index);
  return fail("Walk to the receiving bay before stocking the shelf.");
 }
 function placeBox(f,box,action,index){
  const g=f.grocery;
  if(action==="store"){
   const cold=category(box.id)==="cold",type=cold?"chill":"dry";
   if(index!==type)return fail("Choose suitable storage.");
   if(boxCount(f,box)>storageRoom(f,box.id))return fail("Storage room is full.");
   const result=receive(f,box.id,boxCount(f,box),"grocery-transit","grocery-backroom");
   if(result.ok){if(box.expires)g.backroomExpiry[box.id]=Math.min(box.expires,g.backroomExpiry[box.id]||Infinity);removeBox(g,box);}
   return result;
  }
  if(action==="stock"){
   const target=typeof index==="object"?index:{index};
   const i=target.index,compartment=target.compartment;
   if(!displayRoom(f,box.id,i,compartment))return fail("This box needs a compatible empty or matching compartment.");
   const result=restock(f,i,"grocery-transit",boxCount(f,box),true,box.id,compartment,box.expires);
   if(result.ok){box.qty-=result.count;if(box.qty<=0)removeBox(g,box);}
   return result;
  }
  return fail("Walk to the receiving bay before stocking the shelf.");
 }
 function remove(f,s,n,id=s.id){
  const g=f.grocery,index=g.shelves.indexOf(s);
  if(n>displayCount(f,id,index)||n>p().stockBalance(f,"grocery",id).total)return null;
  const prod=p(),plain=Math.min(n,g.stock[id]||0),lot=prod.allocate(prod.grades(f,"grocery",id),plain);
  prod.removeGrades(f,"grocery",id,lot);
  let value=prod.proceeds(id,lot),left=n-prod.sum(lot);
  for(const l of a().lots(f,"grocery",id)){
   const k=Math.min(left,l.count);if(!k)break;
   if(a().take(f,"grocery",l.code,k)){value+=a().price(l,k);left-=k;}
  }
  if(plain){g.stock[id]-=plain;if(!g.stock[id])delete g.stock[id];}
  takeDisplay(f,index,id,n);
  return value;
 }
 function returnShelf(f,index){
  const g=f.grocery,s=g.shelves[index],contents=productsOn(f,index);
  if(!s?.qty||Object.keys(contents).some(id=>reserved(f,id)))return fail("Shelf is empty or reserved by a shopper.");
  const capacity=storageCapacity(f),id=Object.keys(contents)[0];
  if(!id||s.qty>Math.min(storageRoom(f,id),capacity-committedStorage(f)))return fail("Backroom has insufficient space.");
  if(Object.entries(contents).some(([product,n])=>p().stockBalance(f,"grocery",product).total<n))return fail("Display stock needs reconciliation before removal.");
  const prod=p(),slots=displaySlots(f,index);
  for(const [id,n] of Object.entries(contents)){
   const plain=Math.min(n,g.stock[id]||0),lot=prod.allocate(prod.grades(f,"grocery",id),plain);
   prod.removeGrades(f,"grocery",id,lot);prod.add(f,"grocery-backroom",id,lot);
   if(plain){g.backroom[id]=(g.backroom[id]||0)+plain;g.stock[id]-=plain;if(!g.stock[id])delete g.stock[id];}
   let left=n-plain;for(const l of a().lots(f,"grocery",id)){const k=Math.min(left,l.count);if(!k)break;if(a().take(f,"grocery",l.code,k)){a().put(f,"grocery-backroom",id,l.designation,l.grade,k,l.bonus);left-=k;}}
   const expires=Math.min(...slots.filter(c=>c.id===id&&c.qty&&c.expires).map(c=>c.expires),Infinity);
   if(Number.isFinite(expires))g.backroomExpiry[id]=Math.min(expires,g.backroomExpiry[id]||Infinity);
   b()?.trade.movement(f,id,n,"grocery","grocery-backroom","display stock returned");
  }
  s.qty=0;s.id="";s.expires=0;delete s.compartments;return ok("Returned shelf stock to the backroom.");
 }
 function walkout(f,q){
  const g=f.grocery;g.queue=g.queue.filter(row=>row!==q);
  g.stats.lost+=Object.values(q.basket).reduce((n,qty)=>n+qty,0);
  rules.notifications?.record(f,"production","Grocery Store","walkouts","Shoppers left",1,{tab:"customers"});
 }
 function customerOffer(f){
  const g=f.grocery;
  const displayed=displayTotals(f),reservedCounts=Object.create(null);
  for(const q of g.queue)for(const [id,qty] of Object.entries(q.basket))reservedCounts[id]=(reservedCounts[id]||0)+qty;
  const offered=displayed.products();
  const buyingPower=f.transit?.demand?.budget||100;
  const available=offered.filter(id=>displayed.count(id)>(reservedCounts[id]||0)&&price(f,id)<=p().unit(id)*Math.min(2.5,1.75+buyingPower/450));
  return {available,displayed,reservedCounts,offered};
 }
 function arrive(f,admit=false){
  const g=f.grocery,t=tier(f);if(!t||g.queue.length>=t.customers)return false;
  const {available,displayed,reservedCounts}=customerOffer(f);
  if(!available.length)return false;
  const id=g.serial,basket={},quote={};
  for(let i=0;i<Math.min(available.length,2+id%2);i++){
   const product=available[(id+i)%available.length],cost=price(f,product);
   basket[product]=Math.min(displayed.count(product)-(reservedCounts[product]||0),Math.max(1,Math.min(4,Math.round(2*p().unit(product)/cost))));
   quote[product]=cost;
  }
  const sales=(g.stats.units+3)/(g.stats.units+g.stats.lost+6);
  const appeal=Math.min(1.3,.72+Math.min(.32,available.length*.07)+sales*.27);
  if(admit&&rules.transit&&!rules.transit.customerAccess(f,"grocery",5000,appeal))return false;
  for(const product of available)g.stats.offered[product]=(g.stats.offered[product]||0)+1;
  for(const product of new Set(g.shelves.map(s=>s.id).filter(Boolean)))if(!available.includes(product)&&displayed.count(product)===0)
   g.stats.demand[product]=(g.stats.demand[product]||0)+1;
  g.serial++;g.stats.customers++;g.queue.push({id,basket,quote,scanned:0,ready:false,readyAt:f.dayClock+1500,expiresAt:f.dayClock+19000});
  return true;
 }
 function scan(f,id){
  const q=f.grocery.queue.find(q=>q.id===id&&q.ready&&patienceEnd(q)>f.dayClock);if(!q)return fail("Customer has left.");
  q.scanned=Math.min(Object.keys(q.basket).length,q.scanned+1);return ok("Scanned.");
 }
 function pay(f,id,automatic=false){
  const g=f.grocery,q=g.queue.find(q=>q.id===id&&q.ready&&patienceEnd(q)>f.dayClock);
  if(!q||!automatic&&q.scanned<Object.keys(q.basket).length)return fail("Scan all products first.");
  const rows=Object.entries(q.basket).map(([id,n])=>({id,n,shelves:g.shelves.filter((s,i)=>displayCount(f,id,i)>0)}));
  if(rows.some(r=>displayCount(f,r.id)<r.n||p().stockBalance(f,"grocery",r.id).total<r.n)){walkout(f,q);return fail("Basket stock changed.");}
  let total=0,units=0;
  for(const {id,n,shelves} of rows){
   let left=n,base=0;for(const s of shelves){const k=Math.min(left,displayCount(f,id,g.shelves.indexOf(s)));if(!k)continue;base+=remove(f,s,k,id);left-=k;}
   total+=Math.round(q.quote[id]*n*(base/(p().unit(id)*n)));units+=n;
   g.stats.sold[id]=(g.stats.sold[id]||0)+n;
   b()?.trade.movement(f,id,n,"grocery","grocery-retail","checkout sale");
  }
  g.queue=g.queue.filter(x=>x!==q);
  rules.recordCoins(f,total,"revenue",{category:"grocery",label:"Grocery checkout"});
  rules.economy?.produce(f,"grocery",units);
  rules.notifications?.record(f,"production","Grocery Store","served","Shoppers served",1,{tab:"customers"});
  g.stats.revenue+=total;g.stats.units+=units;return {...ok("Payment received · "+total+" gold."),earned:total};
 }
 function tick(f,delta,player=false){
  const g=f.grocery,t=tier(f);if(!t||!Number.isFinite(delta)||delta<=0)return false;
  const day=rules.dayNumber(f.dayClock);let changed=false;
  if(g.day!==day){g.day=day;g.stats=initial().stats;changed=true;}
  for(const q of g.queue)if(patienceEnd(q)<=f.dayClock){walkout(f,q);changed=true;}
  for(const q of g.queue)if(!q.ready&&q.readyAt<=f.dayClock){q.ready=true;changed=true;}
  for(const box of allBoxes(f).filter(b=>category(b.id)!=="bakery"&&b.expires&&b.expires<=f.dayClock)){
   const id=box.id,n=boxCount(f,box),prod=p(),plain=Math.min(n,g.transit[id]||0),lot=prod.allocate(prod.grades(f,"grocery-transit",id),plain);
   if(plain){prod.removeGrades(f,"grocery-transit",id,lot);g.transit[id]-=plain;if(!g.transit[id])delete g.transit[id];}
   let left=n-plain;for(const l of a().lots(f,"grocery-transit",id)){const k=Math.min(left,l.count);if(!k)break;if(a().take(f,"grocery-transit",l.code,k))left-=k;}
   if(g.box===box)finishBox(g);else g.boxes=g.boxes.filter(b=>b!==box);changed=true;
  }
  for(const [id,at] of Object.entries(g.backroomExpiry))if(category(id)!=="bakery"&&at<=f.dayClock){
   delete g.backroom[id];delete f.production.lots["grocery-backroom"]?.[id];
   for(const l of a().lots(f,"grocery-backroom",id))a().take(f,"grocery-backroom",l.code,l.count);
   delete g.backroomExpiry[id];changed=true;
  }
  for(const [i,s] of g.shelves.entries())for(const c of displaySlots(f,i))if(category(c.id)!=="bakery"&&c.qty&&c.expires&&c.expires<=f.dayClock){
   for(const q of g.queue)if(Object.hasOwn(q.basket,c.id))walkout(f,q);
   remove(f,s,c.qty,c.id);changed=true;
  }
  const open=rules.operations.opening(f,"grocery").open;if(!open||f.business?.suspended?.grocery)return changed;
  g.elapsed+=delta;if(g.elapsed<Math.max(2500,6000-(g.level-1)*750))return changed;g.elapsed=0;
  if(!player){
   const clerk=["groceryClerk","groceryManager"].find(id=>staffCan(f,id,"unload"));
   const stocker=["groceryStocker","groceryManager"].find(id=>staffCan(f,id,"stock"));
   if(clerk){
    const box=freeBoxes(f,"truck")[0];
    if(box&&workerPickup(f,clerk,box,"unload").ok){workerFinish(f,clerk,box,"unload");changed=true;}
   }
   for(const box of freeBoxes(f,"bay")){
    const index=g.shelves.findIndex((s,i)=>fits(s.type,box.id)&&displaySlots(f,i).some(c=>c.id===box.id&&c.qty<c.capacity)),target=index>=0?index:g.shelves.findIndex((s,i)=>displayRoom(f,box.id,i)>0);
    if(stocker&&target>=0&&workerPickup(f,stocker,box,"stock").ok){
     workerFinish(f,stocker,box,"stock",target);changed=true;break;
    }
    if(clerk&&storageRoom(f,box.id)>=boxCount(f,box)&&workerPickup(f,clerk,box,"store").ok){
     workerFinish(f,clerk,box,"store",category(box.id)==="cold"?"chill":"dry");changed=true;break;
    }
   }
  }
  // Background workers move the same physical boxes as the floor interaction.
  // Automation never draws from external inventory or bypasses receiving.
  if(!player){
   const stocker=["groceryStocker","groceryManager"].find(id=>staffCan(f,id,"stock"));
   if(stocker||g.auto&&g.automation){
    const backroom=p().stockTotals(f,"grocery-backroom");
    let displayed=displayTotals(f);
    for(let i=0;i<g.shelves.length;i++){
     const candidates=Object.keys(backroom).filter(id=>backroom[id]>0&&displayRoom(f,id,i)>0&&displayed.count(id)<=g.threshold)
      .sort((a,b)=>(g.stats.demand[b]||0)-(g.stats.demand[a]||0)||displayed.count(a)-displayed.count(b));
     const id=candidates[0];if(!id)continue;
     const box=stocker?workerPack(f,stocker,id,i):packBox(f,id,i);
     if(!box)continue;
     backroom[id]-=box.qty;
     if(stocker)workerFinish(f,stocker,box,"stock",i);
     else placeBox(f,box,"stock",i);
     displayed=displayTotals(f);
     changed=true;
    }
   }
  }
  if(!player){
   const cashiers=["groceryCashier","groceryCashier2","groceryCashier3","groceryCashier4","groceryManager"].filter(id=>staffCan(f,id,"checkout")).length;
   for(let i=0;i<Math.min(t.counters,cashiers);i++){const q=g.queue.find(q=>q.ready);if(!q)break;pay(f,q.id,true);changed=true;}
  }
  if(g.queue.length<t.customers&&arrive(f,true))changed=true;
  return changed;
 }
 function upgradeAutomation(f){
  const g=f.grocery,price=[4500,11000][g.automation];
  if(!g.level||!price||!rules.affordability(f,price).ok)return fail("Automation upgrade unavailable or insufficient gold.");
  rules.recordCoins(f,-price,"expenses",{category:"capital",label:"Grocery replenishment upgrade"});
  g.automation++;return ok("Replenishment upgraded.");
 }
 function expense(f,wage){
  const g=f.grocery,day=rules.dayNumber(f.dayClock);
  if(g.day!==day){g.day=day;g.stats=initial().stats;}
  g.stats.expenses+=wage;
 }
 function configure(f,id,field,value){
  if(p().isConfectionery(id)&&["reserves","routing"].includes(field))return fail("Confectionery uses pantry-first production.");
  if(!processed(id)||!["prices","discounts","reserves","routing"].includes(field)||!Number.isSafeInteger(value)||value<0||
   field==="prices"&&(value<1||value>1000000)||field==="discounts"&&value>80||field==="routing"&&value>100||field==="reserves"&&value>1e9)return fail("Invalid setting.");
  f.grocery[field][id]=value;return ok("Setting saved.");
 }
 function legacySell(f,id,n,from="market"){
  if(Object.hasOwn(b()?.RECIPES||{},id))return fail("Sell Bakery goods at the Bakery or Grocery Store.");
  if(!processed(id)||!Number.isSafeInteger(n)||n<1||!["market","pantry"].includes(from))return fail("Choose processed stock.");
  const prod=p();
  n=Math.min(n,available(f,id,from));
  if(!n)return fail("No unreserved stock.");
  const plain=Math.min(n,from==="market"?marketPlain(f,id):prod.stockBalance(f,from,id).ordinary);
  const lot=prod.allocate(from==="market"?prod.availableMarket(f,id):prod.grades(f,from,id),plain);
  const count=prod.sum(lot);prod.removeGrades(f,from,id,lot);
  if(count){const ledger=prod.stock(f,from);ledger[id]-=count;if(!ledger[id])delete ledger[id];}
  let earned=prod.proceeds(id,lot,.7),remaining=n-count;
  for(const l of a().lots(f,from,id)){
   const k=Math.min(remaining,l.count);if(!k)break;
   if(a().take(f,from,l.code,k)){earned+=Math.floor(a().price(l,k)*.7);remaining-=k;}
  }
  if(!earned)return fail("No unreserved stock.");
  rules.recordCoins(f,earned,"revenue",{category:"wholesale",label:"Processed wholesale",product:id});
  return {...ok("Sold wholesale."),earned};
 }
 return {UPGRADES,BUILDS,STORAGE,storageInfo,storageCosts,upgradeStorage,build,reconcileDisplays,displaySlots,productsOn,displayCount,displayRoom,displayTotals,groceryDemand,floor,moveEquipment,removalQuote,removeEquipment,storageCapacity,allBoxes,roles,initial,create,category,processed,fits,tier,normalize,buy,price,assign,receive,restock,scan,pay,tick,configure,legacySell,available,reserved,arrive,upgradeAutomation,expense,returnShelf,boxCount,deliveryChoices,dispatch,handleBox,staffCan,freeBoxes,storageRoom,workerPickup,workerPack,receivingPlan,customerOffer,workerRelease,workerFinish,workerCheckout};
}
const api={UPGRADES,roles,initial,create};if(typeof module==="object"&&module.exports)module.exports=api;root.SunpatchGroceryModule=api;
})(typeof window==="undefined"?globalThis:window);

