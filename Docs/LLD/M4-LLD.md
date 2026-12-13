# M4 Financial Tracker — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M4 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/domain/entries.ts` | `newEntryId`, `yearOf`, `ymOf`, `categoriesForType`, `validateEntry`, `buildEntry`, `applyEdit`, `normaliseStatus`, `loanState`, `monthTotals`, `loanTotals`, `loanLists`, `groupByDay`, `filterEntries` |
| `src/domain/fixed.ts` | `localToday` (D-20), `fixedEntryId`, `postDate`, `monthsToCheck`, `dueFixed`, `postDue`, `upcomingFixed` |
| `src/views/Tracker.svelte` | Svelte 5 component, props `{ route, meta }` (ADR-024, D-06) |

## 2. Data shapes

```js
// entries store row = one element of paisaflow-entries-YYYY.json "entries" (DP §5.4)
{ id: "e-3b1c…",            // "e-" + crypto.randomUUID(); auto-post: "e-fix-<fixedId>-<YYYY-MM>"
  date: "2026-12-05",        // YYYY-MM-DD local; its year chooses the file (ADR-011)
  typeId: "t-exp", kind: "expense",   // kind copied from the Type: expense|income|receivable|payable|saving
  catId: "c-rent", amount: 12000,     // integer rupees > 0
  note: "House rent",        // ≤ 120 chars, "" when empty
  fixedId: "f-1",            // null unless auto-posted
  person: null, due: null,   // loans only; due optional
  status: null,              // loans: "open" | "settled"; others null
  settledOn: null,           // "YYYY-MM-DD" when settled
  updatedAt: 1797177600000, deviceId: "d-7Qx", deleted: false }

// Year file (built by M7 from the store; M4 never writes it directly)
{ "schema": 1, "year": 2026, "entries": [ /* rows whose date starts with 2026, incl. tombstones */ ] }

// Auto-posted fixed entry (ADR-012)
{ id: "e-fix-f-1-2026-12", date: "2026-12-05", typeId: "t-exp", kind: "expense",
  catId: "c-rent", amount: 12000, note: "House rent", fixedId: "f-1",
  person: null, due: null, status: null, settledOn: null,
  updatedAt: 0, deviceId: "<this device>", deleted: false }

// Form input read by the view
{ typeId, date, catId, person, due, note, amount }   // all strings from the DOM
```

## 3. Functions — `domain/entries.ts`

### 3.1 `newEntryId() → string`
`"e-" + crypto.randomUUID()`. Never reused (DP §5.2).

### 3.2 `categoriesForType(meta, typeId) → Category[]`
`kind = type(typeId).kind`; live categories with `c.kind === kind`, in list order (OP-M4-4). Empty → the Category select shows "No categories for this type — add one in Settings" and Add is blocked by "Pick a category".

### 3.3 `validateEntry(form, meta) → null | messageKey`
Checked in this order; the first failure is returned (TRK-09, FRD §7.2):

| # | Rule | Message |
|---|---|---|
| 1 | `date` matches `YYYY-MM-DD` and is a real date | "Pick a date" (OP-M4-5) |
| 2 | `catId` is a live category of the Type's kind | "Pick a category" |
| 3 | Loan kind (receivable / payable): `person.trim()` not empty | "Enter a name" (OP-M4-5) |
| 4 | `amount` parses to an integer and `> 0` (`Number.isInteger(+amount) && +amount > 0`) | "Enter an amount" |
| 5 | `note.trim().length ≤ 120` | "Note can be up to 120 characters" (OP-M4-5) |

`due` is optional; if given it must be a real date, else it is ignored (stored `null`).

### 3.4 `buildEntry(form, meta) → Entry`
```text
type = meta.types[typeId]; loan = type.kind in {receivable, payable}
return { id: newEntryId(), date, typeId, kind: type.kind, catId,
         amount: +amount, note: note.trim(), fixedId: null,
         person: loan ? person.trim() : null, due: loan ? (due || null) : null,
         status: loan ? 'open' : null, settledOn: null, deleted: false }
// updatedAt, deviceId stamped by store/local.ts putEntry
```

### 3.5 `applyEdit(old, form, meta) → { put: Entry, deleteId: string | null }`
```text
next = { ...old, date, typeId, kind: type.kind, catId, amount, note }   // keeps id, fixedId
if loan(type.kind): next.person, next.due from form
    next.status = loan(old.kind) ? old.status : 'open'                 // keep settled state
    next.settledOn = next.status === 'settled' ? old.settledOn : null
else: next.person = next.due = next.status = next.settledOn = null
if yearOf(next.date) ≠ yearOf(old.date):                                // ADR-011
    next.id = newEntryId()                                             // fresh record in the new year file
    return { put: next, deleteId: old.id }                             // old id → tombstone in the old year file
return { put: next, deleteId: null }
```
When `deleteId` is set the view calls M7 `local.moveEntry(old, put)` (OP-M7-2: one transaction tombstones `old` and writes `put` with its new id from `applyEdit`, queues both year files, so the entry is never lost or duplicated); otherwise `local.putEntry(put)`.

### 3.6 `normaliseStatus(e) → Entry`
For loans: `'pending'` → `'open'` (FRD value from a restore file, OP-M4-1); `null` → `'open'`. For non-loans: `status = null`.

### 3.7 `loanState(e, today) → 'pending' | 'overdue' | 'settled' | null`
```text
if e.kind not in {receivable, payable}: null
if e.status === 'settled': 'settled'
if e.due && e.due < today: 'overdue'          // string compare of YYYY-MM-DD
'pending'
```

### 3.8 `monthTotals(monthEntries, allLive, today) → { income, spent, toReceive, toPay }`
`income` = Σ amount, kind `income`, in month. `spent` = Σ amount, kind `expense`, in month (includes fixed entries). `toReceive` / `toPay` = Σ amount of all live loans with `status = open` and kind `receivable` / `payable`, all time (OP-M4-3). Savings are not in the strip.

### 3.9 `loanTotals(allLive) → { toReceive, toPay, net, nReceive, nPay, nextDue }`
Used by M2 and the loan cards. `net = toReceive − toPay`.

### 3.10 `loanLists(allLive, today) → { receive: Entry[], pay: Entry[] }`
Per kind: open loans sorted by `due` ascending (no due date last), then settled loans sorted by `settledOn` descending.

### 3.11 `groupByDay(monthEntries) → [{ date, entries, spent }]`
Days newest first; inside a day by `updatedAt` descending. `spent` = Σ expense of that day.

### 3.12 `filterEntries(list, { typeId, catId, q }, categories) → Entry[]`
`categories` supplies the names for the search (D-22). `typeId` / `catId` empty = all. `q` (trimmed, case-insensitive) matches note, person or category name. Filters change only the list, not the totals strip (TRK-07).

## 4. Functions — `domain/fixed.ts`

### 4.1 `fixedEntryId(fixedId, ym) → string`
`"e-fix-" + fixedId + "-" + ym`, e.g. `e-fix-f-1-2026-12` (DP §5.4).

### 4.2 `postDate(fixed, ym) → "YYYY-MM-DD"`
`day = min(fixed.day, daysInMonth(ym))` with `daysInMonth = new Date(y, m, 0).getDate()`. Day 31 → 30 Apr, 28 Feb 2027, 29 Feb 2028 (FR-20).

### 4.3 `monthsToCheck(today) → [prevYm, curYm]`
Current month and the month before (OP-M4-7, OP-M4-8). In January the previous month is in last year's file, which sync pulls in January (DP §6.4).

### 4.4 `dueFixed(meta, existing, today, liveFixedIn, deviceId) → Entry[]` (pure)
`existing(id)` returns the stored record **including tombstones**; `liveFixedIn(ym)` returns the set of `fixedId`s of live entries dated in `ym`; `deviceId` is stamped on each record (D-21). The "valid in month" filter is M3 `budget.ts` `fixedFor(meta, ym)`.
```text
out = []
for ym in monthsToCheck(today):
  for f in meta.fixed where !f.deleted and f.active and f.from ≤ ym and (f.until null or f.until ≥ ym):
    date = postDate(f, ym)
    if date > today: continue                          // its day has not arrived
    id = fixedEntryId(f.id, ym)
    if existing(id): continue                          // live, edited OR tombstone → never recreate
    if f.id in liveFixedIn(ym): continue               // FRD: an entry with that fixed_id exists (OP-M4-9)
    cat = live category f.catId
    out.push({ id, date, typeId: cat?.typeId || 't-exp', kind: 'expense', catId: f.catId,
               amount: f.amount, note: f.name, fixedId: f.id, person: null, due: null,
               status: null, settledOn: null, updatedAt: 0, deviceId, deleted: false })
return out
```

### 4.5 `postDue(today = localToday()) → Promise<number>`
Reads `getMeta()`, `getEntry` and `entriesBetween(ym + '-01', ym + '-31')` for the two months, calls `dueFixed`, then `insertIfAbsent(rec)` for each (one IndexedDB transaction per record: get, and put only if absent, no restamp — ADR-012). Returns the number inserted; if > 0 the current view re-renders. No toast. Called by `main.ts` on boot (after local load), again after the first sync pull, on `visibilitychange` when the local date has changed, and by M6 after a fixed expense is saved or resumed. Safe to run any number of times.

### 4.6 `upcomingFixed(meta, monthEntries, ym, today, existing) → [{ fixed, date }]`
`existing(id)` as in 4.4 (D-21). Fixed valid in `ym` (same filter as 4.4, `fixedFor`), with no record (live or tombstone) for `fixedEntryId(f.id, ym)` and no live entry with its `fixedId` in `ym`. Sorted by day. Shown in "Fixed, coming up" with "auto-adds on <d Mon>". M2 reuses it.

## 5. View behaviour (`views/Tracker.svelte`)

| Element | Rule | Message |
|---|---|---|
| Month header | ‹ › change month; selected day = today if the new month is the current month, else the 1st | — |
| Calendar | Monday-first grid; dot on days with live entries; today marked; click a day → selected day, form Date default, row highlight (TRK-01) | Hint "Dot = day has entries. Pick a date to add an entry for it." |
| Totals strip | Income, Spent, To receive, To pay (3.8) | — |
| Filter row | Type select (All + types), Category select (All + categories), search box (3.12) | — |
| Entry list | Title "All entries · <Month YYYY>"; `groupByDay`; day header "<d Mon> · <Weekday>[ · Today]" and "Spent ₹X"; selected day rows highlighted | Empty: "No entries for these filters" |
| Row | Category icon + name ("Uncategorised" if the category is deleted), note, person, loan text (5.1 of HLD), Type pill, amount (green `+` income / red `−` expense), "Fixed" badge when `fixedId`, Edit, Delete | — |
| Type select | Default Expense (`t-exp`); change → Category options = `categoriesForType`, first option selected; shows / hides loan fields | — |
| Loan fields | Label "Who owes you" (receivable) or "Whom you owe" (payable); Due date optional | — |
| Note | `maxlength="120"` | — |
| Amount | `type="number" min="1" step="1" inputmode="numeric"`, label "Amount (₹)" | — |
| Add entry | `validateEntry` → `putEntry(buildEntry)`; view jumps to the entry's month and day; form resets | "Entry added" |
| Edit | Loads row; title "Edit entry", button "Save changes", Cancel | — |
| Save changes | `validateEntry` → `applyEdit` → `putEntry`, or `moveEntry(old, put)` when the year changed | "Entry updated" |
| Delete | Confirm box, then `deleteEntry(id)` (tombstone) | Confirm "Delete this entry?"; for `fixedId` entries "Delete this fixed entry for this month only? It will not be added again for this month."; toast "Entry deleted" |
| Loan cards | "I will receive" / "I have to pay" with open total; `loanLists`; open rows show "due <date>" / "overdue <date>" (red) / "Pending" and **Mark settled**; settled rows show "Settled on <date>"; Net position card | Empty: "All clear" |
| Mark settled | `putEntry({...e, status: 'settled', settledOn: today})` | "Marked as received today" / "Marked as paid today" |
| Fixed, coming up | `upcomingFixed`; **Manage** → `#settings/fixed` | — |

## 6. Error handling

- Validation errors: toast with the message, focus the field, keep all input.
- `putEntry` / `moveEntry` / `deleteEntry` failure (IndexedDB) → M7 error toast; form keeps the input; nothing half-written except the safe duplicate case in 3.5.
- Entry whose `catId` or `typeId` no longer exists → shown as "Uncategorised"; editing it requires a valid category.
- `postDue` failure → logged, retried on the next trigger; never blocks rendering.
- Corrupt or unknown `status` on a loan → `normaliseStatus`.

## 7. Worked example (FR-20, ADR-011, ADR-012)

Fixed `f-1` House rent ₹12,000, day 31, from 2026-11. Today 2026-12-13.

1. `monthsToCheck` = [2026-11, 2026-12]. Nov: date 2026-11-30 ≤ today, id `e-fix-f-1-2026-11` absent → posted. Dec: date 2026-12-31 > today → not yet; "Fixed, coming up" shows "auto-adds on 31 Dec".
2. On 31 Dec `e-fix-f-1-2026-12` is posted with `updatedAt: 0`. The user deletes it → tombstone `{ id: "e-fix-f-1-2026-12", date: "2026-12-31", deleted: true, updatedAt: t }` in `paisaflow-entries-2026.json`. Next `postDue` finds the id → not recreated. A second device posting the same id with `updatedAt: 0` loses to the tombstone in the merge.
3. On 1 Jan 2027 `monthsToCheck` = [2026-12, 2027-01]; Dec is skipped (tombstone), Jan is posted when 31 Jan arrives.
4. The user edits Nov's rent date to 2027-01-02: `applyEdit` gives a new id `e-…` in the 2027 file with `fixedId: "f-1"`, and a tombstone for `e-fix-f-1-2026-11` in the 2026 file. Jan's own rent is then not posted (FRD rule, OP-M4-9).
