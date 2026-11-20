import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { fetchWeatherReport, weatherRisks, type RainEvent } from "../../../lib/weather";
import { dailyRainCareEvents, rainCareEventKey } from "../../../lib/rain-care";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type WeatherArea = { id: number; user_id: string; name: string; latitude: number; longitude: number };
type OutdoorPlant = { id: number; name: string; weather_tracking_started_on: string | null };
type AlertSummary = { userId: string; today: string; warnings: string[] };

function modeledRainNote(area: string, event: RainEvent): string {
  return "Rain recorded: an estimated " + event.rainMm.toFixed(1) + " mm across " +
    event.hours + " rainy hour(s) on " + event.localDate +
    " near " + area + ". Automatically estimated from Open-Meteo hourly precipitation; " +
    "not a manual watering or an on-site measurement. Check soil moisture before further watering.";
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return Response.json({ error: "Missing weather database credentials" }, { status: 500 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: areas, error: locationsError } = await db.from("weather_locations")
    .select("id,user_id,name,latitude,longitude").eq("is_active", true).order("id").limit(100);
  if (locationsError) return Response.json({ error: "Weather areas unavailable: apply new migration" }, { status: 500 });

  const stats = { locations: 0, rainLogs: 0, emails: 0, failedLocations: 0, failedEmails: 0 };
  const alerts = new Map<string, AlertSummary>();

  async function checkArea(area: WeatherArea): Promise<void> {
    const report = await fetchWeatherReport(Number(area.latitude), Number(area.longitude));
    // Only completed days belong in history and care logs, never in-progress or future forecasts.
    const completed = report.days.filter(day => day.date < report.today);
    const forecast = report.days.filter(day => day.date >= report.today).slice(0, 2);
    if (completed.length) {
      const { error } = await db.from("weather_location_daily").upsert(completed.map(day => ({
        location_id: area.id, user_id: area.user_id, weather_date: day.date,
        rainfall_mm: day.rainMm, max_temp_c: day.maxTempC, min_temp_c: day.minTempC,
        max_wind_gust_kmh: day.maxWindGustKmh, weather_code: day.weatherCode,
        checked_at: new Date().toISOString(),
      })), { onConflict: "location_id,weather_date" });
      if (error) throw error;
    }

    const { data: plants, error: plantError } = await db.from("plants")
      .select("id,name,weather_tracking_started_on")
      .eq("user_id", area.user_id)
      .eq("weather_location_id", area.id)
      .eq("in_soil", true).eq("weather_exposed", true)
      .eq("plant_status", "active").neq("health_status", "dead");
    if (plantError) throw plantError;
    const outdoor = (plants ?? []) as OutdoorPlant[];
    // Do not retroactively say a plant received rain before it was linked to that area.
    const eligibleDays = (plant: OutdoorPlant) => completed.filter(day =>
      plant.weather_tracking_started_on !== null &&
      day.date >= plant.weather_tracking_started_on
    );
    const events = outdoor.flatMap(plant => eligibleDays(plant).map(day => ({
      plant_id: plant.id, user_id: area.user_id, weather_location_id: area.id,
      weather_date: day.date, rainfall_mm: day.rainMm, max_temp_c: day.maxTempC,
      latitude: area.latitude, longitude: area.longitude,
    })));
    if (events.length) {
      const { error } = await db.from("plant_weather_events")
        .upsert(events, { onConflict: "plant_id,weather_date" });
      if (error) throw error;
    }

    // One private rain-watered entry per outdoor plant and local day.
    // Share the same unique key as the current-weather trigger; when the day finishes,
    // this job can refresh the estimated total without duplicating the earlier entry.
    const dailyRain = dailyRainCareEvents(report.rainEvents);
    const rainLogs = outdoor.flatMap(plant => dailyRain
      .filter(event => plant.weather_tracking_started_on !== null &&
        event.localDate >= plant.weather_tracking_started_on)
      .map(event => ({
        plant_id: plant.id, user_id: area.user_id,
        weather_auto_at: rainCareEventKey(event.localDate), weather_auto_date: event.localDate,
        action_date: event.localDate, action_type: "watered",
        notes: modeledRainNote(area.name, event), is_private: true, photo_url: null,
      })));
    if (rainLogs.length) {
      const { error } = await db.from("care_logs").upsert(rainLogs, {
        onConflict: "plant_id,weather_auto_at",
      });
      if (error) throw error;
      stats.rainLogs += rainLogs.length;
    }
    stats.locations++;

    const warnings = forecast.flatMap(day =>
      weatherRisks(day).map(warning => area.name + " (" + day.date + "): " + warning)
    );

    if (forecast.some(day => day.maxTempC >= 33 && day.rainMm < 2) && outdoor.length) {
      const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const { data: manualWatering, error } = await db.from("care_logs")
        .select("plant_id").eq("user_id", area.user_id)
        .eq("action_type", "watered")
        .gte("action_date", twoDaysAgo);
      if (error) throw error;
      const recentlyWatered = new Set((manualWatering ?? []).map(row => row.plant_id));
      const inspect = outdoor.filter(plant => !recentlyWatered.has(plant.id));
      if (inspect.length) {
        warnings.push(area.name + ": Hot and dry forecast. Check soil soon for " +
          inspect.slice(0, 20).map(plant => plant.name).join(", ") +
          (inspect.length > 20 ? " and " + (inspect.length - 20) + " more" : ""));
      }
    }
    if (warnings.length) {
      const key = area.user_id + "|" + report.today;
      const existing = alerts.get(key);
      if (existing) existing.warnings.push(...warnings);
      else alerts.set(key, { userId: area.user_id, today: report.today, warnings });
    }
  }

  // Small bounded batches prevent overwhelming the free weather API.
  for (let index = 0; index < (areas ?? []).length; index += 5) {
    const batch = (areas ?? []).slice(index, index + 5) as WeatherArea[];
    const outcomes = await Promise.allSettled(batch.map(checkArea));
    for (const outcome of outcomes) {
      if (outcome.status === "rejected") {
        console.error("Weather sync for one area failed", outcome.reason);
        stats.failedLocations++;
      }
    }
  }

  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    for (const alert of alerts.values()) {
      try {
        const { data: previous, error: previousError } = await db.from("weather_notifications")
          .select("user_id").eq("user_id", alert.userId)
          .eq("sent_on", alert.today).maybeSingle();
        if (previousError) throw previousError;
        if (previous) continue;
        const { data: owner, error: ownerError } = await db.auth.admin.getUserById(alert.userId);
        if (ownerError || !owner.user?.email) throw new Error("No confirmed email address");
        const { error: emailError } = await resend.emails.send({
          from: process.env.RESEND_FROM_EMAIL || "AvoLog <onboarding@resend.dev>",
          to: owner.user.email,
          subject: "AvoLog: garden weather may need attention 🌦️",
          text: alert.warnings.join("\n") +
            "\n\nLocal weather can differ from models. Check soil before watering. " +
            "For dangerous weather, rely on official advisories. Data: Open-Meteo.",
        });
        if (emailError) throw emailError;
        const { error: receiptError } = await db.from("weather_notifications")
          .insert({ user_id: alert.userId, sent_on: alert.today });
        if (receiptError) throw receiptError;
        stats.emails++;
      } catch (error) {
        console.error("Weather email failed", error);
        stats.failedEmails++;
      }
    }
  } else if (alerts.size > 0) {
    console.error("RESEND_API_KEY missing: weather warnings could not be emailed");
    stats.failedEmails = alerts.size;
  }

  return Response.json(stats, { status: stats.failedLocations || stats.failedEmails ? 207 : 200 });
}
