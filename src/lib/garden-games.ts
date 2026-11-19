import type { GardenAnimal } from "./farm-scene";

export const GARDEN_GAMES = [
  { id: "seeds", kind: "bird", name: "Breakfast Rush", animal: "🐦", time: "dawn", description: "Tap a seed's lane when it reaches the basket zone. Avoid stones.", example: "🌰 → 🧺  +1" },
  { id: "butterflies", kind: "butterfly", name: "Butterfly Trails", animal: "🦋", time: "day", description: "Tap the butterfly before it moves to another spot.", example: "🦋 → tap" },
  { id: "bunny", kind: "rabbit", name: "Bunny Hop", animal: "🐰", time: "dusk", description: "Tap to jump over rocks. Stay down to collect carrots.", example: "🪨 jump · 🥕 stay down" },
  { id: "fireflies", kind: "owl", name: "Firefly Catch", animal: "🦉", time: "night", description: "Tap the glowing firefly before it moves.", example: "✨ → tap" },
  { id: "rooster", kind: "rooster", name: "Morning Chorus", animal: "🐓", time: "dawn", description: "Tap when the ring around the rooster turns gold.", example: "🟡 ring → tap" },
  { id: "fox", kind: "fox", name: "Berry Hide-and-Seek", animal: "🦊", time: "night", description: "Watch where the berry appears. Tap that bush after it hides.", example: "🍓 → 🌳 → remember" },
  { id: "duck", kind: "duck", name: "Pond Colors", animal: "🦆", time: "day", description: "Match the color shown above the lily pads.", example: "🔵 → blue pad" },
  { id: "frog", kind: "frog", name: "Lily Pad Steps", animal: "🐸", time: "dusk", description: "Memorize the numbered pads, then tap them in that order.", example: "1 → 2 → 3" },
] as const;
export type GardenGameId = (typeof GARDEN_GAMES)[number]["id"];
export type GardenGameMode = "arcade";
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
  return value === "arcade";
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


// Arcade rewards are earned from improved personal bests, not repeated plays.
// The point score itself is unlimited; only XP per game is capped to discourage grinding.
export const ARCADE_SECONDS = 35;
export const ARCADE_MISSES = 5;
export const ARCADE_XP_PER_POINT = 4;
export const ARCADE_XP_SCORE_LIMIT = 25;
export function arcadeXpForScore(score: number): number {
  return Math.min(Math.max(0, Math.floor(score)), ARCADE_XP_SCORE_LIMIT) * ARCADE_XP_PER_POINT;
}
export function arcadeXpFromRecords(records: Pick<GardenGameRecord, "game_id" | "mode" | "best_score">[]): number {
  return GARDEN_GAMES.reduce((total, game) => {
    const best = Math.max(0, ...records.filter(record => record.game_id === game.id && record.mode === "arcade")
      .map(record => record.best_score));
    return total + arcadeXpForScore(best);
  }, 0);
}
export function arcadeMedal(score: number): "Gold" | "Silver" | "Bronze" | "Keep going" {
  if (score >= 12) return "Gold";
  if (score >= 7) return "Silver";
  if (score >= 3) return "Bronze";
  return "Keep going";
}
export const GARDEN_DECORATIONS = [
  { xp: 40, name: "Wildflowers", description: "Colorful blooms for your garden" },
  { xp: 120, name: "Butterfly corner", description: "A new butterfly to visit your garden" },
  { xp: 240, name: "Golden avocado", description: "A special golden avocado decoration" },
] as const;
