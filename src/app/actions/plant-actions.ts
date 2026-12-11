"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import { redirect } from "next/navigation";
import { validateWeatherArea } from "../../lib/validateWeatherArea";
import { buildPlantOriginNotes, originQuestions } from "../../lib/plant-origin";
import { containerIsSoil, containerIsWater, plantPlacement } from "../../lib/plant-placement";
import { bulkActions, isCareGroup, isValidBulkDate, parseBulkPlantIds, type BulkPlant } from "../../lib/bulk-care";
export type ActionResult = {
  ok: boolean;
  message: string;
};
//delete careLog
export async function deleteCareLog(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const logId = formData.get("log_id")?.toString();
  const plantId = formData.get("plant_id")?.toString();

  if (!logId || !plantId) {
    return { ok: false, message: "Missing log ID or plant ID." };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please sign in." };
  const { data: existing, error: readError } = await supabase.from("care_logs")
    .select("weather_auto_date,action_type").eq("id", Number(logId)).eq("user_id", user.id).maybeSingle();
  if (readError || !existing) return { ok: false, message: "Care log not found." };
  if (existing.weather_auto_date || existing.action_type === "plant_updated") {
    return { ok: false, message: "Automatic rainfall entries cannot be deleted individually. Edit the weather area's tracking settings instead." };
  }

  const { error } = await supabase
    .from("care_logs")
    .delete()
    .eq("id", Number(logId)).eq("user_id", user.id);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath(`/plants/${plantId}`);

  return { ok: true, message: "Care log deleted." };
}
//delete a plant
export async function deletePlant(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const plantId = formData.get("plant_id")?.toString();

  if (!plantId) {
    return { ok: false, message: "Missing plant ID." };
  }

  const { error } = await supabase
    .from("plants")
    .delete()
    .eq("id", Number(plantId));

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/");
  revalidatePath(`/plants/${plantId}`);

  return { ok: true, message: "Plant deleted." };
}
// Editing photos uses the same gallery table as initial care-log creation.
// Uploaded objects are cleaned up when the gallery insert fails, so a failed
// upload cannot make an existing care log lose its original photos.
const photoExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/gif": "gif",
  "image/avif": "avif",
};

function getEditPhotos(formData: FormData): { photos: File[]; error?: string } {
  const photos = formData.getAll("photos")
    .filter((item): item is File => item instanceof File && item.size > 0);
  if (photos.length > 6) {
    return { photos: [], error: "Please upload no more than 6 photos at once." };
  }
  if (photos.some(photo => !Object.prototype.hasOwnProperty.call(photoExtensions, photo.type))) {
    return { photos: [], error: "Please select JPEG, PNG, WebP, GIF, HEIC, HEIF, or AVIF photos." };
  }
  const totalBytes = photos.reduce((sum, photo) => sum + photo.size, 0);
  if (totalBytes > 4 * 1024 * 1024) {
    return { photos: [], error: "Photos exceed the 4 MB upload limit. Try smaller photos." };
  }
  return { photos };
}

async function appendCareLogPhotos(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  plantId: number,
  logId: number,
  photos: File[],
): Promise<{ ok: boolean; message: string }> {
  if (!photos.length) return { ok: true, message: "" };
  const { data: log, error: readError } = await supabase.from("care_logs")
    .select("photo_url,care_log_photos(photo_url)")
    .eq("id", logId).eq("plant_id", plantId).eq("user_id", userId).maybeSingle();
  if (readError || !log) return { ok: false, message: "Could not read the existing photo gallery." };
  const paths: string[] = [];
  const rows: { care_log_id: number; user_id: string; photo_url: string; storage_path: string | null }[] = [];

  // The old single-photo field may contain a photo that was never added to the gallery.
  if (log.photo_url && !log.care_log_photos?.some(photo => photo.photo_url === log.photo_url)) {
    rows.push({ care_log_id: logId, user_id: userId, photo_url: log.photo_url, storage_path: null });
  }

  for (const [index, photo] of photos.entries()) {
    const filePath = `${plantId}/${logId}-${crypto.randomUUID()}-${index}.${photoExtensions[photo.type]}`;
    const { error } = await supabase.storage.from("care-log-photos")
      .upload(filePath, photo, { contentType: photo.type, cacheControl: "3600", upsert: false });
    if (error) {
      if (paths.length) await supabase.storage.from("care-log-photos").remove(paths);
      return { ok: false, message: "Could not upload photos: " + error.message };
    }
    paths.push(filePath);
    const { data } = supabase.storage.from("care-log-photos").getPublicUrl(filePath);
    rows.push({ care_log_id: logId, user_id: userId, photo_url: data.publicUrl, storage_path: filePath });
  }

  const { error: insertError } = await supabase.from("care_log_photos").insert(rows);
  if (insertError) {
    await supabase.storage.from("care-log-photos").remove(paths);
    return { ok: false, message: "Could not save photo gallery: " + insertError.message };
  }
  // Keep the legacy preview populated without replacing any existing photo.
  if (!log.photo_url) {
    const { error: previewError } = await supabase.from("care_logs")
      .update({ photo_url: rows[0].photo_url })
      .eq("id", logId).eq("user_id", userId).is("photo_url", null);
    if (previewError) console.warn("Could not update the legacy photo preview", previewError.message);
  }
  return { ok: true, message: "" };
}

//Update a CareLog
export async function updateCareLog(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();

  const logId = Number(formData.get("log_id"));
  const plantId = Number(formData.get("plant_id"));
  const actionType = formData.get("action_type")?.toString();
  const actionDate = formData.get("action_date")?.toString();
  const notes = formData.get("notes")?.toString().trim() || null;
  const containerType = formData.get("container_type")?.toString();
  const isPrivate = formData.get("is_private") === "on";
  const { photos, error: photoError } = getEditPhotos(formData);
  if (photoError) return { ok: false, message: photoError };

  if (!Number.isSafeInteger(logId) || logId < 1 ||
      !Number.isSafeInteger(plantId) || plantId < 1 || !actionType || !actionDate) {
    return { ok: false, message: "Missing or invalid required fields." };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please sign in." };

  const { data: existing, error: readError } = await supabase.from("care_logs")
    .select("id,plant_id,weather_auto_date,weather_auto_at,action_type")
    .eq("id", logId).eq("plant_id", plantId).eq("user_id", user.id).maybeSingle();
  if (readError || !existing) return { ok: false, message: "Care log not found." };
  if (existing.weather_auto_date || existing.weather_auto_at || existing.action_type === "plant_updated") {
    return { ok: false, message: "Automatic rain and plant history entries are read-only." };
  }

  // Save the textual edit first. If photos fail, the existing photos and
  // the edited log remain intact, and the error states which part failed.
  const { data: updatedLog, error } = await supabase
    .from("care_logs")
    .update({ action_type: actionType, action_date: actionDate, notes, is_private: isPrivate })
    .eq("id", logId).eq("plant_id", plantId).eq("user_id", user.id)
    .is("weather_auto_date", null).is("weather_auto_at", null)
    .neq("action_type", "plant_updated")
    .select("id").maybeSingle();

  if (error || !updatedLog) {
    return { ok: false, message: error?.message ?? "Care log could not be updated." };
  }

  const uploaded = await appendCareLogPhotos(supabase, user.id, plantId, logId, photos);
  if (!uploaded.ok) {
    revalidatePath(`/plants/${plantId}`);
    revalidatePath("/");
    revalidatePath("/feed");
    return { ok: false, message: "Care log text saved, but " + uploaded.message.toLowerCase() };
  }

  if (actionType === "repotted" && containerType) {
    const plantUpdateError = await repotPlant(supabase, user.id, plantId, containerType);

    if (plantUpdateError) {
      revalidatePath(`/plants/${plantId}`);
      return { ok: false, message: "Care log saved, but the plant's container could not be updated: " + plantUpdateError.message };
    }
  }

  revalidatePath(`/plants/${plantId}`);
  revalidatePath("/");
  revalidatePath("/feed");
  return { ok: true, message: photos.length ? "Care log updated with photos." : "Care log updated." };
}

//Update a plant
export async function updatePlant(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();

  const plantId = formData.get("plant_id")?.toString();
  const name = formData.get("name")?.toString().trim();
  const startedAt = formData.get("started_at")?.toString() || null;
  const requestedStage = formData.get("stage")?.toString().trim() || null;
  const requestedLocation = formData.get("location")?.toString().trim() || null;
  const containerType =
    formData.get("container_type")?.toString().trim() || null;
  const existingNotes = formData.get("notes")?.toString().trim() || "";
  const answers: Record<string, string> = {};
  for (const question of originQuestions) answers[question.name] = formData.get(question.name)?.toString() ?? "";
  answers.source_detail = formData.get("source_detail")?.toString() ?? "";
  answers.avocado_variety = formData.get("avocado_variety")?.toString() ?? "";
  const extraStory = buildPlantOriginNotes(answers);
  const notes = [existingNotes, extraStory].filter(Boolean).join("\n") || null;
  const isPrivate = formData.get("is_private") === "on";
  let inSoil = formData.get("in_soil") === "on";
  const weatherExposed = formData.get("weather_exposed") === "on";
  const healthStatus = formData.get("health_status")?.toString().trim();
  let plantStatus = formData.get("plant_status")?.toString().trim();

  const validHealthStatuses = ["healthy", "struggling", "recovering", "dead"];

  const validPlantStatuses = ["active", "gifted", "archived"];

  if (!healthStatus || !validHealthStatuses.includes(healthStatus)) {
    return { ok: false, message: "Invalid health status" };
  }

  if (!plantStatus || !validPlantStatuses.includes(plantStatus)) {
    return { ok: false, message: "Invalid plant status" };
  }
  const { photos, error: photoError } = getEditPhotos(formData);
  if (photoError) return { ok: false, message: photoError };
  if (!plantId || !name) {
    return { ok: false, message: "Plant ID and name are required." };
  }
  if (healthStatus == "dead") {
    plantStatus = "archived";
  }
  if (containerIsWater(containerType)) inSoil = false;
  else if (containerIsSoil(containerType)) inSoil = true;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please sign in." };
  const { data: current, error: currentError } = await supabase.from("plants")
    .select("in_soil,weather_exposed,weather_location_id,weather_tracking_started_on,stage,location,container_type")
    .eq("id", Number(plantId)).eq("user_id", user.id).maybeSingle();
  if (currentError || !current) return { ok: false, message: "Plant not found." };

  const keepWeather = inSoil && weatherExposed;
  const { stage, location } = plantPlacement({ in_soil: inSoil, weather_exposed: keepWeather, container_type: containerType, stage: requestedStage, location: requestedLocation }, current);
  const requestedArea = formData.get("weather_location_id");
  const area = await validateWeatherArea(supabase, user.id, keepWeather,
    requestedArea ?? (current.weather_location_id === null ? null : String(current.weather_location_id)));
  if (area.error) return { ok: false, message: area.error };
  const { error } = await supabase
    .from("plants")
    .update({
      name,
      started_at: startedAt,
      stage,
      location,
      container_type: containerType,
      notes,
      is_private: isPrivate,
      in_soil: inSoil,
      weather_exposed: keepWeather,
      weather_location_id: keepWeather ? area.id : null,
      weather_tracking_started_on: keepWeather
        ? (current.weather_tracking_started_on ?? new Date().toISOString().slice(0, 10))
        : null,
      health_status: healthStatus,
      plant_status: plantStatus,
    })
    .eq("id", Number(plantId)).eq("user_id", user.id);

  if (error) {
    return { ok: false, message: error.message };
  }

  // The database trigger already records field edits in the private plant
  // history. Attach profile-edit photos as a separate private journal event
  // so they appear in the plant timeline and the dashboard preview.
  if (photos.length) {
    const { data: photoLog, error: createError } = await supabase.from("care_logs")
      .insert({
        plant_id: Number(plantId),
        user_id: user.id,
        action_type: "general_update",
        action_date: new Date().toISOString().slice(0, 10),
        notes: "Photos added while editing this plant.",
        is_private: true,
        photo_url: null,
      })
      .select("id").single();
    if (createError || !photoLog) {
      revalidatePath("/");
      revalidatePath(`/plants/${plantId}`);
      return { ok: false, message: "Plant updated, but its photo journal entry could not be created: " +
        (createError?.message ?? "Please try adding the photos again.") };
    }
    const uploaded = await appendCareLogPhotos(supabase, user.id, Number(plantId), photoLog.id, photos);
    if (!uploaded.ok) {
      await supabase.from("care_logs").delete().eq("id", photoLog.id).eq("user_id", user.id);
      revalidatePath("/");
      revalidatePath(`/plants/${plantId}`);
      return { ok: false, message: "Plant updated, but " + uploaded.message.toLowerCase() };
    }
  }

  revalidatePath("/");
  revalidatePath(`/plants/${plantId}`);
  revalidatePath("/feed");

  return { ok: true, message: photos.length ? "Plant updated with new photos." : "Plant updated." };
}
async function repotPlant(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string, plantId: number, containerType: string) {
  const { data: current, error } = await supabase.from("plants")
    .select("in_soil,weather_exposed,weather_location_id,weather_tracking_started_on,stage,location,container_type")
    .eq("id", plantId).eq("user_id", userId).maybeSingle();
  if (error || !current) return { message: error?.message ?? "Plant not found." };
  const inSoil = containerIsSoil(containerType);
  const keepWeather = inSoil && containerType === "outdoor_ground";
  const area = await validateWeatherArea(supabase, userId, keepWeather, current.weather_location_id == null ? null : String(current.weather_location_id));
  const exposed = keepWeather && !area.error && area.id !== null;
  const placement = plantPlacement({ ...current, in_soil: inSoil, weather_exposed: exposed, container_type: containerType }, current);
  const { error: updateError } = await supabase.from("plants").update({
    ...placement, container_type: containerType, in_soil: inSoil,
    weather_exposed: exposed, weather_location_id: exposed ? area.id : null,
    weather_tracking_started_on: exposed ? (current.weather_tracking_started_on ?? new Date().toISOString().slice(0, 10)) : null,
  }).eq("id", plantId).eq("user_id", userId);
  return updateError;
}

// Fetch the complete owned plant list on demand, independent of dashboard pagination.
export async function listBulkCarePlants(): Promise<{ plants: BulkPlant[]; error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { plants: [], error: "Please sign in." };
  const plants: BulkPlant[] = [];
  const pageSize = 500;
  let lastId = 0;
  while (true) {
    const { data, error } = await supabase.from("plants")
      .select("id,name,in_soil,location,stage,plant_status")
      .eq("user_id", user.id).gt("id", lastId).order("id").limit(pageSize);
    if (error || !data) return { plants: [], error: "Could not load your plants. Please try again." };
    plants.push(...data as BulkPlant[]);
    if (data.length < pageSize) break;
    lastId = data[data.length - 1].id;
  }
  plants.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) || a.id - b.id);
  return { plants };
}

// The submitted IDs are the exact recipients. Never infer "all" from an empty selection.
export async function createCareLogForAllPlants(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "You must be logged in." };

  const actionType = String(formData.get("action_type") ?? "");
  const actionDate = String(formData.get("action_date") ?? "");
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const isPrivate = formData.get("is_private") === "on";
  const careGroup = String(formData.get("care_group") ?? "");
  const plantIds = parseBulkPlantIds(formData.get("plant_ids"));
  if (!plantIds) return { ok: false, message: "Select at least one plant." };
  if (!isCareGroup(careGroup) || !bulkActions[careGroup].some(a => a.value === actionType) ||
      !isValidBulkDate(actionDate) || (notes && notes.length > 5000)) {
    return { ok: false, message: "Check the activity, date and notes (maximum 5,000 characters)." };
  }

  // Verify every recipient belongs to this user and still matches the care group.
  // Small chunks keep the API URL bounded for larger gardens.
  for (let offset = 0; offset < plantIds.length; offset += 200) {
    const ids = plantIds.slice(offset, offset + 200);
    let query = supabase.from("plants").select("id").eq("user_id", user.id).in("id", ids);
    if (careGroup !== "all") query = query.eq("in_soil", careGroup === "soil");
    const { data, error } = await query;
    if (error || data?.length !== ids.length) {
      return { ok: false, message: "Some selected plants are no longer available or have changed groups. Reopen Bulk Log to refresh your selection. Nothing was saved." };
    }
  }

  const logsToInsert = plantIds.map(plantId => ({
    plant_id: plantId,
    user_id: user.id,
    action_type: actionType,
    action_date: actionDate,
    is_private: isPrivate,
    notes,
  }));

  const { error } = await supabase.from("care_logs").insert(logsToInsert);
  if (error) return { ok: false, message: error.message };

  revalidatePath("/");
  revalidatePath("/feed");
  for (const plantId of plantIds) revalidatePath(`/plants/${plantId}`);

  return { ok: true, message: `Care log added to ${plantIds.length} ${plantIds.length === 1 ? "plant" : "plants"}.` };
}

//Create Care Log
export async function createCareLog(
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

  const plantId = formData.get("plant_id")?.toString();
  const actionType = formData.get("action_type")?.toString();
  const actionDate = formData.get("action_date")?.toString();
  const notes = formData.get("notes")?.toString().trim() || null;
  const containerType =
    formData.get("container_type")?.toString().trim() || null;
  const isPrivate = formData.get("is_private") === "on";

  const photos = formData
    .getAll("photos")
    .filter((file): file is File => file instanceof File && file.size > 0);

  if (!plantId || !actionType || !actionDate) {
    return {
      ok: false,
      message: "Plant ID, log type, and care date are required.",
    };
  }

  const { data: createdLog, error } = await supabase
    .from("care_logs")
    .insert({
      plant_id: Number(plantId),
      user_id: user.id,
      action_type: actionType,
      action_date: actionDate,
      notes,
      is_private: isPrivate,
      photo_url: null,
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false, message: error.message };
  }

  const uploadedPhotos: {
    care_log_id: number;
    user_id: string;
    photo_url: string;
    storage_path: string;
  }[] = [];

  for (const [index, photo] of photos.entries()) {
    const fileExt = photo.name.split(".").pop();
    const filePath = `${plantId}/${createdLog.id}-${Date.now()}-${index}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("care-log-photos")
      .upload(filePath, photo, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return { ok: false, message: uploadError.message };
    }

    const { data } = supabase.storage
      .from("care-log-photos")
      .getPublicUrl(filePath);

    uploadedPhotos.push({
      care_log_id: createdLog.id,
      user_id: user.id,
      photo_url: data.publicUrl,
      storage_path: filePath,
    });
  }

  if (uploadedPhotos.length > 0) {
    const { error: photosError } = await supabase
      .from("care_log_photos")
      .insert(uploadedPhotos);

    if (photosError) {
      return { ok: false, message: photosError.message };
    }

    const { error: updatePhotoError } = await supabase
      .from("care_logs")
      .update({
        photo_url: uploadedPhotos[0].photo_url,
      })
      .eq("id", createdLog.id);

    if (updatePhotoError) {
      return { ok: false, message: updatePhotoError.message };
    }
  }

  if (actionType === "repotted" && containerType) {
    const plantUpdateError = await repotPlant(supabase, user.id, Number(plantId), containerType);

    if (plantUpdateError) {
      return { ok: false, message: plantUpdateError.message };
    }
  }

  revalidatePath(`/plants/${plantId}`);
  revalidatePath("/");
  revalidatePath("/feed");

  redirect(`/plants/${plantId}`);
}

//likes
export async function toggleCareLogLike(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();

  const careLogId = formData.get("care_log_id")?.toString();

  if (!careLogId) {
    return { ok: false, message: "Missing care log ID." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "You must be logged in." };
  }

  const { data: existingLike, error: existingLikeError } = await supabase
    .from("care_log_likes")
    .select("id")
    .eq("care_log_id", Number(careLogId))
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingLikeError) {
    return { ok: false, message: existingLikeError.message };
  }

  if (existingLike) {
    const { error } = await supabase
      .from("care_log_likes")
      .delete()
      .eq("id", existingLike.id);

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/feed");
    return { ok: true, message: "Like removed." };
  }

  const { error } = await supabase.from("care_log_likes").insert({
    care_log_id: Number(careLogId),
    user_id: user.id,
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/feed");
  return { ok: true, message: "Liked." };
}
//Comments
export async function createCareLogComment(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();

  const careLogId = formData.get("care_log_id")?.toString();
  const body = formData.get("body")?.toString().trim();

  if (!careLogId || !body) {
    return { ok: false, message: "Comment cannot be empty." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "You must be logged in." };
  }

  const { error } = await supabase.from("care_log_comments").insert({
    care_log_id: Number(careLogId),
    user_id: user.id,
    body,
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/feed");

  return { ok: true, message: "Comment added." };
}
