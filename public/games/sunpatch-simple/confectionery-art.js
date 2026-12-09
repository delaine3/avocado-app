(function(root){
"use strict";
const path="/games/sunpatch-simple/sprites/confectionery-v3/";
const stockStage={
 turkishDelight:"pistachio-stack",whiteChocolate:"bar",caramel:"salted-caramel-pair",
 strawberryJam:"jar",blueberryJam:"jar",marshmallow:"twist",fruitGummies:"fruit-assortment",truffles:"decorated-truffle"
};
const stockIcon=id=>path+"sprites/"+id+"/stage-02-"+stockStage[id]+".webp";
let loading;
function load(){
 return loading??=fetch(path+"manifest.json").then(async response=>{
  if(!response.ok)throw Error("Confectionery artwork manifest unavailable");
  const manifest=await response.json(),{IDS,RADII}=root.SunpatchConfectionery;
  async function decode(record){
   const image=new Image();
   image.src=path+record.file;
   await image.decode();
   if(image.naturalWidth!==record.width||image.naturalHeight!==record.height)throw Error("Unexpected artwork size: "+record.file);
   return {...record,image};
  }
  const sprites={},scene={};
  await Promise.all([
   ...IDS.map(async id=>{
    const stages=manifest.families[id];
    if(stages?.length!==RADII.length||stages.some((item,index)=>item.stage!==index))throw Error("Missing artwork stages: "+id);
    sprites[id]=await Promise.all(stages.map(decode));
   }),
   ...Object.entries(manifest.scene).map(async ([id,record])=>{scene[id]=await decode(record);})
  ]);
  return {sprites,scene};
 }).catch(error=>{loading=null;throw error;});
}
// Inner rail extents in the supplied table. The rounded corners are traced by the artwork.
// The mapping preserves straight shot lines through the tapered tray at any viewport size.
const tray={top:.211,bottom:.728,upper:.282,lower:.43,marginTop:.137,marginBottom:.861};
const strength=tray.lower/tray.upper-1;
function project(u,v){
 const depth=1+strength*(1-v),t=v/depth,half=tray.lower/depth;
 return {x:.5+(2*u-1)*half,y:(tray.top+(tray.bottom-tray.top)*t-tray.marginTop)/(tray.marginBottom-tray.marginTop)};
}
function unproject(x,y){
 const t=(tray.marginTop+(tray.marginBottom-tray.marginTop)*y-tray.top)/(tray.bottom-tray.top);
 // Input may lie above or below the rail. Use the nearest rail's width to interpret it.
 const bounded=Math.max(0,Math.min(1,t)),v=bounded*(1+strength)/(1+bounded*strength);
 const half=tray.lower/(1+strength*(1-v));
 return {x:.5+(x-.5)/(2*half),y:v};
}
const api={path,stockIcon,load,project,unproject,tray};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchConfectioneryArt=api;
})(typeof window==="undefined"?globalThis:window);
