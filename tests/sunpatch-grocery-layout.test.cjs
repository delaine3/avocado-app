const test=require("node:test"),assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
require("../public/games/sunpatch-simple/bakery-core");
const G=rules.grocery,P=rules.production,A=rules.artisan;
function farm(){
 const f=rules.initial();f.unlocked=48;f.coins=4000000;assert.ok(G.buy(f).ok);return f;
}
function restore(f){return rules.normalize(JSON.parse(JSON.stringify(f)));}
function shape(f){
 return Object.fromEntries(G.floor(f).items.map(({key,row,col})=>[key,{row,col}]));
}
test("legacy saves consolidate storage fixtures and preserve the original backroom capacity",()=>{
 let f=farm();
 const initial=G.floor(f);assert.equal(initial.items.length,2);
 for(const type of ["cold","freezer","bakery","ambient","till","dry","chill"])assert.ok(G.build(f,type).ok);
 assert.ok(G.assign(f,0,"truffles").ok);
 f.grocery.shelves[0].qty=3;f.grocery.stock.truffles=3;
 delete f.grocery.layout;
 delete f.grocery.storage;
 f.grocery.equipment.dry=2;
 f=restore(f);
 const layout=G.floor(f);
 assert.ok(layout.height>initial.height);
 assert.equal(layout.items.length,9);
 const departments=layout.items.filter(item=>item.type!=="till").sort((a,b)=>a.row-b.row||a.col-b.col);
 assert.equal(departments.map(item=>item.type).join(","),"dry,chill,cold,freezer,bakery,ambient,ambient");
 assert.deepEqual(f.grocery.equipment,{counters:2,dry:1,chill:1});
 assert.equal(G.storageCapacity(f),180+240+120);
 assert.equal(P.stockBalance(f,"grocery","truffles").total,3);
});
test("all equipment supports saved moves, and overlap and unsuited checkout slots are rejected",()=>{
 let f=farm();
 for(const type of ["cold","freezer","bakery","till","dry","chill"])assert.ok(G.build(f,type).ok);
 for(const item of G.floor(f).items){
  const before=shape(f),gold=f.coins;
  const plan=G.floor(f),open=plan.slots.find(spot=>!spot.occupied&&(spot.row===0)===(item.type==="till"));
  const occupied=plan.items.find(other=>other.key!==item.key);
  assert.equal(G.moveEquipment(f,item.key,occupied.row,occupied.col).ok,false);
  assert.equal(G.moveEquipment(f,item.key,99,0).ok,false);
  assert.deepEqual(shape(f),before);
  assert.ok(G.moveEquipment(f,item.key,open.row,open.col).ok);
  f=restore(f);
  assert.equal(f.coins,gold);
  assert.deepEqual(shape(f),{...before,[item.key]:{row:open.row,col:open.col}});
 }
});
test("stocked equipment requires compatible room and transfers all grades with its expiry",()=>{
 let f=farm();assert.ok(G.build(f,"bakery").ok);
 const id="blueberryPie",key="shelf:1",expires=f.dayClock+27000;
 assert.ok(G.assign(f,1,id).ok);Object.assign(f.grocery.shelves[1],{qty:9,expires});
 f.grocery.stock[id]=6;P.add(f,"grocery",id,{premium:4});A.put(f,"grocery",id,"signature","certified",3,12);
 assert.ok(G.build(f,"chill").ok);
 f.grocery.backroom.sugar=180;
 const gold=f.coins;
 assert.equal(G.removalQuote(f,key).shortfall,9);
 assert.equal(G.removeEquipment(f,key).ok,false);
 assert.equal(P.stockBalance(f,"grocery",id).total,9);
 assert.equal(f.coins,gold);
 assert.ok(G.build(f,"dry").ok);
 f.grocery.queue=[{id:1,basket:{[id]:1},expiresAt:f.dayClock+1000}];
 assert.match(G.removalQuote(f,key).message,/shoppers/);
 f.grocery.queue=[];
 const quote=G.removalQuote(f,key),before=f.coins;
 assert.equal(quote.price,G.BUILDS.bakery.cost/2);
 assert.ok(G.removeEquipment(f,key).ok);
 assert.equal(G.removeEquipment(f,key).ok,false);
 assert.equal(f.coins,before+quote.price);
 f=restore(f);
 assert.equal(P.stockBalance(f,"grocery",id).total,0);
 assert.equal(P.stockBalance(f,"grocery-backroom",id).total,9);
 assert.deepEqual(P.grades(f,"grocery-backroom",id),{premium:4,standard:2});
 assert.equal(A.lots(f,"grocery-backroom",id)[0].bonus,12);
 assert.equal(f.grocery.backroomExpiry[id],expires);
 assert.match(G.removalQuote(f,"dry:0").message,/9 units/);
 assert.ok(G.removeEquipment(f,"chill:0").ok);
});
test("reselling surplus storage and tills preserves installed capacities on reload",()=>{
 let f=farm();assert.ok(G.buy(f,true).ok);
 assert.ok(G.build(f,"dry").ok);assert.ok(G.upgradeStorage(f,"dry").ok);assert.ok(G.build(f,"chill").ok);
 f.grocery.backroom.sugar=120;
 const capacity=G.storageCapacity(f),quote=G.removalQuote(f,"dry:0"),gold=f.coins;
 assert.ok(G.removeEquipment(f,"dry:0").ok);
 assert.equal(G.storageCapacity(f),capacity-360);
 assert.equal(G.storageRoom(f,"sugar"),300);
 assert.equal(f.coins,gold+quote.price);
 assert.ok(G.removeEquipment(f,"till:0").ok);
 assert.equal(G.removeEquipment(f,"till:0").ok,false);
 f=restore(f);
 assert.equal(G.tier(f).counters,1);
 assert.equal(G.floor(f).items.filter(item=>item.type==="till").length,1);
 assert.equal(P.stockBalance(f,"grocery-backroom","sugar").total,120);
});
