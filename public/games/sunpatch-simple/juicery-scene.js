/* Honeybrook press yard and decorative orchard blocks. No simulated objects are added. */
(function(root){
"use strict";
const catalog=root.SunpatchJuicery;
// Move west of the bakery and toward the existing Honeybrook path.
const SITE={x:1638,y:478,left:1468,right:1854,top:158,bottom:530};
const WIDTHS=[0,252,288,308,320];
const ANNEX_OFFSET=130;
const DOOR={x:SITE.x-65,y:SITE.y+11};
const LOADING={x:SITE.x+130,y:SITE.y+23};
const CREW={x:SITE.x-125,y:SITE.y+19};
function preload(scene){
 scene.load.image("juicery-annex","/games/sunpatch-simple/sprites/juicery-annex.webp");
 scene.load.image("juicery-building","/games/sunpatch-simple/sprites/juicery-building.webp");
}
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const fruitColors={cacao:0x9c5131,grape:0x8b547f,kiwi:0xa18440,peach:0xf08b63,cherry:0xb13959,apple:0xcb4b43,orange:0xe58a34};
function renderBlock(g,x,y,id,stage,level){
 const vine=id==="grape"||id==="kiwi",ripe=stage==="ready";
 const density=level>=7?5:level>=5?4:3;
 g.fillStyle(0x62513a,.38).fillEllipse(x,y+17,164,64);
 for(let row=0;row<2;row++){
  const ground=y+row*25-12;
  g.fillStyle(row?0x795135:0x846040,.94).fillRoundedRect(x-78,ground+8,156,16,7);
  if(vine){
   g.lineStyle(3,0x6c4731).lineBetween(x-69,ground-19,x+69,ground-19);
   for(const offset of [-66,-21,21,66])g.lineStyle(4,0x966644).lineBetween(x+offset,ground+9,x+offset,ground-24);
  }
  if(stage==="planted"){
   for(let i=0;i<density;i++)g.fillStyle(0xc19256).fillEllipse(x-62+i*124/(density-1),ground+13,10,5);
   continue;
  }
  for(let i=0;i<density;i++){
   const center=x-62+i*124/(density-1),height=vine?12:ripe?31:22;
   if(!vine)g.lineStyle(4,0x82503c).lineBetween(center,ground+12,center,ground-height);
   g.fillStyle(0x3b613a).fillEllipse(center,ground-height+4,vine?36:29,vine?17:26);
   g.fillStyle(0x6b8846).fillEllipse(center-4,ground-height,vine?28:24,vine?12:20);
   if(ripe)for(const [dx,dy] of [[-9,1],[4,5],[8,-7]]){
    g.fillStyle(fruitColors[id]);
    if(id==="cacao")g.fillEllipse(center+dx,ground-height+dy,6,11);else g.fillCircle(center+dx,ground-height+dy,4);
   }
  }
 }
}
// The approved plant canvases share a ground anchor at (192,372).
// Only request the stage actually present in a bed; missing artwork keeps the
// previous procedural rendering usable instead of blocking game startup.
const orchardPath="/games/sunpatch-simple/sprites/orchard-approved/";
const stages=["01-seedling","02-sapling","03-young","04-flowering","05-unripe","06-ripe"];
const sceneImages=new WeakMap();
function growthStage(stage,ratio=0,regrowth=false){
 if(stage==="ready")return 5;
 if(stage==="planted")return regrowth?3:0;
 if(stage!=="growing")return -1;
 const progress=Number.isFinite(ratio)?Math.max(0,Math.min(1,ratio)):0;
 return regrowth?(progress<.5?3:4):Math.min(4,Math.floor(progress*5));
}
function stageImage(scene,id,index){
 let cache=sceneImages.get(scene);
 if(!cache){cache=new Map();sceneImages.set(scene,cache);}
 const url=orchardPath+id+"/growth/"+stages[index]+".png";
 if(!cache.has(url)){
  const record={image:new Image(),ready:false};
  cache.set(url,record);
  record.image.onload=()=>{
   record.ready=true;
   if(scene.sys?.isActive()&&scene.bedViews)scene.drawBeds();
  };
  record.image.onerror=()=>{record.ready=false;console.warn("Optional orchard artwork unavailable: "+url);};
  record.image.src=url;
 }
 const record=cache.get(url);
 return record.ready?record.image:null;
}
function approvedBlock(scene,id,index,density,image){
 const key="approved-orchard-"+id+"-"+index+"-"+density;
 if(scene.textures.exists(key))return key;
 const texture=scene.textures.createCanvas(key,176,110),ctx=texture.getContext();
 const count=density>=7?5:density>=5?4:3;
 // Existing bed footprint, two rows, fixed canvas scaling across growth stages.
 // The front row is painted last so overlapping trees look natural.
 ctx.fillStyle="rgba(98,81,58,.38)";
 ctx.beginPath();ctx.ellipse(88,64,82,32,0,0,Math.PI*2);ctx.fill();
 for(let row=0;row<2;row++){
  const ground=58+row*25;
  ctx.fillStyle=row?"#795135":"#846040";
  ctx.beginPath();ctx.roundRect(10,ground-3,156,15,7);ctx.fill();
 }
 const size=count===5?59:64;
 for(let row=0;row<2;row++){
  const ground=58+row*25;
  for(let i=0;i<count;i++){
   const x=28+i*120/(count-1);
   ctx.drawImage(image,x-size/2,ground-size*372/384,size,size);
  }
 }
 texture.refresh();return key;
}
function blockTexture(scene,id,stage,level,ratio=0,regrowth=false){
 const density=level>=7?7:level>=5?5:0;
 const index=growthStage(stage,ratio,regrowth);
 if(index>=0&&Object.hasOwn(catalog.FRUIT,id)){
  const image=stageImage(scene,id,index);
  if(image)return approvedBlock(scene,id,index,density,image);
 }
 const planted=(stage==="planted"&&!regrowth)||stage==="empty";
 const crop=planted?(id==="grape"||id==="kiwi"?"grape":"apple"):id;
 const phase=planted?"planted":stage==="planted"?"growing":stage;
 const key="orchard-"+crop+"-"+phase+"-"+density;
 if(!scene.textures.exists(key)){
  const brush=scene.make.graphics({x:0,y:0,add:false});
  renderBlock(brush,88,47,crop,phase,density);
  brush.generateTexture(key,176,110);
  brush.destroy();
 }
 return key;
}
function create(scene){
 const yard=scene.add.graphics().setDepth(-25),status=scene.add.graphics().setDepth(SITE.y+3);
 const mainArt=scene.textures.exists("juicery-building"),annexArt=scene.textures.exists("juicery-annex");
 const building=scene.add.image(SITE.x,SITE.y,mainArt?"juicery-building":"estateArt",mainArt?undefined:"creamery").setOrigin(.5,1).setDepth(SITE.y).setVisible(false);
 const annex=scene.add.image(SITE.x+ANNEX_OFFSET,SITE.y-11,"juicery-annex").setOrigin(.5,1).setDepth(SITE.y-1).setVisible(false);
 const title=scene.add.text(SITE.x,SITE.y+4,"",{
  fontFamily:"Trebuchet MS, sans-serif",fontStyle:"bold",fontSize:"14px",color:"#fff6d8",stroke:"#30412d",strokeThickness:4
 }).setOrigin(.5,0).setDepth(SITE.y+2).setVisible(false);
 let lastTier=-1,lastActive=null,lastFrame=0;
 function paint(level){
  const {x,y}=SITE,width=WIDTHS[level]||208;
  yard.clear();
  // Join the enlarged forecourt to the existing east field lane.
  yard.fillStyle(0xc6ac77,.9).fillRoundedRect(x-25,y+27,50,58,17);
  yard.fillStyle(0xe6c995).fillRoundedRect(x-20,y+28,40,55,15);
  yard.fillStyle(0x51694b,.22).fillEllipse(x,y-1,width+12,35);
  yard.fillStyle(0xad9370,.95).fillRoundedRect(x-width*.5,y-11,width,49,11);
  yard.fillStyle(0xd7c39e).fillRoundedRect(x-width*.5+3,y-10,width-6,44,9);
  for(let i=0;i<Math.floor(width/24);i++){
   const left=x-width*.5+10+i*24;
   yard.lineStyle(1,0xae9473,.55).lineBetween(left,y+8,left+6,y+29);
  }
  yard.fillStyle(0xe7daba).fillRoundedRect(DOOR.x-15,y+1,32,26,4);
  yard.fillStyle(0xbb9b71).fillRoundedRect(LOADING.x-21,LOADING.y-10,42,21,5);
  yard.fillStyle(0xb49f76).fillRoundedRect(CREW.x-18,CREW.y-10,35,20,4);
  if(level>=3)yard.fillStyle(0xceba91).fillRoundedRect(x+80,y-14,level>=4?140:115,50,8);
  if(level>=2)yard.fillStyle(0xe8d1a0).fillRoundedRect(x+42,y+34,91,8,4);
  if(level>=3){
   for(let i=0;i<level;i++){
    const bx=LOADING.x-43+i*15,by=y+20+(i%2)*9;
    yard.fillStyle(0x836845).fillRoundedRect(bx,by,13,10,2).fillStyle(0xbfa56e).fillRoundedRect(bx+1,by+1,11,4,2);
   }
  }
  building.setVisible(Boolean(level));
  if(level){const scale=width/building.width;building.setScale(scale,scale);}
  annex.setVisible(annexArt&&level>=3);
  if(level>=3){const scale=(level>=4?180:148)/annex.width;annex.setScale(scale,scale);}
  title.setText(level?["","Juice Shed","Sunpatch Juicery","Bottling Hall","Cold Press Works"][level]:"Juicery site");
 }
 let visible=false;
 return {
  hide(){
   if(!visible)return;
   visible=false;
   for(const node of [yard,building,annex,title,status])node.setVisible(false);
  },
  update(farm,time){
   const available=farm.unlocked>12,level=farm.juicery.tier,active=Boolean(farm.juicery.job||farm.juicery.run);
   if(!available){this.hide();return;}
   visible=true;
   yard.setVisible(true);building.setVisible(Boolean(level));annex.setVisible(annexArt&&level>=3);title.setVisible(true);status.setVisible(true);
   if(lastTier!==level){lastTier=level;paint(level);}
   if(active!==lastActive||active&&!motion.matches&&time>=lastFrame){
    status.clear();lastActive=active;lastFrame=time+160;
    if(active){
     const progress=motion.matches?.3:(time%1600)/1600;
     status.fillStyle(0xffd76a,.72).fillCircle(LOADING.x-10+progress*24,LOADING.y-35,2.9);
    }
   }
  },
  hit(farm,x,y){
   if(farm.unlocked<=12||x<SITE.left||x>SITE.right||y<SITE.top||y>SITE.bottom)return "";
   if(farm.juicery.tier&&y>SITE.y){
    if(Math.abs(x-LOADING.x)<22&&Math.abs(y-LOADING.y)<14)return "stock";
    if(Math.abs(x-CREW.x)<18&&Math.abs(y-CREW.y)<13)return "crew";
   }
   return "press";
  },
  blocked(farm,x,y){
   const width=WIDTHS[farm.juicery.tier];
   const main=width>0&&Math.abs(x-SITE.x)<width*.47&&y>SITE.y-41&&y<SITE.y-2;
   const wing=farm.juicery.tier>=3&&x>SITE.x+ANNEX_OFFSET-22&&x<SITE.x+(farm.juicery.tier>=4?212:194)&&y>SITE.y-44&&y<SITE.y-12;
   return main||wing;
  }
 };
}
root.SunpatchJuiceryScene={create,preload,blockTexture,growthStage,SITE,DOOR,LOADING,CREW};
})(window);
