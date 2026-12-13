# ADR-012: Deterministic ids for auto-posted fixed entries and tombstone-aware posting

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M4 Financial Tracker (`domain/fixed.js`; M7 `store/local.js` `insertIfAbsent`) |
| Sources | FRD §2.3 WF-03, §7.3 FR-20, §9.1; BRD TRK-06, FIX-02; DP §5.2, §5.4, §6.3, §6.4, §15.1; Design/PaisaFlow-mockup.html (`syncFixed`, `fx.skip`) |

## Context

- FR-20: when a fixed expense's day has arrived and no entry for it exists in the month, insert one. "Editing or deleting an auto-posted entry does not recreate it in the same month."
- There is no server. Every device posts on its own, often offline, so two devices may post the same fixed cost for the same month.
- Delete is a tombstone (DP §5.2); merge is last-write-wins by `updatedAt` (DP §6.3). An auto-post written with "now" by a stale device would be newer than another device's earlier delete and bring the entry back.
- The mockup remembers deletions in a `skip` list on the fixed definition; that list lives in a different file (meta) from the entry and is not in the DP data shape.

## Decision

1. An auto-posted entry has id **`e-fix-<fixedId>-<YYYY-MM>`** (DP §5.4). Two devices produce the same id, so the merge keeps one entry.
2. Before posting month *m*, `domain/fixed.js` looks up that id **including tombstones**. Any record (live, edited or `deleted: true`) means "already handled" → do not post. FRD's rule is also kept: skip if a live entry with that `fixedId` is dated in *m*.
3. Auto-posts are written with **`updatedAt: 0`** through `insertIfAbsent` (no restamp). Any user edit or delete has `updatedAt > 0`, so it always wins the merge against a late auto-post from another device; between two auto-posts the larger `deviceId` wins.
4. Posting checks only the **current and previous month**, so the tombstones it relies on are at most ~62 days old and are never purged (90 days, DP §5.2).
5. Day 31 posts on the last day of shorter months; posting runs on boot, after the first sync pull, on day change and after a fixed expense is saved. It is idempotent.

## Consequences

- No duplicates across devices; a deleted or edited fixed entry never comes back, with no extra `skip` field.
- Auto-posts carry `updatedAt: 0`, so "last changed" cannot be read from them; they still sync because the file is queued in the outbox.
- M7 must provide `insertIfAbsent` and must not purge tombstones younger than 90 days (OP-M4-6, OP-M4-7).
- A month not opened within about 60 days is not back-filled (OP-M4-8).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Random ids, check "entry with fixedId in month" only (FRD wording) | Two offline devices both post → duplicates; a deleted entry is posted again. |
| `skip` list on the fixed definition (mockup) | Not in the DP shape; lives in meta, so it can sync separately from the entry tombstone; grows forever. |
| Auto-post with `updatedAt = now` | A stale device's post beats an earlier delete or edit from another device. |
| Back-fill every month since `from` (mockup) | Months older than the 90-day tombstone purge would be re-posted after a delete. |
