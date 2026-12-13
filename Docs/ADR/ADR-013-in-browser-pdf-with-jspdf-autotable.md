# ADR-013: Build PDF reports in the browser with jsPDF + AutoTable, standard fonts (English/German only), charts rasterised from Chart.js canvases

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M5 Reports |
| Sources | FRD §1.3, §8.2; BRD REP-04, REP-07; NFR-01; DP §1, §13.2; Design/PaisaFlow-mockup.html (`makePdf`, `chartImg`, `pdfMoney`, `ascii`) |

## Context

- There is no server (ADR-001), so the PDF must be generated on the device, also offline.
- The PDF needs a branded header, KPI tiles, charts, tables with totals and page numbers (REP-04), in ≤ 5 s (NFR-01).
- jsPDF's standard fonts (Helvetica, WinAnsi encoding) cannot show Indic scripts or the ₹ sign. Embedding Unicode fonts for five scripts would add several MB and need complex text shaping that jsPDF does not do.
- The screen already shows the charts with Chart.js. Chart.js animates for 800 ms; a canvas captured mid-animation gives a half-drawn chart.

## Decision

1. Generate the PDF with **jsPDF 2.5.1 + jspdf-autotable 3.8.2** (versions pinned as in the mockup), installed from npm, bundled by Vite and loaded lazily with `import()` on the first PDF tap (ADR-024) (CSP `script-src 'self'`, DP §13.2).
2. Use only the standard **Helvetica** font. PDF text is **English**, or **German** when German is the selected language (REP-07); the screen keeps the chosen language. Amounts print as `Rs. 1,20,000` (no ₹ glyph); characters outside Latin-1 (except €) become `?` (`pdfText`).
3. Charts are **rasterised from the on-screen Chart.js canvases**: `chart.stop()`, `chart.update('none')`, then `canvas.toDataURL('image/png')`, so the final frame is always captured.
4. Layout: A4 portrait in points, 40 pt margins, blue header band, KPI tile row, charts two per row (wide charts full width), AutoTable sections with a Total foot row, footer "PaisaFlow report" and "Page i of n" on every page.
5. The exporter returns a `Blob`; saving and the messages are done by the view (`saveFile`).

## Consequences

- Works offline and keeps all data on the device.
- Small, fast PDFs; no font files to ship.
- User-typed text in Indic scripts shows as `?` in the PDF (OP-M5-4); the Excel file keeps it.
- Chart axis labels inside images follow the screen language and the screen size (OP-M5-5).
- jsPDF + AutoTable add about 400 KB, loaded only when needed and cached by the service worker.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Embed Unicode fonts (Noto Malayalam, Devanagari, Kannada, Tamil) | Several MB; jsPDF does not shape Indic scripts correctly. |
| `window.print()` / browser "Save as PDF" | No control over page layout, page numbers or file name; poor on Android. |
| Server-side PDF rendering | No server in this architecture (ADR-001). |
| Re-draw charts off-screen at fixed size for the PDF | Better resolution and language, but more code; FRD asks to capture the charts. Possible later. |
