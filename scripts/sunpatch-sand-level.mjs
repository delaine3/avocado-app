// Rebuild the prototype's level data from the existing approved WebP.
import sharp from "sharp";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const game = new URL("../public/games/sunpatch-simple/", import.meta.url);
const artwork = fileURLToPath(new URL("sprites/sugarworks/artwork/crescent-moon.webp", game));
const destination = new URL("sugarworks-sand/crescent-moon.js", game);
const width = Number(process.argv[2] || 220);
if (!Number.isInteger(width) || width < 173 || width > 272) throw new Error("Choose a width from 173 to 272 grains.");
const height = Math.round(width * 227 / 338);
const rgb = await sharp(artwork).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
// Match the approved Sugarworks palette and container sprite names.
const palette = [null, ["Pink", "#ea8aa3"], ["Yellow", "#f5cc33"], ["Purple", "#7343ac"], ["Blue", "#2b69c0"]];

function classify(r, g, b) {
  if (g > b && r > b + 28) return 2;
  if (r > b + 8) return 1;
  if (r > 132 && b > r || r > 70 && r > g + 13) return 3;
  return 4;
}
const counts = Array(palette.length).fill(0);
const cells = new Uint8Array(width * height);
for (let i = 0; i < cells.length; i++) {
  const start = i * 3;
  const color = classify(rgb[start], rgb[start + 1], rgb[start + 2]);
  cells[i] = color;
  counts[color]++;
}
// The first pink bin can fill from the opening cascade alone. Distribute the
// rest evenly by color so the final bins never get stuck with tiny remainders.
const stock = counts.map((count, color) => {
  if (!color) return [];
  const opener = color === 1 ? Math.round(1250 * cells.length / 32560) : 0;
  const remaining = count - opener;
  const size = Math.round(1900 * cells.length / 32560);
  const bins = Math.max(1, Math.round(remaining / size));
  const shares = Array.from({ length: bins }, (_, i) =>
    Math.floor((i + 1) * remaining / bins) - Math.floor(i * remaining / bins));
  return opener ? [opener, ...shares] : shares;
});
const containers = [];
for (let round = 0; round < Math.max(...stock.map(bins => bins.length)); round++) {
  for (let color = 1; color < palette.length; color++) {
    if (stock[color][round]) containers.push({ color, capacity: stock[color][round] });
  }
}
const runs = [];
for (let i = 0; i < cells.length;) {
  const first = i++;
  while (i < cells.length && cells[i] === cells[first]) i++;
  runs.push((i - first).toString(36) + cells[first]);
}
const level = JSON.stringify({ width, height, palette, containers, runs: runs.join(".") });
writeFileSync(destination, "// Generated from the approved Crescent Moon artwork by scripts/sunpatch-sand-level.mjs.\n" +
  "(function(level){if(typeof module===\"object\"&&module.exports)module.exports=level;" +
  "else globalThis.SunpatchCrescentMoon=level;})(" + level + ");\n");
console.log(width * height, counts, containers.length);
