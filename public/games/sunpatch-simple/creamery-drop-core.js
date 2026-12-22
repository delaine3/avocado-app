/* Circle rigid-body simulation. Deterministic drops, gravity, contacts and merges. */
(function(root){
"use strict";
const C=root.SunpatchCreameryCatalog||(typeof require==="function"?require("./creamery-catalog"):null);
const W=360,H=530,LINE=86,R=[16,21,27,34,42,51,62,73,85],DT=1/120,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const validCollection=id=>Object.hasOwn(C.collections,id);
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
function create(collection,mode="endless",seed=1234567){
 if(!validCollection(collection))return null;
 const s={collection,mode:mode==="orders"?"orders":"endless",seed:seed>>>0,bodies:[],next:0,serial:1,drops:0,score:0,merges:0,produced:0,rewards:{},newRecipes:[],held:0,best:0,discovered:[],status:"playing",cooldown:0,overflow:0,events:[],goal:mode==="orders"?3:0,limit:40};
 s.next=Math.floor(random(s)*3);return s;
}
function drop(s,x){
 if(!s||s.status!=="playing"||s.cooldown>0||!Number.isFinite(x)||s.bodies.length>=100||s.mode==="orders"&&s.drops>=s.limit)return false;
 const tier=s.next,r=R[tier];s.bodies.push({id:s.serial++,tier,x:clamp(x,r,W-r),y:36,vx:0,vy:20,a:0,spin:0});
 s.drops++;s.next=Math.floor(random(s)*3);s.cooldown=.30;return true;
}
function merge(s,a,b){
 const tier=Math.min(a.tier+1,R.length-1);
 const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
 s.bodies=s.bodies.filter(p=>p.id!==a.id&&p.id!==b.id);
 // At the highest tier, the merge clears both pieces and earns that tier's reward.
 if(tier>a.tier){
  s.bodies.push({id:s.serial++,tier,x,y,vx:(a.vx+b.vx)*.35,
   vy:Math.min(-36,(a.vy+b.vy)*.3),a:(a.a+b.a)/2,spin:(a.spin+b.spin)*.3});
 }
 s.merges++;
 s.best=Math.max(s.best,tier);
 if(!s.discovered.includes(tier))s.discovered.push(tier);
 const points=(tier+1)*(tier+1)*10;
 s.score+=points;
 s.events.push({x,y,tier,points});
}
function step(s,seconds){
 if(!s||s.status!=="playing"||!Number.isFinite(seconds)||seconds<=0)return;
 const cfg=C.collections[s.collection];let remaining=Math.min(.15,seconds);
 while(remaining>1e-7&&s.status==="playing"){
  const dt=Math.min(DT,remaining);remaining-=dt;s.cooldown=Math.max(0,s.cooldown-dt);
  for(const b of s.bodies){
   const r=R[b.tier];b.vy=Math.min(1400,b.vy+3500*dt);b.vx*=Math.pow(.995,dt*120);b.x+=b.vx*dt;b.y+=b.vy*dt;b.a+=b.spin*dt;b.spin*=Math.pow(.99,dt*120);
   if(b.x<r||b.x>W-r){b.x=clamp(b.x,r,W-r);b.vx*=-cfg.bounce;b.spin=b.vy*.009;}
   if(b.y>H-r){b.y=H-r;b.vy=Math.abs(b.vy)<25?0:-Math.abs(b.vy)*cfg.bounce;b.vx*=cfg.friction;b.spin=b.vx/r;}
  }
  // Solve contacts repeatedly; at most one merge per pass, then use fresh bodies.
  for(let pass=0;pass<5;pass++){
   let fused=false;
   outer:for(let i=0;i<s.bodies.length;i++)for(let j=i+1;j<s.bodies.length;j++){
    const a=s.bodies[i],b=s.bodies[j],dx=b.x-a.x,dy=b.y-a.y,min=R[a.tier]+R[b.tier],d=Math.hypot(dx,dy);
    if(d>=min)continue;
    if(a.tier===b.tier){merge(s,a,b);fused=true;break outer;}
    const nx=d>1e-5?dx/d:1,ny=d>1e-5?dy/d:0;
    const ia=1/(R[a.tier]**2),ib=1/(R[b.tier]**2),sum=ia+ib,over=min-d;
    a.x-=nx*over*ia/sum;a.y-=ny*over*ia/sum;b.x+=nx*over*ib/sum;b.y+=ny*over*ib/sum;
    const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
    if(vn<0){const impulse=-(1+cfg.bounce)*vn/sum;a.vx-=impulse*nx*ia;a.vy-=impulse*ny*ia;b.vx+=impulse*nx*ib;b.vy+=impulse*ny*ib;}
    a.spin+=(b.vx-a.vx)*.0005;b.spin+=(a.vx-b.vx)*.0005;
   }
   for(const b of s.bodies){const r=R[b.tier];b.x=clamp(b.x,r,W-r);b.y=Math.min(H-r,b.y);}
   if(fused)s.cooldown=Math.max(s.cooldown,.18);
  }
  const danger=s.cooldown<=0&&s.bodies.some(b=>b.y-R[b.tier]<LINE&&Math.abs(b.vy)<55);
  s.overflow=danger?s.overflow+dt:0;
  if(s.overflow>1.1||s.bodies.length>=100)s.status="overflow";
  if(s.mode==="orders"&&s.best>=s.goal)s.status="won";
  else if(s.mode==="orders"&&s.drops>=s.limit&&s.cooldown<=0&&!s.bodies.some(b=>Math.abs(b.vy)>60))s.status="ended";
 }
}
function normalize(raw){
 if(!raw||!validCollection(raw.collection)||!["playing","overflow","won","ended"].includes(raw.status)||!Array.isArray(raw.bodies)||raw.bodies.length>100)return null;
 const s=create(raw.collection,raw.mode,raw.seed),int=(v,a,b,f)=>Number.isSafeInteger(v)&&v>=a&&v<=b?v:f,num=(v,a,b)=>Number.isFinite(v)?clamp(v,a,b):0;
 s.seed=int(raw.seed,0,4294967295,s.seed);s.status=raw.status;s.next=int(raw.next,0,2,0);s.drops=int(raw.drops,0,1e6,0);s.score=int(raw.score,0,1e9,0);s.merges=int(raw.merges,0,s.drops,0);s.best=int(raw.best,0,8,0);
 s.produced=int(raw.produced,0,s.merges*10,0);s.held=int(raw.held,0,s.produced,0);
 const products=C.collections[s.collection].products;
 s.newRecipes=products.filter(p=>Array.isArray(raw.newRecipes)&&raw.newRecipes.includes(p.id)).map(p=>p.id);
 let remaining=s.produced;
 for(const {id} of products){
  for(const location of ["pantry","market","holding"]){
   const count=int(raw.rewards?.[id]?.[location],1,remaining,0);
   if(count){(s.rewards[id]??={})[location]=count;remaining-=count;}
  }
 }
 const seen=new Set();s.bodies=raw.bodies.flatMap(b=>{
  const id=int(b?.id,1,1e8,0),tier=int(b?.tier,0,8,-1);if(!id||tier<0||seen.has(id))return [];seen.add(id);
  return [{id,tier,x:num(b.x,R[tier],W-R[tier]),y:num(b.y,0,H-R[tier]),vx:num(b.vx,-1500,1500),vy:num(b.vy,-1600,1600),a:num(b.a,-1e6,1e6),spin:num(b.spin,-100,100)}];
 });
 s.serial=Math.max(1,...s.bodies.map(b=>b.id+1),int(raw.serial,1,1e8,1));s.discovered=[...new Set((Array.isArray(raw.discovered)?raw.discovered:[]).filter(t=>Number.isInteger(t)&&t>=1&&t<=s.best))];s.cooldown=num(raw.cooldown,0,1);s.overflow=num(raw.overflow,0,1.2);return s;
}
function choices(s){if(!s||!s.merges)return [];return C.collections[s.collection].products.slice(0,s.best+1);}
// A successful merge earns production; continued play earns more paid batches.
function batchCapacity(s){return s?.merges>0?Math.min(8,1+Math.floor(s.merges/3)+(s.status==="won"?1:0)):0;}
const api={W,H,LINE,R,create,drop,step,normalize,choices,batchCapacity};
if(typeof module==="object"&&module.exports)module.exports=api;root.SunpatchCreameryDrop=api;
})(typeof window!=="undefined"?window:globalThis);
