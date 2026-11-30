"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import type { ActionResult } from "../app/actions/plant-actions";
import CompressedImageInput from "./CompressedImageInput";
import { CareLog } from "../types/care-log";
import SubmitButton from "./SubmitButton";

type EditCareLogButtonProps = {
  action: (
    prevState: ActionResult | null,
    formData: FormData,
  ) => Promise<ActionResult>;
  log: CareLog;
};

export default function EditCareLogButton({
  action,
  log,
}: EditCareLogButtonProps) {
  const [open, setOpen] = useState(false);
  const [selectedActionType, setSelectedActionType] = useState(
    log.action_type ?? "",
  );

  const [state, formAction, pending] = useActionState<
    ActionResult | null,
    FormData
  >(action, null);

  useEffect(() => {
    if (!state) return;

    if (state.ok) {
      toast.success(state.message);
      setOpen(false);
    } else {
      toast.error(state.message);
    }
  }, [state]);

  return (
    <>
      <button
        type="button"
        onClick={() => { setSelectedActionType(log.action_type); setOpen(true); }}
        className="edit-button"
        aria-label="Edit care log"
        title="Edit care log"
      >
        <Pencil size={16} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-3 py-4 backdrop-blur-sm sm:px-4 sm:py-6 md:py-10"
          onClick={() => {
            if (!pending) setOpen(false);
          }}
        >
          <div
            role="dialog" aria-modal="true" aria-label="Edit care log"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded bg-white p-4 text-[#341705] shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-semibold sm:text-xl">Edit Care Log</h2>

            <p className="mt-2 text-sm sm:text-base">
              Update{" "}
              <span style={{ color: "#5e6c20" }} className="font-semibold">
                {log.plant_name}
              </span>{" "}
              🥑
            </p>

            <form action={formAction} className="mt-5 space-y-4 sm:mt-6">
              <input type="hidden" name="log_id" value={log.id} />
              <input type="hidden" name="plant_id" value={log.plant_id} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`action_type_${log.id}`}
                    className="mb-2 block font-medium"
                  >
                    Log Type
                  </label>
                  <select
                    id={`action_type_${log.id}`}
                    name="action_type"
                    onChange={(event) =>
                      setSelectedActionType(event.target.value)
                    }
                    defaultValue={log.action_type}
                    required
                    className="w-full rounded border px-4 py-3 outline-none"
                  >
                    <option value="water_change">Water Change</option>
                    <option value="watered">Watered</option>
                    <option value="root_growth">Root Growth</option>
                    <option value="stem_growth">Stem Growth</option>
                    <option value="leaf_growth">Leaf Growth</option>
                    <option value="seed_crack">Seed Crack</option>
                    <option value="fertilized">Fertilized</option>
                    <option value="pruned">Pruned</option>
                    <option value="pest_check">Pest Check</option>
                    <option value="sunlight_adjusted">Sunlight Adjusted</option>
                    <option value="moved_location">Moved Location</option>
                    <option value="outdoor_transplant">
                      Outdoor Transplant
                    </option>
                    <option value="weather_note">Weather Note</option>
                    <option value="mulched">Mulched</option>
                    <option value="flowering">Flowering</option>
                    <option value="fruiting">Fruiting</option>
                    <option value="harvest">Harvest</option>
                    <option value="general_update">General Update</option>
                    <option value="repotted">Repotted</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`action_date_${log.id}`}
                    className="mb-2 block font-medium"
                  >
                    Date
                  </label>
                  <input
                    id={`action_date_${log.id}`}
                    name="action_date"
                    type="date"
                    defaultValue={log.action_date}
                    required
                    className="w-full rounded border px-4 py-3 outline-none"
                  />
                </div>
              </div>

              {selectedActionType === "repotted" && (
                <div>
                  <label className="mb-2 block font-medium">
                    New Container Type
                  </label>

                  <select
                    name="container_type"
                    className="w-full rounded border px-4 py-3 outline-none"
                    defaultValue={log.container_type ?? ""}
                  >
                    <option value="" disabled>
                      Select new container
                    </option>
                    <option value="water_jar">Water Jar</option>
                    <option value="glass_vase">Glass Vase</option>
                    <option value="small_pot">Small Pot</option>
                    <option value="medium_pot">Medium Pot</option>
                    <option value="large_pot">Large Pot</option>
                    <option value="terracotta_pot">Terracotta Pot</option>
                    <option value="ceramic_pot">Ceramic Pot</option>
                    <option value="plastic_pot">Plastic Pot</option>
                    <option value="planter_box">Planter Box</option>
                    <option value="grow_bag">Grow Bag</option>
                    <option value="outdoor_ground">Outdoor Ground</option>
                    <option value="raised_bed">Raised Bed</option>
                  </select>
                </div>
              )}

              <div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="is_private"
                    defaultChecked={log.is_private}
                    className="h-6 w-6 shrink-0"
                  />
                  <span className="font-medium">Keep this log private?</span>
                </label>

                <p className="mt-2 text-sm text-stone-500">
                  If this box is checked, this care log will not appear in the
                  feed and nobody will be able to view it but you.
                </p>
              </div>

              <div>
                <label
                  htmlFor={`notes_${log.id}`}
                  className="mb-2 block font-medium"
                >
                  Notes
                </label>
                <textarea
                  id={`notes_${log.id}`}
                  name="notes"
                  defaultValue={log.notes ?? ""}
                  rows={4}
                  className="w-full rounded border px-4 py-3 outline-none"
                  placeholder="Roots looked brighter, crack widened, stem tilted upward..."
                />
              </div>

              <section className="space-y-2 rounded border border-stone-200 bg-[#fffaf1] p-3">
                <label htmlFor={`photos_${log.id}`} className="block font-medium">Add photos</label>
                <p className="text-sm text-stone-700">New photos are added to this care log. Existing photos stay.</p>
                <CompressedImageInput id={`photos_${log.id}`} name="photos" multiple />
                {(Boolean(log.care_log_photos?.length) || Boolean(log.photo_url)) && (
                  <div className="flex flex-wrap gap-2">
                    {(log.care_log_photos?.length ? log.care_log_photos :
                      log.photo_url ? [{ id: log.id, photo_url: log.photo_url }] : []).map(photo => (
                        <img key={photo.id} src={photo.photo_url} alt="Existing care log photo" className="h-24 w-24 rounded object-cover" />
                      ))}
                  </div>
                )}
              </section>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cancel-button w-full sm:w-auto"
                  disabled={pending}
                >
                  Cancel
                </button>
                <SubmitButton
                  idleText="Save Changes"
                  pendingText="Saving changes..."
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
