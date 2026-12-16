const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"../public/games/sunpatch-simple",file),"utf8");
test("both dairy screens prepare feed separately and direct manual milk production to Milk Run",()=>{
 const production=source("production-ui.js"),home=source("homestead-ui.js");
 assert.match(production,/guarded\(farm,"pump","Play Milk Run",milk\.prepared\?milk\.blockers:/);
 assert.match(production,/mode==="dairy"\?bakery\.prepareDairyFeed\(farm,verb\.slice\(5\)\)/);
 assert.match(home,/button\("play",mode==="dairy"\?"Open Milk Run":"Work station"\)/);
 assert.match(home,/mode==="dairy"\?bakery\.prepareDairyFeed\(farm,action\.slice\(5\)\)/);
 assert.doesNotMatch(production,/Select cows · herd|Hand-fed batches take longer/);
});
