# PaisaFlow — Project Overview

Personal finance web app (salary budget planner, expense tracker, reports), installable on Android. **No server and no central database**: data lives on the device (IndexedDB) and is backed up to the user's own Google Drive `appDataFolder`.

Status: phase 1 (setup) in progress — app shell with Google sign-in. Checklist: `Docs/Setup/Phase-1-Setup.md`.

## Goals (Design Plan §2)

| # | Goal |
|---|---|
| G1 | Zero running cost: no database, no server, free static hosting |
| G2 | Sign in only with Google |
| G3 | Data restored automatically on any device with the same Google account |
| G4 | Works offline; syncs when the network returns |
| G5 | Each user's data is private; no admin, no shared data |
| G6 | First login asks name, job, mobile, income → Budget Planner; later logins → Dashboard |
| G7 | On Google Play (TWA); same code runs in any browser |
| G8 | Six languages (ml, en, hi, kn, ta, de), light/dark theme, responsive, animated |

**Not in this release:** admin views, shared/family accounts, bank/UPI/SMS import, iOS App Store, real-time collaboration.

## Architecture

```text
Browser / Android TWA
  PaisaFlow SPA (Svelte 5 + TS, PWA) ⇄ IndexedDB (paisaflow-<sub>)   ← source of truth
          │ sign-in (GIS token client)          │ sync (Drive REST v3)
          ▼                                      ▼
  Google Identity Services            Google Drive appDataFolder (user's own)
Static hosting: GitHub Pages (public repo, ADR-021)
```

| Area | Choice | ADR |
|---|---|---|
| App | Svelte 5 + TypeScript (strict), Vite build to `dist/`, hash routing | 024 |
| Local data | IndexedDB, one DB per Google account | 002, 007 |
| Cloud backup | Drive REST v3, `appDataFolder`, scope `drive.appdata` | 001 |
| Sign-in | GIS token client, token in memory only, no refresh token | 006 |
| Sync | Record-level last-write-wins merge with tombstones | 018 |
| Charts / export | Chart.js; jsPDF + AutoTable; ExcelJS (bundled locally) | 009, 013, 014 |
| i18n | In-app dictionary keyed by English text + `Intl` | 019 |
| Security | CSP, no secrets, HTML-escape all user text | 020 |
| Hosting / Android | GitHub Pages; PWA packaged as Trusted Web Activity | 021, 005 |
| Extras backend | Python FastAPI in `backend/`, extras only, never stores finance data | 023 |
| Tests | Vitest, Playwright, pytest | 022 |

## Modules and screens

| Module | Screens | Scope |
|---|---|---|
| M1 Auth & Onboarding | S1 Login, S2 Your details, S3 Monthly income | Google sign-in, token renewal, onboarding, sign out |
| M2 Dashboard | S4 | Filters, KPIs, charts, budget usage, loans, insights, empty state |
| M3 Budget Planner | S5 | Salary fallback, fixed costs first, % split, save/reset plan |
| M4 Financial Tracker | S6 | Month list, add/edit/delete entries, loans & dues, fixed auto-posting |
| M5 Reports | S7 | 7 report types, preview, PDF and Excel export |
| M6 Settings | S8–S12 | Fixed monthly, categories, types, preferences (backup, delete my data), language |
| M7 Platform, Storage & Sync | all | Boot, routing, IndexedDB, Drive sync, i18n, theme, PWA, CSP, hosting |

Menu order: Dashboard → Budget Planner → Financial Tracker → Reports → Settings.

## Data

**Drive files** (JSON, UTF-8, in `appDataFolder`):

- `paisaflow-meta.json` — `{ schema, profile, prefs, types[], categories[], fixed[], budgets[], sync }`
- `paisaflow-entries-YYYY.json` — `{ schema, year, entries[] }` (one file per year)

**Every list record** carries `{ id, updatedAt, deviceId, deleted }`. Deletes are tombstones (purged after 90 days, except deterministic ids).

**Deterministic ids:** seed types `t-exp`, `t-inc`, `t-rcv`, `t-pay`, `t-sav`; seed categories `c-rent`, `c-food`, `c-sip`, `c-salary`, … (full list: Overall LLD §5); budget `b-YYYY-MM`; auto-posted fixed entry `e-fix-<fixedId>-<YYYY-MM>`.

**Local:** IndexedDB `paisaflow-<sub>` with stores `meta`, `entries` (index `date`), `outbox`, `device`; `localStorage` `paisaflow-boot` = `{ sub, lang, theme }` (never a token).

## Sync (Design Plan §6, ADR-018)

- Write local first; debounced push 3 s after the last change, on background, on `online`.
- Every push is pull → merge → push. Never overwrite.
- Merge per record: newer `updatedAt` wins; tie → larger `deviceId`; tombstone beats older live record.
- `updatedAt = max(Date.now(), lastSeen + 1)` (clock skew).
- Pull every 5 min while open, and on becoming visible if the last pull is older than 5 min.
- Back-off 5 s, 30 s, 2 min, 10 min. Status chip shows Saved / Saving… / Offline / Tap to back up / Backup failed.

## Delivery plan (Design Plan §16)

| Phase | Work | Output |
|---|---|---|
| 1 Setup | Repo, GitHub Pages, Google Cloud project, OAuth client | Empty app online with Google sign-in |
| 2 Local store | IndexedDB per account replaces mockup storage | Fully offline on one device |
| 3 Drive sync | `drive.ts`, `sync.ts`, merge, status chip, token handling | Restore on a second device |
| 4 Onboarding + backup UI | First-login steps, Backup card, Delete my data | Complete user journeys |
| 5 PWA | Manifest, icons, service worker, CSP | Installable, offline-capable |
| 6 Legal pages | `privacy.html`, `delete-account.html` | Public URLs for Play Console |
| 7 Android | Bubblewrap/PWABuilder, assetlinks, Play listing | `.aab` on testing tracks |
| 8 Closed test | 12+ testers for 14 days; OAuth verification if needed | Production-ready build |
| 9 Launch | Publish consent screen; release | Live on Play Store |

## Testing

356 planned cases (207 unit, 98 integration, 42 manual, 9 system). Test-first: unit tests target pure `domain/*` and sync merge functions; integration tests use `fake-indexeddb`, a mock Drive and a fake clock (today = 2026-12-13). Runners: Vitest (unit, integration), Playwright (E2E), pytest (backend) — ADR-022.

QA test cases: 166 (89 positive, 77 negative) in `Docs/Testcase/MD/`, one file per module, IDs `TC-M<n>-Pnn` / `TC-M<n>-Nnn`. Each case's **Spec Ref** traces it to Test-Spec `TC-M<n>-nnn`, FRD/BRD ids, open points and ADRs.

| Module | QA cases (P / N / total) | File |
|---|---|---|
| M1 Auth & Onboarding | 12 / 14 / 26 | `Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md` |
| M2 Dashboard | 13 / 8 / 21 | `Docs/Testcase/MD/M2-Dashboard-Testcases.md` |
| M3 Budget Planner | 14 / 7 / 21 | `Docs/Testcase/MD/M3-Budget-Planner-Testcases.md` |
| M4 Financial Tracker | 14 / 13 / 27 | `Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md` |
| M5 Reports | 11 / 11 / 22 | `Docs/Testcase/MD/M5-Reports-Testcases.md` |
| M6 Settings | 14 / 12 / 26 | `Docs/Testcase/MD/M6-Settings-Testcases.md` |
| M7 Platform, Storage & Sync | 11 / 12 / 23 | `Docs/Testcase/MD/M7-Platform-Storage-Sync-Testcases.md` |

## Key risks / open points

- R1 `drive.appdata` may need Google OAuth verification — start in phase 1.
- R2 No refresh token — local-first design plus "Tap to back up" banner.
- R3 Drive app data deleted + phone lost = data gone — offer JSON download.
- OP-1 Design Plan cites BRD/FRD v1.1; files are v1.0 — confirm.
- Many wording items (`OP-M*-*`) await business sign-off; full register in `Docs/TDD/PaisaFlow-Overall-TDD.md` §9.

## Documents

The HLD, LLD, TDD, Test-Spec and ADR folders each have an `index.md`. **Check the index first**: it lists every document in that folder (overall + M1–M7), its module and its status.

| Doc | Start here |
|---|---|
| HLD (overall + M1–M7) | `Docs/HLD/index.md` |
| LLD (overall + M1–M7) | `Docs/LLD/index.md` |
| Test specs (overall + M1–M7) | `Docs/Test-Spec/index.md` |
| QA test cases (M1–M7, Markdown) | `Docs/Testcase/MD/` (summary: `Docs/Testcase/README.md`) |
| TDD (overall + M1–M7) | `Docs/TDD/index.md` |
| ADRs 001–020 | `Docs/ADR/index.md` |
| Design Plan (storage baseline) | `Docs/Overall design plan/PaisaFlow-Design-Plan.md` |
| BRD / FRD (screens, fields, rules, messages) | `Docs/BRD/`, `Docs/FRD/` |
| Traceability matrix | `Docs/Traceability/PaisaFlow-Traceability-Matrix.md` |
| UI mockup | `Design/PaisaFlow-mockup.html` |

Costs: ₹0 running; US$25 one-time Play developer fee; optional custom domain.
