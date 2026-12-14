# M5 Reports — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M5 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `domain/reports.ts`, `export/pdf.ts` and `export/excel.ts` with in-memory data (no IndexedDB, no network); exporter tests load jsPDF / ExcelJS in Node or jsdom and read the result back (ExcelJS `xlsx.load`, jsPDF internal page count). Integration tests use a fake `store/local.ts` and mock Drive (DP §15.2). Manual tests run on a real Android phone with the TWA build and a desktop browser (DP §15.3). "Today" is 2026-12-13 (a Sunday) unless stated.

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M5-001 | FRD §8.1 Monthly | (a) `periodFor({type:'monthly', ym:'2026-02'})` (b) `ym = '2028-02'` (leap year) | (a) from 2026-02-01, to 2026-02-28; months ["2026-02"] (b) to 2028-02-29 |
| TC-M5-002 | FRD §8.1 Week | (a) `wk = '2026-12-13'` (Sunday) (b) `wk = '2026-12-07'` (Monday) (c) `wk = '2026-12-31'` | (a) and (b) from 2026-12-07 (Mon), to 2026-12-13 (Sun) (c) 2026-12-28 – 2027-01-03, months [2026-12, 2027-01] |
| TC-M5-003 | FRD §8.1 Custom | (a) from 2026-12-10, to 2026-12-01 (b) range 2026-12-01 – 2026-12-10; entries on 2026-11-30, 12-01, 12-10, 12-11 | (a) swapped to 2026-12-01 – 2026-12-10, no error (b) only 12-01 and 12-10 in `list` (inclusive both ends) |
| TC-M5-004 | FRD §8.1 Multi-month | fromYm 2026-12, toYm 2026-10 | Swapped: 2026-10-01 – 2026-12-31; months [10, 11, 12] |
| TC-M5-005 | FRD §8.1 Yearly | (a) year 2026 (b) Year field set to 1999, then 2101 | (a) 2026-01-01 – 2026-12-31; 12 months (b) clamped to 2000 and 2100 |
| TC-M5-006 | FRD §8.1 Loans | type loans; loans dated 2023 and 2026 | `allTime` true; both loans included; sub "All time" |
| TC-M5-007 | DP §6.4 | `yearsFor` of 2024-11-01 – 2026-01-31; loans with knownYears [2023, 2026] | [2024, 2025, 2026]; [2023, 2026] |
| TC-M5-008 | FRD §8.1 KPIs | (a) Worked example (LLD §8) (b) income 0, spent 4,000 | (a) income 55,000; spent 26,000; fixedSp 15,000; wants 3,000; needs 8,000; saved 29,000; rate 53 (b) rate 0 (no NaN / Infinity); saved −4,000 |
| TC-M5-009 | FRD §8.1 | (a) Monthly Dec 2026, today 13 Dec, spent 26,000 (b) Monthly Nov 2026 (past), spent 30,000 | (a) avgDay 2,000 (13 days, future days not counted) (b) avgDay 1,000 (30 days) |
| TC-M5-010 | FRD §8.1 Category filter | catId c-food, entries Food 800, Shopping 500, Salary 50,000 | `list` = Food + Salary; spent 800; income 50,000 |
| TC-M5-011 | FRD §8.1 | catId c-food with type multi, and with type loans | Filter ignored; all categories counted |
| TC-M5-012 | BRD M5 acceptance, FRD §8.1 | (a) Multi-month Oct–Dec; spent Oct 30,000, Nov 42,000, Dec 35,000; top Oct Rent, Nov Shopping, Dec Rent (b) a month with no expenses inside the range | (a) rank Nov #1, Dec #2, Oct #3; `per[].top` = Rent, Shopping, Rent (b) month is in `per` with rank null (shown "—") and not in `rank` |
| TC-M5-013 | FRD §8.1 salary changes | Salary Oct 50,000, Nov 50,000, Dec 55,000; Dec also Bonus 5,000 | salChanges = [{ym 2026-12, from 50,000, to 55,000}]; Dec extra 5,000; highlight "+Rs. 5,000 · Dec 2026 (Rs. 50,000 to Rs. 55,000)" in PDF text |
| TC-M5-014 | FRD §8.1 | (a) Expenses Mon 500, Sat 2,000, fixed rent on Sat 15,000 (b) 7 one-off expenses + 1 fixed with the highest amount | (a) dow[0] 500, dow[5] 2,000 (fixed excluded); highlight "Heaviest spending day" = Saturday (b) top5 = the 5 largest one-off; fixed not included |
| TC-M5-015 | FRD §8.1 Loans | Receivable 5,000 open, 3,000 settled; payable 4,000 open, 1,000 settled | toGet 5,000; got 3,000; lent 8,000; toPay 4,000; repaid 1,000; borrowed 5,000; Net 1,000 |
| TC-M5-016 | FRD §2.4, §8.1 | `loanStatus`: settled on 2026-12-02; open due 2026-12-10; open due 2026-12-20; open no due | "Settled on 2 Dec 2026"; "Overdue · due 10 Dec 2026"; "Pending · due 20 Dec 2026"; "Pending" |
| TC-M5-017 | FRD §8.1 charts | (a) `chartSpecs` for Monthly with a plan (b) for Multi-month (c) for Loans & dues (d) Custom range of 63 days, and of 62 days | (a) pTrend (daily), pCat, pMix, pDow, pBud (b) pTrend by month, pCat, pMix, pRank, pStack, pDow (c) only pLoan (d) `daily` false for 63, true for 62 |
| TC-M5-018 | DP R5 | Call `buildReport(params, {meta, entries, version: 7})` twice; then call with `version: 8` | Second call returns the same cached object; the call with version 8 builds a new object |
| TC-M5-019 | FRD §8.2, REP-06 | (a) `fileName` Monthly Dec 2026, ext pdf (b) Custom range 1 Dec 2026 – 7 Dec 2026, ext pdf | (a) "PaisaFlow Monthly report Dec 2026.pdf" (b) "PaisaFlow Custom days report 1 Dec 2026 - 7 Dec 2026.pdf" |
| TC-M5-020 | FRD §8.2 | Loans & dues, ext xlsx; Category report for "Food & drinks" | "PaisaFlow Loans dues report All time.xlsx"; "PaisaFlow Category report Food drinks …" (no `&`, `·`, double spaces) |
| TC-M5-021 | FRD §8.2 | Category name of 120 Latin letters; another in Malayalam script | Name without extension ≤ 90 chars, no trailing space; Malayalam name removed, only allowed characters remain |
| TC-M5-022 | REP-07, ADR-013 | `pdfText("₹ → നന്ദി – Müller")`; `pdfMoney(-120000, '₹')` | "? to ????? - Müller" (one `?` per character); "-Rs. 1,20,000" |
| TC-M5-023 | REP-04 | `makePdf` for Multi-month (3 months) | A4 (595 × 842 pt); page 1 text has title and "PaisaFlow"; KPI labels INCOME … AVG / DAY; "Monthly statement" table with "Total" foot row; every page ends "Page i of n" |
| TC-M5-024 | REP-07 | Same report with `lang 'de'`, then with `lang 'ml'` | PDF labels and the footer that have a German dictionary row come from `t(key, 'de')` ("PaisaFlow-Bericht", "Seite"), month names from Intl `de`; strings with no German row stay English until translated (D-01), including "All time" and the "of" in "Seite 1 of 3"; with ml the PDF text is English |
| TC-M5-025 | REP-04, ADR-013 | Fake chart with spies, animation running | `chartImage` calls `stop()` then `update('none')` before `toDataURL('image/png')`; missing chart → null and no image |
| TC-M5-026 | REP-05 | `makeXlsx` Monthly; read back | Sheets Summary, Categories, Entries, Loans (no Statement); each data sheet frozen at `ySplit 4`; row 4 bold |
| TC-M5-027 | REP-05 | `makeXlsx` Multi-month; and Loans & dues | Multi: Summary, Statement, Categories, Entries, Loans; Statement has Total row. Loans: Summary, Loans only |
| TC-M5-028 | REP-05, ADR-014 | Entry dated 2026-12-05; run with `TZ=Asia/Kolkata` and `TZ=America/Los_Angeles` | Cell value is `Date.UTC(2026, 11, 5)`, numFmt `dd mmm yyyy`; serial identical in both time zones |
| TC-M5-029 | REP-05 | Money 12,000 and savings rate 53 | Money cell value 12000 with numFmt `"₹"#,##0;[Red]-"₹"#,##0`; rate cell 0.53 with `0%` |
| TC-M5-030 | REP-05 | (a) Note of 200 characters; category "Rent" (b) `sheetName('Summary: Jan/Feb [x] very long name over limit')` | (a) Note column width 46, `wrapText` true; Category width 11 (longest text "Category" + 3; never below 10); no column > 60 (b) no `: / [ ]`; length ≤ 31 |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M5-101 | REP-01, DP §6.4 | Local has 2026 only. (a) Open Yearly 2024 (b) open it again | (a) `sync.ensureYears([2024])` downloads `paisaflow-entries-2024.json` from mock Drive once; entries written to IndexedDB; preview shows 2024 data (b) no Drive call; preview from the local copy |
| TC-M5-102 | DP §6.4, OP-M5-6 | Offline; Multi-month Nov 2025 – Jan 2026 with only 2026 local | Preview of local data; note about older entries shown; no crash |
| TC-M5-103 | REP-02 superseded, FRD §8.1 | (a) Render S7 (b) choose type Multi-month, then Loans & dues | (a) no user / member / everyone control in the DOM; header line shows the profile name (b) Category select hidden for both; Loans & dues also hides "Include all transactions" |
| TC-M5-104 | REP-03, WF-05 | Pick Monthly Dec 2026 with data | Paper shows header, 6 KPI tiles, charts, highlights, Category breakdown with Budget / Used columns |
| TC-M5-105 | FRD §8.2 | Click PDF; `showSaveFilePicker` stub resolves | Note "PDF saved."; file name passed as `suggestedName` |
| TC-M5-106 | FRD §8.2 | Click Excel; picker stub rejects with `AbortError` | Note "Download cancelled." |
| TC-M5-107 | FRD §8.2 | (a) Picker stub rejects `{ name: 'NotAllowedError' }` (b) `makeXlsx` throws (c) jsPDF script fails to load (d) ExcelJS script fails to load | (a) "Could not save the file here (NotAllowedError)." (b) "Could not save the file here (build)."; buttons enabled again (c) "PDF library did not load. Check your connection and reload." (d) "Excel library did not load. Check your connection and reload." |
| TC-M5-108 | FRD §8.2 | No `showSaveFilePicker` (Android path); click Excel | Anchor with `download` = file name clicked; note "Excel file saved."; object URL revoked later |
| TC-M5-109 | FRD §8.1, §11.2 | (a) Monthly period with no entries (b) Loans & dues with no loan entries (c) entry whose category was deleted | (a) "No entries in this period."; no charts; PDF still has header and page numbers (b) KPI tiles at ₹0 and "No loans yet." (c) shown as "Uncategorised", in grey, in preview, PDF and Excel |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M5-201 | NFR-01 | Multi-month of 12 months, ~3,000 entries, "Include all transactions" on; mid-range Android phone | Preview updates ≤ 300 ms after a control change; PDF saved ≤ 5 s after tap |
| TC-M5-202 | REP-04 | Tap PDF immediately after changing the report (charts still animating) | All chart images in the PDF are complete, not half-drawn |
| TC-M5-203 | REP-05, BRD M5 acceptance | Open the .xlsx in Excel, LibreOffice and Google Sheets | Readable columns; no text overflowing into neighbouring cells; ₹ and % shown; dates correct |
| TC-M5-204 | REP-07, LNG-02 | Switch to Malayalam, Hindi, Kannada, Tamil, German; download PDF each time | Screen in that language; PDF English (German for German) with no broken glyphs |
| TC-M5-205 | DP §15.3, OP-M5-1 | Android TWA build (internal track): download PDF and Excel | File appears in Downloads and opens; note shown. Record Chrome version; if the download does not start, raise a defect for the Web Share fallback |
| TC-M5-206 | NFR-02, NFR-03 | 360 px width; keyboard only; screen reader | Settings above preview; tables scroll inside the paper; all controls reachable; note read out by `aria-live` |
