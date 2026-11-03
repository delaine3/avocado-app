"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Search, CheckCircle2, CloudSun, ChevronDown, Loader2 } from "lucide-react";
import { removeWeatherSettings, saveWeatherLocation } from "../app/actions/weather-actions";

export type SavedWeatherSettings = {
  latitude: number;
  longitude: number;
  location_label: string;
};

type Place = {
  id: number;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
};

type LocationProblem = "permission" | "insecure" | "unavailable" | "timeout" | "unsupported" | null;

function placeLabel(place: Place): string {
  const parts = [place.name, place.admin1, place.country].filter(Boolean);
  return [...new Set(parts)].join(", ");
}

export default function WeatherLocationSettings({
  settings,
}: {
  settings: SavedWeatherSettings | null;
}) {
  const router = useRouter();
  const [savedName, setSavedName] = useState<string | null>(settings?.location_label ?? null);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [town, setTown] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searched, setSearched] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState<LocationProblem>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    setSavedName(settings?.location_label ?? null);
  }, [settings?.location_label]);

  async function save(latitude: number, longitude: number, location_label: string) {
    setBusy(true);
    setNotice("Saving your garden area...");
    try {
      const result = await saveWeatherLocation({ latitude, longitude, location_label });
      setNotice(result.message);
      if (result.ok) {
        setSavedName(location_label);
        setProblem(null);
        setPlaces([]);
        router.refresh();
      }
    } catch {
      setNotice("Couldn't save your garden area. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function detectLocation() {
    setProblem(null);
    setHelpOpen(false);
    setNotice("");
    if (!window.isSecureContext) {
      setProblem("insecure");
      setNotice("Location requires a secure website. Open the https:// version of AvoLog.");
      return;
    }
    if (!navigator.geolocation) {
      setProblem("unsupported");
      setNotice("This browser can't access your location. Try Safari or Chrome, or search for your town below.");
      return;
    }

    // Call from the actual button tap so Safari and Chrome can show their own permission prompt.
    setBusy(true);
    setNotice("Your phone may ask to share your location with AvoLog.");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void save(position.coords.latitude, position.coords.longitude, "My garden");
      },
      (error: GeolocationPositionError) => {
        setBusy(false);
        if (error.code === 1) {
          setProblem("permission");
          setNotice("Your browser isn't letting AvoLog use location yet. You may need to enable it in your phone or browser settings.");
          setHelpOpen(true);
        } else if (error.code === 3) {
          setProblem("timeout");
          setNotice("Your phone couldn't find its location in time. Turn on Location Services and try again, or search for your town.");
        } else {
          setProblem("unavailable");
          setNotice("Your phone couldn't determine its position. Try again outdoors, or search for your town.");
        }
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 },
    );
  }

  async function searchTown(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = town.trim();
    if (query.length < 2) {
      setNotice("Type at least two letters of your town or city.");
      return;
    }
    setSearching(true);
    setSearched(false);
    setPlaces([]);
    setNotice("");
    try {
      const res = await fetch("/api/places?q=" + encodeURIComponent(query), { cache: "no-store" });
      const json = await res.json() as { places?: Place[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Town search failed.");
      setPlaces(json.places ?? []);
      setSearched(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't search for towns. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  async function stopTracking() {
    if (busy) return;
    setBusy(true);
    try {
      await removeWeatherSettings();
      setSavedName(null);
      setProblem(null);
      setNotice("Weather tracking is turned off for your garden.");
      router.refresh();
    } catch {
      setNotice("Couldn't turn off tracking. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-[#d7dec0] bg-white/90 p-5 text-stone-900 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-[#e4edce] p-3 text-[#455411]"><CloudSun size={25} aria-hidden="true" /></div>
        <div>
          <h2 className="text-xl font-bold">Weather for your plants</h2>
          <p className="mt-1 text-sm text-stone-600">Rain, hot days and garden care reminders, based on your area.</p>
        </div>
      </div>

      {savedName && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-900">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Garden location saved</p>
            <p className="text-sm">Weather updates are set for {savedName}. You can change the area below.</p>
          </div>
        </div>
      )}

      <div className="mt-5">
        <button
          type="button"
          onClick={detectLocation}
          disabled={busy || searching}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#455411] px-4 py-3 font-semibold text-white transition hover:bg-[#34400d] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> :
            <MapPin size={19} aria-hidden="true" />}
          {busy ? "Working on it..." : "Use my current location"}
        </button>
        <p className="mt-2 text-center text-xs text-stone-600">
          Your phone may ask for permission. AvoLog only saves your approximate area.
        </p>
      </div>

      {notice && (
        <div role="status" className={
          "mt-4 rounded-lg p-3 text-sm " +
          (problem || notice.startsWith("Couldn't") || notice.startsWith("Type ")
            ? "bg-amber-50 text-amber-900" : "bg-[#eff5e3] text-[#38501e]")
        }>
          {notice}
        </div>
      )}

      {problem && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-amber-950"
            onClick={() => setHelpOpen(value => !value)}
            aria-expanded={helpOpen}
          >
            How to enable location on my phone
            <ChevronDown size={17} className={helpOpen ? "rotate-180" : ""} aria-hidden="true" />
          </button>
          {helpOpen && (
            <div className="mt-3 space-y-2 text-sm text-amber-950">
              <p><strong>iPhone or iPad:</strong> Open Settings → Privacy &amp; Security → Location Services. Turn it on and allow Safari or Chrome to use your location. In Safari, also check the website's Location permission from the page menu.</p>
              <p><strong>Android:</strong> Open Settings → Location and turn it on. In Chrome, open the site's permissions and allow Location.</p>
              <p>Open AvoLog directly in Safari or Chrome rather than inside another app's built-in browser, then tap <strong>Use my current location</strong> again.</p>
              <p>You can also search for your town below without enabling location access.</p>
            </div>
          )}
        </div>
      )}

      <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
        <span className="h-px flex-1 bg-stone-200" />Or search for a place<span className="h-px flex-1 bg-stone-200" />
      </div>

      <form onSubmit={searchTown} className="space-y-3">
        <label htmlFor="garden-town" className="block text-sm font-semibold">
          Where is your garden?
        </label>
        <div className="flex gap-2">
          <input
            id="garden-town"
            type="search"
            value={town}
            maxLength={80}
            autoComplete="address-level2"
            onChange={(event) => { setTown(event.target.value); setSearched(false); setPlaces([]); }}
            placeholder="Enter your town or nearby city"
            className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-3 text-base outline-none focus:border-[#455411]"
          />
          <button
            type="submit"
            disabled={searching || busy}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#455411] px-4 font-semibold text-[#455411] disabled:opacity-60"
          >
            {searching ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> :
              <Search size={18} aria-hidden="true" />}
            Find
          </button>
        </div>
      </form>

      {searched && (
        <div className="mt-3" aria-live="polite">
          {places.length === 0
            ? <p className="rounded-lg bg-stone-100 p-3 text-sm">No matches. Try a nearby larger town or include the country.</p>
            : <>
              <p className="mb-2 text-sm text-stone-600">Tap the place closest to your garden:</p>
              <ul className="space-y-2">
                {places.map((place) => (
                  <li key={place.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { void save(place.latitude, place.longitude, placeLabel(place)); }}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-left transition hover:border-[#455411] hover:bg-[#f2f6e8] disabled:opacity-60"
                    >
                      <MapPin size={18} className="shrink-0 text-[#455411]" aria-hidden="true" />
                      <span className="flex-1 font-medium">{placeLabel(place)}</span>
                      <span className="text-xs text-stone-500">Select</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          }
        </div>
      )}

      {savedName && (
        <button
          type="button"
          disabled={busy}
          onClick={() => { void stopTracking(); }}
          className="mt-5 text-sm font-medium text-red-800 underline underline-offset-4 disabled:opacity-60"
        >
          Stop weather tracking
        </button>
      )}
      <p className="mt-5 text-xs leading-relaxed text-stone-600">
        Only outdoor soil plants marked as exposed receive rain and heat history.
        Weather is estimated, not measured at the plant. Data:{" "}
        <a href="https://open-meteo.com/" className="underline" target="_blank" rel="noreferrer">Open-Meteo</a>.
      </p>
    </section>
  );
}
