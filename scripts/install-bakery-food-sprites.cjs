/* Install the four approved food sprites from the ZIP committed to the repository.
 * Run before Next.js dev/build so no browser downloads or runtime unpacking occur. */
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const zlib=require("node:zlib");
const sharp=require("sharp");
const root=path.resolve(__dirname,"..");
const archivePath=path.join(root,"Sunpatch-Bakery-Food-Sprites-v1.zip");
const destination=path.join(root,"public/games/sunpatch-simple/sprites/bakery-approved/pastries");
const sprites={
 "greek-yoghurt-cake":/greek.*(?:yoghurt|yogurt).*cake/,
 "mature-cheddar-scones":/cheddar.*scone/,
 "mascarpone-berry-tart":/mascarpone.*berry.*tart/,
 "cultured-butter-shortbread":/cultured.*butter.*shortbread/
};
function zipEntries(zip){
 // Read central directory: Python-created ZIPs can use data descriptors.
 let end=-1;
 for(let p=zip.length-22;p>=Math.max(0,zip.length-65557);p--){
  if(zip.readUInt32LE(p)===0x06054b50){end=p;break;}
 }
 if(end<0)throw Error("Bakery sprite archive has no ZIP central directory");
 const count=zip.readUInt16LE(end+10),start=zip.readUInt32LE(end+16);
 if(count>100||start>=zip.length)throw Error("Invalid bakery sprite archive layout");
 const entries=[];
 let pos=start;
 for(let i=0;i<count;i++){
  if(pos+46>zip.length||zip.readUInt32LE(pos)!==0x02014b50)throw Error("Invalid bakery ZIP directory entry");
  const flags=zip.readUInt16LE(pos+8),method=zip.readUInt16LE(pos+10),compressed=zip.readUInt32LE(pos+20);
  const expanded=zip.readUInt32LE(pos+24),nameSize=zip.readUInt16LE(pos+28);
  const extraSize=zip.readUInt16LE(pos+30),commentSize=zip.readUInt16LE(pos+32);
  const offset=zip.readUInt32LE(pos+42),name=zip.toString("utf8",pos+46,pos+46+nameSize);
  pos+=46+nameSize+extraSize+commentSize;
  if(flags&1||![0,8].includes(method)||compressed>12e6||expanded>24e6)
   throw Error("Unsupported bakery ZIP entry: "+name);
  if(offset+30>zip.length||zip.readUInt32LE(offset)!==0x04034b50)throw Error("Invalid ZIP file offset: "+name);
  const localNameSize=zip.readUInt16LE(offset+26),localExtraSize=zip.readUInt16LE(offset+28);
  const dataOffset=offset+30+localNameSize+localExtraSize;
  if(dataOffset+compressed>zip.length)throw Error("Truncated ZIP data: "+name);
  entries.push({name,method,compressed,expanded,bytes:zip.subarray(dataOffset,dataOffset+compressed)});
 }
 return entries;
}
async function install(){
 const zip=fs.readFileSync(archivePath),files=zipEntries(zip),found=[];
 for(const [name,pattern] of Object.entries(sprites)){
  const hits=files.filter(entry=>/\.(?:png|webp|jpe?g)$/i.test(entry.name)&&
   pattern.test(path.basename(entry.name).toLowerCase().replace(/[^a-z0-9]/g,"")));
  if(hits.length!==1)throw Error(`Expected one ${name} image inside ${path.basename(archivePath)}, found ${hits.length}`);
  const entry=hits[0];
  const bytes=entry.method===8?zlib.inflateRawSync(entry.bytes,{maxOutputLength:24e6}):entry.bytes;
  if(bytes.length!==entry.expanded)throw Error("Corrupt bakery sprite: "+entry.name);
  found.push({name,bytes});
 }
 fs.mkdirSync(destination,{recursive:true});
 for(const {name,bytes} of found){
  // Downscale full-resolution art, retaining transparency and the original silhouettes.
  await sharp(bytes).rotate().resize({width:640,withoutEnlargement:true})
   .webp({quality:86,alphaQuality:100,effort:5})
   .toFile(path.join(destination,name+".webp"));
 }
 console.log("Installed "+found.length+" approved Sunpatch bakery food sprites.");
}
if(require.main===module)install().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={install,sprites};
