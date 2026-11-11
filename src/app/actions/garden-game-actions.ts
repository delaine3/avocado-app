"use server";

import { createSupabaseServerClient } from "../../lib/supabase-server";
import { gardenDate, isGardenGameId, isGardenGameMode } from "../../lib/garden-games";

export type GameSaveResult = { ok: boolean; best?: number; daily?: number; message?: string };

export async function saveGardenGameResult(gameId: string, mode: string, score: number): Promise<GameSaveResult> {
  if (!isGardenGameId(gameId) || !isGardenGameMode(mode) ||
    !Number.isSafeInteger(score) || score < 0 || score > 25000) {
    return { ok: false, message: "Invalid game result." };
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to save your score." };

  // The client can request a score, but it cannot specify which user's record is updated.
  // These are personal recreational scores, not prizes or trusted competitive rankings.
  const day = gardenDate(new Date());
  const { data, error } = await supabase.rpc("save_garden_game_score", {
    p_game_id: gameId,
    p_mode: mode,
    p_score: score,
    p_day: day,
  }).single();
  if (error || !data) {
    console.error("Unable to save garden score", error);
    return { ok: false, message: "Your score couldn't be saved. Try again." };
  }
  const result = data as { saved_best: number; saved_daily: number };
  return { ok: true, best: Number(result.saved_best), daily: Number(result.saved_daily) };
}
