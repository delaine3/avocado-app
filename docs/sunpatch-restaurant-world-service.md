# Sunpatch Restaurant world and service

## Room, camera and art

The approved 1,555 × 1,011 interior is the canonical world. The 16 × 12 floor plan projects logical cells into fixed world positions and supplies independent collision footprints and interaction cells. Reception is at the entrance, dining occupies the front floor, the pass separates the service aisle from the kitchen. Every person and fixture uses the same uniform camera transform. Kitchen and dining have distinct framing, and the bottom service controls keep full-size touch targets on phones. Art layers sort by ground contact, with independent contact shadows and chairs behind diners.

The Clover Grove exterior comes directly from `Sunpatch_Restaurant_Artwork_Batch_1.zip`. Other new extracts use the approved character, cookware and décor sheets. Three usable seated poses were separated from their source vignettes. No standing sprite is clipped to seat a guest. The chef, server and manager use clean side-view walk frames. Other roles retain their supplied poses and animate their motion because no complete compatible walk set was supplied. Seasonal décor coordinates wreaths, wall garlands and floor arrangements independently of collision.

The corrected cheesecake and brownie have their own matching approved dish art. Where there is no matching finished dish, the menu identifies its actual ingredient artwork and the table uses the approved plate. This avoids showing pumpkin soup as carrot soup or an omelette as scrambled eggs.

## Running service

- Tap guests, tables or an action on the service rail. **Kitchen** holds the hands-on preparation controls. Swipe or tap the board to chop and the bowl to mix. Stir at the stove and take the pan off heat in the green band, then plate and finish the dish. Cold drinks and cheesecake use pouring or chilling. Employees complete the same transitions according to their training and shift.
- Arrival picks from meals that can serve the party's size. If stock changes before the order is accepted, **Offer another dish** chooses an available alternative. **Find ingredients** goes directly to the restaurant stockroom. A server or manager can offer alternatives automatically. Unconfirmed parties eventually leave if their order cannot be resolved.
- The stockroom holds 90 units initially. Kitchen and beverage expansion raise that limit. Targets guide a paid manager. Dispatch takes real lots from the farm reserve, warehouse, unreserved Market stock or pantry. Up to three shipments can be in flight. Farm transfers take approximately four active in-game minutes, supplier deliveries approximately 12. External ordering is optional and never spends the seed reserve. New supplier meals require delivered stock.
- A blocked actor releases the task after 1.6 seconds without a path; an interrupted or abandoned action also has a lease deadline. The restaurant displays a retry state, selects another range where possible and preserves reserved ingredients. After a shift ends, a qualified replacement can take the released task. Parties with blocked paths leave if they cannot reach their table safely.
- Manage offers a third table, four-seat booth, expanded kitchen with two ranges and an oven, beverage station and commercial dishwashing. Kitchen and booth expansions open line-chef and second-server positions through the shared workforce. Dishwashing is twice as fast and adds six plates. The dishwasher upgrade uses the supplied wash station artwork because the package contains no isolated commercial dishwasher. Garden terraces and private dining are catalog plans for later construction.
- Restaurant Accounts tracks dining revenue, farm ingredients valued at estate prices, supplier spending, wages and operating profit from the rework onward. The shared farm ledger still records all actual cash payments and receipts.

## Saves

Old geometry cells and table IDs remain recognizable. Actors saved inside a new footprint are repositioned to a legal spawn on entry. A completed reservation made with a historic Bakery key remains attached to its paid order. New cheesecake uses kiwi, cream, sugar and flour. New brownies use chocolate, flour, sugar and eggs. Existing supplier reservations keep their original charge point; new suppliers deliver paid stock. Claims, manual kitchen steps, shipments, grading and invoices survive a save round-trip. The farm keeps its existing save schema and synchronization.

The latest screenshots and verification results are attached to the pull request.
