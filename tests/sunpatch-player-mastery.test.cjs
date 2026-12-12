const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

const {artisan:a,operations:ops,production}=rules;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:1000000,harvests:500,farmhouse:6,dayClock:rules.WORKER_DAY_MS*2/24});
 farm.bakery.level=4;farm.bakery.pantryLevel=2;farm.market.tier=2;
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)),1000);

test("hand harvest uses physical transport, saves provenance and sells at the advertised price",()=>{
 let farm=estate();
 farm.carrier=3;farm.ownedCarriers=[0,1,2,3];
 farm.plots[0]={phase:"ready",crop:"carrot",wateredAt:10,remaining:4};
 const picked=rules.plotAction(farm,0,1000,"carrot",true);
 assert.ok(picked.ok);
 assert.equal(a.entry(farm,"field").xp,5);
 assert.equal(farm.carried,0);
 assert.equal(rules.carriedCount(farm),picked.picked);
 assert.equal(rules.plotAction(farm,0,1000,"carrot",true).action,"plant");
 assert.equal(farm.artisan.xp,5);
 assert.ok(rules.loadVehicle(farm).ok);
 farm=reload(farm);
 assert.equal(rules.loadedCount(farm),picked.picked);
 assert.ok(market.deposit(farm).ok);
 const lot=a.lots(farm,"market","carrot")[0];
 assert.equal(lot.designation,"signature");
 assert.equal(farm.market.stock.carrot,undefined);
 const before=farm.coins,payout=production.proceeds("carrot",{[lot.grade]:lot.count})*4;
 assert.equal(a.sale(farm,lot.code).earned,payout);
 assert.equal(farm.coins-before,payout);
 farm=reload(farm);
 assert.equal(farm.artisan.xp,5);
 assert.equal(farm.artisan.revenue,payout);
 assert.equal(a.sale(farm,lot.code).ok,false);
});

test("rank, training and price track the relevant profession; a tight storage cap banks the bonus",()=>{
 let farm=estate();
 farm.artisan.professions.creamery={xp:12000,batches:400,products:500,level:2,remainder:9};
 const pre=a.finish(farm,"creamery","cream",1,"standard","pantry",{bonusRoom:0});
 assert.equal(pre.designation,"signature");
 assert.equal(pre.grade,"premium");
 assert.equal(pre.count,1);
 farm=reload(farm);
 farm.artisan.professions.creamery.level=3;
 const mastered=a.finish(farm,"creamery","cream",1,"organic","pantry");
 assert.equal(mastered.designation,"master");
 assert.equal(mastered.grade,"organic");
 assert.equal(mastered.count,2);
 assert.equal(a.price(a.lots(farm,"pantry","cream").find(lot=>lot.designation==="master")),production.proceeds("cream",{organic:2})*6);
 const other=a.finish(farm,"mill","flour",1,"standard","pantry");
 assert.equal(other.designation,"signature");
 assert.equal(other.grade,"standard");
});

test("qualified mentors use occupied employee records, a scheduled lesson and three completed jobs",()=>{
 let farm=estate();
 const employee="bakery:baker";
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 ops.person(farm,employee).levels={safety:3};
 farm.artisan.professions.bakery={xp:250,batches:3,products:6,level:0,remainder:0};
 assert.equal(a.comparison(farm,"bakery")[0].level,3);
 assert.equal(a.beginLesson(farm,"bakery","bakery:counter").ok,false);
 farm.dayClock=rules.WORKER_DAY_MS*10/24;
 assert.equal(a.beginLesson(farm,"bakery",employee).ok,false);
 farm.dayClock=rules.WORKER_DAY_MS*2/24;
 assert.ok(a.beginLesson(farm,"bakery",employee).ok);
 a.finish(farm,"bakery","carrotCake",2,"standard","baked");
 farm=reload(farm);
 assert.equal(farm.artisan.mentoring.progress,1);
 for(let n=0;n<2;n++)a.finish(farm,"bakery","carrotCake",2,"standard","baked");
 assert.equal(a.entry(farm,"bakery").level,1);
 assert.equal(farm.artisan.mentoring,null);
 assert.equal(a.teach(farm,"bakery",employee).ok,false);
 assert.ok(bakery.hireStaff(farm,"counter").ok);
 farm.artisan.professions.bakery.xp=8000;
 const before=farm.coins;
 assert.ok(a.teach(farm,"bakery","bakery:counter").ok);
 assert.ok(ops.activeTraining(farm,"bakery:counter").length);
 assert.ok(farm.coins<before);
 const after=farm.coins;
 assert.equal(a.teach(farm,"bakery","bakery:counter").ok,false);
 assert.equal(farm.coins,after);
});

test("manual workshop inputs require consent; queued and employee work remain ordinary",()=>{
 let farm=estate();
 farm.bakery.factories.creamery.tier=1;
 a.put(farm,"pantry","milk","signature","certified",15);
 assert.equal(bakery.stageFactory(farm,"creamery","cream").ok,false);
 const start=farm.coins;
 assert.ok(bakery.stageFactory(farm,"creamery","cream","pantry",true).ok);
 assert.equal(farm.coins,start);
 const job=bakery.runFactory(farm,"creamery",true,"pantry",true).job;
 assert.ok(job.handcrafted);
 farm=reload(farm);
 bakery.tick(farm,job.dueAt+1000,farm.dayClock,false,"creamery");
 const manual=bakery.collectProcess(farm,"creamery");
 assert.ok(manual.ok);
 assert.equal(manual.artisan.xp,30);
 assert.equal(bakery.collectProcess(farm,"creamery").ok,false);
 farm.bakery.pantry.milk=20;
 const ordinary=bakery.startProcess(farm,"cream",undefined,true);
 assert.ok(ordinary.ok);
 assert.equal(ordinary.job.handcrafted,undefined);
 bakery.tick(farm,ordinary.job.dueAt+1000,farm.dayClock,false,"creamery");
 assert.ok(bakery.collectProcess(farm,"creamery").ok);
 assert.equal(farm.artisan.xp,30);
 assert.ok(farm.bakery.pantry.cream>0);
});

test("declared bakery ingredients are restored as the same lots on cancellation and reload",()=>{
 let farm=estate();
 farm.bakery.licenses.carrotCake=true;
 const input=bakery.recipeInputs("carrotCake")[0];
 a.put(farm,input.from,input.id,"master","organic",input.qty);
 assert.equal(bakery.prepareIngredient(farm,"carrotCake",0).ok,false);
 assert.equal(a.total(farm,input.from,input.id),input.qty);
 assert.ok(bakery.prepareIngredient(farm,"carrotCake",0,false,true).ok);
 farm=reload(farm);
 assert.equal(a.total(farm,input.from,input.id),0);
 assert.ok(bakery.cancelPrep(farm));
 assert.equal(a.total(farm,input.from,input.id),input.qty);
 assert.equal(a.lots(farm,input.from,input.id)[0].designation,"master");
 assert.equal(production.stock(farm,input.from)[input.id],undefined);
 assert.equal(farm.artisan.xp,0);
});

test("old ordinary lots restore as ordinary and protected market stock does not fulfil orders without consent",()=>{
 let farm=estate();
 farm.market.stock.milk=12;
 production.add(farm,"market","milk",{organic:4});
 delete farm.artisan;
 farm=reload(farm);
 assert.equal(farm.market.stock.milk,12);
 assert.deepEqual(production.grades(farm,"market","milk"),{organic:4,standard:8});
 assert.equal(farm.artisan.xp,0);
 assert.equal(a.total(farm,"market","milk"),0);
 a.put(farm,"market","milk","master","organic",3);
 farm.market.orders=[{id:100,items:{milk:6},grade:"certified",dueAt:10000,reward:144}];
 assert.equal(market.serve(farm,100).ok,false);
 const quote=market.artisanOrder(farm,farm.market.orders[0]);
 assert.equal(quote.picks[0].designation,"master");
 assert.equal(market.serve(farm,100,"",true).earned,quote.earned);
 assert.equal(a.total(farm,"market","milk"),0);
 assert.deepEqual(production.grades(farm,"market","milk"),{organic:1,standard:8});
 assert.equal(market.serve(farm,100,"",true).ok,false);
});

test("a completed confectionery tasting batch earns XP once across intermediate merges and reload",()=>{
 let farm=estate();
 farm.bakery.factories.chocolateFactory.tier=1;
 farm.bakery.pantry.sugar=20;
 const game=rules.confectionery,id="turkishDelight",spec=require("../public/games/sunpatch-simple/confectionery-core");
 assert.equal(game.prepare(farm,id).count,8);
 function combine(level){
  const board=game.board(farm),[first,second]=board.pieces.filter(piece=>piece.level===level);
  assert.ok(first&&second);
  Object.assign(first,{x:205,y:180,vx:0,vy:0});
  Object.assign(second,{x:212,y:180,vx:0,vy:0});
  assert.equal(game.step(farm,1/60).length,1);
 }
 for(let n=0;n<8;n++){
  assert.ok(game.launch(farm,210,100,210).ok);
  Object.assign(game.board(farm).pieces.at(-1),{x:n%2?255:150,y:150+Math.floor(n/2)*95,vx:0,vy:0});
  if(n%2)combine(0);
  for(const [i,piece] of game.board(farm).pieces.entries())Object.assign(piece,{x:i%2?345:75,y:i<2?100:325,vx:0,vy:0});
 }
 assert.equal(farm.artisan.xp,0);
 farm=reload(farm);
 combine(1);
 for(const [i,piece] of game.board(farm).pieces.entries())Object.assign(piece,{x:i%2?345:75,y:i<2?100:325,vx:0,vy:0});
 combine(1);
 combine(2);
 assert.equal(a.entry(farm,"confectionery").xp,125);
 assert.equal(a.entry(farm,"confectionery").batches,1);
 assert.equal(a.entry(farm,"confectionery").products,7);
 assert.equal(game.remaining(farm,id),0);
 farm=reload(farm);
 assert.equal(game.step(farm,1/60).length,0);
 assert.equal(farm.artisan.xp,125);
 assert.ok(game.board(farm).pieces[0].level<spec.RADII.length);
});
