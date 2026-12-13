# M1 Auth & Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Finish Google-only sign-in with token renewal and sign-out, and the three-step first-login flow (S1 Login, S2 Your details, S3 Monthly income, S2 edit mode) on top of M7 storage/sync.
**Architecture:** `auth/google.ts` keeps the GIS token in module memory and exposes renewal/sign-out to M7 sync and M6. Pure rules live in `domain/validation.ts` and `domain/onboarding.ts` (unit-tested); the Svelte views `Login.svelte` and `Onboarding.svelte` call them plus M7 `store/local.ts` / `store/sync.ts`, and are covered by Playwright journeys with Google and Drive faked through `page.route`.
**Tech Stack:** Svelte 5 runes + strict TypeScript (ADR-024), Google Identity Services token client (ADR-006), Vitest + Playwright (ADR-022).
**Spec:** `Docs/LLD/M1-LLD.md`; `Docs/Test-Spec/M1-Test-Spec.md`; `Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md`; open points `Docs/TDD/M1-TDD.md` §6 / `Docs/TDD/PaisaFlow-Overall-TDD.md` §9.
**Already built (phase 1, reuse and extend):** `src/auth/google.ts` (`initAuth`, `signIn`, `authState`, sync `signOut`, `AuthErrorCode`, `User`, `request`/`settle` single-slot GIS wrapper), `src/auth/google.test.ts` (4 `signIn` tests, `fakeGis`, `freshAuth`), `src/auth/gis.d.ts`, `src/views/Login.svelte` (button, 6 error messages, `onSignedIn` prop), `src/config.ts` (`GOOGLE_CLIENT_ID`, `DRIVE_SCOPE`, `SCOPES`), `tests/e2e/login.spec.ts` (`FAKE_GIS` + `page.route` pattern; stays as is).
**Depends on (Overall LLD §7, built before M1):** M7 `store/local.ts` `getBoot`, `setBoot`, `clearBootSub`, `open`, `destroy`, `getMeta`, `putProfile`, `putPrefs`, `putRecord(list, rec)` (+ M7-LLD §1 `close`, `applyMerged`, `queue`, `outboxFiles`, `getDevice`, `on('change')`); M7 `store/sync.ts` `restore()`, `start()`, `stop()`, `now({interactive})` ("`restore` rejects on any Drive error; `{found:false}` only after a successful list"); M7 `main.ts` `go`, `guard`; M7 `t`, `money`, `LANGS`, `setLang`, `esc`, `toast`, `stepIndicator`, `setTheme`, `applyTheme`; M3 `createInitialBudget(ym, income, categories)` ("Returns a `b-YYYY-MM` record; caller saves it"); M6 `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta()`.
**M1 provides:** `ensureToken({interactive})` (M7 sync, M6 backup); `signIn()`, `signOut()`, `revoke()`, `authState()` (M7 `main.ts`, M6 delete my data); `onboardingStep(meta)` (M7 `guard`); also `renewInteractive()`, `invalidateToken()`, `onAuthState(fn)` (M1-LLD §1).

## Global Constraints

- Access token and expiry in `auth/google.ts` module variables only — never `localStorage`, cookies, IndexedDB, logs (ADR-006, DP §13.2).
- No refresh token, no client secret; no `revoke` on sign-out (ADR-006 §8).
- Scope exactly `openid email profile https://www.googleapis.com/auth/drive.appdata` (`SCOPES` from `config.ts`); Drive check via `hasGrantedAllScopes(resp, DRIVE_SCOPE)`.
- Cached token reused only if `expiresAt − now ≥ 60 000` ms; silent renewal uses `prompt: ""` + `login_hint: user.email`.
- Boot `sub` written only once local meta exists (after restore found, or S2 Continue) (ADR-007 §4).
- Layer rules L1–L6 (Overall LLD §3): views never call `store/drive.ts` or `fetch`; `domain/*` pure; every write through `store/local.ts`.
- Money integer rupees: `parseIncome` rounds then requires > 0 (OP-M1-6). Months `YYYY-MM` local time.
- Name ≥ 2 chars after `normaliseName`; +91 phone `/^[6-9]\d{9}$/`; other codes `/^\d{6,14}$/`; unknown code → `+91`; phone strips spaces and `-`.
- Every visible string via `t()` (dictionary for ml, en, hi, kn, ta, de); user text rendered with `{value}` / `esc()`, never `{@html}` (L5, ADR-020).
- Use the exact texts from M1-LLD §4; never invent wording.
- Tests: Vitest beside the code `src/**/<file>.test.ts` (fixed clock 2026-12-13); Playwright `tests/e2e/M1-<screen>.spec.ts`; Google and Drive faked via `vi.stubGlobal` / `page.route` — never real Google. `tests/e2e/login.spec.ts` stays.
- Views not yet built when M1 runs (M2 Dashboard): assert the hash `#dashboard`, not its content.
- No email/password, demo users or `demo1234` anywhere (OP-M1-1).

## Review Focus

1. **Pop-up blocked / user gesture lost.** `signIn()` and `renewInteractive()` must call `requestAccessToken` synchronously inside the tap (M6 starts `ensureToken({interactive:true})` before any `await`). Any `await` before it makes browsers block the pop-up. Test: Task 3 (`POPUP_BLOCKED`), Task 4 ("renewInteractive requests synchronously").
2. **Offline at first sign-in / Drive unreachable (OP-M1-2).** A failing or slow `restore()` must never count as "new user": no boot `sub`, no meta, and "Try again" must not open a new pop-up. Test: Task 7 (`TC-M1-N03` list rejects; 15 s timeout).
3. **Token expiry mid-session with concurrent callers.** `request()` has one `pending` slot; two overlapping `ensureToken()` calls (debounced push + chip tap) would leave the first promise hanging forever. Test: Task 4 ("concurrent renewals share one request").
4. **Second account on the same device.** Renewal pop-up picks another account → token must be dropped, state `needsTap`, `WRONG_ACCOUNT` emitted; switching accounts must open a separate `paisaflow-<sub>` DB. Test: Task 4 (TC-M1-022), Task 7 (TC-M1-112).
5. **Sign-out while sync hangs.** `sync.now()` can stall on a dead network; sign-out must still finish after 3 s with the token cleared and the DB kept. Test: Task 5 ("signOut does not wait longer than 3 s").

## File Structure

| File | Create/Modify | Responsibility | LLD |
|---|---|---|---|
| `src/domain/validation.ts` (+ `.test.ts`) | Create | `JOBS`, `COUNTRY_CODES`, `INCOME_CHIPS`, `normaliseName`, `normalisePhone`, `validateDetails`, `parseIncome` | §3.2 |
| `src/domain/onboarding.ts` (+ `.test.ts`) | Modify (M7 Task 8 creates it with `onboardingStep` only) | add `newMeta`, `currentYm`; verify `onboardingStep` | §3.3 |
| `src/auth/google.ts`, `google.test.ts`, `gis.d.ts` | Modify | state model, `onAuthState`, `ensureToken`, `renewInteractive`, `invalidateToken`, `signOut`, `revoke` | §2, §3.1 |
| `src/views/Login.svelte` | Modify | S1 full view, `startSession(user)` (`<script module>` export) | §3.4, §4.1 |
| `src/views/Onboarding.svelte` | Create | S2 (onboarding + edit), S3 | §3.5, §4.2, §4.3 |
| `src/i18n/dict.ts` (M7) | Modify | M1 strings in 6 languages | §4 |
| `src/main.ts` / `src/App.svelte` (M7) | Modify only if needed | route `#welcome`, `#welcome/income`, `#settings/details` to `Onboarding.svelte`; drop phase-1 `onSignedIn` wiring | Overall §6 |
| `tests/e2e/fake-google.ts` | Create (or reuse M7's Drive fake) | `fakeGoogle(page, opts)`: GIS script, userinfo, the five Drive REST calls | M7-LLD §5 |
| `tests/e2e/M1-login.spec.ts`, `M1-details.spec.ts`, `M1-income.spec.ts`, `M1-edit-details.spec.ts`, `M1-backup-tap.spec.ts` | Create | journeys TC-M1-1xx | §3.4–§5 |

## Tasks

### Task 1: Details and income validation (`domain/validation.ts`)
**Covers:** LLD §3.2; Test-Spec TC-M1-001…014; QA P04, P05, P06, P07, P09, N05–N11; OP-M1-6
**Files:** Create `src/domain/validation.ts`; Test `src/domain/validation.test.ts`
**Interfaces:** Produces
```ts
export const JOBS: readonly string[];                       // 8 values, LLD §3.2
export const COUNTRY_CODES: readonly [string, string][];    // 10 pairs, "+91","India" first
export const INCOME_CHIPS: readonly number[];               // [20000, 35000, 50000, 75000, 100000]
export function normaliseName(s: string | null | undefined): string;
export function normalisePhone(s: string | null | undefined): string;
export type Details = { name: string; job: string; phoneCc: string; phone: string };
export function validateDetails(f: { name: string; job: string; jobText?: string; cc: string; phone: string }):
  { ok: true; value: Details } | { ok: false; field: 'name' | 'job' | 'jobText' | 'phone'; message: string };
export function parseIncome(raw: unknown): { ok: true; value: number } | { ok: false; message: string };
```
- [ ] **Step 1: Write the failing test** — one `it` per Test-Spec id, e.g.
```ts
const base = { name: 'Akhil Raj', job: 'Student', cc: '+91', phone: '9876543210' };
it('TC-M1-001 / N05 one-char name', () => expect(validateDetails({ ...base, name: '  A  ' })).toEqual({ ok: false, field: 'name', message: 'Enter your full name' }));
it('TC-M1-002 / P04 P05', () => { expect(validateDetails({ ...base, name: '  Akhil    Raj ' })).toMatchObject({ ok: true, value: { name: 'Akhil Raj' } }); expect(validateDetails({ ...base, name: 'Al' }).ok).toBe(true); });
it('TC-M1-004 / N07', () => expect(validateDetails({ ...base, job: 'Other', jobText: '   ' })).toMatchObject({ field: 'jobText', message: 'Tell us what you do' }));
it('TC-M1-005 / P06', () => expect(validateDetails({ ...base, job: 'Other', jobText: ' Nurse ' })).toMatchObject({ value: { job: 'Nurse' } }));
it('TC-M1-007 unknown code treated as +91', () => expect(validateDetails({ ...base, cc: '+999', phone: '5876543210' })).toMatchObject({ field: 'phone', message: 'Enter a valid 10-digit mobile number' }));
it('TC-M1-011 / N10 first error only', () => expect(validateDetails({ name: 'A', job: '', cc: '+91', phone: '1' })).toMatchObject({ field: 'name' }));
it('TC-M1-013 rounds', () => { expect(parseIncome('45000.6')).toEqual({ ok: true, value: 45001 }); expect(parseIncome('0.4')).toEqual({ ok: false, message: 'Enter your monthly income' }); });
it('TC-M1-014 / P09', () => { expect(parseIncome('1,00,000')).toEqual({ ok: true, value: 100000 }); expect(INCOME_CHIPS).toEqual([20000, 35000, 50000, 75000, 100000]); });
```
  plus TC-M1-003 (`''`, `'Pilot'`), 006 (`'98765-43210'`, `'98765 43210'` → `'9876543210'`), 008, 009 (`"Enter a valid mobile number"`), 010, 012 (`''`,`'0'`,`'-500'`,`'abc'`) with the inputs from the Test-Spec table.
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/validation.test.ts` → "Failed to resolve import ./validation.ts".
- [ ] **Step 3: Implement** all exports in `src/domain/validation.ts` exactly per LLD §3.2 (check order name → job → phone; constants copied verbatim).
- [ ] **Step 4: Run, expect PASS** — same command → all tests passed.
- [ ] **Step 5: Commit** — `git add src/domain/validation.ts src/domain/validation.test.ts` · `git commit -m "M1: details and income validation"`

### Task 2: Onboarding step and new meta (`domain/onboarding.ts`)
**Covers:** LLD §2 (meta shape), §3.3; Test-Spec TC-M1-015, 016, 017, 018; ADR-008; OP-M1-3, OP-M1-7
**Files:** Modify `src/domain/onboarding.ts` (M7 Task 8 already created it with `onboardingStep`; add `newMeta`, `currentYm`, keep `onboardingStep` and run these tests against it); Test `src/domain/onboarding.test.ts`; verify `src/main.test.ts` (M7) for TC-M1-017
**Interfaces:** Consumes M6 `seedMeta(): { types, categories }`; types `Meta`, `Profile`, `Prefs` as exported by M7 (type-only import). Produces
```ts
export function onboardingStep(meta: Meta | null | undefined): 'details' | 'income' | 'done';
export function newMeta(user: User, details: Details, prefs: { lang?: string; theme?: string },
  seeds: { types: Type[]; categories: Category[] }, now: number, deviceId: string): Meta;
export function currentYm(now: Date): string;   // "YYYY-MM", local time
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M1-015 details', () => { expect(onboardingStep(null)).toBe('details'); expect(onboardingStep({ profile: { phone: '9876543210' } } as Meta)).toBe('details'); expect(onboardingStep({ profile: { job: 'Student' } } as Meta)).toBe('details'); });
it('TC-M1-016 income/done', () => { /* (a) no monthlyIncome → 'income'; (b) 50000, no onboardedAt → 'income'; (c) both → 'done' */ });
it('TC-M1-018 newMeta', () => {
  const m = newMeta({ sub: '1098', email: 'akhil@gmail.com', name: 'G', picture: 'p' }, { name: 'Akhil Raj', job: 'Student', phoneCc: '+91', phone: '9876543210' }, { lang: 'ml' }, seedMeta(), 1797177600000, 'd-1');
  expect(m.profile).toEqual({ sub: '1098', email: 'akhil@gmail.com', name: 'Akhil Raj', picture: 'p', job: 'Student', phoneCc: '+91', phone: '9876543210', updatedAt: 1797177600000 });
  expect(m.types.map((t) => t.id)).toEqual(['t-exp', 't-inc', 't-rcv', 't-pay', 't-sav']);
  expect(m.categories.every((c) => c.deviceId === 'seed' && c.updatedAt === 0)).toBe(true);
  expect(m.prefs).toMatchObject({ lang: 'ml', currency: '₹', miniSidebar: false });
  expect(m).toMatchObject({ schema: 1, fixed: [], budgets: [], sync: { lastWriter: 'd-1', writtenAt: 1797177600000 } });
});
it('currentYm local time', () => expect(currentYm(new Date(2026, 11, 13))).toBe('2026-12'));
```
  TC-M1-017: if `src/main.test.ts` lacks the four `guard` cases (`#reports`→`#welcome/income`, `#welcome`→`#dashboard`, `#budget?ready=1` and `#settings/details` kept), add them there.
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/onboarding.test.ts` → import of `./onboarding.ts` fails.
- [ ] **Step 3: Implement** in `src/domain/onboarding.ts` per LLD §3.3; `newMeta` sets `prefs.lang = prefs.lang || 'en'`, `theme` as passed (view resolves it, Task 8), seeds copied as given.
- [ ] **Step 4: Run, expect PASS** — `npx vitest run src/domain/onboarding.test.ts src/main.test.ts` → all passed.
- [ ] **Step 5: Commit** — `git add src/domain/onboarding.ts src/domain/onboarding.test.ts src/main.test.ts` · `git commit -m "M1: onboarding step and new meta"`

### Task 3: Sign-in hardening and auth state events
**Covers:** LLD §2 (module state), §3.1 `signIn`; Test-Spec TC-M1-019, 020; QA N01, N04; OP-M1-4
**Files:** Modify `src/auth/google.ts`, `src/auth/gis.d.ts`; Test `src/auth/google.test.ts`
**Interfaces:** Produces
```ts
export type AuthErrorCode = 'CANCELLED' | 'POPUP_BLOCKED' | 'OFFLINE' | 'NO_DRIVE_SCOPE' | 'NETWORK' | 'GIS_LOAD' | 'WRONG_ACCOUNT';
export type AuthStateName = 'signedOut' | 'ready' | 'needsTap';
export function authState(): { user: User | null; state: AuthStateName };
export function onAuthState(fn: (s: { user: User | null; state: AuthStateName; error?: 'WRONG_ACCOUNT' }) => void): () => void;
```
`gis.d.ts`: `requestAccessToken(opts?: { prompt?: string; login_hint?: string })`; `revoke(token: string, done?: () => void): void`.
- [ ] **Step 1: Write the failing test** — extend `fakeGis` to take `resps: object[]` (one per request), an `errorType` that calls `cfg.error_callback({ type })`, and to record `requestAccessToken` opts in `calls`; existing 4 tests keep passing.
```ts
it('TC-M1-019 / N01 popup_closed via error_callback → CANCELLED', ...rejects.toMatchObject({ code: 'CANCELLED' }));
it('TC-M1-019 access_denied response → CANCELLED', ...);
it('maps popup_failed_to_open → POPUP_BLOCKED', ...);
it('TC-M1-020 / N04 no Drive scope: userinfo not called, no token', async () => { /* rejects NO_DRIVE_SCOPE; expect(fetch).not.toHaveBeenCalled(); expect(auth.authState().state).toBe('signedOut') */ });
it('onAuthState emits ready after signIn and unsubscribes', ...);
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/auth/google.test.ts` → `onAuthState is not a function`.
- [ ] **Step 3: Implement** a module `state` variable plus `emit()` in `src/auth/google.ts`; `signIn` sets `state = 'ready'` and emits; `authState()` returns `{ user, state }`.
- [ ] **Step 4: Run, expect PASS** — same command → all passed.
- [ ] **Step 5: Commit** — `git add src/auth/google.ts src/auth/gis.d.ts src/auth/google.test.ts` · `git commit -m "M1: sign-in error mapping and auth state events"`

### Task 4: Token renewal (`ensureToken`, `renewInteractive`, `invalidateToken`)
*M7 Task 8 adds a minimal `ensureToken`/`invalidateToken`; replace it with the full M1-LLD §3.1 version here and keep M7's tests passing (drop M7's duplicate "invalidateToken forces renewal" test in favour of this one).*
**Covers:** LLD §3.1 `ensureToken`, `acceptRenewal`, `renewInteractive`, `invalidateToken`, §5 rows "Silent renewal fails", "another account", "401/403"; Test-Spec TC-M1-021, 022; ADR-006 §5–§7; Review Focus 1, 3, 4
**Files:** Modify `src/auth/google.ts`, the M7 sync chip component and its test (find with `grep -rln "chipText" src/ui src/store`); Test `src/auth/google.test.ts`
**Interfaces:** Produces (M1-LLD §3.1 wins over Overall §7 "or rejects": failures resolve `null`)
```ts
export function ensureToken(opts?: { interactive?: boolean }): Promise<string | null>;
export function renewInteractive(): Promise<string | null>;
export function invalidateToken(): void;
```
- [ ] **Step 1: Write the failing test** (use `vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-13T10:00:00'))`, sign in first with `expires_in`)
```ts
it('TC-M1-021a 5 min left → cached, GIS not called', ...expect(calls).toHaveLength(1) /* sign-in only */);
it('TC-M1-021b 30 s left → silent renewal, same sub → new token, ready', async () => { expect(await auth.ensureToken()).toBe('t2'); expect(calls[1]).toEqual({ prompt: '', login_hint: 'a@b.c' }); expect(auth.authState().state).toBe('ready'); });
it('TC-M1-021c expired, silent errors popup_failed_to_open → null, needsTap', ...);
it('TC-M1-022 renewed sub differs → null, token dropped, needsTap, WRONG_ACCOUNT emitted', async () => { /* listener gets { state: 'needsTap', error: 'WRONG_ACCOUNT' }; next ensureToken() requests again */ });
it('invalidateToken forces renewal on next ensureToken', ...);
it('renewInteractive requests synchronously (gesture kept)', () => { auth.renewInteractive(); expect(calls).toHaveLength(2); });
it('ensureToken({interactive:true}) delegates to renewInteractive', ...);
it('concurrent renewals share one request', async () => { const [a, b] = await Promise.all([auth.ensureToken(), auth.ensureToken()]); expect(a).toBe(b); expect(calls).toHaveLength(2); });
```
- [ ] **Step 1b: Write the failing chip test (D-36):** `it('TC-M1-022 chip shows WRONG_ACCOUNT banner', ...)` — after `onAuthState` emits `{ state: 'needsTap', error: 'WRONG_ACCOUNT' }` with `email: 'a@b.c'`, the chip text is "Choose a@b.c to back up this account's data."; a later `{ state: 'ready' }` clears it. Implement in Step 3 by subscribing the chip to `onAuthState`.
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/auth/google.test.ts` → `ensureToken is not a function`.
- [ ] **Step 3: Implement** in `src/auth/google.ts`: `ensureToken`, a private `acceptRenewal(resp)` (scope check, userinfo, `sub` compare) and `renewInteractive` per LLD §3.1; an in-flight renewal promise is reused so `pending` is never overwritten; `renewInteractive` reaches `requestAccessToken` with no `await` before it.
- [ ] **Step 4: Run, expect PASS** — same command → all passed.
- [ ] **Step 5: Commit** — `git add src/auth/google.ts src/auth/google.test.ts` · `git commit -m "M1: silent token renewal and wrong-account guard"`

### Task 5: `revoke` and full `signOut`
*`revoke`: M6 Task 7 adds it; verify against these tests and skip implementation if they pass.*
**Covers:** LLD §3.1 `signOut`, `revoke`; FRD WF-07; Test-Spec TC-M1-111 (unit part); QA P11 (unit part); ADR-006 §8, ADR-007 §5; OP-M1-5; Review Focus 5
**Files:** Modify `src/auth/google.ts`; Test `src/auth/google.test.ts` (`vi.mock('../store/local.ts')`, `vi.mock('../store/sync.ts')`, stub `location`)
**Interfaces:** Consumes `local.outboxFiles()`, `local.clearBootSub()`, `local.close()`, `sync.now({interactive})`, `sync.stop()`. Produces `export async function signOut(): Promise<void>`; `export async function revoke(): Promise<void>`.
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M1-111 signOut clears token and boot sub, keeps DB, no revoke', async () => { await auth.signOut(); expect(local.clearBootSub).toHaveBeenCalled(); expect(local.close).toHaveBeenCalled(); expect(local.destroy).not.toHaveBeenCalled(); expect(sync.stop).toHaveBeenCalled(); expect(google.accounts.oauth2.revoke).not.toHaveBeenCalled(); expect(auth.authState()).toEqual({ user: null, state: 'signedOut' }); expect(location.hash).toBe(''); });
it('signOut flushes outbox first when token valid', ...expect(sync.now).toHaveBeenCalledBefore(sync.stop));
it('signOut does not wait longer than 3 s', async () => { sync.now.mockReturnValue(new Promise(() => {})); const p = auth.signOut(); await vi.advanceTimersByTimeAsync(3000); await expect(p).resolves.toBeUndefined(); });
it('revoke calls GIS revoke with the token; no-op without token', ...);
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/auth/google.test.ts` → `clearBootSub` not called / `revoke is not a function`.
- [ ] **Step 3: Implement** `signOut` per LLD §3.1 (3 s `Promise.race`, errors ignored) and `revoke` in `src/auth/google.ts`; grep callers of `signOut` (`src/App.svelte` phase-1 shell / M7 shell) and `await` it.
- [ ] **Step 4: Run, expect PASS** — `npx vitest run src/auth` → all passed.
- [ ] **Step 5: Commit** — `git add src/auth/google.ts src/auth/google.test.ts src/App.svelte` · `git commit -m "M1: sign out and revoke"`

### Task 6: S1 Login screen (static view, errors, theme, language)
**Covers:** LLD §4.1; AUTH-01, AUTH-03, AUTH-07; Test-Spec TC-M1-019 (S1 text), 108, 202; QA N01, N02, N04, P03; OP-M1-1, OP-M1-4
**Files:** Modify `src/views/Login.svelte`, `src/i18n/dict.ts`; Create `tests/e2e/fake-google.ts`, `tests/e2e/M1-login.spec.ts`
**Interfaces:** Consumes `t`, `LANGS`, `setLang(code)`, `setTheme(v)`, `initAuth`, `signIn`. Produces test helper
```ts
export async function fakeGoogle(page: Page, opts?: { gis?: { error?: string; granted?: boolean; silentFailures?: number };
  user?: { sub: string; email: string; name: string; picture?: string }; drive?: { files?: Record<string, unknown>; listFails?: boolean } }):
  Promise<{ uploads: { name: string; body: unknown }[] }>;
```
(routes `https://accounts.google.com/gsi/client`, `.../oauth2/v3/userinfo`, and the five Drive calls of M7-LLD §5; if M7 already ships a Drive fake under `tests/e2e/`, import it and add only the GIS/userinfo part.)
- [ ] **Step 1: Write the failing test** in `tests/e2e/M1-login.spec.ts`
```ts
test('TC-M1-N01 cancelled pop-up', async ({ page }) => { await fakeGoogle(page, { gis: { error: 'popup_closed' } }); /* click */ await expect(page.getByRole('alert')).toHaveText('Sign-in was cancelled.'); });
test('TC-M1-N02 offline: no pop-up', async ({ page, context }) => { await context.setOffline(true); /* click */ await expect(page.getByRole('alert')).toHaveText("You're offline. Connect to the internet to sign in."); });
test('TC-M1-N04 Drive box unticked', ...toHaveText('PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.'));
test('TC-M1-P03 theme and language persist', async ({ page }) => { /* theme button aria-label "Dark mode" toggles data-theme; Language menu → Deutsch re-translates heading; Esc closes menu; reload keeps lang/theme */ });
test('OP-M1-1 no password or demo UI', async ({ page }) => { await expect(page.locator('input[type=password], input[type=email]')).toHaveCount(0); });
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-login.spec.ts` → theme/Language buttons not found.
- [ ] **Step 3: Implement** in `src/views/Login.svelte`: brand panel (≥ 900 px), theme and language buttons (signed out → `setBoot` only, via M7 `setTheme`/`setLang`), all texts of LLD §4.1 through `t()`; add missing M1 strings to `src/i18n/dict.ts` (translations from the mockup dictionary; proposed texts see Q-1); remove the file's `shortcut:` comment.
- [ ] **Step 4: Run, expect PASS** — `npx playwright test tests/e2e/M1-login.spec.ts tests/e2e/login.spec.ts` → passed (desktop + mobile).
- [ ] **Step 5: Commit** — `git add src/views/Login.svelte src/i18n/dict.ts tests/e2e/fake-google.ts tests/e2e/M1-login.spec.ts` · `git commit -m "M1: S1 login view with theme, language and errors"`

### Task 7: `startSession` — restore or onboard after sign-in
**Covers:** LLD §3.4, §5 rows "Drive list or restore fails", "meta but entries fail", "reload on S2"; WF-01, WF-02, AUTH-04; Test-Spec TC-M1-023, 101, 105, 107, 109, 112, 116; QA P01, P02, N03, N14; OP-M1-2; ADR-007, ADR-008; Review Focus 2, 4
**Files:** Modify `src/views/Login.svelte` (`<script module>`), `src/App.svelte`/`src/main.ts` only to remove phase-1 `onSignedIn`; Test `tests/e2e/M1-login.spec.ts`
**Interfaces:** Consumes `local.open(sub)`, `local.getMeta()`, `local.putProfile(patch)`, `local.setBoot(patch)`, `sync.restore(): Promise<{ found: boolean }>`, `sync.start()`, `go(route)`, `applyTheme`. Produces `export async function startSession(user: User): Promise<void>` (module export of `Login.svelte`).
- [ ] **Step 1: Write the failing test** (append to `M1-login.spec.ts`; `page.clock.setFixedTime(new Date('2026-12-13T10:00:00'))`)
```ts
test('TC-M1-P01 / 101 new user → S2, boot sub not written', async ({ page }) => { await fakeGoogle(page, { drive: { files: {} } }); /* click */ await expect(page.getByText('Restoring your data…')).toBeVisible(); await expect(page).toHaveURL(/#welcome$/); expect(await page.evaluate(() => JSON.parse(localStorage['paisaflow-boot'] ?? '{}').sub ?? null)).toBeNull(); });
test('TC-M1-P02 / 105 onboarded meta in Drive → #dashboard, S2/S3 never shown', ...);
test('TC-M1-N03 / 107 Drive list fails → message + Try again, no new pop-up', async ({ page }) => { /* listFails → alert "Couldn't reach Google Drive to check for your data. Check your connection and try again."; no meta in IndexedDB; flip listFails, click "Try again" → routed; GIS request count still 1 */ });
test('TC-M1-116 Drive prefs.lang de overrides boot ml', ...expect boot lang 'de');
test('TC-M1-N14 / 023 token string nowhere', async ({ page }) => { /* token 'ya29.FAKE-TOKEN'; scan localStorage, document.cookie, IndexedDB device store → not found */ });
test('TC-M1-109 boot sub + onboarded local meta, offline → #dashboard, no GIS/Drive call before paint', ...);
test('TC-M1-112 account B sees none of A’s data; A’s DB unchanged', ...);
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-login.spec.ts` → stays on the phase-1 "Signed in with Google" card.
- [ ] **Step 3: Implement** `startSession` per LLD §3.4: existing meta → refresh email/picture, `setBoot({sub})`, `applyPrefs`, `#dashboard`, `sync.start()`; else spinner, `restore()` raced against 15 s → `DRIVE_UNREACHABLE` + "Try again" (re-runs `startSession`, no `signIn`); found → as existing; not found → keep user for S2, `#welcome`. `applyPrefs` = apply theme + language and `setBoot({ lang, theme })` (see Q-2).
- [ ] **Step 4: Run, expect PASS** — `npx playwright test tests/e2e/M1-login.spec.ts` → passed.
- [ ] **Step 5: Commit** — `git add src/views/Login.svelte src/App.svelte src/main.ts tests/e2e/M1-login.spec.ts` · `git commit -m "M1: restore-or-onboard session start"`

### Task 8: S2 Your details (onboarding mode)
**Covers:** LLD §3.5 "S2 Continue", §4.2; ONB-02–ONB-05, ONB-10; Test-Spec TC-M1-102, 104 (S2 part); QA P04, P05, P06, P07, N05–N10; OP-M1-7
**Files:** Create `src/views/Onboarding.svelte`; Modify `src/i18n/dict.ts`, M7 route table if `#welcome` is not mapped; Test `tests/e2e/M1-details.spec.ts`
**Interfaces:** Consumes `validateDetails`, `JOBS`, `COUNTRY_CODES` (Task 1), `newMeta` (Task 2), `seedMeta()`, `local.getMeta()`, `local.getBoot()`, `local.getDevice()`, `local.applyMerged(META_FILE, file)`, `local.putProfile`, `local.putPrefs`, `local.setBoot`, `go`, `stepIndicator`. Produces default component `Onboarding.svelte` with `$props()` `{ edit?: boolean }`, showing S2 on `#welcome`/`#settings/details` and S3 on `#welcome/income`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M1-P04 / 102 valid details → meta, seeds, outbox, boot sub, S3', async ({ page }) => { /* name "  Akhil    Raj ", Student, +91, "98765-43210", Continue → #welcome/income, "Step 3 of 3 · Monthly income"; IndexedDB meta.profile.name "Akhil Raj", phone "9876543210"; type ids t-exp…t-sav with updatedAt 0, deviceId "seed"; outbox has paisaflow-meta.json; boot sub "1098" */ });
test('TC-M1-P05 name "Al" accepted', ...); test('TC-M1-P06 Other + " Nurse " → job "Nurse"', ...); test('TC-M1-P07 +971 123456 and +44 12345678901234', ...);
test('TC-M1-N08 / 104 invalid +91 mobile keeps typed values, focus on mobile, nothing saved', async ({ page }) => { /* banner "Enter a valid 10-digit mobile number"; inputs keep "Akhil Raj", Student, +91, "123"; focused = Mobile number; no meta in IndexedDB */ });
test('TC-M1-N05 / N06 / N07 / N09 / N10 first error only', ...);  // exact texts from LLD §4.2
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-details.spec.ts` → "Tell us about you" heading not found.
- [ ] **Step 3: Implement** S2 per LLD §3.5/§4.2 in `src/views/Onboarding.svelte`: prefill name from the pending Google user; "Your job" only when "Other"; on error keep draft, show banner (`role="alert"`), focus `r.field`; Continue creates meta (seeds via `applyMerged` + `queue` as M7-LLD requires, then `putProfile`/`putPrefs` with `theme: boot.theme || deviceTheme()`), `setBoot({sub})`, `go('#welcome/income')`; "Not you? Sign out" → `signOut()`.
- [ ] **Step 4: Run, expect PASS** — `npx playwright test tests/e2e/M1-details.spec.ts` → passed.
- [ ] **Step 5: Commit** — `git add src/views/Onboarding.svelte src/i18n/dict.ts tests/e2e/M1-details.spec.ts` · `git commit -m "M1: S2 your details"`

### Task 9: S3 Monthly income, routing and sign out from onboarding
**Covers:** LLD §3.5 "S3 Show my budget plan", §3.3 guard, §3.4 "After a merge", §4.3; ONB-01, ONB-05–ONB-07, ONB-10, WF-07; Test-Spec TC-M1-103, 104 (S3 part), 106, 110, 111, 115; QA P08, P09, P10, N11, N12, P11; ADR-008
**Files:** Modify `src/views/Onboarding.svelte`, `src/i18n/dict.ts`; Test `tests/e2e/M1-income.spec.ts`
**Interfaces:** Consumes `parseIncome`, `INCOME_CHIPS` (Task 1), `currentYm` (Task 2), `createInitialBudget(ym, income, categories)` (M3), `local.putRecord('budgets', rec)`, `local.putProfile`, `money`, `toast`, `go`, `signOut`.
- [ ] **Step 1: Write the failing test** (clock 2026-12-13; start from a seeded IndexedDB meta with job + phone, boot sub set)
```ts
test('TC-M1-P08 / 103 chip ₹50,000 → b-2026-12, onboarded, #budget?ready=1, toast', async ({ page }) => { /* chip "₹50,000"; "Show my budget plan"; URL #budget?ready=1; toast "Welcome to PaisaFlow, Akhil!"; meta.budgets one b-2026-12 salary 50000; profile.monthlyIncome 50000, onboardedAt set */ });
test('TC-M1-P09 "1,00,000" accepted as 100000', ...);
test('TC-M1-N11 "", "0", "-500", "abc", "0.4" → "Enter your monthly income", value kept, no budget', ...);
test('TC-M1-P10 / 106a Drive meta without income on new device → #welcome/income', ...);
test('TC-M1-106b other device finishes onboarding → merge moves this device to #dashboard', ...);
test('TC-M1-N12 / 110 #tracker during income step → #welcome/income', ...);
test('TC-M1-P11 / 111 "Not you? Sign out" → S1, boot sub null, lang/theme kept, DB paisaflow-1098 exists', ...);
test('TC-M1-115 putProfile fails after budget → reopen S3, still one b-2026-12', async ({ page }) => { /* addInitScript wraps IDBObjectStore.prototype.put to throw once when value.profile?.onboardedAt is set */ });
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-income.spec.ts` → "How much do you get each month?" not found.
- [ ] **Step 3: Implement** S3 in `src/views/Onboarding.svelte` per LLD §3.5/§4.3: autofocus field, chips via `money`, budget written **before** `putProfile({ monthlyIncome, onboardedAt })`, then `go('#budget?ready=1')` and toast with `firstName`.
- [ ] **Step 4: Run, expect PASS** — `npx playwright test tests/e2e/M1-income.spec.ts` → passed.
- [ ] **Step 5: Commit** — `git add src/views/Onboarding.svelte src/i18n/dict.ts tests/e2e/M1-income.spec.ts` · `git commit -m "M1: S3 monthly income and first budget"`

### Task 10: S2 edit mode (`#settings/details`)
**Covers:** LLD §3.2 (stored job not in `JOBS` → "Other"), §3.5 "S2 Save details", §4.2; ONB-09; Test-Spec TC-M1-113; QA P12, N13
**Files:** Modify `src/views/Onboarding.svelte`; Test `tests/e2e/M1-edit-details.spec.ts`
**Interfaces:** Consumes `validateDetails`, `local.putProfile`, `toast`, `go`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M1-P12 / 113 edit job to Other + Nurse', async ({ page }) => { /* onboarded meta; goto #settings/details; heading "Edit your details"; no "Step 2 of 3"; "Cancel" visible; Other + "Nurse"; "Save details" → toast "Details saved"; URL #settings/prefs; profile.job "Nurse", monthlyIncome unchanged */ });
test('stored job "Nurse" loads as Other + Your job "Nurse"', ...);
test('TC-M1-N13 Cancel discards name change → #settings/prefs, profile unchanged', ...);
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-edit-details.spec.ts` → "Edit your details" not found.
- [ ] **Step 3: Implement** the `edit` branch in `src/views/Onboarding.svelte` per LLD §3.5 "S2 Save details" and §4.2.
- [ ] **Step 4: Run, expect PASS** — same command → passed.
- [ ] **Step 5: Commit** — `git add src/views/Onboarding.svelte tests/e2e/M1-edit-details.spec.ts` · `git commit -m "M1: edit details from preferences"`

### Task 11: "Tap to back up" renewal journey
**Covers:** LLD §4.4, §5 "Silent renewal fails"; AUTH-05; Test-Spec TC-M1-114; ADR-006 §5
**Files:** Test `tests/e2e/M1-backup-tap.spec.ts` (implementation is Tasks 4 + M7 chip; fix only M1 code if it fails)
**Interfaces:** Consumes M7 sync chip (`role="status"`, button in state `token`) → `sync.now({interactive:true})` → `ensureToken({interactive:true})`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M1-114 expired token, silent renewal blocked → banner, tap uploads outbox', async ({ page }) => { /* onboarded, signed in; page.clock.fastForward('01:01:00'); fakeGoogle gis.silentFailures 1; edit details (local change) → chip "Tap to back up to Google Drive"; click it → uploads include paisaflow-meta.json; chip no longer shows the tap text */ });
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M1-backup-tap.spec.ts` → fails if any part of the chain is missing (if it passes at once, keep it as the regression test and note that in the commit).
- [ ] **Step 3: Implement** — only fixes in `src/auth/google.ts` the failure points to.
- [ ] **Step 4: Run, expect PASS** — same command → passed.
- [ ] **Step 5: Commit** — `git add tests/e2e/M1-backup-tap.spec.ts src/auth/google.ts` · `git commit -m "M1: tap-to-back-up renewal journey"`

### Task 12: Full-module verification and traceability
**Covers:** all of the above; TC-M1-205 (bundle grep), OP-M1-1
**Files:** Modify `src/auth/google.ts` (remove the `shortcut:` comment lines 3–4 once `ensureToken`, `renewInteractive`, `invalidateToken`, `revoke` exist); `Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md` only if behaviour or text changed.
- [ ] **Step 1:** `npm run check` → 0 errors.
- [ ] **Step 2:** `npm test` → all Vitest files pass.
- [ ] **Step 3:** `npm run e2e` → all Playwright specs pass (desktop + mobile), including `tests/e2e/login.spec.ts`.
- [ ] **Step 4:** `npm run build`, then grep the entry chunk(s) in `dist/` for `password|demo1234|pwForm|createForm|resetForm|Forgot password|@demo.app` → no match (see Q-4); `grep -rn "shortcut:" src/auth src/views/Login.svelte` → nothing.
- [ ] **Step 5: Commit** — `git add src/auth/google.ts Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md` · `git commit -m "M1: verification, remove phase-1 shortcut"`

**Traceability (every QA case):**

| QA id | Task | Test |
|---|---|---|
| TC-M1-P01 | 7 | M1-login.spec `TC-M1-P01 / 101` |
| TC-M1-P02 | 7 | M1-login.spec `TC-M1-P02 / 105` |
| TC-M1-P03 | 6 | M1-login.spec `TC-M1-P03` (screen-reader / real-device part of TC-M1-202 manual) |
| TC-M1-N01 | 3, 6 | google.test `TC-M1-019 …`; M1-login.spec `TC-M1-N01` |
| TC-M1-N02 | 6 | M1-login.spec `TC-M1-N02`; google.test `rejects OFFLINE` (existing) |
| TC-M1-N03 | 7 | M1-login.spec `TC-M1-N03 / 107` |
| TC-M1-N04 | 3, 6 | google.test `TC-M1-020 / N04`; M1-login.spec `TC-M1-N04` |
| TC-M1-P04 | 1, 8 | validation.test `TC-M1-002 / P04 P05`, `TC-M1-006`; M1-details.spec `TC-M1-P04 / 102` |
| TC-M1-P05 | 1, 8 | validation.test `TC-M1-002`; M1-details.spec `TC-M1-P05` |
| TC-M1-P06 | 1, 8 | validation.test `TC-M1-005 / P06`; M1-details.spec `TC-M1-P06` |
| TC-M1-P07 | 1, 8 | validation.test `TC-M1-010`; M1-details.spec `TC-M1-P07` |
| TC-M1-N05 | 1, 8 | validation.test `TC-M1-001 / N05`; M1-details.spec `TC-M1-N05` |
| TC-M1-N06 | 1, 8 | validation.test `TC-M1-003`; M1-details.spec `TC-M1-N06` |
| TC-M1-N07 | 1, 8 | validation.test `TC-M1-004 / N07`; M1-details.spec `TC-M1-N07` |
| TC-M1-N08 | 1, 8 | validation.test `TC-M1-007`, `TC-M1-008`; M1-details.spec `TC-M1-N08 / 104` |
| TC-M1-N09 | 1, 8 | validation.test `TC-M1-009`; M1-details.spec `TC-M1-N09` |
| TC-M1-N10 | 1, 8 | validation.test `TC-M1-011 / N10`; M1-details.spec `TC-M1-N10` |
| TC-M1-P08 | 9 | M1-income.spec `TC-M1-P08 / 103` |
| TC-M1-P09 | 1, 9 | validation.test `TC-M1-014 / P09`; M1-income.spec `TC-M1-P09` |
| TC-M1-N11 | 1, 9 | validation.test `TC-M1-012`, `TC-M1-013`; M1-income.spec `TC-M1-N11` |
| TC-M1-P10 | 2, 9 | onboarding.test `TC-M1-016`; M1-income.spec `TC-M1-P10 / 106a` |
| TC-M1-N12 | 2, 9 | main.test TC-M1-017; M1-income.spec `TC-M1-N12 / 110` |
| TC-M1-P11 | 5, 9 | google.test `TC-M1-111 …`; M1-income.spec `TC-M1-P11 / 111` |
| TC-M1-P12 | 10 | M1-edit-details.spec `TC-M1-P12 / 113` |
| TC-M1-N13 | 10 | M1-edit-details.spec `TC-M1-N13` |
| TC-M1-N14 | 7 | M1-login.spec `TC-M1-N14 / 023` |

Manual only (Test-Spec): TC-M1-201 (Google's real chooser with two accounts — tests never call real Google), TC-M1-203 (70 min real token life on a device), TC-M1-204 (real phone + laptop), TC-M1-206 (screen reader, touch targets); TC-M1-202, TC-M1-205 are automated in part (Tasks 6, 12).

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

- **Q-1** Ship proposed texts; English fallback; listed for sign-off (D-01, D-02, D-31).
- **Q-2** `applyPrefs` calls M7 `setLangLocal(code)` (D-32).
- **Q-3** `newMeta` resolves `'auto'` with `deviceTheme()` (D-33).
- **Q-4** TC-M1-205 greps the entry chunk and `src/` only (D-34).
- **Q-5** Keep phase-1 NETWORK / GIS_LOAD texts; add to M1-LLD proposed texts (D-35).
- **Q-6** M1 Task 4 subscribes the M7 sync chip to `onAuthState` and shows the WRONG_ACCOUNT banner; add `onAuthState` to Overall §7 (D-36).

## Self-review

- Coverage: every M1-LLD §3 function has a task (`initAuth`/`signIn` existing + Task 3; `ensureToken`/`renewInteractive`/`invalidateToken` Task 4; `signOut`/`revoke` Task 5; validation Task 1; onboarding Task 2; `startSession` Task 7; S2/S3/edit Tasks 8–10). All 26 QA cases are mapped; all Test-Spec 0xx/1xx ids appear in a task; 2xx are manual with reasons. Gaps fixed while writing: TC-M1-017 (guard is M7 code) assigned to `src/main.test.ts`; the 15 s restore timeout is M1's (only M1-LLD states it); TC-M1-115 made testable with an IndexedDB `put` hook.
- Types: `Details` (Task 1) is the `details` argument of `newMeta` (Task 2) and the S2 write; `User` comes from `google.ts`; `ensureToken` returns `string | null` per M1-LLD (module LLD wins over Overall §7 "or rejects"); `AuthErrorCode` gains `WRONG_ACCOUNT` used by Task 4 and Q-6.
