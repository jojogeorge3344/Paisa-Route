# M7 Platform, Storage & Sync — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M7 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> MAIN["main.js<br/>router, guard, render, shell"]
  MAIN --> V["views/* (M1–M6)"]
  V --> DOM["domain/*"]
  V --> L["store/local.js"]
  DOM --> L
  L --> IDB[("IndexedDB paisaflow-sub<br/>meta, entries, outbox, device")]
  L -- "change event" --> S["store/sync.js"]
  S --> L
  S --> DR["store/drive.js"]
  S --> A["auth/google.js (M1)<br/>ensureToken"]
  DR --> GD[("Drive appDataFolder<br/>JSON files")]
  MAIN --> I["i18n/translate.js<br/>t, translateDOM, Intl"]
  MAIN --> UI["ui/components.js<br/>ui/theme.css"]
  SW["sw.js<br/>app-file cache"] -.-> MAIN
```

**Dependency rule (DP §10):** views never call Drive. Views → domain → `store/local.js`. Only `store/sync.js` calls `store/drive.js`.

## 2. Components

| Component | Responsibility |
|---|---|
| `main.js` | Boot sequence; hash router (`hashchange`); auth guard; `render()` of the shell + current view; sidebar (desktop, collapsible to icons via `prefs.miniSidebar`) and drawer (< 900 px, scrim, Esc); sync chip in sidebar foot / top bar; global `keydown` (Esc); focus management after navigation. |
| `config.js` | `GOOGLE_CLIENT_ID`, `SCOPES`, `META_FILE`, `entriesFile(y)`, `SCHEMA = 1`, `DEBOUNCE_MS = 3000`, `PULL_MS = 300000`, `BACKOFF_MS = [5000, 30000, 120000, 600000]`, `TOMBSTONE_TTL_MS = 90 days`. |
| `store/local.js` | Boot pointer; open `paisaflow-<sub>`; read API for views; write API that stamps records and queues the changed file in `outbox`; `applyMerged()` that writes sync results without overwriting newer local edits; emits `change`; closes and emits `versionchange` when another tab deletes the database. |
| `store/drive.js` | `list()`, `download(id)`, `create(name, json)`, `update(id, json)`, `remove(id)` with `Authorization: Bearer`; maps HTTP errors to `DriveError{status, reason}`. |
| `store/sync.js` | `merge()` (pure), `syncFile(name)`, scheduling (debounce, background, online, 5-min pull, visible again), single-flight queue, back-off, status model and chip text, `restore()`, `ensureYears(years)`, `now()`, `removeAll()` (Delete my data). |
| `i18n/dict.js` | Rows `[en, ml, hi, kn, ta, de]` (mockup format) built into `DICT[lang][english]`. |
| `i18n/translate.js` | `LANGS`, `getLang`, `setLang`, `t(text, vars)`, `translateDOM(root)`, `names()`, `ymLabel`, `dLabel`, `money`. |
| `ui/theme.css` | Tokens (light and dark) from the mockup / DP §9.1; type, radius, spacing, motion; `prefers-reduced-motion`. |
| `ui/components.js` | `esc`, `ic`, `toast`, `confirmDialog`, `chip`, `pill`, `emptyState`, `stepIndicator`, `syncChip`. |
| `sw.js` | Precache app files; cache-first for app files; never caches Google API calls. |
| `manifest.webmanifest` | PWA install metadata (DP §12.1). |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Boot pointer `{ sub, lang, theme }` | `localStorage['paisaflow-boot']` (OP-M7-1) | R/W |
| Meta (profile, prefs, types, categories, fixed, budgets, sync) | IDB `meta` key `'meta'`; Drive `paisaflow-meta.json` | R/W |
| Entries | IDB `entries` key `id`, index `date`; Drive `paisaflow-entries-YYYY.json` | R/W |
| Outbox | IDB `outbox` auto key: `{ file, seq }` | R/W |
| Device | IDB `device` key `'device'`: `{ deviceId, sub, fileIds, lastSync, lastPull, lastSeen }` | R/W |
| Access token | Memory only, inside `auth/google.js` (ADR-020) | R |

## 4. Main flows

### 4.1 Boot and route

```mermaid
sequenceDiagram
  actor U as User
  participant M as main.js
  participant L as store/local.js
  participant S as store/sync.js
  participant V as View
  U->>M: open app
  M->>L: getBoot()
  L-->>M: sub, lang, theme
  M->>M: apply theme and lang
  alt no sub
    M->>V: login route (S1, M1)
  else sub known
    M->>L: open(sub)
    L-->>M: meta, device
    M->>M: guard decides route
    M->>V: render current view from local data
    M->>S: start() then pull meta and current year
    S-->>M: change event if merge changed data
    M->>V: re-render unless the user is typing
  end
```

### 4.2 Local change and push

```mermaid
sequenceDiagram
  participant V as View
  participant L as store/local.js
  participant S as store/sync.js
  participant A as auth/google.js
  participant D as Drive
  V->>L: putEntry(rec)
  L->>L: stamp updatedAt and deviceId, write IDB, outbox add entries-2026
  L-->>V: change event, UI updates at once
  Note over S: 3 s after last change
  S->>A: ensureToken(interactive false)
  A-->>S: token
  S->>D: GET file alt=media
  D-->>S: remote JSON
  S->>S: merge(local, remote), purge old tombstones
  S->>L: applyMerged(records)
  S->>D: PATCH upload only if canon differs
  S->>L: clear outbox row if seq unchanged, lastSync = now
  S-->>V: chip "Saved to Google Drive · just now"
```

### 4.3 First run on a new device (DP §4.4)

```mermaid
sequenceDiagram
  participant M1 as M1 sign-in
  participant S as store/sync.js
  participant D as Drive
  participant L as store/local.js
  M1->>L: open(sub)
  M1->>S: restore()
  S->>D: list appDataFolder
  D-->>S: files
  alt meta file found
    S->>D: download meta and every entries year file in the list
    S->>L: applyMerged
    S-->>M1: found true, M1 calls setBoot with sub and opens Dashboard
  else no meta file
    S-->>M1: found false, M1 shows onboarding S2
  end
```

### 4.4 Token needed

```mermaid
sequenceDiagram
  actor U as User
  participant S as store/sync.js
  participant A as auth/google.js
  participant D as Drive
  S->>A: ensureToken(interactive false)
  A-->>S: null (popup blocked or no gesture)
  S-->>U: chip "Tap to back up to Google Drive", outbox kept
  U->>S: tap chip
  S->>A: ensureToken(interactive true) inside the tap
  A-->>S: token
  S->>D: sync each outbox file
  S-->>U: chip "Saved to Google Drive · just now"
```

## 5. States

### 5.1 Sync status (chip)

```mermaid
stateDiagram-v2
  [*] --> Saved
  Saved --> Saving: outbox not empty and trigger
  Saving --> Saved: all files synced
  Saving --> Failed: network or 5xx or 429 or rate limit
  Failed --> Saving: back-off timer 5 s, 30 s, 2 min, 10 min
  Saving --> NeedToken: no token or 401 after silent retry
  NeedToken --> Saving: user taps chip
  Saving --> Quota: 403 storageQuotaExceeded
  Quota --> Saving: next trigger
  Saved --> Offline: offline event
  Saving --> Offline: offline event
  Offline --> Saving: online event
```

| State | Chip text (DP §6.6, verbatim) | Style |
|---|---|---|
| Saved | "Saved to Google Drive · 2 min ago" (time part relative, OP-M7-7) | neutral |
| Saving | "Saving…" | neutral with spinner |
| Offline | "Offline: changes saved on this phone" | amber |
| NeedToken | "Tap to back up to Google Drive" | button, primary |
| Failed | "Backup failed, retrying" | red |
| Quota | "Your Google Drive is full; backup paused" (DP §6.7) | red |

Priority when several apply: Offline > NeedToken > Quota > Failed > Saving > Saved.

### 5.2 App shell

| State | Trigger | UI |
|---|---|---|
| Signed out | No `sub` in boot pointer | S1 only; no sidebar |
| Onboarding | `profile.job` empty, or `monthlyIncome` missing | S2 / S3, no sidebar (M1) |
| Ready | Onboarded | Sidebar + view; Settings group expanded on `#settings/*` |
| Drawer open | Menu button (< 900 px) | Sidebar slides in, scrim; Esc or scrim tap closes; focus on active item |
| Mini sidebar | `prefs.miniSidebar` (≥ 900 px) | Icons only, labels as `title` / `aria-label` |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 first screen ≤ 3 s on 4G | Service worker serves app files from cache; first render uses IndexedDB only, before any network call; Drive pull runs after render. |
| NFR-01 updates ≤ 300 ms | Reads come from memory copies loaded at open; year files keep data small (DP §5.6); background re-render skipped while typing. |
| NFR-02 responsive | Breakpoint 900 px (DP §9.4); touch targets ≥ 44 px; inputs 16 px; tables in `overflow-x: auto` wrappers. |
| NFR-03 accessibility | Sync chip `role="status"` (aria-live polite); toast `aria-live`; drawer is focus-managed; focus moves to the page `h1` after navigation; contrast tokens meet WCAG AA in both themes. |
| NFR-04 security | ADR-020: HTTPS, CSP, token in memory, no secrets, local libraries, `esc()`. |
| NFR-05 privacy | Data only on device + user's Drive; per-account IndexedDB; scope `drive.appdata` only. |
| NFR-06 browsers | Only standard APIs listed in TDD §5; no build-time polyfills needed for the target list. |
| NFR-07 animation | Page fade / slide 200–300 ms, card stagger 40 ms; global `prefers-reduced-motion: reduce` rule turns them off. |
| Offline (G4) | Service worker + IndexedDB; outbox; `online` event drains it. |
| Cost (G1) | Static files only; Drive calls use the user's quota. |

## 7. Deployment and Android

```mermaid
flowchart LR
  REPO["Private GitHub repo"] -- push --> HOST["Vercel or Netlify<br/>HTTPS, headers file"]
  HOST --> WEB["Browser and PWA install"]
  HOST --> AL[".well-known/assetlinks.json"]
  BW["Bubblewrap or PWABuilder"] --> AAB["Android App Bundle"] --> PLAY["Google Play TWA"]
  AL -. "Digital Asset Links" .- PLAY
```

| Item | Rule (DP §11, §12) |
|---|---|
| Hosting | Vercel or Netlify from a private repo (recommended); GitHub Pages only as a user site or custom domain, with `.nojekyll`. |
| Headers | CSP and `X-Content-Type-Options: nosniff` sent by the host (`_headers` / `vercel.json`); same CSP also in a `<meta>` tag as fallback. |
| Manifest | `name` "PaisaFlow", `short_name` "PaisaFlow", icons 192 and 512 px (+ maskable), `display: standalone`, `theme_color` `#1240E0`, `background_color` `#F3F5FA`, `start_url` `/#dashboard`, `scope` `/`. |
| TWA | Package from the hosted manifest; `assetlinks.json` holds the Play App Signing SHA-256; Google sign-in works because a TWA runs in Chrome (not a WebView). |
| Legal pages | `privacy.html`, `delete-account.html` at public URLs (content owned by the business). |
