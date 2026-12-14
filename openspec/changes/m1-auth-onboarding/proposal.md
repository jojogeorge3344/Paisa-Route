# Proposal: M1 Auth & Onboarding

## Why

Phase 1 (M7) left only a minimal Google sign-in: no token renewal guard against a second account, a synchronous sign-out that skips the outbox, no restore-or-onboard step, and no S2/S3 screens, so `#welcome`, `#welcome/income` and `#settings/details` still render the placeholder. M7, M3, M4 and M6 are merged, so every dependency M1 consumes exists (Development-Plan index). M1 finishes Google-only sign-in (ADR-006), the one-database-per-account start (ADR-007) and the meta-driven first-login flow (ADR-008).

## What Changes

- `src/auth/google.ts`: auth state model with `onAuthState`, full error mapping (CANCELLED, POPUP_BLOCKED, OFFLINE, NO_DRIVE_SCOPE, NETWORK, GIS_LOAD, WRONG_ACCOUNT), silent renewal with `login_hint` and `sub` check, `onAuthState` replaying the current state, shared in-flight renewal, `renewInteractive`, `invalidateToken`, async `signOut` (3 s outbox flush, no revoke); `revoke` verified (M6 added it).
- New pure `src/domain/validation.ts` (name, job, phone, income rules) and `newMeta` / `currentYm` in `src/domain/onboarding.ts`.
- `src/views/Login.svelte`: full S1 (brand panel, theme and language buttons, every text through `t()`), `startSession(user)` restore-or-onboard with a 15 s restore timeout and "Try again".
- New `src/views/Onboarding.svelte`: S2 Your details (onboarding and edit mode) and S3 Monthly income.
- `src/App.svelte` routes the three M1 hashes to `Onboarding`; `src/main.ts` drops the `signOutAll` shortcut, pre-inits GIS when a boot `sub` exists, the route guard no longer treats a signed-in user as new before restore confirms no meta (G19), and one `startSync()` serves boot, restore and S2 Continue.
- `src/store/sync.ts`: a run that outlives sign-out never writes into the next account's database and does not block its sync (ADR-007).
- `src/ui/SyncChip.svelte` subscribes to `onAuthState` for the WRONG_ACCOUNT banner (D-36).
- `src/i18n/dict.ts` gets the missing M1 keys, English-only (D-01).
- Docs: `Docs/LLD/M1-LLD.md` proposed texts NETWORK / GIS_LOAD (D-35); Overall LLD §7 gains `onAuthState`, `renewInteractive` (D-36).

## Capabilities

### New Capabilities
- `auth`: Google sign-in, sign-in errors, token kept in memory, silent and interactive renewal, wrong-account guard, sign-out and revoke.
- `onboarding`: restore-or-onboard after sign-in, S1 Login screen, S2 Your details, S3 Monthly income, edit details from Preferences, onboarding step rules.

### Modified Capabilities
- `app-shell`: "Route guard" (no S2 before restore confirms no meta), "Sign out from the shell" (outbox flush, 3 s cap, no revoke), "Sync chip" (WRONG_ACCOUNT banner).

## Out of scope

- Email/password, create account, forgot/reset password, "Keep me signed in on this device", demo or sample users (OP-M1-1, M1-TDD §2).
- Admin/Member roles and first-user Admin (AUTH-06, FR-01 superseded by ADR-001); Supabase flows in FRD §1.3, §2.x (superseded by ADR-001/006/008).
- Drive REST, merge, outbox and chip rendering (M7); budget maths and the "Your budget plan is ready" card (M3); S11 Preferences cards and Delete my data (M6); seed list contents (M6).
- Revoking the token on sign-out (ADR-006, OP-M1-5).
- Translating new / proposed strings into ml, hi, kn, ta, de (D-01 backlog).
- Manual cases TC-M1-201 (real Google chooser), TC-M1-203 (70 min real token), TC-M1-204 (real phone + laptop), TC-M1-206 (screen reader, touch targets); the manual parts of TC-M1-202 and TC-M1-205.
- BRD §1.3 non-goals: bank/UPI/SMS import, bill payments, native apps, multi-currency, email/push reminders.

## Impact

- Code created: `src/domain/validation.ts`, `src/views/Onboarding.svelte`.
- Code modified: `src/auth/google.ts`, `src/auth/gis.d.ts`, `src/domain/onboarding.ts`, `src/views/Login.svelte`, `src/App.svelte`, `src/main.ts`, `src/ui/Shell.svelte`, `src/ui/Placeholder.svelte`, `src/views/settings/Prefs.svelte`, `src/ui/SyncChip.svelte`, `src/store/sync.ts`, `src/i18n/dict.ts`.
- Tests: `src/domain/validation.test.ts`, `src/domain/onboarding.test.ts`, `src/auth/google.test.ts`, `src/main.test.ts`, `src/ui/SyncChip.test.ts`, `src/store/sync.int.test.ts`, `tests/e2e/M1-{login,details,income,edit-details,backup-tap}.spec.ts`; `tests/e2e/seed.ts` extended; one line in `tests/e2e/login.spec.ts`; TC-M7-P06 in `tests/e2e/M7-shell.spec.ts`.
- No new dependency, no backend (ADR-023), CSP unchanged.

## References

- LLD: [Docs/LLD/M1-LLD.md](../../../Docs/LLD/M1-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M1-Test-Spec.md](../../../Docs/Test-Spec/M1-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md](../../../Docs/Testcase/MD/M1-Authentication-Onboarding-Testcases.md)
- Plan: [Docs/Development-Plan/M1-Auth-Onboarding-Plan.md](../../../Docs/Development-Plan/M1-Auth-Onboarding-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m1/01-requirements.md](../../../.paisaflow/m1/01-requirements.md), [.paisaflow/m1/02-architecture.md](../../../.paisaflow/m1/02-architecture.md)
- OP-M1-1…8: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md). ADR-006, 007, 008, 015, 018, 019, 020, 022, 024 via [Docs/ADR/index.md](../../../Docs/ADR/index.md).
- Traceability: [Docs/Traceability/PaisaFlow-Traceability-Matrix.md](../../../Docs/Traceability/PaisaFlow-Traceability-Matrix.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html), S1–S3
