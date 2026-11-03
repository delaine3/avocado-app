
/** Regional model estimates, not rain-gauge or soil measurements. */
export type WeatherDay = {
  date: string; rainMm: number; maxTempC: number;
  maxWindGustKmh: number | null; weatherCode: number | null;
};
export type WeatherReport = { today: string; days: WeatherDay[] };
const numeric = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export async function fetchWeatherReport(latitude: number, longitude: number): Promise<WeatherReport> {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) throw new Error("Invalid weather coordinates");
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("daily", "precipitation_sum,temperature_2m_max,wind_gusts_10m_max,weather_code");
  url.searchParams.set("past_days", "3");
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("timezone", "auto");
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error("Open-Meteo error: " + res.status);
  const raw = await res.json() as Record<string, unknown>;
  const daily = raw.daily as Record<string, unknown> | undefined;
  if (!daily || !Array.isArray(daily.time) ||
      !Array.isArray(daily.precipitation_sum) || !Array.isArray(daily.temperature_2m_max))
    throw new Error("Invalid weather response");
  const offset = numeric(raw.utc_offset_seconds);
  if (offset === null) throw new Error("Missing weather timezone");
  const today = new Date(Date.now() + offset * 1000).toISOString().slice(0,10);
  const days: WeatherDay[] = [];
  for (let i = 0; i < daily.time.length; i++) {
    const date = daily.time[i], rain = numeric(daily.precipitation_sum[i]), heat = numeric(daily.temperature_2m_max[i]);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || rain === null || heat === null) continue;
    days.push({ date, rainMm: Math.max(0,rain), maxTempC: heat,
      maxWindGustKmh: Array.isArray(daily.wind_gusts_10m_max) ? numeric(daily.wind_gusts_10m_max[i]) : null,
      weatherCode: Array.isArray(daily.weather_code) ? numeric(daily.weather_code[i]) : null });
  }
  if (!days.length) throw new Error("Empty weather data");
  return { today, days };
}
/** Gardening triggers only, not official emergency warnings. */
export function weatherRisks(day: WeatherDay): string[] {
  const warnings: string[] = [];
  if (day.maxTempC >= 36) warnings.push("Very hot: " + day.maxTempC.toFixed(1) + "°C");
  if (day.rainMm >= 40) warnings.push("Heavy rain: " + day.rainMm.toFixed(1) + " mm");
  if (day.maxWindGustKmh !== null && day.maxWindGustKmh >= 70)
    warnings.push("Strong wind gusts: " + Math.round(day.maxWindGustKmh) + " km/h");
  if (day.weatherCode !== null && day.weatherCode >= 95 && day.weatherCode <= 99)
    warnings.push("Thunderstorms possible");
  return warnings;
}
