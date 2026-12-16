const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple",file),"utf8");
test("both dairy screens direct manual production to Milk Run, not feed buttons",()=>{
 const production=source("production-ui.js"),home=source("homestead-ui.js");
 assert.match(production,/guarded\(farm,"pump","Play Milk Run",milk\.blockers\)/);
 assert.match(production,/if\(mode==="dairy"\)return;result=bakery\.feedAnimals/);
 assert.match(production,/\$\{dairy\?\x60<small>Manual milk production takes place in Milk Run/);
 assert.match(home,/button\("play",mode==="dairy"\?"Open Milk Run":"Work station"\)/);
 assert.match(home,/if\(mode==="dairy"&&action\.startsWith\("feed-"\)\)return/);
 assert.match(home,/\$\{mode==="dairy"\?\x60<small>Feed is used when you finish Milk Run/);
 assert.doesNotMatch(production,/Select cows · herd|Hand-fed batches take longer/);
});
