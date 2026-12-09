const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const manifest=require("../public/games/sunpatch-simple/sprites/confectionery-v3/manifest.json");
test("opening the confectionery does not wait for every image to decode",async()=>{
 const pending=[],timers=new Map();let serial=0;
 class Image {
  set src(url){this.url=url;pending.push(this);}
  get src(){return this.url;}
  decode(){throw Error("Interactive artwork must not require decode()");}
 }
 const window={SunpatchConfectionery:{IDS:Object.keys(manifest.families),RADII:[19,26,34,44,56]}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../public/games/sunpatch-simple/confectionery-art.js"),"utf8"),{
  window,Image,fetch:async()=>({ok:true,json:async()=>manifest}),AbortController,
  setTimeout:fn=>{timers.set(++serial,fn);return serial;},clearTimeout:id=>timers.delete(id)
 });
 const art=window.SunpatchConfectioneryArt,assets=await art.prepare();
 assert.equal(pending.length,0);
 const table=assets.scene.table,sweet=assets.sprites.turkishDelight[0];
 const t=art.request(table),s=art.request(sweet);
 assert.equal(pending.length,2);
 assert.equal(art.request(sweet),s);
 table.image.naturalWidth=table.width;table.image.naturalHeight=table.height;table.image.onload();
 assert.equal(await t,true);
 assert.equal(sweet.status,"loading");
 sweet.image.onerror();
 assert.equal(await s,false);assert.equal(art.failed(assets),true);
 art.retry(assets);
 const retry=art.request(sweet);
 sweet.image.naturalWidth=sweet.width;sweet.image.naturalHeight=sweet.height;sweet.image.onload();
 assert.equal(await retry,true);
 assert.equal(art.failed(assets),false);
 const slow=assets.sprites.whiteChocolate[4],waiting=art.request(slow);
 for(const callback of [...timers.values()])callback();
 assert.equal(await waiting,false);
 assert.equal(slow.status,"error");
 assert.equal(table.status,"ready");
});
