# Tasks

There is one task group per plan task, in the same order. The steps for each (failing test, implement, pass, commit) are in [M6-Settings-Plan.md](../../../Docs/Development-Plan/M6-Settings-Plan.md); they are not copied here. Where a design.md Decision overrides the plan text, follow design.md. Those overrides are: the atomic cascade write in `local.ts` (G3); awaitable `sync.stop()` (C4); `signOut()` before `go('#login')` (C3); extending `tests/e2e/seed.ts` instead of `m6-harness.ts` (C1); `{:else if}` branches in `App.svelte` instead of a `VIEWS` map (C2); English-only keys and the reworked dict test (C5, D-01); the `'Type {word} to confirm'` key (C6); Try again (C7); busy flags (C8); entry count via `knownYears` (C9); and the doc updates in the final task (C10). Every Vitest and Playwright title carries the ids listed for it.

## 1. Seeds, constants, split total, category label (plan Task 1)

- [x] 1.1 Create `src/domain/settings.ts` with `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta` (`structuredClone`), `BEHAV`, `CURRENCIES`, `splitTotal`, `catLabel`, typed against `local.ts` / `entries.ts` types (no redeclaration). Replace the inline `t('Uncategorised')` in `src/views/Tracker.svelte` with `catLabel` (D-27).
  - Test: `src/domain/settings.test.ts` (whole §2.2 table, `SEED_IDS` equality). Verify: `npx vitest run src/domain/settings.test.ts` and `npx playwright test tests/e2e/M4-tracker.spec.ts` pass.
  - Covers "Seed types and categories", "Split total", "Category label"; TC-M6-001, 002, 011; CAT-02, CAT-03, CAT-05, TYP-03; OP-M6-1, OP-M6-2.

## 2. Fixed expense validator (plan Task 2)

- [x] 2.1 Add `FixedForm`, `Result<R>` and `validateFixed(form, categories)` to `src/domain/settings.ts`; update the `Docs/LLD/M6-LLD.md` §3.2 heading to the new signature.
  - Test: `src/domain/settings.test.ts`. Verify: `npx vitest run src/domain/settings.test.ts` passes.
  - Covers "Fixed expense validation"; TC-M6-003, 004, 005; QA TC-M6-N01, N02, P03; FIX-01; OP-M6-4.

## 3. Category and type validators, type delete guard (plan Task 3)

- [x] 3.1 Add `CategoryForm`, `TypeForm`, `validateCategory`, `validateType`, `canDeleteType` (returns key + `vars`) to `src/domain/settings.ts`, sharing one live-duplicate check; split % clamp uses `Math.round` (not `clampPct`).
  - Test: `src/domain/settings.test.ts`. Verify: `npx vitest run src/domain/settings.test.ts` passes.
  - Covers "Category form and validation", "Type form and validation", "Delete type"; TC-M6-006…010; QA TC-M6-N04, P06, N05, N06, N07, N08; CAT-01, TYP-01, TYP-02; OP-M6-3, OP-M6-5.

## 4. Cascades and seed merge behaviour (plan Task 4)

- [x] 4.1 Add `cascadeType` and `cascadeCategory` to `src/domain/settings.ts` (changed records only, new objects, loan kinds with no status → `'open'` via `normaliseStatus`); pin seed merge behaviour against the real `mergeOne` / `mergeFile`.
  - Test: `src/domain/settings.test.ts`. Verify: `npx vitest run src/domain/settings.test.ts` passes.
  - Covers "Add and save category" (cascade), "Add and save type" (cascade), "Seed merge behaviour"; TC-M6-012, 013, 014, 108, 109; ADR-015, ADR-018.

## 5. Backup file: build, name, parse (plan Task 5)

- [x] 5.1 Create `src/domain/backup.ts` with `BackupData`, `buildBackup`, `backupFileName`, `parseBackup` (non-array lists → `[]`, `isRealDate`, dateless tombstone skipped per D-29).
  - Test: `src/domain/backup.test.ts`. Verify: `npx vitest run src/domain/backup.test.ts` passes.
  - Covers "Download backup" (round trip), "Restore file checks"; TC-M6-015, 016, 017, 018; QA TC-M6-N09, N10; ADR-016; OP-M6-12; Review Focus 3.

## 6. Restore from file (plan Task 6)

- [x] 6.1 Add `restoreBackup(data, local, sync)` to `src/domain/backup.ts`: `mergeFile` + `applyMerged` + `queue` per won file, no restamp, idempotent, never queues a non-year file name.
  - Test: `src/domain/backup.restore.test.ts` (`fake-indexeddb/auto`, real `store/local.ts` / `store/sync.ts`). Verify: `npx vitest run src/domain/backup.restore.test.ts` passes.
  - Covers "Restore by merge"; TC-M6-112; QA TC-M6-P10; ADR-016, ADR-018; Review Focus 5.

## 7. revoke() and Delete my data runner (plan Task 7)

- [x] 7.1 Precondition: `ensureToken` exists in `src/auth/google.ts`. Add `revoke()` to `src/auth/google.ts` and `revoke(token, done)` to `src/auth/gis.d.ts`; drop `revoke` from the `shortcut:` comment.
  - Test: `src/auth/google.test.ts`. Verify: `npx vitest run src/auth/google.test.ts` passes.
  - Covers "Delete my data run" (revoke); ADR-006; Overall LLD §7.
  - Also make `stop()` in `src/store/sync.ts` return the in-flight run (errors swallowed), clear pending files and stop the `again` loop when not started (C4).
    - Test: `src/store/sync.test.ts` ("stop resolves only after the current run settles"). Verify: `npx vitest run src/store/sync.test.ts src/store/sync.int.test.ts` passes.
    - Covers drive-sync "Stop waits for the run in flight"; TC-M6-019; ADR-017 step 3.
  - Also add `DRIVE_FAIL`, `DeleteDeps` and `deleteMyData(deps)` to `src/domain/backup.ts` in the LLD order (token started before any await; `null` token = token failure).
    - Test: `src/domain/backup.test.ts`. Verify: `npx vitest run src/domain/backup.test.ts` passes.
    - Covers "Delete my data run", "Delete my data failures" (domain); TC-M6-019, 020; ADR-017; Review Focus 1.

## 8. E2E harness, routes, dictionary check, S12 Language (plan Task 8)

- [x] 8.1 Extend `tests/e2e/seed.ts` (C1): GIS `revoke` recorder in `gisScript`, `fakeDrive` files shareable across two pages, optional Drive-only year files. Create `src/views/settings/Lang.svelte` (cards from `LANGS`, `data-nt`, `aria-pressed`, calls `setLang`). Add the `#settings/lang` branch to `src/App.svelte`. Add missing keys to `src/i18n/dict.ts` (English-only) and create `src/i18n/dict.m6.test.ts` (row exists; mockup keys keep 6 strings, C5).
  - Tests: `tests/e2e/M6-lang.spec.ts`, `src/i18n/dict.m6.test.ts`. Verify: `npx vitest run src/i18n/dict.m6.test.ts` and `npx playwright test tests/e2e/M6-lang.spec.ts` pass on both projects.
  - Covers "Settings routes", "Language preference"; TC-M6-117; QA TC-M6-P14; LNG-01…03; ADR-019.

## 9. S8 Fixed monthly (plan Task 9)

- [x] 9.1 Create `src/views/settings/Fixed.svelte` per M6-LLD §5.1 (add / save / resume → `putRecord` then `postDue` and toasts; delete tombstones the definition only; % of salary via `Math.round(pctOfSalary)`; total via `fixedFor`; `onsubmit` with `preventDefault`). Add the `#settings/fixed` branch to `src/App.svelte` and keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
  - Test: `tests/e2e/M6-fixed.spec.ts`. Verify: `npx playwright test tests/e2e/M6-fixed.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` pass.
  - Covers "Fixed expense form", "Fixed expense validation", "Add fixed expense", "Edit, pause and resume fixed expense", "Delete fixed expense", "Fixed list and totals"; TC-M6-101…105, 119; QA TC-M6-P01, P02, P03, P04, N01, N02, N03; FIX-01…03, FR-20, WF-06; OP-M6-4, OP-M6-13, OP-M6-15; ADR-012.

## 10. S9 Categories (plan Task 10)

- [x] 10.1 Add the batched meta + entries write to `src/store/local.ts` (one `readwrite` transaction, stamped, queued, one change event) (G3, design Decision 1).
  - Test: `src/store/local.test.ts`. Verify: `npx vitest run src/store/local.test.ts` passes.
  - Covers local-store "Atomic meta and entries write"; M6-LLD §5.2, §6.
  - Then create `src/views/settings/Categories.svelte` per M6-LLD §5.2 (save: `ensureYears(knownYears())`, then the batched write of the category and its `cascadeCategory` entries; failed write → "Couldn't save. Try again."). Add the `#settings/categories` branch to `src/App.svelte` and keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
    - Test: `tests/e2e/M6-categories.spec.ts`. Verify: `npx playwright test tests/e2e/M6-categories.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` pass.
    - Covers "Category form and validation", "Add and save category", "Split total", "Delete category", "Category list", "Category label" (tracker half); TC-M6-106, 107 (category half); QA TC-M6-P05, P06, P07, N04, N05; CAT-01, CAT-02, CAT-05; OP-M6-2, OP-M6-5, OP-M6-6, OP-M6-11.

## 11. S10 Types (plan Task 11)

- [x] 11.1 Create `src/views/settings/Types.svelte` per M6-LLD §5.3 (save: `ensureYears(knownYears())`, then one batched write of the type, `cascadeType` categories and entries; delete runs `canDeleteType`, confirm, tombstone). Add the `#settings/types` branch to `src/App.svelte` and keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
  - Test: `tests/e2e/M6-types.spec.ts` (incl. RF2 year only on Drive). Verify: `npx playwright test tests/e2e/M6-types.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` pass.
  - Covers "Type form and validation", "Add and save type", "Delete type", "Type list"; TC-M6-107 (type half); QA TC-M6-P08, N06, N07, N08; TYP-01, TYP-02; OP-M6-3, OP-M6-6; Review Focus 2.

## 12. Sample data and S11 Preferences (plan Task 12)

- [ ] 12.1 Add `buildSampleData(today, categories)` to `src/domain/settings.ts` (port of the mockup `sampleFor()`; current and previous month; skips deleted categories). Create `src/views/settings/Prefs.svelte` with the profile card (`data-nt`), Edit details, theme (`setTheme`), currency and compact sidebar (`putPrefs`), and Load sample data (adds only). Add the `#settings/prefs` branch to `src/App.svelte` and keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
  - Tests: `src/domain/settings.test.ts`, `tests/e2e/M6-prefs.spec.ts`. Verify: `npx vitest run src/domain/settings.test.ts` and `npx playwright test tests/e2e/M6-prefs.spec.ts` pass.
  - Covers "Profile and preferences", "Load sample data"; TC-M6-116, 118; QA TC-M6-P12, P13; PRF-01, PRF-02, PRF-03; OP-M6-7, OP-M6-8.

## 13. S11 Backup card (plan Task 13)

- [ ] 13.1 Add the Backup card to `src/views/settings/Prefs.svelte`: account, last backup or "Not backed up yet", `SyncChip`, live entry count via `knownYears` (C9); Back up now (`sync.now({ interactive: true })` from the tap); Download (`ensureYears`, `buildBackup`, Blob + `<a download>`); Restore (50 MB cap, `parseBackup`, `confirmDialog`, `restoreBackup`); one busy flag per button (C8). Add keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
  - Test: `tests/e2e/M6-backup.spec.ts` (incl. RF3 hostile name, double tap). Verify: `npx playwright test tests/e2e/M6-backup.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` pass.
  - Covers "Backup card", "Download backup", "Restore file checks", "Restore by merge", "Settings text is safe"; TC-M6-110, 111, 112; QA TC-M6-P09, P10, N09, N10; DP §8; ADR-016, ADR-020; OP-M6-9, OP-M6-12; Review Focus 3, 4.

## 14. S11 Delete my data dialog (plan Task 14)

- [ ] 14.1 Add the native `<dialog>` to `src/views/settings/Prefs.svelte` (ConfirmDialog markup, focus trap, Esc; label `t('Type {word} to confirm', { word: 'DELETE' })`; Confirm enabled on `trim() === 'DELETE'`; `deleteMyData` called synchronously from the click with a running flag; success → `signOut()`, toast, `go('#login')` (C3); drive/token → `DRIVE_FAIL`; local → "Couldn't save. Try again." + Try again repeating only `destroy` then `clearBootSub`, `revoke`, success tail (C7)). Add keys to `src/i18n/dict.ts` / `src/i18n/dict.m6.test.ts`.
  - Test: `tests/e2e/M6-delete.spec.ts` (incl. signed-out user after success, double tap, Try again). Verify: `npx playwright test tests/e2e/M6-delete.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` pass.
  - Covers "Delete my data confirmation", "Delete my data run", "Delete my data failures"; TC-M6-113, 114, 115; QA TC-M6-N11, P11, N12; PRF-03; ADR-017; OP-M6-9, OP-M6-10, OP-M6-16; Review Focus 4.

## 15. Full-module verification and traceability (plan Task 15)

- [ ] 15.1 Update docs (C10): `Docs/LLD/M6-LLD.md` §1 (Svelte components), §4.5 (`stop()` awaited), §5.2 / §6 (batched write); `Docs/LLD/PaisaFlow-Overall-LLD.md` §6 / §10 (`.svelte`) and §7 (`catLabel`, `buildSampleData`, `revoke()`, `ensureToken` resolves `null`, `stop()` promise, `removeAll({interactive?})`); `Docs/Development-Plan/Decisions.md` Translation backlog and Texts awaiting sign-off.
  - Verify: each listed section names the shipped signatures.
  - Then run the full suite: `npm run check` (0 errors, 0 warnings), `npm test`, `npm run e2e` (desktop and mobile, incl. `login`, `M7-shell`, `M3-budget`, `M4-tracker`), and the L1/L2/ADR-020 greps (`{@html` only with `ic(`; no `store/drive` or `fetch(` in `src/views/settings`, `src/domain/settings.ts`, `src/domain/backup.ts`).
    - Verify: all commands green. Manual cases TC-M6-201…207 are listed in the QA report, not automated.
