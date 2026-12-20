const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const source=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/game.js"),"utf8");
// Exercise the actual scene method without booting the DOM or Phaser.
const method=source.slice(source.indexOf(" drawCargo(sprites,"),source.indexOf(" drawHandCargo(visible)"));
assert.match(method,/drawCargo\(sprites,/);
const drawCargo=new Function("cropTexture","produceFrame","return ({"+method+"}).drawCargo")(
 crop=>"art:"+crop,crop=>crop
);

function sprites(){
 return Array.from({length:3},()=>({
  texture:{key:"old"},frame:{name:"old",height:50},visible:true,
  setTexture(texture,frame){this.texture.key=texture;this.frame.name=frame;return this;},
  setPosition(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));this.position=[x,y];return this;},
  setScale(scale){assert.ok(Number.isFinite(scale)&&scale>0);this.scale=scale;return this;},
  setDepth(depth){assert.ok(Number.isFinite(depth));return this;},
  setVisible(visible){this.visible=visible;return this;}
 }));
}
const spot={x:100,y:200,width:80,height:60};
function render(quantity,capacity,inventory,expected){
 const items=sprites(),before=JSON.stringify(inventory);
 drawCargo(items,spot,inventory,quantity,capacity,201);
 assert.equal(items.filter(item=>item.visible).length,expected);
 assert.equal(JSON.stringify(inventory),before);
 return items;
}
test("over-capacity parked or active tractor cargo uses at most three valid visual slots",()=>{
 const items=render(180,48,{carrot:100,corn:80},3);
 assert.deepEqual(items.map(item=>item.position),[[100,192.8],[76.8,200],[123.2,201.5]]);
 assert.equal(items[0].scale,60/50);
});
test("ordinary and mixed cargo still use one, two or three slots",()=>{
 render(1,48,{carrot:1},1);
 render(2,48,{carrot:1,corn:1},2);
 render(48,48,{carrot:48},3);
 render(10,48,{carrot:7,corn:2,wheat:1},3);
});
test("fractional positive quantities cannot request nonexistent slots",()=>{
 render(1.5,12,{carrot:1,corn:.5},2);
 render(.5,12,{carrot:.5},1);
});
test("zero or invalid capacity cannot create infinite sprite geometry",()=>{
 render(10,0,{carrot:10},3);
 render(10,undefined,{carrot:10},3);
 render(10,NaN,{carrot:10},3);
});
test("empty or invalid cargo hides stale sprites",()=>{
 render(0,0,{},0);
 render(NaN,12,{},0);
 render(-1,12,{},0);
});
