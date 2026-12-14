# Tasks

There is one task group per plan task, in the same order. The steps for each (failing test, implement, pass, commit) are in [M1-Auth-Onboarding-Plan.md](../../../Docs/Development-Plan/M1-Auth-Onboarding-Plan.md); they are not copied here. Where a design.md Decision overrides the plan text, follow design.md: guard waits for restore (D1), `'auto'` theme resolved in the view (D2), seeds via `applyMerged` then `putProfile`/`putPrefs`, no separate `queue` (D3), fakes in `tests/e2e/seed.ts` plus one line in `login.spec.ts` (D4), GIS pre-init at boot (D5), renewal `sub` check against session or boot `sub` (D6), one in-flight renewal (D7), `applyPrefs` via `setLangLocal` (D8), English-only keys and no toast key (D9), bundle grep scope (D10), one `startSync()` (D11), account-safe sync runs (D12), `sync.stop()` not awaited (D13), S1 state in the module (D14), a redirecting merge renders despite a focused field (D15), S2/S3 work with `authState().user` null (D16). Every Vitest and Playwright title carries the ids listed for it.

## 1. Details and income validation (plan Task 1)

- [x] 1.1 Create `src/domain/validation.ts` with `JOBS`, `COUNTRY_CODES`, `INCOME_CHIPS`, `normaliseName`, `normalisePhone`, `validateDetails`, `parseIncome` exactly per M1-LLD §3.2 (order name → job → phone).
  - Test: `src/domain/validation.test.ts`. Verify: `npx vitest run src/domain/validation.test.ts` passes.
  - Covers onboarding "Your details validation", "Income validation"; TC-M1-001…014; QA TC-M1-P04, P05, P06, P07, P09, N05, N06, N07, N08, N09, N10, N11; OP-M1-6.

## 2. Onboarding step and new meta (plan Task 2)

- [x] 2.1 In `src/domain/onboarding.ts` keep `onboardingStep`, add a pure `newMeta` (no DOM; the caller passes a resolved `light`/`dark` theme, D2) and `currentYm` (local time); `newMeta(null, …)` returns a profile without `sub`/`email`/`picture` and does not throw (D16, test this); add the TC-M1-017 guard cases to `src/main.test.ts` if missing.
  - Tests: `src/domain/onboarding.test.ts`, `src/main.test.ts`. Verify: `npx vitest run src/domain/onboarding.test.ts src/main.test.ts` passes.
  - Covers onboarding "Onboarding step", "Continue creates the account meta" (shape); app-shell "Route guard" (onboarded routes); TC-M1-015, 016, 017, 018; QA TC-M1-P10, N12; ADR-008; OP-M1-3, OP-M1-7.

## 3. Sign-in hardening and auth state events (plan Task 3)

- [x] 3.1 In `src/auth/google.ts` add the `state` model, `emit()`, `onAuthState`, codes POPUP_BLOCKED and WRONG_ACCOUNT, `error_callback` mapping and the Drive-scope check before userinfo; widen `src/auth/gis.d.ts` (`requestAccessToken(opts)`, `revoke`). Extend `fakeGis` (per-request responses, `errorType`, recorded opts); the existing tests stay green here and some are rewritten in 4.1 and 5.1.
  - Test: `src/auth/google.test.ts`. Verify: `npx vitest run src/auth/google.test.ts` passes.
  - Covers auth "Google-only sign-in", "Sign-in errors", "Drive access required"; TC-M1-019, 020; QA TC-M1-N01, N04; OP-M1-4.

## 4. Token renewal (plan Task 4)

- [x] 4.1 Replace the minimal `ensureToken` in `src/auth/google.ts` with the M1-LLD §3.1 version: 60 s reuse, silent `prompt: ""` + `login_hint`, private `acceptRenewal` (scope, userinfo, `sub` vs `user?.sub ?? boot.sub`, D6), shared in-flight promise (D7), `renewInteractive` with no `await` before `requestAccessToken` (D5), `invalidateToken`; drop M7's duplicate invalidate test.
  - Rewrite the M7 bridge tests and TC-M6-019 in `src/auth/google.test.ts`, which break with the `sub` check and the userinfo call: sign in first (or mock the boot `sub` in `store/local.ts`), stub userinfo with the same `sub`, expect renewal opts `{prompt: '', login_hint}`.
  - In `tests/e2e/seed.ts` make `signedIn()` register the userinfo fake (`sub: '1'`, with email and name); in `tests/e2e/M7-shell.spec.ts` TC-M7-P06 register it again after the `www.googleapis.com/**` abort (D4).
  - Also subscribe `src/ui/SyncChip.svelte` to `onAuthState`: on WRONG_ACCOUNT show "Choose {email} to back up this account's data." (key added to `src/i18n/dict.ts`), with `user?.email ?? meta.profile.email`, clear on `ready` (D-36). In state `token` the text is the label of the chip's button and a tap still runs `now({interactive:true})`; assert the click in `SyncChip.test.ts` (D6). `onAuthState` calls a new subscriber at once with the current state and error, so chips mounted after the event show it (test this).
  - A new request supersedes a pending one (D7). Unit test: a silent renewal is pending, `renewInteractive()` is called, the silent promise resolves `null` with no token stored and no state change.
  - Tests: `src/auth/google.test.ts`, `src/ui/SyncChip.test.ts`. Verify: `npx vitest run src/auth/google.test.ts src/ui/SyncChip.test.ts src/store/sync.int.test.ts` and `npm run e2e` pass.
  - Covers auth "Token renewal", "Same account on renewal", "Interactive renewal on tap", "Superseded token requests"; app-shell "Sync chip", "Wrong account banner"; TC-M1-021, 022; ADR-006 §5–§7.

## 5. revoke and full signOut (plan Task 5)

- [x] 5.1 Make `signOut()` in `src/auth/google.ts` async per M1-LLD §3.1 (outbox flush raced against 3 s, errors ignored, `void sync.stop()` never awaited (D13), pending request superseded (D7), token cleared, `signedOut` emitted, `clearBootSub()`, `close()`, hash `""`; safe after `destroy`); verify existing `revoke()`. Delete `signOutAll` from `src/main.ts`; switch `src/ui/Shell.svelte` to auth `signOut()`, and `src/ui/Placeholder.svelte` too until task 8.1 deletes its card (`login.spec.ts` needs it until S2 exists); `void auth.signOut()` in `src/views/settings/Prefs.svelte`.
  - In `src/store/sync.ts` make runs account-safe (D12): put the device `sub` on `Ctx`, check it before every local write, check it also in `call()` on a 401, before invalidating and before using the renewed token, end silently on a change or a closed database, and give each run a generation so a run detached by `stop()` neither resumes nor clears the next run.
  - Tests: `src/auth/google.test.ts` (mocks `store/local.ts`, `store/sync.ts`; the `stop` mock returns a never-resolving promise and `signOut` still resolves; the first signIn test now awaits `signOut()`; a renewal resolving after `signOut` leaves `signedOut` and resolves `null`), `src/store/sync.int.test.ts` (hold account `1`'s download, `stop`, `close`, `open('2')`, start, release: account `2` syncs while `1` is held, and after release `1`'s run syncs no further file, starts no run beside `2`'s, and nothing of `1` lands in `2`'s database or Drive files; a second case where `1`'s held request answers 401 after `2` signed in: no request of `1` is sent with `2`'s token), `src/main.test.ts`. Verify: `npx vitest run src/auth src/store/sync.int.test.ts src/main.test.ts` and `npx playwright test tests/e2e/M7-shell.spec.ts tests/e2e/M6-delete.spec.ts` pass.
  - Covers auth "Sign out", "Superseded token requests", "Revoke access"; onboarding "Open offline from local data" (slow Drive at sign-out); app-shell "Sign out from the shell"; TC-M1-111, TC-M1-112 (unit); QA TC-M1-P11 (unit); OP-M1-5.

## 6. S1 Login screen (plan Task 6)

- [x] 6.1 Build S1 in `src/views/Login.svelte` (brand panel ≥ 900 px, theme and Language buttons, all M1-LLD §4.1 texts through `t()`, inline `role="alert"` errors); add missing keys, including the six S1 sign-in error texts, to `src/i18n/dict.ts` English-only (D9); reword the comments at `src/views/Login.svelte` line 1 and `src/i18n/dict.ts` line 2 so neither says "email/password" (D10). Extend `tests/e2e/seed.ts` with the GIS options (D4).
  - Test: `tests/e2e/M1-login.spec.ts`. Verify: `npx playwright test tests/e2e/M1-login.spec.ts tests/e2e/login.spec.ts` passes on desktop and mobile.
  - Covers onboarding "Login screen", "Theme and language before sign-in"; auth "Sign-in errors", "Drive access required"; TC-M1-019, 108, 202 (automated part); QA TC-M1-N01, N02, N04, P03; OP-M1-1, OP-M1-4.

## 7. startSession: restore or onboard (plan Task 7)

- [x] 7.1 Add `startSession(user)`, the pending user, `pendingSub()` and the `$state` for restoring, error and retry user (D14) to `src/views/Login.svelte` `<script module>` per M1-LLD §3.4; `startSession` clears the pending user on entry (spinner, `restore()` raced against 15 s, DRIVE_UNREACHABLE + "Try again" without `signIn`, `applyPrefs` via `setLangLocal` D8). In `src/main.ts` change `guard` to the pending-user rule (D1), pre-init GIS in `boot()` (D5) and add `startSync()` (D11), called by `boot()` and by both found paths of `startSession`. Drop `onSignedIn` from `src/App.svelte`. Add `fakeDrive(page).install()` to `tests/e2e/login.spec.ts` (D4).
  - Tests: `tests/e2e/M1-login.spec.ts`, `src/main.test.ts` (render during restore stays off `#welcome`; mock `pendingSub()`, so the rows `[null,'details','#welcome',{sub:'1'}]` and `[null,'done','#settings/lang',{sub:'1'}]` pass only with a matching pending `sub`, and add a no-pending row that goes to `#login`). Verify: `npx vitest run src/main.test.ts` and `npx playwright test tests/e2e/M1-login.spec.ts tests/e2e/login.spec.ts` pass.
  - Covers onboarding "Restore or onboard after sign-in", "Drive unreachable at first sign-in", "Open offline from local data"; auth "Token kept in memory only"; app-shell "Route guard" (restore running); TC-M1-023, 101, 105, 107, 109, 112, 116; QA TC-M1-P01, P02, N03, N14; OP-M1-2; ADR-007, ADR-008.

## 8. S2 Your details (plan Task 8)

- [x] 8.1 Create `src/views/Onboarding.svelte` (props `{ edit?: boolean }`) with S2 per M1-LLD §3.5 / §4.2: account card email/picture `authState().user?.email ?? meta?.profile?.email` (same for picture), rendering with both absent; name prefill `meta?.profile?.name ?? authState().user?.name ?? ''`, job and phone from `meta.profile` when it exists (D16); "Your job" only for "Other", banner + focus on error, Continue → `newMeta` + seeds via `applyMerged` then `putProfile`/`putPrefs` (D3), `setBoot({sub: authState().user?.sub ?? local.getBoot().sub})`, `startSync()` (D11), `#welcome/income` (nothing throws with a null user, D16); "Not you? Sign out". Pass the resolved `document.documentElement.dataset.theme` to `newMeta` (D2). Route `#welcome` to it in `src/App.svelte`. Delete the no-title "Signed in with Google" card and its `shortcut:` comment from `src/ui/Placeholder.svelte`.
  - Test: `tests/e2e/M1-details.spec.ts` (TC-M1-102 asserts `paisaflow-meta.json` is uploaded to the fake Drive without a reload; S2 "Sign out" lands on S1). Verify: `npx playwright test tests/e2e/M1-details.spec.ts tests/e2e/login.spec.ts tests/e2e/M6-delete.spec.ts` passes (M6 uses `seed()`, which mounts S2 with no user).
  - Covers onboarding "Your details screen", "Account card and prefill", "Your details validation", "Invalid details keep the draft", "Continue creates the account meta", "Sign out from onboarding" (S2); TC-M1-102, 104 (S2), 111 (S2); QA TC-M1-P04, P05, P06, P07, N05, N06, N07, N08, N09, N10; OP-M1-7.

## 9. S3 Monthly income, routing and sign out (plan Task 9)

- [x] 9.1 Add S3 to `src/views/Onboarding.svelte` per M1-LLD §3.5 / §4.3 (autofocus, chips via `money`, budget via `createInitialBudget` + `putRecord('budgets')` before `putProfile({monthlyIncome, onboardedAt})`, `#budget?ready=1`, toast `t('Welcome to PaisaFlow,') + ' ' + firstName + '!'`, no new key, D9). Route `#welcome/income` in `src/App.svelte`. In `src/main.ts` `onChange`, defer a sync render only when `guard(currentRoute(), local.getMeta()) === currentRoute()`, otherwise render at once (D15).
  - Tests: `tests/e2e/M1-income.spec.ts` (TC-M1-106b merges while the income field is focused; the test must not blur it first), `src/main.test.ts` (TC-M1-106b: focused input, step becomes `done`, route `#dashboard`). Verify: `npx vitest run src/main.test.ts` and `npx playwright test tests/e2e/M1-income.spec.ts` pass.
  - Covers onboarding "Monthly income screen", "Income validation", "Show my budget plan", "Onboarding step" (merge moves on), "Sign out from onboarding"; app-shell "Route guard" (income step); TC-M1-103, 104 (S3), 106, 110, 111, 115; QA TC-M1-P08, P09, P10, N11, N12, P11; ADR-008.

## 10. S2 edit mode (plan Task 10)

- [x] 10.1 Add the `edit` branch to `src/views/Onboarding.svelte` ("Edit your details", no step indicator, account card and prefill as in 8.1, which after a reload come from `meta.profile` (D16), stored job not in `JOBS` → "Other" + text, "Save details" → `putProfile` → toast "Details saved" → `#settings/prefs`, "Cancel" discards). Route `#settings/details` to `<Onboarding edit />` inside `Shell` in `src/App.svelte`.
  - Test: `tests/e2e/M1-edit-details.spec.ts` (opens `#settings/details` after a reload and asserts the card shows the stored email, TC-M1-113 / P12, D16). Verify: `npx playwright test tests/e2e/M1-edit-details.spec.ts` passes.
  - Covers onboarding "Edit your details", "Account card and prefill"; TC-M1-113; QA TC-M1-P12, N13; ONB-09.

## 11. Tap to back up renewal journey (plan Task 11)

- [x] 11.1 Add the journey test; fix only `src/auth/google.ts` if it fails (keep it as a regression test if it passes at once).
  - Test: `tests/e2e/M1-backup-tap.spec.ts`. Verify: `npx playwright test tests/e2e/M1-backup-tap.spec.ts` passes.
  - Covers app-shell "Sync chip" (tap uploads); auth "Interactive renewal on tap"; TC-M1-114; AUTH-05.

## 12. Full-module verification and traceability (plan Task 12)

- [x] 12.1 Remove the `shortcut:` comment from `src/auth/google.ts` and `src/views/Login.svelte`; update `Docs/LLD/M1-LLD.md` proposed texts (NETWORK, GIS_LOAD, D-35) and Overall LLD §7 (`onAuthState`, `renewInteractive`, D-36); update `Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md` only if behaviour or text changed.
  - Verify: `npm run check` 0 errors; `npm test` passes; `npm run e2e` passes (desktop + mobile, incl. `tests/e2e/login.spec.ts`); `grep -rn "shortcut:" src/auth src/views/Login.svelte` finds nothing.
  - Also run `npm run build`, then grep the entry chunk(s) in `dist/` and `src/` for `password|demo1234|pwForm|createForm|resetForm|Forgot password|@demo.app` (D10).
    Verify: no match.
  - Covers all requirements, incl. onboarding "Login screen" (no password code); TC-M1-205; OP-M1-1.
