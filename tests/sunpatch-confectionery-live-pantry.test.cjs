const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const dir=path.join(__dirname,"../public/games/sunpatch-simple");
const rules=require(dir+"/core"),bakery=require(dir+"/bakery-core"),market=require(dir+"/market-core"),spec=require(dir+"/confectionery-core");
const source=fs.readFileSync(dir+"/confectionery-ui.js","utf8"),game=rules.confectionery;
function farm(){
 const f=rules.initial();
 Object.assign(f,{unlocked:48,coins:1000000,harvests:1000,market:market.initial(),bakery:bakery.initial(),farmhouse:6});
 f.bakery.level=5;f.bakery.pantryLevel=2;f.market.tier=2;
 assert.ok(bakery.upgradeFactory(f,"chocolateFactory").ok);
 f.confectionery.unlockedCount=spec.IDS.length;
 return f;
}
// Run the actual UI handlers and frame callback with a controllable, minimal DOM.
// Artwork can be deliberately left loading; no browser or new timers are needed.
function harness(f,loaded=false){
 let now=10000,seq=0,reads=0;const frames=new Map(),nodes=new Map();
 class Node{
  constructor(){this.dataset={};this.options=[];this.listeners={};this.writes=0;this._text="";this.classList={toggle(){},add(){},remove(){}};}
  set textContent(text){this._text=String(text);this.writes++;}
  get textContent(){return this._text;}
  get children(){return this.options;}
  append(...children){this.options.push(...children);}
  replaceChildren(...children){this.options=children;this.writes++;}
  setAttribute(){}
  getAttribute(){return null;}
  getContext(){return {};}
  addEventListener(type,cb){this.listeners[type]=cb;}
  fire(type){this.listeners[type]?.({target:this});}
  querySelector(){return null;}
 }
 const host=new Node();host.querySelector=selector=>{if(!nodes.has(selector))nodes.set(selector,new Node());return nodes.get(selector);};
 const pantry=host.querySelector(".confection-pantry"),pantryList=new Node();pantry.querySelector=()=>pantryList;
 const doc=new Node();doc.hidden=false;doc.createElement=()=>new Node();
 const assets={scene:{table:{status:"idle"}},sprites:Object.fromEntries(spec.IDS.map(id=>[id,spec.FAMILIES[id].stages.map(label=>({file:id+".webp",label,status:"idle"}))]))};
 const art={path:"/",request(){},failed(){return false;},revision(){return 0;},prepare:()=>loaded?Promise.resolve(assets):new Promise(()=>{})};
 const wrapped={...rules,production:{...rules.production,stockTotals(...args){reads++;return rules.production.stockTotals(...args);}}};
 const window={SunpatchSimple:wrapped,SunpatchConfectionery:spec,SunpatchConfectioneryArt:art,SunpatchEstateArt:{icon(){return null;}}};
 vm.runInNewContext(source,{window,document:doc,matchMedia:()=>({matches:false}),Option:class{constructor(text,value){this.text=text;this.value=value;}},
  ResizeObserver:class{observe(){}},performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq;},
  cancelAnimationFrame:id=>frames.delete(id),setTimeout(){throw Error("Unexpected timer");},setInterval(){throw Error("Unexpected timer");},console});
 const ui=window.SunpatchConfectioneryUI.mount({host,getFarm:()=>f,onChange(){}});
 const frame=at=>{now=at;assert.equal(frames.size,1,"Only the existing animation callback may be scheduled");const [id,fn]=frames.entries().next().value;frames.delete(id);fn(at);};
 return {ui,frame,doc,frames,pantry,pantryList,find:host.querySelector,get reads(){return reads;}};
}
const line=f=>spec.FAMILIES[game.family(f)].products.map(id=>{
 const total=rules.production.stockTotals(f,"pantry")[id]||0,crafted=total-(f.bakery.pantry[id]||0);
 return [spec.PRODUCTS[id].name,"×"+total,crafted?crafted+" handcrafted":undefined];
});
const rows=h=>h.pantryList.options.map(row=>[row.options[0].textContent,row.options[1].textContent,row.options[1].title]);
function expand(h){h.pantry.open=true;h.pantry.fire("toggle");}
const totals=(pantry,reserve)=>"Sent this session · "+pantry+" to Pantry · "+reserve+" to Reserve";

test("live confectionery pantry matches Bakery Supplies for the selected family, switches immediately and refreshes only while visible",()=>{
 const f=farm();
 for(const [i,id] of Object.keys(spec.PRODUCTS).entries()){
  f.bakery.pantry[id]=i+1;
  rules.artisan.put(f,"pantry",id,"signature","certified",i+2,8);
  f.production.reserve[id]=123;f.market.stock[id]=456;
 }
 const h=harness(f),pantry=h.pantryList,session=h.find(".confection-totals"),choice=h.find("[data-collection]");
 h.ui.show();assert.equal(h.reads,0,"Collapsed pantry performs no stock reads");expand(h);assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(0,0));assert.equal(h.reads,1);
 choice.value=1;choice.fire("change");assert.equal(f.confectionery.selected,1);
 assert.deepEqual(rows(h),line(f),"New table must be displayed before a later frame");assert.equal(h.reads,2);
 f.bakery.pantry.blueberryJam+=5;rules.artisan.put(f,"pantry","blueberryJam","signature","certified",2,8);
 h.frame(10999);assert.equal(h.reads,2,"No extra reads before the existing one-second interval");
 h.frame(11000);assert.equal(h.reads,3);assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(0,0));
 const writes=pantry.writes;h.frame(12000);assert.equal(h.reads,4);assert.equal(pantry.writes,writes,"Unchanged stock must not rewrite the DOM");
 h.doc.hidden=true;h.doc.fire("visibilitychange");assert.equal(h.frames.size,0);
 f.bakery.pantry.strawberryJam=0;h.doc.hidden=false;h.doc.fire("visibilitychange");
 assert.deepEqual(rows(h),line(f),"Returning to the visible table refreshes immediately");assert.equal(h.frames.size,1);
 h.ui.hide();assert.equal(h.frames.size,0);const reads=h.reads;h.doc.fire("visibilitychange");assert.equal(h.reads,reads);
});

test("real ordinary and handcrafted merge deposits refresh once per frame; reserve deliveries never inflate pantry or session stock",async()=>{
 const f=farm(),id=spec.productAt("turkishDelight",1),h=harness(f,true),session=h.find(".confection-totals");
 h.ui.show();expand(h);await new Promise(setImmediate);
 h.frame(10000);
 const piece=(id,x,handcrafted=false)=>({id,family:"turkishDelight",level:0,x,y:150,vx:0,vy:0,handcrafted});
 game.board(f).pieces=[piece(900,100),piece(901,110),piece(902,300,true),piece(903,310,true)];
 const reads=h.reads;h.frame(10034);
 const balance=rules.production.stockBalance(f,"pantry",id);
 assert.ok(balance.ordinary>0);assert.ok(balance.handcrafted>0);
 assert.equal(h.reads,reads+1,"Multiple deposits in a frame use one pantry read");
 assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(balance.total,0));
 f.bakery.pantry[id]=bakery.pantryCapacity(f)-balance.handcrafted;
 game.board(f).pieces=[piece(910,180),piece(911,195)];
 h.frame(10068);
 assert.equal(rules.production.stockBalance(f,"reserve",id).total,1);
 assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(balance.total,1));
 // Consuming a pantry ingredient later changes live stock, not the delivery tally.
 f.bakery.pantry[id]-=3;h.frame(11068);assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(balance.total,1));
 h.ui.hide();h.ui.show();assert.deepEqual(rows(h),line(f));assert.equal(session.textContent,totals(0,0));h.ui.hide();
});
