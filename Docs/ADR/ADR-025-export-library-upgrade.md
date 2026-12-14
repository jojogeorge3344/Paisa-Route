# ADR-025: Upgrade jsPDF and AutoTable; accept the remaining ExcelJS advisories

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 14 December 2026 |
| Scope | M5 Reports |
| Supersedes | The jsPDF and AutoTable versions in ADR-013 and ADR-020. All other decisions there stand |

## Context

`npm audit --omit=dev` on the versions pinned from the mockup reported 11 findings (1 critical, 4 high, 6 moderate).

## Decision

1. Pin **jsPDF 4.2.1** and **jspdf-autotable 5.0.9**. This clears the critical and the jsPDF and DOMPurify findings.
2. Keep **ExcelJS 4.4.0** (ADR-014). It is the latest release; the only "fix" npm offers is a downgrade to 1.7.0.

## Accepted findings (8: 2 high, 6 moderate)

All come from ExcelJS dependencies:

- `unzipper` (Zip Slip, a file write when unpacking): the app only writes workbooks and never loads one.
- `uuid` (bounds check when a `buf` argument is passed): ExcelJS calls `v4()` with no arguments.
- `glob`, `rimraf`, `archiver`: Node file-system code; the app runs in the browser.

npm `overrides` are not used: the browser loads the prebuilt `exceljs.min.js`, so overrides would hide the findings without changing what ships.

## Consequences

- The mockup still loads the old versions from a CDN; it is a design reference, not shipped code.
- Revisit when ExcelJS publishes a new release, or before the app ever reads an uploaded workbook.
