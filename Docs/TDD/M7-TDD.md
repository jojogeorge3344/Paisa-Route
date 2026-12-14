# M7 Platform, Storage & Sync — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M7 TDD | 1.0 | 13 December 2026 | Draft for development | M7 Platform, Storage & Sync (cross-cutting, all screens S1–S12) |

## 1. Purpose

Provide the shared platform every screen runs on: boot, hash routing, auth guard, render loop and the app shell (sidebar / drawer); the local-first data store in IndexedDB; the Google Drive backup and the sync engine that merges changes between devices; the six-language dictionary; the theme and design-system tokens; the PWA shell, Content Security Policy, hosting and the Android (TWA) packaging. This document fixes the scope, the requirements covered, the technical decisions and the dependencies. Structure is in *M7-HLD*, functions in *M7-LLD*, tests in *M7-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| `src/main.ts`: boot, hash routing, auth guard, render loop, sidebar / drawer, sync status chip placement | Login and onboarding screens S1–S3 and the GIS token client `auth/google.ts` (M1; M7 only calls `ensureToken()`) |
| `src/config.ts`: client id, scopes, file names, timings | Screen content of S4–S12 (M2–M6) |
| `src/store/local.ts`: IndexedDB `paisaflow-<sub>` with stores `meta`, `entries`, `outbox`, `device`; record stamping (`updatedAt`, `deviceId`); boot pointer | Backup card UI, Download a copy (JSON), Restore from file UI, Delete my data UI (M6, ADR-016, ADR-017; M7 provides `mergeFile`, `drive.*`, `local.destroy`) |
| `src/store/drive.ts`: the five Drive REST v3 calls (DP §6.5) | Report data sets and exports (M5; M7 provides `sync.ensureYears`, `local.knownYears`, `local.entriesBetween`, `local.dataVersion`) |
| `src/store/sync.ts`: per-file pull–merge–push, merge rule, triggers, status chip, back-off, edge cases (DP §6) | Fixed-expense auto-posting (M4; M7 only defines the id rule's merge behaviour) |
| `src/i18n/dict.ts`, `src/i18n/translate.ts`: `t()`, `translateDOM`, Intl month / weekday names, money format | Translation of the dictionary content itself (content task; M7 defines format and the missing-key check) |
| `src/ui/theme.css`, `src/ui/*.svelte`: tokens and components from DP §9 / mockup | Legal text of `privacy.html` and `delete-account.html` (business owner; M7 only hosts them) |
| `manifest.webmanifest`, `sw.js`, CSP, `.well-known/assetlinks.json`, `.nojekyll`, hosting headers, Bubblewrap TWA build | Real-time collaboration (DP §2.2 non-goal) |

**Superseded (not designed):** FRD §10.2 Row-level security and FR-01 — superseded by ADR-001. FR-02 (last Admin) and FRD S11 Users & roles — superseded by ADR-001 (no roles).

## 3. Requirements covered

| ID | Summary | Status | Priority |
|---|---|---|---|
| BRD §8 Design | Light theme, dark toggle, animations, brand `#1240E0` | Active | Must |
| BRD §8 Responsive / NFR-02 | 360–1920 px; drawer < 900 px; touch ≥ 44 px; inputs 16 px | Active | Must |
| BRD §8 Data & sync | Data saved and restored on any device; status + clear error | Adapted (Drive appDataFolder, DP §6) | Must |
| FRD §10.1 Tables | Data model | Adapted: JSON files (DP §5.3, §5.4) + IndexedDB stores (DP §5.5) | Must |
| FRD §10.2 RLS, FR-01, FR-02 | Server-side permissions, last Admin | **Superseded by ADR-001** | — |
| FRD §10.3 Sync and errors | Debounced writes, identical data not re-sent, status, back-off, real-time refresh | Adapted: outbox, 3 s debounce, back-off 5 s / 30 s / 2 min / 10 min, DP §6.6 chip texts, **5-minute pull instead of real-time** | Must |
| NFR-01 | First screen ≤ 3 s on 4G; updates ≤ 300 ms | Active | — |
| NFR-02 | Responsive | Active | — |
| NFR-03 | Accessibility: labels, keyboard, focus rings, aria-live, WCAG AA | Active | — |
| NFR-04 | Security | Adapted: HTTPS, no passwords, token in memory only, no secrets, CSP (DP §13.2); RLS / anon key not applicable | — |
| NFR-05 | Privacy | Adapted: all data only on device and in the user's own Drive (DP §13.1); no Admins | — |
| NFR-06 | Browsers | Active | — |
| NFR-07 | Animation ≤ 300 ms, `prefers-reduced-motion` | Active | — |
| LNG-01, LNG-02 | Six languages; whole app switches instantly incl. month / weekday names | Active (with M6 S12) | Must |
| LNG-03 | Choice saved and restored on every device | Adapted: `meta.prefs.lang`, synced via Drive | Must |
| AUTH-03 | Theme and language kept on device before sign-in | Active (with M1) | Must |
| AUTH-04 | Open without login when a session exists | Adapted: boot pointer `sub` (with M1) | Must |
| TRK-04 | Delete syncs | Adapted: tombstone `deleted: true` (DP §5.2) | Must |
| PRF-02 | Theme, currency, compact sidebar | Active (with M6): `prefs.theme`, `prefs.currency`, `prefs.miniSidebar` | Should |
| DP G1, G3, G4, G7, G8 | Zero cost, restore on any device, offline, Play Store, 6 languages + themes | Active | — |
| DP §6.1–§6.7 | Sync engine | Active | — |
| DP §9 | UI design system | Active | — |
| DP §11, §12, §13.2 | Hosting, Android TWA, security measures | Active | — |
| DP R2, R5, R6 | Token renewal, large history, clock differences | Mitigated | — |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| Data in Drive `appDataFolder`, no server | ADR-001 |
| IndexedDB first, per-account database `paisaflow-<sub>`, outbox of changed file names | ADR-002 |
| Svelte 5 + TypeScript SPA reusing mockup design tokens; hash routing | ADR-024 |
| Static hosting; PWA + TWA | ADR-004, ADR-005 |
| Record-level last-write-wins merge with `deviceId` tie-break, tombstones purged after 90 days, monotonic `updatedAt = max(Date.now(), lastSeen + 1)`; every pull is a full pull–merge–push | **ADR-018** |
| In-app dictionary keyed by the English text, `t()` with placeholders, instant re-render, Intl for month / weekday names | **ADR-019** |
| CSP, access token in memory only, no secrets, libraries bundled locally, all user text HTML-escaped | **ADR-020** |

## 5. Dependencies

| Depends on | For |
|---|---|
| M1 `auth/google.ts` | `ensureToken({interactive})`, `invalidateToken()`, `authState()` (in-memory user for `guard`), `revoke()` (DP §4, M1-LLD §3.1) |
| Google Identity Services script | Token client (loaded from `accounts.google.com`, the only remote script) |
| Google Drive REST API v3 | `appDataFolder` files (DP §6.5) |
| Browser APIs | IndexedDB, Service Worker, Cache Storage, `fetch`, `Intl.DateTimeFormat`, `crypto.randomUUID`, `visibilitychange`, `online` / `offline`, `matchMedia` |
| Bundled libraries | Chart.js 4.4.1, jsPDF 4.2.1, jspdf-autotable 5.0.9, ExcelJS 4.4.0 (versions as pinned in the mockup, except jsPDF and AutoTable (ADR-025)), Space Grotesk and Inter fonts |

| Used by | For |
|---|---|
| M1 | `local.open(sub)`, `getBoot()` / `setBoot()` / `clearBootSub()`, `applyMerged()` (seeds), `putProfile()` / `putPrefs()` / `putRecord()`, `sync.restore()` (first run on a new device), `sync.start()` / `now()` / `stop()`, `guard()` (calls M1 `onboardingStep`), `go()`, `t()` |
| M2–M6 | `local.*` reads and writes, `t()`, `esc()`, components, `render()`, `go()` |
| M4 (`domain/fixed.ts`, `domain/entries.ts`) | `local.insertIfAbsent()` for auto-posts written with `updatedAt: 0` (no restamp, tombstone counts as present); `local.getEntry()` returning tombstones; all year files pulled on first restore so open loans in older years show. `domain/entries.ts` (entry validation, loan state, totals, filters) is owned by M4. |
| M5 | `sync.ensureYears(years)` (older years on demand), `local.knownYears()`, `local.entriesBetween(from, to)`, `local.dataVersion()` (report-cache invalidation); names agreed with M5 |
| M6 | `sync.now({interactive:true})` (Back up now), `sync.status()`, `sync.ensureYears(local.knownYears())` (all years for export / cascades), `mergeFile()` + `local.applyMerged()` + `local.queue()` (Restore from file, no restamp), `sync.stop()`, `sync.removeAll()`, `local.destroy()` (Delete my data), `on('versionchange')`, `setLang()`, `setTheme()`; M6 `domain/settings.ts` `SEED_TYPES` / `SEED_CATEGORIES` ids are copied into `config.ts` `SEED_IDS` (checked by TC-M7-042) |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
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
