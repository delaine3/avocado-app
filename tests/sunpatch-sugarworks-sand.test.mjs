import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SandPuzzle } from "../public/games/sunpatch-simple/sugarworks-sand/sand.mjs";
import { decodeLevel } from "../public/games/sunpatch-simple/sugarworks-sand/level.mjs";

const level = decodeLevel(JSON.parse(readFileSync(
  new URL("../public/games/sunpatch-simple/sugarworks-sand/crescent-moon.json", import.meta.url),
)));
const winning = [4, 2, 3, 5, 6, 1, 11, 0, 10, 13, 8, 7, 9, 12, 14];
const losing = [0, 1, 2, 3, 7];

function fixture(rows, bins, options = {}) {
  const containers = bins.map(([color, capacity]) => ({ color, capacity }));
  return new SandPuzzle({
    width: rows[0].length, height: rows.length,
    cells: Uint8Array.from(rows.join(""), Number), containers, ...options,
  });
}

function board(puzzle) {
  return [...puzzle.board].join("");
}

function conserved(puzzle) {
  const input = new Uint32Array(256);
  const output = new Uint32Array(256);
  for (const color of puzzle.initial) if (color) input[color]++;
  for (const color of puzzle.board) if (color) output[color]++;
  for (let slot = 0; slot < puzzle.travel; slot++) {
    for (let i = slot * puzzle.rate; i < slot * puzzle.rate + puzzle.flightCount[slot]; i++) {
      output[puzzle.containers[puzzle.flightTo[i]].color]++;
    }
  }
  for (const { color, id } of puzzle.containers) output[color] += puzzle.filled[id];
  assert.deepEqual(output, input);
  assert.equal(puzzle.boardCount + puzzle.inFlight + puzzle.collected, puzzle.total);
}

function advanceToRest(puzzle) {
  let steps = 0;
  while (puzzle.status === "running" && steps++ < 20_000) puzzle.step();
  assert.notEqual(puzzle.status, "running", "Simulation must reach a stable decision boundary.");
}

function state(puzzle) {
  return structuredClone([
    puzzle.board, puzzle.queue, puzzle.belt, puzzle.filled, puzzle.reserved,
    puzzle.flightCount, puzzle.flightX, puzzle.flightTo, puzzle.boardCount,
    puzzle.inFlight, puzzle.collected, puzzle.tick, puzzle.status,
  ]);
}

test("grains fall one cell per step and settle on the floor", () => {
  const puzzle = fixture(["010", "000", "000"], [[1, 1]]);
  assert.equal(puzzle.fall(), true);
  assert.equal(board(puzzle), "000010000");
  assert.equal(puzzle.fall(), true);
  assert.equal(board(puzzle), "000000010");
  assert.equal(puzzle.fall(), false);
});

test("grains slide diagonally around occupied cells and do not overwrite other grains", () => {
  const puzzle = fixture(["010", "220"], [[1, 1], [2, 2]]);
  assert.equal(puzzle.fall(), true);
  assert.equal(board(puzzle), "000221");
  assert.equal(puzzle.fall(), false);
});

test("only floor grains enter the matching container; removing support exposes other colors", () => {
  const puzzle = fixture(["2", "2", "1"], [[2, 2], [1, 1]], { travel: 2 });
  assert.ok(puzzle.activate(0));
  advanceToRest(puzzle);
  assert.equal(board(puzzle), "221");
  assert.equal(puzzle.collected, 0);
  assert.ok(puzzle.activate(1));
  puzzle.step();
  assert.equal(board(puzzle), "022");
  assert.equal(puzzle.inFlight, 1);
  assert.equal(puzzle.collected, 0);
  conserved(puzzle);
  puzzle.step();
  assert.equal(puzzle.inFlight, 2);
  advanceToRest(puzzle);
  assert.deepEqual([...puzzle.filled], [2, 1]);
  assert.equal(puzzle.status, "won");
  conserved(puzzle);
});

test("container capacities are enforced during transit and full containers depart automatically", () => {
  const puzzle = fixture(["1111"], [[1, 2], [1, 2]], { slots: 1, travel: 3 });
  assert.ok(puzzle.activate(0));
  assert.equal(puzzle.activate(1), false);
  puzzle.step();
  assert.equal(puzzle.inFlight, 2);
  assert.equal(puzzle.boardCount, 2);
  assert.equal(puzzle.filled[0], 0);
  assert.deepEqual(puzzle.belt, [0]);
  advanceToRest(puzzle);
  assert.equal(puzzle.filled[0], 2);
  assert.deepEqual(puzzle.belt, []);
  assert.ok(puzzle.activate(1));
  advanceToRest(puzzle);
  assert.equal(puzzle.status, "won");
});

test("two active containers of the same color reserve independent space during one extraction step", () => {
  const puzzle = fixture(["11122"], [[1, 1], [1, 2], [2, 2]]);
  assert.ok(puzzle.activate(0));
  assert.ok(puzzle.activate(1));
  puzzle.step();
  assert.deepEqual([...puzzle.reserved], [1, 2, 0]);
  assert.deepEqual([...puzzle.filled], [0, 0, 0]);
  assert.equal(board(puzzle), "00022");
  conserved(puzzle);
  advanceToRest(puzzle);
  assert.deepEqual([...puzzle.filled], [1, 2, 0]);
  assert.deepEqual(puzzle.belt, []);
});

test("incompatible capacity cannot create an unfillable residual", () => {
  assert.throws(() => fixture(["122"], [[1, 2], [2, 1]]), /match the artwork by color/);
});

test("the five original conveyor positions fill while a sixth request is rejected", () => {
  const puzzle = new SandPuzzle(level);
  for (const id of losing) assert.ok(puzzle.activate(id));
  assert.equal(puzzle.activate(4), false);
  advanceToRest(puzzle);
  assert.equal(puzzle.status, "blocked");
  assert.equal(puzzle.step(), false);
  assert.equal(puzzle.activate(4), false);
  assert.ok(puzzle.undo());
  assert.ok(puzzle.activate(4));
  advanceToRest(puzzle);
  assert.ok(puzzle.collected > 0);
  conserved(puzzle);
});

test("overlapping decisions replay deterministically and undo preserves in-flight grains", () => {
  const a = new SandPuzzle(level);
  const b = new SandPuzzle(level);
  for (const puzzle of [a, b]) {
    assert.ok(puzzle.activate(4));
    for (let step = 0; step < 23; step++) puzzle.step();
  }
  assert.ok(a.inFlight);
  const before = state(a);
  assert.ok(a.activate(2));
  assert.ok(b.activate(2));
  for (let step = 0; step < 41; step++) {
    a.step();
    b.step();
    conserved(a);
  }
  const after = state(a);
  assert.deepEqual(after, state(b));
  assert.ok(a.undo());
  assert.deepEqual(state(a), before);
  assert.ok(a.activate(2));
  for (let step = 0; step < 41; step++) a.step();
  assert.deepEqual(state(a), after);
  a.restart();
  assert.equal(a.undo(), false);
  assert.deepEqual(state(a), state(new SandPuzzle(level)));
});

test("Crescent Moon is solvable under gravity with all 32,560 grains conserved", () => {
  const puzzle = new SandPuzzle(level);
  assert.equal(puzzle.total, 32_560);
  for (const id of winning) {
    assert.ok(puzzle.activate(id), "Container " + id + " must be selectable.");
    advanceToRest(puzzle);
    conserved(puzzle);
  }
  assert.equal(puzzle.status, "won");
  assert.equal(puzzle.collected, puzzle.total);
  assert.equal(puzzle.inFlight, 0);
  assert.equal(puzzle.boardCount, 0);
  assert.deepEqual(puzzle.queue, []);
  assert.deepEqual(puzzle.belt, []);
  assert.deepEqual([...puzzle.filled], puzzle.containers.map(bin => bin.capacity));
});
