"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Day = {
  weather_date: string; rainfall_mm: number; max_temp_c: number; min_temp_c: number | null;
  max_wind_gust_kmh: number | null; weather_code: number | null;
};
type Sample = {
  observed_at: string; temperature_c: number; feels_like_c: number | null;
  humidity_percent: number | null; recent_rain_mm: number | null;
  wind_kmh: number | null; weather_code: number | null;
};
const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function symbol(code: number | null): string {
  if (code === null) return "🌡️";
  if (code === 0) return "☀️";
  if (code <= 3) return "⛅";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 95) return "⛈️";
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return "❄️";
  if (code >= 51 && code <= 57) return "🌦️";
  if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return "🌧️";
  return "🌤️";
}
function description(code: number | null): string {
  if (code === null) return "Conditions unavailable";
  if (code === 0) return "Clear";
  if (code <= 3) return "Cloudy or partly cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 95) return "Thunderstorms";
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return "Snow";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return "Rain";
  return "Mixed conditions";
}
function moveMonth(month: string, offset: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}
export default function WeatherHistoryCalendar({ month, locationId, days, samples }: {
  month: string; locationId: number; days: Day[]; samples: Sample[];
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const numberOfDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const daysByDate = useMemo(() => new Map(days.map(day => [day.weather_date, day])), [days]);
  // Open-Meteo's saved current readings use UTC. Grouping by the area's timezone
  // would require storing the timezone alongside the readings. Daily summaries
  // are keyed by the area's local calendar date and take precedence.
  const samplesByDate = useMemo(() => {
    const result = new Map<string, Sample[]>();
    for (const sample of samples) {
      const date = sample.observed_at.slice(0, 10);
      result.set(date, [...(result.get(date) ?? []), sample]);
    }
    return result;
  }, [samples]);
  const activeDate = selectedDate ?? days.at(-1)?.weather_date ?? null;
  const activeDay = activeDate ? daysByDate.get(activeDate) : null;
  const activeSamples = activeDate ? samplesByDate.get(activeDate) ?? [] : [];
  const cells = Array.from({ length: firstWeekday + numberOfDays }, (_, index) => index - firstWeekday + 1);
  return (
    <section className="mt-5 rounded-2xl border border-[#d7dec0] bg-white/95 p-4 text-stone-900 sm:p-6">
      <h2 className="text-xl font-bold">🗓️ Weather calendar</h2>
      <p className="mt-1 text-xs text-stone-600">Tap a day for daily conditions and saved readings. Today is incomplete until tomorrow.</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Link className="rounded-lg border px-3 py-2 text-sm font-semibold" href={`/weather?location=${locationId}&month=${moveMonth(month, -1)}`}>← Previous</Link>
        <strong className="text-center">{new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
        <Link className="rounded-lg border px-3 py-2 text-sm font-semibold" href={`/weather?location=${locationId}&month=${moveMonth(month, 1)}`}>Next →</Link>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs sm:gap-2">
        {names.map(name => <strong key={name} className="py-2">{name}</strong>)}
        {cells.map((dayNumber, index) => {
          if (dayNumber < 1) return <span key={`blank-${index}`} />;
          const date = month + "-" + String(dayNumber).padStart(2, "0");
          const daily = daysByDate.get(date);
          const observations = samplesByDate.get(date) ?? [];
          const latest = observations.at(-1);
          const code = daily?.weather_code ?? latest?.weather_code ?? null;
          const hasRecord = !!daily || observations.length > 0;
          return <button key={date} type="button" onClick={() => setSelectedDate(date)}
            aria-label={date + (hasRecord ? " " + description(code) : " no recorded weather")}
            aria-pressed={activeDate === date}
            className={`flex min-h-16 flex-col items-center justify-center rounded-lg border p-1 sm:min-h-20 ${activeDate === date ? "border-[#455411] bg-[#e4edce] ring-2 ring-[#455411]" : "border-stone-200 bg-[#f8faf3]"}`}>
            <span className="text-xs font-semibold">{dayNumber}</span>
            <span className="text-xl" aria-hidden="true">{hasRecord ? symbol(code) : "·"}</span>
            {daily && <span className="text-[10px] font-medium">{Math.round(daily.max_temp_c)}°</span>}
            {!daily && latest && <span className="text-[10px] font-medium">{Math.round(latest.temperature_c)}°*</span>}
          </button>;
        })}
      </div>
      <div className="mt-4 rounded-xl bg-[#f1f6e7] p-4" aria-live="polite">
        <h3 className="font-bold">{activeDate ?? "Select a date"} {activeDay && symbol(activeDay.weather_code)}</h3>
        {activeDay ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-stone-600">Conditions</dt><dd className="font-semibold">{description(activeDay.weather_code)}</dd></div>
            <div><dt className="text-stone-600">Rainfall</dt><dd className="font-semibold">{Number(activeDay.rainfall_mm).toFixed(1)} mm</dd></div>
            <div><dt className="text-stone-600">High / low</dt><dd className="font-semibold">{Number(activeDay.max_temp_c).toFixed(1)}° / {activeDay.min_temp_c === null ? "n/a" : Number(activeDay.min_temp_c).toFixed(1) + "°C"}</dd></div>
            <div><dt className="text-stone-600">Peak gust</dt><dd className="font-semibold">{activeDay.max_wind_gust_kmh === null ? "n/a" : Number(activeDay.max_wind_gust_kmh).toFixed(0) + " km/h"}</dd></div>
          </dl>
        ) : <p className="mt-2 text-sm">{activeSamples.length ? "Only individual saved readings are available for this day." : "No weather record for this day yet."}</p>}
        {activeSamples.length > 0 && <div className="mt-4">
          <h4 className="text-sm font-bold">Saved readings ({activeSamples.length})</h4>
          <p className="text-xs text-stone-600">Times shown in UTC. These are snapshots saved when AvoLog was opened, not continuous measurements.</p>
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-xs">
            {activeSamples.map(sample => <li key={sample.observed_at} className="rounded-lg bg-white p-2">
              <strong>{sample.observed_at.slice(11, 16)} UTC · {symbol(sample.weather_code)} {Number(sample.temperature_c).toFixed(1)}°C</strong>
              <span className="block">Feels like {sample.feels_like_c == null ? "n/a" : Number(sample.feels_like_c).toFixed(1) + "°C"} · Humidity {sample.humidity_percent ?? "n/a"}% · Wind {sample.wind_kmh ?? "n/a"} km/h · Recent rain {sample.recent_rain_mm ?? "n/a"} mm</span>
            </li>)}
          </ul>
        </div>}
      </div>
      <p className="mt-3 text-xs text-stone-600">* Temperature from a saved snapshot, not a daily maximum. All conditions are regional model estimates.</p>
    </section>
  );
}
