/* Shared transcript, workplace comparisons and protected stock controls. */
(function(root){
"use strict";
const gold=n=>n.toLocaleString()+" gold";
const safe=value=>String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
function rules(){return root.SunpatchSimple;}
function itemName(id){return rules().production.product(id)?.name||root.SunpatchBakery.RECIPES[id]?.name||id;}
function command(action,value,label,disabled=false){
 return '<button type="button" data-artisan="'+action+'" data-value="'+safe(value)+'"'+(disabled?" disabled":"")+'>'+safe(label)+'</button>';
}
function stock(farm,locations,only){
 const a=rules().artisan;
 const rows=locations.flatMap(location=>a.lots(farm,location,only));
 return rows.length?rows.map(lot=>{
  const {location,id,code,designation,grade,count}=lot;
  const value=location+"|"+code;
  return '<article class="artisan-row" data-item="'+safe(value)+'"><strong>'+safe(itemName(id))+' ×'+count+'</strong><small>'+
   safe(a.DESIGNATIONS[designation].name)+' · '+grade+' · '+safe(a.LOCATIONS[location])+(lot.bonus?' · +'+gold(lot.bonus)+' per unit from artisan ingredients':'')+'</small>'+
   '<div class="dialog-actions">'+(location==="market"?
    command("sell",code,"Sell at Market · "+gold(a.price(lot)),!root.SunpatchMarket.openForTrade(farm)):"")+
   a.destinations(lot).map(to=>command(to,value,"Move to "+a.LOCATIONS[to])).join("")+
   '</div></article>';
 }).join(""):'<p>No handcrafted stock here.</p>';
}
function listen(host,getFarm,onChange){
 host.addEventListener("click",event=>{
  const button=event.target.closest("[data-artisan]");
  if(!button||!host.contains(button))return;
  const a=rules().artisan,farm=getFarm(),{artisan:action,value}=button.dataset;
  if(value===undefined)return;
  const [id,key]=value.split("|");
  if(action==="sell"){onChange(a.sale(farm,value));return;}
  if(["market","pantry","reserve"].includes(action)){onChange(a.transfer(farm,id,key,action));return;}
  if(action==="lesson"){onChange(a.beginLesson(farm,id,key));return;}
  if(action==="teach"){onChange(a.teach(farm,id,key));return;}
  if(action==="cancel"&&farm.artisan.mentoring){
   farm.artisan.mentoring=null;onChange({ok:true,message:"Lesson cancelled."});
  }
 });
}
const progress=(points,level,targets)=>{
 const next=targets[level];
 return next?'<progress aria-label="Progress to the next rank" value="'+(points-targets[level-1])+'" max="'+(next-targets[level-1])+'"></progress> <small>'+ (next-points).toLocaleString()+' XP to next level</small>':'<small>Highest rank earned</small>';
};
const unlocks=a=>[
 [1,a.DESIGNATIONS.signature.name+" · "+a.DESIGNATIONS.signature.multiplier+"× ordinary price"],[3,"Advanced technique · Standard handcrafted output becomes Premium"],
 [5,"Specialist yield · one bonus unit per "+a.YIELD_STEPS+" produced, carried forward when storage is full"],
 [7,"Expert instruction · teach employees skills you formally hold at reduced tuition"],
 [8,a.DESIGNATIONS.master.name+" · "+a.DESIGNATIONS.master.multiplier+"× ordinary price with formal competency L"+a.MASTER_COMPETENCY],[10,"Distinguished Master"]
];
function profession(farm,id,roster,openEmployee){
 const a=rules().artisan,ops=rules().operations,spec=a.PROFESSIONS[id],row=a.entry(farm,id);
 const rank=a.rank(row.xp),topic=ops.SKILLS[spec.topic],mentors=a.comparison(farm,id,roster);
 const privileges=unlocks(a);
 const next=privileges.find(([n])=>n>rank||n===8&&row.level<a.MASTER_COMPETENCY);
 const lesson=farm.artisan.mentoring;
 const requirement=a.LESSON_RANKS[row.level+1];
 const summary='<strong>'+safe(spec.name)+'</strong> · '+a.RANKS[rank-1]+' · '+row.xp.toLocaleString()+' XP';
 const links=(key,name)=>openEmployee?command("employee",key,name):'<span>'+safe(name)+'</span>';
 return {summary,body:progress(row.xp,rank,a.THRESHOLDS)+
  '<p>'+row.batches.toLocaleString()+' manual completion'+(row.batches===1?'':'s')+' · '+row.products.toLocaleString()+' handcrafted goods</p>'+
  '<p>'+safe(topic)+' · '+(row.level?"formal L"+row.level:"no formal qualification")+'</p>'+
  "<small>Active privileges · "+privileges.filter(([n])=>n<=rank&&(n!==8||row.level>=a.MASTER_COMPETENCY)).map(([,label])=>safe(label)).join(" · ")+"</small>"+
  (next?'<p>Next privilege · '+safe(next[1])+' · rank '+next[0]+'</p>':'')+
  (lesson?.id===id?'<p>Lesson · '+safe(topic)+' L'+lesson.level+' · '+lesson.progress+'/'+a.QUALIFICATION_PRACTICE+' manual completions</p>'+command("cancel","","Cancel lesson"):"")+
  (mentors.length?'<p>Highest qualified · '+safe(mentors[0].name)+' · '+safe(topic)+' L'+mentors[0].level+'</p>':'<p>No employee with this formal competency is currently employed.</p>')+
  mentors.filter(mentor=>mentor.level>row.level||mentor===mentors[0]).map(mentor=>'<div class="artisan-row"><small>'+
   safe(mentor.name)+' · L'+mentor.level+' · '+safe(mentor.status)+'</small><div class="dialog-actions">'+
   links(mentor.key,"Employee & training")+
   (!lesson&&mentor.level>row.level?command("lesson",id+"|"+mentor.key,"Learn "+topic+" L"+(row.level+1),
    rank<requirement||!a.mentorAvailable(farm,mentor.key,mentor)):"")+'</div></div>').join("")+
  (requirement?'<small>Learning L'+(row.level+1)+' requires rank '+requirement+' and an on-duty mentor at that level. Demonstrate the skill with '+a.QUALIFICATION_PRACTICE+' manual completions.</small>':'')+
  (rank>=7&&row.level?'<details><summary>Teach an employee</summary>'+roster.filter(employee=>employee.worker.hired).flatMap(employee=>{
   const quote=ops.topicQuote(farm,employee.key,spec.topic);
   if(!quote||quote.level>=quote.limit||quote.level>=row.level)return [];
   return ['<div class="artisan-row"><small>'+safe(employee.spec.name)+' · '+safe(topic)+' L'+quote.level+' → L'+(quote.level+1)+'</small>'+
    command("teach",id+"|"+employee.key,"Start training · "+gold(a.tuition(quote)),Boolean(quote.blockers.length||farm.coins<a.tuition(quote)))+
    (quote.blockers.length?'<small>'+safe(quote.blockers.join(" · "))+'</small>':"")+'</div>'];
  }).join("")+'</details>':"")};
}
function mount({getFarm,onChange,onEmployee,resetInput}){
 const dialog=document.createElement("dialog");
 dialog.className="farm-dialog artisan-dialog";
 dialog.setAttribute("aria-labelledby","artisanTitle");
 dialog.innerHTML='<header class="upgrade-chrome" data-dialog-chrome><div class="sunpatch-dialog-bar">'+
  '<button type="button" data-artisan="close" aria-label="Back" autofocus>←</button><h2 id="artisanTitle">Artisan Mastery</h2>'+
  '</div></header><div class="sunpatch-scroll">'+
  '<p class="artisan-message" role="status"></p><div class="artisan-content"></div></div>';
 document.body.append(dialog);
 const content=dialog.querySelector(".artisan-content"),message=dialog.querySelector(".artisan-message");
 let selected="",back=null;
 function draw(){
  const farm=getFarm(),a=rules().artisan,ops=rules().operations,rank=a.rank(farm.artisan.xp),roster=ops.roster(farm);
  const opened=new Set([...content.querySelectorAll("details[data-profession][open]")].map(node=>node.dataset.profession));
  content.innerHTML='<section class="artisan-row"><h3>General level '+rank+'</h3><p>'+farm.artisan.xp.toLocaleString()+' total XP · '+gold(farm.artisan.revenue)+' handcrafted revenue</p>'+
   progress(farm.artisan.xp,rank,a.THRESHOLDS)+
   '<p>Milestones · '+Math.max(0,Object.values(farm.artisan.professions).filter(row=>row.xp>=a.THRESHOLDS[2]).length)+
   ' qualified artisan ranks · '+Object.values(farm.artisan.professions).filter(row=>row.level>0).length+' formal competencies</p></section>'+
   Object.keys(a.PROFESSIONS).map(id=>{
    const view=profession(farm,id,roster,true);
    return '<details class="artisan-row" data-profession="'+id+'"'+(opened.has(id)||id===selected?" open":"")+'><summary>'+view.summary+'</summary>'+view.body+'</details>';
   }).join("")+'<details class="artisan-row"><summary>Handcrafted inventory</summary>'+stock(farm,Object.keys(a.LOCATIONS))+'</details>';
 }
 function change(result){
  if(result.ok){onChange(result);draw();}
  message.textContent=result.message;
 }
 listen(dialog,getFarm,change);
 dialog.addEventListener("click",event=>{
  const button=event.target.closest("[data-artisan]");
  if(button?.dataset.artisan==="close"){dialog.close();return;}
  if(button?.dataset.artisan==="employee"){
   back=null;dialog.close();onEmployee(button.dataset.value,button.closest("[data-profession]")?.dataset.profession||selected);
  }
 });
 dialog.addEventListener("close",()=>{const origin=back;back=null;origin?.();});
 return {open(id="",origin=null){
  if(dialog.open||document.querySelector("dialog[open]"))return;
  resetInput();selected=id;back=origin;message.textContent="";draw();dialog.showModal();
  dialog.querySelector(".sunpatch-scroll").scrollTop=0;
 },isOpen:()=>dialog.open};
}
root.SunpatchArtisanUI={mount,stock,listen};
})(window);
