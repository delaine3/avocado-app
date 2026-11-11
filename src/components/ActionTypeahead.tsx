"use client";

import { useEffect, useMemo, useState } from "react";
import { getLogTypeOptionsForPlant } from "../lib/getLogTypeMeta";

type Props = {
  plantStage?: string | null;
  inSoil: boolean;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
};

export default function ActionTypeahead({
  plantStage, inSoil, defaultValue, onChange,
}: Props) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [showAll, setShowAll] = useState(false);
  const { recommended, other } = useMemo(
    () => getLogTypeOptionsForPlant({ stage: plantStage, inSoil }),
    [plantStage, inSoil],
  );

  useEffect(() => {
    if (value && ![...recommended, ...other].some((option) => option.value === value)) {
      setValue("");
      onChange?.("");
    }
  }, [value, recommended, other, onChange]);

  return (
    <div>
      <label htmlFor="care-action" className="mb-2 block font-medium">What happened?</label>
      <select
        id="care-action" name="action_type" required
        value={value}
        onChange={(event) => { setValue(event.target.value); onChange?.(event.target.value); }}
        className="w-full rounded border bg-white px-4 py-3 outline-none"
      >
        <option value="" disabled>Select a care activity</option>
        <optgroup label="Suggested activities">
          {recommended.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </optgroup>
        {showAll && (
          <optgroup label="More activities">
            {other.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </optgroup>
        )}
      </select>
      <button
        type="button"
        className="mt-2 text-sm font-semibold text-[#355c2e] underline underline-offset-2"
        onClick={() => setShowAll((previous) => !previous)}
        aria-expanded={showAll}
      >
        {showAll ? "Show suggested activities only" : "Show all care activities"}
      </button>
      <p className="mt-1 text-xs text-stone-600">Growth and observations can be recorded at any stage.</p>
    </div>
  );
}
