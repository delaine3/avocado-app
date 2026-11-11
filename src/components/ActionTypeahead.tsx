"use client";

import { useMemo } from "react";
import { getLogTypeOptionsForPlant } from "../lib/getLogTypeMeta";

type Props = {
  plantStage?: string | null;
  inSoil: boolean;
  value: string;
  onChange: (value: string) => void;
};

export default function ActionTypeahead({ plantStage, inSoil, value, onChange }: Props) {
  const { recommended } = useMemo(
    () => getLogTypeOptionsForPlant({ stage: plantStage, inSoil }),
    [plantStage, inSoil],
  );

  return (
    <div>
      <label htmlFor="care-action" className="mb-2 block font-medium">What happened?</label>
      <select
        id="care-action" name="action_type" required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 max-w-full rounded border bg-white px-4 py-3 outline-none"
      >
        <option value="" disabled>Select a care activity</option>
        {recommended.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <p className="mt-1 text-xs text-stone-600">
        Activities reflect this plant&apos;s stage and growing medium.
      </p>
    </div>
  );
}
