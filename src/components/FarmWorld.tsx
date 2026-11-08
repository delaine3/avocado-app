"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, Flower2, Heart, Leaf, Sparkles, Trophy } from "lucide-react";

type Plant = {
  id: number;
  name: string;
  stage: string | null;
  health_status: string;
  plant_status: string;
  location: string | null;
  weather_exposed: boolean | null;
  started_at: string | null;
};
type Care = { plant_id: number; action_date: string; action_type: string; photo_url: string | null };
type Weather = { weather_date: string; rainfall_mm: number | null; weather_code: number | null };
type Theme = "meadow" | "sunset" | "moonlight";
type Decoration = "pond" | "bench" | "bees" | "windmill" | "cottage";

const themes: Record<Theme, { label: string; sky: string; grass: string; mood: string }> = {
  meadow: { label: "Sweet meadow", sky: "from-[#8bd6f0] via-[#d6f7ec] to-[#fef5d7]", grass: "from-[#93c669] to-[#5a9b51]", mood: "🌤️" },
  sunset: { label: "Peachy sunset", sky: "from-[#eda4bd] via-[#ffcfaa] to-[#ffe8bc]", grass: "from-[#a2bf6a] to-[#74934d]", mood: "🌇" },
  moonlight: { label: "Moonlit garden", sky: "from-[#252d5f] via-[#5c6599] to-[#989cb8]", grass: "from-[#5d9b79] to-[#306a61]", mood: "🌙" },
};
const decorations: { id: Decoration; emoji: string; name: string; level: number }[] = [
  { id: "pond", emoji: "🦆", name: "Duck pond", level: 1 },
  { id: "bench", emoji: "🧺", name: "Picnic corner", level: 2 },
  { id: "bees", emoji: "🐝", name: "Bee sanctuary", level: 3 },
  { id: "windmill", emoji: "🎐", name: "Wind chimes", level: 5 },
  { id: "cottage", emoji: "🏡", name: "Garden cottage", level: 7 },
];
function plantEmoji(plant: Plant): string {
  const name = plant.name.toLowerCase();
  if (plant.health_status === "dead") return "🍂";
  if (plant.stage === "dormant" || plant.stage === "cracked") return "🌰";
  if (plant.stage === "rooting" || plant.stage === "stem_emerging") return "🌱";
  if (name.includes("avocado")) return "🥑";
  if (name.includes("watermelon")) return "🍉";
  if (name.includes("tomato")) return "🍅";
  if (name.includes("carrot")) return "🥕";
  if (name.includes("pepper") || name.includes("chilli")) return "🌶️";
  if (name.includes("rose")) return "🌹";
  if (name.includes("flower") || name.includes("sunflower")) return "🌻";
  if (name.includes("citrus") || name.includes("lemon")) return "🍋";
  if (name.includes("tree") || plant.stage === "established") return "🌳";
  return plant.stage === "leafing" ? "🌿" : "🪴";
}
function todayLocal(): string {
  const now = new Date();
  const yr = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const da = String(now.getDate()).padStart(2, "0");
  return yr + "-" + mo + "-" + da;
}
function readable(action: string) { return action.replaceAll("_", " "); }

export default function FarmWorld({ accountId, plants, careLogs, recentWeather, dataError, weatherError }: {
  accountId: string; plants: Plant[]; careLogs: Care[]; recentWeather: Weather | null;
  dataError: boolean; weatherError: boolean;
}) {
  const [theme, setTheme] = useState<Theme>("meadow");
  const [decor, setDecor] = useState<Decoration[]>(["pond"]);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<Plant | null>(null);
  const [butterfly, setButterfly] = useState(0);
  const active = plants.filter(p => p.plant_status === "active" && p.health_status !== "dead");
  const today = todayLocal();
  const progress = useMemo(() => {
    // One reward for each distinct plant/day of genuine logged care; automatic weather notes never award XP.
    const caredPlantDays = new Set(careLogs.map(c => c.plant_id + "|" + c.action_date));
    const photoDays = new Set(careLogs.filter(c => c.photo_url).map(c => c.plant_id + "|" + c.action_date));
    const actions = new Set(careLogs.map(c => c.action_type));
    const xp = active.length * 8 + caredPlantDays.size * 12 + photoDays.size * 5 + actions.size * 15;
    return { xp, caredPlantDays, photoDays, actions };
  }, [active.length, careLogs]);
  const level = Math.floor(progress.xp / 180) + 1;
  const inLevel = progress.xp % 180;
  const nextLevel = 180 - inLevel;
  const caredToday = careLogs.some(c => c.action_date === today);
  const photographedToday = careLogs.some(c => c.action_date === today && c.photo_url);
  const milestones = [
    { name: "First sprout", detail: "Add a real plant", icon: "🌱", done: plants.length > 0 },
    { name: "Little caretaker", detail: "Record a care activity", icon: "🫶", done: progress.caredPlantDays.size > 0 },
    { name: "Garden storyteller", detail: "Try 3 care activities", icon: "📖", done: progress.actions.size >= 3 },
    { name: "Picture keeper", detail: "Photograph a care moment", icon: "📷", done: progress.photoDays.size > 0 },
    { name: "Weather watcher", detail: "Collect a completed-day weather record", icon: "🌦️", done: !!recentWeather },
    { name: "Orchard guardian", detail: "Raise 12 active plants", icon: "🌳", done: active.length >= 12 },
  ];
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("avolog-farm-" + accountId) || "{}");
      if (saved.theme && saved.theme in themes) setTheme(saved.theme as Theme);
      if (Array.isArray(saved.decor)) setDecor(saved.decor.filter((d: Decoration) => decorations.some(x => x.id === d)));
    } catch { /* local settings are optional */ }
    setReady(true);
  }, [accountId]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem("avolog-farm-" + accountId, JSON.stringify({ theme, decor })); } catch { /* private browsing */ }
  }, [accountId, decor, ready, theme]);
  const lastCare = selected
    ? careLogs.find(c => c.plant_id === selected.id) : null;

  return (
    <div className="mx-auto max-w-7xl px-3 pb-16 pt-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-[#35531e] shadow-sm hover:bg-white">
          <ArrowLeft size={16} aria-hidden="true" /> Back to AvoLog
        </Link>
        <span className="rounded-full bg-[#fff6d6] px-4 py-2 text-sm font-extrabold text-[#806022] shadow-sm">✨ Level {level} Gardener</span>
      </div>
      <div className="mb-5 rounded-[2rem] bg-white/90 p-5 shadow-[0_14px_45px_#3e5d1e1a] sm:p-7">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#789449]">AvoLog presents</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-[#314a27] sm:text-5xl">My little farm <span aria-hidden="true">🌼</span></h1>
            <p className="mt-2 max-w-xl text-sm text-[#5a6b45]">Your real plants have their own cozy little world. Grow your farm by recording the gardening you actually do.</p>
          </div>
          <div className="min-w-48 flex-1 sm:max-w-60">
            <div className="flex justify-between text-xs font-bold text-[#4f6439]"><span>🌟 {progress.xp} garden XP</span><span>{nextLevel} to level {level+1}</span></div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#e4eacb]" role="progressbar" aria-label="Progress to next level" aria-valuenow={inLevel} aria-valuemin={0} aria-valuemax={180}>
              <div className="h-full rounded-full bg-gradient-to-r from-[#f0c44d] to-[#f59563] transition-all" style={{ width: inLevel / 180 * 100 + "%" }} />
            </div>
            <p className="mt-2 text-xs text-[#748165]">Earn XP for plants, distinct care days, photos and different care activities.</p>
          </div>
        </div>
        {dataError && <p className="mt-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-800">Garden progress could not be fully loaded. Try refreshing before taking action.</p>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
        <div>
          <section className="relative overflow-hidden rounded-[2rem] border-[6px] border-[#fff9e8] shadow-[0_15px_45px_#50693535]" aria-label="Interactive farm world">
            <div className={"relative overflow-hidden bg-gradient-to-b " + themes[theme].sky}>
              <div className="relative h-44 sm:h-52">
                <div className="absolute left-[8%] top-5 text-5xl opacity-80" aria-hidden="true">☁️</div>
                <div className="absolute right-[13%] top-6 text-6xl drop-shadow-lg" aria-hidden="true">{theme === "moonlight" ? "🌙" : "☀️"}</div>
                <div className="absolute left-[48%] top-12 text-4xl" aria-hidden="true">☁️</div>
                {theme === "moonlight" && <div className="absolute left-1/3 top-4 text-lg" aria-hidden="true">✨ ✨ ✨</div>}
                <div className="absolute bottom-0 h-20 w-full rounded-t-[100%] bg-[#a5d18c]/65" />
                <div className="absolute bottom-0 left-[40%] h-12 w-[75%] rounded-t-[100%] bg-[#8cb978]/80" />
                <div className="absolute bottom-4 left-5 text-4xl drop-shadow-sm" aria-hidden="true">🌳</div>
                <div className="absolute bottom-2 right-8 text-5xl drop-shadow-sm" aria-hidden="true">🌲</div>
                <button
                  type="button"
                  title="Catch a little butterfly"
                  aria-label="Play with the butterfly"
                  onClick={() => setButterfly(n => n + 1)}
                  className="absolute bottom-10 z-10 rounded-full p-3 text-3xl transition hover:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#35531e]"
                  style={{ left: 18 + (butterfly * 23) % 60 + "%", transition: "left .4s ease,transform .2s ease" }}
                >🦋</button>
              </div>
              <div className={"relative bg-gradient-to-b " + themes[theme].grass + " px-3 pb-8 pt-6 sm:px-6"}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-bold text-[#35552f] shadow-sm">
                  <span>🌻 {active.length} growing plants</span>
                  <span>{recentWeather ? "🌦️ Last recorded: " + recentWeather.weather_date + " · " + Number(recentWeather.rainfall_mm).toFixed(1) + " mm estimated rain" : "🌤️ Daily weather history not recorded yet"}</span>
                </div>
                <div className="mb-3 text-center text-sm font-bold text-[#315528]">✨ Tap a plant to visit its little home ✨</div>
                {plants.length ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3">
                    {plants.slice(0, 48).map((plant, index) => (
                      <button
                        type="button" key={plant.id}
                        onClick={() => setSelected(plant)}
                        className={"group relative flex min-h-24 min-w-0 flex-col items-center justify-end rounded-2xl border-2 border-[#d1a26b]/70 bg-[#a57847]/85 px-1 pb-2 pt-4 shadow-[inset_0_7px_0_#b88c5e,0_4px_0_#6d8751] transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-[#fffbbe] sm:min-h-28 " + (plant.plant_status !== "active" ? "opacity-60" : "")}
                        aria-label={"View " + plant.name + ", " + plant.health_status}
                        style={{ transform: "rotate(" + ((index % 3) - 1) * 0.7 + "deg)" }}
                      >
                        <span className="mb-1 text-3xl drop-shadow-md transition-transform group-hover:scale-125 sm:text-4xl" aria-hidden="true">{plantEmoji(plant)}</span>
                        <span className="line-clamp-2 max-w-full rounded-md bg-[#fff5d7]/95 px-1 py-1 text-center text-[10px] font-extrabold leading-tight text-[#5c4828] sm:text-xs">{plant.name}</span>
                        {plant.health_status === "struggling" && <span className="absolute right-1 top-1" title="Needs attention" aria-hidden="true">💛</span>}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#fff4cb]/95 p-8 text-center text-[#466039]">
                    <p className="text-5xl">🌱</p><p className="mt-3 font-bold">A garden adventure begins with one real plant.</p>
                    <Link href="/plants/new" className="mt-4 inline-block rounded-full bg-[#416327] px-5 py-3 font-bold text-white">Plant your first plot</Link>
                  </div>
                )}
                {plants.length > 48 && <p className="mt-4 rounded-xl bg-white/85 px-3 py-2 text-center text-xs font-bold text-[#395b26]">+ {plants.length - 48} more plants on your <Link className="underline" href="/">dashboard</Link></p>}
                <div className="mt-5 flex flex-wrap justify-around gap-2 rounded-2xl border-4 border-[#e5d6ab] bg-[#c6dba0]/75 p-3">
                  {decorations.filter(d => decor.includes(d.id) && level >= d.level).map(d => (
                    <span key={d.id} className="flex flex-col items-center gap-1 text-3xl" title={d.name}>
                      <span aria-hidden="true">{d.emoji}</span><span className="text-[10px] font-bold text-[#3d5728]">{d.name}</span>
                    </span>
                  ))}
                  <span className="flex flex-col items-center gap-1 text-3xl" title="Farm sign">🪧<span className="text-[10px] font-bold text-[#3d5728]">Your happy place</span></span>
                </div>
              </div>
            </div>
          </section>
          <p className="mt-2 text-center text-xs text-[#65734c]">The farm is a playful picture of your saved records, not a prediction of plant health or a substitute for checking soil.</p>
          <section className="mt-5 rounded-[1.7rem] bg-white/85 p-5 shadow-sm">
            <h2 className="text-xl font-extrabold text-[#36532a]">🎨 Make it yours</h2>
            <p className="mt-1 text-sm text-[#687852]">Pick your sky and place decorations you have unlocked.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(Object.keys(themes) as Theme[]).map(key => (
                <button type="button" key={key} aria-pressed={theme === key} onClick={() => setTheme(key)}
                  className={"rounded-full border-2 px-4 py-2 text-sm font-bold transition " + (theme === key ? "border-[#3d652c] bg-[#e0efd1] text-[#294827]" : "border-[#d7e4bd] bg-white text-[#526743] hover:border-[#86a763]")}>
                  {themes[key].mood} {themes[key].label}
                </button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {decorations.map(item => {
                const locked = level < item.level;
                const placed = decor.includes(item.id);
                return <button type="button" key={item.id} disabled={locked}
                  aria-pressed={placed && !locked}
                  onClick={() => setDecor(items => placed ? items.filter(x => x !== item.id) : [...items, item.id])}
                  className={"flex flex-col items-center justify-center rounded-2xl border p-3 text-center transition " + (locked ? "border-stone-200 bg-stone-100 text-stone-500" : placed ? "border-[#779e53] bg-[#e5f2d9] text-[#31532d]" : "border-[#e3e5d5] bg-white text-[#3d5934] hover:border-[#86a763]")}>
                  <span className={"text-3xl " + (locked ? "grayscale" : "")}>{item.emoji}</span>
                  <span className="mt-1 text-xs font-extrabold">{item.name}</span>
                  <span className="mt-1 text-[11px]">{locked ? "🔒 Level " + item.level : placed ? "✓ On your farm" : "Tap to place"}</span>
                </button>;
              })}
            </div>
            <p className="mt-3 text-xs text-[#758261]">Decorations and sky are saved on this device. Your XP and badges come from your AvoLog records.</p>
          </section>
        </div>
        <aside className="space-y-5">
          <section className="rounded-[1.7rem] bg-[#fff8e6] p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#78582d]"><Sparkles size={21} /> Today&apos;s little adventures</h2>
            <p className="mt-1 text-sm text-[#887249]">No deadline, no penalty for taking a day off.</p>
            <div className="mt-4 space-y-3">
              <div className={"rounded-2xl p-4 " + (caredToday ? "bg-[#e2f3d1]" : "bg-white")}>
                <p className="font-extrabold text-[#456039]">{caredToday ? "✅ " : "🪴 "}Record a real care moment</p>
                <p className="mt-1 text-xs text-[#687656]">{caredToday ? "Lovely! You've recorded care today." : "Pruned, repotted, watered or checked? Record what actually happened."}</p>
              </div>
              <div className={"rounded-2xl p-4 " + (photographedToday ? "bg-[#e2f3d1]" : "bg-white")}>
                <p className="font-extrabold text-[#456039]">{photographedToday ? "✅ " : "📷 "}Capture a garden memory</p>
                <p className="mt-1 text-xs text-[#687656]">{photographedToday ? "A snapshot saved today!" : "Add a photo to a care entry when there's something to remember."}</p>
              </div>
              <Link href="/" className="block rounded-full bg-[#4f742f] px-4 py-3 text-center text-sm font-extrabold text-white shadow-sm hover:bg-[#3e5b24]">Open plant dashboard 🌿</Link>
            </div>
          </section>
          <section className="rounded-[1.7rem] bg-white/90 p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#3d5b30]"><Trophy size={21} /> Little achievements</h2>
            <p className="mt-1 text-sm text-[#70825a]">{milestones.filter(m => m.done).length} of {milestones.length} earned</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {milestones.map(m => (
                <div key={m.name} className={"rounded-2xl border p-3 text-center " + (m.done ? "border-[#d8deb7] bg-[#f2f8de]" : "border-stone-200 bg-stone-100/80 opacity-65")}>
                  <div className={"text-3xl " + (m.done ? "" : "grayscale")} aria-hidden="true">{m.icon}</div>
                  <p className="mt-2 text-xs font-extrabold text-[#3d592f]">{m.name}</p>
                  <p className="mt-1 text-[11px] leading-snug text-[#6c775e]">{m.detail}</p>
                  <p className="mt-2 text-[11px] font-bold text-[#6c8e45]">{m.done ? "Earned ✨" : "To discover"}</p>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-[1.7rem] bg-[#e3f0e0] p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#315639]"><Heart size={19} /> Your garden story</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/80 p-3"><p className="text-2xl font-black text-[#416838]">{plants.length}</p><p className="text-xs text-[#5d7355]">plants documented</p></div>
              <div className="rounded-xl bg-white/80 p-3"><p className="text-2xl font-black text-[#416838]">{progress.caredPlantDays.size}</p><p className="text-xs text-[#5d7355]">distinct care days per plant</p></div>
              <div className="rounded-xl bg-white/80 p-3"><p className="text-2xl font-black text-[#416838]">{progress.actions.size}</p><p className="text-xs text-[#5d7355]">care activities tried</p></div>
              <div className="rounded-xl bg-white/80 p-3"><p className="text-2xl font-black text-[#416838]">{progress.photoDays.size}</p><p className="text-xs text-[#5d7355]">photo moments</p></div>
            </div>
            {weatherError && <p className="mt-3 text-xs text-amber-800">Weather history is currently unavailable.</p>}
            <Link href="/weather" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#3d693d] underline"><Leaf size={16} /> Visit weather journal</Link>
          </section>
        </aside>
      </div>

      {selected && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#253823]/60 p-4 backdrop-blur-sm" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="farm-plant-heading" className="w-full max-w-sm rounded-[2rem] bg-[#fffaf0] p-6 text-[#374b2d] shadow-2xl">
            <button type="button" onClick={() => setSelected(null)} aria-label="Close plant card" className="float-right rounded-full bg-[#e8eedc] px-3 py-1 font-bold">✕</button>
            <div className="mb-2 text-center text-6xl">{plantEmoji(selected)}</div>
            <h2 id="farm-plant-heading" className="text-center text-2xl font-black">{selected.name}</h2>
            <p className="mt-2 text-center text-sm text-[#687a54]">Stage: {readable(selected.stage ?? "unknown")} · {readable(selected.health_status)}</p>
            {selected.location && <p className="mt-3 text-sm"><Flower2 size={14} className="inline" /> {selected.location}</p>}
            <p className="mt-2 text-sm">Last logged care: {lastCare ? readable(lastCare.action_type) + " · " + lastCare.action_date : "Nothing logged yet"}</p>
            {selected.weather_exposed && <p className="mt-2 rounded-lg bg-[#e4f0dd] p-2 text-xs">🌦️ Outdoor weather tracking enabled; modeled rain is not manual watering.</p>}
            <Link href={"/plants/" + selected.id} className="mt-5 flex items-center justify-center gap-2 rounded-full bg-[#4d7137] px-5 py-3 text-sm font-bold text-white">
              <Camera size={16} /> Open plant and record care
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
