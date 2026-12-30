const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const lane=rules.neighborhood;
const unit=lane.HOMES.find(home=>home.id==="cottage").price;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:500000});farm.neighborhood.open=true;
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
const snapshot=farm=>JSON.stringify([farm.coins,farm.ledger,farm.neighborhood.homes,farm.neighborhood.homePlots]);

for(const qty of [1,5,20])test("construct "+qty+" distinct homes for the exact cost and restore them",()=>{
 const farm=estate(),gold=farm.coins;
 const result=lane.constructHomes(farm,"cottage",qty);
 assert.ok(result.ok,result.message);
 assert.equal(result.count,qty);
 assert.equal(result.cost,qty*unit);
 assert.equal(farm.coins,gold-qty*unit);
 assert.equal(Object.values(farm.ledger).reduce((sum,day)=>sum+day.expenses,0),qty*unit);
 assert.equal(lane.builtHomes(farm).length,qty);
 assert.ok(lane.builtHomes(farm).every(home=>home.tier===1));
 const plots=Object.values(farm.neighborhood.homePlots);
 assert.equal(plots.length,qty-1);
 assert.equal(new Set(plots).size,qty-1);
 const before=snapshot(farm);
 assert.equal(lane.constructHomes(farm,"cottage",qty).ok,false);
 assert.equal(snapshot(farm),before);
 const saved=reload(farm);
 assert.equal(saved.coins,farm.coins);
 assert.deepEqual(saved.neighborhood.homePlots,farm.neighborhood.homePlots);
 assert.deepEqual(lane.builtHomes(saved),lane.builtHomes(farm));
});

test("insufficient funds and invalid quantities leave gold, properties and lots untouched",()=>{
 const poor=estate();poor.coins=unit*20-1;
 const before=snapshot(poor);
 assert.match(lane.constructHomes(poor,"cottage",20).message,/more gold/);
 assert.equal(snapshot(poor),before);
 const farm=estate();assert.ok(lane.constructHomes(farm,"cottage",20).ok);
 const full=snapshot(farm);
 assert.match(lane.constructHomes(farm,"cottage:21",101).message,/whole construction quantity/);
 assert.match(lane.constructHomes(farm,"cottage:21",2.5).message,/whole construction quantity/);
 assert.equal(snapshot(farm),full);
});

test("legacy numbered properties receive separate map lots and remain selectable after reload",()=>{
 const farm=estate();assert.ok(lane.constructHomes(farm,"cottage",32).ok);
 delete farm.neighborhood.homePlots;
 const saved=reload(farm);
 const build=()=>{
  const node=new Proxy({},{get:()=>()=>node});return node;
 };
 const scene={add:{graphics:build,image:build,rectangle:build,text:build},
  stampScenery(depth,left,top,width,height,paint){paint(build());return build();}};
 const window={SunpatchSimple:rules,SunpatchRoadSurfaces:{create:()=>({image:build(),repaint(){}})}};
 const source=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/neighborhood-scene.js"),"utf8");
 vm.runInNewContext(source,{window});
 const map=window.SunpatchNeighborhoodScene.create(scene);
 map.update(saved);
 assert.equal(lane.builtHomes(saved).length,32);
 for(const [id,slot] of Object.entries(saved.neighborhood.homePlots)){
  const {x,y}=lane.homePlot(slot);
  assert.equal(map.hit(x,y).id,id);
  assert.equal(map.blocked(saved,x,y-5),true);
  assert.equal(map.blocked(saved,x,y+58),false);
 }
});
