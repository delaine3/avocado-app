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
  const player=()=>scene.querySelector(".g-player");
  const startX=parseFloat(player().style.left);
  check(!scene.querySelector(".g-joystick,.g-walk-instructions"),"Legacy movement controls or prompts are still present");
  await gesture("touch-drag");
  check(parseFloat(player().style.left)<startX-25,"Dragging on the floor did not guide the player");
  const rect=world.getBoundingClientRect(),initial=parseFloat(player().style.left);
  world.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:rect.left+rect.width*.48,clientY:rect.top+rect.height*.92}));
  await until(()=>Math.abs(parseFloat(player().style.left)-initial)>5,"Floor click did not move the player");
  await gesture("touch-truck");
  await until(()=>farm.grocery.box?.stage==="unloaded","Player did not reach delivery vehicle");
  await capture("delivery");
  check(scene.querySelector(".g-avatar-cargo .g-crate"),"Carried box is invisible");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="bay","Player did not put box down");
  check(scene.querySelector(".g-receiving .g-crate")&&!scene.querySelector(".g-avatar-cargo .g-crate"),"Receiving box state");
  click("walk-bay");await until(()=>farm.grocery.box.stage==="carried","Tapping receiving did not collect the box");
  click("walk-bay");await until(()=>farm.grocery.box.stage==="bay","Tapping receiving did not put the box down");
  ui.close();await pause(30);
  farm=rules.normalize(JSON.parse(saved));ui.open();
  check(farm.grocery.box?.stage==="bay"&&G.allBoxes(farm).length===2,"Boxes disappeared across save restore");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="carried","Player did not collect the box");
  check(scene.querySelector(".g-world-shelf").classList.contains("g-task-target"),"Compatible shelf is not highlighted");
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
   const index=Number(shelf.dataset.value),record=farm.grocery.shelves[index];
   const limit=record.type==="cold"?2:3;
   const expected=G.displaySlots(farm,index).flatMap(c=>Array(Math.min(limit,c.qty)).fill(c.id));
   check(slots.length===expected.length,"Wrong merchandise count per compartment");
   check(shelf.querySelector(".g-shelf-foot").textContent===record.qty+"/"+G.tier(farm).capacity,"Shelf label must show actual units");
   await until(()=>slots.every((slot,i)=>{
    const img=slot.querySelector("img.g-food");
    return img?.naturalWidth>0&&img.src.endsWith("/grocery/retail/"+expected[i]+".webp");
   }),"Missing or mismatched retail artwork");
   check(slots.every(slot=>{
    const item=slot.getBoundingClientRect();
    return item.left>=bounds.left&&item.right<=bounds.right&&item.top>=bounds.top&&item.bottom<=bounds.bottom;
   }),"Product lies outside its furniture");
  }
  await capture("furniture");
  click("manage");click("layout");
  check(scene.classList.contains("g-editing")&&!dialog.open,"Manage did not open the layout editor");
  const original=G.floor(farm).positions["shelf:0"];
  const stocked=farm.grocery.shelves[0].qty;
  await gesture("layout-collision");
  check(JSON.stringify(G.floor(farm).positions["shelf:0"])===JSON.stringify(original),"Occupied layout slot accepted a drop");
  const stockNode=()=>scene.querySelector('[data-fixture="shelf:0"]');
  stockNode().click();
  await capture("layout-editor");
  await gesture("layout-drag");
  const moved=G.floor(farm).positions["shelf:0"];
  check(moved.row!==original.row||moved.col!==original.col,"Dragging did not move the shelf");
  check(farm.grocery.shelves[0].qty===stocked,"Shelf stock changed after moving");
  click("finish-layout");ui.close();farm=rules.normalize(JSON.parse(saved));ui.open();
  check(JSON.stringify(G.floor(farm).positions["shelf:0"])===JSON.stringify(moved),"Shelf position did not survive saving");
  click("manage");click("layout");
  farm.grocery.backroom.sugar=G.storageCapacity(farm);
  const freezer=()=>scene.querySelector(".g-world-shelf.freezer");
  freezer().click();
  check(scene.querySelector('[data-g-action="quote-removal"]').disabled&&scene.querySelector(".g-layout-warning").textContent.includes("8 more units"),"Stocked freezer lacked a capacity explanation");
  farm.coins=1200000;
  check(G.build(farm,"chill").ok);ui.render();
  const resale=G.BUILDS.freezer.cost/2,balance=farm.coins;
  click("quote-removal");
  check(scene.querySelector('[data-g-action="confirm-removal"]').textContent.includes(resale.toLocaleString()),"Resale confirmation did not show proceeds");
  check(farm.coins===balance&&freezer(),"Equipment was sold before confirmation");
  click("confirm-removal");
  check(!freezer()&&farm.coins===balance+resale,"Confirmed equipment sale did not complete");
  check(p.stockBalance(farm,"grocery-backroom","vanillaIceCream").total===8,"Removing freezer lost inventory");
  scene.querySelector('[data-fixture="till:0"]').click();
  const checkoutBefore=G.floor(farm).positions["till:0"].col;
  click("place-fixture");
  check(G.floor(farm).positions["till:0"].col!==checkoutBefore,"Checkout did not move by selecting a slot");
  click("finish-layout");
  check(!scene.classList.contains("g-editing")&&scene.querySelector(".g-layout-tools").hidden,"Done did not return to shopping");
  check(G.arrive(farm),"No shopper after changing the floor");
  const shopper=farm.grocery.queue[0];
  farm.dayClock=shopper.readyAt;G.tick(farm,1,true);ui.render();
  await until(()=>!farm.grocery.queue.some(q=>q.id===shopper.id),"Cashier did not reach the moved checkout");
  ui.close();
  check(!ui.active()&&scene.hidden,"Inactive Grocery Store still renders");
  result.textContent="PASS: full screen; direct touch; click movement; layout editing and removal; walked; multiple boxes; restored; stocked; sprites; customer; checkout; equipment; final save; employee delivery, stocking and checkout";
 }catch(error){result.textContent="FAIL "+error.stack+"\n"+(window.__walkErrors||[]).join("\n");}
});


