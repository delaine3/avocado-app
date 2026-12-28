const assert=require("node:assert/strict");
const test=require("node:test");
const P=require("../public/games/sunpatch-simple/transit-puzzle");
const A=require("../public/games/sunpatch-simple/transit-yard-art");
const release=(game,bus)=>{
 assert.equal(P.stage(game,bus),"move");
 P.exitYard(bus);P.park(bus);
};
const pair=(queues,bayCount=2)=>({cols:6,rows:4,bayCount,queues,buses:[
 {id:0,x:1,y:0,dir:2,length:2,capacity:3,color:"red",state:"yard"},
 {id:1,x:3,y:2,dir:0,length:2,capacity:3,color:"blue",state:"yard"}
]});
function replay(level,solution){
 const game=P.create(level);
 for(const id of solution){
  release(game,game.buses.find(bus=>bus.id===id));
  for(let next;(next=P.boardNext(game));)if(P.seat(next.bus))P.depart(game,next.bus);
 }
 assert.equal(P.outcome(game),"won");
}

test("Level 2 and the rest of the progression have independently discovered winning dispatches",()=>{
 let runs=[];
 for(const number of [1,2,3,4,5,8,9,12,19,28,100,999]){
  const level=P.generate(number);
  assert.deepEqual(level,P.generate(number));
  replay(level,P.solve({...level,solution:undefined}));
  assert.ok(level.buses.some(bus=>!P.clear(level,bus)));
  const cells=level.buses.flatMap(P.cells).map(cell=>cell.join(","));
  assert.equal(new Set(cells).size,cells.length);
  assert.equal(new Set(level.queues.flat()).size,Math.min(8,number+3));
  assert.ok(level.queues.every(queue=>queue.length>0));
  for(const queue of level.queues){
   let length=0,last;
   for(const color of queue){
    if(color===last)length++;
    else{if(length)runs.push(length);length=1;last=color;}
   }
   runs.push(length);
  }
 }
 assert.ok(runs.filter(n=>n>=2&&n<=6).length>runs.length*.8);
 assert.ok(runs.includes(1));
 assert.ok(P.generate(12).buses.length>=30);
});

test("the solver backtracks from a bad first release and rejects capacity-correct deadlocks",()=>{
 const recoverable=pair([["red"],["blue","blue","blue","red","red"]],1);
 assert.deepEqual(P.solve(recoverable),[1,0]);
 replay(recoverable,[1,0]);
 const crossed=pair([["red","blue","red"],["blue","red","blue"]],1);
 assert.equal(P.solve(crossed),null);
 const blocked=pair([["red","red","red"],["blue","blue","blue"]]);
 Object.assign(blocked.buses[0],{x:0,y:0,dir:0});
 Object.assign(blocked.buses[1],{x:5,y:0,dir:2});
 assert.equal(P.solve(blocked),null);
 assert.equal(P.solve(pair([["red"],["blue","blue","blue"]])),null);
});

test("either gate can board, but neither queue can skip its own front rider",()=>{
 const game=P.create(pair([["red","blue"],["blue","blue","red","red"]]));
 const [red,blue]=game.buses;
 release(game,blue);
 for(let i=0;i<2;i++){
  const next=P.boardNext(game);
  assert.equal(next.gate,1);
  assert.equal(next.bus,blue);
  assert.equal(P.seat(blue),false);
 }
 assert.equal(P.boardNext(game),null);
 assert.deepEqual(game.queues.map(queue=>queue[0].color),["red","red"]);
 release(game,red);
 const first=P.boardNext(game,gate=>gate===0);
 assert.equal(first.gate,0);
 const last=P.boardNext(game);
 assert.equal(last.gate,1);
 assert.equal(last.bus,red);
 assert.equal(P.outcome(game),"playing");
 const next=P.boardNext(game,gate=>gate===0);
 assert.equal(next.bus,blue);
 assert.equal(P.seat(blue),true);
 assert.equal(P.stage(game,{}),"blocked");
 assert.equal(P.outcome(game),"playing");
 assert.equal(P.depart(game,blue),true);
});

test("in-flight buses keep their bay and prevent premature gridlock",()=>{
 const game=P.create(pair([["red","blue"],["blue","blue","red","red"]],1));
 const [red,blue]=game.buses;
 assert.equal(P.stage(game,blue),"move");
 assert.equal(P.stage(game,red),"full");
 assert.equal(P.outcome(game),"playing");
 P.exitYard(blue);
 assert.equal(P.outcome(game),"playing");
 P.park(blue);
 assert.equal(P.outcome(game),"playing");
});

test("a matching group completes the partly loaded bus before filling another",()=>{
 const level=pair([["red","blue"],["red","red","red"]]);
 level.buses[1].color="red";
 const game=P.create(level),[empty,partlyLoaded]=game.buses;
 release(game,partlyLoaded);
 assert.equal(P.boardNext(game).bus,partlyLoaded);
 assert.equal(P.seat(partlyLoaded),false);
 release(game,empty);
 assert.equal(P.boardNext(game).bus,partlyLoaded);
 assert.equal(P.boardNext(game).bus,partlyLoaded);
 assert.equal(P.seat(partlyLoaded),false);
 assert.equal(P.seat(partlyLoaded),true);
 assert.equal(P.outcome(game),"playing");
 P.depart(game,partlyLoaded);
 assert.equal(P.boardNext(game).bus,empty);
});

test("a pulling bus reserves its lane through the parking yard",()=>{
 const level=pair([["red"],["blue"]]);
 Object.assign(level.buses[0],{x:3,y:1,dir:0});
 Object.assign(level.buses[1],{x:0,y:1,dir:0});
 const game=P.create(level);
 assert.equal(P.stage(game,game.buses[1]),"blocked");
 assert.equal(P.stage(game,game.buses[0]),"move");
 assert.equal(P.stage(game,game.buses[1]),"blocked");
 P.exitYard(game.buses[0]);
 assert.equal(P.stage(game,game.buses[1]),"move");
});

test("each queue fits its own viewport path with separate gates and continuous movement",()=>{
 for(const [w,h] of [[1050,720],[760,982]])for(const n of [1,2,5,12,100,999]){
  const game=P.create(P.generate(n)),layout=A.geometry(game,w,h);
  for(const [gate,queue] of game.queues.entries()){
   const first=A.queuePoint(layout,gate,0);
   assert.deepEqual(first,layout.queues[gate].front);
   assert.equal(first[0]<w/2,gate===0);
   assert.ok(first[1]<layout.bayY);
   for(let i=1;i<queue.length;i++){
    const current=A.queuePoint(layout,gate,i);
    const ahead=A.queuePoint(layout,gate,i-1);
    assert.equal(current[0]<w/2,gate===0);
    assert.ok(current[0]>0&&current[0]<w&&current[1]>0&&current[1]<first[1]);
    const path=A.queueMotion(layout,gate,i,i-1);
    assert.deepEqual(path[0],current);
    assert.deepEqual(path.at(-1),ahead);
    assert.ok(Math.hypot(ahead[0]-current[0],ahead[1]-current[1])>layout.queues[gate].step*.7);
   }
  }
 }
});
