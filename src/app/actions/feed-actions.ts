"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../lib/supabase-server";

export type FeedActionResult = { ok: boolean; message: string };

function idOrNull(input: unknown): number | null {
  const n = Number(input);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
function refreshFeed(plantId?: number) {
  revalidatePath("/feed");
  revalidatePath("/");
  if (plantId) revalidatePath("/plants/" + plantId);
}

export async function createFeedComment(
  _previous: FeedActionResult | null,
  formData: FormData,
): Promise<FeedActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to comment." };
  const careLogId = idOrNull(formData.get("care_log_id"));
  const parentId = formData.get("parent_comment_id") ? idOrNull(formData.get("parent_comment_id")) : null;
  const body = String(formData.get("body") ?? "").trim();
  if (!careLogId || !body || body.length > 1000) {
    return { ok: false, message: "Comments must be between 1 and 1,000 characters." };
  }
  if (formData.get("parent_comment_id") && !parentId)
    return { ok: false, message: "Invalid reply." };

  const { data: log, error: logError } = await supabase.from("care_logs")
    .select("id,is_private,plants!inner(is_private)")
    .eq("id", careLogId).eq("is_private", false).eq("plants.is_private", false).maybeSingle();
  if (logError || !log) return { ok: false, message: "This public post is unavailable." };

  if (parentId) {
    const { data: parent, error } = await supabase.from("care_log_comments")
      .select("id,care_log_id,parent_comment_id").eq("id", parentId).maybeSingle();
    if (error || !parent || parent.care_log_id !== careLogId || parent.parent_comment_id !== null)
      return { ok: false, message: "You can only reply directly to a top-level comment on this post." };
  }

  const { error } = await supabase.from("care_log_comments").insert({
    care_log_id: careLogId, parent_comment_id: parentId, user_id: user.id, body,
  });
  if (error) return { ok: false, message: "Couldn't post your comment. Check your connection and try again." };
  refreshFeed();
  return { ok: true, message: "Comment posted." };
}

export async function editFeedComment(commentId: number, bodyText: string): Promise<FeedActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to edit your comment." };
  const id = idOrNull(commentId), body = bodyText.trim();
  if (!id || !body || body.length > 1000) return { ok: false, message: "Enter 1 to 1,000 characters." };

  const { data, error } = await supabase.from("care_log_comments")
    .update({ body, edited_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Couldn't edit that comment." };
  refreshFeed();
  return { ok: true, message: "Comment updated." };
}

export async function deleteFeedComment(commentId: number): Promise<FeedActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to delete your comment." };
  const id = idOrNull(commentId);
  if (!id) return { ok: false, message: "Invalid comment." };
  const { data, error } = await supabase.from("care_log_comments")
    .delete().eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Couldn't delete that comment." };
  refreshFeed();
  return { ok: true, message: "Comment deleted." };
}

export async function updateFeedPost(input: {
  id: number; notes: string; action_date: string; action_type: string; is_private: boolean;
}): Promise<FeedActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to edit your post." };
  const id = idOrNull(input.id);
  const allowedActions = [
    "watered", "water_change", "root_growth", "leaf_growth", "seed_crack",
    "stem_growth", "repotted", "fertilized", "pruned", "pest_check",
    "sunlight_adjusted", "moved_location", "outdoor_transplant", "weather_note",
    "mulched", "flowering", "fruiting", "harvest", "general_update",
  ];
  if (!id || !allowedActions.includes(input.action_type) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.action_date) || !Number.isFinite(Date.parse(input.action_date)) ||
      input.notes.length > 5000) {
    return { ok: false, message: "Check your date, activity and note (maximum 5,000 characters)." };
  }
  const { data, error } = await supabase.from("care_logs")
    .update({
      notes: input.notes.trim() || null,
      action_date: input.action_date,
      action_type: input.action_type,
      is_private: input.is_private,
    })
    .eq("id", id).eq("user_id", user.id).is("weather_auto_date", null).neq("action_type", "plant_updated")
    .select("plant_id").maybeSingle();
  if (error || !data) return { ok: false, message: "Couldn't update this post, or it is an automatic weather record." };
  refreshFeed(data.plant_id);
  return { ok: true, message: "Post updated." };
}

export async function deleteFeedPost(postId: number): Promise<FeedActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to delete your post." };
  const id = idOrNull(postId);
  if (!id) return { ok: false, message: "Invalid post." };
  const { data, error } = await supabase.from("care_logs")
    .delete().eq("id", id).eq("user_id", user.id).is("weather_auto_date", null)
    .select("plant_id").maybeSingle();
  if (error || !data) return { ok: false, message: "Couldn't delete this post." };
  refreshFeed(data.plant_id);
  return { ok: true, message: "Post deleted." };
}
