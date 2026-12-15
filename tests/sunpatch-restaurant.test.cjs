const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core.js");
require(base+"market-core.js");
require(base+"bakery-core.js");
const restaurant=require(base+"restaurant-core.js");
const map=restaurant.geometry(require(base+"restaurant-starter-layout.json"));
const sim=rules.restaurant;

function fixture(){
 const farm=rules.initial();
 farm.coins=100000;
 farm.unlocked=48;
 farm.market.stock={carrot:60,corn:40};
 farm.bakery.pantry={milk:30,eggs:40,butter:40};
 assert.ok(sim.build(farm).ok);
 return farm;
}
const party=farm=>farm.restaurant.parties[0];
function advance(farm,until,limit=800){
 for(let step=0;step<limit;step++){
  if(until())return;
  sim.tick(farm,map,100);
 }
 assert.fail("Timed out: "+JSON.stringify({parties:farm.restaurant.parties,claims:farm.restaurant.claims}));
}
function start(farm,action,id=party(farm)?.id){
 const result=sim.interact(farm,map,id+":"+action);
 assert.ok(result.ok,result.message);
}
function act(farm,action,phase){
 const id=party(farm).id;
 start(farm,action,id);
 advance(farm,()=>phase===null?!farm.restaurant.parties.some(entry=>entry.id===id):party(farm).phase===phase);
}
const roundTrip=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));

test("construction protects seed reserve and legacy farms retain progression",()=>{
 const old=rules.initial();
 delete old.restaurant;
 old.coins=8050;old.unlocked=24;
 const restored=roundTrip(old);
 assert.equal(restored.restaurant.built,false);
 assert.equal(restored.unlocked,24);
 assert.equal(restored.coins,8050);
 assert.equal(sim.build(restored).ok,false);
 const farm=fixture();
 assert.equal(farm.coins,100000-restaurant.catalog.STARTER.price);
 assert.equal(rules.restaurant.build(farm).ok,false);
});

test("manual service accounts for exact ingredients, plates and revenue through repeated save restoration",()=>{
 let farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"seat","seated");
 act(farm,"takeOrder","ordered");
 assert.equal(farm.market.stock.carrot,56);
 assert.equal(farm.bakery.pantry.milk,28);
 farm=roundTrip(farm);
 assert.equal(farm.restaurant.parties[0].order.length,2);
 const cash=farm.coins;
 start(farm,"cook");
 assert.equal(sim.interact(farm,map,party(farm).id+":cook").ok,false);
 advance(farm,()=>farm.restaurant.claims.player?.state==="working");
 for(let i=0;i<8;i++)sim.tick(farm,map,100);
 farm=roundTrip(farm);
 assert.equal(farm.restaurant.claims.player.remaining,3700);
 advance(farm,()=>party(farm).phase==="cooked");
 assert.equal(party(farm).order,undefined);
 act(farm,"plate","ready");
 start(farm,"serve");
 advance(farm,()=>farm.restaurant.claims.player?.carrying);
 farm=roundTrip(farm);
 advance(farm,()=>party(farm).phase==="payment");
 assert.equal(farm.coins,cash);
 farm=roundTrip(farm);
 act(farm,"collectPayment","dirty");
 assert.equal(farm.coins,cash+250);
 farm=roundTrip(farm);
 assert.equal(sim.interact(farm,map,party(farm).id+":collectPayment").ok,false);
 act(farm,"clearTable","cleared");
 act(farm,"wash","washed");
 act(farm,"resetTable",null);
 assert.equal(farm.restaurant.plates.length,12);
 assert.ok(farm.restaurant.plates.every(plate=>plate.state==="clean"));
 assert.equal(farm.coins,cash+250);
 assert.equal(farm.ledger["day-1"].revenue,250);
 assert.equal(farm.market.stock.carrot,56);
});

test("qualified restaurant hires use the shared roster, payroll, leave and task scheduling",()=>{
 let farm=fixture();
 for(const role of restaurant.roles){
  const position=restaurant.key(role);
  const candidate=rules.operations.recruitOptions(farm,position)[0];
  assert.ok(candidate);
  const hire=rules.operations.recruit(farm,position,candidate.id);
  assert.ok(hire.ok,hire.message);
  assert.ok(rules.operations.person(farm,position).identity);
 }
 const identities=restaurant.roles.map(role=>rules.operations.person(farm,restaurant.key(role)).identity);
 assert.equal(new Set(identities).size,3);
 assert.equal(farm.ledger["day-1"].wages,500);
 const opening=map.layout.playerSpawn;
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"seat","seated");
 advance(farm,()=>farm.restaurant.claims.chef?.state==="working");
 const chef=rules.operations.person(farm,"restaurant:chef");
 chef.leaveUntil=rules.dayEnd(farm.dayClock);
 sim.tick(farm,map,100);
 assert.equal(farm.restaurant.claims.chef,undefined);
 assert.equal(sim.staffStatus(farm,"chef"),"leave");
 assert.equal(party(farm).phase,"ordered");
 chef.leaveUntil=0;
 advance(farm,()=>party(farm).phase==="dirty");
 assert.notDeepEqual(farm.restaurant.actors.chef.pos,opening);
 act(farm,"clearTable","cleared");
 advance(farm,()=>party(farm).phase==="washed");
 act(farm,"resetTable",null);
 const next=party(farm).id;
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"seat","seated");
 advance(farm,()=>party(farm)?.phase==="dirty");
 assert.equal(party(farm).id,next);
 assert.ok(farm.restaurant.served>=3);
 farm=roundTrip(farm);
 assert.deepEqual(restaurant.roles.map(role=>rules.operations.person(farm,restaurant.key(role)).identity),identities);
 farm.dayClock=rules.dayEnd(farm.dayClock);
 assert.equal(sim.payroll(farm),true);
 assert.equal(sim.payroll(farm),false);
 assert.equal(farm.ledger["day-2"].wages,500);
});

test("two simultaneous orders cannot claim the same workstation or double charge stock",()=>{
 const farm=fixture();
 advance(farm,()=>farm.restaurant.parties.filter(entry=>entry.phase==="waiting").length===2);
 const [first,second]=farm.restaurant.parties;
 start(farm,"seat",first.id);
 advance(farm,()=>first.phase==="seated");
 start(farm,"seat",second.id);
 advance(farm,()=>second.phase==="seated");
 assert.notEqual(first.table,second.table);
 act(farm,"takeOrder","ordered");
 start(farm,"takeOrder",second.id);
 advance(farm,()=>second.phase==="ordered");
 assert.equal(farm.bakery.pantry.eggs,36);
 assert.ok(sim.hire(farm,"chef").ok);
 sim.tick(farm,map,100);
 const tasks=sim.taskOptions(farm,map);
 assert.equal(tasks.find(task=>task.party===second.id).blocker,"Station in use");
 assert.equal(sim.interact(farm,map,second.id+":cook").ok,false);
 assert.equal(farm.bakery.pantry.eggs,36);
});

test("dismissal returns unused graded stock without taking protected Market orders",()=>{
 const farm=fixture();
 rules.production.add(farm,"pantry","milk",{premium:30});
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"seat","seated");
 farm.production.commercial.order={items:{carrot:59},grade:"standard",due:2,accepted:true};
 const option=sim.taskOptions(farm,map).find(task=>task.action==="takeOrder");
 assert.match(option.blocker,/Need 3 Carrot/);
 assert.equal(sim.interact(farm,map,option.id).ok,false);
 assert.equal(farm.market.stock.carrot,60);
 farm.market.stock.carrot=90;
 act(farm,"takeOrder","ordered");
 const id=party(farm).id;
 assert.equal(rules.production.grades(farm,"pantry","milk").premium,28);
 assert.ok(sim.dismissParty(farm,id).ok);
 assert.equal(rules.production.grades(farm,"pantry","milk").premium,30);
 assert.equal(farm.market.stock.carrot,90);
 assert.equal(sim.dismissParty(farm,id).ok,false);
 advance(farm,()=>party(farm).phase==="washed");
});
