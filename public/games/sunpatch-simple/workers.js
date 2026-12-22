/* Field hands use field-local routes and leave produce in their field's crate. */
(function(){
 "use strict";
 const rules=window.SunpatchSimple;
 const FONT="Trebuchet MS,system-ui,sans-serif";
 const WORKER_GROUND=198/212;
 const WORKER_SPEED=300;
 const IDLE_POLL_MS=650;
 const RETRY_MS=950;
 const WORKER_ART=["maya","mateo","amina","hana"];
 const JOBS={
  harvest:{status:rules.fieldWorkerStatus,target:rules.fieldWorkerTarget,perform:rules.performFieldWorkerAction,key:"field"},
  relief:{status:rules.reliefStatus,target:(farm,field,now)=>rules.fieldWorkerTarget(farm,field,now,true),
   perform:(farm,field,bed,now)=>rules.performFieldWorkerAction(farm,field,bed,now,true),key:"relief"},
  plant:{status:rules.planterStatus,target:rules.planterTarget,perform:rules.performPlanterAction,key:"planter"}
 };
 const CRATE_FINISHES=[
  {rim:0x92613a,front:0xca8d53,side:0xa4693a,band:0x9c693e},
  {rim:0x895426,front:0xd89448,side:0xaf6e38,band:0x93613b},
  {rim:0x946336,front:0xd7a15f,side:0xb27642,band:0x6d7161},
  {rim:0xa27033,front:0xdca252,side:0xb4773b,band:0xe2ba6d},
  {rim:0x885b34,front:0xc39257,side:0x9c6539,band:0x4d6657},
  {rim:0x855b36,front:0xb8804f,side:0x8c613f,band:0x385f63},
  {rim:0x7c5437,front:0xc8905a,side:0xa16c42,band:0x728449}
 ];
 const MARKERS={
  available:{color:0x41672d,symbol:"+",label:"Hire"}
 };

 function fieldPoints(field){
  const point=(x,y)=>({x:x+field.offsetX,y:y+field.offsetY});
  return {
   field,
   crate:point(457,821),
   approach:point(457,868),
   alternate:point(495,852),
   marker:point(457,684),
   home:point(505,875)
  };
 }

 class WorkerCrew{
  constructor(scene,onAction,job="harvest"){
   this.scene=scene;
   this.onAction=onAction;
   this.job=JOBS[job];
   this.planting=job==="plant";
   this.withoutStations=job!=="harvest";
   this.workerVariant=job==="relief"?2:job==="plant"?1:0;
   this.clock=0;
   this.workers=[];
   this.fields=rules.FIELDS.map(field=>{
    const positions=fieldPoints(field);
    if(this.withoutStations){
     positions.home={x:positions.home.x+22*this.workerVariant,y:positions.home.y+31*this.workerVariant};
     return positions;
    }
    return {...positions,crateView:this.createCrate(positions.crate),markerView:this.createMarker(positions.marker)};
   });
  }

  createCrate({x,y}){
   const s=this.scene;
   const shadow=s.add.ellipse(x,y+3,89,21,0x3f512b,.27).setDepth(y-2).setVisible(false);
   const bin=s.add.graphics({x,y}).setDepth(y+1).setVisible(false);
   const produce=Array.from({length:3},()=>s.add.image(x,y-33,"carrotArt",7)
    .setOrigin(.5,.9).setDepth(y).setVisible(false));
   const label=s.add.text(x,y-63,"",{
    fontFamily:FONT,fontSize:"24px",fontStyle:"bold",color:"#fff8da",stroke:"#493f28",strokeThickness:5
   }).setOrigin(.5).setDepth(y+2).setVisible(false);
   return {shadow,bin,produce,label,key:null,level:-1};
  }

  paintCrate(view,level){
   const finish=CRATE_FINISHES[Math.min(level,CRATE_FINISHES.length-1)];
   const bin=view.bin.clear();
   const face=(color,points)=>bin.fillStyle(color).fillPoints(points.map(([x,y])=>({x,y})),true);
   face(finish.rim,[[-43,-32],[19,-24],[43,-39],[-19,-47]]);
   face(0x64412d,[[-31,-33],[17,-27],[34,-39],[-17,-43]]);
   face(finish.side,[[19,-24],[43,-39],[43,-14],[19,2]]);
   face(finish.front,[[-43,-32],[19,-24],[19,2],[-43,-6]]);
   bin.lineStyle(2,0x804a2c,.69);
   bin.lineBetween(-40,-21,19,-13);
   bin.lineBetween(-40,-12,19,-4);
   bin.lineBetween(19,-13,42,-28);
   bin.lineBetween(19,-4,42,-19);
   bin.lineStyle(2,0xffd587,.61);
   bin.lineBetween(-42,-31,18,-23);
   bin.lineBetween(20,-24,42,-38);
   if(level>0){
    face(finish.band,[[-37,-31],[-30,-30],[-30,-5],[-37,-6]]);
    face(finish.band,[[10,-25],[17,-24],[17,1],[10,0]]);
    if(level>1){
     bin.fillStyle(0x6c4b34);
     bin.fillCircle(-33,-25,1.65).fillCircle(-33,-10,1.65);
     bin.fillCircle(14,-19,1.65).fillCircle(14,-4,1.65);
    }
    if(level>2){
     bin.lineStyle(3,finish.band);
     bin.lineBetween(25,-26,25,-4);
     bin.lineBetween(38,-35,38,-13);
     bin.fillStyle(finish.band).fillRoundedRect(-18,-19,16,7,2);
    }
   }
  }

  drawCrate(state,index,view,position,open){
   if(!open){this.hideCrate(view);return;}
   const {level,cargo}=state.crates[index];
   const count=rules.crateCount(state,index);
   const capacity=rules.crateCapacity(state,index);
   const crops=Object.keys(cargo).filter(crop=>cargo[crop]>0);
   const key=`${level}/${count}/${crops.join("/")}`;
   if(key===view.key)return;
   view.key=key;
   if(level!==view.level){this.paintCrate(view,level);view.level=level;}
   view.shadow.setVisible(true);
   view.bin.setVisible(true);
   view.label.setText(`${count}/${capacity}`).setVisible(true);
   const display=Math.min(view.produce.length,count);
   for(const [i,sprite] of view.produce.entries()){
    sprite.setVisible(i<display);
    if(i>=display)continue;
    const crop=crops[i%crops.length];
    sprite.setTexture(window.SunpatchEstateArt.cropTexture(crop),window.SunpatchEstateArt.produceFrame(crop))
     .setDisplaySize(43,43).setX(position.x+(i-(display-1)/2)*18);
   }
  }

  hideCrate(view){
   if(view.key===null)return;
   view.shadow.setVisible(false);
   view.bin.setVisible(false);
   view.label.setVisible(false);
   view.produce.forEach(sprite=>sprite.setVisible(false));
   view.key=null;
  }

  createMarker({x,y}){
   const s=this.scene;
   const badge=s.add.graphics({x,y}).setDepth(y+2).setVisible(false);
   const symbol=s.add.text(x,y-19,"",{
    fontFamily:FONT,fontSize:"51px",fontStyle:"bold",color:"#fff9e7"
   }).setOrigin(.5).setDepth(y+3).setVisible(false);
   const label=s.add.text(x,y+30,"",{
    fontFamily:FONT,fontSize:"25px",fontStyle:"bold",color:"#fff9e7",stroke:"#3f4b2c",strokeThickness:5
   }).setOrigin(.5).setDepth(y+3).setVisible(false);
   return {badge,symbol,label,status:null};
  }

  drawMarker(view,status){
   if(status===view.status)return;
   view.status=status;
   const style=MARKERS[status];
   view.badge.setVisible(Boolean(style));
   view.symbol.setVisible(Boolean(style));
   view.label.setVisible(Boolean(style));
   if(!style)return;
   view.badge.clear()
    .fillStyle(0x465632,.23).fillEllipse(0,17,68,19)
    .fillStyle(0x567342).fillRoundedRect(-5,-1,10,23,4)
    .fillStyle(0xf5d88d).fillCircle(0,-19,35)
    .fillStyle(style.color).fillCircle(0,-19,30);
   view.symbol.setText(style.symbol);
   view.label.setText(style.label);
  }

  hitCrate(x,y){
   return this.fields.findIndex(({crate,crateView})=>crateView.key!==null&&
    Math.abs(x-crate.x)<58&&y>crate.y-74&&y<crate.y+22);
  }

  hitWorker(x,y){
   return this.fields.findIndex(({marker,markerView})=>MARKERS[markerView.status]&&
    Math.abs(x-marker.x)<57&&y>marker.y-64&&y<marker.y+50);
  }

  crateStation(index){
   const {approach,alternate}=this.fields[index];
   return {approach,alternate};
  }

  blocksCrate(state,x,y){
   return this.fields.some(({field,crate})=>state.unlocked>field.start&&
    Math.hypot((x-crate.x)/2.4,y-crate.y+10)<18);
  }

  createWorker(index,{x,y}){
   return {
    art:WORKER_ART[(index+this.workerVariant)%WORKER_ART.length],
    x,y,sprite:null,shadow:null,cue:null,
    facing:"front",flip:false,route:[],target:-1,nextJob:this.clock,cueUntil:0,plantingUntil:0,working:true
   };
  }

  ensureWorkerView(worker){
   if(worker.sprite)return;
   const s=this.scene,{x,y}=worker;
   worker.sprite=s.add.image(x,y,worker.texture||"workerArt",worker.art+"-front-idle").setOrigin(.5,WORKER_GROUND).setScale(.46);
   if(this.withoutStations)worker.sprite.setTint(0xe2f0cb);
   worker.shadow=s.add.ellipse(x,y-2,40,13,0x52623c,.22);
   worker.cue=s.add.text(x,y-82,"",{fontFamily:FONT,fontSize:"27px",stroke:"#405730",strokeThickness:4})
    .setOrigin(.5).setVisible(false);
  }

  hideWorkerView(worker){
   if(!worker.drawn)return;
   worker.drawn=false;
   worker.sprite.setVisible(false);worker.shadow.setVisible(false);worker.cue.setVisible(false);
  }

  update(state,time,delta,canAct,now=Date.now()){
   const dt=Math.min(delta,50);
   if(canAct)this.clock+=dt;
   for(const [index,location] of this.fields.entries()){
    const {field,crate,crateView,markerView,home}=location;
    const status=this.job.status(state,index);
    // Routes and action deadlines continue for every field. Only presentation
    // of workers in the camera's neighborhood needs updating.
    const drawing=this.scene.visualAt(home.x,home.y,600);
    if(!this.withoutStations&&drawing){
     this.drawCrate(state,index,crateView,crate,state.unlocked>field.start);
     this.drawMarker(markerView,index===this.scene.fieldPage?status:null);
    }
    const isWorking=status==="working";
    const worker=this.workers[index]??(isWorking?this.workers[index]=this.createWorker(index,home):null);
    if(!worker)continue;
    if(!isWorking){
     if(worker.working)this.resetWorker(worker,home);
     continue;
    }
    if(!worker.working)worker.working=true;
    const walking=canAct&&this.advanceWorker(state,index,worker,location,dt,now);
    this.scene.performanceCount?.(drawing?"workerDraw":"workerSuppressed");
    if(drawing){
     const key=this.job.key+":"+index,ops=rules.operations,borrower=ops.coverIdentity(state,key);
     const actor=borrower?ops.person(state,borrower):ops.extraStaff(state,key)||ops.person(state,key);
     if(actor.identity&&worker.person!==actor.identity){
      const visual=ops.employeeVisual(actor.name,actor.identity,state);
      worker.person=actor.identity;
      worker.art=visual.worldArt;worker.texture=visual.worldTexture;
      worker.tint=visual.color;
     }
     this.ensureWorkerView(worker);
     if(!worker.drawn){worker.drawn=true;worker.sprite.setVisible(true);worker.shadow.setVisible(true);}
     if(worker.tint!==undefined&&worker.sprite.tintTopLeft!==worker.tint)worker.sprite.setTint(worker.tint);
     this.drawWorker(worker,time,walking);
    }else this.hideWorkerView(worker);
   }
  }

  advanceWorker(state,index,worker,location,delta,now){
   if(worker.route.length===0){
    if(this.clock<worker.nextJob)return false;
    const target=this.job.target(state,index,now);
    if(!target){worker.nextJob=this.clock+IDLE_POLL_MS;return false;}
    worker.route=target.group?this.routeToIrrigation(worker,location):this.routeToBed(worker,location,target.index);
    if(!worker.route.length){worker.nextJob=this.clock+RETRY_MS;return false;}
    worker.target=target.index;worker.group=target.group;
   }
   const point=worker.route[0];
   const dx=point.x-worker.x,dy=point.y-worker.y;
   const distance=Math.hypot(dx,dy);
   const timing=rules.operations.fieldWorkTiming(state,this.job.key,index);
   const speed=WORKER_SPEED*timing.walkingFactor;
   const step=speed*delta/1000;
   const ratio=distance>step?step/distance:1;
   const x=worker.x+dx*ratio,y=worker.y+dy*ratio;
   if(this.scene.blocked(x,y)){
    worker.route=[];
    worker.nextJob=this.clock+600;
    return false;
   }
   worker.x=x;worker.y=y;
   if(distance>0){
    worker.facing=rules.facing(dx,dy,worker.facing);
    if(worker.facing==="side")worker.flip=dx<0;
   }
   if(ratio<1)return distance>0;
   worker.route.shift();
   if(worker.route.length)return distance>0;
   const target=worker.target;
   worker.target=-1;
   const current=worker.group?this.job.target(state,index,now):null;
   const result=worker.group&&!current?.group?{ok:false}:this.job.perform(state,index,current?.index??target,now);
   // An active sweep only pauses for the planting motion. The next target comes from the saved bed cursor.
   worker.nextJob=this.clock+(result.ok?timing.rest:IDLE_POLL_MS);
   if(result.action==="plant")worker.plantingUntil=worker.nextJob;
   if(result.ok){
    worker.cueText=result.action==="water"?"💧":rules.CROPS[result.crop].icon;
    worker.cueUntil=this.clock+900;
    if(!this.withoutStations&&this.scene.visualAt(location.home.x,location.home.y,600))this.drawCrate(state,index,location.crateView,location.crate,true);
    this.onAction(result,index,target);
   }
   return false;
  }

  routeToIrrigation(worker,{approach,home}){
   if(this.scene.blocked(worker.x,worker.y)){worker.x=home.x;worker.y=home.y;}
   if(Math.hypot(worker.x-approach.x,worker.y-approach.y)<20)return [approach];
   return rules.searchPath({x:worker.x,y:worker.y},approach,(x,y)=>this.scene.blocked(x,y),
    {width:this.scene.worldWidth,height:this.scene.worldHeight,step:26})||[];
  }

  routeToBed(worker,{field,home},index){
   const plot=rules.PLOTS[index];
   if(this.scene.blocked(worker.x,worker.y)){worker.x=home.x;worker.y=home.y;}
   const start={x:worker.x,y:worker.y};
   const candidates=[
    {x:plot.x-105,y:plot.y},{x:plot.x+105,y:plot.y},
    {x:plot.x,y:plot.y-83},{x:plot.x,y:plot.y+83}
   ].sort((a,b)=>Math.hypot(a.x-start.x,a.y-start.y)-Math.hypot(b.x-start.x,b.y-start.y));
   const blocked=(x,y)=>x<375+field.offsetX||x>1274+field.offsetX||
    y<564+field.offsetY||y>993+field.offsetY||this.scene.blocked(x,y);
   if(this.planting){
    // Work both rows from their shared aisle so consecutive beds don't require walking around a bed.
    const aisle={x:plot.x,y:plot.y+(index%rules.STARTER_TOTAL<3?80:-80)};
    const route=rules.searchPath(start,aisle,blocked,{width:this.scene.worldWidth,height:this.scene.worldHeight,step:26});
    if(route?.length)return route;
   }
   for(const point of candidates){
    const route=rules.searchPath(start,point,blocked,{width:this.scene.worldWidth,height:this.scene.worldHeight,step:26});
    if(route)return route;
   }
   return [];
  }

  drawWorker(worker,time,walking){
   const {sprite,facing}=worker;
   sprite.setPosition(worker.x,worker.y);
   if(this.clock<worker.cueUntil&&worker.cue.text!==worker.cueText)worker.cue.setText(worker.cueText);
   const frame=worker.art+"-"+facing+(walking?"-step-"+(Math.floor(time/155)%2+1):"-idle");
   if(sprite.texture&&sprite.texture.key!==(worker.texture||"workerArt"))sprite.setTexture(worker.texture||"workerArt",frame);
   else if(sprite.frame.name!==frame)sprite.setFrame(frame);
   sprite.setFlipX(facing==="side"&&worker.flip).setDepth(sprite.y+3);
   if(this.planting){
    const planting=!walking&&this.clock<worker.plantingUntil;
    sprite.setScale(.46,planting?.40:.46);
   }
   worker.shadow.setPosition(sprite.x,sprite.y-2).setDepth(sprite.y-1);
   worker.cue.setVisible(this.clock<worker.cueUntil).setPosition(sprite.x,sprite.y-106).setDepth(sprite.y+4);
  }

  resetWorker(worker,{x,y}){
   worker.x=x;worker.y=y;
   this.hideWorkerView(worker);
   Object.assign(worker,{facing:"front",flip:false,route:[],target:-1,nextJob:this.clock,cueUntil:0,plantingUntil:0,working:false});
  }

  reset(){
   this.clock=0;
   for(const [index,{home,crateView,markerView}] of this.fields.entries()){
    if(this.workers[index])this.resetWorker(this.workers[index],home);
    if(!this.withoutStations){this.hideCrate(crateView);this.drawMarker(markerView,null);}
   }
  }
 }

 window.SunpatchWorkers={WorkerCrew};
})();
