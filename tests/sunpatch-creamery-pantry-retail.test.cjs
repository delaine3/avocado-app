const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core"),bakery=require(base+"bakery-core"),market=require(base+"market-core");
const drop=require(base+"creamery-drop-core"),catalog=require(base+"creamery-catalog");

for(const [collection,group] of Object.entries(catalog.collections)){
 test(group.name+" pantry rewards survive Market staging between drops and after reload",()=>{
  let farm=rules.initial();
  farm.bakery.level=4;farm.market.tier=2;farm.bakery.factories.creamery.tier=1;
  const round=farm.bakery.creameryRound=drop.create(collection);
  round.next=0;
  assert.ok(drop.drop(round,145));round.cooldown=0;round.next=0;
  assert.ok(drop.drop(round,146));
  bakery.stepCreamery(farm,1/60,"pantry");
  const expected=rules.production.stockTotals(farm,"pantry");
  assert.equal(expected[group.products[0].id],1);assert.ok(expected[group.products[1].id]>=1);
  market.stageFinishedRetail(farm,100);
  round.cooldown=0;assert.ok(drop.drop(round,240));
  assert.deepEqual(rules.production.stockTotals(farm,"pantry"),expected);
  farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
  market.stageFinishedRetail(farm,100);
  assert.deepEqual(rules.production.stockTotals(farm,"pantry"),expected);
 });
}
