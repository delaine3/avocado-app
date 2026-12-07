# Sunpatch people catalogue and artwork

## Names

Replace or extend [identity-catalogue.json](identity-catalogue.json). Its
`names` array contains 939 complete names in Unicode. Each row is a full
name, including any surname particles or diacritics. Keep culturally
appropriate pairings and spelling together in a single row. The game
allocates rows without replacement and prefers unused first and last name
tokens while enough are available. Save files store the assigned spelling
and immutable person ID, so reordering, editing or expanding this file
does not rename anyone already assigned.

## Available and missing artwork

Four paired looks already ship in `sprites/worker_frames.webp` and
`sprites/worker_frames.json`. Their registered IDs and regions are
`estate-look-01` (maya), `estate-look-02` (mateo), `estate-look-03`
(amina) and `estate-look-04` (hana). The portrait uses the upper part of
the same front-facing sprite. The older standalone portrait sheets have
no verified association with individual world sprites and are not used
as interchangeable portraits for named employees.

The first missing set is **36 paired character looks**. Supply the three
files below for each ID in this exact inclusive range.

| Missing visual IDs | Sets |
| --- | --- |
| `estate-look-05`–`estate-look-10` | 6 |
| `estate-look-11`–`estate-look-20` | 10 |
| `estate-look-21`–`estate-look-30` | 10 |
| `estate-look-31`–`estate-look-40` | 10 |

All files go in `public/games/sunpatch-simple/sprites/estate/`.
Substitute the full visual ID for `{look}` in each filename. For example,
the first missing set is `estate-look-05-portrait.webp`,
`estate-look-05-world.webp` and `estate-look-05-world.json`.

| Filename | Specification |
| --- | --- |
| `{look}-portrait.webp` | 128 × 128 px transparent WebP. Head and shoulders. Eyes near the upper third. |
| `{look}-world.webp` | 432 × 636 px transparent WebP. Untrimmed 3 × 3 grid of 144 × 212 px cells. |
| `{look}-world.json` | Phaser JSON Hash atlas. Nine unrotated frame rectangles with no padding or trimming. |

From top to bottom, use front, right-facing side and back. From left to
right, use idle, step 1 and step 2. Frame identifiers are
`{look}-{front|side|back}-{idle|step-1|step-2}`. The game mirrors the side
frames when moving left. Set the frame rectangles to
`x = column × 144`, `y = row × 212`, `w = 144` and `h = 212`.
Center each stance at x 72 with ground contact at y 198. Walking should
alternate weight while keeping the same ground anchor.

Match the existing Sunpatch’s dimensional, hand-painted perspective and
warm light. Preserve the same face, skin tone, hair, clothing and
accessories across the portrait and all nine frames. Vary silhouettes and
features across looks without tying them to any name, nationality,
personality or job. Keep backgrounds transparent and leave out logos,
text and baked-in shadows.

Once a complete set is present, register its three URL paths under
`installed` in [employee-identities.js](employee-identities.js).
Use `estate-look-41` onward for additional sets. In saves, a look remains
assigned to its original person across promotions, transfers and reloads.
People waiting for artwork show initials in cards and share the generic
worker sprite when shown on the map. Forty complete sets support forty
distinct paired assignments. An estate with a longer identity history
may need more sets because earlier assignments stay reserved.
