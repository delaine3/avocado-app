const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-simple/core.js");
const market=require("../public/games/sunpatch-simple/market-core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

function estate(){
 const s=farm.initial();
 s.unlocked=48;s.harvests=110;s.carrier=4;s.coins=400000;s.farmhouse=5;
 for(let i=0;i<4;i++)bakery.upgradeBakery(s);
 for(let i=0;i<4;i++)bakery.upgradeDairy(s);
 for(let i=0;i<3;i++)bakery.upgradeCoop(s);
 for(const id of Object.keys(bakery.FACILITIES))bakery.upgradeFactory(s,id);
 return s;
}
function hireAll(s){
 for(const result of [farm.hireFieldWorker(s,0),farm.hirePlanter(s,0),farm.hireHauler(s),farm.hireRelief(s,0),market.hire(s),
  ...Object.keys(bakery.STAFF).filter(id=>!bakery.STAFF[id].expansion&&!["juicery","logistics","grocery","transit"].includes(bakery.STAFF[id].facility)).map(id=>bakery.hireStaff(s,id))])assert.ok(result.ok,result.message);
}
function payAll(s){
 return [farm.payFieldWorkers(s),farm.payPlanters(s),farm.payHauler(s),farm.payRelief(s),market.payWorker(s),bakery.tickPayroll(s)];
}

test("25 minutes of active time renews every staff type exactly once",()=>{
 const s=estate(),day=25*60*1000;
 assert.equal(farm.WORKER_DAY_MS,day);
 hireAll(s);
 const wages=s.ledger["day-1"].wages,balance=s.coins;
 assert.ok(wages>0);
 assert.equal(farm.advanceDay(s,day*100,false),false);
 assert.equal(s.dayClock,0);
 assert.ok(payAll(s).every(paid=>!paid));
 assert.equal(farm.advanceDay(s,day-.5,true),false);
 assert.ok(payAll(s).every(paid=>!paid));
 assert.equal(farm.advanceDay(s,.5,true),true);
 assert.ok(payAll(s).every(Boolean));
 assert.equal(s.coins,balance-wages);
 assert.equal(s.ledger["day-2"].wages,wages);
 assert.ok(payAll(s).every(paid=>!paid));
 const restored=farm.normalize(JSON.parse(JSON.stringify(s)),Date.now()+day*90);
 assert.equal(restored.dayClock,day);
 assert.equal(restored.coins,s.coins);
 assert.deepEqual(restored.ledger,s.ledger);
 assert.ok(payAll(restored).every(paid=>!paid));
});

test("legacy 24-hour payroll migrates an active shift and retains every hire",()=>{
 const old=estate(),now=1_800_000_000_000;
 hireAll(old);
 old.version=12;delete old.dayClock;
 old.ledger={"2026-12-02":{revenue:200,wages:50,expenses:120}};
 const staff=s=>[s.fieldWorkers[0],s.planters[0],s.hauler,s.relief[0],s.market.worker,...Object.entries(s.bakery.staff).filter(([id])=>!bakery.STAFF[id].expansion&&!["juicery","logistics","grocery","transit"].includes(bakery.STAFF[id].facility)).map(([,worker])=>worker)];
 staff(old).forEach((worker,i)=>{worker.paidUntil=now+(i===1?-3600:22*60*60*1000);});
 const s=farm.normalize(old,now);
 assert.equal(s.dayClock,0);
 assert.equal(s.coins,old.coins);
 assert.deepEqual(s.ledger,old.ledger);
 assert.ok(staff(s).every(worker=>worker.hired));
 assert.ok(staff(s).every((worker,i)=>worker.paidUntil===(i===1?0:farm.WORKER_DAY_MS)));
 assert.deepEqual(payAll(s),[false,true,false,false,false,false]);
 assert.equal(s.ledger["day-1"].wages,farm.PLANTERS[0].dailyWage);
});

