const test=require("node:test");
const assert=require("node:assert/strict");
const layout=require("../public/games/sunpatch-simple/restaurant-starter-layout.json");
const catalog=require("../public/games/sunpatch-simple/restaurant-catalog.js");
test("opening-day layout matches purchased equipment and has accessible interaction cells",()=>{
 const {width,height,instances}=layout;
 const key=([x,y])=>x+","+y;
 const inside=([x,y])=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<width&&y>=0&&y<height;
 const blocked=new Set(),counts={},ids=new Set(),seats=new Set();
 for(const obj of instances){
  assert.ok(!ids.has(obj.id));ids.add(obj.id);
  assert.ok(catalog.EQUIPMENT[obj.catalogId]);
  counts[obj.catalogId]=(counts[obj.catalogId]||0)+1;
  for(let x=obj.x;x<obj.x+obj.w;x++)for(let y=obj.y;y<obj.y+obj.h;y++){
   assert.ok(inside([x,y]));assert.ok(!blocked.has(key([x,y])));
   blocked.add(key([x,y]));
  }
  for(const cell of obj.seats||[]){assert.ok(!seats.has(key(cell)));seats.add(key(cell));}
  if(obj.seats)assert.equal(obj.seats.length,catalog.EQUIPMENT[obj.catalogId].seats);
 }
 assert.deepEqual(counts,catalog.STARTER.equipment);
 const open=cell=>inside(cell)&&!blocked.has(key(cell));
 for(const cell of [layout.entrance,layout.playerSpawn,...layout.waiting,...instances.flatMap(o=>[o.interact,...(o.kitchenInteract?[o.kitchenInteract]:[]),...(o.seats||[])])])assert.ok(open(cell),"Blocked cell "+key(cell));
 const seen=new Set(),queue=[layout.entrance];
 while(queue.length){
  const cell=queue.pop(),k=key(cell);
  if(!open(cell)||seats.has(k)||seen.has(k))continue;
  seen.add(k);
  const [x,y]=cell;
  queue.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);
 }
 for(const cell of [layout.playerSpawn,...layout.waiting,...instances.flatMap(o=>[o.interact,...(o.kitchenInteract?[o.kitchenInteract]:[])])])assert.ok(seen.has(key(cell)),"Unreachable cell "+key(cell));
 for(const obj of instances)for(const [x,y] of obj.seats||[])assert.ok([[x+1,y],[x-1,y],[x,y+1],[x,y-1]].some(cell=>seen.has(key(cell))),"Unreachable seat");
});
