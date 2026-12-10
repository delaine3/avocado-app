const test=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
const art=require("../public/games/sunpatch-simple/bakery-art");
const {RECIPES}=require("../public/games/sunpatch-simple/bakery-core");
const dir=path.join(__dirname,"../public",art.path);
const manifest=require(path.join(dir,"manifest.json"));
const webp=file=>art.path+file.replace(/\.png$/,".webp");

test("all 36 approved bakery sprites are referenced by the live artwork catalog",()=>{
 const approved=[...Object.values(manifest.bowls),...Object.values(manifest.mixing).flat(),
  ...Object.values(manifest.pastries),...manifest.customers,manifest.coolingRack].map(webp);
 assert.equal(new Set(approved).size,36);
 const colors=new Set(Object.keys(RECIPES).map(art.shade));
 const live=[art.bowl("empty"),...[...colors].flatMap(color=>[art.bowl(color),...art.frames(color)]),
  ...Object.keys(RECIPES).map(art.pastry).filter(Boolean),...art.customers,art.rack];
 assert.deepEqual(live.sort(),approved.sort());
 for(const file of live){
  const bytes=fs.readFileSync(path.join(__dirname,"../public",file));
  assert.equal(bytes.toString("ascii",8,12),"WEBP");
  const type=bytes.toString("ascii",12,16);
  assert.ok(type==="VP8X"?bytes[20]&16:type==="VP8L"&&(bytes.readUInt32LE(21)&(1<<28)),file+" has alpha");
 }
 assert.equal(art.shade("cornCustard"),"kiwi");
 assert.equal(art.shade("pineappleTart"),"chocolate");
});
