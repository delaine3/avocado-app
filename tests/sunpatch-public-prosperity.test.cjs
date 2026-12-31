const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../public/games/sunpatch-simple/core");
const B=require("../public/games/sunpatch-simple/bakery-core");
require("../public/games/sunpatch-simple/market-core");
const T=R.transit,N=R.neighborhood,DAY=R.WORKER_DAY_MS;
const reload=(farm,now)=>R.normalize(JSON.parse(JSON.stringify(farm)),now);
function estate(){
 const farm=R.initial();
 Object.assign(farm,{unlocked:48,farmhouse:5,coins:2_000_000});
 farm.neighborhood.open=true;farm.bakery.level=4;
 return farm;
}
function employee(farm,local=false){
 assert.ok(R.hireFieldWorker(farm,0).ok);
 const id=R.operations.person(farm,"field:0").identity;
 const group=N.householdFor(farm,id);
 if(local){
  assert.ok(N.buildHome(farm,"meadow").ok);
  group.home="meadow";
 }
 return {id,group};
}
const credits=p=>p.held+p.employeeDividends+p.residentDividends;

test("construction creates new streets beyond the original 24 slots and preserves occupancy and gold",()=>{
 const f=estate(),{id}=employee(f,true);
 const before=f.coins;
 assert.ok(N.constructHomes(f,"orchard",20).ok);
 assert.ok(N.constructHomes(f,"townhouse",20).ok);
 assert.ok(N.constructHomes(f,"flats",3).ok);
 const lots=Object.values(f.neighborhood.homePlots);
 assert.ok(Math.max(...lots)>24);
 assert.equal(new Set(lots).size,lots.length);
 assert.ok(N.homePlot(Math.max(...lots)).x>7660);
 assert.equal(f.coins,before-20*9800-20*8300-3*4800);
 const copy=reload(f);
 assert.deepEqual(copy.neighborhood.homePlots,f.neighborhood.homePlots);
 assert.equal(N.householdFor(copy,id).home,"meadow");
 assert.equal(N.vacancies(copy,"flats:3"),2);
 const count=N.builtHomes(copy).length;
 copy.coins=50;
 assert.equal(N.constructHomes(copy,"orchard:21",20).ok,false);
 assert.equal(copy.coins,50);
 assert.equal(N.builtHomes(copy).length,count);
});

test("the cap applies to each revenue and non-sales receipt and to a loaded wallet exactly once",()=>{
 const f=estate(),{id,group}=employee(f,true);
 const key=N.householdId(f,id);
 f.coins=R.WALLET_LIMIT-2;
 for(const category of ["market","bakery","grocery","commercial","livestock","otherRevenue"])
  R.recordCoins(f,13,"revenue",{category});
 for(const category of ["finance","claims","assetSales"])
  R.recordCoins(f,17,"finance",{category});
 assert.equal(f.coins,R.WALLET_LIMIT);
 const excess=6*13+3*17-2;
 assert.equal(credits(f.prosperity),excess);
 assert.equal(f.ledger[R.ledgerDay(f)].distributions,excess);
 assert.ok(f.prosperity.staff[id].dividends>0);
 assert.ok(f.prosperity.homes[key].dividends>0);
 assert.ok(group.adults+group.children>0);
 f.coins+=21;
 const loaded=reload(f);
 assert.equal(loaded.coins,R.WALLET_LIMIT);
 assert.equal(credits(loaded.prosperity),excess+21);
 assert.equal(credits(reload(loaded).prosperity),excess+21);
});

test("early windfalls are held for beneficiaries and ordinary profits raise wages and pay once",()=>{
 const young=R.initial();
 R.recordCoins(young,R.WALLET_LIMIT+5,"revenue");
 assert.equal(young.prosperity.held,R.START_COINS+5);
 assert.equal(R.operations.workforceWage(young,"field:0",100),100);
 let f=estate(),{id}=employee(f,true);
 for(let i=0;i<4;i++){
  f.dayClock=i*DAY;
  R.prosperity.tick(f);
  R.recordCoins(f,12000,"revenue",{category:"market"});
  R.recordCoins(f,-1250,"expenses",{category:"supplies"});
  R.recordCoins(f,-350,"wages",{employee:id});
 }
 f.dayClock=4*DAY;
 const wallet=f.coins,distributed=credits(f.prosperity);
 assert.ok(R.prosperity.tick(f));
 const wage=R.operations.workforceWage(f,"field:0",100);
 const net=credits(f.prosperity)-distributed;
 assert.equal(net,wallet-f.coins);
 assert.ok(net>0);
 assert.ok(wage>100);
 assert.ok(f.prosperity.staff[id].wages>0);
 const total=credits(f.prosperity);
 f=reload(f);
 assert.equal(R.prosperity.tick(f),false);
 assert.equal(credits(f.prosperity),total);
 f.coins=10;
 assert.equal(R.operations.workforceWage(f,"field:0",100),wage);
});

test("one exceptionally profitable day cannot advance permanent pay or create ordinary dividends",()=>{
 const f=estate();
 employee(f,true);
 for(let day=0;day<3;day++){
  f.dayClock=day*DAY;
  R.prosperity.tick(f);
  R.recordCoins(f,-100,"expenses");
 }
 R.recordCoins(f,200_000,"revenue");
 f.dayClock=3*DAY;
 R.prosperity.tick(f);
 assert.equal(f.prosperity.tier,0);
 assert.equal(credits(f.prosperity),0);
});

test("puzzle departures and staff share real trip capacity, deliver free riders and settle once offline",()=>{
 const f=estate();
 assert.ok(T.build(f,"depot").ok);
 assert.ok(T.purchase(f,"mini").ok);
 assert.ok(R.grocery.buy(f).ok);
 assert.ok(B.hireStaff(f,"transitDriver").ok);
 T.refresh(f);
 f.transit.queue=[];
 const traveler=id=>({id:++f.transit.serial,kind:"customer",route:"shops",dest:"grocery",person:"test-"+id,until:DAY});
 f.transit.queue.push(traveler(1),traveler(2),traveler(3));
 const before=f.coins;
 assert.ok(T.puzzleDispatch(f,3));
 assert.equal(f.transit.trips.length,1);
 assert.equal(f.transit.trips[0].passengers.length,3);
 assert.ok(f.coins<before);
 const cash=f.coins;
 assert.equal(T.puzzleDispatch(f,3),true);
 assert.equal(f.transit.arcade.seats,3);
 T.releasePuzzleDispatch(f);
 T.tick(f);
 assert.equal(f.transit.trips.length,1);
 f.transit.savedAt=100000;
 const copy=reload(f,100000+DAY);
 T.tick(copy);
 assert.equal(copy.transit.stats.riders,3);
 assert.equal(copy.transit.admissions.length,3);
 assert.equal(copy.coins,cash);
 assert.equal(copy.transit.stats.fares,0);
 assert.equal(copy.ledger[R.ledgerDay(copy)].revenue,0);
 T.tick(copy);
 assert.equal(copy.transit.admissions.length,3);
 for(let i=0;i<3;i++)assert.ok(T.takeAdmission(copy,"grocery"));
 assert.equal(T.takeAdmission(copy,"grocery"),false);
});

test("local shoppers reach the Grocery with Willow Lane open and preserved admissions still carry real passengers",()=>{
 const f=estate(),G=R.grocery;
 assert.ok(G.buy(f).ok);
 assert.ok(G.assign(f,0,"flour").ok);
 f.grocery.shelves[0].qty=12;f.grocery.stock.flour=12;
 R.production.add(f,"grocery","flour",{standard:12});
 G.tick(f,6000,true);
 assert.equal(f.grocery.stats.customers,1);
 assert.equal(f.transit.stats.walkers,1);
 f.transit.admissions.push({id:1,dest:"grocery",until:DAY});
 G.tick(f,6000,true);
 assert.equal(f.grocery.stats.customers,2);
 assert.equal(f.transit.admissions.length,0);
 assert.equal(f.transit.stats.walkers,1);
 for(let i=0;i<10;i++)G.tick(f,6000,true);
 assert.equal(f.grocery.stats.customers,2);
});
