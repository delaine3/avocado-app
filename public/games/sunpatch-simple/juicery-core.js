/* Fruit, press batches, and the manual processing puzzle. Inventory lots live in production-core. */
(function(root){
"use strict";
const puzzle=root.SunpatchArtisanPuzzle||require("./artisan-puzzle.js");
const FRUIT={
 cacao:{name:"Cacao",singular:"cacao pod",plural:"cacao pods",icon:"🍫",seedCost:38,growthMs:25000,unitValue:45,yield:6,regrows:2,unlockAt:150,unlockPrice:18000},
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
// Additional storage annexes do not change press mechanics.
while(TIERS.at(-1).input<1e9||TIERS.at(-1).output<1e9){
 const previous=TIERS.at(-1);
 TIERS.push({...previous,name:"Cold Press storage annex "+(TIERS.length-4),price:previous.price+100000,
  input:Math.min(1e9,Math.ceil(previous.input*1.5/10)*10),output:Math.min(1e9,Math.ceil(previous.output*1.5/10)*10)});
}
const CROP_MARKS=Object.fromEntries(SINGLE.map(([crop,, ,color,mark])=>[crop,{color,mark}]));
const OPERATOR="juiceOperator", KEY="bakery:"+OPERATOR;
const ok=(message,extra)=>({ok:true,message,...extra});
const fail=message=>({ok:false,message});
const cleanCount=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max?value:0;
const copy=tanks=>tanks.map(tank=>tank.slice());
const total=items=>Object.values(items).reduce((a,b)=>a+b,0);
const initial=()=>({tier:0,intake:{},finished:{},serial:0,assignment:"carrotJuice",auto:true,source:"intake",destination:"rack",strategy:"specific",enabled:[],targets:{},rotation:0,manualSupply:"estate",manualScopeChosen:false,job:null,run:null});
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
 function plan(farm,id,fraction=1){
  const recipe=RECIPES[id],installed=tier(farm);
  if(!recipe||!installed||recipe.tier>farm.juicery.tier||!Object.keys(recipe.inputs).every(crop=>rules.hasCrop(farm,crop)))return null;
  const parts=total(recipe.inputs),scale=Math.max(1,Math.floor(installed.batch*fraction/parts));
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
  rules.recordCoins(farm,-quote.next.price,"expenses",{category:"capital",label:"Juicery · "+quote.next.name});
  farm.juicery.tier++;
  return ok(quote.next.name+" is ready.");
 }
 function room(farm,location){
  const cap=location==="juice-intake"?tier(farm)?.input:tier(farm)?.output;
  return Math.max(0,(cap||0)-total(location==="juice-intake"?farm.juicery.intake:farm.juicery.finished)-rules.artisan.total(farm,location));
 }
 function manualSources(farm){
  const scope=farm.juicery.managedLogistics?"estate":farm.juicery.manualSupply;
  return ["juice-intake",...(scope==="intake"?[]:["market"]),
   ...(scope==="estate"||scope==="warehouse"?["logistics-warehouse"]:[]),
   ...(scope==="estate"||scope==="reserve"?["reserve"]:[]),
   ...(scope==="estate"?["holding",...rules.FIELDS.flatMap((_,i)=>rules.fieldOpened(farm,i)?["crate:"+i]:[])]:[])];
 }
 function automaticRackReserved(farm){
  const job=farm.juicery.job;
  if(!job)return 0;
  return job.destination==="split"?Math.max(0,job.count-production.outputRooms(farm,job.id,"juice-finished",false).market):job.count;
 }
 function manualOutputReserved(farm){
  const run=farm.juicery.run;
  return run?run.committed+(run.queue||[]).reduce((sum,next)=>sum+next.committed,0):0;
 }
 function availableFruit(farm,from,id,used={}){
  const lots=production.grades(farm,from,id);
  for(const [grade,count] of Object.entries(used))lots[grade]=Math.max(0,(lots[grade]||0)-count);
  const contract=farm.production.commercial.order;
  if(from==="market"&&contract?.accepted&&contract.due>rules.dayNumber(farm.dayClock)&&contract.items[id]){
   const grade=production.contractGrades(contract,id);
   for(const [kind,count] of Object.entries(production.allocate(lots,contract.items[id],grade)))lots[kind]-=count;
  }
  return lots;
 }
 function manualAvailability(farm,id){
  return manualSources(farm).map(from=>({from,count:production.sum(availableFruit(farm,from,id))})).filter(row=>row.count);
 }
 function stockPlan(farm,recipe,minimum="standard",manual=false,options={}){
  const rows=[],grades={},used=options.used||{},usedProtected=options.usedProtected||{};
  const j=farm.juicery;
  const locations=manual&&options.gather?manualSources(farm):!manual&&j.managedLogistics?["juice-intake","holding","reserve",...(farm.logistics.tier?["logistics-warehouse"]:[]),"market"]:["juice-intake",...(!manual&&j.source==="market"?["market"]:[])];
  for(const [id,needed] of Object.entries(recipe.inputs)){
   let left=needed;
   for(const from of locations){
    const lots=availableFruit(farm,from,id,used[from+"|"+id]);
    const lot=production.allocate(lots,left,minimum,manual);
    const count=production.sum(lot);
    if(count){rows.push({id,from,count,lot});production.merge(grades,lot);left-=count;}
   }
   if(left&&manual&&options.handmade)for(const from of locations){
    for(const candidate of rules.artisan.orderStock(farm,id,Infinity,minimum,from)){
     const key=from+"|"+candidate.code;
     const count=Math.min(left,Math.max(0,candidate.count-(usedProtected[key]||0)));
     if(!count)continue;
     const lot={[candidate.grade]:count};
     rows.push({id,from,count,lot,handmade:candidate.code});
     production.merge(grades,lot);left-=count;usedProtected[key]=(usedProtected[key]||0)+count;
    }
   }
   if(left)return {missing:id,amount:needed,short:left};
  }
  for(const {id,from,lot,handmade} of rows)if(!handmade)production.merge(used[from+"|"+id]??={},lot);
  return {rows,grades};
 }
 function quality(farm,ingredients,score,manual){
  const condition=ops.condition(farm,"juicery").condition,min=farm.juicery.tier>=4?58:72;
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
  const reason=j.job||manual&&j.run?"The processing line is occupied":farm.business.suspended.juicery?"Production is paused":
   condition.broken?"Juicery equipment needs repair":input.missing?
   "Need "+input.short+" more "+rules.CROPS[input.missing].name.toLowerCase()+(manual?" in intake":""):
   outputRoom(farm,id,manual?"rack":j.destination)-(manual?0:manualOutputReserved(farm))<quantity?"Finished juice storage needs room for "+quantity+" bottles":
   funds.shortfall?funds.shortfall+" gold short for this batch":"";
  return {...recipe,input,reason,best:input.grades?quality(farm,input.grades,100,manual):null,funds};
 }
 function consume(farm,q,manual){
  for(const {id,from,count,lot,handmade} of q.input.rows){
   if(handmade){rules.artisan.take(farm,from,handmade,count);continue;}
   production.removeGrades(farm,from,id,lot);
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
 const modes={
  routine:{label:"Routine",fraction:.50,minTier:1},
  premium:{label:"Premium",fraction:1,minTier:2},
  rush:{label:"Commercial rush",fraction:1,minTier:3}
 };
 function rushRecipes(farm){
  const order=farm.production.commercial.order;
  return order?.accepted&&order.due>rules.dayNumber(farm.dayClock)?unlocked(farm).filter(id=>order.items[id]&&production.contractLine(farm,order,id).missing>0):[];
 }
 function quoteArtisan(farm,id,mode="routine",second="",handmade=false){
  const j=farm.juicery,choice=modes[mode];
  const order=farm.production.commercial.order;
  if(!choice||j.tier<choice.minTier)return {reason:"Upgrade the Juicery to unlock this order type."};
  if(mode==="rush"&&(!order?.accepted||order.due<=rules.dayNumber(farm.dayClock)||!order.items[id]||!PRODUCTS[id]))return {reason:"Accept a commercial order for this juice first."};
  if(mode==="rush"&&second&&second===id)return {reason:"Choose a different juice for the second batch."};
  const recipes=(mode==="rush"&&j.tier>=4&&second?[id,second]:[id]).map(code=>plan(farm,code,choice.fraction));
  if(recipes.some(recipe=>!recipe))return {reason:"Choose unlocked juice recipes."};
  const used={},usedProtected={},stages=recipes.map(recipe=>({...recipe,input:stockPlan(farm,recipe,"standard",true,{gather:true,used,usedProtected,handmade})}));
  const inputs={};
  for(const stage of stages)production.merge(inputs,stage.inputs);
  const fee=recipes.reduce((sum,item)=>sum+item.fee,0),committed=total(inputs),funds=rules.affordability(farm,fee);
  const missing=stages.find(stage=>stage.input.missing)?.input;
  const reason=j.run?"Resume the batch already on the tasting press":farm.business.suspended.juicery?"Production is paused":
   ops.condition(farm,"juicery").broken?"Juicery equipment needs repair":missing?
   "Need "+missing.short+" more "+rules.CROPS[missing.missing].name.toLowerCase():
   room(farm,"juice-finished")-automaticRackReserved(farm)<committed?j.managedLogistics?"Finished juice needs collection before another batch. Check staffing or expand storage.":"The bottling rack needs "+committed+" free places":
   funds.shortfall?funds.shortfall.toLocaleString()+" gold short including seed reserve":"";
  const minimum=mode==="rush"?production.contractGrades(order,id):"standard";
  const grades=stages.map(stage=>stage.input.grades?quality(farm,stage.input.grades,100,true):null);
  return {stages,inputs,fee,committed,missing,reason,funds,grades,mode,minimum,
   difficulty:mode==="rush"&&recipes.length>1?"Expert · two batches":mode==="rush"||mode==="premium"&&j.tier>=3?"Advanced":mode==="premium"?"Intermediate":"Routine"};
 }
 function buildStage(farm,stage,mode,seed,index,queue=[],results=[]){
  const config=puzzle.profile(farm.juicery.tier,mode,index);
  const ingredients=Object.keys(RECIPES[stage.id].inputs);
  const marks=Array.from({length:config.lanes},(_,i)=>ingredients[i%ingredients.length]);
  const {tanks,hidden,colors,target,solution}=puzzle.generate(seed,config,marks);
  return {artisan:true,mode,index,queue,results,id:stage.id,committed:stage.committed,ingredients:stage.grades,
   seed,tanks,hidden,marks,colors,target,opening:capture({tanks,hidden}),caps:config.caps,unlockAt:config.unlockAt,
   capacity:config.capacity,undo:config.undo,hint:config.hint,recover:config.recover,history:[],turns:0,handling:3,penalty:0,
   solution,deadlocked:false};
 }
 function startArtisan(farm,id,mode,second,handmade=false){
  const q=quoteArtisan(farm,id,mode,second,handmade);
  if(q.reason)return fail(q.reason);
  const j=farm.juicery,seed=((j.serial+1)*2654435761+Math.imul(rules.dayNumber(farm.dayClock),15809))>>>0;
  const stages=q.stages.map(stage=>({id:stage.id,committed:stage.committed,grades:stage.input.grades}));
  const run=buildStage(farm,stages[0],mode,seed,0,stages.slice(1));
  for(const stage of q.stages)consume(farm,stage,true);
  j.serial++;j.run=run;
  return ok("Fruit committed.");
 }
 function capture(run){return {tanks:copy(run.tanks),hidden:copy(run.hidden),...(run.solution?{solution:run.solution.map(move=>move.slice())}:{})};}
 function efficiency(run){return run.artisan?Math.max(35,100-Math.max(0,run.turns-run.target-1)*4-run.penalty):Math.min(100,run.freshness);}
 function recoveryHint(farm){
  const run=farm.juicery.run;
  if(!run?.artisan||!run.hint||status(run)!=="sorting")return fail("No hint available.");
  const path=run.solution?.length?run.solution:puzzle.solve(run).path;
  if(!path.length)return fail("No route found. Undo or open a spare bottle.");
  run.hint--;run.penalty+=3;
  return ok("Try the highlighted pour.",{move:path[0]});
 }
 function recover(farm,mode){
  const run=farm.juicery.run;
  if(!run?.artisan||!run.recover||status(run)==="solved")return fail("Recovery is used up for this stage.");
  if(!["buffer","restart"].includes(mode))return fail("Choose a recovery method.");
  const price=mode==="buffer"?120:75,funds=rules.affordability(farm,price);
  if(!funds.ok)return fail(funds.shortfall+" gold short including seed reserve.");
  if(mode==="restart"){
   run.tanks=copy(run.opening.tanks);run.hidden=copy(run.opening.hidden);
   run.turns=0;run.penalty+=12;
  }else {
   run.tanks.push([]);run.hidden.push([]);run.caps.push(run.capacity);run.penalty+=8;
  }
  run.recover--;run.deadlocked=false;run.history=[];delete run.solution;
  rules.recordCoins(farm,-price,"expenses",{label:"Juicery recovery"});
  return ok(mode==="buffer"?"Spare glass opened.":"The same batch was restarted.");
 }
 function status(run){
  if(run.artisan)return puzzle.solved(run)?"solved":run.deadlocked||!puzzle.actions(run).length?"failed":"sorting";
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
  if(crop!==required)return fail("Add "+rules.CROPS[required].name+" next.");
  (run.blend??=[]).push(crop);
  return ok("Routed "+rules.CROPS[crop].name+" through the blend valve.");
 }
 function move(farm,from,to){
  const run=farm.juicery.run;
  if(!run||status(run)!=="sorting")return fail("Use bottling, undo, or salvage to finish this run.");
  const n=run.artisan?puzzle.size(run,from,to):pourSize(run.tanks,run.capacity,from,to);
  if(!n)return fail("Pour into an empty tank or one with the same lot marker and available space.");
  if(run.undo){run.history.push(capture(run));run.history=run.history.slice(-3);}
  const completeBefore=run.artisan&&puzzle.finished(run);
  pour(run.tanks,from,to,n);
  run.hidden[from].splice(-n);run.hidden[to].push(...Array(n).fill(false));
  if(run.hidden[from].length)run.hidden[from][run.hidden[from].length-1]=false;
  run.turns++;
  if(run.artisan){
   if(run.solution?.[0]?.[0]===from&&run.solution[0][1]===to)run.solution.shift();
   else {
    const result=puzzle.solve(run,1500);
    run.solution=result.path;run.deadlocked=result.state==="deadlock";
   }
  }else run.freshness-=run.handling;
  return ok("",{from,to,n,sealed:run.artisan&&puzzle.finished(run)>completeBefore});
 }
 function rewind(farm){
  const run=farm.juicery.run,previous=run?.history.at(-1);
  if(!run?.undo||!previous)return fail("No recovery moves remain.");
  run.undo--;run.history.pop();run.tanks=previous.tanks;run.hidden=previous.hidden;
  if(run.artisan){run.deadlocked=false;run.solution=previous.solution;}
  else run.freshness+=run.handling;
  run.turns--;delete run.blend;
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
  const score=efficiency(run);
  const id=salvage?"mixedJuice":run.id,ratio=salvage?.58:score>=88?1:score>=72?.92:.77;
  const committed=run.committed+(salvage?(run.queue||[]).reduce((sum,item)=>sum+item.committed,0):0);
  const count=Math.max(1,Math.floor(committed*ratio)),grade=salvage?"standard":quality(farm,run.ingredients,score,true);
  if(room(farm,"juice-finished")<count)return fail(j.managedLogistics?"Waiting for staff to deliver finished juice. Check staffing or available storage.":"Move finished bottles to Market to clear "+count+" storage places.");
  const artisan=!salvage?rules.artisan.finish(farm,"juicery",id,count,grade,"juice-finished",
   {route:j.destination==="split"?"split":"",advanced:score>=72,bonusRoom:room(farm,"juice-finished")-count}):null;
  const outcome={id,count:artisan?.count||count,grade:artisan?.grade||grade,lost:committed-count,committed,score,...(artisan&&{artisan})};
  const results=[...(run.results||[]),outcome];
  const next=!salvage&&run.queue?.length?buildStage(farm,run.queue[0],run.mode,(run.seed+2957)>>>0,run.index+1,run.queue.slice(1),results):null;
  if(salvage)deposit(farm,id,count,grade);
  j.run=next;
  ops.use(farm,"juicery",salvage?1:2,farm.juicery.tier>=4?.75:1);
  rules.economy?.produce(farm,"juicery",count);
  return ok((artisan?PRODUCTS[id].name+" · "+artisan.message:"Batch salvaged · "+count+" "+grade+" "+PRODUCTS[id].name)+" · "+(committed-count)+" units lost from "+committed+" fruit.",{...outcome,results,next:Boolean(next)});
 }
 function settleSolved(farm){
  const run=farm.juicery.run;
  return run&&status(run)==="solved"&&!blendNeeded(run)?finish(farm):null;
 }
 function configure(farm,id,source,auto,destination=farm.juicery.destination,options={}){
  if(!plan(farm,id)||!["intake","market"].includes(source)||!["rack","split"].includes(destination))return fail("Choose an available juice and input policy.");
  const j=farm.juicery,allowed=unlocked(farm);
  if(options.strategy&&!["specific","rotate","any","contracts","target"].includes(options.strategy))return fail("Choose a production policy.");
  Object.assign(j,{assignment:id,source,destination,auto:Boolean(auto)});
  if(options.strategy)j.strategy=options.strategy;
  if(options.manualSupply&&["estate","intake","market","warehouse","reserve"].includes(options.manualSupply)){j.manualSupply=options.manualSupply;j.manualScopeChosen=true;}
  if(Array.isArray(options.enabled))j.enabled=[...new Set(options.enabled.filter(id=>allowed.includes(id)))];
  if(Array.isArray(options.excluded))j.excluded=[...new Set(options.excluded.filter(id=>allowed.includes(id)))];
  if(options.targets)j.targets=Object.fromEntries(Object.entries(options.targets).filter(([id,n])=>allowed.includes(id)&&Number.isInteger(n)&&n>=0&&n<=1200));
  return ok("Production settings saved.");
 }
 function automaticChoices(farm){
  const j=farm.juicery,enabled=unlocked(farm).filter(id=>!j.excluded?.includes(id)),order=farm.production.commercial.order;
  const regional=rules.regional?.planning(farm)?rules.regional:null;
  if(j.strategy==="specific")return !regional||regional.needed(farm,j.assignment)?[j.assignment]:[];
  const rotated=[...enabled.slice(j.rotation%Math.max(1,enabled.length)),...enabled.slice(0,j.rotation%Math.max(1,enabled.length))];
  const selected=rotated.filter(id=>j.enabled.includes(id));
  if(regional){
   const candidates=j.strategy==="rotate"?selected:rotated;
   const targets=candidates.map(id=>[id,regional.needed(farm,id)]).filter(([,need])=>need>0);
   return targets.sort((a,b)=>b[1]-a[1]).map(([id])=>id);
  }
  if(j.strategy==="rotate")return selected;
  const missing=id=>order?.accepted&&order.due>rules.dayNumber(farm.dayClock)&&order.items[id]?production.contractLine(farm,order,id).missing:0;
  if(j.strategy==="contracts")return rotated.sort((a,b)=>missing(b)-missing(a));
  if(j.strategy==="target")return rotated.filter(id=>j.targets[id]>(j.finished[id]||0)+(farm.market.stock[id]||0));
  return rotated;
 }
 function automaticQuote(farm){
  const choices=automaticChoices(farm);
  const quotes=choices.map(id=>quote(farm,id,false));
  return quotes.find(q=>!q.reason)||quotes[0]||{reason:"No enabled recipe is below its stock target.",waiting:true};
 }
 function enableManagedLogistics(farm){
  const j=farm.juicery;if(j.managedLogistics)return false;
  j.managedLogistics=true;return true;
 }
 function deliverFinished(farm){
  let moved=0;
  const destinations=["market","reserve",...(farm.logistics.tier?["logistics-warehouse"]:[])];
  for(const id of Object.keys(farm.juicery.finished))for(const to of destinations){
   const n=production.transferQuote(farm,id,"juice-finished",to,Infinity).count;
   if(n)moved+=production.transferLivestock(farm,id,"juice-finished",to,n,true).count||0;
  }
  for(const lot of rules.artisan.lots(farm,"juice-finished"))for(const to of ["market","reserve"]){
   const result=rules.artisan.transfer(farm,"juice-finished",lot.code,to,Infinity);
   if(result.ok)moved+=result.count;
  }
  if(moved)ops.noteAction(farm,KEY,"Delivered "+moved+" finished bottles");
  return moved;
 }
 function tick(farm,elapsed,hold=false){
  const j=farm.juicery;
  if(!j.tier||farm.business.suspended.juicery||ops.condition(farm,"juicery").broken)return false;
  const active=ops.opening(farm,"juicery").open&&(farm.bakery.staff[OPERATOR]?.hired||ops.extraStaff(farm,KEY))&&root.SunpatchBakery.staffStatus(farm,OPERATOR)==="working";
  const delivered=active&&j.managedLogistics?deliverFinished(farm):0;
  if(j.job){
   // The closed press can finish running, but requires a present operator to unload.
   j.job.remaining=Math.max(0,j.job.remaining-elapsed);
   if(j.job.remaining||!active||outputRoom(farm,j.job.id,j.job.destination)-manualOutputReserved(farm)<j.job.count)return Boolean(delivered);
   const {id,count,grade}=j.job;
   const final=production.finishedGrade(farm,id,grade);
   if(j.job.destination==="split")production.distribute(farm,id,count,qty=>({[final]:qty}),"juice-finished","split",false,manualOutputReserved(farm));
   else deposit(farm,id,count,final);
   j.job=null;ops.use(farm,"juicery",2,j.tier>=4?.75:1);
   ops.noteAction(farm,KEY,"Bottled "+count+" "+PRODUCTS[id].name);
   return true;
  }
  if(!j.auto||!active||hold)return Boolean(delivered);
  const q=automaticQuote(farm);if(q.reason)return Boolean(delivered);
  consume(farm,q,false);
  j.rotation=(unlocked(farm).filter(id=>!j.excluded?.includes(id)).indexOf(q.id)+1)%Object.keys(RECIPES).length;
  const pace=ops.trainedRate(farm,KEY)*ops.efficiency(farm,"juicery");
  const incident=rules.business.recordTask(farm,KEY,{value:q.fee,asset:"juicery",action:"Pressed "+PRODUCTS[q.id].name});
  const duration=Math.ceil(q.seconds*1000*pace)+(incident?2500:0);
  j.job={id:q.id,count:q.quantity,destination:j.destination,remaining:duration,duration,
   grade:quality(farm,q.input.grades,100,false)};
  rules.regional?.queued(farm,q.id,q.quantity);
  rules.economy?.produce(farm,"juicery",q.quantity);
  return true;
 }
 function duty(farm){
  const j=farm.juicery;
  if(j.job)return !j.job.remaining&&outputRoom(farm,j.job.id,j.job.destination)-manualOutputReserved(farm)<j.job.count?
   {kind:"storage",message:j.managedLogistics?"Finished juice awaiting delivery; receiving storage may be full.":"Move finished juice to Market to free the bottling line."}:
   {kind:"working",message:j.job.remaining?"Press is running.":"Waiting for an operator to unload."};
  if(!j.auto)return {kind:"manual",message:"Automatic batches are switched off."};
  const q=automaticQuote(farm);
  if(q.waiting)return {kind:"manual",message:q.reason};
  if(q.input?.missing)return {kind:"shortage",message:q.reason,requirement:{type:"resource",id:q.input.missing,from:"juice-intake",amount:q.input.amount}};
  return {kind:q.reason?.includes("storage")?"storage":q.reason?"blocked":"working",message:q.reason||"Ready to press "+PRODUCTS[q.id].name};
 }
 function restore(raw){
  const state=initial();
  if(!raw||!(state.tier=cleanCount(raw.tier,TIERS.length-1)))return state;
  const config=TIERS[state.tier],readStock=(stock,ids,limit)=>Object.fromEntries(ids.map(id=>[id,cleanCount(stock?.[id],limit)]).filter(([,n])=>n));
  state.intake=readStock(raw.intake,Object.keys(CROP_MARKS),config.input);
  state.finished=readStock(raw.finished,Object.keys(PRODUCTS),config.output);
  state.serial=cleanCount(raw.serial,Number.MAX_SAFE_INTEGER-1);
  state.assignment=Object.hasOwn(RECIPES,raw.assignment)?raw.assignment:state.assignment;
  if(raw.managedLogistics===true)state.managedLogistics=true;
  state.auto=raw.auto!==false;state.source=raw.source==="market"?"market":"intake";
  state.destination=raw.destination==="split"?"split":"rack";
  state.strategy=["specific","rotate","any","contracts","target"].includes(raw.strategy)?raw.strategy:"specific";
  state.manualScopeChosen=raw.manualScopeChosen===true;
  state.manualSupply=["intake","warehouse","reserve"].includes(raw.manualSupply)||state.manualScopeChosen&&raw.manualSupply==="market"?raw.manualSupply:"estate";
  for(const key of ["enabled","excluded"])state[key]=Array.isArray(raw[key])?[...new Set(raw[key].filter(id=>Object.hasOwn(RECIPES,id)))]:[];
  state.targets=readStock(raw.targets,Object.keys(RECIPES),1200);state.rotation=cleanCount(raw.rotation,1200);
  const job=raw.job;
  if(job&&Object.hasOwn(RECIPES,job.id)&&cleanCount(job.count,config.batch)&&production.GRADES.includes(job.grade))
   state.job={id:job.id,count:job.count,remaining:float(job.remaining),duration:Math.max(1,float(job.duration),float(job.remaining)),grade:job.grade,destination:job.destination==="split"?"split":"rack"};
  if(raw.recovery?.id==="mixedJuice"&&cleanCount(raw.recovery.count,120))state.recovery={count:raw.recovery.count,id:"mixedJuice"};
  const run=raw.run;
  if(!run||!Object.hasOwn(RECIPES,run.id)||!cleanCount(run.committed,config.batch))return state;
  const size=cleanCount(run.capacity,4),marks=run.marks;
  const committedTotal=run.committed+(Array.isArray(run.queue)?run.queue.slice(0,1).reduce((n,item)=>n+cleanCount(item?.committed,config.batch),0):0);
  if(!size||!Array.isArray(marks)||marks.length<3||marks.length>6||marks.some(crop=>!Object.hasOwn(CROP_MARKS,crop))){
   state.recovery={count:Math.max(1,Math.floor(committedTotal*.80)),id:"mixedJuice"};
   return state;
  }
  const caps=run.artisan&&Array.isArray(run.caps)&&run.caps.length>=marks.length+2&&run.caps.length<=marks.length+4&&
   run.caps.every(cap=>Number.isInteger(cap)&&cap>=2&&cap<=size)?run.caps.slice():null;
  const valid=(tanks,hidden,capacities=caps)=>{

   if(!Array.isArray(tanks)||tanks.length!==(capacities?.length||marks.length+2)||!Array.isArray(hidden)||hidden.length!==tanks.length)return false;
   const quantities=Array(marks.length).fill(0);
   for(const [i,tank] of tanks.entries()){
    if(!Array.isArray(tank)||tank.length>(capacities?.[i]||size)||!Array.isArray(hidden[i])||hidden[i].length!==tank.length||hidden[i].some(value=>typeof value!=="boolean"))return false;
    for(const segment of tank){
     if(!Number.isInteger(segment)||segment<0||segment>=marks.length)return false;
     quantities[segment]++;
    }
   }
   return quantities.every(count=>count===size);
  };
  if(!valid(run.tanks,run.hidden)){
   const count=Math.max(1,Math.floor(committedTotal*.80));
   state.recovery={count,id:"mixedJuice"};
   return state;
  }
  const ingredients=readStock(run.ingredients,production.GRADES,run.committed);
  if(total(ingredients)!==run.committed){
   state.recovery={count:Math.max(1,Math.floor(committedTotal*.80)),id:"mixedJuice"};
   return state;
  }
  state.run={id:run.id,seed:cleanCount(run.seed,0xffffffff),tanks:copy(run.tanks),hidden:copy(run.hidden),marks:marks.slice(),
   capacity:size,ingredients,committed:run.committed,freshness:cleanCount(run.freshness,260),openingFreshness:cleanCount(run.openingFreshness,260),
   undo:cleanCount(run.undo,3),history:(Array.isArray(run.history)?run.history.slice(-3):[]).filter(item=>valid(item?.tanks,item?.hidden)),
   handling:3,turns:cleanCount(run.turns,200)};
  if(run.artisan&&caps){
   const openingCaps=caps.slice(0,run.opening?.tanks?.length);
   const opening=valid(run.opening?.tanks,run.opening?.hidden,openingCaps)?capture(run.opening):capture(run);
   const queue=Array.isArray(run.queue)?run.queue.slice(0,1).flatMap(item=>{
    const qty=cleanCount(item?.committed,config.batch);
    if(!qty||!Object.hasOwn(RECIPES,item.id))return [];
    const grades=readStock(item.grades,production.GRADES,qty);
    return total(grades)===qty?[{id:item.id,committed:qty,grades}]:[];
   }):[];
   Object.assign(state.run,{artisan:true,mode:Object.hasOwn(modes,run.mode)?run.mode:"routine",index:cleanCount(run.index,1),caps,
    unlockAt:Object.fromEntries(Object.entries(run.unlockAt||{}).filter(([id,count])=>/^\d+$/.test(id)&&Number(id)<caps.length&&Number.isInteger(count)&&count>=1&&count<=2)),
    colors:Array.isArray(run.colors)&&run.colors.length===marks.length&&new Set(run.colors).size===marks.length&&run.colors.every(i=>Number.isInteger(i)&&i>=0&&i<10)?run.colors.slice():marks.map((_,i)=>i),
    target:cleanCount(run.target,90)||12,opening,hint:cleanCount(run.hint,1),recover:cleanCount(run.recover,1),penalty:cleanCount(run.penalty,500),queue,
    results:Array.isArray(run.results)?run.results.slice(0,1).filter(item=>PRODUCTS[item?.id]&&cleanCount(item.count,config.batch)):[],
    deadlocked:run.deadlocked===true});
  }
  const focus=Object.keys(RECIPES[run.id].inputs);
  if(Array.isArray(run.blend)&&run.blend.length<=focus.length&&run.blend.every((id,index)=>id===focus[index]))state.run.blend=run.blend.slice();
  return state;
 }
 function claimRecovery(farm){
  const j=farm.juicery,claim=j.recovery;
  if(!claim)return fail("There is no recovery pending.");
  if(room(farm,"juice-finished")<claim.count)return fail(j.managedLogistics?"Waiting for staff to deliver finished juice.":"Clear space on the bottling rack.");
  deposit(farm,claim.id,claim.count,"standard");delete j.recovery;
  return ok("Recovered "+claim.count+" Mixed Juice bottles from the earlier batch.");
 }
 return {tier,room,plan,enableManagedLogistics,rushRecipes,manualSources,manualAvailability,modes,quoteArtisan,startArtisan,efficiency,recoveryHint,recover,claimRecovery,automaticChoices,quote,unlocked,quoteUpgrade,upgrade,start,move,rewind,finish,settleSolved,status,blendNeeded,blendLot,configure,tick,duty,restore};
}
const api={FRUIT,TIERS,RECIPES,PRODUCTS,CROP_MARKS,OPERATOR,KEY,initial,create,board,pourSize,complete};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchJuicery=api;
})(typeof window==="undefined"?globalThis:window);
