# Proposal: M3 Budget Planner

## Why

Screen S5 turns a month's salary into a plan: fixed costs come off first, and the flexible money left over is split across categories by percent (FRD §6, BRD §4, ADR-010). M2 Dashboard, M5 Reports and M6 Settings read the month's limits through `budgetFor` / `fixedFor`, and M1 onboarding needs `createInitialBudget`, so M3 is next after M7 (Development-Plan index).

## What Changes

- New pure domain module `src/domain/budget.ts`: budget id, salary fallback chain, live fixed costs, weights, limits, groups, spent, paid/upcoming status, input normalisers.
- New screen `src/views/Budget.svelte` (S5): month picker, salary input (450 ms debounce), hero stats, "Where your salary goes" bar, "Fixed every month" list, "Flexible money split" cards, Save plan, Reset to ₹0, ready card, Manage fixed expenses link.
- `src/App.svelte` dispatches `#budget` (with optional `?ready=1`) to the new screen.
- Shared E2E helper `tests/e2e/seed.ts` (D-28); `tests/e2e/M7-shell.spec.ts` imports its fakes from there.
- Docs: `Docs/LLD/M3-LLD.md` §1 (component and exports, D-06), §3.5 (4th `categories` parameter D-15, `perDay` floor), §5 (save failure handling).

## Capabilities

### New Capabilities
- `budget-planner`: the monthly budget maths (salary, fixed costs, weights, limits, spent) and screen S5 with editing, save, reset and the onboarding ready card.

### Modified Capabilities
- None. The `#budget` route dispatch is an ADDED requirement of `budget-planner`; the `app-shell` guard already keeps `#budget?ready=1`.

## Out of scope

- Editing fixed expenses (M6 S8), auto-posting fixed entries (M4), editing category default % (M6 S9), Dashboard "Budget used by category" widget (M2), Drive upload and merge (M7) — M3-TDD §2.
- Onboarding half of TC-M3-105 (M1 / E2E-01) and S8 half of TC-M3-108 (M6 / E2E-04).
- BRD §1.3: bank / UPI / SMS import, bill payments, native apps, multi-currency, email / push reminders.
- Superseded: AUTH-06 roles, CAT-04 Admin config, per-user server storage (ADR-001).
- Manual-only checks TC-M3-201…205 (phone lag, 360 px, languages, keyboard, dark contrast).
- Translation of any new dictionary key into ml/hi/kn/ta/de (D-01 backlog).

## Impact

- Code: `src/domain/budget.ts`, `src/views/Budget.svelte`, `src/App.svelte`; `src/i18n/dict.ts` only if a key is missing.
- Tests: `src/domain/budget.test.ts`, `tests/e2e/M3-budget.spec.ts`, `tests/e2e/seed.ts`, `tests/e2e/M7-shell.spec.ts` (refactor only, must stay green); `tests/e2e/login.spec.ts` unchanged.
- No new dependency; no backend (ADR-023); CSP unchanged.

## References

- LLD: [Docs/LLD/M3-LLD.md](../../../Docs/LLD/M3-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M3-Test-Spec.md](../../../Docs/Test-Spec/M3-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M3-Budget-Planner-Testcases.md](../../../Docs/Testcase/MD/M3-Budget-Planner-Testcases.md)
- Plan: [Docs/Development-Plan/M3-Budget-Planner-Plan.md](../../../Docs/Development-Plan/M3-Budget-Planner-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m3/01-requirements.md](../../../.paisaflow/m3/01-requirements.md), [.paisaflow/m3/02-architecture.md](../../../.paisaflow/m3/02-architecture.md)
- OP-M3-1…4: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md); ADR-010, ADR-018, ADR-019, ADR-020, ADR-022, ADR-024 via [Docs/ADR/index.md](../../../Docs/ADR/index.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html) `VIEWS.budget`
