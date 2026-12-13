# ADR-018: Record-level last-write-wins merge with deviceId tie-break, tombstones and monotonic updatedAt

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M7 Platform, Storage & Sync (used by every module that writes data) |
| Sources | DP §5.2, §5.4, §6.1–§6.4, §6.7, §15.1, R6; FRD §10.3; Design/PaisaFlow-mockup.html (`canon`, `CLOUD.written`, `flush`) |

## Context

- There is no server (ADR-001); each device keeps a full local copy (ADR-002) and edits it offline.
- Two devices can change the same Drive file between syncs. Drive `PATCH` has no "only if unchanged" condition, so a plain upload would wipe the other device's changes.
- Deletions must travel between devices (TRK-04).
- Device clocks differ (DP R6).
- Seeds, budgets (`b-YYYY-MM`) and auto-posted fixed entries (`e-fix-<fixedId>-<YYYY-MM>`) use deterministic ids so two devices create the same record.

## Decision

1. Every record (list items, `profile`, `prefs`) carries `id`, `updatedAt`, `deviceId`, `deleted`.
2. Sync of a file is always **download → merge → save locally → upload only if `canon(merged) ≠ canon(remote)`**. The 5-minute pull runs the same routine, so it also uploads.
3. Merge per `id`: present on one side → keep; both → larger `updatedAt`; equal → larger `deviceId`. A tombstone is an ordinary record, so it beats an older live record and loses to a newer one.
4. Local stamping: `updatedAt = max(Date.now(), lastSeen + 1)`; `lastSeen` also rises to the largest `updatedAt` merged in.
5. Merged results are written with the same rule against the **current** local record, so an edit made during a sync is never overwritten.
6. Tombstones are purged when strictly older than 90 days, except deterministic ids (seeds, `b-*`, `e-fix-*`). Auto-posted entries are inserted with `updatedAt: 0` and only if the id is absent (tombstone counts as present), so any user edit or delete wins.
7. Several Drive files with the same name are merged into the one with the smallest id; the others are deleted.

## Consequences

- Two devices converge after each has synced once more; the result does not depend on sync order.
- A concurrent upload race loses data on Drive only until the losing device's next pull, which re-uploads the union.
- Field-level conflicts are not merged: the newer record wins as a whole (acceptable for one user on a few devices).
- A device offline for more than 90 days can bring back a record whose tombstone was purged.
- A device with a clock far in the future wins conflicts until other devices' `lastSeen` passes it.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Whole-file last-write-wins | One device's offline changes would wipe the other's. |
| Drive revisions / ETag preconditions | Not reliable for media uploads; needs extra calls; still needs a merge. |
| CRDTs or vector clocks | Far more code for one user with few devices. |
| Hard deletes | Deleted records would come back from the other device. |
