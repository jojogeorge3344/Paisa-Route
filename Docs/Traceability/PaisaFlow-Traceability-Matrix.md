# PaisaFlow — Requirements Traceability Matrix

| Document | Version | Date | Status |
|---|---|---|---|
| Traceability Matrix | 1.0 | 13 December 2026 | Draft for development |

Maps every BRD requirement to the FRD section, the module documents that design and test it, and its status under the Google Drive baseline (ADR-001). **Status:** *Active* = designed and tested as written; *Adapted* = kept, with the change shown; *Superseded* = not built in this release.

## M1 Authentication & Onboarding

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| AUTH-01 | §4.1 | Active | Single Google button; no email/password fields (see M1 open point on mockup password screens) | M1 TDD/HLD/LLD/Test |
| AUTH-02 | WF-01, §4.1 | Adapted | Google Identity Services token client with `prompt: 'select_account'` instead of Supabase `signInWithOAuth` (ADR-006) | M1 |
| AUTH-03 | §4.1 | Active | Theme and language kept on device before sign-in | M1, M7 |
| AUTH-04 | WF-02 | Adapted | "Session" = boot pointer `localStorage['paisaflow-boot'].sub` (ADR-007, M7 OP-M7-1) that names the IndexedDB `paisaflow-<sub>`; app opens without login or network (ADR-006, ADR-007) | M1, M7 |
| AUTH-05 | WF-07 | Adapted | Stays signed in until sign out; expired token renewed silently or via "Tap to back up" (DP §4.3) | M1 |
| AUTH-06 | WF-01 step 4 | **Superseded** | No roles: single-user data in own Drive (ADR-001) | — |
| AUTH-07 | — | Active | No demo users on production login | M1 |
| ONB-01 | WF-01 | Adapted | New user = no `paisaflow-meta.json` in Drive (ADR-008) | M1 |
| ONB-02 | §4.2 | Active | Step indicator 2 of 3, 3 of 3 | M1 |
| ONB-03 | §4.2, §4.3 | Active | Validation rules and messages | M1 |
| ONB-04 | §4.2 | Active | Keep typed values on error | M1 |
| ONB-05 | WF-01 step 8 | Adapted | Creates meta, seed types/categories, budget `b-YYYY-MM` locally, then uploads | M1, M3 |
| ONB-06 | §4.3 | Active | Ready card actions | M1, M3 |
| ONB-07 | WF-02 step 3 | Adapted | Resume at S3 when `profile.job` set and `monthlyIncome` missing; works across devices through Drive meta | M1 |
| ONB-08 | WF-02 | Active | Later logins open Dashboard | M1 |
| ONB-09 | §4.2, §9.5 | Active | Edit details from S11 Preferences | M1, M6 |
| ONB-10 | §4.2 | Active | "Not you? Sign out" | M1 |

## M2 Dashboard

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| DSH-01 | §5 Filters | Active | — | M2 |
| DSH-02 | §5 Filters (User) | **Superseded** | No Admin, no other users' data (ADR-001) | — |
| DSH-03 | §5 Widgets | Active | KPIs computed client-side (ADR-009) | M2 |
| DSH-04 | §5 Widgets | Active | Chart.js | M2 |
| DSH-05 | §5 Widgets | Active | All-time pending loans | M2 |
| DSH-06 | §5 Widgets | Active | Fixed coming up → S8 | M2 |
| DSH-07 | §5 Widgets | Active | Up to 4 insight cards | M2 |
| DSH-08 | §5 Widgets | Active | Empty state + Load sample data | M2 |
| DSH-09 | §5, NFR-01 | Active | ≤ 300 ms recompute | M2 |

## M3 Budget Planner

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| BUD-01 | §6.2 | Adapted | Plan stored as `meta.budgets` record `b-YYYY-MM` (ADR-010) | M3 |
| BUD-02 | §6.2 | Active | 450 ms debounce recalculation | M3 |
| BUD-03 | §6.1 | Active | — | M3 |
| BUD-04 | §6.1 | Active | — | M3 |
| BUD-05 | §6.1 | Active | Paid / Upcoming from auto-posted entries | M3 |
| BUD-06 | §6.1 | Active | — | M3 |
| BUD-07 | — | Active | Savings hint text | M3 |
| BUD-08 | §6.2 | Active | — | M3 |
| BUD-09 | §6.2 | Active | — | M3 |
| BUD-10 | WF-01 | Active | Ready card | M3, M1 |

## M4 Financial Tracker

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| TRK-01 | §7.1 | Active | — | M4 |
| TRK-02 | §7.1 | Active | — | M4 |
| TRK-03 | §7.2 | Active | — | M4 |
| TRK-04 | §7.2 | Adapted | Delete = tombstone `deleted: true` so it syncs (DP §5.2) | M4, M7 |
| TRK-05 | WF-04 | Adapted | Loan status stored `open` / `settled` (DP §5.4); displayed Pending / Overdue / Settled (FRD WF-04); M4 OP-M4-1 | M4 |
| TRK-06 | §7.3, FR-20 | Adapted | Deterministic id `e-fix-<fixedId>-<YYYY-MM>` prevents duplicates across devices (ADR-012) | M4 |
| TRK-07 | — | Active | Search / filter by category or type | M4 |
| TRK-08 | §7.1 | **Superseded** | No Admin view of members (ADR-001) | — |
| TRK-09 | §7.2 | Active | — | M4 |

## M5 Reports

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| REP-01 | §8.1 | Active | Older years fetched on demand (DP §6.4) | M5 |
| REP-02 | §8.1 | **Superseded** | No member / everyone selector (ADR-001) | — |
| REP-03 | §8.1 | Active | — | M5 |
| REP-04 | §8.2 | Active | jsPDF + AutoTable (ADR-013) | M5 |
| REP-05 | §8.2 | Active | ExcelJS, UTC dates (ADR-014) | M5 |
| REP-06 | §8.2 | Active | File name rule | M5 |
| REP-07 | §8.2 | Active | English / German PDF text | M5 |

## M6 Settings

| BRD ID | FRD | Status | Design notes | Module docs |
|---|---|---|---|---|
| FIX-01 | §9.1 | Active | `meta.fixed` | M6 |
| FIX-02 | §6.1, §7.3 | Active | — | M6, M3, M4 |
| FIX-03 | §9.1 | Active | — | M6 |
| CAT-01 | §9.2 | Adapted | Per-user categories in own meta file, editable by the user (ADR-015) | M6 |
| CAT-02 | §9.2 | Active | — | M6 |
| CAT-03 | — | Active | Seeds with fixed ids | M6 |
| CAT-04 | §9.2 | **Superseded** | No shared config, no Admin (ADR-001, ADR-015) | — |
| CAT-05 | §9.2, FRD §11.2 | Active | Keep entries; show "Uncategorised" (open point carried) | M6 |
| TYP-01 | §9.3 | Adapted | Per-user types (ADR-015) | M6 |
| TYP-02 | §9.3 | Active | — | M6 |
| TYP-03 | — | Active | Seeds `t-exp` etc. | M6 |
| TYP-04 | §9.3 | **Superseded** | No Admin (ADR-001) | — |
| USR-01 | §9.4 | **Superseded** | No Users & roles screen (FRD S11 removed) | — |
| USR-02 | §9.4, FR-02 | **Superseded** | — | — |
| USR-03 | §9.4 | **Superseded** | — | — |
| PRF-01 | §9.5 | Active | S11 Preferences | M6 |
| PRF-02 | §9.5 | Active | Theme, currency, compact sidebar (`prefs.miniSidebar`) | M6, M7 |
| PRF-03 | §9.5, DP §13.3 | Adapted | Delete my data deletes Drive files + IndexedDB + revokes token; confirm by typing DELETE (ADR-017) | M6 |
| (new) | DP §8 | Added | Backup card: status, Back up now, Download JSON, Restore from file (ADR-016) | M6 |
| LNG-01 | §9.6 | Active | S12 Language | M6, M7 |
| LNG-02 | §9.6 | Active | ADR-019 | M6, M7 |
| LNG-03 | §9.6 | Adapted | Saved in `meta.prefs.lang`, synced via Drive | M6, M7 |

## M7 Shared platform (FRD §3, §10, §11)

| Requirement | Status | Design notes | Module docs |
|---|---|---|---|
| FR-01 (permissions in RLS) | **Superseded** | No server DB; privacy by per-user Drive + `drive.appdata` scope (ADR-001) | M7 |
| FR-02 (last Admin) | **Superseded** | No roles | — |
| FR-10 (Dashboard read-only) | Active | — | M2 |
| FR-20 (fixed auto-posting) | Active | — | M4 |
| FRD §10.1 tables | Adapted | JSON files + IndexedDB stores (DP §5) | M7 |
| FRD §10.2 RLS | **Superseded** | ADR-001 | — |
| FRD §10.3 sync & errors | Adapted | Outbox, 3 s debounce, back-off 5 s/30 s/2 min/10 min, 5-minute pull instead of real-time (DP §6) | M7 |
| NFR-01 … NFR-07 | Active | — | M7 (+ each module) |
| DP G1–G8 | Active | — | M7 |

## Summary

| Status | Count |
|---|---|
| Superseded BRD IDs | AUTH-06, DSH-02, TRK-08, REP-02, CAT-04, TYP-04, USR-01, USR-02, USR-03 (9) |
| Superseded FRD items | FR-01, FR-02, §10.2 RLS, S11 Users & roles |
