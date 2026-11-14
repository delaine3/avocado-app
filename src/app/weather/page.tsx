import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import { describeWeather, fetchWeatherReport } from "../../lib/weather";
import WeatherHistoryCalendar from "../../components/WeatherHistoryCalendar";
import CurrentWeatherPanel from "../../components/CurrentWeatherPanel";

type WeatherPageProps = { searchParams: Promise<{ location?: string; page?: string; month?: string }> };

export default async function WeatherHistoryPage({ searchParams }: WeatherPageProps) {
  const { location, page: rawPage, month: requestedMonth } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: areas, error: areasError } = await supabase.from("weather_locations")
    .select("id,name,is_active,latitude,longitude").eq("user_id", user.id).order("name");

  const locationId = Number(location);
  const selected = (areas ?? []).find(area => area.id === locationId) ?? areas?.[0];
  // On page visit, recover completed days without relying on the scheduled job.
  // Never write today's partial total as a completed day.
  let syncError = false;
  if (selected?.is_active) {
    try {
      const report = await fetchWeatherReport(Number(selected.latitude), Number(selected.longitude));
      const completed = report.days.filter(day => day.date < report.today);
      if (completed.length) {
        const { error } = await supabase.from("weather_location_daily").upsert(
          completed.map(day => ({
            location_id: selected.id, user_id: user.id, weather_date: day.date,
            rainfall_mm: day.rainMm, max_temp_c: day.maxTempC, min_temp_c: day.minTempC,
            max_wind_gust_kmh: day.maxWindGustKmh, weather_code: day.weatherCode,
            checked_at: new Date().toISOString(),
          })), { onConflict: "location_id,weather_date" },
        );
        if (error) throw error;
      }
    } catch (error) {
      console.error("Could not sync completed-day weather", error);
      syncError = true;
    }
  }
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = requestedMonth && /^\\d{4}-\\d{2}$/.test(requestedMonth) &&
    Number(requestedMonth.slice(5)) >= 1 && Number(requestedMonth.slice(5)) <= 12
    ? requestedMonth : currentMonth;
  const monthStart = month + "-01";
  const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 10);
  const { data: calendarDays } = selected
    ? await supabase.from("weather_location_daily")
      .select("weather_date,rainfall_mm,max_temp_c,min_temp_c,max_wind_gust_kmh,weather_code")
      .eq("user_id", user.id).eq("location_id", selected.id)
      .gte("weather_date", monthStart).lt("weather_date", nextMonth).order("weather_date")
    : { data: null };
  const { data: calendarSamples } = selected
    ? await supabase.from("weather_current_samples")
      .select("observed_at,temperature_c,feels_like_c,humidity_percent,recent_rain_mm,wind_kmh,weather_code")
      .eq("user_id", user.id).eq("location_id", selected.id)
      .gte("observed_at", new Date(Date.parse(monthStart + "T00:00:00Z") - 86400000).toISOString())
      .lt("observed_at", new Date(Date.parse(nextMonth + "T00:00:00Z") + 86400000).toISOString())
      .order("observed_at")
    : { data: null };
  const page = Math.max(1, Math.floor(Number(rawPage)) || 1);
  const pageSize = 30;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data: days, error: historyError, count } = selected
    ? await supabase.from("weather_location_daily")
      .select("weather_date,rainfall_mm,max_temp_c,min_temp_c,max_wind_gust_kmh,weather_code", { count: "exact" })
      .eq("user_id", user.id).eq("location_id", selected.id)
      .order("weather_date", { ascending: false }).range(from, to)
    : { data: null, error: null, count: 0 };

  const { data: currentSamples, error: samplesError } = selected
    ? await supabase.from("weather_current_samples")
      .select("observed_at,temperature_c,feels_like_c,humidity_percent,recent_rain_mm,wind_kmh,weather_code")
      .eq("user_id", user.id).eq("location_id", selected.id)
      .order("observed_at", { ascending: false }).limit(24)
    : { data: null, error: null };

  const totalPages = Math.ceil((count ?? 0) / pageSize);
  const pageHref = (n: number) => "/weather?location=" + selected?.id + "&page=" + n;
  const totalRain = (days ?? []).reduce((sum, day) => sum + Number(day.rainfall_mm ?? 0), 0);

  return (
    <main className="min-h-screen page px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm font-semibold text-[#455411] underline">← Dashboard</Link>
        <h1 className="mt-4 text-3xl font-bold title">🌦️ Daily weather history</h1>
        <p className="mt-2 text-sm text-stone-700">
          Each saved weather area gets its own record for completed days, including days with no rainfall.
          The figures come from regional weather models, not a rain gauge at the garden.
        </p>

        {areasError && <p className="mt-6 rounded bg-red-50 p-4 text-red-800">Weather areas are unavailable. Apply the Supabase migration.</p>}

        {(areas ?? []).length === 0 ? (
          <div className="mt-6 rounded-xl border bg-white/85 p-5">
            No weather areas yet. <Link className="font-semibold text-[#455411] underline" href="/">Add one on the dashboard.</Link>
          </div>
        ) : (
          <>
            <nav aria-label="Weather areas" className="mt-6 flex flex-wrap gap-2">
              {(areas ?? []).map(area => (
                <Link key={area.id} href={"/weather?location=" + area.id}
                  aria-current={area.id === selected?.id ? "page" : undefined}
                  className={"rounded-xl border px-4 py-2 text-sm font-semibold " +
                    (area.id === selected?.id ? "border-[#455411] bg-[#455411] text-white" : "border-stone-300 bg-white text-stone-800")}>
                  {area.name}
                </Link>
              ))}
            </nav>

            {selected && (
              <Suspense fallback={<div className="mt-5 rounded-xl bg-white/80 p-5 text-sm">🌤️ Loading current weather...</div>}>
                <CurrentWeatherPanel areas={[selected]} heading="Weather right now" />
              </Suspense>
            )}

            {syncError && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The weather provider could not refresh completed days. Showing saved records.</p>}
            {selected && <WeatherHistoryCalendar month={month} locationId={selected.id}
              days={calendarDays ?? []} samples={calendarSamples ?? []} />}
            <section className="mt-5 rounded-xl border border-stone-200 bg-white/90 p-5 text-stone-900">
              <h2 className="text-lg font-semibold">Recent current-weather readings</h2>
              <p className="mt-1 text-xs text-stone-600">Saved when you open the dashboard or this page. No hourly reading is claimed for times you did not visit.</p>
              {samplesError && <p className="mt-3 text-sm text-amber-800">Cannot load saved readings. Check the current-weather database migration.</p>}
              {!samplesError && !currentSamples?.length && <p className="mt-3 text-sm">No current readings saved yet. Reload the dashboard after this feature is deployed.</p>}
              {!!currentSamples?.length && <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                {currentSamples.map(sample => (
                  <div key={sample.observed_at} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-[#f5f8ec] p-3 text-sm">
                    <span className="text-xs text-stone-600">{sample.observed_at.slice(0, 16).replace("T", " ")} UTC</span>
                    <span className="font-bold">{Number(sample.temperature_c).toFixed(1)}°C · {describeWeather(sample.weather_code)}</span>
                    <span className="text-xs text-stone-600">Recent rain {sample.recent_rain_mm == null ? "unavailable" : Number(sample.recent_rain_mm).toFixed(1) + " mm"}</span>
                  </div>
                ))}
              </div>}
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white/90 p-5 text-stone-900">
              <h2 className="text-xl font-semibold">{selected?.name}</h2>
              {selected && !selected.is_active && <p className="mt-1 text-sm text-amber-800">Updates paused. Previous history remains available.</p>}
              <p className="mt-2 text-sm">{count ?? 0} recorded completed days</p>
              {days?.length ? <p className="mt-1 text-sm">Rainfall across the {days.length} days shown: {totalRain.toFixed(1)} mm</p> : null}

              {historyError && <p className="mt-3 rounded bg-red-50 p-3 text-red-800">Could not load weather history.</p>}
              {!historyError && !days?.length && (
                <p className="mt-5 rounded-lg bg-stone-100 p-4 text-sm">
                  No completed-day weather records are available yet. Open this page again to retry the weather provider. Older days may have gaps.
                </p>
              )}

              {days && days.length > 0 && (
                <div className="mt-5 overflow-x-auto">
                  <table className="min-w-[640px] w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-300">
                        <th className="px-2 py-3">Date</th>
                        <th className="px-2 py-3">Conditions</th>
                        <th className="px-2 py-3">Precipitation</th>
                        <th className="px-2 py-3">Max / Min</th>
                        <th className="px-2 py-3">Peak gusts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {days.map(day => (
                        <tr key={day.weather_date} className="border-b border-stone-200">
                          <td className="whitespace-nowrap px-2 py-3 font-medium">{day.weather_date}</td>
                          <td className="px-2 py-3">{describeWeather(day.weather_code)}</td>
                          <td className="px-2 py-3">
                            {Number(day.rainfall_mm).toFixed(1)} mm
                            {Number(day.rainfall_mm) > 0 && <span aria-label="Rain recorded"> 🌧️</span>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3">
                            {Number(day.max_temp_c).toFixed(1)}°C /
                            {day.min_temp_c === null ? " n/a" : " " + Number(day.min_temp_c).toFixed(1) + "°C"}
                          </td>
                          <td className="px-2 py-3">
                            {day.max_wind_gust_kmh === null ? "n/a" : Number(day.max_wind_gust_kmh).toFixed(0) + " km/h"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {totalPages > 1 && (
                <div className="mt-5 flex items-center justify-between gap-3 text-sm">
                  {page > 1 ? <Link className="rounded border px-3 py-2" href={pageHref(page - 1)}>← Newer</Link> : <span />}
                  <span>Page {page} of {totalPages}</span>
                  {page < totalPages ? <Link className="rounded border px-3 py-2" href={pageHref(page + 1)}>Older →</Link> : <span />}
                </div>
              )}
            </section>
          </>
        )}
        <p className="mt-5 text-xs text-stone-600">
          History uses completed days only. Weather models can disagree with what fell on your particular plants.
          Open-Meteo data: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">open-meteo.com</a>.
        </p>
      </div>
    </main>
  );
}
