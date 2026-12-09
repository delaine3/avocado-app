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
 for(let shot=0;shot<2;shot++){
  game.selectNext(s,id);
  assert.ok(game.launch(s,210,100,210).ok);
  for(let i=0;i<240;i++)game.step(s,1/60);
 }
 for(const [k,n] of Object.entries(spec.FAMILIES[id].inputs))assert.equal(game.available(s,k),initial[k]-2*n);
 const t=rules.normalize(JSON.parse(JSON.stringify(s)));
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
 assert.equal(game.launch(s,210,100,210).ok,false);
 assert.equal(s.market.stock.sugar,1);
 assert.ok(bakery.FACILITIES.chocolateFactory.products.includes("chocolate"));
});
