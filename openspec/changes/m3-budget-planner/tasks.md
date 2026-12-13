# Tasks

One task per plan task, same order. Steps (failing test, implement, pass, commit) are in [M3-Budget-Planner-Plan.md](../../../Docs/Development-Plan/M3-Budget-Planner-Plan.md); do not copy them here. Where design.md Decisions override the plan text (route branch, `seed.ts`, i18n composition, `putRecord` spread, save failure toast), follow design.md. Vitest and Playwright titles carry the listed ids.

## 1. Ids, initial plan, input normalisers (plan Task 1)

- [x] 1.1 Create `src/domain/budget.ts` with `BudgetInput`, `budgetId`, `createInitialBudget`, `toSalary`, `clampPct`. Test: `src/domain/budget.test.ts` (shared fixture at top). Covers "One plan per month", "Same plan saved on two devices", "Initial plan from onboarding", "Salary input" (logic), "Category percent input" (logic); TC-M3-020, 021, 107; QA TC-M3-N04, N07, P13; Review focus 4.

## 2. fixedFor and weightsFor (plan Task 2)

- [ ] 2.1 Add `fixedFor`, `weightsFor` to `src/domain/budget.ts` (`plan?.w[c.id] ?? c.pct ?? 0`, never `||`). Test: `src/domain/budget.test.ts`. Covers "Fixed costs for the month", "Category weights"; TC-M3-012…016, 023 (weights); Review focus 1, 2, 3.

## 3. salaryFor fallback chain (plan Task 3)

- [ ] 3.1 Add `salaryFor` to `src/domain/budget.ts`. Test: `src/domain/budget.test.ts`. Covers "Salary fallback chain"; TC-M3-007…011, 023 (salary); QA TC-M3-P02, P03, P04, P05; OP-M3-2; Review focus 2, 3.

## 4. calcBudget and display helpers (plan Task 4)

- [ ] 4.1 Add `Plan`, `calcBudget(salary, fixed, w, categories)`, `pctOfSalary`, `daysInMonth`, `perDay` (floor) to `src/domain/budget.ts`; update `Docs/LLD/M3-LLD.md` §1 (component D-06, new exports) and §3.5 (4th param D-15, `perDay` floor). Test: `src/domain/budget.test.ts`. Covers "Flexible money and limits", "Salary breakdown", "Max you can spend and per day"; TC-M3-001…004, 017 (limit), 022; QA TC-M3-P01, N01, N02, P07; OP-M3-1, 3, 4; Review focus 2, 5.

## 5. budgetFor, spentByCat, fixedStatus (plan Task 5)

- [ ] 5.1 Add `budgetFor`, `spentByCat`, `fixedStatus` to `src/domain/budget.ts`. Test: `src/domain/budget.test.ts`. Covers "Split check" (wsum), "Spent and over budget", "Fixed every month list" (status), "Fixed costs for the month" (TC-M3-108); TC-M3-005, 006, 017, 018, 019, 108; QA TC-M3-P06, N03, N05, P07, P12; Review focus 2, 3.

## 6. S5 read-only render and E2E harness (plan Task 6)

- [ ] 6.1 Create `tests/e2e/seed.ts` (move `gisScript`, `fakeDrive`, `signedIn` from `tests/e2e/M7-shell.spec.ts`; add `seed(page, meta, entriesByYear)` with the fully onboarded profile) and refactor `tests/e2e/M7-shell.spec.ts` to import them. Test: `tests/e2e/M7-shell.spec.ts` stays green. Covers D-28.
- [ ] 6.2 Create `src/views/Budget.svelte` (hero, "Where your salary goes", "Fixed every month" with empty state, "Flexible money split", saving hint, `aria-live` split check, `<h1 tabindex="-1">`); add the `#budget` route branch to `src/App.svelte`; `src/i18n/dict.ts` only for a missing key. Test: `tests/e2e/M3-budget.spec.ts`. Covers "Budget route", "Flexible money and limits", "Salary breakdown", "Max you can spend and per day", "Split check", "Spent and over budget", "Fixed every month list", "Saving card hint", "Safe rendering and translation"; BUD-03…07; QA TC-M3-P01, P06, P07, N05 (UI).

## 7. Editing salary, %, and month change (plan Task 7)

- [ ] 7.1 Add the draft `$state` (rebuilt only on month change), 450 ms salary debounce with cursor restore and cleanup, blur normalisation, live % clamp, month picker discard to `src/views/Budget.svelte`. Test: `tests/e2e/M3-budget.spec.ts`. Covers "Month picker", "Salary input", "Category percent input", "Split check"; TC-M3-104, 201 (part); QA TC-M3-N03, N04, N06, N07, P14.

## 8. Save plan, Reset to ₹0, Saved plan badge (plan Task 8)

- [ ] 8.1 Add Save plan and Reset to ₹0 to `src/views/Budget.svelte` (`putRecord('budgets', { ...rec, updatedAt: 0, deviceId: '', deleted: false })`; on rejection keep the draft and toast "Couldn't save. Try again."); update `Docs/LLD/M3-LLD.md` §5 (save failure). Test: `tests/e2e/M3-budget.spec.ts`. Covers "Save plan", "Reset to zero", "One plan per month"; TC-M3-101, 102, 103; QA TC-M3-P08, P09, P10.

## 9. Ready card and Manage fixed expenses link (plan Task 9)

- [ ] 9.1 Add the ready card (module-level `readyDismissed`, D-18), "Add rent / EMI", "Got it" and "Manage fixed expenses" (`go('#settings/fixed')`) to `src/views/Budget.svelte`. Test: `tests/e2e/M3-budget.spec.ts`. Covers "Budget ready card", "Manage fixed expenses link"; BUD-10, ONB-06; TC-M3-105 (route part), 106; QA TC-M3-P11.

## 10. Full-module verification and traceability (plan Task 10)

- [ ] 10.1 `npm run check` 0 errors / 0 warnings; `npm test` and `npm run e2e` (desktop + mobile, `login.spec.ts` and `M7-shell.spec.ts` included) green; grep checks for `drive.ts|fetch(|@html` in `src/views/Budget.svelte` and `src/domain/budget.ts` return nothing; record any new dictionary key in `Docs/Development-Plan/Decisions.md` Translation backlog; fill the plan's QA table in the PR body. Tests: `src/domain/budget.test.ts`, `tests/e2e/M3-budget.spec.ts`. Covers every QA case TC-M3-P01…P14, N01…N07; TC-M3-201…205 stay manual.
