# PaisaFlow: Design and Build Plan (Google Drive edition)

*Expense, budget and finance tracker · no server database · data in each user's own Google Drive*

| Document | Version | Date | Status |
|---|---|---|---|
| PaisaFlow Design Plan | 1.0 | 13 December 2026 | Draft for development |

**Related documents:** PaisaFlow-BRD (v1.1), PaisaFlow-FRD (v1.1), PaisaFlow-mockup.html.
This plan **replaces the Supabase back end** in those documents with Google Drive storage. Screens, fields, calculations and business rules stay as written in the BRD and FRD. Where they mention Supabase, tables or row-level security, follow this plan instead.

---

## Contents

1. [Summary](#1-summary)
2. [Goals and non-goals](#2-goals-and-non-goals)
3. [Architecture](#3-architecture)
4. [Sign-in and Google permissions](#4-sign-in-and-google-permissions)
5. [Data storage design](#5-data-storage-design)
6. [Sync engine](#6-sync-engine)
7. [User journeys](#7-user-journeys)
8. [Modules and screens](#8-modules-and-screens)
9. [UI design system](#9-ui-design-system)
10. [Front-end code structure](#10-front-end-code-structure)
11. [Hosting and repository (GitHub)](#11-hosting-and-repository-github)
12. [Android app and Play Store](#12-android-app-and-play-store)
13. [Privacy, security and data deletion](#13-privacy-security-and-data-deletion)
14. [Costs](#14-costs)
15. [Testing plan](#15-testing-plan)
16. [Build roadmap](#16-build-roadmap)
17. [Risks and open points](#17-risks-and-open-points)
18. [Appendix: setup checklists](#18-appendix-setup-checklists)

---

## 1. Summary

PaisaFlow is a personal finance web app (installable as an Android app) with five modules: **Dashboard, Budget Planner, Financial Tracker, Reports, Settings**. It supports six languages and light/dark themes.

**Key design decision:** there is **no central database and no server**.

- The user signs in with **Google**.
- All data is saved **on the device first** (IndexedDB), so the app works offline.
- The data is then backed up to the user's **own Google Drive**, in a hidden folder that only PaisaFlow can see (the Drive *App Data folder*).
- On a new phone or computer, signing in with the same Google account restores everything from Drive.

**Result:**
- **Cost:** ₹0 running cost. The only fixed cost is the one-time Google Play developer fee.
- **Privacy:** each person's data is private by design. The developer cannot see it either.
- **Scale:** no scaling limits on our side, because every user stores their own data.

---

## 2. Goals and non-goals

### 2.1 Goals
| # | Goal |
|---|---|
| G1 | Zero running cost: no database, no server, free static hosting. |
| G2 | Sign in only with Google; the account chooser and password are handled by Google. |
| G3 | Data restored automatically on any device with the same Google account. |
| G4 | Works offline; syncs when the network returns. |
| G5 | Each user's data is private; no admin, no shared data. |
| G6 | First login asks for name, job, mobile and monthly income, then opens the Budget Planner. Every later login opens the Dashboard. |
| G7 | Published on Google Play as an Android app; same code also runs in any browser. |
| G8 | Six languages (ml, en, hi, kn, ta, de), light and dark theme, responsive, animated. |

### 2.2 Non-goals (this release)
- Admin views, shared family accounts, or anyone seeing another user's data.
- Bank, UPI or SMS auto-import.
- An iOS App Store release. The web app still works on iPhone in Safari.
- Real-time collaboration between devices. Sync happens within seconds to minutes, not instantly.

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph Phone["User's phone / browser"]
    UI["PaisaFlow app<br/>(HTML + JS, PWA)"]
    IDB[("IndexedDB<br/>local copy")]
    SW["Service worker<br/>(offline files)"]
    UI <--> IDB
    UI --- SW
  end
  subgraph Google["Google (user's own account)"]
    GIS["Google Identity Services<br/>sign-in + access token"]
    DRV[("Google Drive<br/>App Data folder")]
  end
  HOST["Static hosting<br/>GitHub Pages / Vercel / Netlify"]
  HOST -- "app files" --> UI
  UI -- "sign in" --> GIS
  UI -- "read / write JSON files<br/>(Drive REST API v3)" --> DRV
```

| Part | Technology | Cost | Notes |
|---|---|---|---|
| App | Svelte 5 + TypeScript, Vite build (ADR-024; was vanilla JavaScript) | Free | Same code as the mockup, with the storage layer replaced. |
| Local storage | IndexedDB | Free | Source of truth while the app is open; survives offline. |
| Offline | Service worker + Web App Manifest (PWA) | Free | Caches app files so it opens without network. |
| Sign-in | Google Identity Services (GIS) token client | Free | Popup with Google's own account chooser. |
| Cloud backup | Google Drive REST API v3, `appDataFolder` | Free for us | Uses a few KB of the user's own Drive storage. |
| Charts / PDF / Excel | Chart.js, jsPDF + AutoTable, ExcelJS | Free | Already used in the mockup. |
| Hosting | GitHub Pages, Vercel or Netlify | Free | Static files only. |
| Android | Trusted Web Activity (TWA) via Bubblewrap or PWABuilder | Free (+ Play fee) | Runs the web app inside Chrome as a Play Store app. |

**There is no back end we run.** All logic, including calculations, reports and sync, runs on the user's device.

---

## 4. Sign-in and Google permissions

### 4.1 Scopes requested
| Scope | Why |
|---|---|
| `openid`, `email`, `profile` | Name, email and photo for the profile and first-login form. |
| `https://www.googleapis.com/auth/drive.appdata` | Read/write **only PaisaFlow's own hidden folder** in the user's Drive. PaisaFlow **cannot** see any of the user's other Drive files. |

The consent screen should explain: *"PaisaFlow saves your budget data in a private folder in your Google Drive so you can restore it on any device. It cannot see your other files."*

### 4.2 Flow (Google Identity Services, browser only)
1. The user taps **Sign in with Google**.
2. The app calls `google.accounts.oauth2.initTokenClient({ client_id, scope, prompt: 'select_account', callback })` and then `requestAccessToken()`.
3. Google shows its own **account chooser** (all accounts on the device). If needed, it asks for the **password** or 2-step code. PaisaFlow never sees the password.
4. The callback receives an **access token** (valid about 1 hour).
5. The app calls `https://www.googleapis.com/oauth2/v3/userinfo` to get `sub` (the stable Google user id), `email`, `name` and `picture`.
6. The app stores `sub`, email, name and picture in IndexedDB. The access token is kept **in memory only**.

### 4.3 Keeping the user signed in (no server)
Without a server we get **no refresh token**. The design handles this as follows:

- The app is **local-first**. Even with an expired token, the user keeps working; changes queue locally.
- When a sync is due and the token has expired, the app calls `requestAccessToken({ prompt: '' })`. If the user previously agreed, this usually returns a new token with **no visible prompt** or with a quick popup.
- If that fails (popup blocked, or no user gesture), show a small banner: **"Tap to back up to Google Drive"**. Tapping it runs the request inside a user gesture.
- "Signed in" on this device = we have the user's `sub` in IndexedDB. Sign out clears it, clears the in-memory token and calls `google.accounts.oauth2.revoke` (optional).

### 4.4 First run on a new device
1. Sign in (4.2).
2. Look in Drive `appDataFolder` for `paisaflow-meta.json`.
3. **If found:** download all PaisaFlow files, write them to IndexedDB and open the **Dashboard**. Onboarding is skipped because the profile already exists.
4. **If not found:** this is a new user. Show **onboarding** (section 7.1).

---

## 5. Data storage design

### 5.1 Files in the user's Drive (`appDataFolder`)
| File | Contents | Why split |
|---|---|---|
| `paisaflow-meta.json` | Profile, preferences, types, categories, fixed expenses, budgets, sync info | Small; changes rarely. |
| `paisaflow-entries-YYYY.json` | All tracker entries dated in year `YYYY` | Keeps each file small (a busy year ≈ 3,000 entries ≈ 600 KB). Only the current year changes often. |

Files are plain **JSON, UTF-8**. A user can never open them directly, because App Data is hidden. "Delete my data" removes them (section 13.3).

### 5.2 Record rules (needed for safe merging)
Every record in every list has these fields:

| Field | Type | Rule |
|---|---|---|
| `id` | string | Random, globally unique, e.g. `crypto.randomUUID()`. Never reused. |
| `updatedAt` | number | Milliseconds since epoch, set on every change. |
| `deviceId` | string | Random id of the device that made the change; used as a tie-breaker. |
| `deleted` | boolean | `true` instead of removing the record (a **tombstone**), so deletions sync. Tombstones older than 90 days are purged. |

### 5.3 `paisaflow-meta.json`
```json
{
  "schema": 1,
  "profile": {
    "sub": "1098…", "email": "akhil@gmail.com", "name": "Akhil Raj", "picture": "https://…",
    "job": "Salaried employee", "phoneCc": "+91", "phone": "9876543210",
    "monthlyIncome": 50000, "onboardedAt": "2026-12-13T15:40:00Z", "updatedAt": 1797177600000
  },
  "prefs": { "lang": "ml", "theme": "light", "currency": "₹", "miniSidebar": false, "updatedAt": 1797177600000 },
  "types": [
    { "id": "t-exp", "name": "Expense", "kind": "expense", "color": "#1240E0", "updatedAt": 0, "deviceId": "seed", "deleted": false }
  ],
  "categories": [
    { "id": "c-food", "name": "Food", "typeId": "t-exp", "kind": "expense", "grp": "need", "pct": 18, "color": "#F08C00", "updatedAt": 0, "deviceId": "seed", "deleted": false }
  ],
  "fixed": [
    { "id": "f-1", "name": "House rent", "catId": "c-rent", "amount": 12000, "day": 5, "from": "2026-12", "until": null, "active": true, "updatedAt": 1797177600000, "deviceId": "d-7Qx", "deleted": false }
  ],
  "budgets": [
    { "id": "b-2026-12", "ym": "2026-12", "salary": 50000, "w": { "c-food": 18, "c-sip": 27 }, "updatedAt": 1797177600000, "deviceId": "d-7Qx", "deleted": false }
  ],
  "sync": { "lastWriter": "d-7Qx", "writtenAt": 1797177600000 }
}
```
- Seed types and categories use **fixed ids** (`t-exp`, `c-food`, …) so two new devices create the same ids and do not duplicate.
- A budget's id is `b-<YYYY-MM>`, so there is only ever one plan per month.

### 5.4 `paisaflow-entries-2026.json`
```json
{
  "schema": 1, "year": 2026,
  "entries": [
    { "id": "e-9f2…", "date": "2026-12-05", "typeId": "t-exp", "kind": "expense", "catId": "c-rent",
      "amount": 12000, "note": "House rent", "fixedId": "f-1",
      "person": null, "due": null, "status": null, "settledOn": null,
      "updatedAt": 1797177600000, "deviceId": "d-7Qx", "deleted": false }
  ]
}
```
- Loans (`kind` = receivable or payable) use `person`, `due`, `status` (`open` | `settled`) and `settledOn`.
- An auto-posted fixed expense has id `e-fix-<fixedId>-<YYYY-MM>`. Two devices posting the same fixed cost produce the **same id**, so it can never be added twice.
- If an entry's date moves to another year, mark it `deleted` in the old year's file and write it fresh in the new year's file.

### 5.5 Local storage (IndexedDB)
| Store | Key | Contents |
|---|---|---|
| `meta` | `'meta'` | Same shape as `paisaflow-meta.json` |
| `entries` | `id` | One row per entry, index on `date` |
| `outbox` | auto | Names of Drive files that have local changes not yet uploaded |
| `device` | `'device'` | `deviceId`, signed-in `sub`, Drive file ids, last sync time per file |

IndexedDB is per Google account: the database name includes the user's `sub` (`paisaflow-<sub>`), so two Google accounts on one phone never mix data.

### 5.6 Size estimate
| Usage | Entries / year | File size |
|---|---|---|
| Light (2 a day) | ~730 | ~150 KB |
| Heavy (8 a day) | ~3,000 | ~600 KB |

This is far below Drive's free 15 GB and the API limits.

---

## 6. Sync engine

### 6.1 Principles
- **Local first:** every change is written to IndexedDB immediately and the UI updates at once.
- **Debounced upload:** 3 seconds after the last change, or when the app goes to the background, sync the changed files.
- **Merge, not overwrite:** before uploading, always download the Drive copy and **merge** it. Two devices can never wipe each other's changes.

### 6.2 Algorithm (per file)
```text
sync(file):
  token = ensureToken()                 # 4.3; if unavailable → keep in outbox, show banner
  remote = download(file)               # GET files/{id}?alt=media (or empty if file missing)
  merged = merge(local, remote)         # 6.3
  saveLocal(merged)                     # IndexedDB
  if merged != remote: upload(merged)   # PATCH upload/drive/v3/files/{id}?uploadType=media
  clear outbox entry; record lastSync
```

### 6.3 Merge rule (record level)
For each `id` present in local or remote:
1. Present in only one side → keep it.
2. Present in both → keep the one with the **larger `updatedAt`**; if equal, the larger `deviceId` wins (deterministic).
3. A `deleted: true` record wins over an older live record, and loses to a newer one.

Profile and prefs are single records and use the same rule. This merge is **order independent**: whichever device syncs last, both end with the same data after their next sync.

### 6.4 When sync runs
| Trigger | Action |
|---|---|
| App opens / sign-in | Pull and merge `meta` + current year (+ previous year in January) |
| Local change | Debounced push of the changed files |
| App goes to background (`visibilitychange`) | Immediate push if the outbox is not empty |
| Network comes back (`online` event) | Push the outbox |
| Every 5 minutes while open | Pull and merge, so another device's changes appear |
| Reports for older years | Download that year's file on demand and cache it |

### 6.5 Drive API calls used
| Purpose | Call |
|---|---|
| Find files | `GET https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)` |
| Download | `GET https://www.googleapis.com/drive/v3/files/{id}?alt=media` |
| Create | `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart` with metadata `{ "name": "...", "parents": ["appDataFolder"] }` |
| Update | `PATCH https://www.googleapis.com/upload/drive/v3/files/{id}?uploadType=media` |
| Delete (delete my data) | `DELETE https://www.googleapis.com/drive/v3/files/{id}` |

All calls send `Authorization: Bearer <access token>`.

### 6.6 Status shown to the user
Sidebar or top bar chip:
- **"Saved to Google Drive · 2 min ago"**: all changes are uploaded.
- **"Saving…"**: an upload is in progress.
- **"Offline: changes saved on this phone"**: there is no network.
- **"Tap to back up to Google Drive"**: the token is needed (4.3).
- **"Backup failed, retrying"**: an API error; retry with back-off (5 s, 30 s, 2 min, 10 min).

### 6.7 Edge cases
| Case | Behaviour |
|---|---|
| Two Google accounts on one phone | Separate IndexedDB per `sub`; switching account shows only that account's data. |
| User removes PaisaFlow's access in Google Account settings | Next sync gets 401/403 → banner to sign in again; local data stays. |
| User clears app data on the phone | Next sign-in restores from Drive. |
| User deletes the app's Drive data (Drive › Settings › Manage apps) | The next sync finds no files and re-uploads the local copy. If the phone was also wiped, the data is gone; this is explained in the privacy policy. |
| Clock wrong on a device | `updatedAt` uses `max(Date.now(), lastSeenUpdatedAt + 1)` so a slow clock cannot lose newer edits made on that device. |
| Drive quota full | Show "Your Google Drive is full; backup paused". Local saving continues. |

---

## 7. User journeys

### 7.1 First login (new user)
```mermaid
flowchart TD
  A(["Open PaisaFlow"]) --> B["Login page:<br/>Sign in with Google"]
  B --> C[/"Google account chooser<br/>(+ password if Google asks)"/]
  C --> D[/"Allow PaisaFlow to use its<br/>Drive folder"/]
  D --> E{"meta file in Drive?"}
  E -- "No (new user)" --> F["Step 2: name, job, mobile"]
  F --> G["Step 3: monthly income"]
  G --> H[/"Create meta + default types,<br/>categories, this month's budget<br/>(saved locally, uploaded to Drive)"/]
  H --> I(["Budget Planner<br/>'Your budget plan is ready'"])
  E -- "Yes" --> J(["Dashboard"])
```

### 7.2 Returning user, same device
Open app → local data shows **immediately** (Dashboard) → background pull/merge from Drive → screen refreshes if anything changed.

### 7.3 New phone
Install from Play Store → Sign in with Google → files downloaded from Drive → Dashboard with all data. No onboarding.

### 7.4 Offline use
Add entries with no network → saved locally, chip shows "Offline: changes saved on this phone" → when online, uploaded automatically.

### 7.5 Delete my data / account
Settings › Preferences › **Delete my data** → confirm by typing **DELETE** → app deletes the Drive files, clears IndexedDB, revokes the Google token and returns to the Login page.

---

## 8. Modules and screens

Screens, fields, validation, calculations and messages are specified in **PaisaFlow-FRD v1.1** (sections 4–9). Summary, with the storage changes for this design:

| # | Screen | Purpose | Storage notes |
|---|---|---|---|
| S1 | Login | Google button, language and theme icons | No data yet; language/theme kept on device |
| S2 | Your details | Name (from Google), job, mobile with country code | `meta.profile` |
| S3 | Monthly income | Amount + quick chips | `meta.profile.monthlyIncome`, `meta.budgets[b-YYYY-MM]` |
| S4 | Dashboard | View-only KPIs, charts, filters, insights | Reads local data only |
| S5 | Budget Planner | Salary → fixed costs first → split by % | `meta.budgets`, `meta.fixed` |
| S6 | Financial Tracker | Calendar month list, add/edit/delete, loans, mark settled | `entries-YYYY` |
| S7 | Reports | 7 report types, PDF and Excel export | Reads local; fetches older years on demand |
| S8 | Settings › Fixed monthly | Rent, EMI … deducted first, auto-posted | `meta.fixed` + auto entries |
| S9 | Settings › Categories | User's own categories and split % | `meta.categories` |
| S10 | Settings › Types | User's own types with "Works as" | `meta.types` |
| S11 | Settings › Preferences | Profile card, edit details, theme, currency, **Backup status**, **Delete my data** | `meta.profile`, `meta.prefs` |
| S12 | Settings › Language | 6 languages | `meta.prefs.lang` |

**New for this design (S11 Preferences › Backup card):**
- Shows the Google account, the last backup time and the number of entries.
- **Back up now** runs sync immediately.
- **Download a copy (JSON)** exports all data as a file the user keeps.
- **Restore from file** imports that JSON and merges it with the rule in 6.3.

**Menu order:** Dashboard → Budget Planner → Financial Tracker → Reports → Settings (expandable).

---

## 9. UI design system

Taken from the mockup; use it unchanged so the app matches what has been reviewed.

### 9.1 Colours
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F3F5FA` | `#0A0D18` | Page background |
| `--card` | `#FFFFFF` | `#121828` | Cards, sidebar |
| `--card2` | `#F7F9FD` | `#161D30` | Inputs, inner panels |
| `--ink` | `#0B1226` | `#E9EDF8` | Main text |
| `--mute` | `#5B6782` | `#9AA6C2` | Secondary text |
| `--line` | `#E4E8F1` | `#232B42` | Borders |
| `--pri` | `#1240E0` | `#4766F5` | Brand, primary buttons |
| `--pris` | `#EAF0FF` | (dark tint) | Selected / soft brand background |
| `--green` / `--greens` | `#0A8F5E` / `#E3F6EE` | | Income, saved, success |
| `--red` / `--reds` | `#D61F4E` / `#FDE8EE` | | Expense over budget, errors |
| `--amber` / `--ambers` | `#A75A00` / `#FFF3DC` | | To pay, warnings |
| `--violet` / `--violets` | `#6D3FD6` / `#F0EAFF` | | To receive |

### 9.2 Type
- **Headings and numbers:** Space Grotesk 500–700.
- **Body and UI:** Inter 400–700.
- **Indic scripts:** the system font fallback (Noto Sans Malayalam / Devanagari / Kannada / Tamil on Android).
- **Sizes:** page title 28–34 px; card title 17 px; body 14–15 px; small 12–12.5 px. Form inputs are at least 16 px so iOS does not zoom.

### 9.3 Shape, spacing, motion
- **Radius:** cards 16 px; inputs and buttons 12–14 px; chips and pills fully rounded.
- **Spacing:** 4 px scale (4, 8, 12, 16, 20, 24, 32).
- **Shadows:** soft, low (`0 1px 2px` + `0 8px 24px` at 6% opacity).
- **Motion:** page fade/slide 200–300 ms; cards stagger 40 ms; respects `prefers-reduced-motion`.

### 9.4 Layout
- **Desktop (≥ 900 px):** sidebar on the left (collapsible to icons) and content on a 12-column grid.
- **Mobile (< 900 px):** top bar with a menu button; sidebar becomes a drawer; cards stack in one column; tables scroll sideways.
- **Touch targets:** at least 44 px.

### 9.5 Components
Buttons (primary, secondary, icon), inputs, selects, segmented control, chips, pills (status), cards, hero card (blue gradient), KPI tiles, progress bars, tables, toast, confirm dialog, language menu, step indicator (1–2–3), empty state and sync status chip.

---

## 10. Front-end code structure

Repository layout (Svelte 5 + TypeScript + Vite, ADR-024):

```text
paisaflow/
├─ index.html                  # app shell (Vite entry, CSP meta)
├─ vite.config.ts  tsconfig.json  svelte.config.js  package.json
├─ .github/workflows/pages.yml # build dist/ and publish to GitHub Pages
├─ public/                     # copied as-is into dist/
│  ├─ manifest.webmanifest     # PWA: name, icons, theme colour, start_url
│  ├─ sw.js                    # service worker: cache app files for offline
│  ├─ privacy.html             # privacy policy (Play Store needs a public URL)
│  ├─ delete-account.html      # how to delete data (Play Store needs a web link)
│  ├─ .well-known/assetlinks.json # links the Play Store app to this site (TWA)
│  └─ icons/  fonts/
├─ tests/e2e/                  # Playwright journeys (ADR-022)
├─ backend/                    # Python FastAPI extras API (ADR-023)
└─ src/
   ├─ main.ts  App.svelte      # boot, mount, routing
   ├─ config.ts                # GOOGLE_CLIENT_ID, scopes, file names
   ├─ auth/google.ts           # GIS token client, userinfo, revoke (section 4)
   ├─ store/local.ts           # IndexedDB wrapper (section 5.5)
   ├─ store/drive.ts           # Drive REST calls (section 6.5)
   ├─ store/sync.ts            # merge + scheduling + status (section 6)
   ├─ domain/budget.ts         # salary split maths (FRD 6.1)
   ├─ domain/fixed.ts          # auto-posting fixed costs (FRD 7.3)
   ├─ domain/reports.ts        # report data sets
   ├─ export/pdf.ts  export/excel.ts
   ├─ i18n/dict.ts  i18n/translate.ts
   ├─ ui/*.svelte  ui/theme.css
   └─ views/ Login.svelte Onboarding.svelte Dashboard.svelte Budget.svelte Tracker.svelte Reports.svelte settings/*.svelte
```

**Rule:** views never call Drive directly. Views → domain → `store/local.ts`; `store/sync.ts` alone talks to Drive.

---

## 11. Hosting and repository (GitHub)

| Option | Cost | Private repo? | Notes |
|---|---|---|---|
| **GitHub Pages** | Free | Free plan needs a **public** repo (private needs GitHub Pro) | Serve from `main` or `/docs`; add `.nojekyll`. For the TWA, `assetlinks.json` must be at the **domain root**, so use a user site (`username.github.io`) or a custom domain. |
| **Vercel** | Free (hobby) | Yes | Connect the GitHub repo; every push deploys. |
| **Netlify** | Free | Yes | Same as Vercel. |

**Recommendation:** keep the code in a **private GitHub repo** and deploy with **Vercel or Netlify**, which are free and serve `.well-known` from the root. A custom domain (≈ ₹500–1,000/year) is optional.

**Secrets:** the Google **OAuth Client ID is public by design** and is safe in the repo. There is **no client secret** and no API key with write access anywhere in the app.

---

## 12. Android app and Play Store

### 12.1 Packaging: Trusted Web Activity
- Use **Bubblewrap** (Google's CLI) or **PWABuilder** to turn the PWA into an Android App Bundle (`.aab`).
- A TWA runs the site in **Chrome**, so Google sign-in works. Google blocks sign-in inside plain WebViews.
- Prove ownership with **Digital Asset Links**: put the app's SHA-256 signing fingerprint in `/.well-known/assetlinks.json` on the website. Use Play App Signing's key fingerprint from Play Console.
- **PWA needs:** HTTPS, `manifest.webmanifest` (name, short_name, 192 and 512 px icons, `display: standalone`, `theme_color` `#1240E0`) and a service worker.

### 12.2 Play Console checklist
| Item | What to provide |
|---|---|
| Developer account | One-time US$25 fee; identity verification |
| App content › Privacy policy | Public URL to `privacy.html` |
| Data safety form | Collected: name, email, phone number, financial info (user-entered). Stored in the **user's own Google Drive**, encrypted in transit, not shared, user can delete. |
| Account / data deletion | In-app path (Settings › Preferences › Delete my data) **and** a web URL (`delete-account.html`) |
| Financial features declaration | State that the app is a personal budgeting tool with no loans, payments or investments offered |
| Target audience | 18+ |
| Store listing | Icon 512 px, feature graphic 1024×500, at least 2 phone screenshots, short and full description (can be translated into the 6 languages) |
| Testing | New personal developer accounts must run a **closed test with at least 12 testers for 14 days** before production (check the current rule in Play Console) |

### 12.3 Google Cloud OAuth consent
- **User type:** External. Fill in the app name, logo, support email, home page, privacy policy URL and authorised domain.
- **Scopes:** `openid`, `email`, `profile`, `drive.appdata`.
- While in **Testing**, only listed test users (up to 100) can sign in. For everyone else, **Publish** the app.
- Check in the console whether `drive.appdata` triggers **verification**. If it does, submit for verification: it is free and usually takes a few days to a few weeks. Until it is verified, users may see an "unverified app" warning.

---

## 13. Privacy, security and data deletion

### 13.1 What we store and where
| Data | Where | Who can read |
|---|---|---|
| Name, email, photo (from Google) | Device + user's Drive App Data | Only the user |
| Job, mobile number | Device + user's Drive App Data | Only the user |
| Income, budgets, entries, loans | Device + user's Drive App Data | Only the user |
| Language / theme | Device (+ Drive) | Only the user |
| Anything on our servers | **Nothing** (static files only) | — |

### 13.2 Security measures
- **Scope:** only `drive.appdata`. The app cannot read or change the user's other Drive files.
- **Tokens:** access tokens are kept in memory only, never in localStorage, cookies or the repo.
- **Secrets:** no client secret or server key exists.
- **Content Security Policy:**
  - `script-src` allows self and the pinned CDN files (or bundle them locally, which is preferred).
  - `connect-src` allows `https://www.googleapis.com` and `https://oauth2.googleapis.com`.
  - `frame-src` allows `https://accounts.google.com`.
- **Transport and isolation:** HTTPS only. Each Google account gets its own IndexedDB.
- **Output escaping:** all user text is HTML-escaped before display, as in the mockup.

### 13.3 Delete my data
1. Confirm dialog (type **DELETE**).
2. List and `DELETE` every PaisaFlow file in `appDataFolder`.
3. Delete the IndexedDB database `paisaflow-<sub>`.
4. `google.accounts.oauth2.revoke(token)`.
5. Show "Your data was deleted" and return to the Login page.

`delete-account.html` explains the same steps for people who no longer have the app. They can also remove PaisaFlow's data from **Google Drive › Settings › Manage apps › PaisaFlow › Delete hidden app data**.

### 13.4 Privacy policy: required sections
1. Who we are and how to contact us.
2. What data the app handles (13.1).
3. Where it is stored: on the device and in the user's own Google Drive; we have no servers storing user data.
4. Google permissions and why (`drive.appdata`, profile).
5. No sale or sharing of data; no ads or analytics, unless added later.
6. How to delete data (13.3).
7. Children: not for under 18.
8. Changes to the policy, and its effective date.

---

## 14. Costs

| Item | Cost | When |
|---|---|---|
| Google Play developer account | US$25 (≈ ₹2,100) | Once |
| Database | ₹0 | Each user's own Google Drive |
| Server / back end | ₹0 | None needed |
| Hosting (Vercel / Netlify / GitHub Pages) | ₹0 | Free tiers |
| GitHub repository | ₹0 | Free (public or private) |
| Google Sign-in and Drive API | ₹0 | Free within normal quotas |
| Custom domain (optional) | ≈ ₹500–1,000 / year | Optional |
| **Total to launch** | **≈ ₹2,100 once** | |

*Prices and free-tier limits are as last known; check each provider before signing up.*

---

## 15. Testing plan

### 15.1 Unit tests (no network)
- `merge()`: union, last-write-wins, tie-break by deviceId, tombstones beat older and lose to newer, the result is the same in either order.
- Budget maths (FRD 6.1): salary 0, fixed > salary, % not 100.
- Fixed auto-posting: day 31 in February, start/end months, deterministic ids (no duplicates).
- Validation: mobile (+91 and others), name, income.

### 15.2 Integration tests (mock Drive)
- First login → onboarding → budget created → files uploaded.
- Second device → restore → Dashboard, no onboarding.
- Two devices edit offline → both sync → both see all changes; a deleted entry stays deleted.
- Token expires → banner → tap → sync resumes.
- Delete my data → Drive files gone, local DB gone.

### 15.3 Manual tests (real devices)
- Android phone via the TWA build (internal testing track), and Chrome on a laptop with the same account.
- Two Google accounts on one phone.
- Airplane mode for a day, then reconnect.
- All 6 languages and dark mode; PDF and Excel downloads on Android.
- Play pre-launch report (automatic in Play Console).

---

## 16. Build roadmap

| Phase | Work | Output | Estimate* |
|---|---|---|---|
| 1. Setup | GitHub repo, Vercel/Netlify, Google Cloud project, OAuth client, consent screen (testing) | Empty app online with Google sign-in | 1–2 days |
| 2. Local store | Replace the mockup's storage with IndexedDB; per-account database | App works fully offline on one device | 2–3 days |
| 3. Drive sync | `drive.ts`, `sync.ts`, merge, status chip, token handling | Data restores on a second device | 3–5 days |
| 4. Onboarding + backup UI | First-login steps on the new storage; Backup card; Delete my data | Complete user journeys (section 7) | 2 days |
| 5. PWA | Manifest, icons, service worker, CSP | Installable, offline-capable web app | 1–2 days |
| 6. Legal pages | `privacy.html`, `delete-account.html` | Public URLs for Play Console | 1 day |
| 7. Android | Bubblewrap/PWABuilder build, assetlinks, Play Console listing, data safety | `.aab` on the internal and closed testing tracks | 2–3 days |
| 8. Closed test | 12+ testers for 14 days, fix issues; OAuth verification if needed | Production-ready build | 2 weeks (calendar) |
| 9. Launch | Publish OAuth consent; release to production | Live on Play Store | 1 day + Google review |

\*For one developer, excluding waiting time for Google reviews.

---

## 17. Risks and open points

| # | Risk / question | Mitigation |
|---|---|---|
| R1 | `drive.appdata` may need Google OAuth verification before public launch | Start verification early (phase 1); keep consent text clear; privacy policy ready |
| R2 | No refresh token without a server; silent token renewal may need a tap | Local-first design; "Tap to back up" banner; sync on app open inside the sign-in gesture |
| R3 | User deletes Drive app data and also loses the phone | Explain in the privacy policy; offer **Download a copy (JSON)** in the Backup card |
| R4 | Play policy changes (testing rules, financial declarations) | Re-check Play Console requirements before each release |
| R5 | Large history makes reports slow | Year files; load older years on demand; reports cache computed results |
| R6 | Clock differences between devices | `updatedAt` monotonic rule (6.7) |
| Q1 | Keep "Load sample data" in the production app? | Suggest: keep, but only on the empty state |
| Q2 | Custom domain or `username.github.io`? | Needed at the domain root for assetlinks; decide before the Android build |
| Q3 | Add an optional app lock (PIN or fingerprint)? | Possible later via the WebAuthn / Android biometric prompt |

---

## 18. Appendix: setup checklists

### 18.1 Google Cloud (one time)
1. Go to <https://console.cloud.google.com> and create a project named **PaisaFlow**.
2. Under **APIs & Services › Library**, enable the **Google Drive API**.
3. Under **OAuth consent screen**, choose External and add the app name, logo, support email, home page, privacy URL, authorised domain and the scopes `openid email profile drive.appdata`. Add test users.
4. Under **Credentials › Create credentials › OAuth client ID**, choose **Web application**.
   - **Authorised JavaScript origins:** `https://your-domain` (and `http://localhost:5173` for development).
   - No redirect URI is needed for the GIS popup token flow.
5. Copy the **Client ID** into `src/config.ts`.

### 18.2 GitHub + hosting
1. Create a private repo named `paisaflow` and push the code.
2. In Vercel or Netlify, choose **Import from GitHub**. The build command is none for plain files, or `npm run build` for Vite.
3. Add the custom domain (optional) and check that HTTPS works.
4. Check that `https://your-domain/.well-known/assetlinks.json` opens in the browser.

### 18.3 Play Store
1. Create the Play Console developer account (US$25).
2. Run `npx @bubblewrap/cli init --manifest https://your-domain/manifest.webmanifest`, then `bubblewrap build` (or use PWABuilder).
3. Upload the `.aab` to **Internal testing**, then copy the **App signing SHA-256** into `assetlinks.json` and redeploy.
4. Fill in the store listing, privacy policy, data safety, account deletion URL, financial features declaration and target audience.
5. Run the closed test (12+ testers, 14 days), then apply for production.
