const test=require("node:test");
const assert=require("node:assert/strict");
const bakery=require("../public/games/sunpatch-simple/bakery-core.js");

test("Grain Mill preserves progress and jewels across all 15 artworks",()=>{
 assert.equal(bakery.FAIRY_GALLERY.length,15);
 for(let art=0;art<15;art++){
  const grainGallery=Array.from({length:art},(_,i)=>i);
  const state=bakery.normalize({level:1,grainGallery,grainPuzzle:{product:"flour",count:1,seed:123,size:48,art}});
  assert.equal(bakery.grainNext({bakery:state}),art);
  assert.equal(bakery.grainUnlocked({bakery:state},art+1),false);
  const p=state.grainPuzzle;
  assert.equal(p.art,art);
  assert.equal(p.board.length,2304);
  const palette=bakery.grainPalette(p);
  if(art>=6)assert.equal(palette.length,16);
  assert.ok(p.board.every(n=>palette[n]));
  assert.deepEqual([...p.board].sort(),[...bakery.grainTarget(p)].sort());
  const i=p.board.indexOf(palette.length-1);
  assert.ok(i>=0);
  p.shelf.push(p.board[i]);
  p.board[i]=-1;
  assert.deepEqual(bakery.normalize(JSON.parse(JSON.stringify(state))).grainPuzzle,p);
 }
});
