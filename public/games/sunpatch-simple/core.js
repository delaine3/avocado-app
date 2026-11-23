/* Sunpatch: paid seeds, physical harvest hauling, market selling and carrying upgrades. */
(function(root){
"use strict";
const TOTAL=6, GROW_MS=6500, HARVEST_VALUE=12, SEED_COST=2, START_COINS=12, START_SEEDS=0;
const UNLOCK_PRICES=[8,14,22,32,45];
const CARRIERS=[
 {name:"Hands",capacity:1,price:0,icon:"🤲"},
 {name:"Small basket",capacity:3,price:20,icon:"🧺"},
 {name:"Large basket",capacity:6,price:45,icon:"🧺"},
 {name:"Wheelbarrow",capacity:12,price:100,icon:"🛒"},
 {name:"Reinforced barrow",capacity:20,price:190,icon:"🛒"},
 {name:"Farm cart",capacity:36,price:340,icon:"🚜"}
];
const PLOTS=Array.from({length:TOTAL},(_,i)=>({
 x:620+(i%3)*190,y:670+Math.floor(i/3)*160
}));
function initial(){
 return {version:3,coins:START_COINS,seeds:START_SEEDS,unlocked:1,carrier:0,carried:0,
 rescueUsed:false,
 plots:Array.from({length:TOTAL},()=>({phase:"empty",wateredAt:0,remaining:0})),
 harvests:0};
}
function normalize(raw){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 const finite=(n,min,max,otherwise)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
 const previousVersion=finite(raw.version,1,3,1);
 s.coins=finite(raw.coins,0,1e8,START_COINS);
 // Legacy free seeds become their coin equivalent. No seeds are granted by the
 // new economy and each newly planted carrot costs 2 coins.
 const legacySeeds=finite(raw.seeds,0,1e6,0);
 s.seeds=previousVersion>=2?legacySeeds:0;
 if(previousVersion<2)s.coins=Math.min(1e8,s.coins+legacySeeds*SEED_COST);
 s.rescueUsed=previousVersion>=2&&raw.rescueUsed===true;
 s.unlocked=finite(raw.unlocked,1,TOTAL,1);
 s.harvests=finite(raw.harvests,0,1e8,0);
 s.carrier=finite(raw.carrier,0,CARRIERS.length-1,0);
 s.carried=finite(raw.carried,0,CARRIERS[s.carrier].capacity,0);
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
 // Existing saves keep their earnings and growing beds. The new carrying
 // system starts empty, so previously collected harvests aren't double-paid.
 if(previousVersion<3){s.carrier=0;s.carried=0;}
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
  if(p.phase==="growing"&&now-p.wateredAt>=GROW_MS){
   p.phase="ready";p.remaining=Math.min(12,2+s.unlocked);changed=true;
  }
 }
 return changed;
}
function plotAction(s,i,now=Date.now()){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this plot first."};
 update(s,now);
 const p=s.plots[i];
 if(p.phase==="empty"){
  let price=0;
  if(s.seeds>0)s.seeds--;
  else {
   if(s.coins<SEED_COST)rescue(s);
   if(s.coins<SEED_COST)return {ok:false,message:"🟡"};
   s.coins-=SEED_COST;price=SEED_COST;
  }
  p.phase="planted";p.wateredAt=0;p.remaining=0;
  return {ok:true,action:"plant",spent:price,message:"🌱"};
 }
 if(p.phase==="planted"){
  p.phase="growing";p.wateredAt=now;
  return {ok:true,action:"water",message:"💧"};
 }
 if(p.phase==="growing"){
  return {ok:false,action:"growing",message:"⏳"};
 }
 if(s.carried>=CARRIERS[s.carrier].capacity)
  return {ok:false,action:"full",message:"🧺 → 🏪"};
 const available=Math.max(1,p.remaining||Math.min(12,2+s.unlocked));
 const picked=Math.min(available,CARRIERS[s.carrier].capacity-s.carried);
 s.carried+=picked;p.remaining=available-picked;
 if(p.remaining===0){s.harvests++;p.phase="empty";p.wateredAt=0;}
 return {ok:true,action:"harvest",picked,carried:s.carried,
 message:"🥕 +"+picked};
}
function capacity(s){return CARRIERS[s.carrier].capacity;}
function sell(s){
 if(!s.carried)return {ok:false,message:"🧺 0"};
 const count=s.carried,earned=count*HARVEST_VALUE;
 s.coins+=earned;s.carried=0;
 return {ok:true,action:"sell",count,earned,message:"🟡 +"+earned};
}
function upgrade(s){
 const next=CARRIERS[s.carrier+1];
 if(!next)return {ok:false,message:"MAX"};
 if(s.coins<next.price)return {ok:false,message:"🟡 "+next.price};
 s.coins-=next.price;s.carrier++;
 return {ok:true,action:"upgrade",carrier:s.carrier,capacity:next.capacity,message:"🧺 "+next.capacity};
}
function nextCost(s){return s.unlocked<TOTAL?UNLOCK_PRICES[s.unlocked-1]:null;}
function unlock(s,index){
 if(index!==s.unlocked||s.unlocked>=TOTAL)return {ok:false,message:"Unlock the next plot in order."};
 if(s.harvests<s.unlocked)return {ok:false,message:"🧺"};
 const price=nextCost(s);
 const active=s.plots.slice(0,s.unlocked).some(p=>p.phase!=="empty");
 // Preserve enough coins to plant the next crop when all beds are empty.
 if(s.coins<price+(!active&&s.seeds===0?SEED_COST:0))
   return {ok:false,message:"🟡 "+price+" · 🌱 "+SEED_COST};
 s.coins-=price;s.unlocked++;
 return {ok:true,action:"unlock",message:"➕"};
}
function guide(s,now=Date.now()){
 update(s,now);
 const plants=s.plots.slice(0,s.unlocked);
 const ready=plants.findIndex(p=>p.phase==="ready");
 if(s.carried>=capacity(s))return {icon:"🏪",index:-1};
 if(ready>=0)return {icon:"🧺",index:ready};
 const needsWater=plants.findIndex(p=>p.phase==="planted");
 if(needsWater>=0)return {icon:"💧",index:needsWater};
 const price=nextCost(s);
 const active=plants.some(p=>p.phase!=="empty");
 if(price!==null&&s.harvests>=s.unlocked&&
   s.coins>=price+(!active&&s.seeds===0?SEED_COST:0))
  return {icon:"➕",index:s.unlocked};
 const growing=plants.findIndex(p=>p.phase==="growing");
 if(growing>=0)return {icon:"⏳",index:growing,
    remaining:Math.max(1,Math.ceil((GROW_MS-(now-plants[growing].wateredAt))/1000))};
 const empty=plants.findIndex(p=>p.phase==="empty");
 return {icon:s.coins>=SEED_COST||s.seeds>0?"🌱":"🟡",index:empty>=0?empty:0};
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
    function pt(x,y){return {x:x*step,y:y*step};}
    const a=toCell(start),b=toCell(goal);
    const pointBlocked=(x,y)=>x<1||y<1||x>=cols-1||y>=rows-1||blocked(x*step,y*step);
    if(pointBlocked(b.x,b.y))return null;
    const code=(x,y)=>y*cols+x;
    const opened=new Set([code(a.x,a.y)]),done=new Set(),parent=new Map(),cost=new Map([[code(a.x,a.y),0]]);
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    let found=false;
    for(let iterations=0;opened.size && iterations<cols*rows*3;iterations++){
      let current=-1,min=Infinity;
      for(const id of opened){
        const x=id%cols,y=Math.floor(id/cols),score=cost.get(id)+Math.hypot(x-b.x,y-b.y);
        if(score<min){min=score;current=id;}
      }
      opened.delete(current);
      if(current===code(b.x,b.y)){found=true;break;}
      done.add(current);
      const x=current%cols,y=Math.floor(current/cols);
      for(const [dx,dy] of directions){
        const nx=x+dx,ny=y+dy,id=code(nx,ny);
        if(pointBlocked(nx,ny)||done.has(id))continue;
        if(dx&&dy && (pointBlocked(x+dx,y)||pointBlocked(x,y+dy)))continue;
        // Check the full segment, not just endpoints. A character cannot cut through
        // a bed corner between two legal grid nodes.
        if(!clearLine(pt(x,y),pt(nx,ny)))continue;
        const next=cost.get(current)+(dx&&dy?1.41421356237:1);
        if(next < (cost.get(id)??Infinity)){
          cost.set(id,next);parent.set(id,current);opened.add(id);
        }
      }
    }
    if(!found)return null;
    let current=code(b.x,b.y),path=[];
    while(current!==code(a.x,a.y)){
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
    if(clearLine(smooth.at(-1)||start,goal))smooth.push({...goal});
    return smooth;
  }

const api={TOTAL,PLOTS,GROW_MS,HARVEST_VALUE,SEED_COST,START_COINS,UNLOCK_PRICES,
 CARRIERS,capacity,sell,upgrade,initial,normalize,rescue,update,plotAction,nextCost,unlock,guide,facing,searchPath};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchSimple=api;
})(typeof window!=="undefined"?window:globalThis);