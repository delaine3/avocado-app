/* A single presentation policy. Never use this to gate economic ticks. */
(function(root){
 "use strict";
 function intersects(camera,x,y,padding=200){
  if(!camera||!Number.isFinite(camera.zoom)||camera.zoom<=0||!camera.width||!camera.height)return true;
  // Phaser scroll coordinates are unzoomed. The viewport is centered on the
  // camera's default origin, including when centerOn changes this frame.
  const cx=camera.scrollX+camera.width/2,cy=camera.scrollY+camera.height/2;
  const halfW=camera.width/(2*camera.zoom)+padding,halfH=camera.height/(2*camera.zoom)+padding;
  return Math.abs(x-cx)<=halfW&&Math.abs(y-cy)<=halfH;
 }
 function worldBounds(camera,padding=0){
  const cx=camera.scrollX+camera.width/2,cy=camera.scrollY+camera.height/2;
  const x=camera.width/(2*camera.zoom)+padding,y=camera.height/(2*camera.zoom)+padding;
  return {left:cx-x,right:cx+x,top:cy-y,bottom:cy+y};
 }
 // Phaser's visible-child list checks visibility flags, not world bounds.
 // Leave unbounded geometry and special transforms to the renderer.
 function inWorldBounds(object,bounds){
  if(object.parentContainer||object.rotation||object.mask||object.scrollFactorX!==1||object.scrollFactorY!==1||
   !(object.displayWidth>0&&object.displayHeight>0))return true;
  const left=object.x-object.displayWidth*object.originX,top=object.y-object.displayHeight*object.originY;
  return left+object.displayWidth>=bounds.left&&left<=bounds.right&&top+object.displayHeight>=bounds.top&&top<=bounds.bottom;
 }
 function create(){
  let state={drawMap:true,renderMap:true},drawn=0,suppressed=0,hiddenSteps=0,headlessSteps=0,transitions=0;
  const counters={workerDraw:0,workerSuppressed:0,customerDraw:0,customerSuppressed:0};
  return {
   sync({hidden=false,covered=false,foreground=false}={}){
    const next={drawMap:!hidden&&!covered&&!foreground,renderMap:!hidden&&!covered};
    if(next.drawMap!==state.drawMap||next.renderMap!==state.renderMap)transitions++;
    state=next;return {...state};
   },
   step(){if(state.drawMap)drawn++;else suppressed++;},
   hiddenStep(){hiddenSteps++;},
   headlessStep(){headlessSteps++;},
   count(name){if(Object.hasOwn(counters,name))counters[name]++;},
   snapshot(){return {...state,mapVisualSteps:drawn,mapSuppressedSteps:suppressed,hiddenSteps,headlessSteps,transitions,...counters};}
  };
 }
 function cameraStamp(camera){return {x:camera.scrollX,y:camera.scrollY,z:camera.zoom,w:camera.width,h:camera.height};}
 function cameraChanged(before,camera,threshold=100){
  if(!before)return true;
  const now=cameraStamp(camera);
  return Math.abs(now.x-before.x)>threshold||Math.abs(now.y-before.y)>threshold||now.z!==before.z||now.w!==before.w||now.h!==before.h;
 }
 const api={create,intersects,worldBounds,inWorldBounds,cameraStamp,cameraChanged};
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.SunpatchVisualLifecycle=api;
})(typeof window!=="undefined"?window:globalThis);
