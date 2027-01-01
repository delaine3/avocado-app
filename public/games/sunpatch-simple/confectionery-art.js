(function(root){
"use strict";
const path="/games/sunpatch-simple/sprites/confectionery-v3/";
const stockFiles={
 "turkishDelight": "sprites/turkishDelight/stage-02-pistachio-stack.webp",
 "whiteChocolate": "sprites/whiteChocolate/stage-02-bar.webp",
 "caramel": "sprites/caramel/stage-02-salted-caramel-pair.webp",
 "strawberryJam": "sprites/strawberryJam/stage-02-jar-rustic.png",
 "blueberryJam": "sprites/blueberryJam/stage-02-jar-rustic.png",
 "marshmallow": "sprites/marshmallow/stage-02-twist.webp",
 "fruitGummies": "approved/fruit-gummy-assortment.webp",
 "truffles": "sprites/truffles/stage-02-decorated-truffle.webp",
 "chocolate": "approved/chocolate-box.webp"
};
const spriteFile=file=>file+(file.startsWith("sprites/peachSweets/")?"?v=2":"");
const stockIcon=id=>{
 const product=root.SunpatchConfectionery?.PRODUCTS[id];
 if(product&&!product.file&&!Object.hasOwn(stockFiles,id))return path+"../grocery/retail/"+id+".webp";
 const file=product?.file;
 return file?path+spriteFile(file):Object.hasOwn(stockFiles,id)?path+stockFiles[id]:"";
};
const stockFallback=id=>id==="fruitGummies"?path+"sprites/fruitGummies/stage-02-fruit-assortment.webp":stockIcon(id);
let preparing,revision=0;
function prepare(){
 return preparing??=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
   const response=await fetch(path+"manifest.json?v=retail-3",{signal:controller.signal});
   if(!response.ok)throw Error("Confectionery artwork manifest unavailable");
   const manifest=await response.json(),{IDS,RADII}=root.SunpatchConfectionery;
   const record=item=>({...item,file:spriteFile(item.file)+(item.displayScale?"?v=3":""),image:null,status:"idle",promise:null});
   const sprites={},scene={};
   for(const id of IDS){
    const stages=manifest.families[id];
    if(stages?.length!==RADII.length||stages.some((item,index)=>item.stage!==index))throw Error("Missing artwork stages: "+id);
    sprites[id]=stages.map(record);
   }
   for(const [id,item] of Object.entries(manifest.scene))scene[id]=record(item);
   if(!scene.table||!scene.background)throw Error("Missing confectionery scene");
   return {sprites,scene};
  }finally{clearTimeout(timer);}
 })().catch(error=>{preparing=null;throw error;});
}
// Browser load events are sufficient for drawing. Do not gate gameplay on image.decode(),
// which may remain pending on some devices. Each image is independently recoverable.
function request(record){
 if(record.promise)return record.promise;
 const image=record.image=new Image();
 record.status="loading";
 record.promise=new Promise(resolve=>{
  let settled=false;
  const finish=ok=>{
   if(settled)return;
   settled=true;clearTimeout(timer);image.onload=null;image.onerror=null;
   record.status=ok?"ready":"error";revision++;resolve(ok);
  };
  const timer=setTimeout(()=>finish(false),15000);
  image.onload=()=>finish(image.naturalWidth===record.width&&image.naturalHeight===record.height);
  image.onerror=()=>finish(false);
  image.src=path+record.file;
 });
 return record.promise;
}
function records(assets){return [...Object.values(assets.scene),...Object.values(assets.sprites).flat()];}
function retry(assets){
 for(const record of records(assets))if(record.status==="error"){
  record.status="idle";record.image=null;record.promise=null;
 }
 revision++;
}
function failed(assets){return records(assets).some(record=>record.status==="error");}
// Full loading remains available for asset verification; the interactive room uses prepare().
async function load(){
 const assets=await prepare();
 const results=await Promise.all(records(assets).map(request));
 if(results.some(ok=>!ok))throw Error("One or more confectionery images could not load");
 return assets;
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

// Reserve space above the back rail for tall packages, including merge animations.
// The tray itself keeps its original perspective and aspect ratio.
const HEADROOM=.20;
function canvasProject(u,v){
 const p=project(u,v);
 return {x:p.x,y:HEADROOM+(1-HEADROOM)*p.y};
}
function canvasUnproject(x,y){return unproject(x,(y-HEADROOM)/(1-HEADROOM));}
function spriteGeometry(data,x,y,r,width,height,pop=0,loaded=true,aspect=1){
 const p=canvasProject(x,y+r*.38/aspect),left=canvasProject(x-r,y),right=canvasProject(x+r,y);
 const diameter=(right.x-left.x)*width*(1.12+pop),cx=p.x*width,cy=p.y*height;
 if(!loaded){
  const radius=Math.max(3,diameter*.43);
  return {x:cx-radius,y:cy-2*radius,width:2*radius,height:2*radius,radius};
 }
 const contentW=data.contentWidth??data.width,contentH=data.contentHeight??data.height;
 const anchor=Array.isArray(data.contactAnchor)&&data.contactAnchor.length>=2?data.contactAnchor:[.5,.88];
 const nominalScale=diameter*(data.displayScale||1)/Math.max(contentW,contentH);
 const room=(space,extent)=>extent>0?Math.max(0,space)/extent:Infinity;
 const fitScale=Math.min(
  room(cx,data.width*anchor[0]),
  room(width-cx,data.width*(1-anchor[0])),
  room(cy,data.height*anchor[1]),
  room(height-cy,data.height*(1-anchor[1]))
 );
 const scale=Math.min(nominalScale,fitScale*.9999),w=data.width*scale,h=data.height*scale;
 const rect={x:cx-w*anchor[0],y:cy-h*anchor[1],width:w,height:h};
 // Exclude the approximate transparent margin from the primary tap target.
 const insetX=Math.max(0,(data.width-contentW)*scale/2),insetY=Math.max(0,(data.height-contentH)*scale/2);
 return {...rect,hit:{x:rect.x+insetX,y:rect.y+insetY,width:w-2*insetX,height:h-2*insetY}};
}
function pickSprite(hits,x,y,padding=8){
 const contains=(r,pad)=>x>=r.x-pad&&x<=r.x+r.width+pad&&y>=r.y-pad&&y<=r.y+r.height+pad;
 // Drawn back-to-front: first select the visible foreground object, then allow a forgiving edge tap.
 const front=[...hits].reverse();
 return (front.find(entry=>contains(entry.rect.hit||entry.rect,0))||front.find(entry=>contains(entry.rect.hit||entry.rect,padding)))?.id??null;
}
const api={HEADROOM,canvasProject,canvasUnproject,spriteGeometry,pickSprite,path,stockIcon,stockFallback,load,prepare,request,retry,failed,revision:()=>revision,project,unproject,tray};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchConfectioneryArt=api;
})(typeof window==="undefined"?globalThis:window);
