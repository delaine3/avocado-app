/* Sunpatch's shared presentation for gold, active-day lighting and production. */
(function(){
"use strict";
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const amount=/(?:🪙|🟡)\s*[+\-−]?\s*\d+(?:[,\.\u00a0\u202f]\d+)*|[+\-−]?\d+(?:[,\.\u00a0\u202f]\d+)*(?:\s+gold\b|\s*🪙|[-‑]coin\b)/gi;
const coinPath="/games/sunpatch-simple/sprites/gold_coin.webp";
const phases=[
 [0,"Night",45,60,116,.26,.85,1],
 [.23,"Dawn",251,169,119,.19,1.02,.27],
 [.34,"Morning",255,225,177,.07,1.03,0],
 [.50,"Midday",255,248,202,.02,1.02,0],
 [.62,"Afternoon",250,198,125,.09,1,0],
 [.75,"Sunset",241,137,88,.22,.94,.25],
 [.83,"Evening",62,77,137,.24,.86,.8],
 [.94,"Night",45,60,116,.26,.85,1],
 [1,"Night",45,60,116,.26,.85,1]
];
function showDay(clock,duration){
 const progress=(clock%duration)/duration;
 const daylight=(progress+9/24)%1;
 const index=phases.findIndex((phase,i)=>i<phases.length-1&&daylight<phases[i+1][0]);
 const from=phases[index],to=phases[index+1],blend=(daylight-from[0])/(to[0]-from[0]);
 const [r,g,b,opacity,light,windows]=from.slice(2).map((n,i)=>n+(to[i+2]-n)*blend);
 const sky=document.getElementById("stage"),hud=document.getElementById("farmDay");
 sky.style.setProperty("--day-tone",`rgba(${r|0},${g|0},${b|0},${opacity.toFixed(3)})`);
 sky.style.setProperty("--day-light",light.toFixed(3));
 hud.style.setProperty("--day-progress",`${(progress*100).toFixed(2)}%`);
 const time=window.SunpatchSimple.operations.clock({dayClock:clock}).text;
 const label=`Day ${Math.floor(clock/duration)+1} · ${time}`;
 if(hud.title!==label){hud.title=label;hud.setAttribute("aria-label",label);}
 if(hud.firstElementChild.textContent!==time)hud.firstElementChild.textContent=time;
 return windows;
}
function gold(value,source){
 const span=document.createElement("span"),spoken=document.createElement("span"),img=new Image();
 span.className="gold-amount";span.setAttribute("role","img");
 span.dataset.value=value.toLocaleString();span.setAttribute("aria-label",span.dataset.value+" gold");
 spoken.className="gold-readable";spoken.textContent=source??span.dataset.value+" gold";
 img.src=coinPath;img.alt="";img.className="gold-icon";
 span.append(spoken,img);return span;
}
let balance,deltaTimer,delta=0,blockerID=0,coverage=0,gaps=0,reports=0,pending=0;
const modalStack=[],dialogBars=new WeakMap();
let feedbackTimer=0;
const shiftStrip=document.createElement("div");
shiftStrip.className="sunpatch-shift-strip";
shiftStrip.innerHTML='<span data-live-time></span><button type="button" data-staff-view="personal"></button><button type="button" data-staff-view="gaps"></button><button type="button" data-staff-view="overview"></button>';
function topDialog(){
 while(modalStack.length&&!modalStack.at(-1).open)modalStack.pop();
 return modalStack.at(-1)||[...document.querySelectorAll("dialog[open]")].at(-1);
}
function write(node,label){if(node.textContent!==label)node.textContent=label;}
function staffing(personal,uncovered,alerts=reports,decisions=pending){
 coverage=personal;gaps=uncovered;reports=alerts;pending=decisions;
 const dialog=topDialog();
 if(dialog){
  const bar=dialogBar(dialog);
  if(shiftStrip.parentElement!==bar)bar.append(shiftStrip);
  write(shiftStrip.querySelector("[data-live-time]"),document.querySelector("#farmDay > span").textContent);
  write(shiftStrip.querySelector('[data-staff-view="personal"]'),"Cover "+coverage);
  write(shiftStrip.querySelector('[data-staff-view="overview"]'),"Today"+(pending?" · "+pending:""));
  const gapButton=shiftStrip.querySelector('[data-staff-view="gaps"]');
  write(gapButton,"Gaps "+gaps+(reports?" · !"+reports:""));
  gapButton.setAttribute("aria-label",gaps+" uncovered positions and "+reports+" operational alerts");
 }else shiftStrip.remove();
}
function actionFeedback(result, action){
 if(!result?.message)return;
 const host=topDialog()||document.body;
 document.querySelector(".sunpatch-action-toast")?.remove();
 const toast=document.createElement("aside");
 toast.className="sunpatch-action-toast";toast.dataset.tone=result.urgent||!result.ok?"failure":"success";
 const copy=document.createElement("span");
 copy.setAttribute("role",result.urgent||!result.ok?"alert":"status");
 copy.textContent=(result.notice?(result.urgent?"! ":""):result.ok?"✓ ":"! ")+result.message;
 const close=document.createElement("button");
 close.type="button";close.textContent="×";close.setAttribute("aria-label","Dismiss action feedback");
 close.onclick=()=>toast.remove();
 toast.append(copy,close);
 if(action){
  const link=document.createElement("button");link.type="button";link.textContent=action.label;
  link.onclick=()=>{toast.remove();action.run();};toast.append(link);
 }
 host.append(toast);
 clearTimeout(feedbackTimer);
 if(result.ok)feedbackTimer=setTimeout(()=>toast.remove(),result.notice?8500:4600);
}

// Legacy dialogs and purpose-built rooms share the same fixed chrome and scroll contract.
function dialogBar(dialog){
 const prepared=dialogBars.get(dialog);
 if(prepared&&dialog.contains(prepared))return prepared;
 let bar=dialog.querySelector(":scope > .sunpatch-dialog-bar, :scope > [data-dialog-chrome] > .sunpatch-dialog-bar");
 if(!bar){
  const current=document.activeElement,restore=dialog.contains(current);
  const title=document.getElementById(dialog.getAttribute("aria-labelledby"))||dialog.querySelector("h2");
  const close=dialog.querySelector("[data-dialog-exit]")||document.createElement("button");
  if(!close.isConnected){
   close.type="button";close.setAttribute("aria-label","Close this window");
   close.onclick=()=>{
    if(dialog.requestClose)dialog.requestClose();
    else if(dialog.dispatchEvent(new Event("cancel",{cancelable:true})))dialog.close();
   };
  }
  if(!close.hasAttribute("aria-label"))close.setAttribute("aria-label",close.textContent.trim()||"Close this window");
  close.textContent="×";
  bar=document.createElement("div");bar.className="sunpatch-dialog-bar";
  bar.append(close);
  if(title){
   title.classList.add("dialog-title");
   if(!title.id)title.id="sunpatch-dialog-title-"+(++blockerID);
   dialog.setAttribute("aria-labelledby",title.id);
   bar.append(title);
  }
  const nav=dialog.querySelector(":scope > nav");
  const header=document.createElement("header");
  header.className="sunpatch-chrome";header.dataset.dialogChrome="";
  header.append(bar);
  if(nav)header.append(nav);
  const scroll=document.createElement("div");scroll.className="dialog-scroll";
  while(dialog.firstChild)scroll.append(dialog.firstChild);
  dialog.append(header,scroll);
  if(restore)current.focus({preventScroll:true});
 }
 dialog.classList.add("sunpatch-frame");
 // showModal may have scrolled the old outer box to its autofocus button.
 if(dialog.scrollTop||dialog.scrollLeft){dialog.scrollTop=0;dialog.scrollLeft=0;}
 const scroll=dialog.querySelector(":scope > :is(.dialog-scroll,.operations-content,.inventory-scroll,.bakery-panels,.juice-content)");
 if(scroll)scroll.classList.add("sunpatch-scroll");
 dialogBars.set(dialog,bar);
 return bar;
}
function updateViewport(){
 const viewport=window.visualViewport;
 const width=viewport?.width??innerWidth,height=viewport?.height??innerHeight;
 const top=Math.max(0,viewport?.offsetTop||0),left=Math.max(0,viewport?.offsetLeft||0);
 const root=document.documentElement;
 for(const [key,value] of Object.entries({
  width,height,top,left,right:Math.max(0,innerWidth-width-left),bottom:Math.max(0,innerHeight-height-top)
 }))root.style.setProperty("--sunpatch-view-"+key,value+"px");
}
window.addEventListener("resize",updateViewport);
window.visualViewport?.addEventListener("resize",updateViewport);
window.visualViewport?.addEventListener("scroll",updateViewport);
updateViewport();
const seconds=ms=>ms<1000?`${Number(ms.toFixed(1))} ms`:`${Number((ms/1000).toFixed(1))}s`;
// Keep the actual shared nodes alive even if a facility replaces its contents.
let walletBox=document.getElementById("farmWallet");
let walletCount=walletBox?.querySelector("#coin");
let walletChange=document.getElementById("walletDelta");
let walletHome=document.getElementById("walletHome");
function walletNodes(){
 if(!walletHome?.isConnected){
  walletHome=document.createElement("div");walletHome.id="walletHome";document.body.append(walletHome);
 }
 if(!walletBox){
  walletBox=document.createElement("div");walletBox.id="farmWallet";walletBox.className="money";
  const img=document.createElement("img");img.src=coinPath;img.alt="";walletBox.append(img);
 }
 if(!walletCount){
  walletCount=document.createElement("span");walletCount.id="coin";
 }
 if(!walletBox.contains(walletCount))walletBox.append(walletCount);
 if(!walletChange){
  walletChange=document.createElement("span");walletChange.id="walletDelta";
  walletChange.setAttribute("aria-live","polite");walletChange.hidden=true;
 }
 return {box:walletBox,count:walletCount,change:walletChange,home:walletHome};
}
function wallet(value){
 const {box,count,change,home}=walletNodes();
 const dialog=topDialog(),target=dialog?dialogBar(dialog):home;
 if(box.parentElement!==target)target.append(box);
 if(change.parentElement!==target||change.nextSibling!==box)target.insertBefore(change,box);
 if(value===undefined)return;
 const label=value.toLocaleString();
 if(count.textContent!==label)count.textContent=label;
 if(value===balance)return;
 if(balance!==undefined){
  const amount=delta+=value-balance;
  change.classList.toggle("income",amount>0);
  change.replaceChildren(gold(amount,amount>0?"+"+amount+" gold":undefined));
  change.setAttribute("aria-label",amount>0?amount+" gold gained":(-amount)+" gold spent");
  change.hidden=amount===0;
  if(!motion.matches&&change.getAnimations&&change.animate){change.getAnimations().forEach(animation=>animation.cancel());change.animate([{opacity:1},{opacity:1,offset:.7},{opacity:0}],1600);}
  clearTimeout(deltaTimer);
  deltaTimer=setTimeout(()=>{change.hidden=true;delta=0;},1600);
 }
 balance=value;
}
// Replace only after parking shared chrome outside the subtree being discarded.
function replaceDialogContent(dialog,html){
 const {box,change,home}=walletNodes();
 if(dialog.contains(box))home.append(box);
 if(dialog.contains(change))home.insertBefore(change,box.parentElement===home?box:null);
 if(dialog.contains(shiftStrip))shiftStrip.remove();
 dialog.innerHTML=html;
 if(dialog.open){dialogBar(dialog);wallet(balance);staffing(coverage,gaps);}
}
function blockerContent(farm,cost,reasons=[],protectSeeds=true){
 const info=window.SunpatchSimple.affordability(farm,cost,reasons,protectSeeds);
 const node=document.createElement("small");
 node.className="action-blockers";
 if(info.shortfall)node.append(gold(info.shortfall)," short");
 if(info.shortfall&&info.reserve)node.append(info.shortfall?" · ":"",gold(info.reserve)," reserved for seeds");
 if(reasons.length)node.append(info.shortfall?" · ":"",reasons.join(" · "));
 return node;
}
function explain(button,farm,cost=0,reasons=[],protectSeeds=true){
 if(!button)return;
 const note=button.nextElementSibling?.matches("[data-action-note]")?button.nextElementSibling:null;
 const content=button.disabled&&!button.hidden?blockerContent(farm,cost,reasons,protectSeeds):null;
 if(!content?.textContent){
  if(note){if(button.getAttribute("aria-describedby")===note.id)button.removeAttribute("aria-describedby");note.remove();}
  return;
 }
 if(note?.innerHTML===content.innerHTML)return;
 content.dataset.actionNote="";
 content.id=note?.id||"sunpatch-blocker-"+(++blockerID);
 if(note)note.replaceWith(content);else button.after(content);
 if(!button.hasAttribute("aria-describedby"))button.setAttribute("aria-describedby",content.id);
}
function decorate(node){
 if(node.nodeType!==Node.TEXT_NODE||!node.parentElement||
  node.parentElement.closest(".gold-amount,script,style,select,option,textarea,[data-no-coins]"))return;
 const value=node.data;
 amount.lastIndex=0;
 if(!amount.test(value))return;
 amount.lastIndex=0;
 const result=document.createDocumentFragment();
 let start=0;
 for(const match of value.matchAll(amount)){
  result.append(value.slice(start,match.index));
  const n=Number(match[0].replace(/[^\d]/g,""));
  result.append(gold(/[-−]\s*\d/.test(match[0])?-n:n,match[0]));
  start=match.index+match[0].length;
 }
 result.append(value.slice(start));
 node.replaceWith(result);
}
function scan(node){
 if(node.nodeType===Node.TEXT_NODE){decorate(node);return;}
 if(node.nodeType!==Node.ELEMENT_NODE||node.closest(".gold-amount,script,style"))return;
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),text=[];
 while(walker.nextNode())text.push(walker.currentNode);
 text.forEach(decorate);
}
new MutationObserver(records=>{
 for(const record of records){
  if(record.type==="characterData")decorate(record.target);
  else record.addedNodes.forEach(scan);
 }
}).observe(document.body,{subtree:true,childList:true,characterData:true});
scan(document.body);

function icon(id,size=24){return window.SunpatchEstateArt.icon(id,size);}
function processStrip(input,output,kind){
 const flow=document.createElement("div");flow.className="production-flow";flow.dataset.kind=kind;
 flow.setAttribute("aria-hidden","true");
 const left=document.createElement("span"),center=document.createElement("i"),right=document.createElement("span");
 left.className="production-in";center.className="production-machine";right.className="production-out";
 for(const id of input.slice(0,5)){const source=icon(id,21);if(source)left.append(source);}
 const product=icon(output,33);if(product)right.append(product);
 flow.append(left,center,right);
 return flow;
}
function pulse(container,input,output,kind){
 if(!container?.isConnected)return;
 container.querySelector(".production-flash")?.remove();
 const flow=processStrip(input,output,kind);
 flow.classList.add("production-flash");container.prepend(flow);
 if(motion.matches)setTimeout(()=>flow.remove(),850);
 else flow.addEventListener("animationend",event=>{if(event.target===flow)flow.remove();});
}
function reward(source,target=document.getElementById("coin"),layer=document.body){
 const origin=source?.getBoundingClientRect();
 if(!target||!origin||motion.matches)return;
 const end=target.getBoundingClientRect();
 for(let i=0;i<3;i++){
  const piece=icon("gold",18);piece.classList.add("gold-flight");
  piece.style.left=origin.left+origin.width/2+i*8+"px";piece.style.top=origin.top+origin.height/2+"px";
  layer.append(piece);
  piece.animate([{transform:"translate(0, 0)",opacity:1},{transform:`translate(${end.left-origin.left-origin.width/2-i*8}px, ${end.top-origin.top-origin.height/2}px) scale(.58)`,opacity:.5}],
   {duration:480+i*75,easing:"ease-in",fill:"forwards"}).finished.then(()=>piece.remove(),()=>piece.remove());
 }
}
new MutationObserver(records=>{
 let changed=false;
 for(const {target} of records){
  if(target.tagName!=="DIALOG")continue;
  const index=modalStack.indexOf(target);
  if(index!==-1)modalStack.splice(index,1);
  if(target.open){dialogBars.delete(target);dialogBar(target);modalStack.push(target);}
  changed=true;
 }
 if(changed){if(balance!==undefined)wallet(balance);staffing(coverage,gaps);}
}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["open"]});
 // Keep local staffing controls in place while employee activity refreshes.
 function syncControls(current,next){
  const key=node=>node.nodeType===1?[node.tagName,node.dataset.item,node.dataset.detailKey,node.dataset.op,node.dataset.value,node.dataset.press,node.dataset.input].join("|"):String(node.nodeType);
  const children=[...next.childNodes];
  for(const [index,child] of children.entries()){
   let existing=current.childNodes[index];
   if(!existing){current.append(child);continue;}
   if(key(existing)!==key(child)){
    const lookup=child.nodeType===1&&(child.dataset.item||child.dataset.press||child.dataset.input)?
     [...current.childNodes].slice(index+1).find(node=>key(node)===key(child)):null;
    if(lookup){current.insertBefore(lookup,existing);existing=lookup;}
    else{
     if(existing.nodeType===1&&existing.dataset.item)current.insertBefore(child,existing);
     else existing.replaceWith(child);
     continue;
    }
   }
   if(child.nodeType!==1){
    if(existing.nodeValue!==child.nodeValue)existing.nodeValue=child.nodeValue;
    continue;
   }
   if(existing.isEqualNode(child))continue;
   for(const {name} of [...existing.attributes])if(name!=="open"&&!child.hasAttribute(name))existing.removeAttribute(name);
   for(const {name,value} of [...child.attributes])if(name!=="open"&&existing.getAttribute(name)!==value)existing.setAttribute(name,value);
   syncControls(existing,child);
  }
  while(current.childNodes.length>children.length)current.lastChild.remove();
 }
window.SunpatchPolish={seconds,wallet,replaceDialogContent,staffing,syncControls,actionFeedback,explain,blockerContent,gold,showDay,processStrip,pulse,reward};
})();
