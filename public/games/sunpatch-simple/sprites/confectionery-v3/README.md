# Confectionery Works v3: high-resolution artwork

Install this folder at `public/games/sunpatch-simple/sprites/confectionery-v3/`. The manifest maps all eight existing runtime IDs to five zero-based stage indexes. The 40 transparent WebP files are native-size crops of dedicated high-resolution source sheets; no upscaling was performed. The scene background and empty tray are separate images. `reference/approved-gameplay.webp` is the intended composition, not a playable background. Optional UI reference crops are from the earlier small sheet, not high-resolution assets. Render actual labels and counters dynamically.

## Integration requirements
- Preserve IDs, saved stage indexes, boards, prepared batches, staffing, recipes, inventory and existing production rules. Update displayed stage names to match the manifest where needed.
- Use individual transparent images, not a low-resolution atlas. Preserve aspect ratio and contact anchor. Preload and verify decode of every file; do not draw a placeholder once loaded.
- The shop fills the viewport, with the separate table occupying most of its width. Project logical physics coordinates to the inner tray polygon, invert this transform for touch input, and keep walls, aim guide, launch line and collision visuals consistent. Keep portrait and landscape playable without scrolling.
- Hang dynamic order tickets above the table; keep exit, wallet, next piece, prepared counts and controls visible. No sound, audio code or sound toggle.
- Every successful merge credits one real item immediately, including the first and terminal merge. Show the actual pantry/market destination and session production counts. Preserve existing grade and bonus rules; never award stock twice. Packing does not create additional inventory.
- Retain PR #157 market catalog fallback. Verify all 40 asset loads, actual late-game orders, save/reload, inventory accounting, touch/aim/collisions, portrait and landscape tablet screenshots, and complete regression suite. Do not merge until verified.
