/* Player transcript and protected graded product lots. */
(function(root){
"use strict";
const THRESHOLDS=[0,250,750,1500,3000,5000,8000,12000,18000,25000];
const RANKS=["Apprentice","Practitioner","Qualified Artisan","Advanced Artisan","Specialist","Senior Specialist","Expert","Master Artisan","Grandmaster","Distinguished Master"];
const DESIGNATIONS={signature:{name:"Estate Signature",multiplier:4},master:{name:"Master’s Edition",multiplier:6}};
const PROFESSIONS={
 field:{name:"Field production",xp:5,topic:"crops"},
 orchard:{name:"Orchard & vine production",xp:5,topic:"crops"},
 dairy:{name:"Dairy",xp:10,topic:"animals"},
 coop:{name:"Poultry",xp:10,topic:"animals"},
 mill:{name:"Grain Milling",xp:30,topic:"equipment"},
 creamery:{name:"Creamery",xp:30,topic:"equipment"},
 chocolateFactory:{name:"Chocolate making",xp:30,topic:"equipment"},
 juicery:{name:"Juicery",xp:75,topic:"equipment"},
 sugarworks:{name:"Sugar refining",xp:100,topic:"equipment"},
 bakery:{name:"Baking",xp:100,topic:"safety"},
 confectionery:{name:"Confectionery",xp:125,topic:"equipment"}
};
const LOCATIONS={"grocery-reserved":"Dispatch reservations","grocery-freight":"Tractor freight","grocery-transit":"Grocery delivery boxes","grocery-backroom":"Grocery backroom",grocery:"Grocery shelves",carried:"Basket",loaded:"Vehicle",market:"Market",holding:"After-hours delivery bay",reserve:"Reserve",pantry:"Bakery pantry",baked:"Cooling rack","juice-finished":"Juicery rack","pen:dairy":"Dairy","pen:coop":"Chicken coop"};
const QUALIFICATION_PRACTICE=3,MASTER_COMPETENCY=3,YIELD_STEPS=10;
const LESSON_RANKS=[0,2,3,5],MENTOR_DISCOUNT=.20;
const amount=n=>Number.isSafeInteger(n)&&n>0?n:0;
const initial=()=>({xp:0,revenue:0,professions:{},lots:{},animal:{},mentoring:null});
const record=()=>({xp:0,batches:0,products:0,level:0,remainder:0});
const rank=xp=>THRESHOLDS.findLastIndex(target=>xp>=target)+1;
const own=(object,key)=>Object.hasOwn(object,key);
function create(rules){
 const production=rules.production,ops=rules.operations;
 const entry=(farm,id)=>farm.artisan.professions[id]||record();
 const key=(id,designation,grade,bonus=0)=>[id,designation,grade,...(bonus?[bonus]:[])].join(":");
 const valid=(id,designation,grade)=>id!=="__proto__"&&Number.isFinite(production.unit(id))&&production.unit(id)>0&&own(DESIGNATIONS,designation)&&production.GRADES.includes(grade);
 function normalize(raw){
  const state=initial();
  state.xp=amount(raw?.xp);state.revenue=amount(raw?.revenue);
  for(const id of Object.keys(PROFESSIONS)){
   const row=raw?.professions?.[id];
   if(row)state.professions[id]={xp:amount(row.xp),batches:amount(row.batches),products:amount(row.products),level:Math.min(MASTER_COMPETENCY,amount(row.level)),remainder:amount(row.remainder)};
  }
  for(const location of Object.keys(LOCATIONS))for(const [code,count] of Object.entries(raw?.lots?.[location]||{})){
   const parts=code.split(":");
   if((parts.length===3||parts.length===4&&/^\d+$/.test(parts[3])&&Number(parts[3])>0&&Number(parts[3])<=1e7)&&valid(...parts.slice(0,3))&&amount(count)){
    const bakeryProduct=Object.hasOwn(root.SunpatchBakery?.RECIPES||{},parts[0]);
    const destination=bakeryProduct&&!["baked","grocery","grocery-backroom","grocery-reserved","grocery-freight","grocery-transit"].includes(location)?"baked":location;
    const target=state.lots[destination]??={};target[code]=(target[code]||0)+count;
   }
  }
  for(const id of ["dairy","coop"]){if(raw?.animal?.[id]===true)state.animal[id]=true;}
  const legacy=raw?.professions?.gristmill;
  if(legacy){const row=state.professions.mill??=record();for(const key of ["xp","batches","products","remainder"])row[key]+=amount(legacy[key]);row.level=Math.max(row.level,Math.min(MASTER_COMPETENCY,amount(legacy.level)));}
  const lesson=raw?.mentoring?.id==="gristmill"?{...raw.mentoring,id:"mill"}:raw?.mentoring;
  if(lesson&&own(PROFESSIONS,lesson.id)&&typeof lesson.key==="string"&&typeof lesson.identity==="string"){
   const level=amount(lesson.level);
   if(level>0&&level<=MASTER_COMPETENCY&&level===(state.professions[lesson.id]?.level||0)+1)
    state.mentoring={id:lesson.id,key:lesson.key,level,identity:lesson.identity,progress:Math.min(QUALIFICATION_PRACTICE-1,amount(lesson.progress))};
  }
  return state;
 }
 function lots(farm,location,id){
  return Object.entries(farm.artisan.lots[location]||{}).flatMap(([code,count])=>{
   const [product,designation,grade,bonus]=code.split(":");
   return !count||id&&id!==product?[]:[{location,id:product,designation,grade,count,code,...(bonus?{bonus:Number(bonus)}:{})}];
  });
 }
 function total(farm,location,id){
  const stock=farm.artisan.lots[location];
  if(!stock)return 0;
  if(!id)return Object.values(stock).reduce((sum,n)=>sum+n,0);
  return lots(farm,location,id).reduce((sum,lot)=>sum+lot.count,0);
 }
 function cargo(farm,location,ordinary){
  const result={...ordinary};
  for(const lot of lots(farm,location))result[lot.id]=(result[lot.id]||0)+lot.count;
  return result;
 }
 function put(farm,location,id,designation,grade,count,bonus=0){
  if(!count)return;
  const stock=farm.artisan.lots[location]??={},code=key(id,designation,grade,bonus);
  stock[code]=(stock[code]||0)+count;
 }
 function take(farm,location,code,count){
  const stock=farm.artisan.lots[location];
  if(!amount(count)||!stock||!(stock[code]>=count))return false;
  stock[code]-=count;
  if(location==="reserve")production.consumeOverflow(farm,code.split(":")[0],count);
  if(!stock[code])delete stock[code];
  return true;
 }
 function move(farm,from,to,limit=Infinity){
  let count=0;
  const cargo={};
  for(const lot of lots(farm,from)){
   if(Object.hasOwn(root.SunpatchBakery?.RECIPES||{},lot.id)&&!["baked","grocery","grocery-backroom","grocery-reserved","grocery-freight","grocery-transit"].includes(to))continue;
   const n=Math.min(limit-count,lot.count);
   if(n<=0)break;
   if(take(farm,from,lot.code,n)){
    put(farm,to,lot.id,lot.designation,lot.grade,n,lot.bonus);
    cargo[lot.id]=(cargo[lot.id]||0)+n;count+=n;
   }
  }
  return {count,cargo};
 }
 function deliver(farm,origin,closed){
  const cargo={};
  let count=0;
  for(const lot of lots(farm,origin)){
   if(Object.hasOwn(root.SunpatchBakery?.RECIPES||{},lot.id))continue;
   const destination=closed?"holding":"market";
   const rooms=production.outputRooms(farm,lot.id,"reserve",false);
   const capacity=closed?Math.max(0,(root.SunpatchMarket?.stockCapacity(farm)||0)-(farm.production.holding[lot.id]||0)-total(farm,"holding",lot.id)):rooms.market;
   const unloading=[[destination,Math.min(lot.count,capacity)]];
   if(!closed)unloading.push(["reserve",Math.min(Math.max(0,lot.count-capacity),rooms.storage)]);
   for(const [target,n] of unloading){
    if(!take(farm,origin,lot.code,n))continue;
    put(farm,target,lot.id,lot.designation,lot.grade,n,lot.bonus);
    cargo[lot.id]=(cargo[lot.id]||0)+n;count+=n;
   }

  }
  return {count,cargo};
 }
 function comparison(farm,id,roster=ops.roster(farm)){
  if(!own(PROFESSIONS,id))return [];
  const topic=PROFESSIONS[id].topic;
  const belongs=row=>{
    if(id==="field"||id==="orchard")return /^(field|planter|relief):/.test(row.key);
    if(id==="bakery")return row.key==="bakery:baker"||ops.qualifiedProducts(farm,row.key).some(product=>Object.hasOwn(root.SunpatchBakery?.RECIPES||{},product));
    if(id==="dairy"||id==="coop")return ops.department(row.key)===id;
    const site=id==="confectionery"?"chocolateFactory":id;
    return ops.department(row.key)===site||ops.qualifiedProducts(farm,row.key).some(product=>root.SunpatchBakery?.PROCESSING[product]?.facility===site);
   };
   return roster.filter(row=>row.worker.hired&&belongs(row)&&ops.topics(farm,row.key).includes(topic))
   .map(row=>({key:row.key,name:row.name||ops.employeeName(farm,row.key),level:ops.person(farm,row.key).levels?.[topic]||0,status:row.status}))
   .filter(row=>row.level>0).sort((a,b)=>b.level-a.level||a.name.localeCompare(b.name));
 }
 function mentorAvailable(farm,key,row){
  return row?.status==="working"&&!ops.coverIdentity(farm,key)&&!ops.activeTraining(farm,key).length&&!ops.reservedDuty(farm,key,farm.dayClock+1);
 }
 function beginLesson(farm,id,key){
  if(!own(PROFESSIONS,id))return fail("Choose a profession.");
  if(farm.artisan.mentoring)return fail("Complete or cancel the current mentorship first.");
  const level=entry(farm,id).level+1,mentor=comparison(farm,id).find(row=>row.key===key);
  if(!mentor||level>MASTER_COMPETENCY||mentor.level<level||rank(entry(farm,id).xp)<LESSON_RANKS[level])
   return fail("This lesson requires a qualified employee and the listed specialist rank.");
  if(!mentorAvailable(farm,key,mentor))return fail("Start this lesson when the mentor is on duty and free of training or coverage commitments.");
  const identity=ops.person(farm,key).identity||ops.employeeName(farm,key);
  farm.artisan.mentoring={id,key,identity,level,progress:0};
  return {ok:true,message:"Lesson started. Complete three manual jobs in this profession to demonstrate the skill."};
 }
 const fail=message=>({ok:false,message});
 function tuition(quote){return Math.round(quote.price*(1-MENTOR_DISCOUNT));}
 function teach(farm,id,key){
  if(!own(PROFESSIONS,id))return fail("Choose a profession.");
  const row=entry(farm,id),topic=PROFESSIONS[id].topic,quote=ops.topicQuote(farm,key,topic);
  if(rank(row.xp)<7||!quote||row.level<quote.level+1)return fail("Teaching requires Expert rank and the target competency level.");
  return ops.trainTopic(farm,key,topic,undefined,{mentored:true});
 }
 function complete(farm,id){
  const row=farm.artisan.professions[id]??=record(),before=rank(row.xp),xp=PROFESSIONS[id].xp;
  row.xp+=xp;row.batches++;farm.artisan.xp+=xp;
  const lesson=farm.artisan.mentoring;
  let qualification="";
  if(lesson?.id===id&&++lesson.progress>=QUALIFICATION_PRACTICE){
   row.level=lesson.level;farm.artisan.mentoring=null;
   qualification=ops.SKILLS[PROFESSIONS[id].topic]+" L"+row.level+" earned";
  }
  const after=rank(row.xp);
  return {xp,rank:after,qualification,message:"+"+xp+" XP · "+PROFESSIONS[id].name+" · "+RANKS[after-1]+
   (qualification?" · "+qualification:after>before?" earned":"")};
 }
 function finish(farm,profession,id,count,grade,location,{batch=true,bonusRoom=Infinity,route="",storageHold=0,advanced=true,ingredientBonus=0}={}){
  if(!amount(count))return null;
  const row=farm.artisan.professions[profession]??=record();
  const level=rank(row.xp),designation=level>=8&&row.level>=MASTER_COMPETENCY?"master":"signature";
  if(advanced&&level>=3&&grade==="standard")grade="premium";
  if(level>=5){
   const progress=row.remainder+count;
   const bonus=Math.max(0,Math.min(bonusRoom,Math.floor(progress/YIELD_STEPS)));
   count+=bonus;row.remainder=progress-bonus*YIELD_STEPS;
  }
  if(location==="market"&&!farm.market)location="reserve";
  let market=0,storage=count,reserve=0;
  if(location==="pantry"&&production.isConfectionery(id)){
   const room=production.confectioneryRoom(farm,id,false);
   storage=Math.min(count,room.storage);reserve=count-storage;

  }else if(route){
   const room=production.outputRooms(farm,id,location,false);
   const storageRoom=Math.max(0,room.storage-storageHold);
   const share=route==="market"?0:route==="split"?Math.floor(count/2)+Number(room.next&&count%2===1):count;
   market=Math.min(room.market,count-Math.min(share,storageRoom));
   storage=count-market;
   if(route==="split"&&count%2===1&&storageRoom>=share&&room.market>=count-share){
    if(room.next)delete farm.production.splitNext[id];else farm.production.splitNext[id]=true;
   }
  }
  const bonus=ingredientBonus?Math.ceil(ingredientBonus/count):0;
  put(farm,location,id,designation,grade,storage,bonus);
  if(reserve){put(farm,"reserve",id,designation,grade,reserve,bonus);production.markOverflow(farm,id,reserve);}
  put(farm,"market",id,designation,grade,market,bonus);
  row.products+=count;
  const award=batch?complete(farm,profession):null;
  return {id,count,grade,designation,storage,market,reserve,...(bonus?{bonus,ingredientBonus:bonus*count}:{}),xp:award?.xp||0,
   message:count+" "+DESIGNATIONS[designation].name+" · "+grade+(bonus?" · +"+bonus*count+" gold ingredient value":"")+(award?" · "+award.message:"")};
 }
 function destinations(lot){
  if(["carried","loaded","holding","grocery","grocery-backroom","grocery-transit","grocery-reserved","grocery-freight"].includes(lot.location))return [];
  if(Object.hasOwn(root.SunpatchBakery?.RECIPES||{},lot.id))return [];
   const pantry=Object.hasOwn(rules.CROPS,lot.id)||Object.hasOwn(root.SunpatchBakery?.INGREDIENTS||{},lot.id);
  return ["market","reserve",...(pantry?["pantry"]:[])].filter(to=>to!==lot.location);
 }
 function transfer(farm,from,code,to,count=Infinity){
  const lot=lots(farm,from).find(row=>row.code===code);
  if(!lot||!destinations(lot).includes(to))
   return fail("Choose a stored handcrafted lot.");
  const room=production.outputRooms(farm,lot.id,to,false);
  const moved=Math.min(lot.count,count,to==="market"?room.market:room.storage);
  if(!take(farm,from,code,moved))return fail(LOCATIONS[to]+" has no room for this product.");
  put(farm,to,lot.id,lot.designation,lot.grade,moved,lot.bonus);
  return {ok:true,count:moved,message:"Moved "+moved+" "+DESIGNATIONS[lot.designation].name+" to "+LOCATIONS[to]+"."};
 }
 function ingredient(farm,id,qty){
  return ["pantry","market","reserve"].flatMap(location=>lots(farm,location,id))
   .sort((a,b)=>price(a,qty)-price(b,qty)).find(lot=>lot.count>=qty);
 }
 function price(lot,count=lot.count){
  return production.proceeds(lot.id,{[lot.grade]:count})*DESIGNATIONS[lot.designation].multiplier+(lot.bonus||0)*count;
 }
 function orderStock(farm,id,count,minimum,location="market"){
  if(location==="market"&&Object.hasOwn(root.SunpatchBakery?.RECIPES||{},id))return [];
  const picks=[];
  const grades=production.GRADES;
  const threshold=Math.max(0,grades.indexOf(minimum));
  for(const lot of lots(farm,location,id).filter(lot=>grades.indexOf(lot.grade)>=threshold)
   .sort((a,b)=>price(a,1)-price(b,1))){
   if(!count)break;
   const n=Math.min(lot.count,count);
   picks.push({...lot,count:n,earned:price(lot,n)});count-=n;
  }
  return picks;
 }
 function orderRevenue(farm,picks,credited){
  let revenue=0;
  for(const lot of picks){
   if(take(farm,lot.location,lot.code,lot.count)){
    if(lot.location==="baked")root.SunpatchBakery?.trade.movement(farm,lot.id,lot.count,"baked","bakery-retail","handcrafted sale");
    revenue+=lot.earned;
   }
  }
  farm.artisan.revenue+=credited??revenue;
  return revenue;
 }
 function sale(farm,code,count){
  const lot=lots(farm,"market").find(row=>row.code===code);
  if(!lot)return fail("Move this stock to Market first.");
   if(Object.hasOwn(root.SunpatchBakery?.RECIPES||{},lot.id))return fail("Bakery goods cannot be sold at Market.");
  if(!root.SunpatchMarket?.openForTrade(farm))return fail("Market is closed. The handcrafted stock stays on the shelf.");
  count=Math.min(lot.count,count??lot.count);
  if(!take(farm,"market",code,count))return fail("No handcrafted stock selected.");
  const earned=price(lot,count),name=production.product(lot.id)?.name||root.SunpatchBakery?.RECIPES[lot.id]?.name||lot.id;
  rules.recordCoins(farm,earned,"revenue",{category:"market",label:DESIGNATIONS[lot.designation].name+" · "+name,product:lot.id});
  farm.artisan.revenue+=earned;
  return {ok:true,earned,count,message:"Sold "+count+" "+DESIGNATIONS[lot.designation].name+" · "+earned+" gold"};
 }
 return {PROFESSIONS,THRESHOLDS,RANKS,DESIGNATIONS,LOCATIONS,QUALIFICATION_PRACTICE,MASTER_COMPETENCY,LESSON_RANKS,YIELD_STEPS,rank,normalize,entry,lots,total,cargo,put,take,move,deliver,finish,complete,transfer,destinations,ingredient,price,orderStock,orderRevenue,sale,comparison,mentorAvailable,beginLesson,tuition,teach};
}
const api={initial,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchArtisan=api;
})(typeof window!=="undefined"?window:globalThis);
