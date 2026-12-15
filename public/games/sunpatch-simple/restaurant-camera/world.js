export const ROOM = { width: 850, depth: 700, wall: 201, side: 327 };
export const CAMERA = { tilt: 32, yaw: 19 };
const radians = Math.PI / 180;
const across = Math.cos(CAMERA.yaw * radians);
const along = Math.sin(CAMERA.yaw * radians);
const down = Math.sin(CAMERA.tilt * radians);
const up = Math.cos(CAMERA.tilt * radians);

export function project(x, y, z = 0) {
  return { x: x * across - y * along, y: (x * along + y * across) * down - z * up };
}

export function ground(x, y) {
  return { x: x * across + y / down * along, y: -x * along + y / down * across };
}

export const cameraDepth = ({ x, y }) => x * along + y * across;

export const entry = { x: 421, y: 633 };
export const passStop = { x: 395, y: 312 };
export const dining = [
  { id: "pasta", x: 240, y: 450, guestX: 210, guestY: 396, stopX: 332, stopY: 476, guest: "guest-3-seated", meal: "creamPasta", name: "Cream pasta" },
  { id: "cake", x: 579, y: 448, guestX: 550, guestY: 392, stopX: 498, stopY: 499, guest: "guest-5-seated", meal: "kiwiCheesecake", name: "Kiwi cheesecake" },
];

// Walkable floor and interaction points use world coordinates independently of sprite bounds.
const fixedSpots = [
  [88, 48, 57, 52], [196, 51, 123, 65], [350, 53, 133, 72], [509, 53, 147, 65], [691, 48, 119, 49],
  [321, 229, 229, 62], [744, 203, 97, 55], [686, 632, 146, 53], [565, 638, 65, 54],
];
const diningSpots = dining.flatMap(table => [
  [table.x, table.y, 128, 99], [table.guestX, table.guestY, 46, 40],
  [table.x + 23, table.y + 62, 45, 38],
]);
export const footprints = [...fixedSpots, ...diningSpots].map(([x, y, w, d]) => ({
  left: x - w / 2, right: x + w / 2, top: y - d / 2, bottom: y + d / 2,
}));
const clearance = 10;
const step = 14;

export function walkable({ x, y }) {
  return x >= clearance && y >= clearance && x <= ROOM.width - clearance && y <= ROOM.depth - clearance
    && footprints.every(box => x < box.left - clearance || x > box.right + clearance
      || y < box.top - clearance || y > box.bottom + clearance);
}

function clearSegment(a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (clearance / 2));
  for (let i = 1; i <= steps; i++) {
    if (!walkable({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps })) return false;
  }
  return true;
}

const nodes = [];
const columns = Math.floor(ROOM.width / step);
const rows = Math.floor(ROOM.depth / step);
for (let y = 0; y < rows; y++) {
  for (let x = 0; x < columns; x++) {
    const point = { x: x * step + step / 2, y: y * step + step / 2 };
    nodes.push(walkable(point) ? point : null);
  }
}

function nearestNode(point, visibleFrom) {
  let index = -1;
  let closest = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    if (!nodes[i]) continue;
    const distance = (point.x - nodes[i].x) ** 2 + (point.y - nodes[i].y) ** 2;
    if (distance >= closest || (visibleFrom && !clearSegment(visibleFrom, nodes[i]))) continue;
    index = i;
    closest = distance;
  }
  return index;
}

const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function route(start, goal) {
  if (walkable(goal) && clearSegment(start, goal)) return [goal];
  const from = nearestNode(start, start);
  const to = nearestNode(goal, walkable(goal) ? goal : null);
  if (from < 0 || to < 0) return [];

  const prior = new Int16Array(nodes.length).fill(-1);
  prior[from] = from;
  const queue = [from];
  for (let head = 0; head < queue.length && prior[to] === -1; head++) {
    const index = queue[head];
    const x = index % columns;
    const y = Math.floor(index / columns);
    for (const [dx, dy] of directions) {
      if (x + dx < 0 || x + dx >= columns || y + dy < 0 || y + dy >= rows) continue;
      const next = index + dy * columns + dx;
      if (!nodes[next] || prior[next] !== -1 || !clearSegment(nodes[index], nodes[next])) continue;
      prior[next] = index;
      queue.push(next);
    }
  }
  if (prior[to] === -1) return [];

  const path = [];
  for (let node = to; node !== from; node = prior[node]) path.push(nodes[node]);
  path.push(nodes[from]);
  path.reverse();
  if (walkable(goal)) path.push(goal);

  // Skip intermediate grid points wherever the direct segment has floor clearance.
  const result = [];
  let position = start;
  for (let first = 0; first < path.length;) {
    let next = first;
    while (next + 1 < path.length && clearSegment(position, path[next + 1])) next++;
    position = path[next];
    result.push(position);
    first = next + 1;
  }
  return result;
}
