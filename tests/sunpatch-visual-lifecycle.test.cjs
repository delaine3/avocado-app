const test=require("node:test");
const assert=require("node:assert/strict");
const {create,intersects,worldBounds,inWorldBounds,cameraStamp,cameraChanged}=require("../public/games/sunpatch-simple/visual-lifecycle.js");

test("overlapping location covers suspend map updates without starting a second clock",()=>{
 const life=create();
 assert.deepEqual(life.sync(),{drawMap:true,renderMap:true});life.step();
 assert.deepEqual(life.sync({covered:true,foreground:true}),{drawMap:false,renderMap:false});life.step();
 assert.deepEqual(life.sync({covered:true}),{drawMap:false,renderMap:false});life.step();
 assert.deepEqual(life.sync({foreground:true}),{drawMap:false,renderMap:true});life.step();
 assert.deepEqual(life.sync(),{drawMap:true,renderMap:true});life.step();
 assert.equal(life.snapshot().mapVisualSteps,2);
 assert.equal(life.snapshot().mapSuppressedSteps,3);
});
test("hidden tab overrides foreground and returns without catch-up",()=>{
 const life=create();life.sync({hidden:true});life.hiddenStep();
 assert.equal(life.snapshot().drawMap,false);
 assert.equal(life.snapshot().renderMap,false);
 assert.deepEqual(life.sync({covered:true}),{drawMap:false,renderMap:false});
 assert.deepEqual(life.sync(),{drawMap:true,renderMap:true});
 assert.equal(life.snapshot().mapVisualSteps,0);
});
test("viewport culling respects zoom and movement without relying on last render",()=>{
 const camera={scrollX:100,scrollY:100,width:800,height:600,zoom:2};
 assert.equal(intersects(camera,500,400,0),true);
 assert.equal(intersects(camera,701,400,0),false);
 assert.equal(intersects(camera,701,400,10),true);
 camera.scrollX=500;
 assert.equal(intersects(camera,900,400,0),true);
 assert.equal(intersects(camera,500,400,0),false);
 assert.equal(intersects(null,0,0),true);
});

test("camera refresh is bounded and responds to zoom and layout",()=>{
 const cam={scrollX:0,scrollY:0,width:800,height:600,zoom:1};
 const before=cameraStamp(cam);cam.scrollX=99;assert.equal(cameraChanged(before,cam),false);
 cam.scrollX=101;assert.equal(cameraChanged(before,cam),true);
 cam.scrollX=0;cam.zoom=2;assert.equal(cameraChanged(before,cam),true);
 const life=create();life.headlessStep();life.count("workerDraw");life.count("workerSuppressed");life.count("unknown");
 assert.equal(life.snapshot().headlessSteps,1);assert.equal(life.snapshot().workerDraw,1);assert.equal(life.snapshot().workerSuppressed,1);assert.equal(life.snapshot().unknown,undefined);
});

test("renderer culls offscreen sprites by displayed size while retaining special geometry",()=>{
 const camera={scrollX:0,scrollY:0,width:100,height:100,zoom:1};
 const bounds=worldBounds(camera);
 const sprite={x:125,y:55,displayWidth:60,displayHeight:14,originX:.5,originY:.5,scrollFactorX:1,scrollFactorY:1};
 assert.ok(inWorldBounds(sprite,bounds),"a scaled sprite overlaps the viewport");
 assert.equal(inWorldBounds({...sprite,x:131},bounds),false);
 assert.ok(inWorldBounds({...sprite,x:131,rotation:.2},bounds));
 assert.ok(inWorldBounds({x:131,y:60,displayWidth:0,scrollFactorX:1,scrollFactorY:1},bounds));
});
