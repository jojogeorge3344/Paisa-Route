# M2 Dashboard — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M2 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> V["views/Dashboard.svelte<br/>S4 Dashboard"]
  V --> D["domain/dashboard.ts<br/>filters, KPIs, series, insights"]
  D --> B["domain/budget.ts (M3)<br/>budgetFor, fixedFor"]
  V --> L["store/local.ts (M7)"]
  V --> CH["Chart.js"]
  V --> SY["store/sync.ts (M7)<br/>ensureYears"]
  L --> IDB[("IndexedDB meta + entries")]
  L --> OB[("outbox")]
  SY --> L
  SY -.-> DRV[("Drive entries-YYYY.json")]
  M4["M4 Tracker entries"] --> L
  M6["M6 Settings meta"] --> L
```

The view never calls Drive. The only write is **Load sample data** on the empty state (FR-10, DP Q1), which goes through `store/local.ts` and the outbox like any other change.

## 2. Components

| Component | Responsibility |
|---|---|
| `views/Dashboard.svelte` | Hold filter state; load `meta` and all local entries; call domain functions; render filter bar, KPI tiles, cards and charts; create / destroy Chart.js instances; ask sync for missing years; handle "Load sample data". No add/edit/delete controls. |
| `domain/dashboard.ts` | Pure functions, no DOM, no storage: `normFilter`, `periodOf`, `yearOptions`, `yearsOf`, `isLive`, `select`, `kpis`, `loanState`, `loans`, `byCategory`, `trend`, `budgetUsage`, `fixedComingUp`, `insights`, `hasData`, `sampleData`. |
| `domain/budget.ts` (M3) | `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` — reused unchanged. |
| `store/local.ts` (M7) | `getMeta()`, `entriesBetween('0000-01-01', '9999-12-31')` (all live local entries), `knownYears()` (years with a local entry or a Drive entries file, from the `device` store), `putEntry()`, `putRecord('fixed', …)`; emits `on('change')` after local writes and sync merges. |
| `store/sync.ts` (M7) | `ensureYears(years)` downloads the listed `paisaflow-entries-YYYY.json` files into IndexedDB on demand and resolves `{ ok, missing, reason }` (DP §6.4). |
| Chart.js | Doughnut (`cCat`) and bar + line (`cTrend`) charts. |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Entries (all kinds, incl. loans and auto-posted fixed entries) | `entries` store, all locally loaded years | R; W only by sample load |
| Categories, types | `meta.categories[]`, `meta.types[]` | R |
| Fixed expenses | `meta.fixed[]` | R; W only by sample load |
| Budget plans, profile income | `meta.budgets[]`, `meta.profile.monthlyIncome` (through `budgetFor`) | R |
| Known year files | `device` store (via `local.knownYears()`) | R |
| Filter state | View memory only (not persisted; reset to defaults on sign-in) | — |

Tombstones (`deleted: true`) are ignored by every function.

## 4. Main flows

### 4.1 Open S4 and change a filter

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Dashboard.svelte
  participant L as store/local.ts
  participant D as domain/dashboard.ts
  participant C as Chart.js
  U->>V: open the dashboard route
  V->>L: getMeta(), entriesBetween(all dates)
  L-->>V: meta, entries (cached in view)
  V->>D: normFilter, select, kpis, loans, byCategory, trend, budgetUsage, fixedComingUp, insights
  D-->>V: view model
  V->>C: destroy old charts, create cCat and cTrend
  V-->>U: render S4
  U->>V: tap a category chip
  Note over V: no reload, no storage read
  V->>D: recompute from cached entries
  V->>C: destroy and recreate charts
  V-->>U: updated numbers within 300 ms
```

### 4.2 Period touches a year that is not on the device

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Dashboard.svelte
  participant D as domain/dashboard.ts
  participant S as store/sync.ts
  participant L as store/local.ts
  U->>V: View by Year, select 2024
  V->>D: yearsOf(period)
  D-->>V: [2024], known in Drive and not yet ensured
  V-->>U: render with local data and the note Loading 2024…
  V->>S: ensureYears([2024])
  S->>L: write downloaded entries
  L-->>V: change event
  V->>L: entriesBetween(all dates)
  V-->>U: re-render, note removed
  Note over V,S: on failure the note becomes the load-failed text and local data stays shown
```

On the first open per session the view also calls `ensureYears` with every older known year in the background, so all-time loan totals are complete (OP-M2-2).

### 4.3 Load sample data (empty state)

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Dashboard.svelte
  participant D as domain/dashboard.ts
  participant L as store/local.ts
  U->>V: tap Load sample data
  V->>V: disable button
  V->>L: entriesBetween(all dates)
  alt still no data (local or in Drive)
    V->>D: sampleData(today, meta)
    D-->>V: entries, fixed
    V->>L: putRecord(fixed, rec) per fixed, putEntry(rec) per entry
    L-->>V: ok (outbox += meta + each entries year file)
    V-->>U: toast "Sample data loaded", empty state gone
  else data arrived meanwhile
    V-->>U: re-render without writing
  end
```

## 5. States

| State | Trigger | UI |
|---|---|---|
| Empty | No live entries in any loaded year and no known year file still only in Drive | Card "Your account has no data yet" with "Load sample data"; widgets show ₹0 and their empty texts |
| Normal | Live entries exist | All widgets |
| Month view | View by = Month | Budget used by category and month-based insights shown |
| Range / Year view | View by = Date range or Year | Budget card shows "Switch to Month view to compare spending with budget limits." |
| Loading year | Period or loan totals need a year not on the device | Note "Loading <year>…"; numbers from local data |
| Year load failed | Offline or Drive error | Note "Couldn't load <year> — showing data on this device" |
| Writing sample | Load sample data tapped | Button disabled until the write ends |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 ≤ 300 ms | Entries read once and cached; recompute is in memory; each widget is one pass (O(n)) with date/ym-keyed maps; charts recreated with animation off on filter change |
| NFR-02 responsive | 12-column grid ≥ 900 px; cards stack in one column < 900 px; chips wrap; touch targets ≥ 44 px |
| NFR-03 accessibility | Canvas `role="img"` with `aria-label` ("Spending by category", "Income and spending over time"); doughnut legend also as text; chips are buttons with `aria-pressed`; loading note in `aria-live` |
| NFR-07 motion | Chart animation disabled when `prefers-reduced-motion: reduce` |
| LNG-02 | Labels via `t()`; dates via `Intl.DateTimeFormat(lang)`; charts recreated on language change (ADR-009) |
| Theme | Chart colours read from CSS tokens (`--mute`, `--line`, `--card`, `--green`, `--pri`) at creation; charts recreated on theme change (ADR-009) |
| FR-10 | Code review check: `views/Dashboard.svelte` imports no write function except `putEntry` / `putRecord`, used only in the sample handler |
