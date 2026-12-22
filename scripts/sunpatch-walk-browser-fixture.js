// Real farm modules in a browser; only the isolated save and clock are seeded.
window.addEventListener("load", async () => {
 const result=document.getElementById("result");
 const check=(pass,message)=>{if(!pass)throw Error(message);};
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function until(predicate,message){
  const deadline=performance.now()+8500;
  while(!predicate()&&performance.now()<deadline)await pause(32);
  check(predicate(),message);
 }
 async function capture(stage){
  if(new URLSearchParams(location.search).get("screenshots")!=="1")return;
  window.__groceryStage=stage;await until(()=>window.__groceryCaptureDone===stage,"Screenshot not captured: "+stage);
 }
 async function gesture(id){window.__groceryGesture=id;await until(()=>window.__groceryGestureDone===id,"Touch gesture "+id+" did not finish");}
 try{
  const rules=SunpatchSimple,G=rules.grocery,p=rules.production,a=rules.artisan;
  let farm=rules.initial(),saved;
  farm.unlocked=24;farm.coins=50000;
  farm.market.stock.flour=9;p.add(farm,"market","flour",{premium:3});
  a.put(farm,"market","flour","signature","certified",3,8);
  SunpatchPolish.wallet(farm.coins);
  const ui=SunpatchGroceryUI.mount({getFarm:()=>farm,onStaff(){},onChange(){
   saved=JSON.stringify(farm);SunpatchPolish.wallet(farm.coins);
  }});
  ui.open();
  const dialog=document.querySelector("dialog.grocery-dialog"),scene=document.querySelector(".grocery-scene");
  const click=(action,value)=>{
   const button=[...(dialog.open?dialog:scene).querySelectorAll("[data-g-action]")].find(b=>b.dataset.gAction===action&&(value===undefined||b.dataset.value===String(value)));
   check(button&&!button.disabled,"Missing "+action);button.click();
  };
  click("buy");
  check(farm.coins===36000&&farm.grocery.shelves.length===1&&G.tier(farm).counters===1,"Purchase or starter equipment");
  check(!dialog.open&&!scene.hidden&&!scene.querySelector(".g-tabs"),"Gameplay still in modal or tabs");
  const [expectedWidth,expectedHeight]=new URLSearchParams(location.search).get("viewport").split(",").map(Number);
  check(innerWidth===expectedWidth&&Math.abs(innerHeight-expectedHeight)<=3,"Viewport size "+innerWidth+"×"+innerHeight);
  const bounds=scene.getBoundingClientRect();
  check(bounds.width>=innerWidth-2&&bounds.height>=innerHeight-2,"Scene does not fill viewport");
  check(G.allBoxes(farm).length===2&&G.boxCount(farm)===6,"Multiple delivery boxes absent");
  check(p.stockBalance(farm,"market","flour").total===0&&p.stockBalance(farm,"grocery","flour").total===0,"Truck stock ledger");
  check(scene.querySelectorAll(".g-truck .g-crate").length===2,"Truck boxes invisible");
  const world=scene.querySelector(".g-walk-world");
  const startX=parseFloat(scene.querySelector(".g-player").style.left);
  await gesture("joystick");
  check(parseFloat(scene.querySelector(".g-player").style.left)>startX+20,"Held joystick did not move the player");
  const oldZoom=new DOMMatrix(getComputedStyle(world).transform).a;
  await gesture("pinch");await pause(180);
  check(new DOMMatrix(getComputedStyle(world).transform).a>oldZoom*1.2,"Pinch did not zoom the camera");
  ui.close();ui.open();await pause(220);
  // Original camera and tap control remain usable after changing zoom.
  const rect=world.getBoundingClientRect();
  const initial=scene.querySelector(".g-player").style.left;
  world.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:rect.left+rect.width*.39,clientY:rect.top+rect.height*.65}));
  await until(()=>scene.querySelector(".g-player").style.left!==initial,"Floor tap did not move the player");
  click("walk-truck");
  check(farm.grocery.box.stage==="truck","Unloaded before walking");
  await until(()=>farm.grocery.box?.stage==="unloaded","Player did not reach delivery vehicle");
  await capture("delivery");
  check(scene.querySelector(".g-avatar-cargo .g-crate"),"Carried box is invisible");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="bay","Player did not put box down");
  check(scene.querySelector(".g-receiving .g-crate")&&!scene.querySelector(".g-avatar-cargo .g-crate"),"Receiving box state");
  // Exercise the proximity button itself, then leave the box on the bay.
  click("interact");check(farm.grocery.box.stage==="carried","Contextual collect did not work");
  click("interact");check(farm.grocery.box.stage==="bay","Contextual put down did not work");
  ui.close();await pause(30);
  farm=rules.normalize(JSON.parse(saved));ui.open();
  check(farm.grocery.box?.stage==="bay"&&G.allBoxes(farm).length===2,"Boxes disappeared across save restore");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="carried","Player did not collect the box");
  // The contextual action is also available at the bay without navigating menus.
  check(!scene.querySelector(".g-interact").hidden,"Missing nearby interaction button");
  click("walk-shelf");
  check(farm.grocery.shelves[0].qty===0,"Stock moved before player reached shelf");
  await until(()=>farm.grocery.shelves[0].qty===6,"Player did not stock first box");
  click("walk-truck");
  await until(()=>farm.grocery.box?.stage==="unloaded","Second box not unloaded");
  click("walk-bay");await until(()=>farm.grocery.box?.stage==="bay","Second box not placed");
  click("walk-bay");await until(()=>farm.grocery.box?.stage==="carried","Second box not picked up");
  click("walk-shelf");await until(()=>farm.grocery.shelves[0].qty===12,"Second box not stocked");
  check(!farm.grocery.box&&p.stockBalance(farm,"grocery-transit","flour").total===0,"Box duplicated after stocking");
  check(p.stockBalance(farm,"grocery","flour").total===12&&p.grades(farm,"grocery","flour").premium===3,"Regular or premium stock lost");
  check(a.lots(farm,"grocery","flour")[0]?.count===3&&a.lots(farm,"grocery","flour")[0]?.bonus===8,"Handcrafted stock lost");
  const products=[...scene.querySelectorAll(".g-shelf-stock img")];
  check(products.length>0,"No visible shelf product images");
  await until(()=>products.every(img=>img.complete&&img.naturalWidth>0),"Shelf product sprite did not load");
  for(const id of ["strawberryJamSwirlBuns","blueberryJamThumbprints","jamLayerCake","strawberryJamDoughnuts","blueberryJamDoughnuts","strawberryVictoria","blueberryVictoria","jamSwissRoll","jamFilledShortbread","jamCreamScones","mixedBerryJamTart","strawberryMascarponeCake","blueberryCheesecake"]){
   const img=new Image();img.src=SunpatchBakeryArt.pastry(id);await until(()=>img.complete&&img.naturalWidth>0,"Missing supplied pastry "+id);
  }
  await capture("stocked");
  for(const path of ["farmer_frames.webp","carry_frames.webp","worker_frames.webp"]){
   const img=new Image();img.src="/games/sunpatch-simple/sprites/"+path;
   await until(()=>img.complete&&img.naturalWidth>0,"Missing world sprite "+path);
  }
  // Drive the same order creation and readiness used by the existing simulation tick.
  check(G.arrive(farm),"Customer did not arrive");farm.dayClock+=1600;G.tick(farm,1,true);ui.render();
  check(scene.querySelector(".g-customer"),"No physical customer");
  await until(()=>scene.querySelector(".g-customer.queued"),"Customer did not browse and queue");
  click("walk-till");await until(()=>scene.querySelector(".g-context [data-g-action=scan]"),"No contextual checkout");
  check(scene.querySelector(".g-customer").dataset.outfit!==undefined,"Customer uses farmer sprite");
  await capture("checkout");
  const gold=farm.coins,q=farm.grocery.queue[0],sold=q.basket.flour;
  click("scan");click("pay");
  check(farm.coins>gold&&farm.grocery.stats.units===sold&&farm.grocery.shelves[0].qty===12-sold,"Sale or inventory incorrect");
  check(!G.pay(farm,q.id,true).ok,"Duplicate payment accepted");
  check(scene.querySelector(".g-hud-gold b").textContent===farm.coins.toLocaleString(),"Wallet HUD not updated");
  click("walk-build");await until(()=>scene.querySelector(".g-context [data-g-action=build]"),"Build site unavailable");
  const prior=farm.coins;click("build","cold");check(farm.coins===prior-1800&&farm.grocery.shelves.length===2,"Individual equipment purchase");
  const goldAfter=farm.coins;
  ui.close();farm=rules.normalize(JSON.parse(saved));ui.open();
  check(farm.grocery.shelves[0].qty===12-sold&&farm.grocery.shelves[1].type==="cold"&&farm.coins===goldAfter,"Final save did not retain stock, sale and equipment");
  check(!dialog.open&&!scene.querySelector(".g-tabs"),"Reload opened administration instead of gameplay");
  result.textContent="PASS: full screen; joystick; pinch; walked; multiple boxes; restored; stocked; sprites; customer; checkout; equipment; final save";
 }catch(error){result.textContent="FAIL "+error.stack+"\n"+(window.__walkErrors||[]).join("\n");}
});
