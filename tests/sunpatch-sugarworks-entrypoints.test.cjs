const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple",file),"utf8");

test("Sugarworks map, guided requests, and stale batch links all use sand pour or stock",()=>{
 const prod=source("production-ui.js"),ui=source("sugarworks-ui.js");
 assert.match(prod,/id==="sugarworks"\?\(pane==="stock"\?"stock":"work"\)/);
 assert.match(prod,/if\(mode==="sugarworks"&&view!=="stock"\)view="work"/);
 assert.match(prod,/querySelector\("\[data-production=batch-view\]"\)\.hidden=!confection;/);
 assert.match(prod,/if\(mode==="sugarworks"\)return "";/);
 assert.match(prod,/if\(mode==="sugarworks"&&\(\["stage","run","heat","handmade"\]\.includes\(verb\)\|\|verb\.startsWith\("input:"\)\)\)return;/);
 assert.doesNotMatch(ui,/Use normal batch|Normal production details|onResolve\("batch"\)/);
 assert.match(ui,/btn\("leave","Leave Sugarworks"\)/);
 assert.match(ui,/bakery\.recoverSandBatch\(farm\)/);
 assert.match(ui,/bakery\.collectProcess\(farm,"sugarworks"\)/);
});
