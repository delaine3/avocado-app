const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const catalog=require("../public/games/sunpatch-simple/juicery-core");
const {juicery:press,production,operations:ops}=rules;
const restore=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(level=1){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:650,coins:2500000,farmhouse:6,carrier:4,ownedCarriers:[0,1,2,3,4]});
 farm.bakery.level=5;farm.market.tier=2;
 for(let i=0;i<level;i++)assert.ok(press.upgrade(farm).ok);
 return farm;
}
function supply(farm,id,grade="standard"){
 for(const [crop,qty] of Object.entries(press.plan(farm,id).inputs)){
  farm.market.stock[crop]=(farm.market.stock[crop]||0)+qty;
  production.add(farm,"market",crop,{[grade]:qty});
  const result=production.transferLivestock(farm,crop,"market","juice-intake",qty,true);
  assert.ok(result.ok,result.message);
 }
}
function solve(farm){
 const run=farm.juicery.run;
 const guide=catalog.board(run.seed,run.marks.length,run.capacity,2);
 for(const [from,to] of guide.path)assert.ok(press.move(farm,from,to).ok);
 assert.equal(press.status(run),"solved");
}
test("late fruit licences charge their real price and gate seed planting behind land and harvest progress",()=>{
 for(const [id,fruit] of Object.entries(catalog.FRUIT)){
  const farm=estate(0),coins=farm.coins;
  farm.unlocked=47;
  assert.equal(rules.unlockCrop(farm,id).ok,false);
  farm.unlocked=48;farm.harvests=fruit.unlockAt-1;
  assert.equal(rules.plantingEligibility(farm,0,id).ok,false);
  assert.equal(rules.unlockCrop(farm,id).ok,false);
  farm.harvests++;
  assert.ok(rules.unlockCrop(farm,id).ok);
  assert.equal(farm.coins,coins-fruit.unlockPrice);
  assert.equal(rules.plotAction(farm,0,1000,id).spent,fruit.seedCost);
  assert.equal(restore(farm).plots[0].crop,id);
 }
});
test("orchard categories rotate through six crops with exclusions and preserve legacy field plans",()=>{
 const farm=estate(0);farm.cultivation[0]=2;
 for(const id of Object.keys(catalog.FRUIT))assert.ok(rules.unlockCrop(farm,id).ok);
 assert.ok(rules.specialize(farm,0,"orchard").ok);
 assert.ok(rules.hirePlanter(farm,0).ok);
 const fruit=Object.keys(catalog.FRUIT);
 while(rules.planterCapacity(farm,0)<6)assert.ok(rules.buyPlanterSlot(farm,0).ok);
 assert.ok(rules.assignPlanter(farm,0,fruit.slice(0,6)).ok);
 for(let i=0;i<6;i++){
  const target=rules.planterTarget(farm,0,2000);
  assert.equal(target.crop,fruit[i]);
  assert.ok(rules.performPlanterAction(farm,0,target.index,2000).ok);
 }
 assert.equal(farm.plots.length,48);
 assert.ok(rules.assignPlanter(farm,0,fruit.slice(1)).ok);
 assert.equal(rules.assignPlanter(farm,0,["carrot"]).ok,false);
 assert.deepEqual(rules.fieldPlan(restore(farm),0),fruit.slice(1));
 assert.ok(rules.specialize(farm,0,"none").ok);
 assert.ok(rules.assignPlanter(farm,0,["carrot",fruit[0]]).ok);
 const old=structuredClone(farm);old.version=19;old.specialties[0]="berries";old.cropAccess.strawberry=true;old.planters[0].crops=["carrot","strawberry"];
 assert.deepEqual(rules.fieldPlan(restore(old),0),["carrot","strawberry"]);
});
test("post-estate field and tractor upgrades preserve cargo and increase actual capacity and harvest throughput",()=>{
 const farm=estate(0);farm.cultivation[0]=4;farm.irrigation[0]=3;
 farm.crates[0]={level:6,cargo:{carrot:188}};
 const base=rules.cropYield(farm,"carrot",0),vol=rules.harvestThroughput(farm,0);
 assert.ok(rules.improveCultivation(farm,0).ok);
 for(const cap of [320,520,820]){
  assert.ok(rules.upgradeCrate(farm,0).ok);
  assert.equal(rules.crateCapacity(farm,0),cap);
  assert.equal(rules.crateCount(farm,0),188);
  assert.ok(rules.improveCultivation(farm,0).ok);
 }
 assert.ok(rules.cropYield(farm,"carrot",0)>base*2);
 assert.ok(rules.harvestThroughput(farm,0)>vol);
 assert.equal(farm.plots.length,48);
 assert.ok(rules.hireFieldWorker(farm,0).ok);
 const amount=rules.cropYield(farm,"carrot",0);
 farm.plots[0]={...farm.plots[0],phase:"ready",remaining:amount,cycle:{ms:3500,yield:amount,grade:"standard"}};
 assert.equal(rules.performFieldWorkerAction(farm,0,0).picked,amount);
 farm.operations.cargoBody=3;farm.trailers=3;
 const before=rules.capacity(farm);
 for(let i=0;i<3;i++)assert.ok(ops.upgradeCargoBody(farm).ok);
 for(let i=0;i<2;i++)assert.ok(rules.buyTrailer(farm).ok);
 assert.equal(before,168);
 assert.equal(rules.capacity(farm),536);
 assert.equal(rules.loadCrateIntoVehicle(farm,0).count,188+amount);
 const loaded=restore(farm);
 assert.equal(loaded.loaded,188+amount);
 assert.equal(rules.capacity(loaded),536);
 assert.equal(loaded.crates[0].level,9);
 assert.ok(market.deposit(loaded).ok);
 assert.equal(loaded.loaded,0);
});
test("all tier generators have a visible mixed challenge and a valid maximal-pour solution",()=>{
 for(const tier of catalog.TIERS.slice(1))for(let seed=1;seed<=32;seed++){
  const {tanks,path,mixed}=catalog.board(seed*7919,tier.lanes,tier.volume,tier.buffers);
  assert.ok(mixed>=2);
  for(const [from,to] of path){
   const size=catalog.pourSize(tanks,tier.volume,from,to);
   assert.ok(size>0);
   tanks[to].push(...tanks[from].splice(-size));
  }
  assert.ok(catalog.complete(tanks,tier.volume));
 }
});
test("manual batch commits real graded intake, persists each pour, bottles exactly once and transfers to a sale",()=>{
 let farm=estate(),product="carrotJuice";
 supply(farm,product);
 const cash=farm.coins,q=press.plan(farm,product);
 assert.ok(press.start(farm,product).ok);
 assert.equal(farm.coins,cash-q.fee);
 assert.equal(farm.juicery.intake.carrot,undefined);
 assert.equal(press.start(farm,product).ok,false);
 const run=farm.juicery.run,guide=catalog.board(run.seed,run.marks.length,run.capacity,2);
 const stored=structuredClone(run);
 assert.equal(press.move(farm,0,0).ok,false);
 assert.deepEqual(farm.juicery.run,stored);
 for(const [from,to] of guide.path.slice(0,1))assert.ok(press.move(farm,from,to).ok);
 const checkpoint=structuredClone(farm.juicery.run);
 farm=restore(farm);
 assert.deepEqual(farm.juicery.run,checkpoint);
 for(const [from,to] of guide.path.slice(1))assert.ok(press.move(farm,from,to).ok);
 const done=press.finish(farm);
 assert.equal(done.count,12);
 assert.equal(done.grade,"premium");
 assert.equal(press.finish(farm).ok,false);
 const lot=rules.artisan.lots(farm,"juice-finished",product)[0];
 assert.ok(rules.artisan.transfer(farm,"juice-finished",lot.code,"market",12).ok);
 assert.equal(rules.artisan.lots(farm,"market",product)[0].grade,"premium");
 assert.equal(farm.artisan.xp,75);
 farm.market.orders=[{id:900,items:{[product]:12},reward:420,dueAt:999999,grade:"premium"}];
 assert.equal(market.canServe(farm,900),true);
 const cashBeforeSale=farm.coins;
 const result=market.serve(farm,900);
 assert.ok(result.ok);
 assert.equal(farm.coins-cashBeforeSale,result.earned);
 assert.equal(rules.artisan.total(farm,"market",product),0);
 assert.equal(farm.market.stock[product],undefined);
 assert.ok(production.unit(product)>production.unit("carrot"));
});
test("pours can waste freshness, undo is limited, and failure salvages only part of the fruit",()=>{
 const farm=estate();supply(farm,"carrotJuice");assert.ok(press.start(farm,"carrotJuice").ok);
 const run=farm.juicery.run,[a,b]=catalog.board(run.seed,run.marks.length,run.capacity,2).path[0];
 const start=run.freshness;
 assert.ok(press.move(farm,a,b).ok);
 assert.equal(run.freshness,start-3);
 assert.ok(press.rewind(farm).ok);
 assert.equal(run.freshness,start);
 assert.equal(press.rewind(farm).ok,false);
 run.freshness=49;
 assert.ok(press.move(farm,a,b).ok);
 assert.equal(press.status(run),"failed");
 assert.equal(press.finish(farm).ok,false);
 const salvage=press.finish(farm,true);
 assert.equal(salvage.count,6);
 assert.equal(salvage.lost,6);
 assert.equal(farm.juicery.finished.mixedJuice,6);
 assert.equal(press.finish(farm,true).ok,false);
});
test("authorized Organic fruit keeps its grade, rough runs lose grade and blends require measured components",()=>{
 const farm=estate(4),product="berryBlend";
 for(const id of ["strawberry","blueberry"])assert.ok(rules.unlockCrop(farm,id).ok);
 farm.irrigation[0]=1;
 assert.ok(production.certify(farm,"organic").ok);
 supply(farm,product,"organic");
 assert.equal(press.quote(farm,product).best,"organic");
 assert.ok(press.start(farm,product).ok);
 solve(farm);
 assert.equal(press.finish(farm).ok,false);
 let run=farm.juicery.run;
 while(press.blendNeeded(run)){
  const crop=press.blendNeeded(run),tank=run.tanks.findIndex(tank=>run.marks[tank[0]]===crop);
  assert.ok(press.blendLot(farm,tank).ok);
 }
 assert.equal(press.finish(farm).grade,"organic");
 supply(farm,product);assert.ok(press.start(farm,product).ok);solve(farm);
 run=farm.juicery.run;run.freshness=63;
 while(press.blendNeeded(run)){
  const crop=press.blendNeeded(run);
  assert.ok(press.blendLot(farm,run.tanks.findIndex(tank=>run.marks[tank[0]]===crop)).ok);
 }
 const rough=press.finish(farm);
 assert.ok(rough.count<60);assert.equal(rough.grade,"standard");
});
test("working staff press and unload using the chosen source, paying real wages, with no stock or queue duplication",()=>{
 let farm=estate(3);
 assert.ok(bakery.hireStaff(farm,catalog.OPERATOR).ok);
 assert.ok(ops.appointManager(farm,"juicery").ok);
 const worker=ops.person(farm,catalog.KEY).identity;
 const product="carrotJuice",q=press.plan(farm,product);
 farm.market.stock.carrot=q.committed*2;
 assert.equal(press.tick(farm,250),false);
 assert.equal(farm.market.stock.carrot,q.committed*2);
 assert.ok(press.configure(farm,product,"market",true).ok);
 assert.ok(press.tick(farm,250));
 assert.equal(farm.market.stock.carrot,q.committed);
 farm=restore(farm);
 assert.equal(ops.person(farm,catalog.KEY).identity,worker);
 farm.dayClock=rules.WORKER_DAY_MS*.4;
 assert.equal(press.tick(farm,1000000),false);
 assert.equal(farm.juicery.finished[product],undefined);
 farm.dayClock=rules.WORKER_DAY_MS;
 assert.ok(bakery.tickPayroll(farm));
 assert.ok(press.tick(farm,250));
 assert.equal(farm.juicery.finished[product],q.quantity);
 assert.equal(farm.market.stock.carrot,q.committed);
 assert.equal(production.grades(farm,"juice-finished",product).standard,q.quantity);
 farm.juicery.finished.mixedJuice=press.tier(farm).output-q.quantity;
 assert.equal(press.tick(farm,250),false);
 assert.equal(press.duty(farm).kind,"storage");
});
test("commercial juice consumes qualifying finished lots through the existing market transfer",()=>{
 const farm=estate(3),product="carrotJuice";
 farm.production.commercial.done=4;
 farm.market.served=39;
 farm.juicery.finished[product]=55;
 production.add(farm,"juice-finished",product,{premium:55});
 const order=production.contractOffers(farm).find(offer=>offer.key==="juice");
 assert.ok(order);
 assert.equal(order.grade,"premium");
 assert.ok(production.contract(farm,"accept",order.key).ok);
 const restored=restore(farm),current=restored.production.commercial.order;
 assert.ok(current);
 assert.equal(production.contractLine(restored,current,product).missing,order.items[product]);
 assert.ok(production.moveContractStock(restored,product,"juice-finished").ok);
 assert.ok(production.contract(restored,"fulfil").ok);
 assert.equal(restored.market.stock[product],undefined);
 assert.equal(restored.juicery.finished[product],55-order.items[product]);
});

test("an unsolved board without legal useful pours is a real deadlock",()=>{
 const tanks=[[0,0,0,3],[1,1,1,3],[2,2,3,3],[2,0],[1],[2]];
 assert.equal(catalog.complete(tanks,4),false);
 assert.ok(tanks.every((_,i)=>tanks.every((_,j)=>!catalog.pourSize(tanks,4,i,j))));
 assert.equal(press.status({tanks,capacity:4,freshness:100}),"failed");
});

test("automation can split output while honoring shared rack capacity and an active manual reservation",()=>{
 const farm=estate(2),product="carrotJuice";
 const price=press.plan(farm,product);
 assert.ok(bakery.hireStaff(farm,catalog.OPERATOR).ok);
 assert.ok(press.configure(farm,product,"market",true,"split").ok);
 farm.market.stock.carrot=price.committed*2;
 const output=press.tier(farm).output;
 farm.juicery.finished.mixedJuice=output-2;
 assert.equal(press.tick(farm,250,true),false);
 assert.equal(farm.market.stock.carrot,price.committed*2);
 assert.ok(press.tick(farm,250));
 assert.ok(press.tick(farm,90000,true),"a press already running finishes its batch");
 assert.equal(farm.juicery.finished[product],2);
 assert.equal(farm.market.stock[product],price.quantity-2);
 assert.equal(press.room(farm,"juice-finished"),0);
 assert.equal(restore(farm).juicery.destination,"split");
});

test("manager shortage guidance points to intake and follows Market transfers without consuming fruit",()=>{
 const farm=estate(),{create}=require("../public/games/sunpatch-simple/guidance");
 const guide=create(rules,bakery);
 assert.ok(bakery.hireStaff(farm,catalog.OPERATOR).ok);
 assert.ok(ops.appointManager(farm,"juicery").ok);
 farm.market.stock.carrot=24;
 assert.equal(press.duty(farm).kind,"shortage");
 for(let i=0;i<=20;i++){farm.dayClock=i*2000;ops.managerTick(farm);}
 const alert=ops.managerReports(farm,"juicery",true).find(report=>report.kind==="shortage");
 assert.ok(alert);
 assert.equal(alert.requirement.from,"juice-intake");
 assert.deepEqual(guide.route(farm,alert.requirement),{view:"retrieve",id:"carrot",from:"market",to:"juice-intake"});
 assert.deepEqual(guide.route(restore(farm),alert.requirement),{view:"retrieve",id:"carrot",from:"market",to:"juice-intake"});
 assert.equal(farm.market.stock.carrot,24);
});

test("managed Juicery operator draws estate stock and sends finished juice without a delivery screen",()=>{
 let farm=estate(3);
 const id="carrotJuice",q=press.plan(farm,id);
 assert.ok(bakery.hireStaff(farm,catalog.OPERATOR).ok);
 assert.equal(press.enableManagedLogistics(farm),true);
 farm.production.reserve.carrot=q.committed;
 farm=restore(farm);
 assert.equal(farm.juicery.managedLogistics,true);
 assert.equal(press.enableManagedLogistics(farm),false);
 assert.ok(press.tick(farm,250));
 assert.equal(farm.production.reserve.carrot,undefined);
 assert.ok(press.tick(farm,90000));
 assert.equal(farm.juicery.finished[id],q.quantity);
 assert.ok(press.configure(farm,id,"intake",false).ok);
 assert.ok(press.tick(farm,250));
 assert.equal(farm.juicery.finished[id],undefined);
 assert.equal(farm.market.stock[id],q.quantity);
 assert.equal(production.grades(farm,"market",id).standard,q.quantity);
 assert.equal(press.tick(farm,250),false);
});

test("commercial rush identifies contract juice and permits one batch without an unrelated second recipe",()=>{
 const farm=estate(4);
 farm.market.stock.carrot=120;
 farm.production.commercial.order={key:"hotel",accepted:true,due:3,items:{carrotJuice:30},grade:"premium"};
 assert.deepEqual(press.rushRecipes(farm),["carrotJuice"]);
 const quote=press.quoteArtisan(farm,"carrotJuice","rush","");
 assert.equal(quote.reason,"");
 assert.equal(quote.stages.length,1);
 assert.ok(press.startArtisan(farm,"carrotJuice","rush","").ok);
 assert.equal(farm.juicery.run.queue.length,0);
 assert.equal(restore(farm).juicery.run.committed,quote.committed);
});

test("Juicery bottle renderer anchors rows to the painted counters and keeps fizz restrained",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const press=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/artisan-press.js"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/juicery.css"),"utf8");
 assert.match(press,/imageHeight\*\.45/);
 assert.match(press,/imageHeight\*\.735/);
 assert.match(press,/const rearH=Math\.max\(100/);
 assert.doesNotMatch(press,/if\(matteReady\(\)\)\{matteGlass/);
 assert.match(press,/for\(let b=0;b<6;b\+\+\)/);
 assert.match(css,/\.artisan-glasses \{[\s\S]*inset:0;[\s\S]*height:100%/);
});
