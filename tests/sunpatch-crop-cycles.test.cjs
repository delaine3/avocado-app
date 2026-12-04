const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const ops=rules.operations,DAY=rules.WORKER_DAY_MS;
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)),1000);
function estate(){
 const f=rules.initial();
 Object.assign(f,{unlocked:48,coins:90000,farmhouse:5,carrier:4,ownedCarriers:[0,1,2,3,4],trailers:3});
 for(const id of Object.keys(rules.CROPS))f.cropAccess[id]=true;
 f.bakery.level=5;f.market.tier=2;f.operations.cargoBody=3;
 return f;
}

function automation({fields=1,ms=180000,crops=["carrot"],estateTier=true,reloadAt=-1}={}){
 let f=estate();
 const planted=Array(fields*6).fill(0),harvested=planted.slice(),sequence=[],nextPlant=Array(fields).fill(0),nextHarvest=Array(fields).fill(2500);
 let intake=0,sold=0,trips=0,plantedTotal=0,harvestCount=0,occupied=0,peakCrate=0,seedCost=0,doses=0;
 for(let field=0;field<fields;field++){
  f.irrigation[field]=3;f.cultivation[field]=estateTier?4:0;f.specialties[field]=estateTier?"grain":"none";
  f.crates[field].level=estateTier?6:3;
  assert.ok(rules.hirePlanter(f,field).ok);assert.ok(rules.hireFieldWorker(f,field).ok);
  rules.assignPlanter(f,field,crops);
  assert.ok(ops.fertilize(f,field,"cash",estateTier?"estate":"standard").ok);
 }
 const seedBefore=f.coins;
 for(let t=0;t<ms;t+=100){
  const now=10000+t;
  f.dayClock=t;if(t===reloadAt)f=reload(f);
  if(t%DAY===0){
   rules.payPlanters(f);rules.payFieldWorkers(f);
   if(t)for(let field=0;field<fields;field++)if(!ops.fertilizer(f,field).remaining)
    ops.fertilize(f,field,"cash",estateTier?"estate":"standard");
  }
  const before=f.operations.fertilizer;
  const usedBefore=Object.values(before).reduce((sum,dose)=>sum+dose.remaining,0);
  rules.update(f,now);
  for(let field=0;field<fields;field++){
   const handling=rules.cultivation(f,field).handling;
   if(t>=nextHarvest[field]){
    const job=rules.fieldWorkerTarget(f,field,now);
    if(job){
     const before=f.harvests,a=rules.performFieldWorkerAction(f,field,job.index,now);
     harvested[job.index]+=a.picked||0;harvestCount+=f.harvests-before;
    }
    nextHarvest[field]=t+ops.WORK_DELAYS.field*handling+950;
   }
   if(t>=nextPlant[field]){
    const job=rules.planterTarget(f,field,now);
    if(job){
     const a=rules.performPlanterAction(f,field,job.index,now);
     if(a.ok){planted[job.index]++;plantedTotal++;sequence.push(a.crop);seedCost+=a.spent;}
    }
    nextPlant[field]=t+ops.WORK_DELAYS.planter*handling+950;
   }
   peakCrate=Math.max(peakCrate,rules.crateCount(f,field));
  }
  doses+=usedBefore-Object.values(f.operations.fertilizer).reduce((sum,dose)=>sum+dose.remaining,0);
  if(t%20000===0){
   for(let field=0;field<fields;field++)rules.loadCrateIntoVehicle(f,field);
   if(f.loaded){
    const delivery=market.deposit(f);
    if(delivery.ok){trips++;intake+=delivery.count;}
   }
  }
  if(fields>1&&t%60000===0){
   const clearing=market.wholesale(f);
   sold+=clearing.count||0;
  }
  occupied+=f.plots.slice(0,fields*6).filter(p=>p.phase!=="empty").length;
 }
 const remaining=f.crates.reduce((n,_,field)=>n+rules.crateCount(f,field),0)+f.loaded;
 assert.equal(harvested.reduce((a,b)=>a+b),remaining+intake);
 assert.equal(f.harvests,harvestCount);
 assert.equal(seedCost,sequence.reduce((sum,id)=>sum+rules.CROPS[id].seedCost,0));
 if(ms<=DAY&&fields===1)assert.equal(seedBefore-f.coins,seedCost);
 return {planted,harvested,sequence,meanActive:Number((occupied/(ms/100)/fields).toFixed(2)),plantedTotal,harvestCount,
  units:remaining+intake,peakCrate,trips,intake,seedCost,doses,sold};
}

test("fast growth with a planter and a harvester uses all six beds repeatedly",t=>{
 const result=automation({reloadAt:50000});
 assert.ok(Math.ceil(rules.GROW_MS*.45*ops.FERTILIZERS.estate.rate)<ops.WORK_DELAYS.field*.78);
 assert.ok(result.meanActive>=4,"combined timing should keep at least four beds active on average");
 assert.ok(result.planted.every(n=>n>=6));
 assert.ok(result.harvested.every(n=>n>0));
 t.diagnostic(JSON.stringify({...result,sequence:undefined}));
});

test("crop and bed rotations remain independent through repeated mixed cycles and reload",()=>{
 const crops=["carrot","corn","wheat"],result=automation({crops,reloadAt:49000});
 assert.ok(result.planted.every(n=>n>=4));
 assert.ok(result.harvested.every(n=>n>0));
 assert.deepEqual(result.sequence,result.sequence.map((_,i)=>crops[i%3]));
});

test("estate automation simulation reports real harvest, logistics and utilization for two active days",t=>{
 const basic=automation({fields:8,ms:2*DAY,crops:["wheat"],estateTier:false});
 const advanced=automation({fields:8,ms:2*DAY,crops:["wheat"]});
 for(const output of [basic,advanced])assert.ok(output.harvested.every(n=>n>0));
 assert.ok(advanced.units>basic.units);
 for(const [name,result] of [["standard",basic],["estate",advanced]])
  t.diagnostic(name+" "+JSON.stringify({...result,sequence:undefined,planted:undefined,harvested:undefined}));
});

test("manual and automated planting use exact seed cost and the same free seed",()=>{
 let f=estate();rules.hirePlanter(f,0);rules.assignPlanter(f,0,["corn"]);f.coins=rules.CROPS.corn.seedCost;
 assert.ok(rules.plantingEligibility(f,0,"corn").ok);
 assert.equal(rules.planterTarget(f,0).index,0);
 assert.equal(rules.performPlanterAction(f,0,0,1000).spent,15);assert.equal(f.coins,0);
 rules.assignPlanter(f,0,["carrot"]);f.seeds=1;
 assert.equal(rules.planterTarget(f,0).index,1);
 assert.equal(rules.performPlanterAction(f,0,1,1001).spent,0);
 assert.equal(f.seeds,0);assert.equal(f.planters[0].bedCursor,2);
 rules.assignPlanter(f,0,[]);
 assert.equal(rules.planterTarget(f,0),null);assert.equal(reload(f).planters[0].bedCursor,2);
});

test("watering locks crop duration and yield, and partial picks keep grade and remainder across reload",()=>{
 let f=estate();f.cultivation[0]=2;f.specialties[0]="grain";f.irrigation[0]=2;
 f.crates[0].cargo={carrot:8};rules.hireFieldWorker(f,0);
 f.business.courses["field:0"]={level:1,until:0};
 assert.ok(rules.plotAction(f,0,1000,"wheat").ok);
 const {ms,yield:expected}=f.plots[0].cycle;
 f.cultivation[0]=4;f.specialties[0]="fruit";f.irrigation[0]=3;
 f=reload(f);
 assert.equal(rules.growthDuration(f.plots[0],f,0),ms);
 rules.update(f,1000+ms);
 assert.equal(f.plots[0].remaining,expected);
 assert.equal(rules.performFieldWorkerAction(f,0,0,1000+ms).picked,4);
 assert.equal(f.harvests,0);
 f=reload(f);
 assert.equal(f.plots[0].remaining,expected-4);
 assert.equal(f.plots[0].harvestGrade,"premium");
 const touch=rules.plotAction(f,0,1001+ms);
 assert.equal(touch.picked,6);
 assert.equal(f.harvests,1);
 assert.equal(rules.production.grades(f,"carried","wheat").premium,6);
});

test("both berries wait for normal watering without consuming doses at harvest",()=>{
 for(const id of ["strawberry","blueberry"])for(const tier of [0,1,2,3])for(const blend of [null,"standard","advanced","estate","organic"]){
  let f=estate();f.irrigation[0]=tier;f.irrigation[1]=1;f.crates[0].level=6;
  if(blend==="organic")assert.ok(rules.production.certify(f,"organic").ok);
  if(blend)assert.ok(ops.fertilize(f,0,"cash",blend).ok);
  rules.hireFieldWorker(f,0);
  assert.equal(rules.plotAction(f,0,1000,id).action,"plant");
  if(tier<2){f=reload(f);assert.equal(rules.plotAction(f,0,1001).action,"water");}
  const ripe=f.plots[0].wateredAt+f.plots[0].cycle.ms;
  const doses=ops.fertilizer(f,0).remaining;
  assert.ok(rules.performFieldWorkerAction(f,0,0,ripe).ok);
  assert.equal(f.plots[0].phase,"planted");
  assert.equal(ops.fertilizer(f,0).remaining,doses);
  f=reload(f);assert.equal(f.plots[0].waitingRegrowth,true);
  if(tier<2)assert.equal(rules.performFieldWorkerAction(f,0,0,ripe+1).action,"water");
  else rules.update(f,ripe+1);
  assert.equal(f.plots[0].phase,"growing");
  assert.equal(ops.fertilizer(f,0).remaining,blend?doses-1:0);
 }
});

test("legacy ready crops without a quantity recover field yield without changing saved partial quantities",()=>{
 const f=estate();f.cultivation[1]=4;f.specialties[1]="grain";
 f.plots[6]={crop:"wheat",phase:"ready",fertilized:true,blend:"estate"};
 f.plots[7]={...f.plots[6],remaining:7};
 const copy=reload(f);
 assert.equal(copy.plots[6].remaining,rules.cropYield(f,"wheat",1,"estate"));
 assert.equal(copy.plots[7].remaining,7);
 assert.equal(copy.harvests,f.harvests);
});

test("estate vehicle and cargo cover pays a capped claim for rare real high-value hauls",t=>{
 const {business,production}=rules;
 function haulingFarm(){
  const f=estate();f.loaded=140;f.loadedByCrop={watermelon:140};
  return f;
 }
 function expose(f,max=600){
  for(let i=1;i<=max;i++){
   const report=business.recordEstateRisk(f,"haul",{asset:"tractor"});
   if(report)return {report,i};
  }
 }
 const insured=haulingFarm();
 assert.ok(business.enroll(insured,"estate-vehicle").ok);
 assert.equal(business.covered(insured,"estate-vehicle"),false);
 const early=expose(insured);
 assert.ok(early.i>100);
 assert.equal(early.report.covered,false);
 assert.equal(business.incidentQuote(insured,early.report.id).directCover,0);
 assert.ok(business.resolve(insured,early.report.id,"replace").ok);
 rules.advanceDay(insured,DAY,true);business.tickDay(insured);
 assert.equal(expose(insured),undefined,"next-day exposures respect estate cooldown");
 rules.advanceDay(insured,4*DAY,true);business.tickDay(insured);
 const next=expose(insured).report,quote=business.incidentQuote(insured,next.id);
 assert.equal(next.coverage,"estate-vehicle");
 assert.equal(quote.directCover,Math.min(9000,quote.amount-300));
 assert.ok(quote.directCover>quote.amount*.7);
 const oldCash=insured.coins;
 assert.ok(business.resolve(insured,next.id,"replace",true).ok);
 assert.equal(oldCash-insured.coins,quote.net);
 assert.equal(business.claim(reload(insured),next.id).ok,false);
 assert.ok(insured.production.cash.recent.some(row=>row.category==="premium"||row.category==="premiums"));
 assert.ok(insured.production.cash.recent.some(row=>row.category==="claims"&&row.delta===quote.directCover));
 assert.ok(business.cancelPolicy(insured,"estate-vehicle").ok);
 rules.advanceDay(insured,5*DAY,true);business.tickDay(insured);
 assert.equal(expose(insured).report.covered,false);
 const neglected=haulingFarm();ops.wear(neglected,"tractor",70);
 assert.equal(expose(neglected,1200),undefined);
 const earlyFarm=haulingFarm();earlyFarm.unlocked=29;
 assert.equal(expose(earlyFarm,1200),undefined);
 t.diagnostic(`First loss after ${early.i} qualifying trips. Uninsured ${quote.amount}, estate cover ${quote.directCover}, net ${quote.net}`);
});

test("trained workshop operators build severe exposure more slowly and commercial liability selects its own policy",()=>{
 const {business}=rules;
 function risk(courses){
  const f=estate();f.bakery.factories.mill.tier=3;
  if(courses)f.business.courses["bakery:millOperator"]={level:2,until:0};
  for(let i=1;i<=1300;i++){
   const report=business.recordEstateRisk(f,"bakery:millOperator",{value:100,asset:"mill"});
   if(report)return {i,report};
  }
 }
 const novice=risk(false),trained=risk(true);
 assert.ok(novice.i<trained.i);
 assert.equal(novice.report.type,"processor");
 assert.ok(novice.report.amount>=2500);
 const f=estate();
 assert.ok(business.enroll(f,"estate-liability").ok);
 assert.ok(business.enroll(f,"estate-equipment").ok);
 rules.advanceDay(f,DAY,true);business.tickDay(f);
 assert.equal(business.recordEstateRisk(f,"commercial",{value:10}),null);
 for(let i=0;i<300;i++)business.recordEstateRisk(f,"commercial",{value:14000,asset:"market"});
 const claim=f.business.reports.at(-1);
 assert.equal(claim.coverage,"estate-liability");
 assert.equal(claim.amount,12000);
 assert.equal(business.incidentQuote(f,claim.id).directCover,10000);
 assert.ok(business.resolve(f,claim.id,"compensation",true).ok);
});

test("a manual partial pick completes exactly once after unloading and reloading",()=>{
 let f=estate();f.cultivation[0]=4;f.irrigation[0]=3;
 assert.ok(rules.plotAction(f,0,1000,"wheat").ok);
 const ripe=1000+rules.growthDuration(f.plots[0],f,0);
 assert.equal(rules.plotAction(f,0,ripe).picked,6);
 assert.equal(f.harvests,0);
 assert.equal(f.plots[0].remaining,6);
 f=reload(f);
 assert.equal(f.carried,6);
 assert.ok(rules.loadVehicle(f).ok);
 assert.equal(rules.plotAction(f,0,ripe+1).picked,6);
 assert.equal(f.harvests,1);
 assert.equal(f.plots[0].phase,"empty");
 assert.equal(f.carried+f.loaded,12);
});
