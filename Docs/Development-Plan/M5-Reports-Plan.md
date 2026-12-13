# M5 Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build S7 Reports: seven report types, on-screen preview, and PDF/Excel download, all from one pure report model.
**Architecture:** `domain/reports.ts` is pure; its `buildReport(params, data, today)` returns one `Model` that the preview, `export/pdf.ts` and `export/excel.ts` all read. The exporters lazy-`import()` their library and return a `Blob`. `views/Reports.svelte` loads data (`ensureYears` → `entriesBetween`), renders the preview and Chart.js canvases, and saves files.
**Tech Stack:** Svelte 5 + TS (ADR-024), Vitest/Playwright (ADR-022), Chart.js 4.4.1 (ADR-009, added by M2). Add exact-pinned `dependencies`, which ADR-013/014/020 pin and require bundled locally:
- `jspdf@2.5.1` and `jspdf-autotable@3.8.2` (Task 6)
- `exceljs@4.4.0` (Task 7)

**Spec:** `Docs/LLD/M5-LLD.md` · `Docs/Test-Spec/M5-Test-Spec.md` · `Docs/Testcase/MD/M5-Reports-Testcases.md` · `Docs/TDD/M5-TDD.md` · Overall TDD §9 OP-M5-1…10.
**Depends on** (Overall LLD §7 gives names only; signatures come from the provider LLD):
- **M7 `store/local.ts`:** `entriesBetween(from, to): Entry[]`, `knownYears(): number[]`, `dataVersion(): number`, `getMeta()` (M7-LLD §4.5).
- **M7 `store/sync.ts`:** `ensureYears(years): Promise<{ ok, missing: number[], reason }>`.
- **M7 `i18n/translate.ts`:** `t(text, vars?, lang?)` (D-14), `money`, `ymLabel`, `dLabel`, `LANGS` (M7-LLD §7.2). The PDF passes its language as `lang`.
- **M7 `ui`:** `emptyState`.
- **M3:** `budgetFor(meta, entries, ym): Plan` (`Plan.saved` = a plan exists).
- **M4:** `loanState(e, today): 'pending'|'overdue'|'settled'|null`.
- **M6:** `catLabel(catId, categories)` (Overall §9, not in §7).

## Global Constraints
- **L1:** the view calls only `domain/*`, `export/*`, `store/local.ts` and `sync.ensureYears`; never `drive.ts` or `fetch`.
- **L2:** `domain/reports.ts` is pure; `today` is always a parameter. The exporters take `(model, ctx)`, return `Promise<Blob>` and never save or show messages (ADR-013 §5).
- **L5:** visible text goes through `t()`. User text is rendered as `{value}`, never `{@html}`. Every PDF string goes through `pdfText`.
- **L6:** money is integer rupees. PDF: `pdfMoney` → `Rs. 1,20,000`. Excel: the integer with `"<cur>"#,##0;[Red]-"<cur>"#,##0`.
- **Dates:** local `YYYY-MM-DD` strings compared as strings. Day counts use `Date.UTC`. Excel dates use `excelDate` with `dd mmm yyyy`.
- **English domain text:** `title`, `sub`, `loanStatus` and `fileName` use fixed English month names, not Intl (LLD §2, §3.8).
- **Libraries:** `await import('jspdf' | 'jspdf-autotable' | 'exceljs')` from npm. No CDN. The CSP `script-src 'self' …` stays without `unsafe-eval` (ADR-020).
- **Vitest:** tests sit beside the code as `src/**/<file>.test.ts`. The environment is node with no jsdom: use `vi.stubGlobal` and `vi.mock`. `today = '2026-12-13'`. Time-zone tests set `process.env.TZ` and restore it in `afterEach`.
- **Playwright:** `tests/e2e/M5-Reports.spec.ts`, at 1920 px and 360 px. Google and Drive are faked with `page.route` (GIS and userinfo as in `login.spec.ts`, plus the five Drive calls in M7-LLD §5); never real Google. Use `page.clock.setFixedTime(new Date('2026-12-13T10:00:00'))`.
- **Download assert:**
  1. `addInitScript(() => delete window.showSaveFilePicker)`.
  2. `const dl = page.waitForEvent('download')`, then click.
  3. Check `(await dl).suggestedFilename()`.
  4. Check the bytes of `fs.readFile(await (await dl).path())`: `%PDF-` or `PK`.
- **Titles:** each test title starts with its QA id (`TC-M5-Pnn/Nnn`) when one exists, else its Test-Spec id.
- **Dictionary:** new strings go into `src/i18n/dict.ts` in 6 languages, copied from the mockup `R` rows. Write no new wording.

## Review Focus
1. **Screen language ml/hi/kn/ta reaching export text:**
   - The file name must stay English and must not shrink to `"PaisaFlow"` (Task 5).
   - PDF user text (note, person, profile, "Uncategorised") must come out as `?` runs, not garbage (Task 6).
2. **Empty range (no entries, income 0):**
   - no `NaN`/`Infinity`, and no `-Infinity` from `Math.max(...[])`;
   - no "Top category" or "Heaviest spending day" row;
   - both exporters still produce a file (Tasks 2, 5, 6, 7).
3. **Range touching a year not on the device:**
   - known year that failed: listed in `missing`, note shown;
   - unknown future year (week 2026-12-28 to 2027-01-03): skipped, no note (Task 8).
4. **200-character category names and notes:**
   - PDF `overflow:'linebreak'` must not throw;
   - file name ≤ 90 characters;
   - Excel widths ≤ 46 for wrap columns and ≤ 60 otherwise (Tasks 5, 6, 7).
5. **DST and time zones:**
   - weekly Monday with `TZ=America/Los_Angeles`, `wk 2026-11-02`;
   - a 62-day span over Berlin's DST start is still `daily`;
   - Excel serials stay the same in every TZ (Tasks 1, 2, 7).

## File Structure
| File | C/M | Responsibility | LLD |
|---|---|---|---|
| `src/domain/reports.ts` (+`.test.ts`) | C | types, `REPORT_TYPES`, `periodFor`, `yearsFor`, `buildReport`+cache, `highlights`, `chartSpecs`, `loanStatus`, `fileName` | §2, §3 |
| `src/export/pdf.ts` (+`.test.ts`) | C | `makePdf`, `chartImage`, `pdfText`, `pdfMoney`, `ExportCtx` | §4 |
| `src/export/excel.ts` (+`.test.ts`) | C | `makeXlsx`, `excelDate`, `sheetName` | §5 |
| `src/views/Reports.svelte` (+`Reports.test.ts`) | C | `<script module>`: `loadReportData`, `saveFile`, `exportReport`; component: settings card, preview, charts | §6, §7 |
| `src/i18n/dict.ts` | M | M5 strings × 6 languages | §3, §6, §7 |
| `src/App.svelte` / M7 route table | M | `#reports` → `Reports.svelte` | Overall §6 |
| `package.json`, lock | M | pinned jspdf, jspdf-autotable, exceljs | ADR-013/014 |
| `tests/e2e/fake-google.ts` | C if absent | `fakeGoogle(page, files)`: GIS, userinfo, 5 Drive calls; a number value = that HTTP status | M7 §5 |
| `tests/e2e/M5-Reports.spec.ts` | C | S7 journeys and downloads | §6 |

## Tasks

### Task 1: Report types and period rules
**Covers:** LLD §3.1–§3.3; TC-M5-001, 002, 003a, 004, 005a, 006 (period), 007; QA P02, P03, N01, N02; RF5.
**Files:** Create `src/domain/reports.ts`, `src/domain/reports.test.ts`.
**Interfaces:**
```ts
export type ReportType = 'monthly'|'weekly'|'range'|'multi'|'yearly'|'category'|'loans';
export interface ReportParams { type: ReportType; ym: string; wk: string; from: string; to: string; fromYm: string; toYm: string; year: number; catId: string; tx: boolean }
export interface Period { from: string; to: string; months: string[]; allTime: boolean }
export const REPORT_TYPES: ReadonlyArray<readonly [ReportType, string]>;
export function periodFor(params: ReportParams, today: string): Period;
export function yearsFor(period: Period, knownYears: number[]): number[];
```
- [ ] **Step 1:**
```ts
it('TC-M5-P02 / TC-M5-001', () => { expect(periodFor(p({type:'monthly', ym:'2026-02'}), T)).toEqual({from:'2026-02-01', to:'2026-02-28', months:['2026-02'], allTime:false}); expect(periodFor(p({type:'monthly', ym:'2028-02'}), T).to).toBe('2028-02-29') })
it('TC-M5-P03 / TC-M5-002', () => { for (const wk of ['2026-12-13','2026-12-07']) expect(periodFor(p({type:'weekly', wk}), T)).toMatchObject({from:'2026-12-07', to:'2026-12-13'}); expect(periodFor(p({type:'weekly', wk:'2026-12-31'}), T)).toMatchObject({from:'2026-12-28', to:'2027-01-03', months:['2026-12','2027-01']}) })
it('TC-M5-N01 / TC-M5-003a', () => expect(periodFor(p({type:'range', from:'2026-12-10', to:'2026-12-01'}), T)).toMatchObject({from:'2026-12-01', to:'2026-12-10'}))
it('TC-M5-N02 / TC-M5-004', () => expect(periodFor(p({type:'multi', fromYm:'2026-12', toYm:'2026-10'}), T)).toMatchObject({from:'2026-10-01', to:'2026-12-31', months:['2026-10','2026-11','2026-12']}))
it('TC-M5-005a / 006 / 007', () => { expect(periodFor(p({type:'yearly', year:2026}), T).months).toHaveLength(12); expect(periodFor(p({type:'loans'}), T)).toMatchObject({allTime:true, from:'0000-01-01', to:'9999-12-31'}); expect(yearsFor({from:'2024-11-01', to:'2026-01-31', months:[], allTime:false}, [])).toEqual([2024,2025,2026]); expect(yearsFor({allTime:true} as Period, [2023,2026])).toEqual([2023,2026]) })
it('TC-M5-002 DST (RF5)', () => { process.env.TZ = 'America/Los_Angeles'; expect(periodFor(p({type:'weekly', wk:'2026-11-02'}), T)).toMatchObject({from:'2026-11-02', to:'2026-11-08'}) })
```
- [ ] **Step 2:** Run `npx vitest run src/domain/reports.test.ts` and expect FAIL with "Failed to resolve import ./reports.ts".
- [ ] **Step 3:** Implement `periodFor` per §3.2. Use `daysIn(ym) = new Date(y, m, 0).getDate()` and do Monday arithmetic on `Date.UTC`. Guard months at 240; loans get none. Implement `yearsFor` per §3.3.
- [ ] **Step 4:** Run the same command and expect PASS (6 tests).
- [ ] **Step 5:** Run `git add src/domain/reports.* && git commit -m "M5: report types and period rules"`.

### Task 2: `buildReport` totals, filter, averages
**Covers:** LLD §3.4 (list, filter, KPIs, cats, effDays/avgDay, daily); TC-M5-003b, 008, 009, 010, 011, 109c (domain); QA P04, P07; RF2, RF5.
**Files:** Modify `src/domain/reports.ts` and `.test.ts`.
**Interfaces:**
```ts
export interface Model { params: ReportParams; period: Period; title: string; sub: string; list: Entry[]; exp: Entry[]; income: number; spent: number; fixedSp: number; needs: number; wants: number; saved: number; rate: number; avgDay: number; cats: [string, number][]; per: Per[]; rank: Per[]; multiMonth: boolean; daily: boolean; dow: number[]; top5: Entry[]; loans: Entry[]; loan: { lent: number; got: number; toGet: number; borrowed: number; repaid: number; toPay: number }; salChanges: { ym: string; from: number; to: number }[]; budget: Plan | null }
export function buildReport(params: ReportParams, data: { meta: Meta; entries: Entry[]; version: number }, today: string): Model;
```
- [ ] **Step 1:** The fixture helper `run(params, entries)` passes `version: ++v`, a unique version per call, so the Task 4 cache never returns another test's model. `worked` is the LLD §8 data.
```ts
it('TC-M5-008a', () => expect(run(M('2026-12'), worked)).toMatchObject({income:55000, spent:26000, fixedSp:15000, wants:3000, needs:8000, saved:29000, rate:53, cats:[['c-rent',15000],['c-food',8000],['c-shopping',3000]]}))
it('TC-M5-008b', () => expect(run(M('2026-12'), [exp(4000)])).toMatchObject({rate:0, saved:-4000}))
it('TC-M5-009', () => { expect(run(M('2026-12'), worked).avgDay).toBe(2000); expect(run(M('2026-11'), [exp(30000,'2026-11-05')]).avgDay).toBe(1000) })
it('TC-M5-P04 / TC-M5-003b', () => expect(run(R('2026-12-01','2026-12-10'), on(['2026-11-30','2026-12-01','2026-12-10','2026-12-11'])).list.map(e => e.date)).toEqual(['2026-12-01','2026-12-10']))
it('TC-M5-P07 / TC-M5-010', () => expect(run(M('2026-12', 'c-food'), foodShopSalary)).toMatchObject({spent:800, income:50000}))
it('TC-M5-011', () => { for (const type of ['multi','loans']) expect(run(p({type, catId:'c-food'}), foodShopSalary).spent).toBe(1300) })
it('empty (RF2)', () => { const m = run(M('2026-12'), []); expect([m.income, m.spent, m.rate, m.avgDay].every(Number.isFinite)).toBe(true); expect(m.dow).toEqual([0,0,0,0,0,0,0]) })
it('TC-M5-109c', () => expect(run(M('2026-12'), [exp(100, '2026-12-02', 'c-gone')]).cats).toEqual([['c-gone',100]]))
it('62 days over DST is daily (RF5)', () => { process.env.TZ = 'Europe/Berlin'; expect(run(R('2026-03-01','2026-05-01'), []).daily).toBe(true) })
```
- [ ] **Step 2:** Run `npx vitest run src/domain/reports.test.ts` and expect FAIL: "buildReport is not a function".
- [ ] **Step 3:** Implement per §3.4. Fill `per`, `rank`, `dow`, `top5`, loans and `budget` as empty or `null`. The only non-obvious rule: `effDays = Math.max(1, days(from, min(to, today)))`, inclusive.
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add src/domain/reports.* && git commit -m "M5: buildReport totals, filter, averages"`.

### Task 3: Statement, ranking, salary, weekday, top 5, loans, budget
**Covers:** LLD §3.4 (per, rank, salChanges, dow, top5, loans, loan, budget), §3.7; TC-M5-006 (loans), 012, 013 (data), 014 (data), 015, 016; QA P05, P06; OP-M4-1, OP-M5-10.
**Files:** Modify `src/domain/reports.ts` and `.test.ts`.
**Interfaces:**
- Consumes `loanState`, `budgetFor`.
- Produces `export interface Per { ym; salary; extra; income; spent; fixed; wants; saved; rate; byCat: Record<string, number>; top: [string, number] | null; rank: number | null }` and `export function loanStatus(e: Entry, today: string): string`.
- [ ] **Step 1:**
```ts
it('TC-M5-P05 / TC-M5-012', () => { const m = run(MM('2026-10','2026-12'), octNovDec); expect(m.rank.map(x => x.ym)).toEqual(['2026-11','2026-12','2026-10']); expect(m.per.map(x => x.top?.[0])).toEqual(['c-rent','c-shopping','c-rent']); expect(run(MM('2026-09','2026-10'), octNovDec).per[0].rank).toBeNull() })
it('TC-M5-013', () => { const m = run(MM('2026-10','2026-12'), salaries); expect(m.salChanges).toEqual([{ym:'2026-12', from:50000, to:55000}]); expect(m.per[2].extra).toBe(5000) })
it('TC-M5-014', () => { expect(run(W('2026-12-13'), monSatRent).dow).toEqual([500,0,0,0,0,2000,0]); expect(run(M('2026-12'), sevenPlusFixed).top5.every(e => !e.fixedId)).toBe(true) })
it('TC-M5-P06 / TC-M5-015 / 006', () => expect(run(p({type:'loans'}), loans4).loan).toEqual({lent:8000, got:3000, toGet:5000, borrowed:5000, repaid:1000, toPay:4000}))
it('TC-M5-016', () => expect([settled2Dec, dueDec10, dueDec20, noDue].map(e => loanStatus(e, T))).toEqual(['Settled on 2 Dec 2026','Overdue · due 10 Dec 2026','Pending · due 20 Dec 2026','Pending']))
it('budget only monthly (OP-M5-10)', () => { expect(run(M('2026-12'), worked).budget).not.toBeNull(); expect(run(R('2026-12-01','2026-12-13'), worked).budget).toBeNull() })
```
- [ ] **Step 2:** Run `npx vitest run src/domain/reports.test.ts` and expect FAIL: `loanStatus` is undefined and `rank` is `[]`.
- [ ] **Step 3:** Implement the §3.4 rest, plus `loanStatus` = `loanState` mapped to the §3.7 English strings.
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add src/domain/reports.* && git commit -m "M5: statement, ranking, loans, budget"`.

### Task 4: Titles, period text, highlights, chart specs, cache
**Covers:** LLD §3.4 (titles, sub, cache), §3.5, §3.6; TC-M5-006 (sub), 013/014 (highlight), 017, 018; RF2.
**Files:** Modify `src/domain/reports.ts` and `.test.ts`.
**Interfaces:**
```ts
export type ChartId = 'pTrend'|'pCat'|'pMix'|'pRank'|'pStack'|'pDow'|'pBud'|'pLoan';
export function highlights(model: Model, fmtMoney: (n: number) => string, fmt?: { t: typeof t; ym: (ym: string) => string; dow: (d: number) => string }): [string, string][];   // D-44; English defaults; month short form "Dec 2026" (D-45)
export function chartSpecs(model: Model): [ChartId, string, boolean][];
```
- [ ] **Step 1:** `rs = n => 'Rs. ' + n.toLocaleString('en-IN')`.
```ts
it('titles / sub', () => expect([M('2026-12'), Y(2026), p({type:'loans'}), R('2026-12-01','2026-12-07')].map(x => run(x, []).sub)).toEqual(['Dec 2026','2026','All time','1 Dec 2026 – 7 Dec 2026']))
it('TC-M5-013 highlight', () => expect(highlights(run(MM('2026-10','2026-12'), salaries), rs)).toContainEqual(['Salary','+Rs. 5,000 · Dec 2026 (Rs. 50,000 → Rs. 55,000)']))
it('TC-M5-014a highlight', () => expect(Object.fromEntries(highlights(run(W('2026-12-13'), monSatRent), rs))['Heaviest spending day']).toBe('Saturday · Rs. 2,000 (excl. fixed)'))
it('loans + empty (RF2)', () => { expect(highlights(run(p({type:'loans'}), loans4), rs).map(h => h[0])).toEqual(['Still to receive','Still to pay','Net position','Paid back so far','Received back so far','Overdue']); expect(highlights(run(M('2026-12'), []), rs).map(h => h[0])).not.toContain('Top category') })
it('TC-M5-017', () => { const ids = m => chartSpecs(m).map(s => s[0]); expect(ids(run(M('2026-12'), worked))).toEqual(['pTrend','pCat','pMix','pDow','pBud','pLoan']); expect(ids(run(MM('2026-10','2026-12'), octNovDec))).toEqual(['pTrend','pCat','pMix','pRank','pStack','pDow']); expect(ids(run(p({type:'loans'}), loans4))).toEqual(['pLoan']); expect(run(R('2026-10-12','2026-12-13'), []).daily).toBe(false); expect(run(R('2026-10-13','2026-12-13'), []).daily).toBe(true) })
it('TC-M5-018', () => { const d = {meta, entries:worked, version:7}; expect(buildReport(M('2026-12'), d, T)).toBe(buildReport(M('2026-12'), d, T)); expect(buildReport(M('2026-12'), {...d, version:8}, T)).not.toBe(buildReport(M('2026-12'), d, T)) })
```
  The `worked` fixture has a saved plan and the Ravi loan, so (a) ends with `pBud`, `pLoan`. `wide` is true only for pTrend, pBud and the Loans pLoan (mockup `chartSpecs`).
- [ ] **Step 2:** Run `npx vitest run src/domain/reports.test.ts` and expect FAIL: `highlights is not a function`.
- [ ] **Step 3:** Implement titles and `sub` (§3.4), `highlights` (§3.5, shares 0 when `spent = 0`), `chartSpecs` (§3.6), and the 8-entry `Map` cache keyed `JSON.stringify(params)+'|'+today+'|'+version`.
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add src/domain/reports.* && git commit -m "M5: titles, highlights, chart specs, cache"`.

### Task 5: `fileName`
**Covers:** LLD §3.8; REP-06; TC-M5-019, 020, 021; QA N10, P08 (name); RF1, RF4.
**Files:** Modify `src/domain/reports.ts` and `.test.ts`. **Interfaces:** `export function fileName(model: Model, ext: 'pdf'|'xlsx'): string`.
- [ ] **Step 1:**
```ts
it('TC-M5-P08 / TC-M5-019', () => { expect(fileName(run(M('2026-12'), []), 'pdf')).toBe('PaisaFlow Monthly report Dec 2026.pdf'); expect(fileName(run(R('2026-12-01','2026-12-07'), []), 'pdf')).toBe('PaisaFlow Custom days report 1 Dec 2026 - 7 Dec 2026.pdf') })
it('TC-M5-N10 / TC-M5-020', () => { expect(fileName(run(p({type:'loans'}), []), 'xlsx')).toBe('PaisaFlow Loans dues report All time.xlsx'); expect(fileName(catModel('Food & drinks'), 'pdf')).toMatch(/^PaisaFlow Category report Food drinks [^&·]*\.pdf$/) })
it('TC-M5-021 (RF1, RF4)', () => { const a = fileName(catModel('A'.repeat(120)), 'pdf'); expect(a.length - 4).toBeLessThanOrEqual(90); expect(a).not.toMatch(/ \.pdf$/); expect(fileName(catModel('ഭക്ഷണം'), 'pdf')).toMatch(/^PaisaFlow Category report [A-Za-z0-9\-]+(?: [A-Za-z0-9\-]+)*\.pdf$/) })
```
- [ ] **Step 2:** Run `npx vitest run src/domain/reports.test.ts` and expect FAIL: `fileName is not a function`.
- [ ] **Step 3:** Implement the §3.8 replace chain, copied exactly.
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add src/domain/reports.* && git commit -m "M5: report file name"`.

### Task 6: PDF export
**Covers:** LLD §4.1–§4.4, §7; ADR-013; TC-M5-022–025, 109a/c (PDF); QA P08 (A4, pages), P10 (auto part), N06 (PDF); OP-M5-4/5; RF1, RF2, RF4.
**Files:**
- Modify `package.json` and the lock: `npm i -E jspdf@2.5.1 jspdf-autotable@3.8.2`.
- Create `src/export/pdf.ts` and `.test.ts`.

**Interfaces:**
```ts
export type ChartLike = { stop(): unknown; update(mode: 'none'): unknown; canvas: { toDataURL(t: 'image/png'): string } };
export interface ExportCtx { lang: string; cur: string; profileName: string; today: string; charts?: Partial<Record<ChartId, ChartLike>> }
export function pdfText(s: string): string;  export function pdfMoney(n: number, cur: string): string;
export function chartImage(c: ChartLike | undefined): string | null;
export async function makePdf(model: Model, ctx: ExportCtx): Promise<Blob>;   // import() failure → rejects with name 'LibLoadError'
```
- [ ] **Step 1:** Create `jsPDF({ …, compress: false })`. Read back with `raw = new TextDecoder('windows-1252').decode(await blob.arrayBuffer())`: Helvetica writes WinAnsi bytes, so a UTF-8 read would garble ü and €.
```ts
it('TC-M5-022', () => { expect(pdfText('₹ → നന്ദി – Müller')).toBe('? to ????? - Müller'); expect(pdfMoney(-120000, '₹')).toBe('-Rs. 1,20,000') })
it('TC-M5-025', () => { const c = spyChart(); expect(chartImage(c)).toMatch(/^data:/); expect(order(c)).toEqual(['stop','update:none','toDataURL:image/png']); expect(chartImage(undefined)).toBeNull() })
it('TC-M5-P08 / TC-M5-023', async () => { const raw = await pdf(multi3, en); expect(raw).toContain('/MediaBox [0 0 595.28 841.89]'); for (const s of ['PaisaFlow','INCOME','AVG / DAY','Monthly statement','Total']) expect(raw).toContain(s); const n = pageCount(raw); for (let i = 1; i <= n; i++) expect(raw).toContain(`Page ${i} of ${n}`) })
it('TC-M5-P10 / TC-M5-024', async () => { expect(await pdf(multi3, {...en, lang:'de'})).toContain(t('Monthly statement', {}, 'de')); expect(await pdf(multi3, {...en, lang:'ml'})).toContain('Monthly statement') })
it('TC-M5-N06 / TC-M5-109a,c (RF2)', async () => { expect(await pdf(empty, en)).toContain('Page 1 of 1'); expect(await pdf(uncat, en)).toContain('Uncategorised') })
it('RF1 / RF4', async () => { const raw = await pdf(withNote('നന്ദി', 'x'.repeat(200)), {...en, profileName:'ആശ'}); expect(raw).toMatch(/\?{5}/); expect(raw).not.toMatch(/[\u0D00-\u0D7F]/) })
it('lib load', async () => { vi.doMock('jspdf', () => { throw new Error('x') }); await expect((await import('./pdf.ts')).makePdf(empty, en)).rejects.toHaveProperty('name', 'LibLoadError') })
```
- [ ] **Step 2:** Run `npx vitest run src/export/pdf.test.ts` and expect FAIL with "Failed to resolve import ./pdf.ts".
- [ ] **Step 3:** Implement `makePdf` per §4.1 using `(await import('jspdf-autotable')).default(doc, opts)`. Wrap only the `import()` calls in try/catch → `LibLoadError`. Then implement `chartImage` (§4.2), `pdfMoney` (§4.4) and `pdfText` (§4.3), which iterates by code point:
```ts
[...s.replace(/→/g, 'to').replace(/[−–—]/g, '-')].map(c => c !== '€' && c.codePointAt(0)! > 0xff ? '?' : c).join('')
```
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add package.json package-lock.json src/export/pdf.* && git commit -m "M5: PDF export"`.

### Task 7: Excel export
**Covers:** LLD §5.1–§5.3, §7; ADR-014; TC-M5-026–030, 109c (Excel); QA P11 (auto part); OP-M5-3, OP-M5-9; RF1, RF2, RF4, RF5.
**Files:**
- Modify `package.json` and the lock: `npm i -E exceljs@4.4.0`.
- Create `src/export/excel.ts` and `.test.ts`.

**Interfaces:** `excelDate(s: string): Date`, `sheetName(name: string): string`, `makeXlsx(model: Model, ctx: ExportCtx): Promise<Blob>` (rejects `LibLoadError`).
- [ ] **Step 1:** Read back with `wb = await read(blob)` (`new ExcelJS.Workbook().xlsx.load(await blob.arrayBuffer())`).
```ts
it('TC-M5-026', async () => { const wb = await read(await makeXlsx(monthly, ctx)); expect(wb.worksheets.map(w => w.name)).toEqual(['Summary','Categories','Entries','Loans']); for (const w of wb.worksheets) { expect(w.views[0]).toMatchObject({state:'frozen', ySplit:4}); expect(w.getRow(4).getCell(1).font.bold).toBe(true) } })
it('TC-M5-P11 / TC-M5-027', async () => { const wb = await read(await makeXlsx(multi3, ctx)); expect(wb.worksheets.map(w => w.name)).toEqual(['Summary','Statement','Categories','Entries','Loans']); const s = wb.getWorksheet('Statement')!; expect(s.getRow(s.rowCount).getCell(1).value).toBe('Total'); expect((await read(await makeXlsx(loansM, ctx))).worksheets.map(w => w.name)).toEqual(['Summary','Loans']) })
it('TC-M5-028 (RF5)', async () => { for (const tz of ['Asia/Kolkata','America/Los_Angeles']) { process.env.TZ = tz; const c = dateCell(await read(await makeXlsx(dec5, ctx))); expect((c.value as Date).getTime()).toBe(Date.UTC(2026,11,5)); expect(c.numFmt).toBe('dd mmm yyyy') } })
it('TC-M5-029', async () => { const wb = await read(await makeXlsx(monthly, ctx)); expect(cell(wb,'Summary','Income')).toMatchObject({value:12000, numFmt:'"₹"#,##0;[Red]-"₹"#,##0'}); expect(cell(wb,'Summary','Savings rate')).toMatchObject({value:0.53, numFmt:'0%'}) })
it('TC-M5-030 (RF4)', async () => { const e = (await read(await makeXlsx(longNote, ctx))).getWorksheet('Entries')!; expect(col(e,'Note')).toMatchObject({width:46}); expect(col(e,'Note').alignment?.wrapText).toBe(true); expect(col(e,'Category').width).toBe(11); expect(e.columns.every(c => c.width! <= 60)).toBe(true); expect(sheetName('Summary: Jan/Feb [x] very long name over limit')).toMatch(/^[^\\/*?:[\]]{1,31}$/) })
it('TC-M5-109c / RF1 / RF2', async () => { const e = (await read(await makeXlsx(uncatMlNote, ctx))).getWorksheet('Entries')!; expect(colValues(e,'Category')).toContain('Uncategorised'); expect(colValues(e,'Note')).toContain('നന്ദി'); const c = (await read(await makeXlsx(empty, ctx))).getWorksheet('Categories')!; expect(c.getRow(c.rowCount).values).toContain(0) })
it('lib load', async () => { vi.doMock('exceljs', () => { throw new Error('x') }); await expect((await import('./excel.ts')).makeXlsx(empty, ctx)).rejects.toHaveProperty('name', 'LibLoadError') })
```
- [ ] **Step 2:** Run `npx vitest run src/export/excel.test.ts` and expect FAIL with "Failed to resolve import ./excel.ts".
- [ ] **Step 3:** Implement `makeXlsx` per §5.1, with the cell rules and widths `clamp(10, len + 3, wrap ? 46 : 60)`. Implement `excelDate` (§5.2) and `sheetName` (§5.3).
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add package.json package-lock.json src/export/excel.* && git commit -m "M5: Excel export"`.

### Task 8: View logic — load data, save, export messages
**Covers:** LLD §6.1, §7; FRD §8.2 messages; DP §6.4; TC-M5-101, 102, 105–108; QA N07, N08, N09, N11, P08 (note); OP-M5-1, OP-M5-6; RF3.
**Files:** Create `src/views/Reports.svelte` (`<script module>` only) and `src/views/Reports.test.ts`.
**Interfaces:**
```ts
export async function loadReportData(params: ReportParams, today: string): Promise<{ data: { meta: Meta; entries: Entry[]; version: number }; missing: number[] }>;
export async function saveFile(name: string, blob: Blob, kind: 'pdf'|'xlsx'): Promise<string>;   // returns the note key
export async function exportReport(kind: 'pdf'|'xlsx', model: Model, ctx: ExportCtx): Promise<string>;
```
- [ ] **Step 1:** Use `vi.mock('../store/local.ts')`, `vi.mock('../store/sync.ts')` and `vi.stubGlobal('window' | 'document' | 'URL', …)`.
```ts
it('TC-M5-101', async () => { knownYears.mockReturnValue([2024,2026]); await loadReportData(Y(2024), T); expect(ensureYears).toHaveBeenCalledWith([2024]); expect(entriesBetween).toHaveBeenCalledWith('2024-01-01','2024-12-31') })   // "download once" = M7 TC-M7-118
it('TC-M5-N11 / TC-M5-102', async () => { ensureYears.mockResolvedValue({ok:false, missing:[2025], reason:'offline'}); expect((await loadReportData(MM('2025-11','2026-01'), T)).missing).toEqual([2025]) })
it('RF3 unknown future year', async () => { knownYears.mockReturnValue([2026]); ensureYears.mockResolvedValue({ok:true, missing:[]}); expect((await loadReportData(W('2026-12-31'), T)).missing).toEqual([]) })
it('TC-M5-P08 / TC-M5-105', async () => { const pick = stubPicker(); expect(await saveFile('a.pdf', blob, 'pdf')).toBe('PDF saved.'); expect(pick).toHaveBeenCalledWith(expect.objectContaining({suggestedName:'a.pdf'})) })
it('TC-M5-N07 / TC-M5-106', async () => { stubPicker(rejectWith('AbortError')); expect(await saveFile('a.xlsx', blob, 'xlsx')).toBe('Download cancelled.') })
it('TC-M5-N08 / TC-M5-107a', async () => { stubPicker(rejectWith('NotAllowedError')); expect(await saveFile('a.pdf', blob, 'pdf')).toBe('Could not save the file here (NotAllowedError).') })
it('TC-M5-107b', async () => { vi.mocked(makeXlsx).mockRejectedValue(new Error('boom')); expect(await exportReport('xlsx', m, ctx)).toBe('Could not save the file here (build).') })
it('TC-M5-N09 / TC-M5-107c,d', async () => { for (const [k, msg] of [['pdf','PDF library did not load. Check your connection and reload.'], ['xlsx','Excel library did not load. Check your connection and reload.']]) { libFail(k); expect(await exportReport(k, m, ctx)).toBe(msg) } })
it('TC-M5-108', async () => { vi.useFakeTimers(); const a = stubAnchor(); expect(await saveFile('a.xlsx', blob, 'xlsx')).toBe('Excel file saved.'); expect(a).toMatchObject({download:'a.xlsx'}); expect(a.click).toHaveBeenCalled(); vi.advanceTimersByTime(60000); expect(URL.revokeObjectURL).toHaveBeenCalled() })
```
- [ ] **Step 2:** Run `npx vitest run src/views/Reports.test.ts` and expect FAIL with "Failed to resolve import ./Reports.svelte".
- [ ] **Step 3:** Implement:
  - `loadReportData` = `ensureYears(yearsFor(period, knownYears()))`, then `entriesBetween`, `getMeta` and `dataVersion`;
  - `saveFile` per §6.1;
  - `exportReport` per the §6 button rows and the §7 table (`console.error` on a build error).
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5:** Run `git add src/views/Reports.* && git commit -m "M5: report data loading, save, export messages"`.

### Task 9: S7 screen — settings card, preview, charts, downloads (e2e)
**Covers:** LLD §6, §3.6, §7; REP-01–05; TC-M5-005b, 103, 104, 105/106/108 (e2e), 109a/b/c; QA P01, P08, P10 (screen), P11, N03, N04, N05, N06, N07, N11 (note); OP-M5-1, 2, 6, 7; ADR-020 CSP.
**Files:**
- Modify `src/views/Reports.svelte` (the component), `src/i18n/dict.ts`, and `src/App.svelte` or the M7 route table.
- Create `tests/e2e/M5-Reports.spec.ts`, plus `tests/e2e/fake-google.ts` if M7/M1 did not add one.

**Interfaces:**
- Consumes the Task 1–8 exports, M7 `t`/`money`/`ymLabel`/`dLabel`/`emptyState`, M6 `catLabel`, and Chart.js through M2's `chart(canvas, cfg)` from `src/ui/chart.ts` (D-42; one instance per `ChartId`, destroyed in `$effect` cleanup).
- `ctx.charts` = that registry.
- [ ] **Step 1:**
  - `beforeEach`: `fakeGoogle(page, {'paisaflow-meta.json': meta /* profile "Asha" */, 'paisaflow-entries-2026.json': worked})`, set the clock, sign in, then `goto('/#reports')`.
  - Fail any test on a console message matching `/Content Security Policy/`.
```ts
test('TC-M5-P01 / TC-M5-104', …)  // 'Monthly report', 'Dec 2026', 6 KPI tiles, a <canvas> per chart spec, Category breakdown has 'Budget' and 'Used'
test('TC-M5-N05 / TC-M5-103', …)  // no user/member/everyone control; 'Asha' shown; Multi-month and Loans & dues hide 'Category'; Loans & dues hides 'Include all transactions'
test('TC-M5-N03 / TC-M5-005b', …) // Year 1999 + blur → 2000; 2101 → 2100
test('TC-M5-N06 / TC-M5-109a', …) // empty month: 'No entries in this period.', no canvas
test('TC-M5-N04 / TC-M5-109b', …) // Loans & dues, no loans: tiles '₹0', 'No loans yet.'
test('TC-M5-109c', …)             // 'Uncategorised'
test('TC-M5-N11', …)              // this test only also serves 'paisaflow-entries-2025.json': 500; Multi-month Nov 2025–Jan 2026 → 2026 data + OP-M5-6 note
test('TC-M5-P08 / TC-M5-108', …)  // picker deleted; click 'PDF' → suggestedFilename 'PaisaFlow Monthly report Dec 2026.pdf', bytes '%PDF-', note 'PDF saved.'
test('TC-M5-P11', …)              // Multi-month Oct–Dec, 'Excel' → 'PaisaFlow Multi-month comparison 1 Oct 2026 - 31 Dec 2026.xlsx', bytes 'PK', 'Excel file saved.'
test('TC-M5-N07 / TC-M5-106', …)  // picker stub rejects DOMException('', 'AbortError') → 'Download cancelled.'
test('TC-M5-P10', …)              // prefs lang 'ml': screen title in Malayalam; downloaded PDF bytes contain 'Monthly report'
```
- [ ] **Step 2:** Run `npx playwright test M5` and expect FAIL: `#reports` has no S7 content.
- [ ] **Step 3:** Implement the component per §6:
  - Use the mockup markup and classes (`Design/PaisaFlow-mockup.html` ~395–471 and 1607). The buttons are `PDF` and `Excel`.
  - Params live in `$state` with the §6 defaults. The preview is `buildReport` after `loadReportData`.
  - Draw the charts as in the mockup `reportPaper` block. The buttons are disabled while exporting.
  - Add the M5 strings to `dict.ts` and wire `#reports`.
  - Never loosen the CSP. If a library needs `unsafe-eval`, stop and report it as an ADR-020 conflict.
- [ ] **Step 4:** Run `npx playwright test M5` and expect PASS on both the desktop and mobile projects.
- [ ] **Step 5:** Run `git add src/views/Reports.svelte src/i18n/dict.ts src/App.svelte tests/e2e/ && git commit -m "M5: Reports screen, preview, downloads"`.

### Task 10: Full-module verification
- [ ] **Step 1:** Run `npm run check` and expect 0 errors and 0 warnings.
- [ ] **Step 2:** Run `npm test` and expect all Vitest files to pass.
- [ ] **Step 3:** Run `npm run e2e` and expect every spec to pass on both projects, `login.spec.ts` included.
- [ ] **Step 4:** Run `npm run build`. jspdf and exceljs must be separate lazy chunks, not in the entry chunk.
- [ ] **Step 5:** Sync the docs:
  - Update the QA rows whose Expected Result changed.
  - Update M5-LLD §1/§6 (the `<script module>` exports, `saveFile` returning the note, the component replacing `renderReports`) and Overall §7 for the OQ answers.
  - Run `git commit -m "M5: verification and doc sync"`.

| QA id | Task | Test |
|---|---|---|
| P01 | 9 | `TC-M5-P01 / TC-M5-104` |
| P02 / P03 | 1 | `TC-M5-P02 / 001`, `TC-M5-P03 / 002` |
| P04 | 2 | `TC-M5-P04 / 003b` |
| P05 | 3, 7 | `TC-M5-P05 / 012`; Total row in `TC-M5-P11 / 027` |
| P06 | 3, 4 | `TC-M5-P06 / 015`; "All time" in `titles / sub` |
| P07 | 2 | `TC-M5-P07 / 010` |
| P08 | 5, 6, 8, 9 | `TC-M5-P08 / 019`, `/ 023`, `/ 105`, e2e `/ 108` |
| P09 | 6 + manual | `TC-M5-025` checks stop → update('none') → toDataURL. A visually complete image needs a real animating canvas: manual TC-M5-202 |
| P10 | 6, 9 + manual | `TC-M5-P10 / 024`, e2e `TC-M5-P10`. "No broken glyphs" is visual: manual TC-M5-204 |
| P11 | 7, 9 + manual | `TC-M5-P11 / 027`, `028`, `029`, e2e `TC-M5-P11`. Opening in Excel, LibreOffice and Sheets: manual TC-M5-203 |
| N01 / N02 | 1 | `TC-M5-N01 / 003a`, `TC-M5-N02 / 004` |
| N03 | 9 | e2e `TC-M5-N03 / 005b` |
| N04 | 9 | e2e `TC-M5-N04 / 109b` |
| N05 | 9 | e2e `TC-M5-N05 / 103` |
| N06 | 6, 9 | `TC-M5-N06 / 109a,c` (PDF), e2e `TC-M5-N06 / 109a` |
| N07 | 8, 9 | `TC-M5-N07 / 106` (unit + e2e) |
| N08 | 8 | `TC-M5-N08 / 107a` |
| N09 | 8 | `TC-M5-N09 / 107c,d` |
| N10 | 5 | `TC-M5-N10 / 020`, `TC-M5-021` |
| N11 | 8, 9 | `TC-M5-N11 / 102`, e2e `TC-M5-N11` |

Test-Spec TC-M5-201…206 stay manual (phone performance, animation, office apps, glyphs, TWA download = the OP-M5-1 gate, a11y).

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

- **OQ-1** `t(text, vars?, lang?)` provided by M7 (D-14).
- **OQ-2** `highlights(model, fmtMoney, fmt?)` with English defaults; PDF dates via `Intl` `de-DE` (D-44).
- **OQ-3** Short month form "Dec 2026" (D-45).
- **OQ-4** Ship OP-M5-6 texts as proposed (D-02).
- **OQ-5** Use M2's `chart(canvas, cfg)` from `src/ui/chart.ts`; keep a view registry (D-42).
- **OQ-6** PDF uses `t('Uncategorised', {}, pdfLang)` for a missing category (D-48).

## Self-review
- **Coverage:** all 22 QA ids are mapped. Test-Spec 001–030 are in Tasks 1–7, and 101–109 in Tasks 8–9. Gaps I found and fixed:
  - The 005b clamp is view behaviour, so it is tested in e2e.
  - 101 "download once" is the M7 contract (TC-M7-118).
  - 107c/d needed `LibLoadError`.
  - The cache needed unique test versions.
  - PDF read-back is windows-1252.
  - The 2025 HTTP 500 is scoped to N11 only.
- **Types:** `ReportParams`, `Period`, `Model`, `Per`, `ChartId`, `ExportCtx` and `ChartLike` are each defined once and reused with the same names. Cross-module signatures come from the provider LLDs, because §7 has names only.
