# Proposal: M5 Reports

## Why

`#reports` still shows the placeholder, so a user cannot review a week, month, year or their loans, or take that data out as a file. S7 gives a preview and PDF / Excel downloads from one report model (FRD §8, BRD §6). All the data contracts it needs (M2, M3, M4, M6, M7) are merged.

## What Changes

- New pure domain module `src/domain/reports.ts`: seven report types, periods, figures, highlights, chart list, file names.
- New exporters `src/export/pdf.ts` and `src/export/excel.ts`, with libraries loaded on first use.
- New screen `src/views/Reports.svelte` (S7), mounted by `src/App.svelte` at `#reports`: report settings, preview with charts, PDF and Excel buttons, on-demand loading of older years.
- New exact-pinned dependencies `jspdf@4.2.1`, `jspdf-autotable@5.0.9`, `exceljs@4.4.0` (ADR-013, ADR-014).
- Docs in the same change: M5-LLD, Overall LLD §7 where a signature differs, the translation backlog, QA rows whose Expected Result changes.

## Capabilities

### New Capabilities
- `reports`: screen S7, its report types, figures, preview, charts, PDF and Excel downloads, file names and messages.

### Modified Capabilities
- None. The `#reports` route is an ADDED requirement of `reports`; `app-shell` routing is unchanged.

## Out of scope

- REP-02: user / member / everyone selector (superseded, ADR-001).
- Fonts for Indic scripts inside PDFs (REP-07, ADR-013); redrawing charts off-screen in the PDF language (OP-M5-5).
- "Charts" and "Fixed expenses" Excel sheets (OP-M5-3); Multi-month chips (OP-M5-2).
- Web Share fallback, unless TC-M5-205 fails (OP-M5-1).
- BRD §1.3 items: bank / UPI / SMS import, payments or transfers, native apps, multi-currency conversion, reminders.
- Owned elsewhere: Dashboard charts (M2), budget maths (M3), year-file download (M7), backup JSON (M6).
- Manual-only checks TC-M5-201…206.

## Impact

- Code: `src/domain/reports.ts`, `src/export/pdf.ts`, `src/export/excel.ts`, `src/views/Reports.svelte`, `src/App.svelte`, `src/i18n/dict.ts`.
- Dependencies: the three packages above (`package.json`, `package-lock.json`).
- Tests: Vitest beside each new file and `tests/e2e/M5-reports.spec.ts`; the existing e2e suite must stay green.
- Read-only module: no writes. No backend (ADR-023); CSP unchanged.

## References

- LLD: [Docs/LLD/M5-LLD.md](../../../Docs/LLD/M5-LLD.md), [Overall LLD §3, §7](../../../Docs/LLD/PaisaFlow-Overall-LLD.md)
- Test-Spec: [Docs/Test-Spec/M5-Test-Spec.md](../../../Docs/Test-Spec/M5-Test-Spec.md)
- QA cases: [Docs/Testcase/MD/M5-Reports-Testcases.md](../../../Docs/Testcase/MD/M5-Reports-Testcases.md)
- Plan: [Docs/Development-Plan/M5-Reports-Plan.md](../../../Docs/Development-Plan/M5-Reports-Plan.md), [Decisions.md](../../../Docs/Development-Plan/Decisions.md)
- Analysis: [.paisaflow/m5/01-requirements.md](../../../.paisaflow/m5/01-requirements.md), [.paisaflow/m5/02-architecture.md](../../../.paisaflow/m5/02-architecture.md)
- OP-M5-1…10: [Docs/TDD/PaisaFlow-Overall-TDD.md §9](../../../Docs/TDD/PaisaFlow-Overall-TDD.md); ADRs via [Docs/ADR/index.md](../../../Docs/ADR/index.md)
- Mockup: [Design/PaisaFlow-mockup.html](../../../Design/PaisaFlow-mockup.html)
