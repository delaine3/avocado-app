"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../lib/supabase-server";

export type WeatherActionState = { ok: boolean; message: string };
export type WeatherLocationInput = { latitude: number; longitude: number; name: string };

export async function saveWeatherLocation(location: WeatherLocationInput): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in first to add a weather area." };

  const { latitude, longitude } = location;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return { ok: false, message: "We couldn't use that place. Try a nearby town." };
  }
  const name = String(location.name ?? "").trim().slice(0, 80);
  if (!name) return { ok: false, message: "Give the weather area a name, such as Home garden." };

  const { count, error: countError } = await supabase.from("weather_locations")
    .select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (countError) return { ok: false, message: "Weather areas are unavailable. Run the database migration first." };
  if ((count ?? 0) >= 8) return { ok: false, message: "Eight weather areas is the free monitoring limit. Remove one to add another." };

  const { error } = await supabase.from("weather_locations").insert({
    user_id: user.id,
    name,
    latitude: Math.round(latitude * 100) / 100,
    longitude: Math.round(longitude * 100) / 100,
    is_active: true,
    is_default: (count ?? 0) === 0,
  });
  if (error?.code === "23505") return { ok: false, message: "That area name is already in use. Try another name." };
  if (error) {
    console.error("Unable to add weather area", error);
    return { ok: false, message: "Could not save that weather area. Try again." };
  }
  revalidatePath("/");
  revalidatePath("/weather");
  return { ok: true, message: name + " added. Link outdoor soil plants to this area to record their rainfall." };
}

export async function setWeatherLocationActive(id: number, active: boolean): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in first." };
  if (!Number.isSafeInteger(id) || id <= 0 || typeof active !== "boolean") {
    return { ok: false, message: "Invalid weather area." };
  }
  const { data, error } = await supabase.from("weather_locations")
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("user_id", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Could not update that weather area." };
  revalidatePath("/");
  revalidatePath("/weather");
  return { ok: true, message: active ? "Weather monitoring resumed." : "Weather monitoring paused. Historical records are kept." };
}

export async function removeWeatherLocation(id: number): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in first." };
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Invalid weather area." };

  // Deleting the location drops daily history. Its plants cease to be weather-tracked.
  const { error: plantError } = await supabase.from("plants")
    .update({ weather_exposed: false, weather_location_id: null, weather_tracking_started_on: null })
    .eq("user_id", user.id).eq("weather_location_id", id);
  if (plantError) return { ok: false, message: "Could not disconnect the area's plants." };

  const { data, error } = await supabase.from("weather_locations")
    .delete().eq("user_id", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Could not remove that weather area." };

  revalidatePath("/");
  revalidatePath("/weather");
  return { ok: true, message: "Area removed. Its daily weather history was deleted; existing rainfall care logs were kept." };
}

export async function setDefaultWeatherLocation(id: number): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in first." };
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Invalid weather area." };
  const { data: area, error: lookupError } = await supabase.from("weather_locations")
    .select("id,name,is_active").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (lookupError || !area) return { ok: false, message: "Weather area not found." };
  if (!area.is_active) return { ok: false, message: "Resume monitoring before making this area the default." };
  const { error: clearError } = await supabase.from("weather_locations")
    .update({ is_default: false }).eq("user_id", user.id).eq("is_default", true);
  if (clearError) return { ok: false, message: "Could not update the default area." };
  const { error } = await supabase.from("weather_locations")
    .update({ is_default: true }).eq("user_id", user.id).eq("id", id);
  if (error) return { ok: false, message: "Could not save the default area. Try again." };
  revalidatePath("/");
  revalidatePath("/weather");
  revalidatePath("/plants/new");
  return { ok: true, message: area.name + " is now the default for outdoor plants." };
}
