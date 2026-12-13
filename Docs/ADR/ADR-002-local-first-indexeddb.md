# ADR-002: Local-first — IndexedDB is the source of truth on the device

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | System (all modules) |
| Sources | Design Plan §5.5, §6.1, G4, §7.4 |

## Context

With Drive as the only cloud store (ADR-001) and an access token that expires after about an hour with no refresh token, the app cannot depend on a network round trip for every save. Users also need to add entries offline (G4).

## Decision

Every change is written to **IndexedDB first** and the UI updates at once. Drive is a backup and a way to move data between devices. The database name is `paisaflow-<sub>` so two Google accounts on one device never mix data. Stores: `meta`, `entries` (index `date`), `outbox`, `device`. Changed file names are added to `outbox`; `store/sync.ts` uploads them later.

## Consequences

- The app opens and works with no network and with an expired token.
- Views, domain code and reports read only local data; reports for older years download that year's file on demand.
- Conflict handling is needed when two devices edit offline (ADR-018).
- Clearing browser storage loses unsynced changes only; synced data is restored on next sign-in.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Write straight to Drive | Fails offline and when the token expires; slow UI. |
| localStorage | 5 MB limit, synchronous, no indexes; a heavy year is about 600 KB but several years plus meta would approach the limit. |
