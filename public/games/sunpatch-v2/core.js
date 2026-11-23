/* Sunpatch Farm v2 • Pure gameplay rules, independent of Phaser.
   Keeps the original localStorage save schema and 24 crop slots. */
(function (root) {
  "use strict";
  const CROPS = {
    carrot:{ emoji:"🥕", days:2, price:4, sell:12 },
    tomato:{ emoji:"🍅", days:3, price:7, sell:23 },
    pumpkin:{ emoji:"🎃", days:4, price:11, sell:38 }
  };
  const HIRES = {
    water:{ name:"Ivy", fee:145, wage:5 },
    harvest:{ name:"Mara", fee:285, wage:8 },
    plant:{ name:"Jo", fee:365, wage:9 }
  };
  const UPGRADES = {
    water:{ costs:[110,275] },
    basket:{ costs:[155,355] },
    boots:{ costs:[125,310] }
  };
  const EXPAND_COSTS=[170,420,840];
  const DAY_SECONDS=40, TOTAL_PLOTS=24, START_PLOTS=12;

  function plainInt(v, min, max, otherwise) {
    return Number.isSafeInteger(v) && v>=min && v<=max ? v : otherwise;
  }
  function initialState() {
    return {
      day:1, coins:120, seeds:{carrot:5,tomato:3,pumpkin:2},
      basket:{carrot:0,tomato:0,pumpkin:0},
      plots:Array.from({length:TOTAL_PLOTS},()=>null),
      rain:false, expansion:0,
      hires:{water:false,harvest:false,plant:false},
      staffPaused:{water:false,harvest:false,plant:false},
      upgrades:{water:1,basket:1,boots:1},
      rescueUsed:false, secondsLeft:DAY_SECONDS
    };
  }
  function normalize(raw) {
    if(!raw || typeof raw!=="object") return initialState();
    const result=initialState();
    result.day=plainInt(raw.day,1,50000,1);
    result.coins=plainInt(raw.coins,0,1000000000,120);
    for(const type of Object.keys(CROPS)){
      result.seeds[type]=plainInt(raw.seeds?.[type],0,1000000,result.seeds[type]);
      result.basket[type]=plainInt(raw.basket?.[type],0,1000000,0);
    }
    const values=Array.isArray(raw.plots)?raw.plots:[];
    for(let i=0;i<Math.min(values.length,TOTAL_PLOTS);i++){
      const p=values[i];
      if(p && CROPS[p.type]){
        result.plots[i]={
          type:p.type,
          growth:plainInt(p.growth,0,100,0),
          watered:p.watered===true
        };
      }
    }
    const inferred=Math.ceil(Math.max(0,values.length-START_PLOTS)/4);
    result.expansion=plainInt(raw.expansion,0,3,Math.min(3,inferred));
    for(const key of Object.keys(HIRES)){
      result.hires[key]=raw.hires?.[key]===true;
      result.staffPaused[key]=raw.staffPaused?.[key]===true;
    }
    for(const key of Object.keys(UPGRADES)){
      result.upgrades[key]=plainInt(raw.upgrades?.[key],1,3,1);
    }
    result.rain=raw.rain===true;
    result.rescueUsed=raw.rescueUsed===true;
    result.secondsLeft=typeof raw.secondsLeft==="number" && Number.isFinite(raw.secondsLeft)
      ?Math.max(1,Math.min(DAY_SECONDS,raw.secondsLeft)):DAY_SECONDS;
    // A legacy save can contain crops beyond the accessible area. Never delete them.
    // Unlock enough beds to keep them accessible, subject to the existing 24-bed limit.
    const lastPlanted=result.plots.findLastIndex(p=>p!==null);
    if(lastPlanted>=START_PLOTS){
      result.expansion=Math.max(result.expansion,Math.ceil((lastPlanted+1-START_PLOTS)/4));
    }
    return result;
  }
  function limit(s) { return START_PLOTS + 4*s.expansion; }
  function hasSeeds(s){ return Object.values(s.seeds).some(v=>v>0); }
  function hasBasket(s){ return Object.values(s.basket).some(v=>v>0); }
  function grantEmergencySeeds(s) {
    // No save can become irreversibly stuck, regardless of its earlier rescueUsed flag.
    if(hasSeeds(s) || s.plots.some(Boolean) || hasBasket(s)) return false;
    s.seeds.carrot+=2; return true;
  }
  function checkPlot(s,index){
    return Number.isInteger(index) && index>=0 && index<limit(s);
  }
  function action(s, index, tool) {
    if(!checkPlot(s,index))return {ok:false,message:"This land is still locked."};
    const plot=s.plots[index];
    if(tool==="water"){
      if(!plot)return {ok:false,message:"Plant seeds here first."};
      if(plot.watered)return {ok:false,message:"Already watered today."};
      const range=[0,1,3,6][s.upgrades.water];
      const candidates=[index];
      for(let i=0;i<limit(s);i++){
        if(i!==index && s.plots[i]&&!s.plots[i].watered) candidates.push(i);
      }
      let count=0;
      for(const i of candidates.slice(0,range)){
        if(s.plots[i]&&!s.plots[i].watered){s.plots[i].watered=true;count++;}
      }
      return {ok:true,type:"water",message:count===1?"Watered! 💧":"Watered "+count+" beds! 💧"};
    }
    if(tool==="harvest"){
      if(!plot)return {ok:false,message:"Nothing to harvest here."};
      if(plot.growth<CROPS[plot.type].days)
        return {ok:false,message:"Still growing: "+plot.growth+"/"+CROPS[plot.type].days+" mornings."};
      s.basket[plot.type]+=1;
      s.plots[index]=null;
      return {ok:true,type:"harvest",message:"Harvested "+plot.type+"! Visit the market. 🧺"};
    }
    if(!CROPS[tool])return {ok:false,message:"Select a seed first."};
    if(plot)return {ok:false,message:"This bed is occupied. Water or harvest it."};
    if(s.seeds[tool]<1){
      grantEmergencySeeds(s);
      if(s.seeds[tool]<1)return {ok:false,needsMarket:true,message:"Get more "+tool+" seeds at the stand."};
    }
    s.seeds[tool]--;
    s.plots[index]={type:tool,growth:0,watered:s.rain};
    return {ok:true,type:"plant",message:"Planted "+tool+"! 🌱"};
  }
  function buySeed(s,kind,quantity=1){
    if(!CROPS[kind] || !Number.isSafeInteger(quantity) || quantity<1 || quantity>30)
      return {ok:false,message:"Invalid purchase."};
    const cost=CROPS[kind].price*quantity;
    if(s.coins<cost)return {ok:false,message:"Not enough coins."};
    s.coins-=cost;s.seeds[kind]+=quantity;
    return {ok:true,message:"Bought "+quantity+" "+kind+" seeds."};
  }
  function sell(s){
    let base=0;
    for(const type of Object.keys(CROPS))base+=s.basket[type]*CROPS[type].sell;
    if(!base)return {ok:false,message:"Harvest something first."};
    const earned=Math.round(base*(1+(s.upgrades.basket-1)*.25));
    s.coins+=earned;
    for(const type of Object.keys(CROPS))s.basket[type]=0;
    return {ok:true,earned,message:"Sold for "+earned+" coins! 🪙"};
  }
  function expand(s){
    if(s.expansion>=3)return {ok:false,message:"All land is already unlocked."};
    const price=EXPAND_COSTS[s.expansion];
    if(s.coins<price)return {ok:false,message:"You need "+price+" coins to expand."};
    s.coins-=price;s.expansion++;
    return {ok:true,message:"Four more beds unlocked! 🌳"};
  }
  function upgrade(s,key){
    if(!UPGRADES[key])return {ok:false,message:"Unknown tool."};
    const level=s.upgrades[key];
    if(level>=3)return {ok:false,message:"Already fully upgraded."};
    const price=UPGRADES[key].costs[level-1];
    if(s.coins<price)return {ok:false,message:"You need "+price+" coins."};
    s.coins-=price;s.upgrades[key]++;
    return {ok:true,message:"Upgrade complete!"};
  }
  function hire(s,key){
    if(!HIRES[key] || s.hires[key])return {ok:false,message:"Already hired."};
    if(s.coins<HIRES[key].fee)return {ok:false,message:"Not enough coins."};
    s.coins-=HIRES[key].fee;s.hires[key]=true;s.staffPaused[key]=false;
    return {ok:true,message:HIRES[key].name+" joined the farm!"};
  }
  function toggleWorker(s,key){
    if(!HIRES[key]||!s.hires[key])return {ok:false,message:"Hire this worker first."};
    s.staffPaused[key]=!s.staffPaused[key];
    return {ok:true,message:s.staffPaused[key]?"Worker paused. No wages.":"Worker back on duty."};
  }
  function nextDay(s,rain=Math.random()<.22){
    if(s.day>=50000)return {ok:false,message:"The calendar has reached its limit."};
    s.day++;
    let grown=0,harvested=0,planted=0,watered=0;
    for(let i=0;i<limit(s);i++){
      const p=s.plots[i];
      if(p?.watered && p.growth<CROPS[p.type].days){p.growth++;grown++;}
    }
    s.rain=rain;
    for(let i=0;i<limit(s);i++)if(s.plots[i])s.plots[i].watered=rain;
    const paid={};
    for(const kind of ["harvest","plant","water"]){
      paid[kind]=false;
      if(s.hires[kind]&&!s.staffPaused[kind]&&s.coins>=HIRES[kind].wage){
        s.coins-=HIRES[kind].wage;paid[kind]=true;
      }
    }
    if(paid.harvest)for(let i=0;i<limit(s);i++){
      const p=s.plots[i];
      if(p && p.growth>=CROPS[p.type].days){s.basket[p.type]++;s.plots[i]=null;harvested++;}
    }
    if(paid.plant){
      for(let i=0;i<limit(s)&&planted<4;i++){
        if(s.plots[i])continue;
        const type=Object.keys(CROPS).find(name=>s.seeds[name]>0);
        if(!type)break;
        s.seeds[type]--;s.plots[i]={type,growth:0,watered:rain};planted++;
      }
    }
    if(paid.water)for(let i=0;i<limit(s);i++){
      const p=s.plots[i];
      if(p && !p.watered && p.growth<CROPS[p.type].days){p.watered=true;watered++;}
    }
    s.secondsLeft=DAY_SECONDS;
    const rescue=grantEmergencySeeds(s);
    return {ok:true,grown,harvested,planted,watered,paid,rescue,
      message:"Day "+s.day+": "+(rain?"rain 🌧️":"sunshine ☀️")+
      (harvested?" · "+harvested+" harvested":"")+
      (rescue?" · starter seeds added":"")};
  }
  // Obstacle-aware A* used by pointer-based walking. Coordinates are screen-plane
  // world positions (not 3D camera angles), so character direction is deterministic.
  function facing(dx,dy,previous="front") {
    if(Math.abs(dx)+Math.abs(dy)<.1)return previous;
    if(dy<-Math.abs(dx)*.55)return "back";
    if(dy>Math.abs(dx)*.55)return "front";
    return "side";
  }
  // Fixed-angle 2D game: movement direction never depends on camera or rotation.
  function searchPath(start,goal,blocked,options={}) {
    const step=options.step||32;
    const width=options.width||1400,height=options.height||1050;
    const cols=Math.floor(width/step),rows=Math.floor(height/step);
    function toCell(p){
      return {x:Math.max(0,Math.min(cols-1,Math.round(p.x/step))),
        y:Math.max(0,Math.min(rows-1,Math.round(p.y/step)))};
    }
    function pt(x,y){return {x:x*step,y:y*step};}
    const a=toCell(start),b=toCell(goal);
    const pointBlocked=(x,y)=>x<1||y<1||x>=cols-1||y>=rows-1||blocked(x*step,y*step);
    if(pointBlocked(b.x,b.y))return null;
    const code=(x,y)=>y*cols+x;
    const opened=new Set([code(a.x,a.y)]),done=new Set(),parent=new Map(),cost=new Map([[code(a.x,a.y),0]]);
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    let found=false;
    for(let iterations=0;opened.size && iterations<cols*rows*3;iterations++){
      let current=-1,min=Infinity;
      for(const id of opened){
        const x=id%cols,y=Math.floor(id/cols),score=cost.get(id)+Math.hypot(x-b.x,y-b.y);
        if(score<min){min=score;current=id;}
      }
      opened.delete(current);
      if(current===code(b.x,b.y)){found=true;break;}
      done.add(current);
      const x=current%cols,y=Math.floor(current/cols);
      for(const [dx,dy] of directions){
        const nx=x+dx,ny=y+dy,id=code(nx,ny);
        if(pointBlocked(nx,ny)||done.has(id))continue;
        if(dx&&dy && (pointBlocked(x+dx,y)||pointBlocked(x,y+dy)))continue;
        // Check the full segment, not just endpoints. A character cannot cut through
        // a bed corner between two legal grid nodes.
        if(!clearLine(pt(x,y),pt(nx,ny)))continue;
        const next=cost.get(current)+(dx&&dy?1.41421356237:1);
        if(next < (cost.get(id)??Infinity)){
          cost.set(id,next);parent.set(id,current);opened.add(id);
        }
      }
    }
    if(!found)return null;
    let current=code(b.x,b.y),path=[];
    while(current!==code(a.x,a.y)){
      path.push(pt(current%cols,Math.floor(current/cols)));
      current=parent.get(current);
      if(current===undefined)return null;
    }
    path.reverse();
    // LOS smoothing; never cut corners through a bed or a wall.
    function clearLine(from,to){
      const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/2));
      for(let i=1;i<=n;i++){
        const t=i/n;
        if(blocked(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t))return false;
      }
      return true;
    }
    const all=[start,...path],smooth=[];
    let i=0;
    while(i<all.length-1){
      let far=i+1;
      for(let j=all.length-1;j>i+1;j--)if(clearLine(all[i],all[j])){far=j;break;}
      smooth.push({...all[far]});i=far;
    }
    if(clearLine(smooth.at(-1)||start,goal))smooth.push({...goal});
    return smooth;
  }
  const exported={CROPS,HIRES,UPGRADES,EXPAND_COSTS,DAY_SECONDS,TOTAL_PLOTS,
    initialState,normalize,limit,grantEmergencySeeds,action,buySeed,sell,expand,
    upgrade,hire,toggleWorker,nextDay,searchPath,facing};
  if(typeof module==="object" && module.exports)module.exports=exported;
  root.SunpatchCore=exported;
})(typeof window!=="undefined"?window:globalThis);
