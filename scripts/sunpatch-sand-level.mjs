// Rebuild the prototype's level data from the existing approved WebP.
import sharp from "sharp";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const game = new URL("../public/games/sunpatch-simple/", import.meta.url);
const artwork = fileURLToPath(new URL("sprites/sugarworks/artwork/crescent-moon.webp", game));
const destination = new URL("sugarworks-sand/crescent-moon.json", game);
const width = Number(process.argv[2] || 220);
if (!Number.isInteger(width) || width < 173 || width > 272) throw new Error("Choose a width from 173 to 272 grains.");
const height = Math.round(width * 227 / 338);
const rgb = await sharp(artwork).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
const palette = [
  null,
  ["Indigo", "#24275d"],
  ["Blue", "#393578"],
  ["Violet", "#814b9d"],
  ["Lavender", "#ac68b5"],
  ["Rose", "#e891b0"],
  ["Gold", "#f6b542"],
  ["Cream", "#ffe29a"],
];

// Quantize into recognizable bands rather than dithering adjacent collection colors.
function classify(r, g, b) {
  if (g > b && r > b + 28) return g > 196 ? 7 : 6;
  if (r > b + 8) return 5;
  if (r > 132 && b > r) return 4;
  if (r > 70 && r > g + 13) return 3;
  return b + g > 141 ? 2 : 1;
}
const counts = Array(palette.length).fill(0);
const cells = new Uint8Array(width * height);
for (let i = 0; i < cells.length; i++) {
  const start = i * 3;
  const color = classify(rgb[start], rgb[start + 1], rgb[start + 2]);
  cells[i] = color;
  counts[color]++;
}
// Measured against the falling simulation at the default 220-column resolution.
const stock = [
  [], [820, 155, 17], [9742], [3500, 276], [2509, 64],
  [7015, 592], [3360], [3035, 929, 502, 44],
];
const containers = [];
const assigned = Array(palette.length).fill(0);
for (let round = 0; round < 4; round++) {
  for (let color = 1; color < palette.length; color++) {
    const sizes = stock[color];
    if (round >= sizes.length) continue;
    const capacity = round === sizes.length - 1 ? counts[color] - assigned[color] :
      Math.round(counts[color] * sizes[round] / sizes.reduce((sum, value) => sum + value, 0));
    assigned[color] += capacity;
    if (capacity) containers.push({ color, capacity });
  }
}
const runs = [];
for (let i = 0; i < cells.length;) {
  const first = i++;
  while (i < cells.length && cells[i] === cells[first]) i++;
  runs.push((i - first).toString(36) + cells[first]);
}
writeFileSync(destination, JSON.stringify({ width, height, palette,
  containers, runs: runs.join(".") }) + "\n");
console.log(width * height, counts, containers.length);
