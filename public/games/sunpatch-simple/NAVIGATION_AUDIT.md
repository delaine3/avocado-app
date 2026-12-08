# Sunpatch button routing audit

Dynamic variants sharing one handler are grouped below. The third column is
the destination the label promises. The last column records the inspected route
and any repair. Browser coverage is described at the end.

| Source | Button or link | Expected destination and controls | Route after audit |
| --- | --- | --- | --- |
| Farm HUD | Field staff | Selected field's roster, recruiting, hours, coverage and crop assignments | Changed from the scoped Directory to selected-field management. |
| Farm HUD | Field tabs, Willow Lane | Selected field or residential district on the map | Retained direct scene navigation. |
| Farm HUD | Worker or crate shortcut | Current field's worker control or collection crate | Retained field-indexed dialogs. |
| Farm HUD | Market; Deliver; Load | Inspect Market; physically deliver; load cargo | Retained separate inspection and transport paths. |
| Farm HUD | Today; Gaps; Cover | Daily briefing; farm-wide vacancies; personal coverage | Retained separate office views. |
| Farm HUD | Settings; Build; seed licenses | Settings; farm expansion; crop licenses | Retained dedicated dialogs. |
| Farm Settings | Farmhouse; transport management; guide | Farmhouse; transport controls; help | Retained dedicated dialogs. |
| Farm Settings | Export, import, reset and graphics | Save tools, reset confirmation or graphics setting | Retained existing settings and confirmation flow. |
| Field crate | Next step; load or collect; manage hauler | Eligible cargo action; current crate; hauler controls | Retained the current capacity-aware guidance and physical travel. |
| Hauler | Back to crate | Originating crate | Retained when entering from a crate. |
| Selected field management | Set planter crops; field; inventory; upgrades | Same field's planter controls, map, crate or cultivation | Selected field carried through the shared workplace destination. |
| Selected field / hauling management | Open extended hours; vacancies; 7-day coverage | Correct field or crew hours quote and scoped shifts | Added the existing hours card and staffing context to the same destination. |
| Farmhouse | Staff & bunks | Bunk count, occupants, eligible households and housing links | Changed from Bakery Staff to the bunk-focused residence directory. |
| Farmhouse | Bakery staff (previously Specialists) | Bakery employee controls | Renamed to match Bakery Staff. |
| Farmhouse | Farm office; Field staff; Planter; Hauler; Market attendant | Farm-wide briefing; current field staffing; current planter; hauler; local Market staffing | Field staff now opens scoped management. Other destinations kept. |
| Farmhouse | Recipe book; Workshops; Dairy; Chicken coop | Bakery recipes; factory cards; local livestock property | Retained routes and existing housing upgrade. |
| Market | Orders; Stock; Staff & shifts | Market orders, inventory and attendant/hours | Retained local shift and hours controls, and added a contextual management shortcut. |
| Market | Commercial buyers | Contracts | Retained Contracts. |
| Interactive Bakery | Recipes; Pantry; Staff; Upgrades | Bakery recipe book; ingredients; bakery staff and hours; bakery upgrades | Staff now opens the Bakery workplace. Other routes retained. |
| Bakery factory cards | Work station; Workshop staff; Service | Exact factory's interaction screen, workplace management or equipment | Staff now includes hours, roster and recruitment. Service returns to the factory card. |
| Bakery factory cards | Upgrade; factory product action | Upgrade this building in place; delegate or open exact machine | Retained actual factory purchase/production action. Factory cards show hours. |
| Flour Mill, Sugarworks, Creamery or Gristmill | Manage [factory]; Staff & shifts | That factory's management with operating hours and staffing | Changed from Bakery Factories or scoped Directory to one workplace view. |
| Flour Mill, Sugarworks, Creamery or Gristmill | Work station; Stock & transfers; Service | Same machine; same machine's stock; its maintenance | Retained in-room work and stock, added direct focused Service. |
| Factory management | Upgrade; Service; 7-day coverage; Go to workstation | Same factory purchase, maintenance, coverage and machine | Upgrade in place. Maintenance and coverage use office Back history. |
| Factory management | Review vacancies; employee training/details | Same workplace's vacancies and named employees | Reuses scoped staffing resolver and inline employee controls. |
| Dairy and Coop | Staffing; Work station; Manage service; Standards | Local employees and hours; livestock interaction; exact equipment; Specialty Dairy or Free-range | Retained inline staffing and appropriate standards. Service returns to the livestock window. |
| Juicery | Staff & shifts; Press service; Contracts | Juicery staff and hours; press service; Contracts | Changed from Juicery gaps to management. Service and staff return to the original Juicery tab. |
| Juicery | Play; Production; Inventory; Upgrades | Corresponding Juicery tab | Retained in-room tabs. |
| Operations → Production | Open [workplace] | Named workshop, livestock, Bakery or Juicery interactive screen | Replaced generic Open station labels with explicit workplace links. Unbuilt factories offer management and construction. |
| Operations → Production | Open Dispatch & Storage; Manage [workplace] | Logistics controls or actual management for the named site | Explicit dispatch route. Management includes staffing and hours. |
| Dispatch & storage | Market inventory; Juicery inventory; affected stock; Hire and manage dispatch staff | Real inventory or dispatch staffing | Inventory routes use the shared workplace map. Staffing opens dispatch management. |
| Office headings | Management, People, Operations, Willow Lane, Finance, Commerce | Intentional farm-wide overview for that section | Retained. Contextual Back restores office view and focus. |
| Office → Vacancy or coverage | Resolve this shift; shift grid; recruitment; relief worker | Exact job, date and shift; applicable interview or coverage | Retained existing contextual staffing resolver. |
| Office → personal coverage | Go to station | Physical workplace for the covered role | Resolves through the same workplace map; civic stations open the named service. |
| Employee cards | View household; training; transfer or assignment actions | Selected employee's residence, skills and employment controls | Retained employee IDs and targeted sections. Bunk cards link to named employees. |
| Willow Lane | Home/service visit; Move household; build suitable home; Staff this service | Named residence/service, eligible moves, build section, service-specific vacancy | Retained existing residence and named civic staffing routes. |
| Manager reports | Find missing feed/stock; qualification; service; cover; sales counter | Resource guidance, targeted training, exact service, original staffing issue or sales | Kept cause-specific routes. Named equipment now opens only its maintenance entry. |
| Maintenance and upgrades | Service terms; install irrigation; Build; suppliers | Finance terms for asset; field irrigation infrastructure; appropriate upgrades | Existing field IDs and supplier actions retained. |
| Training | Recipe requirements; review training | Exact recipe license or employee training | Existing resource and employee targeting retained. |
| Commerce | Standards requirement; stock or juice link; Contracts | Correct upgrade, stock or Juicery product | Retained guided requirements and product targeting; workplaces use shared destinations. |
| Guidance | Go to source; return to recipe/workshop/card | Required supplies, field, factory, delivery or originating requirement | Retained the existing guided-task return stack. |

The targeted Playwright journey exercises the named workplace destinations,
contextual Back, Market and farmhouse staffing, the selected field, and a
Creamery operating-hours purchase followed by a reload. Run it with
`SUNPATCH_ROUTE_TEST=1 SUNPATCH_VIEWPORT=820x1180 node tests/browser/sunpatch-layout.cjs`.
Optional `SUNPATCH_ROUTE_SAVE` injects a copy of a provided raw save into an
isolated guest browser. The export is never written to disk or synced.
