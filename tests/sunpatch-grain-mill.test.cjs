const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core"),market=require("../public/games/sunpatch-simple/market-core"),bakery=require("../public/games/sunpatch-simple/bakery-core");
const clone=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){const farm=rules.initial();Object.assign(farm,{unlocked:48,harvests:650,coins:1000000,farmhouse:6,dayClock:120000});farm.bakery.level=5;farm.bakery.pantryLevel=2;farm.market.tier=2;assert.ok(bakery.upgradeFactory(farm,"mill").ok);farm.bakery.pantry.wheat=40;farm.market.stock.corn=40;return farm;}
function solve(farm){
 const p=farm.bakery.grainPuzzle,target=bakery.grainTarget(p);
 // Follow permutation cycles one jewel at a time using one shelf slot.
 for(let attempts=0;attempts<target.length*4&&bakery.grainProgress(p).matched<target.length;attempts++){
  const empty=p.board.indexOf(-1);
  if(empty<0){const i=p.board.findIndex((v,i)=>v!==target[i]);assert.ok(bakery.moveGrainJewels(farm,"board",i,"shelf",0,true).ok);continue;}
  const c=target[empty],s=p.shelf.indexOf(c);
  if(s>=0){assert.ok(bakery.moveGrainJewels(farm,"shelf",s,"board",empty,true).ok);continue;}
  const i=p.board.findIndex((v,i)=>v===c&&v!==target[i]);assert.ok(i>=0);assert.ok(bakery.moveGrainJewels(farm,"board",i,"board",empty,true).ok);
 }
 assert.equal(bakery.grainProgress(p).matched,target.length);
}
test("both Grain Mill products conserve gems, restore shelf and award once",()=>{
 let farm=estate();
 for(const product of ["flour","cornmeal"]){
  assert.ok(bakery.startGrainPuzzle(farm,product).ok);
  assert.equal(farm.bakery.factories.mill.jobs.length,0);
  const p=farm.bakery.grainPuzzle,target=bakery.grainTarget(p);
  assert.equal(target.length,2304);
  const i=p.board.findIndex((v,i)=>v!==target[i]);
  assert.ok(bakery.moveGrainJewels(farm,"board",i,"shelf",0,true).ok);
  assert.equal(bakery.finishGrainPuzzle(farm).ok,false);
  farm=clone(farm);assert.equal(farm.bakery.grainPuzzle.shelf.length,1);
  assert.deepEqual(farm.bakery.grainPuzzle.board,p.board);
  solve(farm);
  const result=bakery.finishGrainPuzzle(farm);assert.ok(result.ok);
  assert.equal(result.artisan.xp,30);assert.equal(result.artisan.designation,"master");
  assert.equal(bakery.finishGrainPuzzle(farm).ok,false);
 }
 assert.ok(farm.artisan.professions.mill.xp>60,"Color completion XP is separate from each super batch");
});
test("legacy paid artwork keeps its completed cells",()=>{
 let farm=estate();assert.ok(bakery.startGrainPuzzle(farm,"flour").ok);
 const p=farm.bakery.grainPuzzle;
 farm.bakery.grainPuzzle={product:p.product,count:p.count,seed:p.seed,destination:p.destination,grade:p.grade,filled:[0,1,2]};
 farm=clone(farm);const migrated=farm.bakery.grainPuzzle,target=bakery.grainTarget(migrated);
 assert.equal(target.length,36);assert.deepEqual(migrated.board.slice(0,3),target.slice(0,3));
 solve(farm);assert.ok(bakery.finishGrainPuzzle(farm).ok);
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

test("detailed gallery unlocks sequentially and keeps its collection after reload",()=>{
 let farm=estate();assert.equal(bakery.GRAIN_GALLERY.length,6);
 for(const item of bakery.GRAIN_GALLERY){assert.equal(item.pixels.length,576);assert.equal(item.palette.length,12);}
 assert.equal(bakery.startGrainPuzzle(farm,"flour","split",false,1).ok,false);
 assert.ok(bakery.startGrainPuzzle(farm,"flour").ok);assert.equal(farm.bakery.grainPuzzle.art,0);
 solve(farm);assert.ok(bakery.finishGrainPuzzle(farm).ok);farm=clone(farm);
 assert.deepEqual(farm.bakery.grainGallery,[0]);assert.ok(bakery.grainUnlocked(farm,1));assert.equal(bakery.grainUnlocked(farm,2),false);
 assert.ok(bakery.startGrainPuzzle(farm,"cornmeal").ok);assert.equal(farm.bakery.grainPuzzle.art,1);
});

test("every fresh painting starts with no matches across seeds",()=>{
 for(let art=0;art<bakery.FAIRY_GALLERY.length;art++)for(const seed of [1,2,42,777,99999]){
  const p=bakery.normalize({level:5,grainPuzzle:{size:48,seed,art,count:1,product:"flour"}}).grainPuzzle;
  assert.equal(bakery.grainProgress(p).matched,0);
  assert.deepEqual(p.board.slice().sort(),bakery.grainTarget(p).slice().sort());
 }
});
test("opening sockets releases several conveyor colors and awards once",()=>{
 const farm=estate();
 assert.ok(bakery.startGrainPuzzle(farm,"flour").ok);
 const p=farm.bakery.grainPuzzle,t=bakery.grainTarget(p);
 const [a,b,c]=[...new Set(t)];
 const i=t.indexOf(a),j=t.indexOf(b),k=t.indexOf(c),l=t.indexOf(c,k+1);
 p.board=t.slice();p.board[i]=p.board[j]=c;p.board[k]=p.board[l]=-1;
 p.shelf=[a,b];p.rewardedColors=[...new Set(t)].filter(x=>![a,b,c].includes(x));
 const result=bakery.moveGrainJewels(farm,"board",i,"board",k);
 assert.equal(result.grainMove.returns.length,2);
 assert.equal(result.rewards.length,3);
 assert.deepEqual(p.board,t);assert.deepEqual(p.shelf,[]);
 assert.deepEqual(clone(farm).bakery.grainPuzzle.board,t);
 assert.ok(bakery.finishGrainPuzzle(farm).ok);
 assert.equal(bakery.finishGrainPuzzle(farm).ok,false);
});
