const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../public/games/sunpatch-simple/core");
const B=require("../public/games/sunpatch-simple/bakery-core");
const M=require("../public/games/sunpatch-simple/market-core");
const {grocery:G,operations:O,logistics:L,production:P,neighborhood:N}=R;
const reload=f=>R.normalize(JSON.parse(JSON.stringify(f)));

function estate(){
 const f=R.initial();
 Object.assign(f,{unlocked:48,farmhouse:6,dayClock:150000,coins:4990000,harvests:3100});
 Object.assign(f.bakery,{level:5,dairyLevel:4,coopLevel:4,pantryLevel:3});
 f.market.tier=f.logistics.tier=3;
 for(const factory of Object.values(f.bakery.factories))factory.tier=3;
 N.buyDistrict(f);
 for(const id of Object.keys(N.SERVICES)){f.neighborhood.services[id]=3;f.neighborhood.expansions[id]=25;}
 for(let i=0;i<5;i++)assert.ok(G.buy(f,i>0).ok);
 for(const type of ["freezer","dry","chill"]){
  f.coins=4990000;
  assert.ok(G.build(f,type).ok);
 }
 for(const type of ["dry","chill"])f.grocery.storage[type].level=4;
 f.transit.infrastructure.depot=1;
 assert.ok(R.transit.purchase(f,"mini").ok);
 f.coins=4990000;
 for(const id of Object.keys(B.STAFF))B.hireStaff(f,id);
 f.operations.workforce.reliefOffice=46;
 for(let i=0;i<285;i++)assert.ok(O.reserveHire(f,i).ok);
 for(let i=1;i<=150;i++)f.neighborhood.homes[i===1?"terrace":"terrace:"+i]=3;
 const homes=N.builtHomes(f).flatMap(home=>Array(home.units).fill(home));
 for(const {household:h} of N.active(f)){
  const index=homes.findIndex(home=>home.beds>=h.beds&&home.quality>=h.minQuality);
  if(index>=0)h.home=homes.splice(index,1)[0].id;
 }
 for(const gap of O.uncovered(f))O.hireTemp(f,gap.key,gap.index,false,gap.date);
 for(const crop of Object.keys(R.CROPS))f.production.reserve[crop]=200;
 for(const id of Object.keys(B.INGREDIENTS))f.bakery.pantry[id]=120;
 f.confectionery.unlockedCount=R.confectionery.progression(f).total;
 f.grocery.stats.demand.flour=70;
 f.bakery.pantry.flour=400;
 return reload(f);
}
test("a small first reservation starts paid service on a developed estate with empty shelves",()=>{
 let f=estate();
 assert.equal(f.transit.fleet.length,1);
 assert.equal(f.confectionery.unlockedCount,R.confectionery.progression(f).total);
 assert.ok(N.demand(f).people>=370);
 assert.ok(O.roster(f).filter(r=>r.worker.hired).length>=220);
 assert.equal(O.uncovered(f).length,0);
 assert.ok(L.onDuty(f).length);
 assert.ok(G.staffCan(f,"groceryClerk","unload")&&G.staffCan(f,"groceryStocker","stock"));
 assert.ok(G.deliveryChoices(f,true).length>30);
 L.tick(f);
 assert.equal(L.groceryPending(f).product,"flour");
 assert.equal(f.logistics.groceryReserved.flour,18);
 assert.ok(f.logistics.delegation.spentFreight>0);
 const phases=new Set();
 for(let i=0;i<100;i++){
  f.dayClock+=1000;
  O.tickDriver(f,M.deliverCrate);
  const d=f.operations.driver;
  if(d.groceryRoute)phases.add(d.phase);
  if(d.phase==="hauling"&&!phases.has("reload")){
   assert.equal(f.logistics.groceryFreight.flour,18);
   f=reload(f);phases.add("reload");
  }
  if(G.freeBoxes(f,"truck").length)phases.add("truck");
  G.tick(f,1000,false);
  if(G.displayCount(f,"flour"))phases.add("display");
  R.transit.tick(f);
  L.tick(f);
 }
 for(const phase of ["loading","hauling","reload","truck","display"])assert.ok(phases.has(phase),phase);
 assert.ok(f.logistics.groceryOrders.filter(o=>o.status==="delivered").length>=3);
 assert.ok(f.grocery.stats.customers&&f.grocery.stats.units&&f.grocery.stats.revenue);
});

function store(){
 const f=R.initial();
 f.coins=4990000;f.unlocked=48;f.logistics.tier=1;f.bakery.level=5;
 assert.ok(G.buy(f).ok);
 for(const id of ["groceryClerk","groceryStocker","groceryCashier","logisticsCoordinator"]){
  Object.assign(f.bakery.staff[id],{hired:true,paidUntil:R.WORKER_DAY_MS*3});
 }
 return f;
}
function simulate(f,seconds){
 for(let i=0;i<seconds;i++){
  f.dayClock+=1000;
  O.tickDriver(f,M.deliverCrate);
  G.tick(f,1000,false);
  L.tick(f);
 }
}
test("unavailable choices, storage pressure and a depleted shelf do not stall the next load",()=>{
 const f=store();
 f.grocery.backroom.butter=G.storageCapacity(f);
 f.grocery.stats.demand.sugar=100;
 f.grocery.reserves.sugar=12;
 f.bakery.pantry.sugar=12;
 f.market.stock.flour=48;
 f.crates[0].cargo.carrot=4;
 assert.ok(G.assign(f,0,"flour").ok);
 simulate(f,140);
 assert.equal(f.bakery.pantry.sugar,12);
 assert.ok(f.logistics.groceryOrders.filter(o=>o.product==="flour"&&o.status==="delivered").length>=2);
 assert.ok(f.grocery.stats.sold.flour>=12);
 assert.equal(f.crates[0].cargo.carrot||0,0);
 assert.equal(G.category("carrot"),"farm");
});
test("a lost ticket is reconstructed from cargo once, including premium and artisan units",()=>{
 let f=store();
 f.market.stock.flour=5;
 P.add(f,"market","flour",{premium:4});
 R.artisan.put(f,"market","flour","signature","certified",1,8);
 assert.ok(L.requestGrocery(f,"flour","market",6).ok);
 assert.ok(O.hireDriver(f,"local",2).ok);
 O.tickDriver(f,M.deliverCrate);
 f.dayClock=f.operations.driver.arrival;O.tickDriver(f,M.deliverCrate);
 f.logistics.groceryOrders=[];
 f.logistics.groceryReserved.sugar=3;
 f=reload(reload(f));
 assert.equal(f.logistics.groceryOrders.length,2);
 assert.equal(f.operations.driver.phase,"hauling");
 assert.equal(L.groceryPending(f).product,"sugar");
 f.dayClock=f.operations.driver.arrival;O.tickDriver(f,M.deliverCrate);
 assert.equal(L.deliverGrocery(f),0);
 assert.equal(P.grades(f,"grocery-transit","flour").premium,4);
 assert.equal(R.artisan.total(f,"grocery-transit","flour"),1);
 assert.equal(G.boxCount(f),6);
});
test("delegation, cash and shift constraints still govern paid contractor bookings",()=>{
 const f=store();
 f.market.stock.flour=12;
 f.logistics.delegation.harvest=false;
 L.tick(f);
 assert.equal(O.driverActive(f),false);
 f.logistics.delegation.harvest=true;f.coins=0;
 L.oversee(f);
 assert.ok(L.freightOption(f).funds);
 assert.equal(O.driverActive(f),false);
 f.coins=5000;f.bakery.staff.logisticsCoordinator.paidUntil=0;
 L.oversee(f);assert.equal(O.driverActive(f),false);
 f.bakery.staff.logisticsCoordinator.paidUntil=R.WORKER_DAY_MS;
 L.oversee(f);assert.ok(O.driverActive(f));
 assert.equal(f.coins,5000-f.logistics.delegation.spentFreight);
});
test("automatic category routing stocks saleable goods from reserve, warehouse, Bakery and pantry",()=>{
 for(const [id,type,source] of [["butter","cold","reserve"],["iceCreamCake","freezer","logistics-warehouse"],
  ["strawberryVictoria","bakery","baked"],["strawberryJam","ambient","pantry"],["ivoryAtelier_stage3","cold","pantry"],
  ["ivoryAtelier","ambient","reserve"],["ivoryAtelier_stage1","ambient","reserve"],["marshmallowBoutique_stage1","ambient","reserve"]]){
  let f=store();f.bakery.level=5;
  f.confectionery.unlockedCount=R.confectionery.progression(f).total;
  if(!f.grocery.shelves.some(s=>s.type===type))assert.ok(G.build(f,type).ok);
  P.stock(f,source)[id]=60;
  if(source==="baked")f.bakery.licenses[id]=true;
  f=reload(f);
  simulate(f,60);
  assert.ok(f.logistics.groceryOrders.some(o=>o.product===id&&o.status==="delivered"),id);
  assert.ok(f.grocery.stats.sold[id]>0,id);
  const locations=["reserve","market","logistics-warehouse","pantry","baked","grocery-reserved","grocery-freight","grocery-transit","grocery-backroom","grocery"];
  assert.equal(locations.reduce((n,loc)=>n+P.stockBalance(f,loc,id).total,0)+f.grocery.stats.sold[id],60,id);
 }
});
test("only the three wide confections get extra canvas scale",()=>{
 const {spriteGeometry}=require("../public/games/sunpatch-simple/confectionery-art");
 const manifest=require("../public/games/sunpatch-simple/sprites/confectionery-v3/manifest.json");
 const wide=Object.values(manifest.families).flat().filter(entry=>entry.displayScale);
 assert.deepEqual(wide.map(entry=>entry.label),["Marshmallow cereal treat","Strawberry pistachio chocolate bark","Cookies and cream chocolate bar"]);
 const rect=entry=>spriteGeometry(entry,.5,.5,.07,800,600);
 for(const entry of wide){
  const original=rect({...entry,displayScale:1}),scaled=rect(entry);
  assert.ok(scaled.width>original.width*1.18);
  assert.ok(Math.abs(scaled.width/scaled.height-entry.width/entry.height)<1e-6);
 }
});

test("a stalled saved clerk request resumes without re-reserving its stock or charging twice",()=>{
 let f=store();
 assert.ok(G.build(f,"ambient").ok);
 f.market.stock.flour=12;
 f.market.stock.sugar=12;
 assert.ok(L.requestGrocery(f,"flour","market",12,"Clerk").ok);
 f.logistics.next=1e11;
 f=reload(f);
 L.tick(f);
 assert.ok(O.driverActive(f));
 assert.equal(f.logistics.groceryReserved.flour,12);
 assert.equal(f.logistics.groceryReserved.sugar,12);
 const paid=f.logistics.delegation.spentFreight;
 assert.ok(paid>0);
 f=reload(f);
 simulate(f,53);
 assert.equal(f.logistics.delegation.spentFreight,paid);
 for(const id of ["flour","sugar"]){
  assert.equal(f.logistics.groceryOrders.filter(o=>o.product===id&&o.status==="delivered").length,1);
  const total=["market","grocery","grocery-transit","grocery-backroom"].reduce((n,loc)=>n+P.stockBalance(f,loc,id).total,0);
  assert.equal(total+(f.grocery.stats.sold[id]||0),12);
 }
});
