# Proposal: M6 Settings

## Why

Settings S8–S12 are where the user shapes their own lists and data: fixed monthly costs, categories, types, preferences, backup / restore, Delete my data and language (FRD §9, DP §8, ADR-015/016/017). M1 needs the seed lists for a new account, every module needs `catLabel` for deleted categories, and S6 "Manage" already links to `#settings/fixed`. M7, M3 and M4 are merged, so every dependency M6 consumes exists except `revoke()` (added here) (Development-Plan index).

## What Changes

- New pure domain module `src/domain/settings.ts`: seed types and categories (fixed ids, ADR-015), `BEHAV`, `CURRENCIES`, validators for fixed / category / type, split total, type delete guard, `catLabel`, cascades for type and category edits, sample data.
- New domain module `src/domain/backup.ts`: backup file build / name / parse, restore by merge (no restamp), and the Delete my data runner with injected `local` / `sync` / `auth` (ADR-017 order).
- New screens `src/views/settings/Fixed.svelte` (S8), `Categories.svelte` (S9), `Types.svelte` (S10), `Prefs.svelte` (S11: profile, theme, currency, compact sidebar, sample data, Backup card, Delete my data dialog), `Lang.svelte` (S12).
- `src/App.svelte` dispatches the five `#settings/*` routes.
- `src/auth/google.ts` gains `revoke()` (M1-LLD §3.1, used only by Delete my data).
- `src/store/sync.ts` `stop()` waits for the in-flight run (ADR-017 step 3).
- `src/store/local.ts` gains one batched write so a category / type save and its entry cascade land in one transaction (M6-LLD §5.2, §6).
- `src/views/Tracker.svelte` uses `catLabel` instead of the inline "Uncategorised" (D-27).
- `src/i18n/dict.ts` gets the missing M6 keys, English-only (D-01).
- Docs: `Docs/LLD/M6-LLD.md` §1, §3.2, §4.5; Overall LLD §6, §7, §10; `Decisions.md` Translation backlog and Texts awaiting sign-off (D-02, D-05, D-06).

## Capabilities

### New Capabilities
- `settings`: seed lists, fixed monthly expenses (S8), categories (S9), types (S10), preferences with sample data, backup / restore and Delete my data (S11), language (S12), and the `#settings/*` routes.

### Modified Capabilities
- `drive-sync`: ADDED requirement that stopping sync waits for an upload in flight and a stopped sync does not start another pass.
- `local-store`: ADDED requirement for one atomic write of meta records plus entries.

## Out of scope

- Superseded by ADR-001 / ADR-015: FRD S11 Users & roles, USR-01…03, CAT-04, TYP-04, FR-01 (RLS), FR-02, WF-06 step 4, "Role updated".
- Mockup extras (OP-M6-8): theme "Match device", "Budget alert at %".
- BRD §1.3: multi-currency conversion (the symbol is display only), bank / UPI / SMS import, bill payments, native apps, email / push reminders.
- Owned by other modules (M6-TDD §2): auto-posting fixed entries (M4 `postDue`; M6 only triggers it), budget maths (M3), S2 Your details form (M1), first meta at onboarding (M1), sync engine and status chip (M7), Sign out (M1).
- Reports half of TC-M6-106 (asserted when M5 lands).
- Manual cases TC-M6-201…207 (sidebar group, S2 edit, 360 px, keyboard, Android TWA picker, translation quality, real Drive Manage apps).
- Translations of new keys (D-01 backlog); deriving `kind` at read time (OP-M6-6 long-term).

## Impact

- Code created: `src/domain/settings.ts`, `src/domain/backup.ts`, `src/views/settings/{Fixed,Categories,Types,Prefs,Lang}.svelte`.
- Code modified: `src/App.svelte`, `src/auth/google.ts`, `src/auth/gis.d.ts`, `src/store/sync.ts`, `src/store/local.ts`, `src/views/Tracker.svelte`, `src/i18n/dict.ts`.
- Tests: `src/domain/settings.test.ts`, `src/domain/backup.test.ts`, `src/domain/backup.restore.test.ts`, `src/auth/google.test.ts`, `src/store/sync.test.ts`, `src/store/local.test.ts`, `src/i18n/dict.m6.test.ts`, `tests/e2e/M6-{lang,fixed,categories,types,prefs,backup,delete}.spec.ts`; `tests/e2e/seed.ts` extended (D-28). Existing suites (login, M7, M3, M4) stay green.
- No new dependency, no backend (ADR-023), CSP unchanged.

## References

- LLD: [Docs/LLD/M6-LLD.md](../../../Docs/LLD/M6-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M6-Test-Spec.md](../../../Docs/Test-Spec/M6-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M6-Settings-Testcases.md](../../../Docs/Testcase/MD/M6-Settings-Testcases.md)
- Plan: [Docs/Development-Plan/M6-Settings-Plan.md](../../../Docs/Development-Plan/M6-Settings-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m6/01-requirements.md](../../../.paisaflow/m6/01-requirements.md), [.paisaflow/m6/02-architecture.md](../../../.paisaflow/m6/02-architecture.md)
- OP-M6-1…16: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md). ADR-006, 012, 015, 016, 017, 018, 019, 020, 022, 024 via [Docs/ADR/index.md](../../../Docs/ADR/index.md).
- Traceability: [Docs/Traceability/PaisaFlow-Traceability-Matrix.md](../../../Docs/Traceability/PaisaFlow-Traceability-Matrix.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html), settings views
