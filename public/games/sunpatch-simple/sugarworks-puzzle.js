/* Deterministic Sugarworks sand puzzle. Visual effects never mutate production. */
(function(root){
"use strict";
const W=18,H=12,COLORS=[
 ["rose","#e7417d"],["orange","#ef801c"],["yellow","#f5cc33"],["green","#6b972d"],["cyan","#2ca4a9"],["blue","#2b69c0"],["purple","#7343ac"],["cream","#eedab2"],["charcoal","#352d3b"],["pink","#ea8aa3"],["sky-blue","#85bfe1"]
];
const MAPS={
 bluebird:"773aaaaaaaa55aa433,373727aaaa5555aaa3,737337aaa555a18aaa,aa7733aa555711aa77,37777a55555511aa37,77727a555551117a38,7777a555581117aa78,7733a559111777a777,77aa58777777aa7177,33a55a33a8a8887777,3a55a73a7888834333,7a5a73888aaa333737",
 butterfly:"88885aa33334999943,588988aa33aa999954,a8899815aaaa589885,a58911115aa819898a,7a89111188811118a4,348811111811119833,33a881211811118873,33889122812118a799,379989118211189909,990998985111989009,991099434888889999,399993334438339999",
 "crescent-moon":"888666872278666668,689668227566668666,668882226666577866,668872276666689666,966622276668665669,996822226669566699,966622227666665996,996992222756569666,666999222222766699,699999972218666999,999999969699966999,966669996999999969",
 "fruit-bowl":"177777223277779711,777777331277666997,723337312119666667,723333111119666666,733322221116666668,233222211116666668,331122111000668611,778111110000868877,777777799999a77777,7787aa777a77a87877,117788778877887777,999888787788771221",
 hibiscus:"8aaa7990944aaa4338,34aa999909799a3333,333700000009903333,333399000011109333,33390000001100084a,339900000110009433,a89900001100009333,390000000000000133,310909000000000933,339909000900000933,333333000000819333,733333300009333332",
 "koi-pond":"844444474444337999,444771111744479199,444711177744a99119,441117788444339999,471184744444433333,477784444444423334,441844447111433334,447444447911174447,344777448711119447,399847744477111178,891944444478877484,389833334444888443",
 "lavender-cottage":"3333333335555aaa58,8333334a555aaaaaaa,4844332aaaaaaaaaaa,877a77aa791197744a,88aaaaa77791117333,77a434977779999933,833333717717777788,813333717727377711,977722272222332133,996999999699679996,666669966996996996,866699669966966968",
 sunflowers:"55a5555a272734a333,aa7aaa422222223337,aaaaa722111122234a,aa4333221111122355,a33332221181122333,aa7333221111121333,a22222221111122333,221111222222213333,221111212222123345,221111233333333333,221112333333333333,312221333333333333"
};
const ART=["butterfly","hibiscus","fruit-bowl","koi-pond","crescent-moon","bluebird","sunflowers","lavender-cottage"];
const cache=new Map(),states=new WeakMap(),BELT=5,BINS=3;
function neighbors(i){const x=i%W,y=Math.floor(i/W);return [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1].filter(n=>n>=0);}
function exposed(plan,removed,group){return !removed.has(group.id)&&group.cells.some(i=>i>=W*(H-1)||removed.has(plan.cellGroup[i+W]));}
function plan(art){
 if(!Object.hasOwn(MAPS,art))throw Error("Unknown sand artwork");
 if(cache.has(art))return cache.get(art);
 const cells=[...MAPS[art].replaceAll(",","")].map(c=>parseInt(c,16)),cellGroup=Array(W*H).fill(-1),groups=[];
 for(let i=0;i<cells.length;i++){
  if(cellGroup[i]>=0)continue;
  const group={id:groups.length,color:cells[i],cells:[i]};groups.push(group);cellGroup[i]=group.id;
  for(let j=0;j<group.cells.length;j++)for(const k of neighbors(group.cells[j]))if(cellGroup[k]<0&&cells[k]===group.color){cellGroup[k]=group.id;group.cells.push(k);}
 }
 const p={art,cells,groups,cellGroup,solution:[],targets:[]},removed=new Set();
 while(removed.size<groups.length){
  const available=groups.filter(g=>exposed(p,removed,g));
  const last=p.targets.at(-1),g=available.sort((a,b)=>Number(b.color===last?.color)-Number(a.color===last?.color)||b.cells.length-a.cells.length||a.id-b.id)[0];
  if(!g)throw Error("Unsolvable sand artwork");
  removed.add(g.id);p.solution.push(g.id);
  if(last&&last.color===g.color)last.amount+=g.cells.length;else p.targets.push({color:g.color,amount:g.cells.length});
 }
 cache.set(art,p);return p;
}
function blank(p){return {removed:new Set(),bins:p.targets.slice(0,BINS).map(t=>({...t,filled:0})),next:BINS,belt:[],completed:0};}
function flush(p,s){
 let changed=true;
 while(changed){
  changed=false;
  for(let i=0;i<s.belt.length;i++){
   const load=s.belt[i],bin=s.bins.find(b=>b.color===load.color);
   if(!bin)continue;
   const n=Math.min(load.amount,bin.amount-bin.filled);load.amount-=n;bin.filled+=n;changed=true;
   if(!load.amount){s.belt.splice(i,1);i--;}
   if(bin.filled===bin.amount){
    s.completed++;const index=s.bins.indexOf(bin);
    if(s.next<p.targets.length)s.bins[index]={...p.targets[s.next++],filled:0};else s.bins.splice(index,1);
   }
  }
 }
}
function apply(p,s,id){
 const g=p.groups[id];if(!g||!exposed(p,s.removed,g))return null;
 const next={removed:new Set(s.removed),bins:s.bins.map(b=>({...b})),next:s.next,belt:s.belt.map(b=>({...b})),completed:s.completed};
 next.removed.add(id);next.belt.push({color:g.color,amount:g.cells.length});flush(p,next);
 return next.belt.length<=BELT?next:null;
}
function state(run){
 const key=run.art+":"+run.moves.join(",");const prior=states.get(run);if(prior?.key===key)return prior.value;
 const p=plan(run.art);let s=blank(p);
 for(const id of run.moves){const next=apply(p,s,id);if(!next)return null;s=next;}
 const available=p.groups.filter(g=>exposed(p,s.removed,g)).map(g=>g.id),legal=available.filter(id=>apply(p,s,id));
 const value={...s,available,legal,won:s.removed.size===p.groups.length&&s.belt.length===0,cleared:[...s.removed].reduce((sum,id)=>sum+p.groups[id].cells.length,0),total:W*H};states.set(run,{key,value});return value;
}
function normalize(raw){
 if(!raw||!Object.hasOwn(MAPS,raw.art)||!Array.isArray(raw.moves)||raw.moves.length>W*H||raw.moves.some(id=>!Number.isInteger(id)||id<0))return null;
 const run={art:raw.art,moves:raw.moves.slice(),retries:Number.isSafeInteger(raw.retries)?Math.max(0,Math.min(9999,raw.retries)):0};
 return state(run)?run:null;
}
function move(run,id){
 const s=state(run);if(!s||s.won||!s.legal.includes(id))return false;
 run.moves.push(id);return true;
}
function undo(run){if(!run.moves.length||state(run)?.won)return false;run.moves.pop();run.retries++;return true;}
function restart(run){if(state(run)?.won)return false;run.moves=[];run.retries++;return true;}
const api={W,H,COLORS,ART,BELT,BINS,plan,state,normalize,move,undo,restart};
if(typeof module==="object"&&module.exports)module.exports=api;root.SunpatchSugarworksPuzzle=api;
})(typeof window!=="undefined"?window:globalThis);
