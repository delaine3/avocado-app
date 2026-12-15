# Sunpatch Restaurant camera prototype

Open `/games/sunpatch-simple/restaurant-camera/index.html` in the app on this branch. Or serve the checked-out branch locally with `python3 -m http.server 8000 --directory public` and open the same route on port 8000.

Tap the floor to walk. Tap a plated meal at the serving pass and then the matching guest’s order bubble. To use the keyboard, focus the room, walk with the arrow keys, and press Enter to pick up or deliver the next plate. Restart restores the two sample orders.

## Composition

The floor plan uses one orthographic camera at 32° downward tilt and 19° horizontal rotation. The oak floor, glazed rear wall and shortened side wall are reconstructed from individual areas of the approved architectural artwork. The cutaway omits the ceiling and foreground walls. The kitchen runs along the rear wall, the serving pass separates it from two furnished dining tables, and the host stand, waiting bench and woven mat mark the entrance.

Furniture, guests, the farm character and collision footprints share world coordinates. A single scale fits the whole room after rotation. The floor and walls are cached in Canvas. Foot positions determine depth, and independent furniture footprints determine routing. Two existing seated poses show the guests at the tables. The existing farm walking atlas supplies the player poses, and plated food follows the player during the sample service.

The prototype holds its sample service in memory. It has no connection to farm inventory, payments, staffing, saves or the live restaurant. Guests use their available seated pose for this review. Full kitchen work, customer lifecycle and staffing await camera approval.

## Browser captures

**Tablet portrait · 810 × 1080**

![Reconstructed room showing the player at reception and two seated guests](images/sunpatch-restaurant-camera/tablet-portrait.webp)

**Tablet landscape · 1080 × 810**

![The player carrying kiwi cheesecake past the serving counter](images/sunpatch-restaurant-camera/tablet-landscape.webp)

[Both meals served](images/sunpatch-restaurant-camera/tablet-both-served.webp)

## Verification

Playwright Chromium and WebKit ran the two touch deliveries, rotated the tablet with food in hand, checked route clearance, checked 390 × 844 phone layout, restarted the scenario and verified that the prototype wrote no browser storage. These are browser viewport tests. A physical iPad was unavailable.

Run the browser test with Playwright installed using `node tests/browser/sunpatch-restaurant-camera.cjs chromium` or `node tests/browser/sunpatch-restaurant-camera.cjs webkit`. It serves the checked-out files through browser request interception. Set `RESTAURANT_CAMERA_SCREENSHOTS` to capture the rendered output.
