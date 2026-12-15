## 1. Scope and folder

- [x] 1.1 `src/config.ts`: set `DRIVE_SCOPE` to `https://www.googleapis.com/auth/drive.file`; update the unit tests that assert the scope string.
- [x] 1.2 `src/store/drive.ts`: read-only `findFolder` (URL-encoded name query, `trashed=false`, ordered by `createdTime`), `ensureFolder` (create in My Drive, only before the first upload), list by parent across every matching folder, create files with the folder as parent. Rewrite `drive.test.ts` URL assertions and extend `drive.fake.ts` (folders, parent queries, folder delete, `createdTime` order).
- [x] 1.3 `src/store/sync.ts`: resolve the folder once per run in the run context (no cached folder id, no device-record change); `restore()` stays read-only; stale old `fileIds` fall into the 404 re-list path; when the folder is new or empty enqueue every local file once. Rewrite the `spaces=appDataFolder` regexes in `sync.int.test.ts`.
- [x] 1.4 `src/store/sync.ts`: Delete my data removes the files, then the folder (404 counts as removed); update its tests.
- [x] 1.5 Tests: two racing folders merge, abandoned onboarding creates no folder, returning user with local data and an empty folder uploads all years, 403 insufficient permission still gives `token`.

## 2. Notice before Google's screen

- [x] 2.1 `src/views/Login.svelte`: Sign in opens a notice (Paisa Route folder, do not edit or delete) with Continue and Cancel; Continue calls `signIn()` in the same click; Cancel and Escape close it and leave the screen unchanged (`busy` stays false); the online check runs in the tap before the dialog; focus is trapped; dialog state survives the theme/language remount. Silent renewal and `renewInteractive` open no dialog.
- [x] 2.2 `src/i18n/dict.ts`: add the notice texts.
- [x] 2.3 Unit and e2e tests: cancel then sign in again shows the notice again and opens no pop-up after the first tap; continue opens the pop-up. Update the e2e fake Google flow: `tests/e2e/seed.ts` fakeDrive, `M1-login.spec.ts`, and every step that taps "Sign in with Google" now also taps Continue. Add a test that `renewInteractive` and `ensureToken` open no dialog.

## 3. Docs

- [x] 3.1 `public/privacy.html`, `public/terms.html`: describe the visible "Paisa Route" folder and the `drive.file` permission instead of the hidden folder.
- [x] 3.2 `Docs/Setup/Google-Auth.md`, `Docs/Setup/Brand-Verification.md`: scope list and Console steps (add `drive.file`, remove `drive.appdata`).
- [x] 3.3 `Docs/ADR/ADR-001` and `index.md`: mark superseded and record the new decision; fix `drive.appdata` or `appDataFolder` lines in ADR-006, ADR-008, ADR-017, ADR-020, `Docs/HLD/*`, `Docs/LLD/M1, M7`, `Docs/Development-Plan/M1, M7` and `Docs/Setup/Google-Auth.md` ("Manage apps").
- [x] 3.5 Privacy page deletion steps: delete the "Paisa Route" folder in Drive and remove access in the Google Account; keep the Limited Use sentence; say the app only reaches files it created, and that renaming or deleting the folder loses or splits data.
- [ ] 3.4 At archive, fix `appDataFolder` and `drive.appdata` wording in the `auth` and `drive-sync` main specs (Purpose line and the scope text).

## 4. Verify

- [ ] 4.1 `npx vitest run`, `npm run check`, `npm run build`, and the Playwright suite pass.
- [ ] 4.2 Owner: with the Console scope updated, sign in with a real Google account on the deployed site and confirm the "Paisa Route" folder appears and data syncs; then a second account and a second device. Not done until tested for real.
