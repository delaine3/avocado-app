/* Share only engine errors and same-game source locations, never the save or page URL. */
(function(root){
"use strict";
const types=new Set(["Error","TypeError","ReferenceError","RangeError","SyntaxError","SecurityError","InvalidStateError","NotSupportedError"]);
const identifier="[A-Za-z_$][A-Za-z0-9_$]{0,31}";
const expression=identifier+"(?:[?.]+"+identifier+"|\\["+identifier+"\\]|\\[\\d{1,4}\\])*";
const messages=[
 /^Cannot (?:read|set) properties of (?:undefined|null) \((?:reading|setting) '[\w$]{1,32}'\)$/,
 new RegExp("^(?:"+expression+"|undefined|null) is not (?:a function|an object|defined)(?: \\(evaluating '"+expression+"'\\))?$"),
 new RegExp("^Can't find variable: "+identifier+"$"),
 /^(?:Maximum call stack size exceeded\.?|too much recursion|Out of memory\.?)$/i,
 /^(?:WebGL context lost\.|This save requires a newer version of Sunpatch\.|Game files did not load\.)$/,
 /^Artwork could not load: [A-Za-z][A-Za-z0-9-]{0,40}$/
];
function describe(error,stage,renderer){
 const name=types.has(error?.name)?error.name:"Error";
 const raw=typeof error?.message==="string"?error.message:"";
 const safe=raw.length<=220&&messages.some(pattern=>pattern.test(raw));
 const message=safe?raw:name==="SyntaxError"&&stage==="Read save JSON"?
  "The save is not valid JSON.":"Message omitted because it may contain private data.";
 const stack=(typeof error?.stack==="string"?error.stack:"").split("\n").flatMap(line=>{
  const match=line.match(/\/games\/(?:sunpatch-simple|sunpatch-v2)\/([a-z][a-z0-9.-]*\.js)(?:[?#][^)\s]*)?:(\d+):(\d+)/i);
  return match?[match[1]+":"+match[2]+":"+match[3]]:[];
 }).slice(0,12);
 return [
  "Stage · "+stage,"Renderer · "+renderer,name+": "+message,
  ...(stack.length?["Stack",...stack]:["No game source locations were available."])
 ].join("\n");
}
const api={describe};
if(typeof module==="object"&&module.exports)module.exports=api;
else root.SunpatchRenderDiagnostics=api;
})(typeof window!=="undefined"?window:globalThis);
