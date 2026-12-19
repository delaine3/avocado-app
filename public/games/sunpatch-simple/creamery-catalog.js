/* Creamery collections: game progression is not a literal recipe chain. */
(function(root){
"use strict";
const make=(id,name,color,shape,milk,quantity,price,value,ingredients={},crops={})=>({id,name,color,shape,milk,quantity,price,value,ingredients:{milk,...ingredients},crops});
const collections={
 traditional:{name:"Traditional creamery",theme:"honey",bounce:.27,friction:.96,products:[
  make("butter","Sweet cream butter","#f4ce68","butter",2,1,22,45),
  make("cream","Double cream","#f9e7bd","bowl",4,2,36,38),
  make("saltedButter","Salted butter","#e5b858","butter",3,2,28,54),
  make("culturedButter","Cultured butter","#f3cf8f","butter",4,2,40,65),
  make("whippedButter","Whipped butter","#fff1c9","swirl",4,2,40,72),
  make("clottedCream","Clotted cream","#ead4a0","bowl",5,2,48,85),
  make("cremeFraiche","Crème fraîche","#f5ebd8","bowl",5,2,54,91),
  make("mascarpone","Mascarpone","#f6e7be","bowl",6,2,60,110),
  make("ghee","Golden ghee","#d99936","jar",8,2,70,135)]},
 cheese:{name:"Artisan cheese",theme:"amber",bounce:.16,friction:.975,products:[
  make("mozzarella","Mozzarella pearl","#fff3d9","ball",3,2,28,52),
  make("bocconcini","Bocconcini","#f7e7c1","ball",4,2,36,64),
  make("freshCheese","Fresh farmhouse cheese","#f5ead1","wheel",5,2,42,75),
  make("burrata","Burrata","#fff6e0","burrata",5,2,50,94),
  make("camembert","Camembert","#ead9b1","wheel",6,2,60,110),
  make("brie","Brie","#f8e3aa","wheel",7,2,65,122),
  make("gouda","Gouda","#e5ad4e","wheel",8,2,72,136),
  make("cheddar","Mature cheddar","#eaa13c","wheel",9,2,82,150),
  make("parmesan","Aged Parmesan","#d9b16b","wheel",12,2,105,190)]},
 cultured:{name:"Cultured dairy",theme:"sage",bounce:.19,friction:.93,products:[
  make("yoghurt","Natural yoghurt","#fff1dc","bowl",3,2,25,48),
  make("amasi","Amasi","#e9e8c9","bowl",4,2,30,58),
  make("sourCream","Sour cream","#fff2cf","swirl",4,2,36,65),
  make("cottageCheese","Cottage cheese","#f3e9cc","curds",5,2,42,76),
  make("greekYoghurt","Greek yoghurt","#f8f0e5","bowl",5,2,48,86),
  make("skyr","Skyr","#f2f4e6","swirl",6,2,54,98),
  make("labneh","Labneh","#e9ddbb","ball",6,2,60,110),
  make("culturedCream","Cultured cream","#ffedc7","bowl",7,2,65,125),
  make("culturedSelection","Cultured dairy selection","#d8dfb2","cake",9,2,84,160)]},
 savoury:{name:"Savoury dairy kitchen",theme:"herb",bounce:.22,friction:.95,products:[
  make("seaSaltButter","Sea salt butter","#f0d084","butter",3,2,35,62),
  make("pepperButter","Cracked pepper butter","#e4c584","speckle",4,2,42,76),
  make("herbButter","Herb butter","#d2d69b","speckle",4,2,48,86),
  make("garlicButter","Garlic butter","#ebd69c","speckle",5,2,55,95),
  make("herbCreamCheese","Herb cream cheese","#e5e7c2","bowl",5,2,62,112),
  make("smokedCheese","Smoked cheese","#c58e52","wheel",6,2,68,125),
  make("marinatedFeta","Marinated feta","#d6d5b0","curds",7,2,78,145),
  make("peppercornCheese","Peppercorn cheese","#e1c798","speckle",8,2,90,163),
  make("bakedCamembert","Baked Camembert","#d8a258","cake",10,2,110,205)]},
 frozen:{name:"Gelateria & frozen patisserie",theme:"berry",bounce:.36,friction:.985,products:[
  make("vanillaIceCream","Vanilla ice cream","#f8e4b2","scoop",3,2,34,60,{sugar:1}),
  make("strawberryIceCream","Strawberry ice cream","#ed9eaa","scoop",3,2,40,78,{sugar:1},{strawberry:2}),
  make("chocolateIceCream","Chocolate ice cream","#b78364","scoop",4,2,44,91,{sugar:1,chocolate:1}),
  make("frozenYoghurt","Frozen yoghurt","#e9d5f0","scoop",4,2,48,92,{sugar:1}),
  make("iceCreamMochi","Ice cream mochi","#b9cfa0","ball",5,2,56,108,{sugar:2,flour:1}),
  make("iceCreamSandwich","Ice cream sandwich","#c39872","sandwich",5,2,68,130,{sugar:2,flour:2}),
  make("semifreddo","Semifreddo","#f2c1ac","cake",6,2,74,148,{sugar:2,eggs:1}),
  make("iceCreamBombe","Ice cream bombe","#dc9ab6","bombe",8,2,85,178,{sugar:2,chocolate:1}),
  make("iceCreamCake","Ice cream celebration cake","#e9b7c6","cake",10,2,100,220,{sugar:3,flour:2,eggs:2})]}
};
const tiles=new Map();
for(const [collection,group] of Object.entries(collections))
 group.products.forEach((product,index)=>tiles.set(product.id,{collection,index,sheet:"/games/sunpatch-simple/sprites/creamery/"+collection+".webp"}));
const tile=id=>tiles.get(id);
const products=Object.fromEntries(Object.values(collections).flatMap(c=>c.products).map(p=>[p.id,p]));
const ids=Object.keys(products);
const starter=new Set(["butter","cream",...Object.values(collections).map(c=>c.products[0].id)]);
const formula=p=>({facility:"creamery",quantity:p.quantity,price:p.price,durationMs:14000+p.milk*900,crops:{...p.crops},ingredients:{...p.ingredients}});
const unlocked=(farm,id)=>!products[id]||starter.has(id)||farm.bakery.creameryDiscoveries?.includes(id);
const api={collections,products,ids,tile,formula,unlocked};
if(typeof module==="object"&&module.exports)module.exports=api;root.SunpatchCreameryCatalog=api;
})(typeof window!=="undefined"?window:globalThis);
