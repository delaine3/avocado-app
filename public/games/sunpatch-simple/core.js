/* Sunpatch: crop growth, carrying and loading, market sales and farm expansion. */
(function(root){
"use strict";
const STARTER_TOTAL=6, TOTAL=12, GROW_MS=6500, HARVEST_VALUE=12, SEED_COST=2;
const START_COINS=12, START_SEEDS=0, FIELD_PRICE=250, SAVE_VERSION=6, BASKET_LIMIT=6;
const CROP_SAVE_VERSION=5, EGGPLANT_PATCH_TOTAL=9, EGGPLANT_PATCH_GROW_MS=8500;
const UNLOCK_PRICES=[8,14,22,32,45,null,55,70,95,125,160];
const LEGACY_CAPACITIES=[1,3,6,12,20,36];
const CARRIERS=[
 {name:"Hands",capacity:1,price:0,icon:"🤲"},
 {name:"Small basket",capacity:3,price:35,icon:"🧺"},
 {name:"Large basket",capacity:6,price:90,icon:"🧺"},
 {name:"Wheelbarrow",capacity:12,price:225,icon:"🛒",vehicle:true},
 {name:"Tractor",capacity:36,price:550,icon:"🚜",vehicle:true}
];
const CROPS={
 carrot:{name:"Carrots",singular:"carrot",plural:"carrots",icon:"🥕",seedCost:SEED_COST,growthMs:GROW_MS,unitValue:HARVEST_VALUE,regrows:0},
 strawberry:{name:"Strawberries",singular:"strawberry",plural:"strawberries",icon:"🍓",seedCost:12,growthMs:9000,unitValue:19,yield:4,regrows:1},
 blueberry:{name:"Blueberries",singular:"blueberry",plural:"blueberries",icon:"🫐",seedCost:16,growthMs:11500,unitValue:22,yield:5,regrows:1},
 watermelon:{name:"Watermelon",singular:"watermelon",plural:"watermelons",icon:"🍉",seedCost:22,growthMs:17000,unitValue:43,yield:3,regrows:0},
 eggplant:{name:"Eggplant",singular:"eggplant",plural:"eggplants",icon:"🍆",seedCost:17,growthMs:12500,unitValue:28,yield:4,regrows:0},
 corn:{name:"Corn",singular:"ear of corn",plural:"ears of corn",icon:"🌽",seedCost:15,growthMs:11000,unitValue:23,yield:5,regrows:0}
};
const CROP_IDS=Object.keys(CROPS);
const PLOTS=Array.from({length:TOTAL},(_,i)=>({
 x:620+(i%3)*190,y:(i<STARTER_TOTAL?670:1050)+Math.floor((i%STARTER_TOTAL)/3)*160
}));
function emptyPlot(){return {phase:"empty",crop:"carrot",regrows:0,wateredAt:0,remaining:0};}
function initial(){
 return {version:SAVE_VERSION,coins:START_COINS,seeds:START_SEEDS,unlocked:1,carrier:0,
  carried:0,loaded:0,carriedByCrop:{},loadedByCrop:{},rescueUsed:false,
  plots:Array.from({length:TOTAL},emptyPlot),harvests:0};
}
function finite(n,min,max,otherwise){
 return Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
}
function cropId(id){return typeof id==="string"&&Object.hasOwn(CROPS,id)?id:"carrot";}
function growthDuration(crop){return CROPS[cropId(crop?.crop??crop)].growthMs;}
function cropYield(s,id){return CROPS[id].yield??Math.min(12,2+Math.min(s.unlocked,STARTER_TOTAL));}
function normalizeInventory(raw,count){
 const inventory={};
 let remaining=count;
 for(const id of CROP_IDS){
  const amount=Math.min(remaining,finite(raw?.[id],0,CARRIERS.at(-1).capacity,0));
  if(amount){inventory[id]=amount;remaining-=amount;}
 }
 // The original save stored carrots as a count with no crop breakdown.
 if(remaining)inventory.carrot=(inventory.carrot||0)+remaining;
 return inventory;
}
function normalize(raw){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 const previousVersion=finite(raw.version,1,SAVE_VERSION,1);
 // Version 5 shipped with separate eggplant counts on master and crop inventories on the expansion branch.
 const eggplantPatch=previousVersion===CROP_SAVE_VERSION&&Object.hasOwn(raw,"carriedEggplants");
 s.coins=finite(raw.coins,0,1e8,START_COINS);
 // Legacy free seeds become their coin equivalent.
 const legacySeeds=finite(raw.seeds,0,1e6,0);
 s.seeds=previousVersion>=2?legacySeeds:0;
 if(previousVersion<2)s.coins=Math.min(1e8,s.coins+legacySeeds*SEED_COST);
 s.rescueUsed=previousVersion>=2&&raw.rescueUsed===true;
 const plotLimit=eggplantPatch?EGGPLANT_PATCH_TOTAL:previousVersion<CROP_SAVE_VERSION?STARTER_TOTAL:TOTAL;
 s.unlocked=finite(raw.unlocked,1,plotLimit,1);
 s.harvests=finite(raw.harvests,0,1e8,0);
 if(previousVersion>=3){
  const legacy=previousVersion===3;
  const oldCarrier=finite(raw.carrier,0,(legacy?LEGACY_CAPACITIES:CARRIERS).length-1,0);
  s.carrier=Math.min(oldCarrier,CARRIERS.length-1);
  if(eggplantPatch||previousVersion<CROP_SAVE_VERSION){
   const carrots=finite(raw.carried,0,legacy?LEGACY_CAPACITIES[oldCarrier]:capacity(s),0);
   const eggplants=eggplantPatch?finite(raw.carriedEggplants,0,capacity(s)-carrots,0):0;
   const cargo=normalizeInventory({carrot:carrots,eggplant:eggplants},carrots+eggplants);
   if(hasVehicle(s)){
    s.loaded=carrots+eggplants;
    s.loadedByCrop=cargo;
   }else{
    s.carried=carrots+eggplants;
    s.carriedByCrop=cargo;
   }
  }else{
   s.loaded=hasVehicle(s)?finite(raw.loaded,0,capacity(s),0):0;
   s.carried=Math.min(finite(raw.carried,0,carryCapacity(s),0),capacity(s)-s.loaded);
   s.carriedByCrop=normalizeInventory(raw.carriedByCrop,s.carried);
   s.loadedByCrop=normalizeInventory(raw.loadedByCrop,s.loaded);
  }
 }
 if(Array.isArray(raw.plots)){
  for(let i=0;i<Math.min(raw.plots.length,plotLimit);i++){
   const p=raw.plots[i];
   if(!p||!["planted","growing","ready"].includes(p.phase))continue;
   const id=i<STARTER_TOTAL?"carrot":eggplantPatch?"eggplant":cropId(p.crop);
   const quantity=cropYield(s,id);
   let wateredAt=p.phase==="growing"&&Number.isFinite(p.wateredAt)&&p.wateredAt>0?Math.floor(p.wateredAt):0;
   if(eggplantPatch&&id==="eggplant"&&wateredAt){
    // Keep the original ripening deadline for crops already watered on the old patch.
    wateredAt=Math.max(1,wateredAt+EGGPLANT_PATCH_GROW_MS-growthDuration(id));
   }
   s.plots[i]={phase:p.phase,crop:id,regrows:finite(p.regrows,0,CROPS[id].regrows,0),
    remaining:p.phase==="ready"?finite(p.remaining,1,id==="carrot"?12:quantity,quantity):0,
    wateredAt};
  }
 }
 // Keep any preexisting active bed that a save has already unlocked implicitly.
 const last=s.plots.findLastIndex(p=>p.phase!=="empty");
 if(last>=s.unlocked)s.unlocked=last+1;
 if(eggplantPatch&&s.unlocked>STARTER_TOTAL)s.unlocked=EGGPLANT_PATCH_TOTAL;
 rescue(s);
 return s;
}
function rescue(s){
 if(s.rescueUsed||s.coins>=SEED_COST||s.seeds>0||totalProduce(s)>0||
    s.plots.some(p=>p.phase!=="empty"))return false;
 s.coins=START_COINS;s.rescueUsed=true;return true;
}
function update(s,now=Date.now()){
 let changed=false;
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i];
  if(isRipe(p,now)){
   p.phase="ready";p.remaining=cropYield(s,cropId(p.crop));changed=true;
  }
 }
 return changed;
}
function isRipe(plot,now){
 return plot.phase==="growing"&&now-plot.wateredAt>=growthDuration(plot);
}
function canPlant(s,id){return (id==="carrot"&&s.seeds>0)||s.coins>=CROPS[id].seedCost;}
function plotAction(s,i,now=Date.now(),selected="carrot"){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this bed first."};
 update(s,now);
 const p=s.plots[i];
 if(p.phase==="empty"){
  const id=i<STARTER_TOTAL?"carrot":cropId(selected);
  const crop=CROPS[id];
  let price=0;
  if(id==="carrot"&&s.seeds>0)s.seeds--;
  else {
   if(id==="carrot"&&s.coins<SEED_COST)rescue(s);
   if(!canPlant(s,id))return {ok:false,message:"You need "+crop.seedCost+" coins to plant "+crop.name.toLowerCase()+"."};
   s.coins-=crop.seedCost;price=crop.seedCost;
  }
  Object.assign(p,{phase:"planted",crop:id,regrows:crop.regrows,wateredAt:0,remaining:0});
  return {ok:true,action:"plant",crop:id,spent:price,message:id==="carrot"?"Seeds planted":crop.name+" planted"};
 }
 const id=cropId(p.crop);
 if(p.phase==="planted"){
  p.phase="growing";p.wateredAt=now;
  return {ok:true,action:"water",crop:id,message:"Bed watered"};
 }
 if(p.phase==="growing")
  return {ok:false,action:"growing",message:id==="carrot"?"Carrots are still growing.":"This crop is still growing."};
 const freeSpace=harvestSpace(s);
 if(freeSpace<=0){
  const message=canLoad(s)?"Load your "+CARRIERS[s.carrier].name.toLowerCase()+
   (totalProduce(s)>=capacity(s)?", then head to market.":" to make room."):"Sell your produce to make room.";
  return {ok:false,action:"full",message};
 }
 const available=Math.max(1,p.remaining||cropYield(s,id)),picked=Math.min(available,freeSpace);
 s.carriedByCrop=normalizeInventory(s.carriedByCrop,s.carried);
 s.carriedByCrop[id]=(s.carriedByCrop[id]||0)+picked;
 s.carried+=picked;p.remaining=available-picked;
 if(p.remaining===0){
  s.harvests++;
  if(p.regrows>0){p.regrows--;p.phase="growing";p.wateredAt=now;}
  else Object.assign(p,emptyPlot());
 }
 return {ok:true,action:"harvest",crop:id,picked,carried:s.carried,
  message:"Picked "+cropCount(id,picked)};
}
function capacity(s){return CARRIERS[s.carrier].capacity;}
function hasVehicle(s){return CARRIERS[s.carrier].vehicle===true;}
function carryCapacity(s){return hasVehicle(s)?BASKET_LIMIT:capacity(s);}
function totalProduce(s){return s.carried+s.loaded;}
function harvestSpace(s){return Math.max(0,Math.min(carryCapacity(s)-s.carried,capacity(s)-totalProduce(s)));}
function canLoad(s){return hasVehicle(s)&&s.carried>0&&totalProduce(s)<=capacity(s);}
function loadVehicle(s){
 if(!canLoad(s))return {ok:false,message:hasVehicle(s)?"No produce to load.":"Buy a wheelbarrow or tractor first."};
 const count=s.carried,cargo=normalizeInventory(s.carriedByCrop,count);
 s.loadedByCrop=normalizeInventory(s.loadedByCrop,s.loaded);
 for(const [id,amount] of Object.entries(cargo))s.loadedByCrop[id]=(s.loadedByCrop[id]||0)+amount;
 s.loaded+=count;s.carried=0;s.carriedByCrop={};
 return {ok:true,action:"load",count,loaded:s.loaded,cargo,
  message:"Loaded "+produceCount(cargo,count)+" onto the "+CARRIERS[s.carrier].name.toLowerCase()};
}
function cropCount(id,count){return count+" "+CROPS[id][count===1?"singular":"plural"];}
function produceCount(cargo,count){
 const ids=Object.keys(cargo);
 return ids.length===1?cropCount(ids[0],count):count+" items of produce";
}
function inventoryValue(cargo,count){
 return Object.entries(normalizeInventory(cargo,count)).reduce((value,[id,amount])=>value+CROPS[id].unitValue*amount,0);
}
function saleValue(s){return inventoryValue(s.carriedByCrop,s.carried)+inventoryValue(s.loadedByCrop,s.loaded);}
function sellableCount(s){return hasVehicle(s)?s.loaded:s.carried;}
function sellableValue(s){return hasVehicle(s)?inventoryValue(s.loadedByCrop,s.loaded):inventoryValue(s.carriedByCrop,s.carried);}
function sell(s){
 const count=sellableCount(s);
 if(!count)return {ok:false,message:canLoad(s)?"Load the parked vehicle before selling.":"Harvest produce to sell here."};
 const inventory=hasVehicle(s)?s.loadedByCrop:s.carriedByCrop;
 const earned=sellableValue(s);
 const label=produceCount(normalizeInventory(inventory,count),count);
 s.coins+=earned;
 if(hasVehicle(s)){s.loaded=0;s.loadedByCrop={};}
 else {s.carried=0;s.carriedByCrop={};}
 return {ok:true,action:"sell",count,earned,message:"Sold "+label+" for "+earned+" coins"};
}
function seedReserve(s){
 return !s.seeds&&!s.plots.slice(0,s.unlocked).some(p=>p.phase!=="empty")?SEED_COST:0;
}
function canUpgrade(s){
 const next=CARRIERS[s.carrier+1];
 return !!next&&s.coins>=next.price+seedReserve(s);
}
function upgrade(s){
 const next=CARRIERS[s.carrier+1];
 if(!next)return {ok:false,message:"All carry upgrades purchased."};
 if(!canUpgrade(s))return {ok:false,message:"Save "+(next.price+seedReserve(s))+" coins to upgrade."};
 s.coins-=next.price;s.carrier++;
 return {ok:true,action:"upgrade",carrier:s.carrier,capacity:next.capacity,
  message:next.name+" holds "+next.capacity+" produce"};
}
function canExpand(s){return s.unlocked===STARTER_TOTAL&&s.coins>=FIELD_PRICE+seedReserve(s);}
function expand(s){
 if(s.unlocked>STARTER_TOTAL)return {ok:false,message:"The south field is already open."};
 if(s.unlocked<STARTER_TOTAL)return {ok:false,message:"Unlock all six main field beds first."};
 if(!canExpand(s))return {ok:false,message:"Save "+(FIELD_PRICE+seedReserve(s))+" coins to open the south field."};
 s.coins-=FIELD_PRICE;s.unlocked++;
 return {ok:true,action:"expand",message:"South field opened"};
}
function nextCost(s){return UNLOCK_PRICES[s.unlocked-1]??null;}
function canUnlock(s){
 const price=nextCost(s);
 return price!==null&&s.harvests>=s.unlocked&&s.coins>=price+seedReserve(s);
}
function unlock(s,index){
 const price=nextCost(s);
 if(index!==s.unlocked||price===null)return {ok:false,message:"Unlock the next bed in order."};
 const remaining=s.unlocked-s.harvests;
 if(remaining>0)return {ok:false,message:"Finish harvesting "+remaining+" more bed"+(remaining===1?".":"s.")};
 if(!canUnlock(s))return {ok:false,message:"Save "+(price+seedReserve(s))+" coins to unlock this bed."};
 s.coins-=price;s.unlocked++;
 return {ok:true,action:"unlock",message:"New garden bed unlocked"};
}
function sellGuide(s){
 const count=sellableCount(s),inventory=hasVehicle(s)?s.loadedByCrop:s.carriedByCrop;
 return {action:"sell",icon:"🏪",index:-1,label:"Sell "+produceCount(normalizeInventory(inventory,count),count),
  detail:"Earn "+sellableValue(s)+" coins at the market"};
}
function guide(s,now=Date.now(),selected="carrot"){
 const plants=s.plots.slice(0,s.unlocked);
 const ready=plants.findIndex(p=>p.phase==="ready"||isRipe(p,now));
 const needsWater=plants.findIndex(p=>p.phase==="planted");
 const growing=plants.reduce((soonest,p,i)=>p.phase==="growing"&&(soonest<0||
  p.wateredAt+growthDuration(p)<plants[soonest].wateredAt+growthDuration(plants[soonest]))?i:soonest,-1);
 const seeds=cropId(selected);
 const empty=plants.findIndex((p,i)=>p.phase==="empty"&&canPlant(s,i<STARTER_TOTAL?"carrot":seeds));
 const plantId=empty>=STARTER_TOTAL?seeds:"carrot";
 const next=CARRIERS[s.carrier+1],cargo=totalProduce(s);
 const vehicle=hasVehicle(s),farmAction=ready>=0||needsWater>=0||empty>=0||growing>=0;
 const plantStep=empty<0?null:{action:"plant",icon:"🌱",index:empty,label:"Plant "+CROPS[plantId].name.toLowerCase(),
  detail:plantId==="carrot"&&s.seeds>0?"Use a seed from your bag":CROPS[plantId].seedCost+" coins · Bed "+(empty+1)};
 if(vehicle){
  if(canLoad(s)&&(harvestSpace(s)===0||!farmAction)){
   const gear=CARRIERS[s.carrier];
   return {action:"load",icon:gear.icon,index:-1,label:"Load the "+gear.name.toLowerCase(),
    detail:"Move "+s.carried+" from basket into "+gear.name.toLowerCase()};
  }
  if(s.loaded&&(cargo>=capacity(s)||!farmAction))return sellGuide(s);
 }else if(s.carried&&(s.carried>=capacity(s)||ready<0&&needsWater<0)){
  return sellGuide(s);
 }
 if(s.carrier===0&&canUpgrade(s))
  return {action:"upgrade",icon:"🧺",index:-1,label:"Buy a "+next.name.toLowerCase(),
   detail:next.price+" coins · Carry "+cropCount("carrot",next.capacity)};
 if(ready>=0)return {action:"harvest",icon:"🧺",index:ready,label:"Harvest "+CROPS[cropId(plants[ready].crop)].name.toLowerCase(),
  detail:"Bed "+(ready+1)+" is ready"};
 if(needsWater>=0)return {action:"water",icon:"💧",index:needsWater,
  label:plants[needsWater].crop==="carrot"?"Water the seeds":"Water the "+CROPS[cropId(plants[needsWater].crop)].name.toLowerCase(),
  detail:"Bed "+(needsWater+1)};
 if(vehicle&&cargo&&plantStep)return plantStep;
 if(canExpand(s))return {action:"expand",icon:"🌻",index:-1,label:"Open the south field",detail:FIELD_PRICE+" coins · New crops and beds"};
 if(canUnlock(s))return {action:"unlock",icon:"➕",index:s.unlocked,label:"Unlock another bed",detail:nextCost(s)+" coins"};
 if(plantStep)return plantStep;
 if(growing>=0){
  const plot=plants[growing],remaining=Math.max(1,Math.ceil((growthDuration(plot)-(now-plot.wateredAt))/1000));
  return {action:"wait",icon:"⏳",index:growing,remaining,label:plot.crop==="carrot"?"Carrots are growing":"Growing "+CROPS[cropId(plot.crop)].name.toLowerCase(),
   detail:"Ready in "+remaining+"s"};
 }
 const emptyBed=plants.findIndex(plot=>plot.phase==="empty");
 const seedCost=emptyBed>=STARTER_TOTAL?CROPS[seeds].seedCost:SEED_COST;
 return {action:"none",icon:"🟡",index:-1,label:"Save for seeds",detail:seedCost+" coins to plant"};
}
function facing(dx,dy,old="front"){
 if(Math.abs(dx)+Math.abs(dy)<.01)return old;
 if(dy<-Math.abs(dx)*.55)return "back";
 if(dy>Math.abs(dx)*.55)return "front";
 return "side";
}
  function searchPath(start,goal,blocked,options={}) {
    const step=options.step||32;
    const width=options.width||1400,height=options.height||1050;
    const cols=Math.floor(width/step),rows=Math.floor(height/step);
    function toCell(p){
      return {x:Math.max(0,Math.min(cols-1,Math.round(p.x/step))),
        y:Math.max(0,Math.min(rows-1,Math.round(p.y/step)))};
    }
    const a=toCell(start),b=toCell(goal);
    const code=(x,y)=>y*cols+x;
    const first=code(a.x,a.y),last=code(b.x,b.y);
    if(blocked(start.x,start.y)||blocked(goal.x,goal.y))return null;
    if(clearLine(start,goal))return [{...goal}];
    if(first===last)return null;
    function pt(x,y){
      const id=code(x,y);
      if(id===first)return start;
      if(id===last)return goal;
      return {x:x*step,y:y*step};
    }
    function pointBlocked(x,y){
      if(x<0||y<0||x>=cols||y>=rows)return true;
      const p=pt(x,y);
      return blocked(p.x,p.y);
    }
    const opened=new Set([first]),done=new Set(),parent=new Map(),cost=new Map([[first,0]]);
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    let found=false;
    for(let iterations=0;opened.size && iterations<cols*rows*3;iterations++){
      let current=-1,min=Infinity;
      for(const id of opened){
        const p=pt(id%cols,Math.floor(id/cols));
        const score=cost.get(id)+Math.hypot(p.x-goal.x,p.y-goal.y);
        if(score<min){min=score;current=id;}
      }
      opened.delete(current);
      if(current===last){found=true;break;}
      done.add(current);
      const x=current%cols,y=Math.floor(current/cols);
      for(const [dx,dy] of directions){
        const nx=x+dx,ny=y+dy,id=code(nx,ny);
        if(pointBlocked(nx,ny)||done.has(id))continue;
        if(dx&&dy && (pointBlocked(x+dx,y)||pointBlocked(x,y+dy)))continue;
        // Check the full segment, not just endpoints. A character cannot cut through
        // a bed corner between two legal grid nodes.
        const from=pt(x,y),to=pt(nx,ny);
        if(!clearLine(from,to))continue;
        const next=cost.get(current)+Math.hypot(to.x-from.x,to.y-from.y);
        if(next < (cost.get(id)??Infinity)){
          cost.set(id,next);parent.set(id,current);opened.add(id);
        }
      }
    }
    if(!found)return null;
    let current=last,path=[];
    while(current!==first){
      path.push(pt(current%cols,Math.floor(current/cols)));
      current=parent.get(current);
      if(current===undefined)return null;
    }
    path.reverse();
    // LOS smoothing; never cut corners through a bed or a wall.
    function clearLine(from,to){
      const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/2));
      for(let i=1;i<=n;i++){
        const t=i/n;
        if(blocked(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t))return false;
      }
      return true;
    }
    const all=[start,...path],smooth=[];
    let i=0;
    while(i<all.length-1){
      let far=i+1;
      for(let j=all.length-1;j>i+1;j--)if(clearLine(all[i],all[j])){far=j;break;}
      smooth.push({...all[far]});i=far;
    }
    return smooth;
  }

const api={TOTAL,STARTER_TOTAL,FIELD_PRICE,PLOTS,CROPS,GROW_MS,HARVEST_VALUE,SEED_COST,START_COINS,UNLOCK_PRICES,
 CARRIERS,capacity,hasVehicle,carryCapacity,totalProduce,harvestSpace,canLoad,loadVehicle,saleValue,sellableCount,
 sellableValue,canUpgrade,canUnlock,canExpand,expand,sell,upgrade,initial,normalize,rescue,update,growthDuration,
 plotAction,nextCost,unlock,guide,facing,searchPath};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchSimple=api;
})(typeof window!=="undefined"?window:globalThis);
