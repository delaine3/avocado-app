/* The approved falling-sand board uses the same paid job as the other workshops. */
(function(){
"use strict";
const rules=window.SunpatchSimple,bakery=window.SunpatchBakery,sand=window.SunpatchSandSession;
const btn=(id,label,disabled=false)=>`<button type="button" data-sand="${id}" ${disabled?"disabled":""}>${label}</button>`;
function mount({host,getFarm,onChange,onProgress,onRequirement,onBatch,isVisible}){
 let visible=false,previousJob=null,controller=null,last="",message="",destination="split";
 const jobOf=farm=>farm.bakery.factories.sugarworks.jobs[0];
 function showBatch(farm,job){
  const quote=bakery.factoryQuote(farm,"sugar");
  const reason=bakery.processingBlock(farm,"sugar",destination);
  const signature=JSON.stringify([job?.id,quote.count,quote.price,reason?.reason,destination,message]);
  if(last===signature)return;
  last=signature;
  host.innerHTML=`<section class="sugarworks-welcome"><div class="sugarworks-intro">
   <h3>Crescent Moon</h3><p>Choose containers to collect matching sugar from the floor.</p>
   <img class="sugarworks-preview" src="/games/sunpatch-simple/sprites/sugarworks/artwork/crescent-moon.webp" alt="">
   <p>${Object.entries(quote.crops).map(([id,n])=>n+" "+rules.CROPS[id].name).join(" + ")} · ${quote.price.toLocaleString()} gold · ${quote.count} sugar</p>
   <label>Deliver to <select data-sand-destination><option value="split" ${destination==="split"?"selected":""}>Pantry and Market</option><option value="pantry" ${destination==="pantry"?"selected":""}>Pantry</option></select></label>
   ${job?btn("batch","Manage current batch"):btn("start","Play a batch",Boolean(reason))}
   ${!job&&reason?`<p>${reason.reason}</p>${reason.requirement?btn("requirement","Get required supplies"):""}`:""}
   ${message?`<p role="status">${message}</p>`:""}</div></section>`;
 }
 function render(){
  if(!visible)return;
  const farm=getFarm(),job=jobOf(farm),run=job?.sand;
  if(previousJob!==job||!run&&controller){
   controller?.dispose();controller=null;
   previousJob=job;last="";
  }
  if(!run){showBatch(farm,job);return;}
  if(!controller){
   host.replaceChildren();
   controller=window.SunpatchSandView.mount(host,sand.engine(run),{
    decide(verb,id){
     const result=bakery.sandAction(getFarm(),verb,id);
     if(result.ok)onProgress();
     return result.ok;
    },
    step:()=>bakery.stepSandBatch(getFarm(),job),
    blocked:()=>bakery.sandWorkBlocked(getFarm())?"Resume or service the Sugarworks to continue.":"",
    isVisible:()=>visible&&isVisible(),
    lockedWin:true,
    onProgress,
    onComplete:render,
   });
  }
  controller.show();
  const won=sand.engine(run).status==="won";
  const blockers=won?bakery.factoryCollectionBlockers(farm,"sugarworks"):[];
  const signature=JSON.stringify([won,job.ready,job.grade,blockers]);
  if(last===signature)return;
  last=signature;
  const panel=controller.result;
  panel.hidden=false;
  panel.innerHTML=won?
   `<span>${job.count} sugar · ${job.grade||"standard"} grade${job.ready&&blockers.length?" · "+blockers.join(" · "):""}</span>`+
     btn("collect",job.ready?"Collect sugar":"Finishing batch…",Boolean(blockers.length)):
   btn("normal","Use normal batch");
 }
 host.addEventListener("change",event=>{
  if(event.target.hasAttribute("data-sand-destination")){destination=event.target.value;render();}
 });
 host.addEventListener("click",event=>{
  const button=event.target.closest("[data-sand]");if(!button||button.disabled)return;
  const farm=getFarm(),verb=button.dataset.sand;
  if(verb==="batch"){onBatch();return;}
  if(verb==="requirement"){
   const requirement=bakery.processingBlock(farm,"sugar",destination)?.requirement;
   if(requirement)onRequirement(requirement);
   return;
  }
  const result=verb==="start"?bakery.startSandBatch(farm,destination):
   verb==="normal"?bakery.sandAction(farm,verb):bakery.collectProcess(farm,"sugarworks");
  message=verb==="start"&&result.ok?"":result.message||"";
  if(result.ok)onChange(result);
  render();
  if(verb==="normal"&&result.ok)onBatch();
 });
 return {
  show(){visible=true;host.hidden=false;render();},
  hide(){visible=false;controller?.hide();host.hidden=true;},
  render,
 };
}
window.SunpatchSugarworksUI={mount};
})();
