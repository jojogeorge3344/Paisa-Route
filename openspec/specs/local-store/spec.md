# local-store Specification

## Purpose

Keeps every user's data on the device in one database per Google account, so the app opens and works without network, and every change is stamped and queued for Drive sync.

## Requirements

### Requirement: Boot pointer
The device SHALL keep `localStorage['paisaflow-boot']` holding only `{sub, lang, theme}`. A missing or corrupt value SHALL read as `{sub: null, lang: 'en', theme: 'auto'}`. Sign out SHALL set `sub` to null and keep `lang` and `theme`. (AUTH-04, WF-07, ADR-007, OP-M7-12; Review Focus 5; QA TC-M7-N07)

#### Scenario: Corrupt boot value
- **WHEN** `paisaflow-boot` holds `{`
- **THEN** the boot pointer reads `{sub: null, lang: 'en', theme: 'auto'}` and boot does not crash

#### Scenario: Sign out keeps preferences
- **WHEN** the boot pointer is `{sub:'1', lang:'de', theme:'dark'}` and the sub is cleared
- **THEN** it becomes `{sub: null, lang:'de', theme:'dark'}` and the account database is kept

### Requirement: One database per account
The app SHALL open IndexedDB `paisaflow-<sub>` (version 1, stores `meta`, `entries` with a `date` index, `outbox`, `device`). Data of one account SHALL never be visible to another. The first open SHALL create a device id matching `d-` plus 8 hex characters. (DP §5.5, ADR-007; TC-M7-035; QA TC-M7-N07)

#### Scenario: Accounts are isolated (TC-M7-035 / TC-M7-N07)
- **WHEN** account A saves an entry and the app then opens account B
- **THEN** databases `paisaflow-A` and `paisaflow-B` both exist and B sees none of A's data

#### Scenario: Device id created
- **WHEN** a database is opened for the first time
- **THEN** the device record has an id matching `/^d-[0-9a-f]{8}$/`

### Requirement: Database deletion and versionchange
When another connection deletes or upgrades the database, the open connection SHALL close and emit `versionchange`. Deleting the database SHALL resolve within 3 s even while another connection blocks it. (M6 OP-M6-16, ADR-017; TC-M7-039, TC-M7-040)

#### Scenario: Other tab deletes the database (TC-M7-039)
- **WHEN** another connection deletes `paisaflow-<sub>`
- **THEN** this connection closes and `versionchange` is emitted

#### Scenario: Blocked delete (TC-M7-040)
- **WHEN** the database is destroyed while a blocking connection is open
- **THEN** the destroy call resolves in at most 3 s

### Requirement: Monotonic stamp
Every user write SHALL stamp the record with `updatedAt = max(now, lastSeen + 1)`, the own `deviceId`, and `deleted` defaulting to false, and SHALL persist `lastSeen` in the same transaction. Profile and prefs SHALL carry `deviceId` too. (DP §5.2, §6.7, ADR-018, OP-M7-3; TC-M7-009, TC-M7-010)

#### Scenario: Clock behind lastSeen (TC-M7-009)
- **WHEN** `lastSeen` is 2000, the clock reads 1500 and two writes happen
- **THEN** the records get `updatedAt` 2001 and 2002, and `lastSeen` 2002 survives a reopen

#### Scenario: Clock ahead (TC-M7-010)
- **WHEN** `lastSeen` is 1000 and the clock reads 5000
- **THEN** the record gets `updatedAt` 5000 and the own `deviceId`

### Requirement: Write path and outbox
Each write SHALL run stamp, one readwrite transaction (data, device, outbox), memory copy update, queue of the file name, then emit `change`. Queuing a file twice SHALL leave one outbox row with a higher `seq`. (L4, DP §6.2; TC-M7-026)

#### Scenario: Queue twice (TC-M7-026)
- **WHEN** the same file is queued twice
- **THEN** the outbox holds one row for it and its `seq` increased

### Requirement: Tombstone deletes
Deleting an entry SHALL write a tombstone (`deleted: true`) and never remove the row. Reading an entry by id SHALL return tombstones; year and range reads SHALL exclude them. (TRK-04 Adapted; TC-M7-004, TC-M7-005, TC-M7-023)

#### Scenario: Tombstone visible by id only (TC-M7-023)
- **WHEN** entry `e-1` in 2026 is deleted
- **THEN** reading `e-1` returns the tombstone and the 2026 entry list excludes it

### Requirement: Move entry across years
Moving an entry SHALL tombstone the old id and write the new record under its own new id in one transaction, queuing both year files. (OP-M7-2, ADR-011; TC-M7-025)

#### Scenario: Move from 2026 to 2027 (TC-M7-025)
- **WHEN** `e-5` dated 2026-12-31 is moved to 2027-01-02 with a new id
- **THEN** `e-5` is a tombstone, the new id is live in 2027, and both `paisaflow-entries-2026.json` and `paisaflow-entries-2027.json` are queued

### Requirement: Insert if absent
Insert-if-absent SHALL return false when a live record or a tombstone with that id exists, and otherwise SHALL store the record as given without stamping and without changing `lastSeen`. (ADR-012; TC-M7-020, TC-M7-021, TC-M7-022, TC-M7-024)

#### Scenario: Empty store (TC-M7-020)
- **WHEN** `e-fix-f-1-2026-12` with `updatedAt` 0 is inserted into an empty store
- **THEN** it returns true, `updatedAt` stays 0, entries-2026 is queued and `lastSeen` is unchanged

#### Scenario: Live record exists (TC-M7-021)
- **WHEN** a live record with that id exists
- **THEN** it returns false, the record is unchanged and nothing is queued

#### Scenario: Tombstone exists (TC-M7-022)
- **WHEN** a tombstone with that id exists
- **THEN** it returns false

### Requirement: Read API for reports
The store SHALL provide live entries between two dates (inclusive, sorted by date then id), the known years, and a data version that rises only when stored data actually changes. (M5 contract; TC-M7-036, TC-M7-037, TC-M7-038)

#### Scenario: Range read (TC-M7-036)
- **WHEN** entries between 2026-12-01 and 2026-12-31 are read
- **THEN** only the live December entries are returned, inclusive of both ends, sorted

#### Scenario: Known years (TC-M7-037)
- **WHEN** entries exist in 2023, 2025 and 2026
- **THEN** known years are `[2023, 2025, 2026]`

#### Scenario: Data version (TC-M7-038)
- **WHEN** a put, a refused insert, a winning merge and a no-op merge happen in turn
- **THEN** the version rises by 1, stays, rises by 1, stays

### Requirement: Apply merged file
Applying a merged file SHALL write only records that win against the stored record, without restamping or queuing, and SHALL raise `lastSeen` to the largest `updatedAt` seen. Clearing the outbox SHALL delete a row only if its `seq` is unchanged since sync start. (DP §8, ADR-016, DP §6.2; TC-M7-011, TC-M7-027, TC-M7-028, TC-M7-041)

#### Scenario: lastSeen raised (TC-M7-011)
- **WHEN** a merged record with `updatedAt` 9000 is applied and the clock reads 4000
- **THEN** the next stamp is 9001

#### Scenario: Older incoming loses (TC-M7-028)
- **WHEN** an incoming record with 7000 meets a local 8000
- **THEN** the local record is kept

#### Scenario: Meta applied then queued (TC-M7-041)
- **WHEN** a merged meta file is applied and then queued
- **THEN** stored records keep `updatedAt` 5000 and `deviceId` `d-x`, and the outbox holds `paisaflow-meta.json`

#### Scenario: Edit during sync (TC-M7-027)
- **WHEN** the outbox `seq` moves from 3 to 4 while a file syncs
- **THEN** the outbox row is kept after the sync

### Requirement: Shared constants
Constants SHALL exist only in the config module: `META_FILE` `paisaflow-meta.json`, `entriesFile(y)` `paisaflow-entries-<y>.json`, `SCHEMA` 1, `DEBOUNCE_MS` 3000, `PULL_MS` 300000, `BACKOFF_MS` [5000, 30000, 120000, 600000], `TOMBSTONE_TTL_MS` 90 days, and `SEED_IDS` with the 21 seed ids of M6-LLD §2.2. (Overall LLD §8; TC-M7-042 partial)

#### Scenario: File names
- **WHEN** the entries file for 2026 is named and parsed
- **THEN** the name is `paisaflow-entries-2026.json`, parsing it yields 2026, and parsing `paisaflow-meta.json` yields null

#### Scenario: Seed ids (TC-M7-042 partial)
- **WHEN** `SEED_IDS` is read
- **THEN** it holds exactly the 21 ids `t-exp`…`t-sav` and `c-rent`…`c-borrowed`

### Requirement: Atomic meta and entries write
The store SHALL write a set of meta records and a set of entries together in one transaction: every record stamped, meta and each touched year file queued for upload, and one change event. If the write fails, neither the meta records nor the entries SHALL change. (M6-LLD §5.2, §6, ADR-015 point 6, D-04; TC-M6-012, TC-M6-013)

#### Scenario: Category save with its entries
- **WHEN** a category and two of its entries are written together
- **THEN** all three are stored and stamped, and meta and the entries' year file are queued

#### Scenario: Failed write changes nothing
- **WHEN** the transaction fails
- **THEN** meta and entries are unchanged and the caller gets the error
