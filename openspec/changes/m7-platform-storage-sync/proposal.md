# Proposal: M7 Platform, Storage & Sync

## Why

Every PaisaFlow screen (M1–M6) needs a local-first platform underneath it: a per-account IndexedDB store, Drive `appDataFolder` sync with record-level merge, i18n, theme and shared components, a guarded hash router with the app shell, and the PWA files. Today `src/` has only the phase-1 login, so no module screen can be built until M7 lands (Development-Plan index: M7 is first).

## What Changes

- `src/config.ts` gains the shared constants (`META_FILE`, `entriesFile`, `SCHEMA`, `DEBOUNCE_MS`, `PULL_MS`, `BACKOFF_MS`, `TOMBSTONE_TTL_MS`, `SEED_IDS`).
- New `src/store/local.ts` (only writer: stamp → transaction → outbox → `change`), `store/drive.ts` (five Drive REST v3 calls), `store/sync.ts` (LWW merge, purge, `syncFile`, scheduling, back-off, `restore`, `ensureYears`, `removeAll`, chip text).
- New `src/i18n/` (six-language dictionary, `t()`, `Intl` month/weekday names, `money`, `relTime`).
- New `src/ui/ui.ts` helpers and shared Svelte components (Toast, ConfirmDialog, SyncChip, EmptyState, Pill, StepIndicator, Shell, Placeholder); `theme.css` tokens from the mockup.
- `src/main.ts` / `App.svelte`: boot from local data, route guard, render, sidebar and drawer.
- Minimal M1 bridge: `ensureToken`, `invalidateToken` (`auth/google.ts`) and `onboardingStep` (`domain/onboarding.ts`), marked `shortcut:` for M1 to complete (D-04, D-12).
- `public/sw.js`, `public/manifest.webmanifest`, icons; `index.html` gains the manifest link only (CSP unchanged).
- Dev dependencies `fake-indexeddb` (ADR-022) and `jsdom` (D-03).

## Capabilities

### New Capabilities
- `local-store`: per-account IndexedDB database, boot pointer, stamped writes, tombstones, outbox and the read API other modules use.
- `drive-sync`: record-level merge, Drive file sync, error mapping, back-off, triggers, restore, `ensureYears`, `removeAll` and the status chip text.
- `i18n`: six-language translation, fallbacks, non-translated content, date and money formatting.
- `app-shell`: boot, route guard, shell (sidebar, drawer, sync chip), theme, shared components, escaping and token handling.
- `pwa`: service worker, web manifest, icons and the Content Security Policy.

### Modified Capabilities
- None (no specs exist yet).

## Out of scope

- Login and onboarding screens S1–S3 and the full GIS token client (M1); M7 adds only the minimal bridge.
- Screen content of S4–S12 (M2–M6); unbuilt routes use `Placeholder`.
- Backup card, Download a copy, Restore from file and Delete my data UI (M6).
- Translation of new dictionary keys into ml/hi/kn/ta/de (D-01 Translation backlog).
- `privacy.html`, `delete-account.html`, `assetlinks.json`, TWA build, `_headers`, `vercel.json` (ADR-021, phase 7).
- Chart.js re-theming (M2, D-42); real-time collaboration (DP §2.2).
- Superseded FRD items: FR-01, FR-02, RLS, S11 Users & roles (ADR-001).

## Impact

- Code: `src/config.ts`, `src/store/*`, `src/i18n/*`, `src/ui/*`, `src/main.ts`, `src/App.svelte`, `src/auth/google.ts`, `src/domain/onboarding.ts`, `public/*`, `scripts/make-icons.mjs`, `vite.config.ts`, `index.html`, `package.json`.
- Tests: `src/**/<file>.test.ts`, `src/store/sync.int.test.ts`, `tests/e2e/M7-shell.spec.ts`; `tests/e2e/login.spec.ts` must stay green unchanged.
- Docs: `Docs/LLD/M7-LLD.md` §1 export list (Task 14), `Docs/Development-Plan/Decisions.md` Translation backlog.
- No backend work (ADR-023).

## References

- LLD: [Docs/LLD/M7-LLD.md](../../../Docs/LLD/M7-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M7-Test-Spec.md](../../../Docs/Test-Spec/M7-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M7-Platform-Storage-Sync-Testcases.md](../../../Docs/Testcase/MD/M7-Platform-Storage-Sync-Testcases.md)
- Plan: [Docs/Development-Plan/M7-Platform-Storage-Sync-Plan.md](../../../Docs/Development-Plan/M7-Platform-Storage-Sync-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m7/01-requirements.md](../../../.paisaflow/m7/01-requirements.md), [.paisaflow/m7/02-architecture.md](../../../.paisaflow/m7/02-architecture.md)
- OP-M7-1…13: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md)
