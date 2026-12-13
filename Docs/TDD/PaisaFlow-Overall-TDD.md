# PaisaFlow — Overall Technical Design Document (TDD)

| Document | Version | Date | Status | Based on |
|---|---|---|---|---|
| PaisaFlow Overall TDD | 1.0 | 13 December 2026 | Draft for development | BRD v1.0, FRD v1.0, Design Plan v1.0, M1–M7 TDDs |

## 1. Purpose

This is the top-level technical design for the whole PaisaFlow product. It states what is being built and what is not, the technology, the goals, the full list of technical decisions (ADRs), how the requirements are spread across modules, the delivery plan, and one register of every risk and open point from the module TDDs. Detail for each module is in its own TDD in this folder. Architecture is in the [Overall HLD](../HLD/PaisaFlow-Overall-HLD.md); code-level contracts are in the [Overall LLD](../LLD/PaisaFlow-Overall-LLD.md).

## 2. Product summary

PaisaFlow is a personal finance web app, also installable as an Android app, with five areas: **Dashboard, Budget Planner, Financial Tracker, Reports, Settings**. It runs in six languages with light and dark themes. There is **no server and no central database**. Data is saved on the device first (IndexedDB) and backed up to the user's own Google Drive App Data folder (ADR-001, ADR-002).

## 3. Goals and non-goals

| # | Goal (DP §2.1) | Where met |
|---|---|---|
| G1 | Zero running cost: no database, no server, free static hosting | ADR-001, ADR-004 |
| G2 | Sign in only with Google; Google handles the account chooser and password | M1, ADR-006 |
| G3 | Data restored automatically on any device with the same Google account | M1, M7 |
| G4 | Works offline; syncs when the network returns | M7, ADR-002, ADR-018 |
| G5 | Each user's data is private; no admin, no shared data | ADR-001, ADR-015 |
| G6 | First login asks for name, job, mobile and income, then opens the Budget Planner; later logins open the Dashboard | M1, M3 |
| G7 | Published on Google Play; same code runs in any browser | ADR-005 |
| G8 | Six languages, light and dark theme, responsive, animated | M7, ADR-019 |

**Not in this release (DP §2.2):** admin views, shared family accounts or seeing another user's data; bank, UPI or SMS auto-import; an iOS App Store release; real-time collaboration between devices.

## 4. Scope by module

| Module | Screens | In scope | Module TDD |
|---|---|---|---|
| M1 Authentication & Onboarding | S1–S3, S2 edit mode | Google sign-in, session, token renewal, onboarding steps 2–3, sign out | [M1-TDD.md](M1-TDD.md) |
| M2 Dashboard | S4 | Filters, KPIs, charts, budget usage, loans, fixed coming up, insights, empty state | [M2-TDD.md](M2-TDD.md) |
| M3 Budget Planner | S5 | Salary fallback, fixed-first split, save / reset plan, ready card | [M3-TDD.md](M3-TDD.md) |
| M4 Financial Tracker | S6 | Month list, add / edit / delete entries, loans and dues, fixed auto-posting | [M4-TDD.md](M4-TDD.md) |
| M5 Reports | S7 | 7 report types, preview, PDF and Excel export | [M5-TDD.md](M5-TDD.md) |
| M6 Settings | S8–S12 | Fixed monthly, categories, types, preferences with backup and delete my data, language | [M6-TDD.md](M6-TDD.md) |
| M7 Platform, Storage & Sync | all | Boot, routing, IndexedDB, Drive sync, i18n, theme, PWA, CSP, hosting, Android | [M7-TDD.md](M7-TDD.md) |

## 5. Technology

| Area | Choice | Decision |
|---|---|---|
| App | Svelte 5 components + TypeScript (strict), Vite build, hash routing | ADR-024 |
| Local data | IndexedDB, one database per Google account | ADR-002, ADR-007 |
| Cloud backup | Google Drive REST v3, `appDataFolder`, scope `drive.appdata` | ADR-001 |
| Sign-in | Google Identity Services token client | ADR-006 |
| Sync | Record-level last-write-wins merge with tombstones | ADR-018 |
| Charts | Chart.js | ADR-009 |
| Export | jsPDF + AutoTable, ExcelJS (bundled locally) | ADR-013, ADR-014 |
| Languages | In-app dictionary + Intl | ADR-019 |
| Security | CSP, token in memory only, no secrets, HTML escaping | ADR-020 |
| Hosting | Vercel or Netlify from a private GitHub repo | ADR-004 |
| Android | PWA packaged as a Trusted Web Activity | ADR-005 |

## 6. Requirements coverage

| Module | BRD IDs | Superseded by ADR-001 |
|---|---|---|
| M1 | AUTH-01…07, ONB-01…10 | AUTH-06 |
| M2 | DSH-01…09 | DSH-02 |
| M3 | BUD-01…10 | — |
| M4 | TRK-01…09 | TRK-08 |
| M5 | REP-01…07 | REP-02 |
| M6 | FIX-01…03, CAT-01…05, TYP-01…04, USR-01…03, PRF-01…03, LNG-01…03 | CAT-04, TYP-04, USR-01…03 |
| M7 | FRD §3, §10, §11 (NFR-01…07), DP G1–G8 | FR-01, FR-02, FRD §10.2 |

Row-by-row status (active, adapted, superseded) is in the [Traceability Matrix](../Traceability/PaisaFlow-Traceability-Matrix.md). Test cases for every module are in the [Test Spec index](../Test-Spec/index.md).

## 7. Delivery plan (DP §16)

| Phase | Work | Output | Modules |
|---|---|---|---|
| 1. Setup | GitHub repo, Vercel/Netlify, Google Cloud project, OAuth client, consent screen (testing) | Empty app online with Google sign-in | M1, M7 |
| 2. Local store | Replace the mockup's storage with IndexedDB, one database per account | App works fully offline on one device | M7, M2–M6 |
| 3. Drive sync | `drive.ts`, `sync.ts`, merge, status chip, token handling | Data restores on a second device | M7, M1 |
| 4. Onboarding + backup UI | First-login steps, Backup card, Delete my data | Complete user journeys | M1, M3, M6 |
| 5. PWA | Manifest, icons, service worker, CSP | Installable, offline-capable web app | M7 |
| 6. Legal pages | `privacy.html`, `delete-account.html` | Public URLs for Play Console | M7 |
| 7. Android | Bubblewrap / PWABuilder build, assetlinks, Play listing, data safety | `.aab` on internal and closed testing | M7 |
| 8. Closed test | 12+ testers for 14 days; OAuth verification if needed | Production-ready build | all |
| 9. Launch | Publish OAuth consent, release to production | Live on Play Store | all |

## 8. Technical decisions (ADR register)

| ADR | Decision | Module |
|---|---|---|
| [ADR-001](../ADR/ADR-001-google-drive-appdata-instead-of-supabase.md) | Store user data in Google Drive appDataFolder instead of Supabase | Overall |
| [ADR-002](../ADR/ADR-002-local-first-indexeddb.md) | Local-first — IndexedDB is the source of truth on the device | Overall |
| [ADR-003](../ADR/ADR-003-vanilla-js-spa.md) | Vanilla JavaScript SPA with hash routing, reusing the mockup UI. Superseded by ADR-024 | Overall |
| [ADR-004](../ADR/ADR-004-static-hosting.md) | Static hosting on Vercel or Netlify from a private GitHub repository | Overall |
| [ADR-005](../ADR/ADR-005-pwa-and-twa.md) | Ship as a PWA, packaged for Google Play as a Trusted Web Activity | Overall |
| [ADR-006](../ADR/ADR-006-gis-token-client-in-memory-token.md) | Google Identity Services token client, access token in memory only, no refresh token, silent renewal with a "Tap to back up" fallback | M1 |
| [ADR-007](../ADR/ADR-007-one-indexeddb-per-google-sub.md) | One IndexedDB database per Google account (`paisaflow-<sub>`) with a small device-level session pointer | M1 |
| [ADR-008](../ADR/ADR-008-onboarding-state-from-drive-meta.md) | Onboarding and new-user state are derived from `paisaflow-meta.json` in Drive and the profile fields, not from a server flag | M1 |
| [ADR-009](../ADR/ADR-009-client-side-dashboard-aggregation-and-chartjs.md) | Client-side dashboard aggregation in pure functions, Chart.js charts recreated on theme and language change | M2 |
| [ADR-010](../ADR/ADR-010-budget-per-month-and-limit-rules.md) | One budget plan per month, salary fallback chain, whole-rupee limits including fixed costs | M3 |
| [ADR-011](../ADR/ADR-011-year-partitioned-entry-files.md) | Year-partitioned entry files paisaflow-entries-YYYY.json | M4 |
| [ADR-012](../ADR/ADR-012-deterministic-ids-for-auto-posted-fixed-entries.md) | Deterministic ids for auto-posted fixed entries and tombstone-aware posting | M4 |
| [ADR-013](../ADR/ADR-013-in-browser-pdf-with-jspdf-autotable.md) | Build PDF reports in the browser with jsPDF + AutoTable, standard fonts (English/German only), charts rasterised from Chart.js canvases | M5 |
| [ADR-014](../ADR/ADR-014-in-browser-excel-with-exceljs.md) | Build Excel reports in the browser with ExcelJS, dates as UTC, real number formats | M5 |
| [ADR-015](../ADR/ADR-015-per-user-categories-and-types-with-fixed-seed-ids.md) | Per-user categories and types in meta with fixed seed ids, replacing shared admin config | M6 |
| [ADR-016](../ADR/ADR-016-json-backup-download-and-restore-by-merge.md) | JSON backup download and restore by merge | M6 |
| [ADR-017](../ADR/ADR-017-delete-my-data-flow-and-order-of-operations.md) | Delete my data flow and order of operations | M6 |
| [ADR-018](../ADR/ADR-018-record-level-lww-merge-with-tombstones.md) | Record-level last-write-wins merge with deviceId tie-break, tombstones and monotonic updatedAt | M7 |
| [ADR-019](../ADR/ADR-019-in-app-i18n-dictionary.md) | In-app i18n dictionary keyed by English text, instant re-render, Intl for dates | M7 |
| [ADR-020](../ADR/ADR-020-security-csp-token-in-memory.md) | Security — CSP, access token in memory only, no secrets, local libraries, HTML-escape all user text | M7 |

## 9. Risks and open points register

Every risk (`R-…`) and open point (`OP-…`) from the module TDDs, in one place for business sign-off. Each row is copied from its module TDD, which stays the source.

| ID | Item | Proposed handling |
|---|---|---|
| OP-1 | Design Plan cites BRD/FRD **v1.1**; the files are **v1.0**. Confirm no v1.1 changes are missing. | Confirm with the document owner (Overall HLD §11). |
| **M1** | | |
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
| **M2** | | |
| OP-M2-1 | FRD §5 says the trend is "per day (Month/Range)"; the mockup shows the last 6 months per month in Month view. | Follow FRD: per day in Month and Range. Range longer than 400 days switches to per month (the mockup caps at 400 days). |
| OP-M2-2 | To receive / To pay are all-time, but DP §6.4 loads only the current year (+ previous in January). Open loans in older year files are missing on a new device. | On first dashboard open per session, call `sync.ensureYears` with every known older year in the background; re-render when each arrives. |
| OP-M2-3 | Loan status: FRD "pending", DP §5.4 `open`. | Store and test `open`; show FRD wording. Same point as TRK-05 in M4. |
| OP-M2-4 | Mockup shows a Balance hero, budget ring, "Safe to spend / day" and "Recent entries"; FRD §5 does not list them. | Not built in this release. Confirm with the business owner. |
| OP-M2-5 | Insight texts: FRD gives examples only. Over budget, near limit, fixed %, savings change, owes you and biggest one-off texts come from the mockup; the "Top category" text is new. | Use the texts in M2-LLD §4.3; confirm and translate. |
| OP-M2-6 | Amber "near limit" colour uses `prefs.alert` (80) in the mockup; DP §5.3 prefs has no `alert`. | Constant `ALERT_PCT = 80` in `config.ts`; red only above the limit (FRD). |
| OP-M2-7 | Category chips: the mockup lists expense categories only; FRD says "Category multi-select". | Show all live categories (any kind), so Income can be filtered too. |
| OP-M2-8 | "Change vs last month": the mockup compares the last two completed months, whatever the filter. | Follow the mockup (one rule, not filter dependent). |
| OP-M2-9 | Messages for loading an older year and for failure offline are not in the sources. | "Loading <year>…" and "Couldn't load <year> — showing data on this device". Confirm. |
| OP-M2-10 | Toast after sample load: the mockup has "Sample data loaded" (local) and "Sample data loaded into your account" (cloud). | Use "Sample data loaded": data is saved on the device first and uploaded later. |
| OP-M2-11 | `src/domain/dashboard.ts` is not in the DP §10 layout. | Added (ADR-009); Overall HLD module table to list it. |
| OP-M2-12 | "Fixed, coming up" exists only in the mockup Tracker, which also uses a `skip` list not in DP §5.3. | Show it on S4 for the current month, without `skip`. |
| OP-M2-13 | Empty state from local data only would offer "Load sample data" on a new device whose real entries are all in older Drive year files. | Not empty while a known year file is not yet loaded (`hasData` with `knownYears`). |
| R-M2-1 | 12 months of a heavy user ≈ 3,000 entries; recompute must stay ≤ 300 ms on a mid-range phone. | One pass per widget over in-memory arrays; date-keyed buckets; no per-day filtering. |
| **M3** | | |
| OP-M3-1 | FRD §6.1 `Limit[c] = round(Flexible × w[c] ÷ 100)` does not add the category's fixed costs, but auto-posted fixed entries count as spent in that category, so Rent would always show "over". The mockup adds `fixedByCat[c]` to the limit. | Follow the mockup (ADR-010). Confirm with the business owner. |
| OP-M3-2 | BRD §4.1 says fall back to the *previous month's* plan; FRD §6.1 says *latest earlier saved plan*. | Follow FRD (latest earlier), which includes the previous month. |
| OP-M3-3 | Needs/Wants/Savings totals: the mockup excludes categories that have fixed costs from the Needs/Wants groups (shown in the Fixed segment instead). | Follow the mockup so the bar adds up to the salary. |
| OP-M3-4 | Rounding: `round` per category may make Σ limits differ from Flexible by a few rupees. | Accept; show values as computed. |
| **M4** | | |
| OP-M4-1 | Loan status: DP §5.4 stores `open` \| `settled`; FRD §2.4 / §10.1 use `pending` \| `settled`. | Store `open` (DP is the storage baseline). Display state Pending = `open` and not overdue. Restore-from-file and reads map a stray `pending` to `open`. |
| OP-M4-2 | Due date: FRD §7.2 says optional; the mockup makes it required. | Follow FRD (optional). A loan with no due date is never overdue and shows "Pending". |
| OP-M4-3 | Month totals strip: FRD §7.1 lists Income, Spent, To receive, To pay; the mockup shows Income, Spent, Balance. To receive / To pay are not month-bound in the Dashboard (FRD §5: all time). | Follow FRD fields. Income / Spent = month; To receive / To pay = all open loans (all time), same as the Dashboard. |
| OP-M4-4 | Category list: FRD filters by the Type's **behaviour** (kind); the mockup filters by `typeId`. | Follow FRD (kind), so a custom Type such as "Gift received" works at once with income categories (BRD M6 acceptance). |
| OP-M4-5 | Messages the sources do not give: empty date, empty person name, note too long, loan without due date. | New i18n keys "Pick a date", "Enter a name", "Note can be up to 120 characters", "Pending". Confirm wording. Add toast: FRD "Entry added" (mockup "Added: <type> ₹X" not used). |
| OP-M4-6 | Auto-posts are written with `updatedAt: 0` and must not be restamped, so M7 needs `insertIfAbsent(rec)` (get + put in one IndexedDB transaction, no stamping). | Agreed: M7-LLD §4.3 `insertIfAbsent(rec) → boolean` (ADR-012). |
| OP-M4-7 | Tombstones are purged after 90 days (DP §5.2). A purged auto-post tombstone would let the entry be posted again. | Auto-posting only looks at the current and previous month (≤ 62 days back), so the tombstone of any month it checks is never older than 90 days. M7 purge must keep the 90-day minimum. |
| OP-M4-8 | Catch-up: FRD says "on first load in a month"; the mockup back-fills every month since `from`. | Post the current and previous month only (also matches DP §6.4: previous year is pulled in January). A month missed for longer is not back-filled. |
| OP-M4-9 | Moving an auto-posted entry into another month of the same year keeps its id; moving it to another year gives it a new id but keeps `fixedId`. FRD "no entry with that fixed_id exists for the month" then also stops the target month's own posting. | Follow FRD literally (skip if any live entry with that `fixedId` is in the month). Rare; confirm. |
| OP-M4-10 | Open loans dated in older years are only visible once that year file is on the device; a new device pulls only the current (and in January the previous) year. | **Resolved:** M7 `sync.restore()` downloads every year file on first restore (M7-LLD, TC-M7-116). |
| OP-M4-11 | Delete confirmation text is not in the FRD. | Use the mockup texts: "Delete this entry?" and, for a fixed entry, "Delete this fixed entry for this month only? It will not be added again for this month." |
| **M5** | | |
| OP-M5-1 | **Android TWA downloads.** `showSaveFilePicker` does not exist on Android Chrome, so the app falls back to a `blob:` URL with `<a download>`. It is not confirmed that every Chrome version used by the TWA hands a `blob:` download to the Android download manager, and on this path the app cannot detect "cancel" or failure. | Test on a real phone with the TWA build (TC-M5-205, DP §15.3). If it fails, add a Web Share fallback (`navigator.share({ files })`). On the anchor path "PDF saved." / "Excel file saved." means "handed to the browser". |
| OP-M5-2 | FRD §8.1 gives Multi-month controls "From month, To month"; the mockup uses month chips ("none picked = all months"). | Follow the FRD (From / To month, whole months, swapped if reversed, default the last 3 months). |
| OP-M5-3 | FRD §8.2 lists Excel sheets Summary, Statement, Categories, Entries, Loans; the mockup also writes "Charts" and "Fixed expenses" sheets and calls Entries "Transactions". | Follow the FRD list. Statement is written when the report covers more than one month (Multi-month, Yearly, long Custom ranges). |
| OP-M5-4 | User-typed text (notes, person names, category names) in Malayalam, Hindi, Kannada or Tamil cannot be shown by standard PDF fonts. | PDF replaces characters outside Latin-1 with "?"; Excel keeps the original text. Confirm with the business owner. |
| OP-M5-5 | Chart images in the PDF are taken from the on-screen canvases, so their axis labels are in the screen language (e.g. Malayalam) while PDF text is English/German, and resolution depends on screen size. | Accept for v1 (FRD says "captured"). Later option: redraw charts off-screen in the PDF language. |
| OP-M5-6 | The FRD has no message for "an older year could not be downloaded (offline)", for a library that failed to load, or for the idle note under the buttons. | Use the mockup texts for libraries ("PDF library did not load. Check your connection and reload." / "Excel library did not load. Check your connection and reload."); propose "Some older entries are not on this device yet. Connect to the internet to include them." and the idle note "Excel has separate sheets for summary, statement, categories, entries and loans." — needs translation and sign-off. |
| OP-M5-7 | Mockup Loans & dues report shows the Custom From–To as its period. | Period text is "All time" (FRD §8.1). |
| OP-M5-8 | Function names `ensureYears`, `knownYears`, `entriesBetween`, `dataVersion` are assumed from M7. | Aligned with M7-LLD §1, §4.5, §6.9: `knownYears` and `dataVersion` are on `store/local.ts`, `ensureYears` on `store/sync.ts`. |
| OP-M5-10 | FRD §8.1 says Custom days is "As Monthly", which includes budget vs actual, but a custom range can span parts of several months and a plan is per month. | Budget vs actual (chart and Budget / Used columns) only in the Monthly report, as in the mockup. |
| OP-M5-9 | Excel text language is not specified. | Excel follows the selected language (Unicode works in .xlsx); only the PDF is limited to English/German (REP-07). File names are always built from the English title and period. |
| **M6** | | |
| OP-M6-1 | DP §5.3 and M3 fix only `t-exp`, `c-food`, `c-rent`, `c-sip`, `c-salary`. The other seed ids (`t-inc`, `t-rcv`, `t-pay`, `t-sav`, `c-loan-emi`, …) are chosen here (M6-LLD §2.2). | Treat the M6-LLD table as the contract. M1 must create exactly these. |
| OP-M6-2 | Category delete: FRD says entries show "Uncategorised", the mockup says "Deleted". | Follow the FRD. |
| OP-M6-3 | Type delete while categories use it: the FRD is silent. The mockup blocks it with toast `“<name>” · categories: <n> · change their type first`. | Keep the block and the mockup text, which is not from the FRD. Confirm with the business owner. |
| OP-M6-4 | Fixed form defaults: FRD says category Rent and day 1, the mockup says Loan EMI and day 5. | Follow the FRD: `c-rent`, day 1. |
| OP-M6-5 | Category Group: FRD makes it required for Expense and Saving; the mockup also offers "None". | "None" is offered only when the type works as Income, To receive or To pay. Expense and Saving must pick Need, Want or Save. |
| OP-M6-6 | Cascades (ADR-015 point 6) rewrite only entries in IndexedDB. Older, undownloaded year files keep the old `kind`/`typeId`. | Call `sync.ensureYears(local.knownYears())` before a cascading save when online. Otherwise accept and re-apply the cascade when a year is loaded. Long-term option: derive `kind` at read time. |
| OP-M6-7 | Load sample data: DP Q1 suggests only on the empty state, PRF-03 puts it in Preferences. | Show the button on S11 only while the account has no live entries and no fixed expenses. It **adds** data and never replaces it. |
| OP-M6-8 | Mockup extras not in the FRD: theme "Match device", "Budget alert at %", mockup prefs key `cur`. | Light/dark only (FRD §9.5). Budget alert out of scope. Keys follow DP §5.3 (`currency`, `miniSidebar`). Currency options from the mockup: ₹, $, €, AED, £. |
| OP-M6-9 | Backup card, restore and delete-flow texts are not in the FRD or DP. | Use the **proposed** texts in M6-LLD §5 and add them to the 6-language dictionary. Not final wording. |
| OP-M6-10 | After Delete my data, another device that is still signed in uploads its copy again (DP §6.7). | Dialog text and `delete-account.html` tell the user to sign out on other devices first. |
| OP-M6-11 | Deleting a category used by an active fixed expense: the FRD is silent. | Allow it with a warning in the confirm text. The fixed expense keeps posting with the old `catId`, shown as "Uncategorised". |
| OP-M6-12 | Restoring a backup from another Google account | Rejected (ADR-016). |
| OP-M6-13 | FIX-03 "total per month": the mockup sums every active fixed expense, ignoring the start and end months. | Use M3 `fixedFor(meta, current month)` so S8 and S5 always show the same total. |
| OP-M6-14 | `domain/settings.ts` and `domain/backup.ts` are not named in DP §10. | Add them under `domain/*`, which keeps views free of logic. |
| OP-M6-15 | S8 calls M4 `postDue()` after add, save or resume (coordinator decision). The mockup shows `Saved · added to the tracker: <n>` when that posts entries; the FRD has no message. | Keep the mockup toast as proposed text. |
| OP-M6-16 | During Delete my data, a second open tab keeps its own sync timers and can re-upload to the emptied Drive. | Confirmed: M7-LLD §4.1 `open()` sets `onversionchange` → `close()` and emits `versionchange`; `sync` calls `stop()` (TC-M7-039). |
| R-M6-1 | Delete my data cannot be undone and needs a network connection | Typed confirmation; Drive deleted before local (ADR-017) |
| **M7** | | |
| R-M7-1 | PATCH has no precondition: two devices syncing the same file at the same moment can overwrite each other's upload. | Each device keeps its changes locally and every pull is a full pull–merge–push, so the next 5-minute pull re-uploads the union (ADR-018). |
| R-M7-2 | A device offline for more than 90 days can bring back a record whose tombstone was purged meanwhile. | Accept; tombstones of deterministic ids (seeds, `b-*`, `e-fix-*`) are never purged. Documented in ADR-018. |
| R-M7-3 | A device with a clock far in the future wins every conflict until other clocks pass it. | Monotonic rule lifts other devices' `lastSeen` after their next merge, so their later edits still win (DP R6). |
| R-M7-4 | Mobile browsers may stop the page before the background push finishes. | Outbox is persistent; it is pushed on the next open. |
| OP-M7-1 | DP §5.5 stores `sub` inside `paisaflow-<sub>`, but boot needs it before it knows the database name. | Small boot record in `localStorage` key `paisaflow-boot` = `{ sub, lang, theme }` (no token, no personal data besides `sub`); it also keeps language and theme for S1 (AUTH-03). |
| OP-M7-2 | DP §5.4 "mark deleted in the old year's file and write it fresh in the new year's file": the `entries` store is keyed by `id`, so one id cannot be both. | Moving an entry to another year writes a tombstone under the old id and a copy under a **new id** (M4 calls `local.moveEntry`). |
| OP-M7-3 | DP §5.3 shows `profile` and `prefs` without `deviceId`, but the tie-break needs one. | Stamp `deviceId` on `profile` and `prefs` too; missing `deviceId` compares as `""`. |
| OP-M7-4 | Remote file `schema` higher than this app supports. | Do not upload that file; chip "Backup failed, retrying"; local saving continues. Update of the app fixes it. |
| OP-M7-5 | DP §6.7 "banner to sign in again" on 401/403 has no exact text. | Reuse the DP §6.6 chip "Tap to back up to Google Drive" (tap runs an interactive token request). |
| OP-M7-6 | Back-off after the 4th step. | Hold at 10 min; reset on success, `online`, app open and Back up now. |
| OP-M7-7 | Relative time in "Saved to Google Drive · 2 min ago" has no rule for < 1 min or ≥ 1 h. | `just now` (< 1 min), `N min ago` (< 60 min), `N h ago` (< 24 h), else the date (`dLabel`). New dictionary keys. |
| OP-M7-8 | Background timers are throttled on phones, so the 5-minute pull may not fire. | Also pull when the app becomes visible and the last pull is older than 5 min (adds to DP §6.4). |
| OP-M7-9 | CSP `style-src`: mockup templates use inline `style="…"` attributes everywhere. | Allow `'unsafe-inline'` for styles only (scripts stay strict); move styles to classes over time. |
| OP-M7-10 | Mockup formats money with `en-IN` grouping in every language. | Keep (rupee grouping is expected by users); dates and month names follow the language. |
| OP-M7-11 | Route names for S2 / S3 are not in the DP. | `#welcome` (S2), `#welcome/income` (S3) and `#settings/details` (S2 edit mode); confirmed by M1-LLD §4.2–§4.3. The onboarding rule is M1 `onboardingStep`, called by `guard`. |
| OP-M7-12 | Sign out with a non-empty outbox. | Try one sync first; the local database is kept (not deleted) so unsynced changes are not lost; only Delete my data deletes it. |
| OP-M7-13 | FRD §10.3 debounce vs mockup (`cloudSave` 450 ms) vs DP §6.1 (3 s). | DP: 3 s. |

Cross-cutting items also listed in the Design Plan: R1 OAuth verification for `drive.appdata`, R2 no refresh token, R3 data loss if Drive app data is deleted and the phone is lost, R4 Play policy changes, R5 large history, R6 clock differences; Q1 sample data in production, Q2 custom domain, Q3 optional app lock.
