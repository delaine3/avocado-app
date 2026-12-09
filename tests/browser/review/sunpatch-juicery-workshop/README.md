# Juicery workshop browser review

- [Portrait WebKit at 820 × 1180](portrait.jpg)
- [Landscape WebKit at 1180 × 820](landscape.jpg)
- [Approved reference](../../../../public/games/sunpatch-simple/sprites/juicery-workshop/reference/sunpatch_farm_juicery_puzzle.png)

Screenshots show an active premium carrot batch in the synthetic 48-bed estate. The touch journey also passed in an isolated copy of an existing 48-bed export with the test Juicery and ingredients enabled. No personal save is included in this branch.

WebKit verified both artwork layers, no gameplay scrolling, reachable controls, touch pours, sealed bottles, symbols, hint, batch options, and an exact-once inventory deposit after a mid-batch reload. The artwork and canvas were ready 0.93–1.40 seconds after selecting Play batch in the local harness. These timings exclude actual network transfer. Both runtime artwork layers together are about 530 KiB, while the original PNGs, manifest, and README match the bytes inside the supplied archive.

All 12 Juicery unit tests passed. The full suite passed 419 of 439 tests. The same 20 failures occurred on unmodified master at `a87226f`. Tablet sizes were tested with WebKit touch emulation.
