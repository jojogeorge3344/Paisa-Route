# M5 Reports — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M5 TDD | 1.0 | 13 December 2026 | Draft for development | M5 Reports (screen S7) |

## 1. Purpose

Give the user ready-made reports with charts that can be previewed on screen and downloaded as **PDF** and **Excel** (BRD §6, FRD §8). Everything runs in the browser: the report data set is built from the local store, charts are drawn with Chart.js, and the files are generated with jsPDF + AutoTable and ExcelJS. There is no server. This document fixes the scope, the requirements covered, the technical decisions and the dependencies of the module. Structure is in *M5-HLD*, functions in *M5-LLD*, tests in *M5-Test-Spec*.

## 2. Scope

| In scope | Out of scope |
|---|---|
| S7 Reports screen: "Report settings" card (type, period controls, category filter, "Include all transactions"), PDF and Excel buttons, on-screen preview ("paper") | User / member / everyone selector (REP-02, superseded by ADR-001) |
| Seven report types (FRD §8.1): Monthly, Week-wise, Custom days, Multi-month comparison, Yearly, Category, Loans & dues | Dashboard charts and filters (M2) |
| Period rules, KPIs, highlights, charts and tables as pure functions in `domain/reports.ts` | Budget maths (M3 — reused through `budgetFor`) |
| PDF export (A4) in `export/pdf.ts` | Drive download of year files (M7 `store/sync.ts`; M5 only asks for a year) |
| Excel export (.xlsx) in `export/excel.ts` | Chart helper and colour tokens (M7 `ui/*.svelte`) |
| File name rule and save / download messages (FRD §8.2) | Backup JSON download (M6) |
| Loading older years on demand before a report is built (DP §6.4, R5) | Fonts for Indic scripts inside PDFs (not possible with standard PDF fonts, REP-07) |

## 3. Requirements covered

| ID | Summary | Priority |
|---|---|---|
| REP-01 | Report type selector, period controls per type, optional category filter; older years fetched on demand | Must |
| REP-02 | Admin runs reports for a member or everyone | **Superseded by ADR-001** (single user, no selector) |
| REP-03 | On-screen preview with KPI tiles, highlights and charts before download | Must |
| REP-04 | PDF: branded header, KPIs, charts as images captured after animation ends, tables with totals, page numbers | Must |
| REP-05 | Excel: sheets Summary, Statement, Categories, Entries, Loans; ₹ and % formats; frozen bold header; widths fit content; wrap; dates correct (UTC) | Must |
| REP-06 | File name "PaisaFlow <report title> <period>.pdf/.xlsx", letters, digits, spaces, hyphens, max 90 characters | Should |
| REP-07 | PDF text in English (German when German is selected); screen follows chosen language | Must |
| FRD §2.5 WF-05 | Open Reports → pick type + period → build data set + charts → preview → PDF or Excel → file saved | — |
| FRD §8.1 | Report types, controls, period rules, sections and charts | — |
| FRD §8.2 | Export rules and the four messages "PDF saved." / "Excel file saved." / "Download cancelled." / "Could not save the file here (<code>)." | — |
| NFR-01 | Filter/chart update ≤ 300 ms for 12 months; PDF ≤ 5 s | — |
| DP §6.4, R5 | Older years downloaded on demand and cached; reports cache computed results | — |
| DP §15.3 | PDF and Excel downloads tested on Android (TWA) | — |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| PDF built in the browser with jsPDF + AutoTable using the standard Helvetica font, so PDF text is English or German only; amounts printed as "Rs." because Helvetica has no ₹ glyph; charts rasterised from the on-screen Chart.js canvases after their animation is stopped | **ADR-013** |
| Excel built in the browser with ExcelJS; dates written as UTC midnight `Date` values with a date format; money and percent as numbers with number formats; header row bold and frozen; column widths from content | **ADR-014** |
| Report data comes only from `store/local.ts`; views never call Drive. Missing older years are requested from `store/sync.ts`, which downloads and caches them | ADR-001, ADR-002 |
| Pure domain function `buildReport(params, data, today)` returns one model used by the preview, the PDF and the Excel file, so all three always show the same numbers | ADR-024 |
| Export libraries are bundled locally (pinned jsPDF 4.2.1, jspdf-autotable 5.0.9, ExcelJS 4.4.0 as in the mockup except jsPDF and AutoTable, ADR-025) and loaded lazily on the first export | DP §13.2 CSP, ADR-004 |

## 5. Dependencies

| Depends on | For |
|---|---|
| M7 `store/local.ts` | `getMeta()` (profile name, prefs, categories, types, fixed, budgets), `entriesBetween(from, to)`, `knownYears()` (local years ∪ Drive year files in `device.fileIds` ∪ current year; Loans & dues "All time"), `dataVersion()` (change counter; the view passes it to `buildReport` as `data.version` for the result cache) |
| M7 `store/sync.ts` | `ensureYears(years) → { ok, missing: number[], reason }`: downloads `paisaflow-entries-YYYY.json` for known years not yet synced and caches them (DP §6.4); unknown years are skipped, not missing |
| M7 `i18n` | `t(key, lang?)`, Intl month and weekday names; PDF calls `t` with an explicit language (`en` or `de`) |
| M7 `ui/*.svelte` | `chart(id, cfg)` helper and the `charts` registry, toast / note area |
| M3 `domain/budget.ts` | `budgetFor(meta, entries, ym)` for "Budget vs actual" in the Monthly report |
| M4 | Entry kinds, loan `status` (`open` / `settled`), `settledOn`, `fixedId` |
| Libraries | Chart.js (already used by M2), jsPDF + AutoTable, ExcelJS |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M5-1 | **Android TWA downloads.** `showSaveFilePicker` does not exist on Android Chrome, so the app falls back to a `blob:` URL with `<a download>`. It is not confirmed that every Chrome version used by the TWA hands a `blob:` download to the Android download manager, and on this path the app cannot detect "cancel" or failure. | Test on a real phone with the TWA build (TC-M5-205, DP §15.3). If it fails, add a Web Share fallback (`navigator.share({ files })`). On the anchor path "PDF saved." / "Excel file saved." means "handed to the browser". |
| OP-M5-2 | FRD §8.1 gives Multi-month controls "From month, To month"; the mockup uses month chips ("none picked = all months"). | Follow the FRD (From / To month, whole months, swapped if reversed, default the last 3 months). |
| OP-M5-3 | FRD §8.2 lists Excel sheets Summary, Statement, Categories, Entries, Loans; the mockup also writes "Charts" and "Fixed expenses" sheets and calls Entries "Transactions". | Follow the FRD list. Statement is written when the report covers more than one month (Multi-month, Yearly, long Custom ranges). |
| OP-M5-4 | User-typed text (notes, person names, category names) in Malayalam, Hindi, Kannada or Tamil cannot be shown by standard PDF fonts. | PDF replaces characters outside Latin-1 with "?"; Excel keeps the original text. Confirm with the business owner. |
| OP-M5-5 | Chart images in the PDF are taken from the on-screen canvases, so their axis labels are in the screen language (e.g. Malayalam) while PDF text is English/German, and resolution depends on screen size. | Accept for v1 (FRD says "captured"). Later option: redraw charts off-screen in the PDF language. |
| OP-M5-6 | The FRD has no message for "an older year could not be downloaded (offline)", for a library that failed to load, or for the idle note under the buttons. | Use the mockup texts for libraries ("PDF library did not load. Check your connection and reload." / "Excel library did not load. Check your connection and reload."); propose "Some older entries are not on this device yet. Connect to the internet to include them." and the idle note "Excel has separate sheets for summary, statement, categories, entries and loans." — needs translation and sign-off. |
| OP-M5-7 | Mockup Loans & dues report shows the Custom From–To as its period. | Period text is "All time" (FRD §8.1). |
| OP-M5-8 | Function names `ensureYears`, `knownYears`, `entriesBetween`, `dataVersion` are assumed from M7. | Aligned with M7-LLD §1, §4.5, §6.9: `knownYears` and `dataVersion` are on `store/local.ts`, `ensureYears` on `store/sync.ts`. |
| OP-M5-10 | FRD §8.1 says Custom days is "As Monthly", which includes budget vs actual, but a custom range can span parts of several months and a plan is per month. | Budget vs actual (chart and Budget / Used columns) only in the Monthly report, as in the mockup. |
| OP-M5-9 | Excel text language is not specified. | Excel follows the selected language (Unicode works in .xlsx); only the PDF is limited to English/German (REP-07). File names are always built from the English title and period. |
