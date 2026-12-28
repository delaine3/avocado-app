/* Willow Lane's standalone puzzle. No farm state, timers, storage or rendering. */
(function(root){
"use strict";
const colors=["red","blue","gold","green","violet","pink","orange","teal"];
const directions=[[1,0],[0,1],[-1,0],[0,-1]];
const cells=bus=>{
 const [dx,dy]=directions[bus.dir];
 return Array.from({length:bus.length},(_,i)=>[bus.x+dx*i,bus.y+dy*i]);
};
const key=(x,y)=>x+","+y;
const inside=(board,x,y)=>x>=0&&y>=0&&x<board.cols&&y<board.rows;

function lane(board,bus){
 const [dx,dy]=directions[bus.dir],result=[];
 let x=bus.x+dx*bus.length,y=bus.y+dy*bus.length;
 for(;inside(board,x,y);x+=dx,y+=dy)result.push(key(x,y));
 return result;
}
function clear(board,bus){
 const occupied=new Set();
 for(const other of board.buses){
  if(bus===other)continue;
  if(other.state==="yard"||other.state==="pulling"){
   for(const point of cells(other))occupied.add(key(...point));
   if(other.state==="pulling")for(const point of lane(board,other))occupied.add(point);
  }
 }
 return !lane(board,bus).some(point=>occupied.has(point));
}
function random(seed){
 return ()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
}

function layout(level,attempt){
 const rng=random((level*8191+attempt*131)*211);
 const cols=Math.min(13,9+Math.floor(level/3)),rows=Math.min(9,6+Math.floor(level/4));
 const bayCount=level===1||level===2?2:3,numberColors=Math.min(8,level+3);
 const board={cols,rows,bayCount,buses:[]},used=new Set(),shapes=[];
 const mask=(x,y)=>level<4||level%3===0||
  (level%3===1?Math.hypot((x-(cols-1)/2)/cols,(y-(rows-1)/2)/rows)<.63:
   !(x>=cols-3&&y<=1)&&!(x<=1&&y>=rows-2));
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)for(let dir=0;dir<4;dir++)for(let length=2;length<=3;length++){
  const bus={x,y,dir,length};
  const footprint=cells(bus);
  if(footprint.every(([a,b])=>inside(board,a,b)&&mask(a,b)))shapes.push({bus,body:footprint.map(p=>key(...p)),exit:lane(board,bus)});
 }
 const goal=Math.min(38,9+level*3),blocked=(choice,path)=>choice.body.some(cell=>path.includes(cell));
 let exits=[];
 for(let i=0;i<goal;i++){
  let pick,best=-Infinity;
  for(const shape of shapes){
   if(shape.body.some(cell=>used.has(cell))||shape.exit.some(cell=>used.has(cell)))continue;
   const {bus}=shape;
   const hits=exits.filter(path=>blocked(shape,path)).length;
   const score=rng()*6+Math.min(2,hits)*Math.min(2,.8+level*.3)+(bus.length===(i%5===2?3:2)?3.4:0)
    +Math.min(2,shape.exit.length)*.33+(bus.dir===i%4?.55:0);
   if(score>best){pick=shape;best=score;}
  }
  if(!pick)break;
  pick.body.forEach(cell=>used.add(cell));
  board.buses.push({...pick.bus,state:"yard"});
  exits=exits.filter(path=>!blocked(pick,path));
  exits.push(pick.exit);
 }
 const ordered=board.buses.reverse();
 const queues=[[],[]];
 for(let i=0;i<ordered.length;){
  const group=ordered.slice(i,i+Math.min(bayCount,level>=5&&rng()>.48?3:2));
  for(let j=0;j<group.length;j++){
   const bus=group[j];
   const color=colors[(i+j)%numberColors],capacity=bus.length===3?5:level>=3&&(i+j)%4===1?4:3;
   Object.assign(bus,{id:i+j,color,capacity});
   const gate=queues[0].length<=queues[1].length?0:1;
   const split=level>=2&&i>0&&capacity===5?(rng()<.28?1:2):0;
   queues[gate].push(...Array(capacity-split).fill(color));
   queues[1-gate].push(...Array(split).fill(color));
  }
  i+=group.length;
 }
 return {...board,level,queues};
}
function create(level){
 let id=0;
 return {...level,buses:level.buses.map(bus=>({...bus,loaded:0,arriving:0,bay:-1})),
  queues:level.queues.map(queue=>queue.map(color=>({id:id++,color}))),
  total:level.queues.reduce((sum,queue)=>sum+queue.length,0),sent:0,nextGate:0};
}
const inBay=(game,bay)=>game.buses.find(bus=>bus.bay===bay&&bus.state!=="gone");
function stage(game,bus){
 if(bus?.state!=="yard"||!clear(game,bus))return "blocked";
 let bay=0;
 while(bay<game.bayCount&&inBay(game,bay))bay++;
 if(bay===game.bayCount)return "full";
 Object.assign(bus,{state:"pulling",bay});
 return "move";
}
function exitYard(bus){if(bus.state==="pulling")bus.state="road";}
function park(bus){if(bus.state==="pulling"||bus.state==="road")bus.state="bay";}
function matchingBus(game,rider){
 let best;
 for(const bus of game.buses){
  const occupied=bus.loaded+bus.arriving;
  if(bus.state!=="bay"||bus.color!==rider?.color||occupied>=bus.capacity)continue;
  // Finish partially filled buses first so a matching group frees a berth.
  if(!best||occupied>best.loaded+best.arriving||(occupied===best.loaded+best.arriving&&bus.bay<best.bay))best=bus;
 }
 return best;
}
function boardNext(game,ready=()=>true){
 for(let offset=0;offset<game.queues.length;offset++){
  const gate=(game.nextGate+offset)%game.queues.length,rider=game.queues[gate][0];
  const bus=ready(gate)&&matchingBus(game,rider);
  if(!bus)continue;
  bus.arriving++;
  game.queues[gate].shift();
  game.nextGate=(gate+1)%game.queues.length;
  return {rider,bus,gate};
 }
 return null;
}
function seat(bus){
 if(bus.state!=="bay"||!bus.arriving)return false;
 bus.arriving--;bus.loaded++;
 if(bus.loaded!==bus.capacity)return false;
 bus.state="departing";
 return true;
}
function depart(game,bus){
 if(bus.state!=="departing")return false;
 bus.state="gone";game.sent+=bus.loaded;
 return true;
}
function outcome(game){
 if(game.sent===game.total)return "won";
 if(game.buses.some(bus=>["pulling","road","departing"].includes(bus.state)||bus.arriving))return "playing";
 if(game.queues.some(queue=>matchingBus(game,queue[0])))return "playing";
 if(game.buses.filter(bus=>bus.state==="bay").length===game.bayCount)return "lost";
 return game.buses.some(bus=>bus.state==="yard"&&clear(game,bus))?"playing":"lost";
}
function solve(level,budget=4000){
 const demand=new Map(),capacity=new Map();
 for(const queue of level.queues)for(const color of queue)demand.set(color,(demand.get(color)||0)+1);
 for(const bus of level.buses)capacity.set(bus.color,(capacity.get(bus.color)||0)+bus.capacity);
 if(demand.size!==capacity.size||[...demand].some(([color,count])=>capacity.get(color)!==count))return null;
 const seen=new Set();
 function search(game){
  const result=outcome(game);
  if(result==="won")return [];
  if(result==="lost"||budget--<=0)return null;
  // Queues are immutable suffixes after settling. Yard order and bay loads define the remaining moves.
  const signature=[game.nextGate,...game.queues.map(queue=>queue.length),
   ...game.buses.map(bus=>bus.state==="bay"?`${bus.bay}:${bus.loaded}`:bus.state)].join(",");
  if(seen.has(signature))return null;
  seen.add(signature);
  const heads=game.queues.map(queue=>queue[0]?.color);
  const moves=game.buses.filter(bus=>bus.state==="yard"&&clear(game,bus));
  moves.sort((a,b)=>Number(heads.includes(b.color))-Number(heads.includes(a.color)));
  for(const move of moves){
   const next={...game,buses:game.buses.map(bus=>({...bus})),queues:game.queues.map(queue=>queue.slice())};
   const bus=next.buses.find(bus=>bus.id===move.id);
   if(stage(next,bus)!=="move")continue;
   exitYard(bus);park(bus);
   for(let boarded;(boarded=boardNext(next));)if(seat(boarded.bus))depart(next,boarded.bus);
   const solution=search(next);
   if(solution)return [move.id,...solution];
  }
  return null;
 }
 return search(create(level));
}
const validate=level=>solve(level)!==null;
function generate(rawLevel){
 const level=Math.max(1,Math.min(999,Math.floor(Number(rawLevel)||1)));
 let fallback;
 for(let attempt=0;attempt<12;attempt++){
  const candidate=layout(level,attempt);
  const solution=solve(candidate);
  if(solution){
   candidate.solution=solution;
   if(!fallback||candidate.buses.length>fallback.buses.length)fallback=candidate;
   if(candidate.buses.length>=Math.min(32,9+level*3))return candidate;
  }
 }
 if(fallback)return fallback;
 throw Error("No validated Transit puzzle for level "+level);
}
const api={colors,directions,cells,clear,create,stage,exitYard,park,boardNext,seat,depart,outcome,generate,solve,validate};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchTransitPuzzle=api;
})(typeof globalThis==="undefined"?this:globalThis);
