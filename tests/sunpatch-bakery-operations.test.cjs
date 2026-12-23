const assert=require("node:assert/strict");
const {test}=require("node:test");
const rules=require("../public/games/sunpatch-simple/core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
require("../public/games/sunpatch-simple/market-core");
const {operations:ops,production,WORKER_DAY_MS:DAY}=rules;
const {trade}=bakery;
const HOUR=DAY/24;
const bakeId="carrotCake";
function shop(level=1,pantryLevel=0){
 const farm=rules.initial();
 Object.assign(farm,{coins:150000,farmhouse:6,unlocked:48,harvests:750});
 Object.assign(farm.bakery,{level,pantryLevel,licenses:{[bakeId]:true},nextOrderAt:DAY*6,
  pantry:{flour:100,sugar:100,milk:100,eggs:100}});
 farm.market.stock.carrot=120;
 return farm;
}
const reload=farm=>rules.normalize(JSON.parse(JSON.stringify(farm)));
function add(farm,id,grade,qty){
 trade.shelf(farm,id);
 farm.bakery.products[id]=(farm.bakery.products[id]||0)+qty;
 production.add(farm,"baked",id,{[grade]:qty});
 trade.register(farm,id,qty,grade);
}
function tick(farm,ms,{manual=false,menu=false,time=true}={}){
 if(time)farm.dayClock+=ms;
 return bakery.tick(farm,ms,farm.dayClock,manual,"",menu);
}
function customer(farm,id=1,items={[bakeId]:2},options={}){
 farm.bakery.orders.push({id,customer:0,name:"Eli",items,reward:360,createdAt:farm.bakery.clock,
  dueAt:farm.bakery.clock+60000,...options});
}

test("manual collection windows persist, cool in management, and burn only when actively left in a running oven",()=>{
 let farm=shop(),job=bakery.placeBake(farm,bakeId,0).job;
 const timing=bakery.ovenWindow(farm.bakery);
 tick(farm,job.dueAt,{manual:true});
 assert.equal(bakery.bakeStage(farm.bakery,job).remaining,timing.collect);
 tick(farm,timing.collect*3,{menu:true});
 assert.equal(bakery.bakeStage(farm.bakery,job).remaining,timing.collect);
 tick(farm,timing.collect,{manual:true});
 assert.equal(bakery.bakeStage(farm.bakery,job).label,"Overbaked");
 farm=reload(farm);
 assert.equal(bakery.bakeStage(farm.bakery,farm.bakery.jobs[0]).label,"Overbaked");
 assert.equal(bakery.unloadBake(farm,job.id).count,1);
 assert.deepEqual(production.grades(farm,"baked",bakeId),{standard:1});
 job=bakery.placeBake(farm,bakeId,0).job;
 const result=tick(farm,job.dueAt-farm.bakery.clock+timing.collect+timing.burn,{manual:true});
 assert.ok(result.events.some(event=>event.type==="oven-burnt"));
 assert.equal(farm.bakery.products[bakeId],1);
 assert.equal(farm.bakery.jobs.length,0);
 assert.ok(farm.bakery.trade.history.filter(event=>event.type==="waste").length>=2);
});

test("mature ovens shut off, keep full yield and never retime existing jobs after an upgrade",()=>{
 const farm=shop(4),older=bakery.placeBake(farm,bakeId,0).job;
 assert.ok(bakery.upgradeBakery(farm).ok);
 const newer=bakery.placeBake(farm,bakeId,1).job;
 assert.equal(bakery.ovenWindow(farm.bakery,older).shutoff,undefined);
 assert.equal(bakery.ovenWindow(farm.bakery,newer).shutoff,true);
 tick(farm,90000,{manual:true});
 assert.equal(farm.bakery.jobs.length,1);
 assert.equal(bakery.bakeStage(farm.bakery,newer).label,"Held warm");
 assert.equal(bakery.unloadBake(farm,newer.id).count,2);
});

test("refrigeration extends freshness, markdown uses actual grade, and older goods remain in stock",()=>{
 let unchilled=shop(2),chilled=shop(4,2);
 for(const farm of [unchilled,chilled])add(farm,bakeId,"premium",5);
 const old=trade.life(0,bakeId);
 for(const farm of [unchilled,chilled])tick(farm,old,{menu:true});
 assert.equal(trade.stockInfo(unchilled,bakeId).fresh,5);
 for(const farm of [unchilled,chilled])tick(farm,old);
 assert.equal(trade.stockInfo(unchilled,bakeId)["day-old"],5);
 assert.equal(trade.stockInfo(chilled,bakeId).fresh,5);
 unchilled=reload(unchilled);
 const quote=bakery.wholesaleDetails(unchilled,true);
 assert.equal(quote.count,5);
 assert.ok(quote.earned<production.unit(bakeId)*5*.72);
 assert.equal(bakery.wholesale(unchilled,true).earned,quote.earned);
 assert.deepEqual(production.grades(unchilled,"baked",bakeId),{});
 tick(chilled,Math.round(trade.life(2,bakeId)*2.5));
 assert.equal(chilled.bakery.products[bakeId],5);
 assert.equal(trade.stockInfo(chilled,bakeId)["last chance"],5);
 assert.equal(chilled.bakery.trade.history.some(event=>event.type==="waste"),false);
 chilled=reload(chilled);
 assert.equal(chilled.bakery.products[bakeId],5);
});

test("willing customers accept half or more, premium shoppers need fresh stock, and service recovers gradually",()=>{
 let farm=shop(4);
 customer(farm,1,{[bakeId]:4},{partial:true});
 add(farm,bakeId,"standard",1);
 assert.equal(bakery.serve(farm,1).ok,false);
 add(farm,bakeId,"standard",1);
 assert.ok(bakery.serve(farm,1).earned<360);
 assert.equal(farm.bakery.trade.reputation,60.25);
 customer(farm,2,{[bakeId]:1},{kind:"premium"});
 add(farm,bakeId,"premium",1);
 tick(farm,trade.life(0,bakeId),{menu:true});
 // Age only the goods, keeping the customer inside their actual patience window.
 trade.advanceTime(farm,trade.life(0,bakeId),false);
 assert.equal(bakery.canServe(farm,2),false);
 tick(farm,61000);
 assert.equal(farm.bakery.trade.reputation,59.75);
 farm=reload(farm);
 assert.equal(farm.bakery.trade.reputation,59.75);
 customer(farm,3,{[bakeId]:1});
 assert.ok(bakery.serve(farm,3).ok);
 assert.equal(farm.bakery.trade.reputation,60);
 assert.ok(trade.forecast(farm).sales>0);
});

test("accepted orders protect graded stock and preserve ingredient counts and capacity through prep, cancel and reload",()=>{
 let farm=shop(4,2);
 add(farm,bakeId,"premium",2);
 const offer=trade.offer(farm),price=farm.coins;
 farm.bakery.trade.reputation=70;
 const premium=trade.offer(farm);
 assert.equal(premium.minimum,"premium");
 assert.equal(offer.key,premium.key);
 assert.equal(farm.coins,price);
 assert.ok(trade.advance(farm,"accept",premium.key).ok);
 assert.equal(farm.coins,price+premium.deposit);
 const onHand=farm.market.stock.carrot;
 assert.ok(trade.advance(farm,"reserve",premium.key).ok);
 assert.ok(farm.market.stock.carrot<onHand);
 customer(farm,1);
 assert.equal(bakery.canServe(farm,1),false);
 assert.equal(bakery.wholesaleDetails(farm).count,0);
 const room=production.outputRooms(farm,"carrot").market;
 assert.ok(bakery.prepareIngredient(farm,bakeId,0,true).ok);
 assert.equal(production.outputRooms(farm,"carrot").market,room);
 farm=reload(farm);
 assert.ok(bakery.cancelPrep(farm));
 assert.ok(trade.advance(farm,"cancel",premium.key).ok);
 assert.equal(farm.market.stock.carrot,onHand);
 assert.equal(farm.coins,price);
 assert.equal(bakery.canServe(farm,1),true);
 assert.equal(production.grades(farm,"baked",bakeId).premium,2);
});

test("premium pickup rejects old stock, grants full payment once, and pauses grace in management",()=>{
 const farm=shop(4,2);
 farm.bakery.trade.reputation=75;
 const order=trade.offer(farm),start=farm.coins;
 assert.ok(trade.advance(farm,"accept",order.key).ok);
 assert.match(trade.pickupBlock(farm,order?trade.offer(farm):null),/opens one/);
 add(farm,bakeId,"standard",8);
 farm.dayClock=order.due;
 assert.match(trade.pickupBlock(farm,trade.offer(farm)),/required grade/);
 add(farm,bakeId,"premium",order.items[bakeId]);
 assert.equal(trade.advance(farm,"fulfil",order.key).earned,order.reward-order.deposit);
 assert.equal(farm.coins,start+order.reward);
 assert.equal(trade.advance(farm,"fulfil",order.key).ok,false);
 assert.equal(farm.bakery.products[bakeId],8);
 const next=trade.offer(farm);
 assert.ok(trade.advance(farm,"accept",next.key).ok);
 farm.dayClock=next.due;
 tick(farm,2*HOUR+1000,{menu:true});
 assert.ok(farm.bakery.trade.advance);
 tick(farm,2*HOUR+1000);
 assert.equal(farm.bakery.trade.advance,null);
 assert.equal(farm.coins,start+order.reward);
});

test("booked pickup keeps the quoted payment briefly after the appointment, then discounts it",()=>{
 for(const [delay,factor] of [[HOUR/8,1],[HOUR/2,.8]]){
  const farm=shop(2),order=trade.offer(farm),balance=farm.coins;
  assert.ok(trade.advance(farm,"accept",order.key).ok);
  add(farm,bakeId,"standard",order.items[bakeId]);
  farm.dayClock=order.due;
  tick(farm,delay);
  assert.ok(trade.advance(farm,"fulfil",order.key).ok);
  assert.equal(farm.coins-balance,Math.round(order.reward*factor));
 }
});

test("closing stops arrivals, honors waiting customers, and trainees use scheduled work hours",()=>{
 let farm=shop(4);
 farm.bakery.nextOrderAt=0;
 farm.dayClock=7.6*HOUR;
 customer(farm,1);
 add(farm,bakeId,"standard",2);
 tick(farm,30000);
 assert.equal(farm.bakery.orders.length,1);
 assert.ok(bakery.serve(farm,1).ok);
 farm.dayClock=DAY;
 assert.ok(trade.toggle(farm).ok);
 tick(farm,30000);
 assert.equal(farm.bakery.orders.length,0);
 assert.ok(bakery.hireStaff(farm,"baker").ok);
 farm.dayClock=DAY+7*HOUR;
 const key="bakery:baker",row=ops.roster(farm).find(row=>row.key===key);
 const novice=bakery.staffDelay(farm,"baker"),quote=ops.practiceQuote(farm,row);
 assert.ok(quote.duration>DAY*.65);
 assert.equal(quote.study,3*HOUR);
 assert.ok(ops.train(farm,{key}).ok);
 const end=farm.operations.staff[key].trainingUntil;
 farm=reload(farm);
 farm.dayClock=2*DAY+HOUR;
 bakery.tickPayroll(farm);
 assert.equal(bakery.staffStatus(farm,"baker"),"training");
 assert.equal(ops.finishTraining(farm,end-1),false);
 assert.equal(ops.finishTraining(farm,end),true);
 farm.operations.staff[key].shifts=18;
 assert.ok(bakery.staffDelay(farm,"baker")<novice*.8);
 assert.ok(bakery.staffDelay(farm,"baker")>=1400);
});

test("an active player can prepare, sell and recover two overlapping batches at each bakery tier",()=>{
 for(const level of [1,3,5]){
  const farm=shop(level,level===5?2:0),needed=bakery.recipeInputs(bakeId);
  add(farm,bakeId,"standard",2);
  customer(farm,1);
  const ready=()=>{
   for(let index=0;index<needed.length;index++){assert.ok(bakery.prepareIngredient(farm,bakeId,index).ok);tick(farm,1200,{manual:true});}
   assert.equal(bakery.mixPrep(farm).complete,true);tick(farm,1000,{manual:true});
  };
  ready();
  const first=bakery.placePreparedBake(farm,0);
  assert.ok(first.ok);
  assert.ok(bakery.serve(farm,1).ok);
  ready();
  if(level>1)assert.ok(bakery.placePreparedBake(farm,1).ok);
  while(farm.bakery.jobs.length){
   tick(farm,4000,{manual:true});
   for(const job of farm.bakery.jobs.slice())if(bakery.bakeStage(farm.bakery,job).collecting){
    assert.equal(bakery.bakeStage(farm.bakery,job).label,"Ready");
    assert.ok(bakery.unloadBake(farm,job.id).ok);
   }
  }
  if(level===1){
   const second=bakery.placePreparedBake(farm,0);
   assert.ok(second.ok);
   tick(farm,second.job.dueAt-farm.bakery.clock,{manual:true});
   assert.ok(bakery.unloadBake(farm,second.job.id).ok);
  }
  assert.equal(rules.artisan.total(farm,"baked",bakeId),4);
  assert.equal(farm.artisan.xp,200);
  // Automatic arrivals may have used ID 2 while the ovens were running.
  // Reserve a new ID rather than accidentally creating two customers with the same ID.
  const orderId=farm.bakery.nextOrderId++;
  assert.ok(!farm.bakery.orders.some(order=>order.id===orderId));
  customer(farm,orderId);
  const order=farm.bakery.orders.find(order=>order.id===orderId);
  const quote=bakery.orderQuote(farm,order),coins=farm.coins;
  assert.equal(quote.count,2);
  assert.equal(bakery.canServe(farm,orderId),true);
  assert.equal(bakery.serve(farm,orderId).ok,true);
  assert.equal(farm.coins-coins,quote.earned);
  assert.equal(rules.artisan.total(farm,"baked",bakeId),2);
  assert.equal(bakery.serve(farm,orderId,undefined,"",true).ok,false);
  assert.equal(farm.coins-coins,quote.earned);
 }
});

 test("28 oven slots are available and persisted; artisan bakery goods cannot be routed to Market",()=>{
 const f=shop(bakery.BAKERY_TIERS.length-1);
 assert.equal(bakery.BAKERY_TIERS[f.bakery.level].slots,28);
 f.bakery.pantry={flour:300,sugar:300,milk:300,eggs:300};
 f.market.stock.carrot=300;f.bakery.pantryLevel=2;
 for(let i=0;i<28;i++)assert.ok(bakery.placeBake(f,bakeId,i).ok,"oven "+i);
 const restored=reload(f);
 assert.equal(restored.bakery.jobs.length,28);
 rules.artisan.put(restored,"baked",bakeId,"signature","standard",2);
 const lot=rules.artisan.lots(restored,"baked",bakeId)[0];
 assert.equal(rules.artisan.transfer(restored,"baked",lot.code,"market",2).ok,false);
 assert.equal(rules.artisan.total(restored,"baked",bakeId),2);
 });
