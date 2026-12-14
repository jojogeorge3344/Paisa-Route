# M2 Dashboard — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M2 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/domain/dashboard.ts` (new, ADR-009) | `normFilter`, `periodOf`, `yearsOf`, `yearOptions`, `isLive`, `select`, `kpis`, `loanState`, `loans`, `byCategory`, `trend`, `budgetUsage`, `fixedComingUp`, `insights`, `hasData`, `sampleData` |
| `src/views/Dashboard.svelte` | Svelte component, prop `meta`, follows `main.onRender` (D-06); module-level filter state per account; `<script module>` exports `charts`, `destroyCharts()` |
| `src/config.ts` | adds `ALERT_PCT = 80`, `TREND_MAX_DAYS = 400` |

Reused: `budgetFor(meta, entries, ym)` and `fixedFor(meta, ym)` from `src/domain/budget.ts` (M3-LLD §3.3, §3.6).

## 2. Data shapes

```js
// Filter state (view memory only, DSH-01). Defaults on sign-in / first open:
{ mode: "month",            // "month" | "range" | "year"
  ym: "2026-12",            // current month
  from: "2026-12-01",       // 1st of current month
  to: "2026-12-13",         // today
  year: "2026",             // current year
  cats: [],                 // category ids; [] = all categories
  type: "all" }             // "all" or one type id

// Entry fields used (DP §5.4)
{ id, date: "2026-12-05", typeId, kind, catId, amount, fixedId,
  person, due, status /* "open" | "settled" | null */, settledOn, deleted }

// View model built by views/Dashboard.svelte
{ period: ["2026-12-01", "2026-12-31"], label: "December 2026",
  kpi: { income, spent, saved, rate },
  receive: LoanSummary, pay: LoanSummary,
  cats: [{ catId, name, color, amount, pct }],
  trend: { unit: "day" | "month", labels, income: [], spent: [], saved: [] },
  usage: null | { sub, rows: [{ catId, limit, spent, pct, over, near, fixed }] },
  coming: [{ id, name, catId, day, amount }],
  insights: [{ kind, title, text }],          // at most 4
  empty: boolean }

// LoanSummary
{ total, count, next: { due, overdue } | null, list: [{ id, person, amount, due, state }] }
```

## 3. Functions (`domain/dashboard.ts`)

All functions are pure. `today` is the local date `YYYY-MM-DD`; `ymOf(d) = d.slice(0, 7)`; `daysIn(ym) = new Date(y, m, 0).getDate()`. Money stays integer rupees.

### 3.1 `isLive(r) → boolean`
`r.deleted !== true`. Every function below drops records that are not live.

### 3.2 `normFilter(f, today, meta) → Filter`
`meta` supplies the live categories and types (D-41). An empty string counts as missing.

```text
missing ym   -> ymOf(today)
missing from -> ymOf(today) + "-01"
missing to   -> today
missing year -> today.slice(0, 4)
if from > to: swap from and to          // FRD §5 "If From > To they are swapped."
cats: keep only ids of live categories  // a deleted category drops out of the filter
type: "all" unless it is a live type id
```

### 3.3 `periodOf(f) → [from, to]`
```text
month: [ym + "-01", ym + "-" + pad(daysIn(ym))]
year:  [year + "-01-01", year + "-12-31"]
range: [from, to]                       // already ordered by normFilter
```

### 3.4 `yearsOf([from, to]) → string[]`
Every year from `from.slice(0,4)` to `to.slice(0,4)`. The view calls `sync.ensureYears(ys)` once with every `y` (as a number) that is in `local.knownYears()` and not yet ensured this session (DP §6.4). The current year is never asked for: the sync pull fetches it and it counts as loaded once synced here, if it is in Drive (§4.1(5)).

### 3.5 `yearOptions(entries, knownYears, today) → string[]`
Distinct `date.slice(0,4)` of live entries ∪ `knownYears` ∪ current year, sorted descending. FRD §5 "Years that have data + current"; `knownYears` covers year files still only in Drive.

### 3.6 `select(entries, f) → Entry[]`
```text
[a, b] = periodOf(f)
keep e if isLive(e) and a <= e.date <= b
       and (f.cats is empty or f.cats includes e.catId)
       and (f.type = "all" or e.typeId = f.type)
```

### 3.7 `kpis(sel) → { income, spent, saved, rate }` (FRD §5)
```text
income = Σ amount where kind = "income"
spent  = Σ amount where kind = "expense"      // includes auto-posted fixed entries
saved  = income − spent                        // may be negative
rate   = income > 0 ? max(−999, round(saved ÷ income × 100)) : 0
```
The −999 floor keeps the tile readable when income is tiny (mockup).

### 3.8 `loanState(e, today) → "pending" | "overdue" | "settled"` (FRD WF-04)
```text
status = "settled"                      -> "settled"
status = "open" and due and due < today -> "overdue"
status = "open"                         -> "pending"   // includes no due date and due = today
```
DP §5.4 stores `open`; FRD calls it Pending. Only the stored value `open` is tested (OP-M2-3).

### 3.9 `loans(entries, kind, today) → LoanSummary` (DSH-05)
```text
open  = live entries with e.kind = kind ("receivable" | "payable") and status ≠ "settled" (entries.ts openLoans, OP-M4-1)
        // all time; ignores period, category and type filters (FRD "not period-bound")
total = Σ amount, count = open.length
list  = open sorted by due ascending, entries without due last, then by date
        each with state = loanState(e, today)
next  = first of list with a due date -> { due, overdue: due < today }, else null
```

### 3.10 `byCategory(sel, categories) → Row[]`
Expense entries of `sel` grouped by `catId`. A `catId` with no live category is grouped as one row named "Uncategorised" with colour `--mute` (CAT-05). `pct = round(amount ÷ total × 100)`. Sorted by amount descending. Doughnut uses all rows; legend shows the first 7.

### 3.11 `trend(sel, f) → Series` (FRD §5)
```text
[a, b] = periodOf(f)
unit = "month" if f.mode = "year" or days(a..b) > TREND_MAX_DAYS (400) else "day"
keys = every date a..b (unit day) or every ym a..b (unit month); year mode = 12 months
inc[k], sp[k] = 0 for all keys
for e in sel: k = unit = "day" ? e.date : ymOf(e.date)
   if kind income: inc[k] += amount; if kind expense: sp[k] += amount
saved[k] = inc[k] − sp[k]
```
One pass over `sel` (no filter per day). Subtitle: "Day by day" (day) or "Month by month, <year>" (year mode) or "Month by month" (long range).

### 3.12 `budgetUsage(meta, entries, sel, f) → Usage | null` (DSH-04)
```text
if f.mode != "month": return null
plan = budgetFor(meta, live entries of month f.ym, f.ym)     // M3, unfiltered month
spent[c] = Σ amount of sel with kind = "expense" and catId = c   // filters applied
rows = for each c in keys(plan.limits) with category kind = "expense"
          and (f.cats empty or c in f.cats):
         limit = plan.limits[c], s = spent[c] || 0
         pct   = limit > 0 ? round(s ÷ limit × 100) : 0
         over  = s > limit                         // red, FRD "> 100%"
         fixed = plan.fixedByCat[c] > 0
         near  = not over and not fixed and pct >= ALERT_PCT   // amber
sort rows by pct descending (over rows with limit 0 first)
sub = { salary, fixed: plan.fixedTotal, flexible } (numbers; the view formats "Salary ₹X · fixed ₹Y · flexible ₹Z")
```

### 3.13 `fixedComingUp(meta, entries, today, existing) → { fixed, date }[]` (DSH-06, D-21)
```text
ym = ymOf(today)                                   // "this month", whatever the filter
rows = upcomingFixed(meta, entries with ymOf(date) = ym, ym, today, existing)
       // fixedFor(meta, ym) without costs that have a live entry this month, or any record
       // (tombstone included, via existing = local.getEntry) under e-fix-<fixedId>-<ym>
sort by date (the day clamped to the month's end), then name
```
A cost whose entry for this month the user deleted is not listed: it will not be added again (ADR-012).

### 3.14 `insights(ctx, today) → Insight[]` (DSH-07)
`ctx = { f, all, sel, cats, usage, plan, categories, fmt }` with `fmt = { money, ym, day }`. Each insight is `{ kind, title, text }` where title and text are `{ key, vars }` messages: the key is the text below with `{x}` for each `<x>`, the vars are already formatted, and the view renders `t(key, vars)` (D-41). Candidates in this order; return the first **4**.

| # | When | Title | Text |
|---|---|---|---|
| 1 | Month view; up to 2 usage rows with `over` and not `fixed` | "<Category>: over budget" | "₹<s − limit> extra · ₹<s> / ₹<limit>" |
| 2 | `cats` has a row | "Top category: <Category>" | "₹<amount> · <pct>% of spending" |
| 3 | Month view, `plan.fixedTotal > 0` and `plan.salary > 0` | "Fixed costs: <round(fixedTotal ÷ salary × 100)>% of salary" | "₹<fixedTotal> · <fixed names joined by ', '>" |
| 4 | Both of the last two completed months (`ymOf(today) − 1`, `− 2`) have income > 0 | "Savings up" / "Savings down" / "Savings steady" | "<Month YYYY>: <a>% · <Month YYYY>: <b>%" |
| 5 | Month view; up to 2 usage rows with `near` | "<Category>: <pct>% used" | "₹<limit − s> left" + if `f.ym` is the current month: " · ₹<floor((limit − s) ÷ daysLeft)> a day · <daysLeft> days to go" with `daysLeft = daysIn(ym) − day(today) + 1` |
| 6 | Open receivable with the earliest due date; no card if none has a due date | "<person> owes you ₹<amount>" | "Overdue · <date>" or "Due · <date>" |
| 7 | Largest expense in `sel` without `fixedId` | "Biggest one-off expense" | "₹<amount> · <Category> · <date>" |

Candidate 4 uses all live entries, unfiltered (mockup rule, OP-M2-8). No candidates → "No insights yet".

### 3.15 `hasData(entries, knownYears, loadedYears) → boolean`
`entries.some(isLive)` over all loaded years, **or** `knownYears` has a year not in `loadedYears` (a year file still only in Drive, e.g. a new device of a user whose data is all from 2024). `false` → empty state (DSH-08). This keeps "Load sample data" from writing demo rows into a real account (OP-M2-13).

### 3.16 `sampleData(today, meta, rnd) → { entries, fixed }` (DP Q1)
The content of mockup `seed()` (lines 929–985) for one user, 12 months ending at `today`; every date derives from `today` (no wall clock):
- Monthly: Salary on the 1st (`c-salary`, ₹60,000 for the oldest 4 months, then ₹65,000), 7 Food, 3 Petrol, mobile recharge, electricity, shopping, entertainment, occasional car service, medical, bonus; dates never after `today`.
- Fixed: "House rent" ₹15,000 day 5 (`c-rent`, from the first sample month) and "Car loan EMI" ₹9,500 day 7 (`c-loan-emi`, from the second month, `until` 25 months ahead); `id = "f-" + uuid`; an open-ended cost has `until: null`. For each month whose posting date is not after `today`, an entry with `id = "e-fix-<fixedId>-<ym>"` and `fixedId` set.
- Loans: settled history plus open receivables (Arun K ₹5,000, Rahul M ₹4,500, Neha S ₹3,000, and Neha S ₹6,000 dated 4 months back, due 3 months back, so the demo shows an overdue row) and payables (Vishnu P ₹4,000, Anjali R ₹3,200), due dates relative to `today`, `status` `open` / `settled`.
- Category ids are the M6 seed ids (CAT-03); `typeId` and `kind` come from the live category; a row whose category is not live is skipped. No `userId`, `skip` or demo accounts.
- `rnd` is injected (default: a new generator with seed 11 on every call, as in the mockup) so tests are repeatable. Entry ids come from `newEntryId()` except `e-fix-*` (Overall LLD §5).

## 4. View behaviour (`views/Dashboard.svelte`)

### 4.1 Load and render
1. The view takes `meta` as a prop. On mount it reads `all = local.entriesBetween('0000-01-01', '9999-12-31')` (mapped through `normaliseStatus`), `local.knownYears()` and today; they stay in view memory.
2. `f = normFilter(state.f, today, meta)`; figures are derived from §3; charts per §4.4. The filter state is kept per signed-in account in the component module, so it survives a theme or language remount.
3. Filter change: update `state.f`, recompute from memory. No storage read, no reload (DSH-09). The From / To boxes swap when "To" is chosen before "From"; a half-typed year (< 1000) is ignored.
4. Render tick (`main.onRender`, after a `local` change): re-read and recompute. Skipped while sample data is loading, and once the store is closed (sign-out: `local.getMeta()` is null).
5. Year loading: call `sync.ensureYears(ys)` with the known years of `yearsOf(period)` plus, for loans, every older known year, leaving out years already loaded, pending or failed this session. Show one "Loading <year>…" note per pending year. When the call resolves, clear the notes, add the years not in `missing` to `loadedYears`, give the `missing` ones the failure note, and re-read if `local.dataVersion()` moved. A failed year is requested again on a later filter change. `loadedYears` = current year ∪ years loaded this session (D-40; years with local entries already count as data). The current year is left out while `local.getDevice().fileIds` has its entries file and `lastSync` does not (a failed restore on a new device); the view re-reads this on the sync status `saved`.

### 4.2 Elements

| Element | Rule | Message / label |
|---|---|---|
| Empty state card | Shown when `hasData(all, knownYears, loadedYears)` is false | "Your account has no data yet" · "Add entries in the Financial Tracker, or load sample data to explore." · button "Load sample data" |
| View by | Segmented: Month / Date range / Year; default Month | "View by" |
| Month | `<input type="month">`, shown in Month mode; default current month. A browser that shows it as a text box: only `YYYY-MM` or empty is taken, else the box is reset | "Month" |
| From / To | `<input type="date">`, shown in Range mode; default 1st of month / today; swapped when From > To | "From", "To" |
| Year | `<select>` from `yearOptions`, shown in Year mode | "Year" |
| Category chips | "All categories" chip on when `cats` is empty; tapping it clears `cats`; other chips toggle; `aria-pressed` | "All categories" |
| Type | `<select>`: "All types" + each live type | "Type" |
| KPI Income / Spent | `kpi.income`, `kpi.spent`; label shows the period | "Income", "Spent" |
| KPI Saved | `kpi.saved`; second line "Savings rate <rate>%"; green when ≥ 0, red when < 0 | "Saved" |
| KPI To receive / To pay | `total`; note "<count> open · due <date>" or "<count> open · overdue <date>" (red); no next due → "<count> open" | "To receive", "To pay" |
| Spending by category | Doughnut `cCat`; legend rows "<name> ₹<amount> · <pct>%" (top 7); no rows → "No spending" | "Spending by category" |
| Income vs spending | `cTrend`: bars "Income" (green), "Spent" (primary), line "Saved" | "Income vs spending" |
| Budget used by category | Month view: rows "₹<spent> / ₹<limit> · <pct>%", bar width `min(pct,100)%`, red when `over`, amber when `near`, pill "Fixed" on fixed categories; sub-title = `usage.sub`. Other views: text | "Switch to Month view to compare spending with budget limits." |
| Fixed, coming up | Hidden when the list is empty; rows "<name>" · "auto-adds on <day> <Mon>" · ₹amount; button "Manage" → `location.hash = '#settings/fixed'` (S8) | "Fixed, coming up", "Manage" |
| Who owes you / Whom you owe | Lists from `loans()`; row "<person> · due <date>" or "· overdue <date>" in red; no due → name only | "To receive" / "To pay"; empty "Nothing to receive" / "Nothing to pay" |
| Smart insights | `insights()` cards | empty "No insights yet" |
| Year note | `aria-live` | "Loading <year>…" / "Couldn't load <year> — showing data on this device" (OP-M2-9) |

There is no add, edit, delete or mark-settled control anywhere on S4 (FR-10).

### 4.3 Load sample data
```text
on click: disable button, stop recomputing on render ticks
all = local.entriesBetween('0000-01-01', '9999-12-31')
if hasData(all, local.knownYears(), loadedYears): re-render, stop   // data synced meanwhile or still in Drive
{entries, fixed} = sampleData(today, meta)
for f of fixed: await local.putRecord('fixed', f); for e of entries: await local.putEntry(e)   // stamps updatedAt, deviceId; outbox += meta + each year file
toast "Sample data loaded"; re-render
on error: toast "Couldn't save. Try again." (D-30), button enabled again, records already written stay (one transaction per record) and are shown
```

### 4.4 Charts (ADR-009)
- Shared builder `chart(canvas, cfg): Promise<Chart | null>` in `src/ui/chart.ts` (D-42): lazy `import('chart.js/auto')`; returns `null` and creates nothing for a detached canvas; else `Chart.getChart(canvas)?.destroy()` before `new Chart`.
- Before creating: `Chart.defaults.color = cssv('--mute')`, `borderColor = cssv('--line')`, font Inter. Dataset colours from `--green`, `--pri`, category colours; savings line `#F08C00`.
- Only dataset labels are translated with `t()` (doughnut category names are user data). Tooltips and y-axis ticks format money with the user's currency symbol.
- `animation: false` when `prefers-reduced-motion` matches.
- The view keeps the registry `charts = { cCat, cTrend }` and `destroyCharts()`. Charts are redrawn on every change of their data, theme or language, and destroyed on unmount (route leave, theme or language change); a draw that resolves after teardown is destroyed.

## 5. Error handling

- No entries for the filters → widgets show ₹0 and their empty texts; no division by zero (rate 0, pct 0).
- Unknown category or type id on an entry → "Uncategorised" row; type filter still compares `typeId`.
- Budget with salary 0 → `budgetUsage` rows have limit 0 → `pct` 0, `over` when spent > 0.
- `sync.ensureYears` resolves `{ ok: false, missing }` (offline, token missing) → failure note; data on the device stays shown; retried on the next filter change that needs the year.
- The lazy `import('chart.js/auto')` is rejected (offline, not yet cached) → canvases stay empty; KPI tiles, legends and lists still render.
- `local.putEntry` / `putRecord` fails during sample load → toast "Couldn't save. Try again."; records already written stay and are shown (§4.3).

## 6. Worked example

Month view, December 2026, today 13 Dec, no filters. Entries: Salary ₹50,000; auto-posted rent ₹15,000 (`fixedId f-1`, `c-rent`); Food ₹7,000; Petrol ₹2,000. Plan: salary ₹50,000, fixed ₹15,000, flexible ₹35,000, Food 18% → limit ₹6,300.

- KPIs: Income ₹50,000; Spent ₹24,000; Saved ₹26,000; rate round(26,000 ÷ 50,000 × 100) = 52%.
- Doughnut: Rent ₹15,000 · 63%, Food ₹7,000 · 29%, Petrol ₹2,000 · 8%.
- Budget used: Food ₹7,000 / ₹6,300 · 111% red; Rent ₹15,000 / ₹15,000 · 100% (pill "Fixed", category colour, not amber).
- Insights: "Food: over budget" — "₹700 extra · ₹7,000 / ₹6,300"; "Top category: Rent" — "₹15,000 · 63% of spending"; "Fixed costs: 30% of salary" — "₹15,000 · House rent"; then savings change if Oct and Nov both have income.
- An open receivable of ₹3,000 due 10 Dec: To receive ₹3,000, note "1 open · overdue 10 Dec" in red.
