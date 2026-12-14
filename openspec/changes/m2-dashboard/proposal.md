# Proposal: M2 Dashboard

## Why

`#dashboard` is where sign-in and onboarding land, and it still shows the placeholder. S4 gives a read-only overview of the chosen period (FRD §5, BRD §3, ADR-009). All the data contracts it needs (M3, M4, M6, M7) are merged.

## What Changes

- New pure domain module `src/domain/dashboard.ts`: filters and periods, KPIs, loans, category rows, trend, budget use, fixed coming up, smart insights, empty-state check, sample data.
- New screen `src/views/Dashboard.svelte` (S4), mounted by `src/App.svelte` at `#dashboard`: filters, KPI tiles, two charts, budget use, loan lists, fixed coming up, insights, empty state with "Load sample data", on-demand loading of older years.
- New shared chart builder `src/ui/chart.ts` (D-42, M5 reuses it) and new dependency `chart.js`, loaded lazily.
- `src/config.ts` gains `ALERT_PCT = 80` and `TREND_MAX_DAYS = 400`.
- Docs in the same change: M2-LLD and Overall LLD §7 corrections, Translation backlog (see design.md).

## Capabilities

### New Capabilities
- `dashboard`: screen S4, its figures, filters, charts, lists, insights, older-year loading and sample data.

### Modified Capabilities
- None. The `#dashboard` route is an ADDED requirement of `dashboard`; `app-shell` routing is unchanged.

## Out of scope

- DSH-02: Admin user filter, "Everyone" view, Admin view (superseded, ADR-001).
- Any add, edit, delete or mark-settled of entries, fixed costs or budgets on S4 (FR-10).
- Budget maths (M3) and Drive year-file download (M7); M2 only calls them.
- Mockup extras: Balance hero, budget ring, "Safe to spend / day", "Recent entries" (OP-M2-4), the six-month trend in Month view (OP-M2-1), the fixed-cost `skip` list (OP-M2-12).
- Translation of new dictionary keys into ml/hi/kn/ta/de (D-01 backlog).
- Manual-only checks TC-M2-201…204.

## Impact

- Code: `src/domain/dashboard.ts`, `src/views/Dashboard.svelte`, `src/ui/chart.ts`, `src/App.svelte`, `src/config.ts`, `src/i18n/dict.ts`.
- Docs: `Docs/LLD/M2-LLD.md` (incl. §4.4 chart builder and §5 rejected lazy import), `Docs/LLD/PaisaFlow-Overall-LLD.md` §2 (`src/ui/chart.ts` in the source tree) and §7 (incl. the chart builder and `loanTotals` rows), `Docs/Development-Plan/Decisions.md`.
- Dependencies: `chart.js` only (`package.json`, `package-lock.json`).
- Tests: `src/domain/dashboard.test.ts`, `src/views/Dashboard.test.ts`, `tests/e2e/M2-dashboard.spec.ts`; the existing e2e suite must stay green.
- No backend (ADR-023); CSP unchanged.

## References

- LLD: [Docs/LLD/M2-LLD.md](../../../Docs/LLD/M2-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M2-Test-Spec.md](../../../Docs/Test-Spec/M2-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M2-Dashboard-Testcases.md](../../../Docs/Testcase/MD/M2-Dashboard-Testcases.md)
- Plan: [Docs/Development-Plan/M2-Dashboard-Plan.md](../../../Docs/Development-Plan/M2-Dashboard-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m2/01-requirements.md](../../../.paisaflow/m2/01-requirements.md), [.paisaflow/m2/02-architecture.md](../../../.paisaflow/m2/02-architecture.md)
- OP-M2-1…13: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md); ADRs via [Docs/ADR/index.md](../../../Docs/ADR/index.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html)
