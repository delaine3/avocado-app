import type { SupabaseClient } from "@supabase/supabase-js";

export async function validateWeatherArea(
  supabase: SupabaseClient,
  userId: string,
  exposed: boolean,
  rawAreaId: FormDataEntryValue | null,
): Promise<{ id: number | null; error: string | null }> {
  if (!exposed) return { id: null, error: null };
  const raw = String(rawAreaId ?? "");
  let id = raw.trim() ? Number(raw) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) {
    const { data: fallback, error: fallbackError } = await supabase.from("weather_locations")
      .select("id").eq("user_id", userId).eq("is_default", true).eq("is_active", true).maybeSingle();
    if (fallbackError) return { id: null, error: "Could not load the default weather area." };
    id = fallback?.id ?? NaN;
  }
  if (!Number.isSafeInteger(id) || id < 1) {
    return { id: null, error: "Select a saved weather area for this outdoor plant." };
  }
  const { data, error } = await supabase.from("weather_locations")
    .select("id").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error || !data) {
    return { id: null, error: "That weather area is unavailable. Refresh and select one you own." };
  }
  return { id, error: null };
}
