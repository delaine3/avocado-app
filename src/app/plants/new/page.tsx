import NewPlantForm from "@/src/components/NewPlantForm";
import { createSupabaseServerClient } from "@/src/lib/supabase-server";
import { redirect } from "next/navigation";

export default async function NewPlantPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: weatherAreas } = await supabase.from("weather_locations")
    .select("id,name,is_active,is_default").eq("user_id",user.id).order("name");

  return (
    <main className="min-h-screen bg-stone-50 px-6 py-10 page">
      <div className="page-header">
        <h1 className="title">Add a New Plant</h1>
        <p>Log a new seedling, rescue case...</p>
      </div>
      <NewPlantForm weatherAreas={weatherAreas ?? []} />
    </main>
  );
}
