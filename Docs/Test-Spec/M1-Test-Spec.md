# M1 Authentication & Onboarding — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M1 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `domain/validation.js`, `domain/onboarding.js` and `auth/google.js` with a fake `google.accounts.oauth2` and a fake `fetch` (no network). Integration tests use a fake `store/local.js` (in-memory IndexedDB) and mock Drive (DP §15.2). Manual tests run on a real Android phone (TWA) and desktop Chrome (DP §15.3).

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M1-001 | ONB-03, FRD §4.2 | `validateDetails` name `"  A  "` | Error field `name`, "Enter your full name" (1 character after trim) |
| TC-M1-002 | FRD §4.2 | name `"  Akhil    Raj "`; name `"Al"` | ok; `name = "Akhil Raj"`; `"Al"` (exactly 2) ok |
| TC-M1-003 | ONB-03 | job empty; job "Pilot" (not in `JOBS`) | Both: "Tell us what you do" |
| TC-M1-004 | ONB-03 | job "Other", jobText `"   "` | Error field `jobText`, "Tell us what you do" |
| TC-M1-005 | FRD §4.2 | job "Other", jobText " Nurse " | ok; `job = "Nurse"` |
| TC-M1-006 | FRD §4.2 | +91, phone `"98765-43210"` and `"98765 43210"` | Both ok; `phone = "9876543210"` |
| TC-M1-007 | ONB-03 | +91, phone `"5876543210"` (starts with 5); cc `"+999"` (not in list) with `"5876543210"` | Both: "Enter a valid 10-digit mobile number" (unknown code treated as +91) |
| TC-M1-008 | ONB-03 | +91, phone `"987654321"` (9 digits) and `"98765432100"` (11 digits) | Both: "Enter a valid 10-digit mobile number" |
| TC-M1-009 | ONB-03 | +971 `"12345"` (5 digits), +1 `"123456789012345"` (15 digits), +49 `"1234abc89"` (letters) | Each: "Enter a valid mobile number" |
| TC-M1-010 | ONB-03 | +971 `"123456"` (6) and +44 `"12345678901234"` (14) | Both ok |
| TC-M1-011 | FRD §4.2 first error | name "A", job empty, phone "1"; then valid name, job empty, phone "1" | Only "Enter your full name"; then only "Tell us what you do" |
| TC-M1-012 | ONB-03, FRD §4.3 | `parseIncome` of `""`, `"0"`, `"-500"`, `"abc"` | Each: "Enter your monthly income" |
| TC-M1-013 | OP-M1-6 | `parseIncome("45000.6")`, `parseIncome("0.4")` | 45001 ok; 0.4 → "Enter your monthly income" |
| TC-M1-014 | FRD §4.3 | `parseIncome("1,00,000")`; chip values | ok 100000; chips are 20000, 35000, 50000, 75000, 100000 shown as ₹20,000 … ₹1,00,000 |
| TC-M1-015 | ADR-008 | `onboardingStep(null)`; profile without `job`; profile without `phone` | `"details"` for all three |
| TC-M1-016 | ADR-008, ONB-07 | job and phone set: (a) no `monthlyIncome`; (b) income 50000, no `onboardedAt`; (c) income 50000 and `onboardedAt` | (a) `"income"`; (b) `"income"`; (c) `"done"` |
| TC-M1-017 | ONB-01, ONB-08 | M7 `guard("#reports", meta)` with `onboardingStep` = income; `guard("#welcome", meta)` with done; `guard("#budget?ready=1", meta)` with done; `guard("#settings/details", meta)` with done | `"#welcome/income"`; `"#dashboard"`; `"#budget?ready=1"`; `"#settings/details"` |
| TC-M1-018 | ONB-05, OP-M1-7 | `newMeta(user, details, {lang:"ml"}, seeds, now, "d-1")` | `profile.name/job/phone` from details, `sub/email/picture` from user; no `monthlyIncome`/`onboardedAt`; seed ids unchanged (`t-exp`, `c-food`…); `prefs.lang "ml"`; `budgets []` |
| TC-M1-019 | AUTH-02, FRD §4.1 | Fake GIS returns `error_callback({type:"popup_closed"})`; then token response `{error:"access_denied"}` | `signIn` rejects CANCELLED both times; S1 text "Sign-in was cancelled." |
| TC-M1-020 | ADR-006 | Token granted without Drive scope (`hasGrantedAllScopes` false) | NO_DRIVE_SCOPE; token not kept; userinfo not called |
| TC-M1-021 | ADR-006, DP §4.3 | (a) token with 5 min left; (b) token with 30 s left, silent request succeeds with same `sub`; (c) expired, silent request errors (`popup_failed_to_open`) | (a) cached token, GIS not called; (b) new token, state `ready`; (c) `null`, state `needsTap` |
| TC-M1-022 | ADR-006 | Silent renewal returns token whose userinfo `sub` differs | Returns `null`; token dropped; state `needsTap`; WRONG_ACCOUNT emitted |
| TC-M1-023 | DP §13.2 | After `signIn`, scan `localStorage`, IndexedDB `device`, and `document.cookie` | Access token string appears nowhere |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M1-101 | WF-01, DP §4.4 | New account; mock Drive list empty; sign in | "Restoring your data…" shown, then S2; boot `sub` **not** written (`getBoot().sub` null); no meta in local DB |
| TC-M1-102 | ONB-05, ONB-07 | From 101: fill valid S2, Continue | Local meta with profile (job, phone), seeds, prefs; seed ids exactly the M6 list (`t-exp` … `t-sav`, `c-rent` … `c-borrowed`) with `updatedAt: 0`, `deviceId: "seed"`; outbox has `paisaflow-meta.json`; `getBoot().sub` set; S3 shown with "Step 3 of 3 · Monthly income" |
| TC-M1-103 | ONB-05, ONB-06, M3 | From 102: tap chip ₹50,000, "Show my budget plan" on 2026-12-13 | `meta.budgets` has `b-2026-12` salary 50,000 with seed default `w`; profile `monthlyIncome 50000`, `onboardedAt` set; route `#budget?ready=1`; ready card visible; toast "Welcome to PaisaFlow, Akhil!" |
| TC-M1-104 | ONB-04 | S2 with name "Akhil Raj", job Student, phone "123" (+91), Continue | Banner "Enter a valid 10-digit mobile number"; name, job, cc and phone fields keep typed values; focus on mobile; nothing saved. Then on S3 enter "0" → "Enter your monthly income", field still shows "0", no budget written |
| TC-M1-105 | DP §7.3, ONB-08 | Mock Drive has meta with `onboardedAt`; new device; sign in | `restore()` called; Dashboard opened; S2/S3 never shown |
| TC-M1-106 | ONB-07, OP-M1-3 | (a) Mock Drive has meta with job and phone but no income; new device; sign in. (b) Device sits on S3; another device finishes onboarding; background pull merges meta | (a) Restore, then S3 (not S2, not Dashboard). (b) `local.on('change')` fires, M7 `guard` re-runs after the merge and the device moves to the Dashboard without the user submitting S3 |
| TC-M1-107 | OP-M1-2 | Mock Drive list rejects (network error) after a valid token | Stays on S1 with "Couldn't reach Google Drive to check for your data. Check your connection and try again." and "Try again"; boot `sub` not written; no meta created. Tap "Try again" with Drive back → routed correctly without a new pop-up |
| TC-M1-108 | OP-M1-2 | `navigator.onLine = false`; tap Sign in with Google | Pop-up not requested; "You're offline. Connect to the internet to sign in." |
| TC-M1-109 | AUTH-04, ADR-007 | `localStorage['paisaflow-boot'].sub` set, local meta onboarded, network off; open app | Dashboard renders from local data; no GIS or Drive call before first paint |
| TC-M1-110 | ONB-01 | Step `income`; navigate to `#tracker` | Redirected to `#welcome/income` |
| TC-M1-111 | WF-07, ONB-10 | On S3 tap "Not you? Sign out" | Token cleared; `clearBootSub()` → boot `sub` null; boot `lang`/`theme` kept; database `paisaflow-<sub>` still exists; S1 shown |
| TC-M1-112 | ADR-007, DP §6.7 | Account A signs in, adds data, signs out; account B signs in | B uses `paisaflow-<subB>`; none of A's records visible; A's database unchanged |
| TC-M1-113 | ONB-09, FRD §4.2 | Onboarded; open `#settings/details`, change job to "Other" + "Nurse", Save details | Title "Edit your details", button "Save details", Cancel present, no step indicator; profile job "Nurse"; income unchanged; toast "Details saved"; route `#settings/prefs`; S3 not shown. Repeat with a name change and Cancel → profile unchanged, back to `#settings/prefs` |
| TC-M1-114 | AUTH-05, DP §4.3 | Token expired, silent renewal blocked; local change made | Entry saved locally; banner "Tap to back up to Google Drive"; tap → token → outbox uploaded |
| TC-M1-115 | ADR-008 | Make S3 `putProfile` fail after `putRecord('budgets', …)` succeeds; reopen app | Step `income` → S3; repeat → still one `b-2026-12` record |
| TC-M1-116 | AUTH-03, WF-02 step 4 | Signed out with boot `lang = "ml"`; sign in to an account whose `meta.prefs.lang = "de"` | S1 in Malayalam; after restore the app is German and boot `lang` becomes `"de"` |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M1-201 | AUTH-02 | Android phone with two Google accounts; tap Sign in with Google | Google's own chooser lists both; password / 2-step asked by Google only |
| TC-M1-202 | AUTH-03 | On S1 toggle theme and pick each of 6 languages; press Esc and tap outside the menu | Whole page re-translates at once; menu closes; choice survives reload |
| TC-M1-203 | AUTH-05 | Use the app 70 minutes, then add an entry | Backup continues silently, or the "Tap to back up to Google Drive" banner appears and one tap fixes it |
| TC-M1-204 | DP §15.3 | Same account: onboard to S2 on phone, then sign in on laptop | Laptop opens S3 (ONB-07); finishing there makes the phone open the Dashboard after sync |
| TC-M1-205 | AUTH-01, AUTH-07, OP-M1-1 | Inspect S1 in production build; grep the built bundle for `password`, `demo1234`, `pwForm`, `createForm`, `resetForm`, `Forgot password`, `@demo.app` | Only the Google button; no email/password fields; grep finds nothing |
| TC-M1-206 | NFR-02, NFR-03 | 360 px width, keyboard only, screen reader on S2 | All fields labelled; error banner announced; focus moves to the first invalid field; touch targets ≥ 44 px; no iOS zoom on inputs |
