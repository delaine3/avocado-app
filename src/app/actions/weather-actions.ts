
"use server";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../lib/supabase-server";
export type WeatherActionState = { ok: boolean; message: string } | null;

export async function saveWeatherSettings(_previous: WeatherActionState, formData: FormData): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok:false, message:"Sign in to save your garden location." };
  const rawLat = String(formData.get("latitude") ?? "").trim();
  const rawLon = String(formData.get("longitude") ?? "").trim();
  if (!rawLat || !rawLon) return { ok:false, message:"Enter coordinates or detect your location." };
  const latitude = Number(rawLat), longitude = Number(rawLon);
  if (!Number.isFinite(latitude) || Math.abs(latitude)>90 ||
      !Number.isFinite(longitude) || Math.abs(longitude)>180)
    return { ok:false, message:"Latitude must be -90 to 90; longitude -180 to 180." };
  const location_label = String(formData.get("location_label") ?? "").trim().slice(0,80) || "My garden";
  const { error } = await supabase.from("weather_settings").upsert({
    user_id:user.id, latitude:Math.round(latitude*100)/100,
    longitude:Math.round(longitude*100)/100, location_label,
    updated_at:new Date().toISOString()
  }, { onConflict:"user_id" });
  if (error) return { ok:false, message:"Save failed: "+error.message };
  revalidatePath("/");
  return { ok:true, message:"Saved. Your outdoor plants will be checked on the daily schedule." };
}
export async function removeWeatherSettings(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const {error} = await supabase.from("weather_settings").delete().eq("user_id",user.id);
  if (error) throw new Error("Could not disable garden weather.");
  revalidatePath("/");
}
