/**
 * Open-Meteo current conditions are regional weather-model estimates.
 * Precipitation/rain refers to the preceding model interval, not today's total.
 */
export type CurrentWeather = {
  observedAt: string;
  observedAtUtc: string | null;
  timezoneAbbreviation: string | null;
  timezone: string | null;
  timezone: string | null;
  temperatureC: number;
  feelsLikeC: number | null;
  humidityPercent: number | null;
  recentRainMm: number | null;
  intervalMinutes: number | null;
  windKmh: number | null;
  weatherCode: number | null;
  isDay: boolean | null;
};

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function parseCurrentWeather(value: unknown): CurrentWeather {
  if (!value || typeof value !== "object") {
    throw new Error("Weather response is unavailable");
  }
  const data = value as Record<string, unknown>;
  if (!data.current || typeof data.current !== "object") {
    throw new Error("Current weather conditions are unavailable");
  }
  const current = data.current as Record<string, unknown>;
  const temperatureC = numberOrNull(current.temperature_2m);
  const observedAt = current.time;
  if (temperatureC === null ||
      typeof observedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(observedAt)) {
    throw new Error("Incomplete current weather data");
  }

  const offsetSeconds = numberOrNull(data.utc_offset_seconds);
  // Open-Meteo's current.time is local to the queried area. Convert using its explicit offset.
  // Without an offset we can display a reading but do not persist an ambiguous timestamp.
  const observedAtUtc = offsetSeconds === null
    ? null
    : new Date(Date.parse(observedAt + "Z") - offsetSeconds * 1000).toISOString();
  const interval = numberOrNull(current.interval);
  const rain = numberOrNull(current.rain);
  return {
    observedAt,
    observedAtUtc,
    timezoneAbbreviation:
      typeof data.timezone_abbreviation === "string" ? data.timezone_abbreviation : null,
    timezone: typeof data.timezone === "string" ? data.timezone : null,
    timezone: typeof data.timezone === "string" ? data.timezone : null,
    temperatureC,
    feelsLikeC: numberOrNull(current.apparent_temperature),
    humidityPercent: numberOrNull(current.relative_humidity_2m),
    recentRainMm: rain === null ? null : Math.max(0, rain),
    intervalMinutes: interval !== null && interval > 0 ? interval / 60 : null,
    windKmh: numberOrNull(current.wind_speed_10m),
    weatherCode: numberOrNull(current.weather_code),
    isDay: current.is_day === 1 ? true : current.is_day === 0 ? false : null,
  };
}

export async function fetchCurrentWeather(
  latitude: number,
  longitude: number,
): Promise<CurrentWeather> {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error("Invalid weather coordinates");
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,rain,weather_code,wind_speed_10m,is_day",
  );
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("precipitation_unit", "mm");
  url.searchParams.set("forecast_days", "1");

  // Explicit cache prevents a new upstream request for every page view.
  // Weather refreshes after at most ~15 minutes when the page is requested again.
  const response = await fetch(url.toString(), {
    next: { revalidate: 900 },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Current weather provider is unavailable");
  return parseCurrentWeather(await response.json() as unknown);
}
