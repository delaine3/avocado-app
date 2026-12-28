/* Original overhead park, buses and passengers for Willow Lane. */
(function(root){
"use strict";
const paint={
 red:["#fa4d63","#bd2346","#ff9e97","●","Red"],blue:["#3587fa","#2155ca","#8ad2ff","◆","Blue"],
 gold:["#ffca38","#d88913","#fff292","✦","Yellow"],green:["#60cc4c","#299742","#b7f36b","▲","Green"],
 violet:["#9c66ef","#643cc0","#d3adff","✿","Purple"],pink:["#f369be","#cb3892","#ffb7df","♥","Pink"],
 orange:["#ff8a40","#ce511e","#ffc274","■","Orange"],teal:["#24cbbc","#138f99","#80f5e0","✚","Turquoise"]
};
const skins=["#e8a877","#b67753","#f5c899","#8f593f","#d99165"];
const hairs=["#362e37","#593947","#47332d","#54302c","#744333"];
const point=([x,y])=>x.toFixed(2)+" "+y.toFixed(2);
function geometry(game,w,h){
 const wide=w>h,top=wide?359:451,low=h-44;
 const sy=(low-top)/game.rows,sx=Math.min((w-152)/game.cols,sy*1.31);
 const left=(w-sx*game.cols)/2,right=w-left,roadY=top-26;
 return {w,h,wide,top,low,left,right,sx,sy,roadY,laneL:left-38,laneR:right+38,lower:low+22,
  bayY:wide?281:357,queues:game.queues.map((queue,gate)=>queueTrack(w,wide,queue.length,gate))};
}
const gridCenter=(g,x,y)=>[g.left+(x+.5)*g.sx,g.top+(y+.5)*g.sy];
const bay=(g,index,count)=>[g.w/2+(index-(count-1)/2)*(g.wide?118:133),g.bayY];
// The two mirrored lobes end at separate gates. Distance increases away from each gate.
function queueTrack(w,wide,total,gate){
 const head=wide?216:286,outer=w/2-(wide?92:48),sign=gate===0?-1:1;
 const spread=Math.min(1,.47+total*.012);
 const vertices=[[36,head],[66,head-31],[outer-34,head-31],[outer,head-75],[outer,69],
  [outer-42,29],[76,29],[31,72],[31,head-99],[70,head-72],
  [outer-62,head-72],[outer-46,head-101],[outer-46,81],[outer-73,68],
  [91,68],[73,91],[73,head-117],[outer-96,head-117]].map(([x,y])=>
   [36+(x-36)*spread,head-(head-y)*(.72+.28*spread)]);
 const points=[vertices[0]],mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 for(let i=1;i<vertices.length-1;i++){
  const [a,b,c]=vertices.slice(i-1,i+2);
  const inset=p=>mix(b,p,Math.min(.46,22/Math.hypot(b[0]-p[0],b[1]-p[1])));
  const before=inset(a),after=inset(c);
  for(let n=0;n<=7;n++)points.push(mix(mix(before,b,n/7),mix(b,after,n/7),n/7));
 }
 points.push(vertices.at(-1));
 let length=0;
 const samples=points.map(([x,y],i)=>{
  if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
  return {at:length,point:[w/2+sign*x,y]};
 });
 const step=Math.min(wide?27:24,(length-13)/Math.max(1,total-1));
 const end=Math.min(length,Math.max(32,(total-1)*step+13));
 const at=distance=>{
  const d=Math.max(0,Math.min(end,distance));
  const i=samples.findIndex(sample=>sample.at>=d);
  if(i<=0)return samples[0].point;
  const a=samples[i-1],b=samples[i];
  return mix(a.point,b.point,(d-a.at)/(b.at-a.at));
 };
 return {front:at(0),at,step,end,scale:Math.min(1,step/24)};
}
const queuePoint=(g,gate,index)=>g.queues[gate].at(g.queues[gate].step*index);
function queueMotion(g,gate,from,to){
 const points=Array.from({length:6},(_,i)=>queuePoint(g,gate,from+(to-from)*i/5));
 const [a,b]=[points[0],points.at(-1)];
 const straight=points.every(p=>Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))<.1);
 return straight?[a,b]:points;
}
function queueRail(queue,offset){
 const count=Math.ceil(queue.end/4);
 const points=Array.from({length:count+1},(_,i)=>{
  const d=i*queue.end/count,[x,y]=queue.at(d),a=queue.at(d-1),b=queue.at(d+1);
  const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.hypot(dx,dy);
  return point([x-offset*dy/span,y+offset*dx/span]);
 });
 return "M"+points.join("L");
}
const busPos=(g,bus,dirs)=>{
 const [dx,dy]=dirs[bus.dir];
 return gridCenter(g,bus.x+dx*(bus.length-1)/2,bus.y+dy*(bus.length-1)/2);
};

function scenery(g,game){
 const {w,h,laneL,laneR,roadY,lower,left,right,top,low,queues}=g;
 const track=`M${laneL+25},${roadY} H${laneR-25} Q${laneR},${roadY} ${laneR},${roadY+25} V${lower-25}
 Q${laneR},${lower} ${laneR-25},${lower} H${laneL+25} Q${laneL},${lower} ${laneL},${lower-25}
 V${roadY+25} Q${laneL},${roadY} ${laneL+25},${roadY}Z`;
 const headY=queues[0].front[1];
 const paths=queues.map((queue,gate)=>{
  const [x,y]=queue.front,d=queueRail(queue,0);
  const railing=[-14,14].map(offset=>{
   const rail=queueRail(queue,offset);
   return `<path d="${rail}" fill="none" stroke="#506c77" stroke-width="5" stroke-linecap="round"/>
    <path d="${rail}" fill="none" stroke="#f9fff7" stroke-width="2.2" stroke-linecap="round" transform="translate(0 -1.2)"/>`;
  }).join("");
  return `<path d="${d}" fill="none" stroke="#b5c8c5" stroke-width="34" stroke-linecap="round"/>
   <path d="${d}" fill="none" stroke="#d4e3db" stroke-width="27" stroke-linecap="round"/>
   ${railing}
   <g data-boarding-entrance="${gate}" transform="translate(${x} ${y})">
    <path d="M-11 6h22l14 20h-50z" fill="#efd899" stroke="#b89358" stroke-width="1.5"/>
    <path d="M-9 12h18m-13 5h8" fill="none" stroke="#fff2c7" stroke-width="2" stroke-linecap="round"/>
    <path d="M-16 1v13m32-13v13" stroke="#536f79" stroke-width="5" stroke-linecap="round"/>
    <circle cx="-16" cy="1" r="3.5" fill="#fff8df"/><circle cx="16" cy="1" r="3.5" fill="#fff8df"/>
   </g>`;
 }).join("");
 const trees=[[54,52,1],[w-49,73,1.12],[65,headY+12,.79],[w-57,headY+12,.82],
  [laneL-46,roadY+85,.9],[laneR+48,roadY+118,.88],[laneL-43,lower-65,.78],[laneR+47,lower-45,1.03]];
 const bays=Array.from({length:game.bayCount},(_,index)=>{
  const [x,y]=bay(g,index,game.bayCount);
  return `<g transform="translate(${x} ${y})"><path d="M-34 39v-69q0-15 15-15h38q15 0 15 15v69" fill="#92aab5" stroke="#e9f2ee" stroke-width="3" stroke-linejoin="round"/>
   <path d="M-26 38v-62q0-14 14-14h24q14 0 14 14v62" fill="none" stroke="#cdd9dc" stroke-width="2" stroke-dasharray="5 5"/>
   <rect x="-25" y="-48" width="50" height="7" rx="3" fill="#fdf3c7"/><path d="M-8 21 0 13l8 8" fill="none" stroke="#dae8eb" stroke-width="2.5" stroke-linecap="round"/>
   <circle id="transit-lamp-${index}" cx="40" cy="-37" r="5" fill="#81bea6"/></g>`;
 }).join("");
 const edge=game.level>=4&&(game.level%3===1?26:game.level%3===2?18:7)||7;
 return `<defs>
  <linearGradient id="transit-turf" x2="0" y2="1"><stop stop-color="#bfe2d5"/><stop offset="1" stop-color="#9fcfc3"/></linearGradient>
  <linearGradient id="transit-pad" x2="0" y2="1"><stop stop-color="#e5eaf0"/><stop offset="1" stop-color="#c1d3df"/></linearGradient>
  <linearGradient id="transit-shine" x2="0" y2="1"><stop stop-color="white" stop-opacity=".48"/><stop offset=".68" stop-color="white" stop-opacity="0"/></linearGradient>
  <linearGradient id="transit-glass" x2=".9" y2="1"><stop stop-color="#a9e9ff"/><stop offset=".34" stop-color="#487fa7"/><stop offset="1" stop-color="#263953"/></linearGradient>
  ${Object.entries(paint).map(([color,[base,dark,light]])=>`<linearGradient id="transit-paint-${color}" x2="0" y2="1"><stop stop-color="${light}"/><stop offset=".23" stop-color="${base}"/><stop offset=".86" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`).join("")}
  <pattern id="transit-paver" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 0h24M0 12h24M6 0v12m12 0v12" stroke="#a2b6ba" opacity=".18"/></pattern>
  <g id="transit-tree"><ellipse cx="6" cy="15" rx="24" ry="13" fill="#598a80" opacity=".25"/><path d="M-3 13h6V-2h-6z" fill="#98704f"/>
   <path d="M-19 2c-9-13 0-29 15-29 9-9 24 0 24 11 11 19-18 35-39 18" fill="#5ca786"/>
   <path d="M-17-2c-5-13 5-24 16-21 6-5 12-2 15 4-2 12-13 22-31 17" fill="#8bc69b"/><circle cx="-10" cy="-11" r="3" fill="#bee198"/></g>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#transit-turf)"/>
  <rect x="65" y="8" width="${w-130}" height="${headY+34}" rx="33" fill="#8fb8b5"/>
  <rect x="65" y="4" width="${w-130}" height="${headY+33}" rx="33" fill="#eceee5"/>
  <rect x="65" y="4" width="${w-130}" height="${headY+33}" rx="33" fill="url(#transit-paver)"/>
  ${paths}
  <path d="M0 ${roadY}H${w}" stroke="#748ca0" stroke-width="48"/><path d="M0 ${roadY}H${w}" stroke="#b9cbd5" stroke-width="2" stroke-dasharray="12 12"/>
  <path d="${track}" fill="none" stroke="#a3bdc2" stroke-width="55" stroke-linejoin="round"/>
  <path d="${track}" fill="none" stroke="#8299ac" stroke-width="44" stroke-linejoin="round"/>
  <path d="${track}" fill="none" stroke="#dce7e9" stroke-width="1.5" stroke-dasharray="10 10" opacity=".8"/>
  <rect x="${left-edge*.27}" y="${top-4}" width="${right-left+edge*.54}" height="${low-top+7}" rx="${edge}" fill="url(#transit-pad)" stroke="#b4c7d1" stroke-width="2"/>
  <path d="M${left+16} ${top+10}h${right-left-32}M${left+16} ${low-8}h${right-left-32}" stroke="white" stroke-width="2" opacity=".55" stroke-dasharray="4 12"/>
  <path d="M${w/2-(game.bayCount*67)} ${roadY-17}v-${roadY-g.bayY-13}q0-24 24-24h${game.bayCount*134-48}q24 0 24 24v${roadY-g.bayY-13}" fill="#c4d4d8" stroke="#e9efed" stroke-width="3"/>
  ${bays}
  ${Array.from({length:9},(_,i)=>`<rect x="${w/2-32+i*8}" y="${roadY-23}" width="4" height="13" rx="1" fill="#edf1e8" opacity=".8"/>`).join("")}
  ${trees.filter(([x])=>x>15&&x<w-15).map(([x,y,s])=>`<use href="#transit-tree" transform="translate(${x} ${y}) scale(${s})"/>`).join("")}`;
}

function vehicle(bus,g){
 const [,dark,light,mark]=paint[bus.color];
 const width=Math.min(g.sx,g.sy)*.82,len=Math.min(width*(bus.length===2?3.15:3.75),(bus.dir%2?g.sy:g.sx)*bus.length-7);
 const drawLen=len/width*40,r=drawLen/2;
 const dots=Array.from({length:bus.capacity},(_,i)=>`<circle data-seat="${i}" cx="${-r+10+i*6.5}" cy="-8" r="2.35" fill="#28344d" opacity=".53"/>`).join("");
 return `<g transform="scale(${width/40})"><rect x="${-r-2}" y="-23" width="${drawLen+4}" height="46" rx="11" fill="transparent"/>
  <rect x="${-r+2}" y="-14" width="${drawLen+5}" height="41" rx="15" fill="#3a557b" opacity=".12"/>
  <rect x="${-r+2}" y="-14" width="${drawLen+1}" height="39" rx="14" fill="#3a557b" opacity=".16"/>
  <path d="M${-r+10} -18v36m${drawLen-23} -36v36" stroke="#29364d" stroke-width="10" stroke-linecap="round"/>
  <path d="M${-r+7} 21h6m${drawLen-29} 0h6" stroke="#55677c" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="${-r}" y="-18" width="${drawLen}" height="38" rx="13" fill="${dark}"/>
  <rect x="${-r}" y="-19.5" width="${drawLen}" height="34" rx="12" fill="url(#transit-paint-${bus.color})" stroke="${dark}" stroke-width="1.2"/>
  <rect x="${-r+4}" y="-17" width="${drawLen-8}" height="23" rx="9" fill="url(#transit-shine)"/>
  <path d="M${-r+12} -16h${drawLen-39}" stroke="${light}" stroke-width="1.4" stroke-linecap="round" opacity=".88"/>
  <path d="M${-r+10} 12h${drawLen-37}" stroke="#293e62" stroke-width="5" stroke-dasharray="10 3" opacity=".8"/>
  <path d="M${-r+9} 16h${drawLen-25}" stroke="${light}" stroke-width="1" stroke-linecap="round" opacity=".54"/>
  <path d="M${r-19} -14q13 0 15 8v11q-1 6-15 6l-3-4v-17z" fill="url(#transit-glass)" stroke="#27425c" stroke-width="1.3"/>
  <path d="M${r-17} -11q10 0 11 7v6l-12-9z" fill="#a9e5fb" opacity=".72"/>
  <path d="M${r-5} -13l2 3m-2 18-2 3" fill="none" stroke="#fffbd5" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M${-r+4} 5v5" stroke="#ffbeab" stroke-width="2.6" stroke-linecap="round"/>
  ${dots}<text x="${-r+13}" y="7" text-anchor="middle" fill="#fffdf3" font-size="14" font-weight="900">${mark}</text>
  <path d="M${r-39} -2h13l-5-5m5 5-5 5" fill="none" stroke="white" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
 </g>`;
}
function passenger(rider,scale){
 const [,dark,light,mark]=paint[rider.color],i=rider.id;
 return `<g transform="scale(${scale})"><ellipse cx="2" cy="12" rx="11" ry="5" opacity=".25" fill="#36506b"/>
  <g class="transit-rider-body">
  <path d="M-5 6v6m10-6v6" stroke="#415273" stroke-width="4" stroke-linecap="round"/>
  <path d="M-11 6q-1-10 11-10T11 6q-3 7-11 7T-11 6" fill="url(#transit-paint-${rider.color})" stroke="${dark}" stroke-width="1.4"/>
  <text x="0" y="9" font-size="8" text-anchor="middle" fill="white">${mark}</text>
  <circle cy="-7" r="9" fill="${skins[i%5]}"/>
  <path d="M-9-7q-2-12 10-11 10 0 8 10l-5-4-5 2-4-1z" fill="${hairs[i%5]}"/>
  <path d="M-6-15q3-2 7-2" stroke="${light}" stroke-width="1.4" opacity=".7" stroke-linecap="round"/>
  <circle cx="-3" cy="-7" r="1" fill="#27334a"/><circle cx="3" cy="-7" r="1" fill="#27334a"/>
  <path d="M-8-4q1 5 8 6 7-1 8-6" fill="none" stroke="#9f664e" opacity=".38" stroke-width="1.3"/>
  <path d="M-1-4q1.5 1.3 3 0" fill="none" stroke="#773d49" stroke-linecap="round"/>
  </g></g>`;
}
const api={geometry,bay,queuePoint,queueMotion,busPos,scenery,vehicle,passenger,paint};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchTransitArt=api;
})(typeof globalThis==="undefined"?this:globalThis);
