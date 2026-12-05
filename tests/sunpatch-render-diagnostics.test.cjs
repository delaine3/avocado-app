const test=require("node:test");
const assert=require("node:assert/strict");
const {describe}=require("../public/games/sunpatch-simple/render-diagnostics");

test("reports the engine error, stage, renderer, and local stack locations",()=>{
 const error=new TypeError("Cannot read properties of undefined (reading 'tier')");
 error.stack="TypeError: "+error.message+
  "\n at draw (https://app.test/games/sunpatch-simple/game.js?v=x:176:23)"+
  "\n update@https://app.test/games/sunpatch-v2/phaser.min.js:1:4784";
 const trace=describe(error,"Draw farmer and buildings","Canvas");
 assert.match(trace,/Stage · Draw farmer and buildings\nRenderer · Canvas/);
 assert.match(trace,/Cannot read properties of undefined \(reading 'tier'\)/);
 assert.match(trace,/Stack\ngame\.js:176:23\nphaser\.min\.js:1:4784/);
 assert.doesNotMatch(trace,/https|app\.test|\?v=/);
});

test("reports WebKit engine failures and omits private exception data",()=>{
 const safari=describe(new TypeError("undefined is not an object (evaluating 'state.bakery.tier')"),"Draw farm controls","WebGL");
 assert.match(safari,/undefined is not an object \(evaluating 'state.bakery.tier'\)/);
 const error=new SyntaxError("Invalid JSON near farmer@example.test, Bearer abc.def.ghi");
 error.stack="fail@https://app.test/profile/secret?key=private:2:4";
 assert.equal(describe(error,"Read save JSON","Not initialized"),
  "Stage · Read save JSON\nRenderer · Not initialized\nSyntaxError: The save is not valid JSON.\nNo game source locations were available.");
});
