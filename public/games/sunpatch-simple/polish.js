/* Sunpatch's shared presentation for gold, active-day lighting and production. */
(function(){
"use strict";
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const amount=/(?:🪙|🟡)\s*[+\-−]?\s*\d+(?:[,\.\u00a0\u202f]\d+)*|[+\-−]?\d+(?:[,\.\u00a0\u202f]\d+)*(?:\s+gold\b|\s*🪙|[-‑]coin\b)/gi;
const coinPath="/games/sunpatch-simple/sprites/gold_coin.webp";
const phases=[
 [0,"Dawn",251,169,119,.19,1.02,.27],
 [.17,"Morning",255,225,177,.07,1.03,0],
 [.36,"Midday",255,248,202,.02,1.02,0],
 [.55,"Afternoon",250,198,125,.09,1,0],
 [.71,"Sunset",241,137,88,.22,.94,.25],
 [.83,"Evening",62,77,137,.24,.86,.8],
 [.94,"Night",45,60,116,.26,.85,1],
 [1,"Dawn",251,169,119,.19,1.02,.27]
];
function showDay(clock,duration){
 const progress=(clock%duration)/duration;
 const index=phases.findIndex((phase,i)=>i<phases.length-1&&progress<phases[i+1][0]);
 const from=phases[index],to=phases[index+1],blend=(progress-from[0])/(to[0]-from[0]);
 const [r,g,b,opacity,light,windows]=from.slice(2).map((n,i)=>n+(to[i+2]-n)*blend);
 const sky=document.getElementById("stage"),hud=document.getElementById("farmDay");
 sky.style.setProperty("--day-tone",`rgba(${r|0},${g|0},${b|0},${opacity.toFixed(3)})`);
 sky.style.setProperty("--day-light",light.toFixed(3));
 hud.style.setProperty("--day-progress",`${(progress*100).toFixed(2)}%`);
 const label=`Day ${Math.floor(clock/duration)+1} · ${from[1]}`;
 if(hud.title!==label){hud.title=label;hud.setAttribute("aria-label",label);}
 const symbol=index>=5?"☾":"☀";
 if(hud.firstElementChild.textContent!==symbol)hud.firstElementChild.textContent=symbol;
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
window.SunpatchPolish={gold,showDay,processStrip,pulse,reward};
})();
