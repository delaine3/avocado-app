/* Sunpatch Simple: one-plot farming loop, no weather, staff, shops or upgrades. */
(function(root){
"use strict";
const TOTAL=6, GROW_MS=6500, HARVEST_VALUE=12, START_SEEDS=5;
const UNLOCK_PRICES=[8,14,22,32,45];
const PLOTS=Array.from({length:TOTAL},(_,i)=>({
 x:620+(i%3)*190,y:670+Math.floor(i/3)*160
}));
function initial(){
 return {version:1,coins:0,seeds:START_SEEDS,unlocked:1,
 plots:Array.from({length:TOTAL},()=>({phase:"empty",wateredAt:0})),
 harvests:0};
}
function normalize(raw){
 const s=initial();
 if(!raw||typeof raw!=="object")return s;
 const finite=(n,min,max,otherwise)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:otherwise;
 s.coins=finite(raw.coins,0,1e8,0);
 s.seeds=finite(raw.seeds,0,1e6,START_SEEDS);
 s.unlocked=finite(raw.unlocked,1,TOTAL,1);
 s.harvests=finite(raw.harvests,0,1e8,0);
 if(Array.isArray(raw.plots)){
  for(let i=0;i<Math.min(raw.plots.length,TOTAL);i++){
   const p=raw.plots[i];
   if(!p||!["empty","planted","growing","ready"].includes(p.phase))continue;
   s.plots[i]={phase:p.phase,wateredAt:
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
 if(s.seeds>0 || s.plots.some(p=>p.phase!=="empty"))return false;
 // The tutorial farm must remain playable even if all seeds were used.
 s.seeds=2;return true;
}
function update(s,now=Date.now()){
 let changed=false;
 for(let i=0;i<s.unlocked;i++){
  const p=s.plots[i];
  if(p.phase==="growing"&&now-p.wateredAt>=GROW_MS){
   p.phase="ready";changed=true;
  }
 }
 return changed;
}
function plotAction(s,i,now=Date.now()){
 if(!Number.isInteger(i)||i<0||i>=s.unlocked)return {ok:false,message:"Unlock this plot first."};
 update(s,now);
 const p=s.plots[i];
 if(p.phase==="empty"){
  if(s.seeds===0)rescue(s);
  if(s.seeds<=0)return {ok:false,message:"No carrot seeds available."};
  s.seeds--;p.phase="planted";p.wateredAt=0;
  return {ok:true,action:"plant",message:"Carrot planted! Now tap it to water. 🌱"};
 }
 if(p.phase==="planted"){
  p.phase="growing";p.wateredAt=now;
  return {ok:true,action:"water",message:"Watered! Carrots grow in a few seconds. 💧"};
 }
 if(p.phase==="growing"){
  return {ok:false,action:"growing",message:"Growing! Almost ready…"};
 }
 s.coins+=HARVEST_VALUE;s.seeds++;s.harvests++;
 p.phase="empty";p.wateredAt=0;
 return {ok:true,action:"harvest",earned:HARVEST_VALUE,
 message:"Harvest sold! +12 coins and +1 carrot seed. 🪙"};
}
function nextCost(s){return s.unlocked<TOTAL?UNLOCK_PRICES[s.unlocked-1]:null;}
function unlock(s,index){
 if(index!==s.unlocked||s.unlocked>=TOTAL)return {ok:false,message:"Unlock the next plot in order."};
 const price=nextCost(s);
 if(s.coins<price)return {ok:false,message:"Harvest more carrots to earn "+price+" coins."};
 s.coins-=price;s.unlocked++;
 return {ok:true,action:"unlock",message:"New garden bed unlocked! 🌱"};
}
function guide(s,now=Date.now()){
 update(s,now);
 const plots=s.plots.slice(0,s.unlocked);
 const ready=plots.findIndex(p=>p.phase==="ready");
 if(ready>=0)return {icon:"🧺",text:"Tap your ripe carrots to harvest and earn 12 coins."};
 const needsWater=plots.findIndex(p=>p.phase==="planted");
 if(needsWater>=0)return {icon:"💧",text:"Tap the planted carrots to water them."};
 const price=nextCost(s);
 if(price!==null&&s.coins>=price)return {icon:"➕",text:"Tap + to unlock your next garden bed for "+price+" coins."};
 const growing=plots.find(p=>p.phase==="growing");
 if(growing)return {icon:"🌿",text:"Growing… "+Math.max(1,Math.ceil((GROW_MS-(now-growing.wateredAt))/1000))+"s"};
 return {icon:"🌱",text:"Tap the glowing garden bed to plant carrots."};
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

const api={TOTAL,PLOTS,GROW_MS,HARVEST_VALUE,UNLOCK_PRICES,
 initial,normalize,rescue,update,plotAction,nextCost,unlock,guide,facing,searchPath};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchSimple=api;
})(typeof window!=="undefined"?window:globalThis);