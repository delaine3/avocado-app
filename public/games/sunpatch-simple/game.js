/* Sunpatch Farm • simple illustrated Phaser experience.  No real AvoLog data. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const rules=window.SunpatchSimple;
if(!window.Phaser||!rules){
 $("loading").style.display="none";$("fatal").style.display="flex";
 $("fatalText").textContent="The game files did not load. Please reload.";return;
}
const W=1400,H=1080, S=rules.PLOTS, STAGE=$("stage");
const storage={
 get(k){try{return localStorage.getItem(k)}catch{return null}},
 set(k,v){try{localStorage.setItem(k,v)}catch{}}
};
let key="avolog-sunpatch-simple-guest-v1",state=rules.initial(),scene=null;
let feedbackTimer=0,uiClock=0;
function save(){storage.set(key,JSON.stringify(state));}
function openSaved(next){
 key=next;
 let raw=null;try{raw=JSON.parse(storage.get(key))}catch{}
 state=rules.normalize(raw);
 save();
 if(scene){scene.cancelWalk();scene.drawBeds();scene.renderHUD()}
}
function feedback(text){
 $("feedback").textContent=text;$("feedback").classList.add("show");
 clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>$("feedback").classList.remove("show"),2000);
}
function renderHUD(){
 $("coin").textContent=state.coins;
 $("beds").textContent="🌿 "+state.unlocked+" / "+rules.TOTAL;
 $("carry").textContent="🥕 "+state.carried+" / "+rules.capacity(state);
 const next=rules.CARRIERS[state.carrier+1];
 if(scene)scene.updateStations();
}
$("helpBtn").addEventListener("click",()=>{$("guide").hidden=false;if(scene)scene.cancelWalk();});
$("closeGuide").addEventListener("click",()=>{$("guide").hidden=true;});
window.addEventListener("message",e=>{
 if(e.origin!==location.origin||e.data?.type!=="AVO_FARM_INIT")return;
 const id=String(e.data.accountId||"").replace(/[^a-zA-Z0-9-]/g,"").slice(0,120);
 if(id)openSaved("avolog-sunpatch-simple-"+id+"-v1");
});
document.addEventListener("selectstart",e=>e.preventDefault());
document.addEventListener("contextmenu",e=>e.preventDefault());
window.addEventListener("beforeunload",save);
openSaved(key);
class LittleFarm extends Phaser.Scene{
 constructor(){
  super({key:"LittleFarm"});
  this.heroX=540;this.heroY=958;
  this.facing="front";this.sideFlipped=false;this.isWalking=false;this.walkCycle=0;
  this.route=[];this.destination=null;this.pointerDrag=null;
  this.nodes=[];this.highlight=null;this.hero=null;this.shadow=null;
  this.actionPoseUntil=0;this.tintClock=0;this.stuckTime=0;this.carrySprite=null;
  this.actionType=null;this.stationText=null;this.marketText=null;this.stationImage=null;this.marketGlow=null;
  this.trees=[[90,220,1.05],[280,180,1.04],[455,185,1.10],
   [655,170,1.12],[830,175,1.05],[1040,150,1.10],[1310,200,1.04],
   [145,955,1.16],[1325,905,1.03]];
 }
 preload(){
  this.load.spritesheet("farmArt","/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.spritesheet("farmPeopleClean","/games/sunpatch-simple/sprites/farmer_carry_atlas.webp",{frameWidth:256,frameHeight:320});
  this.load.spritesheet("marketArt","/games/sunpatch-simple/sprites/market_atlas.webp",{frameWidth:320,frameHeight:320});
  this.load.spritesheet("carrotArt","/games/sunpatch-simple/sprites/carrot_atlas.webp",{frameWidth:256,frameHeight:256});
  this.load.spritesheet("carrotRemaining","/games/sunpatch-simple/sprites/remaining_carrots.webp",{frameWidth:256,frameHeight:256});
  this.load.image("goldCoin","/games/sunpatch-simple/sprites/gold_coin.webp");
  this.load.on("loaderror",file=>{
   $("loading").style.display="none";$("fatal").style.display="flex";
   $("fatalText").textContent="Artwork could not load: "+file.key;});
 }
 create(){
  scene=this;
  this.drawWorld();
  this.drawBeds();
  this.shadow=this.add.ellipse(this.heroX,this.heroY-3,71,22,0x465b2d,.24).setDepth(1200);
  this.hero=this.add.image(this.heroX,this.heroY,"farmPeopleClean",0)
   .setOrigin(.5,1).setDisplaySize(112,168).setDepth(1250);
  this.vendor=this.add.image(1190,536,"marketArt",1)
   .setOrigin(.5,1).setDisplaySize(116,157).setDepth(540);
  this.carrySprite=this.add.image(this.heroX,this.heroY-92,"carrotArt",7)
   .setDisplaySize(53,47).setDepth(1260).setVisible(false);
  this.buildStations();
  this.input.on("pointerdown",pointer=>{
   if(!$("guide").hidden)return;
   this.pointerDrag={id:pointer.id,x:pointer.x,y:pointer.y,
    moved:false,dx:0,dy:0};
  });
  this.input.on("pointermove",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id||!pointer.isDown)return;
   d.dx=pointer.x-d.x;d.dy=pointer.y-d.y;
   if(Math.hypot(d.dx,d.dy)>16){
    d.moved=true;
    this.cancelWalk();
   }
  });
  this.input.on("pointerup",pointer=>{
   const d=this.pointerDrag;
   if(!d||d.id!==pointer.id)return;
   this.pointerDrag=null;
   if(!d.moved&&$("guide").hidden){
    const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
    this.onTap(p.x,p.y);
   }
  });
  this.input.on("pointerupoutside",()=>{this.pointerDrag=null;});
  this.input.on("gameout",()=>{this.pointerDrag=null;});
  this.keys=this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT");
  this.scale.on("resize",()=>this.fitCamera());
  this.fitCamera();this.renderHUD();
  $("loading").style.display="none";
 }
 drawWorld(){
  const bg=this.add.graphics().setDepth(-10000);
  bg.fillStyle(0x9cca76);bg.fillRect(0,0,W,H);
  bg.fillStyle(0xadd985,.7);bg.fillEllipse(350,200,1150,340);
  bg.fillStyle(0x83b953,.4);bg.fillEllipse(1230,1000,600,280);
  bg.fillStyle(0xc4e19a,.36);bg.fillEllipse(140,950,640,300);
  const path=this.add.graphics().setDepth(-7000);
  path.lineStyle(132,0xd8ab75,.9);
  path.beginPath();path.moveTo(385,525);path.lineTo(520,610);
  path.lineTo(1060,610);path.lineTo(1160,565);path.strokePath();
  path.lineStyle(108,0xe6bd86,.93);
  path.beginPath();path.moveTo(545,610);path.lineTo(540,1015);path.strokePath();
  const rand=new Phaser.Math.RandomDataGenerator(["sunpatch-small-farm"]);
  for(let i=0;i<105;i++){
   const x=rand.integerInRange(35,1360),y=rand.integerInRange(85,1010);
   // Ground flowers and stepping stones stay out of the garden itself.
   if(x>500&&x<1130&&y>605&&y<905)continue;
   if(i%4===0){
    this.add.circle(x,y,5,[0xffd164,0xffffff,0xe8a0cb,0xeac5a4][i%4]).setDepth(-6800);
    this.add.circle(x-4,y-3,3,0xfff3ce).setDepth(-6790);
   }else this.add.ellipse(x,y,6,3,0x659e49,.65).setDepth(-6800);
  }
  // White fence uses the same bright warm palette as the illustrated scene.
  const fence=this.add.graphics().setDepth(-6000);
  fence.lineStyle(7,0xfffae4,.93);
  fence.beginPath();fence.moveTo(48,290);fence.lineTo(48,900);
  fence.lineTo(390,1028);fence.moveTo(1215,1050);fence.lineTo(1360,975);
  fence.lineTo(1360,290);fence.strokePath();
  for(let y=300;y<915;y+=56){
   fence.fillStyle(0xfff7df);fence.fillRoundedRect(41,y,14,43,4);
   fence.fillRoundedRect(1353,y,14,43,4);
  }
  for(const [x,y,size] of this.trees){
   this.add.image(x,y,"farmArt",2).setOrigin(.5,1)
    .setDisplaySize(185*size,208*size).setDepth(y-1);
  }
  this.add.image(185,811,"farmArt",9).setOrigin(.5,1)
   .setDisplaySize(300,245).setDepth(804);
  this.add.image(343,845,"farmArt",10).setOrigin(.5,1)
   .setDisplaySize(128,181).setDepth(849);
  this.add.image(1245,938,"farmArt",11).setOrigin(.5,1)
   .setDisplaySize(180,157).setDepth(945);
  this.add.image(287,505,"farmArt",0).setOrigin(.5,1)
   .setDisplaySize(353,350).setDepth(508);
  this.add.image(1172,493,"marketArt",0).setOrigin(.5,1)
   .setDisplaySize(370,342).setDepth(500);
 }
 drawBeds(){
  for(const o of this.nodes){
   this.tweens.killTweensOf(o);
   o.destroy();
  }
  this.nodes=[];
  const now=Date.now();
  const guide=rules.guide(state,now);
  const focus=guide.index;
  const price=rules.nextCost(state);
  const anyActive=state.plots.slice(0,state.unlocked).some(p=>p.phase!=="empty");
  const canAffordNext=price!==null && state.harvests>=state.unlocked &&
   state.coins>=price+(!anyActive&&state.seeds===0?rules.SEED_COST:0);
  for(let i=0;i<=state.unlocked&&i<rules.TOTAL;i++){
   const pos=S[i],open=i<state.unlocked,active=i===focus;
   const g=this.add.graphics().setDepth(pos.y-21);
   this.nodes.push(g);
   if(!open){
    g.fillStyle(0xe5c88e,.36);g.fillRoundedRect(pos.x-89,pos.y-46,178,90,17);
    g.lineStyle(active?5:3,active?0xffec85:0xf6e9b3,.95);
    g.strokeRoundedRect(pos.x-89,pos.y-46,178,90,17);
    const canUnlock=canAffordNext;
    const symbol=this.add.text(pos.x,pos.y-8,canUnlock?"✚":"＋",{
     fontFamily:"Trebuchet MS,system-ui",fontSize:"50px",fontStyle:"bold",
     color:canUnlock?"#fffbe0":"#ded3ad",stroke:"#6e9a3b",strokeThickness:canUnlock?7:4
    }).setOrigin(.5).setDepth(pos.y+16);
    this.nodes.push(symbol);
    const label=this.add.text(pos.x,pos.y+34,"🟡 "+price,{
     fontFamily:"Trebuchet MS,system-ui",fontSize:"19px",fontStyle:"bold",
     color:canUnlock?"#4f652c":"#725b40",
     backgroundColor:canUnlock?"#faf0b7":"#e5d4af",
     padding:{x:10,y:5}
    }).setOrigin(.5).setDepth(pos.y+20);
    this.nodes.push(label);
    if(canUnlock)this.tweens.add({targets:symbol,scale:1.12,duration:570,yoyo:true,repeat:-1});
    continue;
   }
   g.fillStyle(0x5c4930,.20);g.fillRoundedRect(pos.x-91,pos.y-36,183,93,18);
   g.fillStyle(active?0xf9d680:0xc78e5a);g.fillRoundedRect(pos.x-91,pos.y-45,182,85,18);
   g.fillStyle(0x7b4d30);g.fillRoundedRect(pos.x-80,pos.y-38,160,67,13);
   g.fillStyle(state.plots[i].phase==="growing"?0x67442d:0x83563b);
   g.fillRoundedRect(pos.x-76,pos.y-35,152,59,12);
   g.lineStyle(active?4:2,active?0xffee9e:0xd7a976,.92);
   g.strokeRoundedRect(pos.x-91,pos.y-45,182,85,17);
   const crop=state.plots[i];
   if(crop.phase!=="empty"){
    const ratio=crop.phase==="planted"?.27:crop.phase==="ready"?1:
       .40+.60*Math.min(1,(now-crop.wateredAt)/rules.GROW_MS);
    const ready=crop.phase==="ready";
    const remaining=Math.max(1,crop.remaining||Math.min(12,2+state.unlocked));
    const texture=ready?"carrotRemaining":"carrotArt";
    const frame=ready?Math.min(8,remaining)-1:crop.phase==="planted"?1:ratio<.65?2:4;
    const art=this.add.image(pos.x,pos.y+24,texture,frame).setOrigin(.5,1)
      .setDisplaySize(ready?177:177*ratio,ready?150:145*ratio).setDepth(pos.y+15);
    this.nodes.push(art);
    if(ready){
      const label=this.add.text(pos.x+68,pos.y-34,String(remaining),{
       fontFamily:"Trebuchet MS,system-ui",fontSize:"24px",fontStyle:"bold",
       color:"#fff7d6",stroke:"#5c341e",strokeThickness:5
      }).setOrigin(.5).setDepth(pos.y+38);
      this.nodes.push(label);
    }
   }
   // The bed itself carries its next action; no instruction paragraphs.
   const actionIcon={
    empty:state.coins>=rules.SEED_COST||state.seeds>0?"🌱":"🟡",
    planted:"💧",growing:"⏳",ready:state.carried>=rules.capacity(state)?"🏪":"🥕"
   }[crop.phase];
   const showIcon=crop.phase!=="empty"||active;
   if(showIcon){
    const icon=this.add.text(pos.x,pos.y-70,actionIcon,{
     fontFamily:"Trebuchet MS,system-ui",fontSize:"31px"
    }).setOrigin(.5).setDepth(pos.y+32);
    this.nodes.push(icon);
    if(active&&crop.phase!=="growing")
     this.tweens.add({targets:icon,y:pos.y-77,duration:700,yoyo:true,repeat:-1});
   }
   if(crop.phase==="growing"){
    const remaining=Math.max(1,Math.ceil((rules.GROW_MS-(now-crop.wateredAt))/1000));
    const timer=this.add.text(pos.x+43,pos.y-70,remaining+"s",{
     fontFamily:"Trebuchet MS,system-ui",fontSize:"15px",fontStyle:"bold",
     color:"#5e451f",backgroundColor:"#fff2c6",padding:{x:6,y:3}
    }).setOrigin(.5).setDepth(pos.y+30);
    this.nodes.push(timer);
   }
  }
 }
 renderHUD(){renderHUD();}
 fitCamera(){
  const w=this.scale.width,h=this.scale.height;
  if(!w||!h)return;
  const isPhone=w<620;
  const zoom=isPhone?Math.max(w/900,h/1190):
   Math.min(w/1380,h/1040);
  this.cameras.main.setZoom(Phaser.Math.Clamp(zoom,.32,1.5));
  this.cameras.main.setBounds(0,0,W,H);
  this.cameras.main.centerOn(isPhone?735:700,isPhone?700:605);
  this.cameras.main.setBackgroundColor("#9cca76");
 }
 blocked(x,y){
  if(x<35||x>W-35||y<90||y>H-28)return true;
  // Only the occupied footprint of decorative art blocks passage.
  if(x>138&&x<433&&y>400&&y<509)return true; // farmhouse base
  if(x>1020&&x<1325&&y>392&&y<495)return true; // farm stand base
  if(Math.hypot((x-190)/1.1,(y-791))<103)return true; // pond
  for(const [tx,ty,size] of this.trees){
   if(Math.hypot(x-tx,y-ty)<26*size)return true;
  }
  // Each plot, including the locked plus plot, is a physical garden bed.
  for(const p of S)if(Math.abs(x-p.x)<81&&Math.abs(y-p.y)<41)return true;
  return false;
 }
 // Check the full segment so a large frame step cannot jump through a bed.
 canStep(x,y){
  const distance=Math.hypot(x-this.heroX,y-this.heroY);
  const count=Math.max(1,Math.ceil(distance/3));
  for(let i=1;i<=count;i++){
   const t=i/count;
   if(this.blocked(this.heroX+(x-this.heroX)*t,this.heroY+(y-this.heroY)*t))return false;
  }
  return true;
 }
 cancelWalk(){this.destination=null;this.route=[];this.isWalking=false;this.stuckTime=0;}
 onTap(x,y){
  // Favor garden beds over the scenery if a crop sprite extends past its tile.
  for(let i=0;i<Math.min(rules.TOTAL,state.unlocked+1);i++){
   const p=S[i];
   if(Math.abs(x-p.x)<102&&Math.abs(y-p.y)<82){
    if(i===state.unlocked){this.goToBed(i,"unlock");return;}
    this.goToBed(i,"farm");return;
   }
  }
  if(x>1020&&x<1350&&y>255&&y<600){this.goToMarket();return;}
  if(x>730&&x<975&&y>375&&y<615){this.goToUpgrade();return;}
  this.goToGround(x,y);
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
   const route=this.canStep(point.x,point.y)?[{...point}]:this.safePath(point);
   if(!route||!route.length)continue;
   const last=route[route.length-1];
   if(Math.hypot(last.x-p.x,last.y-p.y)>183)continue;
   let length=0,prev={x:this.heroX,y:this.heroY};
   for(const node of route){length+=Math.hypot(node.x-prev.x,node.y-prev.y);prev=node;}
   if(length<shortest){shortest=length;best={route,point};}
   if(++found>=3)break;
  }
  return best;
 }
 buildStations(){
  this.marketGlow=this.add.ellipse(1180,551,260,72,0xffd34f,.27).setDepth(510);
  this.marketText=this.add.text(1190,305,"🏪 SELL",{
    fontFamily:"Trebuchet MS,system-ui",fontSize:"28px",fontStyle:"bold",
    color:"#fff5c2",stroke:"#7b431d",strokeThickness:7
  }).setOrigin(.5).setDepth(610);
  this.stationImage=this.add.image(850,518,"carrotArt",7)
   .setDisplaySize(119,115).setDepth(525);
  this.stationText=this.add.text(850,407,"⬆️",{
    fontFamily:"Trebuchet MS,system-ui",fontSize:"31px",fontStyle:"bold",
    color:"#fff4c5",stroke:"#704326",strokeThickness:6
  }).setOrigin(.5).setDepth(620);
  this.updateStations();
  this.tweens.add({targets:this.stationImage,
    scaleX:this.stationImage.scaleX*1.06,scaleY:this.stationImage.scaleY*1.06,
    duration:900,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
 }
 updateStations(){
  if(!this.stationImage||!this.stationText||!this.marketText)return;
  const next=rules.CARRIERS[state.carrier+1];
  const iconFrame=state.carrier>=3?12:state.carrier>=2?11:state.carrier>=1?8:7;
  this.stationImage.setFrame(iconFrame);
  this.stationText.setText(next?"⬆️ "+next.capacity+" · 🟡"+next.price:"⭐ MAX");
  this.stationText.setColor(next&&state.coins>=next.price?"#fff6b9":"#f9e3bc");
  this.marketText.setText(state.carried?"🏪 SELL · 🟡"+(state.carried*rules.HARVEST_VALUE):"🏪 MARKET");
  this.marketGlow.setAlpha(state.carried?.42:.15);
 }
 goToUpgrade(){
  if(!rules.CARRIERS[state.carrier+1]){feedback("⭐ MAX");return;}
  const point={x:845,y:574},route=this.safePath(point);
  if(!route){feedback("⛔");return;}
  this.route=route;
  this.destination={kind:"upgrade",point,attempts:0,excluded:[]};
  this.stuckTime=0;
  if(!route.length||Math.hypot(this.heroX-point.x,this.heroY-point.y)<16)this.finishWalk();
 }
 goToMarket(){
  const point={x:1072,y:567};
  const route=this.safePath(point);
  if(!route){feedback("⛔");return;}
  this.route=route;
  this.destination={kind:"market",point,attempts:0,excluded:[]};
  this.stuckTime=0;
  if(!route.length||Math.hypot(this.heroX-point.x,this.heroY-point.y)<16)this.finishWalk();
 }
 goToBed(index,kind){
  const next=rules.nextCost(state);
  const active=state.plots.slice(0,state.unlocked).some(p=>p.phase!=="empty");
  const reserve=!active&&state.seeds===0?rules.SEED_COST:0;
  if(kind==="unlock" && state.harvests<state.unlocked){feedback("🧺");return;}
  if(kind==="unlock" && (next===null||state.coins<next+reserve)){
   feedback("🟡 "+next);return;
  }
  const plot=S[index];
  // If the farmer is already standing beside the selected bed, proceed in place.
  if(Math.hypot(plot.x-this.heroX,plot.y-this.heroY)<=145&&
     !this.blocked(this.heroX,this.heroY)){
   this.destination={kind,index,attempts:0,excluded:[]};
   this.finishWalk();
   return;
  }
  const best=this.approachFor(index);
  if(!best){feedback("⛔");return;}
  this.route=best.route;
  this.destination={kind,index,attempts:0,excluded:[best.point]};
  this.stuckTime=0;
 }
 retryApproach(){
  if(!this.destination||this.destination.kind==="walk"){
   this.cancelWalk();return;
  }
  const intent=this.destination;
  if(intent.attempts>=3){this.cancelWalk();feedback("⛔");return;}
  intent.attempts++;
  const station=intent.kind==="market"?{x:1094,y:592}:
   intent.kind==="upgrade"?{x:815,y:583}:null;
  const route=station?this.safePath(station):null;
  const next=station?(route?{route,point:station}:null):
   this.approachFor(intent.index,intent.excluded);
  if(!next){
   // Radius-based interaction prevents a failed grid endpoint from blocking farming.
   const p=intent.kind==="market"?{x:1072,y:567}:
    intent.kind==="upgrade"?{x:845,y:574}:S[intent.index];
   if(Math.hypot(p.x-this.heroX,p.y-this.heroY)<=173){
    this.finishWalk();return;
   }
   this.cancelWalk();feedback("⛔");return;
  }
  intent.excluded.push(next.point);
  this.route=next.route;this.stuckTime=0;
 }
 burst(x,y,text){
  const fx=this.add.text(x,y,text,{
   fontFamily:"Trebuchet MS,system-ui",fontSize:"35px",fontStyle:"bold",
   color:"#fff1a2",stroke:"#88501f",strokeThickness:6
  }).setOrigin(.5).setDepth(2000);
  this.tweens.add({targets:fx,y:y-80,alpha:0,scale:1.25,duration:1100,
   ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
  for(let i=0;i<7;i++){
   const star=this.add.image(x,y,"goldCoin").setDisplaySize(26,26).setDepth(2100);
   const a=(i/7)*Math.PI*2;
   this.tweens.add({targets:star,x:x+Math.cos(a)*85,y:y+Math.sin(a)*65,
     alpha:0,scale:0.25,duration:700,onComplete:()=>star.destroy()});
  }
 }
 goToGround(x,y){
  if(this.blocked(x,y))return;
  const route=this.safePath({x,y});
  if(route){this.route=route;this.destination={kind:"walk"};}
 }
 finishWalk(){
  const intent=this.destination;this.cancelWalk();
  if(!intent||intent.kind==="walk")return;
  if(intent.kind==="upgrade"){
   const result=rules.upgrade(state);
   if(result.ok){save();this.renderHUD();this.drawBeds();this.actionType="upgrade";this.actionPoseUntil=this.time.now+600;}
   feedback(result.message);
   if(result.ok)this.burst(850,397,"✨ "+rules.capacity(state));
   return;
  }
  if(intent.kind==="market"){
   const sale=rules.sell(state);
   if(sale.ok){save();this.renderHUD();this.drawBeds();}
   feedback(sale.message);
   if(sale.ok){
    this.burst(1120,405,"🟡 +"+sale.earned);
   }
   return;
  }
  const index=intent.index;
  const result=intent.kind==="unlock"?rules.unlock(state,index):
   rules.plotAction(state,index,Date.now());
  if(result.ok){
   save();this.drawBeds();renderHUD();
   // Only brief, visual feedback for farming actions.
   if(result.action==="harvest"){
    this.actionType="harvest";this.actionPoseUntil=this.time.now+550;
    feedback("🥕 "+state.carried+" / "+rules.capacity(state));
    if(state.carried>=rules.capacity(state))this.time.delayedCall(450,()=>{
     if(!this.pointerDrag?.moved&&!this.destination)this.goToMarket();
    });
   }
   else if(result.action==="unlock")feedback("➕");
   const p=S[index],marker=result.action==="harvest"?"🥕 +"+result.picked:
    result.action==="water"?"💦":result.action==="unlock"?"✨ ➕":"🌱";
   const fx=this.add.text(p.x,p.y-66,marker,{
    fontFamily:"Trebuchet MS,system-ui",fontSize:"35px",fontStyle:"bold",
    color:"#fff7c0",stroke:"#8c6434",strokeThickness:3
   }).setOrigin(.5).setDepth(2000);
   this.tweens.add({targets:fx,y:fx.y-75,alpha:0,duration:1000,
    ease:"Sine.easeOut",onComplete:()=>fx.destroy()});
   if(result.action==="water"){this.actionType="water";this.actionPoseUntil=this.time.now+650;}
   if(result.action==="plant"){this.actionType="plant";this.actionPoseUntil=this.time.now+650;}
  }else feedback(result.message||"⛔");
 }
 drawHeroPose(dx=0,dy=0){
  if(Math.abs(dx)+Math.abs(dy)>.05){
   this.facing=rules.facing(dx,dy,this.facing);
   if(this.facing==="side")this.sideFlipped=dx<0;
  }
  const step=Math.floor(this.walkCycle/180)%2===0;
  const texture="farmPeopleClean";
  let frame=0,flip=false;
  if(this.actionPoseUntil>this.time.now)
   frame=this.actionType==="water"?8:this.actionType==="plant"?9:
    this.actionType==="harvest"?10:11;
  else if(this.facing==="back")frame=this.isWalking&&step?5:1;
  else if(this.facing==="side"){frame=this.isWalking&&step?6:2;flip=this.sideFlipped;}
  else frame=this.isWalking&&step?4:0;
  if(this.hero.texture.key!==texture||String(this.hero.frame.name)!==String(frame))
    this.hero.setTexture(texture,frame);
  this.hero.setFlipX(flip);
  this.hero.setPosition(this.heroX,this.heroY+(this.isWalking?Math.sin(this.walkCycle*.023)*3:0))
   .setDepth(this.heroY+9);
  this.shadow.setPosition(this.heroX,this.heroY-3).setDepth(this.heroY-5);
  if(this.carrySprite){
   this.carrySprite.setVisible(state.carried>0)
    .setPosition(this.heroX+31,this.heroY-70+(this.isWalking?Math.sin(this.walkCycle*.023)*3:0))
    .setDepth(this.heroY+16);
   const frame=state.carrier>=3?12:state.carrier>=2?11:state.carrier>=1?8:7;
   if(Number(this.carrySprite.frame.name)!==frame)this.carrySprite.setFrame(frame);
   this.carrySprite.setDisplaySize(state.carrier>=3?90:state.carrier>=2?73:58,state.carrier>=3?76:state.carrier>=2?64:53);
  }
 }
 update(t,delta){
  const dt=Math.min(50,delta);
  this.tintClock+=dt;uiClock+=dt;
  if(document.hidden)return;
  if(rules.update(state,Date.now())){
   save();this.drawBeds();renderHUD();
   // 🧺 is displayed above the ripe crop.
  }
  if(this.tintClock>=650){
   this.tintClock=0;
   if(state.plots.slice(0,state.unlocked).some(p=>p.phase==="growing"))this.drawBeds();
  }
  if(uiClock>=250){uiClock=0;renderHUD();}
  if(!$("guide").hidden){this.isWalking=false;this.drawHeroPose();return;}
  let dx=0,dy=0,free=false;
  if(this.keys){
   const k=this.keys;
   dx=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown);
   dy=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
   if(dx||dy){this.cancelWalk();free=true;}
  }
  if(this.pointerDrag?.moved){
   dx=this.pointerDrag.dx;dy=this.pointerDrag.dy;
   this.cancelWalk();free=true;
  }
  if(!free&&this.route.length){
   dx=this.route[0].x-this.heroX;dy=this.route[0].y-this.heroY;
  }
  this.isWalking=false;
  const length=Math.hypot(dx,dy);
  let vx=0,vy=0;
  if(length>.03){
   const speed=free?280:325;
   const step=Math.min(free?99e5:length,speed*dt/1000);
   vx=dx/length*step;vy=dy/length*step;
   const nx=this.heroX+vx,ny=this.heroY+vy;
   if(this.canStep(nx,ny)){
    this.heroX=nx;this.heroY=ny;
   }else if(free){
    if(this.canStep(nx,this.heroY))this.heroX=nx;
    else if(this.canStep(this.heroX,ny))this.heroY=ny;
   }
   const movedX=this.heroX-(nx-vx),movedY=this.heroY-(ny-vy);
   if(Math.hypot(movedX,movedY)>.01){
    this.isWalking=true;this.walkCycle+=dt;
    this.drawHeroPose(movedX,movedY);
   }
  }
  if(!this.isWalking)this.drawHeroPose();
  if(!free&&this.route.length){
   const target=this.route[0];
   if(Math.hypot(target.x-this.heroX,target.y-this.heroY)<12){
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
  // On small phones, pan with the farmer; iPad uses a stationary camera.
  if(this.scale.width<620){
   const c=this.cameras.main,center=c.midPoint;
   c.centerOn(Phaser.Math.Linear(center.x,Phaser.Math.Clamp(this.heroX,420,1070),.04),
    Phaser.Math.Linear(center.y,Phaser.Math.Clamp(this.heroY,480,880),.04));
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