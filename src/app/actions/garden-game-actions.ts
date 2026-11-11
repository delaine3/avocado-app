"use server";

import { createSupabaseServerClient } from "../../lib/supabase-server";

const games = new Set(["seeds", "butterflies", "bunny", "fireflies"]);
const modes = new Set(["cozy", "arcade"]);
export type GameScore = { game_id: string; mode: string; best_score: number };

export async function saveGardenGameScore(game: string, mode: string, score: number):
  Promise<{ ok: boolean; best: number; message?: string }> {
  if (!games.has(game) || !modes.has(mode) || !Number.isSafeInteger(score) || score < 0 || score > 100000)
    return { ok: false, best: 0, message: "Invalid game score." };
  const db = await createSupabaseServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, best: 0, message: "Sign in to save your personal best." };
  const { data: old, error: readError } = await db.from("garden_game_scores")
    .select("best_score").eq("user_id", user.id).eq("game_id", game).eq("mode", mode).maybeSingle();
  if (readError) return { ok: false, best: 0, message: "Scores are unavailable. Please try again later." };
  const best = Math.max(old?.best_score ?? 0, score);
  const { error } = await db.from("garden_game_scores").upsert({
    user_id: user.id, game_id: game, mode, best_score: best, played_at: new Date().toISOString(),
  }, { onConflict: "user_id,game_id,mode" });
  if (error) return { ok: false, best: old?.best_score ?? 0, message: "Could not save your score." };
  return { ok: true, best };
}
