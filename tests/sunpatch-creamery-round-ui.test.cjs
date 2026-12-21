const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core"),bakery=require(base+"bakery-core"),drop=require(base+"creamery-drop-core");
require(base+"market-core");

// Exercise the mounted controls with real inventory, merge rewards and production quotes.
class Element {
 constructor(){
  this.children=[];this.dataset={};this.value="";this.classList={add(){},remove(){}};
  this.nodes=new Map();
 }
 querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,new Element());return this.nodes.get(key);}
 getContext(){return new Proxy({},{get:()=>()=>({addColorStop(){}})});}
 getBoundingClientRect(){return {width:0,height:0};}
 focus(){}
 addEventListener(){}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 get lastChild(){return this.children.at(-1);}
 get childElementCount(){return this.children.length;}
}

test("Creamery results retain merge rewards when the player buys or skips extra production",()=>{
 let nextFrame;
 Object.assign(global,{window:global,Image:class{},matchMedia:()=>({matches:true}),Option:class{},
  requestAnimationFrame:callback=>{nextFrame=callback;return 1;},cancelAnimationFrame(){},ResizeObserver:class{observe(){}},
  document:{createElement:()=>new Element(),addEventListener(){}}});
 require(base+"creamery-drop-ui");
 const farm=rules.initial();
 farm.bakery.factories.creamery.tier=1;farm.bakery.level=3;farm.market.tier=2;
 farm.coins=85000;farm.bakery.pantry.milk=100;
 const round=farm.bakery.creameryRound=drop.create("cultured");
 Object.assign(round,{drops:2,merges:1,best:1,discovered:[1]});
 round.events.push({tier:1});bakery.stepCreamery(farm,0,"pantry");
 assert.equal(round.produced,3);
 assert.deepEqual(drop.normalize(round).rewards,round.rewards);
 const host=new Element(),el=selector=>host.querySelector(selector);
 const ui=SunpatchCreameryDropUI.mount({host,dialog:new Element(),getFarm:()=>farm,
  onChange(){},onProgress(){},onExit(){},destination:()=>"split"});
 ui.show();
 const amasi=el("[data-inventory]").children.find(row=>row.dataset.product==="amasi");
 assert.equal(amasi.lastChild.textContent,String(rules.production.stockBalance(farm,"pantry","amasi").total));
 el("[data-discard]").onclick();
 assert.equal(el(".cd-claim").hidden,false);
 el("[data-menu-back]").onclick();
 assert.equal(el(".cd-overlay").hidden,true);
 el("[data-discard]").onclick();
 assert.equal(el("[data-claim]").disabled,false);
 el("[data-claim]").onclick();
 assert.equal(el("[data-menu-title]").textContent,"Round complete");
 assert.equal(farm.bakery.creameryRound,null);
 assert.ok(el("[data-receipt]").children.some(row=>row.children[0].textContent==="Processing paid"));
 ui.hide();

 farm.bakery.creameryRound=Object.assign(drop.create("cultured"),{status:"overflow"});
 ui.show();
 assert.equal(el("[data-menu-back]").hidden,true);
 assert.equal(el(".cd-claim").hidden,true);
 const coins=farm.coins;
 el("[data-resume]").onclick();
 assert.equal(farm.bakery.creameryRound,null);
 assert.equal(farm.coins,coins);
 ui.hide();

 // A normal workshop opening defaults extra batches to split. Merge rewards
 // must still reach the pantry, even for ready-to-sell frozen desserts.
 const frozen=farm.bakery.creameryRound=drop.create("frozen");
 frozen.drops=2;
 frozen.bodies=[1,2].map(id=>({id,tier:0,x:150+id,y:250,vx:0,vy:0,a:0,spin:0}));
 frozen.serial=3;
 ui.show();
 const count=id=>el("[data-inventory]").children.find(row=>row.dataset.product===id).lastChild.textContent;
 assert.equal(count("vanillaIceCream"),"0");
 nextFrame(100);nextFrame(117);
 assert.equal(frozen.merges,1);
 assert.equal(count("vanillaIceCream"),"1");
 assert.equal(count("strawberryIceCream"),"2");
 assert.equal(rules.production.stockBalance(farm,"pantry","strawberryIceCream").total,2);
 ui.hide();
});
