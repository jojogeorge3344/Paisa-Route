# M4 Financial Tracker — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M4 TDD | 1.0 | 13 December 2026 | Draft for development | M4 Financial Tracker (screen S6) |

## 1. Purpose

The Financial Tracker is **the only place to add, edit and delete money entries**, including loans and dues (BRD §5). It also auto-posts fixed monthly costs (rent, EMI) into the month on their day (FRD §7.3, FR-20). This document fixes the scope, the requirements covered, the technical decisions and the dependencies of the module. Structure is in *M4-HLD*, functions in *M4-LLD*, tests in *M4-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| S6 screen: calendar month picker, month totals strip, entries of the month grouped by day, add / edit entry form, delete with confirmation | Editing fixed expense definitions (M6 S8) |
| Loans: To receive / To pay lists, Pending / Overdue / Settled state, **Mark settled** (FRD WF-04) | Loan reports and "Settled on" in PDF / Excel (M5) |
| Search / filter the month list by type or category (TRK-07) | Dashboard widgets "To receive / To pay", "Fixed, coming up" rendering (M2 — reuses this module's functions) |
| Fixed-expense auto-posting (FR-20) in `domain/fixed.js`, deterministic ids, tombstone-aware | Merge, Drive upload, tombstone purge (M7 `store/sync.js`) |
| Entry records in the year files `paisaflow-entries-YYYY.json` (DP §5.4), including moving an entry to another year | Types and categories management (M6 S9, S10) |
| "Fixed, coming up" card on S6 | Admin view of another user's tracker — TRK-08 and FRD §7.1 last bullet are **superseded by ADR-001** (single user, no roles) |

## 3. Requirements covered

| ID | Summary | Priority |
|---|---|---|
| TRK-01 | Calendar date picker; all entries of the month grouped by day, selected day highlighted | Must |
| TRK-02 | Month totals: Income, Spent, To receive, To pay | Must |
| TRK-03 | Add entry form: Date, Type, Category filtered by the Type's behaviour, Amount, Note; person and optional due date for loans | Must |
| TRK-04 | Edit and delete (confirm); delete = tombstone `deleted: true` (DP §5.2) | Must |
| TRK-05 | Receivables / payables with pending / settled status; Mark settled records the settled date | Must |
| TRK-06 | Fixed monthly expenses auto-added on their day and marked as fixed | Must |
| TRK-07 | Search / filter by category or type | Should |
| TRK-08 | Admin views a member's tracker | **Superseded by ADR-001** |
| TRK-09 | Validation: amount > 0, date required, category required | Must |
| FR-20 | Fixed auto-posting rules (day 31 → last day of shorter months; edit / delete not recreated) | Must |
| FIX-02 | Fixed costs auto-added to the Tracker on their day | Must |
| WF-03 step 1, 3 | Auto-post on first load in a month and on each day; user adds entries | Must |
| WF-04 | Loan lifecycle Pending → Overdue → Settled, toasts | Must |
| NFR-01, NFR-03 | List and totals update ≤ 300 ms; labelled inputs, aria-live toasts | — |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| Entries are stored in one file per calendar year, `paisaflow-entries-YYYY.json`, chosen by the entry's `date`. Moving an entry to another year = tombstone in the old year file + new record with a new id in the new year file | **ADR-011** |
| Auto-posted fixed entries use the id `e-fix-<fixedId>-<YYYY-MM>`; posting checks that id **including tombstones**, so an edited or deleted auto-post is never recreated; auto-posts are written with `updatedAt: 0` so any user edit or delete beats them in the merge, and two devices can never double-post | **ADR-012** |
| Loan status stored as DP values `open` / `settled`; FRD "pending" is a display state derived from `open` | — (data shape DP §5.4), OP-M4-1 |
| All entry data goes through `store/local.js`; views never call Drive | ADR-001, ADR-002 |
| Pure domain functions (`domain/entries.js`, `domain/fixed.js`); view only renders | ADR-003 |
| Record-level last-write-wins merge with tombstones | ADR-018 |

`domain/entries.js` is a new file in the DP §10 `domain/*.js` folder. It holds the pure entry rules (validation, loan state, totals, filters) so they are unit-testable without the DOM.

## 5. Dependencies

| Depends on | For |
|---|---|
| M7 `store/local.js` | `getMeta()`, `entriesBetween(from, to)` (live entries; month list and all-time loans), `getEntry(id)` (returns tombstones too), `putEntry(rec)`, `moveEntry(old, newRec)` (year change), `deleteEntry(id)`, `insertIfAbsent(rec)` (M7-LLD §4.3, see OP-M4-6); each write queues the year file of the record's `date` in the outbox |
| M7 `store/sync.js` | Pulls `meta` + current year (+ previous year in January) on open (DP §6.4); `postDue()` is re-run after that pull |
| M7 `i18n`, `ui/components.js` | Labels, toasts, confirm box, date formatting via Intl |
| M6 | Fixed expenses (S8), categories (S9), types with "Works as" behaviour (S10). S8 save calls `postDue()` so a new fixed cost whose day has passed appears at once |
| M3 | Reads expense entries (spent) and fixed entries (Paid / Upcoming, `fixedStatus`) |
| M2 | Reuses `loanTotals`, `loanState`, `upcomingFixed` for its widgets |
| M5 | Reads entries and loans for reports |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M4-1 | Loan status: DP §5.4 stores `open` \| `settled`; FRD §2.4 / §10.1 use `pending` \| `settled`. | Store `open` (DP is the storage baseline). Display state Pending = `open` and not overdue. Restore-from-file and reads map a stray `pending` to `open`. |
| OP-M4-2 | Due date: FRD §7.2 says optional; the mockup makes it required. | Follow FRD (optional). A loan with no due date is never overdue and shows "Pending". |
| OP-M4-3 | Month totals strip: FRD §7.1 lists Income, Spent, To receive, To pay; the mockup shows Income, Spent, Balance. To receive / To pay are not month-bound in the Dashboard (FRD §5: all time). | Follow FRD fields. Income / Spent = month; To receive / To pay = all open loans (all time), same as the Dashboard. |
| OP-M4-4 | Category list: FRD filters by the Type's **behaviour** (kind); the mockup filters by `typeId`. | Follow FRD (kind), so a custom Type such as "Gift received" works at once with income categories (BRD M6 acceptance). |
| OP-M4-5 | Messages the sources do not give: empty date, empty person name, note too long, loan without due date. | New i18n keys "Pick a date", "Enter a name", "Note can be up to 120 characters", "Pending". Confirm wording. Add toast: FRD "Entry added" (mockup "Added: <type> ₹X" not used). |
| OP-M4-6 | Auto-posts are written with `updatedAt: 0` and must not be restamped, so M7 needs `insertIfAbsent(rec)` (get + put in one IndexedDB transaction, no stamping). | Agreed: M7-LLD §4.3 `insertIfAbsent(rec) → boolean` (ADR-012). |
| OP-M4-7 | Tombstones are purged after 90 days (DP §5.2). A purged auto-post tombstone would let the entry be posted again. | Auto-posting only looks at the current and previous month (≤ 62 days back), so the tombstone of any month it checks is never older than 90 days. M7 purge must keep the 90-day minimum. |
| OP-M4-8 | Catch-up: FRD says "on first load in a month"; the mockup back-fills every month since `from`. | Post the current and previous month only (also matches DP §6.4: previous year is pulled in January). A month missed for longer is not back-filled. |
| OP-M4-9 | Moving an auto-posted entry into another month of the same year keeps its id; moving it to another year gives it a new id but keeps `fixedId`. FRD "no entry with that fixed_id exists for the month" then also stops the target month's own posting. | Follow FRD literally (skip if any live entry with that `fixedId` is in the month). Rare; confirm. |
| OP-M4-10 | Open loans dated in older years are only visible once that year file is on the device; a new device pulls only the current (and in January the previous) year. | **Resolved:** M7 `sync.restore()` downloads every year file on first restore (M7-LLD, TC-M7-116). |
| OP-M4-11 | Delete confirmation text is not in the FRD. | Use the mockup texts: "Delete this entry?" and, for a fixed entry, "Delete this fixed entry for this month only? It will not be added again for this month." |
