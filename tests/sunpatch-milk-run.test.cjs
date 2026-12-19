const test=require("node:test");
const assert=require("node:assert/strict");
const milk=require("../public/games/sunpatch-simple/milk-run-core");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
function run(settings,fill){
 const s=milk.create(settings);
 for(let i=0;i<24000&&!s.done;i++){
  const target=s.bottles.find(b=>!b.result&&Math.abs(b.x-milk.NOZZLE)<=milk.WINDOW);
  milk.step(s,1/120,Boolean(target&&target.fill<fill));
 }
 assert.equal(s.done,true);return s;
}
test("all dairy tiers permit perfect fills",()=>{
 for(let level=1;level<=5;level++){const s=run(milk.config(level,9,5),.92);assert.equal(s.perfect,s.settings.total);assert.equal(s.missed,0);}
});
test("misses do not create points or bonus",()=>{
 const settings=milk.config(1,1),s=run(settings,0);
 assert.equal(s.missed,settings.total);assert.equal(s.points,0);assert.equal(milk.bonus(2,s,settings.total),0);assert.equal(milk.classify({fill:1.1}),"spill");
});
test("production consumes feed once, preserves milk and bounded bonus across reload",()=>{
 let farm=rules.initial();Object.assign(farm,{coins:300000,unlocked:48,farmhouse:5});
 farm.bakery.level=5;farm.bakery.dairyLevel=2;farm.bakery.livestock.dairy.animals=3;farm.market.stock.wheat=12;
 const settings=milk.config(2,3),score=run(settings,.92),quantity=bakery.livestockCycle(farm,"dairy").quantity;
 assert.equal(bakery.finishMilkRun(farm,"pantry",{done:false,total:0}).ok,false);
 assert.equal(farm.market.stock.wheat,12);
 assert.equal(bakery.finishMilkRun(farm,"pantry",score).ok,false);
 assert.equal(bakery.prepareDairyFeed(farm,"wheat").ok,true);
 assert.equal(bakery.finishMilkRun(farm,"pantry",score).ok,true);assert.equal(farm.market.stock.wheat,10);
 assert.equal(bakery.finishMilkRun(farm,"pantry",score).ok,false);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 bakery.tick(farm,1,farm.dayClock,false,"dairy");
 const total=quantity+milk.bonus(quantity,score,settings.total);
 assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),total);
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"pantry"}).count,total);
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"pantry"}).ok,false);
});

test("milk quote matches handcrafted batch and market value without consuming feed",()=>{
 const farm=rules.initial();Object.assign(farm,{coins:300000,unlocked:48,farmhouse:5});
 farm.bakery.level=5;farm.bakery.dairyLevel=2;farm.bakery.livestock.dairy.animals=3;farm.market.stock.wheat=12;
 assert.ok(bakery.prepareDairyFeed(farm,"wheat").ok);
 const score=run(milk.config(2,3),.92),q=bakery.milkRunQuote(farm,"market",score);
 assert.equal(farm.market.stock.wheat,10);
 assert.equal(q.quantity,q.base+q.precision+q.mastery);
 assert.equal(q.market,q.quantity);assert.equal(q.marketValue,q.market*q.unitPrice);
 const cash=farm.coins;
 assert.ok(bakery.finishMilkRun(farm,"market",score).ok);
 bakery.tick(farm,1,farm.dayClock,false,"dairy");
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"market"}).count,q.market);
 const lot=rules.artisan.lots(farm,"market","milk")[0];
 assert.equal(rules.artisan.price(lot),q.marketValue);
 assert.equal(farm.coins,cash);
});

test("perfect, good, and missed fills yield different quantities with whole unit rounding",()=>{
 const score=(perfect,good,missed)=>({done:true,total:10,perfect,good,missed});
 assert.equal(milk.recovered(12,score(10,0,0),10),12);
 assert.equal(milk.recovered(12,score(0,10,0),10),9);
 assert.equal(milk.recovered(12,score(0,0,10),10),0);
 assert.equal(milk.recovered(12,score(5,5,0),10),10);
 assert.equal(milk.recovered(12,score(5,0,5),10),6);
 assert.equal(milk.recovered(2,score(1,0,9),10),1);
 assert.equal(milk.recovered(12,score(10,10,0),10),0);
 assert.equal(milk.bonus(12,score(10,10,0),10),0);
});
test("good and failed batches consume feed and persist their actual recovered yield",()=>{
 for(const fill of [0,.75,.92]){
  let farm=rules.initial();Object.assign(farm,{coins:300000,unlocked:48,farmhouse:5});
  farm.bakery.level=5;farm.bakery.dairyLevel=2;farm.bakery.livestock.dairy.animals=3;farm.market.stock.wheat=12;
  assert.ok(bakery.prepareDairyFeed(farm,"wheat").ok);
  const settings=milk.config(2,3),score=run(settings,fill),q=bakery.milkRunQuote(farm,"market",score);
  assert.equal(q.recovered,milk.recovered(q.base,score,settings.total));
  assert.equal(q.lost,q.base-q.recovered);
  if(fill===0){assert.equal(q.quantity,0);assert.equal(q.marketValue,0);}
  if(fill===.75){assert.equal(q.precision,milk.bonus(q.base,score,settings.total));assert.ok(q.recovered<q.base);}
  assert.ok(bakery.finishMilkRun(farm,"market",score).ok);
  assert.equal(farm.market.stock.wheat,10);
  farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
  bakery.tick(farm,1,farm.dayClock,false,"dairy");
  assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),q.quantity);
  assert.equal(farm.bakery.milkRunRecovered,null);
  if(q.quantity===0){
   assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"market"}).ok,false);
   assert.equal(farm.artisan.xp,0);
  }else assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"market"}).count,q.market);
 }
});

function feedingFarm(){
 const farm=rules.initial();Object.assign(farm,{coins:300000,unlocked:48,farmhouse:5});
 farm.bakery.level=5;farm.bakery.dairyLevel=3;farm.bakery.livestock.dairy.animals=3;
 farm.market.stock.wheat=2;farm.production.reserve.carrot=2;return farm;
}
test("manual feeding is separate, persists across reload and cannot be charged twice",()=>{
 let farm=feedingFarm();
 const score=run(milk.config(3,3),.92);
 assert.equal(bakery.finishMilkRun(farm,"market",score).ok,false);
 assert.ok(bakery.prepareDairyFeed(farm,"wheat").ok);
 assert.equal(farm.market.stock.wheat||0,0);
 assert.equal(farm.bakery.nextMilkAt,0);
 assert.equal(farm.bakery.dairyPrepared.grade,"premium");
 assert.equal(bakery.prepareDairyFeed(farm,"carrot").ok,false);
 assert.equal(farm.production.reserve.carrot,2);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 bakery.tick(farm,60000,farm.dayClock,false,"dairy");
 assert.equal(farm.bakery.nextMilkAt,0);
 assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),0);
 assert.equal(farm.bakery.livestock.dairy.stored,0);
 assert.equal(farm.bakery.dairyPrepared.crop,"wheat");
 const quote=bakery.milkRunQuote(farm,"market",score);
 assert.equal(quote.feedPrepared,true);assert.equal(quote.grade,"premium");
 assert.ok(bakery.finishMilkRun(farm,"market",score).ok);
 assert.equal(farm.bakery.dairyPrepared,null);
 assert.equal(farm.production.reserve.carrot,2);
 bakery.tick(farm,1,farm.dayClock,false,"dairy");
 assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),quote.quantity);
});
test("staff can use prepared feed without a second charge or an artisan reward",()=>{
 let farm=feedingFarm();
 assert.ok(bakery.prepareDairyFeed(farm,"wheat").ok);
 assert.ok(bakery.feedAnimals(farm,"dairy","wheat",true).ok);
 assert.equal(farm.bakery.dairyPrepared,null);
 assert.equal(farm.production.reserve.carrot,2);
 bakery.tick(farm,bakery.livestockCycle(farm,"dairy",{assisted:true}).interval,farm.dayClock,false,"dairy");
 assert.ok(farm.bakery.livestock.dairy.stored>0);
 assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),0);
});

test("perfect fills double normal milk output while good fills earn smaller bonuses",()=>{
 const score=(perfect,good,missed)=>({done:true,total:10,perfect,good,missed});
 assert.equal(milk.bonus(12,score(10,0,0),10),12);
 assert.equal(milk.bonus(12,score(0,10,0),10),3);
 assert.equal(milk.bonus(12,score(5,5,0),10),7);
 assert.equal(milk.bonus(12,score(0,0,10),10),0);
});
