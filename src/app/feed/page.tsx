import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/src/lib/supabase-server";
import { formatDate, formatDateTime } from "../utilities/format";
import { getLogTypeMeta } from "@/src/lib/getLogTypeMeta";
import CareLogComments, { type FeedComment } from "@/src/components/CareLogComments";
import FeedPostActions from "@/src/components/FeedPostActions";
import FeedFilterForm, { getFeedFilters } from "@/src/components/FeedFilterForm";
import { toggleCareLogLike } from "../actions/plant-actions";
import CareLogLikeButton from "@/src/components/CareLogLikeButton";
import PhotoCarousel from "@/src/components/PhotoCarousel";
import { withSignedCareLogPhotoUrls } from "@/src/lib/care-log-photo-urls";

type FeedCareLog = {
  id: number;
  plant_id: number;
  user_id: string;
  action_type: string;
  action_date: string;
  notes: string | null;
  photo_url: string | null;
  is_private: boolean;
  created_at: string;
  plants: { id: number; name: string; user_id: string; is_private: boolean };
  profiles: { id: string; username: string | null; full_name: string | null; avatar_url: string | null } | null;
  care_log_photos: { id: number; photo_url: string; storage_path: string | null; created_at: string }[];
  care_log_likes: { id: number; user_id: string }[];
  care_log_comments: FeedComment[];
};

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string; q?: string; search_in?: string; action?: string;
    since?: string; mine?: string; sort?: string;
  }>;
}) {
  const params = await searchParams;
  const filters = getFeedFilters(params);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const pageSize = 10;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const buildPageHref = (n: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value && key !== "page") query.set(key, value);
    }
    query.set("page", String(n));
    return "/feed?" + query.toString();
  };

  let query = supabase.from("care_logs").select(
    [
      "id,plant_id,user_id,action_type,action_date,notes,photo_url,is_private,created_at",
      "plants!inner (id,name,user_id,is_private)",
      "care_log_photos (id,photo_url,storage_path,created_at)",
      "profiles (id,username,full_name,avatar_url)",
      "care_log_likes (id,user_id)",
      "care_log_comments (id,user_id,parent_comment_id,edited_at,body,created_at,profiles (username,full_name,avatar_url))",
    ].join(","),
    { count: "exact" },
  ).eq("is_private", false).eq("plants.is_private", false);

  if (filters.q) {
    const pattern = "%" + filters.q.replace(/[\\%_]/g, "\\$&") + "%";
    query = query.ilike(filters.searchIn === "plant" ? "plants.name" : "notes", pattern);
  }
  if (filters.action) query = query.eq("action_type", filters.action);
  if (filters.since) query = query.gte("created_at", filters.since);
  if (filters.mine && user) query = query.eq("user_id", user.id);

  const { data: careLogs, error, count } = await query
    .order("created_at", { ascending: filters.sort === "oldest" })
    .order("id", { ascending: filters.sort === "oldest" })
    .range((page - 1) * pageSize, page * pageSize - 1);

  const totalPages = Math.ceil((count ?? 0) / pageSize);
  if (totalPages > 0 && page > totalPages) redirect(buildPageHref(totalPages));
  const rawLogs = (careLogs ?? []) as unknown as FeedCareLog[];
  const logs = await Promise.all(rawLogs.map(async (log) => {
    const gallery = log.care_log_photos?.length
      ? log.care_log_photos
      : log.photo_url
        ? [{ id: log.id, photo_url: log.photo_url, storage_path: null, created_at: log.created_at }]
        : [];
    const signedPhotos = await withSignedCareLogPhotoUrls(supabase, gallery);
    return {
      ...log,
      care_log_photos: signedPhotos,
      photo_url: signedPhotos[0]?.photo_url ?? log.photo_url,
    };
  }));

  return (
    <main className="page w-full flex-1 px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="rounded-2xl border border-white/60 bg-white/70 px-5 py-5 sm:px-7">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#63762b]">Community garden</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#4a2c14] sm:text-4xl">Plant feed 🌱</h1>
          <p className="mt-2 text-sm text-[#5b4636]">
            See growth, care notes, photos, and conversations from the community.
          </p>
          <FeedFilterForm filters={filters} signedIn={Boolean(user)} />
        </header>

        {error && (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
            Feed could not load. {error.message}
          </p>
        )}

        {!error && <p className="mb-3 mt-6 px-1 text-sm font-semibold text-[#4a2c14]">
          {count ?? 0} public update{count === 1 ? "" : "s"}
        </p>}

        {!error && logs.length === 0 && (
          <div className="mt-4 rounded-2xl border border-white/50 bg-white/80 px-6 py-10 text-center">
            <p className="font-semibold">No updates match those filters.</p>
            <Link href="/feed" className="mt-2 inline-block text-sm font-semibold text-[#455411] underline">Clear filters</Link>
          </div>
        )}

        <section aria-label="Community updates" className="space-y-4">
          {logs.map(log => {
            const likeCount = log.care_log_likes?.length ?? 0;
            const liked = Boolean(user && log.care_log_likes?.some(x => x.user_id === user.id));
            const meta = getLogTypeMeta(log.action_type);
            const username = log.profiles?.username ?? log.profiles?.full_name ?? "Grower";
            const photos = log.care_log_photos?.length ? log.care_log_photos :
              log.photo_url ? [{ id: log.id, photo_url: log.photo_url, storage_path: null, created_at: log.created_at }] : [];
            return (
              <article key={log.id} className="relative min-w-0 rounded-2xl border border-[#647b33]/15 bg-[#eff3df] p-4 shadow-sm sm:p-5">
                <div className="flex min-w-0 items-start gap-3">
                  {log.profiles?.avatar_url ?
                    <img src={log.profiles.avatar_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" /> :
                    <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#4a2c14] font-bold text-white">
                      {username.charAt(0).toUpperCase()}
                    </div>}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#596c2c]">
                      <strong className="break-all">@{username}</strong>
                      <time dateTime={log.created_at}>{formatDateTime(log.created_at)}</time>
                    </p>
                    <Link href={"/plants/" + log.plant_id} className="mt-0.5 inline-block break-words text-lg font-extrabold text-[#4a2c14] hover:underline">
                      {log.plants.name}
                    </Link>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold " + meta.className}>
                        <span aria-hidden="true">{meta.icon}</span> {meta.label}
                      </span>
                      <span className="text-xs text-[#5b4636]">Care: {formatDate(log.action_date)}</span>
                    </div>
                  </div>
                  {user?.id === log.user_id && <FeedPostActions post={{
                    id: log.id, plant_id: log.plant_id, notes: log.notes, action_date: log.action_date,
                    action_type: log.action_type, is_private: log.is_private,
                  }} />}
                </div>

                {log.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#341705] sm:text-base">{log.notes}</p>}
                {photos.length > 0 && <PhotoCarousel photos={photos} altBase={"Photo of " + log.plants.name} />}

                <div className="mt-4 flex items-center gap-3 border-t border-[#4a2c14]/10 pt-3 text-sm">
                  {user ? <CareLogLikeButton careLogId={log.id} likeCount={likeCount}
                    likedByCurrentUser={liked} action={toggleCareLogLike} /> :
                    <span className="rounded-full bg-white/70 px-3 py-1 text-[#4a2c14]">♡ {likeCount}</span>}
                  <span className="text-xs text-[#5b4636]">Share a tip or ask a question below</span>
                </div>
                <CareLogComments careLogId={log.id} comments={log.care_log_comments ?? []}
                  currentUserId={user?.id ?? null} />
              </article>
            );
          })}
        </section>

        {totalPages > 1 && <nav aria-label="Feed pages" className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {page > 1 && <Link className="rounded-lg bg-[#455411] px-4 py-2 text-sm font-bold text-white" href={buildPageHref(page - 1)}>← Newer</Link>}
          <span className="text-sm font-semibold">Page {page} of {totalPages}</span>
          {page < totalPages && <Link className="rounded-lg bg-[#455411] px-4 py-2 text-sm font-bold text-white" href={buildPageHref(page + 1)}>Older →</Link>}
        </nav>}
      </div>
    </main>
  );
}
