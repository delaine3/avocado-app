# Restaurant implementation handoff

## First PR scope
Build an end-to-end playable opening-day restaurant before broad expansion. A player can seat a party, take an order, reserve real ingredients, cook, carry food, serve, collect payment, clear and wash dishes, and reset the table. Add a server, chef and dishwasher as the first automation demonstration; allow the player to cover all other tasks. Use temporary geometric sprites only. No new generated artwork, no bakery redesign, no new seasonal engine in this first PR.

## Verified repository integration points
- `restaurant-catalog.js`: immutable product, role, equipment and room definitions, available as CommonJS and browser global SunpatchRestaurantCatalog.
- `restaurant-starter-layout.json`: provisional 16x12 logical tile layout. Use stable instance IDs and separate walkable interaction cells from occupied footprints. This is not a final art composition.
- `index.html`: currently loads local Phaser and separate deferred scripts. Follow existing loading conventions; inspect `game.js`, `workplace-navigation.js`, and scene lifecycle before adding navigation.
- `core.js`: shared farm state, update/normalize, day clock (25 minutes), seedReserve, recordCoins, production, operations, artisan and logistics modules.
- `production-core.js`: grade-aware stock/add/take/move/transferLots/transferQuote, inventory, product and routing. Inspect signatures and existing reservation semantics before implementing adapters. Never directly mutate legacy stock in parallel with grade lots.
- `operations-core.js`: roster, shifts, qualifications, hiring, pay, relief, manager reports and asset maintenance. Reuse these rather than creating a competing payroll or employee identity system.
- `bakery-core.js`: canonical finished goods and order reservations; cheesecake is cornCustard and brownies are pineappleTart.
- `juicery-core.js`: canonical juice products and managed stock; use real lots.
- Existing save synchronization must remain intact. Follow its actual schema and serialization, not speculative parallel storage.

## Suggested state and lifecycle
A restaurant record is additive and defaults to unbuilt when absent. Use stable IDs, a monotonic simulation clock and serializable data only. Keep rendering state separate from persisted economic state.
Party: arriving -> waiting -> seated -> ordered -> awaitingFood -> eating -> awaitingPayment -> departing -> departed.
Table: clean -> occupied -> dirty -> clearing -> clean.
Order line: requested -> reserved -> preparing -> ready -> carried -> served; cancellation follows a defined recovery path.
Plate: clean -> held -> plated -> served -> dirty -> washing -> clean. A plate is in exactly one state/location. Start with a finite stock (provisional 12 plates, subject to plate-rack capacity).
Task: queued -> claimed -> moving -> working -> done; release/requeue safely on interruption, never repeat committed effects. Each has stable ID, target, prerequisites, actor and optional station reservation. Claims and station occupancy must be released on shift end or abandonment.
Do not make a party leave with unpaid revenue already credited. Revenue is posted once per settled bill; partial payment is not necessary in the first slice. Reserve ingredients at order confirmation, consume once at preparation, release unused reservations on cancellation. Cooked meals do not revert into raw inputs. Never invent inventory for a live save. Seed only isolated test fixtures.

## Presentation and art contract
Use the supplied layout as a logical coordinate system; project into a low-elevation three-quarter view. Sort by ground-contact/depth point, not image top. Camera and zoom never change collision geometry. Use separate render entities for architecture, furniture, dishes, equipment and people. Use one centralized registry mapping logical IDs and visual states to asset records. In absence of final art, use geometric placeholders without failing the scene. No images should be generated, redrawn or baked into backgrounds by Codex.
Each final sprite record should specify asset URL, native dimensions, scale relative to a logical tile, normalized ground-contact anchor, facing, frame timing, and optional overlay offsets. Footprints, interaction cells and seat cells belong to the layout, not transparent image bounds. Use stable naming and report required changes to the art manifest before production. Four visible walking directions minimum; mirror only where appropriate, especially for carrying objects. Artwork team owns actual pixel dimensions and final frames.

## Acceptance gate for first PR
1. Existing saves load unchanged; construction is an explicit purchase protected by seed reserve.
2. Two clean tables can serve consecutive parties; every task is reachable and observable. No fake stock or cash.
3. Tap-to-move / tap-to-interact works on tablet; no joystick requirement; wallet and clock remain visible.
4. Hired workers visibly perform assigned work; player can cover remaining duties. No task or station double claim.
5. Save/load mid-order, mid-cook and before payment; resume without duplicate items or revenue. Validate stale task claims and occupied station references.
6. Leaving/re-entering the restaurant does not create a second ticking simulation or clear work in progress.
7. Add automated tests for exact accounting, finite plate circulation, interrupted tasks, reachability, save round-trip and legacy save migration. Run the existing checks and report browser testing honestly.
8. Deliver a separate PR with a playable first slice and list any unresolved integrations. Later PRs handle expansion, additional roles, full automation, shared seasons and polish.

## Production guardrails
Do not change the existing bakery mechanics, replace previously approved sprites, add sound, add unnecessary stock tabs or force the player to carry supplies after logistics staff have been assigned. Do not make restaurant expansion mandatory for farm progression. Costs, layout and animation timing are provisional and may be adjusted for playability with documented changes.
