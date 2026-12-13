# Design: M6 Settings

## Context

See proposal.md (Why). The detailed design is [Docs/LLD/M6-LLD.md](../../../Docs/LLD/M6-LLD.md); this file records only the files touched, the reused code, the contracts and the decisions. The full analysis is in [.paisaflow/m6/01-requirements.md](../../../.paisaflow/m6/01-requirements.md) and [.paisaflow/m6/02-architecture.md](../../../.paisaflow/m6/02-architecture.md).

Current state at 75a00a4 (M7, M3, M4 merged):
- `App.svelte` is an `{#if}` chain on `base` (`#budget`, `#tracker`); every `#settings/*` route renders `Placeholder`. `ROUTES` and Shell `SETNAV` already list the five settings routes.
- `auth/google.ts` has `ensureToken` (resolves `string | null`, never rejects) and `signOut`, but no `revoke`.
- `sync.ts` `stop()` returns `void` and ignores the single-flight `running` promise.
- `local.ts` writes meta (`writeMeta`) and entries (`writeEntries`) in separate transactions; there is no combined write.
- `Tracker.svelte` renders `t('Uncategorised')` inline (D-27).

## Goals / Non-Goals

**Goals:**
- Provide the Overall LLD §7 contracts `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta`, `catLabel`, `buildSampleData`, `deleteMyData`, plus `revoke()`.
- Build S8–S12 as M6-LLD §5 describes, with every rule in the two pure domain modules.
- Keep the login, M7, M3 and M4 suites green.

**Non-Goals:**
- Building S2 edit mode (M1), the sidebar group (M7), or Reports (M5).
- Translating new keys (D-01).
- Re-seeding existing accounts (ADR-015: seeds are written only at onboarding).

## Files touched (ADR-024 layer layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/settings.ts` | Create (pure L2): seeds, `BEHAV`, `CURRENCIES`, `validateFixed(form, categories)`, `validateCategory`, `validateType`, `splitTotal`, `canDeleteType`, `catLabel`, `cascadeType`, `cascadeCategory`, `buildSampleData`, form types, `Result<R>` | M6 |
| `src/domain/settings.test.ts` | Create (Vitest, node env, clock 2026-12-13) | M6 |
| `src/domain/backup.ts` | Create: `buildBackup`, `backupFileName`, `parseBackup`, `restoreBackup(data, local, sync)`, `deleteMyData(deps)`, `DRIVE_FAIL` (I/O injected) | M6 |
| `src/domain/backup.test.ts`, `src/domain/backup.restore.test.ts` | Create (restore test uses `fake-indexeddb/auto` with real `local.ts` / `sync.ts`) | M6 |
| `src/auth/google.ts`, `src/auth/gis.d.ts`, `src/auth/google.test.ts` | Modify: add `revoke()` + GIS `revoke(token, done)`; drop `revoke` from the `shortcut:` comment | M1 file (D-04) |
| `src/store/sync.ts`, `src/store/sync.test.ts` | Modify: `stop()` awaitable (C4) | M7 file (D-04) |
| `src/store/local.ts`, `src/store/local.test.ts` | Modify: one batched meta + entries write (G3) | M7 file (D-04) |
| `src/views/settings/Fixed.svelte`, `Categories.svelte`, `Types.svelte`, `Prefs.svelte`, `Lang.svelte` | Create: S8–S12, props `{ route, meta }` like `Budget.svelte` | M6 |
| `src/views/Tracker.svelte` | Modify: `catLabel` replaces inline "Uncategorised" (D-27) | M4 file |
| `src/App.svelte` | Modify: five `{:else if base === '#settings/…'}` branches (C2) | M7 file (D-04) |
| `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts` | Modify / Create: new keys only, English-only (D-01, C5) | M7 file |
| `tests/e2e/seed.ts` | Modify: GIS `revoke` recorder; `fakeDrive` shareable across pages; optional Drive-only year files (C1, D-28) | shared |
| `tests/e2e/M6-lang.spec.ts`, `M6-fixed.spec.ts`, `M6-categories.spec.ts`, `M6-types.spec.ts`, `M6-prefs.spec.ts`, `M6-backup.spec.ts`, `M6-delete.spec.ts` | Create | M6 |
| `Docs/LLD/M6-LLD.md` | Modify §1 (Svelte components, D-06), §3.2 (`validateFixed(form, categories)`), §4.5 (`stop()` awaited), §5.2 / §6 (batched write) | M6 |
| `Docs/LLD/PaisaFlow-Overall-LLD.md` | Modify §6 / §10 (`.svelte`), §7 (`catLabel`, `buildSampleData`, `revoke()`, `ensureToken` resolves `null`, `stop()` promise, `removeAll({interactive?})`) (D-05) | shared |
| `Docs/Development-Plan/Decisions.md` | Modify: Translation backlog (D-01) and Texts awaiting sign-off (D-02) | shared |

Not created: `tests/e2e/m6-harness.ts` (C1), `BE/`, `FE/`, `UnitTests/`, `Playwright/`, any backend or pytest (ADR-023).

## Reused code

- **Types** (`local.ts`): `Rec`, `Entry`, `TypeRec`, `Category`, `Fixed`, `Meta`, `Prefs`, `Profile`, `MetaList`; `Kind` from `entries.ts`. No redeclaration.
- **Domain**: `budget.ts` `isLive`, `budgetFor`, `fixedFor`, `pctOfSalary` (wrapped in `Math.round`); not `clampPct` (it truncates, LLD §3.3 rounds). `entries.ts` `isRealDate`, `newEntryId`, `ymOf`, `yearOf`, `normaliseStatus`. `fixed.ts` `postDue`, `localToday`, `pad`.
- **Store**: `putRecord` (tombstone = `{ ...rec, deleted: true }`), `putEntry`, `putPrefs`, `knownYears`, `entriesInYear`, `fileSnapshot`, `applyMerged`, `queue`, `getEntry`, `getDevice().lastSync`, `destroy`, `clearBootSub`; `sync.ts` `ensureYears`, `mergeFile`, `mergeOne`, `canon`, `now`, `status`, `on('status')`, `chipText`, `start`, `removeAll`.
- **i18n / UI**: `setLang` (already writes prefs + boot, sets `<html lang>`, re-renders, toasts "Language changed"), `setTheme`, `money` (reads `prefs.currency`), `relTime`, `dLabel`, `LANGS`; `toast`, `confirmDialog`, `ic()` (only allowed `{@html}`); components `EmptyState`, `Pill`, `SyncChip`, `ConfirmDialog` (D-13).
- **Shell**: `Shell.svelte` already reads `prefs.miniSidebar`; `main.ts` `go`, `onRender`.
- **Constants**: `config.ts` `META_FILE`, `entriesFile`, `yearOfFile`, `SEED_IDS`.
- **E2E**: `tests/e2e/seed.ts` `gisScript`, `fakeDrive`, `signedIn`, `seed`, `ONBOARDED_PROFILE`.

## Contracts

- **Provided (Overall LLD §7):** `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta()` (deep copies; ids equal `SEED_IDS`); `catLabel(catId, categories)`; `buildSampleData(today, categories)`; `deleteMyData(deps) → { ok: true } | { ok: false, step: 'token'|'drive'|'local', msg }`; `revoke(): Promise<void>` in `auth/google.ts`.
- **Changed M7 contracts:** `sync.stop(): Promise<void>` (resolves after the in-flight run settles; existing callers ignore the value); new batched write in `local.ts` taking meta records per list plus entries, stamped and queued in one `readwrite` transaction.
- **Plan signature changes (D-05):** `validateFixed(form, categories)`; `canDeleteType` returns `{ ok: false, msg, vars }` and the view shows `t(msg, vars)`.

## Decisions

Where a decision below differs from the plan text, follow this design (tasks.md says so).

1. **Atomic cascade (G3).** LLD §5.2 / §6 require "no partial cascade (one transaction)", but the plan's Tasks 10–11 use separate `putRecord` / `putEntry` calls and M7 has no combined write. Module LLD wins: add one small batched write to `local.ts` (same `stamp`, `queueIn`, emit as `writeMeta` / `writeEntries`) and use it for category and type saves. Alternative (separate calls) rejected: a failure mid-way leaves categories with a new `kind` and entries with the old.
2. **`stop()` waits (C4).** ADR-017 step 3 "wait for upload in flight". `stop()` clears `again` and returns `running ?? Promise.resolve()` with errors swallowed; the `while (again.size)` loop checks `started`. Without it a PATCH in flight can re-create a Drive file after `removeAll` lists.
3. **Delete success signs out (C3).** `main.ts` guard routes to `#login` only when boot `sub` and `authState().user` are both null. The success tail calls `signOut()` before `go('#login')`, else the user lands on `#welcome`. Asserted in Vitest or E2E.
4. **Delete order.** `ensureToken({interactive:true})` started before any await → `stop` → `removeAll` → `destroy` → `clearBootSub` → `revoke` (errors ignored). LLD order beats ADR-017's 6/7 swap (plan Global Constraints). A `null` token is a token failure (RF1, G2).
5. **Own Delete dialog (C6, C7).** `confirmDialog` closes on confirm, so the dialog is a native `<dialog>` reusing `ConfirmDialog.svelte` markup, focus trap and Esc. Label reuses key `'Type {word} to confirm'` with `word: 'DELETE'`. Try again repeats only `destroy(sub)`, then `clearBootSub`, `revoke` with the token kept from step 2, then the success tail; sync stays stopped.
6. **Busy flags (C8).** Back up now, Download, Restore and Confirm each disable until their promise settles; one run per double tap.
7. **Entry count (C9).** `knownYears().reduce((n, y) => n + entriesInYear(y).length, 0)`; no new local export.
8. **Shared E2E harness (C1, D-28).** Extend `seed.ts`; no `m6-harness.ts`. Seed meta via `page.evaluate` importing `seedMeta()`.
9. **`App.svelte` branches (C2).** No `VIEWS` map exists; add `{:else if}` branches.
10. **Dictionary (C5, D-01).** New keys English-only; `dict.m6.test.ts` asserts each M6 key has a row and that mockup-sourced keys keep 6 non-empty strings. Overrides the plan's "6 languages for every key" constraint. "Split total" stays a prefix key: `t('Split total') + ' ' + n + '%'`.
11. **Proposed texts (D-02).** Ship the LLD *(proposed)* texts as written; list them under "Texts awaiting sign-off". Local-delete failure toast "Couldn't save. Try again." (D-30); dateless backup tombstone counted as skipped (D-29).
12. **Docs (C10).** LLD / Overall LLD / Decisions edits land in the plan's final task (Task 15), overriding its "Files: none".

## Risks / Trade-offs

- [Gesture loss after reload: minimal `ensureToken` awaits GIS load before `requestAccessToken`, so the popup may be blocked] → Back up now degrades to the "Tap to back up" chip; Delete stops at `step: 'token'` and deletes nothing. Recorded under manual TC-M6-205 / 207; M1 Task 4 replaces `ensureToken`.
- [Cascade misses years never listed on this device (OP-M6-6)] → `ensureYears(knownYears())` first; accepted; RF2 e2e seeds a completed pull.
- [Another signed-in device re-uploads after Delete my data (OP-M6-10)] → dialog text warns; accepted. Other tabs stop via `versionchange` (OP-M6-16, M7).
- [Restore input is untrusted] → 50 MB cap, non-array lists as `[]`, per-record validation, `sub` check, rendered as text only (ADR-020, RF3).
- [CSP `form-action 'none'`] → every settings form uses `onsubmit` with `preventDefault`.
