import { createSupabaseServerClient } from "../../../../lib/supabase-server";
import { buildPlantQuery, getPlantFilters } from "../../../../lib/plant-filters";

export const dynamic = "force-dynamic";

const columns = [
  "id","name","stage","health_status","plant_status","location",
  "container_type","in_soil","weather_exposed","weather_location_id","is_private",
  "started_at","created_at","updated_at","notes","parent_plant_id",
] as const;
type RecordRow = Record<string, unknown>;
function csvValue(value: unknown, delimiter: string): string {
  const raw = value == null ? "" : typeof value === "string" ? value : String(value);
  // Prevent spreadsheet formula execution from user-supplied plant names/notes.
  const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""').replaceAll("\r"," ").replaceAll("\n"," ") + '"';
}
function delimited(rows: RecordRow[], delimiter: string): string {
  return [columns.map(col => csvValue(col, delimiter)).join(delimiter),
    ...rows.map(row => columns.map(col => csvValue(row[col], delimiter)).join(delimiter)),
  ].join("\r\n") + "\r\n";
}

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Sign in to export your records.", { status: 401 });
  const query = new URL(request.url).searchParams;
  const format = query.get("format") ?? "csv";
  if (!["csv","json","tsv","ndjson"].includes(format))
    return new Response("Unsupported export format.", { status: 400 });

  const params: Record<string,string> = {};
  query.forEach((value, key) => { params[key] = value; });
  const filters = getPlantFilters(params);
  const rows: RecordRow[] = [];
  const batchSize = 500;
  // Hard cap protects free-tier database/compute from huge requests.
  const limit = 5000;
  for (let offset = 0; offset < limit; offset += batchSize) {
    const { data, error } = await buildPlantQuery(supabase, user.id, filters).range(offset,offset+batchSize-1);
    if (error) return new Response("Plant export failed.", { status: 500 });
    const result = (data ?? []) as RecordRow[];
    rows.push(...result.map(plant => Object.fromEntries(columns.map(col=>[col,plant[col] ?? null]))));
    if (result.length < batchSize) break;
  }

  let text: string, contentType: string, extension: string;
  if (format === "json") {
    text = JSON.stringify(rows,null,2); contentType = "application/json; charset=utf-8"; extension = "json";
  } else if (format === "ndjson") {
    text = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
    contentType = "application/x-ndjson; charset=utf-8"; extension = "ndjson";
  } else {
    text = "\uFEFF" + delimited(rows,format==="tsv"?"\t":",");
    contentType = "text/plain; charset=utf-8"; extension = format;
  }
  return new Response(text, {
    headers: {
      "Content-Type":contentType,
      "Content-Disposition":'attachment; filename="avolog-plants-' + new Date().toISOString().slice(0,10) + '.'+extension+'"',
      "Cache-Control":"private, no-store",
      "X-Export-Row-Count":String(rows.length),
      "X-Export-Limit":String(limit),
    },
  });
}
