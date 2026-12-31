/* Public dividends and compensation. Household balances cannot be spent by the farm. */
(function(root){
"use strict";
const LIMIT=5_000_000;
const gold=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const book=()=>({tier:0,reviewDay:0,average:0,held:0,windfall:0,employeeDividends:0,residentDividends:0,
 staff:{},homes:{}});
function create(rules){
 function account(ledger,id){
  return ledger[id]??={wages:0,dividends:0};
 }
 function people(farm){
  const groups=rules.neighborhood.active(farm);
  const employees=new Set(groups.flatMap(group=>group.members.map(member=>member.id)).filter(Boolean));
  if(farm.neighborhood.administrator?.identity)employees.add(farm.neighborhood.administrator.identity);
  const homes=groups.filter(group=>!["bunk","commute"].includes(group.household.home));
  return {employees:[...employees].sort(),homes};
 }
 function split(amount,rows,ledger,key){
  const count=rows.reduce((n,row)=>n+row.weight,0);
  if(!count)return 0;
  const whole=Math.floor(amount/count),extra=amount%count;
  let index=0;
  for(const {id,weight} of rows){
   const remainder=Math.max(0,Math.min(weight,extra-index));
   account(ledger,id)[key]+=whole*weight+remainder;
   index+=weight;
  }
  return amount;
 }
 function employees(farm,amount,rows){
  const p=farm.prosperity,paid=split(amount,rows.map(id=>({id,weight:1})),p.staff,"dividends");
  p.employeeDividends+=paid;
  return paid;
 }
 function residents(farm,amount,groups){
  const p=farm.prosperity,paid=split(amount,groups.slice().sort((a,b)=>a.householdId.localeCompare(b.householdId))
   .map(({household,householdId})=>({id:householdId,weight:household.adults+household.children})),p.homes,"dividends");
  p.residentDividends+=paid;
  return paid;
 }
 function releaseTrust(farm,eligible){
  const p=farm.prosperity,{employees:staff,homes}=eligible;
  if(!p.held||(!staff.length&&!homes.length))return false;
  const workerPool=staff.length?(homes.length?Math.ceil(p.held/2):p.held):0;
  p.held-=employees(farm,workerPool,staff)+residents(farm,p.held-workerPool,homes);
  return true;
 }
 function enforce(farm){
  const excess=farm.coins-LIMIT;
  if(excess<=0)return;
  const p=farm.prosperity;
  rules.recordCoins(farm,-excess,"distributions",{category:"wealthDistribution",label:"Gold above wallet ceiling · community distribution"});
  p.held+=excess;p.windfall+=excess;
  releaseTrust(farm,people(farm));
 }
 function wage(farm,id,amount){
  if(id&&amount>0)account(farm.prosperity.staff,id).wages+=amount;
 }
 function pension(farm,id,amount){
  const balance=account(farm.prosperity.staff,id);
  const key=balance.retired?"retirement":"pension";
  balance[key]=(balance[key]||0)+amount;
 }
 function releasePension(farm,id){
  const balance=account(farm.prosperity.staff,id);
  balance.retired=true;
  balance.retirement=(balance.retirement||0)+(balance.pension||0);
  balance.pension=0;
 }
 const supplement=farm=>[0,.18,.35,.60,1][farm.prosperity?.tier||0];
 function tick(farm){
  const p=farm.prosperity,today=rules.dayNumber(farm.dayClock);
  if(p.reviewDay===today)return false;
  const previous=farm.ledger["day-"+(today-1)],history=[];
  for(let day=Math.max(1,today-7);day<today;day++){
   const row=farm.ledger["day-"+day];
   if(row)history.push(row);
  }
  const prior=p.reviewDay;
  p.reviewDay=today;
  const eligible=people(farm);
  releaseTrust(farm,eligible);
  for(const group of eligible.homes){
   const balance=account(p.homes,group.householdId),view=householdFinances(farm,group);
   const residents=group.household.adults+group.household.children;
   const livingCost=view.rent+8*residents,support=rules.regional?.livingSupport(farm,residents)||0;
   const paid=Math.min(view.savings,livingCost-support);
   balance.living=(balance.living||0)+paid;
   if(support)farm.regional.livingSavings+=Math.min(view.savings,livingCost)-paid;
  }
  const margin=row=>row.revenue-row.expenses-row.wages;
  const payroll=rules.operations.payrollForecast(farm);
  if(history.length>=3){
   p.average=Math.max(0,Math.floor(history.reduce((n,row)=>n+margin(row),0)/history.length));
   const level=[1,2,4,8].filter(ratio=>{
    const target=ratio*Math.max(300,payroll);
    return p.average>=target&&history.filter(row=>margin(row)>=target).length>=3;
   }).length;
   // Earned pay bands survive an investment or a temporary downturn.
   p.tier=Math.max(p.tier,level);
  }
  if(!previous||history.filter(row=>margin(row)>0).length<3||p.average<=0||!prior)return true;
  const loanDue=farm.business.loans.filter(loan=>loan.overdue||loan.due<=today+1).reduce((n,loan)=>n+Math.min(loan.balance,loan.payment),0);
  const civic=rules.neighborhood.fundingPlan(farm).total;
  const available=Math.max(0,farm.coins-rules.seedReserve(farm)-2*payroll-loanDue-civic);
  if(!available||Object.keys(farm.neighborhood.unfunded).length)return true;
  const profit=Math.min(Math.max(0,margin(previous)),p.average);
  const workers=employees(farm,Math.min(available,Math.floor(profit*.12)),eligible.employees);
  const households=residents(farm,Math.min(available-workers,Math.floor(profit*.06)),eligible.homes);
  if(workers)rules.recordCoins(farm,-workers,"distributions",{category:"employeeDividend",label:"Employee collective dividend · 12% of eligible profit"});
  if(households)rules.recordCoins(farm,-households,"distributions",{category:"residentDividend",label:"Willow Lane resident dividend · 6% of eligible profit"});
  return true;
 }
 function normalize(raw,today){
  const result=book();
  for(const key of ["average","held","windfall","employeeDividends","residentDividends"])result[key]=gold(raw?.[key]);
  result.tier=Math.min(4,gold(raw?.tier));result.reviewDay=Math.min(today,gold(raw?.reviewDay));
  for(const kind of ["staff","homes"])for(const [id,row] of Object.entries(raw?.[kind]||{})){
   if(!/^[a-z0-9:_-]{1,170}$/i.test(id)||Object.hasOwn(Object.prototype,id))continue;
   result[kind][id]={wages:gold(row?.wages),dividends:gold(row?.dividends),...(kind==="homes"?{living:gold(row?.living)}:{
    ...(row?.retired===true?{retired:true}:{}),...(gold(row?.pension)?{pension:gold(row.pension)}:{}),...(gold(row?.retirement)?{retirement:gold(row.retirement)}:{})})};
  }
  return result;
 }
 function householdFinances(farm,group){
  const p=farm.prosperity,home=rules.neighborhood.homeInfo(farm,group.household.home);
  const accumulated=group.members.reduce((sum,member)=>sum+(p.staff[member.id]?.wages||0)+(p.staff[member.id]?.dividends||0)+(p.staff[member.id]?.retirement||0),0)+
   (p.homes[group.householdId]?.dividends||0);
  const income=group.members.reduce((sum,{row})=>sum+rules.operations.housingCompensation(farm,row.key,row.spec.dailyWage),0);
  const rent=home?.rent||0,savings=Math.max(0,accumulated-(p.homes[group.householdId]?.living||0));
  return {income,rent,affordable:rent<=income*.35,savings};
 }
 function household(farm,group){
  const food=Boolean(farm.regional?.served&&farm.regional.served>=farm.regional.population)||rules.neighborhood.serviceInfo(farm,"shops").available||Object.values(farm.grocery.stock).some(n=>n>0);
  const transport=farm.transit?.fleet.some(bus=>bus.condition>=18)&&Boolean(rules.transit.drivers(farm));
  const services=["utilities","school","health","park","safety"].filter(id=>rules.neighborhood.serviceInfo(farm,id).available).length;
  return {...householdFinances(farm,group),services,food:Boolean(food),transport:Boolean(transport)};
 }
 return {enforce,wage,pension,releasePension,supplement,tick,normalize,household};
}
const api={LIMIT,initial:book,create};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchProsperity=api;
})(typeof globalThis==="undefined"?this:globalThis);
