/* Original projected geometry for the depot. Drawing has no clock or game state. */
(function(root){
"use strict";
const colors={work:["#4ac0f6","#2277b8","#174d83"],town:["#9fdb61","#5f982d","#386631"],
 shops:["#ffaf50","#d76232","#9c3e33"],regional:["#cd9afa","#8956be","#593879"]};
const face={east:[1,0],west:[-1,0],north:[0,-1],south:[0,1]};
const project=(x,y,z=0)=>[182+60*x-20*y,53+13*x+49*y-z];
const poly=(points,fill,stroke=fill,w=1)=>`<polygon points="${points.map(p=>project(...p).join(",")).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`;
const rect=(x,y,w,h,c)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],c);
function terrain(grid){
 let art=rect(-.42,-.48,grid.width+.84,grid.height+.97,"#78aa73");
 art+=rect(-.23,-.27,grid.width+.46,grid.height+.54,"#dfbea0");
 art+=rect(0,0,grid.width,grid.height,"#b5b1a6");
 art+=rect(0,-.44,grid.width,.36,"#ece4cb");
 art+=rect(-.34,grid.height+.04,grid.width+.55,.35,"#e8c395");
 for(let x=0;x<grid.width;x++)for(let y=0;y<grid.height;y++){
  art+=rect(x+.035,y+.032,.93,.936,(x+y)%2?"#bab7ab":"#bdbab0");
  art+=rect(x+.14,y+.13,.16,.025,"#e1d7bd");
 }
 for(const [x,y] of [[-.19,.6],[-.19,3.6],[-.19,6.5],[8.94,-.22],[5.48,7.23],[.85,7.24]]){
  const [a,b]=project(x,y);art+=`<ellipse cx="${a+3}" cy="${b+3}" rx="17" ry="7" fill="#3d604f" opacity=".3"/>
    <path d="M${a},${b}v-15" stroke="#805940" stroke-width="4"/><circle cx="${a}" cy="${b-17}" r="12" fill="#49855a"/>
    <circle cx="${a-4}" cy="${b-21}" r="7" fill="#86bd69"/><circle cx="${a+5}" cy="${b-23}" r="2.6" fill="#f3d887"/>`;
 }
 return art;
}
function bus(bus,spec,symbol){
 const [dx,dy]=face[bus.dir],horizontal=Boolean(dx);
 const width=horizontal?spec.length:spec.width,height=horizontal?spec.width:spec.length;
 const cx=bus.x+width/2,cy=bus.y+height/2;
 const length=spec.length/2-.09,side=spec.width/2-.095,z=bus.type==="deck"?36:27;
 const [roof,body,shade]=bus.transfer?["#deccb0","#988c7d","#685f56"]:colors[bus.route];
 const point=(u,v,h)=>[cx+u*dx-v*dy,cy+u*dy+v*dx,h];
 const panel=(pts,color,edge=color,w=1)=>poly(pts.map(p=>point(...p)),color,edge,w);
 const sideSign=horizontal?(dx>0?1:-1):(dy>0?-1:1);
 const end=dx+dy>0?length:-length;
 let result=panel([[-length-.04,-side-.04,0],[length+.08,-side-.04,0],[length+.08,side+.08,0],[-length-.04,side+.08,0]],"#7f8076");
 for(const u of [-length+.28,length-.29]){
  const [x,y]=project(...point(u,sideSign*side,4));result+=`<ellipse cx="${x}" cy="${y}" rx="6" ry="7" fill="#292d39"/><ellipse cx="${x}" cy="${y}" rx="2.7" ry="3.3" fill="#8995a4"/>`;
 }
 for(const v of [-side,side])result+=panel([[-length,v,6],[length,v,6],[length,v,z],[-length,v,z]],v===sideSign*side?body:shade,shade,1.5);
 result+=panel([[end,-side,6],[end,side,6],[end,side,z],[end,-side,z]],body,shade,1.4);
 for(let u=-length+.22;u<length-.23;u+=.43)
  result+=panel([[u,sideSign*side,z-14],[u+.29,sideSign*side,z-14],[u+.29,sideSign*side,z-5],[u,sideSign*side,z-5]],"#304f69","#b9e1e7");
 result+=panel([[-length,-side,z],[length,-side,z],[length,side,z],[-length,side,z]],roof,shade,2.4);
 result+=panel([[length-.34,-side+.075,z+.1],[length-.07,-side+.075,z+.1],[length-.07,side-.075,z+.1],[length-.34,side-.075,z+.1]],"#31536e","#9ee0ef");
 for(const v of [-side+.13,side-.13]){
  const [x,y]=project(...point(length+.005,v,10));
  result+=`<circle cx="${x}" cy="${y}" r="2.8" fill="#ffefb3"/>`;
 }
 const [a,b]=project(...point(0,0,z+1)),arrow={east:"↘",west:"↖",north:"↗",south:"↙"}[bus.dir];
 return result+`<text x="${a}" y="${b+5}" text-anchor="middle" font-size="18" font-weight="800" fill="#193149" stroke="#ffffffa0" stroke-width=".35">${bus.transfer?"↔":symbol} ${arrow}</text>`;
}
function person(i,route){
 const skin=["#dfab7e","#9c6145","#bc8054","#f3c59a"][i%4],hair=["#433537","#292939","#69513c"][i%3];
 const coat=colors[route][1];
 return `<svg class="transit-person" viewBox="0 0 24 36" aria-hidden="true"><ellipse cx="12" cy="34" rx="9" ry="2" fill="#24442e" opacity=".22"/>
 <path d="M8 24l-1 8m9-8 1 8" stroke="#414861" stroke-width="4" stroke-linecap="round"/>
 <path d="M5 17q7-5 14 0l-1 10H6z" fill="${coat}" stroke="#334252" stroke-width="1"/>
 <circle cx="12" cy="11" r="6.4" fill="${skin}"/><path d="M5.5 11q-.5-12 9-8 5 1 4 7-6-1-8-4-2 4-5 5" fill="${hair}"/>
 <circle cx="10" cy="11" r=".75" fill="#302d36"/><circle cx="15" cy="11" r=".75" fill="#302d36"/><path d="M11 14q1.5 1 3 0" fill="none" stroke="#75494c" stroke-width=".65"/></svg>`;
}
root.SunpatchTransitArt={project,terrain,bus,person,face,colors};
})(window);
