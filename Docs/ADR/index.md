# PaisaFlow — Architecture Decision Records (ADR) index

Version 1.0 · 13 December 2026 · Draft for development. Baseline: Google Drive design (ADR-001).
Related: [HLD](../HLD/index.md) · [LLD](../LLD/index.md) · [ADR](../ADR/index.md) · [TDD](../TDD/index.md) · [Test Spec](../Test-Spec/index.md) · [Traceability Matrix](../Traceability/PaisaFlow-Traceability-Matrix.md) · [BRD](../BRD/PaisaFlow-BRD.md) · [FRD](../FRD/PaisaFlow-FRD.md) · [Design Plan](../Overall%20design%20plan/PaisaFlow-Design-Plan.md) · [Design mockup](../../Design).

| Module | Document | Title | Status |
|---|---|---|---|
| Overall (all modules) | [ADR-001-google-drive-appdata-instead-of-supabase.md](ADR-001-google-drive-appdata-instead-of-supabase.md) | ADR-001: Store user data in Google Drive instead of Supabase (folder location superseded: visible "Paisa Route" folder, `drive.file`) | Accepted |
| Overall (all modules) | [ADR-002-local-first-indexeddb.md](ADR-002-local-first-indexeddb.md) | ADR-002: Local-first — IndexedDB is the source of truth on the device | Accepted |
| Overall (all modules) | [ADR-003-vanilla-js-spa.md](ADR-003-vanilla-js-spa.md) | ADR-003: Vanilla JavaScript SPA with hash routing, reusing the mockup UI | Superseded by ADR-024 |
| Overall (all modules) | [ADR-004-static-hosting.md](ADR-004-static-hosting.md) | ADR-004: Static hosting on Vercel or Netlify from a private GitHub repository | Superseded by ADR-021 |
| Overall (all modules) | [ADR-005-pwa-and-twa.md](ADR-005-pwa-and-twa.md) | ADR-005: Ship as a PWA, packaged for Google Play as a Trusted Web Activity | Accepted |
| M1 Auth Onboarding | [ADR-006-gis-token-client-in-memory-token.md](ADR-006-gis-token-client-in-memory-token.md) | ADR-006: Google Identity Services token client, access token in memory only, no refresh token, silent renewal with a "Tap to back up" fallback | Accepted |
| M1 Auth Onboarding | [ADR-007-one-indexeddb-per-google-sub.md](ADR-007-one-indexeddb-per-google-sub.md) | ADR-007: One IndexedDB database per Google account (`paisaflow-<sub>`) with a small device-level session pointer | Accepted |
| M1 Auth Onboarding | [ADR-008-onboarding-state-from-drive-meta.md](ADR-008-onboarding-state-from-drive-meta.md) | ADR-008: Onboarding and new-user state are derived from `paisaflow-meta.json` in Drive and the profile fields, not from a server flag | Accepted |
| M2 Dashboard | [ADR-009-client-side-dashboard-aggregation-and-chartjs.md](ADR-009-client-side-dashboard-aggregation-and-chartjs.md) | ADR-009: Client-side dashboard aggregation in pure functions, Chart.js charts recreated on theme and language change | Accepted |
| M3 Budget Planner | [ADR-010-budget-per-month-and-limit-rules.md](ADR-010-budget-per-month-and-limit-rules.md) | ADR-010: One budget plan per month, salary fallback chain, whole-rupee limits including fixed costs | Accepted |
| M4 Financial Tracker | [ADR-011-year-partitioned-entry-files.md](ADR-011-year-partitioned-entry-files.md) | ADR-011: Year-partitioned entry files paisaflow-entries-YYYY.json | Accepted |
| M4 Financial Tracker | [ADR-012-deterministic-ids-for-auto-posted-fixed-entries.md](ADR-012-deterministic-ids-for-auto-posted-fixed-entries.md) | ADR-012: Deterministic ids for auto-posted fixed entries and tombstone-aware posting | Accepted |
| M5 Reports | [ADR-013-in-browser-pdf-with-jspdf-autotable.md](ADR-013-in-browser-pdf-with-jspdf-autotable.md) | ADR-013: Build PDF reports in the browser with jsPDF + AutoTable, standard fonts (English/German only), charts rasterised from Chart.js canvases | Accepted |
| M5 Reports | [ADR-014-in-browser-excel-with-exceljs.md](ADR-014-in-browser-excel-with-exceljs.md) | ADR-014: Build Excel reports in the browser with ExcelJS, dates as UTC, real number formats | Accepted |
| M6 Settings | [ADR-015-per-user-categories-and-types-with-fixed-seed-ids.md](ADR-015-per-user-categories-and-types-with-fixed-seed-ids.md) | ADR-015: Per-user categories and types in meta with fixed seed ids, replacing shared admin config | Accepted |
| M6 Settings | [ADR-016-json-backup-download-and-restore-by-merge.md](ADR-016-json-backup-download-and-restore-by-merge.md) | ADR-016: JSON backup download and restore by merge | Accepted |
| M6 Settings | [ADR-017-delete-my-data-flow-and-order-of-operations.md](ADR-017-delete-my-data-flow-and-order-of-operations.md) | ADR-017: Delete my data flow and order of operations | Accepted |
| M7 Platform Storage Sync | [ADR-018-record-level-lww-merge-with-tombstones.md](ADR-018-record-level-lww-merge-with-tombstones.md) | ADR-018: Record-level last-write-wins merge with deviceId tie-break, tombstones and monotonic updatedAt | Accepted |
| M7 Platform Storage Sync | [ADR-019-in-app-i18n-dictionary.md](ADR-019-in-app-i18n-dictionary.md) | ADR-019: In-app i18n dictionary keyed by English text, instant re-render, Intl for dates | Accepted |
| M7 Platform Storage Sync | [ADR-020-security-csp-token-in-memory.md](ADR-020-security-csp-token-in-memory.md) | ADR-020: Security — CSP, access token in memory only, no secrets, local libraries, HTML-escape all user text | Accepted |
| Overall (all modules) | [ADR-021-github-pages-hosting.md](ADR-021-github-pages-hosting.md) | ADR-021: Host on GitHub Pages from the public repository | Accepted |
| Overall (all modules) | [ADR-022-vitest-and-playwright.md](ADR-022-vitest-and-playwright.md) | ADR-022: Vitest for unit and integration tests, Playwright for E2E | Accepted |
| Overall (all modules) | [ADR-023-python-fastapi-extras-backend.md](ADR-023-python-fastapi-extras-backend.md) | ADR-023: Python FastAPI backend for extras only | Accepted |
| Overall (all modules) | [ADR-024-svelte-5-typescript-spa.md](ADR-024-svelte-5-typescript-spa.md) | ADR-024: Svelte 5 + TypeScript SPA built with Vite | Accepted |
| M5 Reports | [ADR-025-export-library-upgrade.md](ADR-025-export-library-upgrade.md) | ADR-025: Upgrade jsPDF and AutoTable; accept the remaining ExcelJS advisories | Accepted |
