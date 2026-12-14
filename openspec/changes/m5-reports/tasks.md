# Tasks

One task per plan task, same order. Steps (failing test, implement, pass, commit) are in [M5-Reports-Plan.md](../../../Docs/Development-Plan/M5-Reports-Plan.md); do not copy them here. Where design.md Decisions override the plan text, follow design.md. Vitest and Playwright titles start with the QA id, else the Test-Spec id.

## 1. Report types and period rules (plan Task 1)

- [ ] 1.1 Create `src/domain/reports.ts` with types (`Model` includes `categories: Category[]` and `types: TypeRec[]`, type-only imports from `store/local.ts`), `REPORT_TYPES`, `periodFor`, `yearsFor`. Test: `src/domain/reports.test.ts`. Covers "Report type", "Monthly and week periods", "Custom days period", "Multi-month and yearly periods"; TC-M5-001, 002, 003a, 004, 005a, 006, 007; QA TC-M5-P02, P03, N01, N02.

## 2. Totals, filter, averages (plan Task 2)

- [ ] 2.1 Add `buildReport` (list, category filter, KPIs, cats, avgDay, daily) to `src/domain/reports.ts`; copy `meta.categories` and `meta.types` onto `Model.categories` / `Model.types`; update `Docs/LLD/M5-LLD.md` §2 and §3.4. Test: `src/domain/reports.test.ts`, asserting both lists are on the model. Covers "Report figures", "Category filter and category report"; TC-M5-003b, 008, 009, 010, 011, 109c; QA TC-M5-P04, P07.

## 3. Statement, ranking, loans, budget (plan Task 3)

- [ ] 3.1 Add per-month statement, rank, salary changes, weekday totals, top 5, loans, `loanStatus` and budget to `src/domain/reports.ts`. Open loans are `status !== 'settled'`; budget gets the month's unfiltered entries and is shown only when `saved`. Test: `src/domain/reports.test.ts`, including a stray `pending` status and a category-filtered month with a plan. Covers "Multi-month comparison", "Loans and dues report", "Loan status text", "Report figures"; TC-M5-006, 012, 013, 014, 015, 016; QA TC-M5-P05, P06.

## 4. Titles, highlights, chart specs, cache (plan Task 4)

- [ ] 4.1 Add titles, period text, `highlights(model, fmtMoney, fmt)`, `chartSpecs` and the 8-entry cache (key includes account `sub`) to `src/domain/reports.ts`; "Top category <name>" comes from a live record in `model.categories`, else `fmt.t('Uncategorised')`; update `Docs/LLD/M5-LLD.md` §3.4. Test: `src/domain/reports.test.ts`, including a second account with the same params, today and version, and a deleted top category. Covers "Preview", "Report figures", "Multi-month comparison"; TC-M5-006, 013, 014, 017, 018, 109c; QA TC-M5-P06.

## 5. File name (plan Task 5)

- [ ] 5.1 Add `fileName` to `src/domain/reports.ts`. Test: `src/domain/reports.test.ts`. Covers "File names"; TC-M5-019, 020, 021; QA TC-M5-P08, N10.

## 6. PDF export (plan Task 6)

- [ ] 6.1 Add `jspdf@2.5.1` and `jspdf-autotable@3.8.2` (exact pins, run `npm audit` and report) and create `src/export/pdf.ts` (`makePdf`, `chartImage`, `pdfText`, `pdfMoney`, `ExportCtx`): dates and titles from structured fields in English or German, category names from live records in `model.categories` else `t('Uncategorised', {}, pdfLang)`, `highlights` called with `fmt.t` bound to `pdfLang`, `chartImage` null for a missing canvas; composite texts (footer, "generated", loan status) assembled from existing dictionary rows per design.md, `t('of')` for " of "; update the TC-M5-024 Expected Result in `Docs/Test-Spec/M5-Test-Spec.md`. Test: `src/export/pdf.test.ts`, including a destroyed chart, and for `lang 'de'` the footer ("PaisaFlow-Bericht", "Seite 1 of n") as well as "Monatsauszug". Covers "PDF download", "PDF language", "Unknown category", "Empty report", "Loan status text"; TC-M5-022, 023, 024, 025, 109a/c; QA TC-M5-P08, P09, P10, N06.

## 7. Excel export (plan Task 7)

- [ ] 7.1 Add `exceljs@4.4.0` (exact pin) and create `src/export/excel.ts` (`makeXlsx`, `excelDate`, `sheetName`): `t()` on app strings only, user text raw, Category via `catLabel(catId, model.categories)`, Group from the live category's `grp`, Type from a live record in `model.types` else "Uncategorised", separate "Status" and "Settled on" cells, `ctx.cur` from `prefs.currency`. Test: `src/export/excel.test.ts`, including a note equal to a dictionary key and a settled loan. Covers "Excel download", "Excel content rules", "Unknown category"; TC-M5-026, 027, 028, 029, 030, 109c; QA TC-M5-P05, P11.

## 8. Data loading, save, export messages (plan Task 8)

- [ ] 8.1 Create `src/views/Reports.svelte` `<script module>` with `loadReportData` (local data first, older year afterwards, failed year not re-asked; passes `sub` and `version`), `saveFile` and `exportReport`. Test: `src/views/Reports.test.ts`, including local data returned before `ensureYears` resolves. Covers "Older years", "Saving and messages", "Export failures"; TC-M5-101, 102, 105, 106, 107, 108; QA TC-M5-P08, N07, N08, N09, N11.

## 9. S7 screen and e2e journeys (plan Task 9)

- [ ] 9.1 Add the component to `src/views/Reports.svelte` (settings, preview per mockup `reportPaper`, chart registry with the axis and label fixes, await charts before `makePdf`, discard stale loads, pass `buildReport` a `$state.snapshot` of the params, ignore empty or invalid month/date values with `isYm` / `isRealDate` and the 2000–2100 year bound), mount it at `#reports` in `src/App.svelte`, add missing keys to `src/i18n/dict.ts`, update `Docs/LLD/M5-LLD.md` §1 and §6 (including the empty/invalid month and date rule). Tests: `tests/e2e/M5-reports.spec.ts` using `tests/e2e/seed.ts`, desktop and mobile, failing on CSP console errors, including a step that clears Month and a date field and finds the preview unchanged; `src/views/Reports.test.ts`. Covers "Reports route", "Cleared or malformed month and date fields", "Report type", "Include all transactions", "Category filter and category report", "Preview", "Empty report", "PDF download", "PDF language", "Excel download"; TC-M5-005b, 103, 104, 105, 106, 108, 109a/b/c; QA TC-M5-P01, P08, P10, P11, N03, N04, N05, N06, N07, N11.

## 10. Full-module verification (plan Task 10)

- [ ] 10.1 `npm run check` 0 errors and warnings; `npm test` and `npm run e2e` (all specs, both projects) green; `npm run build` keeps jspdf and exceljs out of the entry chunk; smoke both downloads on `vite preview`; update `Docs/LLD/PaisaFlow-Overall-LLD.md` §7, the Translation backlog in `Docs/Development-Plan/Decisions.md` and changed M5 QA rows. Tests: `src/domain/reports.test.ts`, `src/export/pdf.test.ts`, `src/export/excel.test.ts`, `src/views/Reports.test.ts`, `tests/e2e/M5-reports.spec.ts`. Covers all QA cases TC-M5-P01…P11, N01…N11; TC-M5-201…206 stay manual.
