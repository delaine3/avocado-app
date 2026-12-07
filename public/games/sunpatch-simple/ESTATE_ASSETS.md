# Sunpatch estate character artwork

The character registry in `employee-identities.js` accepts 32 stable visual IDs from
`estate-look-01` through `estate-look-32`. A look is independent of the employee’s
name, department, grade, schedule and household. Transfers should use the same art.
Supply the same character design for the portrait and world atlas. The game uses
the existing worker artwork as a fallback until a complete set is registered.

| Destination under `public/games/sunpatch-simple/sprites/estate/` | File requirements |
| --- | --- |
| `estate-look-NN-portrait.webp` | 128 × 128 px, transparent WebP, head and shoulders, eyes near the upper third, clear silhouette on cream |
| `estate-look-NN-world.webp` | 432 × 636 px, transparent WebP, untrimmed 3 × 3 atlas of 144 × 212 px cells |
| `estate-look-NN-world.json` | Phaser JSON Hash atlas, 9 unrotated frame rectangles, no padding or trimming |

Each atlas row is a facing. From top to bottom use front (toward the camera),
side (facing right) and back (away from the camera). Each row is idle, step 1,
step 2. Use frame IDs such as `estate-look-01-front-idle`,
`estate-look-01-side-step-1` and `estate-look-01-back-step-2`. Use
`x = column × 144`, `y = row × 212`, `w = 144`, `h = 212` in each
`frames[name].frame` rectangle. The game mirrors the right-facing frames for left
movement. Keep the stance centered at x 72 and the ground contact at y 198 in
every cell. The two steps should alternate weight without moving the ground anchor.

Use the existing Sunpatch worker atlas and Bakehouse as references for perspective,
dimensional hand-painted shading, soft edges and warm light. Make individuals
readable at small scale through face shape, complexion, hair texture and silhouette,
age, clothing and accessories. Mix these qualities independently of nationality,
household type, job, pay or experience. Avoid logos, text, backgrounds and baked-in
ground shadows. No new building sprites are required for the current workshop
expansions.

After all three files for a look are supplied, add an entry to `installed` in
`employee-identities.js` with the URL paths for `portrait`, `world` and `frames`.
Keep the look ID and existing save identity stable when replacing files.
