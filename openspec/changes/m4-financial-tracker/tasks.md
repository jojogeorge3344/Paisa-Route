# Tasks

There is one task per plan task, in the same order. The steps for each (failing test, implement, pass, commit) are in [M4-Financial-Tracker-Plan.md](../../../Docs/Development-Plan/M4-Financial-Tracker-Plan.md); they are not copied here. Where a design.md Decision overrides the plan text, follow design.md. Those overrides cover: no `m4-seed.ts` and the `seed(page, meta, entriesByYear, hash)` signature; reusing `fixedFor` and `daysInMonth`; `local.ts` types; the unconditional `#tracker` branch; `{route, meta}` props; English-only keys; "Mark settled"; clock before `seed()`; one-shot triggers; and the `{@html ic(` grep. Every Vitest and Playwright title carries the ids listed for it.

## 1. Entry types, categoriesForType, validateEntry (plan Task 1)

- [x] 1.1 Create `src/domain/entries.ts` with `Kind`, `EntryForm`, `categoriesForType` and `validateEntry`. Type them against `local.ts` `Meta`, `Category` and `Entry`, with no second `Entry`. Also create `src/domain/m4.fixture.ts`, with categories carrying `kind`.
  - Verify: `npx vitest run src/domain/entries.test.ts` passes.
  - Covers "Categories by type" and "Entry validation"; TC-M4-001…010; QA TC-M4-N01–N07, P03, P04; OP-M4-4, OP-M4-5.

## 2. newEntryId, yearOf, ymOf, buildEntry, applyEdit, normaliseStatus (plan Task 2)

- [x] 2.1 Add these functions to `src/domain/entries.ts`.
  - Verify: `src/domain/entries.test.ts` passes.
  - Covers "Add entry", "Edit entry", "Edit into another year" (domain) and "Loan state" (stray status); TC-M4-011…017; QA TC-M4-P01, P02, P05, P06 (domain); ADR-011, OP-M4-1, OP-M7-2.

## 3. loanState, loanTotals, loanLists (plan Task 3)

- [x] 3.1 Add `loanState` (returns `null` for non-loans), `loanTotals` (where `nextDue` is the earliest open due date or `null`, D-25) and `loanLists` to `src/domain/entries.ts`.
  - Verify: `src/domain/entries.test.ts` passes.
  - Covers "Loan state" and "Loan cards and Net position"; TC-M4-018…021, 023; QA TC-M4-N09; WF-04, OP-M4-2.

## 4. monthTotals, groupByDay, filterEntries (plan Task 4)

- [x] 4.1 Add `monthTotals`, `groupByDay` (newest change first within a day) and `filterEntries(list, f, categories)` (D-22) to `src/domain/entries.ts`.
  - Verify: `src/domain/entries.test.ts` passes.
  - Covers "Totals strip", "Month entry list" (groups) and "Filters and search"; TC-M4-022, 024, 025; QA TC-M4-P11 (domain); TRK-02, TRK-07, OP-M4-3.

## 5. localToday, fixedEntryId, postDate, monthsToCheck (plan Task 5)

- [x] 5.1 Create `src/domain/fixed.ts` with `localToday` (D-20, local fields only), `fixedEntryId`, `postDate` (using `budget.ts` `daysInMonth`) and `monthsToCheck`. The test file sets `TZ` to Asia/Kolkata on its first line.
  - Verify: `npx vitest run src/domain/fixed.test.ts` passes.
  - Covers "Fixed cost auto-post" (id, post date) and "When fixed costs are posted" (local midnight); TC-M4-026, 027; QA TC-M4-P13; FR-20, OP-M4-7, OP-M4-8.

## 6. dueFixed and upcomingFixed (plan Task 6)

- [x] 6.1 Add `dueFixed(meta, existing, today, liveFixedIn, deviceId)` and `upcomingFixed(meta, monthEntries, ym, today, existing)` to `src/domain/fixed.ts`. Use `budget.ts` `fixedFor` as the shared validity filter rather than a new `validIn`. Also update `Docs/LLD/M4-LLD.md` §4.4 and §4.6 (D-21).
  - Verify: `src/domain/fixed.test.ts` passes. The tests include the LLD §7 step 4 moved-entry case and TC-M4-036 (`t-exp`).
  - Covers "Fixed cost auto-post", "No duplicate fixed post" and "Fixed, coming up" (list); TC-M4-028…037; QA TC-M4-N10, N12; ADR-012, OP-M4-8, OP-M4-9.

## 7. postDue on the real store, idempotent across runs and devices (plan Task 7)

- [x] 7.1 Add `postDue(today = localToday())` to `src/domain/fixed.ts`.
  - Behaviour: prefetch, call `dueFixed`, then `insertIfAbsent` for each record, and count the inserts. On `null` meta, or when `getDevice()` throws, return 0. On any error, log and return 0. Comment that this is the one impure export (D-19).
  - Verify: `src/domain/fixed.test.ts` passes. It uses `fake-indexeddb/auto`, `open`, `destroy`, `putRecord`, `outboxFiles` and `mergeFile`. The cases include the concurrent `Promise.all` run and the January lookback against a December tombstone.
  - Covers "No duplicate fixed post", "Fixed posts across devices" and "When fixed costs are posted" (count, return 0); TC-M4-105, 106 (store), 107, 108, 109, 112 (M4 side); QA TC-M4-P12, N11 (store); ADR-012, ADR-018, OP-M4-6.

## 8. Tracker view: calendar, totals, filters, day list, Add entry (plan Task 8)

- [x] 8.1 Create `src/views/Tracker.svelte` with props `{ route, meta }` and the following parts:
  - month header, calendar and hint
  - totals strip
  - filter row
  - day-grouped list with rows ("Uncategorised", Type pill, "Fixed" badge, loan text "due/overdue <d Mon YYYY>")
  - form with Type, Date, Category, loan fields, Note and "Amount (₹)"
  - Add entry, with the error toast, focus and kept input; a write failure toasts "Couldn't save. Try again." (D-30)

  Every read goes through `normaliseStatus`, and the submit is not a native form post. Also make these changes:
  - Add the `#tracker` branch to `src/App.svelte` unconditionally.
  - Add the missing keys to `src/i18n/dict.ts`, English-only.
  - Write `tests/e2e/M4-tracker.spec.ts` using `tests/e2e/seed.ts`, with the clock set before `seed()`.
  - Do not create `tests/e2e/m4-seed.ts`.

  - Verify: `npx playwright test M4` passes and `npm run check` reports 0 errors.
  - Covers "Tracker route", "Calendar", "Month entry list", "Totals strip", "Entry form", "Categories by type", "Add entry", "Entry validation" (UI), "Save failure", "Filters and search", "Entry row", "Loan state" (stray pending) and "Safe rendering, access and translation"; TC-M4-101, 113, 204; QA TC-M4-P01, P02, P03, P04, P10, P11, N01–N07 (UI), N13.

## 9. Edit, Save changes, year move, Delete (plan Task 9)

- [x] 9.1 Add Edit, Save changes and Cancel, the year move and Delete to `src/views/Tracker.svelte`.
  - Edit: show the "Edit entry" title.
  - Save changes: call `applyEdit`. If `deleteId` is set, call `moveEntry(old, put)`; otherwise call `putEntry`. Then jump to the entry's month.
  - Wrap each write in a catch that toasts "Couldn't save. Try again." and keeps the input (D-30).
  - Delete: use `confirmDialog` with "Delete this entry?", or with the fixed-entry text when the entry is linked to a fixed cost.
  - Verify: `tests/e2e/M4-tracker.spec.ts` passes.
  - Covers "Edit entry", "Edit into another year", "Delete entry" and "Save failure"; TC-M4-102, 103, 104, 106 (UI); QA TC-M4-P05, P06, P07, N08, N11 (UI); ADR-011, OP-M4-11.

## 10. Loan cards, Mark settled, Net position (plan Task 10)

- [ ] 10.1 Add these to `src/views/Tracker.svelte`:
  - the "I will receive" and "I have to pay" cards, with open totals, ordered lists, "Settled on <d Mon YYYY>" and "All clear"
  - the "Net position" card
  - Mark settled, which calls `putEntry({ ...e, status: 'settled', settledOn: today })` and shows the toast "Marked as received today" or "Marked as paid today"
  - Verify: `tests/e2e/M4-tracker.spec.ts` passes.
  - Covers "Loan cards and Net position", "Mark settled" and "Loan state" (UI); TC-M4-110, 111; QA TC-M4-P08, P09, N09 (UI); WF-04, TRK-05.

## 11. Fixed, coming up; postDue triggers; offline journey (plan Task 11)

- [ ] 11.1 Add the "Fixed, coming up" card to `src/views/Tracker.svelte`, with "auto-adds on <d Mon>" and **Manage** → `#settings/fixed`. Then add the `postDue` triggers to `src/main.ts`:
  - after `local.open`
  - once, on the first `change` with `src === 'sync'` after `sync.start()`, then unsubscribe
  - on `visibilitychange`, only when `localToday()` changed
  - Verify: `tests/e2e/M4-tracker.spec.ts` (with `page.clock`) and `npm test` pass.
  - Covers "Fixed, coming up", "When fixed costs are posted" and "Offline use"; TC-M4-105 (UI), 201 and 206 (automated halves); QA TC-M4-P12, P14; WF-03, FIX-02, D-23.

## 12. Full-module verification and traceability (plan Task 12)

- [ ] 12.1 Run the checks:
  - `npm run check` reports 0 errors.
  - `npm test` passes.
  - `npm run e2e` passes, with `M4-tracker.spec.ts`, `M3-budget.spec.ts`, `M7-shell.spec.ts` and `login.spec.ts` green.
  - `grep -n "drive.ts\|fetch(\|{@html" src/views/Tracker.svelte src/domain/entries.ts src/domain/fixed.ts` shows only `{@html ic(` matches.
  - Covers every requirement in `specs/financial-tracker/spec.md`. All 27 QA ids (TC-M4-P01…P14, N01…N13) are mapped in the plan's Task 12 table.
  - Then update the docs:
  - `Docs/LLD/M4-LLD.md` §1 (component D-06, `localToday` D-20) and §3.12 (D-22)
  - `Docs/LLD/PaisaFlow-Overall-LLD.md` §7 (`loanState` null, `loanTotals`, `upcomingFixed`, `postDue` default; D-05)
  - `Docs/Development-Plan/Decisions.md`: Translation backlog rows for each new key, and Texts awaiting sign-off
  - `Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md`, only if a Spec Ref changed
  - Verify: the docs match the shipped signatures.
  - Manual or deferred: TC-M4-201 and 206 (real-phone halves); TC-M4-202, 203 and 205; the TC-M4-112 S8 UI half (M6).
