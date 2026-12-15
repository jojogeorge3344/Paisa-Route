# M7 Platform, Storage & Sync — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M7 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/config.ts` | `GOOGLE_CLIENT_ID`, `SCOPES`, `DRIVE_SCOPE`, `META_FILE`, `entriesFile`, `yearOfFile`, `SCHEMA`, `DEBOUNCE_MS`, `PULL_MS`, `BACKOFF_MS`, `TOMBSTONE_TTL_MS`, `SEED_IDS` |
| `src/main.ts` | `boot()`, `go(route)`, `render()`, `currentRoute()`, `guard(route, meta)`, `onRender(fn)` (App.svelte re-renders on it), `signOutAll()` (shell Sign out; shortcut until M1 plan Task 4) |
| `src/store/local.ts` | `getBoot`, `setBoot`, `clearBootSub`, `open`, `close`, `destroy`, `getMeta`, `getDevice`, `saveDevice(patch)` (persists `fileIds` / `lastSync` / `lastPull`), `getEntry(id)`, `entriesBetween(from, to)`, `entriesInYear(y)`, `knownYears()`, `dataVersion()`, `stamp`, `putProfile`, `putPrefs`, `putRecord(list, rec)`, `putEntry`, `insertIfAbsent(rec)`, `deleteEntry`, `moveEntry`, `queue`, `outboxFiles`, `clearOutbox`, `fileSnapshot`, `applyMerged`, `on('change')`, `on('versionchange')` |
| `src/store/drive.ts` | `list`, `download`, `create`, `update`, `remove`, `DriveError` |
| `src/store/sync.ts` | `merge`, `mergeOne`, `purge`, `mergeFile`, `canon`, `syncFile`, `start`, `stop`, `schedule`, `now`, `restore`, `ensureYears`, `removeAll`, `status`, `chipText`, `on('status')` |
| `src/i18n/dict.ts` | `DICT` |
| `src/i18n/translate.ts` | `LANGS`, `getLang`, `setLangLocal(code)` (apply on this device only: boot, M1 `applyPrefs`), `setLang`, `langHooks` (`render`, `toast`, set by `main.ts`), `t(text, vars?, lang?)` (D-14), `translateDOM`, `names`, `ymLabel`, `dLabel`, `money`, `relTime` |
| `src/ui/ui.ts` (D-13) | `esc`, `ic`, `toast`, `onToast`, `confirmDialog`, `setTheme`, `applyTheme` |
| `src/ui/*.svelte` | `Toast`, `ConfirmDialog`, `SyncChip`, `Pill`, `EmptyState`, `StepIndicator`, `Shell`, `Placeholder` (stand-in until M1–M6 views exist) |
| `src/ui/theme.css` | Tokens and component styles |
| `sw.js`, `manifest.webmanifest`, `_headers` / `vercel.json`, `.well-known/assetlinks.json`, `.nojekyll` | PWA, CSP, TWA |

## 2. Data shapes

```js
// config.ts
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';   // M1 hasGrantedAllScopes check
export const SCOPES = 'openid email profile ' + DRIVE_SCOPE;
export const META_FILE = 'paisaflow-meta.json';
export const entriesFile = y => `paisaflow-entries-${y}.json`;
export const yearOfFile = n => +(/^paisaflow-entries-(\d{4})\.json$/.exec(n)?.[1]) || null;
export const SCHEMA = 1, DEBOUNCE_MS = 3000, PULL_MS = 5 * 60_000;
export const BACKOFF_MS = [5_000, 30_000, 120_000, 600_000];   // then stays at 600_000 (OP-M7-6)
export const TOMBSTONE_TTL_MS = 90 * 86_400_000;
export const SEED_IDS = new Set(['t-exp','t-inc','t-rcv','t-pay','t-sav', 'c-rent','c-loan-emi','c-food','c-petrol','c-car-service','c-mobile-recharge','c-electricity','c-shopping','c-entertainment','c-medical-misc','c-emergency-fund','c-sip','c-salary','c-bonus-extra-income','c-hand-loan-given','c-borrowed']);   // = ids of M6 SEED_TYPES / SEED_CATEGORIES (M6-LLD §2.2); a unit test checks they match

// localStorage['paisaflow-boot'] (OP-M7-1) – never holds a token
{ sub: "1098…" | null, lang: "ml", theme: "light" | "dark" | "auto" }

// IndexedDB database `paisaflow-<sub>`, version 1
// meta    keyPath none, key 'meta'  -> DP §5.3 object
// entries keyPath 'id', index 'date' -> DP §5.4 entry
// outbox  keyPath 'file' (one row per file) -> { file: "paisaflow-entries-2026.json", seq: 17 }
// device  key 'device'              -> below
{ deviceId: "d-3f9a1c2e", sub: "1098…",
  fileIds:  { "paisaflow-meta.json": "1AbC…", "paisaflow-entries-2026.json": "1XyZ…" },
  lastSync: { "paisaflow-meta.json": 1797177600000 },   // last successful syncFile per file
  lastPull: 1797177600000,                              // last scheduled pull
  lastSeen: 1797177600000 }                             // max updatedAt seen or stamped (DP §6.7)

// Record fields on every list record and on profile / prefs (DP §5.2, OP-M7-3)
{ id, updatedAt: number, deviceId: string, deleted: boolean }

// Status model (sync.status())
{ state: "saved" | "saving" | "offline" | "token" | "failed" | "quota",
  lastOk: number | null, pending: number, attempt: number }

// DriveError
{ status: 401 | 403 | 404 | 429 | 500 | 0, reason: "authError" | "storageQuotaExceeded"
  | "userRateLimitExceeded" | "rateLimitExceeded" | "insufficientPermissions" | "network" | string }
```

## 3. `config.ts` and `main.ts`

### 3.1 Routes

| Hash | Screen | Owner | Guard |
|---|---|---|---|
| `#login` | S1 Login | M1 | Only when signed out |
| `#welcome` | S2 Your details | M1 | Signed in, M1 `onboardingStep(meta)` = `details` (OP-M7-11) |
| `#welcome/income` | S3 Monthly income | M1 | Signed in, `onboardingStep(meta)` = `income` (ONB-07) |
| `#dashboard` | S4 | M2 | Onboarded |
| `#budget` (optional `?ready=1`) | S5 | M3 | Onboarded |
| `#tracker` | S6 | M4 | Onboarded |
| `#reports` | S7 | M5 | Onboarded |
| `#settings/fixed`, `/categories`, `/types`, `/prefs`, `/lang` | S8–S12 | M6 | Onboarded |
| `#settings/details` | S2 in edit mode (ONB-09) | M1 | Onboarded |

### 3.2 `boot()`
```text
b = local.getBoot()
applyTheme(b.theme ?? 'auto'); setLangLocal(b.lang ?? 'en')        // AUTH-03, before any screen
register service worker './sw.js' in production builds only; the build stamps its cache name (ignore failure; D-07, D-08)
if !b.sub: go('#login'); return
await local.open(b.sub)
meta = local.getMeta()
if meta?.prefs: applyTheme(meta.prefs.theme); setLangLocal(meta.prefs.lang)   // WF-02 step 4
window.onhashchange = render
render()                                   // from local data only (NFR-01)
sync.start()                               // pull meta + current year (+ previous year in January)
```

### 3.3 `guard(route, meta) → route`
```text
signedIn  = local.getBoot().sub != null or auth.authState().user != null   // M1 writes boot sub only once meta exists (ADR-007)
if !signedIn: return '#login'
step = onboardingStep(meta)                 // M1 domain/onboarding.ts (ADR-008): 'details' | 'income' | 'done'
if step == 'details': return '#welcome'
if step == 'income':  return '#welcome/income'
if route in {'#login','#welcome','#welcome/income'} or route unknown or empty: return '#dashboard'
return route
```
The onboarding rule is M1's (`onboardingStep`); `guard` only adds the signed-in check and the route table.
`go(r)` sets `location.hash = r` (the `hashchange` handler renders). Navigation also closes the drawer and scrolls to top.

### 3.4 `render()`
```text
route = guard(currentRoute(), local.getMeta())
if route != currentRoute(): location.replace(route); return
route is a $state in App.svelte; Svelte re-renders only what depends on it (ADR-024)
Chart.js instances are destroyed in each view's teardown ($effect cleanup)
App.svelte: {#if onboarded}<Shell/>{/if} <View />    // View = $derived(VIEWS[route.base]), Svelte 5 dynamic component
translateDOM(root)                                             // ADR-019 fallback pass
AFTER[route.base]?.()                                          // charts, focus
if route changed since last render: focus page h1 (tabindex -1)
```
- Re-render triggers: `hashchange`; `local` `change` event from a user action; `sync` `change` event (skip if `isTyping()` — an `INPUT`, `SELECT` or `TEXTAREA` has focus; render on its next `blur`); `setLang`; `setTheme`; status changes re-render **only** the chip (`#sync`).
- Shell: brand, nav in menu order Dashboard → Budget Planner → Financial Tracker → Reports → Settings (expandable group: Fixed monthly, Categories, Types, Preferences, Language), user block with "Sign out" (M1 action), sync chip, mini-sidebar toggle.

### 3.5 Sidebar and drawer

| Element | Rule |
|---|---|
| Sidebar ≥ 900 px | Always visible; `prefs.miniSidebar` true → icons only, every nav has `title` and `aria-label`. Toggling calls `local.putPrefs({miniSidebar})`. Opening Settings while mini switches mini off and expands the group (mockup). |
| Drawer < 900 px | Top bar menu button (`aria-label` "Menu", 44 px) opens; scrim tap, Esc or any navigation closes; focus moves to the active item on open and back to the menu button on close. |
| Settings group | `aria-expanded`; expanded automatically on any `#settings/*` route; active item highlighted. |
| Sync chip | `<div id="sync" role="status">`; in the sidebar foot (desktop) and the top bar (mobile). Text from `sync.chipText()`. When state is `token` it is a `<button>` that calls `sync.now({interactive:true})`. |

## 4. `store/local.ts`

### 4.1 Boot pointer and database
- `getBoot()` parses `localStorage['paisaflow-boot']`, returns defaults on missing or invalid JSON.
- `setBoot(patch)` merges and writes. `clearBootSub()` sets `sub = null`, keeps `lang` and `theme` (FRD WF-07).
- `open(sub)`: `indexedDB.open('paisaflow-' + sub, 1)`; `onupgradeneeded` creates the four stores and index `date`. Loads `meta`, all `entries` and `device` into memory copies. Sets `db.onversionchange = () => { close(); emit('versionchange') }`; `sync` listens and calls `stop()`, so another tab's Delete my data (`destroy`) is never blocked and this tab never re-uploads (M6 OP-M6-16). If `device` is missing, creates `{ deviceId: 'd-' + crypto.randomUUID().slice(0, 8), sub, fileIds: {}, lastSync: {}, lastPull: 0, lastSeen: 0 }`.
- `close()` closes the connection and drops memory copies. `destroy(sub)` closes and calls `indexedDB.deleteDatabase('paisaflow-' + sub)`; if `onblocked` fires it waits up to 3 s for other tabs to close, then resolves (the delete completes when they close). Used by Delete my data.
- Two Google accounts on one phone: different `sub` → different database; switching account opens the other database only (DP §6.7).

### 4.2 `stamp(rec) → rec` (DP §6.7, ADR-018)
```text
now = max(Date.now(), device.lastSeen + 1)
device.lastSeen = now                       // persisted in the same transaction as the write
return { ...rec, updatedAt: now, deviceId: device.deviceId, deleted: rec.deleted ?? false }
```

### 4.3 Writes
Every write: stamp → IndexedDB `readwrite` transaction over the data store, `device` and `outbox` → update memory copy → `queue(file)` → emit `change`. Meta writers (`put*` on meta, `putMany`, `applyMerged`) read `meta`, change it and put it inside that transaction, never from the memory copy (it lags the commit), so writes started back to back all survive.

| Function | Store / list | File queued |
|---|---|---|
| `putProfile(patch)` | `meta.profile` | `paisaflow-meta.json` |
| `putPrefs(patch)` | `meta.prefs` | `paisaflow-meta.json` |
| `putRecord(list, rec)` (`list` ∈ types, categories, fixed, budgets) | `meta[list]`, replace by `id` | `paisaflow-meta.json` |
| `putEntry(rec)` | `entries` | `entriesFile(rec.date.slice(0,4))` |
| `deleteEntry(id)` / `putRecord(list, {...rec, deleted: true})` | tombstone, never removed | same file as the record |
| `moveEntry(old, newRec)` (date moves to another year, OP-M7-2) | one `readwrite` transaction: tombstone `old` and write `newRec` stamped, keeping `newRec.id` (the caller, M4 `applyEdit`, owns the new id; `crypto.randomUUID()` only if `newRec.id` is missing or equals `old.id`) | both years' files |
| `insertIfAbsent(rec) → boolean` (M4 auto-posting) | `entries`; see below | `entriesFile(rec.date.slice(0,4))` only when inserted |

`insertIfAbsent(rec)`: one `readwrite` transaction over `entries` and `outbox`: `get(rec.id)`; if **any** record exists with that id — live **or tombstone** — do nothing and return `false`; otherwise `put(rec)` **as given, without `stamp()`**, queue its file, emit `change`, return `true`. M4 writes auto-posted fixed entries (`e-fix-<fixedId>-<YYYY-MM>`) with `updatedAt: 0`, so any user edit (stamped, > 0) wins the merge, and a deleted auto-post is never re-created. `device.lastSeen` is not changed by this call.

`getEntry(id) → record | undefined`: returns the stored record **including tombstones** (`deleted: true`); callers that want live data check `deleted`. List reads (`entriesBetween`, `entriesInYear`) return live records only.

`queue(file)`: `seq = ++counter` (counter kept in memory, seeded from max `seq` at open); if a row for `file` exists, update its `seq`, else add `{file, seq}`.

### 4.4 Sync helpers
- `fileSnapshot(name)`: meta file → `{ schema: SCHEMA, ...meta }`; entries file → `{ schema: SCHEMA, year, entries: all local entries with date in year, including tombstones }`.
- `applyMerged(name, mergedFile)`: one `readwrite` transaction; for each record calls `mergeOne(current, incoming)` against the **current** stored record and writes only when the incoming wins. It sets `device.lastSeen = max(lastSeen, max updatedAt in mergedFile)` before the transaction, so a write made meanwhile is stamped above what it merges over. Emits `change` only if any record was written. This keeps a local edit made while a sync was in flight (race-free without locks). `applyMerged` never calls `stamp()` and never queues: callers that write records which must keep their `updatedAt` (M1 seeds, M6 Restore from file) call `applyMerged` and then `queue(name)` for each changed file.
- `clearOutbox(file, seqAtStart)`: delete the row only if its `seq` is still `seqAtStart`.

### 4.5 Read API agreed with M5 Reports

| Function | Rule |
|---|---|
| `entriesBetween(from, to) → Entry[]` | Live entries (`deleted` false) with `from ≤ date ≤ to` (`YYYY-MM-DD`, inclusive), from the memory copy, sorted by date then id. Only years already in IndexedDB are included; M5 calls `sync.ensureYears` first for older years. |
| `knownYears() → number[]` | Union of years with any local entry and years of `paisaflow-entries-YYYY.json` names in `device.fileIds` (filled by every `drive.list()`), plus the current year; ascending. |
| `dataVersion() → number` | In-memory counter, +1 on every local write (`put*`, `insertIfAbsent` when inserted, `deleteEntry`, `moveEntry`) and on every `applyMerged` that wrote at least one record; i.e. whenever `change` is emitted. Starts at 0 per page load (only used as a cache key). |

## 5. `store/drive.ts` (DP §6.5)

All calls: `fetch(url, { headers: { Authorization: 'Bearer ' + token } })`. Non-2xx → throw `DriveError(status, body.error.errors[0].reason)`. `fetch` rejection (`TypeError`) → `DriveError(0, 'network')`.

| Function | Call |
|---|---|
| `list(token)` | `GET https://www.googleapis.com/drive/v3/files?q='<folderId>' in parents and trashed=false&fields=files(id,name,modifiedTime)` for every "Paisa Route" folder (found by name, oldest first; nothing created by a read) → `[{id, name, modifiedTime}]` |
| `download(token, id)` | `GET https://www.googleapis.com/drive/v3/files/{id}?alt=media` → parsed JSON |
| `create(token, name, json)` | `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`, `multipart/related` body: part 1 `{ "name": name, "parents": [<oldest Paisa Route folder id; the folder is created just before the first upload>] }`, part 2 `application/json` content → `{id}` |
| `update(token, id, json)` | `PATCH https://www.googleapis.com/upload/drive/v3/files/{id}?uploadType=media`, `Content-Type: application/json` |
| `remove(token, id)` | `DELETE https://www.googleapis.com/drive/v3/files/{id}` |

## 6. `store/sync.ts`

### 6.1 `mergeOne(a, b) → record` (DP §6.3, ADR-018)
```text
if !a: return b ; if !b: return a
if a.updatedAt != b.updatedAt: return the larger updatedAt
return (a.deviceId ?? '') >= (b.deviceId ?? '') ? a : b      // equal ids and equal records: either
```
A tombstone is an ordinary record: it beats an older live record and loses to a newer one (rule 3 follows from rule 2).

### 6.2 `merge(localList, remoteList) → list`
```text
byId = map of local by id
for r in remote: byId[r.id] = mergeOne(byId[r.id], r)
return values(byId) sorted by id              // stable order for canon()
```
Records without a string `id` are dropped (input validation of remote data).

### 6.3 `purge(list, now) → list`
Drop records with `deleted && updatedAt < now − TOMBSTONE_TTL_MS` (strictly older than 90 days; a tombstone is never purged earlier, and `now` is `Date.now()`, never a stamped value), **except** deterministic ids: `SEED_IDS`, ids starting `b-` and `e-fix-` (otherwise a re-run of seeding or auto-posting could bring them back; R-M7-2).

### 6.4 `mergeFile(local, remote) → file`
```text
if remote == null: return local
if remote.schema > SCHEMA: throw SchemaError          // OP-M7-4: never overwrite a newer format
meta file:
  profile = mergeOne(local.profile, remote.profile); prefs = mergeOne(local.prefs, remote.prefs)
  for list in [types, categories, fixed, budgets]: out[list] = purge(merge(local[list] ?? [], remote[list] ?? []), now)
  out.sync = remote.sync                                  // overwritten on upload, never merged
entries file: out.entries = purge(merge(local.entries, remote.entries), now)
```
Also used by M6 *Restore from file* (DP §8): `mergeFile(snapshot, importedJson)` then `applyMerged`.

### 6.5 `canon(v) → string`
Key-sorted `JSON.stringify` (mockup `canon`). Upload decision: `canon(withoutSync(merged)) !== canon(withoutSync(remote))` (FRD §10.3 "identical data is not re-sent").

### 6.6 `syncFile(name, {interactive})` (DP §6.2)
```text
if !navigator.onLine: setState('offline'); return
token = await auth.ensureToken({interactive})     ; if !token: setState('token'); return
seq0 = outbox seq of name (or null)
ids  = await resolveIds(name, token)               // 6.7
remote = null
for id in ids: remote = mergeFile(remote ?? {}, await drive.download(token, id))   // duplicates folded
local  = local.fileSnapshot(name)
if name is META_FILE and local.meta is null: skip upload part (nothing onboarded yet)
merged = mergeFile(local, remote)
await local.applyMerged(name, merged)
if remote == null or canon differs:
  merged.sync = { lastWriter: device.deviceId, writtenAt: Date.now() }
  if ids empty: id = (await drive.create(token, name, merged)).id ; fileIds[name] = id
  else       await drive.update(token, ids[0], merged)
for id in ids[1..]: await drive.remove(token, id)    // duplicate cleanup
clearOutbox(name, seq0); device.lastSync[name] = Date.now()
```

### 6.7 `resolveIds(name, token) → id[]`
Use `device.fileIds[name]` if known. Otherwise (or after a 404) call `drive.list()` once per sync run, cache every PaisaFlow file id, and return **all** ids with that name sorted ascending (smallest id kept, so two devices choose the same one). No id → `[]` (file will be created). A 404 on download clears the cached id and retries once via `list()` (DP §6.7 "user deletes the app's Drive data" → local copy re-uploaded).

### 6.8 Error mapping

| Error | Handling | State / text |
|---|---|---|
| `DriveError(0,'network')` while `navigator.onLine` | Back-off | failed — "Backup failed, retrying" |
| `offline` event / `navigator.onLine` false | Stop timers, wait for `online` | offline — "Offline: changes saved on this phone" |
| 401 (`authError`) | `auth.invalidateToken()` (M1); `ensureToken({interactive:false})` once and retry the call once; if still 401 | token — "Tap to back up to Google Drive" (OP-M7-5) |
| 403 `insufficientPermissions` or access revoked (DP §6.7) | No retry; local data stays | token — "Tap to back up to Google Drive" |
| 403 `storageQuotaExceeded` | No back-off loop; retried at next trigger; local saving continues | quota — "Your Google Drive is full; backup paused" |
| 403 `userRateLimitExceeded` / `rateLimitExceeded`, 429, 5xx | Back-off | failed — "Backup failed, retrying" |
| `SchemaError` | File not uploaded; back-off | failed — "Backup failed, retrying" |
| Invalid JSON from download | Treat remote as empty is **not** allowed (would overwrite); treat as 5xx | failed |
| IndexedDB write error (`QuotaExceededError` etc.) | Throw to the view | toast "Couldn't save — will retry" is **not** used; view shows its own error (M2–M6) |

Back-off: `attempt` 0..n → delay `BACKOFF_MS[min(attempt, 3)]`; reset `attempt = 0` on success, `online`, app open and `now()`.

### 6.9 Scheduling (DP §6.4)

| Trigger | Action |
|---|---|
| `start()` (app open / sign-in) | `run(['meta', currentYear] + (month is January ? [currentYear − 1] : []) + outbox files)` |
| `local` `change` | `schedule()`: debounce `DEBOUNCE_MS` (3 s) then `run(outbox files)` |
| `visibilitychange` → hidden | `run(outbox files)` now if outbox not empty |
| `visibilitychange` → visible and `Date.now() − lastPull > PULL_MS` | Pull as `start()` (OP-M7-8) |
| `online` | Reset back-off, `run(outbox files)` |
| `setInterval(PULL_MS)` while visible | Pull as `start()`; sets `lastPull` |
| `ensureYears(years)` (M5) | For each `y`: if `lastSync[entriesFile(y)]` exists → cached, no request; if `y` is not in `knownYears()` → skip (no file); else add `entriesFile(y)` to one `run(...)`. Resolves `{ ok, missing: [known years that could not be loaded], reason }` (unknown years have no file, so they are not missing) (`reason` = state, e.g. `offline`, `token`) |
| `now({interactive})` (chip tap, Back up now) | Reset back-off, run meta + current year + outbox with `interactive` |
| `removeAll({interactive})` (M6 Delete my data) | `drive.list()` (all files in the "Paisa Route" folder, not only cached ids, so other devices' files are included) and `drive.remove` each; 404 counts as removed; clears `device.fileIds`. Caller calls `stop()` first. Throws `DriveError` on any other failure. |

`run(files)` is single-flight: if a run is active, the files are added to a pending set and run again when it ends (mockup `flushing` / `again`). Files run one at a time (FRD §10.3 "sent one at a time"). The token is requested once per run.

`restore()` (M1, first run on a device): `list()`; if no `paisaflow-meta.json` → `{found:false}`; else sync meta and **every** `paisaflow-entries-YYYY.json` found in the list (all years, newest first), so open loans dated in older years show on the new device (M4) → `{found:true}`. Each year synced here gets `lastSync`, so a later `ensureYears([y])` resolves at once. `restore()` **rejects** (`DriveError`, or `DriveError(0,'network')` when offline / no token) if the token, `list()` or the meta download fails; it returns `{found:false}` only after a successful `list()` with no meta file, so M1 never onboards a returning user on a Drive error (ADR-008). Later app opens pull only meta + current year (+ previous in January), per DP §6.4.

### 6.10 Status chip text — `chipText(status, lang)`

| State | Text (verbatim, then `t()`) |
|---|---|
| saved | "Saved to Google Drive" + " · " + `relTime(lastOk)` → "Saved to Google Drive · 2 min ago" |
| saving | "Saving…" |
| offline | "Offline: changes saved on this phone" |
| token | "Tap to back up to Google Drive" |
| failed | "Backup failed, retrying" |
| quota | "Your Google Drive is full; backup paused" |

`relTime(ms)`: < 60 s "just now"; < 60 min "{n} min ago"; < 24 h "{n} h ago"; else `dLabel(date)` (OP-M7-7). The chip refreshes its text every 60 s. If no successful sync yet and outbox empty, state `saved` with no time part ("Saved to Google Drive").

## 7. `i18n` (ADR-019)

### 7.1 Dictionary
`dict.ts` holds rows `[en, ml, hi, kn, ta, de]` exactly like the mockup (`R` array → `D[lang][en]`). New keys needed for M7: "Saved to Google Drive", "Saving…", "Offline: changes saved on this phone", "Tap to back up to Google Drive", "Backup failed, retrying", "Your Google Drive is full; backup paused", "just now", "{n} min ago", "{n} h ago", "Menu". The mockup key "Saved to your account" is retired (FRD §10.3 text superseded by DP §6.6).

### 7.2 Functions
```text
LANGS = [['ml','മലയാളം','Malayalam','ml-IN'], ['en','English','English','en-IN'], ['hi','हिन्दी','Hindi','hi-IN'],
         ['kn','ಕನ್ನಡ','Kannada','kn-IN'], ['ta','தமிழ்','Tamil','ta-IN'], ['de','Deutsch','German','de-DE']]   // FRD §9.6 order; single source, used by S1 menu and S12

t(text, vars = {}):
  s = (lang == 'en') ? text : (DICT[lang]?.[text] ?? text)   // missing key → English
  return s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m)       // vars are not translated

translateDOM(root):  if lang == 'en' return
  for each text node not inside [data-nt], script, style: trimmed text exact-matched in DICT → replaced
  for attributes placeholder, aria-label, title: same exact match
  (no substring / regex replacement – user text must never be partly translated)

names(): cached per lang: mon[12] from Intl.DateTimeFormat(locale, {month:'short'}),
         dow[7] from Intl.DateTimeFormat(locale, {weekday:'short'}); English uses fixed 'Jan'… 'Mon'…
ymLabel(ym) = Intl.DateTimeFormat(locale, {month:'long', year:'numeric'}).format(new Date(y, m-1, 1))
money(n) = (n < 0 ? '−' : '') + prefs.currency + round(|n|).toLocaleString('en-IN')   // OP-M7-10

setLang(code):
  if code not in LANGS: return
  local.putPrefs({lang: code})   // stamped → wins in merge, synced (LNG-03)   (signed out: setBoot only)
  setBoot({lang: code}); document.documentElement.lang = code
  clear names cache; render(); toast("Language changed")        // LNG-02, FRD §9.6
```
**Never translated:** brand "PaisaFlow", email addresses, phone codes (`+91`), user-entered text (names, notes, category names typed by the user). Templates wrap them in `data-nt` and pass them through `esc()`, never through `t()`.

## 8. Theme and components (DP §9)

### 8.1 Tokens (`ui/theme.css`, copied from the mockup)

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#F3F5FA` | `#0A0D18` |
| `--card` | `#FFFFFF` | `#121828` |
| `--card2` | `#F7F9FD` | `#161D30` |
| `--ink` | `#0B1226` | `#E9EDF8` |
| `--mute` | `#5B6782` | `#9AA6C2` |
| `--line` | `#E4E8F1` | `#232B42` |
| `--pri` / `--pri2` | `#1240E0` / `#1240E0` | `#4766F5` / `#93A8FF` |
| `--pris` | `#EAF0FF` | `#1A2350` |
| `--green` / `--greens` | `#0A8F5E` / `#E3F6EE` | `#34D399` / `#0F2E25` |
| `--red` / `--reds` | `#D61F4E` / `#FDE8EE` | `#FB7185` / `#3A1621` |
| `--amber` / `--ambers` | `#A75A00` / `#FFF3DC` | `#FBBF24` / `#33270D` |
| `--violet` / `--violets` | `#6D3FD6` / `#F0EAFF` | `#B79CFF` / `#251C45` |
| `--field` | `#F7F9FC` | `#0E1324` |
| `--shadow` | `0 1px 2px #0B12260a, 0 10px 28px -16px #0B122630` | `0 1px 2px #0006, 0 14px 30px -16px #000c` |

Type: Space Grotesk 500–700 for headings and numbers, Inter 400–700 for body (bundled in `fonts/`), system fallback for Indic scripts. Sizes, radius (cards 16 px, inputs / buttons 12–14 px, pills round), 4 px spacing scale, motion 200–300 ms, stagger 40 ms, and `@media (prefers-reduced-motion: reduce) { animation: none; transition: none }` as in DP §9.2–§9.3.

### 8.2 Theme
`applyTheme(theme)`: `'auto'` resolves with `matchMedia('(prefers-color-scheme: dark)')`; sets `document.documentElement.dataset.theme`; re-themes Chart.js defaults from CSS variables. `'auto'` is only the device default before the user picks a theme (FRD S1 "Device setting"); S11 offers Light / Dark only (DP §9.1), so stored prefs hold `light` or `dark`. `setTheme(v)`: `putPrefs({theme: v})` when signed in, always `setBoot({theme: v})`, then `render()`.

### 8.3 Components

| Component | Rule |
|---|---|
| `esc(v)` | Replaces `& < > " '` with entities (mockup `esc`). Every interpolation of user or Drive data in a template uses it, in text and in attributes (ADR-020). |
| `toast(text)` | `#toast` with `aria-live="polite"`, text `t(text)`, hides after 2.6 s. |
| `confirmDialog({title, body, confirmText, typeToConfirm})` | Modal, focus trapped, Esc cancels; `typeToConfirm: 'DELETE'` enables confirm only when the input equals it (DP §7.5, used by M6). |
| `syncChip(status)` | See §6.10; `role="status"`; button when state is `token`. |
| Buttons, inputs, selects, segmented control, chips, pills, cards, hero card, KPI tiles, progress bars, tables, language menu, step indicator, empty state | Markup and classes as in the mockup; inputs ≥ 16 px; targets ≥ 44 px; every input has a `<label>`; visible `:focus-visible` ring. |

## 9. PWA, CSP, hosting (DP §11–§13, ADR-020)

### 9.1 `sw.js`
```text
CACHE = 'paisaflow-' + APP_VERSION
install:  precache index.html, src/**, assets/**, fonts/**, icons/**, vendor libs, manifest; skipWaiting()
activate: delete caches whose name != CACHE; clients.claim()
fetch:
  if url.origin != self.origin: return (network only – Google APIs, GIS, tokens are never cached)
  if request.mode == 'navigate': respond cache 'index.html' then network fallback
  else cache first, then network (and put same-origin GET 200 responses into CACHE)
```

### 9.2 Content Security Policy (host header; same value in a `<meta>` fallback)
```text
default-src 'self';
script-src 'self' https://accounts.google.com/gsi/client;
connect-src 'self' https://www.googleapis.com https://oauth2.googleapis.com https://accounts.google.com/gsi/;
frame-src https://accounts.google.com;
img-src 'self' data: https://*.googleusercontent.com;
style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style;
font-src 'self';
object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
```
`frame-ancestors` only works as an HTTP header. No inline `<script>`; all JavaScript in files. Chart.js 4.4.1, jsPDF 4.2.1, jspdf-autotable 5.0.9 and ExcelJS 4.4.0 are npm dependencies bundled same-origin by Vite (no CDN, ADR-024). The Google client id is public; there is no client secret or API key in the repo (DP §11).

### 9.3 Android
`manifest.webmanifest` per HLD §7; `.well-known/assetlinks.json`:
```json
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "namespace": "android_app", "package_name": "<package id>",
               "sha256_cert_fingerprints": ["<Play App Signing SHA-256>"] } }]
```

## 10. Error handling summary

- Every Drive or token failure leaves local data and the outbox untouched; only the chip changes.
- A failed `applyMerged` transaction aborts the whole file; nothing is uploaded for that file in that run.
- `merge` never removes a record because it is missing on one side (only `purge` removes, and only old tombstones of random ids).
- Corrupt `localStorage['paisaflow-boot']` → defaults (signed out); IndexedDB data is untouched and returns after sign-in.
- Service worker registration failure → the app still runs online.

## 11. Worked example (two devices, offline)

Phone P (`deviceId` `d-aa`) and laptop L (`d-bb`) both synced at 09:00; entry `e-1` "Lunch ₹200" exists on both.

1. 10:00 P offline: edits `e-1` to ₹250 → `updatedAt` 10:00:00.000, `d-aa`; adds `e-2`.
2. 10:05 L online: deletes `e-1` → tombstone `updatedAt` 10:05, `d-bb`; uploads. Drive: `e-1` deleted.
3. 10:30 P online (`online` event): downloads; `e-1`: P 10:00 vs remote 10:05 → tombstone wins; `e-2` only local → kept. `canon` differs → PATCH. P shows `e-2` only; chip "Saved to Google Drive · just now".
4. L next 5-minute pull: gets `e-2`; `e-1` stays deleted. Both devices equal (order independent).
5. If P's clock were 20 min slow, P's step-1 edit would get `max(Date.now(), lastSeen + 1)`; `lastSeen` was raised to L's 09:00 records at P's last sync, so P never stamps below what it has already seen.
