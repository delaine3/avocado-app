/**
 * Garden presentation is illustrative. Weather comes from the saved area's
 * current Open-Meteo estimate; time is evaluated in that area's timezone.
 * Neither plants nor animals are predictions of real-life conditions.
 */
export type GardenTime = "dawn" | "day" | "dusk" | "night";
export type GardenWeather = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "unknown";

export function gardenTime(hour: number): GardenTime {
  if (!Number.isFinite(hour)) return "day";
  const h = ((Math.trunc(hour) % 24) + 24) % 24;
  if (h < 5 || h >= 20) return "night";
  if (h < 8) return "dawn";
  if (h < 17) return "day";
  return "dusk";
}

export function gardenHour(now: Date, timezone: string | null | undefined): number {
  if (timezone) {
    try {
      const value = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit", hourCycle: "h23", timeZone: timezone,
      }).format(now);
      const hour = Number(value);
      if (Number.isFinite(hour) && hour >= 0 && hour < 24) return hour;
    } catch {
      // If the location timezone is invalid, use the browser's timezone.
    }
  }
  return now.getHours();
}

export function gardenWeather(
  code: number | null | undefined,
  recentRainMm: number | null | undefined,
): GardenWeather {
  if (code !== null && code !== undefined && Number.isFinite(code)) {
    if (code >= 95 && code <= 99) return "storm";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
    if (code === 45 || code === 48) return "fog";
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  }
  if (typeof recentRainMm === "number" && Number.isFinite(recentRainMm) && recentRainMm >= 0.1) return "rain";
  if (code === null || code === undefined || !Number.isFinite(code)) return "unknown";
  if (code === 0 || code === 1) return "clear";
  return "cloudy";
}

export type GardenAnimal = "bird" | "butterfly" | "rooster" | "rabbit" | "owl" | "fox" | "duck" | "frog";
export type GardenVisitor = { kind: GardenAnimal; name: string };

/**
 * Wildlife is illustrative, not a claim that these species were observed.
 * At least one visitor always appears; the scene never contains worms.
 */
export function gardenAnimals(time: GardenTime, weather: GardenWeather): GardenVisitor[] {
  if (weather === "rain" || weather === "storm") {
    return time === "night"
      ? [{ kind: "owl", name: "Owl" }, { kind: "frog", name: "Frog" }]
      : [{ kind: "duck", name: "Duck" }, { kind: "bird", name: "Bird" }];
  }
  switch (time) {
    case "dawn": return [{ kind: "rooster", name: "Rooster" }, { kind: "bird", name: "Bird" }];
    case "day": return [{ kind: "bird", name: "Bird" }, { kind: "butterfly", name: "Butterfly" }];
    case "dusk": return [{ kind: "rabbit", name: "Rabbit" }, { kind: "butterfly", name: "Butterfly" }];
    case "night": return [{ kind: "owl", name: "Owl" }, { kind: "fox", name: "Fox" }];
  }
}

export function gardenWeatherLabel(weather: GardenWeather): string {
  switch (weather) {
    case "clear": return "Sunny";
    case "cloudy": return "Cloudy";
    case "rain": return "Rainy";
    case "storm": return "Thunderstorms";
    case "snow": return "Snowy";
    case "fog": return "Foggy";
    case "unknown": return "Weather unavailable";
  }
}
