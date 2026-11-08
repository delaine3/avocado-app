# AvoLog daily weather tracking and rain care notes

## Set up (free-tier services only)

1. Apply `supabase/migrations/20261103_weather_care.sql` if not already applied.
2. Apply `supabase/migrations/20261104_multi_location_weather.sql` and then `20261104b_tracking_start.sql` via Supabase SQL Editor. The original single location, prior completed-day weather records, and eligible outdoor plant assignments are migrated. Existing tables stay available for rollback.
3. In Vercel's server-only environment variables set `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, and a verified `RESEND_FROM_EMAIL`; retain existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Do not expose or commit secrets.
4. Merge and deploy the updated production build. On Dashboard, **add a weather area** using phone location permission or **town search**. No manual GPS numbers.
5. For each outdoor plant, edit it, check **Outdoor plant exposed to rain and heat**, then select the relevant saved **weather area**. Plants indoors, under cover, or in water should not be marked as exposed.
6. Open **Weather areas → View weather history** to see completed-day conditions for each area, including 0 mm days. Each plant's page shows weather events and automatic rain notes.

## Records and safeguards

- The Vercel Hobby cron calls `/api/weather-check` once per day at approximately 07:00 UTC.
- Past model weather is recorded in `weather_location_daily` by **area and day**, including dry days. Records include date, estimated precipitation (mm), maximum/minimum temperature, weather code and peak gusts.
- Only completed days are recorded; today/tomorrow forecasts are reserved for alerts. The last 14 completed days can be refreshed after a short outage; longer outages may leave gaps. A backfill happens only when the daily job runs successfully; it does not replace scheduling.
- Each eligible outdoor soil plant linked to the area gets `plant_weather_events`. If precipitation is **at least 0.1 mm**, it gets a **private** `care_logs` entry with action `weather_note` and `weather_auto_date` containing the location, date, modeled rain, temperature and a warning that it is NOT manual watering.
- The database uniqueness rule on `(plant_id, weather_auto_date)` prevents duplicate rain entries on cron retry. The app excludes automatic weather notes from its manual care reminder and dashboard's last-cared calculation.
- Weather recording starts the day a plant is assigned to a weather area. The app does not claim earlier rainfall fell on a newly assigned plant.
- Email warnings from multiple saved areas are consolidated into one daily email per account, subject to Resend Free limits. Gardening thresholds are not official weather-emergency notices.
- Pausing an area preserves past records. Deleting an area permanently deletes its daily history and disconnects plants; past care notes remain.

## Technical and safety limits

Open-Meteo's free API is non-commercial and requires attribution. The data are regional numerical model estimates, not on-site rain-gauge readings or soil moisture. Precipitation totals may include non-rain forms elsewhere. Confirm conditions locally before watering. Vercel Hobby cron timing can vary within an hour and cannot send immediate storm alerts. A user can save up to eight weather areas. The daily job currently processes at most 100 active areas; if usage grows, implement pagination and batch processing.

The old single-location tables remain for rollback and can be retired after the new production system is verified.

## Live current conditions on the app

- Dashboard **Current weather** cards show estimated temperature, conditions, perceived temperature, humidity, wind and recent precipitation for each saved weather area. The individual location's **Weather history** page also shows that area's current conditions above its completed-day records.
- Weather is requested server-side from Open-Meteo using the saved approximate coordinates. No new user permissions, keys, database tables or cron schedules are needed. The user doesn't need to leave the weather-area settings expanded.
- Results are cached for roughly **15 minutes** to conserve requests on the free non-commercial Open-Meteo plan. Reopen/reload the page after that interval to see fresh model data. A failure in one area displays an unavailable message without blocking the other areas.
- Recent rainfall is estimated **for the previous model interval** (usually around 15 minutes), not the full day's rainfall. Daily rain history and automatic rain care logs remain separate and continue to be created by the existing once-daily cron. **Current weather is not a real-time hazard-warning service.**

## Production weather troubleshooting (November 2026)

- The November 6 production deployment failed with a Vercel Turbopack/next/font Google font resolver error. The new release removes the external build-time font dependency and uses the built-in system font stack.
- The **Current weather** component saves each unique model observation on a signed-in dashboard/history page view in the private `weather_current_samples` table, protected by account-scoped RLS. Use `supabase/migrations/20261106_weather_current_samples.sql` before deploying. The latest 24 saved observations appear on each area's weather history page. They are samples on visits, **not a continuous weather-station feed**.
- The scheduled completed-day history and automatic rain care logs still require the production-only `SUPABASE_SERVICE_ROLE_KEY` environment variable, which was absent at the time this note was written. Check the variable exists in Production and redeploy after adding it; it must never be committed or exposed in browser code. The existing `CRON_SECRET` protects the scheduled endpoint.
- Remember to enable outdoor weather tracking and select a location in each applicable plant's edit form before automatic plant-level rainfall entries can appear. This is separate from weather history for the area.
