/* Commercial decisions and liabilities share the farm clock and cash ledger. */
(function(root){
"use strict";
const version=16;
const REPORT_LIMIT=32;
const INCIDENT_THRESHOLD=1000;
const ESTATE_RISK_THRESHOLD=900, ESTATE_COOLDOWN_DAYS=5;
const TYPES={
 haul:{department:"Transport",course:"Equipment handling",issue:"A loaded estate tractor suffered cargo-body damage during delivery.",policy:"vehicle",floor:0,rate:4},
 commercial:{department:"Commercial",course:"Product handling",issue:"A commercial buyer made a substantial product-handling claim.",policy:"liability",floor:0,rate:4},
 market:{department:"Market",course:"Order accuracy",issue:"A customer reported a missing quantity.",policy:"liability",floor:60,rate:5},
 counter:{department:"Bakery",course:"Customer service",issue:"A bakery order was packed incorrectly.",policy:"liability",floor:90,rate:5},
 baker:{department:"Bakery",course:"Food safety & allergens",issue:"A batch required a safety review after a handling error.",policy:"liability",floor:125,rate:4},
 processor:{department:"Workshop",course:"Machinery operation",issue:"An incorrect machine setting caused rework.",policy:"equipment",floor:110,rate:5},
 dairy:{department:"Dairy",course:"Animal care",issue:"A feed mix was mismeasured and had to be replaced.",policy:"equipment",floor:55,rate:4},
 coop:{department:"Coop",course:"Animal care",issue:"Eggs were damaged during collection.",policy:"equipment",floor:45,rate:4},
 hauler:{department:"Transport",course:"Equipment handling",issue:"A crate was damaged during loading.",policy:"vehicle",floor:90,rate:5},
 driver:{department:"Transport",course:"Tractor operation",issue:"A contracted delivery arrived with damaged produce.",policy:"vehicle",floor:130,rate:4},
 planter:{department:"Fields",course:"Crop handling",issue:"A seed tray was damaged and needed replacing.",policy:"",floor:35,rate:4},
 field:{department:"Fields",course:"Crop handling",issue:"Produce was bruised during harvest.",policy:"",floor:40,rate:4}
};
const POLICIES={
 liability:{name:"Customer and product liability",premium:185,deductible:180,limit:2400},
 equipment:{name:"Equipment accident cover",premium:145,deductible:120,limit:1500},
 vehicle:{name:"Vehicle and cargo cover",premium:125,deductible:100,limit:1100},
 "estate-liability":{name:"Estate liability",family:"liability",premium:320,deductible:400,limit:10000,beds:36},
 "estate-equipment":{name:"Estate equipment accidents",family:"equipment",premium:260,deductible:350,limit:8500,beds:30},
 "estate-vehicle":{name:"Estate vehicle and cargo",family:"vehicle",premium:235,deductible:300,limit:9000,beds:30}
};
const CATEGORIES=["maintenance","incidents","premiums","repayments","claims","finance","assetSales"];
const SERVICE={
 chocolateFactory:["Roaster and tempering drive","Chocolate production stops.","Queued batches resume after repair."],
 tractor:["Engine wear","The farm switches to the best usable transport you own.","The tractor stays unavailable until repair."],
 wheelbarrow:["Wheel bearings","The farm switches to a basket.","The wheelbarrow stays unavailable until repair."],
 trailers:["Wagon bearings","Towing slows down as the bearings deteriorate.","Wagons stay attached and usable."],
 bakery:["Mixer and oven fixtures","All bakery batches take longer.","The kitchen stays open."],
 mill:["Mill drive and bearings","Grain processing stops.","Queued flour and cornmeal resume after repair."],
 creamery:["Creamery drive","Butter and cream processing stop.","Queued batches resume after repair."],
 sugarworks:["Sugarworks drive","Sugar processing stops.","Queued batches resume after repair."],
 dairy:["Milking and cooling equipment","Staffed care and fast manual milking pause.","Hand feeding and collection remain available."],
 coop:["Feeders and nesting equipment","Staffed care pauses and manual batches take longer.","Manual feeding and collection remain available."],
 market:["Counter and storage fittings","Staff take longer to serve orders.","Manual sales continue."],
 house:["Training room and bunks","Training sessions take longer.","Bunk capacity remains available."],
 oven:["Oven heating element","This oven becomes unavailable for new batches.","Other ovens remain usable until this one is repaired."],
 irrigation:["Water lines and pump","The field loses its irrigation bonus.","Hand watering continues until repair."]
};
const number=(value,max)=>Number.isSafeInteger(value)&&value>0?Math.min(value,max):0;
const validKey=key=>/^(?:[a-zA-Z-]+(?::[a-zA-Z0-9-]+)?)$/.test(key);
const ok=message=>({ok:true,message});
const fail=message=>({ok:false,message});
function initial(){
 return {alerts:{},suspended:{},courses:{},exposure:{},reports:[],nextReport:1,lastIncident:0,lastSevere:0,estateExposure:{},
  policies:{},loans:[],relationships:0,repayments:0,missed:0,settlements:0,days:{}};
}
function create(rules){
 const ops=()=>rules.operations;
 const day=farm=>rules.dayNumber(farm.dayClock);
 const canPay=(farm,amount)=>farm.coins>=amount+rules.seedReserve(farm);
 function normalize(raw,farm){
  const state=initial();
  if(!raw||typeof raw!=="object")return state;
  for(const key of ["relationships","repayments","missed","settlements","lastIncident","lastSevere"])state[key]=number(raw[key],1000000);
  for(const id of Object.keys(ops().assets(farm))){
   if(raw.suspended?.[id]===true)state.suspended[id]=true;
   const notice=raw.alerts?.[id];
   if(notice)state.alerts[id]={stage:number(notice.stage,4),remindAt:number(notice.remindAt,1e12)};
  }
  const workers=new Set(ops().roster(farm).filter(row=>row.worker.hired).map(row=>row.key));
  for(const key of workers){
   const course=raw.courses?.[key];
   if(course){
    const until=number(course.until,1e12),level=number(course.level,2),target=number(course.target,2)||level;
    const pending=until>farm.dayClock&&target>0;
    const subject=typeof course.subject==="string"&&course.subject.length<=80?course.subject:courseSubject(key);
     const completed=Object.fromEntries(Object.entries(course.completed||{}).filter(([name,value])=>Object.hasOwn(courseCatalogue(),name)&&Number.isInteger(value)&&value>0&&value<=2));
     const earned=pending?Math.min(level,target-1):target;
     if(earned)completed[subject]=Math.max(completed[subject]||0,earned);
     state.courses[key]={subject,completed,level:earned,until:pending?until:0,...(pending?{target}:{})};
   }
  }
  for(const key of [...workers,"driver"]){
   const exposure=raw.exposure?.[key];
   if(exposure)state.exposure[key]={routine:number(exposure.routine,INCIDENT_THRESHOLD),food:number(exposure.food,8000)};
  }
  for(const key of Object.keys(POLICIES)){
   const policy=raw.policies?.[key];
   if(policy)state.policies[key]={renew:policy.renew===true,paidDay:number(policy.paidDay,day(farm)),began:number(policy.began,day(farm))};
  }
  const liabilities=new Set();
  for(const loan of Array.isArray(raw.loans)?raw.loans.slice(0,2):[]){
   if(!loan||typeof loan.id!=="string"||!validKey(loan.id)||liabilities.has(loan.id))continue;
   if(loan.id!=="supplier"&&!collateral(farm).some(asset=>asset.id===loan.id))continue;
   const balance=number(loan.balance,250000),payment=number(loan.payment,250000),due=number(loan.due,day(farm)+20);
   if(!balance||!payment||!due)continue;
   liabilities.add(loan.id);
   state.loans.push({id:loan.id,balance,payment,due,overdue:number(loan.overdue,day(farm)),reviewed:number(loan.reviewed,day(farm)),extended:loan.extended===true});
  }
  const recorded=new Set();
  for(const report of Array.isArray(raw.reports)?raw.reports.slice(-REPORT_LIMIT):[]){
   const id=number(report?.id,1e8),type=report?.type;
   if(!id||recorded.has(id)||!Object.hasOwn(TYPES,type)||typeof report.worker!=="string"||!validKey(report.worker))continue;
   const amount=number(report.amount,12000),date=number(report.day,day(farm));
   if(!date||!amount)continue;
   const resolution=["refund","settlement","replace","compensation"].includes(report.resolution)?report.resolution:"";
   recorded.add(id);
   state.reports.push({id,type,worker:report.worker,day:date,amount,serious:report.serious===true,
    paid:resolution?number(report.paid,amount):0,resolution,claim:resolution?number(report.claim,amount):0,
    covered:report.covered===true,...(report.estate===true?{estate:true}:{}),...(Object.hasOwn(POLICIES,report.coverage)&&
     (POLICIES[report.coverage].family||report.coverage)===TYPES[type].policy?{coverage:report.coverage}:{}),seen:report.seen===true,asset:typeof report.asset==="string"&&validKey(report.asset)?report.asset:""});
  }
  state.nextReport=Math.max(number(raw.nextReport,1e8),1,...state.reports.map(report=>report.id+1));
  for(const key of Object.keys(raw.days||{}).filter(key=>/^day-[1-9]\d*$/.test(key)).sort((a,b)=>rules.ledgerOrder(b)-rules.ledgerOrder(a)).slice(0,14)){
   state.days[key]=Object.fromEntries(CATEGORIES.map(kind=>[kind,number(raw.days[key]?.[kind],1e8)]));
  }
  return state;
 }
 function entry(farm,kind,amount){
  const key=rules.ledgerDay(farm);
  const ledger=farm.business.days[key]??={};
  ledger[kind]=(ledger[kind]||0)+amount;
  const keys=Object.keys(farm.business.days);
  if(keys.length>14)delete farm.business.days[keys.sort((a,b)=>rules.ledgerOrder(a)-rules.ledgerOrder(b))[0]];
 }
 function expense(farm,amount,kind,label,protectSeeds=true){
  if(protectSeeds?!canPay(farm,amount):farm.coins<amount)return false;
  rules.recordCoins(farm,-amount,"expenses",{category:kind,label});
  if(kind)entry(farm,kind==="repairs"?"maintenance":kind==="supplier"?"repayments":kind,amount);
  return true;
 }
 function cashIn(farm,amount,kind){
  rules.recordCoins(farm,amount,"finance",{category:kind});
  entry(farm,kind,amount);
 }
 function score(farm){
  const {repayments,missed,settlements,relationships,reports}=farm.business;
  const aged=reports.filter(report=>!report.resolution&&report.day+2<day(farm)).length;
  return Math.min(100,Math.max(0,50+Math.round(((farm.bakery?.trade?.reputation??60)-60)/10)+Math.min(14,Math.floor(((farm.market?.served||0)+(farm.bakery?.sold||0))/6))+Math.min(12,(farm.production?.commercial.done||0)*3)-Math.min(10,(farm.production?.commercial.missed||0)*2)-Math.min(8,Math.floor(((farm.market?.missed||0)+(farm.bakery?.missed||0))/20))+Math.min(18,relationships*2)+Math.min(26,repayments*4)+Math.min(12,settlements*2)-missed*6-aged*4));
 }
 function overdue(farm){return farm.business.loans.some(loan=>loan.overdue>0);}
 function premium(farm){return farm.unlocked>=24&&score(farm)>=68&&!overdue(farm);}
 function alertInfo(farm,id){
  const site=ops().serviceInfo(farm,id);
  if(!site||site.condition>60)return null;
  const category=id.split(":")[0];
  const [issue,consequence,downtime]=SERVICE[category]||["Service equipment worn","Residents may lose access to the service.","Service resumes after repair."];
  return {...site,stage:site.broken?4:site.condition<=15?3:site.condition<=35?2:1,issue,consequence,downtime,
   repair:Math.round(site.price*3.2)};
 }
 function nextAlert(farm,popup=false){
  return Object.keys(farm.operations.equipment).map(id=>alertInfo(farm,id)).filter(alert=>{
    if(!alert||farm.neighborhood.administrator&&alert.id.startsWith("civic:"))return false;
    const saved=farm.business.alerts[alert.id];
    if(popup&&alert.stage<(farm.production.pressure==="struggling"?3:2)&&!saved?.remindAt)return false;
    return !saved||alert.stage>saved.stage||saved.remindAt>0&&saved.remindAt<=farm.dayClock;
   }).sort((a,b)=>b.stage-a.stage||a.condition-b.condition)[0]||null;
 }
 function acknowledge(farm,id,choice){
  const alert=alertInfo(farm,id);
  if(!alert||!["remind","ignore","inspect"].includes(choice))return false;
  farm.business.alerts[id]={stage:alert.stage,remindAt:choice==="remind"?Math.floor(farm.dayClock)+120000:0};
  return true;
 }
 function canSuspend(id){return ["tractor","mill","sugarworks","creamery","chocolateFactory","juicery"].includes(id);}
 function suspend(farm,id){
  if(!canSuspend(id)||!ops().serviceInfo(farm,id))return fail("This operation is unavailable.");
  if(farm.business.suspended[id]){
   delete farm.business.suspended[id];
   return ok("Operation resumed.");
  }
  farm.business.suspended[id]=true;
  return ok("Operation paused.");
 }
 function supplierQuote(farm,price){
  const established=score(farm)>=70;
  const deposit=Math.ceil(price*(established ? .28 : farm.production.pressure==="struggling" ? .30 : .38)),total=Math.ceil(price*(established ? 1.09 : 1.13)),balance=total-deposit;
  const checks=[["18 unlocked beds",farm.unlocked>=18],["Two cash service or supply purchases",farm.business.relationships>=2],
   ["Reputation 50+",score(farm)>=50],["No overdue accounts",!overdue(farm)],["Supplier credit available",!farm.business.loans.some(loan=>loan.id==="supplier")],
   ["Minimum deposit available",canPay(farm,deposit)]];
  return {deposit,total,balance,payment:Math.ceil(balance/3),checks,eligible:checks.every(([,met])=>met)};
 }
 function purchase(farm,price,category,method="cash",label){
  if(method==="terms"){
   const offer=supplierQuote(farm,price);
   if(!offer.eligible||!expense(farm,offer.deposit,category,label))return false;
   farm.business.loans.push({id:"supplier",balance:offer.balance,payment:offer.payment,due:day(farm)+1,overdue:0,reviewed:0,extended:false});
   return true;
  }
  if(!["cash","civic"].includes(method)||!expense(farm,price,category,label,method!=="civic"))return false;
  farm.business.relationships=Math.min(100,farm.business.relationships+1);
  return true;
 }
 function collateral(farm){
  const assets=[];
  if(rules.ownsCarrier(farm,4)){
   const level=farm.operations.tractor;
   if(level)assets.push({id:"tractor",name:"Upgraded tractor",value:ops().UPGRADES.slice(0,level).reduce((sum,tier)=>sum+tier.price,550)});
   if(farm.trailers)assets.push({id:"trailers",name:"Last attached trailer",value:rules.TRAILERS[farm.trailers-1].price});
  }
  for(const [i,field] of rules.FIELDS.entries())if(i>=2&&rules.fieldOpened(farm,i))assets.push({id:"field:"+i,name:field.name,value:field.price});
  return assets;
 }
 function financeQuote(farm,id){
  const asset=collateral(farm).find(candidate=>candidate.id===id);
  if(!asset)return null;
  const good=score(farm)>=70;
  const principal=Math.floor(asset.value*(good ? .34 : .27)),rate=good?12:18,interest=Math.ceil(principal*rate/100),total=principal+interest;
  const checks=[["18 unlocked beds",farm.unlocked>=18],["No outstanding secured loan",!farm.business.loans.some(loan=>loan.id!=="supplier")],
   ["Unpledged asset",!farm.business.loans.some(loan=>loan.id===id)],["No overdue accounts",!overdue(farm)],
   ["Reputation 40+",score(farm)>=40]];
  return {...asset,principal,rate,interest,total,payment:Math.ceil(total/4),checks,eligible:checks.every(([,met])=>met)};
 }
 function borrow(farm,id){
  const offer=financeQuote(farm,id);
  if(!offer?.eligible)return fail("This collateral does not qualify for financing.");
  farm.business.loans.push({id,balance:offer.total,payment:offer.payment,due:day(farm)+1,overdue:0,reviewed:0,extended:false});
  cashIn(farm,offer.principal,"finance");
  return ok("Financing approved.");
 }
 function closeAccount(farm,loan){
  farm.business.loans=farm.business.loans.filter(account=>account!==loan);
  farm.business.repayments=Math.min(100,farm.business.repayments+1);
  farm.business.missed=Math.max(0,farm.business.missed-1);
 }
 function payLoan(farm,id,full=false){
  const loan=farm.business.loans.find(candidate=>candidate.id===id);
  if(!loan)return fail("This account is already settled.");
  const amount=full?loan.balance:Math.min(loan.balance,loan.payment);
  if(!expense(farm,amount,id==="supplier"?"supplier":"repayments"))return fail("Keep enough cash for seeds and this payment.");
  loan.balance-=amount;
  loan.overdue=0;
  if(!loan.balance){
   closeAccount(farm,loan);
  }else loan.due=Math.max(day(farm),loan.due)+1;
  return ok("Payment recorded.");
 }
 function restructure(farm,id){
  const loan=farm.business.loans.find(account=>account.id===id);
  if(!loan||!loan.overdue||loan.extended)return fail("This account cannot be restructured.");
  loan.extended=true;
  loan.payment=Math.ceil(loan.balance/4);
  loan.due=day(farm)+2;
  loan.overdue=0;
  return ok("Payment schedule extended once at the same total balance.");
 }
 function saleQuote(farm,id){
  const loan=farm.business.loans.find(item=>item.id===id);
  const quote=unpledgedSale(farm,id);
  if(!loan||!quote)return quote;
  return {...quote,net:quote.proceeds-loan.balance,payoff:loan.balance,
   eligible:quote.eligible&&quote.proceeds>=loan.balance};
 }
 function unpledgedSale(farm,id){
  if(id==="trailers"&&farm.trailers){
   const trailer=rules.TRAILERS[farm.trailers-1],capacity=rules.capacity({...farm,carrier:4})-trailer.capacity;
   return {id,name:trailer.name,original:trailer.price,proceeds:Math.floor(trailer.price*.46),
    effect:"Tractor capacity "+rules.capacity({...farm,carrier:4})+" → "+capacity+". Crew and other trailers stay.",
    eligible:rules.totalProduce(farm)<=capacity};
  }
  if(id==="tractor"&&farm.operations.tractor){
   const level=farm.operations.tractor,tier=ops().UPGRADES[level-1],previous=ops().UPGRADES[level-2];
   return {id,name:tier.name,original:tier.price,proceeds:Math.floor(tier.price*.42),
    effect:"Loses this tractor upgrade. Speed "+tier.speed+"× → "+(previous?.speed||1)+"×. Capacity and crew stay.",eligible:true};
  }
  if(["dairy","coop"].includes(id)){
   const {spec,pen}=root.SunpatchBakery.livestockInfo(farm,id);
   if(pen.animals<=spec.starter)return null;
   return {id,name:spec.animal,original:spec.animalPrice,proceeds:Math.floor(spec.animalPrice*.52),
    effect:"Animals "+pen.animals+" → "+(pen.animals-1)+". Future output falls by 1 per batch. Staff and stored goods stay.",
    eligible:!root.SunpatchBakery.livestockInfo(farm,id).due};
  }
  return null;
 }
 function sellAsset(farm,id){
  const sale=saleQuote(farm,id);
  if(!sale?.eligible)return fail("Clear the cargo, contract, or active batch first.");
  if(id==="tractor")farm.operations.tractor--;
  else if(id==="trailers")farm.trailers--;
  else farm.bakery.livestock[id].animals--;
  if(id==="trailers"&&!farm.trailers){delete farm.operations.equipment[id];delete farm.business.alerts[id];}
  cashIn(farm,sale.proceeds,"assetSales");
  if(sale.payoff){
   const loan=farm.business.loans.find(item=>item.id===id);
   rules.recordCoins(farm,-sale.payoff,"expenses",{category:"repayments",label:"Lien payoff · "+sale.name});
   entry(farm,"repayments",sale.payoff);
   closeAccount(farm,loan);
  }
  return ok(sale.name+" sold.");
 }
 function policyPayout(id,loss){
  const policy=POLICIES[id];
  return policy?Math.max(0,Math.min(policy.limit,loss-policy.deductible)):0;
 }
 function policyBlockers(farm,id){
  if(!Object.hasOwn(POLICIES,id))return ["Choose an insurance policy"];
  const policy=POLICIES[id];
  const beds=policy.beds||18,family=policy.family||id;
  return [farm.unlocked<beds?`Beds ${farm.unlocked} / ${beds}`:"",
   Object.entries(farm.business.policies).some(([key,saved])=>saved.renew&&(POLICIES[key].family||key)===family)?
   "Stop renewal of the current tier before switching":""].filter(Boolean);
 }
 function policyCost(farm,id){
  return farm.business.policies[id]?.paidDay===day(farm)?0:POLICIES[id].premium;
 }
 function policyFor(farm,family){
  if(family&&covered(farm,"estate-"+family))return "estate-"+family;
  return family&&covered(farm,family)?family:"";
 }
 function accidentExposure(farm,category){
  if(category==="vehicle"){
   const cargo=Object.entries(farm.loadedByCrop).reduce((total,[id,count])=>
    total+rules.production.proceeds(id,rules.production.grades(farm,"loaded",id,count)),0);
   const build=ops().cargoBody(farm).price+(rules.TRAILERS[farm.trailers-1]?.price||0);
   return {cargo,limit:build?Math.min(10500,Math.round(build*.16+cargo*.65)):0};
  }
  if(category==="equipment"){
   const prices=Object.values(farm.bakery?.factories||{}).filter(site=>site.tier>=3).length;
   return {limit:prices||farm.bakery?.dairyLevel>=4?10500:0};
  }
  return {limit:farm.production.commercial.order?.reward?Math.min(12000,Math.round(farm.production.commercial.order.reward*.75+1800)):
   farm.bakery?.level>=4?10500:0};
 }
 function enroll(farm,id){
  const config=POLICIES[id],policy=farm.business.policies[id];
  if(policyBlockers(farm,id).length)return fail("This policy is unavailable.");
  const date=day(farm),alreadyPaid=policy?.paidDay===date;
  if(!alreadyPaid&&!expense(farm,config.premium,"premiums",config.name))return fail("The premium exceeds available cash.");
  farm.business.policies[id]={renew:true,paidDay:date,began:alreadyPaid?policy.began:date};
  return ok("Policy enrolled. Cover starts the next active day.");
 }
 function cancelPolicy(farm,id){
  const policy=farm.business.policies[id];
  if(!policy?.renew)return fail("This policy is inactive.");
  policy.renew=false;
  return ok("Renewal cancelled. Paid cover lasts until dawn.");
 }
 function covered(farm,id){
  const policy=farm.business.policies[id];
  return Boolean(policy&&policy.began<day(farm)&&policy.paidDay===day(farm));
 }
 function tickDay(farm){
  const date=day(farm);
  let changed=false;
  for(const [id,policy] of Object.entries(farm.business.policies)){
   if(!policy.renew||policy.paidDay===date)continue;
   if(expense(farm,POLICIES[id].premium,"premiums",POLICIES[id].name))policy.paidDay=date;
   else policy.renew=false;
   changed=true;
  }
  for(const loan of [...farm.business.loans]){
   if(loan.due>date||loan.reviewed===date)continue;
   loan.reviewed=date;
   if(!payLoan(farm,loan.id).ok&&!loan.overdue){
    loan.overdue=date;
    farm.business.missed=Math.min(20,farm.business.missed+1);
   }
   changed=true;
  }
  return changed;
 }
 function profile(key){
  const [group,role]=key.split(":");
  if(group==="bakery")return role.endsWith("Operator")?"processor":{baker:"baker",counter:"counter",processor:"processor",dairy:"dairy",dairyHand:"dairy",coop:"coop",coopHand:"coop"}[role];
  return group==="relief"?"field":group;
 }
 function courseSubject(key){return TYPES[profile(key)]?.course||"Equipment handling";}
 function courseCatalogue(){return Object.fromEntries([...new Set(Object.values(TYPES).map(type=>type.course))].map(name=>[name,true]));}
 function coursePortfolio(farm,key){
  const course=farm.business.courses[key];
  if(!course)return {};
  const subject=course.subject||courseSubject(key);
  return {...course.completed,...(course.level?{[subject]:Math.max(course.completed?.[subject]||0,course.level)}:{})};
 }
 function metrics(farm,key,extra=0,practice=0,ownPromotion,preview){
  const own=ownPromotion!==undefined||Boolean(preview);
  const cover=own?null:ops().extraStaff(farm,key),borrowed=own?null:ops().coverIdentity(farm,key);
  const identity=borrowed||key,person=preview?.record||ops().person(farm,identity);
  const relief=cover&&!borrowed||preview?.shift!==undefined;
  const type=profile(key),course=relief?null:farm.business.courses[identity],staff=relief?null:farm.operations.staff[identity];
  const subject=courseSubject(key),earned=course?(coursePortfolio(farm,identity)[subject]||0):0;
   const level=Math.min(2,earned+extra),trained=Math.min(2,(staff?.trained||0)+practice),experienced=(staff?.shifts||0)+(relief?0:person.experience||0)>=12;
  const promotion=ownPromotion??(relief?0:person.promotion||0);
  const wellbeing=relief?{speed:1,risk:0}:ops().performanceMorale(farm,identity);
  const prof=topic=>((own||borrowed?person:cover||person).levels?.[topic]||0)+Number(preview?.topic===topic);
  const timingLevels=["equipment","customers","animals","crops","logistics"].map(prof);
  const timing=Math.max(...timingLevels),secondary=timingLevels.reduce((a,b)=>a+b,0)-timing;
  const bakeryExperience=(type==="baker"||type==="counter")?
   1+Math.max(0,14-((staff?.shifts||0)+(relief?(preview?.record||cover)?.experience||0:person.experience||0)))*.065:1;
  const coursePace=(type==="baker"||type==="counter")?1-level*.06:1;
  const speed=bakeryExperience*coursePace*(1-trained*.1)*(experienced ? .95 : 1)*(1-promotion*.07)*(1-timing*.04)*(1-secondary*.01)*
   rules.neighborhood.workRate(farm,identity,relief?preview?.record||cover:null)*wellbeing.speed;
  const risk=Math.max(1,Math.round((TYPES[type]?.rate||4)*(experienced ? .65 : 1)*(1-trained*.12)*(1-level*.34)*(1-promotion*.12)*(1-prof("supervision")*.09))+wellbeing.risk);
  return {course:TYPES[type]?.course||"Equipment handling",level,speed,risk,foodRisk:type==="baker"?Math.max(1,4-level*2-prof("safety")-prof("allergens")-Number(experienced)):0};
 }
 function courseInfo(farm,key,wage){
  const promotion=ops().person(farm,key).promotion||0;
  const current=metrics(farm,key,0,0,promotion),next=metrics(farm,key,1,0,promotion),nextPractice=metrics(farm,key,0,1,promotion);
  const study=ops().isBakeryTraining(key)?rules.WORKER_DAY_MS*(5+current.level*2)/24:0;
  const duration=study?ops().bakeryTrainingTime(farm,key,study):Math.round(75000*ops().efficiency(farm,"house"));
  return {current,next,nextPractice,cost:700+wage*(6+current.level*3),duration,study};
 }
 function courseBlockers(farm,row,info){
  return [...ops().trainingBlockers(farm,row.key,info.duration),
   ...(row.status!=="working"&&!(row.key.startsWith("reserve:")&&row.status==="covering")?["Employee must be working"]:[]),
   ...(info.current.level===2?["Course complete"]:[]),
   ...(info.current.level<2&&info.current.risk===info.next.risk&&info.current.foodRisk===info.next.foodRisk&&info.current.speed===info.next.speed?
    ["No further measured benefit for this employee"]:[])];
 }
 function train(farm,key){
  const row=ops().roster(farm).find(candidate=>candidate.key===key&&candidate.worker.hired);
  if(!row)return fail("Choose an employee on shift.");
  const info=courseInfo(farm,key,row.spec.dailyWage);
  const blocked=ops().costFailure(farm,info.cost,courseBlockers(farm,row,info));
  if(blocked)return blocked;
  farm.business.courses[key]={subject:courseSubject(key),completed:coursePortfolio(farm,key),level:info.current.level,target:info.next.level,until:Math.floor(farm.dayClock)+info.duration};
  expense(farm,info.cost,"training",info.next.course);
  return ok(info.next.course+" training started.");
 }
 function recordTask(farm,key,{value=0,asset="",understaffed=false,action="Completed work"}={}){
  if(key!=="driver")ops().noteAction(farm,key,action);
  const substitute=ops().coverIdentity(farm,key);
  const stats=farm.operations.staff[substitute||key];
  if(stats&&(substitute||!ops().extraStaff(farm,key))){
   const today=day(farm);
   if(stats.busyDay!==today){
    stats.busyPrior=stats.busyDay===today-1?stats.busyToday||0:0;
    stats.busyDay=today;stats.busyToday=0;
   }
   stats.busyToday++;
   stats.busy=Math.min(1000000,(stats.busy||0)+1);
  }
  const type=profile(key),config=TYPES[type];
  if(!config||farm.unlocked<18)return null;
  const accident=recordEstateRisk(farm,key,{value,asset,understaffed});
  if(accident)return accident;
  const exposure=farm.business.exposure[key]??={routine:0,food:0};
  const performance=metrics(farm,key),staffKey=ops().coverIdentity(farm,key)||key;
  const outage=ops().extraStaff(farm,key)&&staffKey===key?null:ops().employeeOutage(farm,staffKey);
  const safetyExposure=outage?.days>=3&&["health","fire","safety","utilities"].includes(outage.id)&&
   ["dairy","coop","baker","processor","field","planter","hauler"].includes(type);
  exposure.routine=Math.min(INCIDENT_THRESHOLD,exposure.routine+Math.max(1,performance.risk+Number(safetyExposure)+Number(understaffed||Boolean(asset&&ops().condition(farm,asset).condition<=35))-Number(farm.production.pressure==="struggling")));
  exposure.food=Math.min(8000,exposure.food+performance.foodRisk);
  const date=day(farm),serious=exposure.food>=8000&&farm.bakery.level>=3;
  if(!serious&&exposure.routine<INCIDENT_THRESHOLD)return null;
  if(date===farm.business.lastIncident||farm.business.reports.filter(report=>!report.resolution).length>=4)return null;
  if(serious)exposure.food=0;
  exposure.routine=0;
  farm.business.lastIncident=date;
  const amount=serious?Math.min(4500,1800+Math.round(value*1.5)):Math.max(config.floor,Math.min(650,Math.round(value*.48)));
  if(serious&&farm.unlocked>=36&&farm.bakery.level>=4){
   if(!estateAvailable(farm,date))return createReport(farm,key,type,Math.min(650,amount),asset,false,false);
   return createReport(farm,key,type,Math.min(12000,amount+farm.bakery.level*1000),asset,true,true);
  }
  return createReport(farm,key,type,amount,asset,serious,false);
 }
 function estateAvailable(farm,date){
  return (!farm.business.lastSevere||date-farm.business.lastSevere>=ESTATE_COOLDOWN_DAYS)&&
   !farm.business.reports.some(report=>report.estate&&!report.resolution);
 }
 function createReport(farm,key,type,amount,asset,serious,estate){
  const date=day(farm),coverage=policyFor(farm,TYPES[type].policy);
  farm.business.lastIncident=date;
  if(estate)farm.business.lastSevere=date;
  const record={id:farm.business.nextReport++,type,worker:key,day:date,amount,serious,asset,
   covered:Boolean(coverage),...(coverage?{coverage}:{}),...(estate?{estate:true}:{}),seen:false,paid:0,resolution:"",claim:0};
  if(farm.business.reports.length>=REPORT_LIMIT){
   const oldest=farm.business.reports.findIndex(report=>report.resolution);
   farm.business.reports.splice(oldest,1);
  }
  farm.business.reports.push(record);
  rules.notifications?.incident(farm,record,TYPES[type].department,TYPES[type].issue);
  return record;
 }
 function recordEstateRisk(farm,key,{value=0,asset="",understaffed=false}={}){
  if(farm.unlocked<30)return null;
  const type=profile(key),family=TYPES[type]?.policy;
  if(!family)return null;
  const condition=asset?ops().condition(farm,asset):null;
  if(condition?.condition<=35)return null; // Routine wear stays on the maintenance path.
  let loss=0;
  if(type==="haul"&&farm.carrier===4&&farm.operations.cargoBody>=2&&farm.loaded>=80)
   loss=accidentExposure(farm,"vehicle").limit;
  if(family==="equipment"&&(farm.bakery.factories[asset]?.tier>=3||asset==="dairy"&&farm.bakery.dairyLevel>=4))
   loss=Math.min(10500,Math.round((ops().serviceInfo(farm,asset)?.price||0)*4+Math.max(0,value)*2));
  if(type==="commercial"&&farm.market.tier>=2&&value>=2500)loss=Math.min(12000,Math.round(value*.75+1800));
  if(loss<2500)return null;
  const date=day(farm),skill=metrics(farm,key);
  const step=Math.max(1,skill.risk+Number(understaffed)-Number(condition?.grade>0)-Number(farm.production.pressure==="struggling"));
  // A high-value delivery or contract represents more exposure than a single workshop batch.
  const weight=type==="commercial"?Math.min(14,Math.max(4,Math.floor(value/500))):type==="haul"&&loss>=7000?2:1;
  const progress=farm.business.estateExposure[family]=Math.min(ESTATE_RISK_THRESHOLD,(farm.business.estateExposure[family]||0)+step*weight);
  if(progress<ESTATE_RISK_THRESHOLD||!estateAvailable(farm,date)||date===farm.business.lastIncident||
   farm.business.reports.filter(report=>!report.resolution).length>=4)return null;
  farm.business.estateExposure[family]=0;
  return createReport(farm,key,type,loss,asset,false,true);
 }
 function incidentQuote(farm,id){
  const report=farm.business.reports.find(item=>item.id===Number(id));
  if(!report)return null;
  const type=TYPES[report.type];
  const employee=ops().roster(farm).find(row=>row.key===report.worker)?.spec.name||({haul:"Farm tractor",commercial:"Commercial delivery"}[report.worker]||"Contract driver");
  const offer=report.amount>=200&&score(farm)>=60&&!overdue(farm)?Math.ceil(report.amount*.78):0;
  const policyId=report.coverage||type.policy,policy=POLICIES[policyId];
  const claimFor=amount=>report.covered&&!report.claim?policyPayout(policyId,amount):0;
  const claim=report.resolution?claimFor(report.paid):0;
  const directCover=report.resolution?0:claimFor(report.amount);
  const issue=report.serious?"A customer reported an undeclared allergen and requested compensation.":report.estate&&type.policy==="equipment"?"An accident on the advanced production line incurred a parts and batch recovery bill.":type.issue;
  const consequence={market:"The counter pauses briefly to verify the next order.",counter:"The counter pauses briefly to verify the next order.",
   baker:"The supplier review adds a cost. Affected staff batches can take longer.",processor:"The affected batch takes longer.",
   dairy:"The replacement feed delays production.",coop:"Replacement items may be covered when you resolve the incident.",
   hauler:"The next load is delayed.",driver:"The next delivery is delayed.",planter:"Replacement seeds may be covered when you resolve the incident.",
   field:"Replacement handling may be covered when you resolve the incident."}[report.type];
  return {...report,...type,issue,employee,offer,deductible:policy?.deductible||0,net:report.amount-directCover,reputationDay:report.day+3,claimable:claim,directCover,consequence};
 }
 function nextIncident(farm){
  const report=farm.business.reports.find(item=>!item.resolution&&!item.seen);
  return report?incidentQuote(farm,report.id):null;
 }
 function seeIncident(farm,id){
  const report=farm.business.reports.find(item=>item.id===Number(id));
  if(report)report.seen=true;
 }
 function resolve(farm,id,action,direct=false){
  const report=farm.business.reports.find(item=>item.id===Number(id));
  if(!report||report.resolution)return fail("This incident has already been closed.");
  const quote=incidentQuote(farm,id);
  const expected=report.serious||report.type==="commercial"?"compensation":["market","counter"].includes(report.type)?"refund":"replace";
  const price=action==="settlement"?quote.offer:action===expected?quote.amount:0;
  const payment=direct&&action===expected?quote.directCover:0;
  if(!price||direct&&!payment||!canPay(farm,price-payment))return fail("The resolution is unavailable or exceeds available cash.");
  if(payment){
   cashIn(farm,payment,"claims");
   report.claim=payment;
  }
  expense(farm,price,"incidents","Incident · "+quote.department+" · "+quote.employee);
  report.paid=price;
  report.resolution=action;
  rules.notifications?.record(farm,"finance",quote.department,"settlement:"+report.type,"Incidents settled",1,{tab:"incidents"});
  farm.business.settlements=Math.min(100,farm.business.settlements+1);
  farm.business.missed=Math.max(0,farm.business.missed-1);
  return ok("Incident resolved and recorded.");
 }
 function claim(farm,id){
  const quote=incidentQuote(farm,id);
  if(!quote?.claimable)return fail("There is no eligible paid loss to claim.");
  const target=farm.business.reports.find(item=>item.id===quote.id);if(target)target.claim=quote.claimable;
  cashIn(farm,quote.claimable,"claims");
  return ok("Claim paid.");
 }
 return {normalize,score,overdue,premium,alertInfo,nextAlert,acknowledge,canSuspend,suspend,purchase,supplierQuote,collateral,financeQuote,borrow,payLoan,restructure,
  saleQuote,sellAsset,enroll,cancelPolicy,covered,policyBlockers,policyCost,policyPayout,accidentExposure,recordEstateRisk,tickDay,metrics,courseSubject,coursePortfolio,courseInfo,courseBlockers,train,recordTask,incidentQuote,nextIncident,seeIncident,resolve,claim,
  version,POLICIES,role:profile};
}
const api={create,initial,version};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchBusiness=api;
})(typeof window!=="undefined"?window:globalThis);
