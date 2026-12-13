# M5 Reports — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M5 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> V["views/Reports.svelte<br/>S7 Reports"]
  V --> R["domain/reports.ts<br/>periodFor, buildReport, fileName"]
  R --> B["domain/budget.ts (M3)<br/>budgetFor"]
  V --> L["store/local.ts (M7)"]
  V --> SY["store/sync.ts (M7)<br/>ensureYears"]
  SY -.-> DRV[("Drive entries-YYYY.json")]
  SY --> L
  L --> IDB[("IndexedDB meta + entries")]
  V --> CH["ui/*.svelte<br/>Chart.js charts"]
  V --> P["export/pdf.ts<br/>jsPDF + AutoTable"]
  V --> X["export/excel.ts<br/>ExcelJS"]
  P --> CH
  P --> R
  X --> R
  V --> F[["Browser download<br/>save picker or a download"]]
```

## 2. Components

| Component | Responsibility |
|---|---|
| `views/Reports.svelte` | Render S7: settings card and preview paper; keep report parameters in view state; make sure the needed years are local; draw charts; on PDF / Excel tap, call the exporter, then `saveFile` and show the message in the note under the buttons (`aria-live`). |
| `domain/reports.ts` | Pure functions, no DOM, no storage: `periodFor`, `yearsFor`, `buildReport`, `highlights`, `chartSpecs`, `loanStatus`, `fileName`. One model feeds preview, PDF and Excel. |
| `export/pdf.ts` | `makePdf(model, ctx) → Blob`: A4 portrait, branded header, KPI tiles, chart images, AutoTable tables with totals, page numbers; text in `en` or `de`. Lazy-loads jsPDF + AutoTable. |
| `export/excel.ts` | `makeXlsx(model, ctx) → Blob`: workbook with Summary, Statement, Categories, Entries, Loans sheets. Lazy-loads ExcelJS. |
| `store/local.ts` (M7) | `getMeta()`, `entriesBetween(from, to)`, `knownYears()` (local years ∪ Drive year files ∪ current year; for "All time"), `dataVersion()`. |
| `store/sync.ts` (M7) | `ensureYears(years)` downloads missing year files, writes them to IndexedDB (DP §6.4) and resolves `{ ok, missing, reason }`. |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Entries in the period (income, expense, saving, receivable, payable) | `entries` store, index `date`; older years from Drive on demand | R |
| Categories (name, color, kind, grp), types | `meta.categories[]`, `meta.types[]` | R |
| Budget plan of the month (Monthly only) | `meta.budgets[]` via M3 `budgetFor` | R |
| Profile name (header line), `prefs.lang`, `prefs.cur` | `meta.profile`, `meta.prefs` | R |
| Report parameters | View state only (not stored, not synced) | — |

M5 writes nothing to IndexedDB or Drive itself. Downloaded older year files are cached by M7.

## 4. Main flows

### 4.1 Open S7 and preview (WF-05 steps 1–3)

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Reports.svelte
  participant R as domain/reports.ts
  participant S as store/sync.ts
  participant L as store/local.ts
  U->>V: open #reports, pick type and period
  V->>R: periodFor(params, today), yearsFor(period)
  R-->>V: from, to, years
  V->>S: ensureYears(years)
  Note over S: years already in IndexedDB return at once
  S-->>V: ok, missing years (empty when online), reason
  V->>L: getMeta(), entriesBetween(from, to)
  L-->>V: meta, entries
  V->>R: buildReport(params, data, today)
  R-->>V: model (cached by params + dataVersion)
  V-->>U: paper: header, KPI tiles, charts, highlights, tables
```

### 4.2 Download PDF (WF-05 steps 4–6)

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Reports.svelte
  participant P as export/pdf.ts
  participant C as Chart.js charts
  participant B as Browser
  U->>V: tap PDF
  V->>P: makePdf(model, lang en or de)
  P->>P: load jsPDF + AutoTable (first time only)
  P->>C: stop animation, update none, toDataURL png
  C-->>P: chart images
  P->>P: header, KPI tiles, charts, tables with totals, page numbers
  P-->>V: Blob application/pdf
  V->>B: saveFile(fileName + .pdf, blob)
  alt saved
    B-->>V: ok
    V-->>U: "PDF saved."
  else user cancels picker
    B-->>V: AbortError
    V-->>U: "Download cancelled."
  else other error
    B-->>V: error code
    V-->>U: "Could not save the file here (code)."
  end
```

### 4.3 Download Excel

Same as 4.2 with `makeXlsx` and the message "Excel file saved.". No chart images are needed; the workbook holds numbers with formats so the user can recalculate.

### 4.4 Older years (DP §6.4, R5)

Current year (and the previous year in January) are already local after sign-in. A report reaching into an older year asks `store/sync.ts` for that year once; the file is cached in IndexedDB, so the next report is local. Loans & dues ("All time") asks for every year in `knownYears()`. If the device is offline, the report is built from the years that are local and the note under the buttons says so (OP-M5-6).

## 5. States

| State | Trigger | UI |
|---|---|---|
| Loading | `ensureYears` running for a missing year | Paper shows a spinner; buttons disabled |
| Preview | Model built with entries | Header, KPI tiles, charts, highlights, tables |
| Empty | No entries in the period (not Loans) | "No entries in this period." |
| Empty loans | Loans & dues with no loan entries | KPI tiles at ₹0 and "No loans yet." |
| Partial | Some years missing (offline) | Preview of local data + note (OP-M5-6) |
| Exporting | PDF / Excel tapped | Both buttons disabled until the message is shown |
| Saved / cancelled / failed | Result of `saveFile` | One of the four FRD §8.2 messages in the note |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 ≤ 300 ms (12 months) | One pass over the period's entries; result cached per `params + dataVersion` (R5); charts redrawn only when the model changes |
| NFR-01 PDF ≤ 5 s | Libraries bundled locally and cached by the service worker; charts captured from existing canvases (no re-render); one `autoTable` per section |
| NFR-02 responsive | Settings card above the paper below 900 px; tables scroll horizontally inside the paper |
| NFR-03 accessibility | Every control labelled; charts have `role="img"` and `aria-label` = chart title; download note is `aria-live="polite"` |
| REP-07 / LNG-02 | Screen texts in the chosen language via `t()`; PDF text via `t(key, 'de')` when German is selected, otherwise `t(key, 'en')` |
| Security | Libraries served from self (CSP `script-src 'self'`, DP §13.2); user text escaped in the preview |
