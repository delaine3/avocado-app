/* Sunpatch: paid seeds, carrot harvests, market sales and farm upgrades. */
(function(root){
"use strict";
const TOTAL=6, GROW_MS=6500, HARVEST_VALUE=12, SEED_COST=2, START_COINS=12, START_SEEDS=0;
const SAVE_VERSION=4;
const UNLOCK_PRICES=[8,14,22,32,45];
const LEGACY_CAPACITIES=[1,3,6,12,20,36];
const CARRIERS=[
 {name:"Hands",capacity:1,price:0,icon:"🤲"},
 {name:"Small basket",capacity:3,price:20,icon:"🧺"},
 {name:"Large basket",capacity:6,price:45,icon:"🧺"},
 {name:"Wheelbarrow",capacity:12,price:100,icon:"🛒"},
 {name:"Tractor",capacity:36,price:340,icon:"🚜"}
];
const PLOTS=Array.from({length:TOTAL},(_,i)=>({
 x:620+(i%3)*190,y:670+Math.floor(i/3)*160
}));
function initial(){
 return {version:SAVE_VERSION,coins:START_COINS,seeds:START_SEEDS,unlocked:1,carrier:0,carried:0,
 rescueUsed:false,
 plots:Array.from({length:TOTAL},()=>({phase:"empty",wateredAt:0,remaining:0})),
 harvests:0};
}
function normalize(raw){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 const finite=(n,min,max,otherwise)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
 const previousVersion=finite(raw.version,1,SAVE_VERSION,1);
 s.coins=finite(raw.coins,0,1e8,START_COINS);
 // Legacy free seeds become their coin equivalent. No seeds are granted by the
 // new economy and each newly planted carrot costs 2 coins.
 const legacySeeds=finite(raw.seeds,0,1e6,0);
 s.seeds=previousVersion>=2?legacySeeds:0;
 if(previousVersion<2)s.coins=Math.min(1e8,s.coins+legacySeeds*SEED_COST);
 s.rescueUsed=previousVersion>=2&&raw.rescueUsed===true;
 s.unlocked=finite(raw.unlocked,1,TOTAL,1);
 s.harvests=finite(raw.harvests,0,1e8,0);
 if(previousVersion===3){
  // Both discontinued vehicle tiers get the tractor and keep their valid cargo.
  const legacyCarrier=finite(raw.carrier,0,LEGACY_CAPACITIES.length-1,0);
  s.carrier=Math.min(legacyCarrier,CARRIERS.length-1);
  s.carried=finite(raw.carried,0,LEGACY_CAPACITIES[legacyCarrier],0);
 }else if(previousVersion===SAVE_VERSION){
  s.carrier=finite(raw.carrier,0,CARRIERS.length-1,0);
  s.carried=finite(raw.carried,0,capacity(s),0);
 }
 if(Array.isArray(raw.plots)){
  for(let i=0;i<Math.min(raw.plots.length,TOTAL);i++){
   const p=raw.plots[i];
   if(!p||!["empty","planted","growing","ready"].includes(p.phase))continue;
   s.plots[i]={phase:p.phase,remaining:p.phase==="ready"?finite(p.remaining,1,12,Math.min(12,2+s.unlocked)):0,wateredAt:
    p.phase==="growing"&&Number.isFinite(p.wateredAt)&&p.wateredAt>0
    ?Math.floor(p.wateredAt):0};
  }
 }
 // Do not hide any plot that is already growing in an existing simple save.
 const last=s.plots.findLastIndex(p=>p.phase!=="empty");
 if(last>=s.unlocked)s.unlocked=Math.min(TOTAL,last+1);
 rescue(s);
 return s;
}
function rescue(s){
 if(s.rescueUsed||s.coins>=SEED_COST||s.seeds>0||s.carried>0||
    s.plots.some(p=>p.phase!=="empty"))return false;
 // One-time monetary recovery for bankrupt old saves; planting still costs coins.
 s.coins=START_COINS;s.rescueUsed=true;return true;
}
function update(s,now=Date.now()){
 let changed=false;
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i];
  if(isRipe(p,now)){
   p.phase="ready";p.remaining=Math.min(12,2+s.unlocked);changed=true;
  }
 }
 return changed;
}
function isRipe(plot,now){
 return plot.phase==="growing"&&now-plot.wateredAt>=GROW_MS;
}
function canPlant(s){return s.seeds>0||s.coins>=SEED_COST;}
function plotAction(s,i,now=Date.now()){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this bed first."};
 update(s,now);
 const p=s.plots[i];
 if(p.phase==="empty"){
  let price=0;
  if(s.seeds>0)s.seeds--;
  else {
   if(s.coins<SEED_COST)rescue(s);
   if(!canPlant(s))return {ok:false,message:"You need "+SEED_COST+" coins to plant."};
   s.coins-=SEED_COST;price=SEED_COST;
  }
  p.phase="planted";p.wateredAt=0;p.remaining=0;
  return {ok:true,action:"plant",spent:price,message:"Seeds planted"};
 }
 if(p.phase==="planted"){
  p.phase="growing";p.wateredAt=now;
  return {ok:true,action:"water",message:"Bed watered"};
 }
 if(p.phase==="growing")
  return {ok:false,action:"growing",message:"Carrots are still growing."};
 const freeSpace=capacity(s)-s.carried;
 if(freeSpace<=0)
  return {ok:false,action:"full",message:"Sell your carrots to make room."};
 const available=Math.max(1,p.remaining||Math.min(12,2+s.unlocked));
 const picked=Math.min(available,freeSpace);
 s.carried+=picked;p.remaining=available-picked;
 if(p.remaining===0){s.harvests++;p.phase="empty";p.wateredAt=0;}
 return {ok:true,action:"harvest",picked,carried:s.carried,message:"Picked "+carrots(picked)};
}
function capacity(s){return CARRIERS[s.carrier].capacity;}
function carrots(count){return count+" carrot"+(count===1?"":"s");}
function sell(s){
 if(!s.carried)return {ok:false,message:"Harvest carrots to sell here."};
 const count=s.carried,earned=count*HARVEST_VALUE;
 s.coins+=earned;s.carried=0;
 return {ok:true,action:"sell",count,earned,message:"Sold "+carrots(count)+" for "+earned+" coins"};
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
  message:next.name+" holds "+carrots(next.capacity)};
}
function nextCost(s){return s.unlocked<TOTAL?UNLOCK_PRICES[s.unlocked-1]:null;}
function canUnlock(s){
 const price=nextCost(s);
 return price!==null&&s.harvests>=s.unlocked&&s.coins>=price+seedReserve(s);
}
function unlock(s,index){
 if(index!==s.unlocked||s.unlocked>=TOTAL)return {ok:false,message:"Unlock the next bed in order."};
 const remaining=s.unlocked-s.harvests;
 if(remaining>0)return {ok:false,message:"Finish harvesting "+remaining+" more bed"+(remaining===1?".":"s.")};
 const price=nextCost(s);
 // Preserve enough coins to plant the next crop when all beds are empty.
 if(!canUnlock(s))return {ok:false,message:"Save "+(price+seedReserve(s))+" coins to unlock this bed."};
 s.coins-=price;s.unlocked++;
 return {ok:true,action:"unlock",message:"New garden bed unlocked"};
}
function guide(s,now=Date.now()){
 const plants=s.plots.slice(0,s.unlocked);
 const ready=plants.findIndex(p=>p.phase==="ready"||isRipe(p,now));
 const needsWater=plants.findIndex(p=>p.phase==="planted");
 const empty=plants.findIndex(p=>p.phase==="empty");
 const next=CARRIERS[s.carrier+1];
 if(s.carried>=capacity(s)||(s.carried>0&&ready<0&&needsWater<0))
  return {action:"sell",icon:"🏪",index:-1,label:"Sell "+carrots(s.carried),
   detail:"Earn "+s.carried*HARVEST_VALUE+" coins at the market"};
 if(s.carrier===0&&ready>=0&&canUpgrade(s))
  return {action:"upgrade",icon:"🧺",index:-1,label:"Buy a "+next.name.toLowerCase(),
   detail:next.price+" coins · Carry "+carrots(next.capacity)};
 if(ready>=0)return {action:"harvest",icon:"🧺",index:ready,label:"Harvest carrots",
  detail:"Bed "+(ready+1)+" is ready"};
 if(needsWater>=0)return {action:"water",icon:"💧",index:needsWater,label:"Water the seeds",
  detail:"Bed "+(needsWater+1)};
 if(canUnlock(s))return {action:"unlock",icon:"➕",index:s.unlocked,label:"Unlock another bed",
  detail:nextCost(s)+" coins"};
 if(empty>=0&&canPlant(s))return {action:"plant",icon:"🌱",index:empty,label:"Plant carrots",
  detail:s.seeds>0?"Use a seed from your bag":SEED_COST+" coins · Bed "+(empty+1)};
 const growing=plants.reduce((soonest,p,i)=>p.phase==="growing"&&
  (soonest<0||p.wateredAt<plants[soonest].wateredAt)?i:soonest,-1);
 if(growing>=0){
  const remaining=Math.max(1,Math.ceil((GROW_MS-(now-plants[growing].wateredAt))/1000));
  return {action:"wait",icon:"⏳",index:growing,remaining,label:"Carrots are growing",
   detail:"Ready in "+remaining+"s"};
 }
 return {action:"none",icon:"🟡",index:-1,label:"Save for seeds",detail:SEED_COST+" coins to plant"};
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
