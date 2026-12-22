/* Visible customers and crate hauling share the farm's routes and animation frames. */
(function(){
 "use strict";
 const rules=window.SunpatchSimple;
 const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
 const font="Trebuchet MS,system-ui,sans-serif";
 const workerArt=["maya","mateo","amina","hana"];
 const arrival={x:1326,y:570};
 const waitingSpots=[{x:1222,y:579},{x:1290,y:632},{x:1207,y:684},{x:1302,y:714},{x:1141,y:639}];

 class CustomerLine{
  constructor(scene,{entry=arrival,stops=waitingSpots,catalog={...rules.CROPS,...rules.production.PRODUCTS,...rules.production.MARKET_INGREDIENTS}}={}){
   this.scene=scene;
   this.actors=new Map();
   this.entry=entry;this.stops=stops;this.catalog=catalog;
  }

  create(order){
   const outfit=workerArt[(Number(order.avatar)||0)%workerArt.length]||workerArt[0];
   const {x,y}=this.entry;
   const sprite=this.scene.add.image(x,y,"workerArt",`${outfit}-front-idle`)
    .setOrigin(.5,198/212).setScale(.43).setTint(order.kind==="bulk"?0xe6edff:0xfff5df);
   const shadow=this.scene.add.ellipse(x,y,38,12,0x53653a,.24);
   const label=this.scene.add.text(x,y,"",{
    fontFamily:font,fontSize:"23px",fontStyle:"bold",color:"#2b3525",backgroundColor:"#fff3d7",
    padding:{x:6,y:2}
   }).setOrigin(.5,1);
   return {sprite,shadow,label,outfit,departure:null};
  }

  canDraw(){return this.scene.visualAt(this.entry.x,this.entry.y,420)||this.stops.some(point=>this.scene.visualAt(point.x,point.y,220));}

  update(market,t,dt,active){
   const drawing=this.canDraw();this.scene.performanceCount?.(drawing?"customerDraw":"customerSuppressed");
   if(!drawing){this.wasVisible=false;return;}
   const resume=this.wasVisible===false;
   this.wasVisible=true;
   if(resume)this.reset();
   const positions=new Map(market.orders.map((order,index)=>[order.id,{order,index}]));
   for(const [id] of positions){
    if(!this.actors.has(id))this.actors.set(id,this.create(positions.get(id).order));
   }
   for(const [id,actor] of this.actors){
    const entry=positions.get(id);
    if(!entry&&!actor.departure){this.remove(id);continue;}
    const goal=entry?(this.stops[entry.index]||this.stops.at(-1)):this.entry;
    const walking=this.move(actor,goal,t,active?dt:0,resume);
    if(!entry&&!walking&&active){this.remove(id);continue;}
    if(entry){
     const {order}=entry;
     const items=Object.entries(order.items).slice(0,2).map(([id,qty])=>`${(Object.hasOwn(this.catalog,id)?this.catalog[id]?.icon:null)||rules.production.product(id)?.icon||"📦"}${qty}`);
     const hurried=order.dueAt-market.clock<=10000;
     setLabel(actor,`${hurried?"⌛ ":""}${items.join(" ")}`,hurried?"#f9d3a0":"#fff3d7");
    }
   }
  }

  move(actor,target,t,dt,snap=false){
   const {sprite,shadow,label,outfit}=actor;
   const dx=target.x-sprite.x,dy=target.y-sprite.y;
   const remaining=Math.hypot(dx,dy);
   const ratio=!snap&&remaining&&!reducedMotion.matches?Math.min(1,170*dt/1000/remaining):1;
   const x=sprite.x+dx*ratio,y=sprite.y+dy*ratio;
   const walking=ratio<1&&remaining>0;
   const facing=walking?rules.facing(dx,dy):"front";
   const frame=`${outfit}-${facing}-${walking?"step-"+(Math.floor(t/140)%2+1):"idle"}`;
   if(sprite.frame.name!==frame)sprite.setFrame(frame);
   sprite.setFlipX(facing==="side"&&dx<0).setPosition(x,y).setDepth(y+2);
   shadow.setPosition(x,y-3).setDepth(y-2);
   label.setPosition(x,y-89).setDepth(1750);
   return walking;
  }

  depart(orderId,annoyed){
   if(!this.canDraw())return;
   const actor=this.actors.get(orderId);
   if(!actor)return;
   actor.departure=annoyed?"expired":"served";
   setLabel(actor,annoyed?"😠":"✓",annoyed?"#f9c293":"#ecf0c3");
  }

  remove(id){
   const {sprite,shadow,label}=this.actors.get(id);
   sprite.destroy();shadow.destroy();label.destroy();
   this.actors.delete(id);
  }

  reset(){for(const id of this.actors.keys())this.remove(id);}
 }

 function setLabel(actor,text,color){
  if(actor.label.text!==text)actor.label.setText(text).setBackgroundColor(color);
 }

 class CrateHauler{
  constructor(scene,onLoad){
   this.scene=scene;
   this.onLoad=onLoad;
   this.nextLoad=0;
   this.job=null;
   this.sprite=scene.add.image(0,0,"farmer","side-idle").setOrigin(.5,262/272)
    .setScale(.40).setTint(0xe1efd0).setVisible(false);
   this.cargo=scene.add.image(0,0,"carrotArt",7).setOrigin(.5,.85).setDisplaySize(49,49).setVisible(false);
  }

  update(farm,time,delta,active,now){
   const scene=this.scene,field=scene.fieldPage,bay=scene.vehicleParkedAt;
   const eligible=rules.haulerStatus(farm)==="working"&&scene.vehicleField===field&&
    !scene.vehicleActive&&!["board-vehicle","load-crate"].includes(scene.destination?.kind)&&rules.crateLoadAmount(farm,field)>0;
   if(!eligible||this.job&&(this.job.field!==field||this.job.bay!==bay)){this.reset();return;}
   if(!active)return;
   if(!this.job){
    if(time<this.nextLoad)return;
    this.nextLoad=time+rules.operations.WORK_DELAYS.hauler*rules.operations.trainedRate(farm,"hauler")*(farm.carrier===4?rules.operations.tractor(farm).loading:1);
    const start=scene.crew.crateStation(field).approach;
    const blocked=(x,y)=>scene.blocked(x,y);
    const ends=[{x:bay.x-38,y:bay.y+12},{x:bay.x+38,y:bay.y+12},bay];
    let route;
    for(const point of ends){
     route=rules.searchPath(start,point,blocked,{step:24,width:scene.worldWidth,height:scene.worldHeight});
     if(route?.length)break;
    }
    if(!route?.length)return;
    this.job={field,bay,route,x:start.x,y:start.y,crop:Object.keys(farm.crates[field].cargo)[0]};
   }
   const {sprite}=this,job=this.job,{route}=job;
   const point=route[0],dx=point.x-job.x,dy=point.y-job.y;
   const distance=Math.hypot(dx,dy),step=500*delta/1000;
   const ratio=distance>step?step/distance:1;
   const x=job.x+dx*ratio,y=job.y+dy*ratio;
   job.x=x;job.y=y;
   if(scene.visualAt(x,y,220)){
    if(!this.drawn){
     this.drawn=true;sprite.setVisible(true);
     this.cargo.setTexture(window.SunpatchEstateArt.cropTexture(job.crop),window.SunpatchEstateArt.produceFrame(job.crop)).setDisplaySize(49,49).setVisible(true);
    }
    const facing=rules.facing(dx,dy,"side");
    const frame=`${facing}-${reducedMotion.matches?"idle":"step-"+(Math.floor(time/120)%2+1)}`;
    if(sprite.frame.name!==frame)sprite.setFrame(frame);
    sprite.setPosition(x,y).setDepth(y+4).setFlipX(facing==="side"&&dx<0);
    this.cargo.setPosition(x+(dx<0?-10:10),y-26).setDepth(y+5);
   }else this.hideVisuals();
   if(ratio<1)return;
   route.shift();
   if(route.length)return;
   this.reset();
   const result=rules.loadCrateIntoVehicle(farm,field);
   if(result.ok){
    if(rules.business.recordTask(farm,"hauler",{value:result.count*20,asset:farm.carrier===4?"tractor":"",action:"Loaded "+result.count+" from the field crate"}))this.nextLoad=time+4200;
    this.onLoad(result);
   }
  }

  hideVisuals(){
   if(!this.drawn)return;
   this.drawn=false;this.sprite.setVisible(false);this.cargo.setVisible(false);
  }
  reset(){this.job=null;this.hideVisuals();}
 }

 window.SunpatchMarketScene={CustomerLine,CrateHauler};
})();
