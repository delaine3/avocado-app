import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import physics from "../public/games/sunpatch-simple/sugarworks-sand/sand.js";
import session from "../public/games/sunpatch-simple/sugarworks-sand/session.js";

const { SandPuzzle } = physics;
const level = session.levelFor({format:session.LEGACY});
const require = createRequire(import.meta.url);
const approved = require("../public/games/sunpatch-simple/sugarworks-puzzle.js").COLORS;
const routes = [
  [0, 2, 4, 1, 8, 6, 5, 12, 3, 10, 9, 7, 11, 13, 14, 15, 16],
  [1, 12, 10, 16, 8, 13, 9, 6, 15, 4, 14, 5, 2, 11, 0, 7, 3],
  [3, 2, 1, 0, 4, 8, 6, 5, 12, 10, 7, 9, 11, 14, 13, 15, 16],
];
const losing = [3, 7, 11, 14, 15];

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
    puzzle.board, puzzle.rowCounts, puzzle.queue, puzzle.belt, puzzle.filled, puzzle.reserved,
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
  assert.equal(puzzle.activate(0), false);
  advanceToRest(puzzle);
  assert.equal(puzzle.status, "blocked");
  assert.equal(puzzle.step(), false);
  assert.equal(puzzle.activate(0), false);
  assert.ok(puzzle.undo());
  assert.ok(puzzle.activate(0));
  advanceToRest(puzzle);
  assert.ok(puzzle.collected > 0);
  conserved(puzzle);
});

test("overlapping decisions replay deterministically and undo preserves in-flight grains", () => {
  const a = new SandPuzzle(level);
  const b = new SandPuzzle(level);
  for (const puzzle of [a, b]) {
    assert.ok(puzzle.activate(0));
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

test("Crescent Moon uses four approved colors, balanced bins, and color-matched sprites", () => {
  assert.deepEqual(level.palette.slice(1).map(([name, color]) => [name.toLowerCase(), color]),
    ["pink", "yellow", "purple", "blue"].map(name => approved.find(entry => entry[0] === name)));
  assert.deepEqual(level.containers.slice(0, 4).map(bin => bin.color), [1, 2, 3, 4]);
  assert.equal(level.containers.length, 17);
  assert.ok(level.containers.every(({ capacity }) => capacity >= 1250 && capacity <= 2120));
  for (const [name] of level.palette.slice(1)) {
    for (let stage = 0; stage < 8; stage++) {
      const path = "../public/games/sunpatch-simple/sprites/sugarworks/containers/" +
        name.toLowerCase() + "/0" + stage + ".webp";
      assert.equal(readFileSync(new URL(path, import.meta.url)).subarray(8, 12).toString(), "WEBP");
    }
  }
  const puzzle = new SandPuzzle(level);
  conserved(puzzle);
  assert.ok(puzzle.activate(0));
  advanceToRest(puzzle);
  assert.equal(puzzle.collected, 1250);
  assert.equal(puzzle.belt.length, 0);
});

test("row skipping preserves every gravity move and dirty bands cover every changed cell", () => {
  const width = 11, height = 7;
  let random = 23;
  for (let trial = 0; trial < 80; trial++) {
    const cells = new Uint8Array(width * height);
    for (let i = 0; i < cells.length; i++) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      // Include completely empty and supported rows as well as sparse rows.
      cells[i] = trial % 3 === i % width || (i / width | 0) === trial % height ? 0 : random >>> 30;
    }
    const stock = [1, 2, 3].map(color => ({ color, capacity: cells.filter(cell => cell === color).length }));
    const puzzle = new SandPuzzle({ width, height, cells, containers: stock.filter(bin => bin.capacity) });
    for (let tick = 0; tick < 12; tick++) {
      const reference = puzzle.board.slice();
      puzzle.tick = tick;
      puzzle.dirtyTop = height;
      puzzle.dirtyBottom = -1;
      for (let y = height - 2; y >= 0; y--) {
        const direction = (y + tick) % 2 ? -1 : 1;
        for (let j = 0; j < width; j++) {
          const x = direction > 0 ? j : width - 1 - j;
          const i = y * width + x;
          if (!reference[i]) continue;
          const first = (i ^ (i >>> 4) ^ y ^ tick) & 1 ? -1 : 1;
          const offset = [0, first, -first].find(dx => x + dx >= 0 && x + dx < width && !reference[i + width + dx]);
          if (offset === undefined) continue;
          reference[i + width + offset] = reference[i];
          reference[i] = 0;
        }
      }
      const before = puzzle.board.slice();
      puzzle.fall();
      assert.deepEqual(puzzle.board, reference);
      for (let i = 0; i < before.length; i++) {
        if (before[i] === reference[i]) continue;
        const row = Math.floor(i / width);
        assert.ok(row >= puzzle.dirtyTop && row <= puzzle.dirtyBottom);
      }
    }
  }
});

test("three distinct Crescent Moon openings can finish with all 32,560 grains conserved", () => {
  for (const [index, winning] of routes.entries()) {
    const puzzle = new SandPuzzle(level);
    assert.equal(puzzle.total, 32_560);
    for (const [turn, id] of winning.entries()) {
      assert.ok(puzzle.activate(id), "Container " + id + " must be selectable.");
      if (index !== 2 || turn >= 3) advanceToRest(puzzle);
      conserved(puzzle);
    }
    assert.equal(puzzle.status, "won");
    assert.equal(puzzle.collected, puzzle.total);
    assert.equal(puzzle.inFlight, 0);
    assert.equal(puzzle.boardCount, 0);
    assert.deepEqual(puzzle.queue, []);
    assert.deepEqual(puzzle.belt, []);
    assert.deepEqual([...puzzle.filled], puzzle.containers.map(bin => bin.capacity));
  }
});

test("all library boards conserve grains under their restricted queues", () => {
  const routes = require("./sunpatch-sand-solutions.json");
  assert.deepEqual(session.catalog.map(art => art.id).sort(), Object.keys(routes).sort());
  for(const [index,art] of session.catalog.entries()){
    const options=routes[art.id];
    if(index<2)assert.ok(options.length>=2&&options[0][0]!==options[1][0]);
    for(const route of options){
      const run=session.create(0,art.id), puzzle=session.engine(run);
      const behind=puzzle.columns[0][1];
      assert.equal(session.decide(run,"activate",behind),false);
      for(let i=0;i<route.length;i++){
        const id=route[i];
        assert.equal(puzzle.isFront(id),true,art.id+" bin "+id);
        assert.ok(session.decide(run,"activate",id));
        advanceToRest(puzzle);
        run.tick=puzzle.tick;
        conserved(puzzle);
        if(i===2){
          const restored=session.normalize(JSON.parse(JSON.stringify(run)));
          assert.deepEqual(state(session.engine(restored)),state(puzzle));
          assert.ok(session.decide(restored,"undo"));
          assert.ok(session.engine(restored).queue.includes(id));
          assert.ok(session.engine(restored).isFront(id));
          assert.ok(session.decide(restored,"restart"));
          assert.deepEqual(session.engine(restored).queue,puzzle.containers.map(bin=>bin.id));
        }
      }
      assert.equal(puzzle.status,"won",art.id);
      assert.equal(puzzle.collected,puzzle.total);
    }
  }
});

test("old falling runs preserve unrestricted selections and their recorded transit",()=>{
  const raw={format:session.LEGACY,tick:9,moves:[[16,0],[0,1]],retries:1};
  const run=session.normalize(raw);
  assert.ok(run);
  assert.deepEqual(run,raw);
  const puzzle=session.engine(run);
  assert.equal(puzzle.columns,undefined);
  assert.deepEqual(puzzle.belt,[16,0]);
  assert.ok(puzzle.inFlight);
});
