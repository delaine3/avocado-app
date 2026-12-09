/* Persistent sliding merge table. Ingredient costs are paid at launch; only successful merges produce stock. */
(function(root){
"use strict";
const FAMILIES={
 turkishDelight:{name:"Turkish delight",value:65,inputs:{sugar:2},color:"#c32d62",stages:["Rose cube","Pair","Pistachio stack","Assortment","Gift tin"]},
 whiteChocolate:{name:"White chocolate",value:95,inputs:{cacao:1,sugar:1,milk:1},color:"#f8da83",stages:["Drop","Square","Bar","Stack","Gift box"]},
 caramel:{name:"Caramel",value:55,inputs:{sugar:1,butter:1},color:"#e7942e",stages:["Drop","Chew","Salted caramel","Stack","Caramel jar"]},
 strawberryJam:{name:"Strawberry jam",value:60,inputs:{strawberry:1,sugar:1},color:"#df354c",stages:["Berry","Preserve bowl","Jar","Ribbon jar","Basket"]},
 blueberryJam:{name:"Blueberry jam",value:75,inputs:{blueberry:1,sugar:1},color:"#783db2",stages:["Berry","Preserve bowl","Jar","Ribbon jar","Basket"]},
 marshmallow:{name:"Marshmallows",value:48,inputs:{sugar:1,eggs:1},color:"#f5b8d3",stages:["Fluffy cube","Pair","Twist","Stack","Gift bag"]},
 fruitGummies:{name:"Fruit gummies",value:65,inputs:{kiwi:1,sugar:1},color:"#91c83c",stages:["Jelly drop","Fruit pair","Gummy bear","Assortment","Candy jar"]},
 truffles:{name:"Chocolate truffles",value:115,inputs:{chocolate:1,cream:1},color:"#875036",stages:["Cocoa truffle","Drizzled truffle","Decorated truffle","Truffle trio","Gift box"]}
};
const IDS=Object.keys(FAMILIES),COLLECTIONS=[
 {name:"Sweet counter",ids:["turkishDelight","whiteChocolate","caramel","marshmallow"]},
 {name:"Orchard & truffles",ids:["strawberryJam","blueberryJam","fruitGummies","truffles"]}
];
const W=420,H=510,MAX=48,RADII=[13,19,25,32,40],LAUNCH=H-24,clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),valid=(x,a,b,d)=>Number.isFinite(x)?clamp(x,a,b):d;
const blank=()=>({pieces:[],next:0,goals:{},earned:0,shots:0,serial:1});
const initial=()=>({selected:0,boards:COLLECTIONS.map(blank)});
function normalize(raw){
 const state=initial();
 state.selected=Number.isInteger(raw?.selected)?clamp(raw.selected,0,COLLECTIONS.length-1):0;
 for(const [i,board] of state.boards.entries()){
  const saved=raw?.boards?.[i],ids=COLLECTIONS[i].ids;
  board.next=Number.isInteger(saved?.next)?clamp(saved.next,0,ids.length-1):0;
  board.shots=Math.floor(valid(saved?.shots,0,1e9,0));
  board.earned=Math.floor(valid(saved?.earned,0,1e9,0));
  for(const id of ids)board.goals[id]=Math.floor(valid(saved?.goals?.[id],0,1e9,0));
  for(const p of Array.isArray(saved?.pieces)?saved.pieces.slice(0,MAX):[]){
   if(!ids.includes(p?.family)||!Number.isInteger(p.level)||p.level<0||p.level>=RADII.length)continue;
   const r=RADII[p.level];
   board.pieces.push({id:board.serial++,family:p.family,level:p.level,x:valid(p.x,r,W-r,W/2),y:valid(p.y,r,H-r,H/2),vx:valid(p.vx,-900,900,0),vy:valid(p.vy,-900,900,0)});
  }
 }
 return state;
}
function create(rules){
 const prod=rules.production;
 const state=farm=>farm.confectionery??=(initial());
 const board=farm=>state(farm).boards[state(farm).selected];
 const family=farm=>COLLECTIONS[state(farm).selected].ids[board(farm).next];
 function sources(farm,id){
  return ["pantry","reserve","logistics-warehouse","market"].filter(from=>prod.stock(farm,from));
 }
 function stock(farm,id,from){
  const raw=prod.stock(farm,from)?.[id]||0;
  // Do not take units already promised to retail or accepted commercial customers.
  if(from==="market")return Math.min(raw,prod.sum(prod.availableMarket(farm,id)),Math.max(0,raw-(root.SunpatchMarket?.demand(farm).find(row=>row.crop===id)?.requested||0)));
  if(from==="reserve"){
   const order=farm.production.commercial?.order;
   return Math.max(0,raw-(order?.accepted?order.items?.[id]||0:0));
  }
  return raw;
 }
 function available(farm,id){return sources(farm,id).reduce((n,from)=>n+stock(farm,id,from),0);}
 function missing(farm,id){return Object.entries(FAMILIES[id].inputs).flatMap(([key,n])=>available(farm,key)>=n?[]:[{id:key,need:n,have:available(farm,key)}]);}
 function ready(farm,id){
  if(!farm.bakery?.factories.chocolateFactory?.tier)return "Build Confectionery Works first.";
  if(farm.business.suspended.chocolateFactory||rules.operations.condition(farm,"chocolateFactory").broken)return "Confectionery equipment needs attention.";
  const shortage=missing(farm,id);
  return shortage.length?"Need "+shortage.map(x=>(x.need-x.have)+" "+(prod.product(x.id)?.name||x.id)).join(" · "):"";
 }
 function choose(farm,index){
  if(!Number.isInteger(index)||!COLLECTIONS[index])return false;
  state(farm).selected=index;return true;
 }
 function advanceNext(farm){
  const b=board(farm),ids=COLLECTIONS[state(farm).selected].ids;
  // Cycle predictably through available families; if only one has ingredients, use it.
  for(let i=1;i<=ids.length;i++){const n=(b.next+i)%ids.length;if(!ready(farm,ids[n])){b.next=n;return;}}
  b.next=(b.next+1)%ids.length;
 }
 function selectNext(farm,id){const n=COLLECTIONS[state(farm).selected].ids.indexOf(id);if(n<0)return false;board(farm).next=n;return true;}
 function launch(farm,aimX,aimY,startX=aimX){
  const b=board(farm),id=family(farm),error=ready(farm,id);
  if(error)return {ok:false,message:error};
  if(b.pieces.length>=MAX)return {ok:false,message:"Table is full. Merge or pack away a piece first."};
  const x=clamp(startX,RADII[0],W-RADII[0]),y=LAUNCH;
  if(b.pieces.some(p=>Math.hypot(p.x-x,p.y-y)<RADII[p.level]+RADII[0]+2))return {ok:false,message:"Move the launch point to an open spot."};
  for(const [key,n] of Object.entries(FAMILIES[id].inputs)){
   let left=n;
   for(const from of sources(farm,key)){
    const count=Math.min(left,stock(farm,key,from));if(!count)continue;
    const source=prod.stock(farm,from);prod.take(farm,from,key,count);source[key]-=count;if(!source[key])delete source[key];left-=count;
    if(!left)break;
   }
  }
  const dx=clamp(aimX,0,W)-x,dy=Math.min(-70,aimY-y),len=Math.hypot(dx,dy);
  b.pieces.push({id:b.serial++,family:id,level:0,x,y,vx:dx/len*720,vy:dy/len*720});
  b.shots++;advanceNext(farm);return {ok:true};
 }
 function receive(farm,id){
  const room=prod.outputRooms(farm,id,"pantry",true);
  if(room.storage+room.market<1)return false;
  return prod.distribute(farm,id,1,n=>({standard:n}),"pantry","split").count===1;
 }
 function reward(farm,b,id){
  b.earned++;b.goals[id]=(b.goals[id]||0)+1;
  // Every fifth unit completes a repeatable, small order bonus; inventory stays with the farm.
  const bonus=b.goals[id]%5===0?Math.round(FAMILIES[id].value*.8):0;
  if(bonus)rules.recordCoins(farm,bonus,"revenue",{category:"otherRevenue",label:"Confectionery order bonus · "+FAMILIES[id].name,product:id});
  return bonus;
 }
 function step(farm,seconds){
  const b=board(farm),events=[];
  const dt=Math.min(.035,Math.max(0,seconds)),pieces=b.pieces;
  if(!dt)return events;
  for(const p of pieces){
   const r=RADII[p.level],drag=Math.exp(-2.5*dt);
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=drag;p.vy*=drag;
   if(p.x<r||p.x>W-r){p.x=clamp(p.x,r,W-r);p.vx*=-.46;}
   if(p.y<r||p.y>H-r){p.y=clamp(p.y,r,H-r);p.vy*=-.46;}
   if(Math.abs(p.vx)<2)p.vx=0;if(Math.abs(p.vy)<2)p.vy=0;
  }
  outer:for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++){
   const a=pieces[i],c=pieces[j],r=RADII[a.level],s=RADII[c.level];
   let dx=c.x-a.x,dy=c.y-a.y,dist=Math.hypot(dx,dy);
   if(dist>=r+s)continue;
   if(a.family===c.family&&a.level===c.level&&receive(farm,a.family)){
    const x=(a.x+c.x)/2,y=(a.y+c.y)/2,bonus=reward(farm,b,a.family);
    pieces.splice(j,1);pieces.splice(i,1);
    if(a.level<RADII.length-1){
     const level=a.level+1,n=RADII[level];
     pieces.push({id:b.serial++,family:a.family,level,x:clamp(x,n,W-n),y:clamp(y,n,H-n),vx:(a.vx+c.vx)*.25,vy:(a.vy+c.vy)*.25});
    }
    events.push({family:a.family,x,y,level:a.level+1,bonus});
    break outer; // next fixed step can trigger the next chain reaction.
   }
   if(dist<.001){dx=1;dy=0;dist=1;}
   const nx=dx/dist,ny=dy/dist,overlap=(r+s-dist)/2+.01;
   a.x=clamp(a.x-nx*overlap,r,W-r);a.y=clamp(a.y-ny*overlap,r,H-r);
   c.x=clamp(c.x+nx*overlap,s,W-s);c.y=clamp(c.y+ny*overlap,s,H-s);
   const relative=(c.vx-a.vx)*nx+(c.vy-a.vy)*ny;
   if(relative<0){const impulse=-relative*.78;a.vx-=impulse*nx;a.vy-=impulse*ny;c.vx+=impulse*nx;c.vy+=impulse*ny;}
  }
  return events;
 }
 function pack(farm,id){
  const b=board(farm),i=b.pieces.findIndex(p=>p.id===id);
  if(i<0)return false;
  // Merges already credited their goods. Packing clears space without producing extra units.
  b.pieces.splice(i,1);return true;
 }
 return {state,board,family,available,missing,ready,choose,selectNext,launch,step,pack};
}
const api={FAMILIES,IDS,COLLECTIONS,W,H,LAUNCH,RADII,initial,normalize,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchConfectionery=api;
})(typeof window==="undefined"?globalThis:window);
