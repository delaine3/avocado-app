export type CareGroup = "all" | "soil" | "water";

export type BulkPlant = {
  id: number;
  name: string;
  in_soil: boolean;
  location: string | null;
  stage: string | null;
  plant_status: string | null;
};

export const bulkActions: Record<CareGroup, { value: string; label: string }[]> = {
  all: [
    { value: "general_update", label: "General update" },
    { value: "leaf_growth", label: "Leaf growth" },
    { value: "moved_location", label: "Moved location" },
    { value: "sunlight_adjusted", label: "Sunlight adjusted" },
  ],
  soil: [
    { value: "watered", label: "Watered" },
    { value: "leaf_growth", label: "Leaf growth" },
    { value: "stem_growth", label: "Stem growth" },
    { value: "fertilized", label: "Fertilized" },
    { value: "pruned", label: "Pruned" },
    { value: "pest_check", label: "Pest check" },
    { value: "mulched", label: "Mulched" },
    { value: "weather_note", label: "Weather note" },
    { value: "general_update", label: "General update" },
  ],
  water: [
    { value: "water_change", label: "Water change" },
    { value: "root_growth", label: "Root growth" },
    { value: "seed_crack", label: "Seed crack" },
    { value: "stem_growth", label: "Stem growth" },
    { value: "leaf_growth", label: "Leaf growth" },
    { value: "general_update", label: "General update" },
  ],
};

export function isCareGroup(value: string): value is CareGroup {
  return value === "all" || value === "soil" || value === "water";
}

export function isActivePlant(plant: BulkPlant): boolean {
  return plant.plant_status === "active" || !plant.plant_status;
}

export function inCareGroup(plant: BulkPlant, group: CareGroup): boolean {
  return group === "all" || plant.in_soil === (group === "soil");
}

export function groupPlants(plants: BulkPlant[], group: CareGroup, includeInactive: boolean): BulkPlant[] {
  return plants.filter(plant => inCareGroup(plant, group) && (includeInactive || isActivePlant(plant)));
}

export function searchBulkPlants(plants: BulkPlant[], query: string): BulkPlant[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return plants.filter(plant => {
    const searchable = [plant.name, plant.location, plant.stage?.replaceAll("_", " "), plant.in_soil ? "soil" : "water", plant.plant_status]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every(word => searchable.includes(word));
  });
}

// Changing the visible set must never affect selections outside that set.
export function setVisibleSelection(selected: Set<number>, visible: BulkPlant[], checked: boolean): Set<number> {
  const next = new Set(selected);
  for (const plant of visible) {
    if (checked) next.add(plant.id);
    else next.delete(plant.id);
  }
  return next;
}

export function parseBulkPlantIds(raw: unknown): number[] | null {
  if (typeof raw !== "string") return null;
  try {
    const ids: unknown = JSON.parse(raw);
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 5000 ||
        !ids.every(id => typeof id === "number" && Number.isSafeInteger(id) && id > 0)) return null;
    return [...new Set(ids)] as number[];
  } catch {
    return null;
  }
}

export function isValidBulkDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
