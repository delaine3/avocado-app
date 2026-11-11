"use client";

import type { GardenAnimal, GardenTime, GardenWeather, GardenVisitor } from "../lib/farm-scene";

type Props = { visitors: GardenVisitor[]; time: GardenTime; weather: GardenWeather; temperatureC?: number | null; areaName?: string | null };

function Creature({ kind }: { kind: GardenAnimal }) {
  const ink = "#354c37";
  const eye = <circle cx="0" cy="0" r="2.2" fill={ink} />;
  switch (kind) {
    case "bird": return <svg viewBox="0 0 100 95" aria-hidden="true"><path d="M14 68 Q8 86 30 80 L43 64" fill="#6a9584"/><ellipse cx="51" cy="56" rx="30" ry="22" fill="#7ca8b0" stroke={ink} strokeWidth="2"/><circle cx="72" cy="38" r="16" fill="#91bbc0" stroke={ink} strokeWidth="2"/><path d="M85 38 L99 43 L85 49Z" fill="#e5aa55"/><ellipse cx="48" cy="58" rx="17" ry="10" fill="#5d8f9d" className="farm-wing"/><circle cx="76" cy="35" r="2.4" fill={ink}/><path d="M46 77 L44 89 M57 77 L57 89 M40 89 L50 89 M53 89 L63 89" stroke="#8d6138" strokeWidth="3" strokeLinecap="round"/></svg>;
    case "butterfly": return <svg viewBox="0 0 100 95" aria-hidden="true"><g className="farm-wings"><path d="M50 45 C20 0 -6 22 13 49 Q24 65 50 51Z" fill="#eaa65c" stroke="#77502c" strokeWidth="2"/><path d="M50 51 Q5 46 21 75 Q39 91 50 57Z" fill="#f7d37e" stroke="#77502c" strokeWidth="2"/><path d="M50 45 C80 0 106 22 87 49 Q76 65 50 51Z" fill="#eaa65c" stroke="#77502c" strokeWidth="2"/><path d="M50 51 Q95 46 79 75 Q61 91 50 57Z" fill="#f7d37e" stroke="#77502c" strokeWidth="2"/></g><path d="M50 35 Q48 20 39 18 M50 35 Q53 20 61 18" fill="none" stroke={ink} strokeWidth="2"/><ellipse cx="50" cy="53" rx="4" ry="22" fill={ink}/></svg>;
    case "rabbit": return <svg viewBox="0 0 100 95" aria-hidden="true"><ellipse cx="63" cy="64" rx="29" ry="21" fill="#bfa78d" stroke={ink} strokeWidth="2"/><circle cx="34" cy="51" r="20" fill="#cdb79a" stroke={ink} strokeWidth="2"/><ellipse cx="24" cy="22" rx="9" ry="24" transform="rotate(-16 24 22)" fill="#cdb79a" stroke={ink} strokeWidth="2"/><ellipse cx="43" cy="20" rx="9" ry="24" transform="rotate(9 43 20)" fill="#cdb79a" stroke={ink} strokeWidth="2"/><ellipse cx="24" cy="22" rx="4" ry="17" transform="rotate(-16 24 22)" fill="#e8aeb0"/><circle cx="29" cy="48" r="2.5" fill={ink}/><circle cx="16" cy="59" r="3" fill="#9d6b69"/><circle cx="89" cy="57" r="10" fill="#e5d7c0"/><ellipse cx="66" cy="82" rx="18" ry="6" fill="#a18b72"/></svg>;
    case "owl": return <svg viewBox="0 0 100 95" aria-hidden="true"><path d="M21 31 L17 8 L38 20 Q50 15 62 20 L83 8 L79 31 Q91 51 79 80 Q50 99 21 80 Q9 51 21 31Z" fill="#aa8563" stroke={ink} strokeWidth="2"/><ellipse cx="50" cy="62" rx="23" ry="27" fill="#d9c3a2"/><circle cx="35" cy="43" r="13" fill="#f6edcf"/><circle cx="65" cy="43" r="13" fill="#f6edcf"/><circle cx="35" cy="43" r="5" fill={ink}/><circle cx="65" cy="43" r="5" fill={ink}/><path d="M44 54 L56 54 L50 64Z" fill="#d9a34c"/><path d="M36 89 L36 95 M64 89 L64 95" stroke="#a56e3d" strokeWidth="4"/></svg>;
    case "fox": return <svg viewBox="0 0 100 95" aria-hidden="true"><path d="M64 65 Q99 28 96 68 Q91 89 67 80" fill="#c87644" stroke={ink} strokeWidth="2"/><ellipse cx="52" cy="67" rx="28" ry="19" fill="#d68c50" stroke={ink} strokeWidth="2"/><path d="M15 39 L10 9 L34 26 L52 9 L53 43 Q46 65 30 66 Q14 58 15 39Z" fill="#d68c50" stroke={ink} strokeWidth="2"/><path d="M15 48 Q32 64 53 48 Q46 71 32 69Z" fill="#f5e7cc"/><circle cx="27" cy="39" r="3" fill={ink}/><circle cx="43" cy="39" r="3" fill={ink}/><circle cx="34" cy="54" r="3" fill={ink}/><path d="M37 81 V92 M63 80 V92" stroke="#815d45" strokeWidth="6"/></svg>;
    case "rooster": return <svg viewBox="0 0 100 95" aria-hidden="true"><path d="M30 52 Q3 34 14 12 Q25 20 29 33 Q9 7 28 7 Q42 21 38 43" fill="#5e9176" stroke={ink} strokeWidth="2"/><ellipse cx="53" cy="58" rx="27" ry="23" fill="#b9834d" stroke={ink} strokeWidth="2"/><path d="M65 41 Q54 23 64 19 Q72 13 77 23 Q91 18 86 33 Q99 36 84 43" fill="#bf5849"/><circle cx="76" cy="43" r="14" fill="#d5a266" stroke={ink} strokeWidth="2"/><path d="M89 43 L99 49 L88 54Z" fill="#dcb255"/><circle cx="80" cy="41" r="2.5" fill={ink}/><path d="M48 78 L48 93 M65 78 L65 93 M41 93 L54 93 M59 93 L73 93" stroke="#8d6138" strokeWidth="3"/></svg>;
    case "duck": return <svg viewBox="0 0 100 95" aria-hidden="true"><ellipse cx="48" cy="66" rx="34" ry="22" fill="#f0e4c5" stroke={ink} strokeWidth="2"/><path d="M64 61 Q65 23 77 25 Q91 28 87 49" fill="#f0e4c5" stroke={ink} strokeWidth="2"/><circle cx="77" cy="32" r="15" fill="#f0e4c5" stroke={ink} strokeWidth="2"/><path d="M88 39 L100 42 L88 49Z" fill="#dba350"/><circle cx="81" cy="31" r="2.5" fill={ink}/><ellipse cx="47" cy="65" rx="20" ry="12" fill="#cbbf9e" className="farm-wing"/><path d="M32 86 L32 94 M58 86 L58 94" stroke="#dba350" strokeWidth="4"/></svg>;
    case "frog": return <svg viewBox="0 0 100 95" aria-hidden="true"><ellipse cx="50" cy="67" rx="35" ry="22" fill="#72a66d" stroke={ink} strokeWidth="2"/><circle cx="32" cy="44" r="12" fill="#72a66d" stroke={ink} strokeWidth="2"/><circle cx="68" cy="44" r="12" fill="#72a66d" stroke={ink} strokeWidth="2"/><circle cx="32" cy="44" r="4" fill={ink}/><circle cx="68" cy="44" r="4" fill={ink}/><path d="M38 68 Q50 78 62 68" stroke={ink} strokeWidth="2" fill="none"/><path d="M25 77 L8 91 M75 77 L92 91" stroke="#568858" strokeWidth="8" strokeLinecap="round"/></svg>;
  }
}

const spots: Record<GardenAnimal, { left: string; bottom: string; width: string; animation: string }> = {
  bird: { left: "23%", bottom: "11%", width: "68px", animation: "farm-peck" },
  butterfly: { left: "72%", bottom: "42%", width: "55px", animation: "farm-float" },
  rooster: { left: "18%", bottom: "10%", width: "76px", animation: "farm-peck" },
  rabbit: { left: "24%", bottom: "8%", width: "74px", animation: "farm-hop" },
  owl: { left: "77%", bottom: "54%", width: "67px", animation: "farm-blink" },
  fox: { left: "18%", bottom: "8%", width: "76px", animation: "farm-walk" },
  duck: { left: "29%", bottom: "9%", width: "79px", animation: "farm-waddle" },
  frog: { left: "73%", bottom: "10%", width: "61px", animation: "farm-hop" },
};

export default function GardenHabitat({ visitors, time, weather, temperatureC, areaName }: Props) {
  const night = time === "night";
  const rainy = weather === "rain" || weather === "storm";
  const overcast = rainy || weather === "cloudy" || weather === "fog" || weather === "snow";
  const cloud = weather === "fog" ? "opacity-75" : "opacity-90";
  const background = night ? "from-[#152943] via-[#35506a] to-[#61747b]" :
    time === "dawn" ? "from-[#e8a982] via-[#f5cfab] to-[#d3dfb6]" :
    time === "dusk" ? "from-[#ad8cb3] via-[#eeb18f] to-[#efc6a0]" :
    overcast ? "from-[#849eae] via-[#b1c2c7] to-[#d5d6c0]" :
    "from-[#81c7e4] via-[#b9e4ee] to-[#e7efcf]";
  return (
    <div className={"relative isolate h-64 overflow-hidden bg-gradient-to-b sm:h-80 " + background}
      role="img" aria-label={"Illustrated garden with " + visitors.map(v => v.name.toLowerCase()).join(" and ") + ". " + weather + " weather."}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {night ? <>
          <div className="absolute right-[15%] top-[14%] h-10 w-10 rounded-full bg-[#fff2c7] shadow-[0_0_30px_#fff2c788] sm:h-12 sm:w-12" />
          {[[11,13],[27,29],[51,12],[65,35],[85,18],[42,37]].map(([x,y],i)=><span key={i} className="absolute h-1 w-1 rounded-full bg-white/80" style={{left:x+"%",top:y+"%"}} />)}
        </> : !overcast && <div className="absolute right-[15%] top-[14%] h-11 w-11 rounded-full bg-[#ffe49c] shadow-[0_0_38px_12px_#ffe49c77] sm:h-14 sm:w-14" />}
        {overcast && <><div className={"farm-cloud absolute left-[10%] top-[16%] h-9 w-32 rounded-full bg-white/55 blur-[2px] " + cloud}/><div className={"farm-cloud farm-cloud-delayed absolute right-[5%] top-[29%] h-11 w-40 rounded-full bg-white/45 blur-[3px] " + cloud}/></>}
        <div className="absolute bottom-[26%] left-[-8%] h-[30%] w-[85%] rounded-[100%] bg-[#88aa78]"/>
        <div className="absolute bottom-[24%] right-[-15%] h-[34%] w-[86%] rounded-[100%] bg-[#729b6a]"/>
        <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-b from-[#7ea466] to-[#557f4d]"/>
        <svg viewBox="0 0 800 130" preserveAspectRatio="none" className="absolute bottom-0 h-[37%] w-full" aria-hidden="true">
          <path d="M0 120 Q210 0 430 90 T800 45 V130 H0Z" fill="#c6b18a" opacity=".7"/>
          <path d="M0 130 Q210 30 430 110 T800 60" stroke="#d5c39d" strokeWidth="19" fill="none" opacity=".7"/>
          <path d="M0 105 Q200 -4 430 80 T800 35" stroke="#a38d68" strokeWidth="2" fill="none" opacity=".5"/>
        </svg>
        <svg viewBox="0 0 140 160" className="absolute bottom-[19%] left-[3%] h-[57%] w-24 sm:w-32" aria-hidden="true">
          <path d="M68 145 V57 M68 93 L33 68 M68 77 L103 50" stroke="#705b40" strokeWidth="12" strokeLinecap="round"/>
          <path d="M18 70 Q-2 31 38 24 Q42 -4 76 14 Q115 1 119 38 Q147 61 112 86 Q82 103 59 86 Q28 99 18 70Z" fill="#54834d" stroke="#416e42" strokeWidth="3"/>
          <path d="M23 56 Q41 30 60 43 M75 28 Q100 22 109 47" stroke="#88ad68" strokeWidth="7" fill="none" strokeLinecap="round"/>
        </svg>
        <svg viewBox="0 0 140 160" className="absolute bottom-[20%] right-[3%] h-[52%] w-24 sm:w-32" aria-hidden="true">
          <path d="M68 150 V63" stroke="#705b40" strokeWidth="11" strokeLinecap="round"/>
          <path d="M68 6 L19 96 H45 L10 120 H126 L90 96 H116Z" fill="#426f51" stroke="#355d46" strokeWidth="3"/>
          <path d="M68 28 L37 83 M68 49 L97 95" stroke="#6e9c67" strokeWidth="5"/>
        </svg>
        {[[12,82],[43,90],[57,76],[85,88]].map(([x,y],i)=><svg key={i} viewBox="0 0 30 42" className="absolute h-9 w-7" style={{left:x+"%",top:y+"%"}} aria-hidden="true"><path d="M15 42 V17" stroke="#466c3e" strokeWidth="3"/><path d="M15 26 Q1 24 4 14 Q14 12 15 26 M15 20 Q29 18 26 9 Q18 9 15 20" fill="#7bb66b"/><circle cx="15" cy="12" r="8" fill={i%2?"#e7b46d":"#f1d48b"}/><circle cx="15" cy="12" r="3" fill="#ad7844"/></svg>)}
        {rainy && <div className="absolute bottom-[4%] left-[34%] h-4 w-[31%] rounded-[100%] border border-[#a5d4d8]/50 bg-[#8bb9bc]/55"/>}
        {visitors.map((visitor,i)=>{
          const spot=spots[visitor.kind];
          return <div key={visitor.kind+"-"+i} className={"absolute z-10 " + spot.animation}
            style={{left:spot.left,bottom:spot.bottom,width:spot.width,animationDelay:(i*1.3)+"s"}}>
            <Creature kind={visitor.kind}/>
          </div>;
        })}
        {weather === "fog" && <div className="absolute inset-0 z-20 bg-white/30 backdrop-blur-[3px]"/>}
        {weather === "snow" && <div className="farm-snow absolute inset-0 z-20 opacity-70"/>}
        {rainy && <div className={"farm-rain pointer-events-none absolute inset-0 z-20 " + (weather === "storm"?"opacity-90":"opacity-60")}/>}
        {weather === "storm" && <div className="farm-lightning pointer-events-none absolute inset-0 z-20 bg-white/60"/>}
        {night && <div className="pointer-events-none absolute inset-0 z-20 bg-[#18263c]/15"/>}
      </div>
      {temperatureC !== null && temperatureC !== undefined && Number.isFinite(temperatureC) &&
        <div className="absolute bottom-3 right-3 z-30 rounded-full border border-white/40 bg-[#f9f6e9]/85 px-3 py-1.5 text-xs font-semibold text-[#35513e] shadow-sm backdrop-blur-sm">
          {Math.round(temperatureC)}°C{areaName ? " · "+areaName : ""}
        </div>}
    </div>
  );
}
