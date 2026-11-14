"use client";

import { useState } from "react";
import Link from "next/link";

export type WeatherAreaOption = { id: number; name: string; is_active: boolean; is_default?: boolean };

export default function PlantWeatherAreaFields({
  areas,
  defaultExposed = false,
  defaultAreaId = null,
}: {
  areas: WeatherAreaOption[];
  defaultExposed?: boolean;
  defaultAreaId?: number | null;
}) {
  const [exposed, setExposed] = useState(defaultExposed);
  const selectedDefault = defaultAreaId ?? areas.find(area => area.is_default && area.is_active)?.id ?? (areas.length === 1 ? areas[0].id : null);
  return (
    <div className="space-y-3 rounded-xl border border-[#ced9b2] bg-[#f1f6e7] p-4 text-stone-900">
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="weather_exposed"
          checked={exposed}
          onChange={event => setExposed(event.target.checked)}
          className="mt-1 h-5 w-5"
        />
        <span>
          <span className="block font-semibold">Outdoor plant exposed to rain and heat</span>
          <span className="mt-1 block text-sm text-stone-600">
            Only for plants growing in soil where natural rain reaches them. Pots indoors and under cover do not qualify.
          </span>
        </span>
      </label>
      {exposed && (
        <div>
          <label className="block text-sm font-semibold" htmlFor="plant-weather-area">Which weather area?</label>
          {areas.length > 0 ? (
            <select
              key={selectedDefault ?? "none"}
              id="plant-weather-area"
              name="weather_location_id"
              defaultValue={selectedDefault === null ? "" : String(selectedDefault)}
              required
              className="mt-2 w-full rounded-lg border border-stone-300 bg-white p-3 text-base"
            >
              <option value="" disabled>Select an area</option>
              {areas.map(area => (
                <option key={area.id} value={area.id}>
                  {area.name}{area.is_default ? " (default)" : ""}{area.is_active ? "" : " (paused)"}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-2 text-sm text-amber-900">
              Add a weather area on your <Link className="font-semibold underline" href="/">dashboard</Link>, then select it here.
            </p>
          )}
          <p className="mt-2 text-xs text-stone-600">
            AvoLog records completed-day weather for this area. Rain becomes a private, automatic care note, not manual watering.
          </p>
        </div>
      )}
    </div>
  );
}
