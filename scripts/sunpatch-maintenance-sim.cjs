/* Replays 20 active days through the wear rules. Columns: grade, policy, services, failures, cost, equipment-days offline. */
const path=require("node:path"),dir=path.resolve(process.argv[2]||"public/games/sunpatch-simple");
const rules=require(path.join(dir,"core.js"));require(path.join(dir,"market-core.js"));require(path.join(dir,"bakery-core.js"));
for(const grade of [0,1,2])for(const policy of ["preventive","until failure"]){
 const farm=rules.initial(),ops=rules.operations;
 Object.assign(farm,{unlocked:48,carrier:4,trailers:3,farmhouse:4,coins:1e7});
 Object.assign(farm.bakery,{level:4,dairyLevel:4,coopLevel:3});
 farm.market.tier=2;farm.irrigation[0]=3;farm.bakery.factories.mill.tier=3;farm.bakery.factories.sugarworks.tier=3;
 const profile={"oven:0":[12,2],"oven:1":[12,2],bakery:[24,1],mill:[18,2,.75],sugarworks:[12,2,.75],dairy:[26,1],coop:[28,1],market:[24,1],"irrigation:0":[21,1],house:[8,1]};
 const ids=[...Object.keys(profile),"tractor","trailers"];
 for(const id of ids)farm.operations.equipment[id]={wear:0,age:0,grade};
 let services=0,breakdowns=0,spend=0,down=0;
 for(let i=0;i<20*60;i++){
  farm.dayClock=i*15000;
  if(i%180===0)for(const id of ids){
   const site=ops.serviceInfo(farm,id);
   if(site.broken||policy==="preventive"&&site.condition<=35){spend+=site.service;ops.service(farm,id,"service");services++;}
  }
  const before=ids.map(id=>ops.condition(farm,id).broken);
  down+=before.filter(Boolean).length/60;
  const slice=i%60;
  for(const [id,[count,amount,scale]] of Object.entries(profile)){
   if(!ops.condition(farm,id).broken&&Math.floor((slice+1)*count/60)>Math.floor(slice*count/60)&& (id!=="house"||!ops.WEAR_GRACE_MS))
    ops.use(farm,id,amount,scale);
  }
  if(slice%10===0&&!ops.condition(farm,"tractor").broken)ops.recordTrip(farm,2400);
  breakdowns+=ids.filter((id,j)=>!before[j]&&ops.condition(farm,id).broken).length;
 }
 console.log(grade,policy,services,breakdowns,spend,down.toFixed(2));
}
