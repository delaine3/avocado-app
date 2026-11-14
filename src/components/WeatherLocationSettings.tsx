"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, CloudSun, Loader2, MapPin, Search, ChevronDown } from "lucide-react";
import {
  saveWeatherLocation,
  setWeatherLocationActive,
  removeWeatherLocation,
  setDefaultWeatherLocation,
} from "../app/actions/weather-actions";
import type { WeatherAreaOption } from "./PlantWeatherAreaFields";

type Place = {
  id: number; name: string; admin1?: string; country: string;
  latitude: number; longitude: number;
};
function placeName(place: Place): string {
  return [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(", ");
}

export default function WeatherLocationSettings({ areas }: { areas: WeatherAreaOption[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [town, setTown] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searched, setSearched] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [help, setHelp] = useState(false);
  const [addAreaOpen, setAddAreaOpen] = useState(false);

  async function saveArea(latitude: number, longitude: number, fallbackName: string) {
    setBusy(true);
    setNotice("Saving weather area...");
    try {
      const reply = await saveWeatherLocation({
        latitude, longitude,
        name: name.trim() || fallbackName,
      });
      setNotice(reply.message);
      if (reply.ok) {
        setResults([]);
        setSearched(false);
        setName("");
        setTown("");
        router.refresh();
      }
    } catch {
      setNotice("Could not save the weather area. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function getLocation() {
    setHelp(false);
    if (!window.isSecureContext) {
      setNotice("Location needs HTTPS. Open AvoLog at its https:// address or search for your town.");
      setHelp(true);
      return;
    }
    if (!navigator.geolocation) {
      setNotice("Location is unavailable in this browser. Try Safari/Chrome or search for your town.");
      setHelp(true);
      return;
    }
    setNotice("Your phone may ask to share its location with AvoLog...");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      position => { void saveArea(position.coords.latitude, position.coords.longitude, "My garden"); },
      (error: GeolocationPositionError) => {
        setBusy(false);
        setHelp(true);
        setNotice(error.code === 1
          ? "Location access is blocked or not allowed. Review your phone's browser permissions or search below."
          : error.code === 3
            ? "Location timed out. Try again with Location Services enabled, or use town search."
            : "Your device couldn't find its position. Search for your town instead.");
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 },
    );
  }

  async function searchTown(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (town.trim().length < 2) {
      setNotice("Enter at least two letters of a town or city.");
      return;
    }
    setSearching(true);
    setSearched(false);
    setResults([]);
    setNotice("");
    try {
      const response = await fetch("/api/places?q=" + encodeURIComponent(town.trim()), { cache: "no-store" });
      const body = await response.json() as { places?: Place[]; error?: string };
      if (!response.ok) throw new Error(body.error || "Town search unavailable.");
      setResults(body.places ?? []);
      setSearched(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Town search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function changeArea(id: number, active: boolean) {
    setBusy(true);
    try {
      const reply = await setWeatherLocationActive(id, active);
      setNotice(reply.message);
      if (reply.ok) router.refresh();
    } catch {
      setNotice("Could not update the area.");
    } finally {
      setBusy(false);
    }
  }

  async function makeDefault(id: number) {
    setBusy(true);
    try {
      const reply = await setDefaultWeatherLocation(id);
      setNotice(reply.message);
      if (reply.ok) router.refresh();
    } catch {
      setNotice("Could not set the default weather area.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteArea(id: number, areaName: string) {
    const confirmed = window.confirm(
      "Delete " + areaName + " and its daily weather history? Plants linked to it will stop getting weather updates. Existing rain care logs will remain."
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const reply = await removeWeatherLocation(id);
      setNotice(reply.message);
      if (reply.ok) router.refresh();
    } catch {
      setNotice("Could not remove the area.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details id="weather-areas" className="group mt-5 overflow-hidden rounded-2xl border border-[#d7dec0] bg-white/90 text-stone-900 shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 marker:hidden sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-3">
          <span className="rounded-xl bg-[#e4edce] p-2.5 text-[#455411]"><CloudSun size={22} aria-hidden="true" /></span>
          <span className="min-w-0"><strong className="block text-base">Weather areas</strong><span className="block text-xs text-stone-600">{areas.length} saved · Manage locations</span></span>
        </span>
        <ChevronDown aria-hidden="true" size={19} className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <section className="border-t border-stone-200 px-4 pb-5 pt-4 sm:px-6">
      {areas.length > 0 && (
        <ul className="mt-5 space-y-3">
          {areas.map(area => (
            <li key={area.id} className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={19} className={area.is_active ? "mt-0.5 text-green-700" : "mt-0.5 text-stone-400"} aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{area.name} {area.is_default && <span className="ml-1 rounded bg-[#dfeac5] px-2 py-0.5 text-xs text-[#455411]">Default outside</span>}</p>
                    <p className="text-xs text-stone-600">{area.is_active ? "Recording daily weather" : "Paused, history kept"}</p>
                  </div>
                </div>
                <Link href={"/weather?location=" + area.id}
                  className="rounded-lg bg-[#455411] px-3 py-2 text-sm font-semibold text-white">
                  View weather history
                </Link>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                {!area.is_default && area.is_active && (
                  <button type="button" disabled={busy} className="font-semibold text-[#455411] underline disabled:opacity-50"
                    onClick={() => { void makeDefault(area.id); }}>
                    Set as default outside
                  </button>
                )}
                <button type="button" disabled={busy} className="font-medium text-[#455411] underline disabled:opacity-50"
                  onClick={() => { void changeArea(area.id, !area.is_active); }}>
                  {area.is_active ? "Pause" : "Resume"} updates
                </button>
                <button type="button" disabled={busy} className="font-medium text-red-800 underline disabled:opacity-50"
                  onClick={() => { void deleteArea(area.id, area.name); }}>
                  Delete area
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => setAddAreaOpen(value => !value)}
        aria-expanded={addAreaOpen}
        className="mt-4 w-full rounded-xl border border-[#b9caa0] bg-[#edf4e3] px-4 py-3 text-left text-sm font-semibold text-[#455411]">
        {addAreaOpen ? "− Hide location form" : "+ Add a weather area"}
      </button>
      {addAreaOpen && (
      <div className="mt-4 border-t border-stone-200 pt-5">
        <h3 className="font-semibold">Add another weather area</h3>
        <label className="mt-3 block text-sm font-semibold" htmlFor="weather-area-name">
          Give it a name (optional)
        </label>
        <input id="weather-area-name" type="text" maxLength={80} value={name}
          onChange={e => setName(e.target.value)} placeholder="e.g. Back garden or Farm"
          className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 text-base" />
        <button type="button" disabled={busy || searching} onClick={getLocation}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#455411] px-4 py-3 font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 size={19} className="animate-spin" /> : <MapPin size={19} />}
          {busy ? "Saving..." : "Use my current location"}
        </button>
        <p className="mt-2 text-center text-xs text-stone-600">
          Your device may ask for permission. Only an approximate location is stored.
        </p>
        {help && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <p><strong>iPhone:</strong> Settings → Privacy &amp; Security → Location Services. Also check Safari&apos;s website Location setting.</p>
          <p className="mt-1"><strong>Android:</strong> Settings → Location, then enable Location permission for Chrome and AvoLog.</p>
          <p className="mt-1">Open AvoLog directly in Safari or Chrome rather than an in-app browser. Town search works without location access.</p>
        </div>}

        <div className="my-4 flex items-center gap-3 text-xs uppercase tracking-wider text-stone-500">
          <span className="h-px flex-1 bg-stone-200" />Or find a town<span className="h-px flex-1 bg-stone-200" />
        </div>
        <form onSubmit={searchTown} className="flex gap-2">
          <label htmlFor="weather-town" className="sr-only">Town or city</label>
          <input id="weather-town" type="search" value={town} autoComplete="address-level2" maxLength={80}
            onChange={e => { setTown(e.target.value); setResults([]); setSearched(false); }}
            placeholder="Town or nearby city" className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-3 text-base" />
          <button type="submit" disabled={busy || searching}
            className="flex min-h-12 items-center gap-2 rounded-xl border border-[#455411] px-3 font-semibold text-[#455411] disabled:opacity-60">
            {searching ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />} Find
          </button>
        </form>
        {searched && <div className="mt-3">
          {results.length ? <ul className="space-y-2">
            {results.map(place => <li key={place.id}>
              <button type="button" disabled={busy}
                onClick={() => { void saveArea(place.latitude, place.longitude, placeName(place)); }}
                className="w-full rounded-lg border border-stone-200 p-3 text-left text-sm hover:border-[#455411] disabled:opacity-50">
                📍 {placeName(place)}
              </button>
            </li>)}
          </ul> : <p className="rounded-lg bg-stone-100 p-3 text-sm">No matches. Try a nearby larger town.</p>}
        </div>}
        {notice && <p role="status" className="mt-3 rounded-lg bg-[#eff5e3] p-3 text-sm">{notice}</p>}
      </div>
      )}
      <p className="mt-4 text-xs text-stone-600">The default outside area is assigned automatically when you add an outdoor plant. You can select a different area for individual plants.</p>
      <p className="mt-4 text-xs text-stone-600">
        Recent weather models are estimates, not on-site rain-gauge readings. Conditions may differ between nearby gardens.
        Source: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.
      </p>
      </section>
    </details>
  );
}
