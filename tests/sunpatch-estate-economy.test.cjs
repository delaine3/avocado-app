const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../public/games/sunpatch-simple/core.js");
const B=require("../public/games/sunpatch-simple/bakery-core.js");
const M=require("../public/games/sunpatch-simple/market-core.js");
const O=R.operations,N=R.neighborhood,E=R.economy,P=R.notifications,D=R.WORKER_DAY_MS;
const reload=f=>R.normalize(JSON.parse(JSON.stringify(f)));
const day=(f,n)=>{f.dayClock=(n-1)*D;};
const ledger=f=>f.ledger[R.ledgerDay(f)]||{};
function farm(coins=200000){
 const f=R.initial();Object.assign(f,{coins,unlocked:36,farmhouse:5,carrier:4,ownedCarriers:[0,4]});
 f.bakery.level=3;f.bakery.factories.mill.tier=2;
 f.market.tier=2;f.logistics.tier=2;
 return f;
}
test("usage costs scale with distance, capacity, payload and output, and do not consult the wallet",()=>{
 const light=farm(),heavy=farm(),poor=farm(10000);
 E.transport(light,650,25,0);E.transport(heavy,1300,72,60);E.transport(poor,1300,72,60);
 E.produce(light,"mill",10);E.produce(heavy,"mill",50);E.produce(poor,"mill",50);
 assert.deepEqual(heavy.economy.work,poor.economy.work);
 assert.ok(heavy.economy.work.transportUsage>light.economy.work.transportUsage);
 assert.ok(heavy.economy.work.businessUsage>light.economy.work.businessUsage);
 const first=E.busFuel(20,"shops",8,2),second=E.busFuel(20,"regional",8,8);
 assert.ok(second>first);
 day(heavy,2);const restore=reload(heavy);assert.ok(E.settle(restore));
 const cash=restore.coins;
 assert.equal(E.settle(reload(restore)),false);
 assert.equal(E.settle(restore),false);assert.equal(restore.coins,cash);
 assert.ok(ledger(restore).fixed>0);assert.ok(ledger(restore).variable>0);
});
test("standing costs scale with installed tiers and longer shift schedules",()=>{
 const a=farm(),b=farm();
 b.bakery.level=5;b.operations.workforce.hours.bakery=2;
 assert.ok(E.forecast(b,0).fixed>E.forecast(a,0).fixed);
});
test("salary during leave funds welfare and vested pensions once, including across retirement",()=>{
 let f=farm();assert.ok(R.hireFieldWorker(f,0).ok);
 const employee=O.person(f,"field:0");const id=employee.identity;
 employee.leaveFrom=D;employee.leaveUntil=2*D;
 day(f,2);const before=f.coins;
 assert.ok(R.payFieldWorkers(f));assert.ok(f.coins<before);
 assert.ok(f.economy.leave>0);assert.ok(f.economy.pensions[id]>0);
 f=reload(f);assert.ok(E.settle(f));assert.ok(f.prosperity.staff[id].pension>0);
 const vested=f.prosperity.staff[id].pension;
 R.prosperity.releasePension(f,id);assert.equal(f.prosperity.staff[id].retirement,vested);
 R.prosperity.pension(f,id,10);
 assert.equal(reload(f).prosperity.staff[id].retirement,vested+10);
});
test("staffed administration services worn equipment and replaces end-of-life assets as capital",()=>{
 const f=farm();f.neighborhood.open=true;f.neighborhood.administrator={name:"Ada",identity:"admin"};
 f.operations.equipment.tractor={wear:52,age:100,grade:0};
 day(f,2);E.settle(f);assert.equal(O.condition(f,"tractor").condition,100);
 assert.ok(ledger(f).variable>0);assert.equal(ledger(f).capital||0,0);
 f.operations.equipment.tractor.age=E.assetTerms(f,"tractor").life;
 day(f,3);const replacement=O.serviceInfo(f,"tractor").replace;
 E.settle(f);assert.equal(ledger(f).capital,replacement);assert.equal(O.condition(f,"tractor").age,0);
 f.economy.auto=false;f.operations.equipment.tractor.wear=60;
 day(f,4);E.settle(f);assert.equal(O.condition(f,"tractor").condition,40);
});
test("homes and public services charge for residents and recorded traffic without backcharging legacy saves",()=>{
 const f=farm();f.neighborhood.open=true;assert.ok(N.buildHome(f,"orchard").ok);
 f.neighborhood.services.utilities=2;f.neighborhood.services.roads=2;
 const housing=()=>N.fundingPlan(f).items.find(row=>row.id==="housing").cost;
 const vacant=housing();assert.ok(R.hireFieldWorker(f,0).ok);
 const home=N.householdFor(f,O.person(f,"field:0").identity);
 home.home="orchard";home.commute=false;
 assert.ok(housing()>vacant);
 assert.ok(E.civic(f,"utilities",28,32)>E.civic(f,"utilities",12,32));
 const roads=E.civic(f,"roads",8,40);
 E.transport(f,5200,72,68);day(f,2);E.settle(f);
 assert.ok(E.civic(f,"roads",8,40)>roads);
 const raw=JSON.parse(JSON.stringify(f));delete raw.economy;
 const old=R.normalize(raw);
 assert.equal(old.coins,f.coins);assert.equal(E.arrears(old),0);assert.equal(E.settle(old),false);
});
test("unaffordable operation invoices remain visible, preserve seeds and clear once funded",()=>{
 let f=farm(3);E.produce(f,"bakery",110);day(f,2);
 assert.ok(E.settle(f));assert.equal(f.coins,3);const due=E.arrears(f);assert.ok(due>0);
 f=reload(f);assert.equal(E.arrears(f),due);assert.equal(E.settle(f),false);
 day(f,3);assert.ok(P.alert(f,[]));assert.equal(P.alert(f,[]),null);
 f.coins=10000;E.settle(f);assert.equal(E.arrears(f),0);assert.ok(f.coins<10000);
});
test("contracted field freight bills one loaded journey even when unloading is delayed by receiving space",()=>{
 let f=farm();f.crates[0].cargo={carrot:14};assert.ok(O.hireDriver(f,"local",8).ok);
 assert.ok(O.tickDriver(f,M.deliverCrate));f.dayClock=f.operations.driver.arrival;
 assert.ok(O.tickDriver(f,M.deliverCrate));assert.equal(f.operations.driver.phase,"hauling");
 const charge=f.economy.work.transportUsage;assert.ok(charge>0);
 f=reload(f);f.dayClock=f.operations.driver.arrival;O.tickDriver(f,M.deliverCrate);
 assert.equal(f.economy.work.transportUsage,charge);
});
test("routine observations are deduplicated and archived in searchable daily and weekly briefings",()=>{
 let f=farm();
 const row={key:"manager:bakery:shortage",title:"Bakery · Manager",detail:"Need flour",tab:"reports",id:"bakery",rank:1};
 assert.ok(O.trackBriefing(f,[row]));assert.equal(O.trackBriefing(f,[row]),false);
 assert.equal(P.alert(f,[row]),null);assert.equal(P.digest(f),null);
 assert.ok(O.trackBriefing(f,[]));
 day(f,2);f=reload(f);
 const messages=P.history(f,"bakery");assert.equal(messages.length,2);
 assert.ok(messages.some(entry=>entry.label.includes("Resolved")));
 assert.ok(P.digest(f));assert.equal(P.digest(f),null);
 assert.ok(P.configure(f,"weekly").ok);day(f,3);assert.equal(P.digest(f),null);
 P.record(f,"deliveries","Dispatch","cargo","Items delivered",10);
 day(f,8);assert.ok(P.digest(f));
 P.configure(f,"deliveries");P.record(f,"deliveries","Dispatch","cargo","Items delivered",25);
 day(f,15);assert.equal(P.digest(f),null);assert.equal(P.history(f,"dispatch").length,2);
});
test("repeated incidents combine quantities and locations, while urgent alerts are consolidated and stay available in quiet mode",()=>{
 let f=farm();
 const first={id:1,type:"processor",asset:"mill",day:1,amount:600,serious:true},second={...first,id:2,asset:"sugarworks"};
 f.bakery.factories.sugarworks.tier=1;f.business.reports.push(first,second);
 for(const issue of [first,second])P.incident(f,issue,"Workshop","Batch rework");
 const row=P.history(f,"workshop")[0];
 assert.equal(row.amount,2);assert.equal(row.locations.length,2);
 assert.ok(P.configure(f,"quiet").ok);
 assert.match(P.alert(f,[]).label,/2 urgent/);assert.equal(P.alert(f,[]),null);assert.equal(P.digest(f),null);
 f=reload(f);assert.equal(P.alert(f,[]),null);assert.equal(P.history(f,"sugarworks").length,1);
});

test("hundreds of estate staffing observations do not flood out yesterday’s stock or transport history",()=>{
 const f=farm();
 P.record(f,"deliveries","Dispatch","box","Delivered flour",12);
 const rota=Array.from({length:420},(_,index)=>({key:"rota:reserve:"+index,title:"Relief pool · Tomorrow’s day shift",
  tab:"gap",rank:2,detail:"Approved leave"}));
 assert.ok(O.trackBriefing(f,rota));
 assert.equal(f.notifications.rows.length,2);
 assert.equal(P.history(f,"upcoming shifts")[0].amount,420);
 assert.equal(P.history(f,"flour")[0].amount,12);
 assert.equal(O.trackBriefing(f,rota),false);
 assert.ok(O.trackBriefing(f,[]));
 assert.ok(P.history(f,"resolved")[0].amount===420);
});

test("the forecast separates measured operating results from estimates and shows unpaid civic bills",()=>{
 const f=farm();
 assert.equal(E.forecast(f,100).revenueDays,0);
 assert.equal(E.forecast(f,100).variableDays,0);
 R.recordCoins(f,1500,"revenue",{category:"market"});
 R.recordCoins(f,-300,"expenses",{category:"supplies"});
 R.recordCoins(f,-500,"expenses",{category:"capital"});
 day(f,2);f.neighborhood.open=true;f.neighborhood.services.utilities=2;
 f.neighborhood.unfunded.utilities=true;
 const forecast=E.forecast(f,100);
 assert.equal(forecast.revenue,1500);assert.equal(forecast.variable,300);
 assert.equal(forecast.surplus,1500-300-forecast.fixed);
 assert.ok(forecast.arrears>=N.SERVICES.utilities.upkeep*2);
});
