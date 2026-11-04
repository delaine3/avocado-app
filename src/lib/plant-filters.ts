import type { SupabaseClient } from "@supabase/supabase-js";

export type PlantFilters = {
  q: string; searchBy: "name" | "location";
  sort: "newest" | "oldest" | "name_asc" | "name_desc" | "updated";
  health: string; status: string; inSoil: "" | "soil" | "water";
  stage: string; visibility: "" | "private" | "public";
  weather: "" | "outdoor" | "untracked"; weatherArea: number | null;
};

const healthOptions = ["healthy", "struggling", "recovering", "dead"];
const statusOptions = ["active", "gifted", "archived"];
const stages = ["dormant", "cracked", "rooting", "stem_emerging", "leafing", "potted", "outdoor", "established"];
const sorts = ["newest", "oldest", "name_asc", "name_desc", "updated"] as const;

export function getPlantFilters(input: Record<string, string | undefined>): PlantFilters {
  const valid = (value: string | undefined, options: readonly string[]) =>
    value && options.includes(value) ? value : "";
  const rawSoil = input.in_soil;
  const inSoil = rawSoil === "soil" || rawSoil === "true" ? "soil" :
    rawSoil === "water" || rawSoil === "false" ? "water" : "";
  const rawArea = Number(input.weather_area);
  return {
    q: (input.q ?? "").trim().slice(0, 80),
    searchBy: input.search_by === "location" ? "location" : "name",
    sort: (valid(input.sort, sorts) || "newest") as PlantFilters["sort"],
    health: valid(input.health, healthOptions),
    status: valid(input.status, statusOptions),
    inSoil,
    stage: valid(input.stage, stages),
    visibility: (valid(input.visibility, ["private", "public"])) as PlantFilters["visibility"],
    weather: (valid(input.weather, ["outdoor", "untracked"])) as PlantFilters["weather"],
    weatherArea: input.weather_area && Number.isSafeInteger(rawArea) && rawArea > 0 ? rawArea : null,
  };
}

export function buildPlantQuery(supabase: SupabaseClient, userId: string, f: PlantFilters) {
  let query = supabase.from("plants").select("*", { count: "exact" }).eq("user_id", userId);
  if (f.q) {
    // Wildcards are escaped, so a name search cannot turn into an unintended full-table query.
    const pattern = "%" + f.q.replace(/[\\%_]/g, "\\$&") + "%";
    query = query.ilike(f.searchBy, pattern);
  }
  if (f.health) query = query.eq("health_status", f.health);
  if (f.status) query = query.eq("plant_status", f.status);
  if (f.inSoil) query = query.eq("in_soil", f.inSoil === "soil");
  if (f.stage) query = query.eq("stage", f.stage);
  if (f.visibility) query = query.eq("is_private", f.visibility === "private");
  if (f.weather) query = query.eq("weather_exposed", f.weather === "outdoor");
  if (f.weatherArea) query = query.eq("weather_location_id", f.weatherArea);
  if (f.sort === "name_asc") return query.order("name", { ascending: true }).order("id");
  if (f.sort === "name_desc") return query.order("name", { ascending: false }).order("id");
  if (f.sort === "oldest") return query.order("created_at", { ascending: true }).order("id");
  if (f.sort === "updated") return query.order("updated_at", { ascending: false }).order("id");
  return query.order("created_at", { ascending: false }).order("id", { ascending: false });
}
