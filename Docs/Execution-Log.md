# Module Execution Log

Updated by the `paisaflow-module-pipeline` skill after each module step.

Build order (Overall LLD §7): M7 → M3 → M4 → M6 → M1 → M2 → M5

Tests: Vitest `src/**/*.test.ts`, Playwright `tests/e2e/M<n>-*.spec.ts`, pytest `backend/tests/` (ADR-022, ADR-023).

| Module | Requirements | Spec (OpenSpec change) | Arch review | Tasks | Code | Unit tests | E2E tests | QA | PR | Review fixes / replies | Final verify | Merge |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| M7 Platform, Storage & Sync | done | done (`m7-platform-storage-sync`) | done | done | done | done (Vitest 118/118) | done (Playwright 26 passed, 2 skipped by viewport) | done (GREEN, r1) | merged (#10) | — | — | done |
| M3 Budget Planner | done | done (`m3-budget-planner`) | done | done | done | done (Vitest 160/160) | done (Playwright 64 passed, 2 skipped by viewport; M3 specs 38/38) | done (GREEN, r1) | merged (#11) | — | — | done |
| M4 Financial Tracker | done | done (`m4-financial-tracker`) | done | done | done | done (Vitest 212/212) | done (Playwright 130 passed, 2 skipped by viewport; M4 specs 64/64) | done (GREEN, r1) | merged (#12) | — | — | done |
| M6 Settings | done | done (`m6-settings`) | done | done | done | done (Vitest 359/359) | done (Playwright 214 passed, 2 skipped by viewport; M6 specs 80/80) | done (GREEN, r1) | merged (#13) | — | — | done |
| M1 Auth & Onboarding | done | done (`m1-auth-onboarding`) | done | done | done | done (Vitest 414/414) | done (Playwright 300 passed, 2 skipped by viewport; M1 specs 86/86) | done (GREEN, r7) | merged (#14) | — | — | done |
| M2 Dashboard | done | done (`m2-dashboard`) | done | done | done | done (Vitest 483/483; M2 64/64) | done (Playwright 322 passed, 2 skipped by viewport; M2 specs 16/16) | done (GREEN, r6) | merged (#15) | — | — | done |
| M5 Reports | done | done (`m5-reports`) | done | done | done | done (Vitest 558/558) | done (Playwright 356 passed, 2 skipped by viewport; M5 specs 32/32) | done (GREEN, r8) | merged (#16) | — | — | done |

## Notes

Blockers, review findings and verification results per module, newest first.

### Launch readiness (2026-12-14)

- Added `public/privacy.html`; Settings sample data now waits for every Drive year.
- `npm audit --omit=dev`: 8 findings (6 moderate, 2 high) in the exceljs dependency chain. The app only writes workbooks (`writeBuffer`), so the unzipper Zip Slip (filesystem extraction) does not apply in the browser. `audit fix --force` not run: it downgrades exceljs to 1.7.0.
- Open, owner: create the Google Client ID, publish the consent screen, test sign-in and sync on real devices.

### M5 Reports

- QA r8 GREEN: check 0 errors/0 warnings; Vitest 558/558; Playwright 356 passed, 2 skipped (viewport), 0 failed; M5 e2e 32/32. pytest not run (backend/ unchanged). Verify-pre-pr r4: PASS.
- Open: manual TC-M5-201..206; partially asserted spec scenarios (field cleared, category report, account switch, month without spending, settled loan text, charts when no plan, animating chart, German PDF, save blocked / build error buttons).
- Open, needs a person: npm audit findings in the pinned jspdf / exceljs chains (ADR-013/014).

### M2 Dashboard

- QA r6 GREEN: check 0 errors/0 warnings; Vitest 483/483; Playwright 322 passed, 2 skipped (viewport), 0 failed; M2 e2e 16/16. pytest not run (backend/ unchanged). Verify-pre-pr r3: PASS.
- Open, needs a person: the spec expects the current year to load on demand and no empty state while it is not on the device; LLD and code always treat it as loaded, so "Load sample data" could write into an account that has data.
- Open: manual TC-M2-201..204; translations of the new M2 keys (D-01).

### M1 Auth & Onboarding

- QA r7 GREEN: check 0 errors; Vitest 414/414; Playwright 300 passed, 2 skipped (viewport), 0 failed; M1 e2e 86/86. pytest not run (backend/ unchanged). Verify-pre-pr r2: PASS.
- Open: manual TC-M1-201, 203, 204, 206; partial TC-M1-202, 205; GOOGLE_CLIENT_ID still the placeholder, so real Google sign-in is untested; translations of 8 new keys (D-01).

### M6 Settings

- QA r1 GREEN: check 0 errors; Vitest 359/359; Playwright 214 passed, 2 skipped (M7 viewport), 0 failed; M6 e2e 80/80; all 50 TC-M6 IDs covered. pytest not run (backend/ unchanged).
- Coverage gaps, non-blocking: "Not backed up yet" UI, S12 note text on screen, Type table 10-category count, hostile name typed directly in S9. Manual TC-M6-201..207 still need a manual pass.

### M4 Financial Tracker

- QA r1 GREEN: check 0 errors; Vitest 212/212; Playwright 130 passed, 2 skipped (M7 viewport), 0 failed; M4 e2e 64/64. pytest not run (backend/ unchanged).
- Coverage gaps, non-blocking: TC-M4-202 (360 px), TC-M4-203 (keyboard only), TC-M4-205 (ml/de text) not automated; no check for selected day after month change, loan fields hiding on switch back to Expense, or the "No categories for this type" message; TC-M4-112 partial until M6 exists.

### M3 Budget Planner

- QA r1 GREEN: check 0 errors; Vitest 160/160; Playwright 64 passed, 2 skipped (M7 viewport), 0 failed; M3 e2e 38/38. pytest not run (backend/ unchanged).
- Partial coverage, non-blocking: TC-M3-105 needs the M2 onboarding flow; TC-M3-107 tested only in the domain merge; TC-M3-108 has no S8 screen round trip; TC-M3-201..205 manual.

### M7 Platform, Storage & Sync

- QA r1 GREEN: check 0 errors; Vitest 118/118; Playwright 26 passed, 2 skipped by viewport, 0 failed. pytest not run (backend/ unchanged).
- Manual/device cases TC-M7-201..208, P09, P10 still need a person to run them.
- pwa scenarios "Google calls never cached" and "Build has no CDN" checked by code reading and grepping dist/, not by an automated test.
