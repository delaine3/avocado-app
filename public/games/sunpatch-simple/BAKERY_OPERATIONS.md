# Bakery operations

The interactive worktop keeps preparation, ovens, cooling and service together.
The Manage menu opens existing Bakery screens, including Orders for forecasts,
sales history, markdowns and advance bookings.

## Timing and storage

| Oven tier | Full-quality collection | Additional salvage time | Ends with |
| --- | ---: | ---: | --- |
| 1 | 18 s | 17 s | Burnt tray |
| 2 | 24 s | 21 s | Burnt tray |
| 3 | 30 s | 26 s | Burnt tray |
| 4 | 36 s | 30 s | Burnt tray |
| 5 | 40 s | — | Automatic shutoff, with the tray still occupying its slot |

Manual trays do not degrade while unattended. An employee can unload a manual
tray in the player's absence. Employee batches count watched time when a baker
is on duty. Heat, customer patience, inventory aging and overdue grace do not
advance while gameplay is paused. Management screens protect collection and
customer deadlines while ordinary background automation continues. The calendar
uses the same capped active frame delta as production.

Ordinary baked stock stays fresh for 0.85, 1.25 or 1.85 active farm days,
depending on the Pantry tier. Recipes with cream keep for 82% of those times.
Older stock remains saleable in two discount bands before expiring. Age belongs
to a stock cohort, with actual grade and stock totals still managed by the
existing production system.

## Trade and staffing

Customers vary in patience and willingness to accept a partial order. At least
half the order is needed for a willing customer. Ordinary mistakes change bakery
reputation gradually. Recent sales, waste and demand forecasts help plan output;
reputation influences future demand and premium opportunities. Shifts still use
the existing payroll, opening hours and overtime rules. New walk-ins stop
arriving 30 game minutes before closing, and the player can pause arrivals
earlier without cancelling the queue.

Advance orders are opt-in. A booking includes a pickup date and time, grades,
quantities, a refundable deposit and a higher quoted reward than ordinary sales.
The player can hold qualifying finished stock and ingredients before pickup.
Pickup after 15 active game minutes receives 20% less. After two active game
hours, the deposit is owed and the remaining holds are released.

A new baker or attendant acts more slowly. Paid shifts, relevant training and
existing mastery reduce the delay and lower risks. Actions have a minimum
cadence even for experienced workers. Bakery training uses scheduled work time,
carrying any remaining study into the next staffed work period.

## Save and regression coverage

The optional bakery trade record holds stock ages, sales history, reputation
and one booking. Existing goods begin with a fresh age and existing ready
trays retain their contents. Grades, staff and cash continue using their
existing save records.

The bakery regression suite runs overlapping prep, baking and service at tiers
1, 3 and 5, then checks that the trays can be collected in full. It also checks
burnt and salvaged batches, migration of active cooking and reservations,
grade-preserving clearance, late payment, closing and scheduled training.
