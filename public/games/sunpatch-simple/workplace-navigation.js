/* Workplace destinations only. Operating rules belong to the farm systems. */
(function(root){
"use strict";
const processing={chocolateFactory:"Confectionery Works",mill:"Flour Mill",sugarworks:"Sugarworks",creamery:"Creamery",gristmill:"Gristmill"};
const groups={
 "Processing workshops":Object.keys(processing),
 "Livestock":["dairy","coop"],
 "Food businesses":["bakery","juicery"],
 "Logistics":["logistics"]
};
const office=(view,id)=>["office",view,id];
function workplace(id){
 let name,work,stock,upgrade,service=id;
 if(Object.hasOwn(processing,id)){
  name=processing[id];work=["production",id];stock=["production-stock",id];upgrade=["bakery-factory",id];
 }else if(id==="dairy"||id==="coop"){
  name=id==="dairy"?"Dairy":"Chicken Coop";work=["production",id];stock=["homestead",id];upgrade=stock;
 }else if(/^field:[0-7]$/.test(id)){
  const field=Number(id.slice(6));
  name=root.SunpatchSimple.FIELDS[field].shortName;work=["field",field];stock=["crate",field];upgrade=office("fields",String(field));service="irrigation:"+field;
 }else if(id==="market"){
  name="Market";work=["market"];stock=["market-stock"];upgrade=["market-upgrade"];
 }else if(id==="bakery"){
  name="Bakery";work=["bakery"];stock=["bakery","supplies"];upgrade=["bakery","upgrades"];
 }else if(id==="juicery"){
  name="Juicery";work=["juice","press"];stock=["juice","stock"];upgrade=["juice","plans"];
 }else if(id==="logistics"){
  name="Dispatch office";work=stock=upgrade=office("logistics");service=null;
 }else if(id==="hauler"){
  name="Hauling crew";work=["hauler"];stock=["crate"];upgrade=office("transport");service="tractor";
 }else return null;
 const manage=office("workplace",id);
 return {id,name,work,stock,upgrade,manage,staffing:manage,service:service?office("service",service):null};
}
root.SunpatchWorkplaceNavigation={workplace,groups};
})(window);
