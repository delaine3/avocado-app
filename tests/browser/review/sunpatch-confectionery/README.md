# Confectionery Works browser review

[Tablet portrait, 820 × 1180](portrait.jpg) · [Tablet landscape, 1180 × 820](landscape.jpg)

Both screenshots come from Playwright WebKit running the game with the synthetic 48-bed estate. The browser prepared a tray and made a real touch-driven merge before adding representative later-stage pieces to illustrate size and spacing.

- WebKit passed in both tablet orientations. Chromium passed at 390 × 844 with touch emulation. The browser tests checked visible controls, zero tabletop scrolling, touch launches, inventory deductions, reopening a saved tray and access to Dark chocolate batch production.
- With an empty table and eight centered shots, each of the eight recipes produced seven inventory units and one Stage IV tasting reward. The tasting order pays 101–242 gold depending on recipe. This is a repeatable empty-table benchmark. Mixed-board placement, rebound and chain behavior are covered by separate core tests.
- All 15 confectionery regression tests passed. The full suite passed 414 of 434. Its 20 failures also occur on untouched master (`b9043a7`).
- WebKit used a desktop host with touch emulation. Physical iPad hardware, audio output and long-session playtesting were outside this review.
