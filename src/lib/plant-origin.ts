// Optional answers are recorded verbatim as facts supplied by the grower.
// Empty and "unknown" responses are omitted rather than guessed.
export const originQuestions = [
  { name: "fruit_source", label: "Where did you get the avocado?", options: [
    ["", "Skip"], ["supermarket", "Supermarket"], ["market", "Market or vendor"],
    ["home", "From my garden"], ["friend", "Friend or family"], ["farm", "Farm or grower"], ["other", "Other"],
  ] },
  { name: "ate_fruit", label: "Did you eat the avocado?", options: [
    ["", "Skip"], ["yes", "Yes"], ["no", "No"],
  ] },
  { name: "fruit_taste", label: "How did it taste?", options: [
    ["", "Skip"], ["excellent", "Delicious"], ["good", "Good"],
    ["average", "Okay"], ["poor", "Not good"],
  ] },
  { name: "fruit_texture", label: "What was the texture?", options: [
    ["", "Skip"], ["creamy", "Creamy"], ["firm", "Firm"], ["watery", "Watery"],
    ["fibrous", "Stringy"], ["other", "Other"],
  ] },
  { name: "fruit_size", label: "How big was it?", options: [
    ["", "Skip"], ["small", "Small"], ["medium", "Medium"], ["large", "Large"],
  ] },
  { name: "fruit_ripeness", label: "How ripe was it?", options: [
    ["", "Skip"], ["unripe", "Not ripe"], ["ripe", "Ripe"], ["overripe", "Overripe"],
  ] },
  { name: "seed_condition", label: "What was the seed like?", options: [
    ["", "Skip"], ["intact", "Intact"], ["cracked", "Already cracked"],
    ["damaged", "Damaged"], ["sprouted", "Already sprouting"],
  ] },
  { name: "plant_started_from", label: "How did you start this plant?", options: [
    ["", "Skip"], ["seed", "From a seed"], ["cutting", "From a cutting"],
    ["seedling", "Bought or received a seedling"], ["grafted", "Grafted plant"], ["other", "Other"],
  ] },
] as const;

export type OriginQuestionName = (typeof originQuestions)[number]["name"];

export function buildPlantOriginNotes(answers: Record<string, string>, extraNotes = ""): string {
  const lines: string[] = [];
  for (const question of originQuestions) {
    const value = answers[question.name]?.trim();
    const option = question.options.find(([key]) => key === value);
    if (value && option && option[0] !== "") {
      lines.push(question.label + " " + option[1] + ".");
    }
  }
  const sourceDetail = answers.source_detail?.trim().slice(0, 250);
  if (sourceDetail) lines.push("Source details: " + sourceDetail);
  const variety = answers.avocado_variety?.trim().slice(0, 120);
  if (variety) lines.push("Variety (as reported): " + variety);
  const note = extraNotes.trim();
  if (note) lines.push("Additional notes: " + note);
  return lines.join("\n");
}
