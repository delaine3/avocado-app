(function(root){
"use strict";
function mount(host, puzzle, {
  level, decide, step, blocked = () => "", isVisible = () => true, lockedWin = false,
  onProgress = () => {}, onComplete = () => {},
}){
  const { width, height, palette } = level;
  const view = document.createElement("section");
  view.className = "sugar-sand";
  view.innerHTML = `
    <header>
      <div>
        <p>Sugarworks</p>
        <h1>${level.name}</h1>
      </div>
      <div class="actions">
        <button id="undo" disabled>Undo</button>
        <button id="restart" disabled>Restart</button>
      </div>
    </header>
    <section class="stage" aria-label="Sugarworks workshop">
      <div class="workshop">
        <div class="room-art"></div>
        <div class="chamber">
          <canvas aria-label="${level.name} sand board and extraction floor"></canvas>
        </div>
        <div class="conveyor">
          <div id="belt" class="belt" aria-label="Active conveyor"></div>
        </div>
      </div>
    </section>
    <section class="controls" aria-label="Collection controls">
      <div class="label">
        <h2>${puzzle.columns?"Container queue":"Available containers"}</h2>
        <div class="queue-meta">
          <button id="sand-colours" aria-pressed="false" disabled>Sand colours</button>
          <span id="slots"></span>
          <progress id="total" max="100" value="0" aria-label="Sugar collected" hidden></progress>
        </div>
      </div>
      <p class="sand-instructions">Choose an exposed container. It collects matching grains as they reach the outlet. Use Sand colours to see the exact matches.</p>
      <p id="status" role="status" hidden></p>
      <div id="queue" class="queue" aria-label="${puzzle.columns?"Choose the front container in a column":"Choose a container"}"></div>
      <div id="sand-result" hidden></div>
    </section>
`;
  host.append(view);
  const byId = id => view.querySelector("#" + id);
  const status = byId("status");
  const canvas = view.querySelector("canvas");
  const chute = 12, rows = height + chute;
  canvas.width = width;
  canvas.height = rows;
  const aspect = width / rows;
  canvas.style.setProperty("--board-aspect", aspect);
  view.style.setProperty("--stage-aspect", aspect);
  // Keep the simulation raster small. Only the visible, nearest-neighbor canvas uses tablet DPR.
  const raster = document.createElement("canvas");
  raster.width = width;
  raster.height = rows;
  const source = raster.getContext("2d");
  const display = canvas.getContext("2d", { alpha: false });
  if (!source || !display) throw new Error("This browser could not start Canvas.");
  display.imageSmoothingEnabled = false;
  const grainShade = Uint8Array.from(puzzle.board, (_, i) => (Math.imul(i ^ (i >>> 4), 1013) >>> 3) & 7);
  const image = source.createImageData(width, rows);
  const pixels = new Uint32Array(image.data.buffer);
  const colors = new Uint32Array(palette.length * 8);
  const bytes = new Uint8Array(colors.buffer);
  for (let color = 0; color < palette.length; color++) {
    const rgb = parseInt((palette[color]?.[1] || "#211b30").slice(1), 16);
    for (let shade = 0; shade < 8; shade++) {
      const offset = (color * 8 + shade) * 4;
      const light = color ? (shade === 7 ? 42 : (shade - 3) * 5) : 0;
      bytes[offset] = clamp((rgb >> 16) + light);
      bytes[offset + 1] = clamp(((rgb >> 8) & 255) + light);
      bytes[offset + 2] = clamp((rgb & 255) + light);
      bytes[offset + 3] = 255;
    }
  }

  const belt = byId("belt");
  const queue = byId("queue");
  const slots = byId("slots");
  const total = byId("total");
  const undo = byId("undo");
  const restart = byId("restart");
  const events = new AbortController();
  const listen = { signal: events.signal };
  const colourToggle = byId("sand-colours");
  const artwork = new Image();
  let artworkReady = false;
  let showColours = false;
  colourToggle.addEventListener("click", () => {
    showColours = !showColours;
    colourToggle.setAttribute("aria-pressed", String(showColours));
    draw(true);
  }, listen);
  artwork.addEventListener("load", () => {
    artworkReady = true;
    colourToggle.disabled = false;
    draw(true);
  }, listen);
  if (level.id) artwork.src = "/games/sunpatch-simple/sprites/sugarworks/artwork/" + level.id + ".webp";
  belt.style.setProperty("--slots", puzzle.slots);
  if (puzzle.columns) {
    queue.dataset.columns = "";
    queue.style.setProperty("--columns", puzzle.columns.length);
    const rows=Math.max(...puzzle.columns.map(column => column.length));
    queue.style.setProperty("--rows",rows);
    view.style.setProperty("--queue-extra",Math.max(0,rows-3)*50+"px");
  }
  restart.disabled = false;
  total.hidden = false;
  function makeContainer(element, swatch, name) {
    element.className = "bin";
    element.dataset.colour = name.toLowerCase();
    element.style.setProperty("--sand", swatch);
    const sprite = new Image();
    sprite.alt = "";
    const fallback = document.createElement("span");
    fallback.className = "fallback";
    const marker = document.createElement("span");
    marker.className = "bin-color";
    marker.setAttribute("aria-hidden","true");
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
    makeContainer(button, swatch, name).src = spritePath(name, 0);
    queue.append(button);
    button.addEventListener("click", () => {
      if (decide("activate", id)) wake();
    }, listen);

    const active = document.createElement("div");
    active.dataset.container = id;
    active.dataset.place = "queued";
    active.setAttribute("role", "progressbar");
    active.setAttribute("aria-label", name + " container fill");
    active.setAttribute("aria-valuemax", "7");
    const sprite = makeContainer(active, swatch, name);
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
    const blocker = blocked();
    undo.disabled = Boolean(blocker) || !puzzle.history.length || lockedWin && puzzle.status === "won";
    restart.disabled = Boolean(blocker) || lockedWin && puzzle.status === "won";
    const disabled = Boolean(blocker) || puzzle.status === "won" || puzzle.status === "blocked" || activeCount >= puzzle.slots;
    if (puzzle.columns && (queueCount !== reportedAvailable || instant)) {
      for (const [column, choices] of puzzle.columns.entries()) {
        let depth = 0;
        for (const id of choices) {
          if (!puzzle.queue.includes(id)) continue;
          const {button,name} = bins[id];
          button.dataset.front = String(depth === 0);
          button.setAttribute("aria-label", name + (depth ? " container, blocked by the one in front" : " container, front of queue"));
          button.style.setProperty("--column",column);
          button.style.setProperty("--depth",depth++);
        }
      }
    }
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
      const unavailable = disabled || !hidden && Boolean(puzzle.columns) && button.dataset.front !== "true";
      if (button.disabled !== unavailable) button.disabled = unavailable;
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
      slots.textContent = "Belt " + activeCount + "/" + puzzle.slots;
      slots.setAttribute("aria-label", activeCount + " of " + puzzle.slots + " conveyor slots occupied");
    }
    reportedAvailable = queueCount;
    const percent = Math.floor(100 * puzzle.collected / puzzle.total);
    if (total.value !== percent) total.value = percent;
    const message = puzzle.status === "won" ? level.name + " complete. Every grain collected." :
      blocker || (puzzle.status === "blocked" ? "Conveyor stuck. Undo or restart." : "");
    setText(status, message);
    const hideStatus = !message;
    if (status.hidden !== hideStatus) status.hidden = hideStatus;
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function present(top = 0, bottom = rows) {
    // Use the same pixel grid on every draw, including updates to only part of the board.
    const scale = canvas.height / rows;
    display.save();
    if (top > 0 || bottom < rows) {
      const first = Math.floor(top * scale), last = Math.ceil(bottom * scale);
      display.beginPath();
      display.rect(0, first, canvas.width, last - first);
      display.clip();
    }
    if (artworkReady && !showColours && top < height) {
      display.imageSmoothingEnabled = true;
      display.drawImage(artwork, 0, 0, canvas.width, height * scale);
      display.imageSmoothingEnabled = false;
    }
    display.drawImage(raster, 0, 0, canvas.width, canvas.height);
    display.restore();
  }

  function resizeCanvas({width: cssWidth, height: cssHeight}) {
    if (!cssWidth || !cssHeight) return;
    // Cap large displays at the pixel budget of a 2x tablet board.
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2_000_000 / (cssWidth * cssHeight)));
    const w = Math.round(cssWidth * scale), h = Math.round(cssHeight * scale);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    display.imageSmoothingEnabled = false;
    present();
  }
  const canvasSize = new ResizeObserver(([entry]) => resizeCanvas(entry.contentRect));
  canvasSize.observe(canvas);

  function paint(top, bottom) {
    source.putImageData(image, 0, 0, 0, top, width, bottom - top);
    present(top, bottom);
  }

  function draw(reset = false) {
    const { board, travel, rate, flightCount, flightX, flightTo, tick } = puzzle;
    const top = reset ? 0 : puzzle.dirtyTop;
    const bottom = reset ? height - 1 : puzzle.dirtyBottom;
    const paintChute = reset || puzzle.inFlight || previousFlight;
    const textured = artworkReady && !showColours;
    for (let i = top * width; i < (bottom + 1) * width; i++) {
      const color = board[i];
      // At its source position a grain reveals the approved artwork. Moving grains retain their playable colour.
      pixels[i] = textured && color && color === level.cells[i] ? 0 : colors[color * 8 + grainShade[i]];
    }
    puzzle.dirtyTop = height;
    puzzle.dirtyBottom = -1;

    if (!paintChute) {
      if (top < height) paint(top, bottom + 1);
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
        pixels[y * width + x] = colors[puzzle.containers[id].color * 8 + ((i + tick) % 5 ? 6 : 7)];
      }
    }
    paint(top, rows);
  }

  const targets = new Float32Array(bins.length);
  let previousFlight = 0;
  let frame = 0;
  let last = null;
  let accumulator = 0;
  let paused = true;
  let reportedTick = puzzle.tick;
  let nextCheckpoint = performance.now() + 5000;
  const interval = 1000 / 72;
  function canPlay() {
    return !paused && !document.hidden && isVisible() && !blocked() && puzzle.status === "running";
  }
  function wake(reset = false) {
    refresh(reset);
    if (reset) draw(true);
    if (!frame && canPlay()) frame = requestAnimationFrame(update);
  }
  function checkpoint(now = performance.now(), force = false) {
    if (reportedTick === puzzle.tick || !force && now < nextCheckpoint) return;
    reportedTick = puzzle.tick;
    nextCheckpoint = now + 5000;
    onProgress();
  }
  function update(now) {
    frame = 0;
    if (!canPlay()) {
      stop();
      return;
    }
    accumulator = Math.min(interval * 3, accumulator + (last === null ? interval : now - last));
    last = now;
    let changed = false;
    const before = puzzle.status;
    while (accumulator >= interval && puzzle.status === "running") {
      changed = step() || changed;
      accumulator -= interval;
    }
    if (changed || before !== puzzle.status) {
      draw();
      refresh();
    }
    const won = before !== "won" && puzzle.status === "won";
    checkpoint(now, puzzle.status !== "running");
    if (won) onComplete();
    if (!frame && canPlay()) frame = requestAnimationFrame(update);
    else if (puzzle.status !== "running") stop();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    accumulator = 0;
    checkpoint(performance.now(), true);
  }
  function revise(verb) {
    if (!decide(verb)) return;
    stop();
    wake(true);
  }
  undo.addEventListener("click", () => revise("undo"), listen);
  restart.addEventListener("click", () => revise("restart"), listen);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else wake();
  }, listen);
  window.addEventListener("pagehide", stop, listen);
  window.addEventListener("pageshow", wakeOnReturn, listen);
  function wakeOnReturn(event) {
    if (event.persisted) wake(true);
  }
  draw(true);
  return {
    show() {
      paused = false;
      wake();
      if (!canPlay() && frame) stop();
    },
    hide() {
      paused = true;
      if (frame || last !== null || reportedTick !== puzzle.tick) stop();
    },
    dispose() {
      paused = true;
      stop();
      canvasSize.disconnect();
      events.abort();
      artwork.removeAttribute("src");
      view.remove();
    },
    result: byId("sand-result"),
    actions: view.querySelector("header .actions"),
  };
}

function spritePath(name, stage) {
  const colour = name.toLowerCase();
  const art = {rose: "pink", charcoal: "purple"}[colour] || colour;
  return "/games/sunpatch-simple/sprites/sugarworks/containers/" + art + "/0" + stage + ".webp";
}

function clamp(value) {
  return Math.min(255, Math.max(0, value));
}
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

root.SunpatchSandView = { mount };
})(globalThis);
