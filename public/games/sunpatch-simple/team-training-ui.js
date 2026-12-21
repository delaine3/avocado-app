/* A top-layer dialog shared by the workstation and management views. */
(function(root){
 "use strict";
 function open(site,getFarm,onChange){
  const bakery=root.SunpatchBakery,ops=root.SunpatchSimple.operations;
  const dialog=document.createElement("dialog");
  dialog.className="farm-dialog";dialog.setAttribute("aria-label","Team training");
  dialog.innerHTML='<h2></h2><p data-summary role="status"></p><ul></ul><button type="button" data-enroll></button> <button type="button" data-close>Close</button>';
  const title=dialog.querySelector("h2"),summary=dialog.querySelector("[data-summary]"),list=dialog.querySelector("ul"),enroll=dialog.querySelector("[data-enroll]");
  title.textContent=(bakery.FACILITIES[site]?.name||ops.BUSINESS[site])+" · Team training";
  let reviewed;
  function show(plan){
   reviewed=JSON.stringify(plan);
   list.replaceChildren();
   for(const w of plan.workers){
    const li=document.createElement("li");
    const courses=w.products.map(id=>w.roleCourse?ops.SKILLS[id]:bakery.qualificationName(id));
    li.textContent=w.name+" · "+ops.SHIFTS[w.shift||0].name+" · Level "+w.level+" → "+(w.level+1)+" · "+courses.join(", ");
    list.append(li);
   }
   const blocked=plan.workers.length&&ops.costFailure(getFarm(),plan.price,[]);
   summary.textContent=plan.workers.length?plan.workers.length+" employees ready. Coverage is needed while they train.":
    !plan.staffed?"No regular employees at this building.":plan.skipped?"No employees available for training right now.":"All available qualifications are complete.";
   if(plan.skipped&&plan.workers.length)summary.textContent+=" "+plan.skipped+" unavailable.";
   if(blocked)summary.textContent+=" "+blocked.message;
   enroll.hidden=!plan.workers.length;enroll.disabled=Boolean(blocked);
   enroll.textContent="Enroll team · "+plan.price.toLocaleString()+" gold";
  }
  enroll.onclick=()=>{
   const current=bakery.factoryTrainingQuote(getFarm(),site);
   if(JSON.stringify(current)!==reviewed){show(current);summary.textContent+=" The team changed. Review before enrolling.";return;}
   const result=bakery.trainFactoryTeam(getFarm(),site);
   if(result.ok){enroll.hidden=true;onChange(result);}else show(current);
   summary.textContent=result.message;
  };
  dialog.querySelector("[data-close]").onclick=()=>dialog.close();
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  (document.fullscreenElement||document.body).append(dialog);
  show(bakery.factoryTrainingQuote(getFarm(),site));dialog.showModal();
 }
 root.SunpatchTeamTraining={open};
})(window);
