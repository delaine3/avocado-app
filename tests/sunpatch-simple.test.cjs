const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-simple/core.js");

test("a new farm has one unlocked bed and five seeds",()=>{
 const s=farm.initial();
 assert.equal(s.coins,0);assert.equal(s.seeds,5);assert.equal(s.unlocked,1);
 assert.equal(s.plots.filter(p=>p.phase==="empty").length,6);
});
test("required plant -> water -> grow -> harvest earns coins and replaces one seed",()=>{
 const s=farm.initial();
 assert.equal(farm.plotAction(s,0,1000).action,"plant");
 assert.equal(s.seeds,4);
 assert.equal(farm.plotAction(s,0,2000).action,"water");
 assert.equal(farm.plotAction(s,0,6500).ok,false);
 assert.equal(farm.plotAction(s,0,8600).action,"harvest");
 assert.equal(s.coins,12);
 assert.equal(s.seeds,5);
 assert.equal(s.plots[0].phase,"empty");
});
test("second plot costs eight coins and requires one previous harvest",()=>{
 const s=farm.initial();
 assert.equal(farm.plotAction(s,1,1000).ok,false);
 assert.equal(farm.unlock(s,1).ok,false);
 farm.plotAction(s,0,1000);farm.plotAction(s,0,2000);farm.plotAction(s,0,9000);
 assert.equal(farm.unlock(s,1).ok,true);
 assert.equal(s.unlocked,2);assert.equal(s.coins,4);
 assert.equal(farm.plotAction(s,1,10000).ok,true);
});
test("plots unlock sequentially, never all at once",()=>{
 const s=farm.initial();s.coins=200;
 assert.equal(farm.unlock(s,3).ok,false);
 for(let i=1;i<6;i++)assert.equal(farm.unlock(s,i).ok,true);
 assert.equal(s.unlocked,6);assert.equal(s.coins,79);
 assert.equal(farm.unlock(s,6).ok,false);
});
test("zero-seed farm recovers without needing an opaque market",()=>{
 const s=farm.initial();s.seeds=0;
 assert.equal(farm.rescue(s),true);assert.equal(s.seeds,2);
 assert.equal(farm.rescue(s),false);
});
test("small farm progress persists without reading or writing the former game",()=>{
 const s=farm.initial();
 s.coins=21;s.unlocked=3;s.seeds=2;
 s.plots[0]={phase:"growing",wateredAt:1234};
 const loaded=farm.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(loaded.coins,21);assert.equal(loaded.unlocked,3);
 assert.equal(loaded.plots[0].wateredAt,1234);
});
test("no action at locked garden beds",()=>{
 const s=farm.initial();
 assert.equal(farm.plotAction(s,5).ok,false);
 assert.equal(s.plots[5].phase,"empty");
});
test("farmer directions depend only on movement vector",()=>{
 assert.equal(farm.facing(0,-10),"back");
 assert.equal(farm.facing(0,10),"front");
 assert.equal(farm.facing(10,0),"side");
 assert.equal(farm.facing(-10,0),"side");
 assert.equal(farm.facing(0,0,"back"),"back");
});
test("walking reaches every garden bed from spawn without crossing obstacles",()=>{
 const trees=[[90,220,1.05],[280,180,1.04],[455,185,1.10],
 [655,170,1.12],[830,175,1.05],[1040,150,1.10],[1310,200,1.04],
 [145,955,1.16],[1325,905,1.03]];
 const blocked=(x,y)=>x<35||x>1365||y<90||y>1052||
 (x>138&&x<433&&y>400&&y<509)||
 (x>1020&&x<1325&&y>392&&y<495)||
 Math.hypot((x-190)/1.1,y-791)<103||
 trees.some(([tx,ty,z])=>Math.hypot(x-tx,y-ty)<26*z)||
 farm.PLOTS.some(p=>Math.abs(x-p.x)<81&&Math.abs(y-p.y)<41);
 const ends=p=>[{x:p.x,y:p.y+92},{x:p.x-124,y:p.y+5},
 {x:p.x+124,y:p.y+5},{x:p.x,y:p.y-96},
 {x:p.x-116,y:p.y-71},{x:p.x+116,y:p.y-71}];
 for(const bed of farm.PLOTS){
  const path=ends(bed).filter(p=>!blocked(p.x,p.y))
    .map(p=>farm.searchPath({x:540,y:958},p,blocked,{step:24,width:1400,height:1080}))
    .find(p=>p!==null);
  assert.ok(path,"No path to "+bed.x+", "+bed.y);
  let prev={x:540,y:958};
  for(const step of path){
   const n=Math.max(1,Math.ceil(Math.hypot(step.x-prev.x,step.y-prev.y)/3));
   for(let i=1;i<=n;i++){
    const t=i/n;
    assert.equal(blocked(prev.x+(step.x-prev.x)*t,prev.y+(step.y-prev.y)*t),false);
   }
   prev=step;
  }
 }
});
