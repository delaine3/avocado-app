/* Persistent sliding merge table. Prepared pieces are prepaid; successful merges produce stock. */
(function(root){
"use strict";
// Keep incomplete artwork out of production, unlocks and retail until Sheet B is installed.
// Append this board after Candy Boutique so that existing board indices never move.
const atelierReady=false;
const atelier={
 chocolateAtelier:{name:"Chocolate indulgence",value:125,inputs:{chocolate:1,cream:1},color:"#84412d",
  stages:["Chocolate fudge","Hazelnut praline","Raspberry chocolate truffle","Rocky road","Luxury chocolate bonbon collection"]},
 ivoryAtelier:{name:"White chocolate creations",value:110,inputs:{cacao:1,sugar:1,milk:1},color:"#ffe09e",
  stages:["White chocolate buttons","Strawberry pistachio chocolate bark","Cookies and cream chocolate bar","White chocolate strawberries","White chocolate seashell collection"],
  chilled:3,extras:{1:{strawberry:1},3:{strawberry:1}}},
 caramelAtelier:{name:"Caramel creations",extras:{1:{chocolate:1},3:{corn:1}},value:85,inputs:{butter:1,sugar:2},color:"#df8330",
  stages:["Butter caramel chew","Chocolate caramel fingers","Salted caramel fudge","Caramel popcorn","Caramel pecan gift box"]}
};
const FAMILIES={
 turkishDelight:{name:"Turkish delight",value:65,inputs:{sugar:2},color:"#c32d62",stages:["Rose delight", "Powdered rose delight", "Pistachio delight stack", "Turkish delight assortment", "Turkish delight gift tin"]},
 whiteChocolate:{name:"White chocolate",value:95,inputs:{cacao:1,sugar:1,milk:1},color:"#f8da83",stages:["White chocolate drop", "White chocolate square", "White chocolate bar", "Decorated white chocolate bar", "White chocolate gift box"]},
 caramel:{name:"Caramel",value:55,inputs:{sugar:1,butter:1},color:"#e7942e",stages:["Caramel drop", "Wrapped caramel chew", "Salted caramel pair", "Rustic caramel assortment", "Caramel gift box"]},
 strawberryJam:{starter:"strawberry",name:"Strawberry jam",value:60,inputs:{strawberry:1,sugar:1},color:"#df354c",stages:["Strawberry", "Strawberry preserve bowl", "Strawberry jam", "Farmhouse strawberry jam", "Strawberry jam gift basket"]},
 blueberryJam:{starter:"blueberry",name:"Blueberry jam",value:75,inputs:{blueberry:1,sugar:1},color:"#783db2",stages:["Blueberry", "Blueberry preserve bowl", "Blueberry jam", "Farmhouse blueberry jam", "Blueberry jam gift basket"]},
 marshmallow:{name:"Marshmallows",value:48,inputs:{sugar:1,eggs:1},color:"#f5b8d3",stages:["Mini marshmallow", "Fluffy marshmallow cube", "Marshmallow twist", "Marshmallow skewer", "Marshmallow gift bag"]},
 fruitGummies:{name:"Fruit gummies",value:65,inputs:{kiwi:1,sugar:1},color:"#91c83c",stages:["Jelly drop", "Gummy bear", "Fruit gummies", "Rainbow gummy bowl", "Gummy jar"]},
 truffles:{name:"Chocolate truffles",value:115,inputs:{chocolate:1,cream:1},color:"#875036",stages:["Plain chocolate truffle", "Cocoa-dusted truffle", "Decorated chocolate truffle", "Truffle assortment", "Chocolate truffle gift box"]},
 orangeSweets:{crop:"orange",name:"Orange confections",value:80,inputs:{orange:1,sugar:1},color:"#f59e0b",stages:["Orange slice","Candied orange peel","Orange marmalade jar","Chocolate-dipped orange","Citrus gift box"],slugs:["orange-slice", "candied-peel", "marmalade-jar", "chocolate-orange", "citrus-gift-box"]},
 appleSweets:{crop:"apple",name:"Apple confections",value:85,inputs:{apple:1,sugar:1,butter:1},color:"#dc2626",stages:["Apple slice","Apple butter jar","Caramel apple","Toffee apple cluster","Orchard candy box"],slugs:["apple-slice", "apple-butter-jar", "caramel-apple", "toffee-cluster", "orchard-candy-box"]},
 cherrySweets:{crop:"cherry",name:"Cherry confections",value:110,inputs:{cherry:1,chocolate:1},color:"#991b1b",stages:["Fresh cherry","Cherry hard candy","Cherry cordial","Chocolate-covered cherries","Cherry truffle box"],slugs:["fresh-cherry", "cherry-drop", "cherry-cordial", "chocolate-cherries", "cherry-truffle-box"]},
 grapeSweets:{crop:"grape",name:"Grape confections",value:75,inputs:{grape:1,sugar:1},color:"#7e22ce",stages:["Grape bunch","Grape chew candy","Grape jelly square","Sugared grape jellies","Vineyard candy jar"],slugs:["grape-bunch", "grape-chew", "grape-jelly-square", "sugared-jellies", "vineyard-jar"]},
 peachSweets:{crop:"peach",name:"Peach confections",value:90,inputs:{peach:1,sugar:1},color:"#fb923c",stages:["Peach slice","Peach ring","Peach fruit leather roll","Peach nougat","Peach sweet basket"],slugs:["peach-slice", "peach-ring", "fruit-leather-roll", "peach-nougat", "peach-basket"]},
 marshmallowBoutique:{name:"Marshmallow creations",extras:{3:{chocolate:1}},value:76,inputs:{strawberry:1,sugar:1,eggs:1},color:"#fa86b0",
  stages:["Strawberry swirl marshmallow","Marshmallow cereal treat","Rainbow marshmallow twist","Chocolate s'more","Marshmallow sundae cone"]},
 sultanBoutique:{name:"Sultan's sweets",value:80,inputs:{sugar:2},color:"#b881df",
  stages:["Rose petal delight","Lavender vanilla delight","Pistachio delight","Rose and lemon delight hearts","Grand Turkish delight collection"]},
 appleBoutique:{name:"Apple candy workshop",starter:"apple",value:90,inputs:{apple:1,sugar:1,butter:1},color:"#b12439",
  stages:["Fresh apple","Green apple hard candy","Smooth caramel apple","Apple sugar lollipop","Apple candy cottage"]},
 ...(atelierReady?atelier:{})
};
const IDS=Object.keys(FAMILIES),COLLECTIONS=[
 {name:"Sweet counter",ids:["turkishDelight","whiteChocolate","caramel","marshmallow"]},
 {name:"Orchard & truffles",ids:["strawberryJam","blueberryJam","fruitGummies","truffles"]},
 {name:"Orchard tasting",ids:["orangeSweets","appleSweets","cherrySweets","grapeSweets","peachSweets"]},
 {name:"Candy Boutique",ids:["marshmallowBoutique","sultanBoutique","appleBoutique"]},
 ...(atelierReady?[{name:"Chocolate Atelier",ids:Object.keys(atelier)}]:[])
];
const UNLOCK_ORDER=COLLECTIONS.flatMap(c=>c.ids),UNLOCK_MERGES=5;
const W=420,H=510,MAX=48,RADII=[19,26,34,44,56],LAUNCH=H-27,BATCH_SIZE=8;
const SPEED=920,DRAG=1.5,REBOUND=.73,STEP=1/120,ORDER_COUNT=5,ORDER_STAGE=3;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),valid=(x,a,b,d)=>Number.isFinite(x)?clamp(x,a,b):d;
const blank=()=>({pieces:[],next:0,goals:{},orders:{},prepared:{},earned:0,shots:0,serial:1});
const initial=()=>({layout:2,progression:1,unlockedCount:1,selected:0,boards:COLLECTIONS.map(blank)});
// Board levels are zero-based. Keep the old stock key for the exact icon
// shown in legacy inventories, so lots, orders and employee skills stay linked.
const PRODUCTS={},retiredStarters={};
for(const [family,spec] of Object.entries(FAMILIES)){
 if(spec.crop)retiredStarters[family+"_"+spec.slugs[0]]=family;
 spec.products=[];
 spec.sequence=spec.stages.map((name,level)=>{
  if(level===0&&(spec.crop||spec.starter))return spec.crop||spec.starter;
  const slug=spec.slugs?.[level]||"stage"+level;
  const id=level===2?family:family+"_"+slug;
  // Keep existing orchard prices and stock keys. Other lines have a modest
  // premium for the last two tiers, including the terminal payout.
  const value=spec.value+(spec.crop?10*(level-2):[-15,-8,0,12,28][level]);
  const inputs={...spec.inputs,...spec.extras?.[level]};
  PRODUCTS[id]={family,level,name,inputs,value,chilled:level===spec.chilled};
  if(spec.crop)PRODUCTS[id].file="sprites/"+family+"/stage-0"+(level+1)+"-"+slug+".png";
  spec.products.push(id);
  return id;
 });
}
const PRODUCT_IDS=Object.keys(PRODUCTS);
function productAt(family,level){
 const sequence=FAMILIES[family].sequence;
 return sequence[Math.min(level,sequence.length-1)];
}
function unlocked(farm,id){
 const index=UNLOCK_ORDER.indexOf(PRODUCTS[id]?.family);
 return id==="chocolate"||index>=0&&index<(farm.confectionery?.unlockedCount||1);
}
function shotVector(aimX,aimY,startX){
 const x=clamp(startX,RADII[0],W-RADII[0]);
 const dx=clamp(aimX,0,W)-x,dy=Math.min(-38,aimY-LAUNCH),len=Math.hypot(dx,dy);
 return {x,y:LAUNCH,vx:dx/len*SPEED,vy:dy/len*SPEED};
}
function keepOnTable(p){
 const radius=RADII[p.level];
 p.x=clamp(p.x,radius,W-radius);p.y=clamp(p.y,radius,H-radius);
}
function slide(p,r,dt,drag){
 p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=drag;p.vy*=drag;
 if((p.x<r&&p.vx<0)||(p.x>W-r&&p.vx>0))p.vx*=-REBOUND;
 if((p.y<r&&p.vy<0)||(p.y>H-r&&p.vy>0))p.vy*=-REBOUND;
 p.x=clamp(p.x,r,W-r);p.y=clamp(p.y,r,H-r);
 if(Math.hypot(p.vx,p.vy)<9)p.vx=p.vy=0;
}
function contact(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy);
 const overlap=RADII[a.level]+RADII[b.level]-distance;
 return overlap>0?{nx:distance?dx/distance:1,ny:distance?dy/distance:0,overlap}:null;
}
function separate(a,b,{nx,ny,overlap}){
 const am=RADII[a.level]**2,bm=RADII[b.level]**2,share=bm/(am+bm),distance=overlap+.03;
 a.x-=nx*distance*share;a.y-=ny*distance*share;
 b.x+=nx*distance*(1-share);b.y+=ny*distance*(1-share);
 keepOnTable(a);keepOnTable(b);
 return share;
}
function order(board,id){
 const entry=board.orders[id];
 const count=entry?.count??(board.goals[id]||0)%ORDER_COUNT;
 const reward=Math.round(FAMILIES[id].value*2.1);
 return {count,best:entry?.best||0,completed:entry?.completed||0,target:ORDER_COUNT,stage:ORDER_STAGE,reward};
}
function normalize(raw){
 const state=initial();

 state.selected=Number.isInteger(raw?.selected)?clamp(raw.selected,0,COLLECTIONS.length-1):0;
 for(const [i,board] of state.boards.entries()){
  const saved=raw?.boards?.[i],ids=COLLECTIONS[i].ids;
  board.next=Number.isInteger(saved?.next)?clamp(saved.next,0,ids.length-1):0;
  board.shots=Math.floor(valid(saved?.shots,0,1e9,0));
  board.earned=Math.floor(valid(saved?.earned,0,1e9,0));
  for(const id of ids){
   const goal=Math.floor(valid(saved?.goals?.[id],0,1e9,0));
   if(goal)board.goals[id]=goal;
   if(saved?.prepared?.[id])board.prepared[id]=Math.floor(valid(saved.prepared[id],0,BATCH_SIZE,0));
   const job=saved?.orders?.[id];
   if(job)board.orders[id]={
    count:Math.floor(valid(job.count,0,ORDER_COUNT,0)),best:Math.floor(valid(job.best,0,RADII.length,0)),
    completed:Math.floor(valid(job.completed,0,1e9,0)),
    crafted:Math.floor(valid(job.crafted,0,ORDER_COUNT,0)),craftedBest:Math.floor(valid(job.craftedBest,0,RADII.length,0))
   };
  }
  for(const p of Array.isArray(saved?.pieces)?saved.pieces.slice(0,MAX):[]){
   if(!ids.includes(p?.family)||!Number.isInteger(p.level)||p.level<0||p.level>=RADII.length)continue;
   const r=RADII[p.level];
   board.pieces.push({id:board.serial++,family:p.family,level:p.level,...(p.handcrafted===true&&{handcrafted:true}),x:valid(p.x,r,W-r,W/2),y:valid(p.y,r,H-r,H/2),vx:valid(p.vx,-SPEED,SPEED,0),vy:valid(p.vy,-SPEED,SPEED,0)});
  }
  // Older saves used smaller sprites. Separate overlapping pieces without scoring.
  for(let pass=0;raw?.layout!==2&&pass<32;pass++){
   let adjusted=false;
   for(const [index,a] of board.pieces.entries())for(let j=index+1;j<board.pieces.length;j++){
    const b=board.pieces[j],hit=contact(a,b);
    if(hit){separate(a,b,hit);adjusted=true;}
   }
   if(!adjusted)break;
  }
 }
 // Legacy saves retain every family with paid pieces or earned progress, and its predecessors.
 let count=raw?.progression===1?Math.floor(valid(raw.unlockedCount,1,UNLOCK_ORDER.length,1)):1;
 for(const [i,id] of UNLOCK_ORDER.entries()){
  const b=state.boards[COLLECTIONS.findIndex(c=>c.ids.includes(id))];
  if(b.prepared[id]||b.goals[id]||b.orders[id]?.count||b.orders[id]?.completed||b.pieces.some(p=>p.family===id))count=Math.max(count,i+1);
 }
 while(count<UNLOCK_ORDER.length){
  const id=UNLOCK_ORDER[count-1],b=state.boards[COLLECTIONS.findIndex(c=>c.ids.includes(id))];
  if((b.goals[id]||0)<UNLOCK_MERGES)break;count++;
 }
 state.unlockedCount=count;
 if(!COLLECTIONS[state.selected].ids.some(id=>UNLOCK_ORDER.indexOf(id)<count))state.selected=0;
 for(const [i,b] of state.boards.entries())if(UNLOCK_ORDER.indexOf(COLLECTIONS[i].ids[b.next])>=count)b.next=0;
 return state;
}
function create(rules){
 const prod=rules.production;
 const state=farm=>farm.confectionery??=(initial());
 const board=farm=>state(farm).boards[state(farm).selected];
 const family=farm=>COLLECTIONS[state(farm).selected].ids[board(farm).next];
 function progression(farm){const s=state(farm),count=s.unlockedCount||1,id=UNLOCK_ORDER[count-1],b=s.boards[COLLECTIONS.findIndex(c=>c.ids.includes(id))];return {count,total:UNLOCK_ORDER.length,current:id,next:UNLOCK_ORDER[count]||null,merges:Math.min(UNLOCK_MERGES,b.goals[id]||0),target:UNLOCK_MERGES};}
 const sources=["pantry","reserve","logistics-warehouse","market"];
 function ingredientLots(farm,id){
  const contract=farm.production.commercial?.order;
  const accepted=contract?.accepted&&contract.due>rules.dayNumber(farm.dayClock);
  const minimum=accepted?(contract.grades?.[id]||contract.grade):"standard";
  const market=prod.availableMarket(farm,id);
  const retail=(farm.market?.orders||[]).reduce((sum,entry)=>
   sum+(entry.dueAt>farm.market.clock?entry.items[id]||0:0),0);
  let owed=accepted?Math.max(0,(contract.items[id]||0)-prod.sum(prod.allocate(prod.grades(farm,"market",id),Infinity,minimum))):0;
  return sources.map(from=>{
   if(from==="market")return {from,lot:prod.allocate(market,Math.max(0,prod.sum(market)-retail))};
   const lot=prod.grades(farm,from,id);
   for(const [grade,n] of Object.entries(prod.allocate(lot,owed,minimum))){
    lot[grade]-=n;owed-=n;
   }
   return {from,lot};
  });
 }
 function available(farm,id,handmade=false){
  const ordinary=ingredientLots(farm,id).reduce((n,source)=>n+prod.sum(source.lot),0);
  return ordinary+(handmade?sources.reduce((n,from)=>n+rules.artisan.total(farm,from,id),0):0);
 }
 function missing(farm,id,handmade=false){
  return Object.entries(FAMILIES[id].inputs).flatMap(([key,need])=>{const have=available(farm,key,handmade);return have<need?[{id:key,need,have}]:[];});
 }
 function equipmentBlock(farm){
  if(!farm.bakery?.factories.chocolateFactory?.tier)return "Build Confectionery Works first.";
  return farm.business.suspended.chocolateFactory||rules.operations.condition(farm,"chocolateFactory").broken?"Confectionery equipment needs attention.":"";
 }
 const remaining=(farm,id)=>board(farm).prepared[id]||0;
 function batchBlock(farm,id,handmade=false){
  const blocker=equipmentBlock(farm);
  if(blocker)return blocker;
  if(!COLLECTIONS[state(farm).selected].ids.includes(id))return "Choose a recipe on this table.";
  if(!unlocked(farm,id))return "Complete "+UNLOCK_MERGES+" merges of "+FAMILIES[progression(farm).current].name+" to unlock the next recipe.";
  if(remaining(farm,id))return "Play the remaining pieces first.";
  const short=missing(farm,id,handmade);
  return short.length?"Need "+short.map(x=>(x.need-x.have)+" "+(prod.product(x.id)?.name||x.id)).join(" · "):"";
 }
 function prepare(farm,id=family(farm),handmade=false){
  const error=batchBlock(farm,id,handmade);
  if(error)return {ok:false,message:error};
  const plan=[];
  for(const [key,quantity] of Object.entries(FAMILIES[id].inputs)){
   let left=quantity;
   for(const {from,lot} of ingredientLots(farm,key)){
    const take=prod.allocate(lot,left),count=prod.sum(take);
    if(count){plan.push({key,from,take,count});left-=count;}
    if(!left)break;
   }
   if(left&&handmade)for(const from of sources){
    for(const lot of rules.artisan.orderStock(farm,key,left,"standard",from)){
     plan.push({key,from,count:lot.count,protectedCode:lot.code});left-=lot.count;
    }
   }
   if(left)return {ok:false,message:"The stock has changed. Check the ingredient list."};
  }
  for(const {key,from,take,count,protectedCode} of plan){
   if(protectedCode){rules.artisan.take(farm,from,protectedCode,count);continue;}
   const source=prod.stock(farm,from);
   prod.removeGrades(farm,from,key,take);
   source[key]-=count;
   if(!source[key])delete source[key];
  }
  board(farm).prepared[id]=BATCH_SIZE;
  return {ok:true,count:BATCH_SIZE};
 }
 function ready(farm,id){return equipmentBlock(farm)||(!unlocked(farm,id)?"Recipe locked.":remaining(farm,id)?"":"Prepare this recipe to load the launcher.");}
 function choose(farm,index){
  if(!Number.isInteger(index)||!COLLECTIONS[index]||!COLLECTIONS[index].ids.some(id=>unlocked(farm,id)))return false;
  state(farm).selected=index;return true;
 }
 function advanceNext(farm){
  const b=board(farm),ids=COLLECTIONS[state(farm).selected].ids;
  // Cycle predictably through available families; if only one has ingredients, use it.
  for(let i=1;i<=ids.length;i++){const n=(b.next+i)%ids.length;if(!ready(farm,ids[n])){b.next=n;return;}}

 }
 function selectNext(farm,id){const n=COLLECTIONS[state(farm).selected].ids.indexOf(id);if(n<0||!unlocked(farm,id))return false;board(farm).next=n;return true;}
 function launch(farm,aimX,aimY,startX=aimX,autoReload=false){
  const b=board(farm),id=family(farm),reload=autoReload&&!remaining(farm,id);
  const error=reload?batchBlock(farm,id,true):ready(farm,id);
  if(error)return {ok:false,message:error};
  if(![aimX,aimY,startX].every(Number.isFinite))return {ok:false,message:"Choose a point on the table."};
  if(b.pieces.length>=MAX)return {ok:false,message:"Table is full. Merge or pack away a piece first."};
  const shot=shotVector(aimX,aimY,startX);
  if(b.pieces.some(p=>Math.hypot(p.x-shot.x,p.y-shot.y)<RADII[p.level]+RADII[0]+2))return {ok:false,message:"Move the launch point to an open spot."};
  if(reload){
   const batch=prepare(farm,id,Boolean(batchBlock(farm,id)));
   if(!batch.ok)return batch;
  }
  b.pieces.push({id:b.serial++,family:id,level:0,handcrafted:true,...shot});
  if(!--b.prepared[id]){delete b.prepared[id];advanceNext(farm);}
  b.shots++;
  return {ok:true};
 }
 function receive(farm,family,stage,handcrafted){
  const id=productAt(family,stage);
  const room=prod.confectioneryRoom(farm,id,true);
  if(room.storage+room.reserve<1)return false;
  const grade=stage>=ORDER_STAGE?"premium":"standard",route="pantry";
  if(handcrafted){
   const artisan=rules.artisan.finish(farm,"confectionery",id,1,grade,"pantry",{batch:false,route,bonusRoom:room.storage+room.reserve-1});
   return {pantry:artisan.storage,market:0,reserve:artisan.reserve||0,grade:artisan.grade,artisan};
  }
  const deposit=prod.distribute(farm,id,1,n=>({[grade]:n}),"pantry",route);
  return deposit.count===1?{pantry:deposit.storage,market:0,...(deposit.reserve?{reserve:deposit.reserve}:{}),grade}:null;
 }
 function reward(farm,b,id,stage,handcrafted){
  const ticket=order(b,id),best=Math.max(stage,ticket.best),count=Math.min(ticket.target,ticket.count+1);
  b.earned++;b.goals[id]=(b.goals[id]||0)+1;
  const progress=progression(farm);let discovered=null;
  if(id===progress.current&&progress.next&&progress.merges>=UNLOCK_MERGES){state(farm).unlockedCount=progress.count+1;discovered=progress.next;}
  const bonus=count===ticket.target&&best>=ticket.stage?ticket.reward:0;
  const previous=b.orders[id],crafted=Math.min(ticket.target,(previous?.crafted||0)+Number(Boolean(handcrafted)));
  const craftedBest=Math.max(previous?.craftedBest||0,handcrafted?stage:0);
  const mastered=crafted===ticket.target&&craftedBest>=ticket.stage;
  b.orders[id]={count:bonus?0:count,best:bonus?0:best,completed:ticket.completed+Number(Boolean(bonus)),
   crafted:mastered?0:crafted,craftedBest:mastered?0:craftedBest};
  const award=mastered?rules.artisan.complete(farm,"confectionery"):null;
  if(bonus)rules.recordCoins(farm,bonus,"revenue",{category:"otherRevenue",label:"Confectionery tasting order · "+FAMILIES[id].name,product:id});
  return {bonus,award,discovered};
 }
 function step(farm,seconds){
  const b=board(farm),events=[];
  for(let left=Math.min(.05,Math.max(0,seconds));left>0;left-=STEP){
   const dt=Math.min(left,STEP),drag=Math.exp(-DRAG*dt);
   for(const p of b.pieces)slide(p,RADII[p.level],dt,drag);
   // Two passes resolve tight clusters. Fresh larger pieces can cascade on the next pass.
   for(let pass=0;pass<2;pass++){
    const pieces=b.pieces;
    outer:for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++){
     const a=pieces[i],c=pieces[j],hit=contact(a,c);
     if(!hit)continue;
     const stage=a.level+1;
     const handcrafted=a.handcrafted&&c.handcrafted;
     const deposit=a.family===c.family&&a.level===c.level&&receive(farm,a.family,stage,handcrafted);
     if(deposit){
      rules.economy?.produce(farm,"chocolateFactory",(deposit.pantry||0)+(deposit.reserve||0));
      const x=(a.x+c.x)/2,y=(a.y+c.y)/2,tasting=reward(farm,b,a.family,stage,handcrafted);
      if(tasting.award&&deposit.artisan)deposit.artisan.message+=" · "+tasting.award.message;
      pieces.splice(j,1);pieces.splice(i,1);
      if(stage<RADII.length){
       const result={id:b.serial++,family:a.family,level:stage,...(handcrafted&&{handcrafted:true}),x,y,vx:(a.vx+c.vx)*.44,vy:(a.vy+c.vy)*.44};
       keepOnTable(result);pieces.push(result);
      }
      events.push({family:a.family,product:productAt(a.family,stage),x,y,level:stage,bonus:tasting.bonus,discovered:tasting.discovered,deposit});
      break outer;
     }
     const {nx,ny}=hit,relative=(c.vx-a.vx)*nx+(c.vy-a.vy)*ny;
     const share=separate(a,c,hit);
     if(relative<0){
      const impulse=-relative*1.66;
      a.vx-=impulse*share*nx;a.vy-=impulse*share*ny;
      c.vx+=impulse*(1-share)*nx;c.vy+=impulse*(1-share)*ny;
     }
    }
   }
  }
  return events;
 }
 function guide(farm,aimX,aimY,startX){
  const shot=shotVector(aimX,aimY,startX),radius=RADII[0],points=[{x:shot.x,y:shot.y}];
  const pieces=board(farm).pieces;
  let target=null;
  const drag=Math.exp(-DRAG*STEP);
  for(let i=0;i<180&&(shot.vx||shot.vy);i++){
   slide(shot,radius,STEP,drag);
   points.push({x:shot.x,y:shot.y});
   target=pieces.find(p=>Math.hypot(p.x-shot.x,p.y-shot.y)<RADII[p.level]+radius);
   if(target)break;
  }
  return {points,target};
 }
 function pack(farm,id){
  const b=board(farm),i=b.pieces.findIndex(p=>p.id===id);
  if(i<0)return false;
  // Merges already credited their goods. Packing clears space without producing extra units.
  b.pieces.splice(i,1);return true;
 }
 return {state,board,family,progression,unlocked,available,missing,ready,choose,selectNext,launch,step,pack,prepare,batchBlock,remaining,order:(farm,id)=>order(board(farm),id),guide};
}
const api={retiredStarters,PRODUCTS,PRODUCT_IDS,productAt,FAMILIES,IDS,COLLECTIONS,UNLOCK_ORDER,UNLOCK_MERGES,unlocked,W,H,LAUNCH,RADII,BATCH_SIZE,initial,normalize,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchConfectionery=api;
})(typeof window==="undefined"?globalThis:window);
