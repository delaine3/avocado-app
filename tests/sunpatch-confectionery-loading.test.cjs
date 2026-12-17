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

test("all packages fit the extended canvas, including animated packages against the back rail",()=>{
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 const spec=require("../public/games/sunpatch-simple/confectionery-core");
 const {W,H,RADII}=spec;
 for(const width of [370,750,1400]){
  const height=width/1.4512;
  for(const stages of Object.values(manifest.families))for(const data of stages){
   const r=RADII[data.stage];
   for(const x of [r,W/2,W-r])for(const y of [r,H/2,H-r]){
    const rect=art.spriteGeometry(data,x/W,y/H,r/W,width,height,.24,true,H/W);
    assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height,
     JSON.stringify({label:data.label,x,y,rect,width,height}));
   }
  }
 }
});
test("headroom keeps the canvas projection invertible across the original table",()=>{
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 for(const u of [0,.12,.5,.88,1])for(const v of [0,.15,.5,.85,1]){
  const p=art.canvasProject(u,v),q=art.canvasUnproject(p.x,p.y);
  assert.ok(Math.abs(q.x-u)<1e-8&&Math.abs(q.y-v)<1e-8);
 }
});
test("packing targets the visible package above its physics footprint, with frontmost priority",()=>{
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 const {W,H,RADII}=require("../public/games/sunpatch-simple/confectionery-core");
 const width=780,height=width/1.4512,r=RADII[4];
 const rect=art.spriteGeometry(manifest.families.marshmallow[4],.5,r/H,r/W,width,height,0,true,H/W);
 const x=rect.hit.x+rect.hit.width/2,y=rect.hit.y+5;
 const q=art.canvasUnproject(x/width,y/height);
 assert.ok(Math.hypot(q.x*W-W/2,q.y*H-r)>=r-1);
 assert.equal(art.pickSprite([{id:1,rect}],x,y),1);
 assert.equal(art.pickSprite([{id:1,rect},{id:2,rect}],x,y),2);
 assert.equal(art.pickSprite([{id:1,rect},{id:2,rect:{x:rect.x-100,y:rect.y-100,width:10,height:10}}],x,y),1);
 assert.equal(art.pickSprite([{id:1,rect}],rect.hit.x-4,y),1);
 assert.equal(art.pickSprite([{id:1,rect}],0,0),null);
});
