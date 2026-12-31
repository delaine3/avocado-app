/* The office and field notices share quotes from the business rules. */
(function(){
"use strict";
const rules=window.SunpatchSimple;
const path="/games/sunpatch-simple/sprites/";
const atlas={
 expansion:{url:path+"expansion_frames.webp",width:1280,height:832},
 estate:{url:path+"estate_frames.webp",width:1280,height:704},
 carry:{url:path+"carry_frames.webp",width:2048,height:1320},
 farm:{url:"/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",width:768,height:1024}
};
const sprites={bakery:["expansion",0,0,320,320],dairy:["expansion",320,320,320,320],coop:["expansion",640,320,320,320],
 market:["expansion",640,0,320,320],trailers:["expansion",960,320,320,320],tractor:["carry",1110,264,356,177],
 mill:["estate",0,0,320,320],sugarworks:["estate",320,0,320,320],gristmill:["estate",640,0,320,320],
 creamery:["estate",960,0,320,320],house:["farm",0,0,256,256],irrigation:["farm",256,768,256,256]};
function sprite(id){
 const [kind,x,y,w,h]=sprites[id.split(":")[0]]||sprites.bakery;
 const {url,width,height}=atlas[kind],scale=78/Math.max(w,h);
 return `<span aria-hidden="true" class="business-sprite" style="width:${w*scale}px;height:${h*scale}px;background-image:url(${url});background-size:${width*scale}px ${height*scale}px;background-position:${-x*scale}px ${-y*scale}px"></span>`;
}
function mount({onChange,onOpen}){
 let next=0;
 function tick(farm,available,items=[]){
  const journal=rules.notifications;
  if(!available||!journal||farm.dayClock<next)return;
  const urgent=journal.alert(farm,items);
  const notice=urgent||journal.digest(farm);
  if(!notice)return;
  next=farm.dayClock+rules.WORKER_DAY_MS/96;
  window.SunpatchPolish.actionFeedback({ok:true,notice:true,urgent:Boolean(urgent),message:notice.label},
   {label:urgent?"Review":"Open briefing",run:()=>onOpen(notice.tab,notice.target)});
  onChange();
 }
 return {tick,isOpen:()=>false,close(){next=0;}};
}
window.SunpatchBusinessUI={mount,sprite};
})();
