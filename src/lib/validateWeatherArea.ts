import type { SupabaseClient } from "@supabase/supabase-js";

export async function validateWeatherArea(
  supabase: SupabaseClient,
  userId: string,
  exposed: boolean,
  rawAreaId: FormDataEntryValue | null,
): Promise<{ id: number | null; error: string | null }> {
  if (!exposed) return { id: null, error: null };
  const raw = String(rawAreaId ?? "");
  const id = raw.trim() ? Number(raw) : NaN;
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
