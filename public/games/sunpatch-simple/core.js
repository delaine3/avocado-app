/* Sunpatch: paid seeds, crop harvests, market sales and farm upgrades. */
(function(root){
"use strict";
const CARROT_TOTAL=6, EGGPLANT_START=6, EGGPLANT_TOTAL=3, TOTAL=CARROT_TOTAL+EGGPLANT_TOTAL;
const GROW_MS=6500, EGGPLANT_GROW_MS=8500;
const HARVEST_VALUE=12, EGGPLANT_VALUE=22;
const SEED_COST=2, EGGPLANT_SEED_COST=5;
const EGGPLANT_EXPANSION_COST=70;
const START_COINS=12, START_SEEDS=0;
const SAVE_VERSION=5;
const UNLOCK_PRICES=[8,14,22,32,45,EGGPLANT_EXPANSION_COST];
const LEGACY_CAPACITIES=[1,3,6,12,20,36];
const CARRIERS=[
 {name:"Hands",capacity:1,price:0,icon:"🤲"},
 {name:"Small basket",capacity:3,price:20,icon:"🧺"},
 {name:"Large basket",capacity:6,price:45,icon:"🧺"},
 {name:"Wheelbarrow",capacity:12,price:100,icon:"🛒"},
 {name:"Tractor",capacity:36,price:340,icon:"🚜"}
];
const PLOTS=[
 ...Array.from({length:CARROT_TOTAL},(_,i)=>({x:620+(i%3)*190,y:670+Math.floor(i/3)*160})),
 ...Array.from({length:EGGPLANT_TOTAL},(_,i)=>({x:570+i*180,y:365}))
];
function cropForPlot(i){return i>=EGGPLANT_START?"eggplant":"carrot";}
function seedCostFor(i){return cropForPlot(i)==="eggplant"?EGGPLANT_SEED_COST:SEED_COST;}
function growMsFor(i){return cropForPlot(i)==="eggplant"?EGGPLANT_GROW_MS:GROW_MS;}
function harvestValueFor(i){return cropForPlot(i)==="eggplant"?EGGPLANT_VALUE:HARVEST_VALUE;}
function yieldFor(s,i){
 return cropForPlot(i)==="eggplant"?4:Math.min(8,2+Math.min(s.unlocked,CARROT_TOTAL));
}
function cropName(i,count=2){
 const crop=cropForPlot(i);
 return crop==="eggplant"?(count===1?"eggplant":"eggplants"):(count===1?"carrot":"carrots");
}
function initial(){
 return {version:SAVE_VERSION,coins:START_COINS,seeds:START_SEEDS,unlocked:1,carrier:0,carried:0,
  carriedEggplants:0,rescueUsed:false,
  plots:Array.from({length:TOTAL},()=>({phase:"empty",wateredAt:0,remaining:0})),
  harvests:0};
}
function normalize(raw){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 const finite=(n,min,max,otherwise)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
 const previousVersion=finite(raw.version,1,SAVE_VERSION,1);
 s.coins=finite(raw.coins,0,1e8,START_COINS);
 const legacySeeds=finite(raw.seeds,0,1e6,0);
 s.seeds=previousVersion>=2?legacySeeds:0;
 if(previousVersion<2)s.coins=Math.min(1e8,s.coins+legacySeeds*SEED_COST);
 s.rescueUsed=previousVersion>=2&&raw.rescueUsed===true;
 const restoredUnlocked=finite(raw.unlocked,1,TOTAL,1);
 s.unlocked=restoredUnlocked>CARROT_TOTAL?TOTAL:restoredUnlocked;
 s.harvests=finite(raw.harvests,0,1e8,0);
 if(previousVersion===3){
  const legacyCarrier=finite(raw.carrier,0,LEGACY_CAPACITIES.length-1,0);
  s.carrier=Math.min(legacyCarrier,CARRIERS.length-1);
  s.carried=finite(raw.carried,0,LEGACY_CAPACITIES[legacyCarrier],0);
 }else if(previousVersion>=4){
  s.carrier=finite(raw.carrier,0,CARRIERS.length-1,0);
  s.carried=finite(raw.carried,0,capacity(s),0);
  if(previousVersion>=5)s.carriedEggplants=finite(raw.carriedEggplants,0,capacity(s)-s.carried,0);
 }
 if(Array.isArray(raw.plots)){
  for(let i=0;i<Math.min(raw.plots.length,TOTAL);i++){
   const p=raw.plots[i];
   if(!p||!["empty","planted","growing","ready"].includes(p.phase))continue;
   s.plots[i]={phase:p.phase,remaining:p.phase==="ready"?finite(p.remaining,1,yieldFor(s,i),yieldFor(s,i)):0,wateredAt:
    p.phase==="growing"&&Number.isFinite(p.wateredAt)&&p.wateredAt>0?Math.floor(p.wateredAt):0};
  }
 }
 const last=s.plots.findLastIndex(p=>p.phase!=="empty");
 if(last>=EGGPLANT_START)s.unlocked=TOTAL;
 else if(last>=s.unlocked)s.unlocked=Math.min(CARROT_TOTAL,last+1);
 rescue(s);
 return s;
}
function carriedTotal(s){return s.carried+s.carriedEggplants;}
function sellValue(s){return s.carried*HARVEST_VALUE+s.carriedEggplants*EGGPLANT_VALUE;}
function rescue(s){
 if(s.rescueUsed||s.coins>=SEED_COST||s.seeds>0||carriedTotal(s)>0||
    s.plots.some(p=>p.phase!=="empty"))return false;
 s.coins=START_COINS;s.rescueUsed=true;return true;
}
function update(s,now=Date.now()){
 let changed=false;
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i];
  if(isRipe(p,now,i)){
   p.phase="ready";p.remaining=yieldFor(s,i);changed=true;
  }
 }
 return changed;
}
function isRipe(plot,now,index=0){
 return plot.phase==="growing"&&now-plot.wateredAt>=growMsFor(index);
}
function canPlant(s,index=0){
 return (cropForPlot(index)==="carrot"&&s.seeds>0)||s.coins>=seedCostFor(index);
}
function plotAction(s,i,now=Date.now()){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this bed first."};
 update(s,now);
 const p=s.plots[i],crop=cropForPlot(i),seedCost=seedCostFor(i);
 if(p.phase==="empty"){
  let price=0;
  if(crop==="carrot"&&s.seeds>0)s.seeds--;
  else {
   if(s.coins<seedCost&&crop==="carrot")rescue(s);
   if(!canPlant(s,i))return {ok:false,message:"You need "+seedCost+" coins to plant "+cropName(i)+"."};
   s.coins-=seedCost;price=seedCost;
  }
  p.phase="planted";p.wateredAt=0;p.remaining=0;
  return {ok:true,action:"plant",crop,spent:price,message:cropName(i,1)+" planted"};
 }
 if(p.phase==="planted"){
  p.phase="growing";p.wateredAt=now;
  return {ok:true,action:"water",crop,message:"Bed watered"};
 }
 if(p.phase==="growing")
  return {ok:false,action:"growing",crop,message:cropName(i)+" are still growing."};
 const freeSpace=capacity(s)-carriedTotal(s);
 if(freeSpace<=0)return {ok:false,action:"full",crop,message:"Sell your harvest to make room."};
 const available=Math.max(1,p.remaining||yieldFor(s,i));
 const picked=Math.min(available,freeSpace);
 if(crop==="eggplant")s.carriedEggplants+=picked;else s.carried+=picked;
 p.remaining=available-picked;
 if(p.remaining===0){s.harvests++;p.phase="empty";p.wateredAt=0;}
 return {ok:true,action:"harvest",crop,picked,carried:carriedTotal(s),message:"Picked "+picked+" "+cropName(i,picked)};
}
function capacity(s){return CARRIERS[s.carrier].capacity;}
function carrots(count){return count+" carrot"+(count===1?"":"s");}
function eggplants(count){return count+" eggplant"+(count===1?"":"s");}
function sell(s){
 if(!carriedTotal(s))return {ok:false,message:"Harvest produce to sell here."};
 const carrotsSold=s.carried,eggplantsSold=s.carriedEggplants,count=carrotsSold+eggplantsSold;
 const earned=sellValue(s);
 s.coins+=earned;s.carried=0;s.carriedEggplants=0;
 const label=carrotsSold&&eggplantsSold?"harvest":eggplantsSold?eggplants(eggplantsSold):carrots(carrotsSold);
 return {ok:true,action:"sell",count,carrots:carrotsSold,eggplants:eggplantsSold,earned,message:"Sold "+label+" for "+earned+" coins"};
}
function seedReserve(s){
 if(s.plots.slice(0,s.unlocked).some(p=>p.phase!=="empty"))return 0;
 if(s.seeds>0)return 0;
 return SEED_COST;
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
  message:next.name+" holds "+next.capacity+" items"};
}
function nextCost(s){
 if(s.unlocked<CARROT_TOTAL)return UNLOCK_PRICES[s.unlocked-1];
 if(s.unlocked===CARROT_TOTAL)return EGGPLANT_EXPANSION_COST;
 return null;
}
function canUnlock(s){
 const price=nextCost(s);
 return price!==null&&s.harvests>=s.unlocked&&s.coins>=price+seedReserve(s);
}
function unlock(s,index){
 if(index!==s.unlocked||s.unlocked>=TOTAL)return {ok:false,message:"Unlock the next area in order."};
 const remaining=s.unlocked-s.harvests;
 if(remaining>0)return {ok:false,message:"Finish harvesting "+remaining+" more bed"+(remaining===1?".":"s.")};
 const price=nextCost(s);
 if(!canUnlock(s))return {ok:false,message:"Save "+(price+seedReserve(s))+" coins to expand."};
 s.coins-=price;
 if(s.unlocked===CARROT_TOTAL){
  s.unlocked=TOTAL;
  return {ok:true,action:"unlock",crop:"eggplant",message:"Eggplant patch unlocked"};
 }
 s.unlocked++;
 return {ok:true,action:"unlock",crop:"carrot",message:"New garden bed unlocked"};
}
function guide(s,now=Date.now()){
 const plants=s.plots.slice(0,s.unlocked);
 const ready=plants.findIndex((p,i)=>p.phase==="ready"||isRipe(p,now,i));
 const needsWater=plants.findIndex(p=>p.phase==="planted");
 const empty=plants.findIndex(p=>p.phase==="empty");
 const next=CARRIERS[s.carrier+1],cargo=carriedTotal(s);
 if(cargo>=capacity(s)||(cargo>0&&ready<0&&needsWater<0))
  return {action:"sell",icon:"🏪",index:-1,label:"Sell harvest",detail:"Earn "+sellValue(s)+" coins at the market"};
 if(s.carrier===0&&ready>=0&&canUpgrade(s))
  return {action:"upgrade",icon:"🧺",index:-1,label:"Buy a "+next.name.toLowerCase(),
   detail:next.price+" coins · Carry "+next.capacity+" items"};
 if(ready>=0){
  const crop=cropForPlot(ready);
  return {action:"harvest",icon:"🧺",index:ready,label:"Harvest "+cropName(ready),
   detail:(crop==="eggplant"?"🍆 ":"🥕 ")+"Bed "+(ready+1)+" is ready"};
 }
 if(needsWater>=0)return {action:"water",icon:"💧",index:needsWater,label:"Water the seeds",
  detail:"Bed "+(needsWater+1)};
 if(canUnlock(s))return s.unlocked===CARROT_TOTAL
  ?{action:"unlock",icon:"🍆",index:s.unlocked,label:"Open the eggplant patch",detail:nextCost(s)+" coins"}
  :{action:"unlock",icon:"➕",index:s.unlocked,label:"Unlock another bed",detail:nextCost(s)+" coins"};
 if(empty>=0&&canPlant(s,empty)){
  const cost=seedCostFor(empty),crop=cropForPlot(empty);
  return {action:"plant",icon:"🌱",index:empty,label:"Plant "+cropName(empty),
   detail:crop==="carrot"&&s.seeds>0?"Use a seed from your bag":cost+" coins · Bed "+(empty+1)};
 }
 const growing=plants.reduce((soonest,p,i)=>p.phase==="growing"&&
  (soonest<0||p.wateredAt<plants[soonest].wateredAt)?i:soonest,-1);
 if(growing>=0){
  const remaining=Math.max(1,Math.ceil((growMsFor(growing)-(now-plants[growing].wateredAt))/1000));
  return {action:"wait",icon:"⏳",index:growing,remaining,label:cropName(growing)+" are growing",
   detail:"Ready in "+remaining+"s"};
 }
 const target=empty>=0?empty:0;
 return {action:"none",icon:"🟡",index:-1,label:"Save for seeds",detail:seedCostFor(target)+" coins to plant"};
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

const api={TOTAL,PLOTS,GROW_MS,HARVEST_VALUE,SEED_COST,START_COINS,UNLOCK_PRICES,
 CARRIERS,capacity,canUpgrade,canUnlock,sell,upgrade,initial,normalize,rescue,update,plotAction,nextCost,unlock,guide,facing,searchPath};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchSimple=api;
})(typeof window!=="undefined"?window:globalThis);
