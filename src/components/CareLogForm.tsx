"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import CompressedImageInput from "./CompressedImageInput";
import { createCareLog } from "../app/actions/plant-actions";
import ContainerTypeahead from "./ContainerTypeahead";
import ActionTypeahead from "./ActionTypeahead";
import SubmitButton from "./SubmitButton";

type CareLogFormProps = {
  plantId: number;
  plantStage: string | null;
  inSoil: boolean;
};

export default function CareLogForm({ plantId, plantStage, inSoil }: CareLogFormProps) {
  const [selectedActionType, setSelectedActionType] = useState("");
  const [state, formAction] = useActionState(createCareLog, null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <form action={formAction} className="mt-4 space-y-4">
      <input type="hidden" name="plant_id" value={plantId} />
      <ActionTypeahead
        plantStage={plantStage}
        inSoil={inSoil}
        defaultValue={selectedActionType}
        onChange={setSelectedActionType}
      />
      {selectedActionType === "repotted" && (
        <ContainerTypeahead name="container_type" label="New container" required />
      )}
      <div>
        <label htmlFor="care-date" className="mb-2 block font-medium">Care date</label>
        <input id="care-date" name="action_date" type="date" required
          defaultValue={new Date().toISOString().split("T")[0]}
          className="block w-full min-w-0 max-w-full rounded border px-4 py-3 outline-none" />
      </div>
      <div>
        <label htmlFor="care-notes" className="mb-2 block font-medium">Notes (optional)</label>
        <textarea id="care-notes" name="notes" rows={3}
          className="w-full rounded border px-4 py-3 outline-none" />
      </div>
      <div>
        <label htmlFor="photos" className="mb-2 block font-medium">Photos (optional)</label>
        <CompressedImageInput id="photos" name="photos" multiple />
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="is_private" className="h-5 w-5" />
        Keep this entry private
      </label>
      <SubmitButton idleText="Save care log" pendingText="Saving..." />
    </form>
  );
}
