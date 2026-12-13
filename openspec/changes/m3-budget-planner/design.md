# Design: M3 Budget Planner

## Context

See proposal.md (Why). Detailed design is [Docs/LLD/M3-LLD.md](../../../Docs/LLD/M3-LLD.md); this file records only files, reuse, contracts and decisions. Full analysis: [.paisaflow/m3/01-requirements.md](../../../.paisaflow/m3/01-requirements.md), [.paisaflow/m3/02-architecture.md](../../../.paisaflow/m3/02-architecture.md). M7 is merged (116ee27): `store/local.ts`, `store/sync.ts`, `i18n/*`, `ui/*`, `main.ts` exist. `App.svelte` renders `<Shell {route} {meta}><Placeholder {route}/></Shell>` for every route; there is no `VIEWS` map.

## Goals / Non-Goals

**Goals:** the Overall LLD §7 contracts `budgetFor`, `fixedFor`, `createInitialBudget` with verbatim names; screen S5 per M3-LLD §4; M7 E2E stays green.

**Non-Goals:** fixed-expense editing (M6 S8), auto-posting (M4), default % editing (M6 S9), Dashboard widget (M2), translation of new keys (D-01).

## Files touched (ADR-024 layer layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/budget.ts` | Create (pure L2) | M3 |
| `src/domain/budget.test.ts` | Create (Vitest, node env, fixed dates) | M3 |
| `src/views/Budget.svelte` | Create (S5; props `{ route, meta }` like `Shell`) | M3 |
| `src/App.svelte` | Modify: if `route.split('?')[0] === '#budget'` render `<Budget {route} {meta}/>`, else `Placeholder` | M7 file, M3 branch (D-04) |
| `src/i18n/dict.ts` | Modify only if a key is missing (English-only, D-01) | M7 file |
| `tests/e2e/seed.ts` | Create: `gisScript`, `fakeDrive`, `signedIn` moved from `M7-shell.spec.ts`, plus `seed(page, meta, entriesByYear)` (`open('1')` + `applyMerged`) | shared (D-28) |
| `tests/e2e/M7-shell.spec.ts` | Modify: import helpers from `seed.ts`; no behaviour change | M7 |
| `tests/e2e/M3-budget.spec.ts` | Create (clock fixed `2026-12-13T10:00:00`, desktop + mobile projects) | M3 |
| `Docs/LLD/M3-LLD.md` | Modify §1 (component, D-06; extra exports), §3.5 (`categories` param D-15, `perDay` floor), §5 (save failure) | M3 |
| `Docs/Development-Plan/Decisions.md` | Modify only if a new key is added (Translation backlog) | shared |

Not created: `BE/`, `FE/`, `UnitTests/`, `Playwright/`; no backend, no pytest (ADR-023). `Docs/LLD/PaisaFlow-Overall-LLD.md` §7 already matches; edit only on signature drift (D-05).

## Reused code

- `store/local.ts`: types `Meta`, `Budget`, `Category`, `Fixed`, `Entry` (not redeclared; `Category.kind/grp/pct` optional, use `?? 0`); `getMeta`, `putRecord`, `entriesBetween(ym+'-01', ym+'-31')`; E2E only `open`, `applyMerged`, `outboxFiles`.
- `store/sync.ts`: `mergeFile` (TC-M3-107 test only).
- `i18n/translate.ts`: `t`, `money`, `ymLabel`. `ui/ui.ts`: `toast`. `ui/Pill.svelte` (Paid/Upcoming), `ui/EmptyState.svelte`.
- `main.ts`: `go('#settings/fixed')`; `guard` already keeps `#budget?ready=1`; `onChange` already defers sync re-render while an input has focus.
- Mockup `VIEWS.budget` markup, classes and copy.
- Existing dictionary keys (see 02-architecture §2), composed for templated text.

## Contracts

- **Provided (Overall LLD §7):** `budgetFor(meta, entries, ym): Plan`, `fixedFor(meta, ym): Fixed[]` (M2, M5, M6); `createInitialBudget(ym, income, categories): BudgetInput` (M1 S3, caller saves).
- **Extra exports (M3-LLD §1 only):** `budgetId`, `toSalary`, `clampPct`, `weightsFor`, `salaryFor`, `calcBudget(salary, fixed, w, categories)`, `pctOfSalary`, `daysInMonth`, `perDay`, `spentByCat`, `fixedStatus`; types `Plan`, `BudgetInput`. Signatures in plan Tasks 1–5.
- **Consumed (M7, all on `main`):** listed under Reused code. `dLabel`, `LANGS`, `confirmDialog`, `syncChip` are not needed.

## Decisions

- **ADRs applied:** ADR-010 (one plan per month, salary chain, whole-rupee limits, fixed first, unsaved never written), ADR-018 (filter `deleted !== true` on every list; merge is M7's), ADR-019 (`t()` keyed by English), ADR-020 (`{value}` only, no `{@html}`, no new origin), ADR-021 (hash navigation only), ADR-022 (test locations), ADR-024 (Svelte 5 runes, strict TS; component replaces `renderBudget`, D-06). Overall LLD §3 L1–L6.
- **OP-M3-1** limit includes the category's fixed cost; **OP-M3-2** latest earlier plan; **OP-M3-3** Needs/Wants exclude fixed categories; **OP-M3-4** rounding gap accepted. LLD wins over mockup for card amount and spent (G6).
- **`calcBudget` 4th param `categories`** (D-15) to group needs/wants/savings.
- **`perDay = Math.floor`** (Test-Spec TC-M3-002; a safe-to-spend figure should not overstate).
- **Route branch, not `VIEWS` map**: the plan's "one line in `VIEWS`" does not match M7's `App.svelte`.
- **`putRecord` typing:** call-site spread `{ ...rec, updatedAt: 0, deviceId: '', deleted: false }` (M7 `stamp()` overwrites them); `createInitialBudget` keeps returning `BudgetInput` so TC-M3-021 `toEqual` holds.
- **Save failure** (overrides plan Task 8 "let M7's error toast show"): M7-LLD §6.8 throws to the view and M7 has no such toast, so `Budget.svelte` catches, keeps the draft and toasts "Couldn't save. Try again." (D-30); M3-LLD §5 fixed in the same task.
- **i18n composition** (overrides plan's `{var}` keys and 01-requirements G11): compose from existing fragment keys, e.g. `t('Budget plan saved for') + ' ' + ymLabel(ym)`, `` `${t('Flexible split adds up to')} ${n}% — ${t('make it 100%')}` ``, `` `${money(x)} ${t('over')} · ${t('spent')} ${money(y)}` ``. Same English output, other five languages keep working, no new keys.
- **Split warning text** "Flexible split adds up to {n}% — make it 100%" (D-16, sign-off pending, non-blocking per D-02).
- **Invalid salary** treated as 0, normalised on blur, decimals truncated (LLD §5, D-17) over QA N07 "Not accepted".
- **Ready card dismissal** is a module-level flag in `<script module>`, kept until reload, no `sessionStorage` (D-18).
- **E2E harness** `tests/e2e/seed.ts` (D-28) over the plan's local helper; seeds M7's fully onboarded profile (`job`, `phone`, `monthlyIncome > 0`, `onboardedAt`); fake Drive starts empty so the first pull is a no-op merge.

## Risks / Trade-offs

- **Draft clobbering:** `App.svelte` re-renders on every `change`, including background sync. The draft (`ym`, `salaryText`, `w`) is rebuilt only on month change and after Save/Reset succeeds — never `$derived` from `meta`, never rebuilt by a `$effect` on `meta`. Read-only parts (fixed list, spent, badge) follow `meta`.
- Language or theme change re-mounts the view (`{#key look}`), losing unsaved edits; accepted, untested.
- `<h1 tabindex="-1">` needed because `main.ts` focuses `main h1` on route change.
- The 450 ms debounce timer is cleared in `$effect` cleanup so it never fires after navigation.
- A fixed category that also has a weight: its flex share is excluded from Needs/Wants, so the bar may fall short of salary (G15, LLD as written).
- QA gap: no P/N case for BUD-04 bar, BUD-05 UI, BUD-07, "Got it", Manage link (G16); E2E tests cover them, QA rows may be added later.
