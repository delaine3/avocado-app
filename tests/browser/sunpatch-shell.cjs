/* Optional real Next.js shell check, with only the save API mocked. See UI_AUDIT.md. */
const assert=require("node:assert/strict");
const {chromium,webkit}=require("playwright");
const {estate}=require("./sunpatch-layout.cjs");
const rules=require("../../public/games/sunpatch-simple/core.js");
const restaurant=process.env.SUNPATCH_RESTAURANT_ROOMS==="1";
const reset=process.env.SUNPATCH_RESET_FLOW==="1";
const {mkdir}=require("node:fs/promises");
const {join}=require("node:path");
const url=process.env.SUNPATCH_SHELL_URL;
if(!url)throw Error("Set SUNPATCH_SHELL_URL to the local fixture page.");
const account="00000000-0000-4000-8000-000000000042";
const browserName=process.env.SUNPATCH_ENGINE==="webkit"?"webkit":"chromium";
const engine=browserName==="webkit"?webkit:chromium;
(async()=>{
 const browser=await engine.launch(browserName==="chromium"?{
  executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]
 }:{});
 try{
  const page=await browser.newPage({viewport:restaurant||reset?{width:810,height:1080}:{width:844,height:390},hasTouch:true,acceptDownloads:true,reducedMotion:"reduce"});
  const farm=estate();
  if(restaurant){
   assert.ok(rules.restaurant.build(farm).ok);
   assert.ok(rules.restaurant.upgrade(farm,"kitchen").ok);
   farm.operations.workforce.daily.briefed=rules.dayNumber(farm.dayClock);
  }
  if(reset){
   farm.dayClock=58*rules.WORKER_DAY_MS+120000;
   farm.coins=3900000;
   assert.ok(rules.restaurant.build(farm).ok);
   assert.ok(rules.restaurant.upgrade(farm,"kitchen").ok);
   farm.operations.workforce.daily.briefed=rules.dayNumber(farm.dayClock);
   farm.fixturePadding="x".repeat(590000-Buffer.byteLength(JSON.stringify(farm)));
  }
  let record={save_data:JSON.stringify(farm),revision:2,updated_at:"2026-10-10T10:00:00Z",
   schema_version:21,generation:0,last_operation:null,has_backup:true};
  const starter=JSON.stringify({sunpatchNewFarm:true,version:1,coins:12,unlocked:1,plots:[]});
  let backup, unblock, rejectReads=false, resetting=0;
  const secondRead=new Promise(resolve=>{unblock=resolve;});
  const mutations=[];
  const handleSave=async route=>{
   const request=route.request(),path=new URL(request.url()).pathname;
   const firstParty=path==="/api/sunpatch/replacement";
   const body=firstParty?request.postDataJSON():null;
   const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"*"};
   const reply=save=>route.fulfill({json:firstParty?{save}:save?[save]:[],headers});
   if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
   if(path.endsWith("/read_sunpatch_v2")||(firstParty&&!body.write))return rejectReads?route.abort("connectionreset"):reply(record);
   if(path.endsWith("/sunpatch_replacement_backups"))return reply(backup?{save_data:backup}:null);
   if(path.endsWith("/commit_sunpatch")||firstParty){
    const write=body?.write;
    const data=write?{p_expected:write.revision,p_generation:write.generation,p_mode:write.mode,
     p_operation:write.operation,p_data:write.text,p_backup:write.backup}:request.postDataJSON();
    if(firstParty){
     assert.equal(new URL(request.url()).origin,new URL(url).origin);
     assert.equal(body.account,account);
    }
    if(reset&&data.p_mode!=="save")assert.ok(firstParty,"The replacement must avoid the browser's failing cross-origin POST");
    if(reset){
     mutations.push(data.p_mode);
     if(data.p_expected!==record.revision||data.p_generation!==record.generation)return reply(null);
     if(data.p_mode==="reset"){
      resetting++;
      await secondRead;
      backup=data.p_backup??record.save_data;
      record={...record,save_data:starter,revision:record.revision+1,generation:record.generation+1,last_operation:data.p_operation};
      rejectReads=true;
      return route.abort("connectionreset");
     }
     if(data.p_mode==="import"){
      backup=data.p_backup??record.save_data;
      record={...record,save_data:data.p_data,revision:record.revision+1,generation:record.generation+1,last_operation:data.p_operation};
      return reply(record);
     }
     return route.abort("connectionreset");
    }
    record={...record,save_data:data.p_data??record.save_data,revision:record.revision+1,last_operation:data.p_operation};
    return reply(record);
   }
   return route.fulfill({status:404,headers});
  };
  await page.context().route("http://supabase.test/**",handleSave);
  await page.context().route(new URL("/api/sunpatch/replacement",url).href,handleSave);
  await page.addInitScript(({account,text})=>localStorage.setItem("avolog-sunpatch-recovery:"+account+":archive:audit",
   JSON.stringify({at:Date.now(),text})),{account,text:JSON.stringify({...estate(),coins:242500})});
  if(reset)await page.addInitScript(()=>{
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key.startsWith("avolog-sunpatch-recovery:")&&!key.endsWith(":replacement"))
     throw new DOMException("Fixture quota", "QuotaExceededError");
    return write.call(this,key,value);
   };
  });
  await page.goto(url);
  const game=page.frameLocator(".sunpatch-game-frame");
  await game.locator("#loading").waitFor({state:"hidden",timeout:30000});
  assert.equal(await game.locator("#fatal").isVisible(),false);
  assert.equal(await page.getByText("Download browser progress").count(),0);
  if(reset){
   const shots=process.env.SUNPATCH_SCREENSHOTS;
   if(shots)await mkdir(shots,{recursive:true});
   const screenshot=label=>shots&&page.screenshot({path:join(shots,browserName+"-reset-"+label+".png")});
   const settings=page.locator("#sunpatch-settings");
   const button=settings.getByRole("button",{name:"Reset farm",exact:true});
   const open=()=>page.getByRole("button",{name:"Farm Settings",exact:true}).tap();
   await open();
   page.on("dialog",dialog=>dialog.accept());
   await game.locator("body").evaluate(()=>{
    window.realCapture=window.sunpatchCapture;
    window.sunpatchCapture=()=>{throw new Error("Fixture checkpoint bridge exception");};
   });
   await button.tap();
   await settings.getByText("The game could not capture a backup. Reopen Farm Settings and try again.",{exact:true}).waitFor();
   assert.equal(resetting,0);
   await screenshot("capture-error");
   await game.locator("body").evaluate(()=>{window.sunpatchCapture=window.realCapture;});
   await button.tap();
   await settings.getByText("Backing up your farm and creating a new one…",{exact:true}).waitFor();
   assert.equal(await button.isEnabled(),false);
   assert.equal(await settings.getByRole("button",{name:"Close",exact:true}).isEnabled(),false);
   await screenshot("progress");
   unblock();
   await settings.getByText("The account did not confirm the reset. When connected, choose Reset farm again to check it without replacing your backup.",{exact:true}).waitFor();
   await screenshot("connection-error");
   assert.equal(resetting,1);
   rejectReads=false;
   await button.tap();
   await settings.getByText("Your new farm is ready.",{exact:true}).waitFor();
   assert.equal(resetting,1);
   assert.equal(JSON.parse(backup).unlocked,48);
   await screenshot("success");
   await page.reload();
   await game.locator("#loading").waitFor({state:"hidden",timeout:25000});
   assert.equal(JSON.parse(record.save_data).unlocked,1);
   await open();
   const recovery=settings.getByText("Save recovery",{exact:true});
   if(await recovery.isVisible())await recovery.tap();
   const downloading=page.waitForEvent("download");
   await settings.getByRole("button",{name:"Download farm from before the last reset or import"}).tap();
   const downloaded=await downloading;
   assert.equal(downloaded.suggestedFilename(),"sunpatch-before-replacement.json");
   const file=settings.locator("input[type=file]");
   await file.setInputFiles(await downloaded.path());
   await settings.getByText("Your farm was imported.",{exact:true}).waitFor();
   assert.equal(JSON.parse(record.save_data).unlocked,48);
   assert.deepEqual(mutations.filter(mode=>mode!=="save"),["reset","import"]);
   console.log(browserName,"tablet reset capture error, progress, lost response, quota, retry, reload, backup download and restore passed");
   return;
  }
  if(restaurant){
   const frames=page.locator(".sunpatch-game-frame");
   const room=game.locator(".restaurant-dialog");
   const toggle=page.getByRole("button",{name:"Enter full screen"});
   const shots=process.env.SUNPATCH_SCREENSHOTS;
   const open=async()=>{
    const button=game.locator("#restaurantBtn");
    await button.waitFor();
    const notice=game.locator(".business-notice[open] .sunpatch-dialog-bar button").first();
    if(await notice.isVisible())await notice.tap();
    await button.tap();
    await room.locator(".restaurant-viewport > .restaurant-room [data-fixture='table-1']").waitFor();
   };
   const inspect=async()=>{
    const rect=await room.evaluate(dialog=>{
     const {left,right,top,bottom}=dialog.getBoundingClientRect();
     return {left,right,top,bottom,width:innerWidth,height:innerHeight};
    });
    assert.ok(rect.left>=-1&&rect.right<=rect.width+1&&rect.top>=-1&&rect.bottom<=rect.height+1,JSON.stringify(rect));
   };
   if(shots)await mkdir(shots,{recursive:true});
   const screenshot=label=>shots&&page.screenshot({path:join(shots,browserName+"-shell-"+label+".png")});
   await open();
   await inspect();
   await screenshot("dining-portrait");
   const embedded=await frames.boundingBox();
   await toggle.tap();
   assert.equal(await page.locator(".sunpatch-shell").getAttribute("data-immersive"),"true");
   assert.ok((await frames.boundingBox()).height>=embedded.height);
   await page.setViewportSize({width:1080,height:810});
   await room.locator('.restaurant-zones [data-zone="kitchen"]').tap();
   await room.locator('.restaurant-kitchen-room [data-fixture="oven-1"]').waitFor();
   await inspect();
   await screenshot("kitchen-landscape");
   assert.equal(await page.getByText("Save needs attention",{exact:true}).count(),0);
   console.log(browserName,"restaurant in the real AvoLog shell passed embedded portrait and immersive landscape with mocked account RPCs");
   return;
  }
  const frameBefore=await page.locator(".sunpatch-game-frame").boundingBox();
  assert.ok(frameBefore.height>150&&frameBefore.y+frameBefore.height<=392,JSON.stringify(frameBefore));
  const openKitchen=async()=>{
   const bakery=game.locator("#bakeryBtn");
   await bakery.waitFor({state:"visible",timeout:8000});
   const notice=game.locator(".business-notice[open] .sunpatch-dialog-bar button").first();
   if(await notice.isVisible())await notice.tap();
   await bakery.evaluate(button=>button.click());
   const kitchen=game.locator("#kitchenRoom[open]");
   await kitchen.waitFor({timeout:8000});
   for(const station of [".kitchen-prep",".kitchen-oven-bank",".kitchen-customers",".kitchen-cooling"]){
    assert.ok(await kitchen.locator(station).isVisible(),station+" must stay visible");
   }
   const geometry=await kitchen.evaluate(dialog=>{
    const body=dialog.querySelector(".kitchen-interior");
    const bounds=dialog.getBoundingClientRect();
    return {content:body.scrollHeight,space:body.clientHeight,top:bounds.top,bottom:bounds.bottom,viewport:innerHeight,stations:[...dialog.querySelectorAll(".kitchen-workstations,.kitchen-prep,.kitchen-oven-bank,.kitchen-counter")].map(node=>[node.className,node.offsetHeight])};
   });
   assert.ok(geometry.content<=geometry.space+2&&geometry.bottom<=geometry.viewport&&geometry.top>=0,
    "The united bakery worktop must fit the actual game iframe "+JSON.stringify(geometry));
   await kitchen.getByRole("button",{name:"Back to the farm",exact:true}).tap();
  };
  await openKitchen();
  await page.getByRole("button",{name:"Enter full screen"}).click();
  const parent=page.locator(".sunpatch-shell");
  assert.equal(await parent.getAttribute("data-immersive"),"true");
  assert.equal(await page.evaluate(()=>document.body.style.overflow),"hidden");
  const immersive=await page.locator(".sunpatch-game-frame").boundingBox();
  assert.ok(immersive.height>frameBefore.height);
  await page.getByRole("button",{name:"Farm Settings",exact:true}).click();
  await page.locator(".sunpatch-settings-hud time").waitFor();
  assert.ok(await page.locator(".sunpatch-settings-hud img").isVisible());
  await page.getByText("Save recovery",{exact:true}).click();
  assert.ok(await page.getByRole("button",{name:"Download browser progress"}).isVisible());
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download browser progress"}).click();
  assert.match((await download).suggestedFilename(),/browser-progress\.json$/);
  const overlay=await page.locator("#sunpatch-settings").boundingBox();
  assert.ok(overlay.y+overlay.height<=390);
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector(".sunpatch-game-frame").inert);
  const briefing=game.locator(".business-notice[open] .sunpatch-dialog-bar button").first();
  if(await briefing.isVisible())await briefing.tap();
  await game.locator("#managementHud").tap();
  const office=game.locator(".operations-dialog[open]");
  try{await office.waitFor({timeout:8000});}
  catch(error){
   const state=await game.locator("body").evaluate(body=>({open:[...body.querySelectorAll("dialog[open]")].map(dialog=>dialog.className),
    active:body.ownerDocument.activeElement?.id,hud:body.querySelector("#managementHud").getBoundingClientRect().toJSON()}));
   throw Error("Could not open the management HUD in immersive mode: "+JSON.stringify(state)+" "+error.message);
  }
  await page.setViewportSize({width:390,height:844});
  assert.ok(await office.locator("#farmWallet").isVisible());
  assert.ok(await office.locator("[data-live-time]").isVisible());
  await office.getByRole("button",{name:"Close farm office"}).click();
  await game.locator("#stage").focus();
  await page.keyboard.press("Escape");
  await page.waitForFunction(()=>document.querySelector(".sunpatch-shell").dataset.immersive!=="true"&&document.body.style.overflow==="");
  assert.equal(await page.evaluate(()=>document.body.style.overflow),"");
  assert.equal(await page.getByText("Download browser progress").count(),0);
  console.log(browserName,"real shell: recovery export in Settings, no banner, immersive resize, HUD and Escape");
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
