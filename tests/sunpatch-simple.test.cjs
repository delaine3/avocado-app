const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-simple/core.js");

test("start with one bed, 12 coins, and no free seeds",()=>{
 const s=farm.initial();
 assert.equal(s.version,7);assert.equal(s.coins,12);assert.equal(s.seeds,0);
 assert.equal(s.unlocked,1);assert.equal(farm.SEED_COST,2);
 assert.equal(s.plots.length,24);assert.equal(farm.totalProduce(s),0);
 assert.equal(farm.guide(s,1000).icon,"🌱");
 assert.equal(farm.unlock(s,1).ok,false);
});
test("seed costs 2 coins, harvest enters inventory and market pays 12 per carrot",()=>{
 const s=farm.initial();
 assert.equal(farm.plotAction(s,0,1000).spent,2);
 assert.equal(s.coins,10);assert.equal(s.seeds,0);
 assert.equal(farm.plotAction(s,0,2000).action,"water");
 assert.equal(farm.plotAction(s,0,6500).ok,false);
 assert.equal(farm.plotAction(s,0,8600).action,"harvest");
 assert.equal(s.coins,10);assert.equal(s.carried,1);
 assert.equal(farm.plotAction(s,0,9000).action,"full");
 assert.equal(farm.sell(s).earned,12);
 assert.equal(s.coins,22);
});
test("a completed harvest enables plot expansion and preserves seed money",()=>{
 const s=farm.initial();
 assert.equal(farm.unlock(s,1).ok,false);
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 for(let i=0;i<3;i++){assert.equal(farm.plotAction(s,0,9000+i*1000).ok,true);farm.sell(s);}
 assert.equal(s.harvests,1);assert.equal(s.coins,46);
 assert.equal(farm.unlock(s,1).ok,true);assert.equal(s.coins,38);
 assert.equal(s.unlocked,2);assert.equal(farm.plotAction(s,1,15000).ok,true);
});
test("expansion cannot spend the last coins needed to plant",()=>{
 const s=farm.initial();s.harvests=1;
 s.coins=8;assert.equal(farm.unlock(s,1).ok,false);
 s.coins=10;assert.equal(farm.unlock(s,1).ok,true);assert.equal(s.coins,2);
});
test("migrate old unspent free seeds to coins and preserve farm progress",()=>{
 const old={version:1,coins:7,seeds:5,unlocked:2,harvests:4,
 plots:Array.from({length:6},(_,i)=>i===0?{phase:"growing",wateredAt:1200}:{phase:"empty",wateredAt:0})};
 const s=farm.normalize(old);
 assert.equal(s.coins,17);assert.equal(s.seeds,0);assert.equal(s.unlocked,2);
 assert.equal(s.harvests,4);assert.equal(s.plots[0].wateredAt,1200);assert.equal(s.version,7);
});
test("current saves retain water timestamps, coins and expansion",()=>{
 const state=farm.initial();state.coins=37;state.unlocked=3;
 state.harvests=12;state.rescueUsed=true;state.carrier=2;state.carried=5;state.plots[0]={phase:"growing",wateredAt:12345};
 const restored=farm.normalize(JSON.parse(JSON.stringify(state)));
 assert.equal(restored.coins,37);assert.equal(restored.unlocked,3);assert.equal(restored.harvests,12);
 assert.equal(restored.rescueUsed,true);assert.equal(restored.carrier,2);assert.equal(restored.carried,5);assert.equal(restored.plots[0].wateredAt,12345);
});
test("one-time emergency recovery is cash rather than free seeds",()=>{
 const s=farm.initial();s.coins=0;s.seeds=0;
 assert.equal(farm.rescue(s),true);assert.equal(s.coins,12);assert.equal(s.seeds,0);
 s.coins=0;assert.equal(farm.rescue(s),false);
});
test("icons guide planting, watering, harvesting, selling and expanding",()=>{
 const s=farm.initial();
 assert.equal(farm.guide(s,1000).icon,"🌱");
 farm.plotAction(s,0,1000);assert.equal(farm.guide(s,1500).icon,"💧");
 farm.plotAction(s,0,2000);assert.equal(farm.guide(s,3000).icon,"⏳");
 farm.update(s,9000);assert.equal(farm.guide(s,9000).icon,"🧺");
 for(let i=0;i<3;i++){
  farm.plotAction(s,0,10000+i*1000);
  assert.equal(farm.guide(s,10000+i*1000).icon,"🏪");
  farm.sell(s);
 }
 assert.equal(farm.guide(s,15000).action,"upgrade");
 assert.equal(farm.upgrade(s).ok,true);
 assert.equal(farm.guide(s,15000).icon,"➕");
});
test("unlock sequence requires harvesting and keeps expenses finite",()=>{
 const s=farm.initial();s.coins=200;s.harvests=20;
 assert.equal(farm.unlock(s,3).ok,false);
 for(let i=1;i<6;i++)assert.equal(farm.unlock(s,i).ok,true);
 assert.equal(s.unlocked,6);assert.equal(s.coins,79);assert.equal(s.seeds,0);
 assert.equal(farm.unlock(s,6).ok,false);
});
test("movement uses direction vectors",()=>{
 assert.equal(farm.facing(0,-10),"back");assert.equal(farm.facing(0,10),"front");
 assert.equal(farm.facing(10,0),"side");assert.equal(farm.facing(-10,0),"side");
 assert.equal(farm.facing(0,0,"back"),"back");
});
test("navigation approaches all beds without crossing geometry",()=>{
 const trees=[[90,220,1.05],[280,180,1.04],[455,185,1.10],
 [655,170,1.12],[830,175,1.05],[1040,150,1.10],[1310,200,1.04],
 [145,955,1.16],[1325,905,1.03]];
 const blocked=(x,y)=>x<35||x>2665||y<90||y>1412||
 (x>138&&x<433&&y>400&&y<509)||
 (x>1020&&x<1325&&y>392&&y<495)||
 Math.hypot((x-190)/1.1,y-791)<103||
 trees.some(([tx,ty,z])=>Math.hypot(x-tx,y-ty)<26*z)||
 farm.PLOTS.some(p=>Math.abs(x-p.x)<81&&Math.abs(y-p.y)<41);
 const candidates=p=>{
  const list=[];
  for(const radius of [105,125,145,166])for(let t=0;t<16;t++){
   const angle=t*Math.PI/8,q={x:p.x+radius*Math.cos(angle),y:p.y+radius*Math.sin(angle)};
   if(!blocked(q.x,q.y))list.push(q);
  }
  return list;
 };
 const starts=[{x:540,y:958},...farm.FIELDS.map(field=>candidates(farm.PLOTS[field.start])[0])];
 for(const [from,start] of starts.entries()){
  assert.ok(start,"No starting point for "+from);
  for(const [to,bed] of farm.PLOTS.entries()){
   const reachable=candidates(bed).some(q=>
    !!farm.searchPath(start,q,blocked,{step:24,width:2700,height:1440}));
   assert.equal(reachable,true,"No route "+from+" to "+to);
  }
 }
});
test("harvest enters a one-carrot carrying inventory, not the coin balance",()=>{
 const s=farm.initial();
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 const r=farm.plotAction(s,0,9000);
 assert.equal(r.action,"harvest");assert.equal(s.coins,10);assert.equal(s.carried,1);
 assert.equal(farm.capacity(s),1);assert.equal(farm.guide(s,10000).icon,"🏪");
});
test("market sells carried harvests only once",()=>{
 const s=farm.initial();s.carried=1;
 assert.equal(farm.sell(s).earned,12);assert.equal(s.coins,24);assert.equal(s.carried,0);
 assert.equal(farm.sell(s).ok,false);assert.equal(s.coins,24);
});
test("upgrade progression reaches a finite maximum and never loses produce",()=>{
 const s=farm.initial();s.coins=5000;s.carried=1;
 const tiers=[["Small basket",3,35],["Large basket",6,90],["Wheelbarrow",12,225],["Tractor",36,550]];
 for(const [name,cap,price] of tiers){
  const before=s.coins;
  assert.equal(farm.upgrade(s).ok,true);
  assert.equal(farm.CARRIERS[s.carrier].name,name);
  assert.equal(farm.capacity(s),cap);
  assert.equal(s.coins,before-price);
  assert.equal(s.carried,1);
 }
 assert.equal(farm.upgrade(s).ok,false);
});
test("version 3 and 4 transport upgrades keep owned capacity and valid cargo as packed carrots",()=>{
 for(const [version,oldTier,load] of [[3,3,12],[3,4,20],[3,5,36],[4,3,12],[4,4,36]]){
  const old={version,carrier:oldTier,carried:load,coins:73,unlocked:6,harvests:21,
   plots:[{phase:"ready",remaining:12}]};
  const state=farm.normalize(old);
  assert.equal(state.version,7);
  assert.equal(state.carrier,Math.min(oldTier,4));
  assert.ok(farm.capacity(state)>=load);
  assert.equal(state.carried,0);
  assert.equal(state.loaded,load);
  assert.deepEqual(state.loadedByCrop,{carrot:load});
  assert.equal(state.coins,73);
  assert.equal(state.unlocked,6);
  assert.equal(state.harvests,21);
  assert.equal(state.plots[0].remaining,12);
  assert.deepEqual(farm.normalize(state),state);
 }
 assert.equal(farm.normalize({version:3,carrier:4,carried:21}).loaded,0);
 const oldBasket=farm.normalize({version:4,carrier:2,carried:5});
 assert.equal(oldBasket.loaded,0);
 assert.deepEqual(oldBasket.carriedByCrop,{carrot:5});
});
test("insufficient coins cannot buy upgrades",()=>{
 const s=farm.initial();assert.equal(farm.upgrade(s).ok,false);
 assert.equal(s.carrier,0);assert.equal(s.coins,12);
});
test("full carrier leaves unpicked carrots in a ready bed",()=>{
 const s=farm.initial();s.coins=20;
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 assert.equal(farm.plotAction(s,0,9000).picked,1);
 assert.equal(farm.plotAction(s,0,9100).action,"full");
 assert.equal(s.plots[0].phase,"ready");assert.equal(s.plots[0].remaining,2);
 farm.sell(s);assert.equal(farm.plotAction(s,0,10000).picked,1);
 assert.equal(s.plots[0].remaining,1);
});
test("legacy saves are not paid twice for harvests already sold",()=>{
 const s=farm.normalize({version:2,coins:41,harvests:9,unlocked:3,plots:[]});
 assert.equal(s.coins,41);assert.equal(s.harvests,9);
 assert.equal(s.carried,0);assert.equal(s.carrier,0);
});

test("visible carrot quantity shrinks from three to two to one as farmer collects",()=>{
 const s=farm.initial();
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 farm.update(s,9000);
 assert.equal(s.plots[0].remaining,3);
 for(const count of [2,1,0]){
  assert.equal(farm.plotAction(s,0,10000).picked,1);
  assert.equal(s.plots[0].remaining,count);
  if(count>0)assert.equal(s.plots[0].phase,"ready");
  else assert.equal(s.plots[0].phase,"empty");
  farm.sell(s);
 }
 assert.equal(s.harvests,1);
});
test("basket upgrade collects three carrots in one trip and sells once",()=>{
 const s=farm.initial();s.coins=40;
 assert.equal(farm.upgrade(s).ok,true);
 assert.equal(s.coins,5);assert.equal(farm.capacity(s),3);
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 assert.equal(farm.plotAction(s,0,9000).picked,3);
 assert.equal(s.carried,3);assert.equal(s.plots[0].phase,"empty");
 assert.equal(farm.sell(s).earned,36);assert.equal(s.carried,0);
});

test("the next step guides the completed starter harvest into an affordable basket upgrade",()=>{
 const s=farm.initial();
 assert.equal(farm.guide(s,1000).action,"plant");
 farm.plotAction(s,0,1000);
 assert.equal(farm.guide(s,1500).action,"water");
 farm.plotAction(s,0,2000);
 assert.equal(farm.guide(s,3000).action,"wait");
 assert.equal(farm.guide(s,8500).action,"harvest");
 assert.equal(s.plots[0].phase,"growing");
 for(let i=0;i<3;i++){
  if(i)assert.equal(farm.guide(s,8500).action,"harvest");
  farm.plotAction(s,0,8500);
  assert.equal(farm.guide(s,8500).action,"sell");
  farm.sell(s);
 }
 assert.equal(s.plots[0].phase,"empty");
 assert.equal(farm.guide(s,9000).action,"upgrade");
 farm.upgrade(s);
 assert.equal(s.coins,11);
 assert.equal(farm.guide(s,9000).action,"unlock");
});

test("a carrier purchase keeps enough coins to plant in an empty farm",()=>{
 const s=farm.initial();s.coins=farm.CARRIERS[1].price;s.rescueUsed=true;
 assert.equal(farm.canUpgrade(s),false);
 assert.equal(farm.upgrade(s).ok,false);
 s.coins+=farm.SEED_COST;
 assert.equal(farm.canUpgrade(s),true);
 assert.equal(farm.upgrade(s).ok,true);
 assert.equal(s.coins,farm.SEED_COST);
});

test("the south field opens for 250 coins after the six starter beds and unlocks in order",()=>{
 const s=farm.initial();s.coins=250;
 assert.equal(farm.expand(s).ok,false);
 s.unlocked=farm.STARTER_TOTAL;s.carrier=2;s.harvests=20;
 assert.equal(farm.nextCost(s),null);
 assert.equal(farm.expand(s).ok,false);
 s.coins=252;
 assert.equal(farm.guide(s).action,"expand");
 assert.equal(farm.expand(s).ok,true);
 assert.equal(s.unlocked,7);assert.equal(s.coins,2);
 assert.equal(farm.expand(s).ok,false);
 s.coins=600;
 assert.equal(farm.unlock(s,8).ok,false);
 for(let i=7;i<farm.FIELDS[2].start;i++)assert.equal(farm.unlock(s,i).ok,true);
 assert.equal(s.unlocked,12);
 assert.equal(farm.nextCost(s),null);
});

test("a twelve-bed save keeps its fields and can progress through both new parcels to bed 24",()=>{
 const s=farm.normalize({version:6,unlocked:12,coins:10000,harvests:30,carrier:4});
 assert.equal(s.unlocked,12);
 assert.deepEqual(farm.PLOTS[6],{x:620,y:1050});
 assert.deepEqual(farm.PLOTS[12],{x:1920,y:670});
 assert.deepEqual(farm.PLOTS[23],{x:2300,y:1210});
 assert.equal(farm.expand(s,1).ok,false);
 assert.equal(farm.expand(s,3).ok,false);
 assert.equal(farm.guide(s).field,2);
 assert.equal(farm.expand(s,2).ok,true);
 assert.equal(s.coins,9350);
 assert.equal(s.unlocked,13);
 for(let i=13;i<18;i++)assert.equal(farm.unlock(s,i).ok,true);
 const prior=s.coins;
 assert.equal(farm.expand(s).field,3);
 assert.equal(s.coins,prior-1050);
 for(let i=19;i<24;i++)assert.equal(farm.unlock(s,i).ok,true);
 assert.equal(s.unlocked,24);
 assert.equal(farm.expand(s).ok,false);
 assert.deepEqual(farm.normalize(s),s);
});

test("crop ranks open at completed harvest milestones and apply to the starter beds",()=>{
 const ranks={carrot:0,strawberry:3,blueberry:6,eggplant:10,corn:14,watermelon:18};
 for(const [id,rank] of Object.entries(ranks)){
  const s=farm.initial();s.coins=100;
  assert.equal(farm.CROPS[id].unlockAt,rank);
  if(rank){
   s.harvests=rank-1;
   assert.equal(farm.hasCrop(s,id),false);
   assert.equal(farm.plotAction(s,0,1000,id).ok,false);
   assert.equal(s.coins,100);
   assert.notEqual(farm.guide(s,1000,id).label,"Plant "+farm.CROPS[id].name.toLowerCase());
  }
  s.harvests=rank;
  assert.equal(farm.hasCrop(s,id),true);
  assert.equal(farm.plotAction(s,0,1000,id).ok,true);
  assert.equal(s.plots[0].crop,id);
 }
 const plots=Array(6).fill(null);
 plots[0]={phase:"growing",crop:"blueberry",regrows:1,wateredAt:1000};
 const restored=farm.normalize({version:6,unlocked:6,plots,carrier:2,carried:1,carriedByCrop:{corn:1}});
 assert.equal(restored.plots[0].crop,"blueberry");
 assert.equal(farm.hasCrop(restored,"blueberry"),true);
 assert.equal(farm.hasCrop(restored,"corn"),true);
 assert.equal(farm.hasCrop(restored,"watermelon"),false);
});

test("the original eggplant patch carries over nine beds, both crops, and its ripening deadline",()=>{
 const wateredAt=1700000000000;
 const plots=Array.from({length:9},()=>({phase:"empty"}));
 plots[0]={phase:"ready",remaining:6};
 plots[6]={phase:"ready",remaining:3};
 plots[7]={phase:"growing",wateredAt};
 plots[8]={phase:"planted"};
 const raw={version:5,coins:900,unlocked:9,carrier:4,carried:10,carriedEggplants:15,harvests:20,plots};
 const s=farm.normalize(raw);
 assert.equal(s.version,7);
 assert.equal(s.unlocked,9);
 assert.equal(s.coins,900);
 assert.equal(s.carried,0);
 assert.equal(s.loaded,25);
 assert.deepEqual(s.loadedByCrop,{carrot:10,eggplant:15});
 assert.deepEqual(s.plots.slice(6,9).map(plot=>plot.crop),["eggplant","eggplant","eggplant"]);
 assert.equal(s.plots[0].crop,"carrot");
 assert.equal(s.plots[6].remaining,3);
 assert.deepEqual(s.cropAccess,{eggplant:true});
 assert.deepEqual(farm.normalize(s),s);
 assert.equal(farm.update(s,wateredAt+8499),false);
 assert.equal(farm.update(s,wateredAt+8500),true);
 assert.equal(s.plots[7].phase,"ready");
 assert.equal(farm.expand(s).ok,false);
 for(let index=9;index<12;index++)assert.equal(farm.unlock(s,index).ok,true);
 assert.equal(s.unlocked,12);
 assert.equal(s.coins,520);

 const basket=farm.normalize({...raw,carrier:2,carried:2,carriedEggplants:4});
 assert.equal(basket.loaded,0);
 assert.equal(basket.carried,6);
 assert.deepEqual(basket.carriedByCrop,{carrot:2,eggplant:4});
});

test("typed version 5 expansion saves keep their twelfth bed and distinct cargo",()=>{
 const old={...farm.initial(),version:5,unlocked:12,carrier:4,carried:4,loaded:8,
  carriedByCrop:{corn:4},loadedByCrop:{strawberry:3,blueberry:5}};
 old.plots[11]={phase:"ready",crop:"watermelon",regrows:0,remaining:3,wateredAt:0};
 const s=farm.normalize(old);
 assert.equal(s.version,7);
 assert.equal(s.unlocked,12);
 assert.deepEqual(s.plots[11],old.plots[11]);
 assert.equal(s.carried,4);
 assert.equal(s.loaded,8);
 assert.deepEqual(s.carriedByCrop,old.carriedByCrop);
 assert.deepEqual(s.loadedByCrop,old.loadedByCrop);
 for(const id of Object.keys(farm.CROPS))assert.ok(farm.hasCrop(s,id));
});

test("south crops have distinct seed prices, growth periods, harvests and sale values",()=>{
 for(const [id,crop] of Object.entries(farm.CROPS)){
  if(id==="carrot")continue;
  const s=farm.initial();s.carrier=2;s.unlocked=7;s.coins=300;s.harvests=crop.unlockAt;
  const index=6,wateredAt=1100,ripeAt=wateredAt+farm.growthDuration(id);
  assert.equal(farm.plotAction(s,index,1000,id).spent,crop.seedCost);
  assert.equal(s.coins,300-crop.seedCost);
  assert.equal(s.plots[index].crop,id);
  assert.equal(farm.plotAction(s,index,wateredAt,"carrot").crop,id);
  assert.equal(farm.update(s,ripeAt-1),false);
  assert.equal(farm.update(s,ripeAt),true);
  assert.equal(s.plots[index].remaining,crop.yield);
  assert.equal(farm.guide(s,ripeAt).action,"harvest");
  assert.equal(farm.plotAction(s,index,ripeAt).picked,crop.yield);
  assert.equal(farm.sell(s).earned,crop.unitValue*crop.yield);
  if(crop.regrows){
   assert.equal(s.plots[index].phase,"growing");
   assert.equal(s.plots[index].regrows,0);
   const restored=farm.normalize(s);
   assert.equal(restored.plots[index].crop,id);
   assert.equal(farm.plotAction(restored,index,ripeAt+crop.growthMs).picked,crop.yield);
   assert.equal(restored.plots[index].phase,"empty");
  }else assert.equal(s.plots[index].phase,"empty");
 }
});

test("vehicle load moves mixed crops without paying, then sells only the packed cargo",()=>{
 const plots=Array(8).fill(null);
 plots[0]={phase:"growing",wateredAt:1000};
 plots[6]={phase:"ready",crop:"strawberry",remaining:4};
 plots[7]={phase:"ready",crop:"blueberry",remaining:5};
 const s=farm.normalize({version:5,carrier:3,coins:100,unlocked:8,loaded:6,
  loadedByCrop:{carrot:6},plots});
 assert.equal(farm.carryCapacity(s),6);
 assert.equal(farm.plotAction(s,6,1500).picked,4);
 assert.equal(farm.plotAction(s,7,1500).picked,2);
 assert.equal(s.plots[7].remaining,3);
 assert.equal(farm.harvestSpace(s),0);
 assert.equal(farm.totalProduce(s),12);
 assert.equal(farm.guide(s,1500).action,"load");
 assert.equal(farm.saleValue(s),192);
 assert.equal(farm.sell(s).earned,72);
 assert.equal(s.carried,6);
 const load=farm.loadVehicle(s);
 assert.deepEqual(load.cargo,{strawberry:4,blueberry:2});
 assert.equal(s.coins,172);
 assert.equal(s.carried,0);
 assert.equal(s.loaded,6);
 assert.deepEqual(farm.normalize(s),s);
 assert.equal(farm.sell(s).earned,120);
 assert.equal(s.coins,292);
 assert.equal(farm.sell(s).ok,false);
});

test("a partial parked load prioritizes planting, watering and growing until the vehicle fills",()=>{
 const s=farm.initial();s.carrier=4;s.coins=2;s.carried=6;
 assert.equal(farm.guide(s,1000).action,"load");
 assert.equal(farm.loadVehicle(s).count,6);
 assert.equal(farm.guide(s,1000).action,"plant");
 farm.plotAction(s,0,1000);
 assert.equal(farm.guide(s,1500).action,"water");
 farm.plotAction(s,0,1500);
 assert.equal(farm.guide(s,2000).action,"wait");
 assert.equal(farm.guide(s,8000).action,"harvest");
 farm.plotAction(s,0,8000);
 assert.equal(farm.guide(s,8000).action,"load");
 farm.loadVehicle(s);
 assert.equal(farm.guide(s,8000).action,"sell");
});

test("hired helpers water at arrival and pick into a bounded, persistent mixed crate",()=>{
 const s=farm.initial();s.coins=500;s.harvests=3;s.carrier=3;s.unlocked=6;
 assert.equal(farm.canHire(s,"picker"),false);
 assert.equal(farm.hireWorker(s,"waterer").ok,true);
 assert.equal(s.coins,350);
 assert.equal(farm.hireWorker(s,"waterer").ok,false);
 s.unlocked=7;
 assert.equal(farm.hireWorker(s,"picker").ok,true);
 assert.equal(s.coins,30);
 farm.plotAction(s,0,1000,"strawberry");
 const first=farm.workerTarget(s,"waterer");
 assert.equal(first,0);
 assert.equal(farm.performWorkerJob(s,"waterer",first,1200).action,"water");
 assert.equal(farm.performWorkerJob(s,"waterer",first,1201).ok,false);
 assert.equal(s.plots[0].wateredAt,1200);
 const ripeAt=1200+farm.growthDuration("strawberry");
 assert.equal(farm.workerTarget(s,"picker",ripeAt-1),-1);
 assert.equal(farm.workerTarget(s,"picker",ripeAt),0);
 assert.equal(farm.performWorkerJob(s,"picker",0,ripeAt).picked,4);
 assert.equal(s.plots[0].phase,"growing");
 assert.equal(s.harvests,4);
 assert.equal(s.carried,0);
 assert.equal(farm.workerCargoCount(s),4);

 s.workerCargo.carrot=12;
 s.plots[1]={phase:"ready",crop:"blueberry",regrows:0,wateredAt:0,remaining:5};
 assert.equal(farm.performWorkerJob(s,"picker",1,ripeAt+1).picked,2);
 assert.equal(s.plots[1].remaining,3);
 assert.equal(farm.workerCargoCount(s),farm.WORKER_CAPACITY);
 assert.equal(farm.workerTarget(s,"picker",ripeAt+2),-1);
 assert.equal(farm.performWorkerJob(s,"picker",1,ripeAt+2).ok,false);
 assert.equal(s.coins,18);

 const restored=farm.normalize(s);
 assert.deepEqual(restored.workers,{waterer:true,picker:true});
 assert.deepEqual(restored.workerCargo,{carrot:12,strawberry:4,blueberry:2});
 const collected=farm.collectWorkerCargo(restored);
 assert.equal(collected.count,6);
 assert.equal(collected.remaining,12);
 assert.deepEqual(restored.carriedByCrop,{carrot:6});
 assert.equal(farm.collectWorkerCargo(restored).ok,false);
 farm.loadVehicle(restored);
 assert.equal(farm.collectWorkerCargo(restored).count,6);
 assert.equal(farm.workerCargoCount(restored),6);
 assert.equal(farm.totalProduce(restored),12);
 assert.equal(farm.collectWorkerCargo(restored).ok,false);
});

test("navigation reaches the exact open approach beside a blocked grid point",()=>{
 const start={x:42,y:75},goal={x:107,y:74};
 const blocked=(x,y)=>x>=94&&x<=100&&y>=60&&y<=101;
 const route=farm.searchPath(start,goal,blocked,{step:24,width:200,height:150});
 assert.ok(route.length>1);
 assert.deepEqual(route.at(-1),goal);
 let from=start;
 for(const to of route){
  const steps=Math.ceil(Math.hypot(to.x-from.x,to.y-from.y));
  for(let i=1;i<=steps;i++){
   const fraction=i/steps;
   assert.equal(blocked(from.x+(to.x-from.x)*fraction,from.y+(to.y-from.y)*fraction),false);
  }
  from=to;
 }
});
