# PaisaFlow — Overall Test Specification

| Document | Version | Date | Status | Based on |
|---|---|---|---|---|
| PaisaFlow Overall Test Spec | 1.0 | 13 December 2026 | Draft for development | Design Plan §15, FRD §11, M1–M7 Test Specs |

## 1. Purpose

This is the master test plan for PaisaFlow. It sets the test approach for the whole product, sums up the module test specs, defines the end-to-end journeys that cross modules, and adds system-level cases for requirements that no module spec covers. Each module Test Spec in this folder holds its own detailed cases.

## 2. Approach (test-first)

| Level | What | How | Source |
|---|---|---|---|
| Unit | Pure `domain/*` functions, merge, validation, formulas | Written **before** each function; in-memory data; no IndexedDB, no network | DP §15.1 |
| Integration | A view or flow with a fake `store/local.js` and a **mock Drive** | Runs the real sync, merge and routing code against fake Google endpoints | DP §15.2 |
| Manual | Real devices, real Google accounts, real downloads | Android TWA build (internal testing track) and desktop Chrome with the same account | DP §15.3 |
| End-to-end journeys | Cross-module scenarios (§5) | Run as integration first, then repeated manually before each release | This document |

**Rules**

- A unit test exists before its function is written, and fails first.
- Every validation rule, formula and exact UI message in the FRD has at least one case.
- No test calls the real Google APIs except the manual tests.
- Test IDs: `TC-M<n>-0xx` unit, `1xx` integration, `2xx` manual; system cases in this document are `TC-SYS-nnn`.

## 3. Environments

| Environment | Use |
|---|---|
| Mock Drive | In-memory fake of the five Drive REST calls (DP §6.5), able to return 401, 403, 404, 429, quota and network errors |
| Fake clock | Fixed "today" (examples use 13 December 2026) and controllable `Date.now()` for merge and clock-skew cases |
| Two-device simulation | Two app instances with separate IndexedDB databases and `deviceId`s sharing one mock Drive |
| Real devices | Android phone (TWA build), laptop Chrome, same Google account; a second Google account on the same phone |
| Browsers (NFR-06) | Latest Chrome, Edge, Safari, Firefox; Android Chrome; iOS Safari |

## 4. Test data

| Data | Detail |
|---|---|
| Seed types and categories | Fixed ids from M6 (`t-exp` … `t-sav`, `c-rent` … `c-borrowed`); see [Overall LLD](../LLD/PaisaFlow-Overall-LLD.md) §5 |
| Worked budget | Salary ₹50,000, fixed ₹15,000, Food 18% → ₹6,300 (FRD §6.1) |
| Fixed cost | House rent ₹12,000 on day 5 |
| Loans | To receive ₹2,000 "Ravi" due 2026-12-10 (overdue on 13 Dec) |
| Sample data | "Load sample data" on an empty account (M2, M6) |
| Multi-year | Entry files for 2024, 2025, 2026 including an open loan dated 2024 |

## 5. Module test specs

| Module | Unit | Integration | Manual | Total | Spec |
|---|---|---|---|---|---|
| M1 Authentication & Onboarding | 23 | 16 | 6 | 45 | [M1-Test-Spec.md](M1-Test-Spec.md) |
| M2 Dashboard | 31 | 10 | 4 | 45 | [M2-Test-Spec.md](M2-Test-Spec.md) |
| M3 Budget Planner | 23 | 8 | 5 | 36 | [M3-Test-Spec.md](M3-Test-Spec.md) |
| M4 Financial Tracker | 37 | 13 | 6 | 56 | [M4-Test-Spec.md](M4-Test-Spec.md) |
| M5 Reports | 30 | 9 | 6 | 45 | [M5-Test-Spec.md](M5-Test-Spec.md) |
| M6 Settings | 20 | 19 | 7 | 46 | [M6-Test-Spec.md](M6-Test-Spec.md) |
| M7 Platform, Storage & Sync | 43 | 23 | 8 | 74 | [M7-Test-Spec.md](M7-Test-Spec.md) |
| System (this document) | — | — | — | 9 | §7 |
| **Total** | **207** | **98** | **42** | **356** | |

## 6. End-to-end journeys

Each journey chains existing module cases. Run them in order; a journey passes only if every step passes.

| # | Journey | Steps (module cases) | Source |
|---|---|---|---|
| E2E-01 | First login, new user | TC-M1-101 → TC-M3-105 → TC-M3-106 → TC-M6-101 → TC-M4-112 | FRD WF-01, DP §7.1 |
| E2E-02 | Stop after step 2, resume on another device | TC-M1-106 → TC-M3-105 | ONB-07 |
| E2E-03 | Returning user on a new device | TC-M7-116 → TC-M1-105 → TC-M2-029 (no empty state while older years load) | DP §7.3, ONB-08 |
| E2E-04 | Monthly money cycle | TC-M4-201 → TC-M3-108 → TC-M4-110 → TC-M5-104 | FRD WF-03, WF-04, WF-05 |
| E2E-05 | Two devices edit offline, then sync | TC-M7-101 → TC-M4-107 → TC-M4-108 → TC-M6-109 | DP §15.2 |
| E2E-06 | Offline day, then reconnect | TC-M7-113 → TC-M4-206 | DP §7.4 |
| E2E-07 | Token expires during use | TC-M1-114 → TC-M7-107 | DP §4.3, AUTH-05 |
| E2E-08 | Change language and theme everywhere | TC-M6-117 → TC-M2-109 → TC-M5-204 → TC-M6-206 | LNG-01…03 |
| E2E-09 | Delete my data | TC-M6-113 → TC-M6-114 → TC-M6-207 | DP §7.5, §13.3 |
| E2E-10 | Sign out and back in | TC-M1-111 → TC-M1-116 | FRD WF-07 |

## 7. System-level cases

These cover requirements that no module spec cites directly.

| ID | Req | Type | Preconditions / input | Expected result |
|---|---|---|---|---|
| TC-SYS-001 | ONB-02 | Integration | New account on S2, then S3 | Step indicator shows "Step 2 of 3", then "Step 3 of 3" |
| TC-SYS-002 | BUD-07 | Integration | S5 with a saving category (e.g. `c-sip`) at > 0% | Its card shows "Move this on salary day — pay yourself first."; expense cards do not |
| TC-SYS-003 | NFR-05, G5 | Manual | Use every screen with DevTools Network open | Requests go only to the app's own host, `accounts.google.com`, `oauth2.googleapis.com` and `www.googleapis.com`; no analytics or third-party hosts |
| TC-SYS-004 | NFR-05, ADR-007 | Manual | Two Google accounts on one phone; add data in A, sign out, sign in as B | B sees none of A's data; switching back to A shows A's data |
| TC-SYS-005 | NFR-06 | Manual | Run E2E-01 and E2E-04 on each browser in §3 | All steps pass; no layout breaks at 360 px and 1920 px |
| TC-SYS-006 | NFR-04 | Manual | Inspect the production build and hosting headers | HTTPS only; no client secret or API key with write access in the bundle; CSP header present (with TC-M7-034, TC-M7-207) |
| TC-SYS-007 | NFR-01 | Manual | Mid-range Android on 4G, cold start with 12 months of data | First screen ≤ 3 s; filter and chart updates ≤ 300 ms; PDF ≤ 5 s |
| TC-SYS-008 | NFR-03 | Manual | Keyboard only and a screen reader through E2E-01 and E2E-04 | Every input labelled; focus visible; errors and toasts announced (aria-live); WCAG AA contrast in both themes |
| TC-SYS-009 | NFR-07 | Manual | Turn on reduced motion | Page and card animations off or ≤ 300 ms without movement |

## 8. Requirement coverage

Every BRD requirement in scope has at least one case once §7 is included. Superseded requirements (AUTH-06, DSH-02, TRK-08, REP-02, CAT-04, TYP-04, USR-01…03) are not built. TC-M5-103 checks that no user selector appears in Reports. Full mapping of requirements to modules is in the [Traceability Matrix](../Traceability/PaisaFlow-Traceability-Matrix.md).

## 9. Entry and exit criteria

| Stage | Entry | Exit |
|---|---|---|
| Module development | Module LLD and Test Spec approved | All unit and integration cases of the module pass |
| System test | All modules merged; mock Drive available | All E2E journeys and TC-SYS cases pass; no open Critical or High defects |
| Closed test (Play) | Signed TWA build on the closed testing track | 12+ testers for 14 days (DP §12.2); manual cases pass on real devices; Play pre-launch report clean |
| Release | Closed test passed; OAuth consent published (and verified if required) | Production release approved |

## 10. Open points

| # | Item |
|---|---|
| OP-T-1 | The test runner and mock framework are not chosen in the source documents. Choose before phase 2 of the delivery plan. |
| OP-T-2 | Exact browser versions for NFR-06 ("latest") need fixing at the start of system test. |
| OP-T-3 | Performance targets (NFR-01) and the browser list are still open in FRD §11.2. |
