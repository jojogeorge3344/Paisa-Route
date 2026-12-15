# ADR-008: Onboarding and new-user state are derived from `paisaflow-meta.json` in Drive and the profile fields, not from a server flag

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M1 Authentication & Onboarding (`views/Onboarding.svelte`, routing guard in `main.ts`) |
| Sources | DP §4.4, §5.3, §7.1–§7.3; BRD ONB-01, ONB-05, ONB-07, ONB-08; FRD WF-01, WF-02 step 3; Design/PaisaFlow-mockup.html (`onboardView`, `obForm`, `incForm`) |

## Context

- The FRD uses a database trigger and `profiles.onboarded_at` plus a "needs income" step flag. With no server (ADR-001) there is no trigger and no shared database.
- DP §4.4 says: meta file found in Drive → Dashboard; not found → onboarding. DP §7.1 creates the meta file only after step 3.
- ONB-07 needs more: a user who leaves after step 2 must resume at **step 3 on any device**. That is only possible if step 2's answers are already in Drive, which means the meta file must exist after step 2.
- ONB-01: no module is reachable until steps 2 and 3 are complete.

## Decision

1. **New user** = after a successful Drive file list, no `paisaflow-meta.json` exists in the "Paisa Route" folder (and no local `meta`).
2. **S2 Continue** creates the meta file locally (profile with name, job, phone; seed types and categories; prefs from the device; no `monthlyIncome`, no `onboardedAt`) and queues it for upload.
3. **S3 "Show my budget plan"** saves this month's budget `b-YYYY-MM` (M3 `createInitialBudget`) and then sets `profile.monthlyIncome` and `profile.onboardedAt`.
4. The step is a pure function of `meta`:

   | Condition | Step | Route |
   |---|---|---|
   | No meta, or `profile.job` empty, or `profile.phone` empty | `details` | S2 `#welcome` |
   | Details present, but `monthlyIncome` not > 0 or `onboardedAt` empty | `income` | S3 `#welcome/income` |
   | `onboardedAt` set and `monthlyIncome` > 0 | `done` | S4 Dashboard (ONB-08), or the requested hash |

5. The route guard applies this on every hash change: while the step is not `done`, any module hash is redirected to the step's route.
6. If the Drive list **fails** (offline, timeout, 5xx), the app does not treat the user as new; it stays on S1 with a retry (OP-M1-2).

## Consequences

- No server flag; the state travels with the user's own Drive file and is the same on every device after sync.
- Resume at S3 works across devices (ONB-07); a new device with a finished profile goes straight to the Dashboard (DP §7.3).
- Budget is written before `onboardedAt`, so a crash between the two leaves the user on S3, and repeating S3 overwrites the same `b-YYYY-MM` record (idempotent).
- Differs from DP §7.1 (meta created after step 3); recorded as OP-M1-3.
- A first sign-in cannot complete while Drive is unreachable (OP-M1-2).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Server-side `onboarded_at` flag (FRD) | No server (ADR-001). |
| Flag only in local storage | Breaks ONB-07 "on any device". |
| Create meta only after S3 (DP §7.1 literally) | Step 2 answers are lost if the user leaves; resume at S3 on another device is impossible. |
| Treat "Drive unreachable" as new user | Onboarding would create a newer profile and `b-YYYY-MM` that overwrite the real ones by last-write-wins when the devices merge. |
