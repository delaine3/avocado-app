const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const {operations:ops,business}=rules;

function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:300000,farmhouse:5,carrier:4,ownedCarriers:[0,1,2,3,4]});
 farm.cropAccess.corn=true;
 farm.irrigation[0]=3;
 farm.cultivation[0]=1;
 farm.bakery.level=5;
 return farm;
}

test("cultivation and fertilizer quotes match purchases and new cycles, including the harvested yield",()=>{
 const farm=estate();
 assert.ok(rules.plotAction(farm,0,100,"carrot").ok);
 const current={...farm.plots[0].cycle};
 const next=rules.nextCultivation(farm,0);
 const fertilizerBefore=ops.fertilizer(farm,0,"advanced");
 const forecast=rules.cropPreview(farm,"corn",0,"advanced",{cultivationLevel:2});
 const balance=farm.coins;
 assert.ok(rules.improveCultivation(farm,0).ok);
 assert.equal(balance-farm.coins,next.price);
 assert.deepEqual(farm.plots[0].cycle,current);
 const quote=ops.fertilizer(farm,0,"advanced");
 assert.equal(quote.uses,fertilizerBefore.uses);
 assert.ok(ops.fertilize(farm,0,"cash","advanced").ok);
 assert.equal(balance-farm.coins,next.price+quote.price);
 assert.equal(farm.operations.fertilizer[0].until,quote.until);
 assert.equal(rules.dayNumber(quote.until),quote.expiresOn);
 assert.ok(rules.plotAction(farm,1,200,"corn").ok);
 assert.deepEqual(farm.plots[1].cycle,forecast);
 assert.equal(farm.operations.fertilizer[0].remaining,quote.uses-1);
 rules.update(farm,200+forecast.ms-1);
 assert.equal(farm.plots[1].phase,"growing");
 rules.update(farm,200+forecast.ms);
 assert.equal(farm.plots[1].remaining,forecast.yield);
 let harvested=0;
 while(farm.plots[1].phase==="ready"){
  harvested+=rules.plotAction(farm,1,200+forecast.ms).picked;
  if(farm.carried)assert.ok(rules.loadVehicle(farm).ok);
 }
 assert.equal(harvested,forecast.yield);
 farm.dayClock=quote.until;
 assert.equal(ops.fertilizer(farm,0).remaining,0);
 assert.ok(rules.plotAction(farm,2,300+forecast.ms,"corn").ok);
 assert.deepEqual(farm.plots[2].cycle,rules.cropPreview(farm,"corn",0));
});

test("a supplier plan charges the selected blend's deposit and honors the quoted coverage",()=>{
 const farm=estate();
 farm.business.relationships=4;
 const blend=ops.fertilizer(farm,0,"estate");
 const plan=business.supplierQuote(farm,blend.price);
 assert.equal(plan.eligible,true);
 const cash=farm.coins;
 assert.ok(ops.fertilize(farm,0,"terms",blend.blend).ok);
 assert.equal(cash-farm.coins,plan.deposit);
 assert.equal(farm.operations.fertilizer[0].blend,"estate");
 assert.equal(farm.operations.fertilizer[0].remaining,blend.uses);
 assert.equal(farm.business.loans.find(loan=>loan.id==="supplier").balance,plan.balance);
});

test("factory and pantry previews match actual upgraded batch costs, timing, distribution and queue size",()=>{
 const farm=estate();
 farm.bakery.factories.creamery.tier=2;
 farm.bakery.pantry.milk=40;
 const tier=bakery.FACILITIES.creamery.tiers[3],larder=bakery.PANTRY_TIERS[1];
 const forecast=bakery.factoryQuote(farm,"cream","",{tier,pantryLevel:1});
 const balance=farm.coins;
 assert.ok(bakery.upgradeFactory(farm,"creamery").ok);
 assert.ok(bakery.upgradePantry(farm).ok);
 assert.equal(balance-farm.coins,tier.price+larder.price);
 assert.equal(bakery.pantryCapacity(farm),larder.capacity);
 for(let i=0;i<tier.queue;i++){
  const batch=bakery.startProcess(farm,"cream",0,true);
  assert.ok(batch.ok);
  assert.equal(batch.spent,forecast.price);
  assert.equal(batch.job.count,forecast.count);
  assert.equal(batch.job.dueAt-batch.job.startedAt,forecast.durationMs);
 }
 assert.equal(bakery.startProcess(farm,"cream",0,true).ok,false);
 const first=farm.bakery.factories.creamery.jobs[0];
 bakery.tick(farm,first.dueAt,0,false,"creamery");
 assert.equal(bakery.collectProcess(farm,"creamery").count,forecast.count);
 assert.equal(farm.bakery.pantry.cream+farm.market.stock.cream,forecast.count);
 assert.equal(farm.bakery.pantry.milk,40-tier.queue*forecast.ingredients.milk);
 assert.equal(market.stockCapacity(farm),market.MARKET_TIERS[0].storage);
});

test("field work practice preview matches the trained pause and planter walking factor",()=>{
 const farm=estate();
 assert.ok(rules.hirePlanter(farm,0).ok);
 const key="planter:0",row=ops.roster(farm).find(row=>row.key===key);
 const quote=business.courseInfo(farm,key,row.spec.dailyWage);
 const before=ops.fieldWorkTiming(farm,"planter",0);
 const after=ops.fieldWorkTiming(farm,"planter",0,undefined,quote.nextPractice.speed);
 const balance=farm.coins,cost=ops.trainingPrice(row.spec.dailyWage,0);
 assert.ok(ops.train(farm,{key}).ok);
 assert.deepEqual(ops.fieldWorkTiming(farm,"planter",0),before);
 rules.advanceDay(farm,ops.activeTraining(farm,key)[0].remaining,true);
 ops.finishTraining(farm);
 assert.deepEqual(ops.fieldWorkTiming(farm,"planter",0),after);
 assert.ok(after.rest<before.rest);
 assert.ok(after.walkingFactor>before.walkingFactor);
 assert.equal(balance-farm.coins,cost);
});
