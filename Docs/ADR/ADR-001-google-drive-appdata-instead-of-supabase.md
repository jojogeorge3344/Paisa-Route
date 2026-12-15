# ADR-001: Store user data in Google Drive appDataFolder instead of Supabase

| Field | Value |
|---|---|
| Status | Superseded in part: storage location moved from the hidden app-data area to a visible "Paisa Route" folder with the `drive.file` scope (OpenSpec change `visible-drive-folder`, 15 December 2026). The rest (no server, per-user Drive storage, single user) stands. |
| Date | 13 December 2026 |
| Scope | System (all modules) |
| Sources | Design Plan §1–§5, G1, G5; BRD §1.3, §8.2; FRD §1.3, §10 |

## Context

The BRD and FRD assume a central hosted Postgres (Supabase) with Google OAuth, row-level security (RLS), and Admin/Member roles where the first user is Admin and can read everyone's data. The Design Plan sets new goals: zero running cost (G1), private data with no admin and no shared data (G5), restore on any device (G3) and offline use (G4). A hosted database costs money as users grow and makes the operator a custodian of personal financial data.

## Decision

Store each user's data as JSON files in the **Drive App Data folder** of that user's own Google account, using only the `drive.appdata` scope. Files: `paisaflow-meta.json` and one `paisaflow-entries-YYYY.json` per year. There is no server and no database we run. The app is **single-user**: Admin/Member roles, the Users & roles screen, the "user / everyone" filters and shared categories/types are removed.

## Consequences

- Running cost ₹0. The developer cannot see any user's data.
- Superseded: AUTH-06, DSH-02, TRK-08, REP-02, CAT-04, TYP-04, USR-01…03, FR-01, FR-02, FRD §10.2 (see Traceability Matrix).
- Categories and Types become per-user lists (ADR-015).
- Sync, conflict resolution and offline behaviour move into the client (ADR-002, ADR-018).
- No refresh token without a server; token renewal may need a tap (ADR-006, DP R2).
- `drive.appdata` may require Google OAuth verification before public launch (DP R1).
- If a user deletes the Drive app data **and** loses the device, data is gone; mitigated by JSON download (ADR-016, DP R3).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Supabase (BRD/FRD design) | Running cost grows with users; operator holds personal financial data; contradicts G1 and G5. |
| Firebase / other BaaS | Same cost and custody issues. |
| Full Drive scope (`drive.file` / `drive`) | Wider access than needed; files visible and editable by the user, risking corruption; harder verification. |
