import Link from "next/link";
import { createSupabaseServerClient } from "../lib/supabase-server";
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain,
  CloudSnow, CloudSun, Droplets, Moon, Sun, Wind, ArrowUpRight,
} from "lucide-react";
import { fetchCurrentWeather, type CurrentWeather } from "../lib/current-weather";
import { describeWeather } from "../lib/weather";

export type WeatherAreaWithCoordinates = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
};

function ConditionsIcon({ code, isDay }: { code: number | null; isDay: boolean | null }) {
  const props = { size: 32, "aria-hidden": true as const };
  if (code === 0) return isDay === false ? <Moon {...props} /> : <Sun {...props} />;
  if (code === 45 || code === 48) return <CloudFog {...props} />;
  if (code !== null && code >= 95) return <CloudLightning {...props} />;
  if (code !== null && code >= 71 && code <= 86 && ![80, 81, 82].includes(code)) {
    return <CloudSnow {...props} />;
  }
  if (code !== null && code >= 51 && code <= 57) return <CloudDrizzle {...props} />;
  if (code !== null && ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))) {
    return <CloudRain {...props} />;
  }
  if (code !== null && code <= 3) return <CloudSun {...props} />;
  return <Cloud {...props} />;
}

function WeatherCard({ area, weather, saved }: {
  area: WeatherAreaWithCoordinates;
  weather: CurrentWeather | null;
  saved: boolean;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-[#dbe4c9] bg-[#f5f8ec] p-4 text-[#304012] shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-bold">{area.name}</h3>
        <Link
          href={"/weather?location=" + area.id}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#455411] underline-offset-2 hover:bg-[#e4eccd] hover:underline"
          aria-label={"View weather history for " + area.name}
        >
          History <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {weather ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <div className="rounded-xl bg-[#e0e9c9] p-3 text-[#52691c]">
              <ConditionsIcon code={weather.weatherCode} isDay={weather.isDay} />
            </div>
            <div>
              <p className="text-3xl font-extrabold tabular-nums text-[#304012]">
                {Math.round(weather.temperatureC)}°C
              </p>
              <p className="text-sm font-medium">{describeWeather(weather.weatherCode)}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#d9e1c8] pt-3 text-xs">
            <div>
              <dt className="text-[#66714d]">Feels like</dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {weather.feelsLikeC === null ? "Unavailable" : Math.round(weather.feelsLikeC) + "°C"}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1 text-[#66714d]">
                <Droplets size={13} aria-hidden="true" /> Humidity
              </dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {weather.humidityPercent === null ? "Unavailable" : Math.round(weather.humidityPercent) + "%"}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1 text-[#66714d]">
                <CloudRain size={13} aria-hidden="true" /> Recent estimated rain
              </dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {weather.recentRainMm === null ? "Unavailable" : weather.recentRainMm.toFixed(1) + " mm"}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1 text-[#66714d]">
                <Wind size={13} aria-hidden="true" /> Wind
              </dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {weather.windKmh === null ? "Unavailable" : Math.round(weather.windKmh) + " km/h"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs font-medium text-[#52691c]">
            {saved ? "✓ This reading is saved in your weather history." : "This reading could not be saved. History will not include it."}
          </p>
          {weather.temperatureC >= 33 && (
            <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950">
              ☀️ Hot conditions. Check soil moisture for exposed plants.
            </p>
          )}
          <p className="mt-3 text-xs text-[#66714d]">
            Conditions for {weather.observedAt.slice(11, 16)}
            {weather.timezoneAbbreviation ? " " + weather.timezoneAbbreviation : " local time"}.
            {weather.intervalMinutes && " Rain reflects the previous " + weather.intervalMinutes + " min."}
          </p>
        </>
      ) : (
        <div className="mt-3 rounded-lg bg-white/70 px-3 py-5 text-sm text-[#586544]">
          Weather temporarily unavailable. Your saved area and history are unaffected.
        </div>
      )}
    </article>
  );
}

/** Server-only: saved area coordinates never enter a client-side component. */
export default async function CurrentWeatherPanel({
  areas, heading = "Current weather",
}: {
  areas: WeatherAreaWithCoordinates[];
  heading?: string;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const results = await Promise.all(areas.map(async area => {
    try {
      const weather = await fetchCurrentWeather(Number(area.latitude), Number(area.longitude));
      if (!user || !weather.observedAtUtc) return { weather, saved: false };

      // This write is user-scoped under Supabase RLS, never a service-role operation.
      // Repeated page views of one 15-minute model interval are deduplicated by the primary key.
      const { error } = await supabase.from("weather_current_samples").insert({
        location_id: area.id,
        user_id: user.id,
        observed_at: weather.observedAtUtc,
        // Open-Meteo supplies this date in the weather area's own timezone.
        weather_local_date: weather.observedAt.slice(0, 10),
        temperature_c: weather.temperatureC,
        feels_like_c: weather.feelsLikeC,
        humidity_percent: weather.humidityPercent,
        recent_rain_mm: weather.recentRainMm,
        rain_interval_minutes: weather.intervalMinutes,
        wind_kmh: weather.windKmh,
        weather_code: weather.weatherCode,
      });
      if (error && error.code !== "23505") {
        console.error("Could not record current weather", { code: error.code });
        return { weather, saved: false };
      }
      return { weather, saved: true };
    } catch {
      // An outage in one weather area must not hide the others or the plant dashboard.
      return { weather: null, saved: false };
    }
  }));

  return (
    <details className="group mt-5 rounded-2xl border border-[#d7dec0] bg-white/90 text-stone-900 shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 marker:hidden sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <strong className="block text-base text-[#4a2c14]">🌤️ {heading}</strong>
          <span className="mt-1 block text-sm text-stone-600">
            {areas.length ? results.map((result, index) => result.weather ? areas[index].name + ": " + Math.round(result.weather.temperatureC) + "°C · " + describeWeather(result.weather.weatherCode) : areas[index].name + ": unavailable").join(" · ") : "Add a weather area to see local conditions"}
          </span>
        </span>
        <span className="shrink-0 text-xs font-bold text-[#455411] group-open:hidden">Details ▾</span>
        <span className="hidden shrink-0 text-xs font-bold text-[#455411] group-open:block">Hide ▴</span>
      </summary>
      <div className="border-t border-[#d7dec0] px-4 pb-5 pt-4 sm:px-5">
        {areas.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {areas.map((area, index) => (
              <WeatherCard key={area.id} area={area}
                weather={results[index].weather} saved={results[index].saved} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-stone-700">
            Add a garden area under{" "}
            <Link href="/#weather-areas" className="font-semibold text-[#455411] underline">Weather areas</Link>
            {" "}to see the weather here.
          </p>
        )}
        {areas.length > 0 && (
          <p className="mt-3 text-xs leading-relaxed text-stone-600">
            Weather and rainfall are regional model estimates, not readings from your garden.
            Source: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="font-medium underline">Open-Meteo</a>.
          </p>
        )}
      </div>
    </details>
  );
}
