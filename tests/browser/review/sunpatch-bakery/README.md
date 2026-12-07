# Sunpatch Bakery artwork review

These screenshots show the running game with a synthetic estate and live
bakery controls. The portrait was compared side by side with the owner's
960 × 1280 design. The review adjusted the portrait offset, rack quantities,
ingredient placement, and the scale of the workstations. Narrow windows keep
the same actions visible with shorter customer portraits and a compact oven
bank. Upgrades with four or six ovens display every installed oven.

- [Reference-size portrait, WebKit](portrait-960x1280.jpg)
- [Landscape tablet, WebKit](landscape-1180x820.jpg)
- [Portrait phone, Chromium](phone-390x844.jpg)

`SUNPATCH_BAKERY_ART=1 node tests/browser/sunpatch-layout.cjs` runs the artwork
and interaction regression at eight viewport sizes. Set `SUNPATCH_ENGINE=webkit`
to run WebKit and `SUNPATCH_SCREENSHOTS=/tmp/bakery-review` to capture the
running game. Set `SUNPATCH_VIEWPORT=844x273` to exercise the short embedded
landscape height.

The source sheet is the owner's attachment. The individual WebP crops live
in `public/games/sunpatch-simple/sprites/bakery/`. The extraction script accepts
the original sheet. Other recipes or ingredients use the existing game assets.
