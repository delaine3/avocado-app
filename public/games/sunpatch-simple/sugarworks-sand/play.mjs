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
  const grainShade = Uint8Array.from(puzzle.board, (_, i) => (Math.imul(i ^ (i >>> 4), 1013) >>> 3) & 7);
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
  restart.disabled = false;
  total.hidden = false;
  function makeContainer(element, name, swatch) {
    element.className = "bin";
    element.style.setProperty("--sand", swatch);
    const sprite = new Image();
    sprite.alt = "";
    const fallback = document.createElement("span");
    fallback.className = "fallback";
    const marker = document.createElement("span");
    marker.className = "marker";
    marker.textContent = name;
    element.append(sprite, fallback, marker);
    sprite.addEventListener("load", () => {
      delete sprite.dataset.missing;
      sprite.dataset.loaded = "";
    }, listen);
    sprite.addEventListener("error", () => {
      delete sprite.dataset.loaded;
      sprite.dataset.missing = "";
    }, listen);
    return sprite;
  }

  const bins = puzzle.containers.map(({ id, color, capacity }) => {
    const [name, swatch] = palette[color];
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.bin = id;
    button.setAttribute("aria-label", name + " container");
    makeContainer(button, name, swatch).src = spritePath(name, 0);
    queue.append(button);
    button.addEventListener("click", () => {
      if (puzzle.activate(id)) wake();
    }, listen);

    const active = document.createElement("div");
    active.dataset.container = id;
    active.dataset.place = "queued";
    active.setAttribute("role", "progressbar");
    active.setAttribute("aria-label", name + " container fill");
    active.setAttribute("aria-valuemax", "7");
    const sprite = makeContainer(active, name, swatch);
    belt.append(active);
    return { button, active, sprite, name, capacity, position: -1, stage: -1 };
  });

  let reportedActive = -1;
  let reportedAvailable = -1;
  let lastStatus;
  function refresh(instant = false) {
    const activeCount = puzzle.belt.length;
    const queueCount = puzzle.queue.length;
    if (lastStatus !== puzzle.status) {
      lastStatus = puzzle.status;
      view.dataset.state = lastStatus;
    }
    const flowing = puzzle.inFlight > 0 ? "1" : "0";
    if (view.dataset.flight !== flowing) view.dataset.flight = flowing;
    if (view.dataset.active !== String(activeCount)) view.dataset.active = activeCount;
    undo.disabled = !puzzle.history.length;
    const disabled = puzzle.status === "won" || puzzle.status === "blocked" || activeCount >= puzzle.slots;
    for (let id = 0; id < bins.length; id++) {
      const bin = bins[id];
      const { button, active, sprite, name, capacity } = bin;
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
      if (hidden) {
        const fill = Math.floor(7 * filled / capacity);
        if (bin.stage !== fill) {
          bin.stage = fill;
          sprite.src = spritePath(name, fill);
          active.style.setProperty("--fill", fill / 7);
          active.setAttribute("aria-valuenow", fill);
        }
      }
    }
    if (reportedActive !== activeCount) {
      reportedActive = activeCount;
      slots.textContent = activeCount + " / " + puzzle.slots + " active";
    }
    if (reportedAvailable !== queueCount) {
      reportedAvailable = queueCount;
      remaining.textContent = queueCount + " left";
    }
    const percent = Math.floor(100 * puzzle.collected / puzzle.total);
    if (total.value !== percent) total.value = percent;
    let message = messages[puzzle.status];
    if (puzzle.status === "running" && !puzzle.inFlight) message = "Sugar settling…";
    if (puzzle.status === "ready" && activeCount) {
      message = "Choose another container to reach buried colors.";
    }
    setText(status, message);
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const messages = {
    won: "Crescent Moon complete. Every grain collected.",
    blocked: "Conveyor stuck. No matching sand can reach the floor. Undo or restart.",
    ready: "Choose a container to collect matching grains from the floor.",
    running: "Collecting through the extraction floor…",
  };

  function draw(reset = false) {
    const { board, travel, rate, flightCount, flightX, flightTo, tick } = puzzle;
    const top = reset ? 0 : puzzle.dirtyTop;
    const bottom = reset ? height - 1 : puzzle.dirtyBottom;
    const paintChute = reset || puzzle.inFlight || previousFlight;
    for (let i = top * width; i < (bottom + 1) * width; i++) {
      pixels[i] = colors[board[i] * 8 + grainShade[i]];
    }
    puzzle.dirtyTop = height;
    puzzle.dirtyBottom = -1;

    if (!paintChute) {
      if (top < height) context.putImageData(image, 0, 0, 0, top, width, bottom + 1 - top);
      return;
    }
    previousFlight = puzzle.inFlight;
    pixels.fill(colors[0], board.length);
    for (let x = 0; x < width; x += 3) pixels[board.length + x] = colors[2 * 8];
    for (let id = 0; id < targets.length; id++) targets[id] = -1;
    for (let i = 0; i < puzzle.belt.length; i++) targets[puzzle.belt[i]] = (i + .5) * width / puzzle.slots;
    for (let slot = 0; slot < travel; slot++) {
      const fraction = ((tick - 1 - slot + travel) % travel) / (travel - 1);
      const y = height + 1 + Math.round(fraction * (chute - 2));
      const offset = slot * rate;
      for (let i = offset; i < offset + flightCount[slot]; i++) {
        const id = flightTo[i];
        const x = Math.round(flightX[i] * (1 - fraction) + targets[id] * fraction);
        pixels[y * width + x] = colors[puzzle.containers[id].color * 8 + 6];
      }
    }
    context.putImageData(image, 0, 0, 0, top, width, canvas.height - top);
  }

  const targets = new Float32Array(bins.length);
  let previousFlight = 0;
  let frame = 0;
  let last = null;
  let accumulator = 0;
  const interval = 1000 / 72;
  function wake(reset = false) {
    refresh(reset);
    if (reset) draw(true);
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

function spritePath(name, stage) {
  return "../sprites/sugarworks/containers/" + name.toLowerCase() + "/0" + stage + ".webp";
}

function clamp(value) {
  return Math.min(255, Math.max(0, value));
}
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
