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
 assert.equal(bakery.finishMilkRun(farm,"pantry",score).ok,true);assert.equal(farm.market.stock.wheat,10);
 assert.equal(bakery.finishMilkRun(farm,"pantry",score).ok,false);
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 bakery.tick(farm,1,farm.dayClock,false,"dairy");
 const total=quantity+milk.bonus(quantity,score,settings.total);
 assert.equal(rules.artisan.total(farm,"pen:dairy","milk"),total);
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"pantry"}).count,total);
 assert.equal(bakery.collectAnimals(farm,"dairy",{destination:"pantry"}).ok,false);
});
