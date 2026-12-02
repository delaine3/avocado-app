/* Visuals for estate factories, staffed workshops, and shared resource art. */
(function(){
 "use strict";
 const path="/games/sunpatch-simple/sprites/";
 const texture="estateArt";
 const FONT="Trebuchet MS,system-ui,sans-serif";
 const MOTION=window.matchMedia("(prefers-reduced-motion: reduce)");
 const factories={
  mill:{x:3145,y:398,title:"Flour mill",tone:0x9d7442},
  sugarworks:{x:3350,y:398,title:"Sugarworks",tone:0x718247},
  gristmill:{x:3555,y:398,title:"Gristmill",tone:0xb28438},
  creamery:{x:3760,y:398,title:"Creamery",tone:0x657e81}
 };
 const anchors=Object.fromEntries(Object.entries(factories).map(([id,{x,y}])=>[id,{x,y}]));
 const positions={dairy:{x:538,y:414},coop:{x:469,y:307},baker:{x:691,y:477},processor:{x:503,y:468}};
 const iconNames=new Set([
  "carrot","strawberry","blueberry","watermelon","corn","sugarcane","pineapple","wheat",
  "flour","sugar","cornmeal","milk","butter","eggs","cream","gold",
  "carrotCake","strawberryShortcake","blueberryPie","cornCustard","celebrationCake","pineappleTart","cornbread","pineappleCreamCake"
 ]);

 function icon(id,size=24){
  if(!iconNames.has(id))return null;
  const image=document.createElement("img");
  image.src=path+(id==="gold"?"gold_coin.webp":"estate-icons/"+id+".webp");
  image.width=size;image.height=size;image.alt="";
  image.setAttribute("aria-hidden","true");
  image.className="estate-icon";image.dataset.resource=id;image.draggable=false;
  image.decoding="async";
  return image;
 }
 function cropTexture(crop){
  return crop==="carrot"?"carrotArt":crop==="sugarcane"?"expansionArt":
   crop==="wheat"||crop==="pineapple"?texture:"cropArt";
 }
 function preload(scene){scene.load.atlas(texture,path+"estate_frames.webp",path+"estate_frames.json");}

 class EstateDistrict{
  constructor(scene){
   this.scene=scene;
   this.visible=false;
   this.layouts=Object.fromEntries(Object.entries(factories).map(([id,point])=>[id,this.build(id,point)]));
   this.staff=Object.fromEntries([['dairy','amina'],['coop','mateo'],['baker','maya'],['processor','hana']].map(([id,art])=>{
    const picture=scene.add.image(0,0,"workerArt",art+"-front-idle").setOrigin(.5,.91).setScale(.38).setVisible(false);
    const shadow=scene.add.ellipse(0,0,38,11,0x536546,.22).setVisible(false);
    return [id,{picture,shadow,art}];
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
   const building=scene.add.image(x,y,texture,id).setOrigin(.5,298/320).setDepth(y);
   const sign=scene.add.rectangle(x,y-143,133,32,tone,.94).setStrokeStyle(2,0xf5dfa9).setDepth(y+120);
   const name=scene.add.text(x,y-144,title,{fontFamily:FONT,fontStyle:"bold",fontSize:"22px",color:"#fff9e0"})
    .setOrigin(.5).setDepth(y+122);
   const badge=scene.add.text(x,y-109,"",{fontFamily:FONT,fontStyle:"bold",fontSize:"24px",color:"#fff5cf",stroke:"#6d442e",strokeThickness:5})
    .setOrigin(.5).setDepth(y+123);
   const meter=scene.add.graphics().setDepth(y+123);
   const workshop=scene.add.graphics().setDepth(y+3);
   const rotor=id==="mill"?scene.add.image(x+49,y-53,texture,"mill-sails").setDisplaySize(48,48).setDepth(y+1):null;
   return {yard,shadow,building,sign,name,badge,meter,workshop,rotor,level:-1};
  }

  update(farm,time=this.scene.time.now){
   const business=farm.bakery;
   const bakery=window.SunpatchBakery;
   this.visible=window.SunpatchSimple.fieldOpened(farm,4);
   for(const [id,details] of Object.entries(factories)){
    const stock=bakery.FACILITIES[id].products.reduce((sum,product)=>sum+(business.pantry[product]||0),0);
    this.drawFactory(this.layouts[id],details,business.factories?.[id],stock,business.clock,time);
   }
   const target=bakery.PROCESSING[business.staff?.processor?.assignment]?.facility||"mill";
   for(const [id,view] of Object.entries(this.staff)){
    const atFactory=id==="processor"&&this.visible;
    const anchor=atFactory?anchors[target]:positions[id];
    const working=bakery.staffStatus(farm,id)==="working";
    view.picture.setVisible(working);view.shadow.setVisible(working);
    if(!working)continue;
    const phase=Math.floor(time/400)%4;
    const animate=!MOTION.matches;
    const x=anchor.x+(atFactory?53:0)+(animate?Math.sin(time/850)*8:0);
    const y=anchor.y+(atFactory?28:0);
    const frame=animate&&phase!==0?`side-step-${phase%2+1}`:"front-idle";
    view.picture.setFrame(view.art+"-"+frame).setFlipX(animate&&phase>1).setPosition(x,y).setDepth(y+1);
    view.shadow.setPosition(x,y-4).setDepth(y-2);
   }
  }

  drawFactory(view,{x,y,tone},site,stock,clock,time){
   const level=site?.tier||0;
   const job=site?.jobs?.[0];
   const active=Boolean(job&&job.startedAt<=clock);
   const {yard,shadow,building,name,sign,badge,meter,workshop,rotor}=view;
   for(const part of [yard,shadow,building,name,sign,badge,meter,workshop])part.setVisible(this.visible);
   rotor?.setVisible(this.visible&&Boolean(level));
   if(!this.visible)return;
   if(level!==view.level){
    view.level=level;
    const size=155+level*12;
    building.setDisplaySize(size,size).setAlpha(level?1:.5);
    sign.setFillStyle(level?tone:0x736f50,.94);
   }
   const status=!level?"+ Build":job?`• ${Math.max(0,Math.ceil((job.dueAt-clock)/1000))}s`:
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
   if(!this.visible)return null;
   return Object.entries(factories).find(([,point])=>Math.abs(x-point.x)<=91&&y>=point.y-173&&y<=point.y+25)?.[0]||null;
  }
  blocked(x,y){
   return this.visible&&Object.entries(factories).some(([id,point])=>this.layouts[id].level>0&&
    Math.abs(x-point.x)<58&&y>point.y-39&&y<point.y+5);
  }
  anchor(id){return anchors[id]||null;}
 }

 window.SunpatchEstateArt={preload,icon,cropTexture,anchors,create:scene=>new EstateDistrict(scene)};
})();
