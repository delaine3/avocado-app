/* One identity registry per estate. Employment and housing remain separate records. */
(function(root){
"use strict";
const DIR="/games/sunpatch-simple/";
const ART=DIR+"sprites/";
const installed=Object.freeze({
 // Register complete portrait/atlas pairs here. See ESTATE_ASSETS.md.
});
const builtIn=["maya","mateo","amina","hana"].map((frame,row)=>({
 id:"estate-look-0"+(row+1),worldTexture:"workerArt",worldArt:frame,portraitRow:row
}));
const artwork=[...builtIn,...Object.entries(installed).map(([id,files])=>({
 id,worldTexture:id,worldArt:id,portraitFile:files.portrait
}))];
const artworkById=new Map(artwork.map(look=>[look.id,look]));
const normalizeName=value=>typeof value==="string"?value.normalize("NFKC").trim().replace(/\s+/g," "):"";
const nameKey=value=>normalizeName(value).toLowerCase();
const tokens=value=>nameKey(value).split(" ");
const validName=value=>/^[\p{L}\p{M}][\p{L}\p{M} .’'-]{1,78}[\p{L}\p{M}]$/u.test(value)&&
 value.includes(" ")&&!/^(?:agency cover|relief hand|former employee|service worker|permanent relief|unknown worker|unnamed worker|unassigned worker|(?:day|evening|overnight) cover|identity pending)$/i.test(value)&&
 !/\bVela[a-z]+v[a-z]+$/i.test(value);
const validId=id=>typeof id==="string"&&/^[a-z0-9][a-z0-9:_#-]{0,79}$/i.test(id);
const hash=value=>[...value].reduce((num,char)=>Math.imul(num^char.codePointAt(0),16777619),2166136261)>>>0;
const choices={
 personality:["Practical","Curious","Quiet","Community-minded","Independent","Steady"],
 temperament:["Even-tempered","Deliberate","Direct","Patient","Adaptable","Reserved"],
 ambition:["Master a craft","Learn another trade","Stay in a role they enjoy","Lead a team","Keep time for personal projects","Plan for retirement"],
 hours:["Predictable hours","Early shifts","Evening shifts","Flexible rotas"],
 housing:["Private space","Local amenities","A shorter commute","Flexible accommodation"],
 interest:["mentoring","study","garden","community","project","retirement"],
 development:["practice","cross","topic","course","product"],
 negotiation:["flexible","firm"]
};
function profileFor(id,saved){
 return Object.fromEntries(Object.entries(choices).map(([key,list])=>[
  key,list.includes(saved?.[key])?saved[key]:list[hash(id+"|"+key)%list.length]
 ]));
}
// A surname can carry several family names. This leaves the finite portrait and
// name catalogue intact while making names available for later generations.
const givenNames=["Aveline","Bastian","Carys","Dorian","Elodie","Fintan","Giselle","Harlan","Ianthe","Jory","Kelda","Leonie","Merrin","Nerio","Oona","Perrin","Runa","Sylvan","Tilda","Yara"];
const familyNames=["Aubin","Bellay","Cavalli","Dervin","Erlund","Ferrin","Garnier","Hedley","Ibarra","Josselin","Kato","Larkin","Moreau","Neri","Orlov","Pellarin","Ravel","Sola","Talvik","Venn"];
const agencyNames=["Ovidia","Belisario","Ysolde","Caspiane","Emmeran","Linette","Marceau","Nerina","Osanne","Tavienne"];
function generatedName(sequence,given=givenNames){
 const first=given[sequence%given.length];
 let family=Math.floor(sequence/given.length),last=familyNames[family%familyNames.length];
 while(family>=familyNames.length){
  family=Math.floor(family/familyNames.length)-1;
  last+="-"+familyNames[family%familyNames.length];
 }
 return first+" "+last;
}
function agencyIdentity(value){
 const n=typeof value==="number"?value:typeof value==="string"&&/^regional-agency:[0-9]+$/.test(value)?Number(value.slice(16)):-1;
 if(!Number.isSafeInteger(n)||n<0||n>=1e12)return null;
 return {id:"regional-agency:"+n,name:generatedName(n,agencyNames),look:""};
}
function createRegistry(data){
 const catalogue=[...new Map((Array.isArray(data?.names)?data.names:[]).map(normalizeName)
  .filter(validName).map(name=>[nameKey(name),name])).values()];
 const knownNames=new Set(catalogue.map(nameKey));
 const names=catalogue.map(name=>({name,key:nameKey(name),tokens:tokens(name)}));
 const indices=new WeakMap(),savedProfiles=new WeakMap();
 const initial=()=>({serial:0,people:{},offers:{}});
 function record(id,name,look="",profile,kind){
  const defaults=profileFor(id),resolved=profile?profileFor(id,profile):defaults;
  const person={id,name,look,profile:resolved,...(kind==="dependent"?{kind}:{})};
  savedProfiles.set(person,Object.fromEntries(Object.keys(defaults).filter(key=>resolved[key]!==defaults[key]).map(key=>[key,resolved[key]])));
  return person;
 }
 function snapshot(state){
  const people=Object.fromEntries(Object.entries(state.people).map(([id,person])=>{
   const profile=savedProfiles.get(person)??person.profile;
   return [id,{name:person.name,...(person.look?{look:person.look}:{}),...(person.kind?{kind:person.kind}:{}),
    ...(profile&&Object.keys(profile).length?{profile}:{})}];
  }));
  return {serial:state.serial,people,offers:state.offers};
 }
 function index(state){
  if(indices.has(state))return indices.get(state);
  const used={names:new Map(),tokens:new Map(),looks:new Set(),catalogueUsed:0};
  for(const person of Object.values(state.people))claim(used,person);
  indices.set(state,used);
  return used;
 }
 function claim(used,person){
  if(person.name){
   const key=nameKey(person.name);
   if(knownNames.has(key)&&!used.names.has(key))used.catalogueUsed++;
   used.names.set(key,person.id);
   for(const token of tokens(person.name))if(!used.tokens.has(token))used.tokens.set(token,person.id);
  }
  if(person.look)used.looks.add(person.look);
 }
 function nextId(state){
  let id;
  do{id="staff-"+(++state.serial);}while(Object.hasOwn(state.people,id));
  return id;
 }
 function lookFor(used){
  return artwork.find(look=>!used.looks.has(look.id))?.id||"";
 }
 function selectName(used,seed){
  if(used.catalogueUsed>=names.length)return;
  const start=hash(seed)%names.length;
  let available;
  for(let offset=0;offset<names.length;offset++){
   const candidate=names[(start+offset)%names.length];
   if(used.names.has(candidate.key))continue;
   available??=candidate.name;
   if(candidate.tokens.every(token=>!used.tokens.has(token)))return candidate.name;
  }
  return available;
 }
 function save(state,person){
  state.people[person.id]=person;
  claim(index(state),person);
  return person;
 }
 function allocate(state,seed,preferred="",id=""){
  const used=index(state),desired=normalizeName(preferred);
  const idForPerson=id||nextId(state);
  const name=knownNames.has(nameKey(desired))&&!used.names.has(nameKey(desired))&&
   tokens(desired).every(token=>!used.tokens.has(token))?desired:selectName(used,seed);
  return save(state,record(idForPerson,name||nextGeneratedName(used,state.serial),lookFor(used)));
 }
 function nextGeneratedName(used,start){
  let serial=start,name;
  do{name=generatedName(serial++);}while(used.names.has(nameKey(name)));
  return name;
 }
 function offer(state,slot,preferred=""){
  const id=state.offers[slot];
  if(id&&Object.hasOwn(state.people,id))return state.people[id];
  const person=allocate(state,slot,preferred);
  if(person)state.offers[slot]=person.id;
  return person;
 }
 function accept(state,slot){
  const person=state.people[state.offers[slot]];
  if(person)delete state.offers[slot];
  return person;
 }
 function restore(raw){
  const state=initial();
  if(!raw)return state;
  state.serial=Number.isSafeInteger(raw.serial)&&raw.serial>=0&&raw.serial<1e12?raw.serial:0;
  const used=index(state);
  for(const [id,entry] of Object.entries(raw.people||{})){
   if(!validId(id)||!entry||typeof entry!=="object")continue;
   const name=normalizeName(entry.name),look=typeof entry.look==="string"&&/^estate-look-[0-9]{2,6}$/.test(entry.look)?entry.look:"";
   save(state,record(id,validName(name)&&!used.names.has(nameKey(name))?name:"",
    !used.looks.has(look)?look:"",entry.profile,entry.kind));
  }
  const reserved=new Set();
  for(const [slot,id] of Object.entries(raw.offers||{})){
   if(!/^[a-z0-9:|_-]{1,120}$/i.test(slot)||!Object.hasOwn(state.people,id)||reserved.has(id))continue;
   if(!state.people[id].name)continue;
   state.offers[slot]=id;
   reserved.add(id);
  }
  return state;
 }
 function complete(state){
  const used=index(state);
  for(const person of Object.values(state.people)){
   if(!person.name)person.name=selectName(used,"repair:"+person.id)||nextGeneratedName(used,state.serial);
   if(person.name&&!person.look)person.look=lookFor(used);
   claim(used,person);
  }
 }
 function repair(state,entries){
  const used=index(state),claimed=new Set(Object.values(state.offers)),planned=[];
  const legacyIds=new Set(entries.map(entry=>entry.record.identity).filter(validId));
  for(const entry of entries){
   const previous=entry.record.identity;
   let id=previous;
   if(!validId(id)||claimed.has(id))do{id=nextId(state);}while(legacyIds.has(id)||claimed.has(id));
   claimed.add(id);
   entry.record.identity=id;
   planned.push({...entry,id,previous});
  }
  // Keep valid legacy names before allocating replacements for placeholders or duplicates.
  for(const entry of planned){
   if(state.people[entry.id]?.name)continue;
   const name=normalizeName(entry.name);
   if(!validName(name)||used.names.has(nameKey(name))||tokens(name).some(token=>used.tokens.has(token)))continue;
   const current=state.people[entry.id];
   save(state,record(entry.id,name,current?.look||lookFor(used),current?.profile,entry.kind));
  }
  for(const entry of planned){
   let person=state.people[entry.id];
   if(!person?.name){
    const name=selectName(used,entry.key+"|"+entry.id)||
     (validName(entry.name)&&!used.names.has(nameKey(entry.name))?entry.name:nextGeneratedName(used,state.serial));
    if(person){
     person.name=name||"";
     claim(used,person);
    }else person=save(state,record(entry.id,name||"",name?lookFor(used):"",undefined,entry.kind));
   }
   entry.record.name=person.name?(entry.legacyName&&entry.name===person.name?entry.legacyName:person.name):pendingName(person.id);
  }
  return planned;
 }
 return {initial,allocate,offer,accept,restore,repair,complete,snapshot,size:names.length};
}
const pendingName=id=>"Identity pending · "+id;
function visual(name,person,legacy=""){
 const look=artworkById.get(person?.look),fallback=builtIn[0];
 return {name:person?(person.name||pendingName(person.id)):normalizeName(name)||legacy||"Unnamed worker",
  look:look?.id||"",portraitRow:look?.portraitRow,portraitFile:look?.portraitFile,
  worldTexture:look?.worldTexture||fallback.worldTexture,worldArt:look?.worldArt||fallback.worldArt,color:0xffffff};
}
const local=typeof module==="object"&&module.exports;
let registry=createRegistry(local?require("./identity-catalogue.json"):null);
function portraitStyle(visual){
 if(visual.portraitFile)return "background-image:url("+visual.portraitFile+");background-position:center;background-size:cover";
 if(visual.portraitRow!==undefined)return "background-image:url("+ART+"worker_frames.webp);background-size:900% auto;background-position:0 "+(visual.portraitRow*212/704*100)+"%";
 return "background-image:none";
}
const initials=visual=>visual.name.split(/\s+/).filter(Boolean).filter((_,i,list)=>i===0||i===list.length-1).map(word=>[...word][0].toUpperCase()).join("");
function paintPortrait(element,visual){
 const namedLook=portraitStyle(visual),letters=visual.look?"":initials(visual);
 if(element.dataset.identityPortrait===namedLook&&element.textContent===letters)return;
 element.dataset.identityPortrait=namedLook;
 element.style.cssText=namedLook;
 element.textContent=letters;
 element.classList.add("identity-portrait");
}
const api={ART,installed,portraitStyle,paintPortrait,initials,normalizeName,validName,validId,hash,profileFor,agencyIdentity,visual,pendingName,createRegistry,get registry(){return registry;}};
async function loadCatalogue(){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const response=await fetch(DIR+"identity-catalogue.json?v=1",{signal:controller.signal});
  if(!response.ok)throw new Error("Identity catalogue unavailable");
  registry=createRegistry(await response.json());
 }catch{
  console.warn("Sunpatch identity catalogue unavailable. Using local names for new employees.");
 }finally{clearTimeout(timeout);}
}
api.ready=local||typeof fetch!=="function"?Promise.resolve():loadCatalogue();
if(local)module.exports=api;
root.SunpatchEmployeeIdentities=api;
})(typeof window==="undefined"?globalThis:window);
