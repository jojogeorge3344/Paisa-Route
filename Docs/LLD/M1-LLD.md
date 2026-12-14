# M1 Authentication & Onboarding — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M1 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/auth/google.ts` | `initAuth()`, `signIn()`, `ensureToken()`, `renewInteractive()`, `invalidateToken()`, `authState()`, `onAuthState(fn)`, `signOut()`, `revoke()` |
| `src/domain/validation.ts` | `JOBS`, `COUNTRY_CODES`, `normaliseName`, `normalisePhone`, `validateDetails`, `parseIncome`, `INCOME_CHIPS` |
| `src/domain/onboarding.ts` | `onboardingStep(meta)` (rule called by M7 `main.ts` `guard(route, meta)`), `newMeta(user, details, prefs, seeds, now, deviceId)`, `currentYm(now)` |
| `src/views/Login.svelte` | `renderLogin(root)`, `startSession(user)` |
| `src/views/Onboarding.svelte` | `renderDetails(root, { edit })`, `renderIncome(root)` |
| `src/config.ts` (M7, values used) | `GOOGLE_CLIENT_ID`, `SCOPES = "openid email profile https://www.googleapis.com/auth/drive.appdata"`, `DRIVE_SCOPE` (M7-LLD §2), `META_FILE = "paisaflow-meta.json"` |

## 2. Data shapes

```js
// localStorage['paisaflow-boot'] (ADR-007, M7 OP-M7-1) — no secrets; read / written only via
// M7 local.getBoot() / setBoot(patch) / clearBootSub()
{ sub:   "109812345678901234567",        // non-null = signed in on this device
  lang:  "ml",                           // login page language, mirrors meta.prefs.lang
  theme: "light" }                       // login page theme, mirrors meta.prefs.theme

// auth/google.ts module state (memory only, ADR-006)
{ token: "ya29…", expiresAt: 1797181200000, user: { sub, email, name, picture },
  state: "signedOut" | "ready" | "needsTap" }

// meta.profile (DP §5.3) — written by M1
{ sub: "1098…", email: "akhil@gmail.com", name: "Akhil Raj", picture: "https://…",
  job: "Salaried employee", phoneCc: "+91", phone: "9876543210",
  monthlyIncome: 50000,                    // absent until S3
  onboardedAt: "2026-12-13T15:40:00Z",     // absent until S3
  updatedAt: 1797177600000 }

// meta created at S2 Continue (newMeta)
{ schema: 1,
  profile: { sub, email, name, picture, job, phoneCc, phone, updatedAt },
  prefs:   { lang: boot.lang || "en", theme: boot.theme || deviceTheme(), currency: "₹", miniSidebar: false, updatedAt },
  types:      SEED_TYPES,         // M6 domain/settings.ts via seedMeta(): t-exp, t-inc, t-rcv, t-pay, t-sav; deviceId "seed", updatedAt 0
  categories: SEED_CATEGORIES,    // M6 domain/settings.ts via seedMeta(): c-rent, c-food, c-salary, c-sip … (M6-LLD §2.2)
  fixed: [], budgets: [],
  sync: { lastWriter: deviceId, writtenAt: now } }

// validateDetails result
{ ok: true,  value: { name, job, phoneCc, phone } }
{ ok: false, field: "name" | "job" | "jobText" | "phone", message: "Enter your full name" }
```

## 3. Functions

### 3.1 `auth/google.ts`

#### `initAuth() → Promise<void>`
Wait for the GIS script (`google.accounts.oauth2`); GIS_LOAD if it does not appear. No token client is created here: `request(opts)` creates one per token request and calls `requestAccessToken(opts)` in the same tick, so a tap keeps its user gesture:
```text
google.accounts.oauth2.initTokenClient({
  client_id: GOOGLE_CLIENT_ID, scope: SCOPES, prompt: "select_account",
  callback: resolve this request, error_callback: resolve this request with { error: type }
}).requestAccessToken(opts)
```
Until it resolves, the S1 button is disabled (it still reads "Sign in with Google").

#### `signIn() → Promise<User>` (AUTH-02, DP §4.2) — call only from the button's click handler
```text
if !navigator.onLine: throw OFFLINE                          // OP-M1-2, no pop-up opened
resp = await request({ prompt: "select_account" })           // pop-up, account chooser
if resp.error: throw map(resp.error)                         // access_denied → CANCELLED
if !google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE): throw NO_DRIVE_SCOPE
setToken(resp.access_token, now + resp.expires_in × 1000)
user = await GET https://www.googleapis.com/oauth2/v3/userinfo  (Bearer token)
state.user = { sub, email, name, picture }; state.state = "ready"
return state.user
```
Error mapping: `popup_closed`, `access_denied` → **CANCELLED**; `popup_failed_to_open` → **POPUP_BLOCKED**; userinfo network error → **NETWORK**.

One GIS token client is created per request, so a late reply to a superseded request (a newer tap, or sign-out) cannot settle a newer one. A superseded request resolves to no token, stores nothing and changes no state (a superseded `signIn` rejects CANCELLED).

#### `ensureToken({ interactive = false } = {}) → Promise<string | null>` (DP §4.3)
```text
if interactive: return renewInteractive()                     // M6 Delete my data, M7 chip tap / Back up now
if token and expiresAt − now ≥ 60 000: return token
try:
  resp = await request({ prompt: "", login_hint: state.user.email })   // silent
  return await acceptRenewal(resp)
catch: state.state = "needsTap"; emit; return null
```
`acceptRenewal(resp)`: scope check as in `signIn`; userinfo; if `sub ≠ state.user.sub` → drop token, `state = "needsTap"`, emit `WRONG_ACCOUNT`, return `null`; else store token, `state = "ready"`, return token.

#### `renewInteractive() → Promise<string | null>`
Called from the "Tap to back up to Google Drive" banner tap (inside the gesture). Same as `ensureToken` without the cache check, with `prompt: ""` and `login_hint`; Google may show a quick pop-up.

#### `invalidateToken()`
Called by M7 on Drive `401`/`403`. Clears token and expiry; the next `ensureToken()` renews.

#### `signOut() → Promise<void>` (FRD WF-07)
```text
if outbox not empty and token valid: await sync.now() with 3 s timeout (errors ignored)
sync.stop()
token = null; expiresAt = 0; state = { state: "signedOut" }
local.clearBootSub()                           // boot lang, theme kept
local.close()                                  // database kept (ADR-007)
clear in-memory app state; location.hash = "" → S1
```
No `revoke` here (ADR-006).

#### `revoke() → Promise<void>`
`google.accounts.oauth2.revoke(token)` if a token exists. Used only by M6 *Delete my data* (DP §13.3 step 4).

### 3.2 `domain/validation.ts` (FRD §4.2, §4.3, ONB-03)

```js
export const JOBS = ["Salaried employee", "Government employee", "Business owner",
  "Self-employed / freelancer", "Student", "Homemaker", "Retired", "Other"];
export const COUNTRY_CODES = [["+91","India"],["+971","UAE"],["+966","Saudi Arabia"],["+974","Qatar"],
  ["+965","Kuwait"],["+968","Oman"],["+1","USA / Canada"],["+44","UK"],["+49","Germany"],["+61","Australia"]];
export const INCOME_CHIPS = [20000, 35000, 50000, 75000, 100000];   // shown ₹20,000 … ₹1,00,000
```

#### `normaliseName(s) → string`
`(s ?? "").trim().replace(/\s+/g, " ")`.

#### `normalisePhone(s) → string`
`(s ?? "").replace(/[\s-]/g, "")`.

#### `validateDetails({ name, job, jobText, cc, phone }) → Result`
Checks in this order and returns the **first** error only (FRD §4.2 "show the first error"):
```text
n  = normaliseName(name)
if length(n) < 2                          → { field: "name",  message: "Enter your full name" }
j  = job === "Other" ? normaliseName(jobText) : job
if job not in JOBS or j === ""            → { field: job === "Other" ? "jobText" : "job", message: "Tell us what you do" }
c  = cc in COUNTRY_CODES ? cc : "+91"
p  = normalisePhone(phone)
if c === "+91" and !/^[6-9]\d{9}$/.test(p) → { field: "phone", message: "Enter a valid 10-digit mobile number" }
if c !== "+91" and !/^\d{6,14}$/.test(p)   → { field: "phone", message: "Enter a valid mobile number" }
return { ok: true, value: { name: n, job: j, phoneCc: c, phone: p } }
```
When job = Other, the stored `job` is the free text (as the mockup). On load in edit mode, a stored `job` not in `JOBS` selects "Other" and fills "Your job" with it.

#### `parseIncome(raw) → { ok, value } | { ok: false, message }`
```text
v = Math.round(Number(String(raw ?? "").replace(/[,\s]/g, "")))   // OP-M1-6: round decimals
if !Number.isFinite(v) or v ≤ 0 → { ok: false, message: "Enter your monthly income" }
return { ok: true, value: v }
```

### 3.3 `domain/onboarding.ts` (ADR-008)

#### `onboardingStep(meta) → "details" | "income" | "done"`
```text
p = meta?.profile
if !p or !p.job or !p.phone                       → "details"
if !(p.monthlyIncome > 0) or !p.onboardedAt       → "income"
return "done"
```

#### Route guard (M7 `main.ts` `guard(route, meta)`)
M1 has no router of its own. M7 `guard` (M7-LLD §3.3) calls `onboardingStep(meta)`: `details` → `#welcome`, `income` → `#welcome/income`; when `done`, `#login`, `#welcome`, `#welcome/income`, empty or unknown → `#dashboard` (ONB-08); any other route in the M7 route table (incl. `#budget?ready=1`, `#settings/details`) is kept.

#### `newMeta(user, details, prefs, seeds, now, deviceId) → Meta`
Builds the shape in §2. `profile = { sub, email, name: details.name, picture, job, phoneCc, phone, updatedAt: now }`. `seeds` = M6 `seedMeta()` (`domain/settings.ts`). Seeds are copied as given (fixed ids, `deviceId: "seed"`, `updatedAt: 0`) so two devices create identical seed records; they are written with `local.applyMerged`, which does not restamp.

#### `currentYm(now) → "YYYY-MM"`
Local time zone (FRD §1.2).

### 3.4 `views/Login.svelte`

#### `startSession(user)` — after `signIn()` resolves
```text
await local.open(user.sub)
meta = local.getMeta()
if meta:                                                    // same device, or account used here before
  update profile.email / picture if changed via putProfile (name is never overwritten)
  local.setBoot({ sub: user.sub }); applyPrefs(meta.prefs); go("#dashboard")   // main.ts guard redirects to S2/S3 if needed
  sync.start()                                              // background pull: meta + current year (+ previous in January)
  return
show "Restoring your data…"
try: r = await sync.restore()                               // 15 s timeout; Drive list, then meta + every year file
catch: if no local meta: show error DRIVE_UNREACHABLE + "Try again" (re-runs startSession, no new pop-up); return   // restore rejects on any Drive error, never {found:false}
       else: route as for r.found (meta is already in, §5)
if r.found (or timed out / failed with meta in):
  meta = local.getMeta()
  local.setBoot({ sub: user.sub }); applyPrefs(meta.prefs); go("#dashboard"); sync.start()
else:
  session.pendingUser = user; go("#welcome")                // new user; boot sub written at S2 Continue
```
`applyPrefs(prefs)` applies theme and language and copies them with `local.setBoot({ lang, theme })`.
`deviceTheme()` = `matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"` (FRD §4.1 default "Device setting").

#### After a merge — M7 `local.on('change')`
No M1 handler. A sync merge that writes `meta` emits `local.on('change')`; M7 `render()` re-runs `guard(route, meta)` → `onboardingStep`. A device waiting on S2/S3 therefore moves on when another device finishes onboarding, instead of submitting a second, newer income (ONB-07).

### 3.5 `views/Onboarding.svelte`

#### S2 Continue (onboarding mode)
```text
r = validateDetails(form)
if !r.ok: keep draft = all typed values; show r.message in banner; focus r.field; return    // ONB-04
meta = local.getMeta(); boot = local.getBoot()
if !meta:
  m = newMeta(user, r.value, {lang: boot.lang, theme: boot.theme}, seedMeta(), now, deviceId)   // seedMeta: M6 domain/settings.ts
  await local.applyMerged(META_FILE, { schema: 1, types: m.types, categories: m.categories, fixed: [], budgets: [] })  // seeds kept as given, no restamp
  await local.putProfile(m.profile); await local.putPrefs(m.prefs)   // stamped; queues paisaflow-meta.json
else:     await local.putProfile({ ...meta.profile, ...r.value })
local.setBoot({ sub: user.sub })
go("#welcome/income")
```

#### S3 "Show my budget plan"
```text
r = parseIncome(input.value)
if !r.ok: keep typed value; show r.message; focus input; return
meta = await local.getMeta(); ym = currentYm(now)
await local.putRecord('budgets', createInitialBudget(ym, r.value, meta.categories))    // M3, id b-ym
await local.putProfile({ ...meta.profile, monthlyIncome: r.value, onboardedAt: new Date().toISOString() })
go("#budget?ready=1")
toast("Welcome to PaisaFlow, " + firstName(meta.profile.name) + "!")
```
`firstName(n) = n.split(" ")[0]`. Budget is written before `onboardedAt` (ADR-008 §Consequences).

#### S2 Save details (edit mode, ONB-09)
Same validation; `putProfile({ ...profile, name, job, phoneCc, phone })` (income and `onboardedAt` unchanged); toast "Details saved"; `go("#settings/prefs")`. Cancel discards the draft and goes to `#settings/prefs`.

## 4. View elements

### 4.1 S1 Login (`#` with no session)

| Element | Rule | Text / message |
|---|---|---|
| Brand panel (≥ 900 px) | Logo ₹ + "PaisaFlow"; value statement; three sample tiles are static illustration only | "Every rupee, in one clear view." / "Track daily spending, plan your salary, keep loans in check and download reports in PDF or Excel." |
| Heading | — | "Welcome to PaisaFlow" / "Sign in with your Google account. New here? The same button creates your account." |
| Theme button | Toggle light/dark; M7 `setTheme(v)` (signed out: `setBoot({theme})` only); `aria-label` "Dark mode" / "Light mode" | — |
| Language button | Menu of 6; closes on outside tap or Esc; whole page re-translates; M7 `setLang(code)` (signed out: `setBoot({lang})` only) | "Language" |
| Sign in with Google | Disabled until `initAuth()` resolves; calls `signIn()` then `startSession()` | "Sign in with Google" |
| Footnote | — | "Your data is saved to your account, so it comes back on any phone or computer where you sign in." |
| Restoring state | Button replaced by spinner while `sync.restore()` runs | "Restoring your data…" |
| Inline error (`role="alert"`) | CANCELLED | "Sign-in was cancelled." |
| | POPUP_BLOCKED (*proposed*, OP-M1-4) | "Allow pop-ups for PaisaFlow, then try again." |
| | OFFLINE (*proposed*) | "You're offline. Connect to the internet to sign in." |
| | NO_DRIVE_SCOPE (*proposed*) | "PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access." |
| | DRIVE_UNREACHABLE (*proposed*) + "Try again" button | "Couldn't reach Google Drive to check for your data. Check your connection and try again." |
| | NETWORK (*proposed*, D-35) | "Couldn't reach Google. Check your connection and try again." |
| | GIS_LOAD (*proposed*, D-35) | "Google sign-in didn't load. Check your connection and reload." |
| Removed (OP-M1-1) | Email field, password, "Keep me signed in on this device", "Forgot password?", create account, reset code, demo box, sample users | — |

### 4.2 S2 Your details (`#welcome`, edit mode `#settings/details`)

| Element | Rule | Text / message |
|---|---|---|
| Step indicator | Onboarding only | "Step 2 of 3 · Your details" |
| Account card | Google photo + email | "Signed in with Google" |
| Title / subtitle | Onboarding / edit | "Tell us about you" / "Edit your details"; "You can change these later in Settings › Preferences." |
| Full name | Default Google `name` (onboarding) or `profile.name` (edit) | Error "Enter your full name" |
| What do you do? | Select `JOBS`, placeholder "Choose your work" | Error "Tell us what you do" |
| Your job | Visible only when "Other"; required then | Placeholder "e.g. Software engineer, Nurse, Driver"; error "Tell us what you do" |
| Country code | `COUNTRY_CODES`, default +91 India; `aria-label` "Country code"; codes not translated | — |
| Mobile number | `type="tel"`, `inputmode="tel"`, placeholder "98765 43210" | "Enter a valid 10-digit mobile number" (+91) / "Enter a valid mobile number" |
| Error banner | First error only; all typed values kept | — |
| Primary button | Onboarding / edit | "Continue" / "Save details" → toast "Details saved" |
| Footer | Onboarding: sign-out link; edit: Cancel | "Not you? Sign out" / "Cancel" |

### 4.3 S3 Monthly income (`#welcome/income`)

| Element | Rule | Text / message |
|---|---|---|
| Step indicator | — | "Step 3 of 3 · Monthly income" |
| Title / subtitle | — | "How much do you get each month?" / "Your salary or total monthly income. We'll split it into a budget plan for you." |
| Monthly salary / income | Number, `inputmode="numeric"`, currency prefix from prefs, autofocus | Error "Enter your monthly income" |
| Quick-pick chips | ₹20,000 / ₹35,000 / ₹50,000 / ₹75,000 / ₹1,00,000 (en-IN grouping); tap fills the field | — |
| Hint | — | "Rent, EMIs and other fixed costs can be added any time in Settings › Fixed monthly — they come off first." |
| Primary button | Saves and opens S5 | "Show my budget plan" → toast "Welcome to PaisaFlow, <first name>!" |
| Footer | Sign out | "Not you? Sign out" |

### 4.4 Banner from `needsTap` (rendered by M7 status chip)

"Tap to back up to Google Drive" → `renewInteractive()`. On WRONG_ACCOUNT (*proposed*): "Choose <email> to back up this account's data."

## 5. Error handling

| Case | Behaviour |
|---|---|
| User closes the chooser / denies consent | Stay on S1, "Sign-in was cancelled."; nothing written |
| Drive box unticked on the consent screen | NO_DRIVE_SCOPE message; token discarded; nothing written |
| Offline before tap | OFFLINE message; pop-up not opened |
| Drive list or restore fails | DRIVE_UNREACHABLE + "Try again"; boot `sub` not written; onboarding not started (OP-M1-2) |
| Restore succeeds for meta but entries year file fails | Route anyway (meta is enough to decide); M7 retries entries in background |
| IndexedDB write fails on S2/S3 | M7 error toast; draft kept; user can retry |
| Silent renewal fails | `needsTap`; app keeps working locally; banner |
| Renewed token is for another account | Token dropped; WRONG_ACCOUNT banner text; local data untouched |
| Drive 401/403 during sync | `invalidateToken()`; next sync renews (DP §6.7) |
| User opens `#dashboard` before onboarding is done | M7 `guard` (via `onboardingStep`) redirects to `#welcome` or `#welcome/income` (ONB-01) |
| User reloads on S2 before Continue | No boot `sub` → S1; one tap to continue |

## 6. Worked example

1. Akhil opens PaisaFlow on a new phone. No boot `sub` → S1; he switches the language to Malayalam on S1 (boot `lang = "ml"`).
2. The user taps "Sign in with Google", picks `akhil@gmail.com`, allows Drive. userinfo → `sub = "1098…"`. No local meta; "Restoring your data…"; `sync.restore()` → `{found:false}`.
3. S2: name pre-filled "Akhil  Raj " → normalised "Akhil Raj"; job "Salaried employee"; +91; mobile "98765-43210" → "9876543210" passes `/^[6-9]\d{9}$/`. Continue → meta created with seeds and `prefs.lang = "ml"`; boot `sub` written; outbox has `paisaflow-meta.json`.
4. The user closes the app, then signs in on a laptop: `sync.restore()` → `{found:true}` → `onboardingStep` = `income` → S3 (ONB-07).
5. The user taps chip ₹50,000 → "Show my budget plan" (13 December 2026). `createInitialBudget("2026-12", 50000, categories)` → `b-2026-12` with `w` = seed defaults (Food 18, Investments / SIP 27, …, total 100). Profile gets `monthlyIncome 50000`, `onboardedAt "2026-12-13T…Z"`.
6. S5 opens with "Your budget plan is ready"; toast "Welcome to PaisaFlow, Akhil!". Next app open on either device → Dashboard (ONB-08).
