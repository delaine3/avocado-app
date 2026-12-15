# Sunpatch Restaurant Phase 1 art handoff

Phase 1 uses geometric placeholders. Final sprites belong in `public/games/sunpatch-simple/sprites/restaurant/`. The visual registry is in `restaurant-ui.js`; its keys correspond to the records below. Send lossless RGBA WebP with transparent surroundings for objects and characters. Use the three-quarter view and warm farm palette, with light from upper left. Point shadows toward lower right. Never bake furniture, people, lettering or readable counters into the room image.

## Room and fixtures

The room projects the existing 16 × 12 logical starter plan. Supply furniture at one consistent scale, approximately 96 source pixels per tile in width at the center of the room. The measurements below are suggested delivery sizes. Keep each sprite in the same bounding box for every state and include ground anchors in the asset handoff. Use one static frame for a state unless a strip is specified.

| Registry key / layout ID | Filename | Pixels | Ground anchor (normalized) | Required visual states |
| --- | --- | --- | --- | --- |
| room | `room.webp` | 1600 × 1040 | (0.50, 1.00) | Bare floor and back wall, no furniture. Outer edges can be cropped at smaller aspect ratios. |
| exterior | `exterior.webp` | 640 × 480 | (0.50, 0.90) | Farm-map storefront, centered entrance, distinguishable from the Bakery. Door threshold aligned with the existing approach point. |
| table2 / table-1, table-2 | `table2-{clean,occupied,dirty}.webp` | 240 × 196 | (0.50, 0.88) | Clean linen, two place settings; occupied state should leave space for separate dishes; dirty state without fixed dishes. |
| chair / seats in layout | `chair-{left,right}.webp` | 104 × 128 | (0.50, 0.92) | Left and right facing dining chairs. Deliver separately from the table. |
| fridge / fridge-1 | `fridge-{closed,open}.webp` | 210 × 248 | (0.50, 0.93) | Doors closed and open. |
| prep / prep-1 | `prep-counter.webp` | 220 × 157 | (0.50, 0.91) | Bare countertop. |
| stove / stove-1 | `stove-{idle,cooking,ready}.webp` | 226 × 174 per frame | (0.50, 0.92) | Idle and ready are static. Cooking is a four-frame horizontal strip at 140 ms per frame. |
| sink / sink-1 | `sink-{idle,washing}.webp` | 208 × 154 per frame | (0.50, 0.92) | Washing is a four-frame horizontal strip at 140 ms per frame. |
| plateRack / rack-1 | `plate-rack-{full,low,empty}.webp` | 208 × 184 | (0.50, 0.93) | Three fill levels. |
| pass / pass-1 | `serving-pass.webp` | 320 × 174 | (0.50, 0.92) | Bare usable surface for plated food. |
| plates | `plates-{clean,dirty}.webp` | 96 × 72 | (0.50, 0.84) | Clean plate stack and dirty dish stack. |
| food | `meal-{carrotSoup,scrambledEggs,butteredCorn}.webp` | 96 × 72 | (0.50, 0.82) | Distinct dish silhouettes, with equal plate size. |

## Characters

Use `person-<id>-<state>.webp` files. Required identifiers are `player`, `server`, `chef`, `dishwasher`, and `guest-01` through `guest-06`. Player and employee sprites need `idle`, `walk`, `carry`, and `work` states. Guests need `idle`, `walk`, `sit`, and `eat`. Outfit-neutral tools and dishes must be separate overlays. Employee appearances can later resolve through the existing global employee identity registry using these same frame and anchor conventions.

- Each frame is 112 × 144 px. Ground contact is at (0.50, 0.92). Keep boots, body scale and centerline aligned across frames. The character occupies approximately one logical tile.
- Four rows in order facing up, right, down, left. Use 4 columns for idle, sit and eat, and 6 for walk, carry and work. Sheets are 448 × 576 or 672 × 576 px respectively. Supply both side facings for characters carrying dishes.
- Frame timing is 220 ms idle, 85 ms walk/carry, 150 ms work, 200 ms sit/eat. Provide a consistent hand contact marker per facing (suggested x/y coordinates in each frame included with delivery). Cook at stove, plate at pass, wash at sink, and use the separate meal/plate art for carry animations.
- Collision, interaction cells and seats stay in `restaurant-starter-layout.json`. Sort by the projected ground contact point. Supply overlays separately from the floor and characters, including dish anchors on the table, serving pass and countertop.

Phase 1 keeps the approved 8,500-gold purchase, recipes, and catalog wages. The dining room admits guests in the standard 09:00–17:00 shift. Staff roles are fixed for this slice. The restaurant simulation pauses outside the room; the farm clock, normal estate production and payroll continue. The owner can keep serving seated guests after hours. Background operation, relief and transfers into restaurant roles, stock logistics, equipment purchases, extra menu items, expansion and spectator mode are later work.

Orders hold exact ordinary graded lots from Pantry, Market or Reserve at confirmation. Protected commercial lots, bakery holds and handcrafted stock stay out of the allocation. Cooking consumes the reservation. A cancelled unprepared order returns its original grades, with overflow in the delivery bay. The save keeps separate guest, plate, claim and station references. Claim completion advances the party before another actor can claim the same transition.
