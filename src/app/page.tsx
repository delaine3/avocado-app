import type { Plant } from "../types/plant";
import { Suspense } from "react";
import { createSupabaseServerClient } from "../lib/supabase-server";
import { Trash2 } from "lucide-react";
import ActionFormButton from "../components/ActionFormButton";
import { deletePlant, updatePlant } from "./actions/plant-actions";
import EditPlantButton from "../components/EditPlantButton";
import { formatDate, toTitleCase } from "./utilities/format";
import { redirect } from "next/navigation";
import LoadingLink from "../components/LoadingLink";
import Link from "next/link";
import FilterForm from "../components/FilterForm";
import WeatherLocationSettings from "../components/WeatherLocationSettings";
import CurrentWeatherPanel from "../components/CurrentWeatherPanel";
import { getPlantFilters, buildPlantQuery } from "../lib/plant-filters";

const plantStatusStyles = {
  active: "bg-green-200 text-green-800",
  gifted: "bg-orange-200 text-orange-800",
  archived: "bg-yellow-200 text-yellow-800",
};
const healthStatusStyles = {
  healthy: "bg-green-200 text-green-800",
  struggling: "bg-orange-200 text-orange-800",
  recovering: "bg-yellow-200 text-yellow-800",
  dead: "bg-gray-300 text-gray-800",
};
type CareLogForDashboard = {
  plant_id: number;
  action_type: string;
  action_date: string;
  created_at: string;
  photo_url: string | null;
  care_log_photos?: {
    id: number;
    photo_url: string;
  }[];
};

type PlantWithCareData = Plant & {
  last_care_date: string | null;
  last_care_type: string | null;
  most_recent_action: string | null;
  recent_photo_url: string | null;
};

export default async function HomePage({
  searchParams, // pull the searchParams property out of the object Next.js passes in
}: {
  searchParams: Promise<{
    page?: string;
    health?: string;
    status?: string;
    sort?: string;
    in_soil?: string; q?: string; search_by?: string; stage?: string;
    visibility?: string; weather?: string; weather_area?: string; care_type?: string;
  }>; // describes the type of the object Next.js will pass in
}) {
  const params = await searchParams; //get search parameter object
  const buildPageHref = (newPage: number) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        query.set(key, value);
      }
    });
    query.set("page", String(newPage));
    return `/?${query.toString()}`;
  };
  const filters = getPlantFilters(params);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1); //convert page to a number, default to 1, never allow anything below 1, round down to nearest int
  const pageSize = 10;
  const from = (page - 1) * pageSize; // - 1 makes sure that we index starting at 0
  const to = from + pageSize - 1; // take the starting index and calculate the inclusive end index for 10 records

  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }
  const { data: weatherAreas, error: weatherAreasError } = await supabase.from("weather_locations")
    .select("id,name,is_active,is_default,latitude,longitude").eq("user_id",user.id).order("name");
  // Keep the rounded coordinates on the server. Client controls only need names and IDs.
  const weatherAreaOptions = (weatherAreas ?? []).map(({ id, name, is_active, is_default }) => ({
    id, name, is_active, is_default,
  }));
  const plantsQuery = buildPlantQuery(supabase, user.id, filters).range(from, to);
  const [
    { data: plants, error, count },
    { data: careLogs, error: careLogsError },
  ] = await Promise.all([
    plantsQuery,

    supabase
      .from("care_logs")
      .select(
        `
          plant_id,
          action_type,
          action_date,
          created_at,
          photo_url,
          care_log_photos (
            id,
            photo_url
          )
        `,
      )
      .eq("user_id", user.id)
      .is("weather_auto_date", null)
      .order("action_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const typedCareLogs = (careLogs ?? []) as CareLogForDashboard[];

  const plantsWithCareData: PlantWithCareData[] = (
    (plants as (Plant & { last_care_date: string | null; last_care_type: string | null })[] | null) ?? []
  ).map((plant) => {
    const plantLogs = typedCareLogs.filter((log) => log.plant_id === plant.id);


    const mostRecentPhotoLog = plantLogs.find(
      (log) =>
        log.photo_url ||
        (log.care_log_photos && log.care_log_photos.length > 0),
    );

    const recentPhotoUrl =
      mostRecentPhotoLog?.care_log_photos?.[0]?.photo_url ??
      mostRecentPhotoLog?.photo_url ??
      null;

    return {
      ...plant,
      most_recent_action: plant.last_care_type ?? plant.most_recent_action,
      recent_photo_url: recentPhotoUrl,
    };
  });

  const totalPages = Math.ceil((count ?? 0) / pageSize);
  if (totalPages > 0 && page > totalPages) {
    redirect(buildPageHref(totalPages));
  }

  const visiblePages = Array.from(
    { length: Math.min(5, totalPages) },
    (_, index) => Math.min(Math.max(1, page - 2), Math.max(1, totalPages - 4)) + index,
  );
  return (
    <main className="min-h-screen p-4 sm:p-8 page">
      <div className="mx-auto max-w-5xl">
        <div className="rounded-2xl border border-white/40 bg-white/75 px-5 py-5 shadow-sm sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#4a2c14] sm:text-4xl">
            Your plants 🌱
          </h1>
          <p className="mt-2 text-sm text-[#5b4636] sm:text-base">
            Search, check growth, and track care across your collection.
          </p>
          <FilterForm filters={filters} weatherAreas={weatherAreaOptions} />
        </div>
        <Suspense fallback={<div className="mt-5 rounded-2xl bg-white/80 p-5 text-sm">🌤️ Loading current weather...</div>}>
          <CurrentWeatherPanel areas={weatherAreas ?? []} />
        </Suspense>
        <WeatherLocationSettings areas={weatherAreaOptions} />
        {weatherAreasError && <p className="mt-3 rounded bg-red-50 p-3 text-red-800">Weather locations unavailable. Apply the new database migration.</p>}
        {error && (
          <div className="mt-8 rounded border border-red-200 bg-red-50 p-5 text-red-700">
            Failed to load plants: {error.message}
          </div>
        )}
        {careLogsError && (
          <div className="mt-8 rounded border border-red-200 bg-red-50 p-5 text-red-700">
            Failed to load care logs: {careLogsError.message}
          </div>
        )}
        <p className="mt-5 text-sm font-semibold text-[#4a2c14]">{count ?? 0} plant{count === 1 ? "" : "s"} match your filters</p>
        {!error && !plantsWithCareData.length && (
          <div className="mt-4 rounded-xl border bg-white/80 p-6 text-center">
            No plants match those filters. <Link href="/" className="font-semibold underline">Clear filters</Link>
          </div>
        )}
        <section className="mt-5 grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plantsWithCareData.map((plant) => (
            <div
              key={plant.id}
              className="flex h-full min-h-[28rem] flex-col rounded border bg-white p-5 shadow-sm transition hover:shadow-md"
              style={{
                background:
                  "linear-gradient(147deg, #9d772d, #8d6b29, #a78542,#b19257,#9d772d,#5e471b)",
              }}
            >
              <LoadingLink
                href={`/plants/${plant.id}`}
                className="block flex-1 text-white"
                contentClassName="block h-full"
              >
                {plant.recent_photo_url && (
                  <img
                    src={plant.recent_photo_url}
                    alt={`Most recent care photo for ${plant.name}`}
                    className="mb-4 h-100 w-full rounded object-cover"
                  />
                )}

                <h2 className="text-xl font-semibold">{plant.name}</h2>

                <p className="mt-2">Stage: {toTitleCase(plant.stage)}</p>

                <div className="mt-2 flex flex-wrap gap-2">
                  <span
                    className={`inline-block rounded px-2 py-1 fs-1 ${
                      plant.is_private
                        ? "bg-red-200 text-red-800"
                        : "bg-green-200 text-green-800"
                    }`}
                  >
                    {plant.is_private ? "🔒 Private" : "🌍 Public"}
                  </span>
                  <span className="inline-block rounded bg-white/70 px-2 py-1 text-inline-block rounded px-2 py-1 fs-1 text-[#4a2c14]">
                    {plant.in_soil ? "🪴 In soil" : "💧 In water"}
                  </span>
                  <span
                    className={`inline-block rounded px-2 py-1 ${
                      healthStatusStyles[plant.health_status]
                    }`}
                  >
                    {toTitleCase(plant.health_status)}
                  </span>{" "}
                  <span
                    className={`inline-block rounded px-2 py-1 ${
                      plantStatusStyles[plant.plant_status]
                    }`}
                  >
                    {toTitleCase(plant.plant_status)}
                  </span>
                </div>

                <p className="mt-3">
                  Last cared:{" "}
                  {plant.last_care_date
                    ? formatDate(plant.last_care_date)
                    : "No care logs yet"}
                </p>

                <p>
                  Last care type:{" "}
                  {plant.last_care_type
                    ? toTitleCase(plant.last_care_type)
                    : "No care logs yet"}
                </p>
                <p>
                  Start Date:{" "}
                  {plant.started_at
                    ? formatDate(plant.started_at)
                    : "No care logs yet"}
                </p>
                <p>Location: {plant.location ?? "Not set"}</p>
                {plant.in_soil && plant.weather_exposed && <p className="mt-2 rounded bg-white/75 p-2 text-sm text-[#4a2c14]">🌦️ Outdoor weather tracking enabled. Open history for rain and heat estimates.</p>}

                <p>
                  Container:{" "}
                  {plant.container_type
                    ? toTitleCase(plant.container_type)
                    : "Not set"}
                </p>

                {plant.notes && (
                  <p className="mt-3 max-h-20 overflow-hidden">{plant.notes}</p>
                )}
              </LoadingLink>

              <div className="mt-auto flex flex-wrap items-center gap-4 pt-4">
                <ActionFormButton
                  action={deletePlant}
                  hiddenFields={[{ name: "plant_id", value: plant.id }]}
                  title={`Delete ${plant.name}?`}
                  description={
                    <>
                      <span className="block">
                        This will permanently remove:
                      </span>

                      <span
                        className="mt-2 block text-lg font-semibold"
                        style={{ color: "#686e29" }}
                      >
                        {plant.name}
                      </span>

                      <span className="mt-2 block">
                        Including all care logs and related history.
                      </span>
                    </>
                  }
                  redirectTo="/"
                >
                  <Trash2 size={16} />
                </ActionFormButton>

                <EditPlantButton action={updatePlant} plant={plant} weatherAreas={weatherAreaOptions} />
              </div>
            </div>
          ))}
        </section>{" "}
        <nav aria-label="Plant pages" className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {page > 1 && (
            <Link
              className="rounded-lg bg-[#4a2c14] px-4 py-2 text-lg text-white"
              href={buildPageHref(page - 1)}
            >
              ❮
            </Link>
          )}
          <span>
            Page {totalPages ? page : 0} of {totalPages}
          </span>
          {page < totalPages && (
            <Link
              className="rounded-lg bg-[#4a2c14] px-4 py-2 text-lg text-white"
              href={buildPageHref(page + 1)}
            >
              ❯
            </Link>
          )}
          {visiblePages.map((pageNumber) => (
            <Link
              className="rounded border p-2"
              key={pageNumber}
              href={buildPageHref(pageNumber)}
            >
              {pageNumber}
            </Link>
          ))}

        </nav>
      </div>
    </main>
  );
}
