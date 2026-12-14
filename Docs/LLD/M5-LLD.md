# M5 Reports — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M5 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/domain/reports.ts` | `REPORT_TYPES`, `periodFor`, `yearsFor`, `buildReport`, `highlights`, `isEmpty`, `chartSpecs`, `loanStatus`, `fileName` |
| `src/export/pdf.ts` | `makePdf(model, ctx) → Promise<Blob>`, `pdfText`, `pdfMoney` |
| `src/export/excel.ts` | `makeXlsx(model, ctx) → Promise<Blob>`, `excelDate`, `sheetName` |
| `src/views/Reports.svelte` | S7 component (`meta` prop); `<script module>`: `defaultParams(today)`, `loadReportData(params, today, retry) → { data, missing, later }`, `saveFile(name, blob, kind) → note`, `exportReport(kind, model, ctx) → note` |

## 2. Data shapes

```js
// Report parameters (view state only, never stored)
{ type: "monthly",            // monthly | weekly | range | multi | yearly | category | loans
  ym: "2026-12",              // monthly
  wk: "2026-12-13",           // weekly: any day in the week
  from: "2026-10-01", to: "2026-12-13",   // range, category
  fromYm: "2026-10", toYm: "2026-12",     // multi
  year: 2026,                 // yearly
  catId: "all",               // filter; for type category a real category id
  tx: true }                  // "Include all transactions"

// Period returned by periodFor
{ from: "2026-12-07", to: "2026-12-13", months: ["2026-12"], allTime: false }

// Model returned by buildReport
{ params, period, title: "Monthly report", sub: "Dec 2026",   // English source keys; translated at render
  today: "2026-12-13",
  categories: Category[], types: TypeRec[],   // copied from meta: export/* and highlights never read the store
  list: Entry[],               // entries in scope, sorted by date ascending
  exp: Entry[],                // kind = expense
  income, spent, fixedSp, needs, wants, saved, rate, avgDay,
  cats: [[catId, amount]],     // expense by category, descending
  per: [{ ym, salary, extra, income, spent, fixed, wants, saved, rate, byCat, top, rank }],
  rank: Per[],                 // months with spent > 0, highest first
  multiMonth: boolean,         // per.length > 1
  daily: boolean,              // period ≤ 62 days
  dow: [7 ints, Mon..Sun],     // expense excluding fixed
  top5: Entry[],               // largest one-off (non-fixed) expenses
  loans: Entry[], loan: { lent, got, toGet, borrowed, repaid, toPay },
  salChanges: [{ ym, from, to }],
  budget: Plan | null }        // M3 plan, Monthly with a saved plan only

// Export context
{ lang: "de" | "en" (PDF) | any (Excel), cur: "₹", profileName: "Asha", today: "2026-12-13",
  charts: { pTrend: Chart, ... } }   // PDF only
```

## 3. Functions — `domain/reports.ts`

### 3.1 `REPORT_TYPES`
`[['monthly','Monthly'], ['weekly','Week-wise'], ['range','Custom days'], ['multi','Multi-month comparison'], ['yearly','Yearly'], ['category','Category'], ['loans','Loans & dues']]` — order of the "Report type" select.

### 3.2 `periodFor(params, today) → Period` (FRD §8.1)

```text
monthly : from = ym-01, to = ym-<daysIn(ym)>
weekly  : d = date(wk); mon = d − ((d.getDay() + 6) mod 7) days; from = mon, to = mon + 6   // Mon–Sun
range,
category: [a, b] = from ≤ to ? [from, to] : [to, from]          // inclusive, swapped if reversed
multi   : [a, b] = fromYm ≤ toYm ? [fromYm, toYm] : [toYm, fromYm]
          from = a-01, to = b-<daysIn(b)>                        // whole months
yearly  : from = year-01-01, to = year-12-31
loans   : allTime = true, from = "0000-01-01", to = "9999-12-31"
months  = every YYYY-MM from month(from) to month(to)           // not built for loans; keeps the latest 240 months
```
Dates are local `YYYY-MM-DD` strings; string comparison is valid. `daysIn(ym) = new Date(y, m, 0).getDate()`.

### 3.3 `yearsFor(period, knownYears) → number[]`
`allTime` → `knownYears`; otherwise every year from `year(from)` to `year(to)`.

### 3.4 `buildReport(params, data, today) → Model`
`data = { meta, entries, version, sub }` (`sub` = the signed-in account, `local.getDevice().sub`): entries already limited to the period by the caller (live records only, `deleted = false`); `version` is the value of `local.dataVersion()` read by the view. The function never calls the store itself.

```text
period = periodFor(params, today)
inScope(e) = period.allTime or (from ≤ e.date ≤ to)
list = entries where inScope and kind ∈ {income, expense, saving}
if catId ≠ 'all' and type ∉ {multi, loans}:
    list = list where e.catId = catId or e.kind = 'income'     // income kept for context
sort list by date ascending
exp     = list where kind = expense
income  = Σ income amounts;   spent = Σ exp amounts
fixedSp = Σ exp with fixedId; wants = Σ exp where cat.grp = want
needs   = spent − wants − fixedSp
saved   = income − spent
rate    = income > 0 ? round(saved ÷ income × 100) : 0
cats    = exp grouped by catId, Σ, sorted descending
per[ym] for ym in period.months:
    salary = Σ income with catId = 'c-salary'; incomeM = Σ income; extra = incomeM − salary
    spent, fixed, wants, saved = incomeM − spent, rate as above
    byCat, top = largest byCat entry or null
rank    = per where spent > 0, sorted by spent descending; p.rank = index + 1
salChanges = per[i] where salary > 0 and salary ≠ prev > 0; prev = salary of the last earlier month with salary > 0
spanDays = days(from..to) inclusive
effDays  = max(1, days(from..min(to, today)) inclusive)          // future days do not dilute the average
avgDay   = spent ÷ effDays
daily    = spanDays ≤ 62
dow[i]   = Σ exp without fixedId on weekday i (0 = Monday)
top5     = 5 largest exp without fixedId
loans    = entries with kind ∈ {receivable, payable} and (type = loans or inScope), sorted by date
loan.lent = Σ receivable; got = Σ receivable settled; toGet = Σ receivable open
loan.borrowed = Σ payable; repaid = Σ payable settled; toPay = Σ payable open
budget  = type = monthly ? budgetFor(meta, entriesOfMonth, ym) : null      // M3
```

Titles (English keys, translated on screen and in German PDFs): `Monthly report`, `Weekly report`, `Custom days report`, `Multi-month comparison`, `Yearly report`, `Category report · <category name>` (a single category is always chosen for this type), `Loans & dues report`.

Period text `sub`: monthly `Dec 2026` (short month, as in the BRD example); yearly `2026`; loans `All time`; others `<d MMM yyyy> – <d MMM yyyy>`.

`Model.title` / `Model.sub` are the English texts from `titleOf(model)` / `subOf(model)`; the screen, Excel and the German PDF call the same functions with their own `Fmt = { t, ym, date, dow }` (and `loanStatus(e, today, fmt)`), never parsing the English strings. Category names in titles and highlights come from a live record in `model.categories`, else "Uncategorised".

Result cache (DP R5): a module-level `Map` holds the last 8 models keyed by `JSON.stringify(params) + '|' + today + '|' + data.version + '|' + data.sub`. Any local write bumps the version, so stale results are never returned; sign-out does not, so the account is part of the key. Same input → same output, so the cache does not change behaviour.

### 3.5 `highlights(model, fmtMoney) → [label, value][]`
Same rules as the mockup `highlights`:

| Report | Rows |
|---|---|
| Loans & dues | Still to receive; Still to pay; Net position; Paid back so far; Received back so far; Overdue (`<n> · <amount>` or `None`) |
| Others | Highest / Lowest spending month (multi-month only); Top category `<name> · <amount> (<p>%)`; Heaviest spending day `<weekday> · <amount> (excl. fixed)`; Salary (multi-month: `+<diff> · <Month YYYY> (<from> → <to>)` per change, or `No change · <amount> a month`); Extra income (`<amount> on top of salary` or `None`); Fixed costs `<amount> · <p>% of spending`; Unwanted spends `<amount> · <p>% of spending`; You should have saved `<amount> · <rate>% of income`; After open loans settle (only if open loans) |

### 3.6 `chartSpecs(model) → [id, title, wide][]`

A period is empty (`isEmpty`) only when it has neither `list` entries nor loans; an empty period has no charts (except Loans & dues). The preview and PDF use the same rule; the Transactions table still needs `list` entries.

| Id | Title | Shown when | Chart |
|---|---|---|---|
| `pTrend` | "Daily spending & running total" / "Income, spending and savings by month" | not Loans; daily if `daily` | Bars + line (running total or saved) |
| `pCat` | "Spending by category" | not Loans | Doughnut, category colours |
| `pMix` | "Fixed, needs and wants" | not Loans | Doughnut |
| `pRank` | "Months ranked by spending" | `multiMonth` | Horizontal bars, #1 red |
| `pStack` | "Where the money went each month" | `multiMonth` | Stacked bars, top 5 categories + Others |
| `pDow` | "Spending by weekday (excl. fixed)" | not Loans | Bars, highest red |
| `pBud` | "Budget vs actual" | Monthly with a plan | Horizontal bars budget vs spent (spent red when over) |
| `pLoan` | "Loans: settled vs pending" (Loans) / "Loans in this period" | Loans, or loans in scope | Stacked horizontal bars Borrowed / Lent |

### 3.7 `loanStatus(e, today) → string`
`settled` → `Settled on <d MMM yyyy>`; stored `open` with due ≥ today → `Pending · due <date>`; `open` with `due < today` → `Overdue · due <date>`; `open` without due → `Pending`. Stored values are only `open` / `settled` (M4 OP-M4-1); Pending / Overdue / Settled are display states.

### 3.8 `fileName(model, ext) → string` (FRD §8.2, REP-06)
```text
base = "PaisaFlow " + englishTitle + " " + englishSub      // always English, so it never strips to nothing
base = base.replace(/[–—]/g, "-")                           // keep date ranges readable
           .replace(/[^A-Za-z0-9 \-]+/g, " ")               // only letters, digits, spaces, hyphens
           .replace(/\s+/g, " ").trim()
           .slice(0, 90).trim()
return base + "." + ext                                     // ext = pdf | xlsx
```
`PaisaFlow Monthly report Dec 2026.pdf`; `PaisaFlow Loans dues report All time.xlsx`. The 90-character limit applies to the name without the extension.

## 4. Functions — `export/pdf.ts` (ADR-013)

### 4.1 `makePdf(model, ctx) → Promise<Blob>`
```text
{ jsPDF } = await import('jspdf'); autoTable = (await import('jspdf-autotable/es')).default   // lazy chunk, once (ADR-024)
L   = ctx.lang === 'de' ? 'de' : 'en';  T = key => pdfText(t(key, L))
doc = new jsPDF({ unit: 'pt', format: 'a4' })            // 595 × 842 pt, margins 40 pt
header: blue band (18,64,224) 92 pt high; title 20 pt bold white; line 2 = "<sub> · <profileName> · generated <today>";
        "PaisaFlow" right-aligned
KPI tiles (row of 6, or 5 for Loans):
        INCOME, SPENT, SAVED, SAVINGS (%), FIXED, AVG / DAY
        Loans: TO RECEIVE, TO PAY, NET, LENT, BORROWED
charts: for [id, title, wide] in chartSpecs(model):
        img = chartImage(ctx.charts[id]); skip if null
        wide → full width 175 pt; else half width 150 pt, two per row; new page if it does not fit
tables (AutoTable, header fill blue, alternate rows light, font 9, overflow linebreak):
        Highlights (Item | Detail)
        multiMonth ? Monthly statement (Month | Rank | Salary | Extra | Fixed | Spent | Saved | Top spend) + Total foot
                   : Category breakdown (Category | Spent | Share [| Budget | Used]) + Total foot
        Top 5 one-off expenses (Date | Category | Note | Amount)
        Loans: borrowed and lent (Date | Person | Type | Amount | Status); status green settled, red overdue, amber pending
        Transactions (<n>) if params.tx and type ≠ loans
footer on every page: "PaisaFlow report" left, "Page i of n" right, 8 pt grey
return doc.output('blob')
```

### 4.2 `chartImage(chart) → dataURL | null`
`chart.stop(); chart.update('none'); return chart.canvas.toDataURL('image/png')` (null when the chart or its canvas is gone). `stop()` ends any running animation and `update('none')` draws the final frame, so the image is never half-drawn (FRD §8.2 "captured after animation stops"). Image is scaled to fit the box keeping aspect ratio.

### 4.3 `pdfText(s) → string`
Replace `→` with `to`, `−` `–` `—` with `-`, then every character above U+00FF (except `€`) with `?`. Standard Helvetica (WinAnsi) can show English and German (ä ö ü ß) but not Indic scripts or ₹ (OP-M5-4).

### 4.4 `pdfMoney(n, cur) → string`
`(n < 0 ? '-' : '') + (cur === '₹' ? 'Rs. ' : cur + ' ') + Math.round(|n|).toLocaleString('en-IN')` → `Rs. 1,20,000`.

## 5. Functions — `export/excel.ts` (ADR-014)

### 5.1 `makeXlsx(model, ctx) → Promise<Blob>`
```text
ExcelJS = (await import('exceljs')).default                // lazy chunk, once (ADR-024)
wb = new ExcelJS.Workbook(); wb.creator = 'PaisaFlow'
CUR = '"<cur>"#,##0;[Red]-"<cur>"#,##0'      PCT = '0%'      DATE = 'dd mmm yyyy'
every sheet: rows 1–2 = title + "<sub> · generated <today>" merged across the table width;
             header on row 4 (bold, white on blue, wrap); views [{ state: 'frozen', ySplit: 4, showGridLines: false }]
             autoFilter on the header row
Summary    : Key figure | Value  (Income, Spent, Saved, Savings rate [PCT], Fixed costs, Unwanted spends,
             Average spend per day; Loans: To receive, To pay, Net position, Lent in total, Borrowed in total)
             then Highlight | Detail (wrap)
Statement  : only if multiMonth and type ≠ loans. Month | Rank by spend | Salary | Extra income | Fixed costs | Spent |
             Unwanted spends | Saved | Savings rate | Top category (wrap) | Top category amount + Total row
Categories : type ≠ loans. Category | Group | Spent | Share of spending | Budget | Budget used + Total row
Entries    : type ≠ loans. Date | Category | Type | Note (wrap) | Person | Fixed | Amount
Loans      : always. Date | Person | Type | Note (wrap) | Amount | Due date | Status | Settled on
return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
```

Cell rules:

| Column kind | Value written | Format | Align |
|---|---|---|---|
| money | integer rupees | `CUR` | right |
| pct | fraction (0.3 for 30%) | `0%` | right |
| date | `excelDate(s)` | `dd mmm yyyy` | left |
| int | number | General | right |
| text | `t(text)` in the selected language | — | left; wrap if the column is a wrap column |

Column width = `clamp(10, longest text in header, rows or foot + 3, wrap ? 46 : 60)`. Money length is measured on the formatted string, dates as `30 Sep 2026`.

### 5.2 `excelDate("YYYY-MM-DD") → Date`
`new Date(Date.UTC(y, m − 1, d))`. ExcelJS converts `Date` to a serial using UTC, so the cell shows the same calendar day in every time zone (REP-05).

### 5.3 `sheetName(name) → string`
`t(name)` with `\ / * ? : [ ]` replaced by space, max 31 characters (Excel limits).

## 6. View behaviour (`views/Reports.svelte`)

| Element | Rule | Message |
|---|---|---|
| Report type | Select from `REPORT_TYPES`; changing type keeps other parameters | — |
| Month (Monthly) | `type=month`, default current month | — |
| Any day in the week (Week-wise) | `type=date`, default today; shows `<Mon date> – <Sun date>` under the field | — |
| From / To (Custom days, Category) | `type=date`; default From = first day two months ago, To = today; reversed values are swapped, not rejected | — |
| From month / To month (Multi-month) | `type=month`; default current month − 2 to current month; swapped if reversed | — |
| Year (Yearly) | `type=number`, 2000–2100, default current year; out-of-range or empty values are clamped to 2000 / 2100 (empty → current year) | — |
| Category | Hidden for Multi-month and Loans & dues; "All categories" + expense categories; for type Category a single category is required (default the first expense category) | — |
| User selector | **Not rendered** (REP-02 superseded by ADR-001) | — |
| Include all transactions | Checkbox, default on; hidden for Loans & dues; adds the Transactions table to the PDF | — |
| Empty or invalid month / date (Month, Any day in the week, From, To, From month, To month; a year outside 2000–2100 counts as invalid) | Ignored: the last valid value (or the default) stays in use; the input is not rewritten | none |
| Preview | Re-render ≤ 300 ms after any control change. Local data first; older years re-render when `sync.ensureYears` resolves. A failed year is asked again only when the settings change; the current year only if its file is on Drive and never arrived | "No entries in this period." / "No loans yet." / older-entries note |
| PDF button | Disable both buttons → `makePdf` → `saveFile(fileName(model,'pdf'), blob, 'pdf')` | "PDF saved." |
| Excel button | Same with `makeXlsx` | "Excel file saved." |
| Note under buttons | `aria-live="polite"`; idle text: none in FRD; proposed "Excel has separate sheets for summary, statement, categories, entries and loans." (OP-M5-6) | see 6.1 |

### 6.1 `saveFile(name, blob, kind)`
```text
try:
  if window.showSaveFilePicker:                                     // desktop Chrome / Edge
     h = await showSaveFilePicker({ suggestedName: name, types: [type for kind] })
     w = await h.createWritable(); await w.write(blob); await w.close()
  else:                                                             // Android TWA, Safari, Firefox
     url = URL.createObjectURL(blob); a = <a href=url download=name>; a.click()
     setTimeout(() => URL.revokeObjectURL(url), 60000)
  note = kind = 'pdf' ? "PDF saved." : "Excel file saved."
catch e:
  note = e.name = 'AbortError' ? "Download cancelled."
       : "Could not save the file here (" + (e.code || e.name || 'error') + ")."
```

## 7. Error handling

| Case | Behaviour |
|---|---|
| jsPDF / ExcelJS script fails to load | Note "PDF library did not load. Check your connection and reload." / "Excel library did not load. Check your connection and reload." (mockup text, OP-M5-6) |
| `makePdf` / `makeXlsx` throws | Note "Could not save the file here (build)." and `console.error`; buttons re-enabled |
| Older year cannot be downloaded (offline, 401/403) | Build from local years; note text proposed in OP-M5-6; no error toast from M5 (sync status comes from M7) |
| Entry with a deleted / unknown category | Name "Uncategorised" (FRD §11.2) in grey: preview and sheet cells #5B6782; PDF cells (their body text is already dark grey), category dot and chart slice #9AA4B8. The Highlights sentence that quotes it is not greyed |
| `spent = 0` | Shares and "% of spending" are 0, no division by zero; charts not drawn when there are no entries |
| Canvas missing for a chart spec | `chartImage` returns null; chart skipped in the PDF |
| Language other than en / de | PDF in English; screen and Excel stay in the chosen language |

## 8. Worked example

Monthly report, December 2026, today 13 December 2026. Entries: Salary ₹50,000 (`c-salary`), Bonus ₹5,000 (income), Rent ₹15,000 (fixed, `fixedId f-1`), Food ₹8,000 (need), Shopping ₹3,000 (want), receivable lent to Ravi ₹2,000 open, due 2026-12-10.

- income = 55,000; spent = 26,000; fixedSp = 15,000; wants = 3,000; needs = 8,000.
- saved = 29,000; rate = round(29,000 ÷ 55,000 × 100) = 53%.
- effDays = 13 (1–13 Dec) → avgDay = 2,000.
- per[2026-12]: salary 50,000, extra 5,000.
- cats: Rent 15,000 (58%), Food 8,000 (31%), Shopping 3,000 (12%).
- loan.toGet = 2,000; status "Overdue · due 10 Dec 2026".
- Highlights include "After open loans settle" = 29,000 + 2,000 = Rs. 31,000 in the PDF.
- File names: `PaisaFlow Monthly report Dec 2026.pdf` and `.xlsx`.
- Excel Summary "Savings rate" cell value 0.53 with format `0%`; Entries row for Rent has date cell `2026-12-01T00:00:00Z` shown as `01 Dec 2026`.
