const assert=require("node:assert/strict");
const test=require("node:test");
const P=require("../public/games/sunpatch-simple/transit-puzzle");
const release=(game,bus)=>{
 assert.equal(P.stage(game,bus),"move");
 P.exitYard(bus);P.park(bus);
};

test("introductory, varied and advanced boards are deterministic, congested and fully solvable",()=>{
 for(const number of [1,2,3,4,5,8,9,12,19,28,100,999]){
  const level=P.generate(number);
  assert.equal(P.validate(level),true);
  assert.deepEqual(level,P.generate(number));
  assert.ok(level.buses.some(bus=>!P.clear(level,bus)));
  assert.ok(level.buses.some(bus=>bus.capacity===5));
  const cells=level.buses.flatMap(P.cells).map(cell=>cell.join(","));
  assert.equal(new Set(cells).size,cells.length);
  for(const color of P.colors){
   assert.equal(level.queue.filter(rider=>rider===color).length,
    level.buses.filter(bus=>bus.color===color).reduce((n,bus)=>n+bus.capacity,0));
  }
 }
 assert.ok(P.generate(12).buses.length>=30);
});

test("front passenger cannot skip an incompatible rider and bay stays reserved until full departure",()=>{
 const level=P.generate(1),game=P.create(level);
 const red=game.buses[0],blue=game.buses[1];
 assert.equal(red.color,game.queue[0].color);
 release(game,blue);
 assert.equal(P.boardNext(game),null);
 release(game,red);
 const third=game.buses.find(bus=>bus.state==="yard"&&P.clear(game,bus));
 assert.equal(P.stage(game,third),"full");
 for(let i=0;i<red.capacity;i++){
  const next=P.boardNext(game);
  assert.equal(next.bus,red);
  assert.equal(next.rider.id,i);
  assert.equal(P.seat(red),i===red.capacity-1);
 }
 assert.equal(red.state,"departing");
 assert.equal(game.sent,0);
 assert.equal(P.stage(game,third),"full");
 assert.equal(P.depart(game,red),true);
 assert.equal(P.depart(game,red),false);
 assert.equal(game.sent,red.capacity);
 assert.equal(P.boardNext(game).bus,blue);
});

test("bay gridlock loses and rebuilding the same level clears every reservation",()=>{
 const level=P.generate(1),game=P.create(level);
 const wrong=game.buses.filter(bus=>bus.color!==game.queue[0].color&&P.clear(game,bus)).slice(0,2);
 assert.equal(wrong.length,2);
 for(const bus of wrong)release(game,bus);
 assert.equal(P.outcome(game),"lost");
 assert.equal(P.boardNext(game),null);
 const fresh=P.create(level);
 assert.equal(P.outcome(fresh),"playing");
 assert.equal(fresh.queue.length,level.queue.length);
 assert.equal(fresh.buses.filter(bus=>bus.bay!==-1).length,0);
});

test("a driving bus reserves its exit lane until it clears the parking yard",()=>{
 const game=P.create({cols:7,rows:4,bayCount:2,queue:["red","blue"],buses:[
  {id:0,x:3,y:1,dir:0,length:2,capacity:3,color:"red",state:"yard"},
  {id:1,x:0,y:1,dir:0,length:2,capacity:3,color:"blue",state:"yard"}
 ]});
 assert.equal(P.stage(game,game.buses[1]),"blocked");
 assert.equal(P.stage(game,game.buses[0]),"move");
 assert.equal(P.stage(game,game.buses[1]),"blocked");
 P.exitYard(game.buses[0]);
 assert.equal(P.stage(game,game.buses[1]),"move");
});
