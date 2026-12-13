# M4 Financial Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build screen S6 (`#tracker`) so users can add, edit, delete and settle entries and loans, with fixed costs auto-posted once per month on every device.

**Architecture:** Pure rules live in `src/domain/entries.ts` and `src/domain/fixed.ts` (ADR-012). `views/Tracker.svelte` only renders and writes through M7 `store/local.ts` (L1, L4). `postDue` is the one M4 function that touches the store: it prefetches, calls the pure `dueFixed`, then calls `insertIfAbsent` per record (LLD §4.5).

**Tech Stack:** Svelte 5 + strict TS (ADR-024); Vitest + Playwright (ADR-022); `fake-indexeddb` (ADR-022 says it lands with `store/local.ts`, i.e. M7; add it to `devDependencies` only if missing). No other libraries.

**Spec:** `Docs/LLD/M4-LLD.md` · `Docs/Test-Spec/M4-Test-Spec.md` · `Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md` · OP-M4-1…11 in `Docs/TDD/PaisaFlow-Overall-TDD.md` §9 · states in `Docs/HLD/M4-HLD.md` §5.

**Depends on:**
- From M7 `store/local.ts`:
  - `getMeta`, `putEntry`, `deleteEntry`, `moveEntry`
  - `entriesBetween(from, to)` and `getEntry(id)`: "Live records only, except `getEntry` which also returns tombstones"
  - `insertIfAbsent(rec)`: "One transaction; tombstone counts as present; no restamp"
  - Outside §7, from M7-LLD §1: `getDevice()` and `on('change')`
- From M7 `store/sync.ts`: `mergeFile` (tests only)
- From M7 `i18n/translate.ts`: `t`, `money`, `ymLabel`, `dLabel`, and `names()` (outside §7)
- From M7 `ui/*.svelte`: `esc`, `toast`, `confirmDialog`, `emptyState`, `pill`
- Nothing from M3

**Provides:**
- `postDue(today) → Promise<number>` for the M4 view and M6 S8: "Inserts due fixed entries with `insertIfAbsent`; returns count added"
- `loanState(entry, today)` for M2 and M5: "`pending`, `overdue` or `settled`"
- `loanTotals` and `upcomingFixed` for M2 (M4-TDD §5)

## Global Constraints

- L1: views call only `domain/*` and `store/local.ts`; never `store/drive.ts` or `fetch`.
- L2: `domain/*` is pure; the only exception is `postDue`, placed by the LLD (Resolved Decision 1).
- L3: only `store/sync.ts` talks to Drive; M4 imports `mergeFile` in tests only.
- L4: writes go through `putEntry`, `deleteEntry` or `moveEntry` (stamped), or `insertIfAbsent` (not stamped).
- L5: visible text goes through `t()`; user text through `{value}` or `esc()`; never `{@html}` with user data (ADR-020).
- L6: amount is an integer number of rupees, greater than 0; months are `YYYY-MM`; dates are `YYYY-MM-DD` in local time; test today is `2026-12-13`.
- Ids: user entries are `"e-" + crypto.randomUUID()`; auto-posts are `e-fix-<fixedId>-<YYYY-MM>` with `updatedAt: 0`; a year move gives a new id and tombstones the old one (ADR-011, OP-M7-2).
- Never hard-delete: use a tombstone (`deleted: true`). A tombstone blocks re-posting.
- Loan status is stored as `open` | `settled`; a stray `pending` or `null` reads as `open` (OP-M4-1); it displays as Pending, Overdue or Settled.
- Constants come only from `src/config.ts`.
- Tests: Vitest in `src/domain/entries.test.ts` and `src/domain/fixed.test.ts`; Playwright in `tests/e2e/M4-tracker.spec.ts` with GIS and Drive faked by `page.route` as in `tests/e2e/login.spec.ts`; never call real Google.
- Every test title carries its Test-Spec id and, where one exists, its QA id.
- User-facing text is exactly as in LLD §3.3 and §5 and HLD §5; never invent wording.

## Review Focus

1. **Local date vs UTC.** `toISOString()` or `new Date('YYYY-MM-DD')` shifts the day in IST. That moves fixed-cost posting by a day and breaks weekday headers. Tests: Task 5 (`localToday` at 00:30 in Asia/Kolkata) and Task 8 (E2E header "10 Dec · Thu").
2. **Fixed entry posted twice.** This can happen when boot and visibility race on one device, or when two devices post while offline. TC-M4-105 is sequential only. Test: Task 7, where `Promise.all` of two `postDue` calls produces one record.
3. **Year boundary.** In January, the lookback must read the 2026 data. An edit from 30 Dec to 2 Jan must go through `moveEntry`. Tests: Task 7 (`postDue('2027-01-02')` with the Dec tombstone returns 0) and Task 9 (TC-M4-104).
4. **Fixed entry moved into another year blocks that month's own posting** (LLD §7 step 4, OP-M4-9). Test: Task 6.
5. **Stray data on the read path.** A restored loan with status `pending` drops out of To receive unless the view normalises it first. A deleted category must show "Uncategorised". Test: Task 8 E2E.

## File Structure

| File | Create/Modify | Responsibility | LLD |
|---|---|---|---|
| `src/domain/entries.ts` (+ `.test.ts`) | Create | Entry types and the §3 functions | §2, §3 |
| `src/domain/fixed.ts` (+ `.test.ts`) | Create | `localToday` and the §4 functions | §4 |
| `src/domain/m4.fixture.ts` | Create | Test-Spec seed meta (types `t-exp` `t-inc` `t-rcv` `t-pay`, user type `t-7f3a` that works as income; categories `c-food` `c-rent` `c-salary` `c-hand-loan-given` `c-borrowed`), `TODAY` | Test-Spec preamble |
| `src/views/Tracker.svelte` | Create | S6 screen | §5, §6 |
| `src/i18n/dict.ts` · `src/App.svelte` · `src/main.ts` | Modify (owned by M7) | M4 strings · `#tracker` route if missing · `postDue` triggers | M7 §7.1 · Overall §6 · §4.5 |
| `tests/e2e/M4-tracker.spec.ts` | Create | S6 journeys | Test-Spec §2 |
| `tests/e2e/m4-seed.ts` | Create only if M7 has no e2e seed helper | `seed(page, {meta, entries})`: writes `paisaflow-boot` and the IndexedDB `paisaflow-1` rows (Overall §4.1); routes `accounts.google.com/gsi/client` and `googleapis.com/{oauth2,drive,upload}/**`; records upload bodies | Overall §4.1 |

## Tasks

Commands: unit tests run with `npx vitest run src/domain/<file>.test.ts` and E2E with `npx playwright test M4`. In Step 2, the expected failure is "the export or route does not exist yet". In Step 4, every test in that file passes.

### Task 1: Entry types, `categoriesForType`, `validateEntry`
**Covers:** LLD §2, §3.2, §3.3 · TC-M4-001…010 · QA N01–N07, P03, P04 · OP-M4-4, OP-M4-5
**Files:** Create `src/domain/entries.ts`, `src/domain/entries.test.ts`, `src/domain/m4.fixture.ts`
**Interfaces:**
- `type Kind = 'expense'|'income'|'receivable'|'payable'|'saving'`
- `interface Entry` (fields as in LLD §2)
- `interface EntryForm { typeId: string; date: string; catId: string; person: string; due: string; note: string; amount: string }`
- `categoriesForType(meta: Meta, typeId: string): Category[]`
- `validateEntry(form: EntryForm, meta: Meta): string | null`
- `Meta`, `Category`, `Type`, `Fixed`: import them from M7 `store/local.ts` if it exports them; otherwise declare them here from Overall §4.2.

- [ ] **Step 1: Write the failing test.** The valid base form is `ok = { typeId:'t-exp', date:'2026-12-10', catId:'c-food', person:'', due:'', note:'', amount:'450' }`.
```ts
test('TC-M4-001/002 TC-M4-N04', () => { for (const date of ['', '2026-02-30']) expect(validateEntry({ ...ok, date }, meta())).toBe('Pick a date'); });
test('TC-M4-003 TC-M4-N02', () => expect(validateEntry({ ...ok, catId: '' }, meta())).toBe('Pick a category'));
test('TC-M4-004 TC-M4-N03', () => expect(validateEntry({ ...ok, typeId: 't-inc' }, meta())).toBe('Pick a category'));
test('TC-M4-005/006 TC-M4-N01', () => { for (const amount of ['', '0', '-5', '12.5']) expect(validateEntry({ ...ok, amount }, meta())).toBe('Enter an amount'); });
test('TC-M4-007 TC-M4-N05', () => expect(validateEntry({ ...ok, typeId: 't-rcv', catId: 'c-hand-loan-given', person: '  ' }, meta())).toBe('Enter a name'));
test('TC-M4-008 TC-M4-N06 TC-M4-P04', () => { expect(validateEntry({ ...ok, note: 'x'.repeat(121) }, meta())).toBe('Note can be up to 120 characters'); expect(validateEntry({ ...ok, note: 'x'.repeat(120) }, meta())).toBeNull(); });
test('TC-M4-009 TC-M4-N07', () => expect(validateEntry({ ...ok, catId: '', amount: '' }, meta())).toBe('Pick a category'));
test('TC-M4-010 TC-M4-P03', () => expect(categoriesForType(meta(), 't-7f3a').map((c) => c.id)).toContain('c-salary'));
```
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/entries.test.ts`.
- [ ] **Step 3: Implement both functions.** Apply the rules in LLD §3.3 order. A real date matches the regex and survives a round-trip through local `new Date(y, m-1, d)`.
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/entries.ts src/domain/entries.test.ts src/domain/m4.fixture.ts && git commit -m "M4: entry validation and categories by kind"`

### Task 2: `newEntryId`, `yearOf`, `ymOf`, `buildEntry`, `applyEdit`, `normaliseStatus`
**Covers:** LLD §3.1, §3.4–§3.6 · TC-M4-011…017 · QA P01, P02, P06 (domain part) · ADR-011, OP-M4-1, OP-M7-2
**Files:** Modify `src/domain/entries.ts`, `src/domain/entries.test.ts`
**Interfaces:**
- `newEntryId(): string`
- `yearOf(date: string): number`
- `ymOf(date: string): string`
- `buildEntry(form: EntryForm, meta: Meta): Entry` (with no `updatedAt` or `deviceId`)
- `applyEdit(old: Entry, form: EntryForm, meta: Meta): { put: Entry; deleteId: string | null }`
- `normaliseStatus(e: Entry): Entry`

- [ ] **Step 1: Write the failing test.**
```ts
test('TC-M4-011 TC-M4-P01', () => { const e = buildEntry({ ...ok, note: ' Dinner ' }, meta());
  expect(e).toMatchObject({ kind: 'expense', amount: 450, note: 'Dinner', person: null, due: null, status: null, settledOn: null }); expect(e.id).toMatch(/^e-/); });
test('TC-M4-012 TC-M4-P02', () => expect(buildEntry({ ...ok, typeId: 't-rcv', catId: 'c-hand-loan-given', person: 'Ravi' }, meta())).toMatchObject({ kind: 'receivable', status: 'open', due: null }));
test('TC-M4-013', () => expect(applyEdit(old, { ...form(old), amount: '500' }, meta())).toMatchObject({ deleteId: null, put: { id: old.id, amount: 500, fixedId: 'f-1' } }));
test('TC-M4-014 TC-M4-P06', () => { const r = applyEdit(dec30, { ...form(dec30), date: '2027-01-02' }, meta());
  expect(r.put.id).not.toBe(dec30.id); expect(r.put.date).toBe('2027-01-02'); expect(r.deleteId).toBe(dec30.id); });
```
Add these as well:
- TC-M4-015: a settled loan keeps `status` and `settledOn`.
- TC-M4-016: changing a loan to an expense makes `person`, `due`, `status` and `settledOn` all `null`.
- TC-M4-017: `pending` becomes `open`.
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/entries.test.ts`.
- [ ] **Step 3: Implement as in LLD §3.1 and §3.4–§3.6.** The view chooses `moveEntry` when `deleteId` is set (Task 9).
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/entries.ts src/domain/entries.test.ts && git commit -m "M4: build, edit and year-move of entries"`

### Task 3: `loanState`, `loanTotals`, `loanLists`
**Covers:** LLD §3.7, §3.9, §3.10 · HLD §5.1 · TC-M4-018…021, 023 · QA N09 · WF-04, OP-M4-2
**Files:** Modify `src/domain/entries.ts`, `src/domain/entries.test.ts`
**Interfaces:**
- Overall §7 states `loanState(entry, today)` → `pending`, `overdue` or `settled`. LLD §3.7 adds `null` for entries that are not loans: `loanState(e: Entry, today: string): 'pending'|'overdue'|'settled'|null`.
- `loanTotals(allLive: Entry[]): { toReceive: number; toPay: number; net: number; nReceive: number; nPay: number; nextDue: string | null }`
- `loanLists(allLive: Entry[], today: string): { receive: Entry[]; pay: Entry[] }`

- [ ] **Step 1: Write the failing test.**
```ts
test('TC-M4-018', () => expect(loanState(loan({ due: '2026-12-20' }), TODAY)).toBe('pending'));
test('TC-M4-019', () => expect(loanState(loan({ due: '2026-12-10' }), TODAY)).toBe('overdue'));
test('TC-M4-020 TC-M4-N09', () => expect(loanState(loan({ due: null, date: '2024-01-01' }), TODAY)).toBe('pending'));
test('TC-M4-021', () => expect(loanState(loan({ status: 'settled', due: '2026-01-01' }), TODAY)).toBe('settled'));
test('TC-M4-023', () => expect(loanLists([l('e-20', '2026-12-20'), l('e-none', null), l('e-15', '2026-12-15'), settled('e-s')], TODAY).receive.map((e) => e.id)).toEqual(['e-15', 'e-20', 'e-none', 'e-s']));
test('loanTotals', () => expect(loanTotals([rcvOpen2000, payOpen500, paySettled1000])).toMatchObject({ toReceive: 2000, toPay: 500, net: 1500, nReceive: 1, nPay: 1 }));
```
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/entries.test.ts`.
- [ ] **Step 3: Implement as in LLD §3.7, §3.9 and §3.10.** Compare dates as strings. `nextDue` is the smallest `due` among open loans, or `null` (Resolved Decision 7).
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/entries.ts src/domain/entries.test.ts && git commit -m "M4: loan state, totals and lists"`

### Task 4: `monthTotals`, `groupByDay`, `filterEntries`
**Covers:** LLD §3.8, §3.11, §3.12 · TC-M4-022, 024, 025 · QA P11 (domain part) · TRK-02, TRK-07, OP-M4-3
**Files:** Modify `src/domain/entries.ts`, `src/domain/entries.test.ts`
**Interfaces:**
- `monthTotals(monthEntries: Entry[], allLive: Entry[], today: string): { income: number; spent: number; toReceive: number; toPay: number }`
- `groupByDay(monthEntries: Entry[]): { date: string; entries: Entry[]; spent: number }[]`
- `filterEntries(list: Entry[], f: { typeId: string; catId: string; q: string }, categories: Category[]): Entry[]`. The third parameter is new (Resolved Decision 4).

- [ ] **Step 1: Write the failing test.**
```ts
test('TC-M4-022', () => expect(monthTotals(dec, all, TODAY)).toEqual({ income: 50000, spent: 15000, toReceive: 2000, toPay: 0 }));
// dec: income 50000, expense 3000, fixed 12000, saving 5000; all adds open receivable 2000 dated 2025-06 and settled payable 1000
test('TC-M4-024', () => { const g = groupByDay([d('2026-12-03', 100), d('2026-12-10', 200), d('2026-12-10', 300), d('2026-12-05', 50)]);
  expect(g.map((x) => x.date)).toEqual(['2026-12-10', '2026-12-05', '2026-12-03']); expect(g[0].spent).toBe(500); });
test('TC-M4-025 TC-M4-P11', () => { expect(filterEntries(list, { typeId: '', catId: 'c-food', q: '' }, cats).every((e) => e.catId === 'c-food')).toBe(true);
  expect(filterEntries(list, { typeId: '', catId: '', q: ' RAVI ' }, cats).map((e) => e.id)).toEqual(['e-note-ravi', 'e-person-ravi']); });
```
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/entries.test.ts`.
- [ ] **Step 3: Implement as in LLD §3.8, §3.11 and §3.12.** Within a day, order entries by `updatedAt`, newest first.
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/entries.ts src/domain/entries.test.ts && git commit -m "M4: month totals, day groups and filters"`

### Task 5: `localToday`, `fixedEntryId`, `postDate`, `monthsToCheck`
**Covers:** LLD §4.1–§4.3 · TC-M4-026, 027 · QA P13 · FR-20, OP-M4-7, OP-M4-8 · Review Focus 1
**Files:** Create `src/domain/fixed.ts`, `src/domain/fixed.test.ts`
**Interfaces:**
- `localToday(now?: Date): string` (Resolved Decision 2)
- `fixedEntryId(fixedId: string, ym: string): string`
- `postDate(fixed: Fixed, ym: string): string`
- `monthsToCheck(today: string): [string, string]`

- [ ] **Step 1: Write the failing test.**
```ts
process.env.TZ = 'Asia/Kolkata'; // first line of the file
test('localToday is local', () => expect(localToday(new Date(2026, 11, 13, 0, 30))).toBe('2026-12-13'));
test('TC-M4-026', () => expect(fixedEntryId('f-1', '2026-12')).toBe('e-fix-f-1-2026-12'));
test('TC-M4-027 TC-M4-P13', () => { expect(['2026-04', '2027-02', '2028-02'].map((ym) => postDate(fx({ day: 31 }), ym))).toEqual(['2026-04-30', '2027-02-28', '2028-02-29']);
  expect(postDate(fx({ day: 5 }), '2026-12')).toBe('2026-12-05'); });
test('monthsToCheck', () => { expect(monthsToCheck('2026-12-13')).toEqual(['2026-11', '2026-12']); expect(monthsToCheck('2027-01-02')).toEqual(['2026-12', '2027-01']); });
```
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/fixed.test.ts`.
- [ ] **Step 3: Implement as in LLD §4.1–§4.3.** Build `localToday` from `getFullYear`, `getMonth` and `getDate`, never from `toISOString`.
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/fixed.ts src/domain/fixed.test.ts && git commit -m "M4: fixed ids, post dates, months to check"`

### Task 6: `dueFixed` and `upcomingFixed`
**Covers:** LLD §4.4, §4.6, §7 · HLD §5.3 · TC-M4-028…037 · QA N10, N12 · ADR-012, OP-M4-8, OP-M4-9 · Review Focus 4
**Files:** Modify `src/domain/fixed.ts`, `src/domain/fixed.test.ts`. Also modify `Docs/LLD/M4-LLD.md` §4.4 and §4.6 to record the added parameters (Resolved Decision 3).
**Interfaces:**
- `dueFixed(meta: Meta, existing: (id: string) => Entry | undefined, today: string, liveFixedIn: (ym: string) => Set<string>, deviceId: string): Entry[]`
- `upcomingFixed(meta: Meta, monthEntries: Entry[], ym: string, today: string, existing: (id: string) => Entry | undefined): { fixed: Fixed; date: string }[]`

- [ ] **Step 1: Write the failing test.** Fixtures:
  - `f1 = { id:'f-1', name:'House rent', catId:'c-rent', amount:12000, day:5, from:'2026-12', until:null, active:true, deleted:false }`
  - `none = () => undefined`
  - `noLive = () => new Set<string>()`
```ts
test('TC-M4-028 TC-M4-N10', () => expect(dueFixed(m(f1), none, '2026-12-04', noLive, 'd-A')).toEqual([]));
test('TC-M4-029', () => expect(dueFixed(m(f1), none, '2026-12-05', noLive, 'd-A')).toEqual([{ id: 'e-fix-f-1-2026-12', date: '2026-12-05', typeId: 't-exp',
  kind: 'expense', catId: 'c-rent', amount: 12000, note: 'House rent', fixedId: 'f-1', person: null, due: null, status: null, settledOn: null, updatedAt: 0, deviceId: 'd-A', deleted: false }]));
test('TC-M4-034', () => expect(dueFixed(m({ ...f1, from: '2026-06' }), none, TODAY, noLive, 'd-A').map((e) => e.id)).toEqual(['e-fix-f-1-2026-11', 'e-fix-f-1-2026-12']));
test('TC-M4-035', () => expect(dueFixed(m(f1), none, '2027-01-02', noLive, 'd-A').map((e) => e.id)).toEqual(['e-fix-f-1-2026-12']));
test('TC-M4-037', () => expect(upcomingFixed(m({ ...f1, day: 20 }, f2), [], '2026-12', TODAY, (id) => (id === 'e-fix-f-2-2026-12' ? tomb : undefined)).map((u) => u.fixed.id)).toEqual(['f-1']));
```
Each of the following also expects `[]` (or no Jan id):
- TC-M4-030: `existing` returns a tombstone.
- TC-M4-031: `existing` returns an edited record (11000, dated 2026-12-08).
- TC-M4-032: `liveFixedIn('2026-12')` contains `'f-1'`.
- TC-M4-033 / QA N12: the fixed entry is inactive, deleted, has `until` 2026-11, or has `from` 2027-01.
- LLD §7 step 4: `liveFixedIn('2027-01')` contains `'f-1'` on 2027-01-31, so there is no `e-fix-f-1-2027-01`.

Also add TC-M4-036: when `c-rent` is deleted, the posted entry has `typeId` `'t-exp'`.
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/fixed.test.ts`.
- [ ] **Step 3: Implement as in the LLD §4.4 pseudocode and §4.6.** Use one shared `validIn(f, ym)` filter, and sort upcoming entries by day.
- [ ] **Step 4: Run the tests and expect them to pass.**
- [ ] **Step 5: Commit:** `git add src/domain/fixed.ts src/domain/fixed.test.ts Docs/LLD/M4-LLD.md && git commit -m "M4: tombstone-aware dueFixed and upcomingFixed"`

### Task 7: `postDue` on the real store; idempotent across runs and devices
**Covers:** LLD §4.5, §7 step 2 · TC-M4-105, 106 (store), 107, 108, 109, 112 (M4 side) · QA P12, N11 (store) · ADR-012, ADR-018, OP-M4-6 · Review Focus 2, 3
**Files:** Modify `src/domain/fixed.ts`, `src/domain/fixed.test.ts`. Modify `package.json` only if `fake-indexeddb` is missing.
**Interfaces:**
- Produces (Overall §7: `postDue(today) → Promise<number>`): `postDue(today: string = localToday()): Promise<number>`
- Consumes: `getMeta`, `getEntry(id)`, `entriesBetween(from, to)`, `insertIfAbsent(rec)` → `boolean`, `getDevice()`
- Tests also use `open`, `destroy`, `deleteEntry`, `putRecord`, `outboxFiles`, and `mergeFile(local, remote)`.

- [ ] **Step 1: Write the failing test.**
  - Start the file with `import 'fake-indexeddb/auto'`.
  - In `beforeEach`, call `open('t')` and `putRecord('fixed', f1)`. In `afterEach`, call `destroy('t')`.
  - At describe scope, declare `const A = dueFixed(m(f1), none, '2026-12-05', noLive, 'd-A'), B = dueFixed(m(f1), none, '2026-12-05', noLive, 'd-B')` and `file = (es) => ({ schema: 1, year: 2026, entries: es })`.
```ts
test('TC-M4-105 TC-M4-112 TC-M4-P12', async () => { expect(await postDue('2026-12-05')).toBe(1); expect(await postDue('2026-12-05')).toBe(0);
  expect((await entriesBetween('2026-12-01', '2026-12-31')).filter((e) => e.fixedId === 'f-1')).toHaveLength(1); expect(await outboxFiles()).toContain('paisaflow-entries-2026.json'); });
test('concurrent postDue posts once', async () => { const [a, b] = await Promise.all([postDue('2026-12-05'), postDue('2026-12-05')]); expect(a + b).toBe(1); });
test('TC-M4-106 TC-M4-N11', async () => { await postDue('2026-12-05'); await deleteEntry('e-fix-f-1-2026-12');
  expect(await postDue('2026-12-13')).toBe(0); expect((await getEntry('e-fix-f-1-2026-12'))?.deleted).toBe(true); });
test('January lookback respects Dec tombstone', async () => { await postDue('2026-12-05'); await deleteEntry('e-fix-f-1-2026-12'); expect(await postDue('2027-01-02')).toBe(0); });
test('TC-M4-107', () => expect(mergeFile(file(A), file(B)).entries).toHaveLength(1));
test('TC-M4-108', () => { const mg = mergeFile(file([{ ...A[0], deleted: true, updatedAt: 1797000000000 }]), file(B));
  expect(mg.entries[0].deleted).toBe(true); expect(dueFixed(m(f1), (id) => mg.entries.find((e) => e.id === id), TODAY, noLive, 'd-B')).toEqual([]); });
test('TC-M4-109', () => expect(mergeFile(file([{ ...A[0], amount: 11000, updatedAt: 1797000000000 }]), file(B)).entries[0].amount).toBe(11000));
```
- [ ] **Step 2: Run the tests and expect them to fail:** `npx vitest run src/domain/fixed.test.ts`. They fail because `postDue` is not exported.
- [ ] **Step 3: Implement `postDue` as in LLD §4.5.**
  1. Prefetch `getMeta()`. For both months, fetch `entriesBetween(ym+'-01', ym+'-31')` and each `getEntry(fixedEntryId(…))`, and keep them in a `Map`.
  2. Call `dueFixed(…, getDevice().deviceId)`.
  3. Call `insertIfAbsent` for each record and count the `true` results.
  4. On error, `console.error` and return 0 (LLD §6).
- [ ] **Step 4: Run the tests and expect them to pass:** `npx vitest run src/domain/fixed.test.ts`.
- [ ] **Step 5: Commit:** `git add src/domain/fixed.ts src/domain/fixed.test.ts package.json package-lock.json && git commit -m "M4: postDue via insertIfAbsent; cross-device merge cases"`

### Task 8: Tracker view – calendar, totals, filters, day list, Add entry
**Covers:**
- LLD §5 rows: Month header, Calendar, Totals strip, Filter row, Entry list, Row, Type select, Loan fields, Note, Amount, Add entry; LLD §6
- TC-M4-101, 113, 204
- QA P01, P02, P03, P04, P10, P11, N01–N07 (UI), N13
- Review Focus 1, 5

**Files:**
- Create `src/views/Tracker.svelte`, `tests/e2e/M4-tracker.spec.ts`, and `tests/e2e/m4-seed.ts` (only if needed).
- Modify `src/i18n/dict.ts`, and `src/App.svelte` (only if `#tracker` is not registered).

**Interfaces:**
- Consumes the Task 1–4 functions; `getMeta`, `putEntry`, `entriesBetween(from, to)`; `t`, `money`, `ymLabel`, `dLabel`, `names()`; `esc`, `toast`, `emptyState`, `pill`.
- Produces the `Tracker.svelte` component (no props), with view state `$state({ ym, day, typeId, editId, filter })` (HLD §3).

- [ ] **Step 1: Write the failing test.**
  - In `beforeEach`, `seed(page, { meta, entries })` with the onboarded Test-Spec seed meta.
  - Then call `page.clock.setFixedTime(new Date(2026, 11, 13, 10))` and `page.goto('/#tracker')`.
```ts
test('TC-M4-101 TC-M4-P01 add expense', async ({ page }) => {
  await page.getByRole('button', { name: '10' }).click(); await page.getByLabel('Category').selectOption('c-food');
  await page.getByLabel('Amount (₹)').fill('450'); await page.getByLabel('Note').fill(' Dinner ');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.getByText('Entry added')).toBeVisible(); await expect(page.getByText('10 Dec · Thu')).toBeVisible();
});
test('TC-M4-204 TC-M4-N13 HTML note is text', async ({ page }) => { page.on('dialog', () => { throw new Error('script ran'); }); /* add note '<img src=x onerror=alert(1)>'; that literal text is visible */ });
```
Add these tests too; each expects the text the QA case gives:
- TC-M4-P02: "due 20 Dec"; To receive shows ₹2,000.
- TC-M4-P03: the Income type lists only income categories.
- TC-M4-N01–N07: each first-error toast appears, the input is kept, and nothing is saved.
- TC-M4-P04: a 120-character note is added.
- TC-M4-113 / P10: on 5 Mar 2026 the whole of March is shown with 5 Mar highlighted.
- TC-M4-P11: filtering by Food and searching "ravi" leaves the totals unchanged.
- Review Focus 5: a seeded loan with status `pending` and an entry whose category was deleted show "Uncategorised" and "due …", and To receive includes the loan.
- An empty month shows "No entries for these filters".
- [ ] **Step 2: Run the tests and expect them to fail:** `npx playwright test M4`. They fail because `#tracker` renders nothing.
- [ ] **Step 3: Implement `Tracker.svelte` as in LLD §5, using the mockup S6 markup and classes.**
  - Load the month with `entriesBetween(ym+'-01', ym+'-31').map(normaliseStatus)`, and all-time loans with `entriesBetween('0000-01-01', '9999-12-31').map(normaliseStatus)`.
  - On an error: toast it, focus the field, and keep the input (LLD §6).
  - A missing category shows `t('Uncategorised')`.
  - Register `#tracker`.
  - Copy the six-language rows of the M4 strings verbatim from the mockup `R` array into `dict.ts` (except those in Resolved Decision 6).
- [ ] **Step 4: Run the tests and expect them to pass:** `npx playwright test M4`, then run `npm run check`, which should report 0 errors.
- [ ] **Step 5: Commit:** `git add src/views/Tracker.svelte src/i18n/dict.ts src/App.svelte tests/e2e/M4-tracker.spec.ts tests/e2e/m4-seed.ts && git commit -m "M4: Tracker view, list, filters and Add entry"`

### Task 9: Edit, Save changes, year move, Delete
**Covers:** LLD §5 rows Edit, Save changes, Delete; §3.5, §6 · TC-M4-102, 103, 104, 106 (UI) · QA P05, P06, P07, N08, N11 (UI) · ADR-011, OP-M4-11 · Review Focus 3
**Files:** Modify `src/views/Tracker.svelte`, `tests/e2e/M4-tracker.spec.ts`
**Interfaces:** `putEntry`, `deleteEntry`, `moveEntry(old, newRec)` (M7-LLD §4.3), and `confirmDialog({title, body, confirmText, typeToConfirm})`

- [ ] **Step 1: Write the failing test.**
  - TC-M4-102 / P05: the form shows heading "Edit entry" and button "Save changes"; changing the amount to 500 shows toast "Entry updated" and keeps the same id in IndexedDB.
  - TC-M4-104 / P06: editing the date from 2026-12-30 to 2027-01-02 leaves the old id as a tombstone dated 2026-12-30, adds a new live id dated 2027-01-02, puts both year files in the outbox, and the header shows `ymLabel('2027-01')`.
  - TC-M4-103 / P07: confirming "Delete this entry?" shows toast "Entry deleted" and leaves a stored row with `deleted: true` and the same id and date.
  - TC-M4-N08: cancelling keeps the row.
  - TC-M4-106 / N11: on the seeded `e-fix-f-1-2026-12`, the confirm body reads "Delete this fixed entry for this month only? It will not be added again for this month."; after confirming and reloading, the row is still absent.
- [ ] **Step 2: Run the tests and expect them to fail:** `npx playwright test M4`.
- [ ] **Step 3: Implement.**
  - Save: call `applyEdit`. If `deleteId` is set, call `moveEntry(old, put)`; otherwise call `putEntry(put)`. Then jump to the entry's month.
  - Delete: show `confirmDialog`, with the body chosen by whether `fixedId` is set (OP-M4-11).
- [ ] **Step 4: Run the tests and expect them to pass:** `npx playwright test M4`.
- [ ] **Step 5: Commit:** `git add src/views/Tracker.svelte tests/e2e/M4-tracker.spec.ts && git commit -m "M4: edit, year move and delete with confirm"`

### Task 10: Loan cards, Mark settled, Net position
**Covers:** LLD §5 rows Loan cards and Mark settled · HLD §5.1 · TC-M4-110, 111 · QA P08, P09, N09 (UI) · WF-04, TRK-05
**Files:** Modify `src/views/Tracker.svelte`, `tests/e2e/M4-tracker.spec.ts`
**Interfaces:** `loanLists`, `loanTotals`, `loanState`, `putEntry`, `dLabel`

- [ ] **Step 1: Write the failing test.**
  - TC-M4-110 / P08: a seeded receivable of 2000 from Ravi, due 2026-12-10, shows "overdue 10 Dec 2026" in red and To receive ₹2,000.
    - After "Mark settled": the toast reads "Marked as received today", the row shows "Settled on 13 Dec 2026", and To receive is ₹0.
    - The stored entry has status `settled` and `settledOn` `2026-12-13`.
  - TC-M4-111 / P09: settling a payable shows "Marked as paid today".
  - TC-M4-N09: an open loan with no due date shows "Pending".
  - An empty card shows "All clear".
- [ ] **Step 2: Run the tests and expect them to fail:** `npx playwright test M4`.
- [ ] **Step 3: Implement the cards** "I will receive" and "I have to pay" with their totals, plus "Net position". Mark settled calls `putEntry({ ...e, status: 'settled', settledOn: today })`.
- [ ] **Step 4: Run the tests and expect them to pass:** `npx playwright test M4`.
- [ ] **Step 5: Commit:** `git add src/views/Tracker.svelte tests/e2e/M4-tracker.spec.ts && git commit -m "M4: loan cards and Mark settled"`

### Task 11: "Fixed, coming up", `postDue` triggers, offline journey
**Covers:** LLD §4.5 triggers, §4.6, §5 "Fixed, coming up" · HLD §5.3 · TC-M4-105 (UI), 201 and 206 (automated half) · QA P12, P14 · WF-03, FIX-02
**Files:** Modify `src/main.ts` (owned by M7, Resolved Decision 5), `src/views/Tracker.svelte`, `tests/e2e/M4-tracker.spec.ts`
**Interfaces:** `postDue(today) → Promise<number>`, `upcomingFixed`, `localToday`, and local `on('change')`

- [ ] **Step 1: Write the failing test.**
  - TC-M4-105 / P12: seed f-1 (day 5) with no entries. Opening on 2026-12-13 shows one "House rent" row with a "Fixed" badge.
  - f-2 (day 20) shows "auto-adds on 20 Dec". **Manage** goes to `#settings/fixed`.
  - With the clock on 2026-12-04 there is no row. Then set the clock to 2026-12-05 and dispatch `visibilitychange`; the row appears.
  - TC-M4-206 / P14: with `context.setOffline(true)`, add, edit, delete and settle. Then go back online. The recorded upload body of `paisaflow-entries-2026.json` contains all four changes.
- [ ] **Step 2: Run the tests and expect them to fail:** `npx playwright test M4`.
- [ ] **Step 3: Implement.** In `main.ts`, call `postDue()` at three points:
  - After `local.open`.
  - Once, on the first local `change` after `sync.start()`.
  - On `visibilitychange` to visible, when `localToday()` has changed.
  Then add the card to the view.
- [ ] **Step 4: Run the tests and expect them to pass:** `npx playwright test M4` and `npm test`.
- [ ] **Step 5: Commit:** `git add src/main.ts src/views/Tracker.svelte tests/e2e/M4-tracker.spec.ts && git commit -m "M4: fixed coming-up card and postDue triggers"`

### Task 12: Full-module verification and traceability
- [ ] **Step 1:** Run `npm run check` and expect 0 errors.
- [ ] **Step 2:** Run `npm test` and expect all suites to pass.
- [ ] **Step 3:** Run `npm run e2e` and expect `M4-tracker.spec.ts` and `login.spec.ts` to pass.
- [ ] **Step 4:** Run `grep -n "drive.ts\|fetch(\|{@html" src/views/Tracker.svelte src/domain/entries.ts src/domain/fixed.ts` and expect no matches.
- [ ] **Step 5:** Every row below has a passing test. If any QA Spec Ref changed, run `git add Docs/Testcase/MD/M4-Financial-Tracker-Testcases.md && git commit -m "M4: QA spec refs"`.

| QA case | Test-Spec | Task | Test |
|---|---|---|---|
| TC-M4-P01 | 011, 101 | 2, 8 | unit TC-M4-011; e2e TC-M4-101 |
| TC-M4-P02 | 012 | 2, 8 | unit TC-M4-012; e2e TC-M4-P02 |
| TC-M4-P03 | 010 | 1, 8 | unit TC-M4-010; e2e TC-M4-P03 |
| TC-M4-P04 | 008 | 1, 8 | unit TC-M4-008; e2e TC-M4-P04 |
| TC-M4-N01 | 005, 006 | 1, 8 | unit TC-M4-005/006; e2e N01–N07 |
| TC-M4-N02 | 003 | 1, 8 | unit TC-M4-003; e2e |
| TC-M4-N03 | 004 | 1, 8 | unit TC-M4-004; e2e |
| TC-M4-N04 | 001, 002 | 1, 8 | unit TC-M4-001/002; e2e |
| TC-M4-N05 | 007 | 1, 8 | unit TC-M4-007; e2e |
| TC-M4-N06 | 008 | 1, 8 | unit TC-M4-008; e2e |
| TC-M4-N07 | 009 | 1, 8 | unit TC-M4-009; e2e |
| TC-M4-P05 | 013, 102 | 2, 9 | unit TC-M4-013; e2e TC-M4-102 |
| TC-M4-P06 | 014, 104 | 2, 9 | unit TC-M4-014; e2e TC-M4-104 |
| TC-M4-P07 | 103 | 9 | e2e TC-M4-103 |
| TC-M4-N08 | — (TRK-04) | 9 | e2e TC-M4-N08 |
| TC-M4-P08 | 110 | 10 | e2e TC-M4-110 |
| TC-M4-P09 | 111 | 10 | e2e TC-M4-111 |
| TC-M4-N09 | 020 | 3, 10 | unit TC-M4-020; e2e TC-M4-N09 |
| TC-M4-P10 | 113 | 8 | e2e TC-M4-113 |
| TC-M4-P11 | 025 | 4, 8 | unit TC-M4-025; e2e TC-M4-P11 |
| TC-M4-P12 | 105, 201 | 7, 11 | int TC-M4-105; e2e TC-M4-105. **Manual** half of 201: a real phone on the 5th (DP §15.3) |
| TC-M4-P13 | 027 | 5 | unit TC-M4-027 |
| TC-M4-N10 | 028 | 6 | unit TC-M4-028 |
| TC-M4-N11 | 106 | 7, 9 | int TC-M4-106; e2e TC-M4-106 |
| TC-M4-N12 | 033 | 6 | unit TC-M4-033 |
| TC-M4-N13 | 204 | 8 | e2e TC-M4-204 |
| TC-M4-P14 | 206 | 11 | e2e TC-M4-206. **Manual** half: airplane mode on a real phone |

Test-Spec ids that no QA case covers:
- 015–019, 021–024, 026, 029–032, 034–037: unit tests in Tasks 2–6.
- 107–109: Task 7.
- 112: the M4 side is in Task 7. The S8 UI half is **deferred to M6**, because the M6 view calls `postDue`.
- 202, 203, 205: **manual**, because they need a real 360 px device, a keyboard and screen reader, and ml/de review (DP §15.3).

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

1. `postDue` stays in `fixed.ts` as the only impure export; comment the exception (D-19).
2. Export `localToday()` from `fixed.ts` (D-20).
3. Trailing params on `dueFixed`/`upcomingFixed`; update M4-LLD §4.4, §4.6 (D-21).
4. `filterEntries(list, f, categories)` (D-22).
5. Edit M7's `main.ts`/`App.svelte`/`dict.ts`; trigger `postDue` on app open and the first local `change` after `sync.start()` (D-04, D-23).
6. English keys + Translation backlog (D-01).
7. `nextDue` = earliest due among open loans, else `null` (D-25).
8. Svelte component per ADR-024 (D-06).
9. Inline `t('Uncategorised')`; M6 Task 1 swaps in `catLabel` (D-27).
10. Seed IndexedDB and `paisaflow-boot` in Playwright via shared `tests/e2e/seed.ts` (D-28).

## Self-review

- **Coverage:** every function in LLD §3 and §4 and every §5 view row has a task. All 27 QA ids are mapped. All 56 Test-Spec ids are mapped, marked manual, or (for the UI half of 112) deferred to M6.
- **Gaps fixed:**
  - `localToday` now has a defining task.
  - The inputs missing from `dueFixed`, `upcomingFixed` and `filterEntries` are added and logged as Resolved Decisionss 2–4.
  - Totals are normalised before they are computed.
  - Concurrent `postDue` now has a test.
  - The TC-M4-108 fixtures are hoisted.
- **Types:**
  - `Entry`, `EntryForm` and `Meta` are defined once, in Task 1.
  - `loanState` returns the §7 union plus `null`, per LLD §3.7.
  - `postDue(today: string = localToday()): Promise<number>` matches §7.
  - `moveEntry(old, newRec)` matches M7-LLD §4.3.
