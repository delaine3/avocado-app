(function(root){
"use strict";
// Cells are palette indices; zero is empty. The only exits are at the floor.
class SandPuzzle {
  constructor({ width, height, cells, containers, columns, slots = 5, rate = 36, travel = 8 }) {
    this.width = width;
    this.height = height;
    this.total = cells.reduce((count, color) => count + Number(color !== 0), 0);
    this.initial = cells.slice();
    this.containers = containers.map((container, id) => ({ ...container, id }));
    this.columns = columns;
    this.columnFor = new Map(columns?.flatMap(column => column.map(id => [id, column])));
    this.slots = slots;
    this.rate = Math.min(rate, width);
    this.travel = travel;
    const totals = new Int32Array(256);
    for (const color of cells) if (color) totals[color]++;
    for (const { color, capacity } of this.containers) totals[color] -= capacity;
    if (totals.some(Boolean)) throw new Error("Container capacities must match the artwork by color.");
    this.restart();
  }

  restart() {
    this.board = this.initial.slice();
    this.rowCounts = new Uint16Array(this.height);
    for (let i = 0; i < this.board.length; i++) {
      if (this.board[i]) this.rowCounts[Math.floor(i / this.width)]++;
    }
    this.dirtyTop = 0;
    this.dirtyBottom = this.height - 1;
    this.queue = this.containers.map(({ id }) => id);
    this.belt = [];
    this.filled = new Uint32Array(this.containers.length);
    this.reserved = new Uint32Array(this.containers.length);
    this.intakes = new Int32Array(256);
    this.flightCount = new Uint16Array(this.travel);
    this.flightX = new Uint16Array(this.travel * this.rate);
    this.flightTo = new Uint16Array(this.travel * this.rate);
    this.boardCount = this.total;
    this.inFlight = 0;
    this.collected = 0;
    this.tick = 0;
    this.status = "ready";
    this.history = [];
  }

  isFront(id) {
    const column = this.columnFor.get(id);
    return !this.columns || column?.find(candidate => this.queue.includes(candidate)) === id;
  }

  activate(id) {
    const position = this.queue.indexOf(id);
    if (position < 0 || !this.isFront(id) || this.belt.length >= this.slots || this.status === "won" || this.status === "blocked") return false;
    const snapshot = {};
    for (const key of ["board", "rowCounts", "queue", "belt", "filled", "reserved", "flightCount", "flightX", "flightTo"]) {
      snapshot[key] = this[key].slice();
    }
    for (const key of ["boardCount", "inFlight", "collected", "tick", "status"]) snapshot[key] = this[key];
    this.history.push(snapshot);
    this.queue.splice(position, 1);
    this.belt.push(id);
    this.status = "running";
    return true;
  }

  undo() {
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    Object.assign(this, snapshot);
    this.dirtyTop = 0;
    this.dirtyBottom = this.height - 1;
    return true;
  }

  step() {
    if (this.status !== "running") return false;
    const slot = this.tick % this.travel;
    const offset = slot * this.rate;
    const arrived = this.flightCount[slot];
    for (let i = offset; i < offset + arrived; i++) this.filled[this.flightTo[i]]++;
    this.collected += arrived;
    this.inFlight -= arrived;
    for (let i = this.belt.length - 1; i >= 0; i--) {
      const id = this.belt[i];
      if (this.filled[id] === this.containers[id].capacity) this.belt.splice(i, 1);
    }

    const { board, width, height, intakes } = this;
    intakes.fill(-1);
    for (let i = this.belt.length - 1; i >= 0; i--) {
      const { id, color, capacity } = this.containers[this.belt[i]];
      if (this.reserved[id] < capacity) intakes[color] = id;
    }
    const floor = (height - 1) * width;
    let extracted = 0;
    // Rotate the intake scan so a limited pump rate does not drain one side first.
    let x = this.tick * this.rate % width;
    for (let i = 0; i < width && extracted < this.rate; i++, x = (x + 1) % width) {
      const color = board[floor + x];
      const id = intakes[color];
      if (id < 0) continue;
      board[floor + x] = 0;
      this.flightX[offset + extracted] = x;
      this.flightTo[offset + extracted] = id;
      extracted++;
      if (++this.reserved[id] === this.containers[id].capacity) {
        intakes[color] = -1;
        for (const next of this.belt) {
          const bin = this.containers[next];
          if (bin.color === color && this.reserved[next] < bin.capacity) {
            intakes[color] = next;
            break;
          }
        }
      }
    }
    this.flightCount[slot] = extracted;
    if (extracted) {
      this.rowCounts[height - 1] -= extracted;
      this.dirtyTop = Math.min(this.dirtyTop, height - 1);
      this.dirtyBottom = height - 1;
    }
    this.boardCount -= extracted;
    this.inFlight += extracted;
    const moved = this.fall();
    this.tick++;

    if (this.collected === this.total) this.status = "won";
    else if (!moved && !extracted && !this.inFlight) {
      this.status = this.belt.length >= this.slots || !this.queue.length ? "blocked" : "ready";
    }
    return Boolean(extracted || moved || arrived);
  }

  fall() {
    const { board, width, height, tick, rowCounts } = this;
    let moved = false;
    // Bottom up means each grain moves at most once during a step.
    for (let row = height - 2; row >= 0; row--) {
      // Empty rows and rows over solid support cannot move in either direction.
      if (!rowCounts[row] || rowCounts[row + 1] === width) continue;
      let dropped = 0;
      const direction = (row + tick) % 2 ? -1 : 1;
      const end = direction > 0 ? width : -1;
      const start = row * width;
      for (let x = direction > 0 ? 0 : width - 1; x !== end; x += direction) {
        const index = start + x;
        const color = board[index];
        if (!color) continue;
        let below = index + width;
        if (board[below]) {
          const first = (index ^ (index >>> 4) ^ row ^ tick) & 1 ? -1 : 1;
          if (x + first >= 0 && x + first < width && !board[below + first]) below += first;
          else if (x - first >= 0 && x - first < width && !board[below - first]) below -= first;
          else continue;
        }
        board[index] = 0;
        board[below] = color;
        dropped++;
      }
      if (dropped) {
        rowCounts[row] -= dropped;
        rowCounts[row + 1] += dropped;
        this.dirtyTop = Math.min(this.dirtyTop, row);
        this.dirtyBottom = Math.max(this.dirtyBottom, row + 1);
        moved = true;
      }
    }
    return moved;
  }
}

const api = { SandPuzzle };
if (typeof module === "object" && module.exports) module.exports = api;
else root.SunpatchSandPhysics = api;
})(globalThis);
