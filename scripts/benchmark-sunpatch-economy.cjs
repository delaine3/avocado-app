/* Replay the same standard-grade workload on two checkouts of Sunpatch. All
 * quantities are scripted; there is no customer-arrival or growth-time model here. */
"use strict";
const path=require("node:path");
const root=path.resolve(process.argv[2]||path.join(__dirname,".."),"public/games/sunpatch-simple");
const R=require(path.join(root,"core.js")),B=require(path.join(root,"bakery-core.js")),M=require(path.join(root,"market-core.js"));
const O=R.operations,N=R.neighborhood,P=R.production,D=R.WORKER_DAY_MS;

function fixture(stage){
 const f=R.initial();
 const index=["early","middle","late"].indexOf(stage);
 f.unlocked=[2,24,48][index];f.coins=[50,25000,250000][index];
 if(!index)return f;
 f.farmhouse=index===1?3:6;f.market.tier=index;f.bakery.level=index===1?2:5;
 f.bakery.dairyLevel=index;f.bakery.coopLevel=index;f.bakery.factories.mill.tier=index;
 f.bakery.licenses.carrotCake=true;f.logistics.tier=index;f.juicery.tier=index;
 f.carrier=4;f.ownedCarriers=[0,4];f.irrigation.fill(index===2?2:0);
 for(const field of [0,1])R.hireFieldWorker(f,field);
 for(const role of ["baker","dairy","coop","millOperator","juiceOperator","logisticsCoordinator"])B.hireStaff(f,role);
 if(index===1)return f;
 f.neighborhood.open=true;f.neighborhood.administrator={name:"Estate administrator",identity:"estate-benchmark"};
 // Opening setup is deliberately outside the measured 30 days.
 f.coins=R.WALLET_LIMIT;
 f.operations.workforce.reliefOffice=21;
 for(let i=0;i<124;i++){
  const result=O.reserveHire(f,i);
  if(!result.ok)throw Error(result.message);
 }
 for(const service of Object.keys(N.SERVICES)){
  f.neighborhood.services[service]=3;
  f.neighborhood.expansions[service]=14;
 }
 for(let i=0;i<142;i++)f.neighborhood.homes[i?"orchard:"+(i+1):"orchard"]=i%3+1;
 N.reconcile(f);
 const houses=N.builtHomes(f);
 for(const [i,{household}] of N.active(f).entries()){
  Object.assign(household,{adults:2,children:1,young:i%2,beds:2,minQuality:1,home:houses[i].id,commute:false,essentials:{},preferences:{}});
 }
 f.neighborhood.housingReviewDay=0;f.coins=750000;
 return f;
}
const days=30;
for(const stage of ["early","middle","late"]){
 const f=fixture(stage),late=stage==="late",early=stage==="early";
 f.ledger={};f.production.cash.days={};f.production.cash.recent=[];
 const residents=N.demand(f).people,initialCash=f.coins;
 const totals={revenue:0,expenses:0,wages:0,fixed:0,variable:0,capital:0,distributions:0};
 let low=f.coins;
 for(let i=0;i<days;i++){
  f.dayClock=i*D;
  R.business.tickDay(f);
  R.payFieldWorkers(f);R.payPlanters(f);R.payHauler(f);R.payRelief(f);
  M.payWorker(f);B.tickPayroll(f);O.tickRota(f);
  N.tick(f);
  R.economy?.settle(f);
  R.prosperity.tick(f);
  const inputs=early?14:late?15100:1450;
  const products=early?{carrot:14}:late?{carrot:900,carrotCake:165,celebrationCake:45,grapeJuice:260,milk:140}: {carrot:185,carrotCake:27,milk:45};
  R.recordCoins(f,-inputs,"expenses",{category:"supplies",label:"Seed, feed and ingredients"});
  for(const [id,count] of Object.entries(products)){
   const source=Object.hasOwn(B.RECIPES,id)?"bakery":"market";
   R.recordCoins(f,P.proceeds(id,{standard:count}),"revenue",{category:source,label:"Completed customer purchases",product:id,quantity:count});
  }
  if(!early){
   const batches=late?70:9;
   for(let n=0;n<batches;n++){
    O.use(f,"oven:"+(n%B.BAKERY_TIERS[f.bakery.level].slots),2);
    O.use(f,"bakery",1);O.use(f,"mill",2);O.use(f,"dairy",1);
    R.economy?.produce(f,"bakery",3);R.economy?.produce(f,"mill",4);R.economy?.produce(f,"dairy",2);
   }
   for(let trip=0;trip<(late?15:4);trip++)O.recordTrip(f,late?2800:1500,late?70:18);
   // Service equipment manually whenever the applicable administrator or supervisor cannot do so.
   for(const id of Object.keys(O.assets(f))){
    if(!R.economy?.managed(f,id)&&O.condition(f,id).condition<=60)O.service(f,id,"service");
   }
  }
  low=Math.min(low,f.coins);
  const row=f.ledger[R.ledgerDay(f)]||{};
  for(const key of Object.keys(totals))totals[key]+=row[key]||0;
 }
 console.log(JSON.stringify({stage,days,residents,initialCash,lowestDayEndCash:low,finalCash:f.coins,...totals,
  surplus:totals.revenue-totals.expenses-totals.wages,operatingSurplus:totals.revenue-totals.expenses-totals.wages+totals.capital,
  arrears:R.economy?.arrears(f)||0}));
}
