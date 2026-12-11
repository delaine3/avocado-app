(function(root){
"use strict";
const common = typeof module === "object" && module.exports;
const { SandPuzzle } = common ? require("./sand.js") : root.SunpatchSandPhysics;
const source = common ? require("./crescent-moon.js") : root.SunpatchCrescentMoon;
const cells = new Uint8Array(source.width * source.height);
let offset = 0;
for (const run of source.runs.split(".")) {
  const count = parseInt(run.slice(0, -1), 36);
  cells.fill(Number(run.at(-1)), offset, offset + count);
  offset += count;
}
if (offset !== cells.length) throw new Error("Artwork data is incomplete.");
const level = { ...source, cells };
const FORMAT = "crescent-falling-1";
const MAX_TICK = cells.length * 2;
const active = new WeakMap();

function create(retries = 0) {
  return { format: FORMAT, tick: 0, moves: [], retries };
}

function advanceTo(puzzle, tick) {
  while (puzzle.tick < tick && puzzle.status === "running") puzzle.step();
  return puzzle.tick === tick;
}

function replay(run) {
  const puzzle = new SandPuzzle(level);
  for (const [id, tick] of run.moves) {
    if (!advanceTo(puzzle, tick) || !puzzle.activate(id)) return null;
  }
  return advanceTo(puzzle, run.tick) ? puzzle : null;
}

function normalize(raw) {
  if (raw?.format !== FORMAT || !Number.isInteger(raw.tick) || raw.tick < 0 || raw.tick > MAX_TICK ||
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
  const run = { ...create(Number.isSafeInteger(raw.retries) ? Math.max(0, raw.retries) : 0), tick: raw.tick, moves };
  const puzzle = replay(run);
  if (!puzzle) return null;
  active.set(run, puzzle);
  return run;
}

function engine(run) {
  let puzzle = active.get(run);
  if (!puzzle) {
    puzzle = replay(run);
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
  const changed = puzzle.step();
  run.tick = puzzle.tick;
  return changed;
}

const api = { FORMAT, level, create, normalize, engine, decide, step };
if (common) module.exports = api;
else root.SunpatchSandSession = api;
})(globalThis);
