export const GARDEN_GAMES = [
  { id: "seeds", name: "Breakfast Rush", animal: "🐦", time: "dawn", description: "Catch seeds, not pebbles." },
  { id: "butterflies", name: "Butterfly Trails", animal: "🦋", time: "day", description: "Visit flowers and gather nectar." },
  { id: "bunny", name: "Bunny Hop", animal: "🐰", time: "dusk", description: "Hop over stones to reach carrots." },
  { id: "fireflies", name: "Firefly Catch", animal: "🦉", time: "night", description: "Find the glowing fireflies." },
] as const;
export type GardenGameId = (typeof GARDEN_GAMES)[number]["id"];
export type GardenGameMode = "cozy" | "arcade";
export type GardenGameRecord = {
  game_id: GardenGameId;
  mode: GardenGameMode;
  best_score: number;
  daily_best_score: number;
  daily_date: string;
  plays: number;
};
export function isGardenGameId(value: unknown): value is GardenGameId {
  return typeof value === "string" && GARDEN_GAMES.some(game => game.id === value);
}
export function isGardenGameMode(value: unknown): value is GardenGameMode {
  return value === "cozy" || value === "arcade";
}
export function gameForHour(hour: number): GardenGameId {
  if (hour >= 5 && hour < 11) return "seeds";
  if (hour >= 11 && hour < 17) return "butterflies";
  if (hour >= 17 && hour < 20) return "bunny";
  return "fireflies";
}
export function gardenDate(date: Date, timezone?: string | null): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || undefined, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    const get = (part: string) => parts.find(p => p.type === part)?.value ?? "";
    return get("year") + "-" + get("month") + "-" + get("day");
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
