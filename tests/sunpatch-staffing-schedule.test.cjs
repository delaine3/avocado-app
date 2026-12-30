const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const market=require("../public/games/sunpatch-simple/market-core");
const {operations:ops,neighborhood:lane}=rules,DAY=rules.WORKER_DAY_MS;
const clone=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,harvests:650,coins:5000000,farmhouse:6,dayClock:120000});
 farm.market.tier=2;farm.bakery.level=5;
 for(let i=0;i<3;i++)assert.ok(ops.expandRelief(farm).ok);
 for(let i=0;i<20;i++)assert.ok(ops.reserveHire(farm,i).ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 assert.ok(ops.upgradeHours(farm,"market").ok);
 return farm;
}
function local(farm,key){
 lane.householdFor(farm,ops.person(farm,key).identity).home="bunk";
}

test("20 relief employees show requested-date qualifications, notice, rest, training and competing bookings",()=>{
 const farm=estate(),key="market";
 for(let i=0;i<7;i++)ops.person(farm,"reserve:"+i).certifications=["customers","retail","safety"];
 for(const index of [0,1,2,3,4])local(farm,"reserve:"+index);
 Object.assign(ops.person(farm,"reserve:1"),{leaveFrom:DAY,leaveUntil:2*DAY});
 ops.person(farm,"reserve:2").skillUntil=DAY+5000;
 ops.person(farm,"reserve:3").reliefShift=2;
 Object.assign(ops.person(farm,"reserve:4"),{schedule:"five",scheduleOffset:4});
 const choices=ops.gapOptions(farm,ops.gapAt(farm,key,2,0),false);
 assert.equal(choices.length,20);
 const reason=index=>choices.find(item=>item.row.key==="reserve:"+index).blockers.join();
 assert.equal(reason(0),"");
 assert.match(reason(1),/approved leave/);
 assert.match(reason(2),/Training until Day 2/);
 assert.equal(reason(3),"","Legacy shift pools do not restrict permanent relief");
 assert.match(reason(4),/Scheduled day off/);
 assert.equal(reason(5),"");
 assert.match(reason(7),/Qualification missing/);
 const current=ops.gapOptions(farm,ops.gapAt(farm,key,1,0),false);
 assert.match(current.find(item=>item.row.key==="reserve:5").blockers.join(),/Commuter/);
 assert.ok(ops.bookGap(farm,key,2,0,"reserve:0").ok);
 const conflicting=ops.gapOptions(farm,ops.gapAt(farm,"field:0",2,0),false);
 assert.match(conflicting.find(item=>item.row.key==="reserve:0").blockers.join(),/Already booked on Day 2 · Day · Market/);
 assert.equal(ops.bookGap(farm,"field:0",2,0,"reserve:0").ok,false);
 assert.ok(ops.bookGap(farm,key,2,0,"reserve:5").ok);
 assert.equal(ops.reliefBookings(farm,"reserve:0").length,0);
 assert.equal(ops.gapAt(farm,key,2,0),null);
 assert.equal(ops.dateTempQuote(farm,key,2,0),null);
 assert.ok(ops.releaseGap(farm,key,2,0).ok);
 assert.equal(ops.gapAt(farm,key,2,0).state,"uncovered");
});

test("overnight and evening relief survive reload and serve real market orders",()=>{
 let farm=estate();
 const overnight="reserve:0",evening="reserve:1";
 for(const key of [overnight,evening]){ops.person(farm,key).certifications=["customers","retail","safety"];local(farm,key);}
 assert.ok(ops.setReliefShift(farm,overnight,2).ok);
 assert.ok(ops.setReliefShift(farm,evening,1).ok);
 assert.ok(ops.bookGap(farm,"market",2,2,overnight).ok);
 assert.ok(ops.bookGap(farm,"market",2,1,evening).ok);
 assert.ok(ops.setReliefShift(farm,overnight,0).ok);
 farm=clone(farm);
 assert.equal(ops.reliefShift(farm,overnight),-1);
 assert.deepEqual(ops.reliefBookings(farm,overnight),[{date:2,index:2,key:"market"}]);
 farm.dayClock=DAY;ops.tickRota(farm);
 for(const [offset,key] of [[8,evening],[13,overnight]]){
  farm.dayClock=DAY+offset*DAY/24+30000;
  assert.equal(ops.coverIdentity(farm,"market"),key);
  assert.equal(market.status(farm),"working");
  assert.equal(ops.reliefAssignment(farm,key),"market");
  farm.market.stock.carrot=10;
  farm.market.orders=[{id:90,name:"Customer",items:{carrot:3},dueAt:farm.market.clock+18000,reward:45}];
  assert.ok(market.tick(farm,5000).events.some(result=>result.type==="served"));
  assert.equal(farm.market.stock.carrot,7);
 }
 farm.dayClock=2*DAY;ops.tickRota(farm);
 assert.ok(ops.setReliefShift(farm,overnight,0).ok);
 assert.equal(ops.coverIdentity(farm,"market"),"");
});

test("expansion retains multiple field and production qualifications without auto-booking",()=>{
 let farm=estate();
 assert.ok(ops.expandRelief(farm).ok);
 assert.equal(ops.reliefCapacity(farm),30);
 assert.ok(ops.reserveHire(farm,20).ok);
 const key="reserve:20";
 assert.ok(bakery.upgradeFactory(farm,"mill").ok);
 assert.ok(bakery.upgradeFactory(farm,"creamery").ok);
 assert.ok(ops.startDevelopment(farm,key,"topic","equipment").ok);
 farm.dayClock=ops.person(farm,key).skillUntil+1;ops.finishTraining(farm);
 assert.ok(ops.startDevelopment(farm,key,"topic","safety").ok);
 for(const id of ["cream","flour"]){
  farm.dayClock=ops.person(farm,key).skillUntil+1;ops.finishTraining(farm);
  assert.ok(ops.startDevelopment(farm,key,"crossProduct",id).ok);
 }
 farm.dayClock=ops.person(farm,key).skillUntil+1;ops.finishTraining(farm);
 assert.ok(ops.assignBackup(farm,key,"bakery:millOperator").ok);
 farm=clone(farm);
 assert.equal(ops.reliefCapacity(farm),30);
 assert.deepEqual(ops.qualifiedProducts(farm,key),["cream","flour"]);
 for(const role of ["field:0","planter:0","bakery:millOperator","bakery:creamOperator"])assert.ok(ops.qualifies(farm,key,role));
 ops.tickRota(farm);
 assert.deepEqual(ops.reliefBookings(farm,key),[]);
});

test("briefing links to the shift, whose candidates include relief qualified by its start",()=>{
 const farm=estate();
 assert.ok(market.hire(farm).ok);
 Object.assign(ops.person(farm,"market"),{leaveFrom:DAY,leaveUntil:2*DAY});
 const key="reserve:0";
 ops.person(farm,key).certifications=["retail","safety"];
 assert.ok(ops.startDevelopment(farm,key,"topic","customers").ok);
 const now=ops.gapOptions(farm,ops.gapAt(farm,"market",2,0),false).find(item=>item.row.key===key);
 assert.deepEqual(now.blockers,[]);
 const entry=ops.briefing(farm).find(item=>item.key==="rota:market");
 assert.match(entry.detail,/Approved leave/);
 assert.equal(entry.tab,"gap");
 assert.equal(entry.id,"market|2|0");
 assert.equal(ops.gapOptions(farm,ops.gapAt(farm,"market",2,0),false).filter(option=>!option.blockers.length).length,1);
 assert.ok(ops.bookGap(farm,"market",2,0,key).ok);
 farm.dayClock=DAY;ops.finishTraining(farm);ops.tickRota(farm);
 assert.equal(ops.coverIdentity(farm,"market"),key);
 const cell=ops.staffingSlot(farm,"market",2,0);
 assert.equal(cell.reason,"Approved leave");
 assert.equal(cell.state,"relief");
});

 test("relief capacity expands indefinitely beyond the old campus and preserves high-index employees",()=>{
  let farm=rules.initial();
  Object.assign(farm,{unlocked:48,harvests:650,coins:10000000,farmhouse:4,dayClock:120000});
  for(let i=0;i<9;i++){
   const quote=ops.reliefOfficeQuote(farm),before=farm.coins;
   assert.ok(quote);
   assert.ok(ops.expandRelief(farm).ok);
   assert.equal(farm.coins,before-quote.price);
  }
  assert.equal(ops.reliefCapacity(farm),80);
  assert.ok(ops.reserveHire(farm,73).ok);
  const key="reserve:73",identity=ops.person(farm,key).identity;
  ops.person(farm,key).levels.customers=2;
  farm=clone(farm);
  assert.equal(ops.reliefCapacity(farm),80);
  assert.equal(ops.person(farm,key).identity,identity);
  assert.equal(ops.person(farm,key).levels.customers,2);
  assert.ok(ops.roster(farm).some(row=>row.key===key&&row.worker.hired));
  assert.equal(ops.reliefOfficeQuote(farm).slots,90);
  assert.ok(ops.expandRelief(farm).ok);
  farm.coins=0;
  assert.equal(ops.expandRelief(farm).ok,false);
  assert.equal(ops.reliefCapacity(farm),90);
 });
 test("old relief saves retain capacity and a large expanded campus does not enumerate every vacancy",()=>{
  let farm=rules.initial();farm.farmhouse=6;
  farm.operations.workforce.reliefOffice=5;
  farm=clone(farm);
  assert.equal(ops.reliefCapacity(farm),40);
  farm.operations.workforce.reliefOffice=1005;
  farm=clone(farm);
  assert.equal(ops.reliefCapacity(farm),10040);
  assert.equal(ops.roster(farm).filter(row=>row.key.startsWith("reserve:")).length,10);
 });


test("staffing reads survive production changes and refresh when duties or shift time change",()=>{
 const farm=estate(),key="market",relief="reserve:0";
 const gaps=ops.uncovered(farm);
 const week=ops.coverageWeek(farm);
 const next=ops.staffingSlot(farm,key,2,0);
 const options=ops.gapOptions(farm,next,false);

 farm.market.stock.carrot=2000;
 farm.bakery.pantry.flour=99;
 farm.dayClock+=1000;
 assert.equal(ops.uncovered(farm),gaps);
 assert.equal(ops.coverageWeek(farm),week);
 assert.equal(ops.gapOptions(farm,next,false),options);

 ops.person(farm,relief).certifications=["customers","retail","safety"];
 assert.ok(ops.gapOptions(farm,next,false).find(option=>option.row.key===relief).qualified);
 assert.ok(ops.bookGap(farm,key,2,0,relief).ok);
 assert.equal(ops.staffingSlot(farm,key,2,0).state,"relief");
 assert.equal(ops.coverageWeek(farm).find(entry=>entry.row.key===key).days[1].state,"relief");
 ops.person(farm,relief).overtimeDay=2;
 assert.equal(ops.coverageWeek(farm).find(entry=>entry.row.key===key).days[1].state,"uncovered");
 ops.person(farm,relief).overtimeDay=0;
 assert.ok(ops.releaseGap(farm,key,2,0).ok);
 assert.equal(ops.coverageWeek(farm).find(entry=>entry.row.key===key).days[1].state,"uncovered");

 local(farm,relief);
 const today=()=>ops.staffingSlot(farm,key,1,0);
 const choice=()=>ops.gapOptions(farm,today(),false).find(option=>option.row.key===relief);
 ops.person(farm,relief).skillUntil=farm.dayClock+5000;
 assert.match(choice().blockers.join(),/Training until/);
 farm.dayClock+=5001;
 assert.deepEqual(choice().blockers,[]);
 lane.householdFor(farm,ops.person(farm,relief).identity).home="commute";
 assert.match(choice().blockers.join(),/Commuter/);

 farm.dayClock=DAY/3+1000;
 assert.notEqual(ops.uncovered(farm),gaps);
 assert.ok(ops.uncovered(farm).some(slot=>slot.key===key&&slot.index===1&&slot.current));
 assert.deepEqual(ops.uncovered(clone(farm)).map(slot=>[slot.key,slot.day,slot.index,slot.reason]),
  ops.uncovered(farm).map(slot=>[slot.key,slot.day,slot.index,slot.reason]));
});

test("selected gap training matches the courses the Academy offers for that role",()=>{
 const farm=estate(),key="reserve:0",destination="market";
 ops.person(farm,key).certifications=["safety","retail"];
 const row=ops.rosterRow(farm,key),requirement=ops.roleRequirement(farm,destination);
 const expected=ops.developmentOptions(farm,row).filter(option=>option.cross.some(role=>role.key===destination)||
  option.kind==="topic"&&option.level===0&&requirement.topics.includes(option.id)||
  option.kind==="crossProduct"&&requirement.products.includes(option.id));
 const terms=list=>list.map(({kind,id,price,duration})=>[kind,id,price,duration]).sort();
 assert.ok(expected.length);
 assert.deepEqual(terms(ops.reliefTraining(farm,row,destination)),terms(expected));
});
