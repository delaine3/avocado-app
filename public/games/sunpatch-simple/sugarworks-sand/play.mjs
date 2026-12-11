import { SandPuzzle } from "./sand.mjs";
import { decodeLevel } from "./level.mjs";

const view = document.querySelector("main");
const status = document.getElementById("status");
try {
  const response = await fetch(new URL("./crescent-moon.json", import.meta.url));
  if (!response.ok) throw new Error("Crescent Moon could not be loaded.");
  run(decodeLevel(await response.json()));
} catch (error) {
  status.textContent = error.message + " Reload to try again.";
}

function run(level) {
  const { width, height, palette } = level;
  const puzzle = new SandPuzzle(level);
  const canvas = document.querySelector("canvas");
  // Keep this small pixel buffer CPU-backed to avoid synchronizing GPU uploads each frame.
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context) throw new Error("This browser could not start Canvas.");
  const chute = 12;
  canvas.width = width;
  canvas.height = height + chute;
  canvas.style.setProperty("--board-aspect", width / canvas.height);
  const image = context.createImageData(width, canvas.height);
  const pixels = new Uint32Array(image.data.buffer);
  const colors = new Uint32Array(palette.length * 8);
  const bytes = new Uint8Array(colors.buffer);
  for (let color = 0; color < palette.length; color++) {
    const rgb = parseInt((palette[color]?.[1] || "#211b30").slice(1), 16);
    for (let shade = 0; shade < 8; shade++) {
      const offset = (color * 8 + shade) * 4;
      const light = color ? (shade - 3) * 3 : 0;
      bytes[offset] = clamp((rgb >> 16) + light);
      bytes[offset + 1] = clamp(((rgb >> 8) & 255) + light);
      bytes[offset + 2] = clamp((rgb & 255) + light);
      bytes[offset + 3] = 255;
    }
  }

  const belt = document.getElementById("belt");
  const queue = document.getElementById("queue");
  const slots = document.getElementById("slots");
  const remaining = document.getElementById("remaining");
  const total = document.getElementById("total");
  const undo = document.getElementById("undo");
  const restart = document.getElementById("restart");
  const events = new AbortController();
  const listen = { signal: events.signal };
  belt.style.setProperty("--slots", puzzle.slots);
  queue.style.setProperty("--queue-rows", Math.ceil(puzzle.containers.length / 5));
  restart.disabled = false;
  const bins = puzzle.containers.map(({ id, color, capacity }) => {
    const [name, swatch] = palette[color];
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.bin = id;
    button.className = "bin";
    button.style.setProperty("--sand", swatch);
    button.setAttribute("aria-label", name + " container, " + capacity + " grains");
    const mark = document.createElement("span");
    mark.className = "swatch";
    mark.setAttribute("aria-hidden", "true");
    button.append(mark, name, Object.assign(document.createElement("span"), { textContent: capacity }));
    queue.append(button);
    button.addEventListener("click", () => {
      if (puzzle.activate(id)) wake();
    }, listen);

    const active = document.createElement("div");
    active.className = "bin";
    active.dataset.container = id;
    active.dataset.place = "queued";
    active.style.setProperty("--sand", swatch);
    const gauge = document.createElement("progress");
    gauge.value = 0;
    gauge.max = capacity;
    gauge.setAttribute("aria-label", name + " container fill");
    const reading = document.createElement("span");
    active.append(name, gauge, reading);
    belt.append(active);
    return { button, active, gauge, reading, capacity, position: -1 };
  });

  let reportedCollected = -1;
  let reportedActive = -1;
  let reportedAvailable = -1;
  function refresh(instant = false) {
    view.dataset.state = puzzle.status;
    view.dataset.active = puzzle.belt.length;
    view.dataset.flight = puzzle.inFlight;
    undo.disabled = !puzzle.history.length;
    const disabled = puzzle.status === "won" || puzzle.status === "blocked" || puzzle.belt.length >= puzzle.slots;
    for (let id = 0; id < bins.length; id++) {
      const bin = bins[id];
      const { button, active, gauge, reading, capacity } = bin;
      const position = puzzle.belt.indexOf(id);
      const filled = puzzle.filled[id];
      const place = position >= 0 ? "active" : filled === capacity ? "leaving" : "queued";
      if (active.dataset.place !== place) {
        if (place === "active" && !instant && !reduceMotion.matches) {
          active.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
        }
        active.dataset.place = place;
      }
      if (position >= 0 && bin.position !== position) {
        bin.position = position;
        active.style.setProperty("--position", position);
      }
      const hidden = place !== "queued";
      if (button.hidden !== hidden) button.hidden = hidden;
      if (button.disabled !== disabled) button.disabled = disabled;
      if (bin.filled !== filled) {
        bin.filled = filled;
        gauge.value = filled;
        reading.textContent = filled + " / " + capacity;
      }
    }
    if (reportedActive !== puzzle.belt.length) {
      reportedActive = puzzle.belt.length;
      slots.textContent = reportedActive + " / " + puzzle.slots + " active";
    }
    if (reportedAvailable !== puzzle.queue.length) {
      reportedAvailable = puzzle.queue.length;
      remaining.textContent = reportedAvailable + " available";
    }
    if (reportedCollected !== puzzle.collected) {
      reportedCollected = puzzle.collected;
      total.textContent = format.format(reportedCollected) + " / " + fullTotal + " grains collected";
    }
    let message = messages[puzzle.status];
    if (puzzle.status === "running" && !puzzle.inFlight) message = "Sand settling…";
    if (puzzle.status === "ready" && puzzle.belt.length) {
      message = "Sand has settled. Choose another container to expose buried colors.";
    }
    setText(status, message);
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const format = new Intl.NumberFormat();
  const fullTotal = format.format(puzzle.total);
  const messages = {
    won: "Crescent Moon complete. Every grain collected.",
    blocked: "Conveyor stuck. No matching sand can reach the floor. Undo or restart.",
    ready: "Choose a container to collect matching grains from the floor.",
    running: "Collecting through the extraction floor…",
  };

  function draw() {
    const { board, travel, rate, flightCount, flightX, flightTo, tick } = puzzle;
    for (let i = 0; i < board.length; i++) {
      const noise = (Math.imul(i ^ (i >>> 4), 1013) >>> 3) & 7;
      pixels[i] = colors[board[i] * 8 + noise];
    }
    pixels.fill(colors[0], board.length);
    for (let x = 0; x < width; x += 3) pixels[board.length + x] = colors[7 * 8];
    for (let slot = 0; slot < travel; slot++) {
      const fraction = ((tick - 1 - slot + travel) % travel) / (travel - 1);
      const y = height + 1 + Math.round(fraction * (chute - 2));
      const offset = slot * rate;
      for (let i = offset; i < offset + flightCount[slot]; i++) {
        const bin = puzzle.containers[flightTo[i]];
        const destination = (puzzle.belt.indexOf(bin.id) + .5) * width / puzzle.slots;
        const x = Math.round(flightX[i] * (1 - fraction) + destination * fraction);
        pixels[y * width + x] = colors[bin.color * 8 + 6];
      }
    }
    context.putImageData(image, 0, 0);
  }

  let frame = 0;
  let last = null;
  let accumulator = 0;
  const interval = 1000 / 72;
  function wake(reset = false) {
    refresh(reset);
    if (reset) draw();
    if (!frame && !document.hidden && puzzle.status === "running") frame = requestAnimationFrame(update);
  }
  function update(now) {
    frame = 0;
    accumulator = Math.min(interval * 3, accumulator + (last === null ? interval : now - last));
    last = now;
    let changed = false;
    const before = puzzle.status;
    while (accumulator >= interval && puzzle.status === "running") {
      changed = puzzle.step() || changed;
      accumulator -= interval;
    }
    if (changed || before !== puzzle.status) {
      draw();
      refresh();
    }
    if (puzzle.status === "running") frame = requestAnimationFrame(update);
    else stop();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    accumulator = 0;
  }
  undo.addEventListener("click", () => {
    if (puzzle.undo()) {
      stop();
      wake(true);
    }
  }, listen);
  restart.addEventListener("click", () => {
    stop();
    puzzle.restart();
    wake(true);
  }, listen);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else wake();
  }, listen);
  window.addEventListener("pagehide", event => {
    stop();
    if (!event.persisted) events.abort();
  }, listen);
  window.addEventListener("pageshow", event => {
    if (event.persisted) wake(true);
  }, listen);
  wake(true);
}

function clamp(value) {
  return Math.min(255, Math.max(0, value));
}
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
