# M7 Platform, Storage & Sync — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M7 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `store/sync.js` pure functions (`merge`, `mergeOne`, `purge`, `mergeFile`, `canon`, `chipText`), `store/local.js` against `fake-indexeddb`, `i18n/translate.js` and `ui/components.js` with in-memory data and a fixed clock (no network). Integration tests use a fake `store/local.js` or `fake-indexeddb`, a **mock Drive** (in-memory `appDataFolder` behind the five DP §6.5 URLs that can inject 401, 403 reasons, 404, 429, 500 and network errors) and a fake `auth/google.js` (DP §15.2). Manual tests run on real devices (DP §15.3).

Notation: `r(id, t, dev, del)` = record with `updatedAt = t`, `deviceId = dev`, `deleted = del` (default false).

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M7-001 | DP §6.3 rule 1 | local `[r(a,1,d1)]`, remote `[r(b,1,d2)]` | merge = `[a, b]` (union, sorted by id) |
| TC-M7-002 | DP §6.3 rule 2 | local `r(a,5,d1)` amount 250, remote `r(a,7,d2)` amount 300 | result amount 300 (larger `updatedAt`) |
| TC-M7-003 | DP §6.3 tie-break | local `r(a,5,"d-aa")`, remote `r(a,5,"d-bb")` | `d-bb` record wins; same result with sides swapped |
| TC-M7-004 | DP §6.3 rule 3 | local live `r(a,5)`, remote tombstone `r(a,9,del)` | tombstone kept (beats older live) |
| TC-M7-005 | DP §6.3 rule 3 | local tombstone `r(a,5,del)`, remote live `r(a,9)` | live record kept (newer edit beats tombstone) |
| TC-M7-006 | DP §6.3 order independence | Random lists A, B, C (100 cases, shared ids, ties) | `canon(merge(merge(A,B),C)) = canon(merge(merge(C,A),B)) = canon(merge(B,A)…)` for all permutations |
| TC-M7-007 | DP §6.3 single records | meta local `prefs {lang:'ml', updatedAt:10}`, remote `prefs {lang:'de', updatedAt:12}` | merged prefs lang `de`; profile merged the same way |
| TC-M7-008 | OP-M7-3 | profile without `deviceId` on both sides, equal `updatedAt` | No error; deterministic result (missing compares as `""`) |
| TC-M7-009 | DP §6.7 clock | `device.lastSeen = 2000`, `Date.now() = 1500` (slow clock) | `stamp()` gives `updatedAt = 2001`; next stamp 2002; `lastSeen` persisted |
| TC-M7-010 | DP §6.7 clock | `lastSeen = 1000`, `Date.now() = 5000` | `updatedAt = 5000`; `deviceId` = this device's id |
| TC-M7-011 | DP §6.7 | `applyMerged` with a remote record `updatedAt = 9000`, then `stamp()` at `Date.now() = 4000` | `updatedAt = 9001` (lastSeen raised by merge) |
| TC-M7-012 | DP §5.2 purge | now = T; tombstone `updatedAt = T − 90 d − 1 ms` | purged |
| TC-M7-013 | DP §5.2 purge boundary | tombstone `updatedAt = T − 90 d` exactly, and one at `T − 89 d` | both kept (never purged earlier than 90 days) |
| TC-M7-014 | R-M7-2 | Tombstones older than 90 days with ids `c-food`, `b-2026-01`, `e-fix-f-1-2026-01`; and a live record older than 90 days | all kept (deterministic ids and live records are never purged) |
| TC-M7-015 | FRD §10.3 | `canon({b:1,a:{d:2,c:3}})` vs `canon({a:{c:3,d:2},b:1})` | equal strings |
| TC-M7-016 | OP-M7-4 | `mergeFile(local, {schema: 2, …})` | throws `SchemaError` |
| TC-M7-017 | DP §6.6 | `chipText` for each state; saved with `lastOk = now − 120 s` | "Saved to Google Drive · 2 min ago", "Saving…", "Offline: changes saved on this phone", "Tap to back up to Google Drive", "Backup failed, retrying", "Your Google Drive is full; backup paused" (exact) |
| TC-M7-018 | OP-M7-7 | `relTime` for 30 s, 59 min, 3 h, 2 days | "just now", "59 min ago", "3 h ago", date label |
| TC-M7-019 | DP §6.6 back-off | Five consecutive transient failures | delays 5 s, 30 s, 2 min, 10 min, 10 min; success resets to 5 s |
| TC-M7-020 | M4 dependency | Empty store; `insertIfAbsent(e-fix-f-1-2026-12, updatedAt 0)` | returns true; stored with `updatedAt = 0` (not restamped); `entries-2026` queued; `lastSeen` unchanged |
| TC-M7-021 | M4 dependency | Live record `e-fix-f-1-2026-12` exists (user-edited, `updatedAt` 5000) | `insertIfAbsent` returns false; stored record unchanged; nothing queued |
| TC-M7-022 | M4 dependency | Tombstone `e-fix-f-1-2026-12` exists | `insertIfAbsent` returns false (tombstone counts as present; not re-created) |
| TC-M7-023 | M4 dependency | Tombstone `e-7` stored | `getEntry('e-7')` returns it with `deleted: true`; `entriesInYear(2026)` excludes it |
| TC-M7-024 | ADR-018 | Auto-post `r(e-fix-…, 0, d1)` on device A, user edit `r(e-fix-…, 5000, d2)` on B | merge keeps B's edit |
| TC-M7-025 | OP-M7-2 | `moveEntry` of `e-5` dated 2026-12-31 to 2027-01-02 | `e-5` tombstone dated 2026-12-31; new live record dated 2027-01-02 under the id given in `newRec` (≠ `e-5`), in the same transaction; both year files queued |
| TC-M7-026 | DP §6.2 | `queue(file)` twice for same file | one outbox row, `seq` increased |
| TC-M7-027 | Race | `syncFile` started (seq0 = 3); user edit queues the same file (seq 4) before it ends | outbox row kept after sync; file synced again in the same run |
| TC-M7-028 | Race | Local record edited (`updatedAt` 8000) between snapshot and `applyMerged` carrying the older version 7000 | stored record keeps 8000 |
| TC-M7-029 | Main guard | no boot `sub` and no in-memory user → any route; boot `sub` + `onboardingStep` details; step income; done + `#login`; done + unknown hash; done + `#settings/details`; no boot `sub` but `auth.authState().user` set (new user on S2) + `#welcome` | `#login`; `#welcome`; `#welcome/income`; `#dashboard`; `#dashboard`; `#settings/details`; `#welcome` |
| TC-M7-030 | ADR-019 | lang `de`, key present; key missing | translated text; English text returned |
| TC-M7-031 | ADR-019 | `t("Welcome to PaisaFlow, {name}!", {name: "Akhil"})` in `ml` | translated sentence with "Akhil" unchanged |
| TC-M7-032 | FRD §9.6 | `translateDOM` on `<span data-nt>akhil@gmail.com</span><span data-nt>+91</span><b>PaisaFlow</b>` and a note "Food" inside `data-nt` | none of them changed |
| TC-M7-033 | LNG-02 | `names()` and `ymLabel('2026-12')` for `de`, `ta` | month / weekday names from `Intl.DateTimeFormat` with `de-DE` / `ta-IN` ("Dezember 2026" for de) |
| TC-M7-034 | ADR-020 | `esc('<img src=x onerror=alert(1)>"\'&')` | `&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;` |
| TC-M7-035 | DP §5.5 | `open('A')` then `open('B')` with `fake-indexeddb` | databases `paisaflow-A` and `paisaflow-B`; data of A not visible in B |
| TC-M7-036 | M5 contract | Entries 2026-11-30, 2026-12-01, 2026-12-31 (live), 2026-12-15 (tombstone) | `entriesBetween('2026-12-01','2026-12-31')` returns the two live December entries, sorted by date; boundaries inclusive |
| TC-M7-037 | M5 contract | Local entries in 2026; `device.fileIds` has entries files 2023 and 2025; today 2026-12-13 | `knownYears()` = `[2023, 2025, 2026]` |
| TC-M7-038 | M5 contract | `dataVersion()` = v; `putEntry`; `insertIfAbsent` returning false; `applyMerged` writing one record; `applyMerged` writing none | v+1 after put; unchanged after the false insert; +1 after the writing merge; unchanged after the no-op merge |
| TC-M7-039 | M6 OP-M6-16 | `open('A')` in tab 1 with sync started; tab 2 calls `destroy('A')` | tab 1 gets `versionchange`: connection closed, `on('versionchange')` emitted, `sync.stop()` called (no timers left); tab 2's delete is not blocked |
| TC-M7-040 | ADR-017 | `destroy('A')` while another connection ignores `versionchange` (`onblocked`) | resolves after ≤ 3 s; database deleted once the other connection closes |
| TC-M7-041 | DP §8, M6 Restore | `applyMerged(META_FILE, file)` with a category `updatedAt` 5000 from device `d-x`, then `queue(META_FILE)` | stored record keeps `updatedAt` 5000 and `deviceId` `d-x` (no restamp); outbox has `paisaflow-meta.json` |
| TC-M7-042 | ADR-015, R-M7-2 | Compare `config.SEED_IDS` with the ids of M6 `SEED_TYPES` and `SEED_CATEGORIES` | identical sets (21 ids) |
| TC-M7-043 | M6 Delete my data | `removeAll()` with a fake `drive.js`: `list` returns 4 files incl. one id not in `device.fileIds`; `remove` returns 404 for one | `remove` called for all 4; resolves; `device.fileIds` empty; a 500 from `remove` → rejects with `DriveError` |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M7-101 | DP §15.2 two devices | Devices A and B synced; both offline; A edits `e-1`, adds `e-2`; B deletes `e-1` later; A syncs, then B, then A again | Drive and both devices: `e-1` deleted, `e-2` present; a deleted entry stays deleted |
| TC-M7-102 | DP §6.2 | Local change; wait 3 s | exactly one GET and one PATCH of `paisaflow-entries-2026.json`; outbox empty; chip "Saved to Google Drive · just now" |
| TC-M7-103 | FRD §10.3 | Pull where merged equals remote | GET only, no PATCH |
| TC-M7-104 | DP §6.5 | File missing in Drive | POST multipart with `parents: ["appDataFolder"]`; id cached in `device.fileIds` |
| TC-M7-105 | DP §6.7 | Cached id returns 404 (user deleted app data) | `list()` again, file created from the local copy |
| TC-M7-106 | Duplicates | Mock Drive has two `paisaflow-entries-2027.json` with different records | Both downloaded and merged; result written to the smaller id; other DELETEd |
| TC-M7-107 | DP §15.2 token | `ensureToken` silent returns null | no Drive call; chip "Tap to back up to Google Drive"; outbox kept; tap → `ensureToken({interactive:true})` → sync runs → chip saved |
| TC-M7-108 | DP §6.7 401 | Drive returns 401 once, silent renewal succeeds | call retried once and succeeds; user sees no prompt |
| TC-M7-109 | DP §6.7 403 | Drive returns 403 `insufficientPermissions` | chip "Tap to back up to Google Drive"; local data unchanged; no back-off loop |
| TC-M7-110 | DP §6.7 quota | PATCH returns 403 `storageQuotaExceeded` | chip "Your Google Drive is full; backup paused"; a new local entry still saves to IndexedDB and is queued |
| TC-M7-111 | DP §6.6 | PATCH returns 500 three times then 200 | chip "Backup failed, retrying"; retries at 5 s, 30 s, 2 min (fake timers); then saved |
| TC-M7-112 | DP §6.4 | Outbox not empty; fire `visibilitychange` (hidden) | push starts without waiting for the debounce |
| TC-M7-113 | DP §6.4 | Offline: add 3 entries (chip "Offline: changes saved on this phone"); fire `online` | outbox pushed; chip saved |
| TC-M7-114 | DP §6.4 | App open on 2027-01-10 | pulls meta, `entries-2027`, `entries-2026` |
| TC-M7-115 | DP §6.4 | 5-minute timer while visible; other device added an entry | entry appears; view re-rendered (not while an input has focus) |
| TC-M7-116 | DP §4.4, M4 | `restore()` on a new device; Drive has meta and entries 2024, 2025, 2026 incl. an open loan dated 2024 | all three year files downloaded; loan visible; `ensureYears([2024])` resolves without a network call |
| TC-M7-117 | DP §4.4 | `restore()` with no meta file in Drive | `{found:false}`; nothing uploaded |
| TC-M7-123 | DP §4.4, ADR-008 | `restore()` with mock Drive `list` failing (network, 500) or no token | rejects with `DriveError`; never resolves `{found:false}`; nothing written |
| TC-M7-118 | DP §6.4, M5 contract | Later app open, M5 calls `ensureYears([2023, 2022])`; Drive has 2023 only, not yet cached | one GET for `entries-2023`; 2022 skipped (unknown year); `dataVersion()` increased; second call makes no request |
| TC-M7-121 | M5 contract | Offline; M5 calls `ensureYears([2023])` not cached | resolves `{ok:false, missing:[2023], reason:'offline'}`; no request |
| TC-M7-119 | LNG-03 | Device A sets language `ta`; B syncs | B shows Tamil after its pull; toast "Language changed" only on A |
| TC-M7-120 | DP §8 Restore | M6 passes an exported JSON with older and newer records to `mergeFile` | newer records win; nothing removed |
| TC-M7-122 | M6 Delete my data | Mock Drive has meta, entries 2025, 2026 and an entries 2024 file id not cached on this device; 2025 DELETE returns 404 | `removeAll()` lists `appDataFolder` and DELETEs all four; resolves (404 = removed); `device.fileIds` empty. With a 500 on one DELETE it throws `DriveError` |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M7-201 | DP §15.3 | Airplane mode for a day; add entries; reconnect | Chip offline then saved; laptop with same account shows the entries within 5 min |
| TC-M7-202 | DP §15.3 | Two Google accounts on one phone; switch | Each account sees only its own data |
| TC-M7-203 | DP §12 | TWA build (internal testing) on Android | Opens without browser bar; Google sign-in works; works offline after first open |
| TC-M7-204 | LNG-01/02 | Switch through all 6 languages, then dark mode | Sidebar, forms, toasts, chip, month and weekday names change without reload; brand, emails, `+91` unchanged; contrast AA |
| TC-M7-205 | NFR-01 | Cold start on a mid-range Android phone on 4G, then with network off | First screen ≤ 3 s; app opens offline |
| TC-M7-206 | NFR-02/03 | 360 px width, keyboard only, screen reader | Drawer opens/closes with Esc; focus visible; chip changes announced |
| TC-M7-207 | ADR-020 | DevTools: check CSP header, Network tab, localStorage, cookies | No CDN requests; no token in storage or cookies; CSP violations: none |
| TC-M7-208 | NFR-07 | Enable reduced motion in the OS | No page or card animations |
