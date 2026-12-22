const assert = require("node:assert/strict");
const rules = require("../public/games/sunpatch-simple/core.js");
require("../public/games/sunpatch-simple/market-core.js");
const bakery = require("../public/games/sunpatch-simple/bakery-core.js");
const ops = rules.operations;
function fixture(site, id) {
  const farm = rules.initial();
  farm.coins = 100000000;
  farm.bakery.level = 1;
  if (farm.bakery.factories[site]) farm.bakery.factories[site].tier = 1;
  if (site === "juicery") farm.juicery.tier = 1;
  farm.bakery.staff[id].hired = true;
  farm.bakery.staff[id].paidUntil = 1e10;
  return farm;
}
for (const [site, id] of Object.entries({
  creamery:"creamOperator", chocolateFactory:"chocolateOperator", mill:"millOperator",
  sugarworks:"sugarOperator", bakery:"baker", juicery:"juiceOperator", dairy:"dairy", coop:"coop"
})) {
  const farm = fixture(site,id), plan = ops.teamTrainingQuote(farm,site);
  assert.equal(plan.workers.length,1,site);
  assert.equal(plan.workers[0].key,"bakery:"+id);
  assert.ok(plan.courseCount > 0 && plan.price > 0);
  assert.equal(plan.price,plan.workers.reduce((sum,w)=>sum+w.price,0));
  const before = farm.coins, signature = ops.teamTrainingSignature(plan);
  assert.ok(ops.trainFacilityTeam(farm,site,signature).ok);
  assert.equal(farm.coins,before-plan.price);
  assert.equal(ops.teamTrainingQuote(farm,site).workers.length,0);
  assert.equal(ops.trainFacilityTeam(farm,site,signature).ok,false);
  assert.equal(farm.coins,before-plan.price);
  const saved = JSON.parse(JSON.stringify(farm));
  const restored = rules.normalize(saved);
  const key = "bakery:"+id;
  assert.ok(restored.operations.workforce.people[key].teamTraining,site+" persistence");
  restored.dayClock = plan.workers[0].until;
  assert.ok(ops.finishTraining(restored,restored.dayClock));
  for (const lesson of plan.workers[0].lessons)
    assert.equal(restored.operations.workforce.people[key].levels[lesson.id],lesson.level);
  const next = ops.teamTrainingQuote(restored,site);
  for (const worker of next.workers) for (const lesson of worker.lessons)
    assert.ok(lesson.level <= 3);
}
{
  const farm = fixture("creamery","creamOperator");
  const key = "bakery:creamOperator";
  farm.operations.workforce.people[key] = {levels:{equipment:1,safety:1}};
  const p = ops.teamTrainingQuote(farm,"creamery");
  assert.ok(p.workers[0].lessons.some(l=>l.id==="butter" && l.level===1));
  assert.ok(p.workers[0].lessons.every(l=>!Object.hasOwn(bakery.PROCESSING,l.id)||bakery.PROCESSING[l.id].facility==="creamery"));
  farm.operations.workforce.people[key].levels.butter=3;
  const next=ops.teamTrainingQuote(farm,"creamery");
  assert.ok(!next.workers[0].lessons.some(l=>l.id==="butter"));
  farm.coins=0;
  assert.equal(ops.trainFacilityTeam(farm,"creamery",ops.teamTrainingSignature(next)).ok,false);
  assert.equal(farm.operations.workforce.people[key].teamTraining,undefined);
}
{
  const farm=fixture("mill","millOperator"), key="bakery:millOperator";
  farm.operations.workforce.extra[key] = {1:{hired:true,name:"Evening worker",paidUntil:1e10,levels:{}}};
  const p=ops.teamTrainingQuote(farm,"mill");
  assert.equal(p.workers.length,2);
  assert.equal(p.workers[1].shift,1);
  assert.ok(ops.trainFacilityTeam(farm,"mill",ops.teamTrainingSignature(p)).ok);
  assert.ok(farm.operations.workforce.extra[key][1].teamTraining);
  assert.equal(ops.shift(farm,key,farm.bakery.staff.millOperator), "working");
}
{
  const farm=fixture("creamery","processor");
  farm.bakery.staff.processor.skills=["butter"];
  farm.operations.workforce.people["bakery:processor"]={levels:{equipment:1,safety:1}};
  const plan=ops.teamTrainingQuote(farm,"creamery");
  assert.equal(plan.workers[0].key,"bakery:processor");
  assert.ok(plan.workers[0].lessons.some(l=>l.id==="butter"));
  assert.equal(ops.teamTrainingQuote(farm,"mill").workers.length,0);
}
console.log("Facility team training passed.");
