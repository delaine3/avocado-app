/* Fruit, press batches, and the manual processing puzzle. Inventory lots live in production-core. */
(function(root){
"use strict";
const FRUIT={
 grape:{name:"Grapes",singular:"bunch of grapes",plural:"bunches of grapes",icon:"🍇",seedCost:52,growthMs:23000,unitValue:45,yield:7,regrows:1,unlockAt:220,unlockPrice:42000},
 kiwi:{name:"Kiwi",singular:"kiwi",plural:"kiwis",icon:"🥝",seedCost:60,growthMs:26000,unitValue:53,yield:6,regrows:1,unlockAt:260,unlockPrice:65000},
 peach:{name:"Peaches",singular:"peach",plural:"peaches",icon:"🍑",seedCost:68,growthMs:28000,unitValue:58,yield:7,regrows:1,unlockAt:310,unlockPrice:92000},
 cherry:{name:"Cherries",singular:"basket of cherries",plural:"baskets of cherries",icon:"🍒",seedCost:79,growthMs:30000,unitValue:65,yield:8,regrows:1,unlockAt:380,unlockPrice:125000},
 apple:{name:"Apples",singular:"apple",plural:"apples",icon:"🍎",seedCost:88,growthMs:32000,unitValue:72,yield:8,regrows:1,unlockAt:460,unlockPrice:165000},
 orange:{name:"Oranges",singular:"orange",plural:"oranges",icon:"🍊",seedCost:110,growthMs:35000,unitValue:82,yield:7,regrows:1,unlockAt:560,unlockPrice:220000}
};
const SINGLE=[
 ["carrot","Carrot",22,"#e18339","CR"],["strawberry","Strawberry",35,"#dd5367","ST"],
 ["blueberry","Blueberry",40,"#596cbe","BB"],["pineapple","Pineapple",50,"#e0b440","PN"],
 ["watermelon","Watermelon",72,"#d95a81","WM"],["grape","Grape",76,"#805a9e","GR"],
 ["kiwi","Kiwi",88,"#779c3e","KW"],["peach","Peach",96,"#ed906b","PC"],
 ["cherry","Cherry",108,"#a93661","CH"],["apple","Apple",117,"#a47532","AP"],
 ["orange","Orange",134,"#df8237","OR"]
];
const makeRecipe=(name,unitValue,color,mark,inputs,tier)=>({name,singular:name.toLowerCase()+" bottle",plural:name.toLowerCase()+" bottles",icon:"🧃",unitValue,color,mark,inputs,tier});
const RECIPES=Object.fromEntries(SINGLE.map(([crop,name,value,color,mark])=>[crop+"Juice",makeRecipe(name+" juice",value,color,mark,{[crop]:1},1)]));
Object.assign(RECIPES,{
 berryBlend:makeRecipe("Berry blend",44,"#8d3f7d","BY",{strawberry:1,blueberry:1},3),
 tropicalBlend:makeRecipe("Tropical blend",106,"#ec9a32","TR",{pineapple:1,orange:1},3),
 orchardBlend:makeRecipe("Orchard blend",120,"#cc7a55","OC",{apple:1,peach:1,cherry:1},3),
 greenJuice:makeRecipe("Green juice",116,"#6e9637","GN",{kiwi:1,apple:1},4)
});
const PRODUCTS={...RECIPES,mixedJuice:makeRecipe("Mixed juice",17,"#976d50","MX",{},1)};
const TIERS=[null,
 {name:"Juice Shed",price:85000,input:144,output:96,batch:12,time:20000,loss:.14,lanes:3,volume:3,buffers:2,undo:1},
 {name:"Sunpatch Juicery",price:160000,input:320,output:240,batch:24,time:16600,loss:.11,lanes:4,volume:4,buffers:2,undo:2},
 {name:"Bottling Hall",price:290000,input:640,output:480,batch:42,time:13800,loss:.08,lanes:5,volume:4,buffers:2,undo:2},
 {name:"Cold Press Works",price:500000,input:1200,output:850,batch:60,time:11200,loss:.04,lanes:6,volume:4,buffers:2,undo:3}
];
const CROP_MARKS=Object.fromEntries(SINGLE.map(([crop,, ,color,mark])=>[crop,{color,mark}]));
const OPERATOR="juiceOperator", KEY="bakery:"+OPERATOR;
const ok=(message,extra)=>({ok:true,message,...extra});
const fail=message=>({ok:false,message});
const cleanCount=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max?value:0;
const copy=tanks=>tanks.map(tank=>tank.slice());
const total=items=>Object.values(items).reduce((a,b)=>a+b,0);
const initial=()=>({tier:0,intake:{},finished:{},serial:0,assignment:"carrotJuice",auto:true,source:"intake",destination:"rack",job:null,run:null});
function pourSize(tanks,capacity,from,to){
 if(from===to||!Number.isInteger(from)||!Number.isInteger(to))return 0;
 const source=tanks[from],target=tanks[to],color=source?.at(-1);
 if(color===undefined||!target||target.length===capacity||target.length&&target.at(-1)!==color)return 0;
 let amount=0;
 for(let i=source.length-1;i>=0&&source[i]===color&&amount+target.length<capacity;i--)amount++;
 return amount;
}
function pour(tanks,from,to,amount){tanks[to].push(...tanks[from].splice(-amount));}
function complete(tanks,capacity){return tanks.every(tank=>!tank.length||tank.length===capacity&&tank.every(lot=>lot===tank[0]));}
function useful(tanks,capacity,from,to){
 const amount=pourSize(tanks,capacity,from,to);
 return amount&&!(amount===tanks[from].length&&!tanks[to].length);
}
function board(seed,lanes,capacity,buffers){
 let random=seed>>>0||1;
 const next=()=>{random^=random<<13;random^=random>>>17;random^=random<<5;return random>>>0;};
 let best;
 // Build backwards from full uniform tanks. Keep only moves whose exact forward
 // inverse is a legal maximal pour, so even the last generated board has a solution.
 for(let attempt=0;attempt<10;attempt++){
  const tanks=Array.from({length:lanes+buffers},(_,id)=>id<lanes?Array(capacity).fill(id):[]);
  const path=[],seen=new Set([JSON.stringify(tanks)]);
  for(let step=0;step<lanes*5+capacity;step++){
   const candidates=[];
   for(let from=0;from<tanks.length;from++){
    const source=tanks[from],color=source.at(-1);
    if(color===undefined)continue;
    let length=0;
    while(source[source.length-1-length]===color)length++;
    for(let to=0;to<tanks.length;to++){
     if(from===to)continue;
     const target=tanks[to];
     for(let n=1;n<=Math.min(length,capacity-target.length);n++){
      if(n===length&&n!==source.length)continue;
      if(source.length!==capacity&&target.at(-1)===color)continue;
      const candidate=copy(tanks);
      pour(candidate,from,to,n);
      if(!useful(candidate,capacity,to,from)||pourSize(candidate,capacity,to,from)!==n)continue;
      const key=JSON.stringify(candidate);
      if(!seen.has(key))candidates.push({from,to,n,key,mix:target.length&&target.at(-1)!==color});
     }
    }
   }
   const ordered=candidates.filter(candidate=>candidate.mix);
   const pool=ordered.length&&next()%4!==0?ordered:candidates;
   if(!pool.length)break;
   const move=pool[next()%pool.length];
   pour(tanks,move.from,move.to,move.n);
   seen.add(move.key);path.unshift([move.to,move.from]);
  }
  const mixed=tanks.filter(tank=>new Set(tank).size>1).length;
  if(!best||mixed>best.mixed)best={tanks,path,mixed};
  if(mixed>=lanes-1)break;
 }
 return best;
}
function create(rules){
 const production=rules.production,ops=rules.operations;
 const tier=farm=>TIERS[farm.juicery.tier];
 const float=(n)=>Number.isFinite(n)&&n>=0&&n<=1e12?n:0;
 function plan(farm,id){
  const recipe=RECIPES[id],installed=tier(farm);
  if(!recipe||!installed||recipe.tier>farm.juicery.tier||!Object.keys(recipe.inputs).every(crop=>rules.hasCrop(farm,crop)))return null;
  const parts=total(recipe.inputs),scale=Math.floor(installed.batch/parts);
  const inputs=Object.fromEntries(Object.entries(recipe.inputs).map(([crop,ratio])=>[crop,ratio*scale]));
  const committed=total(inputs),value=Object.entries(inputs).reduce((n,[crop,count])=>n+rules.CROPS[crop].unitValue*count,0);
  return {id,inputs,committed,fee:Math.max(24,Math.round(value*.13)),
   quantity:Math.floor(committed*(1-installed.loss)),seconds:installed.time/1000};
 }
 function unlocked(farm){return Object.keys(RECIPES).filter(id=>plan(farm,id));}
 function quoteUpgrade(farm){
  const next=TIERS[farm.juicery.tier+1];if(!next)return null;
  const blockers=[farm.unlocked<48?"Open all 48 beds":"",(farm.bakery?.level||0)<4?"Build Orchard Patisserie first":""].filter(Boolean);
  return {current:tier(farm),next,...rules.affordability(farm,next.price,blockers)};
 }
 function upgrade(farm){
  const quote=quoteUpgrade(farm);
  if(!quote)return fail("Cold Press Works is already installed.");
  if(!quote.ok)return fail(quote.blockers.join(" · ")||quote.shortfall.toLocaleString()+" gold short");
  rules.recordCoins(farm,-quote.next.price,"expenses",{label:"Juicery · "+quote.next.name});
  farm.juicery.tier++;
  return ok(quote.next.name+" is ready.");
 }
 function room(farm,location){
  const cap=location==="juice-intake"?tier(farm)?.input:tier(farm)?.output;
  return Math.max(0,(cap||0)-total(location==="juice-intake"?farm.juicery.intake:farm.juicery.finished));
 }
 function stockPlan(farm,recipe,minimum="standard",manual=false){
  const rows=[],grades={};
  for(const [id,needed] of Object.entries(recipe.inputs)){
   let left=needed;
   const locations=["juice-intake",...(!manual&&farm.juicery.source==="market"?["market"]:[])];
   for(const from of locations){
    const lot=production.allocate(production.grades(farm,from,id),left,minimum,manual);
    const count=production.sum(lot);
    if(count){rows.push({id,from,count});production.merge(grades,lot);left-=count;}
   }
   if(left)return {missing:id,amount:needed,short:left};
  }
  return {rows,grades};
 }
 function quality(farm,ingredients,score,manual){
  const condition=ops.condition(farm,"juicery").condition,min=farm.juicery.tier===4?58:72;
  const amount=production.sum(ingredients);
  if(score>=72&&condition>=min&&ingredients.organic===amount&&production.certification(farm,"organic").active)return "organic";
  const good=amount-(ingredients.standard||0),proficiency=ops.proficiency(farm,KEY,"equipment");
  if(manual&&condition>=min&&(score>=88||score>=72&&good*2>=amount)||
    !manual&&condition>=78&&proficiency>=2&&good*2>=amount)return "premium";
  return "standard";
 }
 function outputRoom(farm,id,destination){
  const storage=room(farm,"juice-finished");
  return destination==="split"?storage+production.outputRooms(farm,id,"juice-finished",false).market:storage;
 }
 function quote(farm,id,manual=true){
  const recipe=plan(farm,id),j=farm.juicery;
  if(!recipe)return {reason:"Select an unlocked juice recipe."};
  const input=stockPlan(farm,recipe,"standard",manual);
  const condition=ops.condition(farm,"juicery");
  const quantity=manual?recipe.committed:recipe.quantity;
  const funds=rules.affordability(farm,recipe.fee,[],manual);
  const reason=j.run||j.job?"The processing line is occupied":farm.business.suspended.juicery?"Production is paused":
   condition.broken?"Juicery equipment needs repair":input.missing?
   "Need "+input.short+" more "+rules.CROPS[input.missing].name.toLowerCase()+(manual?" in intake":""):
   outputRoom(farm,id,manual?"rack":j.destination)<quantity?"Finished juice storage needs room for "+quantity+" bottles":
   funds.shortfall?funds.shortfall+" gold short for this batch":"";
  return {...recipe,input,reason,best:input.grades?quality(farm,input.grades,100,manual):null,funds};
 }
 function consume(farm,q,manual){
  for(const {id,from,count} of q.input.rows){
   production.take(farm,from,id,count,undefined,"standard",manual);
   const stock=production.stock(farm,from);
   stock[id]-=count;if(!stock[id])delete stock[id];
  }
  rules.recordCoins(farm,-q.fee,"expenses",{category:"supplies",label:"Pressed "+PRODUCTS[q.id].name,product:q.id});
 }
 function start(farm,id){
  const q=quote(farm,id);if(q.reason)return fail(q.reason);
  const j=farm.juicery,config=tier(farm),crops=Object.keys(q.inputs);
  const seed=(++j.serial*2654435761+Math.imul(rules.dayNumber(farm.dayClock),15809))>>>0;
  const {tanks,path}=board(seed,config.lanes,config.volume,config.buffers);
  const marks=Array.from({length:config.lanes},(_,i)=>crops[i%crops.length]);
  const hidden=tanks.map((tank,i)=>tank.map((_,depth)=>j.tier>=3&&i%2===0&&depth<tank.length-1&&(i+depth+seed)%3===0));
  consume(farm,q,true);
  const handling=3;
  j.run={id,seed,tanks,hidden,marks,capacity:config.volume,ingredients:q.input.grades,committed:q.committed,
   freshness:100+path.length*handling,openingFreshness:100+path.length*handling,undo:config.undo,history:[],handling,turns:0};
  return ok("Fruit committed. Separate the marked lots into full tanks.");
 }
 function status(run){
  if(complete(run.tanks,run.capacity)&&run.freshness>48)return "solved";
  if(run.freshness<=48||!run.tanks.some((_,a)=>run.tanks.some((_,b)=>useful(run.tanks,run.capacity,a,b))))return "failed";
  return "sorting";
 }
 function blendNeeded(run){
  const ingredients=Object.keys(RECIPES[run.id].inputs);
  return ingredients.length>1?ingredients.find(id=>!run.blend?.includes(id))||"":"";
 }
 function blendLot(farm,index){
  const run=farm.juicery.run;
  if(!run||status(run)!=="solved"||!blendNeeded(run))return fail("First separate all the lots.");
  const tank=run.tanks[index],crop=run.marks[tank?.[0]],required=blendNeeded(run);
  if(!tank?.length)return fail("Choose a full tank.");
  if(crop!==required){
   run.freshness-=run.handling;
   return {...fail("Wrong lot for the measured blend. Next: "+rules.CROPS[required].name+"."),changed:true};
  }
  (run.blend??=[]).push(crop);
  return ok("Routed "+rules.CROPS[crop].name+" through the blend valve.");
 }
 function move(farm,from,to){
  const run=farm.juicery.run;
  if(!run||status(run)!=="sorting")return fail("Use bottling, undo, or salvage to finish this run.");
  const n=pourSize(run.tanks,run.capacity,from,to);
  if(!n)return fail("Pour into an empty tank or one with the same lot marker and available space.");
  if(run.undo){run.history.push({tanks:copy(run.tanks),hidden:copy(run.hidden)});run.history=run.history.slice(-3);}
  pour(run.tanks,from,to,n);
  run.hidden[from].splice(-n);run.hidden[to].push(...Array(n).fill(false));
  if(run.hidden[from].length)run.hidden[from][run.hidden[from].length-1]=false;
  run.freshness-=run.handling;run.turns++;
  return ok("Moved "+n+" layer"+(n===1?"":"s")+".",{from,to,n});
 }
 function rewind(farm){
  const run=farm.juicery.run,previous=run?.history.at(-1);
  if(!run?.undo||!previous)return fail("No recovery moves remain.");
  run.undo--;run.history.pop();run.tanks=previous.tanks;run.hidden=previous.hidden;
  run.freshness+=run.handling;run.turns--;delete run.blend;
  return ok("Last pour reversed.");
 }
 function deposit(farm,id,count,grade){
  farm.juicery.finished[id]=(farm.juicery.finished[id]||0)+count;
  production.add(farm,"juice-finished",id,{[grade]:count});
 }
 function finish(farm,salvage=false){
  const j=farm.juicery,run=j.run;
  if(!run||!salvage&&status(run)!=="solved")return fail("Separate all lots before bottling, or salvage the batch.");
  if(!salvage&&blendNeeded(run))return fail("Route the remaining blend components before bottling.");
  if(!salvage&&ops.condition(farm,"juicery").broken)return fail("Repair the press or salvage the batch.");
  const score=Math.min(100,run.freshness);
  const id=salvage?"mixedJuice":run.id,ratio=salvage?.58:score>=88?1:score>=72?.92:.77;
  const count=Math.max(1,Math.floor(run.committed*ratio)),grade=salvage?"standard":quality(farm,run.ingredients,score,true);
  if(room(farm,"juice-finished")<count)return fail("Move finished bottles to Market to clear "+count+" storage places.");
  deposit(farm,id,count,grade);j.run=null;
  ops.use(farm,"juicery",salvage?1:2,farm.juicery.tier===4?.75:1);
  return ok((salvage?"Batch salvaged":"Bottled")+" · "+count+" "+grade+" "+PRODUCTS[id].name+" · "+(run.committed-count)+" units lost from "+run.committed+" fruit.",{id,count,grade,lost:run.committed-count});
 }
 function configure(farm,id,source,auto,destination=farm.juicery.destination){
  if(!plan(farm,id)||!["intake","market"].includes(source)||!["rack","split"].includes(destination))return fail("Choose an available juice and input policy.");
  Object.assign(farm.juicery,{assignment:id,source,destination,auto:Boolean(auto)});
  return ok("Production settings saved.");
 }
 function tick(farm,elapsed,hold=false){
  const j=farm.juicery;
  if(!j.tier||j.run||farm.business.suspended.juicery||ops.condition(farm,"juicery").broken)return false;
  const active=ops.opening(farm,"juicery").open&&(farm.bakery.staff[OPERATOR]?.hired||ops.extraStaff(farm,KEY))&&root.SunpatchBakery.staffStatus(farm,OPERATOR)==="working";
  if(j.job){
   // The closed press can finish running, but requires a present operator to unload.
   j.job.remaining=Math.max(0,j.job.remaining-elapsed);
   if(j.job.remaining||!active||outputRoom(farm,j.job.id,j.job.destination)<j.job.count)return false;
   const {id,count,grade}=j.job;
   const final=production.finishedGrade(farm,id,grade);
   if(j.job.destination==="split")production.distribute(farm,id,count,qty=>({[final]:qty}),"juice-finished","split",false);
   else deposit(farm,id,count,final);
   j.job=null;ops.use(farm,"juicery",2,j.tier===4?.75:1);
   ops.noteAction(farm,KEY,"Bottled "+count+" "+PRODUCTS[id].name);
   return true;
  }
  if(!j.auto||!active||hold)return false;
  const q=quote(farm,j.assignment,false);if(q.reason)return false;
  consume(farm,q,false);
  const pace=ops.trainedRate(farm,KEY)*ops.efficiency(farm,"juicery");
  const incident=rules.business.recordTask(farm,KEY,{value:q.fee,asset:"juicery",action:"Pressed "+PRODUCTS[q.id].name});
  const duration=Math.ceil(q.seconds*1000*pace)+(incident?2500:0);
  j.job={id:q.id,count:q.quantity,destination:j.destination,remaining:duration,duration,
   grade:quality(farm,q.input.grades,100,false)};
  return true;
 }
 function duty(farm){
  const j=farm.juicery;
  if(j.run)return {kind:"manual",message:"Player has a manual batch on the line."};
  if(j.job)return !j.job.remaining&&outputRoom(farm,j.job.id,j.job.destination)<j.job.count?
   {kind:"storage",message:"Move finished juice to Market to free the bottling line."}:
   {kind:"working",message:j.job.remaining?"Press is running.":"Waiting for an operator to unload."};
  if(!j.auto)return {kind:"manual",message:"Automatic batches are switched off."};
  const q=quote(farm,j.assignment,false);
  if(q.input?.missing)return {kind:"shortage",message:q.reason,requirement:{type:"resource",id:q.input.missing,from:"juice-intake",amount:q.input.amount}};
  return {kind:q.reason?.includes("storage")?"storage":q.reason?"blocked":"working",message:q.reason||"Ready to press "+PRODUCTS[j.assignment].name};
 }
 function restore(raw){
  const state=initial();
  if(!raw||!(state.tier=cleanCount(raw.tier,TIERS.length-1)))return state;
  const config=TIERS[state.tier],readStock=(stock,ids,limit)=>Object.fromEntries(ids.map(id=>[id,cleanCount(stock?.[id],limit)]).filter(([,n])=>n));
  state.intake=readStock(raw.intake,Object.keys(CROP_MARKS),config.input);
  state.finished=readStock(raw.finished,Object.keys(PRODUCTS),config.output);
  state.serial=cleanCount(raw.serial,Number.MAX_SAFE_INTEGER-1);
  state.assignment=Object.hasOwn(RECIPES,raw.assignment)?raw.assignment:state.assignment;
  state.auto=raw.auto!==false;state.source=raw.source==="market"?"market":"intake";
  state.destination=raw.destination==="split"?"split":"rack";
  const job=raw.job;
  if(job&&Object.hasOwn(RECIPES,job.id)&&cleanCount(job.count,config.batch)&&production.GRADES.includes(job.grade))
   state.job={id:job.id,count:job.count,remaining:float(job.remaining),duration:Math.max(1,float(job.duration),float(job.remaining)),grade:job.grade,destination:job.destination==="split"?"split":"rack"};
  const run=raw.run;
  if(!run||state.job||!Object.hasOwn(RECIPES,run.id)||!cleanCount(run.committed,config.batch))return state;
  const size=cleanCount(run.capacity,4),marks=run.marks;
  if(!size||!Array.isArray(marks)||marks.length<3||marks.length>6||marks.some(crop=>!Object.hasOwn(CROP_MARKS,crop)))return state;
  const valid=(tanks,hidden)=>{
   if(!Array.isArray(tanks)||tanks.length!==marks.length+2||!Array.isArray(hidden)||hidden.length!==tanks.length)return false;
   const quantities=Array(marks.length).fill(0);
   for(const [i,tank] of tanks.entries()){
    if(!Array.isArray(tank)||tank.length>size||!Array.isArray(hidden[i])||hidden[i].length!==tank.length||hidden[i].some(value=>typeof value!=="boolean"))return false;
    for(const segment of tank){
     if(!Number.isInteger(segment)||segment<0||segment>=marks.length)return false;
     quantities[segment]++;
    }
   }
   return quantities.every(count=>count===size);
  };
  if(!valid(run.tanks,run.hidden))return state;
  const ingredients=readStock(run.ingredients,production.GRADES,run.committed);
  if(total(ingredients)!==run.committed)return state;
  state.run={id:run.id,seed:cleanCount(run.seed,0xffffffff),tanks:copy(run.tanks),hidden:copy(run.hidden),marks:marks.slice(),
   capacity:size,ingredients,committed:run.committed,freshness:cleanCount(run.freshness,260),openingFreshness:cleanCount(run.openingFreshness,260),
   undo:cleanCount(run.undo,3),history:(Array.isArray(run.history)?run.history.slice(-3):[]).filter(item=>valid(item?.tanks,item?.hidden)),
   handling:3,turns:cleanCount(run.turns,200)};
  const focus=Object.keys(RECIPES[run.id].inputs);
  if(Array.isArray(run.blend)&&run.blend.length<=focus.length&&run.blend.every((id,index)=>id===focus[index]))state.run.blend=run.blend.slice();
  return state;
 }
 return {tier,room,plan,quote,unlocked,quoteUpgrade,upgrade,start,move,rewind,finish,status,blendNeeded,blendLot,configure,tick,duty,restore};
}
const api={FRUIT,TIERS,RECIPES,PRODUCTS,CROP_MARKS,OPERATOR,KEY,initial,create,board,pourSize,complete};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchJuicery=api;
})(typeof window==="undefined"?globalThis:window);
