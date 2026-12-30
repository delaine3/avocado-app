/* Runtime paths for the individually approved Bakery sprites. */
(function(root){
"use strict";
const path="/games/sunpatch-simple/sprites/bakery-approved/";
const pastryFiles={applePie:"apple-pie",cherryLatticePie:"cherry-lattice-pie",appleRoseTart:"apple-rose-tart",blueberryCrumbleMuffin:"blueberry-crumble-muffin",mixedBerryMuffin:"mixed-berry-muffin",caramelDoughnut:"caramel-doughnut",caramelCupcake:"caramel-cupcake",chocolateChipMuffin:"chocolate-chip-muffin",chocolateCupcake:"chocolate-cupcake",caramelAppleCupcake:"caramel-apple-cupcake",chocolateGanacheTart:"chocolate-ganache-tart",
 carrotCake:"carrot-cake",strawberryShortcake:"strawberry-shortcake",
 cornCustard:"kiwi-cheesecake",pineappleTart:"brownies",
 greekYoghurtCake:"greek-yoghurt-cake",cheddarScones:"mature-cheddar-scones",
 mascarponeBerryTart:"mascarpone-berry-tart",culturedButterShortbread:"cultured-butter-shortbread",
 strawberryJamSwirlBuns:"strawberry-jam-swirl-buns",blueberryJamThumbprints:"blueberry-jam-thumbprints",
 jamLayerCake:"double-berry-jam-layer-cake",strawberryJamDoughnuts:"strawberry-jam-doughnuts",
 blueberryJamDoughnuts:"blueberry-jam-doughnuts",strawberryVictoria:"strawberry-victoria-sponge",
 blueberryVictoria:"blueberry-victoria-sponge",jamSwissRoll:"strawberry-jam-swiss-roll",
 jamFilledShortbread:"jam-filled-shortbread",jamCreamScones:"jam-cream-scones",mixedBerryJamTart:"mixed-berry-jam-tart",
 strawberryMascarponeCake:"strawberry-mascarpone-cake",blueberryCheesecake:"blueberry-cheesecake"};
// Add approved finished-product files to pastryFiles as artwork becomes available.
const pendingIds=new Set(["strawberryJamSwirlBuns","blueberryJamThumbprints","jamLayerCake",
 "strawberryJamDoughnuts","blueberryJamDoughnuts","strawberryVictoria","blueberryVictoria",
 "jamSwissRoll","jamFilledShortbread","jamCreamScones","mixedBerryJamTart","strawberryMascarponeCake","blueberryCheesecake"]);
const needsArt=id=>pendingIds.has(id)&&!Object.hasOwn(pastryFiles,id);
const spriteFallbacks={};
const fallback=id=>spriteFallbacks[id]?"/games/sunpatch-simple/sprites/bakery/"+spriteFallbacks[id]+".webp":"";
const shades={carrotCake:"carrot",strawberryShortcake:"strawberry",blueberryPie:"berry",blueberryCrumbleMuffin:"berry",mixedBerryMuffin:"berry",caramelDoughnut:"caramel",caramelCupcake:"caramel",chocolateChipMuffin:"chocolate-chip",chocolateCupcake:"chocolate",caramelAppleCupcake:"caramel",chocolateGanacheTart:"chocolate",cornCustard:"kiwi",
 watermelonCreamCake:"watermelon",watermelonStrawberryGalette:"watermelon",kiwiMascarponeTart:"kiwi",kiwiCustardDanish:"kiwi",
 celebrationCake:"berry",cornbread:"golden",pineappleTart:"chocolate",pineappleCreamCake:"golden",mascarponeBerryTart:"berry",
 applePie:"apple",appleRoseTart:"apple",cherryLatticePie:"cherry",
 culturedButterShortbread:"butter",cheddarScones:"butter",
 jamFilledShortbread:"butter",jamCreamScones:"butter",
 greekYoghurtCake:"cream-cheese",blueberryCheesecake:"cream-cheese"};
const customers=["elder-cardigan","elder-glasses","farmer","floral-blouse","young-braids","young-linen"]
 .map(name=>path+"customers/"+name+".webp");
const rack=path+"equipment/cooling-rack.webp";
const pastry=id=>Object.hasOwn(pastryFiles,id)?path+"pastries/"+pastryFiles[id]+".webp":"";
const retail=id=>"/games/sunpatch-simple/sprites/grocery/retail/"+encodeURIComponent(id)+".webp"+
 (root.SunpatchConfectionery?.PRODUCTS[id]?.family==="peachSweets"?"?v=2":"");
function product(id){
 const bakery=root.SunpatchBakery;
 if(id==="milk"||Object.hasOwn(bakery?.RECIPES||{},id)||Object.hasOwn(bakery?.PROCESSING||{},id)||
  Object.hasOwn(root.SunpatchJuicery?.PRODUCTS||{},id))return retail(id);
 return "";
}
function icon(id,size=24){
 const source=product(id);
 if(!source)return root.SunpatchEstateArt?.icon(id,size);
 const image=document.createElement("img");
 Object.assign(image,{src:source,alt:"",width:size,height:size,draggable:false,decoding:"async",className:"estate-icon"});
 image.dataset.resource=id;
 image.style.objectFit="contain";
 return image;
}
const bowl=shade=>path+"bowls/"+shade+".webp";
const frames=shade=>[...["01","02","03"].map(frame=>path+"mixing/"+shade+"-"+frame+".webp"),bowl(shade)];
const shade=id=>shades[id]||"vanilla";
const images=new Map();
function preload(source){
 if(!images.has(source)){
  const image=new Image();image.src=source;
  images.set(source,image);
 }
 return images.get(source);
}
function use(image,source,fallback){
 image.onerror=fallback?()=>{
  image.onerror=null;
  image.src=fallback;
 }:null;
 image.src=source;
 return image;
}
const api={path,pastry,retail,product,icon,needsArt,fallback,bowl,frames,shade,customers,rack,preload,use};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchBakeryArt=api;
})(typeof window==="undefined"?globalThis:window);
