import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import FarmWorld from "../../components/FarmWorld";
import { fetchCurrentWeather } from "../../lib/current-weather";

export default async function FarmPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: plants, error: plantsError },
    { data: careLogs, error: careError },
    { data: weather, error: weatherError },
    { data: areas, error: areaError },
    { data: gameRecords },
  ] = await Promise.all([
    supabase.from("plants")
      .select("id,name,stage,health_status,plant_status,location,weather_exposed,started_at,in_soil,container_type")
      .eq("user_id", user.id).order("created_at", { ascending: true }).limit(250),
    supabase.from("care_logs")
      .select("plant_id,action_date,action_type,photo_url")
      .eq("user_id", user.id).is("weather_auto_date", null)
      .order("action_date", { ascending: false }).limit(1000),
    supabase.from("weather_location_daily")
      .select("weather_date,rainfall_mm,weather_code")
      .eq("user_id", user.id).order("weather_date", { ascending: false }).limit(1),
    supabase.from("weather_locations")
      .select("id,latitude,longitude,name").eq("user_id",user.id).eq("is_active",true)
      .order("id",{ascending:true}).limit(1),
    supabase.from("garden_game_records")
      .select("game_id,mode,best_score,daily_best_score,daily_date,plays")
      .eq("user_id", user.id).limit(8),
  ]);

  // Current conditions are estimated for the saved garden area, not device location.
  const area = areas?.[0];
  const currentConditions = area ? await fetchCurrentWeather(Number(area.latitude), Number(area.longitude))
    .catch(() => null) : null;

  return (
    <main className="min-h-screen bg-[#e8efca]">
      <FarmWorld
        accountId={user.id}
        gameRecords={gameRecords ?? []}
        plants={plants ?? []}
        careLogs={careLogs ?? []}
        recentWeather={weather?.[0] ?? null}
        dataError={Boolean(plantsError || careError)}
        weatherError={Boolean(weatherError || areaError)}
        currentConditions={currentConditions ? {
          weatherCode: currentConditions.weatherCode,
          recentRainMm: currentConditions.recentRainMm,
          observedAt: currentConditions.observedAt,
          timezone: currentConditions.timezone ?? null,
          areaName: area?.name ?? null,
          temperatureC: currentConditions.temperatureC,
        } : null}
      />
    </main>
  );
}
