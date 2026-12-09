# Confectionery Works HD browser review

- [Portrait WebKit at 820 × 1180](portrait.jpg)
- [Landscape WebKit at 1180 × 820](landscape.jpg)
- [Supplied visual reference](../../../../public/games/sunpatch-simple/sprites/confectionery-v3/reference/approved-gameplay.webp)

The captures use a synthetic 48-bed estate. They show a real touch merge and its Market deposit. The harness adds later-stage sample pieces before capture to show their scale and spacing. The original 48-bed export was also tested in an isolated browser context with the Confectionery enabled for the test. Only the synthetic estate appears in the screenshots.

Both tablet sizes verified all 40 decoded sprites, visible chrome, no tabletop scrolling, centered and off-center touch launches, exact batch and stock accounting, save and reload, Dark chocolate production access, and Market orders featuring confectionery.

The 19 focused checks passed. The full suite passed 418 of 438 checks. An isolated run on master `9afad16` reproduced the same 20 failures. Tablet controls were tested with WebKit touch emulation.
