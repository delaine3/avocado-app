"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../../lib/supabase-server";
import type { ActionResult } from "../../actions/plant-actions";
import { validateWeatherArea } from "../../../lib/validateWeatherArea";
import { buildPlantOriginNotes, originQuestions } from "../../../lib/plant-origin";
import { containerIsSoil, containerIsWater, plantPlacement } from "../../../lib/plant-placement";

export async function createChildPlant(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "You must be logged in." };
  }

  const parentPlantId = formData.get("parent_plant_id")?.toString();
  const name = formData.get("name")?.toString().trim();
  const startedAt = formData.get("started_at")?.toString() || null;
  const requestedStage = formData.get("stage")?.toString().trim() || null;
  const requestedLocation = formData.get("location")?.toString().trim() || null;
  const containerType =
    formData.get("container_type")?.toString().trim() || null;
  const notes = formData.get("notes")?.toString().trim() || null;
  const isPrivate = formData.get("is_private") === "on";
  const inSoil = !containerIsWater(containerType) && (containerIsSoil(containerType) || formData.get("is_outside") === "on" || formData.get("in_soil") === "on");
  const weatherExposed = inSoil && (formData.get("weather_exposed") === "on" || formData.get("is_outside") === "on");
  const { stage, location } = plantPlacement({ in_soil: inSoil, weather_exposed: weatherExposed, container_type: containerType, stage: requestedStage, location: requestedLocation });
  const area = await validateWeatherArea(supabase, user.id, weatherExposed, formData.get("weather_location_id"));
  if (area.error) return { ok: false, message: area.error };

  if (!parentPlantId) {
    return { ok: false, message: "Parent plant is missing." };
  }

  if (!name) {
    return { ok: false, message: "Child plant name is required." };
  }

  if (!stage) {
    return { ok: false, message: "Child plant stage is required." };
  }

  const { data: parentPlant, error: parentError } = await supabase
    .from("plants")
    .select("id, user_id")
    .eq("id", Number(parentPlantId))
    .single();

  if (parentError || !parentPlant) {
    return { ok: false, message: "Parent plant not found." };
  }

  if (parentPlant.user_id !== user.id) {
    return { ok: false, message: "You can only split your own plants." };
  }

  const { error } = await supabase.from("plants").insert({
    name,
    started_at: startedAt,
    stage,
    location,
    container_type: containerType,
    notes,
    user_id: user.id,
    is_private: isPrivate,
    in_soil: inSoil,
    weather_exposed: weatherExposed,
    weather_location_id: area.id,
    weather_tracking_started_on: weatherExposed ? new Date().toISOString().slice(0, 10) : null,
    parent_plant_id: Number(parentPlantId),
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/");
  revalidatePath(`/plants/${parentPlantId}`);

  return { ok: true, message: `${name} was created as a child plant.` };
}
export async function createPlant(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult & { redirectTo?: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "You must be logged in." };

  const name = formData.get("name")?.toString().trim();
  const startedAt = formData.get("started_at")?.toString() || null;
  const requestedStage = formData.get("stage")?.toString().trim() || null;
  const requestedLocation = formData.get("location")?.toString().trim() || null;
  const containerType = formData.get("container_type")?.toString().trim() || null;
  const isPrivate = formData.get("is_private") === "on";
  const inSoil = !containerIsWater(containerType) && (containerIsSoil(containerType) || formData.get("is_outside") === "on" || formData.get("in_soil") === "on");
  const weatherExposed = inSoil && (formData.get("weather_exposed") === "on" || formData.get("is_outside") === "on");
  const { stage, location } = plantPlacement({ in_soil: inSoil, weather_exposed: weatherExposed, container_type: containerType, stage: requestedStage, location: requestedLocation });
  const area = await validateWeatherArea(supabase, user.id, weatherExposed, formData.get("weather_location_id"));
  if (area.error) return { ok: false, message: area.error };
  if (!name) return { ok: false, message: "Plant name is required." };
  if (!stage) return { ok: false, message: "Plant stage is required." };

  const answers: Record<string, string> = {};
  for (const question of originQuestions) {
    answers[question.name] = formData.get(question.name)?.toString() ?? "";
  }
  answers.source_detail = formData.get("source_detail")?.toString() ?? "";
  answers.avocado_variety = formData.get("avocado_variety")?.toString() ?? "";
  const notes = buildPlantOriginNotes(answers, formData.get("notes")?.toString() ?? "") || null;
  const photos = formData.getAll("photos")
    .filter((file): file is File => file instanceof File && file.size > 0);

  const { data: plant, error: plantError } = await supabase.from("plants").insert({
    name, started_at: startedAt, stage, location,
    container_type: containerType, notes, user_id: user.id, is_private: isPrivate,
    in_soil: inSoil, weather_exposed: weatherExposed, weather_location_id: area.id,
    weather_tracking_started_on: weatherExposed ? new Date().toISOString().slice(0, 10) : null,
  }).select("id").single();
  if (plantError || !plant) return { ok: false, message: plantError?.message ?? "Could not save plant." };

  // Every new plant begins with a journal entry, even if no photo is provided.
  const initialDate = startedAt || new Date().toISOString().slice(0, 10);
  const { data: firstLog, error: logError } = await supabase.from("care_logs").insert({
    plant_id: plant.id,
    user_id: user.id,
    action_type: "general_update",
    action_date: initialDate,
    notes: notes ?? "Plant added to AvoLog.",
    is_private: isPrivate,
    photo_url: null,
  }).select("id").single();

  if (logError || !firstLog) {
    // Avoid leaving a partially created plant that would be duplicated on retry.
    const { error: rollbackError } = await supabase.from("plants")
      .delete().eq("id", plant.id).eq("user_id", user.id);
    if (rollbackError) {
      return { ok: true, message: "Plant saved, but the first journal entry could not be created. Please add an entry from the plant page.", redirectTo: "/plants/" + plant.id };
    }
    return { ok: false, message: logError?.message ?? "Could not create the first journal entry." };
  }

  let photoWarning = false;
  const uploadedPhotos: { care_log_id: number; user_id: string; photo_url: string; storage_path: string }[] = [];
  for (const [index, photo] of photos.entries()) {
    const fileExt = photo.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = plant.id + "/" + firstLog.id + "-" + Date.now() + "-" + index + "." + fileExt;
    const { error: uploadError } = await supabase.storage.from("care-log-photos")
      .upload(filePath, photo, { cacheControl: "3600", upsert: false });
    if (uploadError) { photoWarning = true; continue; }
    const { data: publicPhoto } = supabase.storage.from("care-log-photos").getPublicUrl(filePath);
    uploadedPhotos.push({
      care_log_id: firstLog.id, user_id: user.id,
      photo_url: publicPhoto.publicUrl, storage_path: filePath,
    });
  }
  if (uploadedPhotos.length) {
    const { error: photosError } = await supabase.from("care_log_photos").insert(uploadedPhotos);
    if (photosError) {
      photoWarning = true;
      await supabase.storage.from("care-log-photos").remove(uploadedPhotos.map(photo => photo.storage_path));
    } else {
      const { error: primaryPhotoError } = await supabase.from("care_logs")
        .update({ photo_url: uploadedPhotos[0].photo_url })
        .eq("id", firstLog.id).eq("user_id", user.id);
      if (primaryPhotoError) photoWarning = true;
    }
  }

  revalidatePath("/");
  revalidatePath("/feed");
  revalidatePath("/farm");
  revalidatePath("/plants/" + plant.id);
  return {
    ok: true,
    message: photoWarning
      ? "Plant and first journal entry saved. Some photos could not be uploaded. You can add them from the plant page."
      : "Plant and first journal entry saved.",
    redirectTo: "/plants/" + plant.id,
  };
}
