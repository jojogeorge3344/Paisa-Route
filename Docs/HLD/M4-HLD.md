# M4 Financial Tracker — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M4 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> V["views/Tracker.svelte<br/>S6 Financial Tracker"]
  V --> E["domain/entries.ts<br/>validate, loans, totals"]
  V --> F["domain/fixed.ts<br/>postDue, upcomingFixed"]
  F --> L["store/local.ts"]
  V --> L
  L --> IDB[("IndexedDB meta + entries")]
  L --> OB[("outbox")]
  OB -.-> SY["store/sync.ts (M7)"] -.-> DRV[("Drive paisaflow-entries-YYYY.json")]
  MAIN["main.ts boot / day change"] --> F
  M6["M6 S8 save fixed"] --> F
  M2["M2 dashboard"] --> E
  M3["M3 budget"] --> L
```

## 2. Components

| Component | Responsibility |
|---|---|
| `views/Tracker.svelte` | Render S6: calendar, totals strip, filter row, day-grouped list, entry form (add / edit), loan cards, "Fixed, coming up" card. Holds view state `{ ym, day, typeId, editId, filter }`. Shows toasts and the confirm box. |
| `domain/entries.ts` | Pure functions: `newEntryId`, `validateEntry`, `buildEntry`, `applyEdit`, `loanState`, `monthTotals`, `loanTotals`, `loanLists`, `groupByDay`, `filterEntries`, `categoriesForType`, `normaliseStatus`. No DOM, no storage. |
| `domain/fixed.ts` | `fixedEntryId`, `postDate`, `monthsToCheck`, `dueFixed` (pure), `postDue` (reads store, writes with `insertIfAbsent`), `upcomingFixed` (pure). |
| `store/local.ts` (M7) | IndexedDB access; stamps `updatedAt` / `deviceId` on user writes; `insertIfAbsent` writes unstamped; queues `paisaflow-entries-<year of date>.json` (ADR-011). |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Entries | `entries` store (key `id`, index `date`) ↔ `paisaflow-entries-YYYY.json` `{ schema, year, entries[] }` (DP §5.4) | R/W |
| Fixed expenses | `meta.fixed[]` | R |
| Types (`kind` = behaviour), categories (`typeId`, `kind`, `color`) | `meta.types[]`, `meta.categories[]` | R |
| Selected month / day, edit id, filters | View state (memory only) | — |

## 4. Main flows

### 4.1 Open S6 for month m (and auto-post)

```mermaid
sequenceDiagram
  actor U as User
  participant M as main.ts
  participant F as domain/fixed.ts
  participant V as views/Tracker.svelte
  participant E as domain/entries.ts
  participant L as store/local.ts
  M->>F: postDue(today) on boot, after first pull, on day change
  F->>L: getMeta(), getEntry(e-fix-id) incl. tombstones
  F->>L: insertIfAbsent(record) for each due fixed
  U->>V: open #tracker or pick a date
  V->>L: entriesBetween(m-01, m-31), entriesBetween(all dates) for loans
  V->>E: filterEntries, groupByDay, monthTotals, loanLists
  V->>F: upcomingFixed(meta, entries, m, today)
  V-->>U: calendar, strip, list, loan cards, Fixed coming up
```

### 4.2 Add, edit, delete

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Tracker.svelte
  participant E as domain/entries.ts
  participant L as store/local.ts
  U->>V: fill form, Add entry
  V->>E: validateEntry(form, meta)
  E-->>V: error key or ok
  V->>E: buildEntry(form, meta)
  V->>L: putEntry(record)
  V-->>U: toast "Entry added", jump to entry's month and day
  U->>V: Edit row, change date to 2027-01-02, Save changes
  V->>E: applyEdit(old, form, meta)
  E-->>V: puts [new record] and deletes [old id] when the year changes
  V->>L: moveEntry(old, new) when the year changes, else putEntry(new)
  V-->>U: toast "Entry updated"
  U->>V: Delete row, confirm
  V->>L: deleteEntry(id) → tombstone deleted true
  V-->>U: toast "Entry deleted"
```

### 4.3 Mark settled (WF-04)

User taps **Mark settled** on an open loan → `putEntry({...e, status: 'settled', settledOn: today})` → toast "Marked as received today" (receivable) or "Marked as paid today" (payable). The row moves to the settled part of the list and shows "Settled on <date>".

### 4.4 Two devices post the same fixed cost

Both devices compute `e-fix-f-1-2026-12` with `updatedAt: 0`. Merge sees one id → one entry. If device A deleted or edited it (`updatedAt` > 0) before device B posted, A's record wins the merge, and B will not post again because the id (tombstone or edited record) is now in B's store (ADR-012).

## 5. States

### 5.1 Loan (WF-04)

```mermaid
stateDiagram-v2
  [*] --> Pending: Add entry, kind receivable or payable, status open
  Pending --> Overdue: due date passed
  Pending --> Settled: Mark settled
  Overdue --> Settled: Mark settled
  Settled --> [*]
```

| State | Condition (stored) | Shown as | Counts in |
|---|---|---|---|
| Pending | `status = open` and (`due` null or `due ≥ today`) | "due <date>" ("Pending" when no due date) | To receive / To pay totals |
| Overdue | `status = open` and `due < today` | "overdue <date>" in red | To receive / To pay totals |
| Settled | `status = settled` | "Settled on <date>" | History only |

### 5.2 Form

| State | Trigger | UI |
|---|---|---|
| Add | Default, or Cancel, or after save | Title "Add entry", button "Add entry", Date = selected day, Type = Expense |
| Edit | Edit icon on a row | Title "Edit entry", button "Save changes", Cancel shown, fields loaded |
| Invalid | Save with a rule broken | Toast with the first error; form keeps the input |

### 5.3 Fixed entry of month m

| State | Condition | UI |
|---|---|---|
| Upcoming | Fixed valid in m, no record with its id, no live entry with its `fixedId` in m | "Fixed, coming up" card: name, "auto-adds on <day Mon>", amount |
| Posted | Live record with id `e-fix-<fixedId>-<m>` | Row with "Fixed" badge |
| Edited | Posted, then user changed it | Row with "Fixed" badge; never re-posted |
| Deleted | Tombstone with that id | Not shown; never re-posted in m |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 ≤ 300 ms | Month list uses the `date` index range `[m-01, m-31]`; totals are O(entries of month + open loans) |
| NFR-02 responsive | Calendar + form column stacks above the list < 900 px; inputs 16 px; day buttons ≥ 44 px |
| NFR-03 accessibility | Every input labelled; day buttons have full-date `aria-label`; Edit / Delete buttons "Edit entry" / "Delete entry"; toasts in `aria-live` |
| Security | Note, person and category names HTML-escaped before rendering (ADR-020) |
| Offline | All reads and writes local; outbox uploads later (ADR-002) |
| LNG-02 | All labels via `t()`; dates via `Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' })` |
