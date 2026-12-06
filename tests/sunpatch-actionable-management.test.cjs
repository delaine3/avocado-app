const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const guide=require("../public/games/sunpatch-simple/guidance").create(rules,bakery);
const {operations:ops,production,business,WORKER_DAY_MS:DAY}=rules;
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function estate(){
 const farm=rules.initial();
 Object.assign(farm,{unlocked:48,coins:200000,farmhouse:5,harvests:100});
 farm.bakery.level=5;
 farm.bakery.coopLevel=3;
 farm.bakery.dairyLevel=5;
 farm.bakery.livestock.coop.animals=8;
 farm.bakery.livestock.dairy.animals=9;
 farm.bakery.factories.creamery.tier=3;
 return farm;
}
test("Willowbank cultivation guides to its irrigation system, independently of equipment grade",()=>{
 const farm=estate(),field=3;
 farm.cultivation[field]=3;farm.irrigation[field]=2;
 assert.match(rules.cultivationBlockers(farm,field)[0],/Sprinklers.*Drip lines/);
 const requirement=rules.cultivationIrrigation(farm,field);
 assert.deepEqual(guide.route(farm,requirement),{view:"irrigation",field});
 const stack=guide.stack();stack.push(requirement,{view:"office",tab:"fields",id:String(field)},"Willowbank");
 assert.ok(ops.service(farm,"irrigation:"+field,"upgrade").ok);
 assert.equal(farm.irrigation[field],2);
 assert.equal(stack.complete(farm),null);
 assert.ok(rules.upgradeIrrigation(farm,field).ok);
 assert.deepEqual(rules.cultivationBlockers(farm,field),[]);
 assert.equal(stack.complete(farm).origin.id,String(field));
 assert.equal(farm.irrigation[0],0);
});
test("live manager observations direct a coop feed shortage to suitable crops, qualifications to training and faults to repair",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"coop").ok);
 for(let t=0;t<34000;t+=2000){farm.dayClock=t;ops.managerTick(farm);}
 let report=ops.managerReports(farm,"coop",true)[0];
 assert.equal(report.requirement.amount,4);
 assert.deepEqual(ops.reportAction(farm,report),{type:"resource",label:"Find suitable feed",pen:"coop"});
 farm.production.reserve.carrot=1;
 const need={type:"resource",id:"carrot",from:"market",feed:true,amount:4};
 farm.plots[2]={crop:"carrot",phase:"ready",remaining:5};
 assert.equal(guide.progress(farm,need),1);
 assert.deepEqual(guide.route(farm,need).beds,[2]);
 const qualification={kind:"qualification",workplace:"creamery",requirement:{type:"qualification",id:"bakery:creamOperator",amount:1,product:"butter"}};
 assert.equal(ops.reportAction(farm,qualification).tab,"training");
 assert.equal(guide.route(farm,qualification.requirement).id,"bakery:creamOperator");
 ops.wear(farm,"coop",100);
 ops.managerTick(farm);
 report=ops.managerReports(farm,"coop",true)[0];
 assert.deepEqual(ops.reportAction(farm,report),{type:"office",tab:"service",id:"coop",label:"Repair or service equipment"});
});
test("all four training purchases charge once, survive reload, and apply only when active time finishes",()=>{
 const key="bakery:creamOperator";
 for(const kind of ["practice","course","topic","product"]){
  let farm=estate();
  assert.ok(bakery.hireStaff(farm,"creamOperator").ok);
  const spec=ops.roster(farm).find(row=>row.key===key).spec;
  const before=business.metrics(farm,key);
  const details={
   practice:[()=>ops.train(farm,{key}),()=>farm.operations.staff[key].trained,ops.practiceQuote(farm,{key,spec,status:"working"}).price],
   course:[()=>business.train(farm,key),()=>farm.business.courses[key]?.level||0,business.courseInfo(farm,key,spec.dailyWage).cost],
   topic:[()=>ops.trainTopic(farm,key,"equipment"),()=>ops.person(farm,key).levels?.equipment||0,ops.topicQuote(farm,key,"equipment").price],
   product:[()=>bakery.trainSkill(farm,"creamOperator","cream"),()=>ops.person(farm,key).levels?.cream||1,bakery.skillQuote(farm,"creamOperator","cream").price]
  };
  const [start,level,price]=details[kind],initial=level(),cash=farm.coins;
  const durationBefore=bakery.factoryQuote(farm,"cream","creamOperator").durationMs;
  assert.ok(start().ok,kind);
  assert.equal(farm.coins,cash-price);
  assert.equal(level(),initial);
  assert.equal(bakery.staffStatus(farm,"creamOperator"),"training");
  assert.equal(start().ok,false);
  assert.equal(farm.coins,cash-price);
  const booking=ops.activeTraining(farm,key)[0];
  assert.equal(booking.next,initial+1);
  farm=reload(farm);
  assert.deepEqual(ops.activeTraining(farm,key)[0],booking);
  rules.advanceDay(farm,booking.remaining,false);
  assert.equal(level(),initial);
  rules.advanceDay(farm,booking.remaining-1000,true);
  assert.equal(ops.activeTraining(farm,key)[0].remaining,1000);
  assert.equal(level(),initial);
  rules.advanceDay(farm,1000,true);
  bakery.tick(farm,1,farm.dayClock,false,"creamery");
  assert.equal(level(),initial+1);
  assert.deepEqual(ops.activeTraining(farm,key),[]);
  assert.equal(farm.coins,cash-price);
  if(kind==="course")assert.ok(business.metrics(farm,key).risk<before.risk);
  else assert.ok(bakery.factoryQuote(farm,"cream","creamOperator").durationMs<durationBefore);
 }
 const poor=estate();
 assert.ok(market.hire(poor).ok);
 poor.coins=1;
 assert.equal(ops.train(poor,{key:"market"}).ok,false);
 assert.equal(poor.coins,1);
 assert.deepEqual(ops.activeTraining(poor,"market"),[]);
});
test("commercial eligibility uses the same visible three-day window as offer generation, without a cash floor",()=>{
 const farm=estate();farm.dayClock=3*DAY;farm.coins=650;farm.business.relationships=20;
 farm.production.days=[{day:1,revenue:1700,net:600,departments:3,stress:1,cash:500},
  {day:2,revenue:2100,net:599,departments:7,stress:0,cash:70000},
  {day:3,revenue:1900,net:600,departments:4,stress:1,cash:650,arrears:true}];
 assert.equal(production.contractEligibility(farm).qualifying,1);
 assert.equal(production.contractOffers(farm).length,0);
 farm.production.days[2].arrears=false;
 const eligibility=production.contractEligibility(farm);
 assert.equal(eligibility.qualifying,2);
 assert.equal(eligibility.ready,true);
 assert.ok(production.contractOffers(farm).length>0);
});
test("milk feed previews match batch grades, and graded contract moves preserve the actual lots",()=>{
 let farm=estate();
 assert.ok(bakery.hireStaff(farm,"dairy").ok);
 farm.operations.staff["bakery:dairy"].trained=1;
 assert.ok(production.certify(farm,"dairy").ok);
 for(const crop of ["corn","carrot","wheat"]){
  farm.market.stock[crop]=40;
  const grade=bakery.feedPlan(farm,"dairy",crop).grade;
  assert.equal(grade,crop==="wheat"?"certified":"standard");
  assert.ok(bakery.feedAnimals(farm,"dairy",crop).ok);
  bakery.tick(farm,30000,farm.dayClock,false,"dairy");
  assert.ok(production.grades(farm,"pen:dairy","milk")[grade]>0);
  assert.ok(bakery.collectAnimals(farm,"dairy",{destination:"pantry"}).ok);
 }
 const order={key:"0",name:"Hotel",items:{milk:6},grades:{milk:"certified"},grade:"standard",due:4,reward:800,accepted:true};
 farm.production.commercial.order=order;
 farm.market.stock.milk=4;
 farm.bakery.pantry.milk+=2;production.add(farm,"pantry","milk",{organic:2});
 assert.equal(production.contractLine(farm,order,"milk").market.qualified,0);
 assert.ok(production.contractLine(farm,order,"milk").elsewhere[0].qualified>6);
 assert.equal(production.contract(farm,"fulfil").ok,false);
 const certified=production.grades(farm,"pantry","milk").certified;
 assert.equal(production.moveContractStock(farm,"milk","pantry","0").count,6);
 assert.deepEqual(production.grades(farm,"market","milk"),{certified:6,standard:4});
 assert.equal(production.grades(farm,"pantry","milk").certified,certified-6);
 // Use two higher-grade units for the last portion of the order.
 assert.equal(production.transferLivestock(farm,"milk","pantry","market",2,true,"organic").count,2);
 farm.production.commercial.order.items.milk=8;
 farm=reload(farm);
 assert.equal(production.contract(farm,"fulfil").ok,true);
 assert.deepEqual(production.grades(farm,"market","milk"),{standard:4});
 assert.deepEqual(production.allocate({standard:3,premium:3,certified:3,organic:3},4,"premium"),{premium:3,certified:1});
 assert.deepEqual(production.allocate({certified:3,organic:3},4,"certified"),{certified:3,organic:1});
 assert.deepEqual(production.allocate({certified:3},4,"organic"),{});
});

test("legacy booked training levels preserve completion credit without granting benefits early",()=>{
 let farm=estate();
 assert.ok(market.hire(farm).ok);
 assert.ok(rules.hirePlanter(farm,0).ok);
 farm.operations.staff["planter:0"].trained=2;
 farm.operations.staff["planter:0"].trainingUntil=40000;
 farm.business.courses.market={level:1,until:50000};
 farm=reload(farm);
 assert.equal(farm.operations.staff["planter:0"].trained,1);
 assert.equal(farm.business.courses.market.level,0);
 assert.equal(ops.activeTraining(farm,"planter:0")[0].next,2);
 assert.equal(ops.activeTraining(farm,"market")[0].next,1);
 rules.advanceDay(farm,40000,true);
 ops.finishTraining(farm);
 assert.equal(farm.operations.staff["planter:0"].trained,2);
 assert.equal(farm.business.courses.market.level,0);
 rules.advanceDay(farm,10000,true);
 ops.finishTraining(farm);
 assert.equal(farm.business.courses.market.level,1);
});
