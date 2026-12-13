# ADR-007: One IndexedDB database per Google account (`paisaflow-<sub>`) with a small device-level session pointer

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M1 Authentication & Onboarding; M7 `store/local.ts` |
| Sources | DP §4.2 step 6, §4.3, §5.5, §6.7 (two accounts on one phone), §13.2; BRD AUTH-03, AUTH-04, AUTH-05; FRD WF-02, WF-07 |

## Context

- Two Google accounts can be used on one phone; their data must never mix (DP §6.7).
- DP §5.5 keeps the signed-in `sub` in the `device` store **inside** the per-account database. At boot the app does not yet know the `sub`, so it cannot know which database to open.
- The login page must show the user's language and theme before anyone is signed in (AUTH-03), and keep them after sign-out (FRD WF-07).
- AUTH-04: an existing session opens the app without the login page and without the network.

## Decision

1. Each Google account gets its own IndexedDB database named **`paisaflow-<sub>`**, where `sub` is the stable Google user id from userinfo. Stores `meta`, `entries`, `outbox`, `device` as DP §5.5.
2. A device-level **boot pointer** lives in `localStorage['paisaflow-boot']` = `{ sub, lang, theme }` (M7 OP-M7-1), read and written only through M7 `local.getBoot()`, `setBoot(patch)` and `clearBootSub()`:

   | Field | Value | Written | Cleared |
   |---|---|---|---|
   | `sub` | `sub` of the signed-in account | `setBoot({sub})` when the account's local `meta` exists (after restore from Drive or S2 Continue) | `clearBootSub()` on Sign out, Delete my data |
   | `lang` | `ml` \| `en` \| `hi` \| `kn` \| `ta` \| `de` | Login-page menu, and copied from `meta.prefs.lang` after sign-in | Never |
   | `theme` | `light` \| `dark` \| `auto` | Login-page toggle, and copied from `meta.prefs.theme` | Never |

   None of these is a secret. The access token is never stored (ADR-006).
3. Boot: boot `sub` present → `open(sub)` on `paisaflow-<sub>` → read `meta` → apply prefs → route (ADR-008). No network is needed.
4. The boot `sub` is written **only after** the account's local `meta` exists. A user who quits on S2 before Continue sees S1 again next time (one extra tap), and the app never routes from an empty local database without checking Drive.
5. Sign out calls `clearBootSub()` and keeps the database, so unsynced changes in the outbox upload at the next sign-in with the same account. *Delete my data* (M6) deletes the database.
6. Signing in with a different account opens (or creates) that account's own database; the other account's database is untouched.

## Consequences

- Accounts are fully isolated on a shared phone; switching shows only that account's data.
- The app starts offline from local data, meeting AUTH-04 and DP §7.2.
- Data of a signed-out account stays on the device until *Delete my data* or clearing site data (recorded as OP-M1-5).
- One database per account is a little more storage when several accounts are used on one device (each a few hundred KB, DP §5.6).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| One shared database with a `sub` column | One bug in a filter leaks another account's money data; DP §5.5 asks for separate databases. |
| Keep the `sub` only in the per-account `device` store (DP §5.5 literally) | The app cannot know which database to open at boot. |
| A separate `paisaflow-device` IndexedDB for the pointer | Works, but adds an async open before first paint for three small strings; localStorage is enough. |
| Delete the database on sign-out | Loses unsynced changes made offline (data loss). |
