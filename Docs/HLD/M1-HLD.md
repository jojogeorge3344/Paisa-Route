# M1 Authentication & Onboarding — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M1 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> LV["views/Login.svelte<br/>S1 Login"]
  U --> OV["views/Onboarding.svelte<br/>S2 Your details, S3 Monthly income"]
  LV --> AG["auth/google.ts<br/>signIn, ensureToken, signOut"]
  AG --> GIS["Google Identity Services<br/>account chooser, token"]
  AG --> UI["userinfo endpoint"]
  OV --> VAL["domain/validation.ts"]
  OV --> SEED["M6 domain/settings.ts<br/>seedMeta, SEED_TYPES, SEED_CATEGORIES"]
  OV --> BUD["M3 domain/budget.ts<br/>createInitialBudget"]
  OV --> L["store/local.ts (M7)"]
  LV --> L
  L --> IDB[("IndexedDB<br/>paisaflow-&lt;sub&gt;")]
  LV --> SY["store/sync.ts (M7)<br/>restore, start, now"]
  SY --> DRV[("Drive "Paisa Route" folder<br/>paisaflow-meta.json")]
  SY --> AG
  MAIN["main.ts guard (M7)"] --> G["onboardingStep (M1)"]
```

## 2. Components

| Component | Responsibility |
|---|---|
| `auth/google.ts` | Load the GIS token client; `signIn()` inside the button tap; check the Drive scope; fetch userinfo; hold the access token and expiry in memory; `ensureToken()` silent renewal with `sub` check; `needsTap` state for the "Tap to back up to Google Drive" banner; `signOut()`; `revoke()` for M6. No DOM, no Drive file calls. |
| `views/Login.svelte` | Render S1 (brand panel, Google button, theme and language buttons, inline error, "Restoring your data…" state, "Try again"). Run the first-sign-in decision: local meta → route; else Drive check → restore or onboarding. |
| `views/Onboarding.svelte` | Render S2 (onboarding and edit mode) and S3; keep a draft of typed values; call validation; write profile/meta/budget through `store/local.ts`; navigate; toasts. |
| `domain/validation.ts` | Pure functions: `normaliseName`, `normalisePhone`, `validateDetails`, `parseIncome`. No DOM, no storage. |
| `domain/onboarding.ts` | Pure functions: `onboardingStep(meta)` (the rule M7 `main.ts` `guard(route, meta)` calls), `newMeta(user, details, prefs, seeds, now, deviceId)`. |
| `store/local.ts` (M7) | Boot pointer `getBoot` / `setBoot` / `clearBootSub`; per-account database `open(sub)`; `getMeta`, `putProfile`, `putPrefs`, `putRecord('budgets', …)` stamp `updatedAt`/`deviceId` and queue `paisaflow-meta.json`; `applyMerged` writes the seeds without restamp; `on('change')`. |
| `store/sync.ts` (M7) | `restore()` (Drive list; `{found:false}` when no meta file, else downloads meta and every year file), `start()` background pull, `now()`; calls `ensureToken()`. |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Boot pointer `{ sub, lang, theme }` (session `sub`; login-page language and theme) | `localStorage['paisaflow-boot']` via M7 `getBoot` / `setBoot` / `clearBootSub` (ADR-007, M7 OP-M7-1) | R/W |
| Access token + expiry | Memory in `auth/google.ts` only | R/W |
| Google user `{ sub, email, name, picture }` | userinfo → `meta.profile` | R |
| Profile `{ sub, email, name, picture, job, phoneCc, phone, monthlyIncome, onboardedAt, updatedAt }` | `meta.profile` (DP §5.3) | R/W |
| Prefs `{ lang, theme, currency, miniSidebar }` | `meta.prefs` | W at creation (from device), R at boot |
| Seed types and categories | `meta.types[]`, `meta.categories[]` (M6 `seedMeta()` in `domain/settings.ts`, ids `t-exp` … `c-borrowed`) | W at creation |
| First budget `b-YYYY-MM` | `meta.budgets[]` (via M3 `createInitialBudget`) | W |
| Drive file `paisaflow-meta.json` presence | Drive "Paisa Route" folder (via M7) | R |
| `deviceId`, Drive file ids | `device` store | R (M7 writes) |

## 4. Main flows

### 4.1 Boot with an existing session (AUTH-04, ONB-08, DP §7.2)

```mermaid
sequenceDiagram
  participant M as main.ts
  participant L as store/local.ts
  participant G as Onboarding.svelte
  participant S as store/sync.ts
  M->>L: getBoot()
  alt boot sub present
    M->>L: open(sub), getMeta()
    L-->>M: meta
    M->>M: apply meta.prefs lang and theme
    M->>G: guard(route, meta) calls onboardingStep(meta)
    G-->>M: Dashboard, S2 or S3
    M->>S: start() background pull (needs token, may show banner)
  else no boot sub
    M->>M: apply boot lang and theme, show S1
  end
```

After any background pull that changes `meta`, `store/local.ts` emits `on('change')`; M7 `render()` re-runs `guard(route, meta)` (and so `onboardingStep`), so a device left on S2/S3 follows onboarding finished on another device.

### 4.2 Sign in and decide new or returning (WF-01, WF-02, DP §4.2, §4.4)

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Login.svelte
  participant A as auth/google.ts
  participant L as store/local.ts
  participant S as store/sync.ts
  U->>V: tap Sign in with Google
  V->>A: signIn()
  A->>A: requestAccessToken with prompt select_account
  A-->>A: token, check Drive scope
  A->>A: GET userinfo
  A-->>V: user sub, email, name, picture
  V->>L: open(sub), getMeta()
  alt local meta exists
    V->>L: setBoot with sub
    V->>V: route by guard and onboardingStep
  else no local meta
    V->>V: show Restoring your data
    V->>S: restore()
    alt found true
      S->>S: download meta and all year files
      V->>L: setBoot with sub
      V->>V: route by guard and onboardingStep
    else found false
      V->>V: go to S2 (boot sub not yet written)
    else Drive error or offline
      V-->>U: proposed error and Try again (OP-M1-2)
    end
  end
```

### 4.3 Onboarding S2 → S3 → S5 (WF-01 steps 6–8, ONB-05, ONB-07)

```mermaid
sequenceDiagram
  actor U as User
  participant O as views/Onboarding.svelte
  participant D as domain/validation.ts
  participant L as store/local.ts
  participant B as M3 domain/budget.ts
  U->>O: fill name, job, mobile, tap Continue
  O->>D: validateDetails(form)
  D-->>O: ok and clean values (or first error)
  O->>L: applyMerged(meta file with seeds), putProfile, putPrefs
  L-->>O: ok, outbox has meta file
  O->>L: setBoot with sub
  O->>O: go to S3
  U->>O: enter income or tap chip, tap Show my budget plan
  O->>D: parseIncome(value)
  O->>B: createInitialBudget(ym, income, categories)
  B-->>O: budget b-YYYY-MM
  O->>L: putRecord(budgets, budget)
  O->>L: putProfile(monthlyIncome, onboardedAt)
  O-->>U: open S5 with ready card, toast Welcome to PaisaFlow
```

### 4.4 Token renewal and "Tap to back up" (AUTH-05, DP §4.3)

```mermaid
sequenceDiagram
  actor U as User
  participant S as store/sync.ts
  participant A as auth/google.ts
  participant GIS as Google Identity Services
  S->>A: ensureToken()
  alt cached token has 60 s or more
    A-->>S: token
  else expired
    A->>GIS: requestAccessToken silent, with login hint
    alt success and same sub
      A-->>S: new token
    else blocked, error or other sub
      A-->>S: null, state needsTap
      S-->>U: banner Tap to back up to Google Drive
      U->>S: tap banner
      S->>A: renewInteractive() inside the tap
      A->>GIS: requestAccessToken
      A-->>S: token after sub check
    end
  end
```

### 4.5 Sign out (WF-07, AUTH-05, ONB-10)

From the sidebar "Sign out" or the "Not you? Sign out" link on S2/S3: `auth.signOut()` clears the in-memory token; `local.clearBootSub()` sets the boot `sub` to null; in-memory app state is dropped; the account's IndexedDB is closed but kept (ADR-007); boot `lang` and `theme` stay; route to S1. If the outbox is not empty and a token is available, `sync.now()` is attempted first without waiting more than 3 s.

### 4.6 Edit details (ONB-09, FRD §4.2)

S11 "Edit details" → `#settings/details` (M7 route table, owner M1) → S2 in edit mode: title "Edit your details", button "Save details", "Cancel", no step indicator, no "Not you? Sign out". Save validates with the same rules, updates `name`, `job`, `phoneCc`, `phone`, toast "Details saved", returns to `#settings/prefs`. S3 is not shown.

## 5. States

```mermaid
stateDiagram-v2
  [*] --> SignedOut
  SignedOut --> Checking: Sign in with Google
  Checking --> SignedOut: cancelled or Drive error
  Checking --> Details: no meta file
  Checking --> Restoring: meta file found
  Restoring --> Details: profile without job or phone
  Restoring --> Income: details but no income
  Restoring --> Done: onboarded
  Details --> Income: Continue
  Income --> Done: Show my budget plan
  Done --> SignedOut: Sign out
  Details --> SignedOut: Not you, Sign out
  Income --> SignedOut: Not you, Sign out
```

| State | Condition (ADR-008) | Screen |
|---|---|---|
| SignedOut | No boot `sub` and no signed-in user in memory | S1 |
| Checking / Restoring | Token obtained, Drive list or download running | S1 with "Restoring your data…" |
| Details | No meta, or `profile.job` / `profile.phone` empty | S2 "Step 2 of 3 · Your details" |
| Income | Details present; `monthlyIncome` not > 0 or `onboardedAt` empty | S3 "Step 3 of 3 · Monthly income" |
| Done | `onboardedAt` set and `monthlyIncome` > 0 | Dashboard, or S5 with ready card right after S3 |
| Token `needsTap` (orthogonal) | Silent renewal failed | Banner "Tap to back up to Google Drive"; app keeps working |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 first screen ≤ 3 s | Boot reads only `localStorage` and the local `meta`; no network before first paint for a returning user |
| NFR-02 responsive | Login layout: brand panel hidden < 900 px, form full width; inputs 16 px; buttons ≥ 44 px |
| NFR-03 accessibility | Every input has a label; country code select has `aria-label="Country code"`; error banner `role="alert"`; first invalid field gets focus; language menu closes on Esc and outside tap |
| NFR-04 security | No password fields; token in memory only; scope `drive.file` only; CSP `frame-src https://accounts.google.com`; all user text HTML-escaped |
| NFR-05 privacy | Job and mobile stored only in local DB and the user's own Drive |
| AUTH-03, LNG-02 | Theme and language apply instantly on S1 via the boot pointer `theme` / `lang`; all strings via `t()`; brand, email and phone codes not translated |
| NFR-07 motion | Step transitions ≤ 300 ms; respects `prefers-reduced-motion` |
