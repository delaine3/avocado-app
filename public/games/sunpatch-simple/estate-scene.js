/* Visuals for estate factories, staffed workshops, and shared resource art. */
(function(){
 "use strict";
 const path="/games/sunpatch-simple/sprites/";
 const texture="estateArt";
 const FONT="Trebuchet MS,system-ui,sans-serif";
 const MOTION=window.matchMedia("(prefers-reduced-motion: reduce)");
 // The shop's forecourt extends south from the gap in Sunset Ridge's fence.
 const confectionery={
  field:7,x:4680,y:1548,entrance:{x:4653,y:1595},
  hit:{left:4556,right:4804,top:1348,bottom:1595},foot:{left:4586,right:4774,top:1512,bottom:1554},
  gate:{left:4633,right:4727},title:"Confectionery",tone:0x75482f
 };
 const factories={
  chocolateFactory:confectionery,
  mill:{field:6,x:4480,y:398,title:"Grain Mill",tone:0x9d7442},
  sugarworks:{field:6,x:4940,y:398,title:"Sugarworks",tone:0x718247},
  creamery:{field:2,x:2370,y:276,title:"Creamery",tone:0x657e81}
 };
 const anchors=Object.fromEntries(Object.entries(factories).map(([id,{x,y}])=>[id,{x,y}]));
 const livestock=window.SunpatchExpansionScene;
 const positions={dairy:{x:livestock.anchors.dairy.x,y:466},coop:{x:livestock.anchors.coop.x,y:466},
  dairyHand:{x:livestock.anchors.dairy.x+42,y:469},coopHand:{x:livestock.anchors.coop.x+42,y:469},
  counter:{x:2214,y:464},baker:{x:1990,y:476},processor:{x:503,y:468}};
 const iconNames=new Set([
  ...Object.keys(window.SunpatchJuicery.FRUIT),...Object.keys(window.SunpatchJuicery.PRODUCTS),
  "carrot","strawberry","blueberry","watermelon","corn","sugarcane","pineapple","wheat",
  "flour","sugar","cornmeal","chocolate","milk","butter","eggs","cream","gold",
  ...Object.keys(window.SunpatchCreameryCatalog?.products||{}),
  "carrotCake","strawberryShortcake","blueberryPie","cornCustard","celebrationCake","pineappleTart","cornbread","pineappleCreamCake",
  "greekYoghurtCake","cheddarScones","mascarponeBerryTart","culturedButterShortbread"
 ]);

 const bakeryArt=window.SunpatchBakeryArt;
 const orchardFruit=id=>Object.hasOwn(window.SunpatchJuicery.FRUIT,id);
 const orchardIcon=id=>path+"orchard-approved/"+id+"/harvest/fruit.png";
 let orchardTextures;
 const candy=id=>window.SunpatchConfectionery.PRODUCT_IDS.includes(id);
 const candyPath=window.SunpatchConfectioneryArt.stockIcon;
 const customArt=new Set(["cacao","chocolate","cornCustard","pineappleTart"]);
 function resourcePath(id){
  const dessert=["cornCustard","pineappleTart"].indexOf(id);
  if(dessert>=0&&window.SunpatchDessertAtlas)return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="${dessert*72} 0 72 72"><image href="${window.SunpatchDessertAtlas}" width="144" height="72"/></svg>`);
  return path+"estate-icons/"+id+(customArt.has(id)?".svg":".webp");
 }
 function icon(id,size=24){
  if(!iconNames.has(id)&&!candy(id)&&!bakeryArt.pastry(id))return null;
  const dairy=window.SunpatchCreameryCatalog?.tile(id);
  if(dairy){
   const tile=document.createElement("span");
   tile.className="estate-icon creamery-ingredient-icon";
   tile.dataset.resource=id;
   tile.setAttribute("aria-hidden","true");
   tile.style.cssText=`display:inline-block;flex:none;width:${size}px;height:${size}px;border-radius:50%;
    background:url("${dairy.sheet}") ${(dairy.index%3)*50}% ${Math.floor(dairy.index/3)*50}% / 300% 300% no-repeat`;
   return tile;
  }
  const image=document.createElement("img");
  const pastry=bakeryArt.pastry(id);
  if(pastry)bakeryArt.use(image,pastry,bakeryArt.fallback(id));
  else if(orchardFruit(id))bakeryArt.use(image,orchardIcon(id),resourcePath(id));
  else image.src=id==="chocolate"||candy(id)?candyPath(id):id==="gold"?path+"gold_coin.webp":resourcePath(id);
  if(id==="chocolate"||candy(id))image.style.objectFit="contain";
  if(id==="chocolate"||id==="fruitGummies")image.onerror=()=>{
   image.onerror=null;
   image.src=id==="chocolate"?resourcePath(id):window.SunpatchConfectioneryArt.stockFallback(id);
  };
  if(pastry)image.style.objectFit="contain";
  image.width=size;image.height=size;image.alt="";
  image.setAttribute("aria-hidden","true");
  image.className="estate-icon";image.dataset.resource=id;image.draggable=false;
  image.decoding="async";
  return image;
 }
 function cropTexture(crop){
  if(orchardFruit(crop)&&orchardTextures?.exists("orchard-resource-"+crop))return "orchard-resource-"+crop;
  return (orchardFruit(crop)||Object.hasOwn(window.SunpatchJuicery.PRODUCTS,crop))?"estate-resource-"+crop:crop==="carrot"?"carrotArt":crop==="sugarcane"?"expansionArt":
   crop==="wheat"||crop==="pineapple"?texture:"cropArt";
 }
 function produceFrame(crop){return (Object.hasOwn(window.SunpatchJuicery.FRUIT,crop)||Object.hasOwn(window.SunpatchJuicery.PRODUCTS,crop))?undefined:crop==="carrot"?7:crop+"-produce";}
 function preload(scene){
  orchardTextures=scene.textures;
  scene.load.image("chocolate-factory-building",path+"chocolate-factory.svg");
  scene.load.atlas(texture,path+"estate_frames.webp",path+"estate_frames.json");
  iconNames.forEach(id=>{if(id!=="gold"&&!bakeryArt.pastry(id))scene.load.image("estate-resource-"+id,resourcePath(id));});
 }

 // Stock illustrations can arrive after the first farm frame.
 function loadConfectioneryGoods(scene){
  for(const id of window.SunpatchConfectionery.PRODUCT_IDS)scene.load.image("estate-resource-"+id,candyPath(id));
  scene.load.image("estate-resource-chocolate-box",candyPath("chocolate"));
  for(const id of Object.keys(window.SunpatchJuicery.FRUIT))scene.load.image("orchard-resource-"+id,orchardIcon(id));
  scene.load.start();
 }

 function contains(area,x,y){return x>area.left&&x<area.right&&y>area.top&&y<area.bottom;}
 class EstateDistrict{
  constructor(scene){
   this.scene=scene;
   this.visible=false;
   this.layouts=Object.fromEntries(Object.entries(factories).map(([id,point])=>[id,this.build(id,point)]));
   this.staff=Object.fromEntries([['dairy','amina'],['coop','mateo'],['baker','maya'],['processor','hana'],['millOperator','maya'],['millAssistant','hana'],['gristAssistant','amina'],['sugarOperator','hana'],['creamOperator','amina'],['gristOperator','mateo'],['chocolateOperator','amina'],['dairyHand','hana'],['coopHand','maya'],['counter','hana']].map(([id,art])=>{
    const picture=scene.add.image(0,0,"workerArt",art+"-front-idle").setOrigin(.5,.91).setScale(.38).setVisible(false);
    const shadow=scene.add.ellipse(0,0,38,11,0x536546,.22).setVisible(false);
    const carry=scene.add.image(0,0,"estate-resource-wheat").setDisplaySize(23,23).setVisible(false);
    return [id,{picture,shadow,art,carry,job:null}];
   }));
  }

  build(id,{x,y,title,tone}){
   const scene=this.scene;
   const yard=scene.add.graphics().setDepth(-6650).setVisible(false);
   yard.fillStyle(0x6a794f,.21).fillRoundedRect(x-92,y-17,184,88,23);
   yard.fillStyle(0xc6ad7f,.87).fillRoundedRect(x-88,y-20,176,86,23);
   yard.fillStyle(0xe1c99b).fillRoundedRect(x-19,y+57,38,73,14);
   for(let row=0;row<2;row++)for(let column=0;column<4;column++){
    yard.fillStyle(column%2?0xd9c094:0xe3cda2,.78).fillRoundedRect(x-70+column*36,y+12+row*21,31,14,5);
   }
   const shadow=scene.add.ellipse(x,y-4,133,24,0x4f6141,.24).setDepth(y-2);
   const shop=id==="chocolateFactory";
   const legacy=shop&&scene.textures.exists("chocolate-factory-building");
   const building=scene.add.image(x,y,legacy?"chocolate-factory-building":texture,legacy?undefined:shop?"creamery":id)
    .setOrigin(.5,298/320).setDepth(y);
   const sign=scene.add.rectangle(x,y-143,133,32,tone,.94).setStrokeStyle(2,0xf5dfa9).setDepth(y+120);
   const name=scene.add.text(x,y-144,title,{fontFamily:FONT,fontStyle:"bold",fontSize:"22px",color:"#fff9e0"})
    .setOrigin(.5).setDepth(y+122);
   const badge=scene.add.text(shop?x+53:x,shop?y+42:y-109,"",{fontFamily:FONT,fontStyle:"bold",fontSize:"24px",color:"#fff5cf",stroke:"#6d442e",strokeThickness:5})
    .setOrigin(.5).setDepth(y+123);
   const meter=scene.add.graphics().setDepth(y+123);
   const workshop=scene.add.graphics().setDepth(y+3);
   const rotor=id==="mill"?scene.add.image(x+49,y-53,texture,"mill-sails").setDisplaySize(48,48).setDepth(y+1):null;
   const input=scene.add.image(x-50,y-8,"estate-resource-wheat").setDisplaySize(33,33).setDepth(y+4);
   const output=scene.add.image(x+56,y-8,"estate-resource-flour").setDisplaySize(36,36).setDepth(y+4);
   const windowLight=scene.add.rectangle(x+10,y-42,12,15,0xffd273).setDepth(y+3).setAlpha(0);
   return {yard,shadow,building,sign,name,badge,meter,workshop,rotor,input,output,windowLight,level:-1,visible:false};

  }

  update(farm,time=this.scene.time.now){
   const business=farm.bakery;
   const bakery=window.SunpatchBakery,ops=window.SunpatchSimple.operations;

   for(const [id,details] of Object.entries(factories)){
    if(!this.scene.visualAt(details.x,details.y,280))continue;
    const stock=bakery.FACILITIES[id].products.reduce((sum,product)=>sum+(business.pantry[product]||0),0);
    const visible=window.SunpatchSimple.fieldOpened(farm,details.field);
    this.drawFactory(this.layouts[id],details,business.factories?.[id],stock,business.clock,time,visible,id,window.SunpatchSimple.operations.condition(farm,id).broken,farm.business.suspended[id]);
   }
   for(const [id,view] of Object.entries(this.staff)){
    const target=bakery.STAFF[id].facility||view.job?.facility||bakery.PROCESSING[business.staff?.processor?.assignment]?.facility||"mill";
    const workshop=Boolean(bakery.STAFF[id].facility)||id==="processor";
    const atFactory=workshop&&factories[target]&&window.SunpatchSimple.fieldOpened(farm,factories[target].field);
    const anchor=atFactory?anchors[target]:positions[id];
    if(!anchor||!this.scene.visualAt(anchor.x,anchor.y,280)){view.picture.setVisible(false);view.shadow.setVisible(false);view.carry.setVisible(false);continue;}
    const working=bakery.staffStatus(farm,id)==="working"&&(!workshop||atFactory)&&
     (!id.startsWith("dairy")&&!id.startsWith("coop")||window.SunpatchSimple.fieldOpened(farm,livestock.livestockField));
    view.picture.setVisible(working);view.shadow.setVisible(working);
    if(!working){view.carry.setVisible(false);continue;}
    const phase=Math.floor(time/400)%4;
    const animate=!MOTION.matches;
    const elapsed=time-(view.job?.start??-Infinity),moving=elapsed>=0&&elapsed<1300;
    const reach=moving&&animate?Math.sin(Math.PI*elapsed/1300):0;
    const grainOffset=target==="mill"?(['millOperator','millAssistant','gristOperator','gristAssistant'].indexOf(id)-1)*24:0;
    const x=anchor.x+grainOffset+(atFactory?53:0)+(animate?Math.sin(time/850)*8:0)+(view.job?.dx||0)*reach;
    const y=anchor.y+(atFactory?28:0)+(view.job?.dy||0)*reach;
    if(moving&&view.job.resource&&view.carry.texture.key!=="estate-resource-"+view.job.resource)
     view.carry.setTexture("estate-resource-"+view.job.resource).setDisplaySize(23,23);
    view.carry.setVisible(moving).setPosition(x+9,y-25).setDepth(y+2);
    const frame=animate&&phase!==0?`side-step-${phase%2+1}`:"front-idle";
    const actor=ops.workingPerson(farm,"bakery:"+id);
    if(view.identity!==actor.identity){
     view.identity=actor.identity;
     view.visual=ops.employeeVisual(actor.name,actor.identity,farm);
    }
    const art=view.visual?.worldArt||view.art,texture=view.visual?.worldTexture||"workerArt",viewFrame=art+"-"+frame;
    if(view.picture.texture.key!==texture)view.picture.setTexture(texture,viewFrame);
    else view.picture.setFrame(viewFrame);
    view.picture.setFlipX(animate&&phase>1).setPosition(x,y).setDepth(y+1);
    view.shadow.setPosition(x,y-4).setDepth(y-2);
   }
  }

  drawFactory(view,{x,y,tone},site,stock,clock,time,visible,id,broken,suspended){
   view.visible=visible;
   view.building.setTint(broken||suspended?0xcfbfb0:0xffffff);
   const level=site?.tier||0;
   const job=site?.jobs?.[0];
   const active=Boolean(!broken&&!suspended&&job&&!job.ready&&job.startedAt<=clock);
   const {yard,shadow,building,name,sign,badge,meter,workshop,rotor}=view;
   for(const part of [yard,shadow,building,name,sign,badge,meter,workshop])part.setVisible(visible);
   rotor?.setVisible(visible&&Boolean(level));
   view.windowLight.setVisible(visible&&Boolean(level));
   view.input.setVisible(visible&&active);
   view.output.setVisible(visible&&level>0&&(active||stock>0));
   if(!visible)return;
   if(id==="chocolateFactory"){
    if(!this.shopRequested){
     this.shopRequested=true;
     const image=new Image();
     image.onload=()=>{
      if(!this.scene.sys.isActive())return;
      this.scene.textures.addImage("approved-confectionery-shop",image);
      building.setTexture("approved-confectionery-shop").setOrigin(.5,1-4/image.naturalHeight);
      view.level=-1;
     };
     image.onerror=()=>console.warn("Sunpatch optional artwork unavailable: Confectionery shop exterior");
     image.src=window.SunpatchConfectioneryArt.path+"approved/confectionery-shop-exterior.webp";
    }
    if(building.texture.key==="approved-confectionery-shop"){
     sign.setVisible(false);name.setVisible(false);
    }
   }
   if(id==="sugarworks"&&level){
    if(!this.sugarworksRequested){
     this.sugarworksRequested=true;
     const image=new Image();
     image.onload=()=>{
      if(!this.scene.sys.isActive())return;
      if(!this.scene.textures.exists("approved-sugarworks"))this.scene.textures.addImage("approved-sugarworks",image);
      building.setTexture("approved-sugarworks").setOrigin(.5,.98);view.level=-1;
     };
     image.onerror=()=>console.warn("Sunpatch optional Sugarworks exterior unavailable");
     image.src=path+"sugarworks/scene/sugarworks-exterior.webp";
    }
    if(building.texture.key==="approved-sugarworks"){
     sign.setVisible(false);name.setVisible(false);badge.setPosition(x,y+34);
    }
   }
   const product=job?.product||window.SunpatchBakery.FACILITIES[id].products[0];
   const formula=window.SunpatchBakery.PROCESSING[product];
   const raw=Object.keys(formula.crops)[0]||Object.keys(formula.ingredients)[0];
   if(raw&&this.scene.textures.exists("estate-resource-"+raw)&&view.input.texture.key!=="estate-resource-"+raw)view.input.setTexture("estate-resource-"+raw).setDisplaySize(33,33);
   const outputKey=product==="chocolate"&&this.scene.textures.exists("estate-resource-chocolate-box")?
    "estate-resource-chocolate-box":"estate-resource-"+product;
   if(this.scene.textures.exists(outputKey)&&view.output.texture.key!==outputKey){
    view.output.setTexture(outputKey).setScale(36/Math.max(view.output.width,view.output.height));
   }
   const travel=MOTION.matches?0:(time%1700)/1700;
   view.input.setPosition(x-69+travel*36,y-10).setAlpha(1-travel*.8);
   view.output.setPosition(x+38+travel*25,y-10).setAlpha(stock>0||!job?1:Math.max(.18,1-(job.dueAt-clock)/Math.max(1,job.dueAt-job.startedAt)));

   if(level!==view.level){
    view.level=level;
    const size=155+level*12;
    if(building.texture.key==="approved-confectionery-shop"||building.texture.key==="approved-sugarworks"){
     const width=building.texture.key==="approved-sugarworks"?192+level*8:190+level*12;
     building.setDisplaySize(width,width*building.frame.height/building.frame.width);
    }else building.setDisplaySize(size,size);
    building.setAlpha(level?1:.5);
    sign.setFillStyle(level?tone:0x736f50,.94);
   }
   const status=!level?"+ Build":broken?"⚒ Repair":suspended?"Ⅱ Paused":job?.ready?"✓ Collect":job?`• ${Math.max(0,Math.ceil((job.dueAt-clock)/1000))}s`:
    stock?`✓ ${stock}`:"★".repeat(level);
   if(badge.text!==status)badge.setText(status);
   meter.clear();workshop.clear();
   if(!active)return;
   const range=Math.max(1,job.dueAt-job.startedAt);
   const fill=Math.max(0,Math.min(1,1-(job.dueAt-clock)/range));
   meter.fillStyle(0x594936,.8).fillRoundedRect(x-37,y-89,74,8,3);
   meter.fillStyle(0xefce79).fillRoundedRect(x-35,y-87,70*fill,4,2);
   if(MOTION.matches)return;
   // The moving wheel and drifting dust puffs are decorative and never delay a batch.
   rotor?.setRotation(time/500);
   for(let i=0;i<3;i++){
    const step=(time/1300+i/3)%1;
    workshop.fillStyle(0xffedbf,(1-step)*.48).fillCircle(x-45+step*21+i*4,y-69-step*37,4+step*7);
   }
  }

  hit(x,y){
   return Object.entries(factories).find(([id,point])=>this.layouts[id].visible&&(point.hit?contains(point.hit,x,y):Math.abs(x-point.x)<=91&&y>=point.y-173&&y<=point.y+25))?.[0]||null;
  }
  blocked(farm,x,y){
   // Collision and worker pathing must not depend on a rendered factory.
   return Object.entries(factories).some(([id,point])=>window.SunpatchSimple.fieldOpened(farm,point.field)&&(farm.bakery.factories?.[id]?.tier||0)>0&&
    (point.foot?contains(point.foot,x,y):Math.abs(x-point.x)<58&&y>point.y-39&&y<point.y+5));
  }
  staffAction(id,resource,time,facility){
   const worker=this.staff[id];
   if(!worker||!resource||!this.scene.textures.exists("estate-resource-"+resource))return;
   // Retain the latest activity, not an animation queue, even while offscreen.
   // Texture and sprite updates happen only when the current job is visible.
   const animal=id.startsWith("dairy")||id.startsWith("coop");
   worker.job={start:time,facility,resource,dx:animal?0:36,dy:animal?-48:id==="baker"?17:-18};
  }
  setLight(alpha){Object.values(this.layouts).forEach(view=>view.windowLight.setAlpha(alpha*.75));}
  anchor(id){return anchors[id]||null;}
 }

 window.SunpatchEstateArt={preload,loadConfectioneryGoods,icon,cropTexture,produceFrame,anchors,confectionery,create:scene=>new EstateDistrict(scene)};
})();

