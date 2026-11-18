/** Open-Meteo regional model estimates, not physical weather station readings. */
export type WeatherDay = {
  date: string;
  rainMm: number;
  maxTempC: number;
  minTempC: number | null;
  maxWindGustKmh: number | null;
  weatherCode: number | null;
};
export type RainEvent = {
  // An hourly weather-model estimate, not a rain-gauge observation.
  startAt: string; localDate: string; localTime: string;
  hours: number; rainMm: number;
};
export type WeatherReport = { today: string; days: WeatherDay[]; rainEvents: RainEvent[] };

/** Group consecutive rainy hours into distinct, idempotently identifiable episodes. */
export function groupRainEvents(
  hourly: { time: string[]; precipitation: (number | null)[] },
  utcOffsetSeconds: number,
  today: string,
): RainEvent[] {
  const events: RainEvent[] = [];
  let lastRainHour: number | null = null;
  for (let i = 0; i < hourly.time.length; i++) {
    const time = hourly.time[i];
    const mm = hourly.precipitation[i];
    if (typeof time !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time) ||
        time.slice(0, 10) >= today || typeof mm !== "number" || !Number.isFinite(mm) || mm < 0.1) {
      lastRainHour = null;
      continue;
    }
    const localMillis = Date.parse(time + ":00Z");
    if (!Number.isFinite(localMillis)) { lastRainHour = null; continue; }
    const previous = events[events.length - 1];
    if (previous && lastRainHour !== null && localMillis - lastRainHour === 3600000) {
      previous.hours++;
      previous.rainMm = Math.round((previous.rainMm + mm) * 1000) / 1000;
    } else {
      events.push({
        startAt: new Date(localMillis - utcOffsetSeconds * 1000).toISOString(),
        localDate: time.slice(0, 10), localTime: time.slice(11, 16),
        hours: 1, rainMm: mm,
      });
    }
    lastRainHour = localMillis;
  }
  return events;
}

const numberOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export async function fetchWeatherReport(latitude: number, longitude: number): Promise<WeatherReport> {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error("Invalid weather coordinates");
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("daily", "precipitation_sum,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max,weather_code");
  url.searchParams.set("hourly", "precipitation");
  // Repair gaps after temporary cron or provider outages, while keeping only completed days.
  url.searchParams.set("past_days", "30");
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url.toString(), { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Weather provider failed: " + response.status);
  const raw: unknown = await response.json();
  if (!raw || typeof raw !== "object") throw new Error("Invalid weather response");
  const data = raw as Record<string, unknown>;
  const daily = data.daily as Record<string, unknown> | undefined;
  if (!daily || !Array.isArray(daily.time) ||
      !Array.isArray(daily.precipitation_sum) || !Array.isArray(daily.temperature_2m_max)) {
    throw new Error("Incomplete weather response");
  }
  const offset = numberOrNull(data.utc_offset_seconds);
  if (offset === null) throw new Error("Weather timezone unavailable");
  const today = new Date(Date.now() + offset * 1000).toISOString().slice(0, 10);
  const days: WeatherDay[] = [];
  for (let i = 0; i < daily.time.length; i++) {
    const date = daily.time[i];
    const rain = numberOrNull(daily.precipitation_sum[i]);
    const heat = numberOrNull(daily.temperature_2m_max[i]);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        rain === null || heat === null) continue;
    days.push({
      date,
      rainMm: Math.max(0, rain),
      maxTempC: heat,
      minTempC: Array.isArray(daily.temperature_2m_min)
        ? numberOrNull(daily.temperature_2m_min[i]) : null,
      maxWindGustKmh: Array.isArray(daily.wind_gusts_10m_max)
        ? numberOrNull(daily.wind_gusts_10m_max[i]) : null,
      weatherCode: Array.isArray(daily.weather_code)
        ? numberOrNull(daily.weather_code[i]) : null,
    });
  }
  if (!days.length) throw new Error("Weather provider returned no daily data");
  const hourly = data.hourly as Record<string, unknown> | undefined;
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.precipitation)) {
    throw new Error("Weather provider returned no hourly precipitation");
  }
  const rainEvents = groupRainEvents(
    { time: hourly.time as string[], precipitation: hourly.precipitation as (number | null)[] },
    offset, today,
  );
  return { today, days, rainEvents };
}

export function describeWeather(code: number | null): string {
  if (code === null) return "Unspecified conditions";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "Rain or showers";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return "Snow";
  if (code >= 95 && code <= 99) return "Thunderstorms";
  return "Mixed conditions";
}

/** Local gardening advisory thresholds, not government weather alerts. */
export function weatherRisks(day: WeatherDay): string[] {
  const warnings: string[] = [];
  if (day.maxTempC >= 36) warnings.push("Extreme heat: " + day.maxTempC.toFixed(1) + "°C");
  if (day.rainMm >= 40) warnings.push("Heavy precipitation: " + day.rainMm.toFixed(1) + " mm");
  if (day.maxWindGustKmh !== null && day.maxWindGustKmh >= 70)
    warnings.push("Strong gusts: " + Math.round(day.maxWindGustKmh) + " km/h");
  if (day.weatherCode !== null && day.weatherCode >= 95 && day.weatherCode <= 99)
    warnings.push("Thunderstorms possible");
  return warnings;
}
