const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-simple/core.js");

test("start with one bed, 12 coins, and no free seeds",()=>{
 const s=farm.initial();
 assert.equal(s.version,4);assert.equal(s.coins,12);assert.equal(s.seeds,0);
 assert.equal(s.unlocked,1);assert.equal(farm.SEED_COST,2);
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
 assert.equal(s.harvests,4);assert.equal(s.plots[0].wateredAt,1200);assert.equal(s.version,4);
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
 const blocked=(x,y)=>x<35||x>1365||y<90||y>1052||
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
 const starts=[{x:540,y:958},...farm.PLOTS.map(p=>candidates(p)[0])];
 for(const [from,start] of starts.entries()){
  assert.ok(start,"No starting point for "+from);
  for(const [to,bed] of farm.PLOTS.entries()){
   const reachable=candidates(bed).some(q=>
    !!farm.searchPath(start,q,blocked,{step:24,width:1400,height:1080}));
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
 const tiers=[["Small basket",3,20],["Large basket",6,45],["Wheelbarrow",12,100],["Tractor",36,340]];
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
test("version 3 transport upgrades keep owned capacity and valid cargo",()=>{
 for(const [oldTier,load] of [[3,12],[4,20],[5,36]]){
  const old={version:3,carrier:oldTier,carried:load,coins:73,unlocked:6,harvests:21,
   plots:[{phase:"ready",remaining:7}]};
  const state=farm.normalize(old);
  assert.equal(state.version,4);
  assert.equal(state.carrier,Math.min(oldTier,4));
  assert.ok(farm.capacity(state)>=load);
  assert.equal(state.carried,load);
  assert.equal(state.coins,73);
  assert.equal(state.unlocked,6);
  assert.equal(state.harvests,21);
  assert.equal(state.plots[0].remaining,7);
  assert.deepEqual(farm.normalize(state),state);
 }
 assert.equal(farm.normalize({version:3,carrier:4,carried:21}).carried,0);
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
 assert.equal(s.coins,20);assert.equal(farm.capacity(s),3);
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);
 assert.equal(farm.plotAction(s,0,9000).picked,3);
 assert.equal(s.carried,3);assert.equal(s.plots[0].phase,"empty");
 assert.equal(farm.sell(s).earned,36);assert.equal(s.carried,0);
});

test("the next step guides the first sale into a basket upgrade",()=>{
 const s=farm.initial();
 assert.equal(farm.guide(s,1000).action,"plant");
 farm.plotAction(s,0,1000);
 assert.equal(farm.guide(s,1500).action,"water");
 farm.plotAction(s,0,2000);
 assert.equal(farm.guide(s,3000).action,"wait");
 assert.equal(farm.guide(s,8500).action,"harvest");
 assert.equal(s.plots[0].phase,"growing");
 farm.plotAction(s,0,8500);
 assert.equal(farm.guide(s,8500).action,"sell");
 farm.sell(s);
 assert.equal(farm.guide(s,9000).action,"upgrade");
 farm.upgrade(s);
 assert.equal(farm.guide(s,9000).action,"harvest");
 farm.plotAction(s,0,9000);
 assert.equal(s.carried,2);
 assert.equal(farm.guide(s,9000).action,"sell");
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
