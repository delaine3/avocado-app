"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import PlantStageTypeahead from "@/src/components/PlantStageTypeahead";
import ContainerTypeahead from "@/src/components/ContainerTypeahead";
import SubmitButton from "@/src/components/SubmitButton";
import { createPlant } from "@/src/app/plants/new/actions";
import LoadingLink from "./LoadingLink";
import CompressedImageInput from "./CompressedImageInput";
import PlantWeatherAreaFields, { type WeatherAreaOption } from "./PlantWeatherAreaFields";
import { originQuestions } from "@/src/lib/plant-origin";

export default function NewPlantForm({ weatherAreas }: { weatherAreas: WeatherAreaOption[] }) {
  const [state, formAction] = useActionState(createPlant, null);
  const router = useRouter();
  const [outside, setOutside] = useState(false);

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message);
      if (state.redirectTo) router.push(state.redirectTo);
    } else toast.error(state.message);
  }, [state, router]);

  return (
    <form action={formAction} className="field-form rounded">
      <div>
        <label htmlFor="name" className="mb-2 block font-medium">Name</label>
        <input id="name" name="name" type="text" required
          className="w-full min-w-0 max-w-full rounded border px-4 py-3 outline-none"
          placeholder="Earth" />
      </div>
      <div className="min-w-0">
        <label htmlFor="started_at" className="mb-2 block font-medium">Start date</label>
        <input id="started_at" name="started_at" type="date"
          className="block w-full min-w-0 max-w-full rounded border px-4 py-3 outline-none" />
      </div>
      <PlantStageTypeahead />
      <label className="flex items-center gap-3 rounded-lg border border-[#ced9b2] bg-[#f1f6e7] p-3">
        <input type="checkbox" name="is_outside" checked={outside} onChange={event => setOutside(event.target.checked)} className="h-5 w-5" />
        <span><strong className="block">Growing outside</strong><span className="block text-xs text-stone-600">Automatically use the default outdoor weather area. For covered plants, leave this off.</span></span>
      </label>
      <div>
        <label htmlFor="location" className="mb-2 block font-medium">Location</label>
        <input id="location" name="location" type="text"
          className="w-full min-w-0 max-w-full rounded border px-4 py-3 outline-none"
          placeholder="Sunroom" />
      </div>
      <ContainerTypeahead />
      <label className="flex items-center gap-3">
        <input type="checkbox" name="in_soil" className="h-5 w-5" />
        <span className="font-medium">This plant is in soil</span>
      </label>
      {!outside && <PlantWeatherAreaFields areas={weatherAreas} />}
      {outside && <p className="rounded-lg bg-[#edf4e3] p-3 text-sm">🌦️ Outdoor weather tracking will use your default area. Change the area later in Edit Plant if needed.</p>}
      <label className="flex items-center gap-3">
        <input type="checkbox" name="is_private" className="h-5 w-5" />
        <span className="font-medium">Keep this plant private</span>
      </label>

      <section className="space-y-4 rounded-xl border border-[#c9d7ac] bg-white/50 p-4">
        <div>
          <h2 className="text-lg font-bold">A little about this plant</h2>
          <p className="mt-1 text-sm text-stone-600">
            Optional. Tap a few answers and we&apos;ll write the first notes for you.
            Skip anything you don&apos;t know.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {originQuestions.map(question => (
            <div key={question.name} className="min-w-0">
              <label htmlFor={question.name} className="mb-1 block text-sm font-semibold">{question.label}</label>
              <select id={question.name} name={question.name} defaultValue=""
                className="w-full min-w-0 max-w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base">
                {question.options.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <details className="rounded-lg bg-white/70 p-3">
          <summary className="cursor-pointer text-sm font-semibold">Add more details (optional)</summary>
          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="source_detail" className="mb-1 block text-sm font-medium">Where exactly did it come from?</label>
              <input id="source_detail" name="source_detail" maxLength={250} type="text"
                placeholder="Shop, town, farm or person"
                className="w-full min-w-0 max-w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label htmlFor="avocado_variety" className="mb-1 block text-sm font-medium">Variety, if known</label>
              <input id="avocado_variety" name="avocado_variety" maxLength={120} type="text"
                placeholder="e.g. Hass, Fuerte, unknown"
                className="w-full min-w-0 max-w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label htmlFor="notes" className="mb-1 block text-sm font-medium">Anything else?</label>
              <textarea id="notes" name="notes" rows={3}
                className="w-full min-w-0 max-w-full rounded border px-3 py-2"
                placeholder="Any other details worth remembering" />
            </div>
          </div>
        </details>
      </section>

      <section className="space-y-2 rounded-xl border border-[#c9d7ac] bg-white/50 p-4">
        <h2 className="text-lg font-bold">First photo</h2>
        <p className="text-sm text-stone-600">Optional. Your photo and the answers above become this plant&apos;s first journal entry.</p>
        <CompressedImageInput id="first-plant-photo" name="photos" multiple />
      </section>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <SubmitButton idleText="Save plant" pendingText="Saving plant..." />
        <LoadingLink href="/" className="cancel-button text-center">Cancel</LoadingLink>
      </div>
    </form>
  );
}
