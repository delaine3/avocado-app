const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const market=require("../public/games/sunpatch-simple/market-core");
const {operations:ops,production,juicery:press}=rules;
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:650,coins:4000000,farmhouse:6,dayClock:120000});
 farm.market.tier=2;
 farm.bakery.level=5;
 return farm;
}

test("a permanent relief interview needs no vacancy and agreed terms retain identity across reload",()=>{
 let farm=estate();
 const key="reserve:0";
 assert.ok(!ops.gapAt(farm,key,1,0));
 const [first,candidate]=ops.recruitOptions(farm,key);
 assert.notEqual(first.profile.personality,candidate.profile.personality);
 const {fee,minimum}=candidate;
 const cash=farm.coins;
 assert.ok(ops.recruit(farm,key,candidate.id,"commute","negotiate").ok);
 assert.equal(farm.coins,cash-fee-minimum);
 const identity=ops.person(farm,key).identity;
 farm=reload(farm);
 assert.equal(ops.person(farm,key).identity,identity);
 assert.equal(ops.person(farm,key).name,candidate.name);
});

test("community projects wait for the player, charge once and keep a saved employee history",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 const identity=ops.person(farm,"market").identity;
 const code=identity+":1";
 farm.operations.workforce.life.pending[code]={identity,kind:"garden",started:1,ends:11};
 const cash=farm.coins;
 assert.equal(ops.estateRequests(farm)[0].fee,360);
 assert.ok(ops.decideEstate(farm,code,"approve").ok);
 assert.equal(farm.coins,cash-360);
 farm=reload(farm);
 assert.equal(ops.estateRequests(farm).length,0);
 assert.ok(farm.operations.workforce.life.history.some(item=>item.identity===identity&&item.decision==="approve"));
 assert.equal(ops.decideEstate(farm,code,"approve").ok,false);
 assert.equal(farm.coins,cash-360);
});

test("two paid mill operators start independent lines and both release their saved output",()=>{
 let farm=estate();
 for(let i=0;i<3;i++)assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.expandLine(farm,"mill").ok);
 assert.ok(bakery.hireStaff(farm,"millOperator").ok);
 assert.ok(bakery.hireStaff(farm,"millAssistant").ok);
 farm.market.stock.wheat=160;
 bakery.tick(farm,25000,farm.dayClock);
 let jobs=farm.bakery.factories.mill.jobs;
 assert.equal(jobs.length,2);
 assert.equal(jobs.filter(job=>job.sideLine).length,1);
 assert.equal(jobs[0].startedAt,jobs[1].startedAt);
 const produced=jobs.reduce((sum,job)=>sum+job.count,0);
 farm=reload(farm);
 jobs=farm.bakery.factories.mill.jobs;
 assert.equal(jobs.filter(job=>job.sideLine).length,1);
 bakery.tick(farm,Math.max(...jobs.map(job=>job.dueAt))-farm.bakery.clock+100,farm.dayClock);
 assert.equal((farm.market.stock.flour||0)+(farm.bakery.pantry.flour||0),produced);
});

test("the tasting press gathers graded field fruit and saves its puzzle alongside automatic production",()=>{
 let farm=estate();
 assert.ok(press.upgrade(farm).ok);
 assert.ok(ops.recruit(farm,"bakery:juiceOperator",0,"commute").ok);
 farm.market.stock.carrot=120;
 assert.ok(press.configure(farm,"carrotJuice","market",true,"rack",{}).ok);
 assert.ok(press.tick(farm,250));
 const automatic=farm.juicery.job.count;
 farm.market.stock.carrot=0;
 const field=production.stock(farm,"crate:0");
 field.carrot=25;production.add(farm,"crate:0","carrot",{premium:25});
 const quote=press.quoteArtisan(farm,"carrotJuice","routine");
 assert.equal(quote.reason,"");
 assert.ok(press.startArtisan(farm,"carrotJuice","routine").ok);
 assert.equal(field.carrot,25-quote.committed);
 farm=reload(farm);
 assert.ok(farm.juicery.job);
 const run=farm.juicery.run;
 assert.ok(press.tick(farm,100000));
 for(const [from,to] of (run.solution||require("../public/games/sunpatch-simple/artisan-puzzle").solve(run).path).slice())assert.ok(press.move(farm,from,to).ok);
 assert.ok(press.settleSolved(farm).ok);
 assert.equal(farm.juicery.finished.carrotJuice,automatic);
 assert.equal(rules.artisan.total(farm,"juice-finished","carrotJuice"),quote.committed);
 assert.equal(press.settleSolved(farm),null);
});


test("specialist logistics employees move real stock without needing a dispatcher on duty",()=>{
 const farm=estate(),logistics=rules.logistics;
 for(let i=0;i<3;i++)assert.ok(logistics.upgrade(farm).ok);
 assert.ok(press.upgrade(farm).ok);
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 for(const id of ["ingredientRunner","storageKeeper"])assert.ok(ops.recruit(farm,"bakery:"+id,0,"commute").ok);
 farm.market.stock.carrot=100;
 farm.market.stock.flour=market.stockCapacity(farm,"flour");
 const capacity=bakery.pantryCapacity(farm);
 farm.bakery.pantry.flour=capacity;
 farm.production.reserve.flour=rules.production.reserveCapacity(farm);
 farm.production.holding.flour=150;
 assert.ok(logistics.tick(farm));
 assert.ok(farm.juicery.intake.carrot>0);
 assert.ok(farm.logistics.warehouse.flour>0);
 assert.equal(farm.market.stock.carrot+farm.juicery.intake.carrot,100);
 assert.equal(farm.bakery.pantry.flour,capacity);
 assert.equal((farm.production.holding.flour||0)+farm.logistics.warehouse.flour,150);
 assert.match(farm.operations.workforce.activity["bakery:ingredientRunner"].label,/carrot/i);
 assert.match(farm.operations.workforce.activity["bakery:storageKeeper"].label,/flour/i);
});

test("a separately staffed second market counter serves another eligible customer on the same tick",()=>{
 let farm=estate();
 const key="bakery:marketAssistant";
 assert.deepEqual(ops.recruitOptions(farm,key),[]);
 const price=market.counterQuote(farm).price,cash=farm.coins;
 assert.ok(market.expandCounter(farm).ok);
 assert.equal(farm.coins,cash-price);
 assert.ok(market.hire(farm).ok);
 assert.ok(ops.recruit(farm,key,0,"commute").ok);
 farm.market.stock.carrot=20;
 farm.market.orders=[{id:90,name:"First",items:{carrot:4},dueAt:14000,reward:40},
  {id:91,name:"Second",items:{carrot:5},dueAt:14000,reward:50}];
 const hands=market.tick(farm,3000,farm.dayClock,true);
 assert.equal(hands.events.filter(event=>event.type==="served").length,0);
 const result=market.tick(farm,3000);
 assert.deepEqual(result.events.filter(event=>event.type==="served").map(event=>event.order.id),[90,91]);
 assert.notEqual(result.events[0].worker,result.events[1].worker);
 assert.equal(farm.market.stock.carrot,11);
 const {nextCounterAt}=farm.market;
 farm=reload(farm);
 assert.equal(farm.market.secondCounter,true);
 assert.equal(farm.market.nextCounterAt,nextCounterAt);
 assert.equal(ops.employeeDuty(farm,key).state,"waiting");
});
