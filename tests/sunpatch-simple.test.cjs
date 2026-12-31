const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-simple/core.js");

test("start with one bed, 12 coins, and no free seeds",()=>{
 const s=farm.initial();
 assert.equal(s.version,21);assert.equal(s.coins,12);assert.equal(s.seeds,0);
 assert.equal(s.unlocked,1);assert.equal(farm.SEED_COST,2);
 assert.equal(s.plots.length,48);assert.equal(farm.totalProduce(s),0);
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
 assert.equal(s.harvests,4);assert.equal(s.plots[0].wateredAt,1200);assert.equal(s.version,21);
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
 const starts=[{x:540,y:958},...farm.FIELDS.slice(0,4).map(field=>candidates(farm.PLOTS[field.start])[0])];
 for(const [from,start] of starts.entries()){
  assert.ok(start,"No starting point for "+from);
  for(const [to,bed] of farm.PLOTS.slice(0,24).entries()){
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
  assert.equal(state.version,21);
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

test("crop ranks become available at milestones and each one-time purchase applies to the starter beds",()=>{
 const ranks={carrot:0,strawberry:3,blueberry:6,pineapple:10,corn:14,watermelon:18,sugarcane:26,wheat:32};
 for(const [id,rank] of Object.entries(ranks)){
  const s=farm.initial();s.coins=1000;
  const crop=farm.CROPS[id];
  assert.equal(crop.unlockAt,rank);
  if(rank){
   s.harvests=rank-1;
   assert.equal(farm.cropMilestoneMet(s,id),false);
   assert.equal(farm.hasCrop(s,id),false);
   assert.equal(farm.unlockCrop(s,id).ok,false);
   assert.equal(farm.plotAction(s,0,1000,id).ok,false);
   assert.equal(s.coins,1000);
   assert.notEqual(farm.guide(s,1000,id).label,"Plant "+crop.name.toLowerCase());
   s.harvests=rank;
   assert.equal(farm.cropMilestoneMet(s,id),true);
   assert.equal(farm.hasCrop(s,id),false);
   assert.equal(farm.plotAction(s,0,1000,id).ok,false);
   assert.equal(farm.unlockCrop(s,id).spent,crop.unlockPrice);
   assert.equal(farm.unlockCrop(s,id).ok,false);
   assert.equal(s.coins,1000-crop.unlockPrice);
  }
  assert.equal(farm.hasCrop(s,id),true);
  assert.equal(farm.hasCrop(farm.normalize(s),id),true);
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

test("crop licenses preserve seed money and previously available v7 crops require no payment",()=>{
 const s=farm.initial();s.harvests=3;
 const price=farm.CROPS.strawberry.unlockPrice;
 s.coins=price;
 assert.equal(farm.canUnlockCrop(s,"strawberry"),false);
 assert.equal(farm.unlockCrop(s,"strawberry").ok,false);
 s.coins+=farm.SEED_COST;
 assert.equal(farm.canUnlockCrop(s,"strawberry"),true);
 assert.equal(farm.unlockCrop(s,"strawberry").ok,true);
 assert.equal(s.coins,farm.SEED_COST);

 const old=farm.normalize({version:7,coins:11,unlocked:19,harvests:10,cropAccess:{corn:true}});
 assert.equal(old.unlocked,19);
 assert.equal(old.coins,11);
 assert.deepEqual(old.cropAccess,{strawberry:true,blueberry:true,pineapple:true,corn:true});
 assert.equal(farm.hasCrop(old,"watermelon"),false);
});

test("the original eggplant patch migrates its pineapple replacement without delaying ripening",()=>{
 const wateredAt=1700000000000;
 const plots=Array.from({length:9},()=>({phase:"empty"}));
 plots[0]={phase:"ready",remaining:6};
 plots[6]={phase:"ready",remaining:3};
 plots[7]={phase:"growing",wateredAt};
 plots[8]={phase:"planted"};
 const raw={version:5,coins:900,unlocked:9,carrier:4,carried:10,carriedEggplants:15,harvests:20,plots};
 const s=farm.normalize(raw);
 assert.equal(s.version,21);
 assert.equal(s.unlocked,9);
 assert.equal(s.coins,900);
 assert.equal(s.carried,0);
 assert.equal(s.loaded,25);
 assert.deepEqual(s.loadedByCrop,{carrot:10,pineapple:15});
 assert.deepEqual(s.plots.slice(6,9).map(plot=>plot.crop),["pineapple","pineapple","pineapple"]);
 assert.equal(s.plots[0].crop,"carrot");
 assert.equal(s.plots[6].remaining,3);
 assert.deepEqual(s.cropAccess,{pineapple:true});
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
 assert.deepEqual(basket.carriedByCrop,{carrot:2,pineapple:4});
});

test("typed version 5 expansion saves keep their twelfth bed and distinct cargo",()=>{
 const old={...farm.initial(),version:5,unlocked:12,carrier:4,carried:4,loaded:8,
  carriedByCrop:{corn:4},loadedByCrop:{strawberry:3,blueberry:5}};
 old.plots[11]={phase:"ready",crop:"watermelon",regrows:0,remaining:3,wateredAt:0};
 const s=farm.normalize(old);
 assert.equal(s.version,21);
 assert.equal(s.unlocked,12);
 assert.deepEqual(s.plots[11],old.plots[11]);
 assert.equal(s.carried,4);
 assert.equal(s.loaded,8);
 assert.deepEqual(s.carriedByCrop,old.carriedByCrop);
 assert.deepEqual(s.loadedByCrop,old.loadedByCrop);
 for(const id of ["carrot","strawberry","blueberry","pineapple","corn","watermelon"])assert.ok(farm.hasCrop(s,id));
 assert.equal(farm.hasCrop(s,"sugarcane"),false);
});

test("south crops have distinct seed prices, growth periods, harvests and sale values",()=>{
 for(const [id,crop] of Object.entries(farm.CROPS)){
  if(id==="carrot"||Object.hasOwn(require("../public/games/sunpatch-simple/juicery-core").FRUIT,id))continue;
  const s=farm.initial();s.carrier=2;s.unlocked=7;s.coins=1000;s.harvests=crop.unlockAt;
  assert.ok(farm.unlockCrop(s,id).ok);
  const index=6,wateredAt=1100,ripeAt=wateredAt+farm.growthDuration(id);
  assert.equal(farm.plotAction(s,index,1000,id).spent,crop.seedCost);
  assert.equal(s.coins,1000-crop.unlockPrice-crop.seedCost);
  assert.equal(s.plots[index].crop,id);
  assert.equal(farm.plotAction(s,index,wateredAt,"carrot").crop,id);
  assert.equal(farm.update(s,ripeAt-1),false);
  assert.equal(farm.update(s,ripeAt),true);
  assert.equal(s.plots[index].remaining,crop.yield);
  assert.equal(farm.guide(s,ripeAt).action,"harvest");
  assert.equal(farm.plotAction(s,index,ripeAt).picked,crop.yield);
  assert.equal(farm.sell(s).earned,crop.unitValue*crop.yield);
  if(crop.regrows){
   assert.equal(s.plots[index].phase,"planted");
   assert.equal(s.plots[index].waitingRegrowth,true);
   assert.equal(s.plots[index].regrows,0);
   const restored=farm.normalize(s);
   assert.equal(restored.plots[index].crop,id);
   assert.equal(farm.plotAction(restored,index,ripeAt+1).action,"water");
   assert.equal(farm.plotAction(restored,index,ripeAt+1+crop.growthMs).picked,crop.yield);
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

test("each named field has one hireable worker, charged the first day's wage on hire",()=>{
 const names=["Sunflower Meadow","Clover Grove","Honeybrook Field","Willowbank Field",
  "Golden Acre","Orchard Rise","Millbrook","Sunset Ridge"];
 assert.deepEqual(farm.FIELDS.map(field=>field.name),names);
 assert.equal(new Set(farm.FIELD_WORKERS.map(worker=>worker.name)).size,names.length);
 const s=farm.initial();s.coins=20000;
 assert.equal(farm.fieldWorkerStatus(s,0,1000),"locked");
 assert.equal(farm.hireFieldWorker(s,0,1000).ok,false);
 for(const [index,worker] of farm.FIELD_WORKERS.entries()){
  s.unlocked=worker.unlockAt;
  assert.equal(farm.fieldWorkerStatus(s,index,1000),"available");
  assert.equal(farm.canHireFieldWorker(s,index,1000),true);
  const price=worker.hirePrice+worker.dailyWage,coins=s.coins;
  assert.equal(farm.hireFieldWorker(s,index,1000).spent,price);
  assert.equal(s.coins,coins-price);
  assert.equal(farm.fieldWorkerStatus(s,index,1001),"working");
  assert.equal(farm.hireFieldWorker(s,index,1001).ok,false);
  assert.equal(farm.fieldWorkerStatus(s,index+1,1001),"locked");
 }
 assert.deepEqual(farm.normalize(s),s);
});

test("workers stop at the end of a paid shift until affordable and do not build up back wages",()=>{
 const s=farm.initial();s.coins=500;s.unlocked=7;
 const wage=farm.FIELD_WORKERS[0].dailyWage;
 assert.ok(farm.hireFieldWorker(s,0,1000).ok);
 const deadline=s.fieldWorkers[0].paidUntil;
 assert.equal(deadline,farm.dayEnd(1000));
 assert.equal(farm.payFieldWorkers(s,deadline-1),false);
 s.coins=wage+farm.SEED_COST-1;
 assert.equal(farm.fieldWorkerStatus(s,0,deadline),"unpaid");
 assert.equal(farm.payFieldWorkers(s,deadline),false);
 s.dayClock=deadline;
 assert.equal(farm.fieldWorkerTarget(s,0,deadline),null);
 s.plots[0]={phase:"planted",crop:"carrot"};
 assert.equal(farm.performFieldWorkerAction(s,0,0,deadline).ok,false);
 assert.equal(s.plots[0].phase,"planted");

 const returnDate=deadline+farm.WORKER_DAY_MS*4;
 s.dayClock=returnDate;
 s.coins=wage*10;
 assert.equal(farm.payFieldWorkers(s,returnDate),true);
 assert.equal(s.coins,wage*9);
 assert.equal(s.fieldWorkers[0].paidUntil,farm.dayEnd(returnDate));
 assert.equal(farm.payFieldWorkers(s,returnDate),false);
 assert.deepEqual(farm.fieldWorkerTarget(s,0,returnDate),{index:0,action:"water"});
 assert.equal(farm.dismissFieldWorker(s,0).ok,true);
 assert.equal(farm.fieldWorkerStatus(s,0,returnDate),"available");
 assert.equal(farm.fieldWorkerTarget(s,0,returnDate),null);
 assert.equal(farm.payFieldWorkers(s,farm.dayEnd(returnDate)),false);
});

test("workers water and harvest in their own field, filling only their own persistent crate",()=>{
 const s=farm.initial();s.coins=700;s.harvests=3;s.carrier=3;s.unlocked=8;
 assert.ok(farm.hireFieldWorker(s,0,950).ok);
 assert.ok(farm.hireFieldWorker(s,1,950).ok);
 assert.ok(farm.unlockCrop(s,"strawberry").ok);
 assert.ok(farm.plotAction(s,0,1000,"strawberry").ok);
 assert.ok(farm.plotAction(s,6,1000).ok);
 assert.deepEqual(farm.fieldWorkerTarget(s,0,1100),{index:0,action:"water"});
 assert.deepEqual(farm.fieldWorkerTarget(s,1,1100),{index:6,action:"water"});
 assert.equal(farm.performFieldWorkerAction(s,1,0,1200).ok,false);
 assert.equal(farm.performFieldWorkerAction(s,0,6,1200).ok,false);
 assert.equal(farm.performFieldWorkerAction(s,0,0,1200).action,"water");
 assert.equal(farm.performFieldWorkerAction(s,0,0,1201).ok,false);
 assert.equal(s.plots[0].wateredAt,1200);
 const ripeAt=1200+farm.growthDuration("strawberry");
 assert.equal(farm.fieldWorkerTarget(s,0,ripeAt-1),null);
 assert.deepEqual(farm.fieldWorkerTarget(s,0,ripeAt),{index:0,action:"harvest"});
 assert.equal(farm.performFieldWorkerAction(s,0,0,ripeAt).picked,4);
 assert.equal(s.plots[0].phase,"planted");
 assert.equal(s.harvests,4);
 assert.equal(s.carried,0);
 assert.equal(farm.crateCount(s,0),4);
 assert.equal(farm.crateCount(s,1),0);

 s.crates[0].cargo.carrot=6;
 s.plots[1]={phase:"ready",crop:"blueberry",regrows:0,wateredAt:0,remaining:5};
 assert.equal(farm.performFieldWorkerAction(s,0,1,ripeAt+1).picked,2);
 assert.equal(s.plots[1].remaining,3);
 assert.equal(farm.crateCount(s,0),farm.crateCapacity(s,0));
 assert.deepEqual(farm.fieldWorkerTarget(s,0,ripeAt+2),{index:0,action:"water"});
 assert.equal(farm.performFieldWorkerAction(s,0,1,ripeAt+2).ok,false);
 assert.equal(farm.performFieldWorkerAction(s,0,0,ripeAt+2).action,"water");
 s.plots[2]={phase:"planted",crop:"carrot"};
 assert.deepEqual(farm.fieldWorkerTarget(s,0,ripeAt+2),{index:2,action:"water"});

 const restored=farm.normalize(s);
 assert.deepEqual(restored.crates[0].cargo,{carrot:6,strawberry:4,blueberry:2});
 assert.equal(farm.dismissFieldWorker(restored,0).ok,true);
 assert.equal(farm.collectCrate(restored,1).ok,false);
 const collected=farm.collectCrate(restored,0);
 assert.equal(collected.count,6);
 assert.equal(collected.remaining,6);
 assert.deepEqual(restored.carriedByCrop,{carrot:6});
 assert.equal(farm.collectCrate(restored,0).ok,false);
 farm.loadVehicle(restored);
 assert.equal(farm.collectCrate(restored,0).count,6);
 assert.deepEqual(restored.carriedByCrop,{strawberry:4,blueberry:2});
 assert.equal(farm.crateCount(restored,0),0);
 assert.equal(farm.totalProduce(restored),12);
 assert.equal(farm.collectCrate(restored,0).ok,false);
});

test("crate upgrades are limited to their field and preserve stock, tiers and seed money",()=>{
 const s=farm.initial();s.unlocked=7;
 assert.equal(farm.upgradeCrate(s,2).ok,false);
 assert.equal(farm.nextCrateUpgrade(s,2),null);
 const price=farm.CRATE_TIERS[1].price;
 s.coins=price+farm.SEED_COST-1;
 assert.equal(farm.canUpgradeCrate(s,1),false);
 s.coins+=1;
 s.crates[1].cargo={pineapple:3};
 assert.equal(farm.upgradeCrate(s,1).spent,price);
 assert.equal(s.coins,farm.SEED_COST);
 assert.equal(farm.crateCapacity(s,0),farm.CRATE_TIERS[0].capacity);
 assert.equal(farm.crateCapacity(s,1),farm.CRATE_TIERS[1].capacity);
 assert.equal(farm.crateCount(s,0),0);
 assert.equal(farm.crateCount(s,1),3);
 s.unlocked=48;
 for(const tier of farm.CRATE_TIERS.slice(2)){
  s.coins=tier.price+farm.seedReserve(s);
  assert.equal(farm.upgradeCrate(s,1).capacity,tier.capacity);
  assert.equal(farm.crateCount(s,1),3);
  assert.equal(s.coins,farm.seedReserve(s));
 }
 assert.equal(farm.upgradeCrate(s,1).ok,false);
 assert.deepEqual(farm.normalize(s),s);
});

test("migrate both existing hires, typed crate stock and later unlocked fields from v7",()=>{
 const old={version:7,unlocked:24,coins:11,workers:{waterer:true,picker:true},workerCargo:{carrot:10,corn:8}};
 const migrated=farm.normalize(old,1000);
 assert.equal(migrated.unlocked,24);
 assert.equal(migrated.coins,11);
 assert.equal(farm.fieldWorkerStatus(migrated,0,1000),"working");
 assert.equal(farm.fieldWorkerStatus(migrated,1,1000),"working");
 assert.equal(farm.fieldWorkerStatus(migrated,2,1000),"available");
 assert.equal(farm.payFieldWorkers(migrated,1000),false);
 assert.equal(migrated.crates[0].level,1);
 assert.deepEqual(migrated.crates[0].cargo,{carrot:10,corn:8});
 assert.equal(migrated.crates[1].level,0);
 assert.equal(farm.crateCount(migrated,1),0);
 assert.deepEqual(farm.normalize(migrated,1100),migrated);
});

test("load one field crate straight into a vehicle without moving the basket or charging coins",()=>{
 const s=farm.initial();
 s.unlocked=7;
 s.crates[0].cargo={blueberry:2};
 s.crates[1]={level:1,cargo:{carrot:8,pineapple:12,watermelon:4}};
 assert.equal(farm.crateLoadAmount(s,1),0);
 assert.equal(farm.loadCrateIntoVehicle(s,1).ok,false);
 s.carrier=4;
 s.loaded=16;
 s.loadedByCrop={corn:16};
 s.carried=5;
 s.carriedByCrop={strawberry:5};
 const coins=s.coins;
 assert.equal(farm.loadCrateIntoVehicle(s,2).ok,false);
 assert.equal(farm.crateLoadAmount(s,1),15);
 const result=farm.loadCrateIntoVehicle(s,1);
 assert.equal(result.ok,true);
 assert.equal(result.action,"loadCrate");
 assert.equal(result.field,1);
 assert.equal(result.count,15);
 assert.equal(result.loaded,31);
 assert.equal(result.remaining,9);
 assert.deepEqual(result.cargo,{carrot:8,pineapple:7});
 assert.deepEqual(s.loadedByCrop,{carrot:8,pineapple:7,corn:16});
 assert.deepEqual(s.carriedByCrop,{strawberry:5});
 assert.equal(s.carried,5);
 assert.deepEqual(s.crates[1].cargo,{pineapple:5,watermelon:4});
 assert.deepEqual(s.crates[0].cargo,{blueberry:2});
 assert.equal(farm.totalProduce(s),farm.capacity(s));
 assert.equal(farm.crateLoadAmount(s,1),0);
 assert.equal(farm.loadCrateIntoVehicle(s,1).ok,false);
 assert.equal(s.coins,coins);

 const withWheelbarrow=farm.initial();
 withWheelbarrow.carrier=3;withWheelbarrow.ownedCarriers=[0,1,2,3];
 withWheelbarrow.crates[0]={level:1,cargo:{blueberry:6,pineapple:7}};
 const wheelbarrowLoad=farm.loadCrateIntoVehicle(withWheelbarrow,0);
 assert.equal(wheelbarrowLoad.count,12);
 assert.deepEqual(withWheelbarrow.loadedByCrop,{blueberry:6,pineapple:6});
 assert.deepEqual(withWheelbarrow.crates[0].cargo,{pineapple:1});
 assert.deepEqual(farm.normalize(withWheelbarrow),withWheelbarrow);
});

test("the hauler requires a vehicle and a paid shift, and can be dismissed",()=>{
 const s=farm.initial();
 const wage=farm.HAULER.dailyWage,price=farm.HAULER.hirePrice+wage;
 s.coins=price+farm.SEED_COST;
 s.carrier=3;
 assert.equal(farm.haulerStatus(s,1000),"locked");
 assert.equal(farm.hireHauler(s,1000).ok,false);
 s.unlocked=6;
 s.carrier=2;
 assert.equal(farm.haulerStatus(s,1000),"locked");
 s.carrier=3;
 s.coins--;
 assert.equal(farm.haulerStatus(s,1000),"available");
 assert.equal(farm.canHireHauler(s,1000),false);
 assert.equal(farm.hireHauler(s,1000).ok,false);
 s.coins++;
 assert.equal(farm.hireHauler(s,1000).spent,price);
 assert.equal(s.coins,farm.SEED_COST);
 assert.equal(farm.hireHauler(s,1000).ok,false);
 const until=farm.dayEnd(1000);
 assert.equal(farm.haulerStatus(s,until-1),"offshift");
 assert.equal(farm.payHauler(s,until-1),false);
 assert.equal(farm.haulerStatus(s,until),"unpaid");
 assert.equal(farm.payHauler(s,until),false);
 const returnDate=until+9*farm.WORKER_DAY_MS;
 s.coins=wage+farm.SEED_COST;
 assert.equal(farm.payHauler(s,returnDate),true);
 assert.equal(s.coins,farm.SEED_COST);
 assert.equal(farm.payHauler(s,returnDate),false);
 assert.deepEqual(s.hauler,{hired:true,paidUntil:farm.dayEnd(returnDate)});
 s.ownedCarriers=[0,1,2,3];
 assert.deepEqual(farm.normalize(s,returnDate),s);
 assert.equal(farm.dismissHauler(s).ok,true);
 s.coins=price;
 assert.equal(farm.payHauler(s,farm.dayEnd(returnDate)),false);
 assert.equal(farm.haulerStatus(s,returnDate),"available");
 assert.equal(s.coins,price);
});

test("v8 migration preserves crew, crates and paid crop access without buying new services",()=>{
 const old={...farm.initial(),version:8,carrier:4,unlocked:19,coins:80,harvests:20,
  cropAccess:{strawberry:true}};
 old.fieldWorkers[1]={hired:true,paidUntil:12345000};
 old.crates[1]={level:1,cargo:{eggplant:7,strawberry:3}};
 old.plots[7]={phase:"planted",crop:"strawberry",regrows:1,wateredAt:0,remaining:0};
 const migrated=farm.normalize(old,1000);
 assert.equal(migrated.version,21);
 assert.equal(migrated.coins,old.coins);
 assert.deepEqual(migrated.hauler,{hired:false,paidUntil:0});
 assert.deepEqual(migrated.fieldWorkers[1],{hired:true,paidUntil:farm.WORKER_DAY_MS});
 assert.deepEqual(migrated.crates[1],{level:1,cargo:{pineapple:7,strawberry:3}});
 assert.deepEqual(migrated.cropAccess,{strawberry:true});
 assert.deepEqual(migrated.plots[7],old.plots[7]);
});

test("v9 market and hauler migrate without receiving an unearned sugarcane license",t=>{
 const previous=globalThis.SunpatchMarket;
 const market=require("../public/games/sunpatch-simple/market-core.js");
 t.after(()=>{globalThis.SunpatchMarket=previous;});
 const old={...farm.initial(),version:9,unlocked:13,carrier:4,harvests:40,trailers:3};
 old.hauler={hired:true,paidUntil:4321000};
 old.market.stock={blueberry:29};
 old.market.worker={hired:true,paidUntil:4324000};
 const migrated=farm.normalize(old,1000);
 assert.equal(migrated.version,21);
 assert.deepEqual(migrated.market,{...market.normalize(old.market),worker:{hired:true,paidUntil:farm.WORKER_DAY_MS}});
 assert.deepEqual(migrated.hauler,{hired:true,paidUntil:farm.WORKER_DAY_MS});
 assert.equal(migrated.trailers,0);
 assert.deepEqual(migrated.irrigation,Array(farm.FIELDS.length).fill(0));
 assert.ok(migrated.planters.every(planter=>!planter.hired));
 assert.equal(farm.cropMilestoneMet(migrated,"sugarcane"),true);
 assert.equal(farm.hasCrop(migrated,"sugarcane"),false);
 assert.equal(farm.hasCrop(farm.normalize({...old,version:7}),"sugarcane"),false);
 const wheat=farm.plotAction(migrated,0,1000,"wheat");
 assert.equal(wheat.ok,false);
 assert.equal(migrated.plots[0].phase,"empty");
});

test("each irrigation upgrade only speeds crops in the purchased field and survives a reload",()=>{
 const s=farm.initial();s.unlocked=8;s.harvests=30;s.coins=10000;
 const opened=farm.IRRIGATION[1];
 assert.equal(farm.growthDuration("carrot",s,1),farm.GROW_MS);
 assert.equal(farm.upgradeIrrigation(s,2).ok,false);
 const before=s.coins;
 assert.equal(farm.upgradeIrrigation(s,1).spent,opened.price);
 assert.equal(s.coins,before-opened.price);
 assert.equal(farm.irrigationTier(s,0),farm.IRRIGATION[0]);
 assert.equal(farm.irrigationTier(s,1),opened);
 farm.plotAction(s,0,5000);
 farm.plotAction(s,6,5000);
 farm.plotAction(s,0,6000);
 farm.plotAction(s,6,6000);
 const fast=6000+farm.growthDuration("carrot",s,1);
 assert.equal(farm.update(s,fast-1),false);
 assert.equal(farm.update(s,fast),true);
 assert.equal(s.plots[6].phase,"ready");
 assert.equal(s.plots[0].phase,"growing");
 assert.equal(farm.update(s,6000+farm.GROW_MS),true);
 assert.equal(farm.upgradeIrrigation(s,1).level,2);
 assert.equal(farm.upgradeIrrigation(s,1).level,3);
 assert.equal(farm.upgradeIrrigation(s,1).ok,false);
 assert.deepEqual(farm.normalize(s).irrigation,[0,3,0,0,0,0,0,0]);
});

test("the three original tractor trailers increase usable load without changing the basket or crop identities",()=>{
 const s=farm.initial();s.unlocked=8;s.coins=22000;s.carrier=3;
 assert.equal(farm.buyTrailer(s).ok,false);
 assert.equal(farm.capacity(s),12);
 s.carrier=4;s.loaded=32;s.loadedByCrop={blueberry:32};
 const before=s.coins;
 const capacities=[54,78,108],original=farm.TRAILERS.slice(0,3);
 for(const [index,trailer] of original.entries()){
  assert.equal(farm.nextTrailer(s),trailer);
  assert.equal(farm.buyTrailer(s).capacity,capacities[index]);
  assert.equal(farm.carryCapacity(s),6);
  assert.deepEqual(s.loadedByCrop,{blueberry:32});
 }
 assert.equal(s.coins,before-original.reduce((sum,trailer)=>sum+trailer.price,0));
 assert.equal(farm.buyTrailer(s).ok,false);
 s.crates[0]={level:3,cargo:{blueberry:48,sugarcane:16}};
 s.crates[1]={level:0,cargo:{carrot:12}};
 assert.equal(farm.loadCrateIntoVehicle(s,0).count,64);
 assert.equal(farm.loadCrateIntoVehicle(s,1).count,12);
 assert.equal(farm.totalProduce(s),108);
 const reloaded=farm.normalize(s);
 assert.equal(farm.capacity(reloaded),108);
 assert.deepEqual(reloaded.loadedByCrop,{carrot:12,blueberry:80,sugarcane:16});
 assert.equal(farm.sell(reloaded).earned,12*farm.HARVEST_VALUE+80*farm.CROPS.blueberry.unitValue+16*farm.CROPS.sugarcane.unitValue);
 const reserved=farm.initial();reserved.carrier=4;reserved.coins=farm.TRAILERS[0].price;
 assert.equal(farm.canBuyTrailer(reserved),false);
});

test("planters rotate up to three unlocked crops in their own field, buy seeds and require wages",()=>{
 const s=farm.initial();s.unlocked=9;s.harvests=17;s.coins=1500;
 s.cropAccess={strawberry:true,blueberry:true,corn:true};
 const field=0,now=10000,fee=farm.PLANTERS[field].hirePrice+farm.PLANTERS[field].dailyWage;
 assert.equal(farm.hirePlanter(s,field,now).spent,fee);
 assert.equal(farm.hirePlanter(s,2,now).ok,false);
 assert.equal(farm.assignPlanter(s,field,["carrot","strawberry","blueberry","corn"]).ok,false);
 assert.equal(farm.assignPlanter(s,field,["carrot","pineapple"]).ok,false);
 assert.equal(farm.assignPlanter(s,field,["carrot","carrot"]).ok,false);
 const crops=["carrot","strawberry","blueberry"];
 assert.equal(farm.assignPlanter(s,field,crops).ok,true);
 const cash=s.coins;
 assert.equal(farm.performPlanterAction(s,field,6,now).ok,false);
 for(const [index,crop] of [...crops,"carrot"].entries()){
  assert.deepEqual(farm.planterTarget(s,field,now),{index,action:"plant",crop});
  assert.equal(farm.performPlanterAction(s,field,index,now).spent,farm.CROPS[crop].seedCost);
 }
 assert.equal(s.coins,cash-(2*farm.SEED_COST+farm.CROPS.strawberry.seedCost+farm.CROPS.blueberry.seedCost));
 assert.deepEqual(s.plots.slice(0,4).map(plot=>plot.crop),[...crops,"carrot"]);
 assert.ok(s.plots.every((plot,index)=>index<4||plot.phase==="empty"));
 assert.equal(farm.performPlanterAction(s,field,0,now).ok,false);
 assert.deepEqual(farm.normalize(s,now).planters,s.planters);
 s.coins=farm.SEED_COST-1;
 assert.equal(farm.planterTarget(s,field,now),null);
 s.coins=farm.SEED_COST;
 assert.equal(farm.planterTarget(s,field,now).crop,"carrot");
 assert.equal(farm.performPlanterAction(s,field,4,now).crop,"carrot");
 assert.equal(s.coins,0);
 const renewAt=now+farm.WORKER_DAY_MS;
 assert.equal(farm.planterStatus(s,field,renewAt),"unpaid");
 assert.equal(farm.payPlanters(s,renewAt),false);
 s.coins+=farm.PLANTERS[field].dailyWage;
 assert.equal(farm.payPlanters(s,renewAt),true);
 assert.equal(farm.planterStatus(s,field,renewAt),"working");
 assert.equal(farm.payPlanters(s,renewAt),false);
 assert.equal(farm.dismissPlanter(s,field).ok,true);
 assert.equal(farm.planterTarget(s,field,renewAt),null);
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

test("farmhouse relief capacity is additive and wages stay separate from expenses",()=>{
 const s=farm.initial(),now=1000,day=farm.ledgerDay(s);
 s.unlocked=18;s.coins=30000;
 assert.equal(farm.hireRelief(s,0,now).ok,false);
 assert.ok(farm.upgradeHouse(s).ok);
 assert.ok(farm.hireRelief(s,0,now).ok);
 assert.ok(farm.hireRelief(s,1,now).ok);
 assert.equal(farm.hireRelief(s,2,now).ok,false);
 assert.ok(farm.plotAction(s,0,now).ok);
 assert.ok(farm.performFieldWorkerAction(s,0,0,now,true).ok);
 assert.equal(farm.performFieldWorkerAction(s,2,0,now,true).ok,false);
 assert.deepEqual(s.ledger[day],{revenue:0,wages:2*farm.RELIEF.dailyWage,expenses:4800+2*780+2,
  capital:4800,variable:2*780+2,fixed:2*farm.RELIEF.dailyWage});
 const loaded=farm.normalize(JSON.parse(JSON.stringify(s)),now);
 assert.deepEqual(loaded.ledger,s.ledger);
 assert.equal(farm.reliefStatus(loaded,0,now),"working");
 assert.ok(farm.dismissRelief(loaded,0).ok);
 assert.ok(farm.hireRelief(loaded,2,now).ok);
});

test("v11 migration preserves progress while replacing eggplant across crops, inventories, staff and orders",t=>{
 const previousMarket=globalThis.SunpatchMarket;
 globalThis.SunpatchMarket=require("../public/games/sunpatch-simple/market-core.js");
 t.after(()=>{globalThis.SunpatchMarket=previousMarket;});
 const old={...farm.initial(),version:11,unlocked:24,harvests:70,coins:45678,carrier:4,trailers:3,
  carried:4,loaded:25,carriedByCrop:{eggplant:4},loadedByCrop:{carrot:8,eggplant:17},
  cropAccess:{eggplant:true,sugarcane:true},farmhouse:2,
  ledger:{"2026-11-01":{revenue:100,wages:54,expenses:11}}};
 old.market.stock={carrot:3,eggplant:16};
 Object.assign(old.market.orders[0],{items:{eggplant:2},dueAt:80000});
 old.fieldWorkers[3]={hired:true,paidUntil:100000};
 old.planters[3]={hired:true,paidUntil:100000,crops:["eggplant","sugarcane"],cursor:1};
 old.relief[3]={hired:true,paidUntil:100000};
 old.crates[3]={level:1,cargo:{eggplant:8}};
 old.irrigation[3]=2;
 old.plots[23]={phase:"growing",crop:"eggplant",regrows:0,wateredAt:2000,remaining:0};
 const migrated=farm.normalize(old,1000);
 for(const key of ["unlocked","coins","harvests","trailers","ledger","irrigation"]){
  assert.deepEqual(migrated[key],old[key]);
 }
 assert.equal(migrated.version,21);
 assert.deepEqual(migrated.planters[3],{...old.planters[3],bedCursor:0,paidUntil:farm.WORKER_DAY_MS,crops:["pineapple","sugarcane"]});
  assert.equal(migrated.fieldWorkers[3].paidUntil,farm.WORKER_DAY_MS);
  assert.equal(migrated.relief[3].paidUntil,farm.WORKER_DAY_MS);
 assert.deepEqual(migrated.cropAccess,{pineapple:true,sugarcane:true});
 assert.equal(farm.hasCrop(migrated,"eggplant"),false);
 assert.deepEqual(migrated.carriedByCrop,{pineapple:4});
 assert.deepEqual(migrated.loadedByCrop,{carrot:8,pineapple:17});
 assert.deepEqual(migrated.crates[3],{level:1,cargo:{pineapple:8}});
 assert.equal(migrated.plots[23].crop,"pineapple");
 assert.equal(migrated.plots[23].wateredAt,old.plots[23].wateredAt);
 assert.equal(migrated.plots[23].cycle.yield,4);
 assert.deepEqual(migrated.market.stock,{carrot:3,pineapple:16});
 assert.deepEqual(migrated.market.orders[0].items,{pineapple:2});
 assert.equal(migrated.market.orders[0].reward,63);
 assert.equal(migrated.market.orders[0].dueAt,80000);
 assert.deepEqual(farm.normalize(migrated,1000),migrated);
});

test("premium fields unlock in order through bed 48 and workers can grow and sell wheat on the last field",()=>{
 const s=farm.initial();
 s.coins=200000;s.harvests=70;s.unlocked=24;s.carrier=4;
 assert.equal(farm.expand(s,7).ok,false);
 for(const field of farm.FIELDS.slice(4)){
  const index=field.start/farm.STARTER_TOTAL,before=s.coins;
  assert.equal(farm.nextCost(s),null);
  assert.equal(farm.fieldOpened(s,index),false);
  assert.equal(farm.expand(s,index).field,index);
  assert.equal(s.coins,before-field.price);
  assert.equal(farm.fieldOpened(s,index),true);
  for(let i=field.start+1;i<field.start+farm.STARTER_TOTAL;i++)assert.ok(farm.unlock(s,i).ok);
 }
 assert.equal(s.unlocked,48);
 assert.equal(farm.expand(s).ok,false);
 assert.deepEqual(farm.PLOTS[47],{x:4900,y:1210});
 assert.ok(farm.unlockCrop(s,"wheat").ok);
 assert.ok(farm.hirePlanter(s,7,1000).ok);
 assert.ok(farm.hireFieldWorker(s,7,1000).ok);
 assert.ok(farm.assignPlanter(s,7,["wheat"]).ok);
 assert.ok(farm.upgradeIrrigation(s,7).ok);
 assert.equal(farm.planterTarget(s,7,1100).index,42);
 assert.equal(farm.performPlanterAction(s,7,42,1100).spent,farm.CROPS.wheat.seedCost);
 assert.equal(farm.fieldWorkerTarget(s,7,1200).group,true);
 assert.equal(farm.performFieldWorkerAction(s,7,42,1200).count,1);
 assert.equal(farm.performFieldWorkerAction(s,6,42,1200).ok,false);
 const ripe=1200+farm.growthDuration("wheat",s,7);
 assert.equal(farm.performFieldWorkerAction(s,7,42,ripe).picked,6);
 assert.deepEqual(s.crates[7].cargo,{wheat:6});
 assert.deepEqual(farm.loadCrateIntoVehicle(s,7).cargo,{wheat:6});
 assert.equal(farm.sell(s).earned,6*farm.CROPS.wheat.unitValue);
 s.ownedCarriers=[0,1,2,3,4];
 assert.deepEqual(farm.normalize(s,ripe),s);
});

test("estate housing counts specialized staff and relief hands in the same capacity",()=>{
 const s=farm.initial(),now=Date.now();
 s.unlocked=36;s.coins=100000;s.farmhouse=2;
 assert.ok(farm.hireRelief(s,0,now).ok);
 assert.ok(farm.hireRelief(s,1,now).ok);
 assert.equal(farm.housingCapacity(s),4);
 s.bakery={staff:{baker:{hired:true},miller:{hired:true},coopCare:{hired:false}}};
 assert.equal(farm.housingUsed(s),4);
 assert.equal(farm.hireRelief(s,2,now).ok,false);
 assert.ok(farm.upgradeHouse(s).ok);
 assert.equal(farm.housingCapacity(s),8);
 assert.ok(farm.hireRelief(s,2,now).ok);
 assert.equal(farm.housingUsed(s),5);
});

test("farmhouse upgrades keep their prices, farm-bed gates and equipment service milestones",()=>{
 const s=farm.initial();
 s.coins=1000000;
 s.operations.equipment.house={wear:35};
 const capacities=[2,4,8,16,32,64],prices=[4800,9700,14800,34500,48000,72500],requirements=[12,18,24,36,42,48];
 for(let i=0;i<capacities.length;i++){
  const before=s.coins;
  s.unlocked=requirements[i]-1;
  assert.deepEqual(farm.upgradeHouse(s),{ok:false,message:`Requires ${requirements[i]} farm beds opened.`});
  assert.equal(s.coins,before);
  s.unlocked=requirements[i];
  assert.ok(farm.upgradeHouse(s).ok);
  assert.equal(s.coins,before-prices[i]);
  assert.equal(farm.housingCapacity(s),capacities[i]);
  assert.equal(s.operations.equipment.house.wear,i<4?35:0);
 }
});
