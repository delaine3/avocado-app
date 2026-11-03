# Free garden weather setup

1. Run **supabase/migrations/20261103_weather_care.sql** in the Supabase SQL Editor.
2. In Vercel project settings, configure these server-side environment variables and redeploy:
   - **SUPABASE_SERVICE_ROLE_KEY**: Supabase Project Settings > API. NEVER expose this in browser code or commit it.
   - **CRON_SECRET**: secure random string, e.g. generated using openssl rand -hex 32.
   - **RESEND_API_KEY**: your existing Resend email API key.
   - **RESEND_FROM_EMAIL**: verified Resend sender address. Without this, the onboarding sender only works for your verified account.
   - Existing **NEXT_PUBLIC_SUPABASE_URL** and **NEXT_PUBLIC_SUPABASE_ANON_KEY** are still used.
3. In Dashboard, tap **Use my current location** to request your phone browser's location permission. If it cannot obtain the location or no permission prompt appears, **search for your town or nearby city and select a result**. There are no latitude/longitude input fields. Browser detection needs HTTPS/localhost, device location services, and website permission. If blocked, open AvoLog directly in Safari or Chrome and follow the on-screen permission guidance. Coordinates are rounded to 2 decimals before saving.
4. Edit each outdoor soil plant and enable **Exposed to outdoor weather**. Indoor soil pots and plants in water remain unaffected.
5. Deployment schedules the weather check once per day (Vercel Hobby-compatible). It saves recent model-estimated rain and max heat per outdoor soil plant, and forecasts per account. It emails the Supabase account email once per day for intense heat (36°C+), heavy rain (40mm+), gusts (70km/h+), storms, or hot dry conditions (33°C+ and minimal rain) when outdoor plants have no recent manual watering record.

**Limitations:** Weather models do not detect soil moisture, do not prove a particular garden got rain, and are not official emergency warnings. Check actual soil before watering. Daily checks are not immediate alerts. Vercel Hobby scheduling may vary by an hour; Resend has free quotas; Supabase Free projects can pause; Open-Meteo free API is non-commercial and requires attribution. Removing the garden location stops future monitoring; it does not delete historical rows.

The old /api/check-plant-care endpoint is separate and unchanged.
