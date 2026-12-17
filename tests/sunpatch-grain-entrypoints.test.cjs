const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple/production-ui.js"),"utf8");
test("the grain mill only exposes jewel coloring and stock views, even when opened from an old batch link",()=>{
 assert.match(source,/view=id==="mill"\?\(pane==="stock"\?"stock":"work"\)/);
 assert.match(source,/if\(mode==="mill"&&view==="batch"\)view="work"/);
 assert.match(source,/querySelector\("\[data-production=batch-view\]"\)\.hidden=!confection&&!sweet;/);
 assert.match(source,/if\(mode==="mill"&&\(\["stage","run"\]\.includes\(verb\)\|\|verb\.startsWith\("input:"\)\)\)return;/);
 assert.match(source,/if\(mode==="mill"\)return "";/);
 assert.match(source,/bakery\.startGrainPuzzle\(farm,product,destination,handmade/);
 assert.match(source,/bakery\.finishGrainPuzzle\(farm\)/);
});
test("paid or automated mill batches remain collectable without opening legacy batch production",()=>{
 assert.match(source,/renderGrainQueue\(farm,grain&&\(view==="stock"\|\|!farm\.bakery\.grainPuzzle\)\)/);
 assert.match(source,/guarded\(farm,"grain-collect-existing","Collect finished batch",bakery\.factoryCollectionBlockers\(farm,"mill"\)\)/);
 assert.match(source,/result=bakery\.collectProcess\(farm,"mill"\)/);
 assert.match(source,/manual&&mode!=="creamery"&&mode!=="mill"/);
});
