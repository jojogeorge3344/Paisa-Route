# Tasks

One task per plan task, same order. Steps (failing test, implement, pass, commit) are in [M7-Platform-Storage-Sync-Plan.md](../../../Docs/Development-Plan/M7-Platform-Storage-Sync-Plan.md); do not copy them here. Vitest titles and Playwright titles carry the listed ids.

## 1. Shared constants (plan Task 1)

- [x] 1.1 Add `META_FILE`, `entriesFile`, `yearOfFile`, `SCHEMA`, `DEBOUNCE_MS`, `PULL_MS`, `BACKOFF_MS`, `TOMBSTONE_TTL_MS`, `SEED_IDS` to `src/config.ts`. Test: `src/config.test.ts` green. Covers local-store "Shared constants"; TC-M7-042 (partial), R-M7-2.

## 2. Boot pointer and per-account database (plan Task 2)

- [x] 2.1 Create `src/store/local.ts` (boot pointer, `open`, `close`, `destroy`, `getMeta`, `getDevice`, `saveDevice`, `on`); add `fake-indexeddb` to `package.json`. Test: `src/store/local.test.ts` green. Covers local-store "Boot pointer", "One database per account", "Database deletion and versionchange"; TC-M7-035, 039 (local), 040; QA TC-M7-N07; Review Focus 5.

## 3. Stamping and writes (plan Task 3)

- [x] 3.1 Add `stamp`, `putProfile`, `putPrefs`, `putRecord`, `putEntry`, `deleteEntry`, `moveEntry`, `insertIfAbsent`, `getEntry`, `entriesInYear`, `queue`, `outboxFiles` to `src/store/local.ts`. Test: `src/store/local.test.ts` green. Covers local-store "Monotonic stamp", "Write path and outbox", "Tombstone deletes", "Move entry across years", "Insert if absent"; TC-M7-009, 010, 020–023, 025, 026; OP-M7-2, OP-M7-3.

## 4. Merge rules (plan Task 4)

- [x] 4.1 Create the pure part of `src/store/sync.ts` (`SchemaError`, `mergeOne`, `merge`, `purge`, `mergeFile`, `canon`; no `local` import). Test: `src/store/sync.test.ts` green, including the drop of records without a string id. Covers drive-sync "Record-level last-writer-wins merge", "Tombstone purge", "Schema guard and canonical compare"; TC-M7-001–008, 012–016, 024, 120; QA TC-M7-P03 (unit).

## 5. Read API and sync helpers (plan Task 5)

- [x] 5.1 Add `entriesBetween`, `knownYears`, `dataVersion`, `fileSnapshot`, `applyMerged`, `clearOutbox` to `src/store/local.ts`. Test: `src/store/local.test.ts` green. Covers local-store "Read API for reports", "Apply merged file"; TC-M7-011, 028, 036, 037, 038, 041.

## 6. Drive REST client and mock Drive (plan Task 6)

- [x] 6.1 Create `src/store/drive.ts` (`DriveError`, `list`, `download`, `create`, `update`, `remove`) and test helper `src/store/drive.fake.ts` (`fakeDrive`, `makeDevice` with `navigator.onLine` stubbed true). Test: `src/store/drive.test.ts` green. Covers drive-sync "Drive REST client"; TC-M7-104 (request shape); Review Focus 1 (invalid JSON → `DriveError(500)`).

## 7. i18n (plan Task 7)

- [ ] 7.1 Create `src/i18n/dict.ts` (mockup `R` array plus the ten §7.1 keys in English) and `src/i18n/translate.ts` (`LANGS`, `getLang`, `setLangLocal`, `setLang`, `t`, `translateDOM`, `names`, `ymLabel`, `dLabel`, `money`, `relTime`); add `jsdom` to `package.json`; record the ten keys in the `Decisions.md` Translation backlog (D-01). Test: `src/i18n/translate.test.ts` green. Covers i18n all requirements; TC-M7-018, 030–033; OP-M7-7, OP-M7-10; QA TC-M7-N10, P07, P08 (unit).

## 8. M1 bridge (plan Task 8)

- [ ] 8.1 Add minimal `ensureToken` and `invalidateToken` to `src/auth/google.ts` (marked `shortcut:`), create `src/domain/onboarding.ts` with `onboardingStep` verbatim from M1-LLD §3.3. Test: `src/auth/google.test.ts` (existing four tests still pass) and `src/domain/onboarding.test.ts` green. Covers OP-M7-5, OP-M7-11; app-shell "Route guard" (step input).

## 9. syncFile, errors, status, chip text (plan Task 9)

- [ ] 9.1 Add `syncFile`, `status`, `chipText`, `on('status')` to `src/store/sync.ts`. Test: `src/store/sync.int.test.ts` green. Covers drive-sync "File sync", "Drive error mapping", "Status chip text"; TC-M7-017, 027, 101, 103–110; OP-M7-4, OP-M7-5; QA TC-M7-P03, N02, N03, N04, N05; Review Focus 1–4.

## 10. Scheduling, back-off, restore, ensureYears, removeAll (plan Task 10)

- [ ] 10.1 Add `start`, `stop`, `schedule`, `now`, `restore`, `ensureYears`, `removeAll` to `src/store/sync.ts`. Test: `npx vitest run src/store` green (`src/store/sync.int.test.ts`). Covers drive-sync "Back-off", "Sync triggers", "Restore on a new device", "Ensure years", "Remove all Drive data", "Language preference syncs"; TC-M7-019, 039, 043, 102, 111–119, 121–123; OP-M7-6, OP-M7-8, OP-M7-12; QA TC-M7-P01, P02, P04, P05, N01, N06.

## 11. Theme and shared components (plan Task 11)

- [ ] 11.1 Create `src/ui/ui.ts` (`esc`, `toast`, `confirmDialog`, `applyTheme`, `setTheme`, `ic`) and `Toast`, `ConfirmDialog`, `SyncChip`, `EmptyState`, `Pill`, `StepIndicator` `.svelte` in `src/ui/`; extend `src/ui/theme.css` with mockup tokens, shell CSS and the reduced-motion rule. Test: `src/ui/ui.test.ts` green. Covers app-shell "Sync chip", "Theme", "Accessible shared components", "Escaping and token safety"; TC-M7-034; QA TC-M7-N12 (unit), P11 (reduced-motion CSS).

## 12. Boot, guard, render, shell (plan Task 12)

- [ ] 12.1 Modify `src/main.ts` (`boot`, `go`, `render`, `currentRoute`, `guard`, `onRender`) and `src/App.svelte`; create `src/ui/Shell.svelte`, `src/ui/Placeholder.svelte`; wire `toast`/`render` into `setLang` in `src/i18n/translate.ts`. Shell "Sign out" runs `sync.stop()`, `local.close()`, `local.clearBootSub()`, `signOut()`, then `go('#login')` (design.md, `shortcut:` until M1 Task 4). Tests: `src/main.test.ts` and `tests/e2e/M7-shell.spec.ts` (including a case "TC-M7-N07 / OP-M7-12 Sign out → #login, boot.sub null") plus unchanged `tests/e2e/login.spec.ts` green on desktop and mobile. Covers app-shell "Boot from local data", "Route guard", "Sign out from the shell", "Shell, sidebar and drawer", "Sync chip"; i18n "Live language switch"; TC-M7-029, 119 (view); QA TC-M7-N08, N09, P01 (e2e), N03 (e2e), P06 (partial), P11 (drawer), N11 (partial).

## 13. PWA files and CSP check (plan Task 13)

- [ ] 13.1 Create `public/sw.js`, `public/manifest.webmanifest`, `public/icons/icon.svg` and PNGs via `scripts/make-icons.mjs`; modify `vite.config.ts` (`__APP_VERSION__`) and `index.html` (manifest link only, CSP unchanged). Test: `tests/e2e/M7-shell.spec.ts` manifest, icons, `sw.js` and CSP cases green. Covers pwa all requirements; OP-M7-9; QA TC-M7-P06, N11 (CSP), P09 (manual TC-M7-203).

## 14. Full-module verification (plan Task 14)

- [ ] 14.1 `npm run check` 0 errors, `npm test` green, `npm run e2e` green (M7-shell and login, desktop and mobile); `npm run build` then `dist/` has no `demo1234`, `cdn.`, `unpkg`, `jsdelivr`, and `src` calls `localStorage.setItem` only for `paisaflow-boot`; add `saveDevice`, `setLangLocal`, `onRender` and `src/ui/ui.ts` to `Docs/LLD/M7-LLD.md` §1. Covers pwa "Content Security Policy" (build); app-shell "Escaping and token safety"; QA TC-M7-N11; manual TC-M7-202–208 recorded per the plan Task 14 table (P06, P08, P09, P10, P11, N07, N11).

## Workflow follow-up

- Archive happens only after review and merge, outside this pipeline step (never run `openspec archive` here).
