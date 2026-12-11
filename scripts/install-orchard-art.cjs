/* Extract only the approved orchard assets from the checked-in source ZIP.
 * Node built-ins only; works in clean installs and Vercel builds. */
"use strict";
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const root=path.resolve(__dirname,".."),archive=fs.readFileSync(path.join(root,"Sunpatch-Orchard-Complete-Sprite-Pack.zip"));
const out=path.join(root,"public/games/sunpatch-simple/sprites/orchard-approved");
const crops=["orange","apple","cherry","peach","kiwi","grape","cacao"];
const stages=["01-seedling","02-sapling","03-young","04-flowering","05-unripe","06-ripe"];
const harvest=["fruit","crate","basket","sack","blossom","unripe-branch","ripe-branch"];
const expected=new Set(["manifest.json","CODEX-INSTRUCTIONS.md","orange/growth/bonus-mature-orange.png"]);
for(const crop of crops){
 for(const stage of stages)expected.add(crop+"/growth/"+stage+".png");
 for(const item of [...harvest,crop==="cacao"?"dried-beans":"cut-fruit"])expected.add(crop+"/harvest/"+item+".png");
}
const entries=new Map();
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(data){let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
let p=0;
while(p+30<=archive.length&&archive.readUInt32LE(p)===0x04034b50){
 const flags=archive.readUInt16LE(p+6),method=archive.readUInt16LE(p+8),crc=archive.readUInt32LE(p+14),compressed=archive.readUInt32LE(p+18),size=archive.readUInt32LE(p+22),nameLength=archive.readUInt16LE(p+26),extra=archive.readUInt16LE(p+28);
 const start=p+30+nameLength+extra,end=start+compressed;
 const name=archive.toString("utf8",p+30,p+30+nameLength);
 if(flags&9||end>archive.length||size>1024*1024||!expected.has(name)||entries.has(name)||![0,8].includes(method))throw Error("Invalid orchard ZIP entry: "+name);
 const bytes=method===8?zlib.inflateRawSync(archive.subarray(start,end),{maxOutputLength:1024*1024}):archive.subarray(start,end);
 if(bytes.length!==size||crc32(bytes)!==crc)throw Error("Corrupt orchard asset: "+name);
 if(name.endsWith(".png")){
  const dim=name.includes("/growth/")?384:256;
  if(bytes.readUInt32BE(0)!==0x89504e47||bytes.readUInt32BE(16)!==dim||bytes.readUInt32BE(20)!==dim||bytes[25]!==6)throw Error("Unexpected PNG format: "+name);
 }
 entries.set(name,bytes);p=end;
}
if(entries.size!==expected.size||[...expected].some(name=>!entries.has(name)))throw Error("Incomplete orchard sprite pack");
for(const [name,bytes] of entries){const dest=path.join(out,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes);}
console.log("Installed "+[...entries.keys()].filter(name=>name.endsWith(".png")).length+" approved orchard PNGs.");
