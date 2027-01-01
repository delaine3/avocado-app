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
 for(const k of ["cacao","strawberry","blueberry","kiwi","orange","apple","cherry","grape","peach"])s.production.reserve[k]=100;
 return s;
}
for(const id of spec.IDS)test(id+" can merge, produce stock, and reload",()=>{
 const s=farm();
 s.confectionery.unlockedCount=spec.UNLOCK_ORDER.indexOf(id)+1;
 assert.ok(game.choose(s,spec.COLLECTIONS.findIndex(c=>c.ids.includes(id))));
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
 const result=spec.productAt(id,1);
 assert.equal((t.market.stock[result]||0)+(t.bakery.pantry[result]||0),0);
 assert.equal(rules.artisan.total(t,"market",result),0);
 assert.equal(rules.artisan.total(t,"pantry",result),1);
 if(result!==id)assert.equal(rules.production.stockBalance(t,"pantry",id).total,0);
 assert.equal(t.artisan.xp,0,"a single intermediate merge is not a completed tasting order");
 assert.ok(market.goods.includes(id));
 assert.ok(bakery.factoryQuote(s,id).count>0);
 assert.ok(market.goods.includes(result));
 assert.ok(bakery.factoryQuote(s,result).count>0);
});
test("full storage prevents item loss; packing cannot duplicate inventory",()=>{
 const s=farm(),b=game.board(s);
 const result=spec.productAt("turkishDelight",1);
 s.bakery.pantry[result]=bakery.pantryCapacity(s);
 s.market.stock.turkishDelight=market.stockCapacity(s);
 s.production.reserve[result]=rules.production.reserveCapacity(s);
 b.pieces=[{id:1,family:"turkishDelight",level:0,x:100,y:100,vx:0,vy:0},{id:2,family:"turkishDelight",level:0,x:110,y:100,vx:0,vy:0}];
 assert.equal(game.step(s,1/60).length,0);
 assert.equal(b.pieces.length,2);
 assert.ok(game.pack(s,1));
 assert.equal(b.pieces.length,1);
 assert.equal(s.bakery.pantry[result],bakery.pantryCapacity(s));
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
  count+(rules.production.grades(state,from,grade==="standard"?"turkishDelight":"turkishDelight_stage3")[grade]||0),0);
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

test("first and terminal merges report and immediately credit real deposits",()=>{
 const s=farm(),b=game.board(s);
 for(const level of [0,4]){
  const id=spec.productAt("turkishDelight",level+1);
  const before=[s.bakery.pantry[id]||0,s.market.stock[id]||0];
  const piece=(id,x)=>({id,family:"turkishDelight",level,x,y:150,vx:0,vy:0});
  b.pieces=[piece(900,190),piece(901,206)];
  const [event]=game.step(s,1/60);
  assert.deepEqual(event.deposit,{
   pantry:(s.bakery.pantry[id]||0)-before[0],
   market:(s.market.stock[id]||0)-before[1],
   grade:level===0?"standard":"premium"
  });
  assert.equal(event.deposit.pantry+event.deposit.market,1);
  assert.equal(b.pieces.length,level===0?1:0);
 }
});

test("table projection tap coordinates follow the visible rails at both ends and through the interior",()=>{
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 assert.ok(art.project(0,0).x>art.project(0,1).x);
 assert.ok(art.project(1,0).x<art.project(1,1).x);
 for(const x of [0,.13,.5,.83,1])for(const y of [0,.09,.41,.95,1]){
  const p=art.project(x,y),q=art.unproject(p.x,p.y);
  assert.ok(Math.abs(q.x-x)<1e-9&&Math.abs(q.y-y)<1e-9);
 }
});

test("HD manifest covers every saved order product and all five stages",()=>{
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
 const art=require("../public/games/sunpatch-simple/confectionery-art");
 const base=path.join(__dirname,"../public",art.path),manifest=require(path.join(base,"manifest.json")),seen=new Set();
 assert.equal(manifest.stageIndexBase,0);
 assert.deepEqual(Object.keys(manifest.families).sort(),[...spec.IDS].sort());
 for(const id of spec.IDS){
  assert.equal(art.stockIcon(id),art.path+manifest.families[id][2].file+(id==="peachSweets"?"?v=2":""));
  assert.deepEqual(manifest.families[id].map(entry=>entry.stage),[0,1,2,3,4]);
  for(const asset of manifest.families[id]){
   assert.ok(asset.width>150&&asset.height>150);
   const file=fs.readFileSync(path.join(base,asset.file));
   if(asset.file.endsWith(".png")){
    assert.equal(file.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(file.readUInt32BE(16),asset.width);
    assert.equal(file.readUInt32BE(20),asset.height);
    assert.equal(file[24],8);
    assert.equal(file[25],6,"PNG includes RGBA transparency");
   }else{
    assert.ok(asset.file.endsWith(".webp"),"Manifest uses a supported transparent sprite format");
    assert.equal(file.toString("ascii",8,12),"WEBP");
    const encoding=file.toString("ascii",12,16);
    assert.ok(encoding==="VP8X"?file[20]&16:encoding==="VP8L"&&(file.readUInt32LE(21)&(1<<28)),"WebP includes transparency");
   }
   seen.add(crypto.createHash("sha256").update(file).digest("hex"));
  }
 }
 assert.equal(seen.size,spec.IDS.length*5);
 for(const id of ["strawberryJam","blueberryJam"]){
  assert.deepEqual(manifest.families[id].map(a=>a.label),["berry","berry bowl","jar","farmhouse jar","gift basket"]);
  assert.ok(manifest.families[id].every(a=>a.file.endsWith("-rustic.png")));
 }
});


test("the approved pack maps to existing terminal stages and retains the rainbow bowl",()=>{
 const dir="../public/games/sunpatch-simple/sprites/confectionery-v3/";
 const {families}=require(dir+"manifest.json");
 const endings={caramel:"caramel-box",truffles:"chocolate-box",turkishDelight:"turkish-delight-box",
  marshmallow:"marshmallow-bag",whiteChocolate:"white-chocolate-box",fruitGummies:"candy-jar"};
 for(const [id,file] of Object.entries(endings))assert.equal(families[id][4].file,`approved/${file}.webp`);
 assert.equal(families.fruitGummies[2].file,"approved/fruit-gummy-assortment.webp");
 assert.equal(families.fruitGummies[3].file,"sprites/fruitGummies/stage-03-rainbow-bowl.webp");
});

test("new recipes unlock sequentially from five successful merges, never from preparation or a locked selection",()=>{
 let s=farm();
 assert.equal(game.unlocked(s,"turkishDelight"),true);
 assert.equal(game.unlocked(s,"whiteChocolate"),false);
 assert.equal(game.selectNext(s,"whiteChocolate"),false);
 assert.equal(game.prepare(s,"whiteChocolate").ok,false);
 assert.equal(bakery.processingBlock(s,"whiteChocolate").reason,"Unlock this recipe at the Confectionery merge table first");
 assert.equal(game.choose(s,1),false);
 const merge=id=>{
  const b=game.board(s);
  b.pieces=[{id:900,family:id,level:0,x:190,y:150,vx:0,vy:0},{id:901,family:id,level:0,x:206,y:150,vx:0,vy:0}];
  return game.step(s,1/60)[0];
 };
 for(let i=0;i<4;i++)assert.equal(merge("turkishDelight").discovered,null);
 assert.equal(game.progression(s).merges,4);
 assert.equal(merge("turkishDelight").discovered,"whiteChocolate");
 assert.ok(game.unlocked(s,"whiteChocolate"));assert.equal(game.unlocked(s,"caramel"),false);
 s=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.ok(game.unlocked(s,"whiteChocolate"));assert.equal(game.unlocked(s,"caramel"),false);
 for(let i=0;i<5;i++)merge("whiteChocolate");
 assert.ok(game.unlocked(s,"caramel"));assert.equal(game.unlocked(s,"marshmallow"),false);
});
test("legacy prepaid pieces and progress are grandfathered without deleting inventory",()=>{
 const s=farm();delete s.confectionery.progression;delete s.confectionery.unlockedCount;
 s.confectionery.selected=1;s.confectionery.boards[1].prepared.blueberryJam=3;
 const restored=rules.normalize(JSON.parse(JSON.stringify(s)));
 assert.ok(game.unlocked(restored,"blueberryJam"));assert.equal(game.unlocked(restored,"fruitGummies"),false);
 assert.equal(game.remaining(restored,"blueberryJam"),3);
});


test("orchard boards use five crops and exactly 20 finished recipes",()=>{
 const manifest=require("../public/games/sunpatch-simple/sprites/confectionery-v3/manifest.json");
 const art=require("../public/games/sunpatch-simple/confectionery-art"),ids=new Set();
 const f=farm();
 for(const family of spec.COLLECTIONS[2].ids){
  const recipe=family+"Tart";
  f.bakery.licenses[recipe]=true;
  f.bakery.orders=[{items:{[recipe]:6},dueAt:50000}];
  for(const [level,sprite] of manifest.families[family].entries()){
   const id=spec.productAt(family,level);
   if(level===0){
    assert.equal(id,family.replace("Sweets",""));
    assert.deepEqual(bakery.RECIPES[recipe].crops,{[id]:1});
    assert.ok(rules.CROPS[id]);
    assert.equal(bakery.PROCESSING[id],undefined);
    assert.equal(bakery.PROCESSING[family+"_"+sprite.slug],undefined);
    assert.equal(rules.production.isConfectionery(id),false);
    continue;
   }
   ids.add(id);
   assert.equal(art.stockIcon(id).split("?")[0],art.path+sprite.file);
   assert.equal(rules.production.product(id).name,spec.FAMILIES[family].stages[level]);
   assert.equal(rules.production.unit(id),spec.PRODUCTS[id].value);
   assert.equal(bakery.PROCESSING[id].facility,"chocolateFactory");
   assert.equal(bakery.confectioneryProtectedStock(f,id),2);
   f.bakery.pantry[id]=3;
   assert.equal(rules.grocery.available(f,id,"pantry"),1);
   assert.equal(spec.unlocked(f,id),false);
  }
 }
 assert.equal(ids.size,20);
});
test("orchard merges pay exactly the result, with the final sprite reused on clearing",()=>{
 for(const family of spec.COLLECTIONS[2].ids)for(let level=0;level<5;level++){
  const f=farm();f.confectionery.unlockedCount=13;game.choose(f,2);
  const board=game.board(f);
  board.pieces=[1,2].map(id=>({id,family,level,x:180+id,y:180,vx:0,vy:0}));
  const events=game.step(f,1/60);
  assert.equal(events.length,1);
  assert.equal(board.pieces.length,level===4?0:1);
  const result=spec.FAMILIES[family].products[Math.min(3,level)];
  assert.equal(rules.production.grades(f,"pantry",result)[level>=2?"premium":"standard"],1);
  if(board.pieces.length)assert.ok(game.pack(f,board.pieces[0].id));
  assert.equal(spec.FAMILIES[family].products.reduce((n,id)=>n+(f.bakery.pantry[id]||0),0),1);
 }
});
test("legacy orchard stock stays on its displayed product and boards retain family identity",()=>{
 const f=farm(),id="orangeSweets";f.confectionery.unlockedCount=13;game.choose(f,2);
 f.bakery.pantry[id]=7;rules.production.add(f,"pantry",id,{premium:4});
 rules.artisan.put(f,"pantry",id,"signature","premium",2,7);
 game.board(f).pieces=[{id:1,family:id,level:3,x:140,y:140,vx:0,vy:0}];
 const saved=rules.normalize(JSON.parse(JSON.stringify(f)));
 assert.equal(spec.productAt(id,2),id);
 assert.equal(rules.production.stockBalance(saved,"pantry",id).total,9);
 assert.equal(rules.production.grades(saved,"pantry",id).premium,4);
 assert.equal(game.board(saved).pieces[0].family,id);
 assert.equal(game.board(saved).pieces[0].level,3);
 assert.ok(game.pack(saved,1));
 assert.equal(rules.artisan.total(saved,"pantry",id),2);
});
test("launching and packing orchard starters do not mint inventory",()=>{
 const f=farm();f.confectionery.unlockedCount=13;game.choose(f,2);
 const family="peachSweets";
 assert.ok(game.prepare(f,family).ok);
 game.selectNext(f,family);
 assert.ok(game.launch(f,210,100,210).ok);
 const starter=game.board(f).pieces[0];
 assert.equal(starter.family,family);
 assert.ok(game.pack(f,starter.id));
 for(const id of spec.FAMILIES[family].products)
  for(const loc of ["pantry","market","reserve"])assert.equal(rules.production.stockBalance(f,loc,id).total,0);
});
