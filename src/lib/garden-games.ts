import type { GardenAnimal } from "./farm-scene";

export const GARDEN_GAMES = [
  { id: "seeds", kind: "bird", name: "Breakfast Rush", animal: "🐦", time: "dawn", description: "Catch falling seeds. Leave the pebbles." },
  { id: "butterflies", kind: "butterfly", name: "Butterfly Trails", animal: "🦋", time: "day", description: "Visit the glowing flowers to gather nectar." },
  { id: "bunny", kind: "rabbit", name: "Bunny Hop", animal: "🐰", time: "dusk", description: "Tap to jump over stones. Stay low to collect carrots." },
  { id: "fireflies", kind: "owl", name: "Firefly Catch", animal: "🦉", time: "night", description: "Help the owl spot hidden fireflies." },
  { id: "rooster", kind: "rooster", name: "Morning Chorus", animal: "🐓", time: "dawn", description: "Time a crow when the sunrise ring glows gold." },
  { id: "fox", kind: "fox", name: "Berry Hide-and-Seek", animal: "🦊", time: "night", description: "Remember which bush hides the berry." },
  { id: "duck", kind: "duck", name: "Pond Colors", animal: "🦆", time: "day", description: "Tap the lily pad matching the pond's color." },
  { id: "frog", kind: "frog", name: "Lily Pad Steps", animal: "🐸", time: "dusk", description: "Help the frog cross pads in the correct order." },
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
export function gameForAnimal(animal: GardenAnimal): GardenGameId {
  return GARDEN_GAMES.find(game => game.kind === animal)!.id;
}
export function animalForGame(game: GardenGameId): GardenAnimal {
  return GARDEN_GAMES.find(item => item.id === game)!.kind;
}
export function gameForHour(hour: number): GardenGameId {
  if (hour >= 5 && hour < 8) return "rooster";
  if (hour >= 8 && hour < 11) return "seeds";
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
