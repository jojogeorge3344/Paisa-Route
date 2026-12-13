# M3 Budget Planner — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M3 TDD | 1.0 | 13 December 2026 | Draft for development | M3 Budget Planner (screen S5) |

## 1. Purpose

Turn the monthly salary into a plan: **fixed costs come off first**, and the remaining *flexible money* is split across categories by percentage (BRD §4). This document fixes the scope, the requirements covered, the technical decisions and the dependencies of the module. Structure is in *M3-HLD*, functions in *M3-LLD*, tests in *M3-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| S5 Budget Planner screen: month picker, salary input, hero stats, "Where your salary goes" bar, "Fixed every month" list, "Flexible money split" cards | Editing fixed expenses (M6 S8) |
| Salary fallback chain and split maths (FRD §6.1) as pure functions in `domain/budget.js` | Auto-posting fixed entries (M4, FR-20) |
| Save plan, Reset to ₹0, Manage fixed expenses link | Editing category default % (M6 S9) |
| "Your budget plan is ready" card after onboarding (BUD-10) | Dashboard "Budget used by category" widget rendering (M2 — reuses this module's `budgetFor`) |
| Budget record storage in `meta.budgets` | Drive upload (M7) |

## 3. Requirements covered

| ID | Summary | Priority |
|---|---|---|
| BUD-01 | Month picker; plan per month | Must |
| BUD-02 | Large salary input; live recalculation | Must |
| BUD-03 | Hero stats: Fixed (₹, % of salary), Flexible, Must save | Must |
| BUD-04 | "Where your salary goes" bar: Fixed, Needs, Wants, Savings | Must |
| BUD-05 | Fixed list with category, day, amount, % of salary, Paid / Upcoming | Must |
| BUD-06 | Split cards: editable %, ₹, % of salary, ₹/day, spent vs limit, over in red | Must |
| BUD-07 | Savings hint "Move this on salary day — pay yourself first." | Could |
| BUD-08 | Save plan + "Saved plan" badge | Must |
| BUD-09 | Reset to ₹0 | Must |
| BUD-10 | First-login ready card | Must |
| FIX-02 | Fixed costs deducted first | Must |
| ONB-05, ONB-06 | Onboarding creates this month's budget; ready card actions | Must / Should |
| NFR-01 | Recalculation ≤ 300 ms | — |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| One plan per month with deterministic id `b-YYYY-MM` in `meta.budgets`; salary fallback chain; whole-rupee rounding; a category's fixed costs are added to its limit | **ADR-010** |
| Budget data lives in `paisaflow-meta.json` (not entries files) | ADR-001, ADR-002 |
| Pure domain functions; view only renders | ADR-003 |
| Saved plans merge between devices by `updatedAt` | ADR-018 |

## 5. Dependencies

| Depends on | For |
|---|---|
| M7 `store/local.js` | `getMeta()` (budgets, fixed, categories, profile), `entriesBetween(m-01, m-31)` for entries of month *m*; `putRecord('budgets', rec)` to write budget records |
| M7 `i18n` | Labels, toasts, month names via Intl |
| M6 | Fixed expenses (S8) and category default % (S9) feed the plan |
| M4 | Expense entries give "spent so far"; fixed entries give Paid / Upcoming |
| M1 | Creates the first budget at the end of onboarding and opens S5 with the ready card |
| M2 | Calls `budgetFor()` for the Dashboard "Budget used by category" widget |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M3-1 | FRD §6.1 `Limit[c] = round(Flexible × w[c] ÷ 100)` does not add the category's fixed costs, but auto-posted fixed entries count as spent in that category, so Rent would always show "over". The mockup adds `fixedByCat[c]` to the limit. | Follow the mockup (ADR-010). Confirm with the business owner. |
| OP-M3-2 | BRD §4.1 says fall back to the *previous month's* plan; FRD §6.1 says *latest earlier saved plan*. | Follow FRD (latest earlier), which includes the previous month. |
| OP-M3-3 | Needs/Wants/Savings totals: the mockup excludes categories that have fixed costs from the Needs/Wants groups (shown in the Fixed segment instead). | Follow the mockup so the bar adds up to the salary. |
| OP-M3-4 | Rounding: `round` per category may make Σ limits differ from Flexible by a few rupees. | Accept; show values as computed. |
