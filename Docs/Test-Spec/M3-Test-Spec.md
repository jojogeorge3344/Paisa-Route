# M3 Budget Planner — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M3 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `domain/budget.js` with in-memory data (no IndexedDB, no network). Integration tests use a fake `store/local.js` and mock Drive (DP §15.2). Manual tests run on a real phone and desktop (DP §15.3).

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M3-001 | BUD-03, FRD §6.1 | Salary 50,000; fixed 15,000; Food 18%, Savings 40% | flexible 35,000; Food limit 6,300; Savings limit 14,000 |
| TC-M3-002 | FRD §6.1 | Food limit 6,300, month 2026-12 (31 days) | Per day = 203 (rounded down for display) |
| TC-M3-003 | BUD-09 | Salary 0 | flexible 0; all limits 0 except fixed categories; `pctOfSalary` returns 0 (no NaN/Infinity) |
| TC-M3-004 | FRD §6.1 | Salary 10,000; fixed 15,000 | flexible 0 (never negative) |
| TC-M3-005 | FRD §6.1 | Weights sum 95 | `wsum` = 95; view shows warning with 95 |
| TC-M3-006 | FRD §6.1 | Weights sum 100 | message "Flexible split adds up to 100%" |
| TC-M3-007 | FRD §6.1 salary chain | Saved plan for m with salary 40,000 and Salary entries 55,000 | salaryFor = 40,000 |
| TC-M3-008 | FRD §6.1 | No plan; Salary entries 30,000 + 25,000 in m | salaryFor = 55,000 |
| TC-M3-009 | FRD §6.1 | No plan, no entries; plans for 2026-09 (45,000) and 2026-11 (48,000); m = 2026-12 | salaryFor = 48,000 (latest earlier) |
| TC-M3-010 | FRD §6.1 | Nothing but profile income 50,000 | salaryFor = 50,000 |
| TC-M3-011 | FRD §6.1 | Nothing at all | salaryFor = 0 |
| TC-M3-012 | FRD §6.1 | Fixed from 2026-10 until 2026-12; m = 2027-01 | not in fixedFor |
| TC-M3-013 | FRD §6.1 | Fixed with `active = false` | not in fixedFor |
| TC-M3-014 | FRD §6.1 | Fixed with `until = null`, from 2026-01; m = 2030-05 | included |
| TC-M3-015 | FRD §6.1 | Category default 0% and no saved weight | excluded from weights and cards |
| TC-M3-016 | FRD §6.1 | Saved plan `w["c-food"] = 25`, default 18 | weight 25 |
| TC-M3-017 | ADR-010 | Rent fixed 12,000, rent weight 0, rent expense entry 12,000 | limit 12,000; not over |
| TC-M3-018 | BUD-06 | Food limit 6,300, Food spent 7,000 | over; text "₹700 over · spent ₹7,000" |
| TC-M3-019 | BUD-05 | Fixed f-1; entry `e-fix-f-1-2026-12` exists | status paid; absent → upcoming |
| TC-M3-020 | BUD-01 | `budgetId("2026-12")` | `"b-2026-12"` |
| TC-M3-021 | ONB-05 | `createInitialBudget("2026-12", 50000, seeds)` | salary 50,000; `w` = seed pct of expense/saving categories with pct > 0 |
| TC-M3-022 | BUD-04 | Any plan | fixedTotal + needs + wants + saveTotal ≈ salary when wsum = 100 and salary ≥ fixed (difference ≤ number of categories, from rounding) |
| TC-M3-023 | ADR-018 | Budget tombstone `deleted: true` for m | ignored by salaryFor and weightsFor |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M3-101 | BUD-08 | Open S5 Dec 2026, set salary 60,000, Save plan | `meta.budgets` has `b-2026-12` salary 60,000; outbox contains `paisaflow-meta.json`; toast "Budget plan saved for December 2026"; badge "Saved plan" |
| TC-M3-102 | BRD M3 acceptance | Save plan for Dec; open Nov | Nov values unchanged |
| TC-M3-103 | BUD-09 | Reset to ₹0 | salary 0, default %, toast "Budget reset to ₹0 — enter your salary", no console errors |
| TC-M3-104 | FRD §6.2 | Edit salary, change month without saving, return | Edit discarded |
| TC-M3-105 | ONB-05, BUD-10 | Complete onboarding with income 50,000 | Lands on S5 with ready card; plan saved for current month |
| TC-M3-106 | ONB-06 | Tap "Add rent / EMI" on ready card | Route `#settings/fixed`; card gone |
| TC-M3-107 | ADR-018 | Device A saves Dec salary 50,000 at t1; device B saves 55,000 at t2 > t1; both sync | Both devices show 55,000 |
| TC-M3-108 | WF-06 | Add fixed expense 5,000 from current month in S8; reopen S5 | Fixed total +5,000; flexible −5,000 |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M3-201 | BUD-02, NFR-01 | Type salary quickly on a mid-range Android phone | Recalc after typing stops; cursor not moved; no lag > 300 ms |
| TC-M3-202 | NFR-02 | 360 px width | Cards in one column; no horizontal scroll except tables |
| TC-M3-203 | LNG-02 | Switch to Malayalam, then German | All labels, toasts and month names translated |
| TC-M3-204 | NFR-03 | Keyboard only | Can reach salary, each %, Save, Reset; focus visible |
| TC-M3-205 | Theme | Dark mode | Over-budget red readable (WCAG AA) |
