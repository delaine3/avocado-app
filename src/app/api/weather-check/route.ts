
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { fetchWeatherReport, weatherRisks } from "../../../lib/weather";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer "+secret)
    return Response.json({error:"Unauthorized"}, {status:401});
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return Response.json({error:"Missing server database credentials"},{status:500});
  const db = createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:locations,error} = await db.from("weather_settings")
    .select("user_id,latitude,longitude,location_label").limit(200);
  if (error) return Response.json({error:"Database unavailable or migration missing"},{status:500});
  const result = {processed:0,sent:0,failed:0};
  for (const loc of locations ?? []) {
    try {
      const report = await fetchWeatherReport(Number(loc.latitude),Number(loc.longitude));
      const history = report.days.filter(d=>d.date<report.today);
      const future = report.days.filter(d=>d.date>=report.today).slice(0,2);
      const {error:weatherError} = await db.from("weather_daily").upsert(report.days.map(d=>({
        user_id:loc.user_id,weather_date:d.date,
        latitude:loc.latitude,longitude:loc.longitude,rainfall_mm:d.rainMm,
        max_temp_c:d.maxTempC,max_wind_gust_kmh:d.maxWindGustKmh,weather_code:d.weatherCode,
        record_type:d.date<report.today?"past_model":"forecast",checked_at:new Date().toISOString()
      })),{onConflict:"user_id,weather_date"});
      if (weatherError) throw weatherError;
      const {data:plants,error:plantError} = await db.from("plants").select("id,name")
        .eq("user_id",loc.user_id).eq("in_soil",true).eq("weather_exposed",true)
        .eq("plant_status","active").neq("health_status","dead");
      if (plantError) throw plantError;
      const outdoor = plants ?? [];
      if (outdoor.length && history.length) {
        const events = outdoor.flatMap(p=>history.map(d=>({
          plant_id:p.id,user_id:loc.user_id,weather_date:d.date,rainfall_mm:d.rainMm,
          max_temp_c:d.maxTempC,latitude:loc.latitude,longitude:loc.longitude
        })));
        const {error:eventError} = await db.from("plant_weather_events")
          .upsert(events,{onConflict:"plant_id,weather_date"});
        if (eventError) throw eventError;
      }
      result.processed++;
      const warnings = future.flatMap(d=>weatherRisks(d).map(w=>d.date+": "+w));
      if (future.some(d=>d.maxTempC>=33 && d.rainMm<2) && outdoor.length) {
        const cutoff = new Date(Date.now()-48*3600*1000).toISOString().slice(0,10);
        const {data:watered,error:logError} = await db.from("care_logs").select("plant_id")
          .eq("user_id",loc.user_id).eq("action_type","watered").gte("action_date",cutoff);
        if (logError) throw logError;
        const recentlyWatered = new Set((watered??[]).map(l=>l.plant_id));
        const inspect = outdoor.filter(p=>!recentlyWatered.has(p.id));
        if (inspect.length)
          warnings.push("Hot, dry conditions. Check soil moisture soon for: "+
            inspect.slice(0,20).map(p=>p.name).join(", ") +
            (inspect.length>20?" and "+(inspect.length-20)+" more":""));
      }
      if (!warnings.length) continue;
      const {data:alreadySent,error:priorError} = await db.from("weather_notifications")
        .select("user_id").eq("user_id",loc.user_id).eq("sent_on",report.today).maybeSingle();
      if (priorError) throw priorError;
      if (alreadySent) continue;
      if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY missing");
      const {data:owner,error:userError} = await db.auth.admin.getUserById(loc.user_id);
      if (userError || !owner.user?.email) throw new Error("Email address unavailable");
      const mail = new Resend(process.env.RESEND_API_KEY);
      const {error:mailError} = await mail.emails.send({
        from:process.env.RESEND_FROM_EMAIL || "AvoLog <onboarding@resend.dev>",
        to:owner.user.email,
        subject:"AvoLog: garden weather needs attention 🌦️",
        text:"Garden weather advisory for "+loc.location_label+"\n\n"+warnings.join("\n")+
          "\n\nForecasts may differ locally. Check soil before watering. Follow official alerts for dangerous weather.\n\nWeather by Open-Meteo."
      });
      if (mailError) throw mailError;
      const {error:receiptError} = await db.from("weather_notifications")
        .insert({user_id:loc.user_id,sent_on:report.today});
      if (receiptError) throw receiptError;
      result.sent++;
    } catch(e) { console.error("Weather check failed for one account",e);result.failed++; }
  }
  return Response.json(result,{status:result.failed?207:200});
}
