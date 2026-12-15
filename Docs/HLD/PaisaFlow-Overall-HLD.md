# PaisaFlow — Overall High-Level Design (HLD)

| Document | Version | Date | Status | Based on |
|---|---|---|---|---|
| PaisaFlow Overall HLD | 1.0 | 13 December 2026 | Draft for development | BRD v1.0, FRD v1.0, Design Plan v1.0 (Google Drive edition), Design/PaisaFlow-mockup.html |

## 1. Purpose and baseline

This document is the system-level design that every module pack (M1–M7) builds on. It describes the whole product once: architecture, components, data, sync, security and deployment. Module documents only add what is specific to that module.

**Architecture baseline.** The Design Plan *replaces* the Supabase back end described in the BRD and FRD with storage in each user's own Google Drive (see **ADR-001**). Screens, fields, calculations, validation and messages stay as written in the BRD and FRD. Where the BRD or FRD mention Supabase, tables, row-level security, Admin or Member roles, this design follows the Design Plan instead. The traceability matrix (`Docs/Traceability/PaisaFlow-Traceability-Matrix.md`) lists every requirement that is superseded.

## 2. Document set

| Folder | Contents |
|---|---|
| `Docs/BRD/` | Business Requirements Document (md + pdf). |
| `Docs/FRD/` | Functional Requirements Document (md + pdf). |
| `Docs/Overall design plan/` | Design Plan, Google Drive edition (md). |
| `Design/` | `PaisaFlow-mockup.html`: the clickable UI reference. |
| `Docs/HLD/` | All High-Level Designs (Markdown): `PaisaFlow-Overall-HLD.md` (this document) + M1–M7, in one folder; single `index.md`. |
| `Docs/LLD/` | All Low-Level Designs (Markdown): `PaisaFlow-Overall-LLD.md` + M1–M7, in one folder; single `index.md`. |
| `Docs/ADR/` | All Architecture Decision Records ADR-001…020 (Markdown) in one folder; single index `Docs/ADR/index.md` with a module column. |
| `Docs/TDD/` | All Technical Design Documents (Markdown): `PaisaFlow-Overall-TDD.md` + M1–M7, in one folder; single `index.md`. |
| `Docs/Test-Spec/` | All Test Specifications (Markdown): `PaisaFlow-Overall-Test-Spec.md` + M1–M7, in one folder; single `index.md`. |
| `Docs/Traceability/` | Requirements Traceability Matrix (Markdown). |

### 2.1 Conventions used in all documents

| Item | Convention |
|---|---|
| Screen IDs | Design Plan numbering is canonical: S1 Login, S2 Your details, S3 Monthly income, S4 Dashboard, S5 Budget Planner, S6 Financial Tracker, S7 Reports, S8 Fixed monthly, S9 Categories, S10 Types, **S11 Preferences**, **S12 Language**. FRD S11 *Users & roles* is superseded; FRD S12/S13 become S11/S12. |
| Requirement IDs | BRD: AUTH, ONB, DSH, BUD, TRK, REP, FIX, CAT, TYP, USR, PRF, LNG. FRD: FR-xx, NFR-xx, WF-xx. Design Plan: `DP §n` and goals G1–G8, risks R1–R6, questions Q1–Q3. |
| ADR numbers | Global: 001–005 system, 006–008 M1, 009 M2, 010 M3, 011–012 M4, 013–014 M5, 015–017 M6, 018–020 M7. |
| Test case IDs | `TC-M<n>-<nnn>` (e.g. TC-M3-004). |
| Money | Whole rupees, stored as integers (FRD §1.2). |
| Dates | Months `YYYY-MM`; dates `YYYY-MM-DD` in the user's local time zone. |

### 2.2 Modules

| # | Module | Screens | Main source files (DP §10) |
|---|---|---|---|
| M1 | Authentication & Onboarding | S1, S2, S3 | `auth/google.ts`, `domain/validation.ts`, `domain/onboarding.ts`, `views/Login.svelte`, `views/Onboarding.svelte` |
| M2 | Dashboard | S4 | `domain/dashboard.ts`, `views/Dashboard.svelte` |
| M3 | Budget Planner | S5 | `domain/budget.ts`, `views/Budget.svelte` |
| M4 | Financial Tracker | S6 | `domain/fixed.ts`, `domain/entries.ts`, `views/Tracker.svelte` |
| M5 | Reports | S7 | `domain/reports.ts`, `export/pdf.ts`, `export/excel.ts`, `views/Reports.svelte` |
| M6 | Settings | S8–S12 | `domain/settings.ts` (incl. seeds `SEED_TYPES` / `SEED_CATEGORIES`), `domain/backup.ts`, `views/settings/*.js` |
| M7 | Platform, Storage & Sync | all | `main.ts`, `config.ts`, `store/local.ts`, `store/drive.ts`, `store/sync.ts`, `i18n/*`, `ui/*`, `sw.js`, `manifest.webmanifest` |

## 3. Architecture overview

PaisaFlow is a single-page web app with **no server and no central database** (DP §1, G1). All logic runs on the device. Data is stored first in IndexedDB (**ADR-002**) and backed up as JSON files to the user's own Google Drive App Data folder (**ADR-001**). The same web app is installed on Android as a Trusted Web Activity (**ADR-005**) and served from static hosting (**ADR-004**).

```mermaid
flowchart LR
  subgraph Device["User's phone / browser"]
    UI["PaisaFlow SPA<br/>views + domain"]
    IDB[("IndexedDB<br/>paisaflow-&lt;sub&gt;")]
    SW["Service worker<br/>offline app files"]
    UI <--> IDB
    UI --- SW
  end
  subgraph Google["Google (user's own account)"]
    GIS["Google Identity Services<br/>token client"]
    UINFO["userinfo endpoint"]
    DRV[("Drive "Paisa Route" folder<br/>JSON files")]
  end
  HOST["Static hosting<br/>Vercel / Netlify"]
  HOST -- "HTML, JS, CSS" --> UI
  UI -- "sign in, access token" --> GIS
  UI -- "sub, email, name, picture" --> UINFO
  UI -- "Drive REST v3<br/>list / get / create / patch / delete" --> DRV
```

### 3.1 Layers and the one dependency rule

```mermaid
flowchart TD
  V["views/*<br/>render screens, read form input"] --> D["domain/*<br/>budget, fixed, reports, validation"]
  V --> L["store/local.ts<br/>IndexedDB read / write"]
  D --> L
  L --> O[("outbox")]
  S["store/sync.ts<br/>merge, schedule, status"] --> L
  S --> DR["store/drive.ts<br/>Drive REST calls"]
  S --> A["auth/google.ts<br/>ensureToken()"]
  X["export/pdf.ts, export/excel.ts"] --> D
```

**Rule (DP §10):** views never call Drive. Views → domain → `store/local.ts`. Only `store/sync.ts` talks to Drive, through `store/drive.ts`.

### 3.2 Component responsibilities

| Component | Responsibility | Module |
|---|---|---|
| `main.ts` | Boot, route by hash (`#login`, `#welcome`, `#welcome/income`, `#dashboard`, `#budget`, `#tracker`, `#reports`, `#settings/<page>`, `#settings/details`), `guard(route, meta)` (calls M1 `onboardingStep`), render loop | M7 |
| `config.ts` | `GOOGLE_CLIENT_ID`, scopes, file names, debounce and retry timings | M7 |
| `auth/google.ts` | GIS token client, `userinfo`, silent re-auth, revoke (DP §4) | M1 |
| `store/local.ts` | IndexedDB stores `meta`, `entries`, `outbox`, `device` (DP §5.5) | M7 |
| `store/drive.ts` | Five Drive REST calls (DP §6.5) | M7 |
| `store/sync.ts` | Per-file pull–merge–push, triggers, status chip, back-off (DP §6) | M7 |
| `domain/dashboard.ts` | KPI, chart and insight data sets for S4 (pure) | M2 |
| `domain/budget.ts` | Salary split maths (FRD §6.1) | M3 |
| `domain/fixed.ts` | Fixed-expense auto-posting (FRD §7.3, FR-20) | M4 |
| `domain/entries.ts` | Entry validation, loan state, totals, filters | M4 |
| `domain/reports.ts` | Report data sets for 7 report types (FRD §8.1) | M5 |
| `domain/onboarding.ts` | `onboardingStep(meta)` rule used by the `main.ts` guard; new-meta builder (ADR-008) | M1 |
| `domain/settings.ts` | Seed types and categories with fixed ids (`SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta`, ADR-015), validators, cascades, sample data | M6 |
| `domain/backup.ts` | Backup file build / parse, restore by merge, Delete my data runner (ADR-016, ADR-017) | M6 |
| `export/pdf.ts`, `export/excel.ts` | jsPDF + AutoTable, ExcelJS file generation (FRD §8.2) | M5 |
| `i18n/dict.ts`, `i18n/translate.ts` | 6-language dictionary, `t(key)`, Intl month/weekday names | M7 |
| `ui/*.svelte`, `ui/theme.css` | Design-system components and tokens from the mockup (DP §9) | M7 |
| `views/*` | One file per screen | M1–M6 |

## 4. Data design

### 4.1 Drive files ("Paisa Route" folder, DP §5.1)

| File | Contents | Change rate |
|---|---|---|
| `paisaflow-meta.json` | `profile`, `prefs`, `types`, `categories`, `fixed`, `budgets`, `sync` | Rare |
| `paisaflow-entries-YYYY.json` | All tracker entries dated in year YYYY | Often (current year) |

### 4.2 Record rules (DP §5.2)

Every list record carries `id` (random, never reused), `updatedAt` (ms since epoch), `deviceId` and `deleted` (tombstone; purged after 90 days). Seed types and categories use fixed ids (`t-exp`, `c-food`, …). Budget ids are `b-<YYYY-MM>`. Auto-posted fixed entries use `e-fix-<fixedId>-<YYYY-MM>`.

### 4.3 Entity model

```mermaid
erDiagram
  PROFILE ||--|| PREFS : has
  PROFILE ||--o{ BUDGET : "plans (one per month)"
  PROFILE ||--o{ FIXED : owns
  PROFILE ||--o{ ENTRY : records
  TYPE ||--o{ CATEGORY : "behaviour of"
  CATEGORY ||--o{ ENTRY : classifies
  CATEGORY ||--o{ FIXED : classifies
  FIXED ||--o{ ENTRY : "auto-posts"
  PROFILE { string sub string email string name string job string phoneCc string phone int monthlyIncome string onboardedAt }
  TYPE { string id string name string kind string color }
  CATEGORY { string id string name string typeId string grp int pct string color }
  BUDGET { string id string ym int salary json w }
  FIXED { string id string catId int amount int day string from string until bool active }
  ENTRY { string id string date string typeId string catId int amount string note string fixedId string person string due string status string settledOn }
```

### 4.4 Local store (IndexedDB, DP §5.5)

Database `paisaflow-<sub>` (one per Google account) with stores `meta` (key `'meta'`), `entries` (key `id`, index `date`), `outbox` (auto key, file names pending upload) and `device` (`deviceId`, `sub`, Drive file ids, last sync per file).

Because the database name depends on `sub`, boot first reads a small **boot pointer** in `localStorage['paisaflow-boot']` = `{ sub, lang, theme }` (ADR-007, M7 OP-M7-1), through M7 `getBoot` / `setBoot` / `clearBootSub`. It never holds a token. `sub` is written only once the account's local `meta` exists and is cleared on Sign out and Delete my data; `lang` and `theme` stay so S1 shows the user's language and theme (AUTH-03).

## 5. Sync design (summary; detail in M7)

```mermaid
sequenceDiagram
  participant V as View
  participant L as store/local.ts
  participant S as store/sync.ts
  participant A as auth/google.ts
  participant D as Drive
  V->>L: save(record) with updatedAt, deviceId
  L->>L: write IndexedDB, add file to outbox
  L-->>V: UI updates at once
  Note over S: 3 s debounce, or visibilitychange, or online
  S->>A: ensureToken()
  A-->>S: token (or banner "Tap to back up")
  S->>D: GET file?alt=media
  D-->>S: remote JSON
  S->>S: merge(local, remote) per record
  S->>L: save merged
  S->>D: PATCH file (only if changed)
  S->>L: clear outbox, record lastSync
```

Merge is record-level last-write-wins with `deviceId` tie-break and tombstones (DP §6.3, **ADR-018**). Triggers: app open, local change (debounced 3 s), background, `online`, every 5 minutes, on-demand older years (DP §6.4).

## 6. Key user journeys

| Journey | Source | Owning module |
|---|---|---|
| First login → S2 → S3 → S5 with "plan ready" card | FRD WF-01, DP §7.1 | M1 (+M3) |
| Returning user → Dashboard; new device → restore from Drive | FRD WF-02, DP §7.2–7.3 | M1, M7 |
| Monthly cycle: fixed auto-post, plan, daily entries, review, report | FRD WF-03 | M3, M4, M2, M5 |
| Loan lifecycle: stored `status` `open` → `settled`; shown as Pending / Overdue (open, due < today) / Settled | FRD WF-04 | M4 |
| Report and export | FRD WF-05 | M5 |
| Settings changes | FRD WF-06 | M6 |
| Offline use | DP §7.4 | M7 |
| Sign out / delete my data | FRD WF-07, DP §7.5, §13.3 | M1, M6 |

## 7. Cross-cutting concerns

| Concern | Design | Source |
|---|---|---|
| Security | Scope `drive.file` only; token in memory only; no client secret; CSP limits script, connect and frame sources; all user text HTML-escaped | DP §13.2, NFR-04, ADR-020 |
| Privacy | All data only on device + user's own Drive; developer sees nothing | DP §13.1, NFR-05 |
| Performance | First screen ≤ 3 s on 4G; filter/chart ≤ 300 ms for 12 months; PDF ≤ 5 s; year files keep data small | NFR-01, DP §5.6 |
| Responsive | 360–1920 px; drawer < 900 px; touch ≥ 44 px; inputs 16 px | NFR-02, DP §9.4 |
| Accessibility | Labels, keyboard, focus rings, aria-live, WCAG AA in both themes | NFR-03 |
| i18n | ml, en, hi, kn, ta, de; whole app re-renders on change; brand, emails, phone codes never translated | LNG-01…03, FRD §9.6, ADR-019 |
| Theme | Light/dark tokens from the mockup | DP §9.1 |
| Motion | ≤ 300 ms, respects `prefers-reduced-motion` | NFR-07 |
| Offline | Service worker caches app files; IndexedDB holds data | G4, ADR-002, ADR-005 |

## 8. Deployment

```mermaid
flowchart LR
  DEV["GitHub repo<br/>(private)"] -- push --> HOST["Vercel / Netlify<br/>static, HTTPS"]
  HOST --> WEB["Browser users<br/>(PWA install)"]
  HOST --> AL[".well-known/assetlinks.json"]
  BW["Bubblewrap / PWABuilder"] --> AAB[".aab"] --> PLAY["Google Play<br/>(TWA in Chrome)"]
  AL -. "Digital Asset Links" .- PLAY
  GCP["Google Cloud project<br/>OAuth client, consent screen"] -. "client id" .- HOST
```

Costs: about ₹2,100 once (Play fee); running cost ₹0 (DP §14).

## 9. Module designs at a glance

Each module has its own HLD in this folder with full context, data, sequence diagrams, states and non-functional detail. This section is the overall map.

```mermaid
flowchart LR
  M1["M1 Auth & Onboarding<br/>S1–S3"] --> M3["M3 Budget Planner<br/>S5"]
  M1 --> M6
  M2["M2 Dashboard<br/>S4"] --> M3
  M2 --> M4["M4 Financial Tracker<br/>S6"]
  M5["M5 Reports<br/>S7"] --> M3
  M6["M6 Settings<br/>S8–S12"] --> M4
  M6 --> M1
  M1 --> M7[("M7 Platform, Storage & Sync<br/>all screens")]
  M2 --> M7
  M3 --> M7
  M4 --> M7
  M5 --> M7
  M6 --> M7
```

*Arrows show "uses". Every module stores and reads data only through M7 (`store/local.ts`); only M7 `store/sync.ts` talks to Google Drive.*

| Module | Purpose | Key components | Main flows | Module HLD |
|---|---|---|---|---|
| M1 Authentication & Onboarding | Google sign-in, session, first-login details and income | `auth/google.ts`, `views/Login.svelte`, `views/Onboarding.svelte`, `domain/validation.ts`, `domain/onboarding.ts` | Boot with existing session · Sign in, new vs returning · Onboarding S2 → S3 → S5 · Token renewal and "Tap to back up" · Sign out · Edit details | [M1-HLD.md](M1-HLD.md) |
| M2 Dashboard | Read-only KPIs, charts, budget usage, loans and insights for a filtered period | `views/Dashboard.svelte`, `domain/dashboard.ts`, Chart.js; reuses M3 `domain/budget.ts` | Open S4 and filter · Load an older year on demand · Load sample data (empty state) | [M2-HLD.md](M2-HLD.md) |
| M3 Budget Planner | Salary → fixed costs first → flexible money split by % | `views/Budget.svelte`, `domain/budget.ts` | Open S5 for a month · Edit and save plan · First-login plan with ready card | [M3-HLD.md](M3-HLD.md) |
| M4 Financial Tracker | Month list of entries, add/edit/delete, loans and dues, fixed-cost auto-posting | `views/Tracker.svelte`, `domain/entries.ts`, `domain/fixed.ts` | Open S6 and auto-post · Add, edit, delete · Mark settled · Two devices post the same fixed cost | [M4-HLD.md](M4-HLD.md) |
| M5 Reports | 7 report types with preview, PDF and Excel export | `views/Reports.svelte`, `domain/reports.ts`, `export/pdf.ts`, `export/excel.ts` | Open S7 and preview · Download PDF · Download Excel · Older years on demand | [M5-HLD.md](M5-HLD.md) |
| M6 Settings | Fixed monthly, categories, types, preferences with backup, language | `views/settings/*.js`, `domain/settings.ts` (seeds, validation), `domain/backup.ts` | Add/edit fixed expense · Edit/delete category · Backup card · Delete my data · Language and preferences | [M6-HLD.md](M6-HLD.md) |
| M7 Platform, Storage & Sync | Boot, routing, IndexedDB, Drive sync, i18n, theme, PWA, security | `main.ts`, `config.ts`, `store/local.ts`, `store/drive.ts`, `store/sync.ts`, `i18n/*`, `ui/*`, `sw.js`, `manifest.webmanifest` | Boot and route · Local change and push · First run on a new device · Token needed | [M7-HLD.md](M7-HLD.md) |

## 10. System ADRs

| ADR | Title |
|---|---|
| ADR-001 | Store user data in Google Drive "Paisa Route" folder instead of Supabase |
| ADR-002 | Local-first: IndexedDB is the source of truth on the device |
| ADR-003 | Vanilla JavaScript SPA (optional Vite build) reusing the mockup UI. Superseded by ADR-024 |
| ADR-004 | Static hosting on Vercel or Netlify from a private GitHub repo |
| ADR-005 | PWA packaged as a Trusted Web Activity for Google Play |

## 11. Open points

| # | Point | Source |
|---|---|---|
| OP-1 | The Design Plan refers to BRD/FRD **v1.1**; the files in `Docs/BRD/` and `Docs/FRD/` are **v1.0**. Confirm no v1.1 changes are missing. | DP header |
| OP-2 | BRD scope lists "offline-first sync" and "native apps" as out of scope; the Design Plan makes both in scope (G4, G7). This design follows the Design Plan. | BRD §1.3 |
| OP-3 | The mockup contains email/password screens (sign-in, create account, forgot password, demo password) that contradict Google-only sign-in (AUTH-01, AUTH-02). See M1. | Design/mockup |
| OP-4 | Keep "Load sample data" in production? Suggested: only on the empty state. | DP Q1 |
| OP-5 | Custom domain or `username.github.io` (needed at domain root for assetlinks). | DP Q2 |
| OP-6 | `drive.file` may need Google OAuth verification before public launch. | DP R1 |
