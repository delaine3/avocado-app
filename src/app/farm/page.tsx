import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import SunpatchFarm from "../../components/SunpatchFarm";

export default async function FarmPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // The simulation uses its own local save, never writes to actual plant or care records.
  const { count } = await supabase.from("plants")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  return <SunpatchFarm accountId={user.id} realPlantCount={count ?? 0} />;
}
