const test=require("node:test");
const assert=require("node:assert/strict");
const base="../public/games/sunpatch-simple/";
const rules=require(base+"core"),bakery=require(base+"bakery-core");
require(base+"market-core");

test("every product workplace quotes and completes its team courses after reload",()=>{
 let farm=rules.initial();
 Object.assign(farm,{coins:10000000,unlocked:48,farmhouse:6});
 Object.assign(farm.bakery,{level:4,dairyLevel:2,coopLevel:2});
 farm.juicery.tier=1;farm.bakery.licenses.carrotCake=true;
 const sites=["creamery","chocolateFactory","mill","sugarworks","bakery","dairy","coop","juicery"];
 for(const site of sites){
  if(farm.bakery.factories[site])farm.bakery.factories[site].tier=1;
  assert.equal(bakery.factoryTrainingQuote(farm,site).staffed,0);
 }
 for(const [id,worker] of Object.entries(farm.bakery.staff)){
  if(sites.includes(rules.operations.department("bakery:"+id)))Object.assign(worker,{hired:true,skills:[]});
 }
 const extra=farm.operations.workforce.extra["bakery:juiceOperator"]={};
 extra[2]={hired:true,name:"Overnight operator",levels:{},skills:[]};
 const enrolled=[];
 for(const site of sites){
  const plan=bakery.factoryTrainingQuote(farm,site);
  assert.ok(plan.workers.length,site);
  enrolled.push(...plan.workers);
  const balance=farm.coins;
  assert.ok(bakery.trainFactoryTeam(farm,site).ok,site);
  assert.equal(farm.coins,balance-plan.price);
  assert.equal(bakery.trainFactoryTeam(farm,site).ok,false);
 }
 assert.ok(enrolled.some(w=>w.key==="bakery:baker"&&w.products.includes("carrotCake")));
 assert.ok(enrolled.some(w=>w.shift===2&&w.products.includes("equipment")));
 farm=rules.normalize(JSON.parse(JSON.stringify(farm)));
 bakery.tick(farm,0,1e9);
 for(const w of enrolled){
  const record=w.shift===undefined?rules.operations.person(farm,w.key):farm.operations.workforce.extra[w.key][w.shift];
  for(const id of w.products)assert.equal(record.levels[id],w.level+1,w.key+" "+id);
 }
});

test("training opens a modal even with no staff and charges only on enrollment",()=>{
 class Node {
  constructor(){this.nodes=new Map();this.children=[];}
  setAttribute(){}
  querySelector(selector){if(!this.nodes.has(selector))this.nodes.set(selector,new Node());return this.nodes.get(selector);}
  append(child){this.children.push(child);}
  replaceChildren(){this.children=[];}
  addEventListener(type,listener){this[type+"Listener"]=listener;}
  remove(){this.removed=true;}
  showModal(){this.modal=true;}
  close(){this.closeListener();}
 }
 global.window=global;
 global.document={body:new Node(),createElement:()=>new Node()};
 require(base+"team-training-ui");
 const farm=rules.initial();
 farm.coins=100000;farm.bakery.factories.chocolateFactory.tier=1;
 let saved=0;
 const open=()=>{SunpatchTeamTraining.open("chocolateFactory",()=>farm,()=>saved++);return document.body.children.at(-1);};
 let popup=open();
 assert.ok(popup.modal);assert.ok(popup.querySelector("[data-enroll]").hidden);
 popup.querySelector("[data-close]").onclick();assert.ok(popup.removed);
 Object.assign(farm.bakery.staff.chocolateOperator,{hired:true,skills:[]});
 const balance=farm.coins;
 popup=open();assert.ok(popup.modal);assert.equal(farm.coins,balance);
 const enroll=popup.querySelector("[data-enroll]");
 assert.equal(enroll.hidden,false);assert.equal(enroll.disabled,false);enroll.onclick();
 assert.ok(farm.coins<balance);assert.equal(saved,1);assert.ok(enroll.hidden);
});
