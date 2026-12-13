# ADR-014: Build Excel reports in the browser with ExcelJS, dates as UTC, real number formats

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M5 Reports |
| Sources | FRD §1.3, §8.2; BRD REP-05, REP-06; DP §1, §13.2; Design/PaisaFlow-mockup.html (`makeXlsx`) |

## Context

- The Excel file must be generated on the device (no server, ADR-001).
- REP-05 asks for formatted sheets, currency and percent formats, frozen headers, widths that fit content, no overlapping text, and dates correct for the user's time zone.
- A JavaScript `Date` for a local day (e.g. `new Date(2026, 11, 5)` in India) is 2026-12-04T18:30Z. Spreadsheet libraries that convert through UTC would then show 4 Dec instead of 5 Dec.
- Users want to recalculate in Excel, so amounts must be numbers, not text.

## Decision

1. Generate the workbook with **ExcelJS 4.4.0**, installed from npm, bundled by Vite and loaded lazily with `import()` on the first Excel tap (ADR-024).
2. Sheets: **Summary**, **Statement** (when the report covers more than one month), **Categories**, **Entries**, **Loans** (FRD §8.2). Loans & dues writes Summary and Loans only.
3. Dates are written as **UTC midnight** `new Date(Date.UTC(y, m − 1, d))` with format `dd mmm yyyy`, so the serial is the same in every time zone.
4. Money is written as integers with format `"₹"#,##0;[Red]-"₹"#,##0` (symbol from `prefs.cur`); percentages as fractions with `0%`.
5. Header row on row 4: bold, white on blue, **frozen** (`ySplit: 4`), auto-filter. Title rows 1–2 are merged across the table width so nothing overlaps.
6. Column width = longest text + 3, at least 10, at most 60 (46 for wrap columns such as Note and Detail, which get `wrapText`).
7. Sheet text follows the selected language (Unicode works in .xlsx); sheet names are cleaned of `\ / * ? : [ ]` and cut to 31 characters.

## Consequences

- Correct dates and real numbers in Excel, LibreOffice and Google Sheets.
- ExcelJS is about 1 MB; it is loaded only when needed and cached by the service worker.
- Width is estimated from character count, so very wide glyphs may still need a manual widen; wrap columns prevent overflow.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| CSV export | No formats, sheets, frozen header or widths (fails REP-05). |
| SheetJS community edition | Styling (bold, fills, frozen panes with formats) needs the paid edition. |
| Local-time `Date` values | Day shifts by one in time zones east of UTC. |
| Dates as text `"2026-12-05"` | Not sortable or filterable as dates in Excel. |
