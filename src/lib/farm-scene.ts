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

export function gardenAnimals(time: GardenTime, weather: GardenWeather): { emoji: string; name: string }[] {
  if (weather === "rain" || weather === "storm") return time === "night"
    ? [{ emoji: "🦉", name: "Owl" }, { emoji: "🐸", name: "Frog" }]
    : [{ emoji: "🦆", name: "Duck" }, { emoji: "🐦", name: "Bird" }];
  switch (time) {
    case "dawn": return [{ emoji: "🐓", name: "Rooster" }, { emoji: "🐦", name: "Bird" }];
    case "day": return [{ emoji: "🐦", name: "Bird" }, { emoji: "🦋", name: "Butterfly" }];
    case "dusk": return [{ emoji: "🐇", name: "Rabbit" }, { emoji: "🐦", name: "Bird" }];
    case "night": return [{ emoji: "🦉", name: "Owl" }, { emoji: "🦊", name: "Fox" }];
  }
}
