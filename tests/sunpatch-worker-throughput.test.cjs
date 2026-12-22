const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,WORKER_DAY_MS:DAY}=rules;

// Only presentation is stubbed. The game crew still chooses and walks every collision-checked waypoint.
function sprite(x=0,y=0){
 const node={x,y,frame:{name:""}};
 for(const method of ["setOrigin","setScale","setDepth","setVisible","setTint","setFlipX","setText",
  "setTexture","setDisplaySize","clear","fillStyle","fillPoints","lineStyle","lineBetween","fillCircle","fillRoundedRect","fillEllipse"]){
  node[method]=()=>node;
 }
 node.setX=x=>{node.x=x;return node;};
 node.setPosition=(x,y)=>{node.x=x;node.y=y;return node;};
 node.setFrame=name=>{node.frame.name=name;return node;};
 return node;
}
function crews(getState,onPlant,onHarvest,visualAt=()=>true){
 const window={SunpatchSimple:rules,SunpatchEstateArt:{cropTexture:id=>id,produceFrame:id=>id}};
 const code=fs.readFileSync(require.resolve("../public/games/sunpatch-simple/workers"),"utf8");
 vm.runInNewContext(code,{window});
 const scene={worldWidth:5400,worldHeight:2000,fieldPage:0,visualAt,
  add:{image:sprite,ellipse:sprite,text:sprite,graphics:()=>sprite()},
  blocked(x,y){
   // Match the live bed footprints and crate collision. Decorative obstacles are exercised in Phaser.
   const state=getState();
   const shown=state.unlocked+Number(state.unlocked%6!==0);
   return rules.PLOTS.slice(0,shown).some(p=>y>p.y-42&&y<p.y+40&&Math.abs(x-p.x)<86)||
    harvest.blocksCrate(state,x,y);
  }
 };
 const harvest=new window.SunpatchWorkers.WorkerCrew(scene,onHarvest);
 const plant=new window.SunpatchWorkers.WorkerCrew(scene,onPlant,"plant");
 return {harvest,plant};
}

function simulate({fields=1,tier=4,irrigation=3,blend="estate",crops=["carrot"],duration=150000,reloadAt=0,freight=false,trained=false,harvesterTraining=0,visibility=()=>true}={}){
 let state=rules.initial();
 Object.assign(state,{unlocked:fields>1||tier>=3?48:tier?24:6,
  coins:200000,farmhouse:5,carrier:4,ownedCarriers:[0,1,2,3,4],trailers:3});
 state.market.tier=2;state.rescueUsed=true;state.operations.cargoBody=3;
 for(const crop of crops)state.cropAccess[crop]=true;
 const stats=Array.from({length:fields},()=>({
  time:Array(7).fill(0),planted:Array(6).fill(0),harvested:Array(6).fill(0),order:[],
  peakCrate:0,crateSum:0,samples:0,blocked:0
 }));
 for(let field=0;field<fields;field++){
  state.cultivation[field]=tier;state.irrigation[field]=irrigation;
  if(tier>=2)state.specialties[field]="grain";
  state.crates[field].level=tier===4?6:3;
  assert.ok(rules.hirePlanter(state,field).ok);
  assert.ok(rules.hireFieldWorker(state,field).ok);
  assert.ok(rules.assignPlanter(state,field,crops).ok);
  if(blend)assert.ok(ops.fertilize(state,field,"cash",blend).ok);
  if(trained)state.operations.staff["planter:"+field].trained=2;
  if(harvesterTraining)state.operations.staff["field:"+field].trained=harvesterTraining;
 }
 const bit=()=>Object.values(state.operations.fertilizer).reduce((sum,dose)=>sum+dose.remaining,0);
 let doses=0,seedExpense=0,output=0,marketIntake=0,trips=0,seenHarvests=state.harvests,visualTime=0;
 function buildCrews(){
  return crews(()=>state,(result,field,bed)=>{
   stats[field].planted[bed%6]++;stats[field].order.push(result.crop);seedExpense+=result.spent;
  },(result,field,bed)=>{
   if(result.action!=="harvest")return;
   stats[field].harvested[bed%6]+=state.harvests-seenHarvests;
   seenHarvests=state.harvests;output+=result.picked;
  },()=>visibility(visualTime));
 }
 let team=buildCrews();
 for(let time=0;time<duration;time+=50){
  visualTime=time;state.dayClock=time;
  if(time===reloadAt&&time){
   const cursors=state.planters.map(({cursor,bedCursor})=>[cursor,bedCursor]);
   state=rules.normalize(JSON.parse(JSON.stringify(state)),10000+time);
   assert.deepEqual(state.planters.map(({cursor,bedCursor})=>[cursor,bedCursor]),cursors);
   team=buildCrews();
  }
  if(time%DAY===0){
   rules.payPlanters(state);rules.payFieldWorkers(state);
   if(freight&&!ops.driverActive(state))assert.ok(ops.hireDriver(state,"estate").ok);
   if(time&&blend)for(let field=0;field<fields;field++){
    if(!ops.fertilizer(state,field).remaining)ops.fertilize(state,field,"cash",blend);
   }
  }
  const before=bit();
  const now=10000+time;
  rules.update(state,now);
  team.harvest.update(state,time,50,true,now);
  team.plant.update(state,time,50,true,now);
  doses+=before-bit();
  if(freight){
   const before=state.operations.driver.trips;
   const received=()=>[state.market.stock,state.production.reserve,state.production.holding].reduce((n,stock)=>n+rules.production.sum(stock),0);
   const stockBefore=received();
   ops.tickDriver(state,market.deliverCrate);
   marketIntake+=received()-stockBefore;
   trips+=state.operations.driver.trips-before;
  }else if(time%5000===0){
   for(let field=0;field<fields;field++){
    const count=market.deliverCrate(state,field,192);
    marketIntake+=count;
    if(count)trips++;
   }
  }
  if(time%(freight?60000:15000)===0)market.wholesale(state);
  if(time<15000||reloadAt&&time>=reloadAt&&time<reloadAt+5000)continue;
  for(let field=0;field<fields;field++){
   const record=stats[field],crate=rules.crateCount(state,field);
   record.peakCrate=Math.max(record.peakCrate,crate);
   record.crateSum+=crate;record.samples++;
   // Keep storage backpressure measured separately instead of crediting it as productive occupancy.
   if(crate>=rules.crateCapacity(state,field)){record.blocked++;continue;}
   const active=state.plots.slice(field*6,field*6+6).filter(plot=>plot.phase!=="empty").length;
   record.time[active]++;
  }
 }
 const inTransit=(state.operations.driver.loads||[]).reduce((sum,load)=>sum+Object.values(load.lots).reduce((n,lot)=>n+rules.production.sum(lot),0),0);
 assert.equal(output,marketIntake+inTransit+stats.reduce((sum,_,field)=>sum+rules.crateCount(state,field),0));
 assert.equal(state.harvests,stats.flatMap(s=>s.harvested).reduce((sum,n)=>sum+n,0));
 const planted=stats.reduce((sum,row)=>sum+row.order.length,0);
 assert.equal(seedExpense,stats.flatMap(s=>s.order).reduce((sum,id)=>sum+rules.CROPS[id].seedCost,0));
 return {stats,planted,output,marketIntake,trips,seedExpense,doses,harvests:state.harvests};
}

function utilization(record){
 const seconds=record.time.reduce((sum,n)=>sum+n,0);
 assert.ok(seconds>0);
 const pct=min=>Math.round(100*record.time.slice(min).reduce((sum,n)=>sum+n,0)/seconds);
 return {mean:Number((record.time.reduce((sum,n,i)=>sum+n*i,0)/seconds).toFixed(2)),
  peak:record.time.findLastIndex(Boolean),four:pct(4),five:pct(5),six:pct(6),
  planted:record.planted,harvested:record.harvested};
}

test("fast fertilized carrots sustain at least four active beds with actual WorkerCrew movement",t=>{
 const {stats,...production}=simulate({reloadAt:60000,trained:true});
 const result=utilization(stats[0]);
 t.diagnostic(JSON.stringify({utilization:result,...production}));
 assert.ok(result.mean>=4,"mean active: "+result.mean);
 assert.ok(result.five>=50,"five or more active: "+result.five+"%");
 assert.equal(result.peak,6);
 assert.ok(result.planted.every(count=>count>=3));
 assert.ok(result.harvested.every(count=>count>=2));
});

test("crews sustain early, intermediate and estate fields across faster and slower crops",t=>{
 for(const fixture of [
  {tier:0,irrigation:0,blend:null,crops:["carrot"]},
  {tier:2,irrigation:2,blend:"advanced",crops:["corn","wheat"]},
  {crops:["watermelon","sugarcane"]},
  {crops:["carrot","corn","wheat"],reloadAt:60000},
 ]){
  const {stats}=simulate(fixture),result=utilization(stats[0]);
  t.diagnostic(JSON.stringify({...fixture,...result}));
  assert.ok(result.mean>=4&&result.five>=50);
  assert.equal(result.peak,6);
  assert.ok(result.harvested.every(count=>count>0));
  assert.deepEqual(stats[0].order,stats[0].order.map((_,i)=>fixture.crops[i%fixture.crops.length]));
 }
});

test("eight fields share real contractor freight, market stock and paid shifts over two active days",t=>{
 const {stats,...production}=simulate({fields:8,crops:["carrot","corn","wheat"],duration:2*DAY,freight:true});
 const perField=stats.map(utilization);
 t.diagnostic(JSON.stringify({perField,...production,
  averageCrate:Number((stats.reduce((sum,r)=>sum+r.crateSum/r.samples,0)/stats.length).toFixed(1)),
  peakCrate:Math.max(...stats.map(r=>r.peakCrate)),
  blockedPct:Math.round(100*stats.reduce((sum,r)=>sum+r.blocked/r.samples,0)/stats.length)}));
 assert.ok(perField.every(row=>row.mean>=4&&row.five>=50&&row.peak===6&&row.harvested.every(n=>n>0)));
 assert.ok(production.marketIntake>0);
});

test("harvest training raises measured estate output when the crew has room to work",t=>{
 const fixture={crops:["corn"],duration:120000};
 const before=simulate(fixture),after=simulate({...fixture,harvesterTraining:2});
 t.diagnostic(`120 seconds with planter, irrigation, harvester and crate collection: ${before.harvests} → ${after.harvests} completed harvests; ${before.output} → ${after.output} units.`);
 assert.ok(after.harvests>before.harvests);
 assert.ok(after.output>before.output);
});

test("navigation and covered map leave worker output and contractor freight unchanged",()=>{
 const fixture={fields:2,crops:["carrot","corn"],duration:60000,freight:true};
 const baseline=simulate(fixture);
 assert.ok(baseline.output>0);
 assert.deepEqual(simulate({...fixture,visibility:t=>Math.floor(t/5000)%2===0}),baseline);
 assert.deepEqual(simulate({...fixture,visibility:()=>false}),baseline);
});

test("offscreen field workers allocate no actor sprites and reuse views on repeated returns",()=>{
 const state=rules.initial();state.coins=200000;state.unlocked=6;
 assert.ok(rules.hireFieldWorker(state,0).ok);
 let visible=false;
 const {harvest}=crews(()=>state,()=>{},()=>{},()=>visible);
 harvest.update(state,0,50,true,10000);
 const worker=harvest.workers[0];assert.ok(worker);assert.equal(worker.sprite,null);
 visible=true;harvest.update(state,50,50,true,10050);
 const sprite=worker.sprite;assert.ok(sprite);
 for(let i=2;i<20;i++){
  visible=i%2===0;harvest.update(state,i*50,50,true,10000+i*50);
  assert.equal(worker.sprite,sprite);
 }
});
