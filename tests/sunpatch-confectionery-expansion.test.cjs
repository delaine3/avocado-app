const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../public/games/sunpatch-simple/core");
require("../public/games/sunpatch-simple/market-core");
const B=require("../public/games/sunpatch-simple/bakery-core");
const C=require("../public/games/sunpatch-simple/confectionery-core");
const {dispatch}=require("../scripts/sunpatch-grocery-test-helpers.cjs");
const G=R.grocery,P=R.production,table=R.confectionery;
function farm(){
 const f=R.initial();
 f.unlocked=48;f.coins=3000000;f.bakery.level=4;f.bakery.factories.chocolateFactory.tier=3;
 f.confectionery.unlockedCount=C.IDS.length;
 return f;
}
test("old boards, paid batches and legacy stock survive repeated load and unlock the boutique",()=>{
 let f=farm();
 f.confectionery.boards.length=3;f.confectionery.unlockedCount=13;
 f.confectionery.boards[2].goals.peachSweets=5;
 for(const [i,b] of f.confectionery.boards.entries()){
  const family=C.COLLECTIONS[i].ids[0];
  b.prepared[family]=4;
  b.pieces.push({id:1,x:100,y:100,vx:0,vy:0,family,level:2,handcrafted:true});
 }
 for(const family of C.IDS.slice(0,13)){
  f.bakery.pantry[family]=21;P.add(f,"pantry",family,{premium:11});
  R.artisan.put(f,"reserve",family,"signature","certified",3,12);
 }
 for(let i=0;i<2;i++)f=R.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(f.confectionery.unlockedCount,14);
 assert.equal(f.confectionery.boards.length,5);
 assert.ok(table.choose(f,3));
 assert.equal(table.choose(f,4),false);
 assert.equal(C.COLLECTIONS[3].name,"Candy Boutique");
 for(const [i,b] of f.confectionery.boards.slice(0,3).entries()){
  const family=C.COLLECTIONS[i].ids[0];
  assert.equal(b.prepared[family],4);assert.equal(b.pieces[0].family,family);assert.ok(b.pieces[0].handcrafted);
 }
 for(const family of C.IDS.slice(0,13)){
  assert.equal(C.productAt(family,2),family);
  assert.equal(P.grades(f,"pantry",family).premium,11);
  assert.equal(R.artisan.total(f,"reserve",family),3);
  assert.equal(C.FAMILIES[family].products.reduce((n,id)=>n+(f.bakery.pantry[id]||0),0),21);
 }
});
test("all registered collisions pay the exact output once, including terminal merges",()=>{
 assert.equal(C.IDS.length,19);
 assert.equal(new Set(C.PRODUCT_IDS).size,87);
 for(const [index,c] of C.COLLECTIONS.entries())for(const family of c.ids){
  const f=farm();assert.ok(table.choose(f,index));
  const board=table.board(f),line=C.FAMILIES[family];
  for(let level=0;level<5;level++){
   board.pieces=[1,2].map(id=>({id,family,level,x:150+id,y:150,vx:0,vy:0}));
   const [e]=table.step(f,1/60),expected=Math.min(level+1,4);
   assert.equal(C.PRODUCTS[e.product].name,line.stages[expected]);
   assert.equal(C.PRODUCTS[e.product].level,expected);
   assert.equal(board.pieces.length,Number(level<4));
   assert.equal(f.bakery.pantry[e.product],level===4?2:1);
   assert.equal(line.products.reduce((sum,id)=>sum+(f.bakery.pantry[id]||0),0),level+1);
  }
 }
});
test("a trained confectioner can produce each SKU from real inputs, including finished starters",()=>{
 for(const id of C.PRODUCT_IDS){
  const f=farm(),role="chocolateOperator";
  Object.assign(f.bakery.staff[role],{hired:true,paidUntil:R.WORKER_DAY_MS*3,skills:[id]});
  for(const key of Object.keys(C.PRODUCTS[id].inputs)){
   assert.ok(R.CROPS[key]||B.PROCESSING[key]||P.PRODUCTS[key],key);
   (R.CROPS[key]?f.market.stock:f.bakery.pantry)[key]=50;
  }
  B.tick(f,1);
  const job=f.bakery.factories.chocolateFactory.jobs[0];
  assert.equal(job?.product,id,id);
  assert.ok(Object.keys(C.PRODUCTS[id].inputs).some(key=>(R.CROPS[key]?f.market.stock:f.bakery.pantry)[key]<50));
  B.tick(f,job.dueAt-f.bakery.clock);
  assert.equal(P.stockBalance(f,"pantry",id).total,job.count,id);
 }
});
test("each sweet travels by tractor through receiving, storage, shelf and checkout",()=>{
 for(const id of C.PRODUCT_IDS){
  const f=farm(),cold=id==="ivoryAtelier_stage3",type=cold?"chill":"dry";
  assert.ok(G.buy(f).ok);assert.ok(G.build(f,type).ok);
  if(cold)assert.ok(G.build(f,"cold").ok);
  const index=cold?1:0;
  assert.ok(G.assign(f,index,id).ok,id);
  for(const role of ["groceryClerk","groceryStocker"])Object.assign(f.bakery.staff[role],{hired:true,paidUntil:R.WORKER_DAY_MS*3});
  f.bakery.pantry[id]=6;
  assert.ok(dispatch(R,f,id,"pantry").ok,id);
  const box=f.grocery.box;
  assert.equal(box.id,id);assert.equal(box.stage,"truck");
  for(const duty of ["unload","store"]){
   assert.ok(G.workerPickup(f,"groceryClerk",box,duty).ok,id);
   assert.ok(G.workerFinish(f,"groceryClerk",box,duty,type).ok,id);
  }
  assert.equal(f.grocery.backroom[id],6);
  const cargo=G.workerPack(f,"groceryStocker",id,index);
  assert.ok(G.workerFinish(f,"groceryStocker",cargo,"stock",index).ok,id);
  assert.ok(G.arrive(f));const q=f.grocery.queue[0];q.ready=true;
  assert.deepEqual(q.basket,{[id]:2});
  assert.ok(G.scan(f,q.id).ok);
  const balance=f.coins;
  assert.equal(G.pay(f,q.id).earned,P.unit(id)*2);
  assert.equal(f.coins-balance,P.unit(id)*2);
  assert.equal(G.displayCount(f,id),4);assert.equal(f.grocery.stock[id],4);
  assert.equal(G.pay(f,q.id).ok,false);
 }
});
test("a secondary compartment drives production until the exact goods are in freight",()=>{
 const f=farm(),id="appleBoutique_stage3";
 assert.ok(G.buy(f).ok);
 assert.ok(G.assign(f,0,"appleSweets",0).ok);
 assert.ok(G.assign(f,0,id,2).ok);
 assert.equal(G.groceryDemand(f)[id],3);
 R.artisan.put(f,"grocery-reserved",id,"signature","certified",2,8);
 f.logistics.groceryFreight[id]=1;
 assert.equal(G.groceryDemand(f)[id],0);
 assert.equal(G.groceryDemand(f).appleSweets,3);
});
test("a completed boutique unlocks the atelier and each table retains its own paid pieces",()=>{
 let f=farm();
 f.confectionery.unlockedCount=16;
 f.confectionery.boards.length=4;
 const boutique=f.confectionery.boards[3];
 boutique.goals.appleBoutique=5;
 boutique.prepared.appleBoutique=2;
 f=R.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(f.confectionery.unlockedCount,17);
 assert.equal(C.COLLECTIONS[4].name,"Chocolate Atelier");
 assert.ok(table.choose(f,4));
 f.bakery.pantry.chocolate=2;f.bakery.pantry.cream=2;
 assert.ok(table.prepare(f,"chocolateAtelier").ok);
 assert.ok(table.launch(f,210,90,210).ok);
 assert.equal(P.stockBalance(f,"pantry","chocolateAtelier_stage0").total,0);
 f=R.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(table.board(f).pieces[0].family,"chocolateAtelier");
 assert.equal(table.remaining(f,"chocolateAtelier"),7);
 assert.ok(table.choose(f,3));
 assert.equal(table.remaining(f,"appleBoutique"),2);
 assert.equal(table.board(f).pieces.length,0);
});
test("both expansion boards use the exact retail art for every sweet, excluding the raw apple",()=>{
 const manifest=require("../public/games/sunpatch-simple/sprites/confectionery-v3/manifest.json");
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 const bakeryArt=require("../public/games/sunpatch-simple/bakery-art");
 for(const family of C.COLLECTIONS.slice(3).flatMap(c=>c.ids)){
  for(const entry of manifest.families[family]){
   const id=C.productAt(family,entry.stage);
   assert.equal(entry.label,C.FAMILIES[family].stages[entry.stage]);
   if(id==="apple"){assert.equal(C.PRODUCTS[id],undefined);continue;}
   assert.equal(new URL(entry.file,"https://example.org"+art.path).pathname,bakeryArt.retail(id));
   assert.equal(G.fits("cold",id),id==="ivoryAtelier_stage3");
   assert.equal(G.fits("ambient",id),id!=="ivoryAtelier_stage3");
  }
 }
});
