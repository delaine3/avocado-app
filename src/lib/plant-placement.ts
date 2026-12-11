export const WATER_LOCATION_DEFAULT = "Laundry room";

export function containerIsSoil(container: string | null) {
  return ["pot", "grow_bag", "outdoor_ground", "small_pot", "medium_pot",
    "large_pot", "terracotta_pot", "ceramic_pot", "plastic_pot", "planter_box"].includes(container ?? "");
}

export function containerIsWater(container: string | null) {
  return ["water_glass", "water_jar", "glass_vase"].includes(container ?? "");
}

type Placement = {
  in_soil: boolean;
  weather_exposed: boolean | null;
  container_type: string | null;
  stage: string | null;
  location: string | null;
};

function isOutdoor(plant: Placement) {
  return plant.in_soil && (plant.weather_exposed === true || plant.container_type === "outdoor_ground");
}

export function plantPlacement(next: Placement, previous?: Placement) {
  const location = next.location?.trim() || null;
  const outdoor = isOutdoor(next);
  const outdoorStageSelected = next.in_soil && next.stage === "outdoor" && previous?.stage !== "outdoor";
  if ((outdoor && (!previous || !isOutdoor(previous))) || (outdoorStageSelected && (!previous || !isOutdoor(previous)))) {
    // An unchanged indoor label is stale; a different, explicitly entered
    // location is allowed. Never use the generic Outside placeholder.
    return {
      stage: "leafing",
      location: location && location.toLowerCase() !== "outside" &&
        (!previous || location !== (previous.location?.trim() || null)) ? location : null,
    };
  }
  if (!next.in_soil && (!previous || previous.in_soil || !previous.location?.trim())) {
    return {
      stage: next.stage,
      location: location && (!previous?.in_soil || location !== previous.location?.trim())
        ? location : WATER_LOCATION_DEFAULT,
    };
  }
  return { stage: next.stage, location };
}
