/* Sunpatch Farm • simple illustrated Phaser experience.  No real AvoLog data. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const rules=window.SunpatchSimple;
const guideDialog=$("guide");
const settingsDialog=$("settings");
const resetDialog=$("resetFarm");
if(!window.Phaser||!rules){
 $("loading").style.display="none";$("fatal").style.display="flex";
 $("fatalText").textContent="The game files did not load. Please reload.";return;
}
const W=1400,H=1080, S=rules.PLOTS, STAGE=$("stage");
const FARM_START={x:540,y:958};
const MARKET={
 x:1172,y:493,approach:{x:1088,y:550},alternate:{x:1118,y:556},
 hit:{left:1045,right:1320,top:244,bottom:574}
};
const VEHICLE_PARKING={x:570,y:599};
const VEHICLE_LANE={x:630,y:553};
const UPGRADE={
 x:450,y:585,approach:{x:487,y:633},alternate:{x:440,y:654},
 hit:{left:365,right:519,top:480,bottom:620}
};
const BED_WIDTH=180,BED_HEIGHT=122,BED_FRONT=40;
const MOTION=window.matchMedia("(prefers-reduced-motion: reduce)");
const LABEL_FONT="Trebuchet MS,system-ui,sans-serif";
const SPRITES="/games/sunpatch-simple/sprites/";
// The new atlas frames share fixed contact rows for boots and stall bases.
const FARMER_GROUND=262/272;
const STALL_GROUND=297/320;
const VENDOR_GROUND=301/320;
const FARMER_SCALE=.465;
const CARRY_FRAME_PADDING=6;
const CARRIER_ART=["hands","basket","large-basket","wheelbarrow","tractor"];
const storage={
 get(k){try{return localStorage.getItem(k)}catch{return null}},
 set(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}}
};
let key="avolog-sunpatch-simple-guest-v1",state=rules.initial(),scene=null;
let feedbackTimer=0,uiClock=0,resetId;
function modalOpen(){return guideDialog.open||settingsDialog.open||resetDialog.open;}
function readSaved(savedKey){
 try{return JSON.parse(storage.get(savedKey));}catch{return null;}
}
function save(){
 // A tab with in-flight farm actions must not restore a save another tab reset.
 if(readSaved(key)?.resetId!==resetId){
  const activeKey=key;
  queueMicrotask(()=>{if(key===activeKey)openSaved(activeKey);});
  return;
 }
 storage.set(key,JSON.stringify({...state,resetId}));
}
function openSaved(next){
 const raw=readSaved(next);
 const restart=next!==key||raw?.resetId!==resetId;
 key=next;
 resetId=raw?.resetId;
 state=rules.normalize(raw);
 $("feedback").classList.remove("show");
 if(scene){
  if(restart){
   if(resetDialog.open)resetDialog.close();
   scene.restoreFarmStart();
  }
  scene.resetTransport();
  scene.keepHeroOnPath();
  scene.drawHeroPose();
  scene.drawBeds();
  scene.renderHUD();
 }
}
function feedback(text){
 $("feedback").textContent=text;$("feedback").classList.add("show");
 clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>$("feedback").classList.remove("show"),2000);
}
function renderHUD(){
 function setText(id,value){
  const element=$(id);
  const text=String(value);
  if(element.textContent!==text)element.textContent=text;
 }
 setText("coin",state.coins);
 setText("beds",`Beds ${state.unlocked} / ${rules.TOTAL}`);
 setText("carry",`Carrots ${state.carried} / ${rules.capacity(state)}`);
 const equipment=rules.CARRIERS[state.carrier];
 const parking=scene?.destination?.kind==="park-vehicle";
 const movingCargo=scene?.vehicleActive||scene?.destination?.kind==="board-vehicle";
 const objective=movingCargo?{
  action:"wait",icon:equipment.icon,
  label:parking?`Parking the ${equipment.name.toLowerCase()}`:"Taking carrots to market",
  detail:parking?"Water and harvest again on foot":`Sale value ${state.carried*rules.HARVEST_VALUE} coins`
 }:rules.guide(state);
 setText("objectiveIcon",objective.icon);
 setText("objectiveLabel",objective.label);
 setText("objectiveDetail",objective.detail);
 $("objectiveBtn").setAttribute("aria-disabled",String(!scene||objective.action==="wait"||objective.action==="none"));
 const next=rules.CARRIERS[state.carrier+1];
 $("sellBtn").disabled=!scene||movingCargo||state.carried===0;
 setText("sellBtn",state.carried?`Sell · ${state.carried*rules.HARVEST_VALUE} coins`:"Sell");
 $("upgradeBtn").hidden=!next;
 $("upgradeBtn").disabled=!scene||movingCargo||!rules.canUpgrade(state);
 if(next){
  setText("upgradeName",next.name);
  setText("upgradePrice",`${next.price} coins`);
  $("upgradeBtn").setAttribute("aria-label",`Buy ${next.name} for ${next.price} coins. Holds ${next.capacity} carrots.`);
 }
 setText("settingsEquipment",`${equipment.name} · Holds ${equipment.capacity} ${equipment.capacity===1?"carrot":"carrots"}`);
 if(scene)scene.updateStations();
}
$("objectiveBtn").addEventListener("click",()=>scene?.performGuide());
$("sellBtn").addEventListener("click",()=>scene?.goToMarket());
$("upgradeBtn").addEventListener("click",()=>scene?.goToUpgrade());
$("settingsBtn").addEventListener("click",()=>{
 if(scene){
  scene.pointerDrag=null;
  scene.input.keyboard?.resetKeys();
 }
 settingsDialog.showModal();
});
$("closeSettings").addEventListener("click",()=>settingsDialog.close());
$("helpBtn").addEventListener("click",()=>{
 settingsDialog.close();
 guideDialog.showModal();
});
$("closeGuide").addEventListener("click",()=>guideDialog.close());
$("resetBtn").addEventListener("click",()=>{
 settingsDialog.close();
 $("resetError").hidden=true;
 resetDialog.showModal();
});
$("cancelReset").addEventListener("click",()=>resetDialog.close());
$("confirmReset").addEventListener("click",()=>{
 const fresh={...rules.initial(),resetId:`${Date.now()}-${Math.random().toString(36).slice(2)}`};
 if(!storage.set(key,JSON.stringify(fresh))){
  const error=$("resetError");
  error.hidden=false;
  error.textContent="This browser couldn’t save the reset. Try again.";
  return;
 }
 openSaved(key);
 feedback("Your new farm is ready.");
});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&!e.repeat&&!modalOpen()&&window.parent!==window){
  window.parent.postMessage({type:"AVO_FARM_EXIT_FULLSCREEN"},location.origin);
 }
});
window.addEventListener("message",e=>{
 if(window.parent===window||e.source!==window.parent||e.origin!==location.origin||
   e.data?.type!=="AVO_FARM_INIT")return;
 const id=String(e.data.accountId||"").replace(/[^a-zA-Z0-9-]/g,"").slice(0,120);
 const next=id?"avolog-sunpatch-simple-"+id+"-v1":"avolog-sunpatch-simple-guest-v1";
 if(next!==key)openSaved(next);
});
window.addEventListener("storage",e=>{if(e.key===key)openSaved(key);});
STAGE.addEventListener("contextmenu",e=>e.preventDefault());
new ResizeObserver(()=>{
 const bottom=window.innerHeight-$("footer").getBoundingClientRect().top+10;
 document.body.style.setProperty("--feedback-bottom",`${bottom}px`);
}).observe($("footer"));
openSaved(key);
class LittleFarm extends Phaser.Scene{
 constructor(){
  super({key:"LittleFarm"});
  this.heroX=FARM_START.x;this.heroY=FARM_START.y;
  this.facing="front";this.sideFlipped=false;this.isWalking=false;this.walkCycle=0;
  this.route=[];this.destination=null;this.pointerDrag=null;
  this.vehicleActive=false;this.vehicleParkedAt=VEHICLE_PARKING;
  this.bedViews=[];this.hero=null;this.shadow=null;
  this.actionPoseUntil=0;this.tintClock=0;this.stuckTime=0;
  this.actionType=null;this.actionFacingX=0;
  this.trees=[[83,310,.9],[195,209,.63],[360,186,.88],[505,213,.71],
   [673,166,.64],[870,207,.88],[1045,157,.72],[1290,218,1.05],
   [111,982,1.05],[1305,910,1]];
 }
 restoreFarmStart(){
  this.pointerDrag=null;
  this.input.keyboard?.resetKeys();
  this.heroX=FARM_START.x;this.heroY=FARM_START.y;
  this.facing="front";this.sideFlipped=false;this.walkCycle=0;
  this.actionType=null;this.actionPoseUntil=0;
 }
 preload(){
  this.load.spritesheet("farmArt","/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.atlas("farmer",SPRITES+"farmer_frames.webp",SPRITES+"farmer_frames.json");
  this.load.atlas("market",SPRITES+"market_frames.webp",SPRITES+"market_frames.json");
  this.load.atlas("carry",SPRITES+"carry_frames.webp",SPRITES+"carry_frames.json");
  this.load.spritesheet("carrotArt","/games/sunpatch-simple/sprites/carrot_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.spritesheet("carrotRemaining","/games/sunpatch-simple/sprites/remaining_carrots.webp",{frameWidth:256,frameHeight:256});
  this.load.image("goldCoin","/games/sunpatch-simple/sprites/gold_coin.webp");
  this.load.on("loaderror",file=>{
   $("loading").style.display="none";$("fatal").style.display="flex";
   $("fatalText").textContent="Artwork could not load: "+file.key;});
 }
 create(){
  scene=this;
  // These cells share a soil footprint. Trim every frame to the same rectangle
  // so the front rail stays put as leaves grow or individual carrots are picked.
  for(const [key,count] of [["carrotArt",4],["carrotRemaining",8]]){
   const texture=this.textures.get(key);
   for(let i=0;i<count;i++){
    const cell=texture.get(i);
    texture.add("bed-"+i,0,cell.cutX+14,cell.cutY+42,227,154);
   }
  }
  this.drawWorld();
  this.buildBeds();
  this.shadow=this.add.ellipse(this.heroX,this.heroY-3,56,17,0x405d2f,.25);
  this.hero=this.add.image(this.heroX,this.heroY,"farmer","front-idle")
   .setOrigin(.5,FARMER_GROUND).setScale(FARMER_SCALE).setDepth(this.heroY+9);
  this.parkedVehicle=this.add.image(0,0,"carry","wheelbarrow-park")
   .setScale(FARMER_SCALE).setVisible(false);
  this.parkedShadow=this.add.ellipse(0,0,110,18,0x405d2f,.18).setVisible(false);
  this.buildStations();
  this.drawBeds();
  this.input.on("pointerdown",pointer=>{
   if(modalOpen())return;
   this.pointerDrag={id:pointer.id,x:pointer.x,y:pointer.y,
    moved:false,dx:0,dy:0};
  });
  this.input.on("pointermove",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id||!pointer.isDown)return;
   d.dx=pointer.x-d.x;d.dy=pointer.y-d.y;
   if(!d.moved&&Math.hypot(d.dx,d.dy)>16){
    d.moved=true;
    this.cancelWalk();
   }
  });
  this.input.on("pointerup",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id)return;
   this.pointerDrag=null;
   if(!d.moved&&!modalOpen()){
    const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
    this.onTap(p.x,p.y);
   }
  });
  this.input.on("pointerupoutside",()=>{this.pointerDrag=null;});
  this.input.on("gameout",()=>{this.pointerDrag=null;});
  this.keys=this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT");
  const fit=()=>this.fitCamera();
  const overlaySize=new ResizeObserver(fit);
  overlaySize.observe($("top"));
  overlaySize.observe($("footer"));
  this.scale.on("resize",fit);
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
   overlaySize.disconnect();
   this.scale.off("resize",fit);
  });
  this.drawHeroPose();this.renderHUD();fit();
  $("loading").style.display="none";
 }
 drawWorld(){
  const bg=this.add.graphics().setDepth(-10000);
  bg.fillStyle(0xa9cd7b);bg.fillRect(0,0,W,H);
  bg.fillStyle(0xbad98b,.85);bg.fillEllipse(490,68,1450,420);
  bg.fillStyle(0x8fb65b,.44);bg.fillEllipse(206,946,610,400);bg.fillEllipse(1320,899,540,560);
  bg.fillStyle(0xc3db89,.6);bg.fillEllipse(760,940,930,298);
  bg.fillStyle(0x83a952,.18);bg.fillRoundedRect(510,614,606,303,58);
  bg.fillStyle(0xc2d884,.52);bg.fillRoundedRect(506,607,606,300,61);

  // Build soft path joins and keep the dirt behind the garden, between the buildings.
  const paths=[
   [[346,501],[440,540],[544,558],[690,561],[850,560],[1011,549],[1128,507]],
   [[525,553],[485,679],[483,797],[526,936]]
  ];
  const path=this.add.graphics().setDepth(-7000);
  for(const [width,color,offset] of [[82,0xbb9d63,7],[74,0xe2bd88,0],[57,0xeac696,0]]){
   path.lineStyle(width,color);path.fillStyle(color);
   for(const points of paths){
    path.beginPath();
    path.moveTo(points[0][0],points[0][1]+offset);
    for(const [x,y] of points.slice(1))path.lineTo(x,y+offset);
    path.strokePath();
    for(const [x,y] of points)path.fillCircle(x,y+offset,width/2);
   }
  }
  this.vehiclePullout=this.add.graphics().setDepth(-7001);
  for(const [width,color,offset] of [[58,0xbb9d63,5],[52,0xe2bd88,0],[40,0xeac696,0]]){
   const {x,y}=VEHICLE_PARKING;
   this.vehiclePullout.lineStyle(width,color);
   this.vehiclePullout.lineBetween(VEHICLE_LANE.x,VEHICLE_LANE.y,x,y+offset);
   this.vehiclePullout.fillStyle(color).fillEllipse(x,y+offset,width+55,width*.84);
  }

  const rand=new Phaser.Math.RandomDataGenerator(["sunpatch-small-farm"]);
  const ground=this.add.graphics().setDepth(-6900);
  for(let i=0;i<170;i++){
   const x=rand.integerInRange(30,1370),y=rand.integerInRange(105,1030);
   if(x>430&&x<1135&&y>490&&y<920)continue;
   if(i%5===0){
    const petal=[0xffe595,0xfff6dd,0xf5acac][Math.floor(i/5)%3];
    ground.fillStyle(petal,.9);ground.fillCircle(x,y,3.5);ground.fillCircle(x+5,y+4,3);
    ground.fillStyle(0xe5a347);ground.fillCircle(x,y,1.3);
   }else{
    ground.fillStyle(0x648f45,.30);
    ground.fillEllipse(x,y,rand.integerInRange(3,9),3);
   }
  }

  const fence=this.add.graphics().setDepth(-6000);
  for(const x of [47,1350]){
   fence.lineStyle(8,0xd9c89b);
   fence.lineBetween(x,309,x,935);
   fence.lineStyle(6,0xfff4cc);
   fence.lineBetween(x-7,310,x-7,935);
   for(let y=310;y<945;y+=66){
    fence.fillStyle(0xfff3ce);fence.fillRoundedRect(x-10,y-16,17,31,5);
    fence.fillStyle(0xe1c998);fence.fillRoundedRect(x+3,y-13,4,28,2);
   }
  }
  for(const [x,y,size] of this.trees){
   this.add.ellipse(x,y-4,122*size,30*size,0x507743,.22).setDepth(y-7);
   this.add.image(x,y,"farmArt",2).setOrigin(.5,1).setDisplaySize(197*size,197*size).setDepth(y);
  }
  this.add.image(196,848,"farmArt",9).setOrigin(.5,.88).setDisplaySize(292,292).setDepth(820);
  this.add.image(338,837,"farmArt",10).setOrigin(.5,.882).setDisplaySize(147,147).setDepth(837);
  this.add.image(1234,942,"farmArt",11).setOrigin(.5,.876).setDisplaySize(171,171).setDepth(942);
  this.add.ellipse(287,501,284,49,0x5d713d,.24).setDepth(494);
  this.add.image(287,505,"farmArt",0).setOrigin(.5,1).setDisplaySize(343,343).setDepth(508);
 }
 buildBeds(){
  this.bedViews=S.map(pos=>({
   shade:this.add.graphics().setDepth(pos.y-45),
   art:this.add.image(pos.x,pos.y+BED_FRONT,"carrotArt","bed-0")
    .setOrigin(.5,1).setDisplaySize(BED_WIDTH,BED_HEIGHT).setDepth(pos.y+BED_FRONT),
   progress:this.add.graphics().setDepth(pos.y+BED_FRONT+1),
   marker:this.add.text(pos.x,pos.y-73,"",{
    fontFamily:LABEL_FONT,fontSize:"30px",fontStyle:"bold",
    color:"#fff9da",stroke:"#466139",strokeThickness:5,
   }).setOrigin(.5).setDepth(pos.y+BED_FRONT+2),
   count:this.add.text(pos.x+66,pos.y+21,"",{
    fontFamily:LABEL_FONT,fontSize:"25px",fontStyle:"bold",
    color:"#fff9da",stroke:"#593b24",strokeThickness:5
   }).setOrigin(.5).setDepth(pos.y+BED_FRONT+3)
  }));
 }
 drawBeds(){
  const now=Date.now();
  const guide=rules.guide(state,now);
  this.bedViews.forEach(({shade,art,progress,marker,count},i)=>{
   const {x,y}=S[i],crop=state.plots[i];
   const open=i<state.unlocked,next=i===state.unlocked;
   const active=i===guide.index;
   const growing=open&&crop.phase==="growing",ready=open&&crop.phase==="ready";
   const ratio=growing?Phaser.Math.Clamp((now-crop.wateredAt)/rules.GROW_MS,0,1):0;
   const frame=ready?Math.min(8,crop.remaining)-1:growing?(ratio<.53?2:3):
    open&&crop.phase==="planted"?1:0;
   art.setVisible(open||next).setAlpha(open?1:active?.78:.39);
   if(open||next)art.setTexture(ready?"carrotRemaining":"carrotArt","bed-"+frame);
   shade.clear();
   progress.clear();
   if(open||next){
    if(active){
     shade.fillStyle(0xffec9f,.84);
     shade.fillEllipse(x,y+8,188,100);
    }
    shade.fillStyle(0x4d5831,.2);
    shade.fillEllipse(x+2,y+14,179,75);
   }
   if(growing){
    progress.fillStyle(0x436335,.8);progress.fillRoundedRect(x-40,y+46,80,8,4);
    progress.fillStyle(0xf6dd83);progress.fillRoundedRect(x-39,y+47,78*ratio,6,3);
   }
   const phaseIcon={empty:"🌱",planted:"💧",ready:"🥕"}[crop.phase];
   const markerText=next?(active?"＋ "+rules.nextCost(state):"＋"):
    active&&open?(growing?Math.ceil((1-ratio)*rules.GROW_MS/1000)+"s":phaseIcon||""):"";
   marker.setText(markerText).setVisible(Boolean(markerText)).setY(next?y:y-74);
   count.setText(ready?String(crop.remaining):"").setVisible(ready);
  });
 }
 renderHUD(){renderHUD();}
 fitCamera(){
  const w=this.scale.width,h=this.scale.height;
  if(!w||!h)return;
  const narrow=w<620,short=h<530;
  const topInset=Math.min(h*.18,$("top").getBoundingClientRect().bottom+10);
  const bottomInset=Math.min(h*.36,h-$("footer").getBoundingClientRect().top+13);
  const left=narrow?352:52,right=1351;
  const top=short?256:narrow?191:86,bottom=short?967:1010;
  const safeHeight=h-topInset-bottomInset;
  const zoom=Math.min((w-16)/(right-left),safeHeight/(bottom-top),1.5);
  const centerX=(left+right)/2,centerY=(top+bottom)/2;
  this.visibleGround={
   left:centerX-w/(2*zoom)+34,right:centerX+w/(2*zoom)-34,
   top:centerY-safeHeight/(2*zoom)+90,bottom:centerY+safeHeight/(2*zoom)-13
  };
  const camera=this.cameras.main;
  camera.setZoom(zoom);
  camera.centerOn(centerX,centerY+(bottomInset-topInset)/(2*zoom));
  camera.setBackgroundColor("#a9cd7b");
 }
 blocked(x,y){
  if(x<35||x>W-35||y<90||y>H-28)return true;
  // Only the occupied footprint of decorative art blocks passage.
  if(x>138&&x<433&&y>400&&y<509)return true; // farmhouse base
  if(x>1030&&x<1315&&y>405&&y<493)return true; // market counter
  if(Math.hypot((x-196)/1.95,y-798)<66)return true; // pond
  if(Math.hypot(x-338,y-828)<26)return true; // water barrel
  if(Math.hypot(x-1260,y-525)<22)return true; // vendor
  if(Math.hypot((x-1234)/1.4,y-924)<45)return true; // hay and crates
  if(rules.canUpgrade(state)&&Math.hypot(x-UPGRADE.x,y-UPGRADE.y)<32)return true;
  for(const [tx,ty,size] of this.trees){
   if(Math.hypot(x-tx,y-ty)<26*size)return true;
  }
  // Future beds are walkable until their placeholder is shown.
  for(let i=0;i<Math.min(S.length,state.unlocked+1);i++){
   const p=S[i];
   if(y>p.y-42&&y<p.y+BED_FRONT&&Math.abs(x-p.x)<BED_WIDTH/2-4)return true;
  }
  return false;
 }
 keepHeroOnPath(){
  if(!this.blocked(this.heroX,this.heroY))return;
  // Expansion or a loaded save can place a new object at the farmer's feet.
  for(let radius=8;radius<=160;radius+=8){
   for(let direction=0;direction<8;direction++){
    const angle=direction*Math.PI/4;
    const x=this.heroX+Math.cos(angle)*radius,y=this.heroY+Math.sin(angle)*radius;
    if(this.blocked(x,y))continue;
    this.heroX=x;
    this.heroY=y;
    return;
   }
  }
  this.heroX=540;
  this.heroY=958;
 }
 // Check the full segment so a large frame step cannot jump through a bed.
 canStep(x,y){
  const distance=Math.hypot(x-this.heroX,y-this.heroY);
  const count=Math.max(1,Math.ceil(distance/2));
  for(let i=1;i<=count;i++){
   const t=i/count;
   if(this.blocked(this.heroX+(x-this.heroX)*t,this.heroY+(y-this.heroY)*t))return false;
  }
  return true;
 }
 resetTransport(){
  this.vehicleActive=false;
  this.vehicleParkedAt=VEHICLE_PARKING;
  this.cancelWalk();
 }
 cancelWalk(){
  if(this.vehicleActive)return;
  const wasBoarding=this.destination?.kind==="board-vehicle";
  this.destination=null;this.route=[];this.isWalking=false;this.stuckTime=0;
  this.waterTask?.remove();
  this.waterTask=null;
  if(wasBoarding)this.renderHUD();
 }
 onTap(x,y){
  if(this.vehicleActive)return;
  const bed=S.findIndex((p,i)=>i<=state.unlocked&&
   Math.abs(x-p.x)<95&&y>p.y-79&&y<p.y+56);
  if(bed>=0){this.goToBed(bed,bed===state.unlocked?"unlock":"farm");return;}
  const contains=({hit})=>x>=hit.left&&x<=hit.right&&y>=hit.top&&y<=hit.bottom;
  if(contains(MARKET)){this.goToMarket();return;}
  if(rules.canUpgrade(state)&&contains(UPGRADE)){this.goToUpgrade();return;}
  this.goToGround(x,y);
 }
 performGuide(){
  if(this.vehicleActive||modalOpen())return;
  const step=rules.guide(state);
  if(step.action==="sell"){this.goToMarket();return;}
  if(step.action==="upgrade"){this.goToUpgrade();return;}
  if(step.action==="unlock"){this.goToBed(step.index,"unlock");return;}
  if(["plant","water","harvest"].includes(step.action))this.goToBed(step.index,"farm");
 }
 safePath(point){
  return rules.searchPath({x:this.heroX,y:this.heroY},point,
   (x,y)=>this.blocked(x,y),{step:24,width:W,height:H});
 }
 approachFor(index,exclude=[]){
  const p=S[index];
  // Test every side automatically, not just a single entry point.
  const candidates=[];
  for(const radius of [105,125,145,166]){
   for(let t=0;t<16;t++){
    const angle=t*Math.PI/8;
    candidates.push({x:p.x+radius*Math.cos(angle),y:p.y+radius*Math.sin(angle)});
   }
  }
  candidates.sort((a,b)=>Math.hypot(a.x-this.heroX,a.y-this.heroY)-
                            Math.hypot(b.x-this.heroX,b.y-this.heroY));
  let best=null,shortest=Infinity,found=0;
  for(const point of candidates){
   if(this.blocked(point.x,point.y)||
     exclude.some(e=>Math.hypot(e.x-point.x,e.y-point.y)<22))continue;
   const route=this.safePath(point);
   if(!route||!route.length)continue;
   let length=0,prev={x:this.heroX,y:this.heroY};
   for(const node of route){length+=Math.hypot(node.x-prev.x,node.y-prev.y);prev=node;}
   if(length<shortest){shortest=length;best={route,point};}
   if(++found>=3)break;
  }
  return best;
 }
 buildStations(){
  this.marketGlow=this.add.ellipse(MARKET.x,MARKET.y+24,296,64,0xffe296,0).setDepth(490);
  this.add.ellipse(MARKET.x,MARKET.y+4,274,47,0x5d713d,.24).setDepth(492);
  this.marketImage=this.add.image(MARKET.x,MARKET.y,"market","empty")
   .setOrigin(.5,STALL_GROUND).setDisplaySize(348,348).setDepth(MARKET.y);
  this.add.ellipse(1260,525,53,16,0x53653a,.24).setDepth(521);
  this.vendor=this.add.image(1260,525,"market","vendor")
   .setOrigin(.5,VENDOR_GROUND).setDisplaySize(108,108).setDepth(525);
  this.marketText=this.add.text(MARKET.x,MARKET.y-166,"",{
   fontFamily:LABEL_FONT,fontSize:"32px",fontStyle:"bold",
   color:"#fff7cf",stroke:"#6c4227",strokeThickness:7
  }).setOrigin(.5).setDepth(610);
  this.stationShadow=this.add.ellipse(UPGRADE.x,UPGRADE.y+1,56,16,0x53653a,.24).setDepth(UPGRADE.y-4);
  this.stationImage=this.add.image(UPGRADE.x,UPGRADE.y,"carrotArt",14)
   .setOrigin(.5,.94).setDisplaySize(65,65).setDepth(UPGRADE.y);
  this.stationText=this.add.text(UPGRADE.x,UPGRADE.y-74,"",{
   fontFamily:LABEL_FONT,fontSize:"26px",fontStyle:"bold",
   color:"#fff7cf",stroke:"#587147",strokeThickness:6
  }).setOrigin(.5).setDepth(UPGRADE.y+1);
 }
 updateStations(){
  if(!this.stationImage)return;
  this.vehiclePullout?.setVisible(state.carrier>=3);
  const canUpgrade=rules.canUpgrade(state);
  this.stationImage.setVisible(canUpgrade);
  this.stationText.setVisible(canUpgrade);
  this.stationShadow.setVisible(canUpgrade);
  if(canUpgrade)this.stationText.setText(rules.CARRIERS[state.carrier+1].name);
  this.marketImage.setFrame(state.harvests===0?"empty":state.harvests<8?"stocked":"full");
  this.marketText.setText(state.carried?"Sell · "+(state.carried*rules.HARVEST_VALUE):"")
   .setVisible(state.carried>0);
  this.marketGlow.setFillStyle(0xffe296,state.carried?.64:0);
 }
 goToUpgrade(){
  if(this.vehicleActive)return;
  if(!rules.CARRIERS[state.carrier+1])return;
  if(!rules.canUpgrade(state)){feedback("Save more coins to upgrade.");return;}
  this.goToStation("upgrade",UPGRADE);
 }
 goToMarket(){
  if(this.vehicleActive||this.destination?.kind==="board-vehicle")return;
  if(!state.carried){feedback("Harvest carrots to sell here.");return;}
  if(state.carrier>=3){
   const point=this.vehicleParkedAt,route=this.safePath(point);
   if(!route?.length){feedback("Try approaching by the path.");return;}
   this.startRoute({kind:"board-vehicle"},{route,point});
   this.renderHUD();
   return;
  }
  this.goToStation("market",MARKET);
 }
 startVehicleRoute(toMarket){
  // The road keeps the equipment clear of the beds, even when all are open.
  this.vehicleActive=true;
  this.destination={kind:toMarket?"haul-market":"park-vehicle"};
  this.route=[VEHICLE_LANE,toMarket?MARKET.approach:this.vehicleParkedAt];
  this.stuckTime=0;
  this.renderHUD();
 }
 goToStation(kind,station){
  if(this.destination?.kind===kind)return;
  const point=[station.approach,station.alternate].find(p=>
   Math.hypot(p.x-this.heroX,p.y-this.heroY)<=26);
  if(point){
   this.destination={kind};
   this.finishWalk();
   return;
  }
  const next=this.approachStation(station);
  if(!next){feedback("Try approaching by the path.");return;}
  this.startRoute({kind,station},next);
 }
 approachStation(station,excluded=[]){
  for(const point of [station.approach,station.alternate]){
   if(excluded.includes(point))continue;
   const route=this.safePath(point);
   if(route?.length)return {route,point};
  }
  return null;
 }
 startRoute(intent,{route,point}){
  this.cancelWalk();
  this.route=route;
  this.destination={...intent,attempts:0,excluded:[point]};
 }
 goToBed(index,kind){
  const plot=S[index];
  if(!plot)return;
  if(kind==="unlock"&&!rules.canUnlock(state)){
   feedback(state.harvests<state.unlocked?"Finish harvesting a bed to expand.":"Save more coins to unlock this bed.");
   return;
  }
  if(kind==="farm"&&state.plots[index].phase==="ready"&&state.carried>=rules.capacity(state)){
   feedback("Sell your carrots to make room.");
   return;
  }
  if(this.destination?.kind===kind&&this.destination.index===index){
   if(kind==="farm"&&state.plots[index].phase==="empty")this.destination.waterAfterPlant=true;
   return;
  }
  if(Math.hypot(plot.x-this.heroX,plot.y-this.heroY)<=145&&!this.blocked(this.heroX,this.heroY)){
   this.destination={kind,index};
   this.finishWalk();
   return;
  }
  const next=this.approachFor(index);
  if(!next){feedback("Try approaching between the beds.");return;}
  this.startRoute({kind,index},next);
 }
 retryApproach(){
  const intent=this.destination;
  if(this.vehicleActive){
   this.resetTransport();
   this.renderHUD();
   feedback("Try approaching by the path.");
   return;
  }
  if(!intent||intent.kind==="walk"){this.cancelWalk();return;}
  if(intent.kind!=="board-vehicle"&&intent.attempts<3){
   const next=intent.station?this.approachStation(intent.station,intent.excluded):
    this.approachFor(intent.index,intent.excluded);
   if(next){
    intent.attempts++;
    intent.excluded.push(next.point);
    this.route=next.route;this.stuckTime=0;
    return;
   }
  }
  this.cancelWalk();
  feedback("Try approaching by the path.");
 }
 burst(x,y,text){
  const fx=this.add.text(x,y,text,{
   fontFamily:LABEL_FONT,fontSize:"39px",fontStyle:"bold",
   color:"#fff1a2",stroke:"#88501f",strokeThickness:6
  }).setOrigin(.5).setDepth(2000);
  if(MOTION.matches){
   this.time.delayedCall(1050,()=>fx.destroy());
   return;
  }
  this.tweens.add({targets:fx,y:y-77,alpha:0,scale:1.16,duration:1100,
   ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
  for(let i=0;i<6;i++){
   const coin=this.add.image(x,y,"goldCoin").setDisplaySize(25,25).setDepth(2100);
   const a=Math.PI*(1+i/5);
   this.tweens.add({targets:coin,x:x+Math.cos(a)*95,y:y+Math.sin(a)*78,
    alpha:0,duration:710+i*25,ease:"Sine.easeOut",onComplete:()=>coin.destroy()});
  }
 }
 goToGround(x,y){
  const point={x,y},route=this.safePath(point);
  if(route?.length)this.startRoute({kind:"walk"},{route,point});
 }
 finishWalk(){
  const intent=this.destination;
  if(intent?.kind==="haul-market"){
   this.sellAtMarket();
   this.startVehicleRoute(false);
   return;
  }
  if(intent?.kind==="park-vehicle"){
   this.resetTransport();
   this.renderHUD();
   return;
  }
  this.cancelWalk();
  if(!intent||intent.kind==="walk")return;
  if(intent.kind==="board-vehicle"){
   if(state.carried&&state.carrier>=3)this.startVehicleRoute(true);
   return;
  }
  if(intent.kind==="upgrade"){
   const result=rules.upgrade(state);
   feedback(result.message);
   if(result.ok){
    save();this.renderHUD();this.drawBeds();
    this.actionType="upgrade";this.actionFacingX=UPGRADE.x-this.heroX;
    this.actionPoseUntil=this.time.now+460;
    this.burst(UPGRADE.x,UPGRADE.y-100,"✨ "+result.capacity);
   }
   return;
  }
  if(intent.kind==="market"){
   this.sellAtMarket();
   return;
  }
  const index=intent.index,now=Date.now();
  const matured=rules.update(state,now);
  const result=intent.kind==="unlock"?rules.unlock(state,index):
   rules.plotAction(state,index,now);
  if(result.action==="unlock")this.keepHeroOnPath();
  if(result.ok||matured){save();this.drawBeds();this.renderHUD();}
  if(!result.ok){feedback(result.message);return;}

  const full=result.action==="harvest"&&state.carried===rules.capacity(state);
  feedback(full?result.message+". Ready to sell!":result.message);
  const p=S[index];
  if(result.action==="harvest")this.animateProducePickup(p,result.picked);
  const marker={harvest:"🥕 +"+result.picked,water:"💦",unlock:"✨",plant:"🌱"}[result.action];
  const fx=this.add.text(p.x,p.y-61,marker,{
   fontFamily:"Trebuchet MS,system-ui",fontSize:"35px",fontStyle:"bold",
   color:"#fff7c0",stroke:"#8c6434",strokeThickness:3
  }).setOrigin(.5).setDepth(2000);
  const drift=MOTION.matches?0:60;
  this.tweens.add({targets:fx,y:fx.y-drift,alpha:0,duration:760,
   ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
  this.actionType=result.action;this.actionFacingX=p.x-this.heroX;
  this.actionPoseUntil=this.time.now+460;

  if(result.action==="plant"&&intent.waterAfterPlant){
   this.waterTask=this.time.delayedCall(260,()=>{
    this.waterTask=null;
    this.destination={kind:"farm",index};
    this.finishWalk();
   });
  }
 }
 sellAtMarket(){
  const sale=rules.sell(state);
  feedback(sale.message);
  if(sale.ok){
   save();this.renderHUD();this.drawBeds();
   this.burst(MARKET.x,MARKET.y-108,"🟡 +"+sale.earned);
  }
 }
 animateProducePickup(plot,count){
  if(MOTION.matches)return;
  const x=this.heroX,y=this.heroY-55;
  for(let i=0;i<Math.min(3,count);i++){
   const startX=plot.x+(i-1)*16,startY=plot.y-16;
   const carrot=this.add.image(startX,startY,"carrotArt",7).setScale(.13).setDepth(1999);
   this.tweens.addCounter({from:0,to:1,duration:330,delay:i*55,ease:"Sine.InOut",
    onUpdate:tween=>{
     const progress=tween.getValue();
     carrot.setPosition(Phaser.Math.Linear(startX,x,progress),
      Phaser.Math.Linear(startY,y,progress)-Math.sin(progress*Math.PI)*65);
     carrot.setScale(.13-.055*progress).setAlpha(1-progress*progress);
    },
    onComplete:()=>carrot.destroy()});
  }
 }
 drawParkedVehicle(gear){
  const visible=state.carrier>=3&&!this.vehicleActive;
  this.parkedVehicle.setVisible(visible);
  this.parkedShadow.setVisible(visible);
  if(!visible)return;
  const {x,y}=this.vehicleParkedAt;
  const frame=gear+"-park";
  if(this.parkedVehicle.frame.name!==frame)this.parkedVehicle.setFrame(frame);
  const height=this.parkedVehicle.frame.height;
  this.parkedVehicle.setOrigin(.5,1-CARRY_FRAME_PADDING/height).setPosition(x,y).setDepth(y);
  this.parkedShadow.setPosition(x,y-4).setDepth(y-1)
   .setScale(gear==="tractor"?1.42:.69,1);
 }
 drawHeroPose(dx=0,dy=0){
  if(Math.abs(dx)+Math.abs(dy)>.05){
   this.facing=rules.facing(dx,dy,this.facing);
   if(this.facing==="side")this.sideFlipped=dx<0;
  }
  const step=Math.floor(this.walkCycle/150)%2+1;
  const watering=this.actionType==="water"&&this.actionPoseUntil>this.time.now&&!this.isWalking;
  const gear=CARRIER_ART[state.carrier];
  const driving=state.carrier>=3&&this.vehicleActive;
  const carrying=state.carried>0&&!watering;
  const partial=state.carried*2<=rules.capacity(state);
  let texture="farmer",frame,flip=this.facing==="side"&&this.sideFlipped;
  if(driving){
   texture="carry";
   const load=state.carried===0?"empty":partial?"partial":"loaded";
   frame=gear+"-"+load+"-"+this.facing;
   if(Math.abs(dx)>.05)this.vehicleFlipped=dx<0;
   flip=this.vehicleFlipped??false;
  }else if(carrying){
   texture="carry";
   const carrier=state.carrier>=3?"large-basket":gear;
   const phase=Math.floor(this.walkCycle/116)%4;
   const stride=this.isWalking&&phase%2===1;
   const load=carrier!=="hands"&&partial?"-partial":"";
   frame=carrier+load+"-"+this.facing+(stride?"-walk":"-idle");
   if(stride&&this.facing!=="side")flip=phase===3;
  }else{
   frame=watering?"watering":this.facing+(this.isWalking?"-step-"+step:"-idle");
   if(watering)flip=this.actionFacingX<0;
  }
  if(this.hero.texture.key!==texture||this.hero.frame.name!==frame){
   this.hero.setTexture(texture,frame);
   const height=this.hero.frame.height;
   this.hero.setOrigin(.5,texture==="farmer"?FARMER_GROUND:1-CARRY_FRAME_PADDING/height);
  }
  const suspension=driving&&this.isWalking&&!MOTION.matches?
   1-.012*Math.abs(Math.sin(this.walkCycle/46)):1;
  this.hero.setFlipX(flip).setScale(FARMER_SCALE,FARMER_SCALE*suspension);
  this.hero.setPosition(this.heroX,this.heroY).setDepth(this.heroY+6);
  this.shadow.setPosition(this.heroX,this.heroY-3).setDepth(this.heroY-5)
   .setScale(driving?(gear==="tractor"?2.6:1.9):1,driving?1.25:1);
  this.drawParkedVehicle(gear);
 }
 update(t,delta){
  const dt=Math.min(50,delta);
  this.tintClock+=dt;uiClock+=dt;
  if(document.hidden)return;
  if(rules.update(state,Date.now())){
   save();this.drawBeds();renderHUD();
  }
  if(this.tintClock>=500){
   this.tintClock=0;
   if(state.plots.slice(0,state.unlocked).some(p=>p.phase==="growing"))this.drawBeds();
  }
  if(uiClock>=250){uiClock=0;renderHUD();}
  if(modalOpen()){this.isWalking=false;this.drawHeroPose();return;}
  let dx=0,dy=0,free=false;
  if(this.keys&&!this.vehicleActive){
   const k=this.keys;
   dx=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown);
   dy=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
   if(dx||dy){this.cancelWalk();free=true;}
  }
  if(this.pointerDrag?.moved&&!this.vehicleActive){
   dx=this.pointerDrag.dx;dy=this.pointerDrag.dy;
   this.cancelWalk();free=true;
  }
  if(!free&&this.route.length){
   dx=this.route[0].x-this.heroX;dy=this.route[0].y-this.heroY;
  }
  this.isWalking=false;
  const length=Math.hypot(dx,dy);
  if(length>.03){
   const startX=this.heroX,startY=this.heroY;
   const speed=this.vehicleActive?480:free?330:this.destination.kind==="walk"?455:620;
   const step=free?speed*dt/1000:Math.min(length,speed*dt/1000);
   let nx=startX+dx/length*step,ny=startY+dy/length*step;
   if(free&&this.visibleGround){
    const {left,right,top,bottom}=this.visibleGround;
    nx=Phaser.Math.Clamp(nx,Math.min(startX,left),Math.max(startX,right));
    ny=Phaser.Math.Clamp(ny,Math.min(startY,top),Math.max(startY,bottom));
   }
   if(this.canStep(nx,ny)){
    this.heroX=nx;this.heroY=ny;
   }else if(free){
    if(this.canStep(nx,this.heroY))this.heroX=nx;
    else if(this.canStep(this.heroX,ny))this.heroY=ny;
   }
   const movedX=this.heroX-startX,movedY=this.heroY-startY;
   if(Math.hypot(movedX,movedY)>.01){
    this.isWalking=true;this.walkCycle+=dt;
    this.drawHeroPose(movedX,movedY);
   }
  }
  if(!this.isWalking)this.drawHeroPose();
  if(!free&&this.route.length){
   const target=this.route[0];
   if(Math.hypot(target.x-this.heroX,target.y-this.heroY)<1){
    this.route.shift();
    this.stuckTime=0;
    if(!this.route.length)this.finishWalk();
   }else if(this.isWalking){
    this.stuckTime=0;
   }else{
    this.stuckTime+=dt;
    if(this.stuckTime>420)this.retryApproach();
   }
  }

 }
}
try{
 new Phaser.Game({type:Phaser.AUTO,parent:"stage",width:Math.max(320,STAGE.clientWidth),
  height:Math.max(380,STAGE.clientHeight),backgroundColor:"#9cca76",
  scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},
  render:{pixelArt:false,antialias:true,roundPixels:false},input:{activePointers:1},
  scene:[LittleFarm]});
}catch(e){
 $("loading").style.display="none";$("fatal").style.display="flex";
 $("fatalText").textContent=String(e?.message||"Game failed to start.");
}
})();
