export function getLogTypeMeta(actionType: string) {
  switch (actionType) {
    case "plant_updated":
      return {
        label: "Plant Updated",
        className: "bg-[#e7e5e4] text-[#44403c]",
        icon: "📋",
      };
    case "water_change":
      return {
        label: "Water Change",
        className: "bg-[#d9ecff] text-[#1f5f99]",
        icon: "💧",
      };

    case "watered":
      return {
        label: "Watered",
        className: "bg-[#d9ecff] text-[#1f5f99]",
        icon: "🚿",
      };

    case "root_growth":
      return {
        label: "Root Growth",
        className: "bg-[#e7d4bf] text-[#6b4226]",
        icon: "🤎",
      };

    case "leaf_growth":
      return {
        label: "Leaf Growth",
        className: "bg-[#dff2c2] text-[#3d6b1f]",
        icon: "🍃",
      };

    case "seed_crack":
      return {
        label: "Seed Crack",
        className: "bg-[#f3e2b8] text-[#8a5a13]",
        icon: "🥑",
      };

    case "stem_growth":
      return {
        label: "Stem Growth",
        className: "bg-[#dff2c2] text-[#3d6b1f]",
        icon: "🌱",
      };

    case "repotted":
      return {
        label: "Repotted",
        className: "bg-[#e8dcc6] text-[#5c3d1e]",
        icon: "🪴",
      };

    case "fertilized":
      return {
        label: "Fertilized",
        className: "bg-[#efe4c8] text-[#6f4e1f]",
        icon: "🌾",
      };

    case "pruned":
      return {
        label: "Pruned",
        className: "bg-[#e6f0d2] text-[#4d6621]",
        icon: "✂️",
      };

    case "pest_check":
      return {
        label: "Pest Check",
        className: "bg-[#f8d7c8] text-[#8a3d24]",
        icon: "🐛",
      };

    case "sunlight_adjusted":
      return {
        label: "Sunlight Adjusted",
        className: "bg-[#fff3bf] text-[#7a5a00]",
        icon: "☀️",
      };

    case "moved_location":
      return {
        label: "Moved Location",
        className: "bg-[#e5e7eb] text-[#374151]",
        icon: "📍",
      };

    case "outdoor_transplant":
      return {
        label: "Outdoor Transplant",
        className: "bg-[#d7f0c2] text-[#3f6212]",
        icon: "🌳",
      };

    case "weather_note":
      return {
        label: "Weather Note",
        className: "bg-[#dbeafe] text-[#1e40af]",
        icon: "🌦️",
      };

    case "mulched":
      return {
        label: "Mulched",
        className: "bg-[#e6d3b3] text-[#6b4226]",
        icon: "🍂",
      };

    case "flowering":
      return {
        label: "Flowering",
        className: "bg-[#fde2f3] text-[#9d174d]",
        icon: "🌼",
      };

    case "fruiting":
      return {
        label: "Fruiting",
        className: "bg-[#dff2c2] text-[#3d6b1f]",
        icon: "🥑",
      };

    case "harvest":
      return {
        label: "Harvest",
        className: "bg-[#f3e2b8] text-[#8a5a13]",
        icon: "🧺",
      };

    case "general_update":
      return {
        label: "General Update",
        className: "bg-[#ece7dc] text-[#5c4a34]",
        icon: "📝",
      };

    default:
      return {
        label: actionType.replaceAll("_", " "),
        className: "bg-[#f3efe6] text-[#5f5648]",
        icon: "📘",
      };
  }
}
// The stage controls which growth events are offered. The growing medium
// controls whether the care action is a water change or watering soil.
export const careLogActions = [
  { value: "water_change", label: "Water Change" },
  { value: "watered", label: "Watered" },
  { value: "seed_crack", label: "Seed Crack" },
  { value: "root_growth", label: "Root Growth" },
  { value: "stem_growth", label: "Stem Growth" },
  { value: "leaf_growth", label: "Leaf Growth" },
  { value: "repotted", label: "Repotted / Transferred" },
  { value: "fertilized", label: "Fertilized" },
  { value: "pruned", label: "Pruned" },
  { value: "pest_check", label: "Pest Check" },
  { value: "sunlight_adjusted", label: "Sunlight Adjusted" },
  { value: "moved_location", label: "Moved Location" },
  { value: "outdoor_transplant", label: "Outdoor Transplant" },
  { value: "weather_note", label: "Weather Note" },
  { value: "mulched", label: "Mulched" },
  { value: "flowering", label: "Flowering" },
  { value: "fruiting", label: "Fruiting" },
  { value: "harvest", label: "Harvest" },
  { value: "general_update", label: "General Update" },
] as const;

export type CareLogOption = { value: string; label: string };

const stageActions: Record<string, string[]> = {
  dormant: ["seed_crack", "root_growth"],
  cracked: ["seed_crack", "root_growth", "stem_growth"],
  rooting: ["root_growth", "stem_growth", "leaf_growth"],
  stem_emerging: ["stem_growth", "root_growth", "leaf_growth"],
  leafing: ["leaf_growth", "stem_growth", "root_growth"],
  potted: ["leaf_growth", "stem_growth", "root_growth", "pest_check", "fertilized"],
  outdoor: ["leaf_growth", "stem_growth", "pest_check", "pruned", "fertilized", "flowering", "fruiting", "harvest"],
  established: ["leaf_growth", "pest_check", "pruned", "fertilized", "flowering", "fruiting", "harvest"],
};

export function getLogTypeOptionsForPlant({
  stage, inSoil,
}: {
  stage?: string | null;
  inSoil: boolean;
}): { recommended: CareLogOption[]; other: CareLogOption[] } {
  const waterAction = inSoil ? "watered" : "water_change";
  const allowed = [
    waterAction,
    ...(stageActions[stage ?? ""] ?? ["root_growth", "stem_growth", "leaf_growth"]),
    "sunlight_adjusted",
    "moved_location",
    "repotted",
    "general_update",
  ];
  const recommended = [...new Set(allowed)].flatMap(value =>
    careLogActions.filter(action => action.value === value),
  );
  return { recommended, other: [] };
}
