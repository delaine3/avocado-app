# Sunpatch usability review

The screenshots show a synthetic 48-bed farm running in a browser.

1. [Field Management with assigned crop sprites](01-field.jpg)
2. [Field Management with Farm office collapsed](02-field-collapsed.jpg)
3. [Field Management with Farm office expanded](03-field-expanded.jpg)
4. [Management / Today](04-today.jpg)
5. [People with compact employee cards](05-people.jpg)
6. [Tractor rental duration selection](06-rental.jpg)
7. [Tractor rental expiry warning](07-warning.jpg)
8. [Bakery with one customer](08-bakery-one.jpg)
9. [Bakery with multiple customers in tablet landscape](09-bakery-multiple.jpg)
10. [Portrait bakery with recipe sprites and active ovens](10-bakery-recipes-and-ovens.jpg)

The portrait bakery was compared with the earlier supplied 960 × 1280 design.
Artwork is re-extracted from the existing sheet. Ingredient and cloth masks
keep the original illustrations while removing the printed tiles and the
neighboring artwork. Customer faces, bars, and order bubbles are separately
positioned. The oven artwork keeps its source aspect ratio.

The newer screenshots mentioned in the request were unavailable in the
workspace. The management colors reuse the existing Sunpatch cream, rim, ink,
and forest-green tokens. Selected states mix the warm rim with forest green
to produce muted olive.

The previous eight-hour option on master was a local tractor contractor at
950 gold. This change uses that amount as the baseline for a player-driven
rental and leaves contractor working hours separate. Discounts are 2% at
24 hours, 6% at three days, and 10% at seven days. A day is 24 game hours.

Use `SUNPATCH_CONSOLIDATED=1` or `SUNPATCH_BAKERY_ART=1` with
`node tests/browser/sunpatch-layout.cjs` to run the corresponding browser
journey. Set `SUNPATCH_ENGINE=webkit` for WebKit and
`SUNPATCH_SCREENSHOTS=/tmp/sunpatch-review` to capture screenshots.
