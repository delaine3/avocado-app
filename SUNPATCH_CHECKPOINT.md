# Sunpatch Development Checkpoint

Last updated: 2026-12-24
Current step: 118

## Development environment

- Repository: delaine3/avocado-app
- Local branch: explore (verify with git branch --show-current)
- Active game: public/games/sunpatch-simple
- Embedded within AvoLog
- Target device: 11-inch iPad
- Development server: npm run dev
- Environment: Windows PowerShell, Node.js, Python and Pillow
- Python 3.15.3 and Pillow 13.0.0 installed

## Development instructions

- Work incrementally, one step at a time.
- Inspect existing implementation before making changes.
- Prefer PowerShell over VS Code for precise edits.
- VS Code automatic formatting previously caused enormous unrelated diffs.
- Use Resolve-Path, System.IO.File.ReadAllText and WriteAllText.
- Verify replacement targets occur exactly once.
- Run node --check after JavaScript edits.
- Use git --no-pager diff to inspect changes.
- Stage specific files rather than using git add .
- Preserve existing uncommitted work.
- Do not repeat completed investigations.
- Update this checkpoint regularly.

## Completed: 12-minute game day

Commit: c690a67
File: public/games/sunpatch-simple/game.js

Changed:
  rules.advanceDay(state,dt,focused)

To:
  rules.advanceDay(state,dt*(25/12),focused)

Important decisions:
- Preserve the internal 25-minute calendar scale for save compatibility.
- Accelerate the gameplay clock at the gameplay boundary only.
- Do not rebalance employee production or recipe durations.
- Do not change oven capacity.
- User accepts potentially lower employee production per game day.

Verification:
- JavaScript syntax check passed.
- Clock calculation test passed.
- Browser testing completed; clock was sufficiently close to 12 minutes.
- Intermittent pauses were observed; cause unconfirmed.
- Full regression suite: 581 passed, 2 failed, 583 total.
- The same two failures existed before the clock modification.

Pre-existing failures:
- tests/sunpatch-save-gateway.test.cjs
- tests/sunpatch-saves.test.cjs
- TypeScript export syntax error in src/lib/sunpatch-saves.ts
- Node version at testing: v22.14.0

## Grocery Store improvements

### Completed locally

File: grocery-ui.js

Delivery product dropdown now groups products by source:
- Bakery
- Farm Reserve
- Juicery
- Market
- Pantry
- Warehouse

Products are sorted alphabetically within each group.
Browser verification passed.
Verify whether this change has been committed.

### Outstanding: ordering unavailable products

User wants to request products even when source inventory is zero.

Relevant files:
- grocery-core.js
- grocery-ui.js
- logistics-core.js

Relevant functions:
- deliveryChoices
- dispatch
- requestGrocery
- groceryPending
- loadGrocery
- deliverGrocery
- requestGroceryStaff

Current implementation excludes products with zero available stock.

Proposed implementation, not yet started:
- Include valid unavailable products in manual ordering.
- Clearly display zero available stock.
- Persist orders awaiting stock.
- Reserve actual inventory only when it becomes available.
- Preserve player priority over automated employee requests.
- Do not create phantom stock or duplicate inventory.
- Waiting orders must not block unrelated available deliveries.
- Inspect save normalization and capacity calculations.
- Preserve pantry protection and Bakery routing restrictions.
- Consider cancellation and partial fulfillment.

## Crop utilization audit

All 15 existing crops have at least one processing use.

Existing crops:
carrot, strawberry, blueberry, pineapple, corn, watermelon,
sugarcane, wheat, cacao, grape, kiwi, peach, cherry, apple, orange.

Crops currently dependent on Juicery for processing:
- Apple
- Cherry
- Grape
- Orange
- Peach
- Watermelon

Wheat, corn and carrot also serve as livestock feed.

Objective:
Expand production opportunities for underutilized crops using
existing unused artwork before commissioning additional sprites.

## Unused artwork

Original archives in repository root:
- Sunpatch_Artwork_Part_1.zip
- Sunpatch_Artwork_Part_2.zip

Part 1 includes:
- Nut trees, persimmon and pomegranate
- Plum
- Papaya
- Pear
- Butternut squash
- Great Pumpkin Parade
- Approved landscape and Bakery references

Part 2 includes:
- Autumn environment
- Bakery pastry sheet
- Bakery exterior
- Cranberry
- Pumpkin growth and harvest
- Sweet potato
- Fig
- Pumpkin varieties

Original pastry sheet:
autumn/bakery/pastry-sheet.png

Dimensions: 1536 x 1024
Layout: 6 columns x 5 rows

Successfully extracted all 30 pastry sprites using Python/Pillow.

Extraction method:
- Use alpha threshold 32 to isolate connected components.
- Flood fill each individual pastry.
- Expand component mask using MaxFilter(3).
- Preserve original alpha where alpha >= 32.
- Crop to individual sprite bounds.
- Add 8 pixels of transparent padding.
- Save as lossless WebP.

Extraction verified visually on multiple background colors.
User approved the results.

Extracted files currently located at:
$env:TEMP\sunpatch-pastries\extracted

IMPORTANT:
Temporary files may eventually disappear.
Preserve the extracted artwork in a durable location.

Extracted sprite filenames:
- carrot-cake.webp
- strawberry-shortcake.webp
- pistachio-cheesecake.webp
- cornbread.webp
- chocolate-brownies.webp
- lemon-layer-cake.webp
- cherry-lattice-pie.webp
- apple-pie.webp
- pumpkin-pie.webp
- pecan-pie.webp
- blueberry-crumble-muffin.webp
- chocolate-chip-muffin.webp
- caramel-cupcake.webp
- chocolate-cupcake.webp
- pumpkin-seed-cupcake.webp
- caramel-apple-cupcake.webp
- mixed-berry-muffin.webp
- cinnamon-roll.webp
- cranberry-scone.webp
- cinnamon-doughnut.webp
- caramel-doughnut.webp
- maple-leaf-cookie.webp
- acorn-cookie.webp
- pumpkin-cookie.webp
- mixed-berry-tart.webp
- pear-almond-tart.webp
- chocolate-ganache-tart.webp
- apple-rose-tart.webp
- glazed-bundt-cake.webp
- cranberry-mini-cake.webp

Names are provisional visual identifications.
Some products already exist in the game.
Do not overwrite existing approved artwork automatically.
Some pastries require crops not yet implemented.

## CURRENT TASK: Three new Bakery products

### Completed

1. Extracted and visually verified individual pastry artwork.
2. Copied three sprites into:
   public/games/sunpatch-simple/sprites/bakery-approved/pastries/
3. Registered artwork in bakery-art.js.
4. Added recipe definitions in bakery-core.js.
5. Both modified JavaScript files passed syntax checks.
6. Inspected estate-scene.js.
7. Inspected farm table generator.
8. Searched Bakery files for seasonal recipe logic; no matches.

New product IDs:
- applePie
- cherryLatticePie
- appleRoseTart

### Recipe definitions

Apple pie:
- Level: 1
- License: 2200
- Apples: 6
- Flour: 3
- Sugar: 2
- Butter: 1
- Baking fee: 78
- Baking duration: 23000 ms
- Yield: 2
- Unit value: 480

Cherry lattice pie:
- Level: 2
- License: 3600
- Cherries: 6
- Flour: 3
- Sugar: 2
- Butter: 2
- Baking fee: 110
- Baking duration: 26000 ms
- Yield: 3
- Unit value: 360

Apple rose tart:
- Level: 4
- License: 9800
- Apples: 8
- Flour: 4
- Sugar: 3
- Butter: 2
- Cream: 2
- Eggs: 2
- Baking fee: 235
- Baking duration: 36000 ms
- Yield: 3
- Unit value: 790

Prices, progression levels and quantities are provisional.
Verify crop unlock levels and gameplay balance.
Do not introduce new seasonal restrictions.

### Artwork integration findings

bakery-art.js:
- pastryFiles maps product IDs to approved WebP filenames.
- New mappings already added.
- Existing mappings preserved.

estate-scene.js:
- icon() accepts products registered through bakeryArt.pastry(id).
- Approved pastry artwork is used automatically for inventory icons.
- No modification currently required.
- Other rendering paths still require gameplay verification.

grocery-ui.js:
- Existing picture() implementation supports approved Bakery artwork.
- Verify new products appear correctly.

kitchen.js:
- Contains legacy product-specific rendering.
- Inspect if new products do not render correctly.

Legacy product IDs:
- cornCustard actually represents Kiwi cheesecake.
- pineappleTart actually represents Dark chocolate brownies.
- Do not rename these IDs casually because of save compatibility.

### Generated farm tables

Generator:
scripts/build-sunpatch-tables.cjs

Dedicated test:
scripts/test-sunpatch-tables.cjs

Output:
public/games/sunpatch-simple/farm-tables.js

The generator automatically includes bakery.RECIPES.
No generator modification is required for the new recipes.

IMPORTANT:
farm-tables.js had an unexplained uncommitted modification
before the new pastries were implemented.

Do not overwrite or discard that modification without inspection.

### Exact next step: 118

Back up the existing generated farm tables.

PowerShell:

$path = "public/games/sunpatch-simple/farm-tables.js"
$backup = Join-Path $env:TEMP "sunpatch-farm-tables-before-pastries.js"
Copy-Item $path -Destination $backup
Get-Item $backup | Select-Object FullName, Length
git --no-pager diff --stat -- $path

This command was provided but execution has not been confirmed.

### Remaining work

- Confirm farm table backup.
- Inspect existing generated table differences without printing
  the entire minified file.
- Regenerate tables safely.
- Compare generated output against the backup.
- Verify new recipe prices.
- Run dedicated farm table tests.
- Verify recipe unlocks and ingredient consumption.
- Verify manual and automated Bakery production.
- Verify save persistence.
- Verify Grocery Store product recognition and delivery.
- Verify approved artwork in all relevant interfaces.
- Ensure Bakery products never enter Market inventory.
- Run regression tests and compare against baseline.
- Test in browser.
- Commit only intended files.

## Standing Sunpatch requirements

- Bakery goods must NEVER go to Market.
- Creamery goods must not be sold in Market.
- Confectionery products should go to Bakery pantry first.
- Protect Bakery pantry ingredient supply.
- Grocery Store should sell confectionery products.
- Never destroy inventory when removing furniture.
- Empty compatible furniture should accept available products.
- Player delivery requests take priority over employee requests.
- Suspend inactive graphical processing without suspending
  economic simulation.
- Preserve existing saves.
- Do not change oven capacity without explicit instruction.

## Other outstanding work

- Grocery ordering when source stock is unavailable.
- Further pastry integration from extracted artwork.
- Expand uses for underutilized fruits.
- Introduce additional crops from unused artwork where appropriate.
- Complete an actual unused-sprite reference audit.
- Investigate pre-existing save regression failures separately.

## Working tree precautions

Previously observed untracked files:
- cultured-butter-shortbread.webp
- greek-yoghurt-cake.webp
- mascarpone-berry-tart.webp
- mature-cheddar-scones.webp
- sunpatch-baseline-results.txt
- sunpatch-test-results.txt

Verify current git status rather than assuming these still exist.
Do not accidentally include unrelated files in the pastry commit.

## Checkpoint maintenance

Update after each meaningful implementation milestone.

Record:
- Date and current step
- Files changed
- Decisions made
- Commands executed
- Test results
- Unresolved issues
- Exact next action

Remove obsolete pending tasks once verified complete.
Retain important architectural decisions and known baseline failures.
## Progress update - Steps 118-133

COMPLETED:
- Regenerated farm-tables.js.
- Verified all existing table data remains unchanged.
- Added prices for the three new pastries.
- Farm table integration tests passed.
- Updated approved artwork regression test from 53 to 56 sprites.
- Artwork regression test passed.
- Added three independent Bakery production regression tests.
- All three new production tests passed.

VERIFIED:
- Correct recipe licensing and progression.
- Exact ingredient consumption and production fees.
- Correct finished batch quantities.
- In-flight production survives save normalization.
- Finished products survive save normalization.
- Finished pastries do not enter Market inventory during tested production.

REMAINING:
- Run full Sunpatch regression suite.
- Verify Grocery Store integration.
- Check manual kitchen and employee production.
- Verify crop unlock progression and recipe ordering.
- Test in browser.
- Review changes and commit intended files only.

KNOWN BASELINE:
- Two pre-existing TypeScript save test failures.
- Four unrelated sprites generated by artwork tests.
- New pastry changes not yet committed.

NEXT STEP: 135 - Run full Sunpatch regression suite.

## Progress update: Steps 135-160 completed

- All three new orchard pastries implemented.
- Apple pie, cherry lattice pie and apple rose tart.
- All require Bakery level 4 (Orchard Patisserie).
- Original recipe catalogue ordering preserved.
- Existing recipes, prices and production rules unchanged.
- Cherries require 380 harvests and 125000 gold.
- Apples require 460 harvests and 165000 gold.
- Orchard cultivation requires all 48 beds unlocked.

### Validation completed

- Three standard baking and save integrity tests passed.
- Three manual baking and grocery integration tests passed.
- Three assigned employee production tests passed.
- Finished pastries remain available after aging.
- Bakery goods do not enter Market inventory.
- Grocery delivery, stocking and checkout verified.
- Artwork catalogue validation passed.
- Generated tables contain 78 roles and 118 prices.
- All four table validation groups passed.

### Final regression results

592 tests, 590 passed, 2 pre-existing failures.
Zero new failures.

Known baseline failures:
- tests/sunpatch-save-gateway.test.cjs
- tests/sunpatch-saves.test.cjs

Results saved in sunpatch-pastry-final-results.txt.

### Remaining work

1. Step 162: Test pastries in the actual game.
2. Verify artwork, recipe menu and kitchen presentation.
3. Inspect git status and commit only relevant files.
4. Preserve all 30 extracted pastry sprites outside TEMP.
5. Continue implementing additional unused artwork.
6. Return to pending grocery orders for unavailable stock.

Pastry implementation has not yet been committed.
Do not repeat completed implementation or tests unnecessarily.
Continue one step at a time.

