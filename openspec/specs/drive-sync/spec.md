# drive-sync Specification

## Purpose

Backs up and merges each account's data with its Google Drive `appDataFolder` so devices converge without losing edits, and reports the backup state to the user.

## Requirements

### Requirement: Record-level last-writer-wins merge
Merge SHALL take the union by id; for the same id the larger `updatedAt` wins and a tie goes to the larger `deviceId` (missing compares as `""`). A tombstone is an ordinary record. The result SHALL be independent of order and sorted by id. Records without a string `id` SHALL be dropped. (DP §6.3, ADR-018, OP-M7-3; TC-M7-001–008, TC-M7-024; QA TC-M7-P03)

#### Scenario: Union (TC-M7-001)
- **WHEN** local has `a` and remote has `b`
- **THEN** the merged list is `[a, b]`

#### Scenario: Newer wins (TC-M7-002, TC-M7-004, TC-M7-005, TC-M7-024)
- **WHEN** the same id has `updatedAt` 300 on one side and less on the other, whether live or tombstone
- **THEN** the record with 300 wins; an auto-posted entry with `updatedAt` 0 loses to an edit at 5000

#### Scenario: Tie broken by device id (TC-M7-003)
- **WHEN** both records have the same `updatedAt` with devices `d-aa` and `d-bb`
- **THEN** `d-bb` wins in both argument orders

#### Scenario: Order independent (TC-M7-006)
- **WHEN** 100 random cases are merged in every permutation
- **THEN** all results are canonically equal

#### Scenario: Prefs merge (TC-M7-007, TC-M7-008)
- **WHEN** prefs `lang` `de` at 12 meets `lang` `ml` at 10, or a record lacks `deviceId`
- **THEN** `de` wins, and a missing `deviceId` merges as `""` without error

#### Scenario: Restore from file (TC-M7-120)
- **WHEN** a restored file is merged with local data
- **THEN** the newer record wins per id and no record is removed

#### Scenario: Invalid remote records dropped
- **WHEN** the remote list holds `{amount: 1}`, `null` and `{id: 5}`
- **THEN** none of them appear in the merged list

### Requirement: Tombstone purge
Merge SHALL remove tombstones strictly older than 90 days, except ids in `SEED_IDS`, `b-*` and `e-fix-*`. Live records are never purged. (DP §5.2, R-M7-2, ADR-012, ADR-015; TC-M7-012, TC-M7-013, TC-M7-014)

#### Scenario: Old tombstone purged (TC-M7-012)
- **WHEN** a random-id tombstone is 90 days and 1 ms old
- **THEN** it is removed

#### Scenario: Boundary kept (TC-M7-013)
- **WHEN** tombstones are exactly 90 days or 89 days old
- **THEN** they are kept

#### Scenario: Deterministic ids kept (TC-M7-014)
- **WHEN** old tombstones `c-food`, `b-2026-01`, `e-fix-f-1-2026-01` and an old live record exist
- **THEN** all are kept

### Requirement: Schema guard and canonical compare
A remote file with `schema` greater than `SCHEMA` SHALL raise a schema error and SHALL NOT be uploaded (chip `failed`). A file SHALL be uploaded only when the canonical form of the merged file differs from the remote, ignoring the `sync` field. (OP-M7-4, FRD §10.3; TC-M7-015, TC-M7-016, TC-M7-103)

#### Scenario: Canonical equality (TC-M7-015)
- **WHEN** `{b:1,a:{d:2,c:3}}` and `{a:{c:3,d:2},b:1}` are compared
- **THEN** their canonical forms are equal

#### Scenario: Newer schema (TC-M7-016)
- **WHEN** the remote file has `schema` 2
- **THEN** merging raises a schema error, no PATCH is sent and the chip shows failed

#### Scenario: Identical data not re-sent (TC-M7-103)
- **WHEN** the merged file equals the remote
- **THEN** the sync sends only the GET

### Requirement: File sync
Syncing a file SHALL: stop with state `offline` when offline or `token` without a token; resolve ids; download and fold duplicates; merge; apply locally; create (multipart into `appDataFolder`) or update; delete duplicates; clear the outbox; record `lastSync`. An empty local meta SHALL never be uploaded. (DP §6.2, §6.5, ADR-008; TC-M7-104–106; QA TC-M7-N05; Review Focus 2, 4)

#### Scenario: Missing file created (TC-M7-104)
- **WHEN** the file does not exist in Drive
- **THEN** it is POSTed with parents `["appDataFolder"]` and its id is stored in the device file ids

#### Scenario: App data deleted in Drive (TC-M7-105 / TC-M7-N05)
- **WHEN** the cached file id returns 404
- **THEN** the file list is re-read and the file is created from the local copy with no data lost

#### Scenario: Duplicate files (TC-M7-106)
- **WHEN** two `paisaflow-entries-2027.json` files exist
- **THEN** they are merged, the smaller id is PATCHed and the other is DELETEd

#### Scenario: Meta before onboarding
- **WHEN** local meta is null
- **THEN** `paisaflow-meta.json` is not uploaded

#### Scenario: Local apply fails
- **WHEN** applying the merged file locally fails
- **THEN** nothing is uploaded and the outbox row is kept

#### Scenario: Two devices converge (TC-M7-101 / TC-M7-P03)
- **WHEN** device A edits `e-1` and adds `e-2`, device B later deletes `e-1`, and both sync
- **THEN** both devices show `e-1` deleted and `e-2` present

### Requirement: Drive error mapping
Network errors, 429, 5xx, rate limits, schema errors and invalid JSON SHALL give state `failed` with back-off; a corrupt download SHALL never be treated as an empty remote. 401 SHALL invalidate the token and retry once silently, then give `token`. 403 insufficient permissions SHALL give `token` with no retry. 403 quota SHALL give `quota` with no loop. Local data and the outbox SHALL stay untouched. (DP §6.6, §6.7, OP-M7-5; TC-M7-107–110; QA TC-M7-N02, N03, N04; Review Focus 1, 3)

#### Scenario: Token unavailable (TC-M7-107 / TC-M7-N03)
- **WHEN** silent token renewal fails
- **THEN** no Drive call is made, the chip reads "Tap to back up to Google Drive", the outbox is kept, and tapping it renews the token and syncs to saved

#### Scenario: 401 once (TC-M7-108)
- **WHEN** Drive returns 401 once
- **THEN** the token is invalidated and one silent retry succeeds

#### Scenario: Permission removed (TC-M7-109 / TC-M7-N04)
- **WHEN** Drive returns 403 `insufficientPermissions`
- **THEN** the chip reads "Tap to back up to Google Drive", local data is unchanged and no retry timer is set

#### Scenario: Drive full (TC-M7-110 / TC-M7-N02)
- **WHEN** Drive returns 403 `storageQuotaExceeded`
- **THEN** the chip reads "Your Google Drive is full; backup paused" and a new entry is still saved and queued locally

#### Scenario: Corrupt download
- **WHEN** a download body is `{"sch`
- **THEN** the state is failed, no POST or PATCH is sent and the outbox is kept

### Requirement: Back-off
After a failure the next retry SHALL wait `BACKOFF_MS[min(attempt, 3)]`: 5 s, 30 s, 2 min, 10 min, then 10 min. The attempt count SHALL reset on success, `online`, app open and a manual sync. (DP §6.6, OP-M7-6; TC-M7-019, TC-M7-111; QA TC-M7-N01)

#### Scenario: Delays (TC-M7-019)
- **WHEN** five failures happen in a row and then a success
- **THEN** the delays are 5 s, 30 s, 2 min, 10 min, 10 min and the success resets the count

#### Scenario: Server errors then recovery (TC-M7-111 / TC-M7-N01)
- **WHEN** PATCH returns 500 three times then 200
- **THEN** the chip reads "Backup failed, retrying", retries run at 5 s, 30 s and 2 min, then the state is saved

### Requirement: Sync triggers
Start SHALL pull meta and the current year (plus the previous year in January). A change SHALL push after a 3 s debounce; hiding the page SHALL push at once; showing it SHALL pull if the last pull is older than 5 min; `online` SHALL push; a 5-min interval SHALL pull. Runs SHALL be single-flight, files one at a time, one token per run. Stop SHALL remove every listener and timer. (DP §6.4, OP-M7-8, OP-M7-13; TC-M7-102, TC-M7-112–115; QA TC-M7-P01, P02, P04)

#### Scenario: Change reaches Drive (TC-M7-102 / TC-M7-P01)
- **WHEN** an entry is added online and 3 s pass
- **THEN** one GET and one PATCH of entries-2026 are sent and the chip reads "Saved to Google Drive · just now"

#### Scenario: Hidden page (TC-M7-112)
- **WHEN** the page becomes hidden with pending changes
- **THEN** they are pushed without waiting for the debounce

#### Scenario: Offline then online (TC-M7-113 / TC-M7-P02)
- **WHEN** 3 entries are added offline and the device goes online
- **THEN** the chip reads "Offline: changes saved on this phone" and then saved

#### Scenario: January start (TC-M7-114)
- **WHEN** sync starts on 2027-01-10
- **THEN** meta, entries-2027 and entries-2026 are pulled

#### Scenario: Other device's entry (TC-M7-115 / TC-M7-P04)
- **WHEN** another device adds an entry and the 5-min pull runs
- **THEN** the entry appears locally and `change` is emitted

#### Scenario: Stopped on versionchange (TC-M7-039)
- **WHEN** the database emits `versionchange`
- **THEN** sync stops and no timers remain

### Requirement: Restore on a new device
Restore SHALL return `{found:false}` only after a successful file list with no meta; otherwise it SHALL sync meta and every year file. It SHALL reject on token, list or meta failure without writing anything. (DP §4.4, ADR-008; TC-M7-116, TC-M7-117, TC-M7-123; QA TC-M7-P05, N06)

#### Scenario: Returning user (TC-M7-116 / TC-M7-P05)
- **WHEN** Drive has meta and files for 2024–2026 with an open 2024 loan
- **THEN** all years are downloaded, the 2024 loan is present and asking for 2024 later makes no request

#### Scenario: New user (TC-M7-117)
- **WHEN** the list succeeds and has no meta
- **THEN** restore returns `{found:false}` and nothing is uploaded

#### Scenario: List fails (TC-M7-123 / TC-M7-N06)
- **WHEN** the list fails with a network error, 500 or no token
- **THEN** restore rejects, nothing is written and the user is not treated as new

### Requirement: Ensure years
Ensuring years SHALL return `{ok, missing, reason}` and never throw; cached years SHALL make no request and years absent from Drive are skipped. (M5 contract; TC-M7-118, TC-M7-121)

#### Scenario: Old years fetched once (TC-M7-118)
- **WHEN** years 2023 and 2022 are requested and only 2023 exists in Drive
- **THEN** one GET is made, 2022 is skipped, the data version rises, and a repeat makes no request

#### Scenario: Offline (TC-M7-121)
- **WHEN** year 2023 is requested offline
- **THEN** the result is `{ok:false, missing:[2023], reason:'offline'}`

### Requirement: Remove all Drive data
Remove-all SHALL list the whole `appDataFolder` and delete every file, counting 404 as removed, and clear the cached file ids. Any other error SHALL reject. (ADR-017; TC-M7-043, TC-M7-122)

#### Scenario: Delete everything (TC-M7-043 / TC-M7-122)
- **WHEN** Drive holds 4 files, one not cached and one returning 404
- **THEN** all 4 are treated as removed and the file ids are empty; a 500 makes the call reject

### Requirement: Language preference syncs
The language SHALL be saved in `meta.prefs.lang` and synced through Drive; the "Language changed" toast SHALL show only on the device that changed it. (LNG-03 Adapted; TC-M7-119)

#### Scenario: Language follows the account (TC-M7-119)
- **WHEN** device A sets Tamil and device B pulls
- **THEN** B's prefs language is `ta` and only A shows the toast

### Requirement: Status chip text
The chip SHALL show exactly: saved "Saved to Google Drive · {relTime}" (or "Saved to Google Drive" with no successful sync and an empty outbox), saving "Saving…", offline "Offline: changes saved on this phone", token "Tap to back up to Google Drive", failed "Backup failed, retrying", quota "Your Google Drive is full; backup paused". It SHALL refresh every 60 s. (DP §6.6, OP-M7-7; TC-M7-017, TC-M7-018)

#### Scenario: Exact texts (TC-M7-017)
- **WHEN** the state is saved with the last success 2 min ago
- **THEN** the chip reads "Saved to Google Drive · 2 min ago"

### Requirement: Drive REST client
Only the sync layer SHALL call Drive, using five REST v3 calls (list, download, multipart create, media PATCH, DELETE) with a bearer token. Non-2xx SHALL raise a Drive error with status and reason; a network failure SHALL raise status 0 reason `network`; invalid JSON SHALL raise status 500. (DP §6.5, L3; TC-M7-104)

#### Scenario: List request
- **WHEN** files are listed with token `tok`
- **THEN** a GET goes to `…/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)` with `Authorization: Bearer tok`

#### Scenario: Network failure
- **WHEN** fetch throws a `TypeError`
- **THEN** a Drive error with status 0 and reason `network` is raised

### Requirement: Stop waits for the run in flight
Stopping sync SHALL return only after any sync run already in progress has settled (its errors ignored), and a stopped sync SHALL NOT start another pass for files still waiting, so no upload reaches Drive after stop returns. Callers that do not wait SHALL behave as before. (ADR-017 step 3, M6-LLD §4.5, D-04; TC-M6-019, TC-M6-114)

#### Scenario: Stop during an upload
- **WHEN** an upload is in progress and sync is stopped
- **THEN** stop resolves only after that upload settles, and no further upload starts

#### Scenario: Stop when idle
- **WHEN** no run is in progress and sync is stopped
- **THEN** stop resolves at once
