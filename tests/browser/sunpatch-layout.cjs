/* Run with Node and Playwright. The fixture and all requests stay in the browser. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit } = require("playwright");
const root = path.resolve(__dirname, "../..");
const publicDir = path.join(root, "public");
const gameDir = path.join(publicDir, "games/sunpatch-simple");
const rules = require(path.join(gameDir, "core"));
const bakery = require(path.join(gameDir, "bakery-core"));
const market = require(path.join(gameDir, "market-core"));
const [landscape, portrait] = [[844,390],[390,844]];
const viewports = [portrait, landscape, [768,1024], [1024,768], [820,1180], [1180,820], [1440,900], [960,1280]];
const origin = "http://sunpatch.test";
const url = origin + "/games/sunpatch-simple/index.html";
const mime = { ".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml" };

function estate() {
  const farm = rules.initial();
  Object.assign(farm, { unlocked:48, farmhouse:6, dayClock:120000, coins:1800000, harvests:3130,
    carrier:4, ownedCarriers:[0,1,2,3,4], trailers:3 });
  farm.market.tier=2;
  Object.assign(farm.bakery,{level:5,dairyLevel:4,coopLevel:4,pantryLevel:2});
  farm.bakery.livestock.dairy.animals=9;
  farm.bakery.livestock.coop.animals=12;
  for (const id of Object.keys(bakery.RECIPES)) farm.bakery.licenses[id]=true;
  for (const item of Object.values(farm.bakery.factories)) item.tier=3;
  farm.juicery.tier=3;
  farm.juicery.intake.carrot=45;
  for (const id of Object.keys(rules.CROPS)) {
    farm.cropAccess[id]=true;
    farm.market.stock[id]=60;
  }
  for (const id of Object.keys(bakery.INGREDIENTS)) farm.bakery.pantry[id]=60;
  farm.bakery.products.carrotCake=4;
  farm.bakery.orders=Array.from({length:6},(_,customer)=>({
    id:customer+1,customer,items:{carrotCake:1,...(customer%2?{blueberryPie:2}:{})},createdAt:0,dueAt:80000+customer*1000,reward:220
  }));
  farm.bakery.products.blueberryPie=3;
  farm.crates[0].level=3;farm.crates[0].cargo={carrot:64};
  farm.neighborhood.open=true;
  farm.neighborhood.homes.cottage=2;
  for(const id of Object.keys(rules.neighborhood.SERVICES))farm.neighborhood.services[id]=2;
  const ops=rules.operations;
  market.hire(farm);
  for(const job of ["creamOperator","millOperator","baker","dairy","coop","processor"])bakery.hireStaff(farm,job);
  for(let field=0;field<8;field++){rules.hireFieldWorker(farm,field);rules.hirePlanter(farm,field);}
  farm.operations.workforce.reliefOffice=ops.RELIEF_OFFICES.length-1;
  for(let i=0;i<20;i++)ops.reserveHire(farm,i);
  ops.appointManager(farm,"creamery");
  rules.neighborhood.hireAdministrator(farm);
  for(const row of ops.roster(farm).filter(row=>row.worker.hired)){
    farm.operations.staff[row.key].shifts=16;
    ops.person(farm,row.key).levels={equipment:2,animals:2,customers:2,supervision:1};
  }
  return farm;
}

const office = ["overview","reports","requests","workforce","gaps","recruitment","shifts","coverage","reliefPool","training","personal",
  "fields","workshops","logistics","transport","service","neighborhood","residents","laneBuildings","finance","incidents","contracts","customers","standards"];
const screens = [
  ...office.map(view=>["Office "+view,"operations",view]),
  ...["kitchen","supplies","orders","factories","staff","upgrades"].map(view=>["Bakery "+view,"bakery",view]),
  ...["mill","sugarworks","creamery","dairy","coop"].map(view=>["Station "+view,"station",view]),
  ...["house","dairy","coop"].map(view=>["Homestead "+view,"home",view]),
  ...["press","stock","plans"].map(view=>["Juicery "+view,"juicery",view]),
  ...["settings","workers","fieldCrate","hauler","seedLicenses","resetFarm","guide","farmUpgrades"].map(id=>[id,"legacy",id]),
  ["Market orders","market","orders"],["Market stock","market","stock"],["Market attendant","market","staff"],
  ["Planter","planter",0],["Guided requirement","guidance"],["Daily briefing popup","notice"],["Walk-around kitchen","kitchen"]
];

async function routeAssets(context) {
  await context.route(origin+"/**",async route=>{
    const name=new URL(route.request().url()).pathname;
    const asset=path.resolve(publicDir,"."+name);
    if(!asset.startsWith(publicDir+"/")||!fs.existsSync(asset)||!fs.statSync(asset).isFile())return route.fulfill({status:404});
    let body=fs.readFileSync(asset);
    if(name.endsWith("/game.js"))body=body.toString().replace("startManaged=bootGame;",`
     window.layoutAudit={
      open(kind,id){
       for(const d of document.querySelectorAll("dialog[open]")) d.close();
       guided.reset();returnToKitchen=false;returnFromService=false;returnFromStaff=null;
       switch(kind){
        case "operations": operationsUI.open(id);break;
        case "bakery": bakeryUI.open(id);break;
        case "station": productionRoom.open(id);break;
        case "home": homestead.open(id);break;
        case "juicery": juiceryUI.open(id);break;
        case "legacy":
         if(id==="workers"||id==="fieldCrate")showFieldDialog($(id),0);
         else if(id==="hauler")openHauler();
         else if(id==="seedLicenses")showSeedDialog();
         else if(id==="farmUpgrades")expansionUI.openUpgrades();
         else $(id).showModal();
         break;
        case "market":
         marketUI.inspect();
         if(id!=="orders")$("market"+(id==="stock"?"Stock":"Staff")+"Tab").click();
         break;
        case "planter":expansionUI.openPlanter(id);break;
        case "guidance":
         state.bakery.pantry.cream=0;
         guided.begin({type:"resource",id:"cream",from:"pantry",amount:2},{view:"bakery-recipe",id:"pineappleCreamCake"},"Cream · Pineapple cream cake");
         break;
        case "notice":
         state.operations.workforce.daily.briefed=0;
         notices.tick(state,true,[{key:"fixture-issue",rank:1,title:"Uncovered creamery shift"}]);
         break;
        case "kitchen":kitchen.open(id||"carrotCake");break;
       }
      },
      managementApprovalFixture(){
       const key="field:0",later=ops.laterCoverage;
       window.coveragePreviews=0;
       ops.laterCoverage=(...args)=>{window.coveragePreviews++;return later(...args);};
       for(const row of ops.roster(state).filter(row=>row.worker.hired)){
        state.operations.staff[row.key]??={};
        state.operations.staff[row.key].shifts=9;
       }
       state.operations.staff[key].shifts=12;
       save();
       return key;
      },
      approvedPromotion(key){
       return {promotion:ops.person(state,key).promotion||0,previews:window.coveragePreviews,coins:state.coins,
        studying:ops.roster(state).filter(row=>row.worker.hired&&ops.activeTraining(state,row.key).length).length};
      },
      restaurantMapPoint(){
       const camera=scene.cameras.main,box=scene.game.canvas.getBoundingClientRect();
       return {x:box.x+camera.width/2+(RESTAURANT.x-camera.midPoint.x)*camera.zoom,
        y:box.y+camera.height/2+(RESTAURANT.y-36-camera.midPoint.y)*camera.zoom,
        blocked:scene.blocked(RESTAURANT.approach.x,RESTAURANT.approach.y),
        gateBlocked:scene.blocked((RESTAURANT.gate.left+RESTAURANT.gate.right)/2,1360),
        footprintBlocked:scene.blocked(RESTAURANT.x,RESTAURANT.y-30),
        oldFootprintBlocked:scene.blocked(736,365),texture:scene.restaurantBuilding.texture.key,
        hero:[scene.heroX,scene.heroY],
        feedback:$("feedback").textContent};
      },
      restaurantHideFarmRenderer(){scene.sys.setVisible(false);},
      restaurantStockHold(enable){
       if(enable)state.production.commercial.order={
        items:{carrot:state.market.stock.carrot},grade:"standard",due:rules.dayNumber(state.dayClock)+1,accepted:true,name:"Fixture delivery"
       };
       else delete state.production.commercial.order;
      },
      restaurantStaffExtras(){
       return ["host","server","dishwasher","manager"].map(role=>rules.restaurant.hire(state,role));
      },
      restaurantState(){return {manual:rules.restaurant.manualTask(state),room:state.restaurant,dayClock:state.dayClock,coins:state.coins,stock:state.market.stock,pantry:state.bakery.pantry,
       beds:state.unlocked,identities:state.operations.workforce.people};},
      grain(){
       const p=state.bakery.grainPuzzle;
       return {p,target:p&&bakeryRules.grainTarget(p),progress:p&&bakeryRules.grainProgress(p),
        gallery:state.bakery.grainGallery,stock:state.artisan.lots,coins:state.coins,dayClock:state.dayClock,mapVisible:scene.sys.isVisible()};
      },
      grainRefresh(){productionRoom.render();},
      field(index){scene.travelToField(index,true);},
      plan:index=>rules.fieldPlan(state,index),
      sugarworksMapPoint(){
       const anchor=estateArt.anchors.sugarworks,camera=scene.cameras.main;
       const point={x:anchor.x,y:anchor.y-60};
       const box=scene.game.canvas.getBoundingClientRect();
       return {x:box.x+camera.width/2+(point.x-camera.midPoint.x)*camera.zoom,
        y:box.y+camera.height/2+(point.y-camera.midPoint.y)*camera.zoom,
        hit:scene.estate.hit(point.x,point.y)};
      },
      sugarworksLegacyEntry(pane){return productionRoom.open("sugarworks","sugar","pantry",pane);},
      sugarworksState(){
       const job=state.bakery.factories.sugarworks.jobs[0];
       return {job,progress:state.bakery.sandProgress,puzzle:job?.sand?window.SunpatchSandSession.engine(job.sand).status:null,
        cane:state.market.stock.sugarcane||0,gold:state.coins,pantry:(state.bakery.pantry.sugar||0)+rules.artisan.total(state,"pantry","sugar"),
        market:(state.market.stock.sugar||0)+rules.artisan.total(state,"market","sugar"),quote:bakeryRules.factoryQuote(state,"sugar")};
      },
      sugarworksDeepQueue(){
       const site=state.bakery.factories.sugarworks;
       state.bakery.sandProgress.completed=5;site.jobs=[];
       const result=bakeryRules.startSandBatch(state);
       if(!result.ok)throw new Error(result.message);
       productionRoom.render();
      },
      juiceryFixture(){
       const j=state.juicery;
       j.tier=Math.max(2,j.tier);
       j.intake.carrot=Math.max(42,j.intake.carrot||0);
      },
      juiceryState(){
       const j=state.juicery,press=rules.juicery,run=j.run;
       return {beds:state.unlocked,coins:state.coins,run,quote:press.quoteArtisan(state,"carrotJuice","premium"),
        available:press.manualAvailability(state,"carrot").reduce((sum,slot)=>sum+slot.count,0),
        finished:(j.finished.carrotJuice||0)+(state.market.stock.carrotJuice||0)+rules.artisan.total(state,"juice-finished","carrotJuice")+rules.artisan.total(state,"market","carrotJuice")};
      },
      juiceryMove(){
       const run=state.juicery.run;
       return run.solution?.[0]||window.SunpatchArtisanPuzzle.solve(run).path[0];
      },
      confectionerySite(){
       const shop=estateArt.confectionery,camera=scene.cameras.main,view=scene.estate.layouts.chocolateFactory;
       return {shop,texture:view.building.texture.key,
        x:camera.width/2+(shop.x-camera.midPoint.x)*camera.zoom,
        y:camera.height/2+(shop.y-65-camera.midPoint.y)*camera.zoom,
        route:scene.safePath(shop.entrance)?.length||0,
        blocked:scene.blocked(shop.x,shop.y-18),entranceBlocked:scene.blocked(shop.entrance.x,shop.entrance.y),
        atEntrance:Math.hypot(scene.heroX-shop.entrance.x,scene.heroY-shop.entrance.y)<90};
      },
      juiceryManagement(){
       const j=state.juicery;
       return {tier:j.tier,coins:state.coins,operator:state.bakery.staff.juiceOperator?.hired,
        upgrade:rules.juicery.quoteUpgrade(state),assignment:j.assignment,intake:j.intake,finished:j.finished,
        training:rules.operations.activeTraining(state,"bakery:juiceOperator").length};
      },
      developmentFixture(){
       const lane=rules.neighborhood;
       state.neighborhood.open=true;state.coins=1000000;
       for(const {id} of lane.HOMES)for(let i=1;i<=14;i++)
        state.neighborhood.homes[i===1?id:id+":"+i]=i%3+1;
      },
      developmentState(){
       const {neighborhood,coins}=state;
       return {coins,homes:neighborhood.homes,homeBedrooms:neighborhood.homeBedrooms,
        transactions:state.production.cash.recent.filter(item=>item.label.startsWith("Developed ")).length};
      },
      developmentFunds(value){state.coins=value;operationsUI.render(true);},
      recruitmentFixture(upgrade){
       const lane=window.SunpatchSimple.neighborhood;
       if(!upgrade){
        Object.assign(state,{coins:4990000,unlocked:48,farmhouse:5});
        lane.buyDistrict(state);
        lane.buildService(state,"utilities");
        lane.buildService(state,"safety");
       }
       lane.buildHome(state,"meadow");
       operationsUI.render(true);
      },
      starter(){return {coins:state.coins,beds:state.unlocked};},
      setJuiceryTestFunds(coins){state.coins=coins;juiceryUI.render(true);},
      dismissEstateBriefing(){
       state.operations.workforce.daily.briefed=rules.dayNumber(state.dayClock);
       notices.close();
      },
      confectioneryApprovedScene(index){
       const game=rules.confectionery;
       if(index<0){
        for(let i=0;i<2;i++){
         game.choose(state,i);
         const b=game.board(state);
         b.pieces=b.pieces.filter(p=>!p.artReview);
        }
        game.choose(state,0);
        return;
       }
       game.choose(state,index);
       const b=game.board(state);
       const examples=index===0?[["turkishDelight",4],["caramel",4],["whiteChocolate",4],["marshmallow",4]]:
        [["truffles",4],["fruitGummies",4],["fruitGummies",2]];
       for(const [i,[family,level]] of examples.entries()){
        b.pieces.push({id:b.serial++,family,level,x:118+i%2*166,y:135+Math.floor(i/2)*177,vx:0,vy:0,artReview:true});
       }
      },
      confectionery(){
       const game=rules.confectionery,b=game.board(state);
       return {pieces:b.pieces,earned:b.earned,shots:b.shots,remaining:game.remaining(state,"turkishDelight"),
        sugar:state.bakery.pantry.sugar,pantry:state.bakery.pantry.turkishDelight||0,market:state.market.stock.turkishDelight||0,
        beds:state.unlocked};
      },
      confectioneryInstall(){
       if(!state.bakery.factories.chocolateFactory.tier&& !bakeryRules.upgradeFactory(state,"chocolateFactory").ok){
        state.bakery.factories.chocolateFactory.tier=1;
       }
       state.bakery.pantry.sugar=Math.max(2,state.bakery.pantry.sugar||0);
      },
      confectioneryMarket(){
       state.market.orders=[{id:1,customer:0,items:{turkishDelight:1,blueberryJam:1},createdAt:state.market.clock,dueAt:state.market.clock+60000,reward:100}];
      },
      confectioneryPackingFixture(){
       const game=rules.confectionery,b=game.board(state);
       const pieces=[{id:b.serial++,family:"caramel",level:4,x:78,y:56,vx:0,vy:0},
        {id:b.serial++,family:"marshmallow",level:4,x:342,y:56,vx:0,vy:0}];
       b.pieces.push(...pieces);return pieces;
      },
      confectioneryReview(clear=false){
       const game=rules.confectionery,b=game.board(state);
       if(clear){b.pieces=b.pieces.filter(p=>!p.review);return;}
       const sweet=(family,level,x,y)=>({id:b.serial++,family,level,x,y,vx:0,vy:0,review:true});
       b.pieces.push(sweet("marshmallow",0,90,294),sweet("whiteChocolate",1,305,150),
        sweet("turkishDelight",3,112,157),sweet("caramel",2,302,299),sweet("marshmallow",4,200,385));
      },
      fieldFixture(){
       rules.assignPlanter(state,3,["carrot","wheat"]);
       state.planters[7].hired=false;
      },
      cakeAvailable(available){state.bakery.licenses.pineappleCreamCake=available;kitchen.render();},
      prepareLocalRental(){
       state.ownedCarriers=[0,1,2,3];state.carrier=3;state.coins=50000;
       state.loaded=0;state.loadedByCrop={};delete state.operations.rental;renderHUD();
      },
      warnRental(){
       state.dayClock=state.operations.rental.until-rules.WORKER_DAY_MS/24;notifyTractorRental();
      },
      expiryRental(){
       state.dayClock=state.operations.rental.until;rules.update(state);notifyTractorRental();
      },
      cropStock:id=>state.market.stock[id]||0,
      bakeryOrders(count){
       state.bakery.orders=state.bakery.orders.slice(0,count);
       if(count===2)state.bakery.orders[0].items={carrotCake:1,blueberryPie:2};
       kitchen.render();
      },
      houseTier(tier,unlocked){state.farmhouse=tier;state.unlocked=unlocked;},
      hours:id=>state.operations.workforce.hours[id]||0,
      pause:()=>scene.game.loop.sleep(),
      resume:()=>scene.game.loop.wake(),
      prep:()=>state.bakery.prep,
      jobs:()=>state.bakery.jobs,
      artisan:()=>state.artisan,
      finishCurrentBake(){
       const elapsed=state.bakery.jobs[0].dueAt-state.bakery.clock;
       bakeryRules.tick(state,elapsed,state.dayClock,true,"bakery");
       kitchen.render();
      },
      featureRecipes(recipes){
       state.bakery.dailyMenu={day:rules.dayNumber(state.dayClock),discoveryRevision:1,theme:"Baker's Selection",recipes};
      },
      willowBakeryFixture(){
       const lane=rules.neighborhood,active=lane.active(state);
       const entry=active.find(({household})=>household.home==="cottage")||active[0];
       const member=entry.members[0];
       state.neighborhood.homes["cottage:2"]=1;
       entry.household.home="cottage";
       const ids=["peachSweetsTart","watermelonCreamCake","watermelonStrawberryGalette",
        "kiwiCustardDanish","kiwiMascarponeTart","orchardCreamSponge","mascarponeBerryTart","greekYoghurtCake"];
       window.layoutAudit.featureRecipes(ids);
       state.bakery.products=Object.fromEntries(ids.map(id=>[id,2]));
       return {resident:ops.displayName(member.row.spec.name,member.id,state),ids};
      },
      stockedBakeryRack(){
       const ids=["carrotCake","blueberryPie","kiwiMascarponeTart","celebrationCake","cornbread",
        "cheddarScones","peachSweetsTart","appleRoseTart","applePie","blueberryCheesecake",
        "jamLayerCake","greekYoghurtCake","strawberryShortcake","strawberryVictoria",
        "blueberryVictoria","mixedBerryMuffin","chocolateCupcake"];
       state.bakery.products=Object.fromEntries(ids.map((id,index)=>[id,index+1]));
       state.bakery.trade.shelf={};
       kitchen.render();
       return ids;
      },
      mixingFixture(id,resetShop=false){
       const shop=state.bakery;
       if(resetShop){
        shop.level=5;
        for(const recipe of Object.keys(bakeryRules.RECIPES))shop.licenses[recipe]=true;
        shop.orders=["carrotCake","cornCustard","pineappleTart","strawberryShortcake","blueberryPie","carrotCake"].map((recipe,customer)=>({
         id:201+customer,customer,items:{[recipe]:1},createdAt:shop.clock,dueAt:shop.clock+250000,reward:250
        }));
        shop.products={carrotCake:5,pineappleTart:4,cornCustard:3,strawberryShortcake:4};
       }
       shop.jobs=[];
       for(const {id:key,from} of bakeryRules.recipeInputs(id))state[from==="market"?"market":"bakery"][from==="market"?"stock":"pantry"][key]=50;
       kitchen.render();
      },
      fillOvensForMixing(){
       state.bakery.jobs=[];
       for(const slot of bakeryRules.freeOvens(state)){
        const result=bakeryRules.placeBake(state,"carrotCake",slot);
        if(!result.ok)throw Error(result.message);
       }
       kitchen.render();
      },
      mixingStock:id=>bakeryRules.recipeInputs(id).map(input=>bakeryRules.recipeStock(state,id,input)),
      mixingBeds:()=>state.unlocked,
      bakeryScene(mature=false){
       const shop=state.bakery;
       shop.level=mature?5:3;
       shop.jobs=[];
       bakeryRules.cancelPrep(state);
       shop.orders=[1,0,3,4,5,2].slice(0,mature?6:4).map((customer,i)=>({
        id:100+i,customer,name:["Eli","Tess","June","Farah","Marcos","Nia"][customer],
        items:[{carrotCake:2},{blueberryPie:3},{strawberryShortcake:1},{blueberryPie:2},{carrotCake:2},{blueberryPie:1}][i],
        createdAt:shop.clock-28000,dueAt:shop.clock+(i===3?13000:80000),reward:500
       }));
       shop.products={strawberryShortcake:7,blueberryPie:3,carrotCake:6};
       shop.pantry.sugar=30;
       state.market.stock.blueberry=60;
       bakeryRules.placeBake(state,"blueberryPie",0);
       const shortcake=bakeryRules.placeBake(state,"strawberryShortcake",1);
       shortcake.job.startedAt=shop.clock-10000;
       shortcake.job.dueAt=shop.clock;
       shop.jobs[0].tended=true;
       shop.pantry.sugar=0;
       state.market.stock.blueberry=5;
       state.bakery.trade.shelf={};
       kitchen.close();kitchen.open("blueberryPie");renderHUD();
      },
      tendingFixture(){
       const shop=state.bakery,job=shop.jobs[0];
       job.startedAt=shop.clock-7000;job.dueAt=shop.clock+7000;job.tended=false;
       kitchen.render();
      },
      heatBakery(elapsed){
       const result=bakeryRules.tick(state,elapsed,state.dayClock,true);
       for(const event of result.events)if(event.type==="oven-burnt")kitchen.burnt(event.slot,event.recipe);
       kitchen.render();
      },
      fillBakeryPantry(){
       for(const id of Object.keys(bakeryRules.INGREDIENTS)) state.bakery.pantry[id]=60;
       for(const id of Object.keys(rules.CROPS)) state.market.stock[id]=60;
       kitchen.render();
      },
      emptyAndLowFunds(){
       state.coins=0;state.bakery.orders=[];state.bakery.products={};renderHUD();
      }
     };startManaged=bootGame;`);
    return route.fulfill({body,contentType:mime[path.extname(asset)]||"application/octet-stream"});
  });
}
async function inspect(page,label,strict=false) {
  await page.evaluate(()=>Promise.resolve());
  const found=await page.evaluate(()=>{
    const dialog=[...document.querySelectorAll("dialog[open]")].at(-1);
    if(!dialog)return {error:"Dialog did not open"};
    const within=(outer,inner)=>inner.width>0&&inner.height>0&&inner.top>=outer.top-1&&inner.left>=outer.left-1&&inner.bottom<=outer.bottom+1&&inner.right<=outer.right+1;
    const bounds=dialog.getBoundingClientRect(),viewport=window.visualViewport;
    const area={top:viewport.offsetTop,left:viewport.offsetLeft,bottom:viewport.offsetTop+viewport.height,right:viewport.offsetLeft+viewport.width};
    const bar=dialog.querySelector(".sunpatch-dialog-bar"),scroll=dialog.querySelector(".sunpatch-scroll");
    const chrome=()=>["button","#farmWallet","[data-live-time]"].map(selector=>{
      const el=bar?.querySelector(selector),box=el?.getBoundingClientRect();
      return box&&within(bounds,box)&&el.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
    });
    const flags=chrome();
    const debug=flags.every(Boolean)?undefined:[...document.querySelectorAll("dialog[open]")].map(node=>node.id||node.className);
    const rootOverflow=[dialog.scrollWidth-dialog.clientWidth,scroll?scroll.scrollWidth-scroll.clientWidth:0];
    let scrollAtEnd=true,chromeAtEnd=true;
    if(scroll){
      scroll.scrollTop=scroll.scrollHeight;
      scrollAtEnd=Math.abs(scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop)<=2;
      chromeAtEnd=chrome().every(Boolean);
      scroll.scrollTop=0;
    }
    const body=dialog.querySelector(".kitchen-interior");
    return {fits:within(area,bounds),flags,debug,rootOverflow,scrollAtEnd,chromeAtEnd,scrollHeight:scroll?.clientHeight,
      kitchen:body?{dialog:dialog.scrollHeight-dialog.clientHeight,body:body.scrollHeight-body.clientHeight,
        layout:body.scrollHeight-body.clientHeight>2?[...dialog.querySelectorAll(".kitchen-interior,.kitchen-workstations,.kitchen-prep,.kitchen-oven-bank,.kitchen-counter,.kitchen-status,.kitchen-flight")].map(el=>[el.className,el.getBoundingClientRect().toJSON(),getComputedStyle(el).gridTemplateAreas]):undefined,
        clipped:[...dialog.querySelectorAll("button")].filter(el=>!el.closest(".kitchen-recipe-bar")&&el.getClientRects().length&&!within(bounds,el.getBoundingClientRect())).map(el=>el.textContent)
      }:null};
  });
  assert.equal(found.error,undefined,label);
  assert.ok(found.fits&&found.flags.every(Boolean)&&found.chromeAtEnd&&found.scrollAtEnd&&
    found.rootOverflow.every(n=>n<=2)&&(found.scrollHeight??20)>=20,label+" "+JSON.stringify(found));
  if(strict)assert.ok(found.kitchen.dialog<=2&&found.kitchen.body<=2&&!found.kitchen.clipped.length,label+" "+JSON.stringify(found));
}

async function detailedJourneys(page,name,width,height){
  const open=(kind,id)=>page.evaluate(([kind,id])=>window.layoutAudit.open(kind,id),[kind,id]);
  const shot=async label=>{
    if(process.env.SUNPATCH_SCREENSHOTS){
      await fs.promises.mkdir(process.env.SUNPATCH_SCREENSHOTS,{recursive:true});
      await page.screenshot({path:path.join(process.env.SUNPATCH_SCREENSHOTS,`${name}-${width}x${height}-${label}.png`)});
    }
  };
  await open("operations","workforce");
  const office=page.locator(".operations-dialog");
  await office.getByText("Employment & activity",{exact:true}).first().click();
  await inspect(page,"Expanded employee profile");
  await shot("employee");
  await open("operations","coverage");
  await inspect(page,"Coverage schedule");
  await shot("coverage");
  await open("bakery","factories");
  const bakeryBook=page.locator("#bakeryDialog");
  const cards=bakeryBook.locator(".bakery-factory-grid > .bakery-card");
  assert.ok(await cards.count()>=4);
  const separate=await cards.evaluateAll(nodes=>{
    if(nodes[0].offsetTop!==nodes[1].offsetTop)return true;
    const first=nodes[0],second=nodes[1],height=second.getBoundingClientRect().height;
    const detail=document.createElement("details");detail.open=true;detail.innerHTML="<summary>Long factory detail</summary>";
    const content=document.createElement("div");content.style.height="210px";detail.append(content);
    first.append(detail);
    const unchanged=Math.abs(height-second.getBoundingClientRect().height)<2;
    detail.remove();
    return unchanged;
  });
  assert.ok(separate,"A taller factory card must not stretch its neighbor");
  await shot("factory");
  await bakeryBook.getByRole("button",{name:"Workshop staff"}).first().click();
  await inspect(page,"Dedicated workshop staffing");
  await office.getByRole("button",{name:"Close farm office"}).click();
  await bakeryBook.waitFor({state:"visible"});
  await open("station","creamery");
  const factory=page.locator(".production-room");
  await factory.getByRole("button",{name:"Stock & transfers"}).click();
  await inspect(page,"Creamery transfer inventory");
  await factory.getByRole("button",{name:"Work station",exact:true}).click();
  await inspect(page,"Creamery workstation after returning");
  await open("juicery","press");
  await page.locator(".juice-dialog [data-press=start]").click();
  await page.locator(".juice-dialog .artisan-vessel").first().waitFor();
  await inspect(page,"Active Juicery puzzle");
  await shot("juicery");
  await open("kitchen");
  await inspect(page,"Interactive kitchen",true);
  await shot("kitchen");
  await page.evaluate(()=>window.layoutAudit.emptyAndLowFunds());
  const kitchen=page.locator("#kitchenRoom");
  assert.ok(await kitchen.getByText("Waiting for customers",{exact:true}).isVisible());
  await inspect(page,"Empty counter",true);
  await open("operations","training");
  assert.ok(await page.locator(".operations-dialog .action-blockers").count(),"Training should expose real affordability blockers");
  await inspect(page,"Training with insufficient funds");
  console.log(name,width+"x"+height,"expanded People, factory independence and return, inventory and an active juice puzzle");
}

async function workplaceJourneys(page,external){
  const open=(kind,id)=>page.evaluate(([kind,id])=>window.layoutAudit.open(kind,id),[kind,id]);
  const office=page.locator(".operations-dialog[open]"),station=page.locator(".production-room[open]");
  const title=() => office.locator("#operationsTitle").textContent();
  const hours=(id)=>office.locator('[data-op=hours][data-value="'+id+'"]');
  const back=()=>office.getByRole("button",{name:"← Back",exact:true}).click();
  const body=office.locator(".operations-content");
  const workshops={creamery:"Creamery",mill:"Grain Mill",sugarworks:"Sugarworks"};
  for(const [id,name] of Object.entries(external?{creamery:"Creamery"}:workshops)){
    await open("station",id);
    await station.getByRole("button",{name:"Manage "+name,exact:true}).click();
    assert.equal(await title(),name+" management");
    assert.match(await body.innerText(),/09:00–17:00/);
    assert.match(await hours(id).getAttribute("data-value"),new RegExp("^"+id+"$"));
    assert.match(await body.innerText(),/Employees and coverage/);
    await office.getByRole("button",{name:name+" service",exact:true}).click();
    assert.match(await title(),/maintenance/);
    assert.equal(await body.locator('article[data-item="'+id+'"]').count(),1);
    assert.equal(await body.locator("article").count(),1);
    await back();
    assert.equal(await title(),name+" management");
    await back();
    await station.getByRole("heading",{name,exact:true}).waitFor();
    await station.getByRole("button",{name:name+" service",exact:true}).click();
    assert.equal(await body.locator('article[data-item="'+id+'"]').count(),1);
    await back();
    await station.getByRole("button",{name:"Staff & shifts",exact:true}).click();
    assert.equal(await title(),name+" management");
    assert.match(await body.innerText(),/Operating hours/);
    if(id==="creamery"){
      assert.match(await hours(id).innerText(),/09:00–22:00/);
      assert.match(await hours(id).locator(".gold-amount").getAttribute("aria-label"),/4,800/);
      assert.ok(await hours(id).isEnabled());
      await hours(id).click();
      await body.getByText(/09:00–22:00 ·/).first().waitFor();
      assert.match(await body.innerText(),/Evening/i);
      assert.match(await hours(id).locator(".gold-amount").getAttribute("aria-label"),/12,800/);
      await office.getByRole("button",{name:"Go to Creamery workstation",exact:true}).click();
      await station.getByRole("heading",{name:"Creamery",exact:true}).waitFor();
      await page.reload();
      await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
      await page.evaluate(()=>window.layoutAudit.pause());
      assert.equal(await page.evaluate(()=>window.layoutAudit.hours("creamery")),1);
      await open("station","creamery");
      await station.getByRole("button",{name:"Manage Creamery",exact:true}).click();
      await body.getByText(/09:00–22:00 ·/).first().waitFor();
    }
  }
  if(external){console.log("Isolated supplied estate: Creamery hours purchase, workstation return and reload verified");return;}
  await open("juicery","production");
  await page.locator(".juice-dialog[open]").getByRole("button",{name:"Staff & shifts",exact:true}).click();
  assert.equal(await title(),"Juicery management");
  assert.match(await body.innerText(),/Juicery operator/);
  await hours("juicery").waitFor();
  await back();
  await page.locator(".juice-dialog[open]").waitFor();
  await open("home","house");
  const home=page.locator("#homesteadBody");
  assert.match(await home.innerText(),/Bunk capacity: 64 people/);
  await home.getByRole("button",{name:"Staff & bunks",exact:true}).click();
  assert.match(await body.innerText(),/Farmhouse bunks.*Bunk capacity: 64 people.*bunks occupied/s);
  assert.match(await body.innerText(),/Eligible to move into a bunk/);
  await page.evaluate(()=>window.layoutAudit.houseTier(5,47));
  await open("home","house");
  assert.match(await home.innerText(),/Bunk capacity: 32 people.*Requires 48 farm beds opened/s);
  await page.evaluate(()=>window.layoutAudit.houseTier(6,48));
  await open("home","house");
  await home.getByRole("button",{name:"Bakery staff",exact:true}).click();
  await page.locator('#bakeryDialog[open] [data-local-workforce="bakery"]').waitFor();
  await open("market","staff");
  await page.locator("#marketStaffPanel").getByText(/09:00–17:00 ·/).first().waitFor();
  await page.locator("#marketStaffPanel [data-op=hours][data-value=market]").waitFor();
  await page.locator("#marketStaffPanel").getByRole("button",{name:"Market hours & coverage"}).click();
  assert.equal(await title(),"Market management");
  await open("kitchen");
  await page.evaluate(()=>{document.querySelector("#kitchenRoom").close();window.layoutAudit.field(3);});
  await page.locator("#fieldStaffBtn").click();
  assert.equal(await title(),"Willowbank management");
  await office.getByRole("button",{name:"Change planter crops"}).waitFor();
  await office.getByText("Field operations",{exact:true}).click();
  await hours("field:3").waitFor();
  await open("bakery","factories");
  const creamery=page.locator('[data-bakery-factory="creamery"]');
  await creamery.getByText(/09:00–22:00 ·/).waitFor();
  await creamery.getByRole("button",{name:"Workshop staff"}).click();
  assert.equal(await title(),"Creamery management");
  await back();
  await creamery.waitFor();
  for(const [id,name] of [...Object.entries(workshops),["dairy","Dairy"],["coop","Chicken Coop"],["bakery","Bakery"],["juicery","Juicery"],["logistics","Dispatch office"]]){
    await open("operations","workshops");
    await office.getByRole("button",{name:"Manage "+name,exact:true}).click();
    assert.equal(await title(),name+" management");
    assert.match(await body.innerText(),/Operating hours/);
    await back();
    await office.getByRole("button",{name:id==="logistics"?"Open Dispatch & Storage":"Open "+name,exact:true}).click();
    if(id==="logistics")await office.getByText(/Dispatch & storage/i).first().waitFor();
    else if(id==="bakery")await page.locator("#kitchenRoom[open]").waitFor();
    else if(id==="juicery")await page.locator(".juice-dialog[open]").waitFor();
    else await station.getByRole("heading",{name,exact:true}).waitFor();
  }
  console.log("Workplace routing and contextual Back passed");
}

async function illustratedBakery(page,name,width,height) {
  await page.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.open("kitchen");window.layoutAudit.bakeryScene(false);});
  const kitchen=page.locator("#kitchenRoom[open]");
  const ready=kitchen.locator('[data-stage="ready"]');
  await assertVisibleSprite(kitchen.locator(".kitchen-person").first());
  assert.equal(await kitchen.locator(".kitchen-customer").count(),4);
  assert.equal(await kitchen.locator(".kitchen-oven").count(),3);
  assert.equal(await ready.count(),1);
  assert.equal(await kitchen.locator('[data-missing="true"]').count(),2);
  assert.equal(await kitchen.locator('[data-kitchen="mix"]').isDisabled(),true);
  if(height>625){
    const boxes=await kitchen.locator(".kitchen-workstations > section").evaluateAll(sections=>
      sections.map(section=>({y:section.offsetTop,h:section.offsetHeight,x:section.offsetLeft,w:section.offsetWidth})));
    assert.equal(boxes[0].x,boxes[1].x,"Counter and cooling rack start on the same left edge");
    assert.equal(boxes[0].w,boxes[1].w,"Counter and cooling rack both span the worktop");
    assert.ok(boxes[0].y+boxes[0].h<=boxes[1].y&&boxes[1].y+boxes[1].h<=boxes[2].y,"Counter, rack, then workstations");
    assert.equal(boxes[2].y,boxes[3].y,"Ovens sit beside prep");
  }
  await inspect(page,"Approved bakery scene",true);
  if(process.env.SUNPATCH_SCREENSHOTS){
    await page.evaluate(()=>Promise.all([...document.querySelectorAll("#kitchenRoom img")].map(img=>img.decode().catch(()=>{}))));
    await fs.promises.mkdir(process.env.SUNPATCH_SCREENSHOTS,{recursive:true});
    await page.screenshot({path:path.join(process.env.SUNPATCH_SCREENSHOTS,`${name}-bakery-${width}x${height}.png`)});
  }
  await page.evaluate(()=>window.layoutAudit.tendingFixture());
  const before=await page.evaluate(()=>window.layoutAudit.jobs()[0].dueAt);
  await kitchen.locator('[data-tend="true"]').first().tap();
  assert.ok(await page.evaluate(()=>window.layoutAudit.jobs()[0].dueAt)<before);
  await ready.tap();
  await kitchen.locator("[data-kitchen=order][data-ready=true]").first().tap();
  await page.evaluate(()=>window.layoutAudit.fillBakeryPantry());
  const inputs=await kitchen.locator("[data-kitchen=pour]").count();
  const stockBefore=await page.evaluate(()=>window.layoutAudit.cropStock("blueberry"));
  await kitchen.locator("[data-kitchen=pour]").first().tap();
  const held=await page.evaluate(()=>window.layoutAudit.prep());
  await kitchen.getByRole("button",{name:"Carrot cake",exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.layoutAudit.prep()),held);
  await kitchen.getByRole("button",{name:"Keep this batch"}).click();
  assert.deepEqual(await page.evaluate(()=>window.layoutAudit.prep()),held);
  await kitchen.getByRole("button",{name:"Carrot cake",exact:true}).click();
  await kitchen.getByRole("button",{name:"Return ingredients and switch"}).click();
  assert.equal(await page.evaluate(()=>window.layoutAudit.cropStock("blueberry")),stockBefore);
  assert.equal(await page.evaluate(()=>window.layoutAudit.prep()),null);
  await kitchen.getByRole("button",{name:"Blueberry pie",exact:true}).click();
  for(let ingredient=0;ingredient<inputs;ingredient++)await kitchen.locator("[data-kitchen=pour]").nth(ingredient).tap();
  await kitchen.locator("[data-kitchen=mix]").tap();
  await kitchen.locator("[data-kitchen=oven][data-accept=true]").first().tap();
  assert.equal(await page.evaluate(()=>window.layoutAudit.jobs().length),2);
  await inspect(page,"Served a customer, collected and loaded an oven on the same worktop",true);
  await page.evaluate(()=>window.layoutAudit.bakeryScene(true));
  await kitchen.getByRole("button",{name:"Berry celebration cake",exact:true}).click();
  assert.equal(await kitchen.locator(".kitchen-customer").count(),6);
  assert.equal(await kitchen.locator(".kitchen-oven").count(),6);
  assert.equal(await kitchen.locator("[data-kitchen=pour]").count(),7);
  await inspect(page,"Six customers, six ovens, seven ingredients",true);
  await page.evaluate(()=>window.layoutAudit.cakeAvailable(false));
  assert.equal(await kitchen.locator('[data-kitchen=recipe][data-value=pineappleCreamCake]').count(),0);
  await page.evaluate(()=>window.layoutAudit.cakeAvailable(true));
  assert.equal(await kitchen.locator('[data-kitchen=recipe][data-value=pineappleCreamCake]').count(),1);
  for(const id of Object.keys(bakery.RECIPES)){
   await kitchen.locator('[data-kitchen=recipe][data-value="'+id+'"]').click();
   assert.equal(await kitchen.locator("[data-kitchen=pour]").count(),bakery.recipeInputs(id).length);
  }
  for(const count of [2,1,0]){
   await page.evaluate(count=>window.layoutAudit.bakeryOrders(count),count);
   assert.equal(await kitchen.locator(".kitchen-customer").count(),count);
   if(count){
    const geometry=await kitchen.locator(".kitchen-customer").first().evaluate(button=>{
     const portrait=button.querySelector(".kitchen-person").getBoundingClientRect();
     const bar=button.querySelector("progress").getBoundingClientRect();
     return {width:bar.width,below:bar.top>=portrait.bottom-1};
    });
    assert.ok(geometry.below&&geometry.width<=123,JSON.stringify(geometry));
   }
   if(count===1)await screenshot(page,"bakery-one-"+width+"x"+height);
   await inspect(page,"Bakery with "+count+" customers",true);
  }
  await page.evaluate(()=>window.layoutAudit.bakeryScene(false));
  await page.evaluate(()=>window.layoutAudit.heatBakery(31000));
  assert.ok(await kitchen.locator('[data-stage="overbaked"]').first().isVisible());
  await page.evaluate(()=>window.layoutAudit.heatBakery(27000));
  assert.ok(await kitchen.locator('[data-stage="burnt"]').first().isVisible());
  await inspect(page,"Burnt trays leave the oven usable",true);
  console.log(name,width+"x"+height,"approved artwork, shortages, collect, serve, mix, bake and mature capacity");
}
async function approvedMixingJourney(page,name,width,height){
 const kitchen=page.locator("#kitchenRoom[open]");
 const button=kitchen.locator('[data-kitchen="mix"]'),bowl=button.locator("img");
 const ingredients=kitchen.locator("[data-kitchen=pour]"),accept=kitchen.locator("[data-kitchen=oven][data-accept=true]");
 const prep=()=>page.evaluate(()=>window.layoutAudit.prep());
 const read=()=>page.evaluate(()=>window.layoutAudit.jobs());
 const stock=id=>page.evaluate(id=>window.layoutAudit.mixingStock(id),id);
 const cases=[
  ["carrotCake","carrot"],["strawberryShortcake","strawberry"],["blueberryPie","berry"],
  ["cornCustard","kiwi"],["pineappleTart","chocolate"],["cornbread","vanilla"],
  ["celebrationCake","berry"],["pineappleCreamCake","vanilla"]
 ];
 await page.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.mixingFixture("carrotCake",true);window.layoutAudit.open("kitchen","carrotCake");});
 const originalBeds=await page.evaluate(()=>window.layoutAudit.mixingBeds());
 await inspect(page,"Approved Bakery pack",true);
 assert.equal(await button.isDisabled(),true);
 await assertVisibleSprite(kitchen.locator(".kitchen-rack-art"));
 await assertVisibleSprite(kitchen.locator(".kitchen-person").first());
 const faces=await kitchen.locator(".kitchen-person").evaluateAll(images=>images.map(img=>img.getAttribute("src")));
 assert.equal(new Set(faces).size,6);
 assert.ok(faces.every(url=>url.includes("/bakery-approved/customers/")));
 for(const [id,shade] of cases){
  await page.evaluate(id=>window.layoutAudit.mixingFixture(id),id);
  await kitchen.locator(`[data-kitchen=recipe][data-value="${id}"]`).tap();
  const frameNames=await page.evaluate(async id=>{
   const art=window.SunpatchBakeryArt,frames=art.frames(art.shade(id));
   await Promise.all(frames.map(url=>art.preload(url).decode()));
   return frames;
  },id);
  const initial=await stock(id),count=await ingredients.count();
  assert.equal(await button.isDisabled(),true);
  for(let index=0;index<count;index++)await ingredients.nth(index).tap();
  const staged=await stock(id),input=await prep();
  assert.deepEqual(staged,initial.map((n,index)=>n-bakery.recipeInputs(id)[index].qty));
  assert.equal(input.mixed,false);
  assert.equal(await button.isDisabled(),false);
  const before=await bowl.boundingBox();
  await bowl.evaluate(img=>{
   window.approvedMixFrames=[];
   const observe=new MutationObserver(()=>window.approvedMixFrames.push(img.getAttribute("src")));
   observe.observe(img,{attributes:true,attributeFilter:["src"]});
  });
  await button.tap();
  await kitchen.locator('[data-kitchen="mix"][data-phase="stirring"]').waitFor();
  assert.equal(await accept.count(),0);
  await button.evaluate(el=>el.click());
  assert.equal(await accept.count(),0);
  if(id==="cornCustard")await screenshot(page,`${name}-bakery-mixing-${width}x${height}`);
  await kitchen.locator('[data-kitchen="mix"][data-phase="pan"]').waitFor();
  const actual=await page.evaluate(()=>window.approvedMixFrames);
  assert.ok(frameNames.every(frame=>actual.includes(frame)),JSON.stringify({id,actual}));
  assert.ok((await bowl.getAttribute("src")).endsWith(`/bowls/${shade}.webp`));
  assert.deepEqual(await bowl.boundingBox(),before);
  assert.deepEqual(await stock(id),staged);
  assert.deepEqual((await prep()).added,input.added);
  if(id==="pineappleCreamCake"){
   await kitchen.getByRole("button",{name:"Back to the farm"}).tap();
   await page.reload();
   await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
   await page.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.open("kitchen","pineappleCreamCake");});
   assert.equal((await prep()).mixed,true);
   assert.equal(await page.evaluate(()=>window.layoutAudit.mixingBeds()),originalBeds);
  }
  await accept.first().tap();
  assert.equal((await read())[0].recipe,id);
  assert.equal(await prep(),null);
  assert.ok((await bowl.getAttribute("src")).endsWith("/bowls/empty.webp"));
 }
 const assets=await page.evaluate(async()=>{
  const art=window.SunpatchBakeryArt,manifest=await fetch(art.path+"manifest.json").then(response=>response.json());
  const files=[...Object.values(manifest.bowls),...Object.values(manifest.mixing).flat(),
   ...Object.values(manifest.pastries),...manifest.customers,manifest.coolingRack].map(file=>art.path+file.replace(/\.png$/,".webp"));
  await Promise.all(files.map(url=>art.preload(url).decode()));
  return files.length;
 });
 assert.equal(assets,36);
 await screenshot(page,`${name}-bakery-rack-${width}x${height}`);
 console.log(name,width+"x"+height,"eight recipes, six three-frame animations, 36 sprites, charged ingredients once and restored a mixed batch");
}

async function bakeryRackJourney(page,name,width,height){
 const ids=await page.evaluate(()=>{
  window.layoutAudit.open("kitchen","carrotCake");
  return window.layoutAudit.stockedBakeryRack();
 });
 const kitchen=page.locator("#kitchenRoom[open]"),rack=kitchen.locator(".kitchen-shelf");
 await assertVisibleSprite(kitchen.locator(".kitchen-rack-art"));
 const cards=rack.locator(".kitchen-stock");
 assert.equal(await cards.count(),ids.length);
 assert.equal(await rack.evaluate(node=>node.scrollWidth>node.clientWidth),true,"Stocked rack swipes horizontally");
 for(const end of [false,true,false]){
  const visible=await rack.evaluate(async (node,end)=>{
   node.scrollLeft=end?node.scrollWidth:0;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const art=node.parentElement.querySelector(".kitchen-rack-art"),bounds=node.getBoundingClientRect();
   const artBounds=art.getBoundingClientRect();
   const cards=[...node.querySelectorAll(".kitchen-stock")].filter(card=>{
    const rect=card.getBoundingClientRect();
    return rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
   });
   // Enable hit testing on the decorative art temporarily, so an image painted
   // over a product cannot pass merely because it normally ignores pointer events.
   const previous=art.style.pointerEvents;
   art.style.pointerEvents="auto";
   try{
    return await Promise.all(cards.map(async card=>{
     const img=card.querySelector("img");
     await img.decode();
     const rect=img.getBoundingClientRect();
     const x=(Math.max(rect.left,artBounds.left)+Math.min(rect.right,artBounds.right))/2;
     const y=(Math.max(rect.top,artBounds.top)+Math.min(rect.bottom,artBounds.bottom))/2;
     return {id:card.dataset.value,badge:card.querySelector("b").textContent,
      width:rect.width,overlap:rect.right>artBounds.left&&rect.left<artBounds.right&&rect.bottom>artBounds.top&&rect.top<artBounds.bottom,
      foreground:document.elementFromPoint(x,y)?.closest(".kitchen-stock")===card};
    }));
   }finally{art.style.pointerEvents=previous;}
  },end);
  assert.ok(visible.length>=2,"Multiple full-size products should be visible");
  for(const item of visible){
   assert.ok(item.overlap&&item.foreground,item.id+" must paint in front of cooling rack artwork");
   assert.ok(item.width>=40,item.id+" should not be reduced to a tiny icon");
   assert.equal(item.badge,"×"+(ids.indexOf(item.id)+1));
  }
  assert.ok(visible.some(item=>item.id===ids.at(end?-1:0)),"Both ends of the rack are accessible");
  await screenshot(page,`${name}-cooling-rack-${width}x${height}-${end?"end":"start"}`);
 }
 console.log(name,width+"x"+height,"17 stocked products; rack layering, sprite size, counts and swipe passed");
}

async function bakeryFallbackJourney(page,name){
 const kitchen=page.locator("#kitchenRoom[open]");
 const oven=kitchen.locator('[data-kitchen="oven"][data-accept="true"]');
 await page.evaluate(()=>{
  window.layoutAudit.mixingFixture("carrotCake",true);
  window.layoutAudit.open("kitchen","carrotCake");
  window.layoutAudit.fillOvensForMixing();
 });
 const rack=kitchen.locator(".kitchen-rack-art");
 await page.waitForFunction(()=>document.querySelector(".kitchen-rack-art")?.getAttribute("src").endsWith("/rack.webp"));
 await rack.evaluate(img=>img.decode());
 const ingredients=kitchen.locator('[data-kitchen="pour"]');
 for(let index=0;index<await ingredients.count();index++)await ingredients.nth(index).tap();
 await kitchen.locator('[data-kitchen="mix"]').tap();
 await kitchen.locator('[data-kitchen="mix"][data-phase="pan"]').waitFor();
 assert.equal(await oven.count(),0);
 assert.equal(await page.evaluate(()=>window.layoutAudit.prep().mixed),true);
 await page.evaluate(()=>window.layoutAudit.heatBakery(20000));
 await kitchen.locator('[data-stage="ready"],[data-stage="held-warm"]').first().tap();
 await oven.first().tap();
 assert.equal(await page.evaluate(()=>window.layoutAudit.prep()),null);
 assert.equal(await page.locator("#fatal").isVisible(),false);
 console.log(name,"optional tray and animation 404s recovered, full ovens preserved batter until one was free");
}

async function assertVisibleSprite(locator) {
  await locator.waitFor();
  assert.ok(await locator.evaluate(async img=>{
    await img.decode();
    return img.naturalWidth>0&&img.src.includes("/sprites/bakery-approved/");
  }));
}

async function screenshot(page,label){
  if(!process.env.SUNPATCH_SCREENSHOTS)return;
  await fs.promises.mkdir(process.env.SUNPATCH_SCREENSHOTS,{recursive:true});
  await page.evaluate(()=>Promise.all([...document.querySelectorAll("dialog[open] img")].map(img=>img.decode().catch(()=>{}))));
  await page.screenshot({path:path.join(process.env.SUNPATCH_SCREENSHOTS,label+".png")});
}
async function consolidatedOffice(page){
  const open=(kind,id)=>page.evaluate(([kind,id])=>window.layoutAudit.open(kind,id),[kind,id]);
  const office=page.locator(".operations-dialog[open]");
  const menu=office.locator(".office-menu");
  await page.evaluate(()=>window.layoutAudit.fieldFixture());
  for(let field=0;field<8;field++){
   await open("operations","workplace");await office.getByRole("button",{name:"Close farm office"}).click();
   await page.evaluate(field=>window.layoutAudit.field(field),field);
   await page.locator("#fieldStaffBtn").click();
   assert.match(await office.locator("#operationsTitle").innerText(),new RegExp(rules.FIELDS[field].shortName));
   assert.equal(await menu.getAttribute("open"),null);
   const crops=office.locator("[data-op=field-planter]");
   assert.ok(await crops.isVisible());
   assert.equal(await crops.getAttribute("data-value"),String(field));
   if(field===7){
    assert.equal(await crops.innerText(),"Hire planter");
    await crops.click();
    await page.locator("#hirePlanterBtn").waitFor();
    await page.locator("#closePlanter").click();
    await office.getByRole("heading",{name:rules.FIELDS[field].shortName+" management"}).waitFor();
   }
   const bounds=await crops.boundingBox(),window=await office.boundingBox();
   const header=await office.locator("header").boundingBox();
   assert.ok(bounds.y>=header.y+header.height-1&&bounds.y+bounds.height<=window.y+window.height);
   if(field===0)await screenshot(page,"02-field-collapsed");
   for(const key of await office.locator(".person-card[data-item]").evaluateAll(nodes=>nodes.map(node=>node.dataset.item)))
    assert.ok(key.endsWith(":"+field),key);
   if(field===3){
    await screenshot(page,"01-field");
    await crops.click();
    const first=page.locator("#planterCrops [data-planter-crop][aria-pressed=false]").first();
    const chosen=await first.getAttribute("data-planter-crop");
    await first.click();
    await page.locator("#assignPlanterBtn").click();
    assert.ok(await page.evaluate(([field,chosen])=>window.layoutAudit.plan(field).includes(chosen),[field,chosen]));
    await page.locator("#closePlanter").click();
    await office.getByRole("heading",{name:"Willowbank management"}).waitFor();
    await menu.locator("summary").click();
    await screenshot(page,"03-field-expanded");
    await menu.locator("summary").click();
    assert.match(await office.locator("#operationsTitle").innerText(),/Willowbank/);
   }
  }
  await open("operations","overview");await screenshot(page,"04-today");
  await menu.locator("summary").click();
  for(const key of ["overview","workforce","fields","neighborhood","finance","contracts"]){
   const destination=menu.locator('.management-sections [data-value="'+key+'"]');
   await destination.click();
   assert.equal(await destination.getAttribute("aria-pressed"),"true");
  }
  await office.getByRole("button",{name:"People",exact:true}).click();
  const details=office.getByText("Employee details",{exact:true}).first();
  assert.equal(await details.locator("..").getAttribute("open"),null);
  await menu.locator("summary").click();
  await screenshot(page,"05-people");
  await details.click();
  assert.ok(await details.locator("..").getAttribute("open")!==null);
  await page.evaluate(()=>window.layoutAudit.prepareLocalRental());
  await open("operations","rental");
  assert.equal(await office.locator("[data-op=rent-tractor]").count(),5);
  await screenshot(page,"06-rental");
  await office.getByRole("button",{name:"Rent for 8 hours",exact:true}).click();
  await office.getByRole("button",{name:"Close farm office"}).click();
  const rental=page.locator(".tractor-rental-alert[open]");
  await open("kitchen");
  await page.evaluate(()=>window.layoutAudit.warnRental());
  assert.equal(await rental.count(),0);
  await page.locator("#kitchenRoom [data-kitchen=exit]").click();
  await page.evaluate(()=>window.layoutAudit.warnRental());
  await rental.getByRole("heading",{name:"Tractor rental ending soon"}).waitFor();
  await screenshot(page,"07-warning");
  await rental.getByRole("button",{name:"Extend rental"}).click();
  await office.getByRole("button",{name:"Extend by 12 hours"}).click();
  await office.getByRole("button",{name:"Close farm office"}).click();
  await page.evaluate(()=>window.layoutAudit.expiryRental());
  await rental.getByRole("heading",{name:"Tractor rental expired"}).waitFor();
  await rental.getByRole("button",{name:"Dismiss"}).click();
  await page.evaluate(()=>window.layoutAudit.expiryRental());
  assert.equal(await rental.count(),0);
  console.log("Eight scoped fields, crop save/return, office disclosure, compact employee cards and rental notifications");
}

async function juiceryArtworkJourney(page,name,width,height){
  const open=()=>page.evaluate(()=>window.layoutAudit.open("juicery","press"));
  const state=()=>page.evaluate(()=>window.layoutAudit.juiceryState());
  await page.evaluate(()=>window.layoutAudit.juiceryFixture());
  await open();
  const dialog=page.locator(".juice-dialog[open]");
  await dialog.getByRole("button",{name:"Carrot juice",exact:true}).tap();
  await dialog.getByRole("button",{name:"Premium",exact:true}).tap();
  const before=await state();
  assert.equal(before.beds,48);
  assert.equal(before.quote.reason,"");
  const start=Date.now();
  await dialog.getByRole("button",{name:"Play batch",exact:true}).tap();
  const active=page.locator(".juice-dialog.artisan-playing[open]");
  assert.equal(await active.getByRole("navigation",{name:"Juicery sections"}).isVisible(),false);
  const canvas=active.locator(".artisan-glasses canvas");
  assert.equal(await active.locator(".artisan-worktable").count(),0,"The matte background already includes its worktable");
  await active.evaluate(async dialog=>{
   const scene=new Image();
   const value=getComputedStyle(dialog).getPropertyValue("--artisan-workshop-image").trim();
   if(!value.includes("/juicery-matte/scene/shop-background.webp"))throw Error("Wrong workshop asset");
   scene.src=value.slice(5,-2);
   await scene.decode();
   if(scene.naturalWidth!==1536||scene.naturalHeight!==1024)throw Error("Unexpected matte workshop dimensions");
  });
  await active.locator('.artisan-glasses[data-matte-artwork="ready"]').waitFor({timeout:20000});
  await canvas.waitFor();
  const ready=Date.now()-start;
  const check=async()=>{
   await inspect(page,"Immersive Juicery");
   assert.ok(await active.evaluate(node=>{
    const area=node.querySelector(".juice-content"),bounds=node.getBoundingClientRect();
    const controls=[...node.querySelectorAll(".artisan-vessel,.artisan-game-actions > button,.artisan-game-actions summary")];
    return Math.abs(bounds.height-visualViewport.height)<=1&&Math.abs(bounds.width-visualViewport.width)<=1&&
     area.scrollHeight-area.clientHeight<=2&&controls.every(el=>{
      const box=el.getBoundingClientRect();
      return box.width>=36&&box.height>=36&&box.left>=bounds.left&&box.right<=bounds.right&&box.top>=bounds.top&&box.bottom<=bounds.bottom;
     });
   }));
  };
  await check();
  const began=await state();
  assert.equal(before.available-began.available,began.run.committed);
  assert.equal(before.coins-began.coins,before.quote.fee);
  await active.getByRole("button",{name:"Show symbols",exact:true}).tap();
  await active.getByRole("button",{name:"Hide symbols",exact:true}).tap();
  const details=active.locator(".artisan-game-actions details");
  await details.locator("summary").tap();
  assert.ok(await details.getByRole("button",{name:/Salvage/}).isVisible());
  await details.locator("summary").tap();
  await active.getByRole("button",{name:/Hint/}).tap();
  assert.equal((await state()).run.hint,began.run.hint-1);
  async function pour(){
   const [from,to]=await page.evaluate(()=>window.layoutAudit.juiceryMove());
   await active.locator(`[data-tank="${from}"]`).tap();
   assert.equal(await active.locator(`[data-tank="${from}"]`).getAttribute("aria-pressed"),"true");
   await active.locator(`[data-tank="${to}"]`).tap();
   await page.waitForFunction(()=>!document.querySelector('.artisan-workshop[data-frozen="true"]'));
  }
  await pour();
  let partial=await state();
  assert.equal(partial.run.turns,1);
  assert.equal(partial.finished,before.finished);
  while(partial.run?.solution.length>1&&!partial.run.tanks.some(t=>t.length===partial.run.capacity&&t.every(n=>n===t[0]))){
   await pour();partial=await state();
  }
  assert.ok(partial.run?.turns);
  await screenshot(page,`${name}-juicery-art-${width}x${height}`);
  await active.getByRole("button",{name:"Close Juicery"}).tap();
  await page.reload();
  await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
  await page.evaluate(()=>window.layoutAudit.pause());
  await open();
  await active.waitFor();
  const restored=await state();
  assert.deepEqual(restored.run.tanks,partial.run.tanks);
  assert.equal(restored.run.turns,partial.run.turns);
  assert.equal(restored.available,partial.available);
  let next=restored;
  for(let move=0;next.run&&move<30;move++){
   await pour();next=await state();
  }
  await dialog.getByRole("button",{name:"Replay",exact:true}).waitFor();
  assert.equal(next.run,null);
  assert.equal(next.finished,before.finished+began.run.committed);
  assert.equal(next.available,began.available);
  await page.reload();
  await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
  assert.equal((await state()).finished,next.finished);
  console.log(name,width+"x"+height,"artwork and bottle canvas ready in",ready+"ms;","touch pours, symbols, hint, batch options, reload and inventory passed");
}

async function confectioneryJourneys(page,name,width,height){
  const open=()=>page.evaluate(()=>window.layoutAudit.open("station","chocolateFactory"));
  await page.evaluate(()=>window.layoutAudit.confectioneryInstall());
  await open();
  const room=page.locator(".confectionery-playing[open]"),canvas=room.locator("canvas");
  await canvas.waitFor();
  await room.locator('[data-artwork="ready"]').waitFor({timeout:20000});
  const decoded=await page.evaluate(async()=>{
    const {sprites,scene}=await window.SunpatchConfectioneryArt.load();
    return {products:Object.values(sprites).flat().filter(entry=>entry.image.complete&&entry.image.naturalWidth===entry.width).length,
     scene:Object.values(scene).every(entry=>entry.image.complete&&entry.image.naturalWidth===entry.width)};
  });
  assert.deepEqual(decoded,{products:40,scene:true});
  const read=()=>page.evaluate(()=>window.layoutAudit.confectionery());
  const before=await read();
  assert.equal(before.beds,48);
  const options=room.getByRole("button",{name:"Factory options",exact:true});
  assert.equal(await room.getByRole("button",{name:"Batch production"}).isVisible(),false);
  await inspect(page,"Confectionery board");
  const geometry=await room.evaluate(dialog=>{
   const area=dialog.querySelector(".inventory-scroll"),table=dialog.querySelector("canvas").getBoundingClientRect();
   const within=[...area.querySelectorAll("button:not([hidden])")].filter(button=>button.getClientRects().length).every(button=>{
    const rect=button.getBoundingClientRect(),bounds=area.getBoundingClientRect();
    return rect.top>=bounds.top-1&&rect.bottom<=bounds.bottom+1&&rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
   });
   return {within,horizontal:area.scrollWidth-area.clientWidth,vertical:area.scrollHeight-area.clientHeight,w:table.width,h:table.height};
  });
  assert.ok(geometry.within&&geometry.horizontal<=2&&geometry.vertical<=2&&geometry.w>205&&geometry.h>Math.min(250,height*.5),JSON.stringify(geometry));
  if(height>width&&width>=768)assert.ok(geometry.w*.94/width>=.85&&geometry.w*.94/width<=.95);
  await room.getByRole("button",{name:"Prepare 8 pieces"}).tap();
  assert.equal((await read()).remaining,8);
  assert.equal((await read()).sugar,before.sugar-2);
  const aim=async()=>{
    const p=await page.evaluate(()=>window.SunpatchConfectioneryArt.canvasProject(.5,.13));
    const box=await canvas.boundingBox();
    await canvas.tap({position:{x:box.width*p.x,y:box.height*p.y}});
  };
  await aim();
  await page.waitForFunction(()=>window.layoutAudit.confectionery().pieces.length===1&&
   window.layoutAudit.confectionery().pieces.every(p=>!p.vx&&!p.vy),null,{timeout:9000});
  await aim();
  await page.waitForFunction(()=>window.layoutAudit.confectionery().earned>0,null,{timeout:6000});
  const after=await read();
  assert.equal(after.sugar,before.sugar-2);
  assert.equal(after.remaining,6);
  const pantry=after.pantry-before.pantry,market=after.market-before.market;
  assert.equal(pantry+market,1);
  assert.equal(await room.locator(".confection-totals").textContent(),`Session 1 · Pantry ${pantry} · Market ${market}`);
  // Pack two tall goods with one mode activation, tapping their upper visible art.
  const packPieces=await page.evaluate(()=>window.layoutAudit.confectioneryPackingFixture());
  await room.getByRole("button",{name:"Pack away sweets"}).tap();
  const packBefore=await read();
  for(const piece of packPieces){
   const hit=await page.evaluate(async p=>{
    const art=window.SunpatchConfectioneryArt,assets=await art.prepare(),canvas=document.querySelector(".confectionery-playing canvas");
    const {W,H,RADII}=window.SunpatchConfectionery,r=canvas.getBoundingClientRect();
    const sprite=art.spriteGeometry(assets.sprites[p.family][p.level],p.x/W,p.y/H,RADII[p.level]/W,r.width,r.height,0,true,H/W);
    return {x:sprite.hit.x+sprite.hit.width/2,y:sprite.hit.y+8};
   },piece);
   await canvas.tap({position:hit});
   await page.waitForFunction(id=>!window.layoutAudit.confectionery().pieces.some(p=>p.id===id),piece.id);
   assert.equal(await room.getByRole("button",{name:"Finish packing"}).getAttribute("aria-pressed"),"true");
  }
  const packAfter=await read();
  assert.equal(packAfter.pieces.length,packBefore.pieces.length-2);
  for(const key of ["shots","earned","pantry","market","remaining","sugar"])assert.equal(packAfter[key],packBefore[key]);
  await room.getByRole("button",{name:"Finish packing"}).tap();
  await page.evaluate(()=>window.layoutAudit.confectioneryReview());
  await canvas.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await screenshot(page,`${name}-confectionery-${width}x${height}`);
  await page.evaluate(()=>window.layoutAudit.confectioneryReview(true));
  await room.getByRole("button",{name:"Close work station"}).click();
  await page.reload();
  await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
  await page.evaluate(()=>window.layoutAudit.pause());
  await open();
  assert.equal((await read()).remaining,6);
  assert.ok((await read()).pieces.some(p=>p.level===1));
  assert.equal((await read()).pantry,after.pantry);
  assert.equal((await read()).market,after.market);
  await room.locator('[data-artwork="ready"]').waitFor();
  const launchPoint=await page.evaluate(()=>window.SunpatchConfectioneryArt.canvasProject(.28,.956));
  const box=await canvas.boundingBox();
  await canvas.tap({position:{x:box.width*launchPoint.x,y:box.height*launchPoint.y}});
  const shot=(await read()).pieces.at(-1);
  assert.ok(shot.level===0&&Math.abs(shot.x/420-.28)<.02&&shot.vy<0,JSON.stringify(shot));
  await options.click();
  await room.getByRole("button",{name:"Batch production"}).click();
  const station=page.locator(".production-room[open]");
  await station.getByRole("button",{name:"Take over"}).waitFor();
  assert.ok(await station.getByRole("button",{name:"Dark chocolate",exact:true}).isVisible());
  await station.getByRole("button",{name:"Merge table"}).click();
  assert.equal((await read()).remaining,5);
  await room.getByRole("button",{name:"Close work station"}).click();
  await page.evaluate(()=>{
   window.layoutAudit.confectioneryMarket();
   window.layoutAudit.open("market","orders");
   window.layoutAudit.resume();
  });
  await page.waitForTimeout(700);
  assert.equal(await page.locator("#fatal").isVisible(),false);
  console.log(name,width+"x"+height,"40 decoded sweets, no-scroll touch merge, stock deposits, save/reload, dark chocolate and market");
}

async function artisanJourney(page,name,width,height){
 const open=(kind,id)=>page.evaluate(([kind,id])=>window.layoutAudit.open(kind,id),[kind,id]);
 const transcript=()=>page.evaluate(()=>window.layoutAudit.artisan());
 await page.evaluate(()=>{
  window.layoutAudit.pause();window.layoutAudit.mixingFixture("carrotCake",true);
 });
 await open("kitchen","carrotCake");
 const bakeryRoom=page.locator("#kitchenRoom[open]");
 for(const ingredient of await bakeryRoom.locator("[data-kitchen=pour]").all())await ingredient.tap();
 await bakeryRoom.locator("[data-kitchen=mix]").tap();
 await bakeryRoom.locator("[data-kitchen=oven][data-accept=true]").first().tap();
 await page.evaluate(()=>window.layoutAudit.finishCurrentBake());
 await bakeryRoom.locator("[data-kitchen=oven][data-stage=ready]").first().tap();
 assert.equal((await transcript()).professions.bakery.xp,100);
 assert.ok((await transcript()).lots.baked["carrotCake:signature:standard"]);

 await page.evaluate(()=>window.layoutAudit.juiceryFixture());
 await open("juicery","press");
 const juice=page.locator(".juice-dialog[open]");
 await juice.getByRole("button",{name:"Carrot juice",exact:true}).tap();
 await juice.getByRole("button",{name:"Routine",exact:true}).tap();
 await juice.locator('[data-press="start"]').tap();
 const active=page.locator(".juice-dialog.artisan-playing[open]");
 await active.locator("[data-tank]").first().waitFor();
 for(let n=0;n<30&&await active.isVisible();n++){
  const move=await page.evaluate(()=>window.layoutAudit.juiceryState().run&&window.layoutAudit.juiceryMove());
  if(!move)break;
  await active.locator(`[data-tank="${move[0]}"]`).tap();
  await active.locator(`[data-tank="${move[1]}"]`).tap();
  await page.waitForFunction(()=>!document.querySelector('.artisan-workshop[data-frozen="true"]'));
 }
 await juice.getByRole("button",{name:"Replay",exact:true}).waitFor();
 assert.equal((await transcript()).professions.juicery.xp,75);

 await page.evaluate(()=>window.layoutAudit.confectioneryInstall());
 await open("station","chocolateFactory");
 const confection=page.locator(".confectionery-playing[open]"),canvas=confection.locator("canvas");
 await confection.locator('[data-artwork="ready"]').waitFor({timeout:20000});
 await confection.getByRole("button",{name:"Prepare 8 pieces"}).tap();
 const aim=async()=>{
  const p=await page.evaluate(()=>window.SunpatchConfectioneryArt.canvasProject(.5,.13));
  const box=await canvas.boundingBox();
  await canvas.tap({position:{x:box.width*p.x,y:box.height*p.y}});
 };
 await aim();
 await page.waitForFunction(()=>window.layoutAudit.confectionery().pieces.length===1&&window.layoutAudit.confectionery().pieces.every(p=>!p.vx&&!p.vy));
 await aim();
 await page.waitForFunction(()=>window.layoutAudit.artisan().professions.confectionery?.products===1);
 assert.equal((await transcript()).professions.confectionery.xp,0);
 await confection.getByRole("button",{name:"Close work station"}).tap();
 await confection.waitFor({state:"hidden"});
 await page.evaluate(()=>new Promise(requestAnimationFrame));

 await open("station","sugarworks");
 const sugar=page.locator(".production-room[open]");
 await sugar.getByRole("button",{name:"Play a batch"}).tap();
 const board=sugar.locator(".sugar-sand");
 const sequence=require("../sunpatch-sand-solutions.json")["crescent-moon"][0];
 for(const id of sequence){
  await board.locator(`[data-bin="${id}"]`).tap();
  await page.waitForFunction(()=>document.querySelector(".production-room .sugar-sand")?.dataset.state!=="running");
 }
 await sugar.getByRole("heading",{name:"Crescent Moon complete!"}).waitFor();
 await page.evaluate(()=>window.layoutAudit.resume());
 await page.waitForFunction(()=>window.layoutAudit.artisan().professions.sugarworks?.xp===100);
 await page.evaluate(()=>window.layoutAudit.pause());
 await open("home","house");
 await page.getByRole("button",{name:"Artisan Mastery",exact:true}).tap();
 const profile=page.getByRole("dialog",{name:"Artisan Mastery"});
 await profile.getByText("275 total XP",{exact:false}).waitFor();
 await profile.locator('details[data-profession="bakery"] summary').tap();
 await profile.getByText("1 manual completion · 2 handcrafted goods").waitFor();
 await screenshot(page,`${name}-artisan-profile-${width}x${height}`);
 await profile.getByRole("button",{name:"Back",exact:true}).tap();
 await page.getByRole("dialog",{name:/Farmhouse/}).waitFor();

 const before=await transcript();
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await page.evaluate(()=>window.layoutAudit.pause());
 assert.deepEqual(await transcript(),before);
 await open("operations","overview");
 await page.getByRole("button",{name:"Artisan Mastery",exact:true}).tap();
 assert.ok(await profile.isVisible());
 console.log(name,width+"x"+height,"Bakery, Juicery, Confectionery and Sugarworks gameplay, both profile entries and reload");
}

async function recruitmentJourney(browser){
 const context=await browser.newContext({hasTouch:true,viewport:{width:1194,height:834}});
 try{
  await routeAssets(context);
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url);
  await page.locator("#loading").waitFor({state:"hidden"});
  assert.deepEqual(await page.evaluate(()=>window.layoutAudit.starter()),{coins:12,beds:1});
  await recruitFromGaps(page);
  assert.deepEqual(errors,[]);
  console.log("Touch recruitment passed in both iPad orientations");
 }finally{await context.close();}
}
async function recruitFromGaps(page){
 const office=page.locator(".operations-dialog[open]");
 const action=(op,id)=>office.locator('[data-op="'+op+'"][data-value^="'+id+'"]:visible').first();
 await page.evaluate(()=>window.layoutAudit.open("operations","gaps"));
 await action("alert","gap|market|").tap();
 const hire=action("recruit","market|0|");
 assert.ok(await hire.isDisabled());
 assert.match(await office.innerText(),/363 gold\s+short/);
 assert.equal(await office.locator("#operationsTitle").innerText(),"Staff this shift");
 await page.evaluate(()=>window.layoutAudit.developmentFunds(1000));
 assert.ok((await hire.boundingBox()).height>=44);
 await hire.tap();
 assert.equal(await office.locator("#operationsTitle").innerText(),"Vacancies");
 assert.equal(await action("alert","gap|market|").count(),0);
 await page.setViewportSize({width:834,height:1194});
 await page.evaluate(()=>window.layoutAudit.recruitmentFixture(false));
 await action("alert","gap|field:0|").tap();
 assert.match(await office.innerText(),/Needs housing quality 2/);
 await page.evaluate(()=>window.layoutAudit.recruitmentFixture(true));
 await action("recruit","field:0|1|meadow").tap();
 assert.equal(await action("alert","gap|field:0|").count(),0);
 await action("alert","gap|field:1|").tap();
 await action("recruit","field:1|0|").tap();
 await action("agency-quick","field:2|").tap();
 await action("recruit","field:2|0|").tap();
 assert.equal(await office.locator("#operationsTitle").innerText(),"Vacancies");
 assert.equal(await action("recruit","field:2|0|").count(),0);
 assert.equal(await office.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
}

async function freshFarmJourney(browser,name){
 for(const [managed,fault] of [[false,false],[false,true],[true,true]]){
  const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
  try{
   await routeAssets(context);
   let blocked=false;
   if(fault)await context.route("**/sprites/estate-icons/chocolate.svg",route=>{
    blocked=true;
    return route.fulfill({status:404});
   });
   const page=await context.newPage(),errors=[],failed=[],warnings=[];
   page.on("pageerror",error=>errors.push(String(error)));
   page.on("response",response=>{if(response.status()>=400)failed.push(new URL(response.url()).pathname);});
   page.on("console",message=>{
    if(message.type()==="warning")warnings.push(message.text());
    if(!fault&&message.type()==="error")errors.push(message.text());
   });
   if(managed){
    await context.route(origin+"/fresh",route=>route.fulfill({contentType:"text/html",body:`<script>
     window.events=[];
     window.addEventListener("message",e=>{if(e.origin===location.origin&&e.source===document.querySelector("iframe")?.contentWindow)window.events.push(e.data.type)});
     function launch(frame){frame.contentWindow.postMessage({type:"AVO_FARM_LOAD_SAVE",run:"first",text:null,canvas:true},location.origin);}
     </script><iframe title="Farm" src="${url}?managed=1" onload="launch(this)" style="width:100%;height:750px"></iframe>`}));
   }
   const start=Date.now();
   await page.goto(managed?origin+"/fresh":url);
   const game=managed?page.frameLocator("iframe"):page;
   await game.locator("#loading").waitFor({state:"hidden",timeout:25000});
   assert.equal(await game.locator("#fatal").isVisible(),false,await game.locator("#renderTrace").textContent());
   assert.ok(await game.locator("#stage canvas").first().isVisible());
   const starting=await game.locator("#stage").evaluate(()=>window.layoutAudit.starter());
   assert.deepEqual(starting,{coins:12,beds:1});
   assert.equal(blocked,fault);
   assert.equal(warnings.some(text=>text.includes("optional artwork unavailable: estate-resource-chocolate")),fault);
   assert.deepEqual(failed,fault?["/games/sunpatch-simple/sprites/estate-icons/chocolate.svg"]:[]);
   assert.deepEqual(errors,[]);
   if(managed){
    await page.waitForFunction(()=>window.events.includes("AVO_FARM_RENDER_READY"));
    assert.equal(await page.evaluate(()=>localStorage.getItem("avolog-sunpatch-simple-guest-v1")),null);
   }
   console.log(name,managed?"fresh managed iframe":"fresh guest","rendered in",Date.now()-start+"ms"+(fault?" with one nonessential 404":" without failed requests"));
  }finally{await context.close();}
 }
}

async function estateIntegrationJourney(page,name,width,height){
 const check=()=>page.evaluate(()=>window.layoutAudit.confectionerySite());
 await page.evaluate(()=>{window.layoutAudit.confectioneryInstall();window.layoutAudit.dismissEstateBriefing();window.layoutAudit.resume();});
 await page.locator("#estateFieldBtn7").tap();
 await page.waitForFunction(()=>window.layoutAudit.confectionerySite().texture==="approved-confectionery-shop");
 const site=await check();
 assert.ok(site.route&&site.blocked&&!site.entranceBlocked,JSON.stringify(site));
 assert.ok(site.x>0&&site.x<width&&site.y>0&&site.y<height,JSON.stringify(site));
 await screenshot(page,`${name}-sunset-ridge-shop-${width}x${height}`);
 await page.touchscreen.tap(site.x,site.y);
 const room=page.locator(".confectionery-playing[open]");
 await room.waitFor();
 assert.ok((await check()).atEntrance);
 const decoded=await page.evaluate(async()=>{
  window.layoutAuditApprovedDraws=new Set();
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...params){
   if(image?.src?.includes("/confectionery-v3/approved/"))window.layoutAuditApprovedDraws.add(image.src);
   return draw.call(this,image,...params);
  };
  const {sprites}=await window.SunpatchConfectioneryArt.load();
  return Object.values(sprites).flat().filter(item=>item.file.startsWith("approved/")&&item.image.complete&&item.image.naturalWidth===item.width).length;
 });
 assert.equal(decoded,7);
 for(const index of [0,1]){
  await page.evaluate(i=>window.layoutAudit.confectioneryApprovedScene(i),index);
  await page.waitForFunction(count=>window.layoutAuditApprovedDraws.size>=count,index===0?4:7);
  await screenshot(page,`${name}-approved-pack-${index+1}-${width}x${height}`);
 }
 await page.evaluate(()=>window.layoutAudit.confectioneryApprovedScene(-1));
 await room.getByRole("button",{name:"Close work station"}).tap();
 // Reuse the existing browser journey to check deposits and board persistence.
 await confectioneryJourneys(page,name,width,height);
 const read=()=>page.evaluate(()=>window.layoutAudit.juiceryManagement());
 await page.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.open("juicery","press");});
 const juice=page.locator(".juice-dialog[open]");
 await juice.getByRole("button",{name:"Staff & shifts",exact:true}).tap();
 const office=page.locator(".operations-dialog[open]");
 assert.equal(await office.locator("#operationsTitle").textContent(),"Juicery management");
 if(!(await read()).operator){
  await office.locator('button[data-op="recruit"][data-value^="bakery:juiceOperator|"]').filter({hasText:/Hire regular staff/}).first().waitFor();
  await office.locator('button[data-op="recruit"][data-value^="bakery:juiceOperator|"]:enabled').first().tap();
  assert.ok((await read()).operator);
 }
 const operator=office.locator('article.person-card[data-item="bakery:juiceOperator"]');
 await operator.getByText("Employee details",{exact:true}).tap();
 await operator.getByText("Training & overtime",{exact:true}).tap();
 await operator.getByText("Role skills & cross-department training",{exact:true}).tap();
 await operator.locator('button[data-op="role-train"]:enabled').first().tap();
 assert.equal((await read()).training,1);
 await office.getByRole("button",{name:"← Back",exact:true}).tap();
 await juice.getByRole("button",{name:"Production",exact:true}).tap();
 await juice.locator('[data-input="assignment"]').selectOption("strawberryJuice");
 assert.equal((await read()).assignment,"strawberryJuice");
 await juice.getByRole("button",{name:"Building upgrades",exact:true}).tap();
 const before=await read();
 assert.ok(before.upgrade?.ok);
 assert.match(await juice.locator(".juice-view").innerText(),/Staff bottles per single-fruit run/);
 await page.evaluate(()=>window.layoutAudit.setJuiceryTestFunds(0));
 assert.ok(await juice.getByRole("button",{name:/^Upgrade to /}).isDisabled());
 assert.match(await juice.locator(".juice-view").innerText(),/gold\s+short/);
 await page.evaluate(coins=>window.layoutAudit.setJuiceryTestFunds(coins),before.coins);
 await screenshot(page,`${name}-juicery-upgrades-${width}x${height}`);
 await juice.getByRole("button",{name:/^Upgrade to /}).tap();
 const after=await read();
 assert.equal(after.tier,before.tier+1);
 assert.equal(before.coins-after.coins,before.upgrade.next.price);
 assert.deepEqual(after.intake,before.intake);
 assert.deepEqual(after.finished,before.finished);
 assert.ok(after.operator);
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 assert.equal((await read()).tier,after.tier);
 assert.ok((await read()).operator);
 assert.equal((await read()).training,1);
 assert.equal((await read()).assignment,"strawberryJuice");
 console.log(name,width+"x"+height,"Sunset Ridge entrance, seven approved pieces, Juicery hire, training, assignment, upgrade and reload passed");
}

async function sugarworksJourney(page,name,width,height){
 const route=require("../sunpatch-sand-solutions.json")["crescent-moon"][0];
 const read=()=>page.evaluate(()=>window.layoutAudit.sugarworksState());
 const room=page.locator(".production-room");
 const start=room.getByRole("button",{name:"Play a batch"});
 const board=room.locator(".sugar-sand");
 const select=id=>board.locator('[data-bin="'+id+'"]').tap();
 const settled=()=>page.waitForFunction(()=>document.querySelector(".production-room .sugar-sand")?.dataset.state!=="running");
 const full=room.getByRole("button",{name:"Full-screen gameplay"});
 const exit=room.getByRole("button",{name:"Exit full screen"});
 const sandTab=room.getByRole("button",{name:"Sand pour"});
 async function enterFromMap(isImmersive=false){
  await page.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.dismissEstateBriefing();window.layoutAudit.field(6);});
  const {x,y,hit}=await page.evaluate(()=>window.layoutAudit.sugarworksMapPoint());
  assert.equal(hit,"sugarworks");
  assert.ok(x>=0&&y>=0&&x<width&&y<height,JSON.stringify({x,y,width,height}));
  await page.touchscreen.tap(x,y);
  await (isImmersive?exit:full).waitFor();
  assert.equal(await room.locator("[data-production=work-view]").getAttribute("aria-pressed"),"true");
 }
 async function fits(immersive=false){
  const result=await room.evaluate((node,immersive)=>{
   const scroller=node.querySelector(".inventory-scroll"),view=visualViewport;
   const targets=[".sugar-immersive-toggle",".sugar-sand canvas","#belt","#queue",
    ...node.querySelectorAll("#queue button:not([hidden])")];
   if(!immersive)targets.push(".sunpatch-dialog-bar",".station-actions");
   const clipped=targets.filter(target=>{
    const element=typeof target==="string"?node.querySelector(target):target;
    const rect=element.getBoundingClientRect();
    const bounds=scroller.getBoundingClientRect();
    const pieces=scroller.contains(element);
    return rect.top<view.offsetTop-1||rect.bottom>view.offsetTop+view.height+1||
      rect.left<view.offsetLeft-1||rect.right>view.offsetLeft+view.width+1||
      pieces&&rect.bottom>bounds.bottom+1;
   }).map(target=>typeof target==="string"?target:target.dataset.bin);
   return {overflow:Math.max(0,scroller.scrollHeight-scroller.clientHeight),clipped};
  },immersive);
  assert.deepEqual(result,{overflow:0,clipped:[]});
 }
 async function visualPolish(immersive=false){
  const canvas=board.locator("canvas");
  await fits(immersive);
  await canvas.evaluate(node=>new Promise(requestAnimationFrame));
  const layout=await canvas.evaluate(node=>{
   const style=getComputedStyle(node),rect=node.getBoundingClientRect();
   const displayWidth=rect.width-parseFloat(style.borderLeftWidth)-parseFloat(style.borderRightWidth);
   const displayHeight=rect.height-parseFloat(style.borderTopWidth)-parseFloat(style.borderBottomWidth);
   const panel=node.closest(".sugar-sand"),queue=panel.querySelector("#queue");
   const guide=panel.querySelector("#status");
   const {width,left,right}=queue.getBoundingClientRect(), enclosing=panel.getBoundingClientRect();
   const newStrip=panel.querySelector("#slots");
   const samples=node.getContext("2d").getImageData(0,0,node.width,node.height).data;
   const colors=new Set(["33,27,48"]);
   for(const entry of window.SunpatchSandSession.levelFor(window.SunpatchSandSession.create()).palette.slice(1)){
    const rgb=entry[1].slice(1).match(/../g).map(hex=>parseInt(hex,16));
    for(let shade=-9;shade<=12;shade+=3)colors.add(rgb.map(value=>Math.max(0,Math.min(255,value+shade))).join(","));
   }
   let blended=0,empty=0;
   const stride=Math.max(1,Math.floor(node.width*node.height/12000));
   for(let pixel=0;pixel<node.width*node.height;pixel+=stride){
    const index=pixel*4,value=[samples[index],samples[index+1],samples[index+2]].join(",");
    if(!colors.has(value))blended++;
    if(value==="33,27,48")empty++;
   }
   return {dpr:devicePixelRatio,scaleX:node.width/displayWidth,scaleY:node.height/displayHeight,
    smoothing:node.getContext("2d").imageSmoothingEnabled,blended,empty,width,
    left:left-enclosing.left,right:enclosing.right-right,
    center:Math.abs((enclosing.left+enclosing.right-left-right)/2),
    quiet:guide.hidden&&!panel.querySelector(".readout"),
    slots:newStrip.textContent,labels:Array.from(panel.querySelectorAll(".bin"),bin=>bin.textContent.trim()),
    color:getComputedStyle(queue.querySelector(".bin-color")).backgroundColor};
  });
  assert.equal(layout.dpr,2);
  assert.ok(layout.scaleX>=1.95&&layout.scaleX<=2.01,JSON.stringify(layout));
  assert.ok(layout.scaleY>=1.95&&layout.scaleY<=2.01,JSON.stringify(layout));
  assert.equal(layout.smoothing,false);
  assert.equal(layout.blended,0);
  assert.ok(layout.width<=560.5&&layout.left>=16&&layout.right>=16,JSON.stringify(layout));
  if(!immersive||height>width)assert.ok(layout.center<2,JSON.stringify(layout));
  assert.ok(layout.quiet);
  assert.match(layout.slots,/Belt [0-5]\/5/);
  assert.ok(layout.labels.every(label=>!label));
  assert.notEqual(layout.color,"rgba(0, 0, 0, 0)");
  assert.match(await board.locator('[data-bin="1"]').getAttribute("aria-label"),/Yellow container/);
  return layout.empty;
 }
 const initial=await read();
 await enterFromMap();
 assert.ok(!await room.locator("[data-production=batch-view]").isVisible());
 assert.ok(!await room.locator(".production-worktop").isVisible());
 await room.getByRole("button",{name:"Close work station"}).tap();
 for(const pane of ["work","batch"]){
  assert.ok(await page.evaluate(pane=>window.layoutAudit.sugarworksLegacyEntry(pane),pane));
  await start.waitFor();
  assert.equal(await room.locator("[data-production=work-view]").getAttribute("aria-pressed"),"true");
  assert.ok(!await room.locator("[data-production=batch-view]").isVisible());
  assert.ok(!await room.locator(".production-worktop").isVisible());
  assert.equal(await room.locator("[data-sand-destination]").inputValue(),"pantry");
  if(pane==="work")await room.getByRole("button",{name:"Close work station"}).tap();
 }
 await start.tap();
 await board.locator("canvas").waitFor();
 assert.ok(!await room.locator('[data-sand="normal"]').count());
 assert.ok(!await room.locator('[data-sand="batch"]').count());
 assert.ok(await room.locator("#farmWallet").isVisible());
 assert.ok(await room.locator(".sunpatch-shift-strip").isVisible());
 const normalWidth=(await board.locator("canvas").boundingBox()).width;
 const initialEmpty=await visualPolish();
 await screenshot(page,`${name}-sugarworks-sharp-normal-${width}x${height}`);
 await page.evaluate(()=>{window.sugarCanvas=document.querySelector(".production-room .sugar-sand canvas");});
 assert.ok(await board.locator('[data-bin="6"]').isDisabled());
 const started=await read();
 assert.equal(started.cane,initial.cane-initial.quote.crops.sugarcane);
 assert.equal(started.gold,initial.gold-initial.quote.price);
 await select(0);
 assert.equal(await board.locator('[data-bin="6"]').getAttribute("data-front"),"true");
 await settled();
 assert.ok(await visualPolish()>initialEmpty);
 await screenshot(page,`${name}-sugarworks-sharp-normal-partial-${width}x${height}`);
 await full.tap();
 assert.equal(await page.evaluate(()=>window.sugarCanvas===document.querySelector(".production-room .sugar-sand canvas")),true);
 assert.ok(!await sandTab.isVisible());
 assert.equal(await page.locator("#stage").evaluate(node=>getComputedStyle(node).visibility),"hidden");
 assert.ok(!await room.locator("#farmWallet").isVisible());
 assert.ok((await board.locator("canvas").boundingBox()).width>normalWidth*1.35);
 await visualPolish(true);
 await screenshot(page,`${name}-sugarworks-immersive-${width}x${height}`);
 await select(2);
 await exit.tap();
 assert.ok(await sandTab.isVisible());
 assert.equal(await page.locator("#stage").evaluate(node=>getComputedStyle(node).visibility),"visible");
 assert.equal(await page.evaluate(()=>document.fullscreenElement),null);
 const stock=room.getByRole("button",{name:"Stock & transfers"});
 await stock.tap();
 const stopped=await read();
 await page.waitForTimeout(150);
 assert.deepEqual((await read()).job.sand,stopped.job.sand);
 await sandTab.tap();
 await settled();
 await board.getByRole("button",{name:"Undo",exact:true}).tap();
 assert.equal((await read()).job.sand.moves.length,1);
 await room.getByRole("button",{name:"Close work station"}).tap();
 const closed=await read();
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await enterFromMap();
 assert.deepEqual((await read()).job.sand.moves,closed.job.sand.moves);
 await board.getByRole("button",{name:"Restart",exact:true}).tap();
 assert.equal((await read()).job.sand.tick,0);
 assert.equal((await read()).cane,started.cane);
 assert.equal((await read()).gold,started.gold);
 await full.tap();
 await visualPolish(true);
 await page.evaluate(()=>{
  let previous=null,frame;
  const intervals=[];
  function measure(now){
   const active=document.querySelector(".production-room .sugar-sand")?.dataset.state==="running";
   if(active&&previous!==null)intervals.push(now-previous);
   previous=active?now:null;
   frame=requestAnimationFrame(measure);
  }
  frame=requestAnimationFrame(measure);
  window.sugarFrameTimes=()=>{cancelAnimationFrame(frame);return intervals;};
 });
 for(const id of route){
  await select(id);
  await settled();
 }
 const intervals=await page.evaluate(()=>window.sugarFrameTimes());
 const average=1000*intervals.length/intervals.reduce((sum,time)=>sum+time,0);
 console.log(name,width+"x"+height,"2x board averaged",average.toFixed(1),"FPS across",intervals.length,"active frame intervals");
 const complete=room.locator(".sugar-complete"),next=room.getByRole("button",{name:"Next level"});
 await complete.getByRole("heading",{name:"Crescent Moon complete!"}).waitFor();
 assert.ok(await next.isDisabled());
 assert.equal((await read()).pantry,initial.pantry);
 await room.getByRole("button",{name:"Leave Sugarworks"}).tap();
 await room.waitFor({state:"hidden"});
 await enterFromMap(true);
 await complete.getByRole("heading",{name:"Crescent Moon complete!"}).waitFor();
 assert.ok(await exit.isVisible());
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await enterFromMap(true);
 await complete.getByRole("heading",{name:"Crescent Moon complete!"}).waitFor();
 await page.evaluate(()=>window.layoutAudit.resume());
 await page.waitForFunction(()=>!document.querySelector('[data-sand="next"]')?.disabled);
 await page.evaluate(()=>window.layoutAudit.pause());
 const finished=await read();
 assert.equal(finished.job,undefined);
 assert.equal(finished.pantry+finished.market-initial.pantry-initial.market,initial.quote.count);
 assert.equal(finished.progress.completed,1);
 assert.equal(finished.progress.receipt.pantry,initial.quote.count);
 assert.equal(finished.cane,started.cane);
 await screenshot(page,`${name}-sugarworks-complete-${width}x${height}`);
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await enterFromMap(true);
 assert.deepEqual((await read()).progress.receipt,finished.progress.receipt);
 assert.equal((await read()).pantry,finished.pantry);
 await next.tap();
 await room.getByRole("heading",{name:"Bluebird"}).waitFor();
 assert.ok(await exit.isVisible());
 assert.equal(await room.locator("[data-sand-destination]").inputValue(),"pantry");
 assert.equal((await read()).cane,finished.cane);
 await start.tap();
 await board.getByRole("heading",{name:"Bluebird"}).waitFor();
 assert.equal((await read()).job.sand.level,"bluebird");
 assert.equal((await read()).cane,finished.cane-initial.quote.crops.sugarcane);
 await fits(true);
 await page.evaluate(()=>window.layoutAudit.sugarworksDeepQueue());
 await board.getByRole("heading",{name:"Butterfly"}).waitFor();
 const queue=board.locator("#queue");
 assert.equal(await queue.evaluate(node=>node.style.getPropertyValue("--columns")),"4");
 assert.equal(await queue.evaluate(node=>node.style.getPropertyValue("--rows")),"5");
 await fits(true);
 console.log(name,width+"x"+height,"immersive board, blocked queue, resume, completion and next paid level passed");
}

async function sugarworksManagedJourney(context){
 const original=JSON.stringify(estate());
 await context.route(origin+"/sugarworks-account",route=>route.fulfill({contentType:"text/html",body:`<style>body{margin:0}iframe{width:100vw;height:100dvh;border:0}</style><script>
  const initial=${JSON.stringify(original)};
  let sent=false;
  function launch(frame){
   if(sent)return;sent=true;
   frame.contentWindow.postMessage({type:"AVO_FARM_LOAD_SAVE",run:"sugarworks",text:sessionStorage.getItem("checkpoint")||initial,canvas:true},location.origin);
  }
  window.sunpatchCheckpoint=(sender,run,text)=>{
   if(sender!==document.querySelector("iframe").contentWindow||run!=="sugarworks")return false;
   sessionStorage.setItem("checkpoint",text);
   return true;
  };
 </script><iframe title="Farm" src="${url}?managed=1" onload="launch(this)"></iframe>`}));
 const page=await context.newPage();
 await page.setViewportSize({width:820,height:1180});
 try{
  await page.goto(origin+"/sugarworks-account");
  async function open(){
   await page.frameLocator("iframe").locator("#loading").waitFor({state:"hidden",timeout:25000});
   const frame=page.frame({url:/managed=1/});
   await frame.evaluate(()=>{window.layoutAudit.pause();window.layoutAudit.open("station","sugarworks");});
   return frame;
  }
  let frame=await open();
  await frame.getByRole("button",{name:"Play a batch"}).tap();
  await frame.locator('.sugar-sand [data-bin="0"]').tap();
  await frame.waitForFunction(()=>window.layoutAudit.sugarworksState().job?.sand.tick>10);
  await frame.getByRole("button",{name:"Stock & transfers"}).tap();
  const stopped=await frame.evaluate(()=>window.layoutAudit.sugarworksState());
  assert.ok(stopped.job.sand.tick>0);
  await page.waitForFunction(tick=>{
   const checkpoint=JSON.parse(sessionStorage.getItem("checkpoint"));
   return checkpoint?.bakery.factories.sugarworks.jobs[0]?.sand?.tick===tick;
  },stopped.job.sand.tick);
  await page.reload();
  frame=await open();
  await frame.getByRole("button",{name:"Stock & transfers"}).tap();
  const restored=await frame.evaluate(()=>window.layoutAudit.sugarworksState());
  assert.equal(restored.job.id,stopped.job.id);
  assert.deepEqual(restored.job.sand.moves,stopped.job.sand.moves);
  assert.ok(restored.job.sand.tick>=stopped.job.sand.tick);
  assert.equal(restored.cane,stopped.cane);
  assert.equal(restored.gold,stopped.gold);
  console.log("managed Sugarworks checkpoint bridge restores the paid batch");
 }finally{await page.close();}
}

async function developmentJourney(page,name,width,height){
 await page.evaluate(()=>{window.layoutAudit.developmentFixture();window.layoutAudit.open("operations","laneBuildings");});
 const office=page.locator(".operations-dialog[open]");
 await office.getByRole("button",{name:"Bulk housing upgrades",exact:true}).tap();
 const panel=office.locator(".lane-development");
 const field=label=>panel.getByLabel(label,{exact:true});
 const result=id=>panel.locator(`[data-development-result="${id}"]`);
 const read=()=>page.evaluate(()=>window.layoutAudit.developmentState());
 assert.equal(await result("matching").textContent(),"84");
 await field("Property type").selectOption("House");
 await field("Current bedrooms").selectOption("1");
 await field("Current quality").selectOption("1");
 await field("Occupancy").selectOption("vacant");
 assert.equal(await result("matching").textContent(),"4");
 await panel.getByRole("button",{name:"10%",exact:true}).tap();
 assert.equal(await result("selected").textContent(),"1");
 await field("Percentage").fill("33");
 assert.equal(await result("selected").textContent(),"2");
 assert.match(await panel.innerText(),/Rounded up to 2 properties/);
 await field("Prioritization").selectOption("cheapest");
 await field("Target quality").selectOption("2");
 const before=await read(),cost=2*Math.round(6700*.64);
 assert.equal(await result("cost").getByRole("img").getAttribute("aria-label"),cost.toLocaleString()+" gold");
 assert.equal(await result("wallet").getByRole("img").getAttribute("aria-label"),(before.coins-cost).toLocaleString()+" gold");
 await inspect(page,"Bulk housing preview");
 await screenshot(page,`${name}-lane-development-${width}x${height}`);
 await page.evaluate(()=>window.layoutAudit.developmentFunds(5000));
 assert.equal(await result("affordable").textContent(),"1");
 assert.match(await panel.innerText(),/short for/);
 assert.ok(await panel.getByRole("button",{name:"Confirm 2 upgrades"}).isDisabled());
 await field("Select properties by").selectOption("budget");
 await field("Spending budget (gold)").fill("5000");
 assert.equal(await result("selected").textContent(),"1");
 await panel.getByRole("button",{name:"Confirm 1 upgrade"}).tap();
 const funded=await read();
 assert.equal(funded.coins,5000-cost/2);
 assert.equal(funded.transactions,before.transactions+1);
 assert.ok(await panel.getByRole("button",{name:"Plan another batch"}).isVisible());
 assert.equal(funded.homes["cottage:3"],2);
 await page.evaluate(()=>window.layoutAudit.developmentFunds(100000));
 await field("Upgrade").selectOption("bedrooms");
 await field("Target bedrooms").selectOption("3");
 await field("Select properties by").selectOption("count");
 await field("Property count").fill("2");
 assert.equal(await result("selected").textContent(),"2");
 await panel.getByRole("button",{name:"Confirm 2 upgrades"}).tap();
 const upgraded=await read();
 assert.deepEqual(upgraded.homeBedrooms,{"cottage:6":3,"cottage:9":3});
 assert.equal(upgraded.transactions,funded.transactions+1);
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 const restored=await read();
 assert.deepEqual(restored.homeBedrooms,upgraded.homeBedrooms);
 assert.deepEqual(restored.homes,upgraded.homes);
 await page.evaluate(()=>window.layoutAudit.open("operations","laneBuildings"));
 assert.equal(await office.getByRole("button",{name:"Bulk housing upgrades"}).count(),1);
 console.log(name,width+"x"+height,"84 properties, filtered percentages, gold shortfall, budget, bedroom expansion, one transaction and reload");
}

async function grainJourney(page,name,width,height){
 const open=()=>page.evaluate(()=>window.layoutAudit.open("station","mill"));
 const read=()=>page.evaluate(()=>window.layoutAudit.grain());
 const room=page.locator(".production-room[open]");
 await open();
 await room.locator('[data-production="grain-start"]').tap();
 if(process.env.SUNPATCH_GRAIN==="baseline"){
  const stats=await page.evaluate(()=>{
   const host=document.querySelector(".grain-diamond-table"),{p,target}=window.layoutAudit.grain();
   const records=new MutationObserver(()=>{});records.observe(host,{childList:true,subtree:true});
   const index=p.board.findIndex((color,i)=>color!==target[i]);
   const start=performance.now();
   for(let i=0;i<24;i++)host.querySelector('[data-production="grain-board:'+index+'"]').click();
   const selectionMs=performance.now()-start;
   const replacements=records.takeRecords().length;
   const clock=performance.now();for(let i=0;i<40;i++)window.layoutAudit.grainRefresh();
   return {jewelNodes:host.querySelectorAll(".grain-gem").length,selectionMs,replacements,fortyRefreshMs:performance.now()-clock};
  });
  console.log(name,width+"x"+height,"Grain Mill baseline",JSON.stringify(stats));return;
 }
 const board=room.locator(".grain-board"),canvas=room.locator(".grain-mosaic");
 await canvas.waitFor();
 await page.waitForFunction(()=>document.querySelector(".grain-mosaic").width>100);
 const initial=await read();
 assert.equal(initial.target.length,2304);
 assert.equal(initial.progress.matched,0);
 if(width>=900&&height>=540&&width>height){
  const bounds=await board.boundingBox(),beltBox=await room.locator(".grain-shelf").boundingBox();
  assert.ok(bounds.x+bounds.width<=beltBox.x);
  assert.ok(bounds.height>=height*.7);
 }
 assert.ok(await room.locator(".inventory-scroll").evaluate(node=>node.scrollHeight<=node.clientHeight+1));
 assert.ok(await room.locator(".grain-shelf").evaluate(node=>getComputedStyle(node).borderTopLeftRadius==="80px"));
 assert.equal(initial.mapVisible,false);
 const largest=await page.evaluate(()=>{
  const {p,target}=window.layoutAudit.grain(),colors=new Map();
  p.board.forEach((color,i)=>{
   if(color===target[i])return;
   const current=colors.get(color)||{index:i,count:0};
   current.count++;colors.set(color,current);
  });
  return [...colors.values()].sort((a,b)=>b.count-a.count)[0];
 });
 const coords=(source,index)=>page.evaluate(([source,index])=>{
  const node=document.querySelector(".grain-"+source),r=node.getBoundingClientRect();
  const cols=window.layoutAudit.grain().p.size,inset=node.clientLeft;
  const step=node.clientWidth/cols;
  return {x:r.left+inset+(index%cols+.5)*step,y:r.top+inset+(Math.floor(index/cols)+.5)*step};
 },[source,index]);
 const touch=async(source,index)=>{const {x,y}=await coords(source,index);await page.touchscreen.tap(x,y);};
 const park=room.locator('[data-production="grain-park"]');
 await touch("board",largest.index);
 assert.equal(await park.isEnabled(),true);
 await page.waitForTimeout(180);
 await screenshot(page,`${name}-grain-lifted-${width}x${height}`);
 const belt=await room.locator(".grain-shelf").boundingBox();
 await page.touchscreen.tap(belt.x+belt.width/2,belt.y+belt.height/2);
 const parked=await read();
 assert.equal(parked.p.shelf.length,Math.min(largest.count,initial.progress.capacity));
 assert.ok(parked.p.shelf.length>=70);
 console.log(name,"parked",parked.p.shelf.length,"jewels, reloading");
 const parcel=room.locator(".grain-parcel").first();
 await parcel.waitFor();
 assert.ok(await room.locator(".grain-parcel").count()>1);
 assert.equal(await room.locator(".grain-parcel b").evaluateAll(nodes=>nodes.reduce((sum,node)=>sum+Number(node.textContent),0)),parked.p.shelf.length);
 assert.equal(await room.locator(".grain-shelf-head strong").textContent(),parked.p.shelf.length+" / "+parked.progress.capacity);
 const firstBox=await parcel.boundingBox();
 await page.waitForTimeout(550);
 const secondBox=await parcel.boundingBox();
 if(process.env.SUNPATCH_ANIMATIONS)assert.ok(Math.hypot(secondBox.x-firstBox.x,secondBox.y-firstBox.y)>1);
 await screenshot(page,`${name}-grain-conveyor-${width}x${height}`);
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await page.evaluate(()=>window.layoutAudit.pause());
 await open();
 assert.deepEqual((await read()).p,parked.p);
 await page.waitForFunction(()=>document.querySelector(".grain-mosaic")?.width>100);
 await board.focus();
 await page.keyboard.press("Enter");
 assert.equal(await park.isEnabled(),true);
 await page.keyboard.press("Enter");
 assert.equal(await park.isEnabled(),false);

 const stats=await page.evaluate(async()=>{
  const layout=document.querySelector(".grain-play-layout"),canvas=layout.querySelector("canvas");
  const {p,target}=window.layoutAudit.grain(),i=p.board.findIndex((color,index)=>color>=0&&color!==target[index]);
  const board=layout.querySelector(".grain-board"),r=board.getBoundingClientRect(),step=board.clientWidth/p.size;
  const click=()=>board.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,isPrimary:true,button:0,pointerType:"touch",clientX:r.left+board.clientLeft+(i%p.size+.5)*step,clientY:r.top+board.clientTop+(Math.floor(i/p.size)+.5)*step}));
  const records=new MutationObserver(()=>{});records.observe(layout,{childList:true,subtree:true});
  let writes=0;
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(...args){writes++;return set.apply(this,args);};
  const start=performance.now();
  for(let n=0;n<24;n++)click();
  const selectionMs=performance.now()-start;
  const replacements=records.takeRecords().length;
  const clock=performance.now();for(let n=0;n<40;n++)window.layoutAudit.grainRefresh();
  const fortyRefreshMs=performance.now()-clock;
  Storage.prototype.setItem=set;
  const before=window.layoutAudit.grain().dayClock;
  window.layoutAudit.resume();
  // Exercise repeated interrupted lift/lower animations while ordinary farm updates run.
  const intervals=[];
  let previous=performance.now();
  const until=performance.now()+9000;
  for(let frame=0;performance.now()<until;frame++){
   const now=await new Promise(requestAnimationFrame);
   intervals.push(now-previous);previous=now;
   if(frame%4===0)click();
  }
  return {jewelNodes:layout.querySelectorAll(".grain-gem").length,replacements,selectionMs,fortyRefreshMs,
   sameCanvas:layout.querySelector("canvas")===canvas,backingWidth:canvas.width,backingHeight:canvas.height,idleWrites:writes,farmClockAdvance:window.layoutAudit.grain().dayClock-before,
   sampledFrames:intervals.length,p95FrameMs:intervals.sort((a,b)=>a-b)[Math.floor(intervals.length*.95)]};
 });
 console.log(name,"Grain Mill sustained selection",JSON.stringify(stats));
 assert.equal(stats.jewelNodes,0);
 assert.equal(stats.replacements,0);
 assert.equal(stats.sameCanvas,true);
 assert.equal(stats.idleWrites,0);
 assert.ok(stats.farmClockAdvance>0);
 assert.ok(stats.backingWidth<=width*2);
 assert.equal(await room.locator(".grain-flight").count(),0);
 await page.evaluate(()=>window.layoutAudit.pause());
 const clear=room.locator('[data-production="grain-clear"]');
 if(await clear.isEnabled())await clear.tap();
 const solve=await page.evaluate(async()=>{
  const tap=(source,index)=>{
   if(source==="shelf"){document.querySelector('.grain-parcel[data-slot="'+index+'"]').click();return;}
   const node=document.querySelector(".grain-board"),r=node.getBoundingClientRect();
   const cols=48,inset=node.clientLeft,step=node.clientWidth/cols;
   node.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,isPrimary:true,button:0,pointerType:"touch",
    clientX:r.left+inset+(index%cols+.5)*step,clientY:r.top+inset+(Math.floor(index/cols)+.5)*step}));
  };
  for(let moves=0;moves<window.layoutAudit.grain().target.length;moves++){
   const {p,target,progress}=window.layoutAudit.grain();
   if(progress.matched===progress.total)return moves;
   const beforeShelf=p.shelf.length;
   const empty=target.map((color,i)=>p.board[i]===-1?color:-1);
   const shelf=p.shelf.findIndex(color=>empty.includes(color));
   const gaps=empty.reduce((counts,color)=>{if(color>=0)counts[color]=(counts[color]||0)+1;return counts;},{});
   let best=0,from=-1;
   if(shelf<0){
    const sources=new Map();
    p.board.forEach((color,i)=>{
     if(color<0||color===target[i])return;
     const list=sources.get(color)||[];list.push(i);sources.set(color,list);
    });
    for(const [color,list] of sources){
     const move=Math.min(gaps[color]||0,list.length);
     if(move>best){best=move;from=list[0];}
    }
   }
   const goal=shelf>=0?empty.indexOf(p.shelf[shelf]):from>=0?empty.indexOf(p.board[from]):-1;
   if(shelf>=0)tap("shelf",shelf);
   else if(from>=0)tap("board",from);
   else tap("board",p.board.findIndex((color,i)=>color>=0&&color!==target[i]));
   if(goal>=0)tap("board",goal);else document.querySelector('[data-production="grain-park"]').click();
   const after=window.layoutAudit.grain();
   if(after.p.shelf.some(color=>after.p.board.some((v,i)=>v===-1&&after.target[i]===color)))throw Error("Unclaimed conveyor socket");
   if(after.progress.matched<=progress.matched&&after.p.shelf.length<=beforeShelf)
    throw Error("No progress on group move "+JSON.stringify({moves,shelf,from,goal,notice:document.querySelector(".grain-notice").textContent}));
   if(document.querySelectorAll(".grain-flight i").length>20)throw Error("Unbounded transfer effects");
   if(moves%4===3)await new Promise(requestAnimationFrame);
  }
  throw Error("Group solver exceeded expected move count");
 });
 console.log(name,"solved after",solve,"group moves");
 assert.ok(solve>10);
 const finish=room.locator('[data-production="grain-finish"]');
 await finish.waitFor();
 assert.equal(await room.locator(".grain-fireworks i").count(),48);
 const solved=await read();
 assert.ok(solved.p.rewardedColors.length>parked.p.rewardedColors.length);
 await screenshot(page,`${name}-grain-complete-${width}x${height}`);
 await finish.tap();
 const completed=await read();
 assert.equal(completed.p,undefined);
 assert.deepEqual(completed.gallery,[0]);
 assert.equal(completed.mapVisible,true);
 const marketCount=(state,code)=>(state.stock.market?.[code]||0)+(state.stock.holding?.[code]||0);
 const code="flour:master:premium";
 assert.equal(marketCount(completed,code)-marketCount(solved,code),solved.p.count*3);
 assert.equal(await room.locator(".grain-mosaic").count(),0);
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 assert.deepEqual((await read()).gallery,completed.gallery);
 assert.equal(marketCount(await read(),code),marketCount(completed,code));
 await open();
 assert.equal(await room.locator('[data-production="grain-art:1"]').isEnabled(),true);
 console.log(name,width+"x"+height,"Grain Mill",JSON.stringify({...stats,largest:largest.count,parked:parked.p.shelf.length,matched:solved.progress.matched}));
}

async function restaurantJourney(page,name,width,height){
 const read=()=>page.evaluate(()=>window.layoutAudit.restaurantState());
 const room=page.locator(".restaurant-dialog");
 const button=label=>room.getByRole("button",{name:label,exact:true});
 const task=(action,id=1)=>room.locator('.restaurant-rail [data-task="'+id+':'+action+'"]:visible,.restaurant-kitchen-orders [data-task="'+id+':'+action+'"]:visible');
 const tap=async locator=>{await locator.waitFor({timeout:20000});await locator.tap({timeout:20000});};
 const phase=phase=>page.waitForFunction(expected=>window.layoutAudit.restaurantState().room.parties[0]?.phase===expected,phase,{timeout:30000});
 await page.evaluate(()=>{window.layoutAudit.field(0);window.layoutAudit.dismissEstateBriefing();});
 await tap(page.getByRole("button",{name:"Build and upgrade your farm"}));
 await tap(page.getByRole("button",{name:"Restaurant plans"}));
 await tap(button("Build restaurant · 8,500 gold"));
 await tap(button("Back to farm"));
 await page.evaluate(()=>window.layoutAudit.field(1));
 const mapPoint=await page.evaluate(()=>window.layoutAudit.restaurantMapPoint());
 assert.equal(mapPoint.blocked,false,"Entrance is walkable");
 assert.equal(mapPoint.texture,"restaurantExterior");
 if(width>=600)await screenshot(page,name+"-restaurant-exterior-"+width+"x"+height);
 assert.equal(mapPoint.gateBlocked,false,"Clover restaurant gate is walkable");
 assert.equal(mapPoint.footprintBlocked,true,"Restaurant footprint blocks walking");
 assert.equal(mapPoint.oldFootprintBlocked,false,"Old restaurant footprint removed");
 if(width>=600)assert.ok(mapPoint.x>0&&mapPoint.x<width&&mapPoint.y>0&&mapPoint.y<height,JSON.stringify(mapPoint));
 if(width<600)await tap(page.getByRole("button",{name:"Restaurant",exact:true}));
 else {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.touchscreen.tap(mapPoint.x,mapPoint.y);
  if(!await room.isVisible()){
   await page.waitForTimeout(400);
   if(!await room.isVisible())await page.touchscreen.tap(mapPoint.x,mapPoint.y);
  }
 }
 await room.locator(".restaurant-viewport > .restaurant-room").waitFor({timeout:8000}).catch(async error=>{
  await screenshot(page,name+"-restaurant-map-failure");
  throw Error(JSON.stringify({mapPoint,after:await page.evaluate(()=>window.layoutAudit.restaurantMapPoint()),
   dialogs:await page.locator("dialog[open]").evaluateAll(nodes=>nodes.map(node=>node.id||node.className))}),{cause:error});
 });
 const dimensions=await room.evaluate(node=>{
  const box=node.getBoundingClientRect();
  return {fits:box.left>=0&&box.top>=0&&box.right<=visualViewport.width&&box.bottom<=visualViewport.height,
   board:node.querySelector(".restaurant-viewport").getBoundingClientRect().height,
   uniform:(()=>{const matrix=new DOMMatrix(getComputedStyle(node.querySelector(".restaurant-room")).transform);return Math.abs(matrix.a-matrix.d)<.0001;})(),
   overflow:node.scrollWidth>node.clientWidth};
 });
 assert.ok(dimensions.fits&&dimensions.board>height*.60&&!dimensions.overflow&&dimensions.uniform,JSON.stringify(dimensions));
 const loaded=await room.locator(".restaurant-room img").evaluateAll(async imgs=>Promise.all(imgs.filter(img=>img.src).map(img=>img.decode().then(()=>true,()=>false))));
 assert.ok(loaded.length>=12&&loaded.every(Boolean),"Illustrated fixtures and seasonal overlays decode");
 await phase("waiting");
 const player=room.locator('[data-role="player"]');
 const cell=await player.getAttribute("data-cell");
 const floor=await room.locator(".restaurant-viewport > .restaurant-room").boundingBox();
 await page.touchscreen.tap(floor.x+floor.width*(882/1555),floor.y+floor.height*(849/1011));
 await page.waitForFunction(old=>document.querySelector('.restaurant-room [data-role="player"]').dataset.cell!==old,cell);
 await tap(task("welcome"));await phase("welcomed");
 await tap(task("seat"));
 await phase("seated");
 await page.evaluate(()=>window.layoutAudit.restaurantStockHold(true));
 await room.getByText(/Need.*Carrot/).first().waitFor();
 await page.evaluate(()=>window.layoutAudit.restaurantStockHold(false));
 await task("takeOrder").waitFor();
 await tap(task("takeOrder"));
 await phase("ordered");
 const reserved=(await read()).room.parties[0].order;
 assert.deepEqual(Object.fromEntries(reserved.map(({id,lot})=>[id,rules.production.sum(lot)])),{carrot:4,milk:2});
 await tap(task("welcome",2));
 await tap(task("seat",2));
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.parties.filter(party=>party.table).length===2);
 const utensil=gesture=>room.locator('[data-gesture="'+gesture+'"]');
 await tap(task("prepare"));
 if(width>=1000){
  const board=await utensil("chop").boundingBox().catch(()=>null);
  if(!board)await utensil("chop").waitFor();
  const box=board||await utensil("chop").boundingBox();
  await page.mouse.move(box.x+box.width*.5,box.y+12);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.5,box.y+48,{steps:5});
  await page.mouse.up();
  await page.waitForFunction(()=>window.layoutAudit.restaurantState().manual?.step===1);
 }else await tap(utensil("chop"));
 await tap(utensil("chop"));await tap(utensil("mix"));await phase("prepared");
 await tap(task("cook"));
 await tap(utensil("stir"));
 await screenshot(page,name+"-restaurant-"+width+"x"+height);
 await tap(button("Back to farm"));
 const closed=await read();
 await page.waitForTimeout(400);
 assert.equal((await read()).room.clock,closed.room.clock,"Simulation pauses outside the dining room");
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await page.evaluate(()=>window.layoutAudit.dismissEstateBriefing());
 await tap(page.getByRole("button",{name:"Restaurant",exact:true}));
 await utensil("finish").waitFor();
 for(let attempt=0;attempt<4&&(await read()).room.parties[0].phase==="prepared";attempt++){
  await page.waitForFunction(()=>{const heat=window.layoutAudit.restaurantState().manual?.heat;return heat>.45&&heat<.63;});
  await tap(utensil("finish"));
 }
 await phase("cooked");
 assert.equal((await read()).room.parties[0].order,undefined);
 await tap(task("plate"));await tap(utensil("plate"));await tap(utensil("garnish"));await phase("ready");
 await tap(room.locator('[data-zone="dining"]'));
 await tap(task("serve"));await phase("eating");
 assert.equal(await room.locator('[data-fixture="table-1"] .restaurant-surface:visible').count(),2);
 const depth=await room.evaluate(node=>({
  guest:Number(getComputedStyle(node.querySelector('[data-role="guest"][data-activity="eating"]')).zIndex),
  chair:Number(getComputedStyle(node.querySelector(".restaurant-chair")).zIndex)
 }));
 assert.ok(depth.guest>depth.chair,"Seats render behind diners");
 await screenshot(page,name+"-restaurant-dining-"+width+"x"+height);await phase("payment");
 await tap(task("collectPayment"));await phase("dirty");
 const served=await read();
 assert.equal(served.room.served,2);
 await tap(task("clearTable"));await phase("cleared");
 await tap(task("wash"));
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.plates.some(plate=>plate.state==="washing"));
 await screenshot(page,name+"-restaurant-washing-"+width+"x"+height);await phase("washed");
 await tap(room.locator('.restaurant-zones [data-zone="dining"]'));
 await tap(task("resetTable"));
 await page.waitForFunction(()=>!window.layoutAudit.restaurantState().room.parties.some(party=>party.id===1));
 await tap(button("Staff"));
 await room.getByRole("heading",{name:"Restaurant staff"}).waitFor();
 await tap(room.locator('[data-people="chef"][data-view="recruitment"]'));
 await page.getByText("Recruitment",{exact:true}).first().waitFor();
 const office=page.locator(".operations-dialog");
 const hire=office.locator('[data-op="recruit"][data-value^="restaurant:chef|"]:visible:enabled').first();
 await tap(hire);
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.staff.chef.hired);
 await office.waitFor({state:"hidden"});
 await room.getByRole("heading",{name:"Restaurant staff"}).waitFor();
 await tap(button("Dining room"));
 await phase("seated");
 const next=(await read()).room.parties[0].id;
 await tap(task("takeOrder",next));
 await phase("ready");
 await tap(room.locator('.restaurant-zones [data-zone="kitchen"]'));
 assert.ok(await room.locator('.restaurant-kitchen-room [data-role="chef"]').isVisible());
 await tap(room.locator('.restaurant-zones [data-zone="dining"]'));
 assert.ok((await read()).identities["restaurant:chef"].identity);
 assert.equal((await read()).beds,48);
 await screenshot(page,name+"-restaurant-staff-"+width+"x"+height);
 await tap(button("Manage"));
 await tap(room.locator('[data-upgrade="seating"]'));
 await tap(room.locator('[data-upgrade="kitchen"]'));
 await tap(room.locator('[data-upgrade="booth"]'));
 await tap(room.locator('[data-upgrade="beverage"]'));
 await tap(room.locator('[data-upgrade="wash"]'));
 await tap(button("Enable expanded menu"));
 await tap(button("Dining room"));
 assert.equal(await room.locator('[data-fixture^="table-"]').count(),3);
 assert.equal(await room.locator('.restaurant-viewport > .restaurant-room [data-fixture="oven-1"]').count(),0);
 await tap(room.locator('.restaurant-zones [data-zone="kitchen"]'));
 assert.ok(await room.locator('.restaurant-kitchen-room [data-fixture="oven-1"]').isVisible());
 await tap(room.locator('.restaurant-zones [data-zone="dining"]'));
 assert.equal((await read()).room.plates.length,18);
 await tap(room.locator(".restaurant-zones [data-stock]"));
 await tap(room.locator('[data-transfer="carrot"]'));
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.shipments.length>0);
 await tap(button("Return to dining room"));
 await screenshot(page,name+"-restaurant-upgrades-"+width+"x"+height);
 const hired=await page.evaluate(()=>window.layoutAudit.restaurantStaffExtras());
 assert.ok(hired.every(result=>result.ok),JSON.stringify(hired));
 await page.waitForFunction(id=>!window.layoutAudit.restaurantState().room.parties.some(party=>party.id===id),next,{timeout:30000});
 assert.ok((await read()).room.served>=4);
 const beforeBackground=(await read()).room;
 await tap(button("Back to farm"));
 await page.waitForFunction(clock=>window.layoutAudit.restaurantState().room.clock>clock,beforeBackground.clock);
 // The farm clock and restaurant still run. Skip GPU-heavy map drawing for the remainder of the headless harness.
 await page.evaluate(()=>window.layoutAudit.restaurantHideFarmRenderer());
 await page.waitForFunction(total=>window.layoutAudit.restaurantState().room.served>total,beforeBackground.served,{timeout:40000})
  .catch(async error=>{const {room,dayClock}=await read();throw Error(JSON.stringify({room,dayClock}),{cause:error});});
 console.log(name,width+"x"+height,"map entry, touch navigation, manual service, mid-cook reload, shortage handling, 2-table seating, staffing, upgrades and background service passed");
}

async function restaurantRooms(page,name,width,height){
 const room=page.locator(".restaurant-dialog");
 const dining=room.locator(".restaurant-viewport > .restaurant-room");
 const kitchen=room.locator(".restaurant-kitchen-room");
 const actor=board=>board.locator('[data-role="player"]');
 const waitCell=cell=>page.waitForFunction(expected=>
  window.layoutAudit.restaurantState().room.actors.player.pos.join(",")===expected,cell);
 await page.evaluate(()=>window.layoutAudit.dismissEstateBriefing());
 await page.getByRole("button",{name:"Restaurant",exact:true}).tap();
 await dining.locator('[data-fixture="table-3"]').waitFor();
 assert.deepEqual(await dining.locator("[data-fixture]").evaluateAll(nodes=>nodes.map(node=>node.dataset.fixture).sort()),
  ["pass-1","table-1","table-2","table-3"]);
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.parties[0]?.phase==="waiting");
 for(const [action,phase] of [["welcome","welcomed"],["seat","seated"],["takeOrder","ordered"]]){
  await room.locator('.restaurant-rail [data-task="1:'+action+'"]').tap();
  await page.waitForFunction(phase=>window.layoutAudit.restaurantState().room.parties[0]?.phase===phase,phase);
 }
 await screenshot(page,name+"-rooms-dining-"+width+"x"+height);
 await dining.getByRole("button",{name:"Walk to kitchen",exact:true}).first().tap();
 await waitCell("3,3");
 await actor(kitchen).waitFor();
 assert.deepEqual(await kitchen.locator("[data-fixture]").evaluateAll(nodes=>nodes.map(node=>node.dataset.fixture).sort()),
  ["beverage-1","fridge-1","oven-1","pass-1","prep-1","rack-1","sink-1","stove-1","stove-2"]);
 const view=await room.evaluate(node=>{
  const visible=elem=>{const box=elem.getBoundingClientRect();return box.width>0&&box.height>0&&box.y>=-1&&box.x>=-1&&box.bottom<=innerHeight+1&&box.right<=innerWidth+1;};
  return {fit:visible(node),fixtures:[...node.querySelectorAll(".restaurant-kitchen-room [data-fixture]")].every(visible),bounds:node.getBoundingClientRect().toJSON()};
 });
 await screenshot(page,name+"-rooms-kitchen-"+width+"x"+height);
 assert.ok(view.fit&&view.fixtures,JSON.stringify(view));
 await kitchen.getByRole("button",{name:"Walk to stockroom",exact:true}).tap();
 await room.getByRole("heading",{name:"Restaurant stockroom"}).waitFor();
 await waitCell("17,2");
 await actor(room.locator(".restaurant-stockroom-floor")).waitFor();
 await room.locator(".restaurant-stockroom-shelves > img").evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
 await screenshot(page,name+"-rooms-stock-"+width+"x"+height);
 await room.getByRole("button",{name:"Return to kitchen",exact:true}).tap();
 await waitCell("15,2");
 await kitchen.getByRole("button",{name:"Preparation counter",exact:true}).tap();
 const tool=room.locator('[data-gesture="chop"]');
 await tool.waitFor();
 await tool.tap();
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().manual?.step===1);
 const before=await page.evaluate(()=>window.layoutAudit.restaurantState());
 await room.getByRole("button",{name:"Back to farm"}).tap();
 await page.reload();
 await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
 await page.evaluate(()=>window.layoutAudit.dismissEstateBriefing());
 await page.getByRole("button",{name:"Restaurant",exact:true}).tap();
 const after=await page.evaluate(()=>window.layoutAudit.restaurantState());
 assert.equal(after.manual.step,before.manual.step);
 assert.deepEqual(after.room.parties[0].order,before.room.parties[0].order);
 assert.deepEqual(after.room.upgrades,before.room.upgrades);
 const tapTool=gesture=>room.locator('[data-gesture="'+gesture+'"]').tap();
 const waitPhase=phase=>page.waitForFunction(phase=>window.layoutAudit.restaurantState().room.parties.find(p=>p.id===1)?.phase===phase,phase);
 await tapTool("chop");
 await tapTool("mix");
 await waitPhase("prepared");
 await kitchen.getByRole("button",{name:"Range",exact:true}).first().tap();
 await tapTool("stir");
 await page.waitForFunction(()=>{const heat=window.layoutAudit.restaurantState().manual?.heat;return heat>.45&&heat<.59;});
 await tapTool("finish");
 await waitPhase("cooked");
 await kitchen.getByRole("button",{name:"Serving pass",exact:true}).tap();
 await tapTool("plate");
 await tapTool("garnish");
 await waitPhase("ready");
 await room.locator('.restaurant-zones [data-zone="dining"]').tap();
 await dining.getByRole("button",{name:"Serving pass",exact:true}).tap();
 await waitPhase("eating");
 await waitPhase("payment");
 await room.locator('.restaurant-rail [data-task="1:collectPayment"]').tap();
 await waitPhase("dirty");
 await room.locator('.restaurant-rail [data-task="1:clearTable"]').tap();
 await waitPhase("cleared");
 await room.locator('.restaurant-rail [data-task="1:wash"]').tap();
 await page.waitForFunction(()=>window.layoutAudit.restaurantState().room.claims.player?.carrying);
 await waitPhase("washed");
 const revenue=await page.evaluate(()=>window.layoutAudit.restaurantState().room.finance.revenue);
 assert.ok(revenue>0);
 await room.locator('.restaurant-zones [data-zone="dining"]').tap();
 await room.locator('.restaurant-rail [data-task="1:resetTable"]').tap();
 await page.waitForFunction(()=>!window.layoutAudit.restaurantState().room.parties.some(p=>p.id===1));
 console.log(name,width+"x"+height,"room partitions, service doors, stockroom, active-order reload, meal and dish transport, payment and washing passed",
  "browser save bytes",await page.evaluate(()=>new TextEncoder().encode(localStorage.getItem("avolog-sunpatch-simple-guest-v1")).length));
}

async function managementResponseJourney(page,name){
 const key=await page.evaluate(()=>window.layoutAudit.managementApprovalFixture());
 const state=()=>page.evaluate(key=>window.layoutAudit.approvedPromotion(key),key);
 await page.evaluate(()=>window.layoutAudit.open("operations","requests"));
 const office=page.locator(".operations-dialog");
 const promote=office.locator('[data-op="workforce-request"][data-value="approve|'+key+'|promote"]');
 await promote.waitFor();
 assert.equal((await state()).previews,0,"Closed leave cards must not calculate the seven-day alternatives");
 const leave=office.locator('[data-item="'+key+'|leave"] summary').getByText("Review leave coverage",{exact:true});
 await leave.tap();
 await page.waitForFunction(()=>window.coveragePreviews>0);
 const during=await promote.evaluate((button,key)=>{
  button.click();
  button.click();
  return {disabled:button.disabled,busy:button.getAttribute("aria-busy"),label:button.textContent,...window.layoutAudit.approvedPromotion(key)};
 },key);
 assert.ok(during.disabled&&during.busy==="true"&&during.label==="Processing…"&&during.promotion===0);
 await promote.waitFor({state:"detached"});
 assert.equal((await state()).promotion,1);
 await page.waitForFunction(key=>JSON.parse(localStorage.getItem("avolog-sunpatch-simple-guest-v1")).operations.workforce.people[key].promotion===1,key);
 await page.evaluate(()=>window.layoutAudit.open("operations","training"));
 await office.getByRole("button",{name:"Courses",exact:true}).tap();
 await office.locator('[data-op="academy-family"][data-value="development"]').tap();
 await office.locator('[data-op="academy-course"][data-value="practice||Work Practice|0"]').tap();
 const enroll=office.locator('[data-op="academy-enroll"]');
 const priceText=await enroll.textContent();
 const [,places,listedPrice]=priceText.match(/Start (\d+) · ([\d,]+)/);
 const before=await state();
 await enroll.evaluate(button=>{button.click();button.click();});
 await page.getByText(new RegExp("Started "+places+" of "+places+" enrollments")).waitFor();
 const after=await state();
 assert.equal(after.coins,before.coins-Number(listedPrice.replaceAll(",","")));
 assert.equal(after.studying,before.studying+Number(places));
 const meals={
  mascarponeBerryTart:"mascarpone",pineappleCreamCake:"cream",greekYoghurtCake:"greekYoghurt",
  cheddarScones:"cheddar",culturedButterShortbread:"culturedButter"
 };
 await page.evaluate(ids=>window.layoutAudit.featureRecipes(ids),Object.keys(meals));
 for(const [recipe,ingredient] of Object.entries(meals)){
  await page.evaluate(recipe=>window.layoutAudit.open("kitchen",recipe),recipe);
  const chip=page.locator('#kitchenRoom img[data-resource="'+ingredient+'"]');
  await chip.waitFor();
  const drawn=await chip.evaluate(async node=>{
   await node.decode();
   const box=node.getBoundingClientRect();
   return {asset:new URL(node.src).pathname,square:box.width===box.height&&box.width>0,fit:getComputedStyle(node).objectFit};
  });
  assert.deepEqual(drawn,{asset:"/games/sunpatch-simple/sprites/grocery/retail/"+ingredient+".webp",square:true,fit:"contain"});
 }
 console.log(name,"single-click approval and persisted promotion, lazy leave coverage, single-charge bulk training, and five retail Creamery icons passed");
}

async function willowBakeryJourney(page,name,width,height) {
 const {resident,ids}=await page.evaluate(()=>window.layoutAudit.willowBakeryFixture());
 const office=page.locator(".operations-dialog[open]");
 await page.evaluate(()=>window.layoutAudit.open("operations","laneBuildings"));
 const summary=office.locator(".operations-summary > div").filter({hasText:"Pear cottage"});
 assert.match(await summary.innerText(),/2 built · 2 total homes\s*1 occupied · 1 vacant/);
 assert.equal(await office.locator('[data-op="home-build"]').count(),0);
 assert.ok(await office.locator('[data-op="home-construct"]').count()>0);
 await screenshot(page,`${name}-willow-housing-${width}x${height}`);
 await page.evaluate(()=>window.layoutAudit.open("operations","residents"));
 assert.equal(await office.locator(".lane-household").count(),0);
 await office.getByLabel("Resident name").fill(resident);
 const household=office.locator(".lane-household");
 assert.equal(await household.count(),1);
 assert.match(await household.innerText(),/Lives · Pear cottage/);

 await page.evaluate(()=>window.layoutAudit.open("kitchen","peachSweetsTart"));
 const kitchen=page.locator("#kitchenRoom[open]");
 assert.equal(await kitchen.locator(".kitchen-recipe-choice").count(),8);
 for(const id of ids){
  const images=kitchen.locator(`[data-kitchen="recipe"][data-value="${id}"] img,[data-kitchen="stock"][data-value="${id}"] img`);
  assert.equal(await images.count(),2,id);
  for(const image of await images.all()){
   assert.equal(await image.evaluate(async node=>{await node.decode();return new URL(node.src).pathname.split("/").at(-1);}),id+".webp");
  }
 }
 for(const id of ["peach","butter","peachSweets_peach-ring"]){
  const ingredient=kitchen.locator(`.kitchen-ingredients img[data-resource="${id}"]`);
  const size=await ingredient.evaluate(async node=>{await node.decode();return node.getBoundingClientRect().height;});
  assert.ok(size>=(width>=1000&&height>=700?28:12),id);
 }
 await screenshot(page,`${name}-orchard-bakery-${width}x${height}`);
 for(const [recipe,ingredient] of [["mascarponeBerryTart","mascarpone"],["greekYoghurtCake","greekYoghurt"]]){
  await kitchen.locator(`[data-kitchen="recipe"][data-value="${recipe}"]`).click();
  const image=kitchen.locator(`.kitchen-ingredients img[data-resource="${ingredient}"]`);
  assert.equal(await image.evaluate(async node=>{await node.decode();return new URL(node.src).pathname.split("/").at(-1);}),ingredient+".webp");
 }
 console.log(name,width+"x"+height,"housing counts, resident lookup, recipe art, Creamery ingredients and cooling rack passed");
}

async function estateCafeJourney(page, name) {
 await page.evaluate(()=>window.layoutAudit.open("kitchen","carrotCake"));
 const room=page.locator("#kitchenRoom");
 const missing=room.locator('[data-kitchen="order"][data-value="1"]');
 assert.match(await missing.getAttribute("title"),/Bottle of milk: 0\/1 eligible/);
 await missing.tap();
 await room.getByText(/Still needed: 1 Bottle of milk.*Check Pantry or Market/).waitFor();
 const ready=room.locator('[data-kitchen="order"][data-value="2"]');
 assert.equal(await ready.getAttribute("data-ready"),"true");
 await ready.tap();
 await ready.waitFor({state:"detached"});
 await page.waitForFunction(()=>{
  const farm=JSON.parse(localStorage.getItem("avolog-sunpatch-simple-guest-v1"));
  return farm.market.stock.turkishDelight===1&&!farm.bakery.orders.some(order=>order.id===2);
 });
 console.log(name,"mixed café orders display shortages and save real stock consumption");
}

async function run(browser, name) {
  const context=await browser.newContext({hasTouch:true,...((process.env.SUNPATCH_SUGARWORKS||process.env.SUNPATCH_GRAIN)&&{deviceScaleFactor:2}),reducedMotion:process.env.SUNPATCH_ANIMATIONS?"no-preference":"reduce"});
  await routeAssets(context);
  const bakeryFault=process.env.SUNPATCH_BAKERY_FALLBACK,missing=new Set();
  if(bakeryFault)await context.route("**/sprites/bakery-approved/**",route=>{
    const name=new URL(route.request().url()).pathname.split("/").pop();
    if(!["cooling-rack.webp","carrot-02.webp"].includes(name))return route.fallback();
    missing.add(name);
    return route.fulfill({status:404});
  });
  const external=process.env.SUNPATCH_ROUTE_SAVE;
  const fixture=estate();
  if(process.env.SUNPATCH_ESTATE_CAFE){
   fixture.bakery.pantry.milk=0;
   fixture.market.stock.milk=0;
   fixture.bakery.pantry.turkishDelight=0;
   fixture.market.stock.turkishDelight=2;
   fixture.bakery.orders=[{id:1,customer:0,items:{carrotCake:1,milk:1},createdAt:0,dueAt:80000},
    {id:2,customer:1,items:{carrotCake:1,turkishDelight:1},createdAt:0,dueAt:80000}];
  }
  if(process.env.SUNPATCH_RESTAURANT_ROOMS){
   rules.restaurant.build(fixture);
   for(const upgrade of ["seating","kitchen","booth","beverage","wash"])rules.restaurant.upgrade(fixture,upgrade);
  }
  const save=external?fs.readFileSync(external,"utf8"):JSON.stringify(fixture);
  await context.addInitScript(text=>{
    if(!localStorage.getItem("avolog-sunpatch-simple-guest-v1"))localStorage.setItem("avolog-sunpatch-simple-guest-v1",text);
  },save);
  const page=await context.newPage(),errors=[];
  const failures=[],earlyBakery=[];
  page.on("request",request=>{if(request.url().includes("/bakery-approved/"))earlyBakery.push(request.url());});
  if(process.env.SUNPATCH_ESTATE_INTEGRATION||process.env.SUNPATCH_BAKERY_MIX||process.env.SUNPATCH_SUGARWORKS||process.env.SUNPATCH_RESTAURANT||process.env.SUNPATCH_RESTAURANT_ROOMS){
   page.on("response",response=>{if(response.status()>=400)failures.push("Failed asset: "+response.url()+" "+response.status());});
   page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
  }
  page.on("pageerror",error=>errors.push(String(error)));
  const sizes=process.env.SUNPATCH_VIEWPORT?[process.env.SUNPATCH_VIEWPORT.split("x").map(Number)]:viewports;
  try{
    if(sizes[0])await page.setViewportSize({width:sizes[0][0],height:sizes[0][1]});
    await page.goto(url);
    await page.locator("#loading").waitFor({state:"hidden",timeout:25000});
    assert.equal(await page.locator("#fatal").isVisible(),false,await page.locator("#renderTrace").textContent());
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await page.waitForFunction(([w,h])=>{
        const view=window.visualViewport,style=getComputedStyle(document.documentElement);
        return Math.abs(view.width-w)<1&&Math.abs(view.height-h)<1&&
          Math.abs(parseFloat(style.getPropertyValue("--sunpatch-view-width"))-w)<1&&
          Math.abs(parseFloat(style.getPropertyValue("--sunpatch-view-height"))-h)<1;
      },[width,height]);
      if(process.env.SUNPATCH_RESTAURANT_ROOMS){await restaurantRooms(page,name,width,height);break;}
      if(process.env.SUNPATCH_RESTAURANT){await restaurantJourney(page,name,width,height);break;}
      await page.evaluate(()=>window.layoutAudit.pause());
      if(process.env.SUNPATCH_ESTATE_CAFE){await estateCafeJourney(page,name);break;}
      if(process.env.SUNPATCH_WILLOW_BAKERY){await willowBakeryJourney(page,name,width,height);break;}
      if(process.env.SUNPATCH_MANAGEMENT_RESPONSE){await managementResponseJourney(page,name);break;}
      if(bakeryFault){
        assert.deepEqual(earlyBakery,[]);
        await bakeryFallbackJourney(page,name);
        assert.deepEqual([...missing].sort(),["carrot-02.webp","cooling-rack.webp"]);
        break;
      }
      if(process.env.SUNPATCH_GRAIN){await grainJourney(page,name,width,height);break;}
      if(process.env.SUNPATCH_ARTISAN){await artisanJourney(page,name,width,height);break;}
      if(process.env.SUNPATCH_BAKERY_MIX){
        assert.deepEqual(earlyBakery,[],"No approved bakery artwork loads before entering");
        await approvedMixingJourney(page,name,width,height);
        break;
      }
      if(process.env.SUNPATCH_SUGARWORKS){await sugarworksJourney(page,name,width,height);if(process.env.SUNPATCH_SUGARWORKS_MANAGED)await sugarworksManagedJourney(context);break;}
      if(process.env.SUNPATCH_ESTATE_INTEGRATION){await estateIntegrationJourney(page,name,width,height);break;}
      if(process.env.SUNPATCH_JUICERY_ART){await juiceryArtworkJourney(page,name,width,height);continue;}
      if(process.env.SUNPATCH_CONFECTIONERY){await confectioneryJourneys(page,name,width,height);continue;}
      if(process.env.SUNPATCH_CONSOLIDATED){await consolidatedOffice(page);break;}
      if(process.env.SUNPATCH_ROUTE_TEST){await workplaceJourneys(page,external);break;}
      if(process.env.SUNPATCH_LANE_DEVELOPMENT){await developmentJourney(page,name,width,height);break;}
      if(process.env.SUNPATCH_BAKERY_RACK){
        await bakeryRackJourney(page,name,width,height);
        continue;
      }
      if(process.env.SUNPATCH_BAKERY_ART){
        await illustratedBakery(page,name,width,height);
        continue;
      }
      if(process.env.SUNPATCH_DETAIL_JOURNEYS){
        await detailedJourneys(page,name,width,height);
        continue;
      }
      for(const [label,kind,id] of screens){
        try{
          await page.evaluate(([kind,id])=>window.layoutAudit.open(kind,id),[kind,id]);
          await inspect(page,label,kind==="kitchen");
        }catch(error){failures.push(width+"x"+height+" "+error.message);}
      }
      if(process.env.SUNPATCH_SCREENSHOTS){
        await fs.promises.mkdir(process.env.SUNPATCH_SCREENSHOTS,{recursive:true});
        await page.screenshot({path:path.join(process.env.SUNPATCH_SCREENSHOTS,`${name}-${width}x${height}-prep.png`)});
      }
      const kitchen=page.locator("#kitchenRoom");
      for(const station of [".kitchen-prep",".kitchen-oven-bank",".kitchen-cooling",".kitchen-customers"]){
        assert.ok(await kitchen.locator(station).isVisible(),station+" must stay visible alongside the other workstations");
      }
      if(width===844||width===390){
        const inputs=await kitchen.locator("[data-kitchen=pour]").count();
        await page.evaluate(()=>window.layoutAudit.resume());
        for(let ingredient=0;ingredient<inputs;ingredient++){
          await kitchen.locator("[data-kitchen=pour]").nth(ingredient).click();
        }
        assert.equal(await page.evaluate(()=>window.layoutAudit.prep().added.length),inputs);
        await kitchen.locator("[data-kitchen=mix]").click();
        await kitchen.locator("[data-kitchen=oven][data-accept=true]").first().click();
        assert.ok(await page.evaluate(()=>window.layoutAudit.jobs().length>=1));
        try{await inspect(page,"Baking after a complete manual batch",true);}catch(error){failures.push(error.message);}
        const regular=kitchen.locator("[data-kitchen=order][data-ready=true]").first();
        if(await regular.isVisible())await regular.click();
        await inspect(page,"Preparing and serving while ovens run",true);
        await page.evaluate(()=>window.layoutAudit.pause());
      }
      if(width===390){
        await page.setViewportSize({width:844,height:390});
        await page.waitForFunction(()=>innerWidth===844&&innerHeight===390&&
          Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sunpatch-view-height"))-390)<1);
        try{await inspect(page,"Kitchen after a live rotation",true);}catch(error){failures.push(error.message);}
        await page.setViewportSize({width,height});
      }
      console.log(name,width+"x"+height,screens.length+" screen entries checked");
    }
    if(errors.length||failures.length)throw Error([...new Set([...errors,...failures])].join("\n"));
  }finally{await context.close();}
}

if(require.main===module)(async()=>{
  const browserName=process.env.SUNPATCH_ENGINE||"chromium";
  const engine=browserName==="webkit"?webkit:chromium;
  const options=browserName==="chromium"?{executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]}:{};
  const browser=await engine.launch(options);
  try{if(process.env.SUNPATCH_RECRUITMENT)await recruitmentJourney(browser);else if(process.env.SUNPATCH_FRESH_BOOT)await freshFarmJourney(browser,browserName);else await run(browser,browserName);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

module.exports={estate};
