const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const rules=require("../public/games/sunpatch-simple/core");
test("customer labels support all market ingredients and safely fall back on unknown IDs",()=>{
 const window={SunpatchSimple:rules,matchMedia:()=>({matches:true})};
 vm.runInNewContext(fs.readFileSync(require.resolve("../public/games/sunpatch-simple/market-scene.js"),"utf8"),{window});
 function obj(){const t={x:0,y:0,frame:{name:""},text:""};const p=new Proxy(t,{get(t,k){if(k in t)return t[k];return (...args)=>{if(k==="setText")t.text=args[0];return p;};}});return p;}
 const line=new window.SunpatchMarketScene.CustomerLine({add:{image:obj,ellipse:obj,text:obj}});
 for(const id of [...Object.keys(rules.production.MARKET_INGREDIENTS),"unrecognizedLegacyItem"]){
  line.update({clock:0,orders:[{id:1,items:{[id]:3},dueAt:20000}]},0,16,true);
  assert.match(line.actors.get(1).label.text,/3$/);
  assert.ok(!line.actors.get(1).label.text.includes("undefined"));
 }
});
