import { createSupabaseServerClient } from "../../../../lib/supabase-server";
import { buildPlantQuery, getPlantFilters } from "../../../../lib/plant-filters";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const plantColumns = [
  "id","name","stage","health_status","plant_status","location",
  "container_type","in_soil","weather_exposed","weather_location_id","is_private",
  "started_at","created_at","updated_at","notes","parent_plant_id",
] as const;
const careColumns = [
  "id","plant_id","plant_name","action_type","action_date","weather_auto_date",
  "notes","is_private","photo_url","created_at",
] as const;
type RecordRow = Record<string, unknown>;
function csvValue(value: unknown): string {
  const raw = value == null ? "" : typeof value === "string" ? value : String(value);
  // Prevent spreadsheet formula execution from user-supplied names/notes.
  const safe = /^\s*[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""').replaceAll("\r"," ").replaceAll("\n"," ") + '"';
}
function delimited(rows: RecordRow[], columns: readonly string[], delimiter: string): string {
  return [columns.map(col => csvValue(col)).join(delimiter),
    ...rows.map(row => columns.map(col => csvValue(row[col])).join(delimiter)),
  ].join("\r\n") + "\r\n";
}
function tooMany(kind: string) {
  return new Response("Too many matching "+kind+" to export at once (limit 5,000). Add filters and try again.", {
    status: 413, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Sign in to export your records.", { status: 401 });

  const query = new URL(request.url).searchParams;
  const format = query.get("format") ?? "csv";
  const dataset = query.get("dataset") ?? "plants";
  if (!["csv","json","tsv","ndjson"].includes(format) || !["plants","care"].includes(dataset))
    return new Response("Unsupported export selection.", { status: 400 });

  const params: Record<string,string> = {};
  query.forEach((value, key) => { params[key] = value; });
  const filters = getPlantFilters(params);
  const plants: RecordRow[] = [];
  const batchSize = 500;
  const limit = 5000;

  // Query all matching plant profiles, not merely the current dashboard page.
  for (let offset = 0; offset < limit; offset += batchSize) {
    const { data, error, count } = await buildPlantQuery(supabase, user.id, filters)
      .range(offset, offset + batchSize - 1);
    if (error) return new Response("Plant export failed.", { status: 500 });
    if ((count ?? 0) > limit) return tooMany("plants");
    const batch = (data ?? []) as RecordRow[];
    plants.push(...batch);
    if (batch.length < batchSize) break;
  }

  let rows: RecordRow[];
  let columns: readonly string[];
  if (dataset === "plants") {
    rows = plants.map(plant => Object.fromEntries(plantColumns.map(col => [col,plant[col] ?? null])));
    columns = plantColumns;
  } else {
    const names = new Map(plants.map(plant => [Number(plant.id),String(plant.name ?? "")]));
    rows = [];
    columns = careColumns;
    // Fetch logs only for plants matching the exact same dashboard filters.
    for (let i = 0; i < plants.length; i += 100) {
      const ids = plants.slice(i, i + 100).map(p => Number(p.id));
      if (!ids.length) continue;
      for (let offset = 0; offset < limit; offset += batchSize) {
        const { data, error, count } = await supabase.from("care_logs")
          .select("id,plant_id,action_type,action_date,weather_auto_date,notes,is_private,photo_url,created_at", { count: "exact" })
          .eq("user_id",user.id).in("plant_id", ids)
          .order("action_date",{ascending:false}).order("id",{ascending:false})
          .range(offset, offset + batchSize - 1);
        if (error) return new Response("Care history export failed.", { status: 500 });
        if (rows.length + (count ?? 0) > limit) return tooMany("care logs");
        const batch = (data ?? []) as RecordRow[];
        rows.push(...batch.map(log => Object.fromEntries(
          careColumns.map(col => [col,col==="plant_name" ? names.get(Number(log.plant_id)) ?? "" : log[col] ?? null])
        )));
        if (batch.length < batchSize) break;
      }
    }
  }

  let text: string, contentType: string, extension: string;
  if (format === "json") {
    text = JSON.stringify(rows,null,2); contentType = "application/json; charset=utf-8"; extension = "json";
  } else if (format === "ndjson") {
    text = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
    contentType = "application/x-ndjson; charset=utf-8"; extension = "ndjson";
  } else {
    text = "\uFEFF" + delimited(rows, columns, format==="tsv"?"\t":",");
    contentType = "text/plain; charset=utf-8"; extension = format;
  }
  return new Response(text, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": 'attachment; filename="avolog-' + dataset + '-' + new Date().toISOString().slice(0,10) + '.' + extension + '"',
      "Cache-Control": "private, no-store",
      "X-Export-Row-Count": String(rows.length),
      "X-Export-Limit": String(limit),
    },
  });
}
