# Sunpatch operating economy verification

The audit used integrated master at `43fd400`. That version already applied usage-based wear, paid leave, tenure raises, profit sharing and dawn bills. Contractor prices were mostly based on service hours, workshop running costs missed some completed work, and residential and public-service bills relied mainly on installed tier. Equipment and management alerts could open separate modal dialogs.

## Thirty simulated farm days

Each stage replayed the same sold quantities, input spend, machinery work and tractor journeys before and after the rebalancing. The replay runs the existing payroll, civic funding, servicing, settlement and profit-sharing rules each day. It models fixed operating workloads with standard-grade sales. Figures reflect cash booked during the 30 days, including operating bills and capital purchases. They exclude profit distributions from expenditure.

| Estate | Revenue, both versions | Expenditure before | Expenditure after | Net surplus before | Net surplus after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Early, 2 beds | 5,040 | 420 | 420 | 4,620 | 4,620 |
| Middle, 24 beds and 6 residents | 236,700 | 117,061 | 131,874 | 119,639 | 104,826 |
| Late, 48 beds and 396 residents | 2,486,850 | 2,192,552 | 2,441,670 | 294,298 | 45,180 |

The late estate generated 84,642 gold in operating surplus and spent 39,462 gold on capital replacement. It finished with 788,867 gold after profit distributions and zero outstanding operating bills. The early estate stayed profitable without installed business overhead. Results describe these workloads and service levels. A change in sales, staff, or service capacity affects the result.

Run `node scripts/benchmark-sunpatch-economy.cjs` on the branch. Pass the path to a checkout of `43fd400` as the first argument to replay the baseline. The benchmark emits one JSON summary per stage.

## Accounting and notices

Standing costs use installed tiers and scheduled hours. Variable expenses use the work completed, occupied housing, service demand and traffic; tractor fuel uses capacity, payload and route distance. Contracted field distance is estimated from the farm map, with separate route lengths for Grocery and regional freight. Payroll retains tenure raises and paid leave. Mature employers fund welfare and individual pension balances through daily invoices. Vested pensions release through the existing retirement action.

The cash ledger separates operating expenses, capital purchases and financing. Finance shows expected fixed and variable costs, operating surplus, unpaid bills, estimated replacement provision and upcoming payments. Administrators and on-duty department managers use the existing repair quotes and payment rules. Civic funding still respects the existing priority order. Older saves keep their balances and start the new operating accounts on the next active day.

The Farm Office records routine and resolved activity by department. Players can choose daily, weekly or urgent-only notifications and mute routine categories. The searchable journal retains 240 grouped records, including occurrences and affected locations for repeated incidents. Urgent notices link to the relevant office action and use the existing non-modal toast.
