const test=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
const art=require("../public/games/sunpatch-simple/bakery-art");
const {RECIPES}=require("../public/games/sunpatch-simple/bakery-core");
const {install,sprites}=require("../scripts/install-bakery-food-sprites.cjs");
const dir=path.join(__dirname,"../public",art.path);
const manifest=require(path.join(dir,"manifest.json"));
const webp=file=>art.path+file.replace(/\.png$/,".webp");

test("all 128 approved bakery sprites are active or reserved",async()=>{
 await install();
 const approved=[...Object.values(manifest.bowls),...Object.values(manifest.mixing).flat(),
  ...Object.values(manifest.pastries),...manifest.customers,manifest.coolingRack].map(webp)
  .concat(Object.keys(sprites).map(name=>art.path+"pastries/"+name+".webp"))
  .concat(["strawberry-jam-swirl-buns","blueberry-jam-thumbprints","double-berry-jam-layer-cake",
   "strawberry-jam-doughnuts","blueberry-jam-doughnuts","strawberry-victoria-sponge","blueberry-victoria-sponge",
   "strawberry-jam-swiss-roll","jam-filled-shortbread","jam-cream-scones","mixed-berry-jam-tart",
   "strawberry-mascarpone-cake","blueberry-cheesecake","apple-pie","cherry-lattice-pie","apple-rose-tart","blueberry-crumble-muffin","mixed-berry-muffin","caramel-doughnut","caramel-cupcake","chocolate-chip-muffin","chocolate-cupcake","caramel-apple-cupcake","chocolate-ganache-tart"].map(name=>art.path+"pastries/"+name+".webp"));
 approved.push(
  art.path+"bowls/golden.webp",
  art.path+"mixing/golden-01.webp",
  art.path+"mixing/golden-02.webp",
  art.path+"mixing/golden-03.webp"
 );
 const newFamilies=[
  "caramel","cherry","butter","apple","citrus","peach",
  "watermelon","grape","pumpkin","chocolate-chip",
  "cream-cheese","nuts","pear","plum-fig","cranberry"
 ];
 for(const color of newFamilies){
  approved.push(art.bowl(color),...art.frames(color));
 }
 assert.equal(new Set(approved).size,128);
 assert.equal(art.shade("cornbread"),"golden");
 assert.equal(art.shade("pineappleCreamCake"),"golden");
 const colors=new Set(Object.keys(RECIPES).map(art.shade));
 const live=[art.bowl("empty"),...[...colors].flatMap(color=>[art.bowl(color),...art.frames(color)]),
  ...Object.keys(RECIPES).map(art.pastry).filter(Boolean),...art.customers,art.rack];
 const reserved=newFamilies.filter(color=>!colors.has(color));
 const reservedArt=reserved.flatMap(color=>[art.bowl(color),...art.frames(color)]);
 assert.deepEqual([...new Set([...live,...reservedArt])].sort(),[...new Set(approved)].sort());
 for(const color of newFamilies){
  assert.equal(art.frames(color).length,4);
  assert.equal(new Set(art.frames(color)).size,4);
 }
 for(const [id,color] of Object.entries({
  blueberryCrumbleMuffin:"berry",mixedBerryMuffin:"berry",caramelDoughnut:"caramel",caramelCupcake:"caramel",chocolateChipMuffin:"chocolate-chip",chocolateCupcake:"chocolate",caramelAppleCupcake:"caramel",chocolateGanacheTart:"chocolate",applePie:"apple",appleRoseTart:"apple",cherryLatticePie:"cherry",
  culturedButterShortbread:"butter",cheddarScones:"butter",
  jamFilledShortbread:"butter",jamCreamScones:"butter",
  greekYoghurtCake:"cream-cheese",blueberryCheesecake:"cream-cheese"
 })){
  assert.equal(art.shade(id),color);
 }
 for(const color of colors){
  assert.equal(art.frames(color).length,4);
  assert.equal(new Set(art.frames(color)).size,4);
  assert.equal(art.frames(color)[3],art.bowl(color));
 }
 for(const file of new Set(approved)){
  const bytes=fs.readFileSync(path.join(__dirname,"../public",file));
  assert.equal(bytes.toString("ascii",8,12),"WEBP");
  const type=bytes.toString("ascii",12,16);
  assert.ok(type==="VP8X"?bytes[20]&16:type==="VP8L"&&(bytes.readUInt32LE(21)&(1<<28)),file+" has alpha");
 }
 assert.equal(art.shade("cornCustard"),"kiwi");
 assert.equal(art.shade("pineappleTart"),"chocolate");
 for(const [id,name] of Object.entries({applePie:"apple-pie",cherryLatticePie:"cherry-lattice-pie",appleRoseTart:"apple-rose-tart",blueberryCrumbleMuffin:"blueberry-crumble-muffin",mixedBerryMuffin:"mixed-berry-muffin",caramelDoughnut:"caramel-doughnut",caramelCupcake:"caramel-cupcake",chocolateChipMuffin:"chocolate-chip-muffin",chocolateCupcake:"chocolate-cupcake",caramelAppleCupcake:"caramel-apple-cupcake",chocolateGanacheTart:"chocolate-ganache-tart",greekYoghurtCake:"greek-yoghurt-cake",
  cheddarScones:"mature-cheddar-scones",mascarponeBerryTart:"mascarpone-berry-tart",
  culturedButterShortbread:"cultured-butter-shortbread"})){
  assert.equal(art.pastry(id),art.path+"pastries/"+name+".webp");
  assert.ok(Object.hasOwn(RECIPES,id));
 }
});
