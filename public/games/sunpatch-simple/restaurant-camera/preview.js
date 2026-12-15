import { cameraDepth, dining, entry, ground, passStop, project, ROOM, route } from "./world.js";

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const status = document.querySelector("#status");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const spriteRoot = "../sprites/restaurant/";
const layout = [
  ["fridge", 88, 55, 165], ["prep", 201, 58, 111], ["stove", 351, 62, 150],
  ["sink", 514, 65, 111], ["rack", 690, 55, 129],
  ["spring-vase", 417, 243, 38, 75], ["bench", 744, 223, 94],
  ["bench", 686, 657, 94], ["host-stand", 565, 654, 111],
  ["chalkboard", 326, 657, 79],
  ["spring", 627, 9, 56, 115], ["spring-garland", 414, 9, 63, 137],
  ["spring-vase", 488, 64, 31, 68], ["spring-vase", 665, 647, 29, 53],
];

const spriteNames = new Set([
  ...layout.map(([name]) => name), ...dining.flatMap(({ guest, meal }) => [guest, meal]),
  "room", "rug", "pass", "chair", "table", "clean-dish",
]);

function decode(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

const actor = { ...entry, facing: "front", flip: false, walking: false };
const orders = new Map(dining.map(table => [table.id, "waiting"]));
const art = {};
const actors = [];
const hotspots = [];
let farmer;
let frames;
let background;
let view;
let path = [];
let destination;
let arrival;
let carried;
let payment;
let lastFrame;
let raf = 0;
let elapsed = 0;

const instructions = "The guests are waiting for two plates at the pass.";
const corners = [
  project(0, 0, ROOM.wall), project(ROOM.width, 0, ROOM.wall),
  project(ROOM.width, ROOM.depth, -22), project(0, ROOM.depth, -22),
  project(0, ROOM.side, 128), project(0, 0, -22),
];
const bounds = {
  minX: Math.min(...corners.map(point => point.x)), maxX: Math.max(...corners.map(point => point.x)),
  minY: Math.min(...corners.map(point => point.y)), maxY: Math.max(...corners.map(point => point.y)),
};

function plane(origin, across, down, callback, target = ctx) {
  target.save();
  target.transform(across.x - origin.x, across.y - origin.y, down.x - origin.x, down.y - origin.y, origin.x, origin.y);
  callback();
  target.restore();
}

function polygon(points, color, target = ctx) {
  target.beginPath();
  target.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) target.lineTo(point.x, point.y);
  target.closePath();
  target.fillStyle = color;
  target.fill();
}

function piece(x, y, z, image, height, flip = false) {
  const pos = project(x, y, z);
  const width = image.width / image.height * height;
  if (!flip) {
    ctx.drawImage(image, pos.x - width / 2, pos.y - height, width, height);
    return;
  }
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.scale(-1, 1);
  ctx.drawImage(image, -width / 2, -height, width, height);
  ctx.restore();
}

function shadow(x, y, w, depth) {
  const center = project(x, y);
  plane(center, project(x + w, y), project(x, y + depth), () => {
    const fade = ctx.createRadialGradient(0, 0, .22, 0, 0, 1);
    fade.addColorStop(0, "rgba(61,34,15,.29)");
    fade.addColorStop(1, "rgba(61,34,15,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(-1, -1, 2, 2);
  });
}

function drawArchitecture(ctx) {
  const { width: w, depth: d, wall: h, side: s } = ROOM;
  const img = art.room;

  ctx.save();
  ctx.translate(8, 10);
  ctx.shadowColor = "#5e442a65";
  ctx.shadowBlur = 34;
  polygon([project(0, 0), project(w, 0), project(w, d), project(0, d)], "#ab8660", ctx);
  ctx.restore();

  polygon([project(0, d), project(w, d), project(w, d, -22), project(0, d, -22)], "#89502c", ctx);
  polygon([project(w, 0), project(w, d), project(w, d, -22), project(w, 0, -22)], "#a66a3d", ctx);
  polygon([project(0, d, -2), project(w, d, -2), project(w, d, -6), project(0, d, -6)], "#e0a76b", ctx);
  polygon([project(w, 0, -2), project(w, d, -2), project(w, d, -6), project(w, 0, -6)], "#ecc28a", ctx);

  // Map only an oak-board sample onto the new floor. No old perspective edges or architecture are retained.
  plane(project(0, 0), project(w, 0), project(0, d), () => {
    ctx.drawImage(img, 371, 645, 917, 361, 0, 0, 1, 1);
    const light = ctx.createLinearGradient(.2, 0, .75, 1);
    light.addColorStop(0, "#66402059");
    light.addColorStop(.46, "#ffe3a02b");
    light.addColorStop(1, "#ffdba600");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 1, 1);

    // Soft window light falls onto the reconstructed floor, following its plane.
    ctx.save();
    ctx.translate(.55, .30);
    ctx.transform(1, -.09, .59, 1, 0, 0);
    const glow = ctx.createRadialGradient(0, 0, .06, 0, 0, .23);
    glow.addColorStop(0, "#fff5bd70");
    glow.addColorStop(1, "#fff5bd00");
    ctx.fillStyle = glow;
    ctx.fillRect(-.32, -.31, .64, .62);
    ctx.restore();
  }, ctx);

  plane(project(348, 575), project(515, 575), project(348, 681), () => {
    ctx.drawImage(art.rug, 0, 0, 1, 1);
  }, ctx);

  const rear = project(0, 0, h);
  plane(rear, project(w, 0, h), project(0, 0), () => {
    // The wall uses the approved plaster, paneling and two rear window bays, projected vertically.
    ctx.drawImage(img, 393, 104, 849, 327, 0, 0, 1, 1);
    ctx.fillStyle = "#fff4d233";
    ctx.fillRect(0, 0, 1, .76);
  }, ctx);
  polygon([project(0, 0, h), project(w, 0, h), project(w, -10, h + 2), project(0, -10, h + 2)], "#e2b47f", ctx);
  polygon([project(w, 0, h), project(w, -10, h + 2), project(w, -10), project(w, 0)], "#a3774d", ctx);

  const sideTop = 138;
  plane(project(0, 0, sideTop), project(0, s, sideTop), project(0, 0), () => {
    ctx.drawImage(img, 850, 130, 379, 301, 0, 0, 1, 1);
    ctx.fillStyle = "#55332019";
    ctx.fillRect(0, 0, 1, 1);
  }, ctx);
  polygon([project(0, 0, sideTop), project(0, s, sideTop), project(-11, s, sideTop + 2), project(-11, 0, sideTop + 2)], "#e9ba83", ctx);
  polygon([project(0, s, sideTop), project(-11, s, sideTop + 2), project(-11, s), project(0, s)], "#ae8154", ctx);
}

function prop(name, x, y, height, z = 0, flip = false) {
  const image = art[name];
  if (!z) shadow(x, y - 24, image.width / image.height * height * .59, height * .34);
  piece(x, y, z, image, height, flip);
}

function furniture(name, x, y, height, z = 0) {
  actors.push({ x, y, render: () => prop(name, x, y, height, z) });
}

function hit(id, x, y, radius, action) {
  hotspots.push({ id, x, y, radius, action });
}

function ticket(table) {
  const p = project(table.guestX, table.guestY, 155);
  const state = orders.get(table.id);
  if (state === "served") return;
  const highlighted = carried === table.id;
  ctx.fillStyle = "#fff9e8";
  ctx.strokeStyle = highlighted ? "#5e7844" : "#b0895d";
  ctx.lineWidth = highlighted ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(p.x - 25, p.y - 17, 50, 34, 10);
  ctx.fill();
  ctx.stroke();
  polygon([{ x: p.x - 5, y: p.y + 15 }, { x: p.x + 5, y: p.y + 15 }, { x: p.x, y: p.y + 23 }], "#fff9e8");

  const image = art[table.meal];
  const h = 25;
  const w = image.width / image.height * h;
  ctx.drawImage(image, p.x - w / 2, p.y - h / 2, w, h);
  hit(table.id, p.x, p.y, 30, () => approach(table));
}

function drawTable(table) {
  const { x, y, guestX, guestY, guest, meal, id } = table;
  furniture("chair", guestX - 6, guestY + 5, 108);
  actors.push({ x: guestX, y: guestY + 12, render: () => piece(guestX, guestY, 38, art[guest], 91) });
  actors.push({ x, y: y + 2, render: () => {
    prop("table", x, y + 16, 123);
    piece(x - 32, y - 6, 93, art["spring-vase"], 35);
    piece(x + 26, y + 6, 80, art["clean-dish"], 16);
    piece(x - 10, y - 11, 84, art[orders.get(id) === "served" ? meal : "clean-dish"], 23);
  } });
  actors.push({ x: x + 23, y: y + 77, render: () => prop("chair", x + 23, y + 78, 99, 0, true) });
}

function drawFarmer() {
  const { x, y, facing, walking, flip } = actor;
  const variant = walking && !motion.matches ? ["step-1", "idle", "step-2", "idle"][Math.floor(elapsed / 112) % 4] : "idle";
  const frame = frames[facing + "-" + variant].frame;
  const point = project(x, y);
  const height = 115;
  const width = height * frame.w / frame.h;
  shadow(x, y, 24, 20);
  ctx.save();
  ctx.translate(point.x, point.y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(farmer, frame.x, frame.y, frame.w, frame.h, -width / 2, -height * (262 / 272), width, height);
  ctx.restore();
  if (carried) {
    const order = dining.find(table => table.id === carried);
    piece(x + (flip ? -10 : 12), y + 10, 43, art[order.meal], 22);
  }
}

function drawPassItems() {
  prop("prep", 321, 247, 144);
  // Reuse the approved lamp assembly without the static meals from the composed pass sprite.
  const lamp = art.pass;
  const point = project(321, 248, 79);
  ctx.drawImage(lamp, 64, 0, 360, 119, point.x - 94, point.y - 97, 188, 62);
  for (let index = 0; index < dining.length; index++) {
    const table = dining[index];
    if (orders.get(table.id) !== "waiting") continue;
    const x = 274 + index * 91;
    const y = 258;
    piece(x, y, 110, art[table.meal], 26);
    const point = project(x, y, 122);
    hit("pickup-" + table.id, point.x, point.y, 37, () => pickup(table));
  }
}

function drawPayment(now) {
  if (!payment) return;
  const progress = (now - payment.start) / 860;
  if (progress > 1) {
    payment = null;
    return;
  }
  const p = project(payment.x, payment.y, 114);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - progress) * 2);
  ctx.fillStyle = "#ffda71";
  ctx.strokeStyle = "#aa702d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y - (motion.matches ? 0 : progress * 29), 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function render(now) {
  if (!view) return;
  const { width, height, dpr, x, y, scale } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.drawImage(background, bounds.minX - 38, bounds.minY - 34, bounds.maxX - bounds.minX + 76, bounds.maxY - bounds.minY + 68);

  actors.length = 0;
  hotspots.length = 0;
  for (const args of layout) furniture(...args);
  actors.push({ x: 330, y: 250, render: drawPassItems });
  for (const table of dining) drawTable(table);
  if (destination && !motion.matches) {
    const marker = project(destination.x, destination.y);
    ctx.strokeStyle = "#fff4cb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(marker.x, marker.y, 11, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  actors.push({ x: actor.x, y: actor.y, render: drawFarmer });
  actors.sort((a, b) => cameraDepth(a) - cameraDepth(b));
  for (const item of actors) item.render();
  for (const table of dining) ticket(table);
  drawPayment(now);
}

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  // Bound fill rate on tablet displays while retaining sharp approved artwork.
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const scale = Math.min((width - 20) / (bounds.maxX - bounds.minX), (height - 20) / (bounds.maxY - bounds.minY));
  if (!Number.isFinite(scale) || scale <= 0) return;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  view = { width, height, dpr, x: width / 2 - (bounds.maxX + bounds.minX) / 2 * scale,
    y: height / 2 - (bounds.maxY + bounds.minY) / 2 * scale, scale };
  render(performance.now());
}

function update(dt) {
  if (!path.length) return;
  const target = path[0];
  const dx = target.x - actor.x;
  const dy = target.y - actor.y;
  const length = Math.hypot(dx, dy);
  const travel = Math.min(length, dt * .33);
  if (length) {
    const vector = project(dx, dy);
    actor.facing = Math.abs(vector.x) > Math.abs(vector.y) * 1.28 ? "side" : vector.y < 0 ? "back" : "front";
    actor.flip = actor.facing === "side" && vector.x < 0;
    actor.x += dx / length * travel;
    actor.y += dy / length * travel;
    elapsed += dt;
  }
  if (travel === length) path.shift();
  if (path.length) return;
  actor.walking = false;
  destination = null;
  const callback = arrival;
  arrival = null;
  callback?.();
}

function frame(now) {
  raf = 0;
  const dt = Math.min(32, now - (lastFrame ?? now));
  lastFrame = now;
  update(dt);
  render(now);
  if (actor.walking || payment) animate();
  else lastFrame = undefined;
}

function animate() {
  if (!raf) raf = requestAnimationFrame(frame);
}

function walk(point, callback) {
  const next = route(actor, point);
  if (!next.length) {
    status.textContent = "The furniture blocks that route.";
    return;
  }
  path = next;
  destination = next.at(-1);
  arrival = callback;
  actor.walking = true;
  animate();
}

function pickup(table) {
  if (carried) {
    status.textContent = "Serve the plate you’re carrying first.";
    return;
  }
  walk(passStop, () => {
    if (orders.get(table.id) !== "waiting") return;
    carried = table.id;
    orders.set(table.id, "carried");
    status.textContent = "Carrying " + table.name.toLowerCase() + ".";
  });
}

function approach(table) {
  if (carried !== table.id) {
    status.textContent = "Pick up " + table.name.toLowerCase() + " at the pass.";
    return;
  }
  walk({ x: table.stopX, y: table.stopY }, () => {
    orders.set(table.id, "served");
    carried = null;
    payment = { x: table.x, y: table.y, start: performance.now() };
    status.textContent = [...orders.values()].every(state => state === "served") ? "Both guests have been served." : table.name + " served.";
  });
}

function pointer(event) {
  if (!view) return;
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left - view.x) / view.scale;
  const y = (event.clientY - rect.top - view.y) / view.scale;
  const target = hotspots.findLast(point => Math.hypot(x - point.x, y - point.y) <= point.radius);
  if (target) {
    target.action();
    return;
  }
  const point = ground(x, y);
  if (point.x >= 0 && point.y >= 0 && point.x <= ROOM.width && point.y <= ROOM.depth) walk(point);
}

function keyboard(event) {
  if (!view) return;
  if (event.key === "Enter") {
    const table = dining.find(order => order.id === carried || (!carried && orders.get(order.id) === "waiting"));
    if (table) (carried ? approach : pickup)(table);
    return;
  }
  const move = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -48], ArrowDown: [0, 48] }[event.key];
  if (!move) return;
  event.preventDefault();
  const delta = ground(...move);
  walk({
    x: Math.min(ROOM.width - 10, Math.max(10, actor.x + delta.x)),
    y: Math.min(ROOM.depth - 10, Math.max(10, actor.y + delta.y)),
  });
}

function restart() {
  if (!view) return;
  path = [];
  carried = payment = destination = arrival = null;
  Object.assign(actor, entry, { walking: false, facing: "front", flip: false });
  for (const table of dining) orders.set(table.id, "waiting");
  status.textContent = instructions;
  render(performance.now());
}

async function open() {
  const [images, farmerImage, atlas] = await Promise.all([
    Promise.all([...spriteNames].map(async name => [name, await decode(spriteRoot + name + ".webp")])),
    decode("../sprites/farmer_frames.webp"),
    fetch("../sprites/farmer_frames.json").then(response => response.json()),
  ]);
  Object.assign(art, Object.fromEntries(images));
  farmer = farmerImage;
  frames = atlas.frames;

  // Render the static room only once. The scene canvas persists through movement and rotations.
  background = document.createElement("canvas");
  background.width = Math.ceil(bounds.maxX - bounds.minX + 76);
  background.height = Math.ceil(bounds.maxY - bounds.minY + 68);
  const sceneContext = background.getContext("2d");
  sceneContext.translate(-bounds.minX + 38, -bounds.minY + 34);
  drawArchitecture(sceneContext);

  status.textContent = instructions;
  canvas.addEventListener("pointerup", pointer);
  canvas.addEventListener("keydown", keyboard);
  document.querySelector("#reset").addEventListener("click", restart);
  new ResizeObserver(resize).observe(canvas);
  resize();
}

open().catch(error => {
  console.error(error);
  status.textContent = "The restaurant artwork could not load. Reload to try again.";
});
