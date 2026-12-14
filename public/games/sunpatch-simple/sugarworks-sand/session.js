(function(root){
"use strict";
const common = typeof module === "object" && module.exports;
const { SandPuzzle } = common ? require("./sand.js") : root.SunpatchSandPhysics;
const source = common ? require("./crescent-moon.js") : root.SunpatchCrescentMoon;
const catalog = common ? require("./levels.js") : root.SunpatchSandLevels;
const LEGACY = "crescent-falling-1";
const FORMAT = "sugar-falling-2";
const active = new WeakMap(), decoded = new Map();
const first = catalog[0].id;
const records = new Map(catalog.map(item => [item.id, item]));
const artwork = id => records.get(id);
const upcoming = completed => catalog[completed % catalog.length];

function levelFor(run) {
  const legacy = run.format === LEGACY;
  const key = legacy ? LEGACY : run.level;
  if (decoded.has(key)) return decoded.get(key);
  const item = legacy ? { ...source, id: first, name: catalog[0].name } : records.get(key);
  if (!item) return null;
  const data = item.id === first ? { ...source, ...item } : item;
  const cells = new Uint8Array(data.width * data.height);
  let offset = 0;
  for (const run of data.runs.split(".")) {
    const count = parseInt(run.slice(0, -1), 36);
    cells.fill(Number(run.at(-1)), offset, offset + count);
    offset += count;
  }
  if (offset !== cells.length) throw new Error("Artwork data is incomplete.");
  const level = { ...data, cells };
  decoded.set(key, level);
  return level;
}

function create(retries = 0, level = first) {
  return { format: FORMAT, level, tick: 0, moves: [], retries };
}

function advanceTo(puzzle, tick) {
  while (puzzle.tick < tick && puzzle.status === "running") puzzle.step();
  return puzzle.tick === tick;
}

function replay(run) {
  const puzzle = new SandPuzzle(levelFor(run));
  for (const [id, tick] of run.moves) {
    if (!advanceTo(puzzle, tick) || !puzzle.activate(id)) return null;
  }
  return advanceTo(puzzle, run.tick) ? puzzle : null;
}

function normalize(raw) {
  try { return normalizeUnsafe(raw); } catch { return null; }
}
function normalizeUnsafe(raw) {
  if (!raw || (raw.format !== FORMAT && raw.format !== LEGACY)) return null;
  const level = levelFor(raw);
  if (!level || !Number.isInteger(raw.tick) || raw.tick < 0 || raw.tick > level.cells.length * 2 ||
      !Array.isArray(raw.moves) || raw.moves.length > level.containers.length) return null;
  const moves = [];
  let previous = 0;
  for (const pair of raw.moves) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const [id, tick] = pair;
    if (!Number.isInteger(id) || id < 0 || id >= level.containers.length ||
        !Number.isInteger(tick) || tick < previous || tick > raw.tick) return null;
    moves.push([id, tick]);
    previous = tick;
  }
  const retries = Number.isSafeInteger(raw.retries) ? Math.max(0, raw.retries) : 0;
  const run = raw.format === LEGACY ? { format: LEGACY, tick: raw.tick, moves, retries } :
    { ...create(retries, raw.level), tick: raw.tick, moves };
  const puzzle = replay(run);
  if (!puzzle) return null;
  active.set(run, puzzle);
  return run;
}

function engine(run) {
  let puzzle = active.get(run);
  if (!puzzle) {
    const valid = normalize(run);
    if (!valid) return null;
    puzzle = active.get(valid);
    if (puzzle) active.set(run, puzzle);
  }
  return puzzle;
}

function decide(run, verb, id, allowCompleted = false) {
  const puzzle = engine(run);
  if (!puzzle || !allowCompleted && puzzle.status === "won") return false;
  if (verb === "activate") {
    if (!puzzle.activate(id)) return false;
    run.moves.push([id, puzzle.tick]);
  } else if (verb === "undo") {
    if (!puzzle.undo()) return false;
    run.moves.pop();
    run.retries++;
  } else if (verb === "restart") {
    puzzle.restart();
    run.moves.length = 0;
    run.retries++;
  } else return false;
  run.tick = puzzle.tick;
  return true;
}

function step(run) {
  const puzzle = engine(run);
  if(!puzzle)return false;
  const changed = puzzle.step();
  run.tick = puzzle.tick;
  return changed;
}

const api = { FORMAT, LEGACY, catalog, artwork, upcoming, levelFor, create, normalize, engine, decide, step };
if (common) module.exports = api;
else root.SunpatchSandSession = api;
})(globalThis);
