/* Static terrain art. Centerlines here do not define movement or collision. */
(function(root){
"use strict";
const styles={
 estate:{width:62,color:"#dfbd8d"},
 track:{width:53,color:"#c9ad79"},
 willow:{width:62,color:"#d7c2a5"},
 commercial:{width:49,color:"#d8ba9d"},
 footpath:{width:30,color:"#ead3a9"}
};
const scale=.5; // World units per texel are independent of device pixel ratio.
let serial=0;

function trace(ctx,points,radius){
 ctx.moveTo(...points[0]);
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1];
  const ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]);
  if(!ab||!bc){ctx.lineTo(...b);continue;}
  const trim=Math.min(radius,ab/3,bc/3);
  ctx.lineTo(b[0]+(a[0]-b[0])*trim/ab,b[1]+(a[1]-b[1])*trim/ab);
  ctx.quadraticCurveTo(...b,b[0]+(c[0]-b[0])*trim/bc,b[1]+(c[1]-b[1])*trim/bc);
 }
 ctx.lineTo(...points.at(-1));
}

function paint(ctx,layers){
 ctx.lineJoin="round";
 ctx.lineCap="round";
 for(const {type,paths,color,blend} of layers){
  const style=styles[type];
  const surface=color||style.color;
  ctx.lineWidth=style.width;
  ctx.strokeStyle=surface;
  if(blend){
   const gradient=ctx.createLinearGradient(...blend.from,...blend.to);
   gradient.addColorStop(0,styles[blend.type].color);
   gradient.addColorStop(1,surface);
   ctx.strokeStyle=gradient;
  }
  // Stroke the whole material at once. Intersections share the same paint and
  // antialiasing coverage and no outline or offset shadow separates the arms.
  ctx.beginPath();
  for(const points of paths)if(points.length>1)trace(ctx,points,style.width*.8);
  ctx.stroke();
 }
}

function create(scene,layers,depth){
 const points=layers.flatMap(layer=>layer.paths.flat());
 const pad=Math.ceil(Math.max(...layers.map(layer=>styles[layer.type].width))/2)+4;
 const left=Math.floor(Math.min(...points.map(([x])=>x))-pad);
 const top=Math.floor(Math.min(...points.map(([,y])=>y))-pad);
 const width=Math.ceil((Math.max(...points.map(([x])=>x))-left+pad)*scale);
 const height=Math.ceil((Math.max(...points.map(([,y])=>y))-top+pad)*scale);
 const key="sunpatch-road-"+serial++;
 const texture=scene.textures.createCanvas(key,width,height);
 const ctx=texture.getContext();
 function repaint(next){
  ctx.clearRect(0,0,width,height);
  ctx.setTransform(scale,0,0,scale,-left*scale,-top*scale);
  paint(ctx,next);
  ctx.resetTransform();
  texture.refresh();
 }
 repaint(layers);
 const image=scene.add.image(left,top,key).setOrigin(0).setScale(1/scale).setDepth(depth);
 image.once("destroy",()=>scene.textures.remove(key));
 return {image,repaint}; // Repaint is for surface upgrades on the same geometry.
}

const api={create,paint};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchRoadSurfaces=api;
})(typeof window==="undefined"?globalThis:window);
