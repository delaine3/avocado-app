// Runs against the real farm rules, wallet and grocery UI in Chromium.
window.addEventListener("load", async () => {
 const result=document.getElementById("result");
 const check=(pass,message)=>{if(!pass)throw Error(message);};
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function until(predicate,message){
  const deadline=performance.now()+6000;
  while(!predicate()&&performance.now()<deadline)await pause(32);
  check(predicate(),message);
 }
 try{
  const rules=SunpatchSimple,G=rules.grocery,p=rules.production,a=rules.artisan;
  let farm=rules.initial(),saved;
  farm.unlocked=24;farm.coins=50000;
  farm.market.stock.flour=7;p.add(farm,"market","flour",{premium:3});
  a.put(farm,"market","flour","signature","certified",3,8);
  SunpatchPolish.wallet(farm.coins);
  const ui=SunpatchGroceryUI.mount({getFarm:()=>farm,onStaff(){},onChange(){
   saved=JSON.stringify(farm);SunpatchPolish.wallet(farm.coins);
  }});
  ui.open();
  const dialog=document.querySelector(".grocery-dialog");
  const click=action=>{
   const button=dialog.querySelector('[data-g-action="'+action+'"]');
   check(button&&!button.disabled,"Missing "+action);button.click();
  };
  click("buy");
  check(farm.coins===36000&&farm.grocery.shelves.length===1,"Purchase or starter shelf");
  check(farm.grocery.box?.stage==="truck"&&G.boxCount(farm)===10,"Loaded delivery absent");
  check(p.stockBalance(farm,"market","flour").total===0&&p.stockBalance(farm,"grocery","flour").total===0,"Truck stock ledger");
  check(dialog.querySelector(".g-truck .g-crate"),"Truck box invisible");
  const world=dialog.querySelector(".g-walk-world"),rect=world.getBoundingClientRect();
  const initial=dialog.querySelector(".g-avatar").style.left;
  world.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:rect.left+rect.width*.39,clientY:rect.top+rect.height*.87}));
  await until(()=>dialog.querySelector(".g-avatar").style.left!==initial,"Floor tap did not move the player");
  click("walk-truck");
  check(farm.grocery.box.stage==="truck","Unloaded before walking");
  await until(()=>farm.grocery.box?.stage==="unloaded","Player did not reach delivery vehicle");
  check(dialog.querySelector(".g-avatar-cargo .g-crate"),"Carried box is invisible");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="bay","Player did not put box down");
  check(dialog.querySelector(".g-receiving .g-crate")&&!dialog.querySelector(".g-avatar-cargo .g-crate"),"Receiving box state");
  // Reload the actual saved farm before continuing. No new shipment can replace the box.
  ui.close();await pause(30);
  farm=rules.normalize(JSON.parse(saved));ui.open();
  check(farm.grocery.box?.stage==="bay"&&G.boxCount(farm)===10,"Box disappeared across save restore");
  click("walk-bay");
  await until(()=>farm.grocery.box?.stage==="carried","Player did not collect the box");
  click("walk-shelf");
  check(farm.grocery.shelves[0].qty===0,"Stock moved before player reached shelf");
  await until(()=>farm.grocery.shelves[0].qty===10,"Player did not stock the shelf");
  check(!farm.grocery.box&&p.stockBalance(farm,"grocery-transit","flour").total===0,"Box duplicated after stocking");
  check(p.stockBalance(farm,"grocery","flour").total===10&&p.grades(farm,"grocery","flour").premium===3,"Regular or premium stock lost");
  check(a.lots(farm,"grocery","flour")[0]?.count===3&&a.lots(farm,"grocery","flour")[0]?.bonus===8,"Handcrafted stock lost");
  const products=[...dialog.querySelectorAll(".g-shelf-stock img")];
  check(products.length>0,"No visible shelf product images");
  await until(()=>products.every(img=>img.complete&&img.naturalWidth>0),"Shelf product sprite did not load");
  for(const path of ["farmer_frames.webp","carry_frames.webp"]){
   const img=new Image();img.src="/games/sunpatch-simple/sprites/"+path;
   await until(()=>img.complete&&img.naturalWidth>0,"Missing world sprite "+path);
  }
  farm=rules.normalize(JSON.parse(saved));check(farm.grocery.shelves[0].qty===10&&farm.coins===36000,"Final save did not retain progress");
  result.textContent="PASS: walked; unloaded; carried; placed; restored; collected; stocked; product and character sprites loaded";
 }catch(error){result.textContent="FAIL "+error.stack+"\n"+(window.__walkErrors||[]).join("\n");}
});
