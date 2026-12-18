// Build production levels from the approved library and verify their queue layouts.
import sharp from "sharp";
import { writeFileSync } from "node:fs";
import physics from "../public/games/sunpatch-simple/sugarworks-sand/sand.js";
import crescent from "../public/games/sunpatch-simple/sugarworks-sand/crescent-moon.js";
import legacy from "../public/games/sunpatch-simple/sugarworks-puzzle.js";

const { SandPuzzle } = physics;
const game = new URL("../public/games/sunpatch-simple/", import.meta.url);
const palettes = [
  ["bluebird", "Bluebird", ["blue", "yellow", "cream", "green"], 6],
  ["hibiscus", "Hibiscus", ["pink", "green", "purple", "cream"], 5],
  ["sunflowers", "Sunflowers", ["yellow", "orange", "green", "blue"], 5],
  ["fruit-bowl", "Fruit Bowl", ["yellow", "orange", "green", "pink", "cream"], 5],
  ["butterfly", "Butterfly", ["orange", "blue", "purple", "cream", "green"], 4],
  ["lavender-cottage", "Lavender Cottage", ["purple", "blue", "pink", "green", "cream"], 4],
  ["koi-pond", "Koi Pond", ["orange", "cream", "cyan", "green", "purple"], 4],
  ["sunset-pearl","Sunset Pearl",["rose","pink","cyan","cream","orange"],4],
  ["autumn-slumber","Autumn Slumber",["charcoal","rose","orange","yellow","cream"],4],
  ["above-the-clouds","Above the Clouds",["purple","pink","orange","yellow","cream"],4],
  ["swan-lake","Swan Lake",["blue","green","rose","cream","purple"],4],
  ["mushroom-cottage","Mushroom Cottage",["green","charcoal","rose","orange","yellow"],4],
  ["royal-peacock","Royal Peacock",["blue","cyan","green","yellow","charcoal"],4],
  ["cherry-blossom-lantern","Cherry Blossom Lantern",["purple","charcoal","pink","yellow","orange"],4],
  ["celestial-whale","Celestial Whale",["blue","cyan","purple","cream","charcoal"],4],
  ["golden-phoenix","Golden Phoenix",["purple","blue","rose","orange","yellow"],4],
];
const approved = new Map(legacy.COLORS);
const levels = [], proofs = {};

function decode({ width, height, runs }) {
  const cells = new Uint8Array(width * height);
  let offset = 0;
  for (const run of runs.split(".")) {
    const count = parseInt(run.slice(0,-1), 36);
    cells.fill(Number(run.at(-1)), offset, offset + count);
    offset += count;
  }
  return cells;
}

function encode(cells) {
  const runs = [];
  for (let i = 0; i < cells.length;) {
    const start = i++;
    while (i < cells.length && cells[i] === cells[start]) i++;
    runs.push((i - start).toString(36) + cells[start]);
  }
  return runs.join(".");
}

async function sample([id, name, colors, columns]) {
  const artwork = sharp(new URL("sprites/sugarworks/artwork/" + id + ".webp", game).pathname);
  const { width: originalWidth, height: originalHeight } = await artwork.metadata();
  const width = 220, height = Math.round(width * originalHeight / originalWidth);
  const rgb = await artwork.resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const palette = [null, ...colors.map(color => [color[0].toUpperCase() + color.slice(1), approved.get(color)])];
  const tones = palette.slice(1).map(([, hex]) => hex.slice(1).match(/../g).map(code => parseInt(code,16)));
  const cells = new Uint8Array(width * height), counts = new Uint32Array(palette.length);
  for (let i = 0; i < cells.length; i++) {
    const r = rgb[i*3], g = rgb[i*3+1], b = rgb[i*3+2];
    let best = Infinity, color = 0;
    for (let c = 0; c < tones.length; c++) {
      const [red, green, blue] = tones[c];
      const score = 2*(r-red)**2 + 3*(g-green)**2 + (b-blue)**2;
      if (score < best) {
        best = score;
        color = c+1;
      }
    }
    counts[color]++;
    cells[i] = color;
  }
  const containers = [];
  for (let color = 1; color < counts.length; color++) {
    const count = counts[color];
    if (!count) continue;
    const bins = Math.max(1,Math.round(count / 1850));
    for (let j = 0; j < bins; j++) {
      containers.push({ color, capacity: Math.floor((j+1)*count/bins) - Math.floor(j*count/bins) });
    }
  }
  return { id, name, width, height, palette, cells, containers, columns };
}

function settle(puzzle) {
  while (puzzle.status === "running") puzzle.step();
}
function solve(level, prefix = [], budget = 100) {
  const puzzle = new SandPuzzle(level), route = [];
  for (const id of prefix) {
    if (!puzzle.activate(id)) return null;
    route.push(id);
    settle(puzzle);
  }
  function visit() {
    if (puzzle.status === "won") return [...route];
    if (puzzle.status === "blocked" || --budget < 0) return null;
    const floor = new Uint16Array(level.palette.length);
    for (const color of puzzle.board.subarray(-puzzle.width)) if (color) floor[color]++;
    const active = new Set(puzzle.belt.map(id => puzzle.containers[id].color));
    const choices = puzzle.queue.filter(id => puzzle.isFront(id)).sort((a,b) => {
      const score = id => {
        const color = puzzle.containers[id].color;
        return floor[color] + (active.has(color) ? 0 : 3);
      };
      return score(b)-score(a);
    });
    for (const id of choices) {
      if (!puzzle.activate(id)) continue;
      route.push(id);
      settle(puzzle);
      const solved = visit();
      if (solved) return solved;
      route.pop();
      puzzle.undo();
      if (budget < 0) break;
    }
    return null;
  }
  return visit();
}

function register({ cells, runs = encode(cells), columns: count, ...level }, preferred = []) {
  const unrestricted = { ...level, cells };
  const main = solve(unrestricted,preferred,500) || solve(unrestricted);
  if (!main) throw Error("No granular solution: " + level.id);
  const columns = Array.from({ length: count }, (_,column) => main.filter((_,i) => i%count===column));
  const restricted = { ...unrestricted, columns };
  const proof = solve(restricted,main);
  if (!proof) throw Error("Queue blocks benchmark solution: " + level.id);
  const alternate = columns.slice(1).map(column=>solve(restricted,[column[0]],150))
    .find(route=>route&&route[0]!==proof[0]);
  if (level.id === "crescent-moon" && !alternate) throw Error("Crescent Moon needs another opening");
  proofs[level.id] = alternate ? [proof, alternate] : [proof];
  console.log(level.id,columns.map(column=>column.length), proofs[level.id].length, "winning openings");
  levels.push({ ...level, ...(level.id==="crescent-moon"?{}:{runs}), columns });
}

register({ ...crescent, id:"crescent-moon", name:"Crescent Moon", cells:decode(crescent), columns:6 }, [0,1,2,3]);
for (const palette of palettes) register(await sample(palette));
writeFileSync(new URL("sugarworks-sand/levels.js",game),
  "// Generated by scripts/sunpatch-sand-progression.mjs from the approved Sugarworks library.\n" +
  "(function(levels){if(typeof module===\"object\"&&module.exports)module.exports=levels;" +
  "else globalThis.SunpatchSandLevels=levels;})(" + JSON.stringify(levels) + ");\n");
writeFileSync(new URL("../tests/sunpatch-sand-solutions.json",import.meta.url),JSON.stringify(proofs,null,2)+"\n");
