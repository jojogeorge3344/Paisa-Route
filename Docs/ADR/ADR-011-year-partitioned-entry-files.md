# ADR-011: Year-partitioned entry files paisaflow-entries-YYYY.json

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M4 Financial Tracker (with M7 sync, M5 reports) |
| Sources | DP §5.1, §5.2, §5.4, §5.5, §5.6, §6.4; FRD §7.2; NFR-01; Design/PaisaFlow-mockup.html (`entryForm` submit) |

## Context

- Entries are the only data that grows every day: about 730–3,000 a year (DP §5.6). Sync downloads, merges and uploads a whole file each time (DP §6.2), so one ever-growing file would get slower every year.
- Only the current year changes often; older years are read by Reports only (DP §6.4).
- The local store `entries` is keyed by `id` (DP §5.5), so one id can hold only one row on the device.
- A user can edit an entry's date to any date (FRD §7.2), including a date in another year.

## Decision

1. Entries are stored in Drive as `paisaflow-entries-YYYY.json` = `{ schema: 1, year, entries[] }`; an entry belongs to the file of the year of its `date`. Tombstones keep their `date`, so they stay in the file of the year they were in.
2. Every `putEntry` / `deleteEntry` / `insertIfAbsent` in `store/local.ts` queues the file of the record's year in the outbox; sync pushes only queued files.
3. Sync pulls `meta` + the current year on open, plus the previous year in January; older years are fetched on demand (DP §6.4).
4. **Moving an entry to another year:** write it as a **new record with a new id** in the new year's file, and tombstone the old id (`deleted: true`, old date) in the old year's file (DP §5.4). The new record is written first, then the tombstone, so a crash leaves a duplicate instead of a lost entry. Moving within the same year keeps the id.

## Consequences

- Each sync moves at most one or two small files (≤ ~600 KB); NFR-01 holds over years.
- An id is never live in two files, so the per-file merge (ADR-018) never has to reconcile one id across files, and the IndexedDB key stays unique.
- A moved entry gets a new id; any link by entry id (none today) would break. An auto-posted fixed entry moved to another year loses its deterministic id but keeps `fixedId`, and its tombstone still blocks re-posting (ADR-012).
- A new device sees older years' data (including old open loans) only after those files are fetched (OP-M4-10).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| One `paisaflow-entries.json` for all time | Every sync transfers the whole history; slower each year. |
| One file per month | 12× more Drive files and calls; the year matches report and pull rules (DP §6.4). |
| Keep the same id when moving years (tombstone and live copy share the id) | The `entries` store holds one row per id, and the two files would carry conflicting versions of the same id. |
| Move the record without a tombstone | Another device's old-year file would keep the live copy, so the entry would come back. |
