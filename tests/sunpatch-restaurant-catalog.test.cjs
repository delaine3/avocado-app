const test=require("node:test");
const assert=require("node:assert/strict");
const catalog=require("../public/games/sunpatch-simple/restaurant-catalog.js");
const farm=require("../public/games/sunpatch-simple/core.js");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");
const juice=require("../public/games/sunpatch-simple/juicery-core.js");
const sources={crop:farm.CROPS,ingredient:bakery.INGREDIENTS,bakery:bakery.RECIPES,juice:juice.PRODUCTS,supplier:catalog.SUPPLIERS};
test("restaurant menu uses canonical estate products and supported stations",()=>{
 const stations=new Set(Object.values(catalog.EQUIPMENT).map(x=>x.station).filter(Boolean));
 for(const [id,dish] of Object.entries(catalog.MENU)){
  assert.ok(stations.has(dish.station),id);
  assert.ok(dish.price>0&&dish.durationMs>0,id);
  assert.ok(dish.season===null||catalog.SEASONS.includes(dish.season),id);
  assert.ok(dish.inputs.length>0,id);
  for(const item of dish.inputs){
   assert.ok(Object.hasOwn(sources[item.source]||{},item.id),id+": "+item.id);
   assert.ok(Number.isSafeInteger(item.quantity)&&item.quantity>0,id);
  }
 }
});
test("starter restaurant can accommodate its menu and has washing and plate storage",()=>{
 const equipment=Object.entries(catalog.STARTER.equipment).map(([id,count])=>{
  assert.ok(Object.hasOwn(catalog.EQUIPMENT,id));
  assert.ok(Number.isSafeInteger(count)&&count>0);
  return catalog.EQUIPMENT[id];
 });
 const stations=new Set(equipment.map(x=>x.station));
 for(const id of catalog.STARTER.menu)assert.ok(stations.has(catalog.MENU[id].station));
 assert.equal(catalog.STARTER.equipment.table2,2);
 assert.ok(stations.has("wash"));
 assert.ok(equipment.some(x=>x.kind==="dishStorage"));
});
test("room prerequisites are valid and role/equipment prices are nonnegative",()=>{
 for(const [id,room] of Object.entries(catalog.ROOMS)){
  for(const required of room.prerequisites){
   assert.notEqual(required,id);
   assert.ok(Object.hasOwn(catalog.ROOMS,required));
  }
  assert.ok(room.price>0);
 }
 for(const role of Object.values(catalog.ROLES)){
  assert.ok(role.tasks.length>0);
  assert.ok(role.hirePrice>0&&role.dailyWage>0);
 }
 for(const item of Object.values(catalog.EQUIPMENT))assert.ok(item.price>0);
});
test("catalog is immutable and introduces no save state",()=>{
 assert.ok(Object.isFrozen(catalog));
 assert.ok(Object.isFrozen(catalog.MENU.carrotSoup.inputs[0]));
 assert.equal(catalog.initial,undefined);
});
