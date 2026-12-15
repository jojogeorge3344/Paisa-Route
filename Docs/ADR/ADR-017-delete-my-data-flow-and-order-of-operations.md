# ADR-017: Delete my data flow and order of operations

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M6 Settings (S11 Preferences); uses M1 `auth/google.ts` and M7 `store/sync.ts`, `store/local.ts` |
| Sources | BRD PRF-03; FRD §9.5; DP §6.5, §7.5, §12.2, §13.3; ADR-001, ADR-002 |

## Context

- DP §13.3 lists the steps: confirm by typing **DELETE**, list and `DELETE` every PaisaFlow file in the "Paisa Route" folder, then the folder itself, delete the IndexedDB database `paisaflow-<sub>`, revoke the token, show "Your data was deleted" and return to Login. Play Console requires this in-app path (DP §12.2).
- The FRD and mockup version only removed entries, fixed expenses and budgets while the user stayed signed in. The DP replaces it.
- The data exists in two places. Deleting the wrong one first can fail in a way the user cannot see:
  - If IndexedDB is wiped first and the Drive delete then fails (offline, expired token), the next sign-in finds `paisaflow-meta.json` and quietly restores everything (DP §4.4).
  - If a debounced sync push runs during the flow, it can upload a file again after it was deleted.
- The Drive calls need a valid access token, and revoking it first would make them fail.

## Decision

Run the steps in this order, and stop at the first failure that would leave data behind:

| # | Step | On failure |
|---|---|---|
| 1 | Dialog: the user types exactly `DELETE` (trimmed, case-sensitive, not translated). Only then is Confirm enabled. | Cancel closes the dialog with nothing changed. |
| 2 | `auth.ensureToken({ interactive: true })`, started synchronously in the Confirm tap handler before any `await`, so Google's popup still counts as a user gesture (DP §4.3). | Stop. Show "Could not delete your Google Drive copy. Check your connection and try again." Nothing deleted. |
| 3 | `sync.stop()`: cancel timers (debounce, 5-minute pull, retry back-off) and wait for any upload in progress. | — |
| 4 | `sync.removeAll()` (M7): list **all** files in the "Paisa Route" folder (not only known ids, so files from other devices are included) and `DELETE` each. A 404 counts as deleted. | Stop with the same message. Restart sync (`sync.start()`). Local data is kept, so the user can retry. |
| 5 | `local.destroy(sub)` (M7): close open connections, then `indexedDB.deleteDatabase('paisaflow-<sub>')`. If `onblocked` fires, wait up to 3 s, then continue (the delete finishes when the other tab closes). | Keep sync stopped for this session and offer **Try again** (repeats step 5 only). Drive is already empty, but the local copy still exists: if the app is reopened before the retry succeeds, sync would upload it again. |
| 6 | `auth.revoke(token)` last. | Ignored, because the token expires within an hour anyway. |
| 7 | `local.clearBootSub()` (boot `lang`/`theme` kept), clear in-memory state, toast **"Your data was deleted"**, route to S1 Login. | — |

The device-level language and theme used by the Login page (M1, M7) are kept. They are not personal financial data.

## Consequences

- Other tabs of the app on the same device: `destroy` fires `versionchange` in them. `store/local.ts` (M7) closes the connection and emits `versionchange`, and `sync` stops there (M7-LLD §4.1). Otherwise that tab's next push re-creates the Drive files (OP-M6-16).
- If step 5 fails, Drive is empty but this device still holds the data. The retry button exists so the user does not leave in that state.
- A failed token or Drive step (offline, popup blocked) never leaves a state where it looks deleted but comes back. Either everything is gone, or local data stays and the user sees an error.
- Delete my data needs a network connection. This matches the DP, which deletes the Drive files.
- Other devices that are still signed in keep their own IndexedDB copy. On their next sync they find no files and upload again (DP §6.7, "User deletes the app's Drive data"). The confirm dialog and `delete-account.html` tell the user to run Delete my data on each device or sign out there first (OP-M6-10).
- An exported JSON backup (ADR-016) is outside the app and is not deleted.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Delete IndexedDB first, then Drive | A failed Drive delete is invisible, and the next sign-in restores everything. |
| Stop sync (and wait for uploads) before getting the token | Waiting can outlast the browser's user-activation window, so Google's popup is blocked. |
| Revoke the token first | Drive DELETE calls would fail with 401. |
| Delete only the known file ids from the `device` store | Misses year files that another device created and this device never downloaded. |
| Allow offline delete and queue the Drive part | Users would believe the data is gone while it is still in Drive. Also no token can be guaranteed later. |
| Keep the FRD/mockup behaviour (remove entries, fixed, budgets but stay signed in) | Superseded by DP §7.5 and §13.3, and does not satisfy the Play Store account-deletion requirement. |
