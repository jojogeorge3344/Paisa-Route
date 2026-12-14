# M2 Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build S4 Dashboard (`#dashboard`): a read-only overview of the chosen period (filters, KPIs, two charts, budget use, loans, upcoming fixed costs, insights, empty state), computed on the device.
**Architecture:** All maths is in a new pure module, `src/domain/dashboard.ts` (ADR-009), which takes `today` and formatters as inputs. `src/views/Dashboard.svelte` reads `meta` and all local entries once per visit and again on each `local` change event, recomputes from memory on every filter change, and keeps the Chart.js charts in a registry it destroys and recreates on each render. Older year files are requested only through `sync.ensureYears`, never directly from Drive (DP §6.4).
**Tech Stack:** Svelte 5 runes + strict TypeScript (ADR-024); Vitest + Playwright (ADR-022). **Add `chart.js` to `dependencies`**: ADR-009 names Chart.js, and ADR-024 says to take it from npm and load it lazily with `import('chart.js/auto')`. **`jsdom`** (dev, for view tests) is added by M7 per D-03; add it only if missing (Resolved Decision 2).
**Spec:** `Docs/LLD/M2-LLD.md` · `Docs/Test-Spec/M2-Test-Spec.md` · `Docs/Testcase/MD/M2-Dashboard-Testcases.md` · OP-M2-1…13 (`Docs/TDD/PaisaFlow-Overall-TDD.md` §9)
**Depends on (Overall LLD §7):** M3 `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` · M4 `loanState(entry, today)` · M6 `seedMeta()`, `SEED_CATEGORIES` (fixtures, sample ids) · M7 local `getMeta`, `putRecord(list, rec)`, `putEntry`, `entriesBetween(from, to)`, `knownYears()` · M7 sync `ensureYears(years)` · M7 i18n `t`, `money`, `ymLabel`, `dLabel` · M7 ui `toast`, `emptyState`, `pill`. Used but **not in §7**: `local.on('change')` (M7-LLD §1).

## Global Constraints
- L1: the view calls only `domain/*`, `store/local.ts` and `sync.ensureYears`. It never calls `store/drive.ts` or `fetch`.
- L2: `domain/dashboard.ts` is pure. No DOM, no IndexedDB, no network, no `t()`, no prefs; `today` (`YYYY-MM-DD`) and formatters are arguments.
- L5: all visible text goes through `t()`. User text (category, person and fixed names) is rendered as `{value}`, never with `{@html}` (ADR-020).
- L6: money is whole rupees (integers); months are `YYYY-MM`, dates `YYYY-MM-DD`, in local time.
- Constants come from `src/config.ts`: `ALERT_PCT = 80`, `TREND_MAX_DAYS = 400`. Never hard-code them.
- Every function drops `deleted === true` records. Loan status is stored as `open`/`settled` (OP-M2-3).
- FR-10: S4 has no add, edit, delete or mark-settled control. The only write is "Load sample data".
- Tests: Vitest beside the code at `src/**/<file>.test.ts`, today = `2026-12-13`. Playwright at `tests/e2e/M2-dashboard.spec.ts`, with Google and Drive faked by `page.route`; never real Google.
- Every new string gets a `src/i18n/dict.ts` row in all 6 languages (ml, en, hi, kn, ta, de).
- Years are `number[]` in `knownYears()` and `ensureYears`, and `string` in the domain. The view converts between them with `Number`/`String`; no other code does.

## Review Focus
1. **A year file that exists only in Drive, on a new device (OP-M2-2, OP-M2-13).** An open loan in 2025, or all of a user's data in 2024, must not show the empty state or a ₹0 To receive. A brand-new account (`knownYears()` = current year only) must still show the empty state. → Task 7 `hasData` (c)/(d), Task 10 TC-M2-108.
2. **A range that crosses years.** For 2025-12-20 → 2026-01-10: `yearsOf` = ["2025","2026"], the view calls `ensureYears([2025])` when 2026 is the current year, and the trend day keys run on across 31 Dec → 1 Jan. → Tasks 1, 4, 10 (extra tests).
3. **An empty period and zero divisors.** Empty `sel` → rate 0, `byCategory` = [], trend all zeros, no NaN. Salary 0 → pct 0 and `over`. → Tasks 2, 4, 5.
4. **The savings insight in January.** With today 2027-01-05, the last two completed months are 2026-12 and 2026-11. → Task 6 (extra test).
5. **User text containing markup.** A person named `<b>Ravi</b>` renders as literal text. → Task 11.

## File Structure
| File | Create/Modify | Responsibility | LLD |
|---|---|---|---|
| `src/domain/dashboard.ts` (+ `.test.ts`) | Create | Pure filters, KPIs, loans, category rows, trend, budget use, coming up, insights, hasData, sampleData | §2, §3 |
| `src/views/Dashboard.svelte` (+ `Dashboard.test.ts`) | Create | S4: load, filters, render, charts registry, year loading, sample load | §4 |
| `tests/e2e/M2-dashboard.spec.ts` | Create | QA journeys, Google/Drive faked | QA cases |
| `src/config.ts` | Modify | `ALERT_PCT`, `TREND_MAX_DAYS` (skip any constant M7 already exports) | §1, Overall §8 |
| `src/i18n/dict.ts` | Modify | M2 strings, 6 languages | §4.2 |
| `package.json`, `vite.config.ts` | Modify | `chart.js`; `jsdom` + `resolve.conditions: ['browser']` for tests (only what M7 has not already added) | §4.4 |
| `src/App.svelte` | Modify only if M7's routes do not already mount `Dashboard.svelte` at `#dashboard` | route | Overall §6 |

## Tasks
Domain tasks 1–7 use `npx vitest run src/domain/dashboard.test.ts`. View tasks 8–10 use `npx vitest run src/views/Dashboard.test.ts`. "FAIL" means the new tests fail with `<fn> is not a function` (or an unresolved import in the first task); "PASS" means `Tests  N passed`, 0 failed. Domain types (`Meta`, `Entry`, `Category`, `Fixed`, `Plan`) are the M7/M3 types for Overall LLD §4.2 and M3-LLD §2.

### Task 1: Filter state and selection
**Covers:** LLD §2, §3.1–3.6 · QA TC-M2-P01, P03, P04, N01 · TC-M2-001…007 · Review Focus 2
**Files:** Create `src/domain/dashboard.ts`, Test `src/domain/dashboard.test.ts`
**Interfaces:**
```ts
export type Filter = { mode: 'month' | 'range' | 'year'; ym: string; from: string; to: string; year: string; cats: string[]; type: string };
export function isLive(r: { deleted?: boolean }): boolean;
export function normFilter(f: Partial<Filter>, today: string, meta: Meta): Filter; // + meta: §3.2 needs live categories/types
export function periodOf(f: Filter): [string, string];
export function yearsOf(p: [string, string]): string[];
export function yearOptions(entries: Entry[], knownYears: number[], today: string): string[];
export function select(entries: Entry[], f: Filter): Entry[];
```
- [ ] **Step 1: Write the failing test.** Titles `TC-M2-001 …` to `TC-M2-007 …`. Assertions:
  - `normFilter({}, '2026-12-13', meta)` gives `{ mode:'month', ym:'2026-12', from:'2026-12-01', to:'2026-12-13', year:'2026', cats:[], type:'all' }`.
  - The reversed range swaps to `2026-12-05`/`2026-12-20`.
  - `periodOf` 2028-02 gives `['2028-02-01','2028-02-29']`.
  - `yearOptions` gives `['2026','2025','2024']`, and `['2026']` when there are no entries.
  - A deleted category id is dropped from `cats`, and a deleted `type` becomes `'all'`.
  - Month 2026-12 selects only the 12-01 and 12-31 entries.
  - Extra: `yearsOf(['2025-12-20','2026-01-10'])` gives `['2025','2026']`.
- [ ] **Step 2: Run it, expect FAIL** with "Failed to resolve import ./dashboard.ts".
- [ ] **Step 3: Implement** the six functions in `src/domain/dashboard.ts` per §3.1–3.6.
- [ ] **Step 4: Run, expect PASS** (8 tests).
- [ ] **Step 5: Commit** `git add src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: filter state, period and selection"`

### Task 2: KPIs
**Covers:** LLD §3.7, §5 · QA TC-M2-P06, N03, N04 · TC-M2-008…011 · Review Focus 3
**Files:** Modify/Test `src/domain/dashboard.ts`, `src/domain/dashboard.test.ts`
**Interfaces:** `export function kpis(sel: Entry[]): { income: number; spent: number; saved: number; rate: number }`
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-008` gives `{ income:50000, spent:24000, saved:26000, rate:52 }`.
  - `TC-M2-009` gives saved `-3000` and rate `0`.
  - `TC-M2-010` gives rate `-300`, then `-999`.
  - `TC-M2-011`: receivable, payable and saving entries give income 0 and spent 0.
  - Extra: `kpis([])` gives all zeros.
- [ ] **Step 2: Run it, expect FAIL** (`kpis is not a function`).
- [ ] **Step 3: Implement** `kpis` per §3.7, with the −999 floor.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: KPI tiles maths"`

### Task 3: Loans (To receive / To pay)
**Covers:** LLD §3.8, §3.9 · QA TC-M2-P07 · TC-M2-012…014 · OP-M2-3
**Files:** Modify/Test `src/domain/dashboard.ts`, `src/domain/dashboard.test.ts`
**Interfaces:**
```ts
export { loanState } from './entries.ts'; // M4 loanState(entry, today); D-37
export type LoanRow = { id: string; person: string; amount: number; due: string | null; state: 'pending' | 'overdue' }; // open loans only, so never settled/null
export type LoanSummary = { total: number; count: number; next: { due: string; overdue: boolean } | null; list: LoanRow[] };
export function loans(entries: Entry[], kind: 'receivable' | 'payable', today: string): LoanSummary;
```
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-012`: due 2026-12-13 / 2026-12-12 / null / settled → `['pending','overdue','pending','settled']`.
  - `TC-M2-013`: total `10000`, count `3`, dues ordered `['2026-12-10','2026-12-15',null]`, and `next` = `{ due:'2026-12-10', overdue:true }`. The entries include ones dated 2025 and no filter is passed.
  - `TC-M2-014` gives `{ total:0, count:0, next:null, list:[] }`.
- [ ] **Step 2: Run it, expect FAIL** (`loans is not a function`).
- [ ] **Step 3: Implement** `loans` per §3.9. `state` is narrowed with `loanState(e, today) as LoanRow['state']`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: receivables and payables summary"`

### Task 4: Spending by category and trend
**Covers:** LLD §3.10, §3.11 · QA TC-M2-P08, N05 · TC-M2-015…018 · OP-M2-1 · Review Focus 2, 3
**Files:** Modify `src/domain/dashboard.ts`, `src/config.ts`; Test `src/domain/dashboard.test.ts`
**Interfaces:**
```ts
export const TREND_MAX_DAYS = 400; // src/config.ts
export type CatRow = { catId: string | null; name: string; color: string; amount: number; pct: number }; // null = "Uncategorised", color '--mute'
export function byCategory(sel: Entry[], categories: Category[]): CatRow[];
export type Series = { unit: 'day' | 'month'; labels: string[]; income: number[]; spent: number[]; saved: number[] };
export function trend(sel: Entry[], f: Filter): Series;
```
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-015`: pct `[63,29,8]` in amount order.
  - `TC-M2-016`: one row `{ catId:null, name:'Uncategorised', color:'--mute' }` holding the sum. Take the row name from M6 `catLabel(catId, categories)` (built before M2; returns 'Uncategorised' for missing or tombstoned ids) instead of a second literal.
  - `TC-M2-017`: 31 labels; `income[0]` 50000, `spent[4]` 2000, `saved[4]` -2000.
  - `TC-M2-018`: in Year view, unit `month` and labels `2026-01`…`2026-12`; the 2025-01-01..2026-12-13 range gives unit `month`, 24 keys, and `saved[i] === income[i]-spent[i]`.
  - Extra: `byCategory([], cats)` gives `[]`; range 2025-12-30..2026-01-02 gives labels `['2025-12-30','2025-12-31','2026-01-01','2026-01-02']`.
- [ ] **Step 2: Run it, expect FAIL** (`byCategory is not a function`).
- [ ] **Step 3: Implement** per §3.10–3.11. `trend` makes one pass into date-keyed buckets (R-M2-1).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/config.ts src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: category rows and trend series"`

### Task 5: Budget used and fixed coming up
**Covers:** LLD §3.12, §3.13 · QA TC-M2-P09, N06, P10 · TC-M2-019…024 · OP-M2-6, OP-M2-12
**Files:** Modify `src/domain/dashboard.ts`, `src/config.ts`; Test `src/domain/dashboard.test.ts`
**Interfaces:** Consumes `budgetFor(meta, entries, ym)` and `fixedFor(meta, ym)`.
```ts
export const ALERT_PCT = 80; // src/config.ts
export type UsageRow = { catId: string; limit: number; spent: number; pct: number; over: boolean; near: boolean; fixed: boolean };
export type Usage = { sub: { salary: number; fixed: number; flexible: number }; rows: UsageRow[] }; // view formats sub (Resolved Decision 5)
export function budgetUsage(meta: Meta, entries: Entry[], sel: Entry[], f: Filter): Usage | null;
export function fixedComingUp(meta: Meta, entries: Entry[], today: string): Fixed[];
```
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-019`: Food `{ limit:6300, pct:111, over:true }`; Rent `{ limit:15000, pct:100, fixed:true, over:false, near:false }`.
  - `TC-M2-020`: `near:true, over:false`.
  - `TC-M2-021`: year/range → `null`.
  - `TC-M2-022`: only the Food row, with `sub.salary` 50000.
  - `TC-M2-023`: `{ limit:0, pct:0, over:true }`.
  - `TC-M2-024`: ids `['f-2']`, with `f.ym` `2026-06`.
- [ ] **Step 2: Run it, expect FAIL** (`budgetUsage is not a function`).
- [ ] **Step 3: Implement** per §3.12 and §3.13.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/config.ts src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: budget usage and fixed coming up"`

### Task 6: Smart insights
**Covers:** LLD §3.14 · QA TC-M2-P11, N07 · TC-M2-025…028, 029(a) · OP-M2-5, OP-M2-8 · Review Focus 4
**Files:** Modify/Test `src/domain/dashboard.ts`, `src/domain/dashboard.test.ts`
**Interfaces:** Insights stay pure and return `t(text, vars)` keys (M7-LLD §7.2). The keys are the LLD §3.14 texts with `<x>` written as `{x}` (e.g. `'{cat}: over budget'`, `'{extra} extra · {spent} / {limit}'`, `'{left} left · {perDay} a day · {days} days to go'`). Vars are pre-formatted with the injected `fmt`.
```ts
export type Msg = { key: string; vars: Record<string, string> };
export type Insight = { kind: 'over' | 'top' | 'fixed' | 'savings' | 'near' | 'owes' | 'oneoff'; title: Msg; text: Msg };
export type Fmt = { money(n: number): string; ym(ym: string): string; day(d: string): string };
export type InsightCtx = { f: Filter; all: Entry[]; sel: Entry[]; cats: CatRow[]; usage: Usage | null; plan: Plan | null; categories: Category[]; fmt: Fmt };
export function insights(ctx: InsightCtx, today: string): Insight[];
```
- [ ] **Step 1: Write the failing test.** The test's `fill(m)` replaces `{k}` with `m.vars[k]`; its `fmt` is `money: n => '₹' + n.toLocaleString('en-IN')` plus English month and day stubs.
  - `TC-M2-025`: kinds `['over','over','top','fixed']`, highest pct first.
  - `TC-M2-026`: `'Food: over budget'` / `'₹700 extra · ₹7,000 / ₹6,300'`.
  - `TC-M2-027`: `'Savings up'` / `'November 2026: 25% · October 2026: 20%'`.
  - `TC-M2-028`: (a) kinds `['top','oneoff']` with `'₹900 · …'`; (b) `'Petrol: 85% used'` / `'₹300 left · ₹15 a day · 19 days to go'` and `'Arun K owes you ₹5,000'` / `'Due · 15 Dec'`.
  - `TC-M2-029` (a): `[]`.
  - Extra: today `2027-01-05` names `December 2026` first.
- [ ] **Step 2: Run it, expect FAIL** (`insights is not a function`).
- [ ] **Step 3: Implement** the candidates in §3.14 order and keep the first 4. Up/down/steady compares the two rounded rates. Candidate 4 uses `ctx.all`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: smart insights"`

### Task 7: Empty-state check, sample data, performance
**Covers:** LLD §3.15, §3.16 · QA TC-M2-P12 · TC-M2-029(b,c), 030, 031 · OP-M2-13, DP Q1 · Review Focus 1
**Files:** Modify/Test `src/domain/dashboard.ts`, `src/domain/dashboard.test.ts`
**Interfaces:**
```ts
export function hasData(entries: Entry[], knownYears: number[], loadedYears: number[]): boolean;
export function sampleData(today: string, meta: Meta, rnd?: () => number): { entries: Entry[]; fixed: Fixed[] }; // default rnd: seeded, seed 11
```
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-029` (b): only tombstones → `false`; (c) `hasData([], [2024], [2026])` → `true`; (d) `hasData([], [2026], [2026])` → `false`.
  - `TC-M2-030`: with `vi.spyOn(crypto,'randomUUID')` returning a counter, two calls give equal results; months run 2026-01…2026-12; every date is `<= '2026-12-13'`; fixed ids match `/^e-fix-.+-\d{4}-\d{2}$/`; salary has `catId 'c-salary'` and is 60000 in the first 4 months; there are 4 open receivables (one overdue) and 2 open payables.
  - `TC-M2-031`: 3,000 entries, Year view, one full recompute (all §3 functions) takes `< 50` ms.
- [ ] **Step 2: Run it, expect FAIL** (`hasData is not a function`).
- [ ] **Step 3: Implement** `hasData` per §3.15. `sampleData` ports mockup `seed()` (lines 929–985) per §3.16 and takes `typeId`/`kind` from the live category.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/domain/dashboard.ts src/domain/dashboard.test.ts` then `git commit -m "M2: hasData, sample data, perf check"`

### Task 8: Dashboard view: filters, tiles, lists, read-only
**Covers:** LLD §4.1 (1–4), §4.2 (except charts and the year note) · QA TC-M2-P01, P02, P07, N06, N07, N08, P10 · TC-M2-101, 105, 110, 014 (view) · OP-M2-4, OP-M2-7
**Files:** Create `src/views/Dashboard.svelte`, Test `src/views/Dashboard.test.ts`. Modify `src/i18n/dict.ts`, `package.json` and `vite.config.ts` (`jsdom`, `resolve.conditions: ['browser']`, if M7 has not added them), plus `src/App.svelte` if needed.
**Interfaces:** A Svelte component with no props. `f = $state<Filter>` lives in view memory (DSH-01). Consumes `getMeta`, `entriesBetween`, `knownYears`, `local.on('change')`, `t`, `money`, `ymLabel`, `dLabel`, `pill`, and Tasks 1–7.
- [ ] **Step 1: Write the failing test.** The file starts with `// @vitest-environment jsdom` and uses `vi.mock('../store/local.ts')` and `vi.mock('../store/sync.ts')`. It renders with svelte `mount` + `flushSync` and queries `document`.
  - `TC-M2-101`: setting the Month input to `2026-11` shows November's income; `getMeta` and `entriesBetween` are each called once.
  - `TC-M2-105`: no "Load sample data"; no button matches `/add|edit|delete|settle/i`; no `put*` call.
  - `TC-M2-110`: clicking "Manage" sets `location.hash` to `'#settings/fixed'`.
  - `TC-M2-014`: "Nothing to pay".
  - Year view shows "Switch to Month view to compare spending with budget limits." and an empty period shows "No insights yet".
- [ ] **Step 2: Run it, expect FAIL** ("Failed to resolve import ./Dashboard.svelte").
- [ ] **Step 3: Implement.**
  - Run `npm install -D jsdom` and add the config.
  - Build the view per §4.1–§4.2 with mockup markup. The chips show all live categories. Messages render as `t(m.key, m.vars)`; the sub line is `t('Salary {salary} · fixed {fixed} · flexible {flexible}', …)`; KPI notes are `'{count} open · due {date}'`, `'{count} open · overdue {date}'` and `'{count} open'`.
  - Add dict rows, copying the mockup `R` rows where they exist.
- [ ] **Step 4: Run, expect PASS**; then `npm run check` gives 0 errors.
- [ ] **Step 5: Commit** `git add src/views/Dashboard.svelte src/views/Dashboard.test.ts src/i18n/dict.ts package.json package-lock.json vite.config.ts` then `git commit -m "M2: dashboard view, filters, tiles and lists"`

### Task 9: Charts registry
**Covers:** LLD §4.4, §5 (Chart.js not loaded) · QA TC-M2-P13 · TC-M2-109 · ADR-009
**Files:** Create `src/ui/chart.ts` (shared builder, D-42); Modify `src/views/Dashboard.svelte`, `package.json`; Test `src/views/Dashboard.test.ts`
**Interfaces:** `<script module>` exports `charts: Record<'cCat' | 'cTrend', Chart | undefined>` and `destroyCharts(): void` (LLD §1).
- [ ] **Step 1: Write the failing test.** `vi.mock('chart.js/auto')` with a stub that counts `new` and `destroy`.
  - `TC-M2-109`: setting `prefs.theme` to `'dark'` and emitting `change` gives 2 destroys and 2 new charts, with `Chart.defaults.color` equal to the stubbed `--mute`. Setting `prefs.lang` to `'de'` repeats that, and the trend dataset labels pass through the `t` spy. After `unmount`, every `charts` value is `undefined`.
  - Extra: when the `import` rejects, the KPI tiles still render.
- [ ] **Step 2: Run it, expect FAIL** (the stub's `new` count is 0).
- [ ] **Step 3: Implement.**
  - Run `npm install chart.js`.
  - `src/ui/chart.ts` exports `chart(canvas: HTMLCanvasElement, cfg: ChartConfiguration): Promise<Chart>` per §4.4: lazy `import('chart.js/auto')`, `cssv` colours, labels through `t()`, money ticks, and `animation:false` under reduced motion. The view keeps its own `charts` registry and `destroyCharts()`; M5 imports the same builder (D-42).
  - An `$effect` on the view model + `meta.prefs.theme`/`lang` redraws; its teardown calls `destroyCharts()`.
  - Each canvas gets an `aria-label`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add package.json package-lock.json src/views/Dashboard.svelte src/views/Dashboard.test.ts` then `git commit -m "M2: Chart.js charts recreated on theme and language change"`

### Task 10: Year loading, empty state, Load sample data
**Covers:** LLD §4.1 (5), §4.3, §5 · QA TC-M2-P05, N02, P12 · TC-M2-102, 103, 104, 106, 107, 108 · OP-M2-2, 9, 10, 13 · Review Focus 1, 2
**Files:** Modify `src/views/Dashboard.svelte`, `src/i18n/dict.ts`; Test `src/views/Dashboard.test.ts`
**Interfaces:** Consumes `ensureYears(years)`, `putRecord(list, rec)`, `putEntry`, `toast`, `emptyState`. `loadedYears` = the current year ∪ the years of `all` ∪ the years `ensureYears` loaded this session (a session `Set<number>`; Resolved Decision 4). The local store is mocked, so the outbox is asserted through the calls made: `putEntry` writes each entry to its year's outbox file (M7 L4).
- [ ] **Step 1: Write the failing test.**
  - `TC-M2-102`: click "Load sample data" → `putRecord('fixed', …)` is called; the set of `putEntry(e).date.slice(0,4)` includes `'2026'`; `toast('Sample data loaded')`; the empty card is gone.
  - `TC-M2-103`: today 2026-03-10 → that set also includes `'2025'`.
  - `TC-M2-104`: `entriesBetween` returns data on its 2nd call → no `put*`.
  - `TC-M2-106`: Year 2024 shows "Loading 2024…" and calls `ensureYears([2024])` once; the note goes after `change`.
  - `TC-M2-107`: `{ok:false, missing:[2024], reason:'offline'}` shows "Couldn't load 2024 — showing data on this device" and the KPIs are still present.
  - `TC-M2-108`: on first open `ensureYears` receives 2025; after `change`, To receive includes the loan.
  - Extra: range 2025-12-20..2026-01-10 calls `ensureYears` with `[2025]` (current year 2026 left out); `knownYears` [2024, 2026] with no local data shows no empty card.
- [ ] **Step 2: Run it, expect FAIL** (no "Loading 2024…" note).
- [ ] **Step 3: Implement** §4.1 step 5, the §4.2 empty card, and the §4.3 handler (disable, re-check `hasData`, write per record, re-enable on error).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `git add src/views/Dashboard.svelte src/views/Dashboard.test.ts src/i18n/dict.ts` then `git commit -m "M2: on-demand years, empty state, load sample data"`

### Task 11: E2E journeys
**Covers:** QA TC-M2-P01, P02, N01, P03, P06, P12, N08 · Review Focus 5. P05 and N02 are not run here: a fresh browser is a new device, and `restore()` loads every year (M7-LLD §6), so they are covered by TC-M2-106/107.
**Files:** Create `tests/e2e/M2-dashboard.spec.ts`
**Interfaces:**
- `FAKE_GIS` and the userinfo route as in `tests/e2e/login.spec.ts`.
- `page.route('https://www.googleapis.com/drive/v3/files**')` serves the list (meta + entries-2026) and `alt=media` JSON fixtures.
- `page.route('https://www.googleapis.com/upload/drive/v3/files**')` returns `{ id }`.
- `page.clock.setFixedTime(new Date('2026-12-13T10:00:00'))`.
- [ ] **Step 1: Write the failing test.** One test per QA id; the title starts with the id.
  - P06 expects `₹50,000`, `₹24,000`, `₹26,000` and `Savings rate 52%`.
  - N01 expects From/To values `2026-12-05`/`2026-12-20`.
  - P02: a `window` marker survives the month change.
  - N08: there are 0 buttons matching `/add|edit|delete|settle/i`.
  - P12 starts from an empty account.
  - Review Focus 5: the fixture person `<b>Ravi</b>` is visible as text, and `page.locator('b', { hasText: 'Ravi' })` has count 0.
- [ ] **Step 2: Run it, expect FAIL.** `npx playwright test tests/e2e/M2-dashboard.spec.ts` fails on the first unmet assertion, before the fixtures are complete.
- [ ] **Step 3: Implement** the fixtures and routes. Fix any failing journey in the owning Task 8–10 code.
- [ ] **Step 4: Run, expect PASS** in the desktop and mobile projects.
- [ ] **Step 5: Commit** `git add tests/e2e/M2-dashboard.spec.ts` then `git commit -m "M2: dashboard e2e journeys"`

### Task 12: Full-module verification
- [ ] **Step 1:** `npm run check` → 0 errors. `npm test` → all pass. `npm run e2e` → all pass in both projects.
- [ ] **Step 2:** `grep -n "{@html" src/views/Dashboard.svelte` and `grep -nE "drive\.ts|fetch\(" src/views/Dashboard.svelte src/domain/dashboard.ts` → no output.
- [ ] **Step 3: Commit** any fixes: `git add <fixed files>` then `git commit -m "M2: verification fixes"`

| QA id | Task | Test |
|---|---|---|
| TC-M2-P01 | 1, 11 | `TC-M2-001`; e2e P01 |
| TC-M2-P02 | 8, 11 | `TC-M2-101`; e2e P02. The ≤ 300 ms check is **manual** (TC-M2-201, phone Performance panel) |
| TC-M2-N01 | 1, 11 | `TC-M2-001`; e2e N01 |
| TC-M2-P03 | 1, 11 | `TC-M2-004`; e2e P03 |
| TC-M2-P04 | 1 | `TC-M2-003` |
| TC-M2-P05 | 10 | `TC-M2-106` |
| TC-M2-N02 | 10 | `TC-M2-107` |
| TC-M2-P06 | 2, 11 | `TC-M2-008`; e2e P06 |
| TC-M2-N03 | 2 | `TC-M2-009` |
| TC-M2-N04 | 2 | `TC-M2-011` |
| TC-M2-P07 | 3, 8 | `TC-M2-013` |
| TC-M2-P08 | 4 | `TC-M2-015` |
| TC-M2-N05 | 4 | `TC-M2-016` |
| TC-M2-P09 | 5 | `TC-M2-019`, `TC-M2-020`. Red/amber contrast is **manual** (TC-M2-202) |
| TC-M2-N06 | 5, 8 | `TC-M2-021`; view text test |
| TC-M2-P10 | 5, 8 | `TC-M2-024`, `TC-M2-110` |
| TC-M2-P11 | 6 | `TC-M2-025`, `TC-M2-026` |
| TC-M2-N07 | 6, 8 | `TC-M2-029` (a); view "No insights yet" |
| TC-M2-P12 | 7, 10, 11 | `TC-M2-030`, `TC-M2-102`; e2e P12 |
| TC-M2-N08 | 8, 11 | `TC-M2-105`; e2e N08 |
| TC-M2-P13 | 9 | `TC-M2-109`. The quality of the German wording is **manual** (TC-M2-204, a native speaker) |

TC-M2-201…204 stay manual: they need a real phone, contrast measurement, a screen reader and native speakers.

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

1. `loanState` owned by M4; `dashboard.ts` re-exports (D-37).
2. `jsdom` added by M7; Dashboard tests opt in (D-03).
3. English keys + Translation backlog (D-01).
4. `loadedYears` = current year ∪ local entry years ∪ years ensured this session (D-40), leaving out a current year whose Drive file has not synced on this device.
5. Accept the `normFilter`, `insights`, `budgetUsage.sub` changes; update M2-LLD §3 (D-41).
Also: Task 9 creates the shared chart builder `src/ui/chart.ts` (D-42).

## Self-review
- Coverage: every QA id, TC-M2-001…031 and TC-M2-101…110 maps to a task. TC-M2-201…204 are manual. P05/N02 moved to view tests, because the e2e new-device restore loads every year.
- Fixed gaps: year boundaries in `yearsOf`, `trend`, `ensureYears` and the January savings insight; the brand-new account case vs a Drive-only year; escaping in e2e. Outbox checks assert real view calls, not the mock's internals.
- Types are defined once (Tasks 1–7) and reused. `LoanRow.state` narrows M4's wider return type. Numeric years appear only at `knownYears`/`ensureYears`.
