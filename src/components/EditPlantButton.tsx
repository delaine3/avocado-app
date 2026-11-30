"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import type { ActionResult } from "../app/actions/plant-actions";
import PlantStageTypeahead from "./PlantStageTypeahead";
import ContainerTypeahead from "./ContainerTypeahead";
import { Plant } from "../types/plant";
import SubmitButton from "./SubmitButton";
import PlantWeatherAreaFields, { type WeatherAreaOption } from "./PlantWeatherAreaFields";
import { originQuestions } from "../lib/plant-origin";
import CompressedImageInput from "./CompressedImageInput";

type EditPlantButtonProps = {
  action: (
    prevState: ActionResult | null,
    formData: FormData,
  ) => Promise<ActionResult>;
  plant: Plant;
  weatherAreas: WeatherAreaOption[];
};

export default function EditPlantButton({
  action,
  plant,
  weatherAreas,
}: EditPlantButtonProps) {
  const [open, setOpen] = useState(false);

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
        onClick={() => setOpen(true)}
        aria-label="Edit plant"
        className="edit-button"
      >
        <Pencil size={16} />
      </button>

      {open && (
        <div className="modal-overlay" onClick={() => { if (!pending) setOpen(false); }}>
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded p-4 shadow-2xl sm:p-6"
            role="dialog" aria-modal="true" aria-label="Edit plant"
            style={{ backgroundColor: "#fffaf1", color: "#341705" }}
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-lg font-semibold sm:text-xl">Edit Plant</h3>

            <p className="mt-2 text-sm sm:text-base">
              Update your plant profile.
            </p>

            <form action={formAction} className="mt-5 space-y-4 sm:mt-6">
              <input type="hidden" name="plant_id" value={plant.id} />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor={`name_${plant.id}`}
                    className="mb-2 block font-medium"
                  >
                    Name
                  </label>
                  <input
                    id={`name_${plant.id}`}
                    name="name"
                    type="text"
                    defaultValue={plant.name}
                    required
                    className="w-full rounded border px-4 py-3 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`started_at_${plant.id}`}
                    className="mb-2 block font-medium"
                  >
                    Started Date
                  </label>
                  <input
                    id={`started_at_${plant.id}`}
                    name="started_at"
                    type="date"
                    defaultValue={plant.started_at ?? ""}
                    className="w-full rounded border px-4 py-3 outline-none"
                  />
                </div>

                <PlantStageTypeahead defaultValue={plant.stage} />

                <div>
                  <label
                    htmlFor={`location_${plant.id}`}
                    className="mb-2 block font-medium"
                  >
                    Location
                  </label>
                  <input
                    id={`location_${plant.id}`}
                    name="location"
                    type="text"
                    defaultValue={plant.location ?? ""}
                    className="w-full rounded border px-4 py-3 outline-none"
                    placeholder="Kitchen, bedroom, windowsill..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    className="mb-2 block fs-1"
                    htmlFor={`health_status_${plant.id}`}
                  >
                    Health
                  </label>

                  <select
                    className="w-full rounded border px-4 py-3 outline-none"
                    id={`health_status_${plant.id}`}
                    name="health_status"
                    defaultValue={plant.health_status}
                  >
                    <option value="healthy">Healthy</option>
                    <option value="struggling">Struggling</option>
                    <option value="recovering">Recovering</option>
                    <option value="dead">Dead</option>
                  </select>
                </div>
                <div>
                  <label
                    className="mb-2 block font-medium"
                    htmlFor={`plant_status_${plant.id}`}
                  >
                    Plant Status
                  </label>

                  <select
                    className="w-full rounded border px-4 py-3 outline-none"
                    id={`plant_status_${plant.id}`}
                    name="plant_status"
                    defaultValue={plant.plant_status}
                  >
                    <option value="active">Active</option>
                    <option value="gifted">Gifted</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <ContainerTypeahead defaultValue={plant.container_type} />

              <details className="rounded-xl border border-[#c9d7ac] bg-white/70 p-4">
                <summary className="cursor-pointer font-semibold">Add to this plant&apos;s story</summary>
                <p className="mt-2 text-sm text-stone-600">Answer any questions you know. Your answers will be added to the existing notes.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {originQuestions.map(question => (
                    <div key={question.name} className="min-w-0">
                      <label htmlFor={`edit-${plant.id}-${question.name}`} className="mb-1 block text-sm font-medium">{question.label}</label>
                      <select id={`edit-${plant.id}-${question.name}`} name={question.name}
                        defaultValue="" className="w-full min-w-0 max-w-full rounded border bg-white px-3 py-2">
                        {question.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
                <label className="mt-4 block text-sm font-medium" htmlFor={`edit-${plant.id}-source-detail`}>Where exactly did it come from?</label>
                <input id={`edit-${plant.id}-source-detail`} name="source_detail" maxLength={250}
                  className="mt-1 w-full min-w-0 max-w-full rounded border px-3 py-2" />
                <label className="mt-3 block text-sm font-medium" htmlFor={`edit-${plant.id}-variety`}>Variety (if known)</label>
                <input id={`edit-${plant.id}-variety`} name="avocado_variety" maxLength={120}
                  className="mt-1 w-full min-w-0 max-w-full rounded border px-3 py-2" />
              </details>

              <div>
                <label
                  htmlFor={`notes_${plant.id}`}
                  className="mb-2 block font-medium"
                >
                  Notes
                </label>
                <textarea
                  id={`notes_${plant.id}`}
                  name="notes"
                  rows={5}
                  defaultValue={plant.notes ?? ""}
                  className="w-full rounded border px-4 py-3 outline-none"
                  placeholder="Earth is recovering, Future Tree is cracking, Flora is thriving..."
                />
              </div>

              <section className="space-y-2 rounded border border-[#c9d7ac] bg-white/60 p-4">
                <label htmlFor={`edit-plant-photos-${plant.id}`} className="block font-medium">Add plant photos</label>
                <p className="text-sm text-stone-700">New photos appear in your plant journal and on its dashboard card. Your new photo entry stays off the public feed; existing photos are preserved.</p>
                <CompressedImageInput id={`edit-plant-photos-${plant.id}`} name="photos" multiple />
              </section>

              <div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="in_soil"
                    defaultChecked={plant.in_soil}
                    className="h-6 w-6"
                  />
                  <span className="font-medium">This plant is in soil</span>
                </label>

                <p className="mt-2 text-sm text-stone-500">
                  Soil plants get watered. Water-propagation plants get water
                  changes.
                </p>
              </div>

              <PlantWeatherAreaFields
                areas={weatherAreas}
                defaultExposed={plant.weather_exposed ?? false}
                defaultAreaId={plant.weather_location_id ?? null}
              />
              <div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="is_private"
                    defaultChecked={plant.is_private}
                    className="h-6 w-6"
                  />
                  <span className="font-medium">Keep this plant private?</span>
                </label>

                <p className="mt-2 text-sm text-stone-500">
                  If this box is checked, this plant and its care logs will not
                  appear in the feed.
                </p>
              </div>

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
                  pendingText="Saving Plant..."
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
