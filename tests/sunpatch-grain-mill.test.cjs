const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core"),market=require("../public/games/sunpatch-simple/market-core"),bakery=require("../public/games/sunpatch-simple/bakery-core");
const clone=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){const farm=rules.initial();Object.assign(farm,{unlocked:48,harvests:650,coins:1000000,farmhouse:6,dayClock:120000});farm.bakery.level=5;farm.bakery.pantryLevel=2;farm.market.tier=2;assert.ok(bakery.upgradeFactory(farm,"mill").ok);farm.bakery.pantry.wheat=40;farm.market.stock.corn=40;return farm;}
test("both grain artworks award a single premium handcrafted batch after restoring progress",()=>{
 let farm=estate();
 for(const product of ["flour","cornmeal"]){
  assert.ok(bakery.startGrainPuzzle(farm,product).ok);
  assert.equal(farm.bakery.factories.mill.jobs.length,0);
  const pattern=bakery.grainPattern(farm.bakery.grainPuzzle.seed);
  assert.equal(pattern.length,36);assert.ok(pattern.every(n=>n>=0&&n<4));
  assert.equal(bakery.grainCell(farm,0,(pattern[0]+1)%4).ok,false);
  assert.ok(bakery.grainCell(farm,0,pattern[0]).ok);
  assert.equal(bakery.finishGrainPuzzle(farm).ok,false);
  farm=clone(farm);assert.equal(farm.bakery.grainPuzzle.filled.length,1);
  for(let i=1;i<36;i++)assert.ok(bakery.grainCell(farm,i,pattern[i]).ok);
  const result=bakery.finishGrainPuzzle(farm);assert.ok(result.ok);
  assert.equal(result.artisan.xp,30);assert.equal(result.artisan.designation,"signature");
  assert.equal(bakery.finishGrainPuzzle(farm).ok,false);
 }
 assert.equal(farm.artisan.professions.mill.xp,60);
});
test("legacy mills merge queue, skills, mastery and duplicate investment once",()=>{
 let farm=estate();farm.bakery.factories.gristmill={tier:3,jobs:[{id:100,product:"cornmeal",count:6,startedAt:1,dueAt:1000,destination:"split"}],parallel:true};
 farm.artisan.professions.mill={xp:60,batches:2,products:8,level:0,remainder:0};farm.artisan.professions.gristmill={xp:500,batches:3,products:10,level:1,remainder:0};
 farm.bakery.staff.gristOperator={hired:true,skills:["cornmeal"],paidUntil:rules.dayEnd(farm.dayClock),assignment:"cornmeal"};
 farm.operations.workforce.people["bakery:gristOperator"]={levels:{cornmeal:2},name:"Remy Laurent"};
 const prior=farm.coins;farm=clone(farm);
 assert.equal(farm.bakery.factories.gristmill,undefined);assert.equal(farm.bakery.factories.mill.tier,3);
 assert.equal(bakery.grainLines(farm.bakery.factories.mill),4);assert.equal(farm.bakery.factories.mill.jobs[0].product,"cornmeal");
 assert.equal(farm.artisan.professions.mill.xp,560);assert.ok(farm.bakery.staff.gristOperator.hired);
 assert.equal(rules.operations.person(farm,"bakery:gristOperator").levels.cornmeal,2);assert.equal(farm.coins,prior+2600);
 const again=clone(farm);assert.equal(again.coins,farm.coins);assert.equal(again.artisan.professions.mill.xp,560);
});
test("diamond table does not occupy the ordinary production queue",()=>{
 const farm=estate();assert.ok(bakery.startProcess(farm,"flour").ok);
 assert.equal(bakery.canStartProcess(farm,"cornmeal"),false);
 assert.ok(bakery.startGrainPuzzle(farm,"cornmeal").ok);
 assert.equal(farm.bakery.factories.mill.jobs.length,1);
 assert.equal(farm.bakery.grainPuzzle.product,"cornmeal");
});
