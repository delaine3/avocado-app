/* Sunpatch's farmhands use the same walking sprites and pathfinding as the player. */
(function(){
 "use strict";
 const rules=window.SunpatchSimple;
 const FARMER_GROUND=262/272;
 const FONT="Trebuchet MS,system-ui,sans-serif";
 const ROLES={
  waterer:{home:{x:405,y:554},icon:"💧",tint:0xb6d9fa,dutyDelay:5200},
  picker:{home:{x:935,y:528},icon:"🧺",tint:0xffd296,dutyDelay:7100}
 };
 const SPEED=300;

 class WorkerCrew{
  constructor(scene,onAction){
   this.scene=scene;
   this.onAction=onAction;
   this.clock=0;
   this.cratePosition={x:868,y:518};
   this.crateApproach={x:868,y:557};
   this.workers={};
   this.createCrate();
  }

  createCrate(){
   const {x,y}=this.cratePosition;
   const s=this.scene;
   this.crateShadow=s.add.ellipse(x,y+3,89,23,0x5d633a,.22).setDepth(y-2);
   const crate=s.add.graphics({x,y}).setDepth(y+1);
   const face=(color,points)=>crate.fillStyle(color)
    .fillPoints(points.map(([px,py])=>({x:px,y:py})),true);
   face(0x7b4e2c,[[-42,-35],[20,-27],[43,-43],[-18,-50]]);
   face(0xaa6b38,[[20,-27],[43,-43],[43,-16],[20,0]]);
   face(0xcf8d4d,[[-42,-35],[20,-27],[20,0],[-42,-8]]);
   crate.lineStyle(3,0x975928,.6);
   crate.lineBetween(-40,-24,20,-16);
   crate.lineBetween(-40,-15,20,-7);
   crate.lineBetween(20,-16,43,-32);
   crate.lineBetween(20,-7,43,-23);
   this.crateCargo=Array.from({length:2},()=>s.add.image(x,y-33,"carrotArt",7)
    .setOrigin(.5,.9).setDepth(y));
   this.crateLabel=s.add.text(x,y-73,"",{
    fontFamily:FONT,fontSize:"18px",fontStyle:"bold",color:"#fff8da",stroke:"#493f28",strokeThickness:4
   }).setOrigin(.5).setDepth(y+2);
   this.crateArt=[this.crateShadow,crate,this.crateLabel];
   this.hideCrate();
  }

  hideCrate(){
   this.crateArt.forEach(item=>item.setVisible(false));
   this.crateCargo.forEach(item=>item.setVisible(false));
   this.crateKey=null;
  }

  drawCrate(state){
   if(!state.workers.picker){
    if(this.crateKey!==null)this.hideCrate();
    return;
   }
   const cargo=state.workerCargo;
   const count=rules.workerCargoCount(state);
   const crops=Object.keys(cargo).filter(id=>cargo[id]>0);
   const first=crops[0],second=crops[1]??first;
   const key=`${count}/${first}/${second}`;
   if(key===this.crateKey)return;
   this.crateKey=key;
   this.crateArt.forEach(item=>item.setVisible(true));
   this.crateLabel.setText(`Crate ${count}/${rules.WORKER_CAPACITY}`);
   for(const [i,sprite] of this.crateCargo.entries()){
    const crop=i===0?first:second;
    const visible=Boolean(crop)&&(i===0||count>1);
    sprite.setVisible(visible);
    if(!visible)continue;
    const carrot=crop==="carrot";
    sprite.setTexture(carrot?"carrotArt":"cropArt",carrot?7:crop+"-produce")
     .setDisplaySize(48,48).setX(this.cratePosition.x+(i===0?-15:14));
   }
  }

  hitCrate(x,y){
   const {x:cx,y:cy}=this.cratePosition;
   return this.crateKey!==null&&Math.abs(x-cx)<55&&y>cy-67&&y<cy+17;
  }

  createWorker(role){
   const {x,y}=role.home;
   const s=this.scene;
   return {
    sprite:s.add.image(x,y,"farmer","front-idle").setOrigin(.5,FARMER_GROUND)
     .setScale(.39).setTint(role.tint),
    shadow:s.add.ellipse(x,y-2,46,14,0x52623c,.21),
    badge:s.add.text(x,y-101,role.icon,{
     fontFamily:FONT,fontSize:"22px",stroke:"#455836",strokeThickness:3
    }).setOrigin(.5),
    facing:"front",flip:false,route:[],target:-1,nextJob:this.clock,workingUntil:0,actionFlip:false
   };
  }

  update(state,time,delta,canAct){
   this.drawCrate(state);
   const dt=Math.min(delta,50);
   if(canAct)this.clock+=dt;
   for(const [id,role] of Object.entries(ROLES)){
    const hired=Boolean(state.workers[id]);
    const worker=this.workers[id]??(hired?this.workers[id]=this.createWorker(role):null);
    if(!worker)continue;
    worker.sprite.setVisible(hired);
    worker.shadow.setVisible(hired);
    worker.badge.setVisible(hired);
    if(!hired)continue;
    const walking=canAct&&this.advanceWorker(state,id,worker,role,dt);
    this.drawWorker(worker,time,walking,id);
   }
  }

  advanceWorker(state,id,worker,role,delta){
   if(worker.route.length===0){
    if(this.clock<worker.nextJob)return false;
    const index=rules.workerTarget(state,id);
    if(index<0){
     worker.nextJob=this.clock+700;
     return false;
    }
    worker.route=this.routeToBed(worker,index,role);
    if(worker.route.length===0){
     worker.nextJob=this.clock+1200;
     return false;
    }
    worker.target=index;
   }
   const p=worker.route[0];
   const {sprite}=worker;
   const dx=p.x-sprite.x,dy=p.y-sprite.y;
   const distance=Math.hypot(dx,dy);
   const step=SPEED*delta/1000;
   const ratio=distance>step?step/distance:1;
   const x=sprite.x+dx*ratio,y=sprite.y+dy*ratio;
   if(this.scene.blocked(x,y)){
    worker.route=[];
    worker.nextJob=this.clock+700;
    return false;
   }
   sprite.setPosition(x,y);
   if(distance>0){
    worker.facing=rules.facing(dx,dy,worker.facing);
    if(worker.facing==="side")worker.flip=dx<0;
   }
   if(ratio===1){
    worker.route.shift();
    if(worker.route.length===0){
     const target=worker.target;
     worker.target=-1;
     const result=rules.performWorkerJob(state,id,target,Date.now());
     worker.nextJob=this.clock+(result.ok?role.dutyDelay:700);
     if(result.ok){
      worker.workingUntil=this.clock+550;
      worker.actionFlip=rules.PLOTS[target].x<sprite.x;
      this.drawCrate(state);
      this.onAction(result,id,target);
     }
     return false;
    }
   }
   return distance>0;
  }

  routeToBed(worker,index,role){
   const plot=rules.PLOTS[index];
   const {sprite}=worker;
   if(!plot)return [];
   if(this.scene.blocked(sprite.x,sprite.y))sprite.setPosition(role.home.x,role.home.y);
   const start={x:sprite.x,y:sprite.y};
   const candidates=[
    {x:plot.x-102,y:plot.y},{x:plot.x+102,y:plot.y},
    {x:plot.x,y:plot.y-84},{x:plot.x,y:plot.y+84}
   ].sort((a,b)=>Math.hypot(a.x-start.x,a.y-start.y)-Math.hypot(b.x-start.x,b.y-start.y));
   const width=Math.max(...rules.PLOTS.map(p=>p.x))+400;
   const height=Math.max(...rules.PLOTS.map(p=>p.y))+230;
   for(const p of candidates){
    const route=rules.searchPath(start,p,(x,y)=>this.scene.blocked(x,y),{width,height,step:28});
    if(route)return route;
   }
   return [];
  }

  drawWorker(worker,time,walking,id){
   const {sprite,facing}=worker;
   const action=id==="waterer"&&this.clock<worker.workingUntil;
   const frame=action?"watering":facing+(walking?"-step-"+(Math.floor(time/160)%2+1):"-idle");
   if(sprite.frame.name!==frame)sprite.setFrame(frame);
   sprite.setFlipX(action?worker.actionFlip:facing==="side"&&worker.flip).setDepth(sprite.y+3);
   worker.shadow.setPosition(sprite.x,sprite.y-2).setDepth(sprite.y-1);
   worker.badge.setPosition(sprite.x,sprite.y-105).setDepth(sprite.y+4);
  }

  reset(){
   this.clock=0;
   for(const [id,worker] of Object.entries(this.workers)){
    const {x,y}=ROLES[id].home;
    worker.sprite.setPosition(x,y).setVisible(false);
    worker.shadow.setVisible(false);
    worker.badge.setVisible(false);
    worker.facing="front";
    worker.flip=false;
    worker.route=[];
    worker.target=-1;
    worker.nextJob=0;
    worker.workingUntil=0;
    worker.actionFlip=false;
   }
   this.hideCrate();
  }
 }

 window.SunpatchWorkers={WorkerCrew};
})();
