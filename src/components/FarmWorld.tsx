"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, Flower2, Leaf, Trophy } from "lucide-react";
import { gardenAnimals, gardenHour, gardenTime, gardenWeather } from "../lib/farm-scene";

type Plant = {
  id: number;
  name: string;
  stage: string | null;
  health_status: string;
  plant_status: string;
  location: string | null;
  weather_exposed: boolean | null;
  started_at: string | null;
  in_soil: boolean;
  container_type: string | null;
};
type Care = { plant_id: number; action_date: string; action_type: string; photo_url: string | null };
type Weather = { weather_date: string; rainfall_mm: number | null; weather_code: number | null };
type CurrentConditions = {
  weatherCode: number | null;
  recentRainMm: number | null;
  observedAt: string;
  timezone: string | null;
  areaName: string | null;
};
const skies = {
  dawn: "from-[#f5b98c] via-[#f8d7b2] to-[#d8ebc8]",
  day: "from-[#8bcde9] via-[#d2eaf3] to-[#f2f0cb]",
  dusk: "from-[#c78db4] via-[#f4ba9d] to-[#f7d6a3]",
  night: "from-[#1a2949] via-[#3a5272] to-[#72858b]",
} as const;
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

export default function FarmWorld({ plants, careLogs, recentWeather, currentConditions, dataError, weatherError }: {
  accountId: string; plants: Plant[]; careLogs: Care[]; recentWeather: Weather | null;
  currentConditions: CurrentConditions | null;
  dataError: boolean; weatherError: boolean;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const [plantQuery, setPlantQuery] = useState("");
  const [showAllPlants, setShowAllPlants] = useState(false);
  const [selected, setSelected] = useState<Plant | null>(null);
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
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const localHour = now ? gardenHour(now, currentConditions?.timezone) : 12;
  const timeOfDay = gardenTime(localHour);
  const conditions = gardenWeather(currentConditions?.weatherCode, currentConditions?.recentRainMm);
  const animals = gardenAnimals(timeOfDay, conditions);
  const rainy = conditions === "rain" || conditions === "storm";
  const night = timeOfDay === "night";
  const cloudy = conditions === "cloudy" || conditions === "fog" || rainy;
  const sceneLabel = (timeOfDay === "night" ? "Night" : timeOfDay === "dawn" ? "Morning" : timeOfDay === "dusk" ? "Evening" : "Daytime") +
    (currentConditions ? " · " + (rainy ? "Rain" : conditions === "clear" ? "Clear skies" : conditions === "cloudy" ? "Cloudy" : conditions === "storm" ? "Storm" : conditions === "fog" ? "Fog" : conditions === "snow" ? "Snow" : "Weather unavailable") : " · Weather unavailable");
  const lastCare = selected
    ? careLogs.find(c => c.plant_id === selected.id) : null;

  return (
    <div className="mx-auto max-w-7xl px-3 pb-16 pt-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-[#35531e] shadow-sm hover:bg-white">
          <ArrowLeft size={16} aria-hidden="true" /> Back to AvoLog
        </Link>
        <span className="rounded-full bg-[#fff6d6] px-4 py-2 text-sm font-extrabold text-[#806022] shadow-sm">Level {level} Gardener</span>
      </div>
      <div className="mb-5 rounded-[1.5rem] bg-white/90 px-5 py-4 shadow-sm">
        <h1 className="text-2xl font-black text-[#314a27] sm:text-3xl">My garden</h1>
        <p className="mt-1 text-sm text-[#5a6b45]">{active.length} growing plants · {sceneLabel}</p>
      </div>
      {dataError && <p role="alert" className="mb-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-800">Garden data could not be fully loaded. Refresh to try again.</p>}
      <div className="space-y-5">
        <div>
          <section className="relative overflow-hidden rounded-[1.7rem] border-[5px] border-[#fff9e8] shadow-lg"
            aria-label={"Interactive garden scene: " + sceneLabel + ". " + animals.map(a => a.name).join(" and ") + " visiting."}>
            <div className={"relative overflow-hidden bg-gradient-to-b " + skies[timeOfDay]}>
              <div className="relative h-40 overflow-hidden sm:h-52">
                {night && <div className="absolute inset-x-0 top-5 text-center text-lg tracking-[1.5em] text-white/80" aria-hidden="true">✦ ✧ ✦ ✧ ✦</div>}
                <div className="absolute right-[12%] top-6 text-5xl sm:text-6xl" aria-hidden="true">
                  {night ? "🌙" : rainy ? "🌧️" : cloudy ? "☁️" : timeOfDay === "dusk" ? "🌇" : "☀️"}
                </div>
                {cloudy && <div className="absolute left-[12%] top-7 text-5xl opacity-85" aria-hidden="true">☁️</div>}
                <div className="absolute bottom-0 h-16 w-full rounded-t-[80%] bg-[#7ca969]/70" />
                <div className="absolute bottom-0 left-[35%] h-12 w-[80%] rounded-t-[80%] bg-[#5d9457]/80" />
                <div className="absolute bottom-1 left-[6%] text-5xl" aria-hidden="true">🌳</div>
                <div className="absolute bottom-1 right-[5%] text-5xl" aria-hidden="true">🌲</div>
                {rainy && <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-55"
                  style={{ backgroundImage: "repeating-linear-gradient(110deg, transparent 0 14px, rgba(224,245,255,.75) 15px 16px, transparent 17px 29px)", backgroundSize: "34px 70px" }} />}
              </div>
              <div className="relative bg-gradient-to-b from-[#84b26d] via-[#77a15a] to-[#5b8246] px-3 pb-8 pt-5 sm:px-6">
                <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-white/90 px-3 py-3 text-sm font-semibold text-[#35552f]">
                  <label htmlFor="farm-plant-search">Find a plant</label>
                  <input id="farm-plant-search" type="search" value={plantQuery}
                    onChange={event => setPlantQuery(event.target.value)} placeholder="Search your garden"
                    className="min-w-0 flex-1 rounded-lg border border-[#c7d6b0] bg-white px-3 py-2 text-base text-[#314a27]" />
                </div>
                <div className="mb-5 flex items-end justify-around rounded-2xl border-b-[7px] border-[#9a8055] bg-[#b7d393]/60 px-3 pb-3 pt-2">
                  {animals.map((animal, index) => (
                    <span key={animal.name} role="img" aria-label={animal.name} title={animal.name}
                      className={"text-4xl drop-shadow-md sm:text-5xl " + (index === 1 ? "translate-y-2" : "")}>
                      {animal.emoji}
                    </span>
                  ))}
                  <span aria-hidden="true" className="text-3xl">🌼</span>
                </div>
                {matchingPlants.length ? (
                  <div className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5 sm:gap-x-4">
                    {visiblePlants.map((plant, index) => {
                      const inWater = !plant.in_soil && ["water_glass","water_jar","glass_vase"].includes(plant.container_type ?? "");
                      return (
                        <button type="button" key={plant.id} onClick={() => setSelected(plant)}
                          className={"group relative flex min-h-32 min-w-0 flex-col items-center justify-end overflow-hidden rounded-t-[1.4rem] rounded-b-xl border-x-[3px] border-b-[8px] border-[#6e492e] bg-gradient-to-b from-[#8cbd70] via-[#a5c97d] to-[#6e4b30] px-1 pb-2 pt-4 shadow-[0_6px_0_#4f7040] transition focus-visible:outline-4 focus-visible:outline-white sm:min-h-36 " + (plant.plant_status !== "active" ? "opacity-60" : "")}
                          aria-label={"Open " + plant.name + ", " + plant.health_status}>
                          <span className="absolute inset-x-0 bottom-8 h-7 rounded-t-[100%] bg-[#654327]/75" aria-hidden="true" />
                          <span className="relative mb-1 text-4xl drop-shadow-md transition-transform group-hover:scale-110 sm:text-5xl" aria-hidden="true">
                            {plantEmoji(plant)}
                          </span>
                          <span className="relative mb-1 text-lg leading-none" aria-hidden="true">{inWater ? "🫙" : "🌱"}</span>
                          <span className="relative line-clamp-2 max-w-full rounded-md bg-[#fff7de]/95 px-1.5 py-1 text-center text-[11px] font-bold leading-tight text-[#513a25] sm:text-xs">{plant.name}</span>
                          {plant.health_status === "struggling" && <span className="absolute right-1 top-1" title="Needs attention" aria-hidden="true">💛</span>}
                          {index % 7 === 0 && <span className="absolute left-1 top-1 text-sm" aria-hidden="true">🌼</span>}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#fff4cb]/95 p-8 text-center text-[#466039]">
                    <p className="text-5xl">🌱</p>
                    <p className="mt-3 font-bold">{plants.length ? "No plants match that search." : "Your garden begins with one plant."}</p>
                    {!plants.length && <Link href="/plants/new" className="mt-4 inline-block rounded-full bg-[#416327] px-5 py-3 font-bold text-white">Add a plant</Link>}
                  </div>
                )}
                {matchingPlants.length > 18 && !plantQuery.trim() && (
                  <button type="button" onClick={() => setShowAllPlants(value => !value)}
                    className="mt-5 w-full rounded-xl bg-white/90 px-4 py-3 text-sm font-bold text-[#395b26]">
                    {showAllPlants ? "Show fewer plants" : "Show all " + matchingPlants.length + " plants"}
                  </button>
                )}
                <div className="mt-6 flex items-center justify-center gap-3 text-2xl" aria-hidden="true">🌷 🌿 🌻 🌿 🌷</div>
                {rainy && <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25"
                  style={{ backgroundImage: "repeating-linear-gradient(110deg, transparent 0 14px, rgba(224,245,255,.8) 15px 16px, transparent 17px 29px)", backgroundSize: "34px 70px" }} />}
              </div>
            </div>
          </section>
          <p className="mt-2 text-center text-xs text-[#65734c]">A playful garden based on your saved plants and estimated local weather. Animals are illustrative.</p>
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
              <p className="text-sm">Earn XP by recording real plant care, photos and different activities.</p>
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
