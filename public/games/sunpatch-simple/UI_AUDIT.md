# Sunpatch viewport audit

The browser fixture starts with 48 beds, a tractor and trailers, grade-bearing
inventory, every bakery recipe, installed factories, livestock, an operating
Juicery, Willow Lane services, managers and a permanent relief roster. It is
synthetic and isolated from account saves. The browser tests exercise the shipped
DOM, styles, Phaser boot and screen controllers. Test-only entry points open
remote stations without having to walk across the map on every viewport.

| Screen families inspected | Coverage and changes |
| --- | --- |
| Farm map and field HUD | Wallet, clock, map controls, field navigation, planter, fieldworker, crop licences, crate, hauler, transport and equipment. Field navigation retains a deliberate horizontal chip rail. Dialogs use one vertically scrolling surface. |
| Settings, help, and confirmations | In-game settings, guide, reset confirmation and account Farm Settings. Existing close or cancel actions now occupy fixed chrome. Browser recovery and the pre-reset backup live in Settings. |
| Management and People | Today, manager reports, approvals, directory, profile details, vacancies, interviews, shifts, seven-day coverage, relief, training, promotions and personal cover. Sticky navigation stays outside the content area. |
| Operations, Build, Finance, Commerce | Fields, workshops, logistics, transport, service, Build, accounts, transactions, settlements, commercial buyers, contracts, customers and certifications. Guidance prompts and briefing notices inherit the same sizing and scrolling protections. |
| Market | Orders, stock, attendant, staffing and wholesale controls. Keep tabs fixed and wrap long names or quantities in the stock table. |
| Bakery management | Recipes, supplies, orders, factory overview, staffing and upgrades. Factory cards use independently sized responsive columns. Workshop staffing opens the facility’s People view and returns to the factory. |
| Walk-around kitchen | Prepare, ovens and counter have separate task views. Ingredients, bowl and mixing stay together. The pan moves the player to ovens after mixing. Customer orders and finished goods fit on the counter view. Ordinary gameplay requires no vertical scrolling. |
| Mill, Sugarworks, Gristmill and Creamery | Compact manual workstation, stock and transfers view, direct staffing shortcut, and stable exit. Durations are rounded for display, including 8.395 seconds shown as 8.4s. |
| Dairy, coop and farmhouse | Livestock rooms, manual care, feed, collection, stock, staffing, housing links and farmhouse bunks. Long inventory and management sections use the single content scroller. |
| Juicery | Press, stock, automation and plans. Recipe choices wrap and the active board retains the wallet, clock and close control. |
| Willow Lane | Housing actions, who-lives-where directory, built homes, services and resident approvals. Expanded households stay within the existing office scroller. |
| Transient UI | Guided requirements, action feedback, compact save status, briefing popups and persistent wallet. Confirmation controls retain their original cancel or close behavior. |

## Root causes

- Several legacy dialogs let the native outer dialog scroll. Opening the crop
  licences could send that box straight to the bottom because the Back button
  received autofocus. Shared chrome now owns the existing exit and the title,
  while content scrolls inside a separate surface.
- Earlier room CSS mixed layout-viewport heights, inline margins, sticky
  headers, and flexible grids. The updated shell clamps dialogs to the visible
  viewport using browser viewport offsets and safe-area insets. Office and
  bakery management tabs wrap instead of adding a second scroll strip.
- Factory grid rows stretched all sibling cards when one contained expanded
  staffing. Staffing now lives in a dedicated view and cards align to the top.
- In the original 844 × 390 run, the kitchen room had **564 px of content inside
  a 386 px dialog**, and all workstations shared that single scrolling space.
  The task views keep the active controls in one place and reserve room for
  status. Visual effects remain clipped to the room and stay out of layout.
- Account startup used the existence of recovery data as a reason to render a
  permanent banner. Recovery now opens in Settings without resizing or
  remounting the game. Existing automatic sync retries remain in the save
  controller. Unsafe offline edits and unreadable saves still get an actionable
  status, while a safely retained copy only affects what Settings can offer.

## Verification

Chromium and WebKit each checked 57 screen entries at 390 × 844, 844 × 390,
768 × 1024, 1024 × 768, 820 × 1180, 1180 × 820, and 1440 × 900. The harness
checked dialog bounds, visible wallet and clock, tappable fixed exits, horizontal
overflow, and scrolling to both ends. It rotated an open kitchen and performed
ingredient loading, mixing and baking at both phone sizes.

The tablet journey checked expanded employee details, independent factory-card
height, return from workstation staffing, the Creamery stock view, an active
Juicery board, an empty counter and insufficient-funds training. Local screenshots of those screens and the kitchen were reviewed.
The real account shell was exercised in Chromium and WebKit with an isolated save
API fixture, including recovery export, immersive resize and Escape returning
body scrolling. Chromium also verified that all three kitchen tasks fit inside
the shorter, normally embedded game in phone landscape.

## Running the checks

Install Playwright and the browsers available on your system. Run
`node tests/browser/sunpatch-layout.cjs` for the full matrix. Set
`SUNPATCH_ENGINE=webkit` for WebKit, `CHROMIUM_PATH` for a system Chromium,
`SUNPATCH_VIEWPORT=844x390` for a single size, `SUNPATCH_DETAIL_JOURNEYS=1` for the expanded screens, and `SUNPATCH_SCREENSHOTS`
to an output directory for local images.

The account shell check uses the real Next.js component. For a local run, mount
`SunpatchFarm` on a disposable route with account ID
`00000000-0000-4000-8000-000000000042`. Start Next with
`NEXT_PUBLIC_SUPABASE_URL=http://supabase.test` and a dummy
`NEXT_PUBLIC_SUPABASE_ANON_KEY`. Then run `node tests/browser/sunpatch-shell.cjs`
with `SUNPATCH_SHELL_URL` set to the local route URL. The test intercepts every
mock account request in the browser. It does not contact a real backend.

Physical Safari browser chrome, device notch geometry and the OS software
keyboard still need on-device verification. WebKit resizing checks cover the
layout response to a changing viewport in a simulated environment.
