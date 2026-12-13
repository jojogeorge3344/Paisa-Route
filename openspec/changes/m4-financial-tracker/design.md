# Design: M4 Financial Tracker

## Context

See proposal.md (Why). The detailed design is [Docs/LLD/M4-LLD.md](../../../Docs/LLD/M4-LLD.md). This file records only the files touched, the reused code, the contracts and the decisions. The full analysis is in [.paisaflow/m4/01-requirements.md](../../../.paisaflow/m4/01-requirements.md) and [.paisaflow/m4/02-architecture.md](../../../.paisaflow/m4/02-architecture.md).

Current state of the code:
- M7 (116ee27) and M3 (5226a99) are merged.
- `App.svelte` branches only on `#budget`. Every other route renders `Placeholder`.
- `main.ts` has no `postDue` trigger.
- Every M7 contract that M4 consumes already exists.

## Goals / Non-Goals

**Goals:**
- Provide the Overall LLD §7 contracts `postDue`, `loanState`, `loanTotals` and `upcomingFixed`, keeping those names.
- Build S6 as M4-LLD §5 describes.
- Have fixed costs posted once per month and device, and stay idempotent across devices.
- Keep the existing E2E suites green.

**Non-Goals:**
- Editing fixed-cost definitions (M6 S8).
- Dashboard widgets (M2).
- Reports (M5).
- Back-fill older than the previous month.
- Translating new keys (D-01).

## Files touched (ADR-024 layer layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/entries.ts` | Create (pure L2): `newEntryId`, `yearOf`, `ymOf`, `categoriesForType`, `validateEntry`, `buildEntry`, `applyEdit`, `normaliseStatus`, `loanState`, `monthTotals`, `loanTotals`, `loanLists`, `groupByDay`, `filterEntries(list, f, categories)`; types `Kind`, `EntryForm` | M4 |
| `src/domain/entries.test.ts` | Create (Vitest, node env, `TODAY = '2026-12-13'`) | M4 |
| `src/domain/fixed.ts` | Create: pure `localToday`, `fixedEntryId`, `postDate`, `monthsToCheck`, `dueFixed`, `upcomingFixed`; impure `postDue` only (D-19, commented exception) | M4 |
| `src/domain/fixed.test.ts` | Create (first line `process.env.TZ = 'Asia/Kolkata'`; `fake-indexeddb/auto` for `postDue`) | M4 |
| `src/domain/m4.fixture.ts` | Create: the Test-Spec seed meta (types `t-exp t-inc t-rcv t-pay`, user type `t-7f3a` of kind income, and categories with `kind` set) and `TODAY`. Imported by tests only. | M4 |
| `src/views/Tracker.svelte` | Create: S6. Props `{ route, meta }` like `Budget.svelte`. View state `$state({ ym, day, typeId, editId, filter })`. | M4 |
| `src/App.svelte` | Modify: add an `{:else if base === '#tracker'}<Tracker {route} {meta}/>` branch | M7 file, M4 branch (D-04) |
| `src/main.ts` | Modify: add the three `postDue` triggers (see Decisions) | M7 file (D-23) |
| `src/i18n/dict.ts` | Modify: add the missing keys only, English-only | M7 file (D-01) |
| `tests/e2e/M4-tracker.spec.ts` | Create: S6 journeys through the existing `tests/e2e/seed.ts` | M4 |
| `Docs/LLD/M4-LLD.md` | Modify §1 (Svelte component, D-06; `localToday`, D-20), §3.12 (`categories` param, D-22), §4.4 and §4.6 (trailing params, D-21) | M4 |
| `Docs/LLD/PaisaFlow-Overall-LLD.md` | Modify §7: `loanState` adds `null`; add `loanTotals` and `upcomingFixed`; `postDue(today = localToday())` (D-05) | shared |
| `Docs/Development-Plan/Decisions.md` | Modify: add the new keys to the Translation backlog; add "Mark settled", "Pick a date", "Enter a name", "Note can be up to 120 characters" and "Pending" to Texts awaiting sign-off | shared |
| `Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md` | Modify only if a Spec Ref changes | M4 |

Not created:
- `tests/e2e/m4-seed.ts`, because `seed.ts` already exists (D-28).
- `BE/`, `FE/`, `UnitTests/` or `Playwright/` folders.
- Any backend or pytest (ADR-023).

## Reused code

- **Store types** (`store/local.ts`): `Entry`, `Meta`, `Category`, `Fixed`, `TypeRec` and `Rec`. Do not declare a second `Entry`. Domain functions accept M7's loose `Entry`, as `budget.ts` does.
- **Store reads** (`store/local.ts`): `getMeta()` (sync, may be `null`), `getDevice()` (throws when the DB is closed), `entriesBetween(from, to)` (sync, live only) and `getEntry(id)` (includes tombstones).
- **Store writes** (`store/local.ts`): `putEntry`, `deleteEntry` (tombstone), `moveEntry(old, newRec)` (one transaction) and `insertIfAbsent(rec) → boolean` (no restamp; a tombstone counts as present).
- **Store, tests only**: `open`, `destroy`, `putRecord`, `outboxFiles`, and `store/sync.ts` `mergeFile` for TC-M4-107…109.
- **`domain/budget.ts`**:
  - `fixedFor(meta, ym)` is the "valid in month" filter for `dueFixed` and `upcomingFixed`. It replaces the plan's new `validIn`.
  - `daysInMonth(ym)` serves `postDate`.
  - Domain→domain imports are allowed under L2.
- **i18n** (`i18n/translate.ts`): `t`, `money`, `ymLabel`, `dLabel` ("10 Dec") and `names()` (Monday-first weekdays).
- **UI** (`ui/ui.ts`): `toast`, `confirmDialog`, and `ic()`, which is the only allowed `{@html}`. `ui/Pill.svelte` and `ui/EmptyState.svelte` are the components (D-13), not the functions `pill` and `emptyState`.
- **Re-render pattern** from `Budget.svelte`: `onRender(() => v++)` from `main.ts`, with `entriesBetween` read inside a `$derived` that touches `v`.
- **Navigation**: `main.ts` `go('#settings/fixed')` for Manage.
- **E2E**: `tests/e2e/seed.ts`, called as `seed(page, meta, entriesByYear, hash)`. `fakeDrive().files` holds the uploaded bodies, and `ONBOARDED_PROFILE` is also there.
- **Uncategorised label**: inline `t('Uncategorised')` until M6 `catLabel` exists (D-27).

## Contracts

- **Provided (Overall LLD §7):**
  - `postDue(today: string = localToday()): Promise<number>`. It never rejects: on error it logs and returns 0.
  - `loanState(e, today): 'pending'|'overdue'|'settled'|null`, for M2 and M5.
  - `loanTotals(allLive): { toReceive, toPay, net, nReceive, nPay, nextDue }`, for M2. `nextDue` is the earliest due date among open loans, or `null` (D-25).
  - `upcomingFixed(meta, monthEntries, ym, today, existing)`, for M2.
  - `localToday(now?)`, shared "today" for M2, M5 and M6.
- **Internal signatures (D-21, D-22):**
  - `dueFixed(meta, existing, today, liveFixedIn, deviceId)`
  - `filterEntries(list, f, categories)`
  - `applyEdit(old, form, meta) → { put, deleteId }`
- **Consumed:** the items listed under Reused code. All of them are on `main`.

## Decisions

- **ADRs applied:**
  - ADR-011: a year move goes through `moveEntry` with a new id, never `putEntry` with a changed year.
  - ADR-012: deterministic `e-fix-` ids with `updatedAt: 0`, written only through `insertIfAbsent`.
  - ADR-018: tombstones only, never a hard delete.
  - ADR-002 / ADR-007: local-first, with no network I/O in the view.
  - ADR-019: `t()` for every string, and `names()` and `ymLabel` for month and weekday names.
  - ADR-020: render with `{value}`; `{@html}` only for `ic()`.
  - ADR-022: tests live beside the code and in `tests/e2e/M4-tracker.spec.ts`; Google is faked by `seed.ts`'s `page.route`.
  - ADR-024: Svelte 5 runes and strict TS, with no new dependency.
  - Overall LLD §3 L1–L6 apply throughout.
- **OP-M4-1…11** as listed in TDD §9:
  - Loan status is stored as `open` or `settled`; `pending` and `null` read as `open`.
  - The due date is optional.
  - The totals strip follows the FRD fields.
  - Categories are filtered by kind.
  - LLD texts are used.
  - Auto-posts go through `insertIfAbsent`.
  - The 62-day lookback is shorter than the 90-day tombstone TTL.
  - Only the current and previous month are posted.
  - A moved fixed entry blocks its target month.
  - `sync.restore()` handles old years.
  - Delete confirm texts come from the mockup.
- **Where this design overrides the plan text:**
  1. Do not create `tests/e2e/m4-seed.ts`. Use `seed(page, meta, entriesByYear, hash)` from the existing `seed.ts` (D-28), not `seed(page, {meta, entries})`.
  2. In `fixed.ts`, reuse `budget.ts` `fixedFor` and `daysInMonth` instead of writing a new `validIn` and a month-length helper. This also replaces the plan's "Nothing from M3".
  3. Type against `local.ts` types. Do not add an `interface Entry` to `entries.ts`.
  4. The `App.svelte` `#tracker` branch is added in Task 8 unconditionally, because it is missing.
  5. `Tracker.svelte` takes props `{ route, meta }`, not "no props".
  6. Add new dict keys English-only (D-01), instead of copying six-language rows from the mockup `R` array. "Mark settled" (LLD §5, HLD §4.3, FRD) wins over the mockup's "Mark received" and "Mark paid".
  7. Set the Playwright clock (`page.clock.install` / `setFixedTime(new Date(2026, 11, 13, 10))`) **before** `seed()`, because boot runs `postDue`.
  8. In the Task 12 security grep, allow `{@html ic(`. Any other `{@html` fails the check.
  9. Final-task doc updates: M4-LLD, Overall LLD §7, and the Decisions backlog and sign-off, as listed under Files touched.
- **`postDue` triggers in `main.ts` (D-23, R-3):**
  1. Call it after `local.open` in `boot()`.
  2. Call it once, on the first `change` with `src === 'sync'` after `sync.start()`, then unsubscribe.
  3. On `visibilitychange` to visible, call it only when `localToday()` differs from the last run's day.

  `insertIfAbsent` emits `change` itself, so a plain `on('change', postDue)` would loop.
- **Loan date text (G3, R-8):** loan rows render `dLabel(d) + ' ' + year`, which gives "overdue 10 Dec 2026" and "Settled on 13 Dec 2026". QA P02's "due 20 Dec" matches as a substring. Day headers stay "10 Dec · Thu".
- **Form submit:** the CSP has `form-action 'none'`, so the form uses `preventDefault` or a button `onclick`. The CSP itself is unchanged.
- **Save failure (LLD §6 "M7 error toast"):** M7 throws to the view and has no toast of its own, so `Tracker.svelte` catches the error, keeps the input and toasts the existing key "Couldn't save. Try again." (D-30), as `Budget.svelte` does.
- **Texts:** these are shipped as in the LLD under D-02 while sign-off is pending: "Pick a date", "Enter a name", "Note can be up to 120 characters", "Pending", "Entry added".

## Risks / Trade-offs

- [Local date vs UTC shifts posting by a day] → Build `localToday` from `getFullYear`, `getMonth` and `getDate`. Never parse `new Date('YYYY-MM-DD')`. Compare dates as strings. Get weekdays from `new Date(y, m-1, d).getDay()` mapped to Monday-first.
- [`postDue` runs before meta exists or after the DB closes] → Return 0 early on `!meta`, and wrap `getDevice()` in the try/catch.
- [Boot and visibility race and post twice] → IndexedDB readwrite transactions serialize, so the second `insertIfAbsent` returns `false`. A concurrent test proves it.
- [`moveEntry` falls back to a bare UUID when the ids match] → `applyEdit` always sets `newEntryId()` on a year change. Keep that invariant.
- [A restored `pending` loan drops out of To receive] → The view normalises every entry it reads, both month and all-time, before computing totals or calling `applyEdit`.
- [A category without `kind` is never listed] → Seeds and the fixture carry `kind`. No fallback is added beyond the LLD.
- [A moved fixed entry blocks the target month's own post] → This is intended (OP-M4-9) and covered by a Task 6 test.
- [The E2E offline step blocks requests before `page.route`] → Assert on `fakeDrive().files` only after going back online and letting sync run.
- [Background sync re-render clobbers the form] → Keep the form draft in `$state`. Do not derive it from `meta`. `main.ts` already defers sync re-renders while an input is focused.
- [QA has no P/N case for "Fixed, coming up", Manage, Net position, "All clear", month navigation or the empty-category message (G19)] → E2E tests cover them. QA rows can be added later; this is non-blocking.
