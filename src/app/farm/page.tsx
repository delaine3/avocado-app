import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import FarmWorld from "../../components/FarmWorld";

export default async function FarmPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: plants, error: plantsError },
    { data: careLogs, error: careError },
    { data: weather, error: weatherError },
  ] = await Promise.all([
    supabase.from("plants")
      .select("id,name,stage,health_status,plant_status,location,weather_exposed,started_at")
      .eq("user_id", user.id).order("created_at", { ascending: true }).limit(250),
    supabase.from("care_logs")
      .select("plant_id,action_date,action_type,photo_url")
      .eq("user_id", user.id).is("weather_auto_date", null)
      .order("action_date", { ascending: false }).limit(1000),
    supabase.from("weather_location_daily")
      .select("weather_date,rainfall_mm,weather_code")
      .eq("user_id", user.id).order("weather_date", { ascending: false }).limit(1),
  ]);

  return (
    <main className="min-h-screen bg-[#e8efca]">
      <FarmWorld
        accountId={user.id}
        plants={plants ?? []}
        careLogs={careLogs ?? []}
        recentWeather={weather?.[0] ?? null}
        dataError={Boolean(plantsError || careError)}
        weatherError={Boolean(weatherError)}
      />
    </main>
  );
}
