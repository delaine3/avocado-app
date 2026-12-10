# Estate integration browser review

- [Confectionery below Sunset Ridge](shop.jpg)
- [Approved Sweet counter packaging](sweet-counter.jpg)
- [Approved Orchard packaging](orchard.jpg)
- [Juicery upgrade quote](juicery-upgrade.jpg)

Screenshots were captured in tablet WebKit on a representative 48-bed save. The browser walked the farmer through Sunset Ridge's gate and into the relocated shop. Seven live confectionery stage sprites were placed on the two boards by the test harness for visual inspection. The regular touch-merge journey separately verified inventory deposits and reload.

## Startup diagnosis

The standalone production URL at commit `84936ef` reached the first frame in clean Chromium and WebKit contexts with ordinary network responses. The signed-out application route `/farm` redirected to `/login`. There was no live authenticated session available for reproduction.

When the test returned HTTP 404 for the optional `estate-icons/chocolate.svg` on the deployed game, Phaser reported `Artwork could not load: estate-resource-chocolate` at `Load textures and atlases`. The global loader error handler made that optional request fatal. The patch allows optional art to fail, loads the new exterior independently, and queues confectionery stock art after the first frame. The same fault injection now reaches the starter farm in both guest mode and a same-origin managed iframe. The managed fixture simulates a parent that has confirmed there is no account save. It does not contact Supabase.

## Results

- Mobile-sized Chromium and WebKit passed clean guest boot and the optional-asset failure cases with empty storage. With local fixture delivery, clean startup reached the first frame in 4.2 seconds in Chromium and 3.7 seconds in WebKit. Tablet WebKit passed the 48-bed workflow without unexpected failed requests or browser errors.
- The approved source archive is retained. Only cropped, transparent WebP derivatives are served by the game. The eight runtime assets total about 0.72 MiB.
- The production build, TypeScript check and 31 focused tests passed. The full suite passed 422 of 442 tests. The same 20 tests failed on untouched master.
