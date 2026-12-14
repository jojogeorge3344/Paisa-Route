# Design: M1 Auth & Onboarding

## Context

See proposal.md (Why). The detailed design is [Docs/LLD/M1-LLD.md](../../../Docs/LLD/M1-LLD.md); this file records only the files touched, the reused code, the contracts and the decisions. Full analysis: [.paisaflow/m1/01-requirements.md](../../../.paisaflow/m1/01-requirements.md) and [.paisaflow/m1/02-architecture.md](../../../.paisaflow/m1/02-architecture.md). Requirements are in `specs/auth`, `specs/onboarding` and `specs/app-shell`.

Current state at 40c0c45 (M7, M3, M4, M6 merged):
- `auth/google.ts` has `initAuth`, `signIn`, `authState`, a minimal `ensureToken` (`if (pending) return null`), `invalidateToken`, `revoke` (M6) and a synchronous `signOut`, with a `shortcut:` comment.
- `main.ts` `guard` treats `authState().user != null` as signed in when there is no boot `sub`; `signOutAll` is a phase-1 shortcut used by `Shell.svelte:73` and `Placeholder.svelte:29`.
- `App.svelte` renders `Login` (with `onSignedIn`) for `#login` only; `#welcome*` and `#settings/details` fall to `Placeholder`.
- `SyncChip.svelte` does not listen to auth state.

## Goals / Non-Goals

**Goals:**
- Provide the Overall LLD §7 contracts `ensureToken`, `invalidateToken`, `signIn`, `signOut`, `authState`, `revoke`, `onboardingStep`, plus `renewInteractive` and `onAuthState` (D-36).
- Keep the login, M7, M3, M4 and M6 suites green.

**Non-Goals:**
- The M1-LLD §1 vanilla `renderLogin(root)` / `renderDetails(root)` names; ADR-024 Svelte components replace them.
- Any new dependency or backend code.

## Files touched (ADR-024 layer layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/validation.ts` + `.test.ts` | Create (pure L2): `JOBS`, `COUNTRY_CODES`, `INCOME_CHIPS`, `normaliseName`, `normalisePhone`, `validateDetails`, `parseIncome` | M1 |
| `src/domain/onboarding.ts` + `.test.ts` | Modify: keep `onboardingStep`, add pure `newMeta`, `currentYm` | M1 |
| `src/auth/google.ts`, `gis.d.ts`, `google.test.ts` | Modify: state model, `onAuthState` (replays on subscribe), `ensureToken`, `acceptRenewal`, `renewInteractive`, async `signOut`; remove `shortcut:`; rewrite the broken M7 bridge and TC-M6-019 tests | M1 |
| `src/views/Login.svelte` | Modify: full S1; `<script module>` `startSession(user)`, `pendingSub()`, restore/error/retry `$state`; reword the "email/password" header comment | M1 |
| `src/views/Onboarding.svelte` | Create: S2 (onboarding + `edit`), S3; props `{ edit?: boolean }` | M1 |
| `src/main.ts`, `src/main.test.ts` | Modify: guard pending-user rule (D1), `startSync()` (D11), delete `signOutAll`, pre-init GIS (D5), `onChange` renders at once when the guard would redirect (D15) | M7 file |
| `src/App.svelte` | Modify: `#welcome`, `#welcome/income` → `Onboarding`; `#settings/details` → `<Onboarding edit />` inside `Shell`; drop `onSignedIn` | M7 file |
| `src/ui/Shell.svelte` | Modify: call auth `signOut()` | M7 file |
| `src/ui/Placeholder.svelte` | Modify: delete the no-title "Signed in with Google" card and its `shortcut:` comment (task 8.1, dead once `#welcome*` routes to Onboarding); task 5.1 switches it to auth `signOut()` for the interim because `login.spec.ts` needs the card until S2 exists | M7 file |
| `src/store/sync.ts`, `src/store/sync.int.test.ts` | Modify: a run never writes into another account's database, and does not block the next account's run (D12) | M7 file |
| `src/views/settings/Prefs.svelte` | Modify: `void auth.signOut()` after delete; check no race with `go('#login')` (G16) | M6 file |
| `src/ui/SyncChip.svelte`, `src/ui/SyncChip.test.ts` | Modify / Create: WRONG_ACCOUNT banner via `onAuthState` (D-36) | M7 file |
| `src/i18n/dict.ts` | Modify: missing M1 keys, English-only (D-01); reword the "email/password" comment on line 2 | M7 file |
| `tests/e2e/seed.ts` | Modify: GIS `error_callback {type}`, `granted:false`, `silentFailures`, recorded request opts, configurable userinfo `sub`/`email`; `signedIn()` also registers the userinfo fake (`sub: '1'`) (D4) | shared |
| `tests/e2e/M7-shell.spec.ts` | Modify: TC-M7-P06 re-registers the userinfo fake after aborting `www.googleapis.com/**` (D4) | M7 file |
| `tests/e2e/login.spec.ts` | Modify one line: `await fakeDrive(page).install()` in `beforeEach` (D4) | shared |
| `tests/e2e/M1-login.spec.ts`, `M1-details.spec.ts`, `M1-income.spec.ts`, `M1-edit-details.spec.ts`, `M1-backup-tap.spec.ts` | Create | M1 |
| `Docs/LLD/M1-LLD.md`, `Docs/LLD/PaisaFlow-Overall-LLD.md` §7 | Modify: D-35 texts, D-36 contracts | docs |

## Reused code

- `store/local.ts`: `open`, `close` (idempotent), `getMeta`, `getBoot` / `setBoot` / `clearBootSub`, `getDevice().deviceId`, `applyMerged(META_FILE, …)` (no stamp, no queue), `putProfile`, `putPrefs`, `putRecord('budgets', …)`, `outboxFiles`, `on('change')`.
- `store/sync.ts`: `restore()` (rejects on any Drive error; `{found:false}` only after a good list), `start`, `stop` (Promise of the run in flight), `now`.
- `main.ts` `runPostDue` and the tail of `boot()` (moved into `startSync()`, D11).
- `domain/budget.ts` `createInitialBudget`; `domain/settings.ts` `seedMeta()`.
- `i18n/translate.ts` `t`, `money`, `LANGS`, `setLang`, `setLangLocal`; `ui/ui.ts` `setTheme`, `applyTheme`, `toast` (already runs `t()`); `ui/StepIndicator.svelte`.
- `tests/e2e/seed.ts` `gisScript`, `fakeDrive`, `signedIn`, `seed`, `store`, `captureToasts`, `ONBOARDED_PROFILE`.

## Contracts

Provided: `ensureToken({interactive}) → Promise<string|null>` (never rejects), `renewInteractive()`, `invalidateToken()`, `signIn()`, `signOut(): Promise<void>`, `authState(): {user, state}`, `onAuthState(fn) → unsubscribe` (calls `fn` at once with `{user, state, error?}`), `revoke()`, `onboardingStep(meta)`, `newMeta(user: User | null, details, prefs, seeds, now, deviceId)` (D16), `currentYm(now)`, `startSession(user)` and `pendingSub(): string | null` (module exports of `Login.svelte`), `startSync()` (`main.ts`). Signatures as in plan Tasks 1–5, 7, with `newMeta`'s `prefs.theme` already `light`/`dark` (D2).

Consumed: all exist (see 02-architecture §3). Import cycles `auth/google.ts` ↔ `store/sync.ts` and `main.ts` ↔ `Login.svelte` are safe because all uses are at call time; no top-level calls.

## Decisions

Where a decision below differs from the plan text, the decision wins.

- **D1 Guard waits for restore (G19).** With no boot `sub`, `guard` counts the user as signed in only when `authState().user?.sub` equals `pendingSub()`. `startSession` clears the pending user on entry and sets it only after `restore()` returned `{found:false}`. Sign-out needs no call into the view: `authState().user` becomes null, so a stale pending user no longer matches. Alternative (keep `authState().user`, as 02-architecture §2 says) rejected: any render while "Restoring your data…" or after DRIVE_UNREACHABLE would jump to S2, breaking OP-M1-2, ADR-008, TC-M1-107. The pending user lives in `Login.svelte` `<script module>`; `main.ts` reads it through `pendingSub()` at call time. The `main.test.ts` rows that pass on an auth user alone now mock a matching `pendingSub()`.
- **D2 `'auto'` theme is resolved in the view** (D-33). `Onboarding.svelte` passes `document.documentElement.dataset.theme` (already resolved by `applyTheme`) to the pure `newMeta`, so stored prefs are only `light`/`dark` and `domain/` has no DOM access (L2).
- **D3 Seeds then put.** S2 Continue writes seeds with `applyMerged` (no restamp, ADR-015) then `putProfile` / `putPrefs`, which queue `paisaflow-meta.json`; no separate `queue` (plan Task 8 text overridden).
- **D4 Fakes in `seed.ts`.** Extend `tests/e2e/seed.ts` rather than creating `fake-google.ts` (plan Task 6). `login.spec.ts` gets one `fakeDrive(page).install()` line, overriding "stays as is": otherwise `restore()` hits real Drive. Renewal now calls userinfo, so `signedIn()` registers that fake (`sub: '1'`) for every spec that uses it, and TC-M7-P06, which aborts `www.googleapis.com/**`, registers it again after the abort (the last route wins).
- **D5 Gesture after reload (R2).** `main.ts boot()` calls `void initAuth().catch(() => {})` when a boot `sub` exists; `renewInteractive` calls `requestAccessToken` with no `await` before it and resolves `null` at once if the client is not ready.
- **D6 Identity on renewal (R1).** `acceptRenewal` compares the renewed `sub` with `user?.sub ?? local.getBoot().sub`; `login_hint` is `user?.email ?? meta.profile.email`. Never compare with `meta.profile.sub` (seed `ONBOARDED_PROFILE` has none). The WRONG_ACCOUNT banner names the same expected email (`user?.email ?? meta.profile.email`), never the picked one; `user` stays null after a reload. In sync state `token` the WRONG_ACCOUNT text is the label of the chip's button (never the `role="status"` div), and a tap still runs `now({interactive:true})`, so the user can pick the right account. `google.ts` keeps the error until `ready` or `signedOut`, and `onAuthState` replays state and error to a new subscriber, so a chip mounted later still shows it. The event carries no email; the chip computes `user?.email ?? getMeta()?.profile?.email` itself.
- **D7 One in-flight renewal (R5).** Concurrent `ensureToken` callers share one promise; an `ensureToken` call made while `signIn` is pending resolves `null` and does not touch that request. `request()` has one `pending` slot, so before a new request (`signIn`, `renewInteractive`) replaces a pending one, and in `signOut`, the old one is superseded: it is settled so that its caller resolves `null` (a superseded `signIn` rejects CANCELLED), and the shared promise is cleared. A superseded result is not a silent failure: it stores no token, changes no state and emits nothing. A renewal already past Google and waiting on userinfo is superseded too (no slot is left to settle, so check after each `await` that the request is still the current one); a renewal resolving after `signOut` therefore never emits `needsTap` or WRONG_ACCOUNT.
- **D8 `applyPrefs`** uses M7 `setLangLocal` and `applyTheme`, then `setBoot({lang, theme})` (D-32); it never re-saves prefs.
- **D9 Texts.** New keys English-only (D-01); proposed texts shipped and listed for sign-off (D-02, D-31); NETWORK / GIS_LOAD phase-1 texts kept (D-35). The toast is `t('Welcome to PaisaFlow,') + ' ' + firstName + '!'`: that key exists in all 6 languages, so no key is added.
- **D10 Bundle grep** (TC-M1-205) covers the entry chunk and `src/` only (D-34). Two existing comments (`Login.svelte` line 1, `dict.ts` line 2) say "email/password" and are reworded.
- **D11 One sync starter.** `main.ts` exports `startSync()`: `runPostDue()`, `sync.start()`, then `runPostDue()` once after the first sync merge (the tail of `boot()`; M4-LLD §4.5, D-23). Callers: `boot()`, both found paths of `startSession`, and S2 Continue after `setBoot({sub})`. Without the last one a new user's meta stays in the outbox until reload (ONB-07).
- **D12 Account-safe sync runs.** The 3 s sign-out cap lets a run outlive sign-out. Each `Ctx` records `local.getDevice().sub` where it is built (`runOnce`, `restore`, `removeAll`), and `syncOne` and `listFiles` check it before every local write (`applyMerged`, `clearOutbox`, and each `saveDevice`, including those in `listFiles`). If the account changed, or the read throws because the database is closed, the run ends silently: no state change, no back-off. `call()` makes the same check on a 401, before invalidating the token and again after the renewal and before using the new token: once another account is signed in, renewal returns that account's token, which must never carry the old run's request. `stop()` must also detach the old run, so the next account's run starts even while the old request is pending; `stop()` still returns the old run for Delete my data. Each run has its own generation: a detached run's loop takes no more files and its `finally` does not clear the newer `running`.
- **D13 Sign-out never awaits `sync.stop()`.** `stop()` returns the run in flight, which may be the hung flush, so `signOut` calls it without `await`.
- **D14 S1 state survives re-render.** `App.svelte` keys views on language and theme, so a restored meta or a header tap remounts `Login`. `restoring`, the error and the retry user are `<script module>` `$state`.
- **D15 A merge that redirects renders at once.** S3 autofocuses the income input and `main.ts` `onChange` defers sync renders while a field is focused, so a waiting device would stay on S3 and Enter would submit a second, newer income (M1-LLD §3.4, ONB-07). `onChange` defers only when `guard(currentRoute(), local.getMeta()) === currentRoute()`; otherwise it renders at once.

- **D16 No session user on S2/S3.** `authState().user` is null after any reload until a renewal succeeds (D6), so this is the normal state for `#settings/details`. `seed()` in `tests/e2e/seed.ts` also reaches it: boot `sub` with no meta mounts `#welcome`, so every M3/M4/M6 e2e passes through S2 without a user.
  - Account card: email is `authState().user?.email ?? meta?.profile?.email`, picture likewise. It renders with both absent.
  - Prefill, in onboarding and edit mode: name is `meta?.profile?.name ?? authState().user?.name ?? ''`; job, country code and phone come from `meta.profile` when it exists (a job not in `JOBS` loads as "Other" with that text).
  - Continue writes `setBoot({ sub: authState().user?.sub ?? local.getBoot().sub })`. `newMeta` accepts a null user (profile without `sub`/`email`/`picture`). Neither `newMeta` nor mounting the view throws.
  - `M1-edit-details.spec.ts` opens `#settings/details` after a reload and asserts the card shows the stored email.

## Risks / Trade-offs

- [A slow run of the previous account is still in flight] → D12 stops it from writing locally; its requests carry the old account's token, and a renewal never hands it the new account's token.
- [Restore timeout leaves an empty `paisaflow-<sub>` DB] → acceptable: no boot `sub` means it reads as signed out (R8).
- [S3 fails between budget and `putProfile`] → budget id `b-YYYY-MM` is deterministic; retry overwrites (TC-M1-115).
- [Async `signOut` after Delete my data] → must tolerate a closed/destroyed DB; token is null so no flush (G16, check in QA).
- [GIS has one callback per token client] → a late reply to a superseded request could settle the newer one (D7). The `sub` check still drops another account's token; the worst case is a failed tap that the user repeats. Check in task 4.1 whether a token client per request is needed.
- [Token leak] → token only in `google.ts` memory, never logged; TC-M1-N14 scans storage.

## Migration Plan

None: no stored-data shape changes. Rollback is reverting the branch.
