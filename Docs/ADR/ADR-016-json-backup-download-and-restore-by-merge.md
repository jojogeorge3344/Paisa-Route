# ADR-016: JSON backup download and restore by merge

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M6 Settings (S11 Preferences, Backup card) |
| Sources | DP §5.1–§5.5, §6.3, §6.6, §8 (Backup card), §13.2, R3; FRD §8.2 (file name rule); ADR-001, ADR-002 |

## Context

- DP §8 adds a **Backup card** to S11: Google account, last backup time, number of entries, **Back up now**, **Download a copy (JSON)** and **Restore from file**, which merges with the rule in DP §6.3.
- DP R3: a user who deletes the Drive app data and also loses the phone loses everything. A file the user keeps is the only protection.
- Data is split into `meta` and one entries file per year (DP §5.1). Older years are downloaded only on demand (DP §6.4), so IndexedDB may not hold every year.
- A restore file comes from outside the app, so it must be treated as untrusted input.

## Decision

1. **Back up now** calls `sync.now({ interactive: true })` (M7). The tap counts as the user gesture, so an expired token can be renewed with a popup. The result is shown with the DP §6.6 status texts.
2. **Download a copy (JSON)** first calls `sync.ensureYears(local.knownYears())` (M7) to fetch any year files that are not cached. If that fails (offline), the export carries on with the local data and says so. The file is one JSON document:
   `{ app: "PaisaFlow", kind: "backup", schema: 1, exportedAt, sub, email, meta, entries: [...] }`. `meta` has the DP §5.3 shape and `entries` lists every entry of every year, tombstones included.
   The file name follows FRD §8.2: `PaisaFlow backup YYYY-MM-DD.json`.
3. **Restore from file** runs these steps:
   1. Parse the file and check the envelope (`app`, `kind`, `schema` = 1, arrays present). If the check fails, reject the whole file.
   2. If `sub` differs from the signed-in account, reject the file, so that another person's profile never overwrites yours.
   3. Check each record: it needs a string `id` and a finite numeric `updatedAt`, and live entries also need a valid `date`, an integer `amount` > 0 and a `catId`. Records that fail are skipped and counted.
   4. Ask the user to confirm.
   5. Merge the file into the local data record by record with the same `merge()` that sync uses (DP §6.3). This covers profile, prefs, types, categories, fixed, budgets and entries.
   6. Save the result locally with M7 `local.applyMerged` (no restamp) and `local.queue` `paisaflow-meta.json` plus every year file that has a changed entry in the outbox.
4. **Restore is a merge, not a rollback.** If a record was changed or deleted after the backup was made, the newer version stays. The file only adds what is missing and replaces what is older.

## Consequences

- Restoring the same file twice changes nothing the second time, and restoring on two devices gives the same result. The merge is idempotent and does not depend on order.
- A user cannot use a restore to undo a recent mistake, because newer edits and tombstones win. The card help text says "adds back anything missing".
- A tombstone in the file still deletes an older live record. This follows DP §6.3.
- Exports made offline can miss years that were never downloaded. The toast says so (OP-M6-9).
- The file is plain JSON on the user's device. It holds personal financial data, and the user is responsible for keeping it safe (noted on the privacy page).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Restore by replacing all local data with the file | Can wipe newer changes from other devices, and the next sync would merge them back anyway. Contradicts DP §8 ("merges it with the rule in 6.3"). |
| Accept a backup from another Google account | Its newer `profile` would overwrite the current user's name, phone and income. Cross-account import is not a requirement. |
| Export only the local IndexedDB | Silently misses older years that were never downloaded (DP §6.4). It is used only as the offline fallback. |
| Export one file per year, the same as the Drive layout | Harder for the user to keep and restore. One file is simpler. |
| Encrypted or password-protected backup | Not requested. It adds key management with no server. |
