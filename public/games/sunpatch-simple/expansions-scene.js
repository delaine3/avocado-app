/* Map art for farm improvements. Purchasing and production stay in the rules modules. */
(function(){
 "use strict";
 const farmRules=window.SunpatchSimple;
 const font="Trebuchet MS,system-ui,sans-serif";
 const art="expansionArt";
 const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
 const bakery={x:790,y:443};
 const dairy={x:471,y:357};
 const coop={x:985,y:299};
 const trailerColors=[0xffffff,0xffe0b7,0xcfdec2];
 const trailerSpacing=87;

 function preload(scene){
  const sprites="/games/sunpatch-simple/sprites/";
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
  if(!last||Math.hypot(x-last.x,y-last.y)>95){
   trail.length=0;
   trail.push({x,y},{x:x-dx*410,y:y-dy*410});
   return;
  }
  if(Math.hypot(x-last.x,y-last.y)>=8)trail.unshift({x,y});
  if(trail.length>70)trail.length=70;
 }

 function towPoint(trail,lead,distance){
  let previous=lead;
  for(const current of trail){
   const dx=current.x-previous.x,dy=current.y-previous.y;
   const length=Math.hypot(dx,dy);
   if(length>=distance){
    const fraction=distance/length;
    return {x:previous.x+dx*fraction,y:previous.y+dy*fraction,flip:dx>0};
   }
   distance-=length;
   previous=current;
  }
  return {x:previous.x+distance,y:previous.y,flip:true};
 }

 class ExpansionScenery{
  constructor(scene){
   this.scene=scene;
   this.bakery=building(scene,bakery,"bakery",255);
   this.dairy=building(scene,dairy,"dairy",164);
   this.coop=building(scene,coop,"coop",142);
   this.market=building(scene,{x:1172,y:493},"market-awning",388);
   this.bakeryLabel=label(scene,bakery.x,bakery.y-67);
   this.bakerySite=scene.add.graphics().setDepth(442);
   this.cows=[{x:559,y:382},{x:425,y:398}].map((point,index)=>{
    const sprite=scene.add.image(point.x,point.y,art,"cow").setOrigin(.5,298/320)
     .setDisplaySize(index?89:104,index?89:104).setFlipX(Boolean(index)).setDepth(point.y).setVisible(false);
    const shadow=scene.add.ellipse(point.x,point.y-1,index?60:70,14,0x5e693b,.28)
     .setDepth(point.y-2).setVisible(false);
    return {sprite,shadow,size:index?89:104};
   });
   this.irrigation=farmRules.FIELDS.map(field=>irrigationView(scene,field));
   this.tow=scene.add.graphics().setDepth(-40);
   this.trail=[];
   this.trailers=trailerColors.map((color,index)=>{
    const sprite=scene.add.image(0,0,art,"trailer").setOrigin(.5,298/320).setTint(color)
     .setDisplaySize(94+index*6,94+index*6).setVisible(false);
    const shadow=scene.add.ellipse(0,0,84+index*6,17,0x53623c,.24).setVisible(false);
    const cargo=Array.from({length:2},()=>scene.add.image(0,0,"carrotArt",7).setOrigin(.5,.9).setVisible(false));
    return {sprite,shadow,cargo};
   });
   this.key="";
   this.lastMist=-Infinity;
  }

  draw(farm,time=0){
   const marketTier=farm.market?.tier||0;
   const business=farm.bakery;
   const current=`${marketTier}/${business?.level}/${business?.dairyLevel}/${business?.coopLevel}/${farm.unlocked>=6}`;
   if(current!==this.key){
    this.key=current;
    this.drawBuildings(farm,marketTier);
   }
   this.drawTrailers(farm);
   const animate=time-this.lastMist>=90;
   this.irrigation.forEach((view,field)=>{
    const level=farmRules.fieldOpened(farm,field)?farm.irrigation[field]:-1;
    if(level!==view.tier)drawIrrigation(view,level);
    if(level>=3&&animate)drawSprinklers(view,time);
   });
   if(animate){
    this.lastMist=time;
    this.cows.forEach(({sprite,size},index)=>{
     if(sprite.visible)sprite.setDisplaySize(size,size*(1+Math.sin(time/620+index)*.018));
    });
   }
  }

  drawBuildings(farm,marketTier){
   const {level=0,dairyLevel=0,coopLevel=0}=farm.bakery||{};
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
   this.bakeryLabel.setText(level===3?"Sunpatch Bakehouse":level?"Bakery":"＋ Bakery");
   setBuilding(this.bakery,level&&(level===1?"bakery":"bakery-grand"),[0,247,289,334][level]);
   setBuilding(this.dairy,dairyLevel&&"dairy",159+dairyLevel*10);
   setBuilding(this.coop,coopLevel&&"coop",128+coopLevel*13);
   this.cows.forEach(({sprite,shadow},index)=>{
    sprite.setVisible(dairyLevel>index);
    shadow.setVisible(sprite.visible);
   });
   setBuilding(this.market,marketTier&&(marketTier===1?"market-awning":"market-grand"),marketTier===2?442:390);
   this.scene.marketImage?.setVisible(!marketTier);
  }

  drawTrailers(farm){
   const count=farm.carrier===4?farm.trailers:0;
   const next=this.tow.clear();
   if(!count){this.trailers.forEach(view=>this.hideTrailer(view));return;}
   const scene=this.scene,driving=scene.vehicleActive;
   const lead=driving?{x:scene.heroX,y:scene.heroY}:scene.vehicleParkedAt;
   if(driving){
    const goal=scene.route?.[0];
    const dx=(goal?.x??lead.x+1)-lead.x,dy=(goal?.y??lead.y)-lead.y;
    const length=Math.hypot(dx,dy)||1;
    appendTrail(this.trail,lead.x,lead.y,dx/length,dy/length);
   }else this.trail.length=0;
   const marketParking=lead.x>950&&lead.x<1100;
   const parkedDirection=marketParking?-1:1;
   let previous=lead;
   let capacity=farmRules.CARRIERS[4].capacity;
   const crops=Object.entries(farm.loadedByCrop).filter(([,quantity])=>quantity>0).map(([crop])=>crop);
   this.trailers.forEach((view,index)=>{
    if(index>=count){this.hideTrailer(view);return;}
    const distance=105+index*trailerSpacing;
    const point=driving?towPoint(this.trail,lead,distance):
     {x:lead.x+distance*parkedDirection,y:lead.y-15-index*9,flip:parkedDirection>0};
    this.placeTrailer(view,point,previous,farm.loaded-capacity,crops,index);
    next.lineStyle(4,0x4f4934,.82).lineBetween(previous.x,previous.y-10,point.x,point.y-10);
    capacity+=farmRules.TRAILERS[index].capacity;
    previous=point;
   });
  }

  placeTrailer(view,{x,y,flip},previous,loaded,crops,index){
   view.sprite.setPosition(x,y).setFlipX(flip).setDepth(y).setVisible(true);
   view.shadow.setPosition(x,y-2).setDepth(y-2).setVisible(true);
   view.cargo.forEach((piece,item)=>{
    const crop=crops[(index+item)%crops.length];
    if(!crop||loaded<=item*5){piece.setVisible(false);return;}
    const texture=crop==="carrot"?"carrotArt":crop==="sugarcane"?art:"cropArt";
    const frame=crop==="carrot"?7:`${crop}-produce`;
    if(piece.texture.key!==texture||piece.frame.name!==frame)piece.setTexture(texture,frame);
    const approach=previous.x>x?1:-1;
    piece.setDisplaySize(39,38).setPosition(x+approach*(item*18-10),y-27-item*3).setDepth(y+1).setVisible(true);
   });
  }

  hideTrailer({sprite,shadow,cargo}){
   sprite.setVisible(false);shadow.setVisible(false);
   cargo.forEach(piece=>piece.setVisible(false));
  }

  blocked(farm,x,y){
   if(farm.bakery?.level&&Math.abs(x-bakery.x)<101&&y>bakery.y-66&&y<bakery.y-2)return true;
   if(farm.bakery?.dairyLevel&&Math.abs(x-dairy.x)<63&&y>dairy.y-48&&y<dairy.y)return true;
   return Boolean(farm.bakery?.coopLevel&&Math.abs(x-coop.x)<48&&y>coop.y-39&&y<coop.y);
  }

  hit(x,y){
   if(this.bakeryLabel.visible&&Math.abs(x-bakery.x)<114&&y>bakery.y-191&&y<bakery.y+16)return "bakery";
   if([this.dairy,this.coop].some(({sprite})=>sprite.visible&&sprite.getBounds().contains(x,y)))return "livestock";
   return null;
  }
 }

 window.SunpatchExpansionScene={preload,ExpansionScenery};
})();
