import Link from "next/link";
import { Download, Search, SlidersHorizontal } from "lucide-react";
import type { PlantFilters } from "../lib/plant-filters";
import { careLogActions } from "../lib/getLogTypeMeta";
import type { WeatherAreaOption } from "./PlantWeatherAreaFields";

export default function FilterForm({
  filters, weatherAreas,
}: { filters: PlantFilters; weatherAreas: WeatherAreaOption[] }) {
  const inputStyle = "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900";
  const exportFields: Record<string, string> = {
    q: filters.q, search_by: filters.searchBy, sort: filters.sort,
    health: filters.health, status: filters.status, in_soil: filters.inSoil,
    stage: filters.stage, visibility: filters.visibility, weather: filters.weather,
    care_type: filters.lastCareType,
    weather_area: filters.weatherArea ? String(filters.weatherArea) : "",
  };

  return (
    <div className="mt-5 space-y-3">
      <form action="/" method="GET" className="rounded-2xl border border-[#d5d9c6] bg-white/90 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-[2_1_220px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 focus-within:border-[#455411]">
            <Search size={18} aria-hidden="true" className="shrink-0 text-[#455411]" />
            <span className="sr-only">Search plants</span>
            <input className="min-w-0 w-full py-3 text-base outline-none" type="search"
              name="q" defaultValue={filters.q} placeholder="Find a plant..." maxLength={80} />
          </label>
          <button type="submit" className="min-h-11 rounded-xl bg-[#455411] px-4 text-sm font-semibold text-white">Search</button>
        </div>
        <details className="group mt-3">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-[#455411] [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal size={17} aria-hidden="true" /> Filter &amp; sort
          </summary>
          <div className="mt-4 grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-semibold">Search in
              <select className={inputStyle} name="search_by" defaultValue={filters.searchBy}>
                <option value="name">Plant names</option>
                <option value="location">Plant locations</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Sort by
              <select className={inputStyle} name="sort" defaultValue={filters.sort}>
                <option value="newest">Recently added</option>
                <option value="updated">Recently updated</option>
                <option value="oldest">Oldest first</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
                <option value="care_newest">Last cared: newest first</option>
                <option value="care_oldest">Last cared: oldest first</option>
                <option value="care_type_asc">Last care type: A–Z</option>
                <option value="care_type_desc">Last care type: Z–A</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Health
              <select name="health" className={inputStyle} defaultValue={filters.health}>
                <option value="">Any health</option>
                {["healthy","struggling","recovering","dead"].map(v=><option key={v} value={v}>{v[0].toUpperCase()+v.slice(1)}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Plant status
              <select name="status" className={inputStyle} defaultValue={filters.status}>
                <option value="">Current (not archived)</option>
                <option value="all">All statuses (including archived)</option>
                <option value="active">Active</option>
                <option value="gifted">Gifted</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Last care type
              <select name="care_type" className={inputStyle} defaultValue={filters.lastCareType}>
                <option value="">Any last care type</option>
                <option value="none">No care logs yet</option>
                {careLogActions.map(action => <option key={action.value} value={action.value}>{action.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Growth stage
              <select name="stage" className={inputStyle} defaultValue={filters.stage}>
                <option value="">Any stage</option>
                {["dormant","cracked","rooting","stem_emerging","leafing","potted","outdoor","established"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Weather area
              <select name="weather_area" className={inputStyle} defaultValue={filters.weatherArea ?? ""}>
                <option value="">All weather areas</option>
                {weatherAreas.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold">Growing medium</legend>
              <div className="flex flex-wrap gap-2">
                {[
                  { value:"",label:"All plants" },{value:"soil",label:"🪴 In soil"},{value:"water",label:"💧 In water"},
                ].map(o=><label key={o.label} className="cursor-pointer">
                  <input type="radio" name="in_soil" value={o.value} defaultChecked={filters.inSoil===o.value} className="peer sr-only" />
                  <span className="inline-flex rounded-full border border-stone-300 bg-white px-3 py-2 text-sm peer-checked:border-[#455411] peer-checked:bg-[#455411] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">{o.label}</span>
                </label>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Visibility</legend>
              <div className="flex flex-wrap gap-2">
                {[{value:"",label:"Any"},{value:"private",label:"🔒 Private"},{value:"public",label:"🌍 Public"}].map(o=><label key={o.label} className="cursor-pointer">
                  <input type="radio" name="visibility" value={o.value} defaultChecked={filters.visibility===o.value} className="peer sr-only" />
                  <span className="inline-flex rounded-full border border-stone-300 bg-white px-3 py-2 text-sm peer-checked:border-[#455411] peer-checked:bg-[#455411] peer-checked:text-white">{o.label}</span>
                </label>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Outdoor weather tracking</legend>
              <div className="flex flex-wrap gap-2">
                {[{value:"",label:"Any"},{value:"outdoor",label:"🌦️ Tracked"},{value:"untracked",label:"Not tracked"}].map(o=><label key={o.label} className="cursor-pointer">
                  <input type="radio" name="weather" value={o.value} defaultChecked={filters.weather===o.value} className="peer sr-only" />
                  <span className="inline-flex rounded-full border border-stone-300 bg-white px-3 py-2 text-sm peer-checked:border-[#455411] peer-checked:bg-[#455411] peer-checked:text-white">{o.label}</span>
                </label>)}
              </div>
            </fieldset>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="rounded-xl bg-[#455411] px-4 py-2.5 text-sm font-semibold text-white">Apply filters</button>
            <Link href="/" className="text-sm font-semibold text-[#455411] underline">Clear all</Link>
          </div>
        </details>
      </form>
      <form action="/api/plants/export" method="GET" className="flex flex-wrap items-center justify-end gap-2">
        {Object.entries(exportFields).map(([key,value])=><input type="hidden" key={key} name={key} value={value} />)}
        <label htmlFor="export-dataset" className="text-xs font-semibold text-[#341705]">Download matching</label>
        <select id="export-dataset" name="dataset" className="rounded-lg border border-[#455411]/30 bg-white px-2 py-2 text-sm">
          <option value="plants">Plants</option>
          <option value="care">Care history</option>
        </select>
        <select id="export-format" name="format" className="rounded-lg border border-[#455411]/30 bg-white px-2 py-2 text-sm">
          <option value="csv">CSV</option>
          <option value="json">JSON</option>
          <option value="tsv">TSV</option>
          <option value="ndjson">JSON Lines</option>
        </select>
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#4a2c14] px-3 py-2 text-sm font-semibold text-white">
          <Download size={16} aria-hidden="true" /> Export
        </button>
      </form>
    </div>
  );
}
