# M4 Financial Tracker — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M4 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `domain/entries.ts` and `domain/fixed.ts` with in-memory data (no IndexedDB, no network); "today" is always passed in. Integration tests use a fake `store/local.ts` and mock Drive (DP §15.2). Manual tests run on a real phone and desktop (DP §15.3). Seed data: types `t-exp` (expense), `t-inc` (income), `t-rcv` (receivable), `t-pay` (payable); categories `c-food`, `c-rent` (expense), `c-salary` (income), `c-hand-loan-given` (receivable), `c-borrowed` (payable) — ids as M6-LLD §2.2.

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M4-001 | TRK-09 | Form with all fields valid except date `""` | `validateEntry` → "Pick a date" |
| TC-M4-002 | TRK-09 | Date `2026-02-30` | "Pick a date" |
| TC-M4-003 | TRK-09, FRD §7.2 | `catId` empty | "Pick a category" |
| TC-M4-004 | OP-M4-4 | Type `t-inc`, `catId = c-food` (expense) | "Pick a category" |
| TC-M4-005 | TRK-09 | Amount `""`, `0`, `-5` | "Enter an amount" for each |
| TC-M4-006 | FRD §7.2 | Amount `12.5` | "Enter an amount" (integer only) |
| TC-M4-007 | TRK-03 | Type `t-rcv`, person `"  "` | "Enter a name" |
| TC-M4-008 | FRD §7.2 | Note of 121 characters; note of exactly 120 | 121 → "Note can be up to 120 characters"; 120 → valid |
| TC-M4-009 | TRK-09 | Category and amount both missing | First error only: "Pick a category" |
| TC-M4-010 | OP-M4-4 | `categoriesForType(meta, "t-7f3a")` where user type `t-7f3a` works as income | Returns `c-salary` and other income categories |
| TC-M4-011 | FRD §7.2 | `buildEntry` Expense, note `" Dinner "`, amount `"450"` | `kind: expense`, `amount: 450` (number), `note: "Dinner"`, `person/due/status/settledOn: null`, id starts `e-` |
| TC-M4-012 | WF-04, OP-M4-1 | `buildEntry` To receive, person "Ravi", due empty | `kind: receivable`, `status: "open"`, `due: null` |
| TC-M4-013 | TRK-04 | `applyEdit` same year, amount 450 → 500 | Same id, `deleteId: null`, `fixedId` kept |
| TC-M4-014 | ADR-011 | `applyEdit` date 2026-12-30 → 2027-01-02 | `put.id` ≠ old id, `put.date` 2027-01-02, `deleteId` = old id |
| TC-M4-015 | WF-04 | `applyEdit` settled loan, change note | `status` stays `settled`, `settledOn` kept |
| TC-M4-016 | TRK-03 | `applyEdit` loan → Expense | `person, due, status, settledOn` all null |
| TC-M4-017 | OP-M4-1 | `normaliseStatus` loan with `status: "pending"` | `status: "open"` |
| TC-M4-018 | WF-04 | `loanState` open, due 2026-12-20, today 2026-12-13 | `pending` |
| TC-M4-019 | WF-04 | open, due 2026-12-10, today 2026-12-13 | `overdue` |
| TC-M4-020 | WF-04, OP-M4-2 | open, no due | `pending` (never overdue) |
| TC-M4-021 | WF-04 | `status: settled`, due in the past | `settled` |
| TC-M4-022 | TRK-02, OP-M4-3 | Dec: income 50,000, expenses 3,000 + fixed 12,000, saving 5,000; open receivable 2,000 dated 2025-06; settled payable 1,000 | income 50,000; spent 15,000; toReceive 2,000; toPay 0 |
| TC-M4-023 | TRK-05 | `loanLists` open dues 12-20, none, 12-15 and one settled | Order 12-15, 12-20, no-due, then settled |
| TC-M4-024 | TRK-01 | Entries on 12-03, 12-10 (two), 12-05 | `groupByDay` order 12-10, 12-05, 12-03; `spent` per day correct |
| TC-M4-025 | TRK-07 | `filterEntries` `catId = c-food`; `q = "ravi"` | Only Food rows; only rows with note/person/category matching "ravi" (case-insensitive) |
| TC-M4-026 | DP §5.4 | `fixedEntryId("f-1", "2026-12")` | `"e-fix-f-1-2026-12"` |
| TC-M4-027 | FR-20 | `postDate` day 31 for 2026-04, 2027-02, 2028-02; day 5 for 2026-12 | 2026-04-30, 2027-02-28, 2028-02-29, 2026-12-05 |
| TC-M4-028 | FR-20 | `dueFixed` f-1 day 5 from 2026-12, today 2026-12-04 | `[]` (day not arrived) |
| TC-M4-029 | FR-20, TRK-06 | Same, today 2026-12-05 | One record: id `e-fix-f-1-2026-12`, date 2026-12-05, kind expense, amount, catId, note = fixed name, `fixedId: "f-1"`, `updatedAt: 0` |
| TC-M4-030 | FR-20 | `existing("e-fix-f-1-2026-12")` returns a **tombstone** | Not posted |
| TC-M4-031 | FR-20 | Record with that id exists, edited (amount 11,000, date moved to 2026-12-08) | Not posted |
| TC-M4-032 | FR-20, OP-M4-9 | No record with the id, but a live entry with `fixedId: "f-1"` dated in 2026-12 | Not posted |
| TC-M4-033 | FR-20 | Fixed `active: false`; fixed `deleted: true`; `until` 2026-11; `from` 2027-01 (today 2026-12-13) | Nothing posted for any |
| TC-M4-034 | OP-M4-8 | f-1 from 2026-06, nothing posted, today 2026-12-13 | Posts 2026-11 and 2026-12 only (not Jun–Oct) |
| TC-M4-035 | OP-M4-8 | Today 2027-01-02, f-1 day 5 from 2026-12 | Posts `e-fix-f-1-2026-12` only (Jan day not arrived) |
| TC-M4-036 | FR-20 | Fixed category deleted | Posted with `typeId: "t-exp"`; row renders "Uncategorised" |
| TC-M4-037 | S6 | `upcomingFixed` 2026-12, f-1 day 20, today 12-13, nothing posted; f-2 deleted for 2026-12 (tombstone) | Only f-1 listed |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M4-101 | TRK-03 | Add Expense Food ₹450 on 2026-12-10 | Row under "10 Dec · Thu"; toast "Entry added"; outbox has `paisaflow-entries-2026.json`; `updatedAt` > 0 |
| TC-M4-102 | TRK-04 | Edit that row to ₹500, Save changes | Title "Edit entry" during edit; toast "Entry updated"; same id |
| TC-M4-103 | TRK-04 | Delete a normal row, confirm "Delete this entry?" | Row gone; store holds `deleted: true` with same id and date; toast "Entry deleted" |
| TC-M4-104 | ADR-011 | Edit entry 2026-12-30 → 2027-01-02 | 2026 file: old id tombstone; 2027 file: live record with new id; both files in outbox; S6 jumps to Jan 2027 |
| TC-M4-105 | FR-20, ADR-012 | f-1 day 5; run `postDue` twice on 12-05 | Exactly one `e-fix-f-1-2026-12`; row has "Fixed" badge |
| TC-M4-106 | FR-20 | Delete the fixed entry (confirm text "Delete this fixed entry for this month only? It will not be added again for this month."), run `postDue`, reload app | Not recreated in Dec 2026 |
| TC-M4-107 | ADR-012 | Device A and B both offline post f-1 for Dec; both sync | One entry in the merged 2026 file |
| TC-M4-108 | ADR-012 | Device A deletes the Dec fixed entry and syncs; stale device B (never saw it) posts it with `updatedAt: 0` and syncs | Tombstone wins; entry stays deleted on both after next sync; B does not post again |
| TC-M4-109 | ADR-012 | A edits Dec rent to ₹11,000; B posts ₹12,000 later offline; both sync | Both show ₹11,000 |
| TC-M4-110 | WF-04 | Add To receive ₹2,000 "Ravi" due 2026-12-10, today 12-13; Mark settled | Before: "overdue 10 Dec 2026" red, counted in To receive; after: `status: settled`, `settledOn: 2026-12-13`, toast "Marked as received today", row "Settled on 13 Dec 2026", To receive −2,000 |
| TC-M4-111 | WF-04 | Mark settled on a To pay loan | Toast "Marked as paid today" |
| TC-M4-112 | M6 → M4 | Save a new fixed in S8 with day ≤ today in the current month | Entry appears in S6 at once (M6 calls `postDue`) |
| TC-M4-113 | TRK-01 | Pick 5 Mar 2026 | Every March 2026 entry shown, 5 Mar highlighted (BRD acceptance) |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M4-201 | TRK-06 | Fixed rent ₹12,000 day 5; open app on the 5th on a phone | Rent appears automatically, "Fixed" badge (BRD acceptance) |
| TC-M4-202 | NFR-02 | 360 px width | Calendar and form above the list; no horizontal scroll; day buttons ≥ 44 px |
| TC-M4-203 | NFR-03 | Keyboard only: pick a day, add an entry, edit, delete | All controls reachable; focus visible; toasts read by screen reader |
| TC-M4-204 | Security | Note `<img src=x onerror=alert(1)>` | Shown as text, no script runs |
| TC-M4-205 | LNG-02 | Switch to Malayalam and German | Labels, toasts, confirm texts, weekday and month names translated |
| TC-M4-206 | Offline | Airplane mode: add, edit, delete, mark settled; reconnect | All changes in Drive files after sync; nothing lost |
