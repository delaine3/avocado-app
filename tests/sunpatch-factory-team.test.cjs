const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core"),bakery=require(base+"bakery-core"),drop=require(base+"creamery-drop-core");
require(base+"market-core");
const ops=rules.operations;
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{coins:1000000,unlocked:48,harvests:650,farmhouse:6});
 farm.market.tier=2;farm.bakery.level=4;return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));

test("factory team learns missing products one level at a time across save and reload",()=>{
 let farm=estate();farm.bakery.factories.mill.tier=1;
 const id=Object.keys(bakery.STAFF).find(id=>bakery.STAFF[id].facility==="mill"),key="bakery:"+id;
 farm.bakery.staff[id]={hired:true,skills:["flour"],paidUntil:10000};
 farm.operations.workforce.extra[key]={2:{hired:true,name:"Night miller",skills:[],levels:{},paidUntil:10000}};
 const plan=bakery.factoryTrainingQuote(farm,"mill");
 assert.equal(plan.workers.length,2);
 assert.deepEqual(plan.workers[0].products,["cornmeal"]);
 const coins=farm.coins;assert.ok(bakery.trainFactoryTeam(farm,"mill").ok);
 assert.equal(farm.coins,coins-plan.price);
 assert.equal(bakery.trainFactoryTeam(farm,"mill").ok,false);
 farm=reload(farm);bakery.tick(farm,0,1e8);
 assert.equal(ops.person(farm,key).levels.cornmeal,1);
 assert.deepEqual(farm.operations.workforce.extra[key][2].levels,{flour:1,cornmeal:1});
 assert.ok(bakery.factoryTrainingQuote(farm,"mill").workers.every(w=>w.level===1));
});
test("assigning a vacant overnight shift keeps the same employee on future rosters",()=>{
 let farm=estate();farm.operations.workforce.hours["field:0"]=2;
 assert.ok(ops.reserveHire(farm,0).ok);
 const who=ops.person(farm,"reserve:0").identity;
 assert.ok(ops.assignGap(farm,"field:0",2,2,"reserve:0").ok);
 farm=reload(farm);
 assert.equal(farm.operations.workforce.extra["field:0"][2].identity,who);
 assert.equal(ops.staffingSlot(farm,"field:0",4,2).state,"staffed");
 assert.equal(ops.staffingSlot(farm,"field:0",1,2).state,"uncovered");
});
test("cultured dairy earnings persist separately from current pantry stock",()=>{
 let farm=estate();farm.bakery.factories.creamery.tier=1;
 const round=farm.bakery.creameryRound=drop.create("cultured");
 round.drops=2;round.merges=1;round.best=1;round.events.push({tier:1});
 bakery.stepCreamery(farm,0);farm=reload(farm);
 assert.equal(rules.production.stockBalance(farm,"pantry","amasi").total,2);
 const lot=rules.artisan.lots(farm,"pantry","amasi")[0];rules.artisan.take(farm,"pantry",lot.code,2);
 assert.equal(rules.production.stockBalance(farm,"pantry","amasi").total,0);
 assert.equal(farm.bakery.creameryRound.rewards.amasi.pantry,2);
});
test("a future day vacancy gets a regular employee, while their leave gets dated cover",()=>{
 let farm=estate();ops.reserveHire(farm,0);
 const who=ops.person(farm,"reserve:0").identity;
 assert.ok(ops.assignGap(farm,"field:0",2,0,"reserve:0").ok);
 farm=reload(farm);
 assert.equal(ops.person(farm,"field:0").identity,who);
 assert.equal(ops.staffingSlot(farm,"field:0",3,0).state,"regular");
 ops.reserveHire(farm,0);
 const day=rules.WORKER_DAY_MS;
 Object.assign(ops.person(farm,"field:0"),{leaveFrom:day,leaveUntil:2*day});
 assert.ok(ops.assignGap(farm,"field:0",2,0,"reserve:0").ok);
 assert.equal(ops.staffingSlot(farm,"field:0",2,0).state,"relief");
 assert.equal(ops.person(farm,"field:0").identity,who);
});
