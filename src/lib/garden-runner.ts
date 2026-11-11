/** A runner obstacle is resolved exactly once, as it reaches the rabbit. */
export type RunnerItem = "good" | "bad";
export type BunnyOutcome = "carrot" | "avoided" | "hit" | "missed";

export function resolveBunnyCollision(
  kind: RunnerItem,
  jumping: boolean,
): { outcome: BunnyOutcome; points: number; hit: boolean } {
  if (kind === "good") {
    return jumping
      ? { outcome: "missed", points: 0, hit: false }
      : { outcome: "carrot", points: 1, hit: false };
  }
  return jumping
    ? { outcome: "avoided", points: 1, hit: false }
    : { outcome: "hit", points: 0, hit: true };
}
