import { createSupabaseServerClient } from "../../../lib/supabase-server";

export const dynamic = "force-dynamic";

type Place = {
  id: number;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
};

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in to search for a town." }, { status: 401 });

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 80) {
    return Response.json({ error: "Enter at least two letters of a town or city." }, { status: 400 });
  }

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Location search unavailable");
    const json: unknown = await response.json();
    const raw = json && typeof json === "object" && "results" in json
      ? (json as { results?: unknown }).results
      : undefined;
    const places: Place[] = Array.isArray(raw)
      ? raw.filter((entry): entry is Place => {
          return entry !== null && typeof entry === "object" &&
            typeof entry.id === "number" &&
            typeof entry.name === "string" &&
            typeof entry.country === "string" &&
            typeof entry.latitude === "number" && Number.isFinite(entry.latitude) &&
            typeof entry.longitude === "number" && Number.isFinite(entry.longitude);
        }).map(entry => ({
          id: entry.id,
          name: entry.name,
          admin1: typeof entry.admin1 === "string" ? entry.admin1 : undefined,
          country: entry.country,
          latitude: entry.latitude,
          longitude: entry.longitude,
        }))
      : [];
    return Response.json({ places }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Town search isn't responding right now. Please try again." }, { status: 503 });
  }
}
