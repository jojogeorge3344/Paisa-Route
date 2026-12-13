# M1 Authentication & Onboarding — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M1 TDD | 1.0 | 13 December 2026 | Draft for development | M1 Authentication & Onboarding (screens S1, S2, S3; sign-out; S2 edit mode) |

## 1. Purpose

Let people sign in **only with their Google account**, decide whether they are a new or returning user from their own Google Drive, and collect the minimum details (name, job, mobile, monthly income) needed to set up their account and first budget (BRD §2). This document fixes the scope, the requirements covered, the technical decisions and the dependencies of the module. Structure is in *M1-HLD*, functions in *M1-LLD*, tests in *M1-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| S1 Login: brand panel, "Sign in with Google", theme and language icon buttons (before sign-in) | Email/password sign-in, create account, forgot password, demo users (removed, OP-M1-1) |
| `auth/google.js`: GIS token client, scope check, userinfo, `ensureToken()` silent renewal, "Tap to back up" state, `revoke()` (DP §4) | Drive REST calls, merge, outbox, sync status chip rendering (M7 `store/drive.js`, `store/sync.js`) |
| Session pointer and per-account database selection (`paisaflow-<sub>`) | IndexedDB wrapper internals (M7 `store/local.js`) |
| New device: Drive check for `paisaflow-meta.json` → restore → Dashboard, or onboarding (DP §4.4, §7.1–§7.3) | Download/merge of the files during restore (M7 `sync.restore()`) |
| Onboarding state and route guard (ONB-01, ONB-07, ONB-08) | Budget maths and the "Your budget plan is ready" card rendering (M3) |
| S2 Your details (onboarding and "Edit details" mode), S3 Monthly income, validation and exact messages (FRD §4.2, §4.3) | S11 Preferences profile card and Backup card (M6) |
| Creating meta with profile, prefs and seed types/categories; calling M3 `createInitialBudget` | Seed list contents (M6 CAT-03, TYP-03) |
| Sign out (FRD WF-07, AUTH-05) | Delete my data, which revokes the token (M6, DP §13.3) |
| — | Admin / Member roles (AUTH-06, superseded by ADR-001) |

## 3. Requirements covered

| ID | Summary | Priority | Status |
|---|---|---|---|
| AUTH-01 | Brand, value statement, single "Sign in with Google" button; no email or password fields | Must | Active |
| AUTH-02 | Google's own account chooser; PaisaFlow never sees a password | Must | Adapted (GIS token client, ADR-006) |
| AUTH-03 | Theme and language icon buttons on the login page; apply immediately | Must | Active (device keys, ADR-007) |
| AUTH-04 | Existing session skips the login page | Must | Adapted (boot pointer `localStorage['paisaflow-boot']` `sub`, ADR-007, M7 OP-M7-1) |
| AUTH-05 | Stay signed in until sign out; sign out → login page | Must | Adapted (silent renewal + "Tap to back up", ADR-006) |
| AUTH-06 | First account becomes Admin | — | **Superseded by ADR-001** |
| AUTH-07 | No sample or demo users on the production login page | Must | Active (OP-M1-1) |
| ONB-01 | Onboarding only on first login; no module until steps 2 and 3 are done | Must | Adapted (ADR-008) |
| ONB-02 | Step indicator "Step 2 of 3", "Step 3 of 3" | Should | Active |
| ONB-03 | Validation: name, job, mobile, income | Must | Active |
| ONB-04 | Clear message on error; typed values kept | Must | Active |
| ONB-05 | Income saved as this month's budget with default split; land on S5 with ready card | Must | Adapted (meta + `b-YYYY-MM`, with M3) |
| ONB-06 | Ready card "Add rent / EMI" / "Got it" | Should | Active (rendered by M3) |
| ONB-07 | Leave after step 2 → next login resumes at step 3 on any device | Must | Adapted (meta written at S2, ADR-008) |
| ONB-08 | Every later login opens the Dashboard | Must | Active |
| ONB-09 | Edit details later from Settings › Preferences | Must | Active (S2 edit mode) |
| ONB-10 | "Not you? Sign out" on onboarding screens | Should | Active |
| FRD §2.1, §2.2, §2.7, §4 | WF-01, WF-02, WF-07; S1–S3 fields, rules, messages | — | Adapted per DP |
| DP §4, §4.4, §7.1–§7.3 | GIS, scopes, userinfo, silent re-auth, revoke; new device | — | Active |
| NFR-02, NFR-03, NFR-04 | Responsive, accessible forms, no stored password/token | — | Active |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| GIS token client with `prompt: 'select_account'`; scopes `openid email profile drive.appdata`; access token in memory only; no refresh token; `ensureToken()` renews silently, else "Tap to back up to Google Drive"; renewed token must match the signed-in `sub`; no revoke on sign-out | **ADR-006** |
| One IndexedDB per Google account `paisaflow-<sub>`; device-level boot pointer `localStorage['paisaflow-boot'] = { sub, lang, theme }` (M7 `getBoot` / `setBoot` / `clearBootSub`); `sub` written only once local meta exists; sign-out keeps the database | **ADR-007** |
| New user = Drive list succeeded and no meta file; step derived from `profile.job`, `phone`, `monthlyIncome`, `onboardedAt`; meta created at S2 Continue; Drive failure never counts as "new" | **ADR-008** |
| Drive is the only store for user data; no server | ADR-001 |
| Writes go to IndexedDB first; only `store/sync.js` talks to Drive | ADR-002 |
| Vanilla JS views; pure validation functions in `domain/validation.js` | ADR-003 |
| Profile and budget records merge by `updatedAt` | ADR-018 |

## 5. Dependencies

| Depends on | For |
|---|---|
| Google Identity Services script (`https://accounts.google.com/gsi/client`) | Token client, account chooser, `hasGrantedAllScopes`, `revoke` |
| Google userinfo endpoint | `sub`, `email`, `name`, `picture` |
| M7 `config.js` | `GOOGLE_CLIENT_ID`, `SCOPES`, file name `paisaflow-meta.json` |
| M7 `store/local.js` | `getBoot()`, `setBoot()`, `clearBootSub()`, `open(sub)`, `close()`, `getMeta()`, `applyMerged()` (seeds, no restamp), `putProfile()`, `putPrefs()`, `putRecord('budgets', …)`, `getDevice()`, `on('change')` |
| M7 `store/sync.js`, `store/drive.js` | `restore()` (Drive list → `{found}`; downloads meta and every year file), `start()` background pull, `now()`, `stop()`, sync status |
| M7 `main.js` | Hash router; `guard(route, meta)` calls M1 `onboardingStep(meta)` before rendering a view; `go(route)` |
| M7 `i18n` | `t()` for all labels and messages; language list |
| M3 `domain/budget.js` | `createInitialBudget(ym, income, categories)`; S5 ready card on `#budget?ready=1` |
| M6 `domain/settings.js` | `seedMeta()` → `SEED_TYPES`, `SEED_CATEGORIES` (fixed ids `t-exp` … `t-sav`, `c-rent` … `c-borrowed`, M6-LLD §2.2); S11 "Edit details" link to `#settings/details`; Delete my data calls `revoke()` |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M1-1 | The mockup's `authPanel()` and submit handler contain email/password flows: `emailForm`, `pwForm` ("Welcome back", "Forgot password?"), `createForm` ("Create your account", "Create account", password meter), `resetForm` ("Reset your password", reset code, "Demo: no email is sent…" box), "Keep me signed in on this device", the dictionary string "Sample users are saved on this device only. Their password is demo1234.", demo users `@demo.app`, and the `CLOUD.na` text "Sign-in isn't available in this view…". These contradict AUTH-01, AUTH-02 and AUTH-07. | **Production removes all of them** (markup, handlers, `pwHash`/`pwScore`, dictionary strings, demo users). S1 has only the Google button. A build check greps the bundle for `password`, `demo1234`, `pwForm` (TC-M1-205). |
| OP-M1-2 | User has a token but Drive cannot be reached at first sign-in on a device (offline after the pop-up, timeout, Drive 5xx), so the app cannot tell new from returning. | **Block**: stay on S1 in "Restoring your data…" then show a proposed message with "Try again"; never start onboarding without a confirmed "no meta file" (ADR-008). If the device is offline before the tap, show the offline message and do not open the pop-up. Confirm wording. |
| OP-M1-3 | DP §7.1 creates the meta file after step 3, and DP §4.4 says "meta found → Dashboard". ONB-07 needs step 2 data in Drive. | Create meta at S2 Continue; route by profile fields (ADR-008): meta found with incomplete profile → S2/S3, complete → Dashboard. |
| OP-M1-4 | Messages not in FRD/DP: Drive unreachable, Drive scope not granted, pop-up blocked, offline before sign-in, wrong account on renewal. | Use the proposed texts in M1-LLD §5 (marked *proposed*); add to the i18n dictionary in 6 languages after business sign-off. |
| OP-M1-5 | Sign-out keeps the account's local database (no data loss of unsynced changes) and does not revoke the token. On a shared device the data stays readable in the browser profile. | Accept; *Delete my data* (M6) removes it. Mention in the privacy policy. |
| OP-M1-6 | FRD §4.3 says income is an "Integer > 0"; the mockup rounds a decimal (e.g. 45000.6 → 45001). | Round to the nearest rupee, then require > 0 (0.4 → 0 → "Enter your monthly income"). |
| OP-M1-7 | Seed type/category ids: DP uses `t-exp`, `c-food`; the mockup derives ids from names (`expense`, `food`). M3 already uses `c-salary`, `c-rent`, `c-food`, `c-sip`. | M1 uses M6's `SEED_TYPES` / `SEED_CATEGORIES` with DP-style ids; names, groups and default % as in the mockup (split totals 100%). |
| OP-M1-8 | The shared Traceability Matrix (AUTH-04 row) and Overall HLD §4.4 put the signed-in `sub` only in the IndexedDB `device` store; ADR-007 adds the `localStorage` boot pointer `paisaflow-boot` (`sub`) because the database name depends on the `sub`. | Done: the matrix AUTH-04 row and Overall HLD §4.4 cite ADR-007 and the boot pointer `paisaflow-boot`. |
| R-M1-1 | `drive.appdata` may need Google OAuth verification before public launch (DP R1). | Start verification in build phase 1. |
| R-M1-2 | Two new devices onboarding at the same moment both create `paisaflow-meta.json` in Drive. | M7 file lookup picks one file and merges the other; seed ids and `b-YYYY-MM` are deterministic, so records do not duplicate. |
