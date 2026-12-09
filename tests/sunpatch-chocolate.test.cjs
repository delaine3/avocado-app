const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
function farm(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,harvests:1000,coins:1000000,market:market.initial(),bakery:bakery.initial(),farmhouse:6});
 s.bakery.level=5;s.bakery.pantryLevel=2;s.market.tier=2;
 return s;
}
test("cacao grows into a staffed chocolate supply chain and both replacement desserts can bake",()=>{
 const s=farm();
 assert.ok(rules.unlockCrop(s,"cacao").ok);
 assert.ok(rules.unlockCrop(s,"kiwi").ok);
 assert.ok(bakery.upgradeFactory(s,"chocolateFactory").ok);
 s.production.reserve.cacao=20;
 s.bakery.pantry={sugar:40,flour:30,cream:20,eggs:20,butter:20};
 s.market.stock.kiwi=20;
 s.bakery.licenses={cornCustard:true,pineappleTart:true};
 s.bakery.staff.chocolateOperator={hired:true,paidUntil:rules.WORKER_DAY_MS,skills:["chocolate"],nextAt:0,rotation:0};
 assert.ok(bakery.operatorWork(s,"chocolateOperator").ready);
 const batch=bakery.startProcess(s,"chocolate",0,false,"chocolateOperator","pantry");
 assert.ok(batch.ok);
 s.bakery.clock=batch.job.dueAt+1;batch.job.ready=true;
 assert.ok(bakery.collectProcess(s,"chocolateFactory").ok);
 assert.equal(s.bakery.pantry.chocolate,5);
 assert.ok(bakery.bake(s,"pineappleTart").ok);
 assert.ok(bakery.bake(s,"cornCustard").ok);
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.ok(rules.hasCrop(restored,"cacao"));
 assert.equal(restored.bakery.factories.chocolateFactory.tier,1);
 assert.equal(restored.bakery.jobs.length,2);
});
test("old recipe prep returns ingredients and retains licenses and skills",()=>{
 const s=farm();s.bakery.licenses={cornCustard:true,pineappleTart:true};
 s.bakery.staff.baker={hired:true,paidUntil:rules.WORKER_DAY_MS,skills:["cornCustard","pineappleTart"]};
 delete s.bakery.recipeRevision;
 s.bakery.prep={recipe:"cornCustard",added:[0,1],lots:{0:{organic:7},1:{standard:2}}};
 const restored=rules.normalize(s);
 assert.equal(restored.bakery.prep,null);
 assert.equal(restored.market.stock.corn,7);
 assert.equal(restored.production.lots.market.corn.organic,7);
 assert.equal(restored.bakery.pantry.flour,2);
 assert.ok(restored.bakery.licenses.pineappleTart);
 assert.ok(restored.bakery.staff.baker.skills.includes("pineappleTart"));
});
