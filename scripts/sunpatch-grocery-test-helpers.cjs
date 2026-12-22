const assert=require("node:assert/strict");
function travel(rules,f){
 const ops=rules.operations;
 if(!f.logistics.tier)f.logistics.tier=1;
 if(!ops.driverActive(f))assert.ok(ops.hireDriver(f,"local",8).ok);
 const d=f.operations.driver;
 for(let i=0;i<8&&rules.logistics.groceryPending(f);i++){
  if(d.phase)f.dayClock=Math.max(f.dayClock,d.arrival);
  ops.tickDriver(f,()=>0);
 }
 if(d.groceryRoute&&d.phase==="hauling"){
  f.dayClock=Math.max(f.dayClock,d.arrival);ops.tickDriver(f,()=>0);
 }
 assert.equal(rules.logistics.groceryPending(f),undefined);
}
function dispatch(rules,f,...args){
 if(!f.logistics.tier)f.logistics.tier=1;
 const result=rules.grocery.dispatch(f,...args);
 if(result.ok)travel(rules,f);
 return result;
}
module.exports={travel,dispatch};
