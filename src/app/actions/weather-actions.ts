"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../lib/supabase-server";

export type WeatherActionState = { ok: boolean; message: string };
export type WeatherLocation = {
  latitude: number;
  longitude: number;
  location_label: string;
};

/** Only stores an approximate area. Never persist precise GPS coordinates. */
export async function saveWeatherLocation(location: WeatherLocation): Promise<WeatherActionState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please sign in to save your garden's location." };

  const { latitude, longitude } = location;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { ok: false, message: "We couldn't use this location. Try searching for your town instead." };
  }

  const location_label =
    String(location.location_label || "My garden").trim().slice(0, 80) || "My garden";
  const { error } = await supabase.from("weather_settings").upsert({
    user_id: user.id,
    latitude: Math.round(latitude * 100) / 100,
    longitude: Math.round(longitude * 100) / 100,
    location_label,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });

  if (error) {
    console.error("Failed to save garden weather location", error);
    return { ok: false, message: "We couldn't save that location. Please try again." };
  }
  revalidatePath("/");
  return { ok: true, message: "Garden location saved! Weather updates will use this area." };
}

export async function removeWeatherSettings(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in first.");
  const { error } = await supabase.from("weather_settings").delete().eq("user_id", user.id);
  if (error) throw new Error("Could not turn off weather tracking. Try again.");
  revalidatePath("/");
}
