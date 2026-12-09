const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const ops=rules.operations, hour=rules.WORKER_DAY_MS/24;
function farm(){
 const state=rules.initial();
 Object.assign(state,{unlocked:48,coins:100000,carrier:3,ownedCarriers:[0,1,2,3],dayClock:14*hour});
 return state;
}
const reload=state=>rules.normalize(JSON.parse(JSON.stringify(state)));

test("rental durations use 24-hour days, charge once and do not hire a driver",()=>{
 const expected=[[8,950],[12,1425],[24,2793],[72,8037],[168,17955]];
 for(const [hours,price] of expected){
  const s=farm(),quote=ops.rentalQuote(s,hours);
  assert.equal(quote.price,price);
  assert.equal(quote.until,s.dayClock+hours*hour);
  assert.ok(ops.rentTractor(s,hours).ok);
  assert.equal(s.coins,100000-price);
  assert.equal(s.carrier,4);
  assert.equal(rules.ownsCarrier(s,4),false);
  assert.equal(ops.driverActive(s),false);
  const restored=reload(s);
  assert.deepEqual(ops.tractorRental(restored),ops.tractorRental(s));
  assert.equal(restored.carrier,4);
  assert.equal(rules.ownsCarrier(restored,4),false);
 }
});

test("extension adds to the existing expiry and resets the two-hour warning exactly once",()=>{
 let s=farm();
 assert.ok(ops.rentTractor(s,8).ok);
 const original=ops.tractorRental(s).until,balance=s.coins;
 s.dayClock=original-2*hour-1;
 assert.equal(ops.rentalNotice(s),"");
 s.dayClock++;
 assert.equal(ops.rentalNotice(s),"warning");
 assert.ok(ops.markRentalNotice(s,"warning"));
 assert.equal(s.coins,balance);
 s=reload(s);
 assert.equal(ops.rentalNotice(s),"");
 assert.ok(ops.rentTractor(s,12).ok);
 assert.equal(ops.tractorRental(s).until,original+12*hour);
 assert.ok(rules.dayNumber(ops.tractorRental(s).until)>rules.dayNumber(original));
 s.dayClock=ops.tractorRental(s).until-2*hour;
 assert.equal(ops.rentalNotice(s),"warning");
 s.dayClock=ops.tractorRental(s).until;
 assert.equal(ops.rentalNotice(s),"expired");
 assert.ok(ops.markRentalNotice(s,"expired"));
 rules.update(s);
 assert.equal(s.carrier,3);
 s=reload(s);
 assert.equal(ops.rentalNotice(s),"");
});

test("expired loaded rentals retain graded cargo on reload and permit only returning the load",()=>{
 let s=farm();
 assert.ok(ops.rentTractor(s,8).ok);
 s.carried=4;s.carriedByCrop={carrot:4};
 rules.production.add(s,"carried","carrot",{premium:4});
 assert.ok(rules.loadVehicle(s).ok);
 s.dayClock=ops.tractorRental(s).until;
 s=reload(s);
 assert.equal(s.carrier,4);
 assert.deepEqual(s.loadedByCrop,{carrot:4});
 assert.deepEqual(rules.production.grades(s,"loaded","carrot"),{premium:4});
 s.crates[0].cargo={carrot:2};
 assert.equal(rules.loadCrateIntoVehicle(s,0).ok,false);
 assert.equal(rules.selectCarrier(s,3).ok,false);
 s.carried=1;s.carriedByCrop={carrot:1};
 assert.equal(rules.loadVehicle(s).ok,false);
 assert.ok(market.deposit(s).ok);
 rules.update(s);
 assert.equal(s.carrier,3);
 assert.equal(s.loaded,0);
 assert.equal(s.carried,1);
 assert.deepEqual(rules.production.grades(s,"holding","carrot"),{premium:4});
});

test("unaffordable rental and invalid duration do not charge or modify existing rental state",()=>{
 const s=farm();
 s.coins=100;
 const snapshot=JSON.stringify(s);
 assert.equal(ops.rentTractor(s,8).shortfall,852);
 assert.equal(ops.rentTractor(s,9).ok,false);
 assert.equal(JSON.stringify(s),snapshot);
});
