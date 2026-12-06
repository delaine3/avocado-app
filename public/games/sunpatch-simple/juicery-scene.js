/* Honeybrook press yard and decorative orchard blocks. No simulated objects are added. */
(function(root){
"use strict";
const catalog=root.SunpatchJuicery;
const SITE={x:1843,y:449,left:1757,right:1939,top:305,bottom:491};
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const fruitColors={grape:0x8b547f,kiwi:0xa18440,peach:0xf08b63,cherry:0xb13959,apple:0xcb4b43,orange:0xe58a34};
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
   if(ripe)for(const [dx,dy] of [[-9,1],[4,5],[8,-7]])
    g.fillStyle(fruitColors[id]).fillCircle(center+dx,ground-height+dy,4);
  }
 }
}
function blockTexture(scene,id,stage,level){
 const density=level>=7?7:level>=5?5:0;
 const planted=stage==="planted"||stage==="empty";
 const crop=planted?(id==="grape"||id==="kiwi"?"grape":"apple"):id;
 const phase=planted?"planted":stage;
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
 const art=scene.add.graphics().setDepth(SITE.y),status=scene.add.graphics().setDepth(SITE.y+2);
 const title=scene.add.text(SITE.x,SITE.y-81,"JUICERY",{
  fontFamily:"Trebuchet MS, sans-serif",fontStyle:"bold",fontSize:"15px",color:"#f7f4cd"
 }).setOrigin(.5).setDepth(SITE.y+3);
 let lastTier=-1,lastActive=null,lastFrame=0;
 function paint(level){
  const {x,y}=SITE;art.clear();
  art.fillStyle(0x596f47,.35).fillRoundedRect(x-83,y-17,175,59,16);
  art.fillStyle(0xb99567).fillRoundedRect(x-78,y-14,165,48,10);
  art.fillStyle(0xe4c491).fillRoundedRect(x-76,y-13,159,42,8);
  for(let i=0;i<6;i++)art.lineStyle(1,0xb99266).lineBetween(x-67+i*28,y-2,x-67+i*28,y+22);
  if(!level){
   art.lineStyle(2,0x9c6d4b).strokeRoundedRect(x-73,y-54,146,49,8);
   art.fillStyle(0x8b543a).fillRoundedRect(x-45,y-93,90,23,5);
   return;
  }
  art.fillStyle(0x526241).fillRoundedRect(x-70,y-78,130,73,8);
  art.fillStyle(0xd6cb9e).fillRoundedRect(x-67,y-75,124,66,6);
  art.fillStyle(0xffebbd).fillRoundedRect(x-61,y-72,110,58,4);
  art.fillStyle(0x485f3d).fillTriangle(x-77,y-72,x-55,y-116,x+49,y-116).fillTriangle(x-77,y-72,x+49,y-116,x+70,y-72);
  art.fillStyle(0x8da256).fillTriangle(x-74,y-75,x-55,y-113,x+48,y-113).fillTriangle(x-74,y-75,x+48,y-113,x+66,y-75);
  for(let i=0;i<5;i++)art.lineStyle(2,0xabbb74).lineBetween(x-57+i*21,y-106,x-65+i*28,y-78);
  art.fillStyle(0x465d3c).fillRoundedRect(x-46,y-93,91,23,5);
  art.lineStyle(2,0xd8df8e).strokeRoundedRect(x-46,y-93,91,23,5);
  for(const shift of [-43,-10,23]){
   art.fillStyle(0x854f39).fillRoundedRect(x+shift-9,y-64,24,24,4);
   art.fillStyle(0x75adaa).fillRoundedRect(x+shift-6,y-61,18,17,3);
   art.lineStyle(2,0xd9f3d9).lineBetween(x+shift+1,y-60,x+shift-4,y-47);
  }
  for(const side of [-1,1]){
   const dx=x+side*66;
   art.fillStyle(0x5d7951).fillEllipse(dx,y-10,21,16).fillEllipse(dx+5,y-19,13,19);
   art.fillStyle(0x8ba359).fillEllipse(dx-2,y-14,15,10);
  }
  art.fillStyle(0x80543f).fillRoundedRect(x-28,y-33,50,24,3);
  art.fillStyle(0x343c38).fillRect(x-25,y-30,44,19);
  art.lineStyle(6,0x9e6242).lineBetween(x+43,y-46,x+86,y-46).lineBetween(x+85,y-46,x+85,y-24);
  art.lineStyle(2,0xe5a663).lineBetween(x+43,y-47,x+85,y-47);
  for(let i=0;i<Math.min(3,level);i++){
   const cx=x+55+i*13,bottom=y-8-i*2;
   art.fillStyle(0x426868).fillRoundedRect(cx-7,bottom-29,14,30,6);
   art.fillStyle(0x83b8ae).fillRoundedRect(cx-5,bottom-27,9,22,4);
   art.fillStyle(0xc9dccc).fillEllipse(cx,bottom-25,13,5);
  }
  for(const shift of [-73,-53,31,51]){
   art.fillStyle(0x8c573d).fillRoundedRect(x+shift,y-4,17,13,3);
   art.lineStyle(2,0xe4b77d).strokeRect(x+shift+2,y-1,13,8);
   for(const color of [0xc26245,0xf1a745,0xab665d])
    art.fillStyle(color).fillCircle(x+shift+5+(color%7),y-4,4);
  }
  if(level>=3){
   art.fillStyle(0x46594f).fillRoundedRect(x+17,y+8,66,9,3);
   for(let i=0;i<5;i++)art.fillStyle(level===4?0x89c4af:0xffc374).fillRoundedRect(x+21+i*12,y+2,5,11,2);
  }
 }
 return {
  update(farm,time){
   const available=farm.unlocked>12,level=farm.juicery.tier,active=Boolean(farm.juicery.job||farm.juicery.run);
   if(!available){art.setVisible(false);title.setVisible(false);status.setVisible(false);return;}
   art.setVisible(true);title.setVisible(true);status.setVisible(true);
   if(lastTier!==level){lastTier=level;paint(level);title.setText(level?"JUICERY":"JUICERY SITE");}
   if(active!==lastActive||active&&!motion.matches&&time>=lastFrame){
    status.clear();lastActive=active;lastFrame=time+150;
    if(active){
     const point=motion.matches?0:(time%1800)/1800;
     status.fillStyle(0xffd36c,.86).fillCircle(SITE.x+43+41*point,SITE.y-46,4);
     status.fillStyle(0xffcc83,.7).fillCircle(SITE.x-20,SITE.y-23,4);
    }
   }
  },
  hit(farm,x,y){return farm.unlocked>12&&x>=SITE.left&&x<=SITE.right&&y>=SITE.top&&y<=SITE.bottom;},
  blocked(farm,x,y){return farm.juicery.tier&&x>SITE.x-64&&x<SITE.x+83&&y>SITE.y-43&&y<SITE.y-9;}
 };
}
root.SunpatchJuiceryScene={create,blockTexture,SITE};
})(window);
