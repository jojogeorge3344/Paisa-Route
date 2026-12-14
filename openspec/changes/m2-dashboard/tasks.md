# Tasks

One task per plan task, same order. Steps (failing test, implement, pass, commit) are in [M2-Dashboard-Plan.md](../../../Docs/Development-Plan/M2-Dashboard-Plan.md); do not copy them here. Where design.md Decisions override the plan text, follow design.md. Vitest and Playwright titles carry the listed ids.

## 1. Filter state and selection (plan Task 1)

- [x] 1.1 Create `src/domain/dashboard.ts` with `Filter`, `isLive`, `normFilter(f, today, meta)`, `periodOf`, `yearsOf`, `yearOptions`, `select`; update `Docs/LLD/M2-LLD.md` §3.2 (`meta` param, D-41). Test: `src/domain/dashboard.test.ts`. Covers "View by period", "Year options", "Category and type filters"; TC-M2-001…007; QA TC-M2-P01, P03, P04, N01.

## 2. KPIs (plan Task 2)

- [x] 2.1 Add `kpis` (rate floor −999) to `src/domain/dashboard.ts`. Test: `src/domain/dashboard.test.ts`. Covers "Income, Spent and Saved tiles", "Savings rate"; TC-M2-008…011; QA TC-M2-P06, N03, N04.

## 3. Loans: To receive / To pay (plan Task 3)

- [x] 3.1 Add `loans`, `LoanRow`, `LoanSummary` and re-export `loanState` in `src/domain/dashboard.ts`. Test: `src/domain/dashboard.test.ts`. Covers "To receive and To pay tiles", "Loan lists"; TC-M2-012…014; QA TC-M2-P07.

## 4. Spending by category and trend (plan Task 4)

- [x] 4.1 Add `byCategory` (names via `catLabel`) and `trend` to `src/domain/dashboard.ts`, `TREND_MAX_DAYS` to `src/config.ts`. Test: `src/domain/dashboard.test.ts`. Covers "Spending by category", "Income vs spending trend"; TC-M2-015…018; QA TC-M2-P08, N05.

## 5. Budget used and fixed coming up (plan Task 5)

- [x] 5.1 Add `budgetUsage` and `fixedComingUp(meta, entries, today, existing)` (on `upcomingFixed`) to `src/domain/dashboard.ts`, `ALERT_PCT` to `src/config.ts`. `fixedComingUp` passes `upcomingFixed` only entries with `ymOf(date) = ymOf(today)` and returns `{ fixed, date }` rows. Update `Docs/LLD/M2-LLD.md` §3.12 (numeric `sub`) and §3.13 (tombstones). Test: `src/domain/dashboard.test.ts`, including the deleted auto-post case, a cost posted last month only (still listed), a day-31 cost in February (date on the 28th), a type-filtered row spend and a limit 0 row sorting first. Covers "Budget used by category", "Budget colours", "Budget widget outside Month view", "Fixed, coming up"; TC-M2-019…024; QA TC-M2-P09, P10, N06.

## 6. Smart insights (plan Task 6)

- [x] 6.1 Add `insights` returning `{ key, vars }` messages to `src/domain/dashboard.ts` (card 6: open receivable with the earliest due date, none if no due date; card 7: largest expense of the filtered period without `fixedId`); update `Docs/LLD/M2-LLD.md` §3.14 (D-41). Test: `src/domain/dashboard.test.ts`. Covers "Smart insights", "Spending insights", "Savings change insight", "Near limit insight", "Loan and one-off insights"; TC-M2-025…028, 029(a); QA TC-M2-P11, N07.

## 7. Empty-state check, sample data, performance (plan Task 7)

- [x] 7.1 Add `hasData` and `sampleData` to `src/domain/dashboard.ts`. Follow the mockup `seed()` content but do not port it literally: `until: null` for open-ended fixed costs (the mockup's `''` makes `fixedFor` hide House rent); no `userId` or `skip`; M6 `c-*` category ids, `typeId`/`kind` from the live category; entry ids from `newEntryId()` except `e-fix-*` (Overall LLD §5); all dates derived from the `today` argument (the mockup `dd()` uses the wall clock). Update `Docs/LLD/M2-LLD.md` §3.16 to match. Test: `src/domain/dashboard.test.ts`, including that `fixedFor` returns both sample costs for the current month (TC-M2-030 compares apart from generated ids). Covers "Empty state", "Sample data content", "Filter changes update in place"; TC-M2-029(b,c), 030, 031; QA TC-M2-P12.

## 8. Dashboard view: filters, tiles, lists, read-only (plan Task 8)

- [x] 8.1 Create `src/views/Dashboard.svelte` (prop `meta`, follows `onRender`; module-level filter state; `normaliseStatus` before domain calls; `data-nt` on names; period label on the Income and Spent tiles; "auto-adds on" uses `dLabel` of the clamped posting date), add the `#dashboard` branch in `src/App.svelte`, add missing keys to `src/i18n/dict.ts`; update `Docs/LLD/M2-LLD.md` §1 (D-06). Test: `src/views/Dashboard.test.ts`, including the tile period label in Month, Year and Date range view, "28 Feb" for a day-31 cost, and TC-M2-101 restated as: no `getMeta` / `entriesBetween` call after the first load when the filter changes (`meta` is a prop, so the plan's "each called once" does not apply). Covers "Dashboard route", "Period on tile labels", "Read-only screen", "View by period", "Filter changes update in place", "Data changes are shown", "Loan lists", "Budget widget outside Month view", "Fixed, coming up", "Manage fixed expenses", "Smart insights", "Safe and accessible rendering"; TC-M2-014, 101, 105, 110; QA TC-M2-P01, P02, P07, P10, N06, N07, N08.

## 9. Charts registry (plan Task 9)

- [x] 9.1 Add `chart.js` (`package.json`, `package-lock.json`). Create `src/ui/chart.ts` with `chart(canvas, cfg): Promise<Chart | null>`: after the lazy import, return `null` and create nothing for a detached canvas, else call `Chart.getChart(canvas)?.destroy()` before `new Chart`. Add the chart registry, `destroyCharts()` and canvas `aria-label`s to `src/views/Dashboard.svelte`; the view destroys the result of a draw that resolves after teardown. In `Docs/LLD/PaisaFlow-Overall-LLD.md` add `ui/chart.ts` to the §2 source tree and the chart builder row (with `Promise<Chart | null>`) to §7; update `Docs/LLD/M2-LLD.md` §4.4 (same signature and guards in `ui/chart.ts`, only dataset labels translated, teardown on unmount) and §5 ("CDN blocked" becomes a rejected lazy import). Tests: `src/ui/chart.test.ts` (two redraws on the same canvas before the import resolves leave one live chart per canvas and no error; a detached canvas gets `null`; the `chart.js/auto` mock is deferred and implements `Chart.getChart`) and `src/views/Dashboard.test.ts` (rejected import; a draw resolving after unmount leaves no chart). Covers "Charts follow theme and language"; TC-M2-109; QA TC-M2-P13.

## 10. Year loading, empty state, Load sample data (plan Task 10)

- [ ] 10.1 Add on-demand year loading with notes (background loan years too, one note per year; a failed year leaves the once-per-session set and is retried on a later filter change), the empty state card and the sample handler (re-check, per-record writes, recompute suppressed, failure toast) to `src/views/Dashboard.svelte`, keys to `src/i18n/dict.ts`; update `Docs/LLD/M2-LLD.md` §4.1, §4.3, §5. Test: `src/views/Dashboard.test.ts`, including a failing write, a range across years and a failed background year retried on a filter change. Covers "Older years load on demand", "Year load failure", "Loans from older years", "Empty state", "Load sample data", "Sample load failure"; TC-M2-102, 103, 104, 106, 107, 108; QA TC-M2-P05, P12, N02.

## 11. E2E journeys (plan Task 11)

- [ ] 11.1 Create `tests/e2e/M2-dashboard.spec.ts` using `tests/e2e/seed.ts` (Google and Drive faked, clock fixed at 2026-12-13). Test: `tests/e2e/M2-dashboard.spec.ts`, desktop and mobile. Covers "Dashboard route", "View by period", "Filter changes update in place", "Category and type filters", "Income, Spent and Saved tiles", "Load sample data", "Read-only screen", "Safe and accessible rendering"; TC-M2-001, 004, 008, 101, 102, 105; QA TC-M2-P01, P02, P03, P06, P12, N01, N08.

## 12. Full-module verification (plan Task 12)

- [ ] 12.1 `npm run check` 0 errors; `npm test` and `npm run e2e` (all specs, both projects) green; grep `src/views/Dashboard.svelte` and `src/domain/dashboard.ts` for `drive.ts|fetch(` (none) and `{@html` (static icons only); add untranslated keys to the Translation backlog in `Docs/Development-Plan/Decisions.md`; correct the `buildSampleData`, `onRender` and `loanTotals` rows in `Docs/LLD/PaisaFlow-Overall-LLD.md` §7 (`loanTotals` no longer lists M2 as a user). Tests: `src/domain/dashboard.test.ts`, `src/views/Dashboard.test.ts`, `tests/e2e/M2-dashboard.spec.ts`. Covers all QA cases TC-M2-P01…P13, N01…N08; TC-M2-201…204 stay manual.
