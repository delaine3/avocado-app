/* Deterministic liquid puzzle. Rules are shared by generation, solving, input and restore. */
(function(root){
"use strict";
const PALETTE=[
 {color:"#ec6794",dark:"#b33469",symbol:"✿",name:"strawberry pink"},
 {color:"#ffcb4e",dark:"#bb780e",symbol:"◆",name:"pineapple gold"},
 {color:"#8191f4",dark:"#494aba",symbol:"●",name:"blueberry violet"},
 {color:"#ee554b",dark:"#ae293d",symbol:"▲",name:"watermelon red"},
 {color:"#83c645",dark:"#497d32",symbol:"✦",name:"kiwi green"},
 {color:"#a351bc",dark:"#6b297a",symbol:"⬟",name:"grape purple"},
 {color:"#f49460",dark:"#b95635",symbol:"♥",name:"peach orange"},
 {color:"#41beb3",dark:"#227d83",symbol:"☾",name:"tropical turquoise"},
 {color:"#a6366a",dark:"#681d44",symbol:"■",name:"cherry burgundy"},
 {color:"#b0d65e",dark:"#6d962a",symbol:"✚",name:"apple green"}
];
const COLORS=[[0,1,2,4,5,7],[3,1,2,7,5,4],[0,1,2,4,5,7],[6,1,2,3,7,8],[0,1,2,5,7,9]];
const clone=tanks=>tanks.map(tank=>tank.slice());
const solid=tank=>tank.length>0&&tank.every(lot=>lot===tank[0]);
function sealed(tank,run){return tank.length===run.capacity&&solid(tank);}
function finished(run,tanks=run.tanks){return tanks.reduce((count,tank)=>count+Number(sealed(tank,run)),0);}
function solved(run,tanks=run.tanks){return finished(run,tanks)===run.marks.length;}
function locked(run,index,count){return run.unlockAt?.[index]>count;}
function size(run,from,to,tanks=run.tanks,count=finished(run,tanks)){
 if(from===to||!Number.isInteger(from)||!Number.isInteger(to))return 0;
 const a=tanks[from],b=tanks[to];
 if(!a?.length||!b||locked(run,from,count)||locked(run,to,count)||run.artisan&&sealed(a,run))return 0;
 const color=a.at(-1),room=(run.caps?.[to]||run.capacity)-b.length;
 if(room<=0||b.length&&b.at(-1)!==color)return 0;
 let n=0;
 while(n<room&&a[a.length-n-1]===color)n++;
 return n;
}
function apply(tanks,from,to,n){tanks[to].push(...tanks[from].splice(-n));}
function actions(run,tanks=run.tanks){
 const list=[],count=finished(run,tanks),emptyCaps=new Set();
 for(let from=0;from<tanks.length;from++){
  if(!tanks[from].length)continue;
  emptyCaps.clear();
  for(let to=0;to<tanks.length;to++){
   const n=size(run,from,to,tanks,count);
   if(!n)continue;
   if(!tanks[to].length){
    const cap=run.caps?.[to]||run.capacity;
    if(emptyCaps.has(cap))continue;
    emptyCaps.add(cap);
    if(n===tanks[from].length&&(run.caps?.[from]||run.capacity)===cap)continue;
   }
   list.push([from,to,n]);
  }
 }
 return list;
}
function lowerBound(tanks,types){
 let runs=0;
 for(const tank of tanks)for(let i=0;i<tank.length;i++)if(i===0||tank[i]!==tank[i-1])runs++;
 return runs-types;
}
function solve(run,limit=7500){
 const key=tanks=>{
  const groups={};
  for(const [index,tank] of tanks.entries()){
   const kind=(run.caps?.[index]||run.capacity)+":"+(run.unlockAt?.[index]||0);
   (groups[kind]??=[]).push(tank.join(""));
  }
  return Object.values(groups).map(group=>group.sort().join(".")).join("|");
 };
 const seen=new Map(),buckets=[],start={tanks:clone(run.tanks),moves:0,prev:null,move:null};
 let cursor=lowerBound(start.tanks,run.marks.length),visits=0,pending=1;
 (buckets[cursor]??=[]).push(start);seen.set(key(start.tanks),0);
 while(pending){
  while(!buckets[cursor]?.length)cursor++;
  const node=buckets[cursor].pop();pending--;
  if(seen.get(key(node.tanks))!==node.moves)continue;
  if(solved(run,node.tanks)){
   const path=[];
   for(let next=node;next.move;next=next.prev)path.unshift(next.move);
   return {state:"solved",path,visits};
  }
  if(++visits>limit)return {state:"unknown",path:[],visits};
  for(const [from,to,n] of actions(run,node.tanks)){
   const tanks=clone(node.tanks);
   apply(tanks,from,to,n);
   const id=key(tanks),moves=node.moves+1;
   if((seen.get(id)??Infinity)<=moves)continue;
   seen.set(id,moves);
   const score=moves+lowerBound(tanks,run.marks.length);
   (buckets[score]??=[]).push({tanks,moves,prev:node,move:[from,to]});pending++;
  }
 }
 return {state:"deadlock",path:[],visits};
}
function profile(tier,mode,stage=0){
 const advanced=tier>=3&&mode!=="routine",expert=tier>=4&&mode==="rush";
 const lanes=mode==="routine"?4:expert&&stage?6:advanced?6:5;
 const capacity=mode==="routine"?3:4;
 return {capacity,lanes,caps:[...Array(lanes+1).fill(capacity),advanced?capacity-1:capacity,...(advanced?[capacity]:[])],
  unlockAt:advanced?{[lanes+2]:expert?2:1}:{},hiddenLayers:advanced,
  undo:expert?1:advanced?2:3,hint:1,recover:mode==="routine"?0:1};
}
function preparedBoard(seed,config,marks){
 const pool=root.SunpatchTables?.boards[JSON.stringify(config)];
 if(!pool?.length||marks.length!==config.lanes)return null;
 const [layout,path]=pool[seed%pool.length];
 // Only permute full-size, initially unlocked lanes. Buffer and lock indices stay fixed.
 const order=layout.map((_,i)=>i);
 let random=seed>>>0;
 for(let i=config.lanes-1;i>0;i--){
  random=(Math.imul(random,1664525)+1013904223)>>>0;
  const j=Math.floor(random/4294967296*(i+1));
  [order[i],order[j]]=[order[j],order[i]];
 }
 const tanks=[];
 layout.forEach((tank,i)=>{tanks[order[i]]=tank.slice();});
 const solution=path.map(([a,b])=>[order[a],order[b]]);
 const hidden=tanks.map((tank,i)=>tank.map((_,depth)=>Boolean(config.hiddenLayers&&depth<tank.length-1&&(i*3+depth+seed)%4===0)));
 return {tanks,hidden,target:solution.length,solution,colors:COLORS[seed%COLORS.length].slice(0,config.lanes)};
}
function generate(seed,config,marks){
 const prepared=preparedBoard(seed,config,marks);
 if(prepared)return prepared;
 let random=seed>>>0||1;
 const next=()=>{random^=random<<13;random^=random>>>17;random^=random<<5;return random>>>0;};
 const {lanes,capacity,caps,unlockAt}=config;
 const run={artisan:true,capacity,caps,unlockAt,marks};
 let best;
 for(let attempt=0;attempt<12;attempt++){
  const tanks=caps.map((_,i)=>i<lanes?Array(capacity).fill(i):[]);
  const path=[],seen=new Set([JSON.stringify(tanks)]);
  for(let step=0;step<lanes*5;step++){
   const choices=[];
   for(let a=0;a<tanks.length;a++){
    const source=tanks[a],color=source.at(-1);
    if(color===undefined||unlockAt[a])continue;
    let contiguous=0;
    while(source[source.length-1-contiguous]===color)contiguous++;
    for(let b=0;b<tanks.length;b++){
     if(a===b||unlockAt[b])continue;
     const dest=tanks[b];
     for(let n=1;n<=Math.min(contiguous,caps[b]-dest.length);n++){
      if(n===contiguous&&n!==source.length)continue;
      if(source.length!==caps[a]&&dest.at(-1)===color)continue;
      apply(tanks,a,b,n);
      const valid=size(run,b,a,tanks)===n;
      const shuffled=valid&&(source.length||dest.length!==n||caps[a]!==caps[b])?JSON.stringify(tanks):null;
      apply(tanks,b,a,n);
      if(shuffled&&!seen.has(shuffled))choices.push({a,b,n,shuffled,mixed:dest.length&&dest.at(-1)!==color});
     }
    }
   }
   const mixed=choices.filter(move=>move.mixed),pool=mixed.length&&next()%4!==0?mixed:choices;
   if(!pool.length)break;
   const move=pool[next()%pool.length];
   apply(tanks,move.a,move.b,move.n);seen.add(move.shuffled);path.unshift([move.b,move.a]);
  }
  const mixed=tanks.filter(tank=>new Set(tank).size>1).length;
  if(!best||mixed>best.mixed)best={tanks,path,mixed};
  if(mixed>=lanes-1)break;
 }
 const chosen={...run,...best};
 const hidden=chosen.tanks.map((tank,i)=>tank.map((_,depth)=>Boolean(config.hiddenLayers&&depth<tank.length-1&&(i*3+depth+seed)%4===0)));
 const verified=clone(chosen.tanks);
 for(const [a,b] of chosen.path){
  const n=size(chosen,a,b,verified);
  if(!n)throw new Error("Invalid reverse puzzle move");
  apply(verified,a,b,n);
 }
 if(!solved(chosen,verified)||!chosen.mixed)throw new Error("Unable to arrange a playable puzzle");
 const found=solve(chosen,2500);
 const target=found.state==="solved"?found.path.length:chosen.path.length;
 return {tanks:chosen.tanks,hidden,target,solution:found.state==="solved"?found.path:chosen.path,colors:COLORS[seed%COLORS.length].slice(0,lanes)};
}
const api={PALETTE,profile,generate,finished,sealed,solved,size,locked,apply,actions,solve};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchArtisanPuzzle=api;
})(typeof window==="undefined"?globalThis:window);
