# Sugarworks falling sand

In Sunpatch Farm, open Sugarworks on the map and select **Sand puzzle**. **Play a batch** uses the normal factory input and payment checks. The paid job stores the container choices and simulation ticks needed to restore the artwork, conveyor and grains in transit. Finished sugar uses the normal workshop collection and distribution rules.

The original standalone page at `/games/sunpatch-simple/sugarworks-sand/index.html` uses the same renderer and simulation. Start a local server from the repository root.

```sh
python3 -m http.server 3000 --directory public
```

Then open `http://localhost:3000/games/sunpatch-simple/sugarworks-sand/index.html`. Choose colored containers to collect sand from the extraction floor. The five-slot conveyor makes the order matter. Use Undo to return to the moment before your last choice, or Restart for a clean board.

The single Crescent Moon level uses 32,560 grains in four approved collection colors. The queue starts with Pink, Yellow, Purple, and Blue, and the opening pink bin can fill by itself. The existing WebP is sampled offline into row-major runs of palette indices. A bottom-up cellular pass moves each grain downward or diagonally into vacant cells. A short transfer queue conserves grains in transit and reserves container space until they arrive. All containers together hold exactly the source image's grains by color. Filled containers leave the conveyor automatically.

The standalone room uses the original Sugarworks interior, conveyor, and color-matched wooden container stages copied verbatim from the approved sprite archive. The playable conveyor occupies the spot reserved by the illustrated belt. Grain shading is presentation-only, and the fill meter and functional container placeholders remain usable if a sprite is missing.

The standalone page never starts the farm engine or connects to accounts, production or saves. The board lives in memory until reload or closure. The simulation uses a fixed 72 Hz step with a capped per-frame workload. The display uses one Canvas pixel per grain. Physics skips empty rows and rows resting on solid support, and Canvas updates only changed bands and the active chute. The floor spans the chamber, and the prototype uses discrete gravity and throughput rather than continuous momentum or a mechanical chute model.

To resample at a different development resolution, run `node scripts/sunpatch-sand-level.mjs WIDTH` (173–272 columns, default 220) from the repository root. The generator uses the repository's Sharp install. It scales container capacities by color. Recheck solvability after changing the resolution. The tested release board is 220 × 148.

```sh
node --test --test-isolation=none tests/sunpatch-sugarworks-sand.test.mjs tests/sunpatch-sugarworks.test.cjs
node tests/browser/sunpatch-sugarworks-sand.cjs chromium
node tests/browser/sunpatch-sugarworks-sand.cjs webkit
```

The browser runner requires Playwright and the corresponding installed browser. Keep the static server running. Optionally set `SAND_URL` to another instance, `BROWSER_PATH` to an installed browser executable or `SAND_SCREENSHOTS` to capture the tablet layouts.
