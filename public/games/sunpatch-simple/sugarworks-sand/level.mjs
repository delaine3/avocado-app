export function decodeLevel(level) {
  const cells = new Uint8Array(level.width * level.height);
  let cursor = 0;
  for (const run of level.runs.split(".")) {
    const count = parseInt(run.slice(0, -1), 36);
    const color = Number(run.at(-1));
    cells.fill(color, cursor, cursor + count);
    cursor += count;
  }
  if (cursor !== cells.length) throw new Error("Artwork data is incomplete.");
  return { ...level, cells };
}
