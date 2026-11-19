import type { Plant } from "../types/plant";
import { Suspense } from "react";
import { createSupabaseServerClient } from "../lib/supabase-server";
import { Trash2, ArrowUpRight, CalendarDays, Droplets, MapPin, Sprout } from "lucide-react";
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
        <section aria-label="Plant collection" className="mt-5 grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {plantsWithCareData.map((plant) => (
            <article key={plant.id} className="relative isolate min-w-0 overflow-hidden rounded-[1.4rem] border border-[#e7e2b4]/60 bg-[#7b6834] shadow-[0_8px_28px_rgba(47,62,25,0.18)] transition-shadow hover:shadow-[0_12px_34px_rgba(47,62,25,0.22)]">
              {/* A soft full-card photo backdrop gives the brown glass real translucency.
                  The sharp hero photo is contained separately, so portraits never lose the plant. */}
              <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
                {plant.recent_photo_url ? (
                  <img src={plant.recent_photo_url} alt="" className="h-full w-full scale-110 object-cover object-center opacity-75 blur-[12px]" />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#c4d987] to-[#80662f]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-[#8e763e]/10 via-[#987338]/30 to-[#755a2c]/55" />
              </div>

              <LoadingLink
                href={`/plants/${plant.id}`}
                className="group relative z-10 block aspect-[5/4] overflow-hidden bg-[#aa996f]/40 sm:aspect-[4/3]"
                contentClassName="block"
                aria-label={`View ${plant.name}`}
              >
                {plant.recent_photo_url ? (
                  <>
                    <img src={plant.recent_photo_url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" aria-hidden="true" />
                    <img src={plant.recent_photo_url} alt={`Photo of ${plant.name}`} className="absolute inset-0 h-full w-full object-contain object-center" />
                  </>
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#c4d987] to-[#7f9b44] text-[#314b1b]">
                    <Sprout size={92} strokeWidth={1.2} aria-hidden="true" />
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent via-[#ac8850]/20 to-[#ac8850]/60" aria-hidden="true" />
                <span className="absolute right-3 top-3 z-20 rounded-full border border-white/50 bg-[#f5e6b9]/80 p-2 text-[#3d5528] shadow-sm backdrop-blur-md" aria-hidden="true">
                  <ArrowUpRight size={18} />
                </span>
              </LoadingLink>

              {/* Overlap the photo: the gradient begins transparent and slowly becomes
                  avocado-brown glass, rather than drawing a visible separator. */}
              <div className="relative z-20 -mt-16 space-y-4 bg-gradient-to-b from-[#af8b50]/20 via-[#a17b3f]/58 to-[#7c612f]/76 px-4 pb-4 pt-20 text-[#263819] sm:p-5 sm:pt-20">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <LoadingLink href={`/plants/${plant.id}`} className="block">
                        <h2 className="break-words text-2xl font-bold tracking-tight text-[#263819]">{plant.name}</h2>
                      </LoadingLink>
                      <p className="mt-1 text-sm font-medium text-[#40391e]">{toTitleCase(plant.stage)} · {plant.in_soil ? "In soil" : "In water"}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${healthStatusStyles[plant.health_status]}`}>
                      {toTitleCase(plant.health_status)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${plantStatusStyles[plant.plant_status]}`}>
                      {toTitleCase(plant.plant_status)}
                    </span>
                    <span className="rounded-full bg-[#e3eab6] px-2.5 py-1 text-xs font-medium text-[#345321]">
                      {plant.is_private ? "Private" : "Public"}
                    </span>
                    {plant.weather_exposed && plant.in_soil && (
                      <span className="rounded-full bg-[#e2f1f2] px-2.5 py-1 text-xs font-medium text-[#285b62]">Outdoor tracking</span>
                    )}
                  </div>
                </div>

                <dl className="grid gap-3 rounded-2xl border border-white/40 bg-[#f0e4bd]/80 p-4 backdrop-blur-md text-sm text-[#3d361c]">
                  <div className="flex items-start gap-3">
                    <Droplets size={18} className="mt-0.5 shrink-0 text-[#5c742e]" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#6c623b]">Last care</dt>
                      <dd className="mt-0.5 break-words font-semibold">
                        {plant.last_care_date ? formatDate(plant.last_care_date) : "No care recorded"}
                        {plant.last_care_type ? ` · ${toTitleCase(plant.last_care_type)}` : ""}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin size={18} className="mt-0.5 shrink-0 text-[#5c742e]" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#6c623b]">Location</dt>
                      <dd className="mt-0.5 break-words font-semibold">{plant.location || "Not set"}{plant.container_type ? ` · ${toTitleCase(plant.container_type)}` : ""}</dd>
                    </div>
                  </div>
                  {plant.started_at && (
                    <div className="flex items-start gap-3">
                      <CalendarDays size={18} className="mt-0.5 shrink-0 text-[#5c742e]" aria-hidden="true" />
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wide text-[#6c623b]">Started</dt>
                        <dd className="mt-0.5 font-semibold">{formatDate(plant.started_at)}</dd>
                      </div>
                    </div>
                  )}
                </dl>

                {plant.notes && (
                  <details className="group/notes rounded-2xl border border-[#b6a16c] bg-[#fff4d8]/85 px-4 backdrop-blur-md py-3 text-[#40391e]">
                    <summary className="cursor-pointer select-none text-sm font-semibold marker:text-[#647e36]">
                      Plant story <span className="ml-1 text-xs font-normal text-[#6a5b35] group-open/notes:hidden">(read full notes)</span>
                    </summary>
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{plant.notes}</p>
                  </details>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-[#7c713c] pt-3">
                  <LoadingLink href={`/plants/${plant.id}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#263f1a] hover:underline">
                    View plant <ArrowUpRight size={16} aria-hidden="true" />
                  </LoadingLink>
                  <div className="flex items-center gap-2">
                    <EditPlantButton action={updatePlant} plant={plant} weatherAreas={weatherAreaOptions} />
                    <ActionFormButton
                      action={deletePlant}
                      hiddenFields={[{ name: "plant_id", value: plant.id }]}
                      title={`Delete ${plant.name}?`}
                      description={<>This permanently removes <strong>{plant.name}</strong> and all its care logs and history.</>}
                      redirectTo="/"
                    >
                      <Trash2 size={16} />
                    </ActionFormButton>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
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
