/* Dairy conveyor: fixed-step simulation, independent of rendering and inventory. */
(function(root){
"use strict";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),NOZZLE=.52,WINDOW=.065,SPACING=.24;
const capacities=[1,1.12,1.25,1.36];
function config(level=1,animals=1,expansions=0){
 const difficulty=clamp(Math.floor(level)+Math.floor(expansions/2),1,8);
 return {difficulty,total:clamp(5+Math.ceil(animals/2),6,15),speed:.135+(difficulty-1)*.014,types:Math.min(4,difficulty)};
}
function create(settings){return {settings:{...settings},bottles:[],spawned:0,total:0,perfect:0,good:0,missed:0,combo:0,bestCombo:0,points:0,done:false,events:[],elapsed:0,flowing:false,spilling:false};}
function classify(b){return b.fill>=.86&&b.fill<=.98?"perfect":b.fill>=.65&&b.fill<=1?"good":b.fill>1?"spill":"miss";}
function finish(s,b){
 b.result=classify(b);s.total++;
 if(b.result==="perfect"){s.perfect++;s.combo++;s.bestCombo=Math.max(s.bestCombo,s.combo);s.points+=100+Math.min(10,s.combo-1)*20;}
 else{s.combo=0;if(b.result==="good"){s.good++;s.points+=40;}else s.missed++;}
 s.events.push({result:b.result,x:b.x,combo:s.combo});
}
function step(s,seconds,holding){
 if(s.done||!Number.isFinite(seconds)||seconds<=0)return s;
 let remaining=Math.min(seconds,.25);
 while(remaining>1e-8&&!s.done){
  const dt=Math.min(1/120,remaining);remaining-=dt;s.elapsed+=dt;
  if(s.spawned<s.settings.total&&(!s.bottles.length||s.bottles.at(-1).x>=SPACING-.10)){
   const id=s.spawned++,type=(id*7+Math.floor(id/3))%s.settings.types;
   s.bottles.push({id,x:-.10,type,capacity:capacities[type],fill:0,result:null});
  }
  s.flowing=Boolean(holding);s.spilling=false;let target=null;
  for(const b of s.bottles){
   b.x+=s.settings.speed*dt;
   if(!b.result&&Math.abs(b.x-NOZZLE)<=WINDOW)target=b;
   if(!b.result&&b.x>NOZZLE+WINDOW)finish(s,b);
  }
  if(holding&&target){target.fill=clamp(target.fill+s.settings.speed/(WINDOW*1.34*target.capacity)*dt,0,1.25);s.spilling=target.fill>1;}
  else if(holding)s.spilling=true;
  s.bottles=s.bottles.filter(b=>b.x<1.16);
  if(s.total===s.settings.total){s.done=true;s.flowing=false;s.spilling=false;}
 }
 return s;
}
// Completed-round outcomes must account for every container. Quantities remain whole farm units.
function validScore(score,expected){
 return Number.isSafeInteger(expected)&&expected>0&&score?.done===true&&score.total===expected&&
  ["perfect","good","missed"].every(key=>Number.isSafeInteger(score[key])&&score[key]>=0&&score[key]<=expected)&&
  score.perfect+score.good+score.missed===expected;
}
function recovered(quantity,score,expected){
 if(!Number.isSafeInteger(quantity)||quantity<=0||!validScore(score,expected))return 0;
 const weighted=4*score.perfect+3*score.good;
 return weighted?Math.min(quantity,Math.max(1,Math.floor(quantity*weighted/(4*expected)))):0;
}
function bonus(quantity,score,expected){
 if(!validScore(score,expected))return 0;
 if(!Number.isSafeInteger(quantity)||quantity<=0)return 0;
 return Math.min(quantity,Math.floor(quantity*(4*score.perfect+score.good)/(4*expected)));
}
const api={NOZZLE,WINDOW,config,create,step,classify,validScore,recovered,bonus};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchMilkRun=api;
})(typeof window!=="undefined"?window:globalThis);
