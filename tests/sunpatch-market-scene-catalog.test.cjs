const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const rules=require("../public/games/sunpatch-simple/core");
test("customer labels support all market ingredients and safely fall back on unknown IDs",()=>{
 const window={SunpatchSimple:rules,matchMedia:()=>({matches:true})};
 vm.runInNewContext(fs.readFileSync(require.resolve("../public/games/sunpatch-simple/market-scene.js"),"utf8"),{window});
 function obj(){const t={x:0,y:0,frame:{name:""},text:""};const p=new Proxy(t,{get(t,k){if(k in t)return t[k];return (...args)=>{if(k==="setText")t.text=args[0];return p;};}});return p;}
 const line=new window.SunpatchMarketScene.CustomerLine({visualAt:()=>true,add:{image:obj,ellipse:obj,text:obj}});
 for(const id of [...Object.keys(rules.production.MARKET_INGREDIENTS),"unrecognizedLegacyItem"]){
  line.update({clock:0,orders:[{id:1,items:{[id]:3},dueAt:20000}]},0,16,true);
  assert.match(line.actors.get(1).label.text,/3$/);
  assert.ok(!line.actors.get(1).label.text.includes("undefined"));
 }
});

test("returning to a customer line reconstructs only current orders",()=>{
 let visible=true,creates=0;
 const window={SunpatchSimple:rules,matchMedia:()=>({matches:false})};
 vm.runInNewContext(fs.readFileSync(require.resolve("../public/games/sunpatch-simple/market-scene.js"),"utf8"),{window});
 function obj(x=0,y=0){creates++;const t={x,y,frame:{name:""},text:""};const p=new Proxy(t,{get(t,k){if(k in t)return t[k];return (...args)=>{if(k==="setPosition"){t.x=args[0];t.y=args[1];}if(k==="setText")t.text=args[0];return p;};}});return p;}
 const line=new window.SunpatchMarketScene.CustomerLine({visualAt:()=>visible,add:{image:obj,ellipse:obj,text:obj}});
 const order=id=>({id,items:{carrot:2},dueAt:20000});
 line.update({clock:0,orders:[order(1)]},0,16,true);
 visible=false;line.update({clock:5000,orders:[order(2)]},5000,16,true);
 assert.equal(creates,3);assert.equal(line.actors.size,1);
 visible=true;line.update({clock:6000,orders:[order(2)]},6000,16,true);
 assert.deepEqual([...line.actors.keys()],[2]);assert.equal(line.actors.get(2).sprite.x,line.stops[0].x);
 assert.equal(line.actors.get(2).sprite.y,line.stops[0].y);
});
