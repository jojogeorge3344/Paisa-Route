# M2 Dashboard — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M2 TDD | 1.0 | 13 December 2026 | Draft for development | M2 Dashboard (screen S4) |

## 1. Purpose

Give the user a **read-only overview** of their money for a chosen period: filters, KPI tiles, charts, budget use, loans, fixed costs still to come and short insights (BRD §3, FRD §5). Every number is computed on the device from local IndexedDB data and updates as soon as a filter changes (DSH-09). This document fixes the scope, the requirements covered, the technical decisions and the dependencies of the module. Structure is in *M2-HLD*, functions in *M2-LLD*, tests in *M2-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| S4 Dashboard screen (`#dashboard`): filter bar (View by, Month, From/To, Year, Category chips, Type) | Any add / edit / delete of entries, fixed costs or budgets (FR-10; done in M4, M6, M3) |
| KPI tiles: Income, Spent, Saved + savings rate, To receive, To pay (all-time, count, next due) | User filter, "Everyone" view, Admin view (DSH-02, superseded by ADR-001) |
| Charts with Chart.js: Spending by category (doughnut), Income vs spending (bars + savings line) | Budget maths itself (M3 `domain/budget.js`; M2 only calls `budgetFor`) |
| Budget used by category (Month view), Fixed, coming up, Who owes you / Whom you owe, Smart insights (max 4) | Mark settled on loans (M4 S6) |
| Empty state with **Load sample data** (the only write, DP Q1) | Downloading year files from Drive (M7 `store/sync.js`; M2 only asks for a year) |
| Pure aggregation functions in a new `src/domain/dashboard.js` (ADR-009) | Mockup extras not in FRD §5: Balance hero, budget ring, "Safe to spend / day", "Recent entries" (OP-M2-4) |

## 3. Requirements covered

| ID | Summary | Priority |
|---|---|---|
| DSH-01 | Filters: View by (Month, Date range, Year), Month, From/To, Year, Category multi-select ("All categories"), Type (All / each Type) | Must |
| DSH-02 | Admin user filter — **superseded by ADR-001**, not built | — |
| DSH-03 | KPIs for the period: Income, Spent, Saved (+ savings rate %), To receive, To pay | Must |
| DSH-04 | Charts: Spending by category, Income vs spending, Budget used by category | Must |
| DSH-05 | Receivables / payables summary with pending amounts and counts | Must |
| DSH-06 | Fixed costs coming up this month with link to manage them | Should |
| DSH-07 | Smart insights (up to 4 cards) | Should |
| DSH-08 | Empty state for accounts with no entries | Must |
| DSH-09 | All numbers update immediately on filter change, no page reload | Must |
| FR-10 | No control that creates, edits or deletes data, except "Load sample data" on the empty state | Must |
| FRD §5 | Filter rules and widget formulas | — |
| FRD WF-04 | Loan states Pending / Overdue / Settled (stored status `open` / `settled`, DP §5.4) | — |
| NFR-01 | Filter / chart update ≤ 300 ms for 12 months of data | — |
| DP Q1 | "Load sample data" kept only on the empty state | — |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| All aggregation runs client-side over local IndexedDB data, in pure functions in `src/domain/dashboard.js` (new file, adds to DP §10); the view only renders | **ADR-009** |
| Chart.js charts are destroyed and recreated by canvas id on every render, so theme and language changes always apply | **ADR-009** |
| "Budget used by category" reuses M3 `budgetFor(meta, entries, ym)`; no second budget formula | ADR-010 |
| Dashboard reads local data only; older year files are requested from `store/sync.js`, never from Drive directly | ADR-001, ADR-002 |
| Loan status values follow DP §5.4 (`open` / `settled`); FRD "Pending" = `open` with no due date or due ≥ today; "Overdue" = `open` with due < today | DP §5.4, FRD WF-04 |

## 5. Dependencies

| Depends on | For |
|---|---|
| M7 `store/local.js` | `getMeta()`, `entriesBetween('0000-01-01', '9999-12-31')`, `knownYears()` (years with a local entry or a Drive entries file, from the `device` store), `putEntry(rec)`, `putRecord('fixed', rec)`, `on('change')` to re-render (names per M7-LLD §1) |
| M7 `store/sync.js` | `ensureYears(years)` (DP §6.4 on-demand download; resolves `{ ok, missing, reason }`) |
| M7 `i18n` | `t(key)`, `Intl` month and date names, chart labels translated before chart creation |
| M7 `ui/components.js`, `ui/theme.css` | KPI tile, chips, segmented control, progress bar, toast, empty state; CSS colour tokens read for charts |
| M3 `domain/budget.js` | `budgetFor`, `fixedFor` |
| M4 | Entries, loans and auto-posted fixed entries (`e-fix-<fixedId>-<YYYY-MM>`) |
| M6 | Categories, types and fixed expenses in `meta` |
| Chart.js (CDN or bundled) | Doughnut and bar/line charts (FRD §1.3) |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M2-1 | FRD §5 says the trend is "per day (Month/Range)"; the mockup shows the last 6 months per month in Month view. | Follow FRD: per day in Month and Range. Range longer than 400 days switches to per month (the mockup caps at 400 days). |
| OP-M2-2 | To receive / To pay are all-time, but DP §6.4 loads only the current year (+ previous in January). Open loans in older year files are missing on a new device. | On first dashboard open per session, call `sync.ensureYears` with every known older year in the background; re-render when each arrives. |
| OP-M2-3 | Loan status: FRD "pending", DP §5.4 `open`. | Store and test `open`; show FRD wording. Same point as TRK-05 in M4. |
| OP-M2-4 | Mockup shows a Balance hero, budget ring, "Safe to spend / day" and "Recent entries"; FRD §5 does not list them. | Not built in this release. Confirm with the business owner. |
| OP-M2-5 | Insight texts: FRD gives examples only. Over budget, near limit, fixed %, savings change, owes you and biggest one-off texts come from the mockup; the "Top category" text is new. | Use the texts in M2-LLD §4.3; confirm and translate. |
| OP-M2-6 | Amber "near limit" colour uses `prefs.alert` (80) in the mockup; DP §5.3 prefs has no `alert`. | Constant `ALERT_PCT = 80` in `config.js`; red only above the limit (FRD). |
| OP-M2-7 | Category chips: the mockup lists expense categories only; FRD says "Category multi-select". | Show all live categories (any kind), so Income can be filtered too. |
| OP-M2-8 | "Change vs last month": the mockup compares the last two completed months, whatever the filter. | Follow the mockup (one rule, not filter dependent). |
| OP-M2-9 | Messages for loading an older year and for failure offline are not in the sources. | "Loading <year>…" and "Couldn't load <year> — showing data on this device". Confirm. |
| OP-M2-10 | Toast after sample load: the mockup has "Sample data loaded" (local) and "Sample data loaded into your account" (cloud). | Use "Sample data loaded": data is saved on the device first and uploaded later. |
| OP-M2-11 | `src/domain/dashboard.js` is not in the DP §10 layout. | Added (ADR-009); Overall HLD module table to list it. |
| OP-M2-12 | "Fixed, coming up" exists only in the mockup Tracker, which also uses a `skip` list not in DP §5.3. | Show it on S4 for the current month, without `skip`. |
| OP-M2-13 | Empty state from local data only would offer "Load sample data" on a new device whose real entries are all in older Drive year files. | Not empty while a known year file is not yet loaded (`hasData` with `knownYears`). |
| R-M2-1 | 12 months of a heavy user ≈ 3,000 entries; recompute must stay ≤ 300 ms on a mid-range phone. | One pass per widget over in-memory arrays; date-keyed buckets; no per-day filtering. |
