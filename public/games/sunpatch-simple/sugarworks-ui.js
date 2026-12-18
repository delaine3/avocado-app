/* The approved falling-sand board uses the same paid job as the other workshops. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,sand=window.SunpatchSandSession;
const btn=(id,label,disabled=false)=>`<button type="button" data-sand="${id}" ${disabled?"disabled":""}>${label}</button>`;
const artPath=id=>"/games/sunpatch-simple/sprites/sugarworks/artwork/"+id+".webp";
const targetName=destination=>destination==="pantry"?"Pantry first":"Pantry and Market";
function mount({host,getFarm,onChange,onProgress,onRequirement,onResolve,onImmersive,isVisible}){
 host.innerHTML=`<button class="sugar-immersive-toggle" type="button" data-sand="immersive">Full-screen gameplay</button>
  <div class="sugar-workspace"></div>`;
 const content=host.querySelector(".sugar-workspace"),toggle=host.querySelector(".sugar-immersive-toggle");
 let visible=false,previousJob=null,previousRun=null,controller=null,last="",message="",immersive=false,handmade=false;
 const jobOf=farm=>farm.bakery.factories.sugarworks.jobs[0];
 function setImmersive(value){
  immersive=value;
  getFarm().bakery.sandProgress.immersive=value;
  onProgress();
  updateImmersive();
 }
 function updateImmersive(){
  onImmersive(visible&&immersive);
  toggle.textContent=immersive?"Exit full screen":"Full-screen gameplay";
  toggle.setAttribute("aria-pressed",String(immersive));
 }
 function showBatch(farm,job,progress){
  const quote=bakery.factoryQuote(farm,"sugar"),level=sand.upcoming(progress.completed),destination=progress.destination;
  const reason=bakery.processingBlock(farm,"sugar",destination,false,handmade);
  const blocker=reason?.kind==="funds"?reason.reason+" · "+rules.affordability(farm,quote.price).shortfall.toLocaleString()+" gold short":reason?.reason;
  const base=job?.count||quote.count;
  const reward=bakery.sandYield(level,base);
  const signature=JSON.stringify(["start",job?.id,job?.ready,job?.ready?bakery.factoryCollectionBlockers(farm,"sugarworks"):null,level.id,progress.completed,quote.count,quote.price,blocker,destination,message,handmade]);
  if(last===signature)return;
  last=signature;
  const resolution=reason?.requirement?btn("requirement",reason.requirement.type==="condition"?"Service Sugarworks":"Find sugarcane"):
   reason?.kind==="storage"?btn("stock","Open stock & transfers"):reason?.kind==="funds"?btn("finance","Review finances"):
   reason?.kind==="paused"?btn("manage","Open Sugarworks management"):"";
  content.innerHTML=`<section class="sugarworks-welcome"><div class="sugarworks-intro">
   <small>Level ${progress.completed+1}</small><h3>${level.name}</h3>
   <img class="sugarworks-preview" src="${artPath(level.id)}" alt="">
   <p>${Object.entries(quote.crops).map(([id,n])=>n+" "+rules.CROPS[id].name).join(" + ")} · ${quote.price.toLocaleString()} gold · ${job?.ready?base:reward.total} sugar</p>
   ${job?.ready?"":`<p>+${reward.perBin} per container · +${base} per colour · +${3*base} to finish</p>`}
   <label>Deliver to <select data-sand-destination><option value="split" ${destination==="split"?"selected":""}>Pantry and Market</option><option value="pantry" ${destination==="pantry"?"selected":""}>Pantry first</option></select></label>
   ${!job&&rules.artisan.total(farm,"market","sugarcane")?btn("handmade",handmade?"Handcrafted cane allowed":"Allow handcrafted cane"):""}
   ${job?`<p>${job.ready?"Your paid batch is ready to collect.":"Your existing paid batch can be used at the sand table."}</p>${job.ready?btn("collect","Collect finished sugar",bakery.factoryCollectionBlockers(farm,"sugarworks").length>0)+btn("stock","Storage options")+(job.sand?btn("recover","Recover paid batch"):""):btn("recover","Resume paid batch")}`:btn("start","Play a batch",Boolean(reason))}
   ${!job&&reason?`<p role="status">${blocker}</p>${resolution}`:""}
   ${message?`<p role="status">${message}</p>`:""}</div></section>`;
 }
 function showCompletion(farm,job,receipt){
  const artwork=receipt?sand.artwork(receipt.art):sand.artwork(sand.levelFor(job.sand).id);
  const blockers=job?bakery.factoryCollectionBlockers(farm,"sugarworks"):[];
  const paused=job&&farm.business.suspended.sugarworks;
  const broken=job&&rules.operations.condition(farm,"sugarworks").broken;
  const pending=Boolean(job);
  const title=content.querySelector(".sugar-complete h3");
  const signature=JSON.stringify(["complete",artwork.id,receipt,job?.ready,job?.count,job?.grade,paused,broken,blockers]);
  if(last===signature)return;
  last=signature;
  if(!title){
   content.innerHTML=`<section class="sugarworks-welcome sugar-complete"><div class="sugarworks-intro">
    <h3 tabindex="-1">${artwork.name} complete!</h3>
    <img class="sugarworks-preview" src="${artPath(artwork.id)}" alt="${artwork.name}">
    <p>Every grain collected. Well done!</p>
    <div class="sugar-completion-result" aria-live="polite"></div>
   </div></section>`;
   content.querySelector(".sugar-complete h3").focus({preventScroll:true});
  }
  const delivery=receipt?[receipt.pantry?`${receipt.pantry} to Pantry`:"",receipt.market?`${receipt.market} to Market`:""].filter(Boolean).join(" · "):targetName(job.destination);
  const count=receipt?receipt.pantry+receipt.market:job.count*3;
  const bonus=receipt?.bonus||job?.sandBonus||0;
  const handmade=receipt?.designation?rules.artisan.DESIGNATIONS[receipt.designation]:null;
  const blocked=paused?"Sugarworks is paused. Resume it to finish.":broken?"Sugarworks needs service before this batch can finish.":
   job?.ready?blockers[0]||"Ready to deliver.":"The batch is finishing.";
  content.querySelector(".sugar-completion-result").innerHTML=`<p><strong>${bonus+count} sugar total</strong> · ${bonus} earned during play</p><p>Final batch · <strong>${count} ${(receipt?.grade||job?.grade||"standard")} sugar</strong> · ${delivery}${handmade?" · "+handmade.name+" · +"+receipt.xp+" XP":""}</p>
   ${pending?`<p>${blocked||"Waiting for storage."}</p>`:""}
   <div class="sugar-completion-actions">${pending&&(paused||broken||job?.ready)?btn(paused?"manage":broken?"service":"stock",
    paused?"Open Sugarworks management":broken?"Service Sugarworks":"Free up storage"):""}
   ${pending&&job.ready&&!blockers.length?btn("collect","Collect sugar"):""}
   ${btn("next","Next level",pending)}${btn("leave","Leave Sugarworks")}</div>`;
 }
 function render(){
  if(!visible)return;
  const farm=getFarm(),job=jobOf(farm),run=job?.sand,progress=farm.bakery.sandProgress;
  const engine=run&&sand.engine(run),won=engine?.status==="won";
  if(previousJob!==job||previousRun!==run||controller&&(!engine||won)){
   if(controller)host.prepend(toggle);
   controller?.dispose();controller=null;previousJob=job;previousRun=run;last="";
  }
  if(won||!run&&progress.receipt){
   showCompletion(farm,won?job:null,won?null:progress.receipt);
   return;
  }
  if(!engine){showBatch(farm,job,progress);return;}
  if(!controller){
   content.replaceChildren();
   const counter=document.createElement("span");
   counter.textContent="+"+(job.sandBonus||0)+" sugar";
   controller=window.SunpatchSandView.mount(content,engine,{
    level:sand.levelFor(run),
    decide(verb,id){
     const result=bakery.sandAction(getFarm(),verb,id);
     if(result.ok)onProgress();
     return result.ok;
    },
    step:()=>{
     const before=job.sandBonus||0;
     const changed=bakery.stepSandBatch(getFarm(),job);
     if(job.sandBonus>before){
      counter.textContent="+"+job.sandBonus+" sugar";
      onProgress();
     }
     return changed;
    },
    blocked:()=>bakery.sandWorkBlocked(getFarm())?"Resume or service the Sugarworks to continue.":"",
    isVisible:()=>visible&&isVisible(),
    lockedWin:true,
    onProgress,
    onComplete:render,
   });
   controller.actions.parentElement.querySelector("h1").append(" · ",counter);
   controller.actions.append(toggle);
   // No alternate manual production line: the paid batch stays at the sand table.
  }
  controller.show();
 }
 host.addEventListener("change",event=>{
  if(!event.target.hasAttribute("data-sand-destination"))return;
  getFarm().bakery.sandProgress.destination=event.target.value==="pantry"?"pantry":"split";
  onProgress();render();
 });
 host.addEventListener("click",event=>{
  const button=event.target.closest("[data-sand]");if(!button||button.disabled)return;
  const farm=getFarm(),verb=button.dataset.sand,progress=farm.bakery.sandProgress;
  if(verb==="handmade"){handmade=!handmade;render();return;}
  if(verb==="immersive"){setImmersive(!immersive);return;}
  if(verb==="next"){
   if(!progress.receipt)return;
   delete progress.receipt;onProgress();last="";message="";render();
   return;
  }
  if(["leave","stock","service","manage","finance"].includes(verb)){onResolve(verb);return;}
  if(verb==="normal"||verb==="batch"||verb==="return")return;
  if(verb==="requirement"){
   const requirement=bakery.processingBlock(farm,"sugar",progress.destination,false,handmade)?.requirement;
   if(requirement)onRequirement(requirement);
   return;
  }
  const result=verb==="start"?bakery.startSandBatch(farm,progress.destination,handmade):
   verb==="collect"?bakery.collectProcess(farm,"sugarworks"):verb==="recover"?bakery.recoverSandBatch(farm):bakery.sandAction(farm,verb);
  message=result.ok?"":result.message||"";
  if(result.ok)onChange(result);
  render();
 });
 return {
  show(){visible=true;host.hidden=false;immersive=Boolean(getFarm().bakery.sandProgress.immersive);updateImmersive();render();},
  hide(){if(!visible)return;visible=false;controller?.hide();host.hidden=true;updateImmersive();},
  exitImmersive(){if(!visible||!immersive)return false;setImmersive(false);return true;},
  render,
 };
}
window.SunpatchSugarworksUI={mount};
})();
