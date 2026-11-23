const test=require("node:test");
const assert=require("node:assert/strict");
const farm=require("../public/games/sunpatch-v2/core.js");

test("old farm saves keep crops, coins and workers",()=>{
 const original=farm.initialState();
 original.day=11;original.coins=7;original.seeds.carrot=0;
 original.plots[3]={type:"tomato",growth:2,watered:true};
 original.hires.water=true;original.staffPaused.water=true;
 const state=farm.normalize(original);
 assert.equal(state.day,11);assert.equal(state.coins,7);
 assert.deepEqual(state.plots[3],original.plots[3]);
 assert.equal(state.plots.length,24);
 assert.equal(state.hires.water,true);
 assert.equal(state.staffPaused.water,true);
});

test("starter supplies and recovery prevent permanent softlock",()=>{
 const state=farm.normalize({day:9,coins:0,seeds:{carrot:0,tomato:0,pumpkin:0},
 basket:{carrot:0,tomato:0,pumpkin:0},plots:Array(12).fill(null),rescueUsed:true});
 assert.equal(farm.grantEmergencySeeds(state),true);
 assert.equal(state.seeds.carrot,2);
 assert.equal(farm.grantEmergencySeeds(state),false);
});

test("one seed can be bought with available coins",()=>{
 const state=farm.initialState();state.coins=7;state.seeds.carrot=0;
 assert.equal(farm.buySeed(state,"carrot",1).ok,true);
 assert.equal(state.coins,3);assert.equal(state.seeds.carrot,1);
 assert.equal(farm.buySeed(state,"pumpkin",1).ok,false);
});

test("plant, water, grow, harvest and sell is playable",()=>{
 const state=farm.initialState();
 assert.equal(farm.action(state,0,"carrot").ok,true);
 assert.equal(farm.action(state,0,"water").ok,true);
 assert.equal(farm.nextDay(state,false).ok,true);
 assert.equal(state.plots[0].growth,1);
 assert.equal(farm.action(state,0,"water").ok,true);
 farm.nextDay(state,false);
 assert.equal(farm.action(state,0,"harvest").ok,true);
 assert.equal(state.plots[0],null);
 assert.equal(state.basket.carrot,1);
 const before=state.coins;
 assert.equal(farm.sell(state).ok,true);
 assert.equal(state.coins,before+12);
});

test("watered crop does not grow after an unwatered day",()=>{
 const s=farm.initialState();
 farm.action(s,0,"tomato");farm.nextDay(s,false);
 assert.equal(s.plots[0].growth,0);
 farm.action(s,0,"water");farm.nextDay(s,false);
 assert.equal(s.plots[0].growth,1);
 farm.nextDay(s,false);
 assert.equal(s.plots[0].growth,1);
});

test("all directional poses are independent of camera position",()=>{
 assert.equal(farm.facing(0,-100),"back");
 assert.equal(farm.facing(0,100),"front");
 assert.equal(farm.facing(-100,0),"side");
 assert.equal(farm.facing(100,0),"side");
 assert.equal(farm.facing(0,0,"back"),"back");
});

test("hired workers get paid and stop costing coins when paused",()=>{
 const s=farm.initialState();s.coins=400;
 assert.equal(farm.hire(s,"water").ok,true);
 const before=s.coins;farm.nextDay(s,false);
 assert.equal(s.coins,before-5);
 assert.equal(farm.toggleWorker(s,"water").ok,true);
 const pausedCoins=s.coins;farm.nextDay(s,false);
 assert.equal(s.coins,pausedCoins);
});

test("three land upgrades unlock 24 beds",()=>{
 const s=farm.initialState();s.coins=2000;
 for(let i=0;i<3;i++)assert.equal(farm.expand(s).ok,true);
 assert.equal(farm.limit(s),24);
 assert.equal(s.coins,570);
 assert.equal(farm.expand(s).ok,false);
});

test("navigation finds a walkable approach to all 24 beds",()=>{
 const spots=[];
 for(let row=0;row<3;row++)for(let col=0;col<4;col++)spots.push({x:399+col*190,y:507+row*142});
 for(let col=0;col<4;col++)spots.push({x:399+col*190,y:363});
 for(let col=0;col<4;col++)spots.push({x:399+col*190,y:936});
 for(let row=0;row<4;row++)spots.push({x:1180,y:498+row*139});
 const trees=[[85,250,.92],[210,190,1.1],[470,200,1],[607,190,1.05],
 [772,182,1.15],[905,188,1.05],[1050,145,1.16],[1290,230,1.05],
 [100,940,1.12],[220,1025,1.08],[1310,980,.98],[1320,700,1.05]]
 .map(([x,y,s])=>({x,y,r:24*s}));
 const blocked=(x,y)=>{
   if(x<32||x>1368||y<82||y>1050)return true;
   if(spots.some(p=>Math.abs(x-p.x)<67&&Math.abs(y-p.y)<35))return true;
   if(x>145&&x<425&&y>316&&y<397)return true;
   if(x>990&&x<1258&&y>333&&y<428)return true;
   if(Math.hypot(x-160,(y-727)*1.1)<102)return true;
   return trees.some(p=>Math.hypot(x-p.x,y-p.y)<p.r);
 };
 for(const [i,p] of spots.entries()){
   const sides=[
    {x:p.x,y:p.y+77},{x:p.x-108,y:p.y+18},{x:p.x+108,y:p.y+18},
    {x:p.x,y:p.y-79},{x:p.x-105,y:p.y-61},{x:p.x+105,y:p.y-61}
   ];
   const reachable=sides.some(candidate=>
     !blocked(candidate.x,candidate.y)&&
     !!farm.searchPath({x:686,y:903},candidate,blocked,{step:26,width:1400,height:1090}));
   assert.equal(reachable,true,"Unreachable bed "+(i+1));
 }
});


test("path smoothing never clips the edge of a farm bed",()=>{
 const coords=[];
 for(let row=0;row<3;row++)for(let col=0;col<4;col++)coords.push({x:399+col*190,y:507+row*142});
 for(let col=0;col<4;col++)coords.push({x:399+col*190,y:363});
 for(let col=0;col<4;col++)coords.push({x:399+col*190,y:936});
 for(let row=0;row<4;row++)coords.push({x:1180,y:498+row*139});
 const trees=[[85,250,.92],[210,190,1.1],[470,200,1],[607,190,1.05],
 [772,182,1.15],[905,188,1.05],[1050,145,1.16],[1290,230,1.05],
 [100,940,1.12],[220,1025,1.08],[1310,980,.98],[1320,700,1.05]]
 .map(([x,y,s])=>({x,y,r:24*s}));
 const blocked=(x,y)=>x<32||x>1368||y<82||y>1050||
   coords.some(p=>Math.abs(x-p.x)<67&&Math.abs(y-p.y)<35)||
   (x>145&&x<425&&y>316&&y<397)||
   (x>990&&x<1258&&y>333&&y<428)||
   Math.hypot(x-160,(y-727)*1.1)<102||
   trees.some(t=>Math.hypot(x-t.x,y-t.y)<t.r);
 const start={x:1180,y:575},target={x:694,y:875};
 const path=farm.searchPath(start,target,blocked,{step:26,width:1400,height:1090});
 assert.equal(!!path,true);
 let previous=start;
 for(const point of path){
   const steps=Math.max(1,Math.ceil(Math.hypot(point.x-previous.x,point.y-previous.y)/2));
   for(let i=0;i<=steps;i++){
     const t=i/steps;
     assert.equal(blocked(previous.x+(point.x-previous.x)*t,
       previous.y+(point.y-previous.y)*t),false,"Walking through a bed or obstacle");
   }
   previous=point;
 }
 assert.equal(Math.hypot(previous.x-target.x,previous.y-target.y)<2,true);
});
