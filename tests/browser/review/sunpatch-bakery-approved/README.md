# Approved Bakery artwork review

| Browser viewport | Actual gameplay capture |
| --- | --- |
| WebKit tablet, 820 × 1180 | [Kiwi cheesecake during a stir](tablet-mixing.jpg) |
| Chromium mobile, 390 × 844 | [Kiwi cheesecake during a stir](mobile-mixing.jpg) |
| Chromium desktop, 1440 × 900 | [Mixing with a stocked cooling rack](desktop-mixing.jpg) |

The captures use the representative late-game estate and show the live queue, approved portraits, rack stock, and ingredients added through the real kitchen controls. A separate copy of the established 48-bed export is used for save testing. No player save is included.

The 36 runtime WebPs total about 1.24 MiB. The source archive and its manifest document the approved images. Transparent margins were trimmed with a common crop for all bowl states, and the artwork is requested only as needed. The test decoded all 36 sprites after the gameplay checks and confirmed no approved bakery sprite request before the first farm frame.

Browser tests covered the eight existing recipes, all three frames of each batter shade, a stationary bowl, duplicate-tap protection, stock deductions, oven transfer, save reload, and distinct portraits for a six-person queue. The existing serving and tending journey also passed. A simulated 404 on one stir frame and the rack image preserved mixing and allowed a mixed batch to wait while ovens were full.

The TypeScript checks and production build passed. All 10 Bakery artwork and operations tests passed. The full suite passed 423 of 443 tests, with the same 20 failures on untouched master `eeeba37`. Playwright used disposable browser contexts and touch emulation. Physical devices and signed-in production cloud persistence were outside the browser checks.
