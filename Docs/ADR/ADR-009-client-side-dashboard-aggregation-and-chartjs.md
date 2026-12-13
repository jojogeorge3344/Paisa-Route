# ADR-009: Client-side dashboard aggregation in pure functions, Chart.js charts recreated on theme and language change

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M2 Dashboard |
| Sources | FRD §5, §1.3, FR-10, NFR-01; BRD DSH-01…09; DP §3, §5.5, §6.4, §8 (S4 "Reads local data only"), §10; Design/PaisaFlow-mockup.html (`dashData`, `rangeOf`, `VIEWS.dashboard`, `AFTER.dashboard`, `chart`, `themeCharts`) |

## Context

- There is no server (ADR-001); all entries for the loaded years are in IndexedDB on the device (ADR-002). S4 "reads local data only" (DP §8).
- Every number must update at once when a filter changes, within 300 ms for 12 months of data (DSH-09, NFR-01). A heavy year is about 3,000 entries (DP §5.6).
- The FRD formulas (KPIs, doughnut, trend, budget use, loans, insights) must be unit-testable without a browser (DP §15.1).
- The mockup computes everything inside the view and draws with Chart.js. It destroys and recreates each chart by canvas id, and sets Chart.js default colours from CSS tokens. A chart created in light theme or English keeps its old colours and labels until it is rebuilt.
- DP §10 lists no domain file for the dashboard.

## Decision

1. All dashboard figures are computed on the device from `store/local.ts` data. No pre-computed totals are stored or synced.
2. The maths lives in a new pure module **`src/domain/dashboard.ts`** (no DOM, no storage, `today` passed in). This adds to the DP §10 layout. `views/Dashboard.svelte` only loads data, calls these functions and renders.
3. The view reads `meta` and all local entries once per route visit and on each local change event. A filter change recomputes from memory, with one pass per widget and date-keyed buckets.
4. "Budget used by category" calls M3 `budgetFor(meta, entries, ym)`; the dashboard has no budget formula of its own.
5. Charts use **Chart.js**, held in a registry keyed by canvas id. Every render calls `destroy()` on the old instance and then `new Chart(...)`. Before creation the view sets `Chart.defaults.color` and `borderColor` from the current CSS tokens and passes labels through `t()`. Charts are also destroyed on route leave, theme change and language change. A chart is never changed in place.
6. When the period needs an entries year that is not on the device, the view asks `store/sync.ts` (`ensureYears`) and re-renders after the change event. The dashboard never calls Drive.

## Consequences

- Works fully offline; no server cost; data never leaves the device for reporting.
- Formulas are tested in Node with plain arrays.
- Theme and language switches always show correct colours and text, at the cost of a full chart rebuild (two charts, a few ms).
- Memory holds all loaded entries (≈ 600 KB per heavy year), which is acceptable on phones.
- Year and range views over older years are slower the first time, while the year file downloads.
- The Overall HLD module table should list `domain/dashboard.ts` (OP-M2-11).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Maths inside `views/Dashboard.svelte`, as in the mockup | Not testable without a DOM; mixes rendering with formulas. |
| Store monthly totals in `meta` and sync them | Duplicate data that can drift from entries; merge conflicts; not needed for ≤ 3,000 entries a year. |
| Update charts in place (`chart.data = …; chart.update()`) | Does not pick up new theme colours or translated labels without extra code; two code paths. |
| Query IndexedDB on every filter change | Async round trips add latency; the data set fits in memory. |
| Another chart library or hand-drawn SVG | Chart.js is already in the mockup and named in FRD §1.3. |
