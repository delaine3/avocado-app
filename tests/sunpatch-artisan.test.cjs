const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const market=require("../public/games/sunpatch-simple/market-core");
const puzzle=require("../public/games/sunpatch-simple/artisan-puzzle");
const {operations:ops,juicery:press,production,logistics}=rules;
const save=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:650,coins:4000000,farmhouse:6,dayClock:120000});
 farm.market.tier=2;
 farm.bakery.level=5;
 farm.bakery.pantryLevel=2;
 return farm;
}
function build(farm,amount){
 for(let i=0;i<amount;i++)assert.equal(press.upgrade(farm).ok,true);
}
function solve(farm){
 const run=farm.juicery.run;
 const path=run.solution||puzzle.solve(run).path;
 for(const [from,to] of path.slice())assert.ok(press.move(farm,from,to).ok);
 assert.equal(press.status(run),"solved");
}

test("routine, premium and commercial phases always have a verified solution and distinct lots",()=>{
 for(const [tier,mode,stage] of [[1,"routine",0],[2,"premium",0],[3,"premium",0],[4,"rush",0],[4,"rush",1]]){
  const cfg=puzzle.profile(tier,mode,stage),marks=Array(cfg.lanes).fill("strawberry");
  for(let seed=0;seed<32;seed++){
   const board={artifact:true,artisan:true,...cfg,...puzzle.generate(seed,cfg,marks),marks};
   assert.equal(new Set(board.colors).size,cfg.lanes);
   assert.equal(board.hidden.flat().some(Boolean),tier>=3&&mode!=="routine");
   if(tier>=3){
    assert.ok(board.caps.includes(board.capacity-1));
    assert.ok(puzzle.locked(board,board.tanks.length-1,0));
   }
   assert.ok(board.solution.length<=board.target);
   for(const [from,to] of board.solution){
    const n=puzzle.size(board,from,to);
    assert.ok(n);
    puzzle.apply(board.tanks,from,to,n);
   }
   assert.ok(puzzle.solved(board));
  }
 }
});

test("manual commitment consumes graded fruit once and preserves an active board",()=>{
 let farm=estate();
 build(farm,4);
 farm.market.stock.carrot=100;
 production.add(farm,"market","carrot",{premium:70});
 const q=press.quoteArtisan(farm,"carrotJuice","premium"),before=farm.coins;
 assert.equal(q.reason,"");
 assert.ok(press.startArtisan(farm,"carrotJuice","premium").ok);
 assert.equal(farm.market.stock.carrot,100-q.committed);
 assert.equal(farm.coins,before-q.fee);
 const run=farm.juicery.run;
 assert.equal(run.ingredients.premium,q.committed);
 const [first]=run.solution;
 assert.equal(press.move(farm,first[0],first[0]).ok,false);
 assert.equal(run.turns,0);
 assert.ok(press.move(farm,...first).ok);
 assert.ok(press.rewind(farm).ok);
 assert.equal(run.turns,0);
 assert.ok(press.move(farm,...first).ok);
 farm=save(farm);
 assert.deepEqual(farm.juicery.run.tanks,run.tanks);
 assert.equal(farm.juicery.run.undo,1);
 const stock=farm.market.stock.carrot;
 solve(farm);
 const batch=press.finish(farm);
 assert.ok(batch.ok);
 assert.equal(batch.grade,"premium");
 assert.equal(batch.count,q.committed);
 assert.equal(farm.market.stock.carrot,stock);
 assert.equal(press.finish(farm).ok,false);
});

test("real deadlock is distinct from an interrupted search, and abandonment salvages only once",()=>{
 const dead={artisan:true,capacity:2,caps:[2,2],unlockAt:{},tanks:[[0,1],[1,0]],marks:["carrot","carrot"]};
 assert.equal(puzzle.solve(dead).state,"deadlock");
 const cfg=puzzle.profile(4,"premium"), marks=Array(cfg.lanes).fill("carrot");
 const solvable={artisan:true,...cfg,...puzzle.generate(19,cfg,marks),marks};
 assert.equal(puzzle.solve(solvable,0).state,"unknown");
 let farm=estate();build(farm,4);farm.market.stock.carrot=100;
 assert.ok(press.startArtisan(farm,"carrotJuice","premium").ok);
 assert.ok(press.recover(farm,"buffer").ok);
 assert.equal(press.recover(farm,"restart").ok,false);
 farm=save(farm);
 const initial=farm.market.stock.carrot,expected=Math.floor(farm.juicery.run.committed*.58);
 assert.equal(press.finish(farm,true).count,expected);
 assert.equal(press.finish(farm,true).ok,false);
 assert.equal(farm.market.stock.carrot,initial);
 assert.equal(farm.juicery.finished.mixedJuice,expected);
});

test("commercial rush commits both stages up front and preserves earlier results after reload",()=>{
 let farm=estate();build(farm,4);
 farm.cropAccess.strawberry=true;
 farm.market.stock.carrot=120;farm.market.stock.strawberry=120;
 farm.production.commercial.order={key:"hotel",accepted:true,due:3,items:{carrotJuice:30},grade:"premium"};
 assert.ok(press.startArtisan(farm,"carrotJuice","rush","strawberryJuice").ok);
 assert.equal(farm.juicery.run.queue.length,1);
 const consumed=farm.market.stock.strawberry;
 assert.ok(consumed<120);
 solve(farm);
 assert.equal(press.finish(farm).next,true);
 farm=save(farm);
 assert.equal(farm.juicery.run.id,"strawberryJuice");
 solve(farm);
 const completed=press.finish(farm);
 assert.ok(completed.ok);
 assert.deepEqual(completed.results.map(item=>item.id),["carrotJuice","strawberryJuice"]);
 assert.equal(farm.market.stock.strawberry,consumed);
});

test("flexible press skips shortages and prioritizes accepted commercial demand",()=>{
 const farm=estate();build(farm,4);farm.cropAccess.strawberry=true;
 assert.ok(ops.recruit(farm,"bakery:juiceOperator",0,"commute").ok);
 farm.market.stock.strawberry=120;
 assert.ok(press.configure(farm,"carrotJuice","market",true,"rack",{strategy:"any"}).ok);
 assert.ok(press.tick(farm,250));
 assert.equal(farm.juicery.job.id,"strawberryJuice");
 assert.ok(press.tick(farm,100000));
 assert.ok(farm.juicery.finished.strawberryJuice>0);
 farm.market.stock.carrot=120;
 farm.production.commercial.order={accepted:true,due:3,items:{carrotJuice:80},grade:"standard"};
 assert.ok(press.configure(farm,"strawberryJuice","market",true,"rack",{strategy:"contracts"}).ok);
 assert.equal(press.automaticChoices(farm)[0],"carrotJuice");
 assert.ok(press.tick(farm,250));
 assert.equal(farm.juicery.job.id,"carrotJuice");
});

test("paid dispatch clears delivery overflow, replenishes intake and stores exact graded lots",()=>{
 let farm=estate();build(farm,2);
 assert.ok(logistics.upgrade(farm).ok);
 assert.ok(ops.recruit(farm,"bakery:logisticsCoordinator",0,"commute").ok);
 assert.ok(bakery.upgradeFactory(farm,"sugarworks").ok);
 const pantryCapacity=bakery.pantryCapacity(farm);
 farm.bakery.pantry.sugar=pantryCapacity;
 farm.production.reserve.sugar=production.reserveCapacity(farm);
 farm.production.holding.sugar=72;
 farm.market.stock.sugar=market.stockCapacity(farm,"sugar");
 const startCash=farm.coins;
 assert.ok(logistics.tick(farm));
 assert.ok(farm.logistics.warehouse.sugar>0);
 assert.equal(farm.bakery.pantry.sugar,pantryCapacity);
 assert.equal((farm.production.holding.sugar||0)+farm.logistics.warehouse.sugar,72);
 assert.ok(farm.coins<startCash);
 farm.market.stock.carrot=120;
 for(let i=0;i<15;i++){farm.dayClock+=10000;logistics.tick(farm);}
 assert.ok(farm.juicery.intake.carrot>0);
 assert.ok(logistics.upgrade(farm).ok);
 farm.market.stock.carrot=10;
 production.add(farm,"market","carrot",{organic:5,premium:2});
 farm.production.commercial.order={accepted:true,due:3,items:{carrot:5},grade:"organic"};
 assert.equal(logistics.claim(farm,"carrot","market","logistics-warehouse",10),3);
 assert.deepEqual(production.grades(farm,"market","carrot"),{organic:5,premium:2});
 assert.equal(logistics.claim(farm,"carrot","market","logistics-warehouse",10,"routine","standard"),0);
 assert.deepEqual(production.transferLots(farm,"carrot","market","logistics-warehouse",{premium:2}).count,2);
 farm=save(farm);
 assert.equal(production.grades(farm,"logistics-warehouse","carrot").premium,2);
 assert.ok(farm.logistics.history.length<=18);
 assert.ok(logistics.room(farm)>=0);
});

test("dispatch reports a cash blocker, leaves stock intact and clears the briefing when funded",()=>{
 const farm=estate();assert.ok(logistics.upgrade(farm).ok);
 assert.ok(ops.recruit(farm,"bakery:logisticsCoordinator",0,"commute").ok);
 farm.production.reserve.sugar=130;farm.coins=0;
 assert.ok(logistics.tick(farm));
 assert.equal(farm.production.reserve.sugar,130);
 assert.equal(farm.bakery.pantry.sugar,undefined);
 assert.equal(logistics.reports(farm)[0].tab,"finance");
 assert.match(logistics.reports(farm)[0].detail,/1 gold short/);
 farm.coins=500;farm.dayClock+=10000;
 assert.equal(logistics.reports(farm).length,0);
 assert.ok(logistics.tick(farm));
 assert.ok(farm.bakery.pantry.sugar>0);
 assert.equal(farm.bakery.pantry.sugar+farm.production.reserve.sugar,130);
});

test("relief offices open permanent positions and backup preferences require player bookings",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 for(let i=0;i<6;i++)assert.ok(ops.reserveHire(farm,i).ok);
 assert.equal(ops.reserveHire(farm,6).ok,false);
 assert.ok(ops.expandRelief(farm).ok);
 assert.equal(ops.reliefCapacity(farm),10);
 assert.ok(ops.reserveHire(farm,6).ok);
 assert.equal(ops.assignBackup(farm,"reserve:6","market").ok,false);
 ops.person(farm,"reserve:6").certifications=["customers","retail","safety"];
 assert.ok(ops.setSchedule(farm,"market","four",0).ok);
 assert.ok(ops.setSchedule(farm,"reserve:6","three",3).ok);
 assert.ok(ops.assignBackup(farm,"reserve:6","market").ok);
 assert.equal(ops.coverageWeek(farm).find(line=>line.row.key==="market").days.filter(day=>day.relief).length,0);
 for(const date of [5,6,7])assert.ok(ops.bookGap(farm,"market",date,0,"reserve:6").ok);
 const coverage=ops.coverageWeek(farm).find(line=>line.row.key==="market");
 assert.equal(coverage.days.filter(day=>day.relief==="reserve:6").length,3);
 assert.equal(coverage.days.filter(day=>day.reason&&!day.relief).length,0);
 for(let date=1;date<=7;date++){
  const matches=Object.values(ops.coverageDay(farm,date).matches);
  assert.equal(matches.length,new Set(matches).size);
 }
 const identity=ops.person(farm,"reserve:6").identity;
 farm=save(farm);
 assert.equal(ops.reliefCapacity(farm),10);
 assert.equal(ops.person(farm,"reserve:6").identity,identity);
 assert.equal(farm.operations.workforce.backups["reserve:6"],"market");
 farm.dayClock=rules.WORKER_DAY_MS;
 const coins=farm.coins;
 assert.ok(ops.tickRota(farm));
 assert.equal(coins-farm.coins,7*ops.RESERVE.dailyWage);
});

test("reports remove closed shifts and resolved supply conditions before the next manager poll",()=>{
 const farm=estate();
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.hireStaff(farm,"millOperator").ok);
 for(let t=0;t<=36000;t+=2000){farm.dayClock=120000+t;ops.managerTick(farm);}
 const report=ops.managerReports(farm,"mill",true)[0];
 assert.equal(report.requirement.id,"wheat");
 assert.equal(ops.reportAction(farm,report).type,"resource");
 farm.market.stock.wheat=50;
 assert.equal(ops.managerReports(farm,"mill",true).length,0);
 delete farm.market.stock.wheat;
 farm.dayClock=600000;
 assert.equal(ops.managerReports(farm,"mill",true).length,0);
 assert.equal(ops.reportAction(farm,{kind:"storage",workplace:"mill"}).tab,"logistics");
});

test("avoidable legal pours produce fewer bottles and a lower grade from the same fruit",()=>{
 const initial=estate();
 build(initial,4);
 initial.market.stock.carrot=100;
 assert.ok(press.startArtisan(initial,"carrotJuice","premium").ok);
 const marks=initial.juicery.run.marks;
 const cfg=puzzle.profile(4,"premium");
 Object.assign(initial.juicery.run,puzzle.generate(25,cfg,marks),{seed:25});
 const deliberate=structuredClone(initial);
 const run=deliberate.juicery.run;
 const reversible=puzzle.actions(run).find(([from,to,n])=>{
  const moved=run.tanks.map(tank=>tank.slice());
  puzzle.apply(moved,from,to,n);
  return puzzle.size(run,to,from,moved)===n;
 });
 assert.ok(reversible);
 const [from,to]=reversible;
 for(let i=0;i<5;i++){
  assert.ok(press.move(deliberate,from,to).ok);
  assert.ok(press.move(deliberate,to,from).ok);
 }
 solve(initial);
 solve(deliberate);
 const efficient=press.finish(initial),handled=press.finish(deliberate);
 assert.equal(handled.committed,efficient.committed);
 assert.equal(efficient.grade,"premium");
 assert.equal(handled.grade,"standard");
 assert.ok(handled.count<efficient.count);
 assert.ok(handled.lost>0);
});

test("schema 20 legacy glass is playable after migration and malformed glass recovers once",()=>{
 const old=estate();
 build(old,4);
 old.market.stock.carrot=100;
 assert.ok(production.transferLivestock(old,"carrot","market","juice-intake",60,true).ok);
 assert.ok(press.start(old,"carrotJuice").ok);
 old.version=20;
 const migrated=save(old);
 assert.deepEqual(migrated.juicery.run.tanks,old.juicery.run.tanks);
 assert.equal(migrated.logistics.tier,0);
 assert.equal(migrated.market.stock.carrot,old.market.stock.carrot);
 old.juicery.run.tanks[0].push(100);
 const recoverable=save(old);
 assert.equal(recoverable.juicery.run,null);
 const qty=recoverable.juicery.recovery.count;
 assert.ok(press.claimRecovery(recoverable).ok);
 assert.equal(press.claimRecovery(save(recoverable)).ok,false);
 assert.equal(recoverable.juicery.finished.mixedJuice,qty);
});
