# PaisaFlow — Overall Low-Level Design (LLD)

| Document | Version | Date | Status | Based on |
|---|---|---|---|---|
| PaisaFlow Overall LLD | 1.0 | 13 December 2026 | Draft for development | Overall HLD, M1–M7 LLDs, Design Plan §5, §6, §10 |

## 1. Purpose

This is the code-level map of the whole app. It lists every source file and which module owns it, the shared data shapes, ID rules, routes, and the **contracts between modules** (who calls which function). Each module LLD in this folder holds the full function rules, pseudocode, messages and error handling. Where this document and a module LLD differ, the module LLD wins, and this file must be updated.

## 2. Source tree and ownership

```text
paisaflow/
├─ index.html                         M7  app shell
├─ manifest.webmanifest  sw.js        M7  PWA (ADR-005)
├─ privacy.html  delete-account.html  M7  Play Store pages (DP §12–§13)
├─ .well-known/assetlinks.json        M7  TWA link (ADR-005)
├─ _headers | vercel.json  .nojekyll  M7  CSP and hosting (ADR-004, ADR-020)
└─ src/
   ├─ main.js  config.js              M7  boot, routes, guard, constants
   ├─ auth/google.js                  M1  GIS token client (ADR-006)
   ├─ store/local.js                  M7  IndexedDB (ADR-002, ADR-007)
   ├─ store/drive.js                  M7  Drive REST v3
   ├─ store/sync.js                   M7  merge, schedule, status (ADR-018)
   ├─ domain/validation.js            M1  name, phone, income rules
   ├─ domain/onboarding.js            M1  onboardingStep, newMeta
   ├─ domain/dashboard.js             M2  KPIs, charts data, insights (ADR-009)
   ├─ domain/budget.js                M3  salary split maths (ADR-010)
   ├─ domain/entries.js               M4  entry rules, loans, totals
   ├─ domain/fixed.js                 M4  fixed-cost auto-posting (ADR-012)
   ├─ domain/reports.js               M5  report data sets
   ├─ export/pdf.js  export/excel.js  M5  file generation (ADR-013, ADR-014)
   ├─ domain/settings.js              M6  seeds, settings validation (ADR-015)
   ├─ domain/backup.js                M6  backup, restore, delete my data (ADR-016, ADR-017)
   ├─ i18n/dict.js  i18n/translate.js M7  6 languages (ADR-019)
   ├─ ui/components.js  ui/theme.css  M7  design system (DP §9)
   └─ views/
      ├─ login.js  onboarding.js      M1  S1, S2, S3
      ├─ dashboard.js                 M2  S4
      ├─ budget.js                    M3  S5
      ├─ tracker.js                   M4  S6
      ├─ reports.js                   M5  S7
      └─ settings/fixed.js categories.js types.js prefs.js lang.js   M6  S8–S12
```

## 3. Layer rules

| Rule | Detail |
|---|---|
| L1 | `views/*` render and read input only. They call `domain/*` and `store/local.js`. They never call `store/drive.js` or `fetch`. |
| L2 | `domain/*` functions are pure: data in, data out. No DOM, no IndexedDB, no network. All unit tests target this layer. |
| L3 | Only `store/sync.js` talks to Drive, through `store/drive.js`, using a token from `auth/google.js` `ensureToken()`. |
| L4 | Every write goes through `store/local.js`, which stamps `updatedAt` and `deviceId` and queues the file in the outbox. `applyMerged` and `insertIfAbsent` are the only writes that do not restamp. |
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
| `#login` | S1 Login | `views/login.js` (M1) |
| `#welcome` | S2 Your details | `views/onboarding.js` (M1) |
| `#welcome/income` | S3 Monthly income | `views/onboarding.js` (M1) |
| `#dashboard` | S4 Dashboard | `views/dashboard.js` (M2) |
| `#budget` (`?ready=1`) | S5 Budget Planner | `views/budget.js` (M3) |
| `#tracker` | S6 Financial Tracker | `views/tracker.js` (M4) |
| `#reports` | S7 Reports | `views/reports.js` (M5) |
| `#settings/fixed`, `/categories`, `/types`, `/prefs`, `/lang` | S8–S12 | `views/settings/*.js` (M6) |
| `#settings/details` | S2 in edit mode | `views/onboarding.js` (M1) |

`main.js` `guard(route, meta)` sends signed-out users to `#login`, then uses M1 `onboardingStep(meta)` to send unfinished users to S2 or S3, and everyone else to the requested route (default `#dashboard`).

## 7. Cross-module contracts

```mermaid
flowchart LR
  V1["M1 views"] --> A["M1 auth/google.js"]
  V1 --> B["M3 domain/budget.js"]
  V1 --> S6["M6 domain/settings.js"]
  V2["M2 domain/dashboard.js"] --> B
  V5["M5 domain/reports.js"] --> B
  V6["M6 views/settings"] --> F["M4 domain/fixed.js"]
  V6 --> A
  SY["M7 store/sync.js"] --> A
  ALL["all views"] --> L["M7 store/local.js"]
  SY --> L
  SY --> DR["M7 store/drive.js"]
```

| Provider (module · file) | Function | Used by | Contract |
|---|---|---|---|
| M1 `auth/google.js` | `ensureToken({interactive})` | M7 sync, M6 backup | Resolves an access token or rejects; token kept in memory only |
| M1 `auth/google.js` | `signIn()`, `signOut()`, `revoke()`, `authState()` | M7 `main.js`, M6 delete my data | ADR-006 |
| M1 `domain/onboarding.js` | `onboardingStep(meta)` | M7 `guard` | Returns `details`, `income` or `done` |
| M3 `domain/budget.js` | `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` | M2, M5, M6 | Pure; plan with `limits`, `salary`, `flexible` |
| M3 `domain/budget.js` | `createInitialBudget(ym, income, categories)` | M1 S3 | Returns a `b-YYYY-MM` record; caller saves it |
| M4 `domain/fixed.js` | `postDue(today) → Promise<number>` | M4 view, M6 S8 after add / save / resume | Inserts due fixed entries with `insertIfAbsent`; returns count added |
| M4 `domain/entries.js` | `loanState(entry, today)` | M2, M5 | `pending`, `overdue` or `settled` |
| M6 `domain/settings.js` | `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta()` | M1 (new account), M7 `SEED_IDS` test | Fixed seed ids (§5) |
| M6 `domain/backup.js` | `deleteMyData()` | M6 view | Order fixed by ADR-017 |
| M7 `store/local.js` | `getMeta`, `putProfile`, `putPrefs`, `putRecord(list, rec)`, `putEntry`, `deleteEntry`, `moveEntry` | all modules | Stamp, write, queue (L4) |
| M7 `store/local.js` | `entriesBetween(from, to)`, `entriesInYear(y)`, `getEntry(id)` | M2–M6 | Live records only, except `getEntry` which also returns tombstones |
| M7 `store/local.js` | `insertIfAbsent(rec)` | M4 | One transaction; tombstone counts as present; no restamp |
| M7 `store/local.js` | `knownYears()`, `dataVersion()` | M2, M5 | Years on device or in Drive; change counter for caches |
| M7 `store/local.js` | `getBoot`, `setBoot`, `clearBootSub`, `open`, `destroy` | M1, M6 | ADR-007 |
| M7 `store/sync.js` | `restore()`, `start()`, `stop()`, `now({interactive})` | M1, M6 | `restore` rejects on any Drive error; `{found:false}` only after a successful list |
| M7 `store/sync.js` | `ensureYears(years)` | M2, M5, M6 | Resolves `{ ok, missing, reason }`; never throws |
| M7 `store/sync.js` | `removeAll()` | M6 delete my data | Deletes every file in `appDataFolder` |
| M7 `store/sync.js` | `mergeFile`, `applyMerged` (local) | M6 restore from file | Merge without restamping (ADR-016, ADR-018) |
| M7 `i18n/translate.js` | `t`, `money`, `ymLabel`, `dLabel`, `LANGS` | all views, M5 export | ADR-019 |
| M7 `ui/components.js` | `esc`, `toast`, `confirmDialog`, `emptyState`, `pill`, `syncChip` | all views | L5 |

## 8. Shared constants (`src/config.js`)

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
| M1 Authentication & Onboarding | `auth/google.js`, `domain/validation.js`, `domain/onboarding.js`, `views/login.js`, `views/onboarding.js` | [M1-LLD.md](M1-LLD.md) |
| M2 Dashboard | `domain/dashboard.js`, `views/dashboard.js` | [M2-LLD.md](M2-LLD.md) |
| M3 Budget Planner | `domain/budget.js`, `views/budget.js` | [M3-LLD.md](M3-LLD.md) |
| M4 Financial Tracker | `domain/entries.js`, `domain/fixed.js`, `views/tracker.js` | [M4-LLD.md](M4-LLD.md) |
| M5 Reports | `domain/reports.js`, `export/pdf.js`, `export/excel.js`, `views/reports.js` | [M5-LLD.md](M5-LLD.md) |
| M6 Settings | `domain/settings.js`, `domain/backup.js`, `views/settings/*.js` | [M6-LLD.md](M6-LLD.md) |
| M7 Platform, Storage & Sync | `main.js`, `config.js`, `store/*`, `i18n/*`, `ui/*`, `sw.js`, PWA and hosting files | [M7-LLD.md](M7-LLD.md) |

Related: [Overall HLD](../HLD/PaisaFlow-Overall-HLD.md) · [ADR index](../ADR/index.md) · [Test Spec index](../Test-Spec/index.md).
