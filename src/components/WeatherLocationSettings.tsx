
"use client";
import { useActionState, useState } from "react";
import { removeWeatherSettings, saveWeatherSettings, type WeatherActionState } from "../app/actions/weather-actions";
export type SavedWeatherSettings = { latitude:number; longitude:number; location_label:string };
export default function WeatherLocationSettings({ settings }: { settings: SavedWeatherSettings | null }) {
  const [lat,setLat] = useState(settings ? String(settings.latitude) : "");
  const [lon,setLon] = useState(settings ? String(settings.longitude) : "");
  const [notice,setNotice] = useState("");
  const [state,action,pending] = useActionState<WeatherActionState,FormData>(saveWeatherSettings,null);
  function detect() {
    if (!navigator.geolocation) { setNotice("Location unavailable. Enter coordinates manually."); return; }
    setNotice("Requesting location permission...");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLat((Math.round(p.coords.latitude*100)/100).toFixed(2));
        setLon((Math.round(p.coords.longitude*100)/100).toFixed(2));
        setNotice("Approximate location detected. Select Save."); },
      () => setNotice("Location denied or unavailable. Enter coordinates manually."),
      {enableHighAccuracy:false,timeout:10000,maximumAge:600000});
  }
  return <section className="mt-8 rounded-lg border border-stone-300 bg-white/85 p-5 text-stone-900">
    <h2 className="text-xl font-semibold">🌦️ Garden weather</h2>
    <p className="mt-1 text-sm">Optional. Detect your outdoor location with permission or enter approximate coordinates. We store rounded coordinates, not a street address.</p>
    <form action={action} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">Location name
        <input name="location_label" maxLength={80} defaultValue={settings?.location_label ?? "My garden"} className="mt-1 w-full rounded border p-2" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Latitude
          <input name="latitude" type="number" step="any" min="-90" max="90" value={lat} onChange={e=>setLat(e.target.value)} required className="mt-1 w-full rounded border p-2" />
        </label>
        <label className="text-sm font-medium">Longitude
          <input name="longitude" type="number" step="any" min="-180" max="180" value={lon} onChange={e=>setLon(e.target.value)} required className="mt-1 w-full rounded border p-2" />
        </label>
      </div>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {state && <p role="status" className={state.ok ? "text-green-700":"text-red-700"}>{state.message}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={detect} className="rounded bg-stone-200 px-3 py-2">📍 Detect location</button>
        <button type="submit" disabled={pending} className="rounded bg-[#455411] px-4 py-2 text-white disabled:opacity-60">{pending?"Saving...":"Save location"}</button>
      </div>
    </form>
    {settings && <form action={removeWeatherSettings} className="mt-3"><button type="submit" className="text-sm text-red-700 underline">Stop weather tracking</button></form>}
    <p className="mt-3 text-xs text-stone-600">Weather estimates are not soil-moisture readings or official emergency warnings. Data by <a href="https://open-meteo.com" className="underline">Open-Meteo</a> (CC BY 4.0).</p>
  </section>;
}
