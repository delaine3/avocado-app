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
 function create(){
  let state={drawMap:true,renderMap:true},drawn=0,suppressed=0,hiddenSteps=0,transitions=0;
  return {
   sync({hidden=false,covered=false,foreground=false}={}){
    const next={drawMap:!hidden&&!covered&&!foreground,renderMap:!hidden&&!covered};
    if(next.drawMap!==state.drawMap||next.renderMap!==state.renderMap)transitions++;
    state=next;return {...state};
   },
   step(){if(state.drawMap)drawn++;else suppressed++;},
   hiddenStep(){hiddenSteps++;},
   snapshot(){return {...state,mapVisualSteps:drawn,mapSuppressedSteps:suppressed,hiddenSteps,transitions};}
  };
 }
 const api={create,intersects};
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.SunpatchVisualLifecycle=api;
})(typeof window!=="undefined"?window:globalThis);
