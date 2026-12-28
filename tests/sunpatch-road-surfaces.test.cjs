const test=require("node:test"),assert=require("node:assert/strict");
const roads=require("../public/games/sunpatch-simple/road-surfaces.js");

function recordingContext(){
 const calls=[];
 const ctx=new Proxy({},{
  get:(_,name)=>(...args)=>calls.push([name,...args]),
  set:(_,name,value)=>(calls.push([name,value]),true)
 });
 return {ctx,calls};
}

test("a straight, a bend and two junction arms share one stroke and keep their centerlines",()=>{
 const {ctx,calls}=recordingContext();
 const paths=[[[0,40],[100,40],[160,100]],[[80,40],[80,120]],[[125,8],[125,140]]];
 const before=JSON.stringify(paths);
 roads.paint(ctx,[{type:"estate",paths}]);
 assert.equal(JSON.stringify(paths),before);
 assert.deepEqual(calls.filter(([name])=>name==="moveTo"),[["moveTo",0,40],["moveTo",80,40],["moveTo",125,8]]);
 assert.equal(calls.filter(([name])=>name==="stroke").length,1);
 assert.equal(calls.filter(([name])=>name==="beginPath").length,1);
 assert.ok(calls.some(([name,x,y])=>name==="quadraticCurveTo"&&x===100&&y===40));
 assert.ok(calls.every(([name])=>!["fill","arc","shadowBlur","shadowOffsetY"].includes(name)));
});

test("the Phaser surface stays in one bounded texture across material updates and releases it on destroy",()=>{
 const {ctx,calls}=recordingContext(),textures=[],removed=[];
 let refreshes=0,images=0,destroy;
 const image={setOrigin(){return this;},setScale(){return this;},setDepth(){return this;},once(event,callback){
  assert.equal(event,"destroy");destroy=callback;
 }};
 const scene={textures:{
  createCanvas(key,width,height){textures.push([key,width,height]);return {getContext:()=>ctx,refresh:()=>refreshes++};},
  remove:key=>removed.push(key)
 },add:{image(){images++;return image;}}};
 const layers=[{type:"willow",paths:[[[5200,550],[5380,550]],[[5380,250],[5380,1160]]]}];
 const surface=roads.create(scene,layers,-7000);
 assert.deepEqual(textures[0].slice(1),[125,490]);
 assert.equal(calls.filter(([name])=>name==="stroke").length,1);
 surface.repaint([{...layers[0],color:"#e6d5ba"}]);
 assert.equal(refreshes,2);
 assert.equal(textures.length,1);
 assert.equal(images,1);
 destroy();
 assert.deepEqual(removed,[textures[0][0]]);
});
