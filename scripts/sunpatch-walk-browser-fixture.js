// Real farm modules in a browser; only the isolated save and clock are seeded.
window.addEventListener("load", async () => {
 const result=document.getElementById("result");
 const check=(pass,message)=>{if(!pass)throw Error(message);};
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function until(predicate,message){
  const deadline=performance.now()+8500;
  while(!predicate()&&performance.now()<deadline){await pause(32);window.__syncGroceryStaff?.();}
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
  function deliver(id){
   farm.logistics.tier=1;
   if(!rules.operations.driverActive(farm))check(rules.operations.hireDriver(farm,"local",8).ok,"Hire tractor");
   check(G.dispatch(farm,id,"market",true).ok,"Request "+id);
   const driver=farm.operations.driver;
   for(let i=0;i<8&&(rules.logistics.groceryPending(farm)||driver.groceryRoute&&driver.phase==="hauling");i++){
    if(driver.phase)farm.dayClock=Math.max(farm.dayClock,driver.arrival);
    rules.operations.tickDriver(farm,()=>0);
   }
   ui.render();
  }
  deliver("flour");
  const [expectedWidth,expectedHeight]=new URLSearchParams(location.search).get("viewport").split(",").map(Number);
  check(innerWidth===expectedWidth&&Math.abs(innerHeight-expectedHeight)<=3,"Viewport size "+innerWidth+"×"+innerHeight);
  const bounds=scene.getBoundingClientRect();
  check(bounds.width>=innerWidth-2&&bounds.height>=innerHeight-2,"Scene does not fill viewport");
  check(G.allBoxes(farm).length===2&&G.boxCount(farm)===6,"Multiple delivery boxes absent");
  check(p.stockBalance(farm,"market","flour").total===0&&p.stockBalance(farm,"grocery","flour").total===0,"Truck stock ledger");
  check(scene.querySelectorAll(".g-truck .g-crate").length===2,"Truck boxes invisible");
  const missing=document.createElement("img");missing.className="g-food";missing.dataset.productName="Test product";
  scene.append(missing);missing.dispatchEvent(new Event("error"));
  check(!missing.isConnected&&scene.textContent.includes("Test product"),"Missing product artwork has no identifiable fallback");

  [...scene.children].find(node=>node.textContent==="Test product")?.remove();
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
  // Existing production tick invokes syncEmployees. Drive that same entry point
  // here while the real browser movement loop handles walking and commits.
  farm.farmhouse=6;
  for(const id of ["groceryClerk","groceryStocker","groceryCashier"]){
   check(SunpatchBakery.hireStaff(farm,id).ok,"Could not hire "+id);
  }
  farm.market.stock.butter=6;deliver("butter");ui.close();ui.open();
  window.__syncGroceryStaff=()=>ui.syncEmployees();
  const employee=id=>scene.querySelector('[data-employee="'+id+'"]');
  await until(()=>employee("groceryClerk")&&employee("groceryStocker"),"Employees did not enter");
  const start=employee("groceryClerk").style.left;
  await until(()=>employee("groceryClerk").style.left!==start,"Clerk did not walk");
  await until(()=>employee("groceryClerk").querySelector(".g-avatar-cargo .g-crate"),"Clerk did not visibly carry delivery");
  await until(()=>employee("groceryStocker").querySelector(".g-avatar-cargo .g-crate"),"Stocker did not visibly collect box");
  await capture("employee-stocking");
  await until(()=>farm.grocery.shelves[1].qty===6,"Employee did not fill refrigerator");
  check(p.stockBalance(farm,"grocery-transit","butter").total===0,"Employee duplicated transit");
  check(G.arrive(farm),"Employee customer not created");farm.dayClock+=1600;G.tick(farm,1,true);ui.render();
  const order=farm.grocery.queue[0],before=farm.coins;
  await until(()=>employee("groceryCashier").classList.contains("scanning"),"Cashier did not start scanning");
  await capture("employee-checkout");
  await until(()=>!farm.grocery.queue.some(q=>q.id===order.id),"Cashier did not complete checkout");
  check(farm.coins>before&&!G.pay(farm,order.id,true).ok,"Employee payment duplicated or missing");
  const final=JSON.stringify(farm);ui.close();farm=rules.normalize(JSON.parse(final));ui.open();
  check(farm.coins>before&&farm.bakery.staff.groceryCashier.hired,"Employee sale or employment not restored");
  // Seed a published assortment via the same shelf and grade ledgers used above.
  for(const [type,id] of [["bakery","blueberryPie"],["freezer","vanillaIceCream"],["ambient","strawberryJam"]]){
   check(G.build(farm,type).ok,"Could not build "+type);
   const index=farm.grocery.shelves.length-1;
   check(G.assign(farm,index,id).ok,"Could not assign "+id);
   farm.grocery.stock[id]=farm.grocery.shelves[index].qty=8;
   p.add(farm,"grocery",id,{standard:8});
  }
  ui.render();
  const furniture=[...scene.querySelectorAll(".g-furniture-art")];
  check(furniture.length===6,"Missing furniture fixtures");
  await until(()=>furniture.every(img=>img.complete&&img.naturalWidth>=240),"Supplied furniture failed to load");
  for(const shelf of scene.querySelectorAll(".g-world-shelf")){
   const art=shelf.querySelector(".g-furniture-art"),bounds=art.getBoundingClientRect();
   const stock=shelf.querySelector(".g-shelf-stock"),slots=[...stock.querySelectorAll(".g-stock-slot")];
   check(getComputedStyle(stock).backgroundImage==="none","Placeholder art covers the furniture");
   const expected=Math.min(12,farm.grocery.shelves[Number(shelf.dataset.value)].qty);
   check(slots.length===expected,"Shelf art does not reflect inventory quantity");
   check(slots.every(slot=>{
    const item=slot.getBoundingClientRect();
    return item.left>=bounds.left&&item.right<=bounds.right&&item.top>=bounds.top&&item.bottom<=bounds.bottom;
   }),"Product lies outside its furniture");
  }
  await capture("furniture");
  ui.close();
  check(!ui.active()&&scene.hidden,"Inactive Grocery Store still renders");
  result.textContent="PASS: full screen; joystick; pinch; walked; multiple boxes; restored; stocked; sprites; customer; checkout; equipment; final save; employee delivery, stocking and checkout";
 }catch(error){result.textContent="FAIL "+error.stack+"\n"+(window.__walkErrors||[]).join("\n");}
});


