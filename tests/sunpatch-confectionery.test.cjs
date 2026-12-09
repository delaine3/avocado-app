const test=require("node:test");
const assert=require("node:assert/strict");
const rules=require("../public/games/sunpatch-simple/core");
const market=require("../public/games/sunpatch-simple/market-core");
const bakery=require("../public/games/sunpatch-simple/bakery-core");
const spec=require("../public/games/sunpatch-simple/confectionery-core");
const game=rules.confectionery;
function farm(){
 const s=rules.initial();
 Object.assign(s,{unlocked:48,coins:1000000,harvests:1000,market:market.initial(),bakery:bakery.initial(),farmhouse:6});
 s.bakery.level=5;s.market.tier=2;s.bakery.pantryLevel=2;
 assert.ok(bakery.upgradeFactory(s,"chocolateFactory").ok);
 for(const k of ["sugar","milk","butter","eggs","chocolate","cream"])s.bakery.pantry[k]=100;
 for(const k of ["cacao","strawberry","blueberry","kiwi"])s.production.reserve[k]=100;
 return s;
}
for(const id of spec.IDS)test(id+" can merge, produce stock, and reload",()=>{
 const s=farm();
 game.choose(s,spec.COLLECTIONS.findIndex(c=>c.ids.includes(id)));
 const initial=Object.fromEntries(Object.keys(spec.FAMILIES[id].inputs).map(k=>[k,game.available(s,k)]));
 assert.equal(game.prepare(s,id).count,8);
 for(let shot=0;shot<2;shot++){
  game.selectNext(s,id);
  assert.ok(game.launch(s,210,100,210).ok);
  for(let i=0;i<240;i++)game.step(s,1/60);
 }
 for(const [k,n] of Object.entries(spec.FAMILIES[id].inputs))assert.equal(game.available(s,k),initial[k]-n);
 const t=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(game.remaining(t,id),6);
 assert.equal(game.board(t).pieces.length,1);
 assert.equal(game.board(t).pieces[0].level,1);
 assert.equal((t.market.stock[id]||0)+(t.bakery.pantry[id]||0),1);
 assert.ok(market.goods.includes(id));
 assert.ok(bakery.factoryQuote(s,id).count>0);
});
test("full storage prevents item loss; packing cannot duplicate inventory",()=>{
 const s=farm(),b=game.board(s);
 s.bakery.pantry.turkishDelight=bakery.pantryCapacity(s);
 s.market.stock.turkishDelight=market.stockCapacity(s);
 b.pieces=[{id:1,family:"turkishDelight",level:0,x:100,y:100,vx:0,vy:0},{id:2,family:"turkishDelight",level:0,x:110,y:100,vx:0,vy:0}];
 assert.equal(game.step(s,1/60).length,0);
 assert.equal(b.pieces.length,2);
 assert.ok(game.pack(s,1));
 assert.equal(b.pieces.length,1);
 assert.equal(s.bakery.pantry.turkishDelight,bakery.pantryCapacity(s));
});
test("ingredient shortages do not deduct partial inputs and old chocolate remains available",()=>{
 const s=farm();
 s.bakery.pantry.sugar=0;s.market.stock.sugar=1;s.production.reserve.sugar=0;
 game.selectNext(s,"turkishDelight");
 assert.equal(game.prepare(s).ok,false);
 assert.equal(game.launch(s,210,100,210).ok,false);
 assert.equal(s.market.stock.sugar,1);
 assert.ok(bakery.FACILITIES.chocolateFactory.products.includes("chocolate"));
});

test("a straight shot can reach the far rail, rebound, and transfer momentum to a different sweet",()=>{
 const s=farm();
 assert.ok(game.prepare(s).ok);
 const path=game.guide(s,210,0,210).points;
 assert.ok(path.some(p=>p.y===spec.RADII[0]));
 assert.ok(path.at(-1).y>spec.RADII[0]);
 assert.ok(game.launch(s,210,0,210).ok);
 const shot=game.board(s).pieces[0];
 let hitFarRail=false;
 for(let i=0;i<420;i++){
  game.step(s,1/120);
  if(shot.y<=spec.RADII[0]+1&&shot.vy>0)hitFarRail=true;
 }
 assert.ok(hitFarRail);
 const b=game.board(s);
 b.pieces=[{id:1,family:"turkishDelight",level:0,x:200,y:160,vx:0,vy:-440},
  {id:2,family:"caramel",level:1,x:200,y:113,vx:0,vy:0}];
 for(let i=0;i<8;i++)assert.deepEqual(game.step(s,1/120),[]);
 assert.ok(b.pieces[1].vy<0);
 assert.equal(game.remaining(s,"turkishDelight"),7);
});

test("a blocked or invalid shot preserves the prepared tray and ingredients",()=>{
 const s=farm();
 assert.ok(game.prepare(s).ok);
 assert.equal(game.prepare(s).ok,false);
 const stock=s.bakery.pantry.sugar;
 game.board(s).pieces.push({id:1,family:"caramel",level:0,x:210,y:spec.LAUNCH,vx:0,vy:0});
 assert.equal(game.launch(s,210,0,210).ok,false);
 assert.equal(game.launch(s,NaN,0,130).ok,false);
 assert.equal(game.remaining(s,"turkishDelight"),8);
 assert.equal(s.bakery.pantry.sugar,stock);
});

test("a cascade makes real inventory and a tasting order pays once without consuming goods",()=>{
 let s=farm(),b=game.board(s);
 b.orders.turkishDelight={count:4,best:0,completed:0};
 b.pieces=[
  {id:1,family:"turkishDelight",level:1,x:180,y:180,vx:0,vy:0},
  {id:2,family:"turkishDelight",level:1,x:180,y:214,vx:0,vy:0},
  {id:3,family:"turkishDelight",level:2,x:230,y:197,vx:0,vy:0}
 ];
 const balance=s.coins,events=game.step(s,1/60);
 assert.deepEqual(events.map(e=>e.level),[2,3]);
 assert.equal(s.coins,balance+137);
 assert.equal(game.order(s,"turkishDelight").completed,1);
 const grade=(state,grade)=>["pantry","market"].reduce((count,from)=>
  count+(rules.production.grades(state,from,"turkishDelight")[grade]||0),0);
 assert.equal(grade(s,"standard"),1);
 assert.equal(grade(s,"premium"),1);
 s=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(game.step(s,1/60),[]);
 assert.equal(s.coins,balance+137);
 assert.equal(game.order(s,"turkishDelight").count,0);
});

test("preparing ingredients preserves retail commitments and the grade of contracted stock",()=>{
 const s=farm();
 s.bakery.pantry.sugar=0;
 s.market.stock.sugar=6;
 rules.production.add(s,"market","sugar",{standard:3,premium:3});
 s.market.orders=[{dueAt:s.market.clock+1000,items:{sugar:1}}];
 s.production.commercial.order={accepted:true,due:2,items:{sugar:3},grade:"premium"};
 assert.ok(game.prepare(s).ok);
 assert.deepEqual(rules.production.grades(s,"market","sugar"),{standard:1,premium:3});
 assert.equal(s.market.stock.sugar,4);
});

test("older crowded tables restore pieces without creating free merges or inventory",()=>{
 const s=farm(),b=game.board(s);
 delete s.confectionery.layout;
 b.pieces=[{family:"turkishDelight",level:0,x:80,y:140},{family:"turkishDelight",level:0,x:107,y:140}];
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(game.board(restored).pieces.length,2);
 assert.equal(game.remaining(restored,"turkishDelight"),0);
 assert.deepEqual(game.step(restored,1/60),[]);
 assert.equal(game.board(restored).earned,0);
});
