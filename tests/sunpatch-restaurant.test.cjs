const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core.js");
require(base+"market-core.js");
require(base+"bakery-core.js");
const restaurant=require(base+"restaurant-core.js");
const layout=require(base+"restaurant-starter-layout.json");
const map=restaurant.geometry(layout);
const sim=rules.restaurant;

function fixture(){
 const farm=rules.initial();
 farm.coins=100000;
 farm.unlocked=48;
 farm.bakery.level=3;
 farm.market.stock={carrot:60,corn:40};
 farm.bakery.pantry={milk:30,eggs:40,butter:30};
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
 act(farm,"welcome","welcomed");
 act(farm,"seat","seated");
 act(farm,"takeOrder","ordered");
 assert.equal(farm.market.stock.carrot,56);
 assert.equal(farm.bakery.pantry.milk,28);
 farm=roundTrip(farm);
 assert.equal(farm.restaurant.parties[0].order.length,2);
 const cash=farm.coins;
 act(farm,"prepare","prepared");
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
 start(farm,"wash");
 advance(farm,()=>farm.restaurant.claims.player?.carrying);
 assert.deepEqual(farm.restaurant.actors.player.pos,map.fixtures[party(farm).table].interact);
 farm=roundTrip(farm);
 assert.equal(farm.restaurant.claims.player.carrying,true);
 advance(farm,()=>party(farm).phase==="washed");
 assert.deepEqual(farm.restaurant.actors.player.pos,map.fixtures["sink-1"].interact);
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
 const wages=restaurant.roles.reduce((sum,role)=>sum+restaurant.catalog.ROLES[role].dailyWage,0);
 assert.equal(new Set(identities).size,5);
 assert.equal(farm.ledger["day-1"].wages,wages);
 let first=1;
 advance(farm,()=>farm.restaurant.claims.chef?.state==="working");
 const chef=rules.operations.person(farm,"restaurant:chef");
 chef.leaveUntil=rules.dayEnd(farm.dayClock);
 sim.tick(farm,map,100);
 assert.equal(farm.restaurant.claims.chef,undefined);
 assert.equal(sim.staffStatus(farm,"chef"),"leave");
 assert.ok(["ordered","prepared"].includes(party(farm).phase));
 chef.leaveUntil=0;
 advance(farm,()=>!farm.restaurant.parties.some(entry=>entry.id===first));
 assert.notDeepEqual(farm.restaurant.actors.chef.pos,map.layout.playerSpawn);
 advance(farm,()=>farm.restaurant.served>=4);
 assert.equal(farm.ledger["day-1"].revenue,550);
 farm=roundTrip(farm);
 assert.deepEqual(restaurant.roles.map(role=>rules.operations.person(farm,restaurant.key(role)).identity),identities);
 farm.dayClock=rules.WORKER_DAY_MS/2;
 for(const role of restaurant.roles)assert.equal(sim.staffStatus(farm,role),"closed");
 farm.dayClock=rules.dayEnd(farm.dayClock);
 assert.equal(sim.payroll(farm),true);
 assert.equal(sim.payroll(farm),false);
 assert.equal(farm.ledger["day-2"].wages,wages);
});

test("two simultaneous orders cannot claim the same workstation or double charge stock",()=>{
 const farm=fixture();
 advance(farm,()=>farm.restaurant.parties.filter(entry=>entry.phase==="waiting").length===2);
 const [first,second]=farm.restaurant.parties;
 start(farm,"welcome",first.id);
 advance(farm,()=>first.phase==="welcomed");
 start(farm,"seat",first.id);
 advance(farm,()=>first.phase==="seated");
 start(farm,"welcome",second.id);
 advance(farm,()=>second.phase==="welcomed");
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
 assert.equal(sim.interact(farm,map,second.id+":prepare").ok,false);
 assert.equal(farm.bakery.pantry.eggs,36);
});

test("dismissal returns unused graded stock without taking protected Market orders",()=>{
 const farm=fixture();
 rules.production.add(farm,"pantry","milk",{premium:30});
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");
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

test("purchased kitchen and seating preserve the starter layout and unlock seasonal and supplier menus",()=>{
 let farm=fixture();
 assert.ok(sim.upgrade(farm,"seating").ok);
 assert.ok(sim.upgrade(farm,"kitchen").ok);
 assert.equal(sim.upgrade(farm,"kitchen").ok,false);
 assert.equal(sim.activeMap(farm,layout).tables.length,3);
 assert.ok(sim.activeMap(farm,layout).fixtures["oven-1"]);
 assert.equal(sim.menuFor(farm).length,3);
 farm.restaurant.expandedMenu=true;
 assert.ok(sim.menuFor(farm).includes("berryJuice"));
 assert.ok(!sim.menuFor(farm).includes("mushroomRisotto"));
 farm.restaurant.suppliers=true;
 assert.ok(sim.menuFor(farm).includes("mushroomRisotto"));
 assert.deepEqual(sim.ingredients(farm,"mushroomRisotto",2).missing.map(item=>item.id),["mushrooms","rice"]);
 assert.equal(sim.seasonalTheme(farm),"spring");
 farm.dayClock=6*rules.WORKER_DAY_MS;
 assert.equal(sim.seasonalTheme(farm),"festival");
 farm.dayClock=7*rules.WORKER_DAY_MS;
 assert.equal(sim.seasonalTheme(farm),"summer");
 assert.ok(sim.menuFor(farm).includes("orangeJuice"));
 farm=roundTrip(farm);
 assert.deepEqual(farm.restaurant.upgrades,{seating:true,kitchen:true});
 assert.equal(farm.restaurant.suppliers,true);
 assert.equal(farm.coins,72500);
});

test("supplier meals wait for deliveries and historical ordered lots are billed exactly once",()=>{
 let farm=fixture();
 farm.restaurant.suppliers=true;
 advance(farm,()=>party(farm)?.phase==="waiting");
 party(farm).recipe="mushroomRisotto";
 act(farm,"welcome","welcomed");act(farm,"seat","seated");
 const funds=farm.coins;
 assert.match(sim.taskOptions(farm,map).find(task=>task.action==="takeOrder").blocker,/Mushrooms/);
 assert.equal(sim.interact(farm,map,party(farm).id+":takeOrder").ok,false);
 assert.equal(farm.coins,funds);
 for(const id of ["mushrooms","rice"])assert.ok(sim.stockroom.enqueue(farm,id,2).ok);
 farm.dayClock=farm.restaurant.shipments.at(-1).due;
 assert.ok(sim.stockroom.deliver(farm));
 assert.equal(farm.coins,funds-112);
 act(farm,"takeOrder","ordered");
 act(farm,"prepare","prepared");
 assert.equal(farm.coins,funds-112);
 farm=roundTrip(farm);
 assert.equal(farm.restaurant.finance.suppliers,112);
 assert.equal(farm.market.stock.mushrooms,undefined);
 assert.equal(sim.interact(farm,map,party(farm).id+":prepare").ok,false);
 // Older saves staged supplier lots directly. Those reservations retain their original bill.
 party(farm).phase="ordered";
 party(farm).order=party(farm).order.map(entry=>["rice","mushrooms"].includes(entry.id)?{...entry,from:"supplier"}:entry);
 farm=roundTrip(farm);
 act(farm,"prepare","prepared");
 assert.equal(farm.coins,funds-224);
});

test("the original working cook claim resumes after the new preparation stage is introduced",()=>{
 let farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");act(farm,"takeOrder","ordered");
 act(farm,"prepare","prepared");start(farm,"cook");
 advance(farm,()=>farm.restaurant.claims.player.state==="working");
 party(farm).phase="ordered";
 farm=roundTrip(farm);
 assert.equal(party(farm).phase,"prepared");
 advance(farm,()=>party(farm).phase==="cooked");
 assert.equal(farm.market.stock.carrot,56);
});

test("the shared relief rota exposes restaurant jobs and a staffed manager can run service without the player",()=>{
 const farm=fixture();
 assert.ok(rules.operations.coverageWeek(farm).some(entry=>entry.row.key==="restaurant:chef"));
 for(const role of ["manager","server","chef","dishwasher"])assert.ok(sim.hire(farm,role).ok);
 for(let step=0;step<800&&farm.restaurant.served<4;step++)sim.tick(farm,map,100,true);
 assert.ok(farm.restaurant.served>=4);
 assert.deepEqual(farm.restaurant.actors.player.pos,map.layout.playerSpawn);
 assert.ok(farm.ledger["day-1"].revenue>=500);
});

test("a qualified existing relief employee actually runs the restaurant kitchen",()=>{
 const farm=fixture(),ops=rules.operations;
 farm.farmhouse=4;
 assert.ok(ops.reserveHire(farm,0).ok);
 const reserve=ops.person(farm,"reserve:0");
 reserve.certifications=["equipment","allergens","safety"];
 const booking=ops.bookGap(farm,"restaurant:chef",2,0,"reserve:0");
 assert.ok(booking.ok,booking.message);
 farm.dayClock=rules.dayEnd(farm.dayClock);
 ops.tickRota(farm);
 assert.equal(sim.staffStatus(farm,"chef"),"working");
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");act(farm,"takeOrder","ordered");
 advance(farm,()=>party(farm).phase==="ready");
 assert.equal(farm.restaurant.staff.chef.hired,false);
 assert.equal(ops.coverIdentity(farm,"restaurant:chef"),"reserve:0");
 assert.equal(ops.reliefAssignment(farm,"reserve:0"),"restaurant:chef");
});

test("premium service pays based on the lowest actual ingredient grade, without changing the recipe quantity",()=>{
 const farm=fixture();
 rules.production.add(farm,"market","carrot",{organic:60});
 rules.production.add(farm,"pantry","milk",{premium:30});
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");act(farm,"takeOrder","ordered");
 act(farm,"prepare","prepared");act(farm,"cook","cooked");
 assert.equal(party(farm).grade,"premium");
 act(farm,"plate","ready");act(farm,"serve","eating");
 advance(farm,()=>party(farm).phase==="payment");
 act(farm,"collectPayment","dirty");
 assert.equal(farm.ledger["day-1"].revenue,263);
 assert.deepEqual(rules.production.grades(farm,"market","carrot"),{organic:56});
});

test("corrected desserts use canonical raw ingredients and resume historical reserved lots",()=>{
 const farm=fixture(),catalog=restaurant.catalog;
 assert.deepEqual(catalog.MENU.kiwiCheesecake.inputs.map(item=>item.id),["kiwi","cream","sugar","flour"]);
 assert.deepEqual(catalog.MENU.chocolateBrownie.inputs.map(item=>item.id),["chocolate","flour","sugar","eggs"]);
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");
 party(farm).recipe="kiwiCheesecake";
 party(farm).phase="prepared";
 party(farm).order=[{id:"cornCustard",from:"baked",lot:{standard:2}}];
 const restored=roundTrip(farm);
 assert.equal(party(restored).phase,"prepared");
 assert.equal(party(restored).order[0].id,"cornCustard");
 const stock=restored.market.stock.carrot;
 act(restored,"cook","cooked");
 assert.equal(restored.market.stock.carrot,stock);
 assert.equal(party(restored).order,undefined);
});

test("a stockroom order is bounded, survives reload in transit, and dispatches exact graded farm lots",()=>{
 let farm=fixture();
 const stock=sim.stockroom;
 rules.production.add(farm,"market","carrot",{premium:60});
 const before=farm.coins;
 farm.production.commercial.order={items:{carrot:55},grade:"standard",due:2,accepted:true};
 const delivery=stock.enqueue(farm,"carrot",12);
 assert.ok(delivery.ok,delivery.message);
 assert.equal(farm.market.stock.carrot,55);
 assert.equal(farm.restaurant.shipments[0].lot.premium,5);
 assert.equal(stock.count(farm.restaurant),0);
 farm=roundTrip(farm);
 assert.equal(stock.deliver(farm),false);
 farm.dayClock=farm.restaurant.shipments[0].due;
 assert.equal(stock.deliver(farm),true);
 assert.equal(stock.deliver(farm),false);
 assert.equal(farm.restaurant.stock.carrot.premium,5);
 assert.equal(farm.coins,before);
 farm.restaurant.suppliers=true;
 const purchase=stock.enqueue(farm,"mushrooms",2);
 assert.ok(purchase.ok,purchase.message);
 assert.equal(farm.coins,before-68);
 assert.equal(farm.restaurant.finance.suppliers,68);
 assert.equal(farm.market.stock.mushrooms,undefined);
 farm.production.commercial.order={items:{carrot:55},grade:"standard",due:2,accepted:true};
 assert.equal(stock.quote(farm,"carrot",12,false).reason,"No unreserved farm stock for Carrots.");
});

test("arrival uses stocked dishes and seated customers recover through an alternative",()=>{
 const farm=fixture();
 farm.market.stock.carrot=0;
 advance(farm,()=>party(farm)?.phase==="waiting");
 assert.equal(party(farm).recipe,"scrambledEggs");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");
 delete farm.bakery.pantry.eggs;
 const task=sim.taskOptions(farm,map).find(option=>option.action==="takeOrder");
 assert.ok(task.alternative);
 assert.ok(sim.alternative(farm,party(farm).id).ok);
 assert.equal(party(farm).recipe,"butteredCorn");
 act(farm,"takeOrder","ordered");
 assert.equal(farm.market.stock.corn,36);
});

test("manual chopping, heat timing and plating preserve committed inputs across reload",()=>{
 let farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");act(farm,"takeOrder","ordered");
 function begin(action){
  assert.ok(sim.interact(farm,map,party(farm).id+":"+action,true).ok);
  advance(farm,()=>Boolean(sim.manualTask(farm)));
 }
 begin("prepare");
 assert.equal(sim.gesture(farm,"plate").ok,false);
 assert.ok(sim.gesture(farm,"chop").ok);
 farm=roundTrip(farm);
 assert.equal(sim.manualTask(farm).step,1);
 assert.ok(sim.gesture(farm,"chop").ok);
 assert.ok(sim.gesture(farm,"mix").ok);
 assert.equal(party(farm).phase,"prepared");
 begin("cook");
 assert.ok(sim.gesture(farm,"stir").ok);
 assert.equal(sim.gesture(farm,"finish").ok,false);
 advance(farm,()=>sim.manualTask(farm)?.heat>.42);
 assert.ok(sim.gesture(farm,"finish").ok);
 begin("plate");
 assert.ok(sim.gesture(farm,"plate").ok);
 assert.ok(sim.gesture(farm,"garnish").ok);
 assert.equal(party(farm).phase,"ready");
 assert.equal(farm.market.stock.carrot,56);
 assert.equal(farm.restaurant.finance.ingredients,4*rules.production.unit("carrot")+2*rules.production.unit("milk"));
});

test("a blocked kitchen claim releases and retries without re-consuming ingredients",()=>{
 const farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");act(farm,"takeOrder","ordered");
 act(farm,"prepare","prepared");
 farm.restaurant.actors.player.pos=[8,10];
 const blocked={...map,path:()=>null};
 assert.ok(sim.interact(farm,blocked,party(farm).id+":cook",true).ok);
 for(let i=0;i<17;i++)sim.tick(farm,blocked,100);
 assert.equal(farm.restaurant.claims.player,undefined);
 assert.equal(party(farm).phase,"prepared");
 assert.equal(farm.market.stock.carrot,56);
 assert.match(sim.taskOptions(farm,map).find(task=>task.action==="cook").blocker,/retrying/);
 advance(farm,()=>!sim.taskOptions(farm,map).find(task=>task.action==="cook").blocker);
 start(farm,"cook");
 advance(farm,()=>party(farm).phase==="cooked");
 assert.equal(farm.market.stock.carrot,56);
});

test("all purchased equipment leaves aisles to each fixture and expands staffing and dishes",()=>{
 const farm=fixture();
 for(const id of Object.keys(restaurant.upgrades))assert.ok(sim.upgrade(farm,id).ok,id);
 const world=sim.activeMap(farm,layout),guestSeats=world.tables.flatMap(fixture=>fixture.seats);
 for(const fixture of Object.values(world.fixtures)){
  assert.ok(world.path(world.layout.entrance,fixture.interact,guestSeats),fixture.id);
  if(fixture.kitchenInteract)assert.ok(world.path(world.layout.entrance,fixture.kitchenInteract,guestSeats),fixture.id);
 }
 assert.equal(world.fixtures["table-2"].seats.length,4);
 assert.equal(farm.restaurant.plates.length,18);
 assert.ok(sim.roleAvailable(farm,"secondServer"));
 assert.ok(sim.roleAvailable(farm,"lineChef"));
});

test("sweetcorn has distinct preparation, cooking and plating, retaining the same order through reload",()=>{
 let farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");
 party(farm).recipe="butteredCorn";
 const id=party(farm).id,size=party(farm).size;
 act(farm,"takeOrder","ordered");
 const corn=farm.market.stock.corn,butter=farm.bakery.pantry.butter;
 assert.ok(sim.interact(farm,map,id+":prepare",true).ok);
 advance(farm,()=>Boolean(sim.manualTask(farm)));
 assert.equal(sim.manualTask(farm).gesture,"husk");
 assert.equal(sim.gesture(farm,"chop",map).ok,false);
 assert.ok(sim.gesture(farm,"husk",map).ok);
 farm=roundTrip(farm);
 assert.equal(sim.manualTask(farm).gesture,"slice");
 assert.ok(sim.gesture(farm,"slice",map).ok);
 assert.equal(farm.restaurant.claims.player.party,id);
 assert.equal(party(farm).phase,"prepared");
 advance(farm,()=>sim.manualTask(farm)?.gesture==="butter");
 assert.ok(sim.gesture(farm,"butter",map).ok);
 assert.ok(sim.gesture(farm,"stir",map).ok);
 assert.equal(sim.gesture(farm,"finish",map).ok,false);
 advance(farm,()=>sim.manualTask(farm)?.heat>.42);
 assert.ok(sim.gesture(farm,"finish",map).ok);
 assert.equal(party(farm).phase,"cooked");
 assert.equal(farm.restaurant.claims.player.party,id);
 farm=roundTrip(farm);
 advance(farm,()=>sim.manualTask(farm)?.gesture==="plate");
 assert.ok(sim.gesture(farm,"plate",map).ok);
 assert.ok(sim.gesture(farm,"serveReady",map).ok);
 assert.equal(party(farm).phase,"ready");
 assert.equal(farm.restaurant.claims.player,undefined);
 assert.equal(farm.market.stock.corn,corn);
 assert.equal(farm.bakery.pantry.butter,butter);
 assert.equal(farm.restaurant.finance.ingredients,size*(2*rules.production.unit("corn")+rules.production.unit("butter")));
 assert.equal(farm.restaurant.plates.filter(p=>p.party===id&&p.state==="plated").length,size);
 assert.equal(sim.gesture(farm,"serveReady",map).ok,false);
});

test("all restaurant upgrade combinations retain connected kitchen and dining interaction cells",()=>{
 const ids=["seating","kitchen","booth","beverage","wash"];
 for(let mask=0;mask<1<<ids.length;mask++){
  const farm=fixture();
  for(const [i,id] of ids.entries())if(mask&(1<<i))farm.restaurant.upgrades[id]=true;
  const world=sim.activeMap(farm,layout),seats=world.tables.flatMap(t=>t.seats);
  const {partition,serviceDoors}=world.layout.rooms;
  assert.deepEqual(Array.from({length:layout.width},(_,x)=>x).filter(x=>world.walkable([x,partition])),serviceDoors);
  const annex=layout.rooms.stockroom;
  const supplyRoute=world.path(layout.entrance,annex.entry,seats);
  assert.ok(supplyRoute.some(([x,y])=>x===annex.wall&&y===annex.door));
  assert.ok(supplyRoute.some(([x,y])=>y===partition&&serviceDoors.includes(x)));
  assert.equal(world.room(annex.entry),"stock");
  for(const fixture of Object.values(world.fixtures)){
   assert.ok(world.path(layout.entrance,fixture.interact,seats),mask+" "+fixture.id);
   if(fixture.kitchenInteract)assert.ok(world.path(layout.entrance,fixture.kitchenInteract,seats),mask+" "+fixture.id);
   if(restaurant.catalog.EQUIPMENT[fixture.catalogId].kind!=="table"&&fixture.id!=="pass-1")
    assert.ok(fixture.y+fixture.h<=world.layout.rooms.partition,fixture.id+" must stay behind the wall");
  }
 }
});

test("a legacy actor on the partition is relocated without releasing a manual order",()=>{
 let farm=fixture();
 advance(farm,()=>party(farm)?.phase==="waiting");
 act(farm,"welcome","welcomed");act(farm,"seat","seated");
 party(farm).recipe="butteredCorn";
 act(farm,"takeOrder","ordered");
 const id=party(farm).id;
 assert.ok(sim.interact(farm,map,id+":prepare",true).ok);
 assert.ok(sim.gesture(farm,"husk",map).ok);
 farm.restaurant.actors.player.pos=[5,4];
 farm=roundTrip(farm);
 const floor=sim.activeMap(farm,layout);
 sim.prepare(farm,floor);
 assert.ok(floor.walkable(farm.restaurant.actors.player.pos));
 assert.equal(sim.manualTask(farm).gesture,"slice");
 assert.equal(farm.restaurant.claims.player.party,id);
 assert.ok(sim.hire(farm,"chef").ok);
 sim.tick(farm,floor,250,true);
 assert.equal(farm.restaurant.claims.player.party,id);
 assert.equal(sim.manualTask(farm).gesture,"slice");
});
