const test=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs"),os=require("node:os"),http=require("node:http");
const {spawn,spawnSync}=require("node:child_process");
const webRoot=path.resolve(__dirname,"../public"),game=path.join(webRoot,"games/sunpatch-simple");
const rules=require(path.join(game,"core.js"));require(path.join(game,"market-core.js"));require(path.join(game,"bakery-core.js"));
test("physical delivery conserves standard, premium and handcrafted goods through saves",()=>{
 const f=rules.initial(),g=rules.grocery,p=rules.production,a=rules.artisan;
 f.unlocked=24;f.coins=50000;assert.ok(g.buy(f).ok);assert.equal(f.grocery.shelves.length,1);
 f.bakery.pantry.strawberryJam=6;p.add(f,"pantry","strawberryJam",{premium:4});
 a.put(f,"pantry","strawberryJam","signature","certified",3,12);
 assert.ok(g.dispatch(f,"strawberryJam","pantry").ok);
 assert.equal(g.boxCount(f),9);assert.equal(p.stockBalance(f,"pantry","strawberryJam").total,0);
 assert.equal(g.dispatch(f,"strawberryJam","pantry").ok,false);
 assert.equal(g.handleBox(f,"stock",0).ok,false);assert.equal(g.handleBox(f,"pick").ok,false);
 assert.ok(g.handleBox(f,"unload").ok);assert.equal(g.handleBox(f,"stock",0).ok,false);assert.ok(g.handleBox(f,"drop").ok);
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(restored.grocery.box.stage,"bay");
 assert.deepEqual(p.grades(restored,"grocery-transit","strawberryJam"),{premium:4,standard:2});
 assert.equal(a.total(restored,"grocery-transit","strawberryJam"),3);
 assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
 assert.equal(g.handleBox(restored,"stock",0).ok,false);
 assert.equal(p.stockBalance(restored,"grocery","strawberryJam").total,9);
 assert.equal(p.stockBalance(restored,"grocery-transit","strawberryJam").total,0);
 assert.deepEqual(p.grades(restored,"grocery","strawberryJam"),{premium:4,standard:2});
 assert.equal(a.lots(restored,"grocery","strawberryJam")[0].bonus,12);
 assert.equal(restored.coins,f.coins);
});
test("existing shelves and backroom stock are preserved and can supply the physical receiving bay",()=>{
 const f=rules.initial(),g=rules.grocery,p=rules.production;
 f.unlocked=24;f.coins=50000;g.buy(f);
 f.grocery.shelves.push({type:"cold",id:"butter",qty:3});f.grocery.stock.butter=3;f.grocery.backroom.flour=5;
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(restored.grocery.shelves.length,2);assert.equal(restored.grocery.shelves[1].qty,3);
 assert.ok(g.dispatch(restored,"flour","grocery-backroom").ok);assert.equal(restored.grocery.box.stage,"bay");
 assert.equal(p.stockBalance(restored,"grocery-backroom","flour").total,0);
 assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
 assert.equal(restored.grocery.shelves[0].qty,5);assert.equal(restored.coins,f.coins);
 // An exhausted shelf can be used for another compatible product.
 assert.ok(g.returnShelf(restored,0).ok);
 restored.market.stock.sugar=4;assert.ok(g.dispatch(restored,"sugar","market").ok);
 assert.ok(g.handleBox(restored,"unload").ok);assert.ok(g.handleBox(restored,"drop").ok);
 assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
 assert.equal(restored.grocery.shelves[0].id,"sugar");assert.equal(restored.grocery.shelves[0].qty,4);
});
const chrome=[process.env.CHROME_BIN,"/usr/bin/chromium","/usr/bin/chromium-browser","/usr/bin/google-chrome","/opt/google/chrome/chrome"].find(p=>p&&fs.existsSync(p)&&spawnSync(p,["--version"],{timeout:5000}).status===0);
for(const viewport of ["1194,834","834,1194"])test("Chromium "+viewport+": full-screen walk, multiple boxes, customer checkout, equipment and reload",{
 skip:!chrome&&"Set CHROME_BIN to run the browser regression",timeout:60000
},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"sunpatch-walk-"));
 const sources=["farm-tables.js","artisan-puzzle.js","juicery-core.js","confectionery-core.js","confectionery-art.js","artisan-core.js","creamery-catalog.js","creamery-drop-core.js","production-core.js","business-core.js","employee-identities.js","operations-core.js","neighborhood-core.js","logistics-core.js","restaurant-catalog.js","restaurant-stock.js","restaurant-core.js","grocery-core.js","core.js","market-core.js","bakery-trade.js","sugarworks-puzzle.js","sugarworks-sand/sand.js","sugarworks-sand/crescent-moon.js","sugarworks-sand/levels.js","sugarworks-sand/session.js","bakery-core.js","bakery-art.js","polish.js","grocery-ui.js"];
 const prefix="/games/sunpatch-simple/";
 const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<link rel="stylesheet" href="'+prefix+'polish.css"><link rel="stylesheet" href="'+prefix+'grocery.css"></head><body>'+
 '<div id="farmDay"><span>Day 1</span></div><div id="walletHome"><span id="walletDelta" hidden></span><div id="farmWallet"><span id="coin">50000</span></div></div><pre id="result">pending</pre>'+
  '<script>window.__walkErrors=[];window.addEventListener("error",e=>{window.__walkErrors.push(e.message?e.message+" @ "+e.filename+":"+e.lineno:e.target.src||"resource error")},true);</script>'+
 sources.map(p=>'<script src="'+prefix+p+'"></script>').join("")+'<script src="/fixture.js"></script></body></html>';
 const mime={".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://localhost").pathname;
  if(pathname==="/"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(html);return;}
  const file=pathname==="/fixture.js"?path.join(__dirname,"sunpatch-walk-browser-fixture.js"):path.resolve(webRoot,"."+pathname);
  if(pathname!=="/fixture.js"&&!file.startsWith(webRoot+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  const type=mime[path.extname(file)]||"application/octet-stream";
  res.setHeader("Content-Type",type.startsWith("image/")?type:type+"; charset=utf-8");fs.createReadStream(file).pipe(res);
 });
 try{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const url="http://127.0.0.1:"+server.address().port+"/?viewport="+viewport;
  const run=await new Promise((resolve,reject)=>{
   const child=spawn(chrome,["--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--user-data-dir="+path.join(dir,"profile"),"--window-size="+viewport.split(",").map((n,i)=>Number(n)+(i===1?143:0)).join(","),"--virtual-time-budget=42000","--dump-dom",url]);
   let out="",err="";
   child.stdout.on("data",chunk=>out+=chunk);child.stderr.on("data",chunk=>err+=chunk);
   const timeout=setTimeout(()=>{child.kill("SIGKILL");reject(Error("Browser timed out"));},50000);
   child.on("error",error=>{clearTimeout(timeout);reject(error);});
   child.on("close",status=>{clearTimeout(timeout);resolve({status,out,err});});
  });
  assert.equal(run.status,0,run.err);
  assert.match(run.out,/<pre id="result">PASS: full screen; walked; multiple boxes; restored; stocked; sprites; customer; checkout; equipment; final save<\/pre>/,(run.out.match(/<pre id="result">[\s\S]*?<\/pre>/)||[])[0]||run.out.slice(0,5000));
 }finally{
  server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true});
 }
});


test("multiple boxes, individual equipment, cold storage and checkout conserve inventory and gold",()=>{
 const f=rules.initial(),G=rules.grocery,p=rules.production;
 f.unlocked=24;f.coins=50000;assert.ok(G.buy(f).ok);
 assert.ok(G.build(f,"cold").ok);assert.ok(G.build(f,"till").ok);assert.ok(G.build(f,"chill").ok);
 assert.equal(G.tier(f).counters,2);
 f.market.stock.butter=12;p.add(f,"market","butter",{premium:3});
 assert.ok(G.dispatch(f,"butter","market",true).ok);assert.equal(G.allBoxes(f).length,2);
 assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);
 assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);
 assert.ok(G.handleBox(f,"pick").ok);assert.equal(G.handleBox(f,"store","dry").ok,false);assert.ok(G.handleBox(f,"store","chill").ok);
 assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",1).ok);
 assert.equal(p.stockBalance(f,"grocery-backroom","butter").total,6);
 assert.equal(p.stockBalance(f,"grocery","butter").total,6);assert.equal(p.stockBalance(f,"grocery-transit","butter").total,0);
 assert.ok(G.arrive(f));const q=f.grocery.queue[0];q.ready=true;
 for(const id of Object.keys(q.basket))assert.ok(G.scan(f,q.id).ok);
 const gold=f.coins,paid=G.pay(f,q.id);assert.ok(paid.ok);assert.equal(f.coins,gold+paid.earned);
 assert.equal(G.pay(f,q.id,true).ok,false);
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(restored.coins,f.coins);assert.equal(restored.grocery.shelves[1].qty,f.grocery.shelves[1].qty);
 assert.equal(G.tier(restored).counters,2);assert.equal(restored.grocery.equipment.chill,1);
});

test("delivery manifest accepts different factory products and respects independent till roles",()=>{
 const f=rules.initial(),G=rules.grocery,p=rules.production;
 f.unlocked=24;f.coins=50000;assert.ok(G.buy(f).ok);assert.ok(G.build(f,"cold").ok);assert.ok(G.build(f,"till").ok);
 assert.ok(rules.operations.bakeryVacancy(f,"bakery:groceryCashier2"));
 f.market.stock.flour=12;f.market.stock.butter=6;
 assert.ok(G.dispatch(f,"flour","market",true).ok);
 assert.ok(G.dispatch(f,"butter","market",true,true).ok);
 assert.deepEqual(G.allBoxes(f).map(b=>b.id),["flour","flour","butter"]);
 assert.ok(G.handleBox(f,"unload",2).ok);assert.equal(f.grocery.box.id,"butter");
 assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",1).ok);
 assert.equal(p.stockBalance(f,"grocery","butter").total,6);
 assert.equal(p.stockBalance(f,"grocery-transit","flour").total,12);
 // Explicitly transfer available finished bakery stock, without touching market inventory.
 assert.ok(G.build(f,"bakery").ok);
 const id="strawberryJamDoughnuts";f.bakery.products[id]=3;p.add(f,"baked",id,{premium:2});
 while(f.grocery.box){assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",0).ok);}
 assert.ok(G.dispatch(f,id,"baked",true).ok);
 assert.equal(f.bakery.products[id]||0,0);assert.equal(p.stockBalance(f,"grocery-transit",id).total,3);
 assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",2).ok);
 assert.equal(p.grades(f,"grocery",id).premium,2);assert.equal(p.stockBalance(f,"grocery",id).total,3);
});
