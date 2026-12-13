# Proposal: M4 Financial Tracker

## Why

Screen S6 is where money is recorded. Users add, edit, delete and settle entries and loans there, and fixed monthly costs are posted automatically once per month on every device (FRD §7, BRD §5, ADR-012). M2 Dashboard and M5 Reports read `loanState`, `loanTotals` and `upcomingFixed`, and M6 S8 calls `postDue`. That is why M4 comes next after M7 and M3 (Development-Plan index).

## What Changes

- New pure domain module `src/domain/entries.ts`. It covers entry ids, year/month helpers, categories by kind, validation, building and editing entries (including a year move), loan state, totals and lists, month totals, day groups and filters.
- New domain module `src/domain/fixed.ts`. It covers `localToday`, fixed entry ids, post dates, months to check, `dueFixed` and `upcomingFixed`, plus `postDue`, the one sanctioned impure export (D-19). `postDue` writes through `insertIfAbsent`.
- New screen `src/views/Tracker.svelte` (S6) with these parts:
  - month header and Monday-first calendar
  - totals strip (Income, Spent, To receive, To pay)
  - filter row and the month's entry list grouped by day
  - add/edit form, Delete with confirm
  - loan cards with Mark settled, and Net position
  - "Fixed, coming up" card with Manage
- `src/App.svelte` dispatches `#tracker` to the new screen.
- `src/main.ts` triggers `postDue` at three points: after the local DB opens, on the first sync change, and when the page becomes visible on a new local day.
- `src/i18n/dict.ts` gets the missing M4 keys, English-only (D-01).
- Docs:
  - `Docs/LLD/M4-LLD.md` §1, §3.12, §4.4 and §4.6 (D-06, D-21, D-22)
  - Overall LLD §7: `loanState` null, `loanTotals`, `upcomingFixed`, `postDue` default (D-05)
  - `Decisions.md`: Translation backlog and Texts awaiting sign-off

## Capabilities

### New Capabilities
- `financial-tracker`: entry and loan rules, the fixed-cost auto-post (`e-fix-<fixedId>-<YYYY-MM>`, tombstone-aware, current and previous month), and screen S6 with its route and `postDue` triggers.

### Modified Capabilities
- None. The `#tracker` dispatch and the `postDue` triggers are ADDED requirements of `financial-tracker`. The `app-shell` route guard already keeps `#tracker`, and no `app-shell` or `drive-sync` requirement changes.

## Out of scope

- BRD §1.3: bank / UPI / SMS import, bill payments or transfers, native apps, multi-currency, email / push reminders.
- From M4-TDD §2:
  - editing fixed expense definitions (M6 S8)
  - loan reports and "Settled on" in PDF / Excel (M5)
  - rendering the Dashboard To receive / To pay and "Fixed, coming up" widgets (M2)
  - merge, Drive upload and tombstone purge (M7)
  - management of types and categories (M6 S9, S10)
- Admin view of another user's tracker, TRK-08 (superseded by ADR-001).
- Back-fill of fixed entries older than the previous month (OP-M4-8).
- The S8 UI half of TC-M4-112, which is deferred to M6.
- Manual-only checks:
  - the manual halves of TC-M4-201 and TC-M4-206 (real phone)
  - TC-M4-202, 203 and 205 (360 px, keyboard / screen reader, ml/de review)
- Translations of new dictionary keys (D-01 backlog).

## Impact

- Code:
  - created: `src/domain/entries.ts`, `src/domain/fixed.ts`, `src/domain/m4.fixture.ts` (test-only), `src/views/Tracker.svelte`
  - modified: `src/App.svelte`, `src/main.ts`, `src/i18n/dict.ts`
- Tests: `src/domain/entries.test.ts`, `src/domain/fixed.test.ts` and `tests/e2e/M4-tracker.spec.ts`. The existing `tests/e2e/seed.ts` is reused. `login.spec.ts`, `M7-shell.spec.ts` and `M3-budget.spec.ts` must stay green.
- No new dependency (`fake-indexeddb` is already present) and no backend (ADR-023). The CSP is unchanged.

## References

- LLD: [Docs/LLD/M4-LLD.md](../../../Docs/LLD/M4-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- HLD states: [Docs/HLD/M4-HLD.md §5](../../../Docs/HLD/M4-HLD.md)
- Test-Spec: [Docs/Test-Spec/M4-Test-Spec.md](../../../Docs/Test-Spec/M4-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md](../../../Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md)
- Plan: [Docs/Development-Plan/M4-Financial-Tracker-Plan.md](../../../Docs/Development-Plan/M4-Financial-Tracker-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m4/01-requirements.md](../../../.paisaflow/m4/01-requirements.md), [.paisaflow/m4/02-architecture.md](../../../.paisaflow/m4/02-architecture.md)
- OP-M4-1…11: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md). ADR-002, ADR-011, ADR-012, ADR-018, ADR-019, ADR-020, ADR-022 and ADR-024 are reached through [Docs/ADR/index.md](../../../Docs/ADR/index.md).
- Traceability: [Docs/Traceability/PaisaFlow-Traceability-Matrix.md](../../../Docs/Traceability/PaisaFlow-Traceability-Matrix.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html), view S6 (tracker)
