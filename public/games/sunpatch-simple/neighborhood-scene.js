/* Willow Lane uses the estate's painted building atlas and its walking paths. */
(function(root){
"use strict";
const START=5200,END=6600;
const streetsBuilt=farm=>Object.values(farm.neighborhood.homePlots||{}).reduce((count,slot)=>Math.max(count,1+Math.floor(slot/24)),0);
const end=farm=>{const streets=streetsBuilt(farm);return streets?6550+1110*streets:END;};
const entrance={x:5305,y:550},depot={id:"transit",name:"Transit depot",frame:"market-awning",color:0xc1d0a5,x:5322,y:765};
const catalog=[
 ["flats","Garden apartments","bakery",0xd5e4e5],["terrace","Willow apartments","bakery-grand",0xe8dcf5],
 ["cottage","Pear cottage","coop",0xf3e4ae],["orchard","Orchard house","dairy",0xffebbc],
 ["maple","Maple house","bakery",0xffd4c4],["meadow","Meadow house","bakery-grand",0xffebc0],
 ["daycare","Daycare","coop",0xf6d6e8],["school","School","bakery",0xfaf0ca],
 ["health","Health clinic","dairy",0xd5f1e7],["safety","Watch house","coop",0xd6e5fd],
 ["fire","Fire station","dairy",0xf4bab5],["shops","Lane grocer","market-awning",0xf8e1bd],
 ["utilities","Utilities station","dairy",0xc9dfe4],["roads","Road depot","coop",0xf0e3cb],
 ["park","Willow commons","market-awning",0xdceeb9],["directory","Lane directory","market-grand",0xfff0bf]
];
const lots=catalog.map(([id,name,frame,color],index)=>({
 id,name,frame,color,x:5490+(index%4)*290,y:389+Math.floor(index/4)*226
}));
function create(scene){
 const ground=scene.add.graphics().setDepth(-9910).setVisible(false);
 ground.fillStyle(0xb7d484).fillRoundedRect(5220,165,1360,1050,62);
 ground.fillStyle(0x94b760,.48).fillRoundedRect(5240,185,1320,990,55);
 const streets=[[[5380,250],[5380,1160]],...[451,677,903,1129].map(y=>[[5380,y],[6485,y]])];
 const entry=[[[START-35,550],[5380,550]]];
 const streetLayer=roads=>{
  const color=roads>=3?"#e6d5ba":roads===2?"#e1ceb1":roads===1?"#dcc6a7":undefined;
  return [{type:"willow",paths:entry,color,blend:{type:"estate",from:[5282,550],to:[5350,550]}},
   {type:"willow",paths:streets,color}];
 };
 const road=window.SunpatchRoadSurfaces.create(scene,streetLayer(0),-6899);
 const extensions=new Map();
 const extensionLayer=(tier,offset)=>[{...streetLayer(tier)[1],paths:[451,677,903,1129].map(y=>[[6485+offset,y],[7595+offset,y]])}];
 function extension(index){
  if(extensions.has(index))return extensions.get(index);
  const offset=index*1110;
  const land=scene.add.graphics().setDepth(-9910);
  land.fillStyle(0xb7d484).fillRoundedRect(6470+offset,165,1170,1050,62);
  land.fillStyle(0x94b760,.48).fillRoundedRect(6490+offset,185,1130,990,55);
  const surface=window.SunpatchRoadSurfaces.create(scene,extensionLayer(roadTier,offset),-6899);
  const block={land,surface,offset};
  extensions.set(index,block);
  return block;
 }
 const paths=scene.add.graphics().setDepth(-6898).setVisible(false);
 road.image.setVisible(false);
 let roadTier=0;
 // All lots use the same soil and planting art. Keep just two small textures,
 // instead of tessellating separate gardens for every constructed property.
 const soil=scene.stampScenery(-9909,0,0,212,178,land=>{
  land.fillStyle(0xd3df9f).fillRoundedRect(1,1,210,174,17);
  land.fillStyle(0x698649,.32).fillEllipse(106,130,177,38);
 });
 const flowers=scene.stampScenery(0,0,0,230,55,bed=>{
  for(const side of [-1,1]){
   bed.fillStyle(0x588554).fillCircle(115+side*94,26,19);
   bed.fillStyle(0x9bc178).fillCircle(110+side*94,18,15);
   bed.fillStyle(0xe6ad6c).fillCircle(116+side*94,20,3);
  }
 });
 const soilKey=soil.texture.key,flowersKey=flowers.texture.key;
 soil.destroy();flowers.destroy();
 function makeLot(lot){
  const {x,y,id}=lot;
  const plot=scene.add.image(x-106,y-133,soilKey).setOrigin(0).setDepth(-9909).setVisible(false);
  const bed=scene.add.image(x-115,y-106,flowersKey).setOrigin(0).setDepth(y-145).setVisible(false);
  const sprite=scene.add.image(x,y,"expansionArt",lot.frame).setOrigin(.5,298/320).setDepth(y).setVisible(false);
  const plaque=scene.add.rectangle(x,y+23,186,25,0xf8e4af,.95).setStrokeStyle(2,0x987044).setDepth(y+24).setVisible(false);
  const label=scene.add.text(x,y+23,lot.name,{fontFamily:"Trebuchet MS,system-ui,sans-serif",fontSize:"17px",fontStyle:"bold",color:"#543a27"})
   .setOrigin(.5).setDepth(y+25).setVisible(false);
  const marker=scene.add.text(x,y-34,"+",{fontFamily:"system-ui",fontSize:"34px",fontStyle:"bold",color:"#61472c"})
   .setOrigin(.5).setDepth(y+2).setVisible(false);
  const neighbor=scene.add.image(x-62,y+8,"workerArt",["maya","mateo","amina","hana"][Math.max(0,lots.indexOf(lot))%4]+"-front-idle")
   .setOrigin(.5,.96).setDisplaySize(64,64).setDepth(y+7).setVisible(false);
  const child=scene.add.image(x-35,y+10,"workerArt","maya-front-idle")
   .setOrigin(.5,.96).setDisplaySize(42,42).setDepth(y+8).setTint(0xffe6cb).setVisible(false);
  return {lot,id,plot,sprite,label,plaque,bed,marker,neighbor,child,
   destroy:()=>[plot,sprite,label,plaque,bed,marker,neighbor,child].forEach(node=>node.destroy())};
 }
 const view=lots.map(makeLot),extra=new Map(),transitLot=makeLot(depot);
 let sites=[...lots,depot],columns=new Map(),worldEnd=END;
 const indexSites=()=>{
  columns=new Map();
  for(const lot of sites){
   const key=Math.floor(lot.x/185);
   if(!columns.has(key))columns.set(key,[]);
   columns.get(key).push(lot);
  }
 };
 indexSites();
 let layout="";
 const tier=(farm,id)=>id==="directory"?1:id==="transit"?farm.transit?.infrastructure.depot||0:farm.neighborhood.homes[id]||farm.neighborhood.services[id]||0;
 return {
  update(farm){
   const opened=farm.neighborhood.open,roads=farm.neighborhood.services.roads||0,lights=farm.neighborhood.services.safety||0;
   const householdRecords=opened?Object.entries(farm.neighborhood.households):[];
   const lane=window.SunpatchSimple.neighborhood;
   const placements=opened?farm.neighborhood.homePlots||{}:{};
   const key=JSON.stringify([opened,roads,lights,tier(farm,"transit"),farm.neighborhood.homes,farm.neighborhood.services,placements,householdRecords.map(([id,h])=>[id,h.home,h.children,h.dependents])]);
   if(key===layout)return;
   layout=key;ground.setVisible(opened);paths.clear().setVisible(opened);road.image.setVisible(opened);
   const streets=new Set();
   for(const [id,entry] of extra){
    if(placements[id]===entry.slot)continue;
    entry.destroy();extra.delete(id);
   }
   for(const [id,slot] of Object.entries(placements)){
    const street=Math.floor(slot/lane.LOTS_PER_STREET);
    streets.add(street);
    extension(street);
    if(extra.has(id))continue;
    const home=lane.homeInfo(farm,id),base=lots.find(lot=>lot.id===(home?.typeId==="townhouse"?"cottage":home?.typeId));
    if(base){
     const lot={...base,...lane.homePlot(slot),id,name:home.name};
     extra.set(id,{...makeLot(lot),slot});
    }
   }
   sites=[...lots,depot,...Array.from(extra.values(),entry=>entry.lot)];
   indexSites();worldEnd=end(farm);
   for(const [street,block] of extensions){
    if(!streets.has(street)){
     block.land.destroy();block.surface.image.destroy();extensions.delete(street);
    }else{
     block.land.setVisible(opened);block.surface.image.setVisible(opened);
    }
   }
   if(opened){
    if(roadTier!==roads){road.repaint(streetLayer(roads));for(const block of extensions.values())block.surface.repaint(extensionLayer(roads,block.offset));roadTier=roads;}
    if(lights)for(const y of [451,677,903,1129])for(let x=5410;x<6485;x+=290){
     paths.fillStyle(0xddac63,.65).fillCircle(x,y+14,lights*4+7);
     paths.fillStyle(0x785c43).fillRect(x-2,y+5,4,15);
     paths.fillStyle(0xffe4a1).fillCircle(x,y+4,4);
    }
   }
   const rules=window.SunpatchSimple;
   const residents=opened?rules.neighborhood.residents(farm):[];
   const byHome=new Map(),children=new Map();
   for(const resident of residents){
    const {home,children:count,dependents}=resident.household;
    if(!byHome.has(home))byHome.set(home,resident);
    if(count&&!children.has(home))children.set(home,dependents?.at(-1));
   }
   for(const entry of [...view,transitLot,...extra.values()]){
    const level=tier(farm,entry.id);
    const size=extra.has(entry.id)?124+level*12:144+level*15;
    entry.sprite.setVisible(opened&&level>0).setDisplaySize(size,size).setTint(entry.lot.color);
    entry.label.setVisible(opened&&(!extra.has(entry.id)||level>0));entry.plaque.setVisible(opened);
    entry.plot.setVisible(opened);entry.bed.setVisible(opened);
    entry.marker.setVisible(opened&&!level);
    const resident=byHome.get(entry.id);
    if(resident){
     const visual=rules.operations.employeeVisual(resident.row.spec.name,resident.members[0].id,farm);
     entry.neighbor.setTexture(visual.worldTexture,visual.worldArt+"-front-idle").setTint(visual.color);
    }
    entry.neighbor.setVisible(Boolean(resident));
    const child=children.get(entry.id);
    if(child){
     const visual=rules.operations.employeeVisual("",child,farm);
     entry.child.setTexture(visual.worldTexture,visual.worldArt+"-front-idle");
    }
    entry.child.setVisible(Boolean(child));
   }
  },
  blocked(farm,x,y){
   if(!farm.neighborhood.open||x>worldEnd-15||y<195||y>1180)return true;
   const column=Math.floor(x/185);
   for(let i=column-1;i<=column+1;i++){
    if(columns.get(i)?.some(lot=>tier(farm,lot.id)&&Math.abs(x-lot.x)<68&&y>lot.y-46&&y<lot.y+5))return true;
   }
   return false;
  },
  hit(x,y){return sites.find(lot=>Math.abs(x-lot.x)<88&&y>lot.y-136&&y<lot.y+38);},
  near(x,y){return sites.find(lot=>Math.hypot(x-lot.x,y-(lot.y+58))<90);}
 };
}
root.SunpatchNeighborhoodScene={START,END,end,entrance,create};
})(window);
