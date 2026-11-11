"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, Flower2, Leaf, Settings2, Trophy } from "lucide-react";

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
  const [decor, setDecor] = useState<Decoration[]>([]);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [plantQuery, setPlantQuery] = useState("");
  const [showAllPlants, setShowAllPlants] = useState(false);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<Plant | null>(null);
  const [butterfly, setButterfly] = useState(0);
  const active = plants.filter(p => p.plant_status === "active" && p.health_status !== "dead");
  const today = todayLocal();
  const matchingPlants = plants.filter(p => p.name.toLowerCase().includes(plantQuery.trim().toLowerCase()));
  const visiblePlants = showAllPlants || plantQuery.trim() ? matchingPlants : matchingPlants.slice(0, 18);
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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] bg-white/90 px-5 py-4 shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-[#314a27] sm:text-3xl">My farm</h1>
          <p className="mt-1 text-sm text-[#5a6b45]">{active.length} growing plants · Level {level} gardener</p>
        </div>
        <button type="button" onClick={() => setCustomizeOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-[#cbdcb9] bg-[#edf4e4] px-4 py-2 text-sm font-bold text-[#35531e]">
          <Settings2 size={16} aria-hidden="true" /> Customize
        </button>
      </div>
      {dataError && <p role="alert" className="mb-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-800">Garden data could not be fully loaded. Refresh to try again.</p>}
      <div className="space-y-5">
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
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/85 px-3 py-3 text-sm font-semibold text-[#35552f]">
                  <label htmlFor="farm-plant-search">Find a plant</label>
                  <input id="farm-plant-search" type="search" value={plantQuery}
                    onChange={(event) => setPlantQuery(event.target.value)}
                    placeholder="Search your plants"
                    className="min-w-0 flex-1 rounded-lg border border-[#c7d6b0] bg-white px-3 py-2 text-sm text-[#314a27] sm:max-w-sm" />
                </div>
                {matchingPlants.length ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3">
                    {visiblePlants.map((plant, index) => (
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
                    <p className="text-5xl">🌱</p><p className="mt-3 font-bold">{plants.length ? "No plants match that search." : "Your farm begins with one real plant."}</p>
                    {!plants.length && <Link href="/plants/new" className="mt-4 inline-block rounded-full bg-[#416327] px-5 py-3 font-bold text-white">Add a plant</Link>}
                  </div>
                )}
                {matchingPlants.length > 18 && !plantQuery.trim() && (
                  <button type="button" onClick={() => setShowAllPlants(value => !value)}
                    className="mt-4 w-full rounded-xl bg-white/90 px-4 py-3 text-sm font-bold text-[#395b26]">
                    {showAllPlants ? "Show fewer plants" : "Show all " + matchingPlants.length + " plants"}
                  </button>
                )}
                {decor.some(id => decorations.some(d => d.id === id && level >= d.level)) && (
                  <div className="mt-5 flex flex-wrap justify-center gap-5 rounded-2xl bg-white/65 p-3">
                    {decorations.filter(d => decor.includes(d.id) && level >= d.level).map(d => (
                      <span key={d.id} className="text-3xl" title={d.name} aria-label={d.name}>{d.emoji}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
          <p className="mt-2 text-center text-xs text-[#65734c]">The farm is a playful picture of your saved records, not a prediction of plant health or a substitute for checking soil.</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Link href="/" className="rounded-full bg-[#4f742f] px-5 py-3 text-sm font-bold text-white">Open plant dashboard</Link>
            <button type="button" onClick={() => setProgressOpen(value => !value)}
              aria-expanded={progressOpen}
              className="inline-flex items-center gap-2 rounded-full bg-white/90 px-5 py-3 text-sm font-bold text-[#35531e]">
              <Trophy size={17} /> {progressOpen ? "Hide progress" : "View progress & achievements"}
            </button>
          </div>
          {progressOpen && (
            <section className="mt-4 space-y-4 rounded-[1.5rem] bg-white/90 p-5 text-[#35531e]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">Your progress</h2>
                <span className="text-sm font-bold">{progress.xp} XP · {nextLevel} to level {level + 1}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#e4eacb]" role="progressbar"
                aria-label="Progress to next level" aria-valuenow={inLevel} aria-valuemin={0} aria-valuemax={180}>
                <div className="h-full rounded-full bg-[#75a452]" style={{ width: (inLevel / 180 * 100) + "%" }} />
              </div>
              <p className="text-sm">Earn XP by recording real plant care, photos and different activities. Decorations are visual only.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {milestones.map(m => (
                  <div key={m.name} className="rounded-xl bg-[#f2f8de] p-3 text-sm">
                    <span aria-hidden="true">{m.icon} </span><strong>{m.name}</strong>
                    <p className="text-xs text-[#667854]">{m.done ? "Earned" : m.detail}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm">Today: {caredToday ? "Care recorded" : "No care recorded"} · {photographedToday ? "Photo saved" : "No photo saved"}</p>
              <p className="text-sm">{plants.length} plants · {progress.caredPlantDays.size} plant-care days · {progress.photoDays.size} photo moments</p>
              {recentWeather && <p className="text-sm">Latest modeled rain: {Number(recentWeather.rainfall_mm).toFixed(1)} mm on {recentWeather.weather_date}</p>}
              {weatherError && <p className="text-sm text-amber-800">Weather history is unavailable.</p>}
              <Link href="/weather" className="inline-flex items-center gap-2 text-sm font-bold underline"><Leaf size={16} /> Weather journal</Link>
            </section>
          )}
        </div>
        </div>

      {customizeOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#253823]/65 p-3 sm:p-6"
          role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCustomizeOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="farm-customize-heading"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[1.5rem] bg-[#fffaf0] p-5 text-[#314a27] shadow-2xl sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 id="farm-customize-heading" className="text-xl font-black">Customize your farm</h2>
              <button type="button" onClick={() => setCustomizeOpen(false)} aria-label="Close customization"
                className="rounded-full bg-[#e6edd8] px-3 py-2 font-bold">✕</button>
            </div>
            <p className="mt-2 text-sm text-[#5b6f4d]">These are visual decorations only. They do not change care, weather or XP.</p>
            <h3 className="mt-6 font-bold">Sky</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(themes) as Theme[]).map(key => (
                <button type="button" key={key} aria-pressed={theme === key} onClick={() => setTheme(key)}
                  className={"rounded-full border px-4 py-2 text-sm font-bold " + (theme === key ? "border-[#3d652c] bg-[#e0efd1]" : "border-[#d7e4bd] bg-white")}>
                  {themes[key].mood} {themes[key].label}
                </button>
              ))}
            </div>
            <h3 className="mt-6 font-bold">Decorations</h3>
            <p className="mt-1 text-sm text-[#5b6f4d]">Tap to show or hide an unlocked decoration. Locked decorations unlock as your level grows.</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {decorations.map(item => {
                const locked = level < item.level;
                const placed = decor.includes(item.id);
                return (
                  <button type="button" key={item.id} disabled={locked} aria-pressed={!locked && placed}
                    onClick={() => setDecor(items => placed ? items.filter(x => x !== item.id) : [...items, item.id])}
                    className={"rounded-xl border p-3 text-left text-sm " + (locked ? "bg-stone-100 text-stone-500" : placed ? "border-[#779e53] bg-[#e5f2d9]" : "border-[#d7e4bd] bg-white")}>
                    <span className="text-2xl" aria-hidden="true">{item.emoji}</span>
                    <span className="mt-1 block font-bold">{item.name}</span>
                    <span className="mt-1 block text-xs">{locked ? "Unlocks at level " + item.level : placed ? "Visible · tap to hide" : "Hidden · tap to show"}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-[#6c775e]">Your appearance preferences are saved on this device.</p>
            <button type="button" onClick={() => setCustomizeOpen(false)}
              className="mt-5 w-full rounded-full bg-[#4d7137] px-5 py-3 font-bold text-white">Done</button>
          </section>
        </div>
      )}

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
