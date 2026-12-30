/* Map art for farm improvements. Purchasing and production stay in the rules modules. */
(function(){
 "use strict";
 const farmRules=window.SunpatchSimple;
 const font="Trebuchet MS,system-ui,sans-serif";
 const art="expansionArt";
 const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
 const bakery={x:2095,y:435};
 const livestockField=4;
 const dairy={x:3145,y:303};
 const coop={x:3470,y:303};
 const house={x:405,y:501};
 const pens={dairy:{left:3010,right:3280,top:285,bottom:445},coop:{left:3345,right:3595,top:285,bottom:445}};
 const trailerColors=[0xffffff,0xffe0b7,0xcfdec2,0x9ec6cc,0xe2ba9d];
 const trailerSpacing=103, trailerArt="orchard-trailer";

 function preload(scene){
  const sprites="/games/sunpatch-simple/sprites/";
  scene.load.image(trailerArt,sprites+"orchard-trailer.webp");
  scene.load.atlas(art,sprites+"expansion_frames.webp",sprites+"expansion_frames.json");
 }

 function label(scene,x,y,size=28){
  return scene.add.text(x,y,"",{fontFamily:font,fontSize:`${size}px`,fontStyle:"bold",color:"#fff5cf",
   stroke:"#633d29",strokeThickness:6}).setOrigin(.5).setDepth(y+130);
 }

 function building(scene,{x,y},key,size){
  const sprite=scene.add.image(x,y,art,key).setDisplaySize(size,size).setOrigin(.5,298/320).setDepth(y);
  const shadow=scene.add.ellipse(x,y-1,size*.84,size*.147,0x5e693b,.24).setDepth(y-2);
  return {sprite,shadow};
 }

 function setBuilding(view,frame,size){
  view.sprite.setVisible(Boolean(frame));
  view.shadow.setVisible(Boolean(frame));
  if(!frame)return;
  view.sprite.setFrame(frame).setDisplaySize(size,size);
  view.shadow.setSize(size*.84,size*.147);
 }

 function fence(scene,rect){
  const {left,right,top,bottom}=rect;
  const back=scene.add.graphics().setDepth(top-30),front=scene.add.graphics().setDepth(bottom+2);
  back.fillStyle(0x7d9e50,.38).fillRoundedRect(left,top,right-left,bottom-top,11);
  const rail=(g,x1,y1,x2,y2)=>{
   g.lineStyle(6,0x8d6137).lineBetween(x1,y1,x2,y2);
   g.lineStyle(2,0xf5d79a).lineBetween(x1,y1-2,x2,y2-2);
  };
  const gate=(left+right)/2;
  for(const offset of [0,-9]){
   rail(back,left,top+offset,right,top+offset);
   rail(front,left,bottom+offset,gate-20,bottom+offset);rail(front,gate+20,bottom+offset,right,bottom+offset);
  }
  rail(back,left,top,left,bottom);rail(back,right,top,right,bottom);
  for(const x of [left,(left+gate-20)/2,gate-20,gate+20,(right+gate+20)/2,right]){
   front.fillStyle(0x966b41).fillRoundedRect(x-5,bottom-15,10,21,2);
   front.fillStyle(0xe1b775).fillRoundedRect(x-5,bottom-15,7,17,2);
  }
  for(const x of [left,gate,right]){
   back.fillStyle(0xc69b5c).fillRoundedRect(x-4,top-14,8,16,2);
  }
  return [back,front];
 }

 function livestockYard(scene){
  const yard=scene.add.graphics().setDepth(-6710);
  yard.fillStyle(0x7e9c50,.31).fillRoundedRect(2987,267,630,249,36);
  yard.fillStyle(0xc6ac77).fillRoundedRect(3037,459,532,48,21);
  yard.fillStyle(0xe6c995).fillRoundedRect(3040,456,526,44,20);
  yard.fillRoundedRect(3290,483,46,79,19);
  for(const {x,y} of [{x:dairy.x,y:pens.dairy.bottom},{x:coop.x,y:pens.coop.bottom}]){
   yard.fillRoundedRect(x-20,y-12,40,64,14);
   for(const offset of [-10,9,26])yard.fillStyle(0xefdaad,.85).fillRoundedRect(x-15,y+offset,30,8,4);
   yard.fillStyle(0xe6c995);
  }
  return yard;
 }

 function irrigationView(scene,field){
  return {
   x:field.offsetX,y:field.offsetY,tier:-1,
   water:scene.add.graphics({x:field.offsetX,y:field.offsetY}).setDepth(-6750).setVisible(false),
   splashes:scene.add.graphics({x:field.offsetX,y:field.offsetY}).setDepth(1510).setVisible(false),
   supply:scene.add.image(field.offsetX+1131,field.offsetY+757,"farmArt",10)
    .setOrigin(.5,.882).setDisplaySize(78,78).setDepth(field.offsetY+757).setVisible(false)
  };
 }

 function drawSupply(g){
  g.fillStyle(0x52674a,.3).fillEllipse(1131,757,58,15);
  g.lineStyle(5,0x40664f).strokeCircle(1149,741,11);
  g.fillStyle(0x3d795d).fillRoundedRect(1110,728,36,25,7);
  g.fillStyle(0x74a77a).fillRoundedRect(1112,730,31,12,4);
  g.fillStyle(0xe6bd72).fillEllipse(1125,729,20,7);
  g.lineStyle(6,0x528775).lineBetween(1111,744,1095,725);
  g.fillStyle(0x81b09d).fillEllipse(1094,724,12,10);
 }

 function drawIrrigation(view,level){
  view.tier=level;
  view.water.clear().setVisible(level>=0);
  view.splashes.clear().setVisible(level>=3);
  view.supply.setVisible(level>=2);
  if(level<0)return;
  const g=view.water;
  if(!level){drawSupply(g);return;}
  if(level===1){
   g.fillStyle(0x776e57,.4).fillRoundedRect(519,742,614,27,10);
   g.fillStyle(0xc4a57d).fillRoundedRect(521,744,610,23,9);
   g.fillStyle(0x53989b).fillRoundedRect(525,749,602,13,6);
   g.fillStyle(0xa6d7bd,.81).fillRoundedRect(529,750,592,3,2);
   for(let x=535;x<1130;x+=32){
    const y=x%3===0?742:766;
    g.fillStyle(0xab9c7a).fillEllipse(x,y,12,6);
    g.fillStyle(0xe0c697,.75).fillEllipse(x-2,y-1,7,3);
   }
   drawSupply(g);
   return;
  }
  const hose=level===2?0x486a62:0x3f7e86;
  for(const y of [596,754,914]){
   g.lineStyle(9,0x5b7757,.30).lineBetween(534,y+3,1130,y+3);
   g.lineStyle(5,hose).lineBetween(534,y,1128,y);
   g.lineStyle(2,0x84b6a9).lineBetween(536,y-1,1124,y-1);
  }
  g.lineStyle(5,hose).lineBetween(1128,596,1128,914);
  for(const x of [620,810,1000])for(const y of [596,754,914]){
   g.fillStyle(0x617c71).fillCircle(x,y,5);
   if(level>=3&&y===754){
    g.fillStyle(0xb0d6cf).fillCircle(x,y,9);
    g.fillStyle(0x558e8a).fillCircle(x,y,6);
    g.fillStyle(0xe2ead1).fillCircle(x-1,y-2,3);
   }
  }
 }

 function drawSprinklers(view,time){
  const mist=view.splashes.clear();
  for(const x of [620,810,1000])for(const direction of [-1,1]){
   for(let step=0;step<6;step++){
    const phase=(step/6+(reducedMotion.matches?0:time/1300)+x/900)%1;
    const dx=phase*68*direction;
    const dy=-Math.sin(phase*Math.PI)*26;
    mist.fillStyle(step%2===0?0xc3f0e1:0x9fdcca,.54+phase*.14).fillCircle(x+dx,751+dy,step%2===0?2.7:1.8);
   }
  }
 }

 function appendTrail(trail,x,y,dx,dy){
  const last=trail[0];
  if(!last||Math.hypot(x-last.x,y-last.y)>124){
   trail.length=0;
   trail.push({x,y},{x:x-dx*710,y:y-dy*710});
   return;
  }
  if(Math.hypot(x-last.x,y-last.y)>=5)trail.unshift({x,y});
  if(trail.length>146)trail.length=146;
 }

 function towPoint(trail,lead,distance){
  let previous=lead;
  for(const current of trail){
   const dx=current.x-previous.x,dy=current.y-previous.y;
   const length=Math.hypot(dx,dy);
   if(length>=distance){
    const fraction=distance/length;
    return {x:previous.x+dx*fraction,y:previous.y+dy*fraction,dx:dx/length,dy:dy/length};
   }
   distance-=length;
   previous=current;
  }
  return {x:previous.x+distance,y:previous.y,dx:1,dy:0};
 }

 class ExpansionScenery{
  constructor(scene){
   this.scene=scene;
   scene.add.ellipse(house.x,house.y-5,215,38,0x5d713d,.23).setDepth(house.y-5);
   this.house={
    main:scene.add.image(house.x,house.y,"farmArt",0).setOrigin(.5,1).setDepth(house.y),
    wings:[-1,1].map(side=>scene.add.image(house.x-73+side*28,house.y-20-Number(side>0)*40,"farmArt",0)
     .setOrigin(.5,1).setDisplaySize(145,145).setTint(0xe7d9af).setDepth(house.y-1))
   };
   this.yard=livestockYard(scene);
   this.pens=Object.fromEntries(Object.entries(pens).map(([id,rect])=>[id,fence(scene,rect)]));
   this.indicators=Object.fromEntries(Object.entries({house,dairy,coop}).map(([id,point])=>[id,label(scene,point.x,point.y-100,28)]));
   this.animalProduct=Object.fromEntries(Object.entries({dairy,coop}).map(([id,point])=>[id,
    scene.add.image(point.x-22,point.y-118,`estate-resource-${id==="dairy"?"milk":"eggs"}`).setDisplaySize(34,34).setDepth(point.y+132)
   ]));
   this.bakery=building(scene,bakery,"bakery",255);
   this.dairy=building(scene,dairy,"dairy",164);
   this.coop=building(scene,coop,"coop",142);
   this.wings=Object.fromEntries(Object.entries({dairy,coop}).map(([id,point])=>[id,[-1,1].map(side=>
    building(scene,{x:point.x+side*75,y:point.y-14},id,id==="dairy"?92:77))]));
   this.market=building(scene,{x:1172,y:493},"market-awning",388);
   this.bakeryLabel=label(scene,bakery.x,bakery.y-67);
   this.bakerySite=scene.add.graphics().setDepth(442);
   this.cows=[{x:3062,y:361},{x:3140,y:355},{x:3226,y:366},{x:3058,y:407},{x:3217,y:406},
    {x:3138,y:407},{x:3083,y:433},{x:3167,y:432},{x:3235,y:436}].map((point,index)=>{
    const sprite=scene.add.image(point.x,point.y,art,"cow").setOrigin(.5,298/320)
     .setDisplaySize(78,78).setFlipX(Boolean(index)).setDepth(point.y).setVisible(false);
    const shadow=scene.add.ellipse(point.x,point.y-1,index?60:70,14,0x5e693b,.28)
     .setDepth(point.y-2).setVisible(false);
    return {sprite,shadow,x:point.x,y:point.y};
   });
   this.hens=Array.from({length:16},(_,i)=>{
    const x=3382+i%4*56,y=[345,389,416,438][Math.floor(i/4)];
    const sprite=scene.textures.get("estateArt").has("hen")
     ?scene.add.image(x,y,"estateArt","hen").setDisplaySize(38,38).setFlipX(i%2===1)
     :scene.add.text(x,y,"🐔",{fontSize:"24px"});
    return {sprite:sprite.setOrigin(.5,.87).setDepth(y).setVisible(false),x,y};

   });
   this.feeding=Object.fromEntries(Object.entries(pens).map(([id,pen])=>{
    const x=(pen.left+pen.right)/2,y=pen.bottom-13;
    const trough=scene.add.rectangle(x,y,54,15,0xaf7948).setStrokeStyle(3,0x76513a).setDepth(y+1).setVisible(false);
    const feed=scene.add.image(x,y-4,"estate-resource-wheat").setDisplaySize(26,26).setDepth(y+2).setVisible(false);
    return [id,{x,y,trough,feed,start:-Infinity}];
   }));
   this.irrigation=farmRules.FIELDS.map(field=>irrigationView(scene,field));
   this.tow=scene.add.graphics().setDepth(-40);
   this.trail=[];
   this.trailers=trailerColors.map((color,index)=>{
    const size=105+index*5;
    const sprite=scene.add.image(0,0,trailerArt).setOrigin(.51,.96).setVisible(false);
    const rail=scene.add.image(0,0,trailerArt).setOrigin(.51,.96).setVisible(false);
    const railTop=Math.round(rail.height*.33);
    rail.setCrop(0,railTop,rail.width,rail.height-railTop);
    const shadow=scene.add.ellipse(0,0,size*.80,12,0x35452b,.27).setVisible(false);
    const cargo=Array.from({length:3},()=>scene.add.image(0,0,"carrotArt",7).setOrigin(.5,.88).setVisible(false));
    return {sprite,rail,shadow,cargo,size,flip:false};
   });
   this.key="";
   this.lastMist=-Infinity;
  }

  draw(farm,time=0){
   const marketTier=farm.market?.tier||0;
   const business=farm.bakery;
   const districtVisible=farmRules.fieldOpened(farm,livestockField);
   const current=`${marketTier}/${business?.level}/${business?.dairyLevel}/${business?.coopLevel}/${farm.unlocked>=6}/${farm.farmhouse}/${business?.livestock.dairy.animals}/${business?.livestock.coop.animals}/${districtVisible}`;
   if(current!==this.key){
    this.key=current;
    this.drawBuildings(farm,marketTier);
   }
   const yardVisible=districtVisible&&this.scene.visualAt((dairy.x+coop.x)/2,420,380);
   if(this.yard.visible!==yardVisible){
    this.yard.setVisible(yardVisible);
    for(const pen of Object.values(this.pens))for(const shape of pen)shape.setVisible(yardVisible);
   }
   for(const [id,view] of Object.entries(this.indicators)){
    if(id==="house"||!this.scene.visualAt(this.anchor(id).x,this.anchor(id).y,320))continue;
    const {pen,tier,due}=window.SunpatchBakery.livestockInfo(farm,id);
    const broken=farmRules.operations.condition(farm,id).broken;
    const badge=pen.stored?String(pen.stored):broken?"⚒":due?"⏳":"🌾";
    if(view.text!==badge)view.setText(badge);
    view.setX(this.anchor(id).x+(pen.stored?10:0)).setVisible(districtVisible&&Boolean(tier));
    this.animalProduct[id].setY(view.y).setVisible(view.visible&&pen.stored>0);
   }
   for(const [id,view] of Object.entries(this.feeding)){
    if(!this.scene.visualAt(this.anchor(id).x,this.anchor(id).y,320))continue;
    const age=time-view.start,active=age>=0&&age<1060;
    view.feed.setVisible(active&&this[id].sprite.visible).setAlpha(Math.max(0,1-age/1060));
    view.trough.setVisible(this[id].sprite.visible);
    const herd=id==="dairy"?this.cows:this.hens;
    herd.forEach(({sprite,x,y,shadow},index)=>{
     if(!sprite.visible)return;
     const approach=active&&!reducedMotion.matches?Math.min(.52,age/380,(1060-age)/360):0;
     const ambient=reducedMotion.matches?0:Math.sin(time/(id==="dairy"?1150:430)+index)*(id==="dairy"?1.7:3.4);
     const peck=active&&!reducedMotion.matches?2*Math.abs(Math.sin(age/57+index)):0;
     const px=x+(view.x-x)*approach+ambient,py=y+(view.y-7-y)*approach+peck;
     sprite.setPosition(px,py).setDepth(py+index*.01);
     shadow?.setPosition(px,py-2).setDepth(py-2);
    });
   }
   this.drawTrailers(farm);
   const animate=time-this.lastMist>=90;
   this.irrigation.forEach((view,field)=>{
    const area=farmRules.FIELDS[field];
    if(!this.scene.visualAt(area.offsetX+820,area.offsetY+780,440)){
     if(view.water.visible){view.water.setVisible(false);view.splashes.setVisible(false);view.supply.setVisible(false);}
     return;
    }
    const level=farmRules.fieldOpened(farm,field)?(farmRules.operations.condition(farm,"irrigation:"+field).broken?0:farm.irrigation[field]):-1;
    if(level!==view.tier)drawIrrigation(view,level);
    else if(level>=0&&!view.water.visible){
     view.water.setVisible(true);view.splashes.setVisible(level>=3);view.supply.setVisible(level>=2);
    }
    if(level>=3&&animate)drawSprinklers(view,time);
   });
   if(animate){
    this.lastMist=time;
   }
  }

  drawBuildings(farm,marketTier){
   const {level=0,dairyLevel=0,coopLevel=0}=farm.bakery||{};
   const districtVisible=farmRules.fieldOpened(farm,livestockField);
   this.livestockOpen=districtVisible;
   const siteVisible=!level&&farm.unlocked>=6;
   this.bakerySite.clear();
   if(siteVisible){
    const sign=this.bakerySite;
    sign.fillStyle(0x78734c,.25).fillEllipse(bakery.x,bakery.y,87,21);
    sign.fillStyle(0x9b6440).fillRoundedRect(bakery.x-7,bakery.y-38,14,39,5);
    sign.fillStyle(0xbb8249).fillRoundedRect(bakery.x-55,bakery.y-72,110,47,13);
    sign.lineStyle(4,0xffe6a8).strokeRoundedRect(bakery.x-52,bakery.y-69,104,41,11);
   }
   this.bakeryLabel.setVisible(Boolean(level||siteVisible)).setPosition(bakery.x,bakery.y-(level?154:50));
   this.bakeryLabel.setText(level>=3?"Sunpatch Bakehouse":level?"Bakery":"＋ Bakery");
   setBuilding(this.bakery,level&&(level===1?"bakery":"bakery-grand"),[0,247,289,334,351,364][Math.min(level,5)]);
   this.yard.setVisible(districtVisible);
   setBuilding(this.dairy,districtVisible&&(dairyLevel?"dairy":null),126+dairyLevel*8);
   setBuilding(this.coop,districtVisible&&(coopLevel?"coop":null),96+coopLevel*9);
   const buildingColors=[0xffffff,0xffffff,0xffffff,0xffedc9,0xe7f1c8,0xffdc95];
   for(const [id,level,wingStart] of [["dairy",dairyLevel,4],["coop",coopLevel,3]]){
    this[id].sprite.setTint(buildingColors[level]);
    this.wings[id].forEach((wing,index)=>{
     setBuilding(wing,districtVisible&&level>=wingStart+index?id:null,id==="dairy"?105:92);
     wing.sprite.setTint(buildingColors[level]);
    });
   }
   const houseSize=[225,235,245,272,291,303,316][farm.farmhouse];
   this.house.main.setDisplaySize(houseSize,houseSize).setTint([0xffffff,0xffffff,0xfff3d8,0xffe8a8,0xe9f3dd,0xffedc9,0xffdc95][farm.farmhouse]);
   this.house.wings.forEach((sprite,index)=>sprite.setVisible(farm.farmhouse>index));
   this.indicators.house.setPosition(house.x,house.y-159-farm.farmhouse*10).setText(farmRules.HOUSE_TIERS[farm.farmhouse].name);
   this.indicators.dairy.setY(dairy.y-121);
   this.indicators.coop.setY(coop.y-100);
   this.pens.dairy.forEach(view=>view.setVisible(districtVisible));
   this.pens.coop.forEach(view=>view.setVisible(districtVisible));
   this.hens.forEach(({sprite},index)=>sprite.setVisible(districtVisible&&farm.bakery.livestock.coop.animals>index));
   this.cows.forEach(({sprite,shadow},index)=>{
    sprite.setVisible(districtVisible&&farm.bakery.livestock.dairy.animals>index);
    shadow.setVisible(sprite.visible);
   });
   setBuilding(this.market,marketTier&&(marketTier===1?"market-awning":"market-grand"),marketTier>=2?442:390);
   this.scene.marketImage?.setVisible(!marketTier);
  }

  drawTrailers(farm){
   const count=farm.carrier===4?farm.trailers:0;
   const tow=this.tow.clear();
   if(!count){this.trail.length=0;this.trailers.forEach(view=>this.hideTrailer(view));return;}
   const scene=this.scene,driving=scene.vehicleActive;
   const lead=driving?{x:scene.heroX,y:scene.heroY}:scene.vehicleParkedAt;
   if(!driving&&!scene.visualAt(lead.x,lead.y,650)){this.trailers.forEach(view=>this.hideTrailer(view));return;}
   if(driving){
    const last=this.trail[0],goal=scene.route?.[0];
    const vx=last&&Math.hypot(lead.x-last.x,lead.y-last.y)>1?lead.x-last.x:(goal?.x??lead.x+1)-lead.x;
    const vy=last&&Math.hypot(lead.x-last.x,lead.y-last.y)>1?lead.y-last.y:(goal?.y??lead.y)-lead.y;
    const length=Math.hypot(vx,vy)||1;
    appendTrail(this.trail,lead.x,lead.y,vx/length,vy/length);
   }else if(this.trail[0]&&Math.hypot(lead.x-this.trail[0].x,lead.y-this.trail[0].y)>60)this.trail.length=0;
   const marketParking=lead.x>950&&lead.x<1100,direction=marketParking?-1:1;
   let previous=lead,distance=112+farm.operations.cargoBody*4;
   let capacity=farmRules.operations.cargoBody(farm).capacity;
   const cargo=Object.entries(farm.loadedByCrop).filter(([,qty])=>qty>0);
   this.trailers.forEach((view,index)=>{
    if(index>=count){this.hideTrailer(view);return;}
    const capacityHere=farmRules.TRAILERS[index].capacity;
    const tint=farmRules.operations.condition(farm,"trailers").broken?0xc3b3a0:trailerColors[index];
    const at=()=>this.trail.length?towPoint(this.trail,lead,distance):
     {x:lead.x+distance*direction,y:lead.y-9-index*4,dx:direction,dy:0};
    let point=at();
    const spacing=index?89:103+farm.operations.cargoBody*3;
    for(let i=0;i<20&&Math.hypot(point.x-previous.x,point.y-previous.y)<spacing;i++){
     distance+=5;point=at();
    }
    const left=Math.max(0,farm.loaded-capacity),loaded=Math.min(left,capacityHere);
    const hitch=this.placeTrailer(view,point,previous,loaded,cargo,capacity,tint);
    const start=previous.rear||{x:previous.x+point.dx*48,y:previous.y-20+point.dy*24};
    tow.lineStyle(5,0x342f26,.87).lineBetween(start.x,start.y,hitch.front.x,hitch.front.y);
    tow.lineStyle(1,0xe9c695,.9).lineBetween(start.x,start.y-1.5,hitch.front.x,hitch.front.y-1.5);
    capacity+=capacityHere;
    previous={...point,rear:hitch.rear};
    distance+=trailerSpacing+index*4;
   });
  }

  placeTrailer(view,{x,y,dx,dy},previous,loaded,cargo,offset,tint){
   if(Math.abs(dx)>.27)view.flip=previous.x>x;
   const projection=.62+.38*Math.abs(dx),width=view.size*projection,height=view.size*.57;
   const angle=Math.max(-.12,Math.min(.12,dx*dy*.26));
   for(const [i,sprite] of [view.sprite,view.rail].entries())sprite.setPosition(x,y).setDisplaySize(width,height)
    .setFlipX(view.flip).setRotation(angle).setTint(tint).setDepth(y+i*2).setVisible(true);
   view.shadow.setPosition(x,y-3).setScale(projection,1).setDepth(y-2).setVisible(true);
   const loadCrop=position=>{
    for(const [id,qty] of cargo){if(position<qty)return id;position-=qty;}
    return "";
   };
   view.cargo.forEach((piece,item)=>{
    const units=Math.ceil(loaded/3),amount=Math.max(0,Math.min(units,loaded-item*units)),crop=loadCrop(offset+item*units);
    if(!crop||!amount){piece.setVisible(false);return;}
    const texture=window.SunpatchEstateArt.cropTexture(crop),frame=window.SunpatchEstateArt.produceFrame(crop);
    if(piece.texture.key!==texture||piece.frame.name!==frame)piece.setTexture(texture,frame);
    const slot=(item-1)*width*.19,sign=view.flip?-1:1;
    piece.setDisplaySize(24+Math.min(7,amount),26+Math.min(8,amount))
     .setPosition(x+slot-sign*width*.055,y-height*.52+slot*angle).setDepth(y+1).setVisible(true);
   });
   const sign=view.flip?1:-1;
   return {front:{x:x+sign*width*.46,y:y-height*.40},rear:{x:x-sign*width*.43,y:y-height*.37}};
  }

  hideTrailer({sprite,rail,shadow,cargo}){
   sprite.setVisible(false);rail.setVisible(false);shadow.setVisible(false);
   cargo.forEach(piece=>piece.setVisible(false));
  }

  feed(id,crop,time){
   const action=this.feeding[id];
   if(!action||!this.scene.visualAt(this.anchor(id).x,this.anchor(id).y,320))return;
   action.start=time;
   const resource="estate-resource-"+crop;
   action.feed.setTexture(this.scene.textures.exists(resource)?resource:"estate-resource-wheat").setDisplaySize(26,26);
  }
  anchor(id){return {dairy,coop,house,bakery}[id]||house;}

  blocked(farm,x,y){
   if(Math.abs(x-house.x)<(farm.farmhouse>=5?152:farm.farmhouse?134:90)&&y>house.y-50&&y<house.y+1)return true;
   if(farm.bakery?.level&&Math.abs(x-bakery.x)<101&&y>bakery.y-66&&y<bakery.y-2)return true;
   if(!farmRules.fieldOpened(farm,livestockField))return false;
   for(const [id,rect] of Object.entries(pens)){
    const {left,right,top,bottom}=rect,between=x>left&&x<right;
    if(between&&Math.abs(y-top)<5||
     y>=top&&y<=bottom&&(Math.abs(x-left)<5||Math.abs(x-right)<5)||
     between&&Math.abs(y-bottom)<5&&Math.abs(x-(left+right)/2)>20)return true;
   }
   if(farm.bakery?.dairyLevel&&Math.abs(x-dairy.x)<63&&y>dairy.y-48&&y<dairy.y)return true;
   return Boolean(farm.bakery?.coopLevel&&Math.abs(x-coop.x)<48&&y>coop.y-39&&y<coop.y);
  }

  hit(x,y){
   for(const [id,actors] of [["dairy",this.cows],["coop",this.hens]]){
    const rect=pens[id],building=this[id].sprite;
    if(this.livestockOpen&&((building.visible&&building.getBounds().contains(x,y))||actors.some(({sprite})=>sprite.visible&&sprite.getBounds().contains(x,y))||
     x>=rect.left-8&&x<=rect.right+8&&y>=rect.top-10&&y<=rect.bottom+8||
     this.indicators[id].getBounds().contains(x,y)))return id;
   }
   if(this.house.main.getBounds().contains(x,y)||this.house.wings.some(sprite=>sprite.visible&&sprite.getBounds().contains(x,y)))return "house";
   if(this.bakeryLabel.visible&&Math.abs(x-bakery.x)<114&&y>bakery.y-191&&y<bakery.y+16)return "bakery";
   return null;
  }
 }

 window.SunpatchExpansionScene={preload,livestockField,anchors:{house,coop,dairy,bakery},ExpansionScenery};
})();
