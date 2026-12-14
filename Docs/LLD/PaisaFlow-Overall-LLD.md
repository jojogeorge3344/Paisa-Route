# PaisaFlow — Overall Low-Level Design (LLD)

| Document | Version | Date | Status | Based on |
|---|---|---|---|---|
| PaisaFlow Overall LLD | 1.0 | 13 December 2026 | Draft for development | Overall HLD, M1–M7 LLDs, Design Plan §5, §6, §10 |

## 1. Purpose

This is the code-level map of the whole app. It lists every source file and which module owns it, the shared data shapes, ID rules, routes, and the **contracts between modules** (who calls which function). Each module LLD in this folder holds the full function rules, pseudocode, messages and error handling. Where this document and a module LLD differ, the module LLD wins, and this file must be updated.

## 2. Source tree and ownership

```text
paisaflow/
├─ index.html                         M7  app shell, CSP meta (ADR-020, ADR-021)
├─ vite.config.ts  tsconfig.json      M7  build, type check, Vitest (ADR-022, ADR-024)
├─ .github/workflows/pages.yml        M7  build and publish dist/ (ADR-024)
├─ public/                            M7  copied as-is into dist/
│  ├─ manifest.webmanifest  sw.js        PWA (ADR-005)
│  ├─ privacy.html  delete-account.html  Play Store pages (DP §12–§13)
│  └─ .well-known/assetlinks.json        TWA link (ADR-005)
├─ tests/e2e/                         all Playwright journeys (ADR-022)
├─ backend/                           —   Python FastAPI extras API (ADR-023)
└─ src/
   ├─ main.ts  App.svelte  config.ts  M7  boot, routes, guard, constants
   ├─ auth/google.ts                  M1  GIS token client (ADR-006)
   ├─ store/local.ts                  M7  IndexedDB (ADR-002, ADR-007)
   ├─ store/drive.ts                  M7  Drive REST v3
   ├─ store/sync.ts                   M7  merge, schedule, status (ADR-018)
   ├─ domain/validation.ts            M1  name, phone, income rules
   ├─ domain/onboarding.ts            M1  onboardingStep, newMeta
   ├─ domain/dashboard.ts             M2  KPIs, charts data, insights (ADR-009)
   ├─ domain/budget.ts                M3  salary split maths (ADR-010)
   ├─ domain/entries.ts               M4  entry rules, loans, totals
   ├─ domain/fixed.ts                 M4  fixed-cost auto-posting (ADR-012)
   ├─ domain/reports.ts               M5  report data sets
   ├─ export/pdf.ts  export/excel.ts  M5  file generation (ADR-013, ADR-014)
   ├─ domain/settings.ts              M6  seeds, settings validation (ADR-015)
   ├─ domain/backup.ts                M6  backup, restore, delete my data (ADR-016, ADR-017)
   ├─ i18n/dict.ts  i18n/translate.ts M7  6 languages (ADR-019)
   ├─ ui/*.svelte  ui/theme.css  M7  design system (DP §9)
   ├─ ui/chart.ts                     M2  shared Chart.js builder (ADR-009; used by M5)
   └─ views/
      ├─ Login.svelte  Onboarding.svelte  M1  S1, S2, S3
      ├─ Dashboard.svelte             M2  S4
      ├─ Budget.svelte                M3  S5
      ├─ Tracker.svelte               M4  S6
      ├─ Reports.svelte               M5  S7
      └─ settings/Fixed.svelte Categories.svelte Types.svelte Prefs.svelte Lang.svelte   M6  S8–S12
```

## 3. Layer rules

| Rule | Detail |
|---|---|
| L1 | `views/*` render and read input only. They call `domain/*` and `store/local.ts`. They never call `store/drive.ts` or `fetch`. |
| L2 | `domain/*` functions are pure: data in, data out. No DOM, no IndexedDB, no network. All unit tests target this layer. |
| L3 | Only `store/sync.ts` talks to Drive, through `store/drive.ts`, using a token from `auth/google.ts` `ensureToken()`. |
| L4 | Every write goes through `store/local.ts`, which stamps `updatedAt` and `deviceId` and queues the file in the outbox. `applyMerged` and `insertIfAbsent` are the only writes that do not restamp. |
| L5 | All user-visible text goes through `t()`; all user text inserted into HTML goes through `esc()`. |
| L6 | Money is whole rupees (integers). Months are `YYYY-MM`, dates `YYYY-MM-DD` in local time. |

## 4. Shared data shapes

### 4.1 Drive files and local stores

| Where | Name | Shape |
|---|---|---|
| Drive `appDataFolder` | `paisaflow-meta.json` | `{ schema, profile, prefs, types[], categories[], fixed[], budgets[], sync }` (DP §5.3) |
| Drive `appDataFolder` | `paisaflow-entries-YYYY.json` | `{ schema, year, entries[] }` (DP §5.4, ADR-011) |
| IndexedDB `paisaflow-<sub>` | `meta` (key `'meta'`) | Same as `paisaflow-meta.json` |
| IndexedDB | `entries` (key `id`, index `date`) | One entry per row |
| IndexedDB | `outbox` (auto key) | `{ file, seq }` |
| IndexedDB | `device` (key `'device'`) | `{ deviceId, sub, fileIds, lastSync, lastPull, lastSeen }` |
| `localStorage` | `paisaflow-boot` | `{ sub, lang, theme }`, never a token (ADR-007) |

### 4.2 Records

```js
// every list record, and profile / prefs (DP §5.2, ADR-018)
{ id, updatedAt: number, deviceId: string, deleted: boolean }

profile  { sub, email, name, picture, job, phoneCc, phone, monthlyIncome, onboardedAt }
prefs    { lang, theme: "light"|"dark", currency: "₹", miniSidebar }
type     { id, name, kind: "expense"|"income"|"receivable"|"payable"|"saving", color }
category { id, name, typeId, kind, grp: "need"|"want"|"save"|null, pct, color }
fixed    { id, name, catId, amount, day: 1..31, from: "YYYY-MM", until: "YYYY-MM"|null, active }
budget   { id: "b-YYYY-MM", ym, salary, w: { catId: pct } }
entry    { id, date, typeId, kind, catId, amount, note, fixedId,
           person, due, status: "open"|"settled"|null, settledOn }
```

Loan status is stored as `open` or `settled`. Screens show **Pending**, **Overdue** (open and `due < today`) or **Settled** (FRD WF-04).

## 5. ID and naming rules

| Item | Rule | Owner |
|---|---|---|
| Seed types | `t-exp`, `t-inc`, `t-rcv`, `t-pay`, `t-sav` | M6 `SEED_TYPES` |
| Seed categories | `c-rent`, `c-loan-emi`, `c-food`, `c-petrol`, `c-car-service`, `c-mobile-recharge`, `c-electricity`, `c-shopping`, `c-entertainment`, `c-medical-misc`, `c-emergency-fund`, `c-sip`, `c-salary`, `c-bonus-extra-income`, `c-hand-loan-given`, `c-borrowed` | M6 `SEED_CATEGORIES`; mirrored in M7 `SEED_IDS` |
| User types / categories | `"t-" + uuid`, `"c-" + uuid` | M6 |
| Budget | `b-<YYYY-MM>` (one per month) | M3 `budgetId` |
| Entry | random uuid | M4 `newEntryId` |
| Auto-posted fixed entry | `e-fix-<fixedId>-<YYYY-MM>` | M4 `fixedEntryId` |
| Device | `d-` + random | M7 |
| Test cases | `TC-M<n>-0xx` unit, `1xx` integration, `2xx` manual | all |
| ADRs | `ADR-0NN-kebab-title`, numbered globally | all |

## 6. Routes

| Hash | Screen | View (owner) |
|---|---|---|
| `#login` | S1 Login | `views/Login.svelte` (M1) |
| `#welcome` | S2 Your details | `views/Onboarding.svelte` (M1) |
| `#welcome/income` | S3 Monthly income | `views/Onboarding.svelte` (M1) |
| `#dashboard` | S4 Dashboard | `views/Dashboard.svelte` (M2) |
| `#budget` (`?ready=1`) | S5 Budget Planner | `views/Budget.svelte` (M3) |
| `#tracker` | S6 Financial Tracker | `views/Tracker.svelte` (M4) |
| `#reports` | S7 Reports | `views/Reports.svelte` (M5) |
| `#settings/fixed`, `/categories`, `/types`, `/prefs`, `/lang` | S8–S12 | `views/settings/*.svelte` (M6) |
| `#settings/details` | S2 in edit mode | `views/Onboarding.svelte` (M1) |

`main.ts` `guard(route, meta)` sends signed-out users (no boot `sub`, and not the `pendingSub()` user) to `#login`, then uses M1 `onboardingStep(meta)` to send unfinished users to S2 or S3, and everyone else to the requested route (default `#dashboard`).

## 7. Cross-module contracts

```mermaid
flowchart LR
  V1["M1 views"] --> A["M1 auth/google.ts"]
  V1 --> B["M3 domain/budget.ts"]
  V1 --> S6["M6 domain/settings.ts"]
  V2["M2 domain/dashboard.ts"] --> B
  V5["M5 domain/reports.ts"] --> B
  V6["M6 views/settings"] --> F["M4 domain/fixed.ts"]
  V6 --> A
  SY["M7 store/sync.ts"] --> A
  ALL["all views"] --> L["M7 store/local.ts"]
  SY --> L
  SY --> DR["M7 store/drive.ts"]
```

| Provider (module · file) | Function | Used by | Contract |
|---|---|---|---|
| M1 `auth/google.ts` | `ensureToken({interactive})` | M7 sync, M6 backup | Resolves an access token, or `null` when none can be had (never rejects; M1-LLD §3.1); token kept in memory only |
| M1 `auth/google.ts` | `invalidateToken()` | M7 sync | Drops the cached token after a Drive 401 so the next `ensureToken` asks again |
| M1 `auth/google.ts` | `signIn()`, `signOut(): Promise<void>`, `authState(): { user, state }` | M7 `main.ts`, `ui/Shell.svelte`, M6 delete my data | ADR-006; `state` is `signedOut`, `ready` or `needsTap`; `signOut` flushes the outbox for at most 3 s |
| M1 `auth/google.ts` | `renewInteractive(): Promise<string \| null>` | `ensureToken({interactive:true})` | Call inside a tap; requests the token before any await |
| M1 `auth/google.ts` | `onAuthState(fn) → unsubscribe` | M7 `ui/SyncChip.svelte` | Calls `fn({ user, state, error? })` at once and on every change; `error: 'WRONG_ACCOUNT'` (D-36) |
| M1 `views/Login.svelte` | `startSession(user)`, `pendingSub()` | S1, M7 `guard` | `pendingSub` is the account Drive confirmed as new (S2 before any boot `sub`) |
| M1 `auth/google.ts` | `revoke(): Promise<void>` | M6 delete my data | GIS `oauth2.revoke` on the in-memory token, then drops it; never rejects; no-op without a token (ADR-006) |
| M1 `domain/onboarding.ts` | `onboardingStep(meta)` | M7 `guard` | Returns `details`, `income` or `done` |
| M3 `domain/budget.ts` | `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` | M2, M5, M6 | Pure; plan with `limits`, `salary`, `flexible` |
| M3 `domain/budget.ts` | `createInitialBudget(ym, income, categories)` | M1 S3 | Returns a `b-YYYY-MM` record; caller saves it |
| M4 `domain/fixed.ts` | `postDue(today = localToday()) → Promise<number>` | M4 view, M7 `main.ts` triggers, M6 S8 after add / save / resume | Inserts due fixed entries with `insertIfAbsent`; returns count added; never rejects (logs, returns 0) |
| M4 `domain/fixed.ts` | `localToday(now?)` | M2, M5, M6 | Local `YYYY-MM-DD` from local date fields (never `toISOString`) |
| M4 `domain/fixed.ts` | `upcomingFixed(meta, monthEntries, ym, today, existing)` | M2 | `[{ fixed, date }]`: fixed valid in `ym` with no record (live or tombstone) under its id and no live entry for it; sorted by day |
| M4 `domain/entries.ts` | `loanState(entry, today)` | M2, M5 | `pending`, `overdue` or `settled`; `null` for entries that are not loans |
| M4 `domain/entries.ts` | `loanTotals(allLive)` | M4 (`monthTotals`) | `{ toReceive, toPay, net, nReceive, nPay, nextDue }`; `nextDue` = earliest due among open loans, else `null` (D-25) |
| M6 `domain/settings.ts` | `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta()` | M1 (new account), M7 `SEED_IDS` test | Fixed seed ids (§5) |
| M6 `domain/settings.ts` | `catLabel(catId, categories)` | all views | Live category name, else translated "Uncategorised" (CAT-05) |
| M2 `ui/chart.ts` | `chart(canvas, cfg) → Promise<Chart \| null>` | M2, M5 | Lazy `chart.js/auto`; `null` for a canvas no longer on the page; destroys any chart already on the canvas; theme colours, translated dataset labels, money ticks. Each caller destroys its own charts |
| M6 `domain/settings.ts` | `buildSampleData(today, categories) → { entries, fixed }` | M6 S11 (M2 builds its own 12-month sample) | Current and previous month of `today`; new ids; skips categories that are not live; caller only adds |
| M6 `domain/backup.ts` | `deleteMyData({ sync, auth, local, sub })` | M6 view | `{ ok: true }` or `{ ok: false, step: 'token' \| 'drive' \| 'local', msg }`; `ensureToken` started before any await; a `null` token is a token failure; LLD order (ADR-017) |
| M7 `store/local.ts` | `getMeta`, `putProfile`, `putPrefs`, `putRecord(list, rec)`, `putEntry`, `deleteEntry`, `moveEntry` | all modules | Stamp, write, queue (L4) |
| M7 `store/local.ts` | `putMany({ [list]: recs }, entries)` | M6 category / type save, sample data | Meta records and entries stamped and queued in one `readwrite` transaction, one `change` event; a failure writes neither |
| M7 `store/local.ts` | `entriesBetween(from, to)`, `entriesInYear(y)`, `getEntry(id)` | M2–M6 | Live records only, except `getEntry` which also returns tombstones |
| M7 `store/local.ts` | `insertIfAbsent(rec)` | M4 | One transaction; tombstone counts as present; no restamp |
| M7 `store/local.ts` | `knownYears()`, `dataVersion()` | M2, M5 | Years on device or in Drive; change counter for caches |
| M7 `store/local.ts` | `getDevice()` | M2, M5 | `sub` keys per-account view memory and caches; `fileIds` / `lastSync` tell whether a year file has arrived |
| M7 `store/local.ts` | `getBoot`, `setBoot`, `clearBootSub`, `open`, `destroy` | M1, M6 | ADR-007 |
| M7 `store/sync.ts` | `restore()`, `start()`, `now({interactive})` | M1, M6 | `restore` rejects on any Drive error; `{found:false}` only after a successful list |
| M7 `main.ts` | `onRender(fn) → off` | M2, M3, M4 views | `fn` runs on every app render (route, local write, sync merge); views re-read local data in it |
| M7 `main.ts` | `startSync(): void` | `boot()`, M1 `startSession` and S2 Continue | `postDue`, `sync.start()`, `postDue` once more after the first merge |
| M7 `store/sync.ts` | `stop(): Promise<void>` | M6 delete my data, M7 `main.ts` | Timers and listeners off at once; resolves after the run in flight settles (errors swallowed); no further files are synced (ADR-017 step 3); the next run does not wait for it, and a run never writes into another account's database |
| M7 `store/sync.ts` | `ensureYears(years)` | M2, M5, M6 | Resolves `{ ok, missing, reason }`; never throws |
| M7 `store/sync.ts` | `removeAll({interactive?})` | M6 delete my data | Deletes every file in `appDataFolder` (404 = removed); rejects with `DriveError` on any other failure |
| M7 `store/sync.ts` | `mergeFile`, `applyMerged` (local) | M6 restore from file | Merge without restamping (ADR-016, ADR-018) |
| M7 `i18n/translate.ts` | `t(text, vars?, lang?)`, `money`, `ymLabel`, `dLabel`, `names`, `getLang`, `LANGS` | all views, M5 export | ADR-019; M5 passes `lang` for the PDF and Excel and builds its own month names with year (`domain/reports.ts` `fmtFor`) |
| M7 `ui/*.svelte` | `esc`, `toast`, `confirmDialog`, `emptyState`, `pill`, `syncChip` | all views | L5 |

## 8. Shared constants (`src/config.ts`)

| Constant | Value | Source |
|---|---|---|
| `SCOPES` | `openid email profile https://www.googleapis.com/auth/drive.appdata` | DP §4.1 |
| `META_FILE`, `entriesFile(y)` | `paisaflow-meta.json`, `paisaflow-entries-<y>.json` | DP §5.1 |
| `DEBOUNCE_MS` | 3000 | DP §6.1 |
| `PULL_MS` | 300000 (5 min) | DP §6.4 |
| `BACKOFF_MS` | 5 s, 30 s, 2 min, 10 min | DP §6.6 |
| `TOMBSTONE_TTL_MS` | 90 days | DP §5.2 |
| `ALERT_PCT` | 80 | M2 (OP-M2-6) |
| `TREND_MAX_DAYS` | 400 | M2 (OP-M2-1) |

## 9. Shared error handling

| Situation | Behaviour | Owner |
|---|---|---|
| Validation error in a form | Keep all typed values; show the first error message (exact FRD text) | Each view |
| IndexedDB write fails | Toast error; the edit stays in the view | M7 |
| No network / token needed / Drive error | Local data and outbox untouched; only the sync chip changes | M7 (ADR-018) |
| Drive quota full | "Your Google Drive is full; backup paused" | M7 |
| Missing category or type on an entry | Show "Uncategorised"; never crash | M6 `catLabel` |

## 10. Module LLDs

| Module | Files | LLD |
|---|---|---|
| M1 Authentication & Onboarding | `auth/google.ts`, `domain/validation.ts`, `domain/onboarding.ts`, `views/Login.svelte`, `views/Onboarding.svelte` | [M1-LLD.md](M1-LLD.md) |
| M2 Dashboard | `domain/dashboard.ts`, `views/Dashboard.svelte` | [M2-LLD.md](M2-LLD.md) |
| M3 Budget Planner | `domain/budget.ts`, `views/Budget.svelte` | [M3-LLD.md](M3-LLD.md) |
| M4 Financial Tracker | `domain/entries.ts`, `domain/fixed.ts`, `views/Tracker.svelte` | [M4-LLD.md](M4-LLD.md) |
| M5 Reports | `domain/reports.ts`, `export/pdf.ts`, `export/excel.ts`, `views/Reports.svelte` | [M5-LLD.md](M5-LLD.md) |
| M6 Settings | `domain/settings.ts`, `domain/backup.ts`, `views/settings/*.svelte` | [M6-LLD.md](M6-LLD.md) |
| M7 Platform, Storage & Sync | `main.ts`, `config.ts`, `store/*`, `i18n/*`, `ui/*`, `sw.js`, PWA and hosting files | [M7-LLD.md](M7-LLD.md) |

Related: [Overall HLD](../HLD/PaisaFlow-Overall-HLD.md) · [ADR index](../ADR/index.md) · [Test Spec index](../Test-Spec/index.md).
