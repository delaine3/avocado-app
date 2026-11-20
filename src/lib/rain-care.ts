import type { RainEvent } from "./weather";

/** A stable UTC database key for one estimated rain-watering log per local calendar day. */
export function rainCareEventKey(localDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
    throw new Error("Invalid local weather date");
  }
  return localDate + "T00:00:00.001Z";
}

/** Consolidate hourly rain episodes into one care entry per plant per day. */
export function dailyRainCareEvents(events: RainEvent[]): RainEvent[] {
  const days = new Map<string, RainEvent>();
  for (const event of events) {
    const existing = days.get(event.localDate);
    if (existing) {
      existing.hours += event.hours;
      existing.rainMm = Math.round((existing.rainMm + event.rainMm) * 1000) / 1000;
    } else {
      days.set(event.localDate, { ...event });
    }
  }
  return [...days.values()];
}
