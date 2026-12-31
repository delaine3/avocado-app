const {dispatch:send}=require("../scripts/sunpatch-grocery-test-helpers.cjs");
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
 assert.ok(send(rules,f,"strawberryJam","pantry").ok);
 assert.equal(g.boxCount(f),9);assert.equal(p.stockBalance(f,"pantry","strawberryJam").total,0);
 assert.equal(send(rules,f,"strawberryJam","pantry").ok,false);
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
 assert.equal(g.dispatch(restored,"flour","grocery-backroom").ok,false);
 assert.equal(p.stockBalance(restored,"grocery-backroom","flour").total,5);
 // Backroom stock stays put until a physical stocking task collects it.
 assert.equal(g.handleBox(restored,"pick").ok,false);
 restored.market.stock.sugar=4;assert.ok(send(rules,restored,"sugar","market").ok);
 assert.ok(g.handleBox(restored,"unload").ok);assert.ok(g.handleBox(restored,"drop").ok);
 assert.ok(g.handleBox(restored,"pick").ok);assert.ok(g.handleBox(restored,"stock",0).ok);
 assert.equal(restored.grocery.shelves[0].id,"sugar");assert.equal(restored.grocery.shelves[0].qty,4);
});
const chrome=[process.env.CHROME_BIN,"/usr/bin/chromium","/usr/bin/chromium-browser","/usr/bin/google-chrome","/opt/google/chrome/chrome"].find(p=>p&&fs.existsSync(p)&&spawnSync(p,["--version"],{timeout:5000}).status===0);
for(const viewport of ["1194,834","834,1194"])test("Chromium "+viewport+": full-screen walk, multiple boxes, customer checkout, equipment and reload",{
 skip:!chrome&&"Set CHROME_BIN to run the browser regression",timeout:110000
},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"sunpatch-walk-"));
 const sources=["farm-tables.js","artisan-puzzle.js","juicery-core.js","confectionery-core.js","confectionery-art.js","artisan-core.js","creamery-catalog.js","creamery-drop-core.js","production-core.js","business-core.js","employee-identities.js","operations-core.js","neighborhood-core.js","logistics-core.js","restaurant-catalog.js","restaurant-stock.js","restaurant-core.js","grocery-core.js","transit-core.js","prosperity-core.js","core.js","market-core.js","bakery-trade.js","sugarworks-puzzle.js","sugarworks-sand/sand.js","sugarworks-sand/crescent-moon.js","sugarworks-sand/levels.js","sugarworks-sand/session.js","bakery-core.js","bakery-art.js","polish.js","grocery-ui.js"];
 const prefix="/games/sunpatch-simple/";
 const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<link rel="stylesheet" href="'+prefix+'polish.css"><link rel="stylesheet" href="'+prefix+'grocery.css"></head><body>'+
 '<div id="farmDay"><span>Day 1</span></div><div id="walletHome"><span id="walletDelta" hidden></span><div id="farmWallet"><span id="coin">50000</span></div></div><pre id="result" hidden>pending</pre>'+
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
  const url="http://127.0.0.1:"+server.address().port+"/?viewport="+viewport+"&screenshots="+(process.env.SUNPATCH_SCREENSHOTS?"1":"0");
  const profile=path.join(dir,"profile"),child=spawn(chrome,["--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--user-data-dir="+profile,"--remote-debugging-port=0","about:blank"],{stdio:["ignore","ignore","pipe"]});
  let browserErrors="";child.stderr.on("data",chunk=>{browserErrors=(browserErrors+chunk).slice(-2500);});
  let socket;
  try{
   const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
   const portFile=path.join(profile,"DevToolsActivePort");
   const startupDeadline=Date.now()+15000;
   while(!fs.existsSync(portFile)&&child.exitCode===null&&child.signalCode===null&&Date.now()<startupDeadline)await wait(100);
   assert.ok(fs.existsSync(portFile),"Chromium did not start its debugging server. "+browserErrors);
   const port=fs.readFileSync(portFile,"utf8").split("\n")[0];
   const targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
   socket=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
   await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
   let seq=0;const pending=new Map();
   socket.addEventListener("message",e=>{const msg=JSON.parse(e.data);if(!msg.id)return;const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);});
   const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
   const evaluate=async expression=>(await send("Runtime.evaluate",{expression,returnByValue:true})).result.value;
   const [width,height]=viewport.split(",").map(Number);
   await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
   await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
   await send("Page.enable");await send("Page.navigate",{url});
   const screens=process.env.SUNPATCH_SCREENSHOTS,seen=new Set(),deadline=Date.now()+82000;
   let result;
   while(Date.now()<deadline){
    const state=await evaluate('({result:document.getElementById("result")?.textContent,stage:window.__groceryStage,gesture:window.__groceryGesture})');
    if(!state){await wait(80);continue;}
    if(state.gesture==="touch-drag"){
     const point=await evaluate('(()=>{const world=document.querySelector(".g-walk-world"),r=world.getBoundingClientRect(),p=document.querySelector(".g-player"),s=r.width/world.offsetWidth;return {x:r.x+parseFloat(p.style.left)*s,y:r.y+(parseFloat(p.style.top)+22)*s,s}})()');
     await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y,id:1}]});
     await send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:point.x-170*point.s,y:point.y,id:1}]});
     await wait(260);
     await send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:point.x-196*point.s,y:point.y-13*point.s,id:1}]});
     await wait(240);await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    if(state.gesture==="touch-truck"){
     const point=await evaluate('(()=>{const r=document.querySelector(".g-truck").getBoundingClientRect();return {x:r.x+r.width*.6,y:r.y+r.height*.53}})()');
     await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...point,id:1}]});
     await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    if(state.gesture==="layout-collision"||state.gesture==="layout-drag"){
     const target=state.gesture==="layout-drag"?".g-placement":'.g-world-shelf[data-value="1"]';
     const points=await evaluate(`(()=>{
      const from=document.querySelector('[data-fixture="shelf:0"]').getBoundingClientRect(),to=document.querySelector(${JSON.stringify(target)}).getBoundingClientRect();
      const x=from.x+from.width/2,y=from.y+from.height*.48;
      return {x,y,tx:to.x+to.width/2,ty:y+to.bottom-from.bottom};
     })()`);
     await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:points.x,y:points.y,id:1}]});
     await send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:points.tx,y:points.ty,id:1}]});
     await wait(140);await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    if(state.gesture)await evaluate("window.__groceryGesture=null;window.__groceryGestureDone="+JSON.stringify(state.gesture));
    if(screens&&state.stage&&!seen.has(state.stage)){
     seen.add(state.stage);fs.mkdirSync(screens,{recursive:true});
     await wait(220);const shot=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
     fs.writeFileSync(path.join(screens,viewport.replace(",","x")+"-"+state.stage+".png"),Buffer.from(shot.data,"base64"));
     await evaluate("window.__groceryCaptureDone="+JSON.stringify(state.stage));
    }
    if(state.result&&state.result!=="pending"&&!state.result.startsWith("PASS:"))throw Error(state.result);
    if(state.result?.startsWith("PASS:")){result=state.result;break;}
    await wait(70);
   }
   assert.equal(result,"PASS: full screen; direct touch; click movement; layout editing and removal; walked; multiple boxes; restored; stocked; sprites; customer; checkout; equipment; final save; employee delivery, stocking and checkout");
   if(screens)assert.deepEqual([...seen].sort(),["checkout","delivery","employee-checkout","employee-stocking","furniture","layout-editor","stocked"],"Missing store screenshots");
  }finally{if(child.exitCode===null&&child.signalCode===null){const stopped=new Promise(resolve=>child.once("close",resolve));if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({id:999999,method:"Browser.close"}));else child.kill();const kill=setTimeout(()=>child.kill("SIGKILL"),1500);await stopped;clearTimeout(kill);}socket?.close();}
 }finally{
  server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));
  // CI runners discard the temporary directory; Chrome helper processes can briefly retain it.\n  try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch(error){if(!["ENOTEMPTY","EBUSY"].includes(error.code))throw error;console.warn("Chrome temporary profile still closing:",dir);}
 }
});


test("multiple boxes, individual equipment, cold storage and checkout conserve inventory and gold",()=>{
 const f=rules.initial(),G=rules.grocery,p=rules.production;
 f.unlocked=24;f.coins=1500000;assert.ok(G.buy(f).ok);
 assert.ok(G.build(f,"cold").ok);assert.ok(G.build(f,"till").ok);assert.ok(G.build(f,"chill").ok);
 assert.equal(G.tier(f).counters,2);
 f.market.stock.butter=12;p.add(f,"market","butter",{premium:3});
 assert.ok(send(rules,f,"butter","market",true).ok);assert.equal(G.allBoxes(f).length,2);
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
 assert.ok(send(rules,f,"flour","market",true).ok);
 assert.ok(send(rules,f,"butter","market",true,true).ok);
 assert.deepEqual(G.allBoxes(f).map(b=>b.id),["flour","flour","butter"]);
 assert.ok(G.handleBox(f,"unload",2).ok);assert.equal(f.grocery.box.id,"butter");
 assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",1).ok);
 assert.equal(p.stockBalance(f,"grocery","butter").total,6);
 assert.equal(p.stockBalance(f,"grocery-transit","flour").total,12);
 // Explicitly transfer available finished bakery stock, without touching market inventory.
 assert.ok(G.build(f,"bakery").ok);
 const id="strawberryJamDoughnuts";f.bakery.products[id]=3;p.add(f,"baked",id,{premium:2});
 while(f.grocery.box){assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",0).ok);}
 assert.ok(send(rules,f,id,"baked",true).ok);
 const expectedLeft=Math.ceil(3/2);const expectedMoved=3-expectedLeft;assert.equal(f.bakery.products[id]||0,expectedLeft);assert.equal(p.stockBalance(f,"grocery-transit",id).total,expectedMoved);
 assert.ok(G.handleBox(f,"unload").ok);assert.ok(G.handleBox(f,"drop").ok);assert.ok(G.handleBox(f,"pick").ok);assert.ok(G.handleBox(f,"stock",2).ok);
 assert.equal(p.grades(f,"grocery",id).premium,expectedMoved);assert.equal(p.stockBalance(f,"grocery",id).total,expectedMoved);
});


test("freezer purchase is incremental, frozen products only, and save preserves it",()=>{
 const f=rules.initial(),G=rules.grocery;f.unlocked=24;f.coins=50000;G.buy(f);
 const before=f.coins;assert.ok(G.build(f,"freezer").ok);assert.equal(f.coins,before-G.BUILDS.freezer.cost);
 const frozen=global.SunpatchCreameryCatalog.collections.frozen.products[0].id;
 assert.ok(G.fits("freezer",frozen));assert.equal(G.fits("cold",frozen),false);assert.equal(G.fits("freezer","butter"),false);
 f.market.stock[frozen]=4;assert.ok(send(rules,f,frozen,"market",true).ok);
 for(const action of ["unload","drop","pick"])assert.ok(G.handleBox(f,action).ok);
 assert.ok(G.handleBox(f,"stock",1).ok);
 const restored=rules.normalize(JSON.parse(JSON.stringify(f)));assert.equal(restored.grocery.shelves[1].type,"freezer");assert.equal(restored.grocery.shelves[1].qty,4);
});
test("all supplied jam pastries have distinct registered transparent WebP assets",()=>{
 const art=require(path.join(game,"bakery-art.js"));
 const ids=["strawberryJamSwirlBuns","blueberryJamThumbprints","jamLayerCake","strawberryJamDoughnuts","blueberryJamDoughnuts","strawberryVictoria","blueberryVictoria","jamSwissRoll","jamFilledShortbread","jamCreamScones","mixedBerryJamTart","strawberryMascarponeCake","blueberryCheesecake"];
 const files=ids.map(id=>{assert.equal(art.needsArt(id),false);assert.ok(global.SunpatchBakery.RECIPES[id]);return path.join(webRoot,art.pastry(id));});
 assert.equal(new Set(files).size,13);for(const file of files){const buf=fs.readFileSync(file);assert.equal(buf.subarray(8,12).toString(),"WEBP");assert.ok(buf.includes(Buffer.from("ALPH")),"Missing alpha channel "+file);}
});



test("each Grocery product and storage fixture has distinct retail artwork",()=>{
 const bakery=globalThis.SunpatchBakery;
 const products=new Set([...Object.keys(bakery.PROCESSING),...Object.keys(bakery.RECIPES),
  ...Object.keys(globalThis.SunpatchJuicery.PRODUCTS),...Object.keys(rules.production.MARKET_INGREDIENTS)]);
 const files=new Set();
 for(const id of [...Array.from(products).filter(rules.grocery.processed),"milk","dryStore","coldStore"]){
  const data=fs.readFileSync(path.join(game,"sprites/grocery/retail",id+".webp"));
  assert.equal(data.toString("ascii",8,12),"WEBP",id);
  const digest=require("node:crypto").createHash("sha256").update(data).digest("hex");
  assert.ok(!files.has(digest),"Duplicate retail art for "+id);
  files.add(digest);
 }
});
