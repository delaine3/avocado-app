/* Sunpatch Farm v2: sprite-native Phaser game.
   Real AvoLog plants are not accessed or modified. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const rules=window.SunpatchCore;
  if(!window.Phaser||!rules){
    $("loading").style.display="none";
    $("fatal").style.display="flex";
    $("fatalInfo").textContent="The game engine did not load. Check your connection and reload.";
    return;
  }
  const W=1400,H=1090;
  const CROPS=rules.CROPS;
  const cropFrames={carrot:6,tomato:7,pumpkin:8};
  const cropEmoji={carrot:"🥕",tomato:"🍅",pumpkin:"🎃"};
  const cropColors={carrot:0xef9d42,tomato:0xe85d43,pumpkin:0xf0ad38};
  const spots=[];
  for(let row=0;row<3;row++)for(let col=0;col<4;col++)
    spots.push({x:399+col*190,y:507+row*142});
  for(let col=0;col<4;col++)spots.push({x:399+col*190,y:363});
  for(let col=0;col<4;col++)spots.push({x:399+col*190,y:936});
  for(let row=0;row<4;row++)spots.push({x:1180,y:498+row*139});
  const trees=[
    [85,250,.92],[210,190,1.1],[470,200,1],[607,190,1.05],[772,182,1.15],
    [905,188,1.05],[1050,145,1.16],[1290,230,1.05],[100,940,1.12],[220,1025,1.08],
    [1310,980,.98],[1320,700,1.05]
  ];
  const npcNames={water:"Ivy",harvest:"Mara",plant:"Jo"};
  const coin=n=>n.toLocaleString("en-US");
  const stage=$("stage");
  const safeStorage={get(key){try{return localStorage.getItem(key)}catch{return null}},
                     set(key,v){try{localStorage.setItem(key,v)}catch{}}};
  let sceneRef=null,storageKey="avolog-sunpatch-guest-v1";
  let saveState=rules.initialState(),tool="carrot",panel=null,toastTimer=0;
  let lastUi=0;
  function persist(){safeStorage.set(storageKey,JSON.stringify(saveState));}
  function recover(key){
    storageKey=key;
    try{saveState=rules.normalize(JSON.parse(safeStorage.get(key)))}catch{saveState=rules.initialState()}
    const got=rules.grantEmergencySeeds(saveState);
    if(got)persist();
    if(tool in CROPS && saveState.seeds[tool]===0)tool=Object.keys(CROPS).find(k=>saveState.seeds[k]>0)||"carrot";
    if(sceneRef){sceneRef.abortMove();sceneRef.drawBeds();sceneRef.updateWorkers(true)}
    refresh();
    if(got)notice("🌱 Free starter seeds added. Tap a brown bed to plant!");
  }
  function notice(message){
    $("toast").textContent=message;$("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2800);
  }
  function commit(message,redo=true){
    persist();if(redo&&sceneRef)sceneRef.drawBeds();refresh();if(panel)renderPanel();if(message)notice(message);
  }
  function selectedLabel(){
    return tool==="water"?"💧 Water":tool==="harvest"?"🧺 Harvest":cropEmoji[tool]+" Plant "+tool;
  }
  function refresh(){
    $("coins").textContent="🪙 "+coin(saveState.coins);
    $("day").textContent="☀️ Day "+saveState.day;
    $("weather").textContent=saveState.rain?"🌧️ Rain":"🌤️ Sunny";
    $("timer").textContent=(panel?"⏸ Paused":"⏳ "+Math.ceil(saveState.secondsLeft)+"s");
    $("status").textContent=selectedLabel()+(tool in CROPS?" · "+saveState.seeds[tool]+" seeds":"");
    $("seedDetail").textContent=tool in CROPS?cropEmoji[tool]+" "+saveState.seeds[tool]+" seeds":"Pick seed";
    for(const button of document.querySelectorAll("[data-tool]"))
      button.classList.toggle("active",button.dataset.tool===(tool in CROPS?"plant":tool));
    for(const button of document.querySelectorAll("[data-panel]"))
      button.classList.toggle("active",panel===button.dataset.panel);
    const crops=saveState.plots.slice(0,rules.limit(saveState)), basket=rulesHasBasket();
    let icon="🌱",message="Tap a brown bed. Your farmer walks there and plants.";
    if(basket){
      icon="🏪";message="Harvest basket ready! Tap Market to sell.";
    }else if(crops.some(p=>p&&p.growth>=CROPS[p.type].days)){
      icon="🧺";message="Ripe crops! Select Harvest and tap a bed.";
    }else if(crops.some(p=>p&&!p.watered)){
      icon="💧";message="Select Water, then tap the planted bed.";
    }else if(crops.some(p=>p&&p.watered)){
      icon="☀️";message="Watered! Wait for morning or tap Next morning.";
    }else if(!Object.values(saveState.seeds).some(n=>n>0)){
      icon="🏪";message="Visit Market for seeds. Carrots cost 4 coins.";
    }
    $("taskEmoji").textContent=icon;$("taskMessage").textContent=message;
  }
  function rulesHasBasket(){return Object.values(saveState.basket).some(x=>x>0)}
  function setTool(newTool){
    if(newTool==="plant"){
      if(!(tool in CROPS))
        tool=Object.keys(CROPS).find(k=>saveState.seeds[k]>0)||"carrot";
    }else if(newTool==="water"||newTool==="harvest")tool=newTool;
    else if(CROPS[newTool])tool=newTool;
    closePanel();refresh();
    if(tool in CROPS&&!saveState.seeds[tool])notice("No "+tool+" seeds. Buy one at Market 🏪");
    else notice(tool==="water"?"Tap the crop you want to water.":tool==="harvest"?"Tap a ripe crop to harvest.":"Tap a brown bed to plant.");
  }
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function item(title,detail,act,label,disabled=false){
    return '<div class="item"><div><strong>'+escape(title)+'</strong><small>'+escape(detail)+'</small></div>'+
      '<button type="button" data-action="'+escape(act)+'" '+(disabled?"disabled":"")+'>'+escape(label)+'</button></div>';
  }
  function openPanel(name){
    panel=name;$("panel").classList.add("open");renderPanel();refresh();
  }
  function closePanel(){panel=null;$("panel").classList.remove("open");refresh();}
  function renderPanel(){
    if(!panel)return;
    const body=$("panelBody"),head=$("panelTitle"),copy=$("panelCopy");
    if(panel==="market"){
      head.textContent="🏪 Farm Stand";
      copy.textContent="🌱 Buy seeds · 🧺 Sell produce";
      let html='<div class="market-grid">';
      for(const type of Object.keys(CROPS)){
        const cost=CROPS[type].price,selected=tool===type;
        html+='<div class="market-card"><span class="crop">'+cropEmoji[type]+'</span>'+
          '<span class="qty">🌱 '+saveState.seeds[type]+' · '+CROPS[type].days+' ☀️</span>'+
          '<button type="button" data-action="buy:'+type+'" '+(saveState.coins<cost?"disabled":"")+
          ' aria-label="Buy '+type+' seed for '+cost+' coins">+1 · 🪙'+cost+'</button>'+
          '<button type="button" class="'+(selected?"selected":"")+'" data-action="select:'+type+
          '" aria-label="Select '+type+' seeds">'+(selected?"✓ Selected":"🌱 Plant")+'</button></div>';
      }
      let value=0,count=0;
      for(const [type,qty] of Object.entries(saveState.basket)){
        value+=CROPS[type].sell*qty;count+=qty;
      }
      value=Math.round(value*(1+.25*(saveState.upgrades.basket-1)));
      html+='</div><div class="sell"><strong>🧺 '+count+' crops</strong><button type="button" data-action="sell" '+(!count?"disabled":"")+
        '>Sell · 🪙 '+coin(value)+'</button></div>';
      body.innerHTML=html;
    }else if(panel==="staff"){
      head.textContent="👩🏾‍🌾 Farm Helpers";
      copy.textContent="Workers perform their duties every morning. Pause any worker to stop wages.";
      let html="";
      for(const [kind,info] of Object.entries(rules.HIRES)){
        const hired=saveState.hires[kind],paused=saveState.staffPaused[kind];
        const title={water:"💧 Ivy · Watering",harvest:"🧺 Mara · Harvesting",plant:"🌱 Jo · Planting"}[kind];
        const label=hired?(paused?"▶ Resume":"⏸ Pause"):"Hire · 🪙"+info.fee;
        html+=item(title,"Wage "+info.wage+" coins each morning",hired?"toggle:"+kind:"hire:"+kind,label,
           !hired&&saveState.coins<info.fee);
      }
      body.innerHTML=html;
    }else if(panel==="land"){
      head.textContent="🌳 New Land";copy.textContent="Add four farm beds each time you expand.";
      const n=saveState.expansion,price=rules.EXPAND_COSTS[n];
      body.innerHTML=item("🌿 "+rules.limit(saveState)+" of 24 beds unlocked",
        n>=3?"All fields unlocked":"Four extra beds",
        "expand",n>=3?"Fully expanded":"Expand · 🪙"+price,n>=3||saveState.coins<price);
    }else if(panel==="upgrades"){
      head.textContent="🛠️ Tool Shop";copy.textContent="Permanent upgrades paid for with farm coins.";
      let html="";
      for(const [key,obj] of Object.entries(rules.UPGRADES)){
        const level=saveState.upgrades[key],price=obj.costs[level-1];
        html+=item({water:"💦 Water several beds",basket:"🧺 Better sale prices",boots:"👟 Faster walking"}[key],
          "Level "+level+"/3",
          "upgrade:"+key,level>=3?"Max level":"Upgrade · 🪙"+price,level>=3||saveState.coins<price);
      }
      body.innerHTML=html;
    }else if(panel==="help"){
      head.textContent="🌻 How to Farm";
      copy.textContent="You can explore by dragging your finger. The farmer must walk to a bed before using her tools.";
      body.innerHTML='<div style="font-size:15px;line-height:2.2;padding:5px 2px">'+
        '🌱 <strong>Plant</strong> · Tap a brown bed<br>'+
        '💧 <strong>Water</strong> · Select Water and tap the crop<br>'+
        '☀️ <strong>Grow</strong> · Watered mornings advance growth<br>'+
        '🧺 <strong>Harvest</strong> · Tap ripe crops<br>'+
        '🏪 <strong>Market</strong> · Buy seeds and sell harvest<br>'+
        '👩🏾‍🌾 <strong>Hire</strong> · Workers help each morning<br>'+
        '🌳 <strong>Expand</strong> · Unlock more farm beds</div>';
    }
  }
  function buyMarket(type){
    const res=rules.buySeed(saveState,type,1);
    if(res.ok){tool=type;commit("🌱 "+cropEmoji[type]+" Seed bought! Tap a brown bed.",false);closePanel();}
    else notice(res.message);
  }
  function shopAction(a){
    const [kind,value]=a.split(":");
    if(kind==="select"){tool=value;closePanel();refresh();notice("🌱 "+cropEmoji[value]+" Ready! Tap an empty bed.");return;}
    if(kind==="buy"){buyMarket(value);return;}
    let result;
    if(kind==="sell")result=rules.sell(saveState);
    else if(kind==="expand")result=rules.expand(saveState);
    else if(kind==="hire")result=rules.hire(saveState,value);
    else if(kind==="toggle")result=rules.toggleWorker(saveState,value);
    else if(kind==="upgrade")result=rules.upgrade(saveState,value);
    if(!result)return;
    if(result.ok){
      if(sceneRef){
        if(kind==="expand")sceneRef.drawBeds();
        if(kind==="hire"||kind==="toggle")sceneRef.updateWorkers(true);
      }
      commit(result.message);
    }else notice(result.message);
  }
  $("closePanel").addEventListener("click",closePanel);
  $("panelBody").addEventListener("click",e=>{
    const button=e.target.closest("[data-action]");
    if(button&&!button.disabled)shopAction(button.dataset.action);
  });
  document.querySelectorAll("[data-tool]").forEach(button=>button.addEventListener("click",()=>setTool(button.dataset.tool)));
  document.querySelectorAll("[data-panel]").forEach(button=>button.addEventListener("click",()=>openPanel(button.dataset.panel)));
  $("upgradeBtn").addEventListener("click",()=>openPanel("upgrades"));
  $("helpBtn").addEventListener("click",()=>openPanel("help"));
  $("nextDay").addEventListener("click",()=>{const res=rules.nextDay(saveState);if(res.ok){
    if(sceneRef){sceneRef.drawBeds();sceneRef.updateWorkers(true)}
    commit(res.message);
  }else notice(res.message)});
  $("restart").addEventListener("click",()=>{
    if(!confirm("Restart Sunpatch Farm? This resets only your virtual crops, coins and upgrades. Your real AvoLog plants are safe."))return;
    saveState=rules.initialState();tool="carrot";persist();closePanel();
    if(sceneRef){sceneRef.abortMove();sceneRef.updateWorkers(true);sceneRef.drawBeds();}
    refresh();notice("🌻 Fresh farm, fresh start!");
  });
  window.addEventListener("beforeunload",persist);
  window.addEventListener("message",e=>{
    if(e.origin!==window.location.origin||e.data?.type!=="AVO_FARM_INIT")return;
    const id=String(e.data.accountId||"").replace(/[^a-zA-Z0-9-]/g,"").slice(0,120);
    if(id)recover("avolog-sunpatch-"+id+"-v1");
  });
  recover(storageKey);

  class FarmScene extends Phaser.Scene {
    constructor(){
      super({key:"Farm"});
      this.intent=null;this.walkSteps=[];this.drag=null;this.walkTime=0;
      this.facing="front";this.actionUntil=0;this.lastSaved=0;this.elapsed=0;
      this.oldPlotNodes=[];this.workerNodes=new Map();this.walking=false;
      this.heroX=686;this.heroY=903;this.moveSpeed=265;this.selectedPlot=-1;
      this.treeCoords=trees.map(([x,y,s])=>({x,y,r:24*s}));
    }
    preload(){
      this.load.spritesheet("world","/games/sunpatch/sprites/sunpatch_sprite_atlas.webp",{frameWidth:256,frameHeight:256});
      this.load.spritesheet("actors","/games/sunpatch/sprites/sunpatch_characters.webp",{frameWidth:256,frameHeight:256});
      this.load.on("loaderror",file=>{
        $("fatal").style.display="flex";
        $("fatalInfo").textContent="A farm illustration could not load: "+file.key;
      });
    }
    create(){
      sceneRef=this;
      this.drawLand();
      this.drawDecor();
      this.drawBeds();
      this.heroShade=this.add.ellipse(this.heroX,this.heroY-2,64,22,0x3f552e,.22).setDepth(900);
      this.hero=this.add.image(this.heroX,this.heroY,"world",3).setOrigin(.5,1).setDisplaySize(86,136).setDepth(1000);
      this.hero.setFlipX(false);
      this.drawShopVendor();
      this.updateWorkers(true);
      this.input.on("pointerdown",pointer=>{if(panel)return;
        this.drag={id:pointer.id,x:pointer.x,y:pointer.y,dx:0,dy:0,active:false};
      });
      this.input.on("pointermove",pointer=>{
        if(!this.drag||this.drag.id!==pointer.id||!pointer.isDown)return;
        const dx=pointer.x-this.drag.x,dy=pointer.y-this.drag.y;
        if(Math.hypot(dx,dy)>15){this.drag.active=true;this.drag.dx=dx;this.drag.dy=dy;this.abortMove();}
      });
      this.input.on("pointerup",pointer=>{
        if(!this.drag||this.drag.id!==pointer.id)return;
        const wasDrag=this.drag.active;this.drag=null;
        if(!wasDrag&&!panel){
          const pos=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
          this.handleTap(pos.x,pos.y);
        }
      });
      this.input.on("pointerupoutside",()=>{this.drag=null});
      this.input.on("gameout",()=>{this.drag=null});
      this.keys=this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE");
      this.scale.on("resize",()=>this.reframe());
      this.reframe();
      $("loading").style.display="none";
      refresh();
      notice("🌻 Welcome to Sunpatch! Tap a brown bed to start.");
    }
    drawLand(){
      const bg=this.add.graphics().setDepth(-10000);
      bg.fillStyle(0x9cc66c);bg.fillRect(0,0,W,H);
      bg.fillStyle(0xb4d987,.65);
      bg.fillEllipse(460,115,930,270);
      bg.fillEllipse(1120,870,580,330);
      bg.fillStyle(0x81b858,.48);
      bg.fillEllipse(200,1000,850,260);
      const path=this.add.graphics().setDepth(-7500);
      path.lineStyle(155,0xd9a26c,1);
      path.beginPath();path.moveTo(370,390);path.lineTo(610,455);
      path.lineTo(1070,465);path.lineTo(1190,500);path.strokePath();
      path.lineStyle(125,0xe5bd87,1);
      path.beginPath();path.moveTo(1080,480);path.lineTo(1098,900);path.strokePath();
      path.lineStyle(120,0xe6bc86,1);
      path.beginPath();path.moveTo(630,450);path.lineTo(630,1020);path.strokePath();
      // Warm stepping stones, paths, and a few small flowers.
      const rng=new Phaser.Math.RandomDataGenerator(["sunpatch-warm-garden"]);
      for(let i=0;i<115;i++){
        const x=rng.integerInRange(52,1340),y=rng.integerInRange(90,1020);
        if(x>300&&x<1070&&y>400&&y<860)continue;
        if(i%3===0){
          this.add.circle(x,y,3.7,[0xf3c65a,0xffe4cc,0xeaa4a8,0xf1e8a3][i%4]).setDepth(-6900);
          this.add.circle(x-3,y-3,3.2,0xffffff).setDepth(-6899);
        }else{
          this.add.ellipse(x,y,6,3,0x6da853,.75).setDepth(-6900);
        }
      }
      for(let i=0;i<18;i++){
        const y=375+i*36;
        this.add.ellipse(603+(i%3-1)*9,y+7,36,13,0xd5ae7f,.65).setDepth(-6800);
      }
      // White picket fencing behind and along the front of the farm.
      const fence=this.add.graphics().setDepth(-6200);
      fence.lineStyle(7,0xfff7dc,.95);
      fence.beginPath();fence.moveTo(66,245);fence.lineTo(66,910);fence.lineTo(420,1035);
      fence.moveTo(1020,1050);fence.lineTo(1358,905);fence.lineTo(1358,220);fence.strokePath();
      for(let y=245;y<925;y+=55){
        fence.fillStyle(0xfff8e4);fence.fillRoundedRect(58,y,16,44,4);
        fence.lineStyle(1.6,0xe4d7af);fence.strokeRoundedRect(58,y,16,44,4);
        fence.fillRoundedRect(1350,y,16,44,4);
      }
    }
    drawDecor(){
      for(const [i,[x,y,s]] of trees.entries()){
        const tree=this.add.image(x,y,"world",2).setOrigin(.5,1).setDisplaySize(175*s,195*s);
        tree.setDepth(y-2);tree.setAlpha(.99);
      }
      this.add.image(160,728,"world",9).setOrigin(.5,1).setDisplaySize(265,228).setDepth(715);
      this.add.image(317,720,"world",10).setOrigin(.5,1).setDisplaySize(112,160).setDepth(718);
      this.add.image(1225,953,"world",11).setOrigin(.5,1).setDisplaySize(165,155).setDepth(950);
      this.house=this.add.image(279,398,"world",0).setOrigin(.5,1).setDisplaySize(326,326).setDepth(399);
      this.stand=this.add.image(1116,410,"world",1).setOrigin(.5,1).setDisplaySize(330,330).setDepth(411);
      this.add.text(1116,432,"🌱 SEEDS  ·  🧺 SELL",{
        fontFamily:"Trebuchet MS,system-ui",fontSize:"19px",fontStyle:"bold",
        color:"#684121",backgroundColor:"#fff1c9",padding:{x:14,y:8}
      }).setOrigin(.5).setDepth(460).setInteractive({useHandCursor:true}).on("pointerup",()=>openPanel("market"));
      this.add.text(1123,165,"🏪",{fontSize:"32px"}).setOrigin(.5).setDepth(430);
      // Vendor uses the same illustrated asset family, not a primitive model.
      this.vendor=this.add.image(1199,466,"actors",0).setOrigin(.5,1).setDisplaySize(86,143).setDepth(469);
    }
    bedBlocked(x,y,ignoreIndex=-1){
      return spots.some((p,i)=>i<rules.limit(saveState)&&i!==ignoreIndex&&Math.abs(x-p.x)<67&&Math.abs(y-p.y)<35);
    }
    blocked(x,y){
      if(x<32||x>W-32||y<82||y>H-40)return true;
      if(this.bedBlocked(x,y))return true;
      // Collide only with the physical building footprints, not the tops of painted roofs.
      if(x>145&&x<425&&y>316&&y<397)return true;
      if(x>990&&x<1258&&y>333&&y<428)return true;
      if(Math.hypot(x-160,(y-727)*1.1)<102)return true;
      if(this.treeCoords.some(p=>Math.hypot(x-p.x,y-p.y)<p.r))return true;
      return false;
    }
    drawBeds(){
      for(const item of this.oldPlotNodes)item.destroy();
      this.oldPlotNodes=[];
      const available=rules.limit(saveState);
      for(let i=0;i<spots.length;i++){
        const p=spots[i];
        if(i>=available+4)continue;
        if(i>=available){
          const marker=this.add.text(p.x,p.y,"🔒",{
            fontSize:"29px",backgroundColor:"#e9d1a5aa",padding:{x:9,y:4}
          }).setOrigin(.5).setDepth(p.y).setAlpha(.65);
          this.oldPlotNodes.push(marker);
          continue;
        }
        const selected=i===this.selectedPlot;
        const graphic=this.add.graphics().setDepth(p.y-26);
        // Shadow, raised brick edging and warm soil are one cohesive illustrated tile.
        graphic.fillStyle(0x5b4b32,.20);graphic.fillRoundedRect(p.x-85,p.y-32,173,89,18);
        graphic.fillStyle(selected?0xffe09b:0xbf8152);graphic.fillRoundedRect(p.x-85,p.y-39,170,81,18);
        graphic.fillStyle(0x7e4c2c);graphic.fillRoundedRect(p.x-75,p.y-35,150,63,13);
        graphic.fillStyle(saveState.plots[i]?.watered?0x675039:0x805439);
        graphic.fillRoundedRect(p.x-70,p.y-31,140,55,11);
        graphic.lineStyle(selected?5:2,selected?0xffdc65:0xc99a6a,selected?1:.8);
        graphic.strokeRoundedRect(p.x-86,p.y-40,171,82,18);
        this.oldPlotNodes.push(graphic);
        const crop=saveState.plots[i];
        if(crop){
          const fraction=Math.min(1,crop.growth/CROPS[crop.type].days);
          const sprite=this.add.image(p.x,p.y+15,"world",cropFrames[crop.type])
            .setOrigin(.5,1).setDisplaySize(163,118)
            .setDepth(p.y+12);
          const scale=.42+.58*fraction;
          sprite.setScale(sprite.scaleX*scale,sprite.scaleY*scale);
          this.oldPlotNodes.push(sprite);
          if(crop.growth>=CROPS[crop.type].days){
            const sparkle=this.add.text(p.x+65,p.y-58,"✨",{fontSize:"25px"})
              .setDepth(p.y+18).setOrigin(.5);
            this.oldPlotNodes.push(sparkle);
          }else if(crop.watered){
            const drop=this.add.text(p.x+63,p.y-38,"💧",{fontSize:"18px"}).setOrigin(.5).setDepth(p.y+15);
            this.oldPlotNodes.push(drop);
          }
        }else if(i===0&&saveState.day===1){
          const arrow=this.add.text(p.x,p.y-51,"👇 🌱",{fontSize:"25px"})
            .setOrigin(.5).setDepth(p.y+30);
          this.oldPlotNodes.push(arrow);
        }
      }
    }
    updateWorkers(reset=false){
      for(const [kind,info] of Object.entries(rules.HIRES)){
        const enabled=saveState.hires[kind]&&!saveState.staffPaused[kind];
        let w=this.workerNodes.get(kind);
        if(!w){
          const i=Object.keys(rules.HIRES).indexOf(kind);
          const actor=this.add.image(1020+i*49,905,"world",3).setOrigin(.5,1)
            .setDisplaySize(64,104).setDepth(910).setVisible(false);
          const icon=this.add.text(0,0,{water:"💧",harvest:"🧺",plant:"🌱"}[kind],
            {fontSize:"23px"}).setOrigin(.5).setDepth(915).setVisible(false);
          w={actor,icon,x:1020+i*49,y:905,dest:null,phase:0};this.workerNodes.set(kind,w);
        }
        w.actor.setVisible(enabled);w.icon.setVisible(enabled);
        if(reset)w.dest=null;
      }
    }
    moveWorkers(dt){
      for(const [kind,w] of this.workerNodes){
        if(!w.actor.visible)continue;
        w.phase+=dt;
        if(!w.dest || Math.hypot(w.dest.x-w.x,w.dest.y-w.y)<9){
          const candidates=spots.slice(0,rules.limit(saveState)).filter((p,i)=>{
            const crop=saveState.plots[i];
            return kind==="water"?crop&&!crop.watered:kind==="harvest"?crop&&crop.growth>=CROPS[crop.type].days:!crop;
          });
          const pool=candidates.length?candidates:spots.slice(0,rules.limit(saveState));
          const idx=Math.floor((w.phase*.42+w.x)%pool.length);
          const p=pool[idx];w.dest={x:p.x+84,y:p.y+36};
        }
        if(w.dest){
          const dx=w.dest.x-w.x,dy=w.dest.y-w.y,m=Math.hypot(dx,dy);
          if(m>2){const d=Math.min(m,105*dt/1000);w.x+=dx/m*d;w.y+=dy/m*d;w.actor.setFlipX(dx<0);}
        }
        w.actor.setPosition(w.x,w.y+Math.sin(w.phase*9)*2).setDepth(w.y+4);
        w.icon.setPosition(w.x,w.y-111).setDepth(w.y+120);
      }
    }
    drawShopVendor(){
      this.vendor.setFlipX(false);
    }
    reframe(){
      const width=this.scale.width,height=this.scale.height;
      if(width<=0||height<=0)return;
      let zoom=Math.min(width/1210,height/920);
      if(width<620)zoom=Math.max(.52,Math.min(.85,width/740));
      zoom=Phaser.Math.Clamp(zoom,.48,1.23);
      this.cameras.main.setZoom(zoom);
      this.cameras.main.setBounds(0,0,W,H);
      this.cameraAnchor={x:700,y:600};
      this.cameras.main.centerOn(700,600);
      this.cameras.main.setBackgroundColor("#9cc66c");
    }
    handleTap(x,y){
      if(x>970&&x<1275&&y>160&&y<480){openPanel("market");return;}
      let best=-1,score=Infinity;
      for(let i=0;i<rules.limit(saveState);i++){
        const p=spots[i];
        const dx=Math.abs(x-p.x),dy=Math.abs(y-p.y);
        // Larger target even when crops conceal the soil.
        if(dx<86&&dy<65){
          const n=dx/86+dy/65;
          if(n<score){score=n;best=i;}
        }
      }
      if(best>=0){this.requestFarm(best);return}
      this.walkTo({x,y});
    }
    abortMove(){this.intent=null;this.walkSteps=[];this.selectedPlot=-1;}
    walkTo(goal){
      if(this.blocked(goal.x,goal.y)){notice("Can't walk there. Tap an open path.");return false;}
      const path=rules.searchPath({x:this.heroX,y:this.heroY},goal,(x,y)=>this.blocked(x,y),
        {step:26,width:W,height:H});
      if(!path){notice("No open route to that spot.");return false;}
      this.walkSteps=path;this.intent={kind:"walk"};return true;
    }
    requestFarm(index){
      const p=spots[index],crop=saveState.plots[index],currentTool=tool;
      if(currentTool in CROPS){
        if(crop){notice("That bed is occupied. Select Water or Harvest.");return;}
        if(!saveState.seeds[currentTool]){
          const recovered=rules.grantEmergencySeeds(saveState);
          if(recovered){commit("🌱 Free emergency seeds added. Let's grow again.",false);}
          if(!saveState.seeds[currentTool]){
            openPanel("market");notice("🌱 Buy a "+currentTool+" seed, then tap the bed.");return;
          }
        }
      }else if(currentTool==="water"&&(!crop||crop.watered)){
        notice(!crop?"Plant something first.":"Already watered today. 💧");return;
      }else if(currentTool==="harvest"&&(!crop||crop.growth<CROPS[crop.type].days)){
        notice(!crop?"Nothing growing here.":"Not ready yet. Water it and advance the day.");return;
      }
      const sides=[
        {x:p.x,y:p.y+77},{x:p.x-108,y:p.y+18},{x:p.x+108,y:p.y+18},
        {x:p.x,y:p.y-79},{x:p.x-105,y:p.y-61},{x:p.x+105,y:p.y-61}
      ];
      let bestPath=null,bestDistance=Infinity;
      for(const candidate of sides){
        if(this.blocked(candidate.x,candidate.y))continue;
        const path=rules.searchPath({x:this.heroX,y:this.heroY},candidate,
          (x,y)=>this.blocked(x,y),{step:26,width:W,height:H});
        if(!path)continue;
        let distance=0,prev={x:this.heroX,y:this.heroY};
        for(const point of path){distance+=Phaser.Math.Distance.Between(prev.x,prev.y,point.x,point.y);prev=point;}
        if(distance<bestDistance){bestDistance=distance;bestPath=path;}
      }
      if(!bestPath){notice("A path is blocked. Move closer and tap the bed again.");return;}
      this.selectedPlot=index;
      this.drawBeds();
      this.walkSteps=bestPath;
      this.intent={kind:"farm",index,tool:currentTool};
      notice("🚶🏾‍♀️ Walking to the bed…");
    }
    perform(){
      const intent=this.intent;
      this.intent=null;this.walkSteps=[];
      if(!intent||intent.kind!=="farm")return;
      this.selectedPlot=-1;
      const result=rules.action(saveState,intent.index,intent.tool);
      if(result.ok){
        this.actionUntil=this.time.now+680;
        this.actionKind=result.type;
        const pos=spots[intent.index];
        const emoji={plant:"🌱",water:"💦",harvest:"✨"}[result.type];
        const burst=this.add.text(pos.x,pos.y-55,emoji,{fontSize:"35px"})
          .setOrigin(.5).setDepth(1300);
        this.tweens.add({targets:burst,y:pos.y-105,alpha:0,duration:770,ease:"Sine.easeOut",onComplete:()=>burst.destroy()});
        commit(result.message);
      }else{
        if(result.needsMarket)openPanel("market");
        notice(result.message);this.drawBeds();
      }
    }
    refreshPose(dx=0,dy=0){
      let facing=this.facing;
      if(Math.abs(dx)+Math.abs(dy)>.1){
        if(dy<-Math.abs(dx)*.55)facing="back";
        else if(dy>Math.abs(dx)*.55)facing="front";
        else facing="side";
        this.facing=facing;
      }
      const waterPose=this.actionUntil>this.time.now&&this.actionKind==="water";
      const activeFrame=Math.floor(this.walkTime/160)%2===0;
      let texture="world",frame=3;
      if(waterPose){frame=5;facing="front";}
      else if(facing==="back"){texture="actors";frame=this.walking&&activeFrame?3:2;}
      else if(this.walking){frame=activeFrame?4:3;}
      if(this.hero.texture.key!==texture||String(this.hero.frame.name)!==String(frame))this.hero.setTexture(texture,frame);
      this.hero.setFlipX(facing==="side"&&dx<0);
      const bob=this.walking?Math.sin(this.walkTime*.025)*2:0;
      this.hero.setPosition(this.heroX,this.heroY+bob).setDepth(this.heroY+5);
      this.heroShade.setPosition(this.heroX,this.heroY).setDepth(this.heroY-5);
    }
    update(time,delta){
      const dt=Math.min(delta,50);
      this.elapsed+=dt;this.lastSaved+=dt;
      if(document.hidden)return;
      if(!panel){
        saveState.secondsLeft-=dt/1000;
        if(saveState.secondsLeft<=0){
          const result=rules.nextDay(saveState);
          if(result.ok){this.drawBeds();this.updateWorkers(true);commit(result.message);}
        }
      }
      if(this.lastSaved>=6500){this.lastSaved=0;persist();}
      if(this.elapsed>=250){this.elapsed=0;refresh();}
      let moveX=0,moveY=0,strength=1;
      if(!panel&&this.keys){
        const k=this.keys;
        moveX=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown);
        moveY=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
        if(moveX||moveY)this.abortMove();
      }
      if(!panel&&this.drag?.active){
        moveX=this.drag.dx;moveY=this.drag.dy;
        strength=Phaser.Math.Clamp(Math.hypot(moveX,moveY)/70,.3,1);
        this.abortMove();
      }
      let destination=null;
      if(!panel&&moveX===0&&moveY===0&&this.walkSteps.length){
        destination=this.walkSteps[0];
        moveX=destination.x-this.heroX;
        moveY=destination.y-this.heroY;
      }
      this.walking=false;let traveledX=0,traveledY=0;
      const len=Math.hypot(moveX,moveY);
      if(!panel&&len>.01){
        const speed=this.moveSpeed*(1+.18*(saveState.upgrades.boots-1));
        const stride=Math.min(len,speed*dt/1000*strength);
        const vx=moveX/len*stride,vy=moveY/len*stride;
        let nx=this.heroX,ny=this.heroY;
        if(!this.blocked(nx+vx,ny+vy)){nx+=vx;ny+=vy;}
        else if(!this.blocked(nx+vx,ny)){nx+=vx;}
        else if(!this.blocked(nx,ny+vy)){ny+=vy;}
        traveledX=nx-this.heroX;traveledY=ny-this.heroY;
        this.heroX=nx;this.heroY=ny;
        if(Math.abs(traveledX)+Math.abs(traveledY)>.02){this.walking=true;this.walkTime+=dt;}
      }
      if(destination){
        const dist=Math.hypot(destination.x-this.heroX,destination.y-this.heroY);
        if(dist<=12){
          this.walkSteps.shift();
          if(this.walkSteps.length===0){
            if(this.intent?.kind==="farm")this.perform();
            else this.intent=null;
          }
        }
      }
      this.refreshPose(traveledX,traveledY);
      this.moveWorkers(dt);
      // No rotating camera. Only on narrow phones do we pan to keep the hero visible.
      if(this.scale.width<620){
        const camera=this.cameras.main;
        const focusX=Phaser.Math.Clamp(this.heroX,380,1020),focusY=Phaser.Math.Clamp(this.heroY,425,815);
        const current=camera.midPoint;
        camera.centerOn(Phaser.Math.Linear(current.x,focusX,.04),Phaser.Math.Linear(current.y,focusY,.04));
      }
    }
  }
  document.addEventListener("contextmenu",e=>e.preventDefault());
  document.addEventListener("selectstart",e=>e.preventDefault());
  try{
    new Phaser.Game({
      type:Phaser.AUTO,parent:"stage",width:Math.max(320,stage.clientWidth),
      height:Math.max(350,stage.clientHeight),backgroundColor:"#9cc66c",
      scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},
      render:{pixelArt:false,antialias:true,roundPixels:false},
      input:{activePointers:1},
      scene:[FarmScene]
    });
  }catch(error){
    $("loading").style.display="none";$("fatal").style.display="flex";
    $("fatalInfo").textContent=String(error?.message||"The game could not start.");
  }
})();