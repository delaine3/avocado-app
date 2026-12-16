# Sunpatch Restaurant 2.0 · Phase 1 review

## What master already contained

- [PR #218](https://github.com/delaine3/avocado-app/pull/218) separated cooking controls from table service and let manual cooking wait for the player.
- [PR #219](https://github.com/delaine3/avocado-app/pull/219) added a persistent sweetcorn claim across peeling, cutting, butter, cooking and plating. Its close-up visuals still use generated shapes in the running UI.
- [PR #220](https://github.com/delaine3/avocado-app/pull/220) filtered out kitchen fixtures in dining, drew them in a kitchen gallery and tested that stations could still be reached. It did not create a shared collision partition or a physical stockroom door.
- The Bakery keeps independently interactive ingredients, bowl and ovens, actual product artwork and simultaneous state indicators in a single room. Its targets remain in place while the state changes. Those are the interaction and presentation standards for the future recipe work.

## Phase 1 implementation

The dining room and kitchen now share a collision partition with two usable doors and a serving pass with an interaction cell on each side. Installed cooking and washing equipment have kitchen footprints and can be used on that floor. The stockroom annex has its own doorway, walkable aisle and approved shelving. The stock controls use the same capacity, target, transfer and delivery logic as before.

Meal delivery still picks up at the dining side of the pass. Washing now picks up dirty dishes from the table before routing through a door to the sink or dishwasher. The carrying state survives a save. A chef can continue other orders while the player is away, without taking the player's in-progress manual order. The layout retains table and station identifiers. If the new wall covers a restored employee position, the actor moves to an adjacent walkable cell and retains the claim. There is no save schema change.

The restaurant now uses the same visual-viewport and safe-area bounds as other game dialogs. The previous rule used the full viewport width in addition to a left inset. Browser captures showed the resulting 6-pixel overhang before the fix.

## Save investigation

The managed game captures a whole checkpoint no more than once a second during normal play. The account controller validates it against a 1 MiB UTF-8 limit, journals pending progress in one of two browser slots, waits 2.5 seconds for a quiet period, and also flushes every 15 seconds. It permits one request at a time. Scene animation does not trigger account writes per frame. The recorded 48-bed browser checkpoints were approximately 90 KB with all five restaurant expansions installed. Restaurant task and economic transitions request a checkpoint, while ordinary actor steps do not. The Supabase RPC uses expected revision and generation, checks the account, enforces the same payload limit and serializes writes per account.

The warning means the client considers progress unsafe. Examples include a failed cloud write while browser retention is unavailable, an offline checkpoint without a journal, an invalid account payload, or two diverged copies without room to preserve both. A warning alone does not identify which happened. The local tests can reproduce quota and failed-network combinations, revision conflicts, and response loss after a successful commit. They cannot determine what the production request returned for this account.

Previously, a new local checkpoint created during an older write shared that write's operation token. This made newer bytes look like the acknowledged payload. A receipt now identifies only the exact write. A continuation identifies newer local progress based on that write, checked against the account generation, revision and operation before automatic recovery. The regression drops an already committed response and reloads with a newer journal. The warning, export path and server checks remain enabled. No production records or infrastructure were changed.

## Browser captures

| Room | WebKit · 810 × 1080 | Chromium · 1080 × 810 |
| --- | --- | --- |
| Dining | [Portrait](images/sunpatch-restaurant-2-phase-one/portrait-dining.webp) | [Landscape](images/sunpatch-restaurant-2-phase-one/landscape-dining.webp) |
| Kitchen | [Portrait](images/sunpatch-restaurant-2-phase-one/portrait-kitchen.webp) | [Landscape](images/sunpatch-restaurant-2-phase-one/landscape-kitchen.webp) |
| Stockroom | [Portrait](images/sunpatch-restaurant-2-phase-one/portrait-stock.webp) | [Landscape](images/sunpatch-restaurant-2-phase-one/landscape-stock.webp) |

The actual AvoLog shell was also rendered using a local Next.js fixture with mocked account RPCs. Chromium and WebKit passed [embedded portrait](images/sunpatch-restaurant-2-phase-one/shell-embedded.webp) and [immersive landscape](images/sunpatch-restaurant-2-phase-one/shell-immersive.webp) viewport checks.

The tablet journey checked the installed fixture list in both rooms, walked through both partitions, picked up an active order after reload, placed the meal at the pass, served it, collected payment and returned dirty dishes to the kitchen. Automated coverage includes all 32 upgrade combinations, restoration from a previous position now covered by a wall, retaining a player's claim while staff are working, and reloading while carrying dishes.

## Phase 2 visual asset request

The current artwork pack contains one empty panoramic interior and individual equipment, furniture, character and decor sprites. It does not contain coordinated room-specific architectural layers for a close, expandable kitchen. Phase 1 uses the approved room art to verify the installed fixtures and movement. The screenshots still show excessive empty space, uncertain seating alignment and the same window treatment in both rooms. They are routing evidence.

Use the approved low three-quarter camera composition as the visual reference for the following production art. Deliver artwork with no UI, text, people, furniture, appliances or baked-in shadows from movable objects.

| Asset | Specification |
| --- | --- |
| `kitchen-shell.webp` | At least 2400 × 1600. Warm oak, cream plaster with rear and short side walls, sage trim, arched windows and copper/brass details. Show both dining exits and the stockroom doorway. Keep the prep wall aligned to a continuous appliance run. |
| `dining-shell.webp` | At least 2400 × 1600, same camera, scale, texture and light direction as the kitchen. Show the reception entrance and matching cutaway kitchen wall. Keep both service door positions and the serving pass opening aligned. |
| `stockroom-shell.webp` | At least 1200 × 1000, same scale and perspective. Leave a clear receiving aisle. Shelving and supplies should remain independent sprites. |
| `oak-floor-tile.webp` and `oak-threshold.webp` | Seamless 768 × 768 oak tile and transparent doorway threshold at least 384 pixels wide, matching the three room shells. Supply the floor-to-wall baseline and doorway anchors in source pixels. |
| `restaurant-seat-anchors.json` and replacement seated poses where missing | Provide rear/front seat contact anchors, both useful table facings, and clear transparent silhouettes. Minimum recommended 320 pixels tall per seated pose. Keep the same character proportions as approved standing art. |

Kitchen and dining expansions need matching wall and floor edge pieces at the same scale. Phase 2 remains open pending a suitable close architectural composition. Physical expansion, new cooking interactions, serving presentation and broader automation follow in order.
