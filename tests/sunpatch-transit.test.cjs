const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const B=require("../public/games/sunpatch-simple/bakery-core");
require("../public/games/sunpatch-simple/market-core");
const model=require("../public/games/sunpatch-simple/transit-core"),T=rules.transit,ops=rules.operations;
const hour=rules.WORKER_DAY_MS/24;
function estate(){
 const f=rules.initial();Object.assign(f,{unlocked:48,farmhouse:5,coins:200000});f.neighborhood.open=true;f.bakery.level=4;
 assert.ok(T.build(f,"depot").ok);return f;
}
function passenger(f,overrides={}){
 const row={id:++f.transit.serial,kind:"customer",route:"shops",person:"visitor fixture",dest:"grocery",until:Math.floor(f.dayClock+hour),...overrides};
 f.transit.queue.push(row);return row;
}
function loadedGrocery(f){
 assert.ok(rules.grocery.buy(f).ok);
 assert.ok(rules.grocery.assign(f,0,"flour").ok);
 f.grocery.shelves[0].qty=12;f.grocery.stock.flour=12;rules.production.add(f,"grocery","flour",{standard:12});
}
function begin(f){
 assert.ok(T.resetPuzzle(f).ok);
 return f.transit.puzzle;
}
function tickAt(f,at){f.dayClock=Math.ceil(at);return T.tick(f);}
function hire(f,id){const r=B.hireStaff(f,id);assert.ok(r.ok,r.message);}
test("a serviced commute changes the real workforce shift status and a missed connection falls back",()=>{
 const f=estate();assert.ok(T.purchase(f,"mini").ok);
 assert.ok(rules.hireFieldWorker(f,0).ok);
 const person=ops.person(f,"field:0"),home=rules.neighborhood.householdFor(f,person.identity);
 home.home="commute";f.dayClock=1000;
 const p=begin(f);
 assert.equal(f.transit.queue.filter(p=>p.kind==="worker").length,1);
 assert.equal(rules.fieldWorkerStatus(f,0),"commute");
 const bus=p.board.find(b=>b.route==="regional");assert.ok(bus);
 assert.ok(T.release(f,bus.id).ok);
 assert.ok(T.send(f,bus.id).ok);
 assert.equal(rules.fieldWorkerStatus(f,0),"commute");
 tickAt(f,f.transit.trips[0].due);
 assert.equal(rules.fieldWorkerStatus(f,0),"working");
 assert.equal(f.transit.stats.riders,1);
 assert.equal(f.transit.commuterVisits[person.identity],1);
 const g=estate();assert.ok(rules.hireFieldWorker(g,0).ok);
 rules.neighborhood.householdFor(g,ops.person(g,"field:0").identity).home="commute";
 g.dayClock=1000;begin(g);
 assert.equal(rules.fieldWorkerStatus(g,0),"commute");
 tickAt(g,g.transit.attendance["field:0"].until);
 assert.equal(rules.fieldWorkerStatus(g,0),"working");
});
test("residents and licensed businesses generate bounded demand, while bunks and closed shops do not",()=>{
 const f=estate();loadedGrocery(f);
 assert.ok(rules.neighborhood.buildHome(f,"cottage").ok);
 hire(f,"transitDriver");
 const driver=ops.person(f,"bakery:transitDriver"),household=rules.neighborhood.householdFor(f,driver.identity);
 household.home="cottage";
 f.business.suspended.market=true;f.business.suspended.bakery=true;
 f.bakery.staff.transitDriver.paidUntil=0;
 f.dayClock=2*hour+1;assert.ok(T.refresh(f));
 assert.ok([...f.transit.admissions,...f.transit.queue].some(p=>p.person===driver.identity&&p.dest==="grocery"));
 const before=f.transit.queue.map(p=>p.id);
 assert.equal(T.refresh(f),false);assert.deepEqual(f.transit.queue.map(p=>p.id),before);
 f.business.suspended.grocery=true;
 assert.equal(T.riders(f,"shops").filter(p=>p.dest==="grocery").length,0);
 assert.ok(!f.transit.queue.some(p=>p.dest==="restaurant"));
 assert.ok(!f.transit.queue.some(p=>p.kind==="worker"&&p.job==="bakery:transitDriver"));
});
test("transported shoppers join the real grocery checkout and unavailable stock never sells",()=>{
 const f=estate();loadedGrocery(f);assert.ok(T.purchase(f,"mini").ok);
 begin(f);f.transit.queue=[];passenger(f);
 T.resetPuzzle(f);const bus=f.transit.puzzle.board[0];assert.equal(bus.route,"shops");
 assert.ok(T.release(f,bus.id).ok);assert.ok(T.send(f,bus.id).ok);
 const before=f.grocery.stock.flour;
 tickAt(f,f.transit.trips[0].due);assert.equal(f.transit.admissions.length,1);
 assert.equal(f.grocery.stock.flour,before);
 rules.grocery.tick(f,6000,true);
 assert.equal(f.transit.admissions.length,0);
 const customer=f.grocery.queue[0];assert.ok(customer.basket.flour);customer.ready=true;
 const gold=f.coins,qty=customer.basket.flour;
 const paid=rules.grocery.pay(f,customer.id,true);
 assert.ok(paid.ok);assert.equal(f.grocery.stock.flour,before-qty);assert.equal(f.coins,gold+paid.earned);
 assert.equal(rules.grocery.pay(f,customer.id,true).ok,false);
 const empty=estate();loadedGrocery(empty);empty.grocery.stock.flour=0;empty.grocery.shelves[0].qty=0;
 assert.equal(rules.grocery.arrive(empty),false);assert.equal(empty.grocery.queue.length,0);
});
test("seeded yard choices fit as owned and every tested layout has a collision-free exit sequence",()=>{
 const inputs=Object.keys(model.VEHICLES).map((type,i)=>({id:i+1,type}));
 for(let i=1;i<=20;i++){
  const yard=model.generate(inputs,["shops","work","regional"],i),seen=new Set();
  assert.deepEqual(yard,model.generate(inputs,["shops","work","regional"],i));
  for(const bus of yard)for(const point of model.cells(bus)){
   assert.ok(!seen.has(point.join(",")));seen.add(point.join(","));
  }
  while(yard.length){
   const exit=yard.find(b=>model.clearExit(yard,b));assert.ok(exit);yard.splice(yard.indexOf(exit),1);
  }
 }
});
test("finite seats, boarding bay limits, recovery and operator handover share one manifest",()=>{
 const f=estate();loadedGrocery(f);
 assert.ok(T.purchase(f,"mini").ok);assert.ok(T.purchase(f,"mini").ok);
 begin(f);f.transit.queue=[];for(let i=0;i<6;i++)passenger(f);
 T.resetPuzzle(f);assert.equal(T.release(f,123).ok,false);
 const board=f.transit.puzzle.board,first=board.find(b=>model.clearExit(board,b));
 assert.ok(T.release(f,first.id).ok);
 assert.equal(f.transit.trips.length,1);assert.equal(f.transit.trips[0].passengers.length,4);
 assert.equal(f.transit.queue.length,2);
 const count=f.transit.queue.length;
 T.resetPuzzle(f);assert.equal(f.transit.queue.length,count);
 assert.ok(!f.transit.puzzle.board.some(b=>b.id===first.id));
 const next=f.transit.puzzle.board[0];assert.ok(T.release(f,next.id).ok);
 assert.equal(T.send(f,next.id).ok,false,"The only running route uses the available bay");
 assert.ok(T.park(f,next.id).ok);
 T.handOver(f);assert.equal(T.send(f,next.id).ok,false);
 assert.equal(f.transit.queue.length,count);
});
test("qualified employees run service without a puzzle, charging fuel and settling free trips once",()=>{
 const f=estate();loadedGrocery(f);assert.ok(T.purchase(f,"mini").ok);hire(f,"transitDriver");
 T.refresh(f);f.transit.queue=[];passenger(f);
 const gold=f.coins;T.tick(f);
 assert.equal(f.transit.trips.length,1);assert.ok(f.coins<gold);assert.ok(f.transit.stats.fuel>0);
 const trip=f.transit.trips[0];
 tickAt(f,trip.due);const received=f.coins;
 assert.equal(f.transit.stats.fares,0);assert.ok(f.transit.stats.wages>0);
 assert.equal(f.ledger[rules.ledgerDay(f)].revenue,0);
 T.tick(f);assert.equal(f.coins,received);assert.equal(f.transit.stats.riders,1);
});
test("building, buying and vehicle service validate funds and space before charging",()=>{
 const f=estate();const cash=f.coins;
 assert.equal(T.build(f,"terminal").ok,false);assert.equal(f.coins,cash);
 assert.equal(T.purchase(f,"deck").ok,false);assert.equal(f.coins,cash);
 for(let i=0;i<T.fleetLimit(f);i++)assert.ok(T.purchase(f,"mini").ok);
 const full=f.coins;assert.equal(T.purchase(f,"mini").ok,false);assert.equal(f.coins,full);
 f.coins=0;assert.equal(T.service(f,1,"replace").ok,false);assert.equal(f.transit.fleet[0].condition,100);
});
test("save restore preserves crews, manual yards and in-flight payments and can settle an offline trip once",()=>{
 const f=estate();loadedGrocery(f);hire(f,"transitDriver");
 f.bakery.level=0;
 assert.ok(T.purchase(f,"mini").ok);assert.ok(T.purchase(f,"shuttle").ok);
 begin(f);f.transit.queue=[];passenger(f);
 T.resetPuzzle(f);
 const board=f.transit.puzzle.board,bus=board.find(b=>model.clearExit(board,b));
 assert.ok(T.release(f,bus.id).ok);assert.ok(T.send(f,bus.id).ok);
 const at=Date.now(),raw=JSON.parse(JSON.stringify({...f,transit:T.snapshot(f,at)})),saved=rules.normalize(raw,at+Math.floor(hour*.2));
 assert.equal(saved.bakery.staff.transitDriver.hired,true);
 assert.equal(saved.transit.manual,true);
 assert.deepEqual(saved.transit.puzzle,f.transit.puzzle);
 assert.equal(saved.transit.trips.length,1);assert.equal(saved.coins,f.coins);
 T.tick(saved);assert.equal(saved.transit.trips.length,0);
 const again=rules.normalize(JSON.parse(JSON.stringify(saved)),at+Math.floor(hour*.25));
 const coins=again.coins;T.tick(again);
 assert.equal(again.transit.stats.riders,1);assert.equal(again.coins,coins);
 const legacy=JSON.parse(JSON.stringify(f));delete legacy.transit;
 assert.equal(rules.normalize(legacy).transit.fleet.length,0);
});

test("an occupied exit refuses movement and boarding bays do not claim the same passengers",()=>{
 const f=estate();loadedGrocery(f);
 T.build(f,"bays");T.purchase(f,"mini");T.purchase(f,"mini");
 begin(f);f.transit.queue=[];for(let i=0;i<3;i++)passenger(f);
 const [a,b]=f.transit.fleet;
 f.transit.puzzle.board=[{id:a.id,type:a.type,route:"shops",x:0,y:0,dir:"east"},
  {id:b.id,type:b.type,route:"shops",x:2,y:0,dir:"east"}];
 assert.match(T.release(f,a.id).message,/Blocked/);
 assert.equal(f.transit.puzzle.board.length,2);
 assert.ok(T.release(f,b.id).ok);assert.ok(T.release(f,a.id).ok);
 assert.equal(T.boarded(f,b.id).length,3);assert.equal(T.boarded(f,a.id).length,0);
 assert.equal(T.send(f,a.id).ok,false);
 assert.ok(T.send(f,b.id).ok);assert.equal(f.transit.queue.length,0);
});

test("an unfunded departure leaves the assigned bus, passengers, manifest and gold unchanged",()=>{
 const f=estate();loadedGrocery(f);T.purchase(f,"mini");
 begin(f);f.transit.queue=[];passenger(f);
 T.resetPuzzle(f);const {id}=f.transit.puzzle.board[0];T.release(f,id);
 f.coins=0;
 const before=JSON.stringify(f.transit);
 assert.match(T.send(f,id).message,/gold/);
 assert.equal(JSON.stringify(f.transit),before);
 assert.equal(f.coins,0);
});

test("evening and overnight drivers use the existing qualified shift roster",()=>{
 const f=estate();
 T.build(f,"depot");T.build(f,"depot");
 assert.ok(ops.upgradeHours(f,"transit").ok);
 assert.ok(ops.upgradeHours(f,"transit").ok);
 ops.person(f,"bakery:transitDriver");
 f.operations.workforce.extra["bakery:transitDriver"]={1:{hired:true,paidUntil:rules.WORKER_DAY_MS,certifications:["logistics"]},
  2:{hired:true,paidUntil:rules.WORKER_DAY_MS,certifications:["logistics"]}};
 for(const offset of [8,13]){
  f.dayClock=offset*hour+1;
  assert.equal(T.drivers(f),1);
 }
});

test("a dense scheduled session reuses one owned bus across waves without selling phantom seats",()=>{
 const f=estate();loadedGrocery(f);assert.ok(T.purchase(f,"mini").ok);
 T.refresh(f);f.transit.queue=[];for(let i=0;i<19;i++)passenger(f);
 assert.ok(T.startSession(f).ok);
 assert.ok(f.transit.puzzle.board.length>=9);
 assert.equal(new Set(f.transit.puzzle.board.filter(b=>!b.transfer).map(b=>b.fleetId)).size,1);
 let count=0;
 while(!T.sessionInfo(f).done&&count++<50){
  const p=f.transit.puzzle;
  const bus=p.board.find(b=>model.clearExit(p.board,b)&&(!p.boarding.length||b.transfer));
  if(bus)assert.ok(T.release(f,bus.id).ok);
  const pending=f.transit.puzzle.boarding[0];
  if(pending){
   const v=f.transit.fleet[0];
   tickAt(f,Math.max(f.dayClock+1500,v.readyAt));
   assert.ok(f.transit.trips.length<=1);
  }
  if(f.transit.trips.length)tickAt(f,f.transit.trips[0].due);
 }
 assert.equal(T.sessionInfo(f).sent,19);
 assert.ok(T.sessionInfo(f).waveNumber>1);
 assert.equal(f.transit.fleet.length,1);
 assert.equal(f.transit.stats.riders,19);
 assert.equal(f.transit.sessions,1);
 assert.ok(f.transit.reputation>=3);
});

test("a scheduled yard and occupied bay survive normalization inside the managed save limit",()=>{
 const f=estate();loadedGrocery(f);T.purchase(f,"mini");T.refresh(f);
 f.transit.queue=[];for(let i=0;i<36;i++)passenger(f);
 T.startSession(f);
 const board=f.transit.puzzle.board;
 let next;
 while((next=board.find(b=>model.clearExit(f.transit.puzzle.board,b)&&f.transit.puzzle.board.includes(b)))?.transfer)T.release(f,next.id);
 if(next)T.release(f,next.id);
 const text=JSON.stringify(f);
 assert.ok(Buffer.byteLength(text)<1_048_576);
 const copy=rules.normalize(JSON.parse(text));
 assert.deepEqual(copy.transit.puzzle,f.transit.puzzle);
 assert.deepEqual(copy.transit.queue,f.transit.queue.map(row=>({...row,job:"",shift:0,facility:undefined})));
 assert.equal(copy.transit.fleet.length,1);
 assert.equal(copy.coins,f.coins);
});

test("an expanded depot reloads and settles all five lawful in-flight trips exactly once",()=>{
 const f=estate();loadedGrocery(f);
 for(const id of ["depot","depot","bays","bays","dispatch","dispatch"])assert.ok(T.build(f,id).ok);
 for(let i=0;i<5;i++){
  assert.ok(T.purchase(f,"mini").ok);
  const bus=f.transit.fleet.at(-1),rider=passenger(f);
  f.transit.queue.pop();
  f.transit.trips.push({bus:bus.id,route:"shops",passengers:[rider],due:1000,manual:true,full:false});
 }
 const copy=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(copy.transit.trips.length,5);
 tickAt(copy,1000);
 assert.equal(copy.transit.stats.riders,5);
 const fares=copy.transit.stats.fares;
 assert.equal(fares,0);
 tickAt(copy,1000);
 assert.equal(copy.transit.stats.fares,fares);
});
