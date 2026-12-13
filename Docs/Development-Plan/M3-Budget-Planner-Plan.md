# M3 Budget Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build screen S5: it turns a month's salary into a plan. Fixed costs come off first, and the money left over (flexible money) is split across categories by percent. Users can save or reset the plan for each month.

**Architecture:** All the maths sits in pure functions in `src/domain/budget.ts` (L2, ADR-010). `src/views/Budget.svelte` holds unsaved edits in `$state`, recomputes with `calcBudget`, and writes only through M7 `putRecord('budgets', rec)` (L4). Sync and merge are M7's job. M3 only guarantees one record per month through the id `b-YYYY-MM` (ADR-010, ADR-018).

**Tech Stack:** Svelte 5 runes + strict TypeScript (ADR-024), Vitest and Playwright (ADR-022). **No new package.json dependency**: M3 uses no chart or export library, and `fake-indexeddb` belongs to M7 (ADR-022 "added when `store/local.ts` lands").

**Spec:** `Docs/LLD/M3-LLD.md` · `Docs/Test-Spec/M3-Test-Spec.md` · `Docs/Testcase/MD/M3-Budget-Planner-Testcases.md` · ADR-010 · TDD §6 / Overall TDD §9 OP-M3-1…4 · FRD §6.

**Depends on (Overall LLD §7, all M7, built before M3):**
- `M7 store/local.ts`: `getMeta`, `putRecord(list, rec)`, `entriesBetween(from, to)`. E2E seeding only: `open`, `applyMerged`, `outboxFiles` (M7-LLD §1, §4).
- `M7 store/sync.ts`: `mergeFile`, `applyMerged (local)`. Used only by the test for TC-M3-107.
- `M7 i18n/translate.ts`: `t`, `money`, `ymLabel`, `dLabel`, `LANGS`
- `M7 ui/*.svelte`: `esc`, `toast`, `confirmDialog`, `emptyState`, `pill`, `syncChip`
- M7 `App.svelte` route table / `VIEWS` map (M7-LLD §3.1, §3.4), and the §4.2 record types (`Meta`, `Category`, `Fixed`, `Budget`, `Entry`) wherever M7 declared them.

**Provides:**
- `M3 domain/budget.ts`: `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` for M2, M5 and M6. Pure; returns a plan with `limits`, `salary`, `flexible`.
- `M3 domain/budget.ts`: `createInitialBudget(ym, income, categories)` for M1 S3. Returns a `b-YYYY-MM` record; the caller saves it.

## Global Constraints

- L1: `views/Budget.svelte` calls only `domain/budget.ts`, `store/local.ts`, `i18n/*` and `ui/*`. It never calls `store/drive.ts` or `fetch`.
- L2: `domain/budget.ts` is pure: no DOM, no IndexedDB, no network, no `Date.now()`. `today` and `ym` are always passed in.
- L4: the only writes are `putRecord('budgets', {id, ym, salary, w})`, from Save plan and Reset. Unsaved plans are never written (ADR-010 §5).
- L5: all visible text goes through `t()`. User text (category and fixed names) is rendered only as `{value}`, which Svelte escapes in the same way as `esc()`. Never use `{@html}` with user data (ADR-020).
- L6: money is integer rupees (`Math.round` on each limit, ADR-010 §3); months are `YYYY-MM`, dates `YYYY-MM-DD`, in local time; `daysInMonth = new Date(y, m, 0).getDate()`.
- Ids: a budget is `b-YYYY-MM`; an auto-posted fixed entry is `e-fix-<fixedId>-<YYYY-MM>`; seed categories are `c-rent`, `c-food`, `c-sip`, `c-salary`, and so on (Overall LLD §5).
- Only live records count (`deleted !== true`) for budgets, fixed, categories and entries (ADR-018, TC-M3-023).
- Salary recomputes 450 ms after the last keystroke, and the cursor is kept. A category % recomputes live and is clamped to 0–100 (FRD §6.2).
- Tests: Vitest sits beside the code as `src/domain/budget.test.ts`, with a fixed clock (today = `2026-12-13`). Playwright lives in `tests/e2e/M3-budget.spec.ts`, with Google and Drive faked through `page.route` (the pattern in `tests/e2e/login.spec.ts`). Never call real Google.
- Every test title starts with its QA case id (`TC-M3-Pnn`/`Nnn`) or, when there is no QA case, its Test-Spec id (`TC-M3-0nn`/`1nn`).

## Review Focus

These five input classes come out of the spec but no Test-Spec case exercises them. They are listed most likely first, and each one's test is added to the task named.

1. **A saved weight of 0 must override a non-zero default.** LLD §3.4 uses `plan?.w[c.id] ?? c.pct`. Writing it with `||` would bring back the 18% default after the user set Food to 0 and saved. Test added to Task 2.
2. **Month boundaries and inclusive ranges.** The fixed-cost range includes both `from === ym` and `until === ym`. Entries dated `2026-11-30` and `2027-01-01` must not count toward `2026-12`. A Nov `e-fix-f-1-2026-11` must not mark December as paid. `daysInMonth('2028-02') === 29`. Tests added to Tasks 2, 3, 4 and 5.
3. **Tombstones on every list.** Cover a deleted fixed cost, a deleted category whose key is still in `plan.w` (LLD §5: skip, do not render), a deleted budget (TC-M3-023), and a deleted auto-post entry. A deleted auto-post means "upcoming", not "paid". Tests added to Tasks 2, 3 and 5.
4. **Salary text that is not a clean integer.** Cover `""`, `"abc"`, `"-100"`, `"50000.7"` and `"1e5"`. These count as 0 for the maths, and only whole rupees ≥ 0 are stored. Cover % input `140`, `-5` and `""` the same way. Test added to Task 1.
5. **Fixed costs above the salary, or on a category with no weight or a deleted category.** `flexible` must be 0, with no `NaN` and no negative limit. The fixed category's limit must equal its fixed cost. Needs and wants must exclude fixed categories (OP-M3-3). A fixed cost whose category is gone must not throw. Test added to Task 4.

## File Structure

| File | Create/Modify | Responsibility | LLD |
|---|---|---|---|
| `src/domain/budget.ts` | Create | Pure maths for budget ids, the salary chain, fixed costs, weights, limits, spending and status | M3-LLD §1–§3, §5 |
| `src/domain/budget.test.ts` | Create | Unit tests TC-M3-001…023, plus the merge check for TC-M3-107 | Test-Spec §1 |
| `src/views/Budget.svelte` | Create | S5 render, editing, Save and Reset, ready card | M3-LLD §4, §5 |
| `src/App.svelte` | Modify | Register `budget` in M7's `VIEWS` map (one line) | Overall LLD §6 |
| `src/i18n/dict.ts` | Modify, only if a key is missing | Add any S5 strings not in M7's dictionary, for all 6 languages, using the mockup's dictionary rows | ADR-019 |
| `tests/e2e/M3-budget.spec.ts` | Create | S5 journeys with Google and Drive faked and IndexedDB seeded through M7 `local` | Test-Spec §2 |
| `Docs/LLD/M3-LLD.md` | Modify | Add the 4th `calcBudget` parameter and the new helper exports to §1 and §3.5 (AGENT.md: a contract change updates the LLD in the same change) | — |

## Tasks

### Task 1: Ids, initial plan, input normalisers

**Covers:** LLD §3.1, §3.9, §4 (salary and % rows), §5. Test-Spec TC-M3-020, TC-M3-021, TC-M3-107. QA TC-M3-N04 and TC-M3-N07 (logic only), TC-M3-P13. Review focus 4.

**Files:** Create `src/domain/budget.ts`, `src/domain/budget.test.ts`.

**Interfaces:** Produces:
```ts
export type BudgetInput = Pick<Budget, 'id' | 'ym' | 'salary' | 'w'>;
export function budgetId(ym: string): string;
export function createInitialBudget(ym: string, income: number, categories: Category[]): BudgetInput;
export function toSalary(text: string): number;          // integer ≥ 0, else 0
export function clampPct(v: number): number;             // integer 0..100; NaN → 0
```
Consumes `mergeFile` (M7 `store/sync.ts`, test only).

- [ ] **Step 1: Write the failing test.** Put the shared fixture at the top of the file, because Tasks 2–5 reuse it:
```ts
const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const cat = (id: string, kind: Category['kind'], grp: Category['grp'], pct: number) =>
  ({ id, name: id, typeId: 't-exp', kind, grp, pct, color: '#000', ...live }) as Category;
const cats = [cat('c-rent','expense','need',0), cat('c-food','expense','need',18),
  cat('c-shopping','expense','want',42), cat('c-sip','saving','save',40), cat('c-salary','income',null,0)];
const rent = { id: 'f-1', name: 'Rent', catId: 'c-rent', amount: 15000, day: 5, from: '2026-01', until: null, active: true, ...live } as Fixed;
const meta = (o: Partial<Meta> = {}) => ({ profile: { monthlyIncome: 0 }, categories: cats, fixed: [rent], budgets: [], ...o }) as Meta;

test('TC-M3-020 budgetId', () => expect(budgetId('2026-12')).toBe('b-2026-12'));
test('TC-M3-021 createInitialBudget uses default % of expense/saving cats with pct > 0', () =>
  expect(createInitialBudget('2026-12', 50000, cats)).toEqual({ id: 'b-2026-12', ym: '2026-12', salary: 50000,
    w: { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 } }));
test('TC-M3-N07 toSalary', () => { for (const [s, v] of [['abc',0],['-100',0],['',0],['50000.7',50000],['60000',60000]]) expect(toSalary(s as string)).toBe(v); });
test('TC-M3-N04 clampPct', () => { expect(clampPct(140)).toBe(100); expect(clampPct(-5)).toBe(0); expect(clampPct(NaN)).toBe(0); });
test('TC-M3-P13 TC-M3-107 same b-id from two devices: newer save wins', () => {
  const a = { ...createInitialBudget('2026-12', 50000, cats), updatedAt: 100, deviceId: 'd-A', deleted: false };
  const b = { ...a, salary: 55000, updatedAt: 200, deviceId: 'd-B' };
  for (const [l, r] of [[a, b], [b, a]]) expect(mergeFile({ budgets: [l] }, { budgets: [r] }).budgets).toEqual([b]);
});
```
- [ ] **Step 2: Run it and expect FAIL.** `npx vitest run src/domain/budget.test.ts` fails with "Failed to resolve import ./budget.ts".
- [ ] **Step 3: Implement** the four functions in `src/domain/budget.ts`. `toSalary` is `Math.max(0, Math.trunc(Number(text)) || 0)`. `createInitialBudget` filters `kind ∈ {expense, saving}`, `!deleted` and `pct > 0`.
- [ ] **Step 4: Run it and expect PASS.** The same command reports 5 passed.
- [ ] **Step 5: Commit.** `git add src/domain/budget.ts src/domain/budget.test.ts` then `git commit -m "M3: budgetId, createInitialBudget, input normalisers"`.

### Task 2: `fixedFor` and `weightsFor`

**Covers:** LLD §3.3, §3.4, §5 (missing category). Test-Spec TC-M3-012…016, TC-M3-023 (weights). OP-M6-13 (S8 uses this same total). Review focus 1, 2 and 3.

**Files:** Modify `src/domain/budget.ts`, `src/domain/budget.test.ts`.

**Interfaces:** Produces `export function fixedFor(meta: Meta, ym: string): Fixed[]` and `export function weightsFor(meta: Meta, ym: string): Record<string, number>`. These are the §7 contract `fixedFor(meta, ym)`.

- [ ] **Step 1: Write the failing test.**
  - `TC-M3-012`: `fixedFor(meta({ fixed: [{ ...rent, from: '2026-10', until: '2026-12' }] }), '2027-01')` is `[]`, and the same call for `'2026-12'` has length 1 (`until` is inclusive). `from === ym` is also included.
  - `TC-M3-013`: `active: false` gives `[]`.
  - `TC-M3-014`: `until: null`, `from: '2026-01'`, month `'2030-05'` gives length 1.
  - `review: deleted fixed excluded`: `deleted: true` gives `[]`.
  - `TC-M3-015`: `weightsFor(meta(), '2026-12')` has no `c-rent` key and no `c-salary` key.
  - `TC-M3-016`: with `budgets: [{ id: 'b-2026-12', ym: '2026-12', salary: 1, w: { 'c-food': 25 }, ...live }]`, `w['c-food']` is `25` and `w['c-sip']` is `40` (the default).
  - `review: saved 0 overrides default`: `w: { 'c-food': 0 }` means `'c-food' in w` is false.
  - `review: weight for deleted category skipped`: `w: { 'c-gone': 30 }` has no `c-gone` key, and a deleted `c-shopping` is absent.
  - `TC-M3-023 (weights)`: the same plan with `deleted: true` gives `w['c-food']` = `18`.
- [ ] **Step 2: Run it and expect FAIL.** `npx vitest run src/domain/budget.test.ts` reports "fixedFor is not a function".
- [ ] **Step 3: Implement** `fixedFor` (string comparison of `from`/`until`, filter on live and `active`) and `weightsFor` (live categories of kind expense or saving, `plan?.w[c.id] ?? c.pct`, keep `v > 0`), as LLD §3.3–3.4 specify. The plan is the live `budgets` record with id `budgetId(ym)`.
- [ ] **Step 4: Run it and expect PASS.** All the Task 1 and Task 2 tests pass.
- [ ] **Step 5: Commit.** `git add src/domain/budget.ts src/domain/budget.test.ts` then `git commit -m "M3: fixedFor and weightsFor"`.

### Task 3: `salaryFor` fallback chain

**Covers:** LLD §3.2, ADR-010 §2. Test-Spec TC-M3-007…011, TC-M3-023 (salary). QA TC-M3-P02, P03, P04, P05. OP-M3-2 (latest earlier plan). Review focus 2 and 3.

**Files:** Modify `src/domain/budget.ts`, `src/domain/budget.test.ts`.

**Interfaces:** Produces `export function salaryFor(meta: Meta, entries: Entry[], ym: string): number`.

- [ ] **Step 1: Write the failing test.** Use the helper `sal = (amount: number, date: string) => ({ id: date + amount, date, kind: 'income', catId: 'c-salary', amount, ...live }) as Entry`.
  - `TC-M3-P02 TC-M3-007`: plan with salary 40000 plus entries 55000 in Dec gives `40000`.
  - `TC-M3-P03 TC-M3-008`: no plan, entries 30000 and 25000 dated in `2026-12` give `55000`. Also check that a `2026-11-30` salary entry and a `2027-01-01` salary entry are ignored.
  - `TC-M3-P04 TC-M3-009`: plans for `2026-09` (45000) and `2026-11` (48000) and no entries give `48000`. Listing the plans out of order still gives `48000`.
  - `TC-M3-P05 TC-M3-010/011`: `profile.monthlyIncome` 50000 gives `50000`; an empty meta gives `0`.
  - `TC-M3-023 (salary)`: a Dec plan with salary 40000 and `deleted: true`, with no other data, gives the profile income.
  - `review`: a later plan for `2027-02` is never used for `2026-12`.
- [ ] **Step 2: Run it and expect FAIL.** `npx vitest run src/domain/budget.test.ts` reports "salaryFor is not a function".
- [ ] **Step 3: Implement** `salaryFor` in the order LLD §3.2 gives. Entries count when `date.startsWith(ym)`, `kind === 'income'` and `catId === 'c-salary'`. Earlier plans are live and have `ym < ym` (string comparison); take the one with the largest `ym`.
- [ ] **Step 4: Run it and expect PASS.** All tests pass.
- [ ] **Step 5: Commit.** `git add src/domain/budget.ts src/domain/budget.test.ts` then `git commit -m "M3: salaryFor fallback chain"`.

### Task 4: `calcBudget` and display helpers

**Covers:** LLD §3.5, §6, ADR-010 §3–§4. Test-Spec TC-M3-001…004, TC-M3-017 (limit), TC-M3-022. QA TC-M3-P01, N01, N02. OP-M3-1, OP-M3-3, OP-M3-4. Review focus 2 and 5.

**Files:** Modify `src/domain/budget.ts`, `src/domain/budget.test.ts`, `Docs/LLD/M3-LLD.md` (§1 exports and the §3.5 signature; see Resolved Decision 1).

**Interfaces:** Produces:
```ts
export interface Plan { salary: number; fixed: Fixed[]; fixedTotal: number; fixedByCat: Record<string, number>;
  w: Record<string, number>; wsum: number; flexible: number; limits: Record<string, number>;
  needs: number; wants: number; saveTotal: number; spendLimit: number; saved: boolean }
export function calcBudget(salary: number, fixed: Fixed[], w: Record<string, number>, categories: Category[]): Plan; // saved: false
export function pctOfSalary(v: number, salary: number): number;
export function daysInMonth(ym: string): number;
export function perDay(limit: number, ym: string): number;   // Math.floor(limit / daysInMonth(ym)), TC-M3-002
```

- [ ] **Step 1: Write the failing test.** Use `const W = { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 }`.
  - `TC-M3-P01 TC-M3-001`: `calcBudget(50000, [rent], W, cats)` gives `flexible` 35000, `limits['c-food']` 6300, `limits['c-sip']` 14000 and `limits['c-rent']` 15000.
  - `TC-M3-P01 TC-M3-002`: `perDay(6300, '2026-12')` is `203`, and `daysInMonth('2028-02')` is `29`.
  - `TC-M3-N02 TC-M3-003`: `calcBudget(0, [rent], W, cats)` gives `flexible` 0 and `limits['c-food']` 0, while `limits['c-rent']` stays 15000. `pctOfSalary(15000, 0)` is `0`, and every value is `Number.isFinite`.
  - `TC-M3-N01 TC-M3-004`: `calcBudget(10000, [rent], W, cats).flexible` is `0`, and no value in `limits` is below 0.
  - `TC-M3-017 (limit)`: a rent cost of 12000 with no rent weight gives `limits['c-rent']` 12000.
  - `TC-M3-022`: `fixedTotal + needs + wants + saveTotal` is 50000. Here `needs` is 6300 (rent is excluded, OP-M3-3), `wants` is 14700, `saveTotal` is 14000 and `spendLimit` is 36000. Add a second case with salary 50001, where the difference must be ≤ 3 (the number of categories, OP-M3-4).
  - `review: fixed on deleted category`: `calcBudget(50000, [{ ...rent, catId: 'c-gone' }], W, cats)` does not throw, and `limits['c-gone']` is 15000.
- [ ] **Step 2: Run it and expect FAIL.** `npx vitest run src/domain/budget.test.ts` reports "calcBudget is not a function".
- [ ] **Step 3: Implement** the formulas exactly as LLD §3.5 gives them. `limits[c]` is `(fixedByCat[c] ?? 0) + Math.round(flexible * w[c] / 100)`, plus `fixedByCat` for fixed categories that have no weight. To decide needs, wants, saving or expense, look the category up by id in the live `categories`; an unknown id counts toward none of them. In the same commit, update M3-LLD §1 (the new exports) and §3.5 (the 4th parameter).
- [ ] **Step 4: Run it and expect PASS.** All tests pass.
- [ ] **Step 5: Commit.** `git add src/domain/budget.ts src/domain/budget.test.ts Docs/LLD/M3-LLD.md` then `git commit -m "M3: calcBudget, per-day and % helpers"`.

### Task 5: `budgetFor`, `spentByCat`, `fixedStatus`

**Covers:** LLD §3.6–§3.8. Test-Spec TC-M3-005, 006, 017 (not over), 018, 019, 108. QA TC-M3-P06, N03 (wsum), N05, P07, P12 (maths). Review focus 2 and 3.

**Files:** Modify `src/domain/budget.ts`, `src/domain/budget.test.ts`.

**Interfaces:** Produces the §7 contract `budgetFor(meta, entries, ym)`:
```ts
export function budgetFor(meta: Meta, entries: Entry[], ym: string): Plan;
export function spentByCat(entries: Entry[], ym: string): Record<string, number>;
export function fixedStatus(fixed: Fixed, entries: Entry[], ym: string, today: string): 'paid' | 'upcoming';
```

- [ ] **Step 1: Write the failing test.** Use `exp = (catId: string, amount: number, date = '2026-12-10', fixedId: string | null = null) => ({ id: catId + date + amount, date, kind: 'expense', catId, amount, fixedId, ...live }) as Entry`.
  - `TC-M3-P06 TC-M3-006`: `budgetFor(meta(), [], '2026-12').wsum` is `100`.
  - `TC-M3-N03 TC-M3-005`: with a plan whose `w` is `{ 'c-food': 13, 'c-shopping': 42, 'c-sip': 40 }`, `wsum` is `95`.
  - `saved`: `saved` is `false` with no plan and `true` with a live Dec plan.
  - `TC-M3-N05 TC-M3-018`: `spentByCat([exp('c-food', 7000), exp('c-food', 500, '2027-01-01')], '2026-12')['c-food']` is `7000`, and `7000 > budgetFor(meta(), [], '2026-12').limits['c-food']` (6300).
  - `TC-M3-P07 TC-M3-017`: spending `exp('c-rent', 12000, '2026-12-05', 'f-1')` against a rent cost of 12000 means spent equals the limit, so it is not over. Fixed entries are included in spent.
  - `TC-M3-019`: `fixedStatus(rent, [exp('c-rent', 15000, '2026-12-05', 'f-1')], '2026-12', '2026-12-13')` is `'paid'`; `[]` gives `'upcoming'`. Review checks: the same entry dated `2026-11-05`, or the same entry with `deleted: true`, gives `'upcoming'`.
  - `TC-M3-P12 TC-M3-108`: adding `{ ...rent, id: 'f-2', amount: 5000, from: '2026-12' }` raises `fixedTotal` by 5000 and lowers `flexible` by 5000.
- [ ] **Step 2: Run it and expect FAIL.** `npx vitest run src/domain/budget.test.ts` reports "budgetFor is not a function".
- [ ] **Step 3: Implement.** `budgetFor` is `{ ...calcBudget(salaryFor(...), fixedFor(...), weightsFor(...), live categories), saved: !!livePlan }`. `spentByCat` sums live expense entries with `date.startsWith(ym)`. `fixedStatus` follows LLD §3.8; `today` is kept only for the signature.
- [ ] **Step 4: Run it and expect PASS.** All unit tests pass.
- [ ] **Step 5: Commit.** `git add src/domain/budget.ts src/domain/budget.test.ts` then `git commit -m "M3: budgetFor, spentByCat, fixedStatus"`.

### Task 6: S5 read-only render and E2E harness

**Covers:** LLD §4 (Split check row, Saving card row), §6. Mockup S5 for layout and copy (BUD-03…07). QA TC-M3-P01, P06, P07, N05 (UI).

**Files:** Create `src/views/Budget.svelte`, `tests/e2e/M3-budget.spec.ts`. Modify `src/App.svelte` (register `budget` in `VIEWS`), and `src/i18n/dict.ts` only for missing keys.

**Interfaces:** Consumes `getMeta`, `entriesBetween(from, to)`, `t`, `money`, `ymLabel`, and `budgetFor`, `spentByCat`, `fixedStatus`, `pctOfSalary`, `perDay`. Produces the component `Budget.svelte`, which reads the route query the way M7 passes it (M7-LLD §3.4).

- [ ] **Step 1: Write the failing test.** In `tests/e2e/M3-budget.spec.ts`, write an `openBudget(page, meta, entries, hash = '#budget')` helper. If M7 already added a shared Google/Drive fake to `tests/e2e/`, reuse it; otherwise keep the helper local to this spec. The helper has to:
  - call `page.clock.setFixedTime(new Date('2026-12-13T10:00:00'))`;
  - add the `FAKE_GIS` route from `login.spec.ts`;
  - route `https://www.googleapis.com/**` to `{ id: 'f1', files: [] }`, with `/oauth2/v3/userinfo` returning `{ sub: '1', email: 'tester@example.com' }` and registered last so it wins;
  - use `addInitScript` to set `paisaflow-boot` to `{ sub: '1', lang: 'en', theme: 'light' }`;
  - open `/` and run a `page.evaluate` that `import()`s M7 `/src/store/local.ts` (pass the path through a variable so tsc does not resolve it), calls `open('1')`, and `applyMerged`s the meta fixture and `paisaflow-entries-2026.json`;
  - then `goto('/' + hash)` and `reload()`.

  The fixture is the same as the unit fixture, with `profile: { monthlyIncome: 50000, onboardedAt: <set> }` (so the salary chain gives 50000 and there is no saved plan), `prefs.currency: '₹'`, and a type `t-exp`.

  Tests:
  - `TC-M3-P01 worked example`: the page shows `₹35,000` (flexible), `₹6,300` and `₹203/day` on the Food card, and `₹14,000` on the c-sip card.
  - `TC-M3-P06`: the page shows the text `Flexible split adds up to 100%`.
  - `TC-M3-N05`: with a Food entry of 7000, the page shows `₹700 over · spent ₹7,000` with class `rd`.
  - `TC-M3-P07`: with the auto-post `e-fix-f-1-2026-12` rent entry of 15000, the Rent row shows the pill `Paid`, and the only `over · spent` text on the page is Food's.
- [ ] **Step 2: Run it and expect FAIL.** `npx playwright test M3-budget` fails because the heading `Budget Planner` is not found.
- [ ] **Step 3: Implement** `Budget.svelte`:
  - Show the sections in the mockup's markup, classes and copy (`Design/PaisaFlow-mockup.html` `VIEWS.budget`, around lines 1473–1500): hero, "Where your salary goes", "Fixed every month" with an empty state, and "Flexible money split".
  - Take the values from `budgetFor`, `spentByCat` and `fixedStatus`, not from the mockup's own maths: card amount = `plan.limits[c]`, and spent includes fixed entries (LLD wins over the mockup).
  - The ₹/day figure is `perDay`; percentages are `Math.round(pctOfSalary(...))`.
  - Entries come from `entriesBetween(ym + '-01', ym + '-31')`.
  - The saving card shows "Move this on salary day — pay yourself first." in place of the spent bar.
  - The split-check line has `aria-live="polite"`.
  - Every label goes through `t()`, with placeholders such as `t('{x} over · spent {y}', …)`.
- [ ] **Step 4: Run it and expect PASS.** `npx playwright test M3-budget` reports 4 passed on both the desktop and mobile projects. Then `npm run check` reports 0 errors.
- [ ] **Step 5: Commit.** `git add src/views/Budget.svelte src/App.svelte src/i18n/dict.ts tests/e2e/M3-budget.spec.ts` then `git commit -m "M3: Budget Planner screen render"`.

### Task 7: Editing salary, %, and month change

**Covers:** LLD §4 (Month picker, Salary input, Category % input, Split check rows), §5 (salary not a number). FRD §6.2. QA TC-M3-N03, N04, N06, N07, P14 (automatable part). Test-Spec TC-M3-104, TC-M3-201 (part).

**Files:** Modify `src/views/Budget.svelte`, `tests/e2e/M3-budget.spec.ts`.

**Interfaces:** Consumes `calcBudget`, `toSalary`, `clampPct`, `ymLabel`. The draft is `$state<{ ym: string; salaryText: string; w: Record<string, number> }>`, and the plan is `$derived(calcBudget(toSalary(draft.salaryText), base.fixed, draft.w, cats))`.

- [ ] **Step 1: Write the failing test.**
  - `TC-M3-N03`: fill the Food % input (`aria-label` "c-food percent") with `13`, and the page shows `Flexible split adds up to 95% — make it 100%`.
  - `TC-M3-N04`: fill `140`, and on blur the input value is `100` and the Food card shows `₹35,000`; fill `-5`, and the value is `0`.
  - `TC-M3-N07`: type `abc` into the salary field, and no error appears and flexible shows `₹0`. After blur the field shows `0`. Repeat with `-100`.
  - `TC-M3-P14 debounce`: type `6`, `0`, `0`, `0`, `0` with a 50 ms delay. Flexible still shows the old value within 300 ms and shows `₹45,000` after 450 ms. The salary field's `selectionStart` stays at the end.
  - `TC-M3-N06`: set salary to 70000, choose month `2026-11`, return to `2026-12`, and the salary field shows `50000`.
- [ ] **Step 2: Run it and expect FAIL.** `npx playwright test M3-budget` fails: the % inputs have no handler and the salary field is not editable.
- [ ] **Step 3: Implement.**
  - The salary `oninput` stores the raw text and recalculates through a 450 ms timeout, which is cleared in the `$effect` cleanup. After each re-render it restores `selectionStart`.
  - On blur, the salary field is set to `String(toSalary(text))`.
  - % `oninput` applies `clampPct(+value)` and recalculates live.
  - Changing the month rebuilds the draft from `budgetFor` for the new `ym`, which discards unsaved edits.
- [ ] **Step 4: Run it and expect PASS.** `npx playwright test M3-budget` passes.
- [ ] **Step 5: Commit.** `git add src/views/Budget.svelte tests/e2e/M3-budget.spec.ts` then `git commit -m "M3: edit salary and split with debounce, clamp, month discard"`.

### Task 8: Save plan, Reset to ₹0, Saved plan badge

**Covers:** LLD §4 (Save plan and Reset to ₹0 rows), §5 (putRecord failure), ADR-010 §5. Test-Spec TC-M3-101, 102, 103. QA TC-M3-P08, P09, P10.

**Files:** Modify `src/views/Budget.svelte`, `tests/e2e/M3-budget.spec.ts`.

**Interfaces:** Consumes `putRecord(list, rec)`, `toast`, `budgetId`, `createInitialBudget`, `ymLabel`.

- [ ] **Step 1: Write the failing test.**
  - `TC-M3-P08 TC-M3-101`: set salary to 60000 and click `Save plan`. The toast shows `Budget plan saved for December 2026` and the badge `Saved plan` is visible. A `page.evaluate` shows that `getMeta().budgets` contains `{ id: 'b-2026-12', salary: 60000 }` and that `outboxFiles()` includes `paisaflow-meta.json`.
  - `TC-M3-P09 TC-M3-102`: after saving December, choose `2026-11`. Salary shows `50000` (the profile fallback), no badge is shown, and there is no `b-2026-11` in `budgets`.
  - `TC-M3-P10 TC-M3-103`: click `Reset to ₹0`. Salary shows `0`, Food % shows `18`, and the toast shows `Budget reset to ₹0 — enter your salary`. No `console` `error` events are recorded during the test.
- [ ] **Step 2: Run it and expect FAIL.** `npx playwright test M3-budget` fails because the toast is not found.
- [ ] **Step 3: Implement.**
  - Save calls `await putRecord('budgets', { id: budgetId(ym), ym, salary: toSalary(text), w: draft.w })`.
  - Reset calls `await putRecord('budgets', createInitialBudget(ym, 0, liveCategories))`, which gives the default % (LLD §4).
  - On success, show `toast(t('Budget plan saved for {month}', { month: ymLabel(ym) }))` or the Reset text, and rebuild the base plan so `saved` becomes true.
  - On rejection, keep the draft and let M7's error toast show (LLD §5).
- [ ] **Step 4: Run it and expect PASS.** `npx playwright test M3-budget` passes.
- [ ] **Step 5: Commit.** `git add src/views/Budget.svelte tests/e2e/M3-budget.spec.ts` then `git commit -m "M3: save plan and reset to zero"`.

### Task 9: Ready card and Manage fixed expenses link

**Covers:** LLD §4 (Ready card and Manage fixed expenses rows). FRD WF-01 actions "Add rent / EMI" and "Got it". BUD-10, ONB-06. Test-Spec TC-M3-105 (route part; the onboarding half belongs to M1 / E2E-01), TC-M3-106. QA TC-M3-P11.

**Files:** Modify `src/views/Budget.svelte`, `tests/e2e/M3-budget.spec.ts`.

**Interfaces:** Produces a module-level `let readyDismissed = false` in `<script module>`. It lasts for the session (until reload) and survives route changes.

- [ ] **Step 1: Write the failing test.**
  - `TC-M3-105 ready card`: `openBudget(..., '#budget?ready=1')` shows `Your budget plan is ready`, while a plain `#budget` does not.
  - `TC-M3-P11 TC-M3-106`: click `Add rent / EMI`, and the page URL ends with `#settings/fixed`. Go back to `#budget?ready=1`, and the card is gone.
  - `Got it`: click it, and the card is gone.
  - `Manage fixed expenses`: click it, and the URL ends with `#settings/fixed`.
- [ ] **Step 2: Run it and expect FAIL.** `npx playwright test M3-budget` fails because the card text is not found.
- [ ] **Step 3: Implement.** Show the card when `ready=1 && !readyDismissed`, using the mockup card's markup and copy. Both buttons set `readyDismissed = true`. "Add rent / EMI" and "Manage fixed expenses" set `location.hash = '#settings/fixed'`.
- [ ] **Step 4: Run it and expect PASS.** `npx playwright test M3-budget` passes.
- [ ] **Step 5: Commit.** `git add src/views/Budget.svelte tests/e2e/M3-budget.spec.ts` then `git commit -m "M3: ready card and fixed expenses link"`.

### Task 10: Full-module verification and traceability

**Covers:** every QA case in `Docs/Testcase/MD/M3-Budget-Planner-Testcases.md`.

- [ ] **Step 1:** `npm run check` reports 0 errors and 0 warnings.
- [ ] **Step 2:** `npm test` passes, including every `TC-M3-0xx` title and the TC-M3-107 merge test.
- [ ] **Step 3:** `npm run e2e` passes on both the desktop and mobile projects, and `login.spec.ts` still passes.
- [ ] **Step 4:** Grep checks. `grep -n "drive.ts\|fetch(" src/views/Budget.svelte src/domain/budget.ts` returns nothing (L1, L2). `grep -n "@html" src/views/Budget.svelte` returns nothing (L5).
- [ ] **Step 5:** Fill in the table below in the PR body. Commit any fixes with `git commit -m "M3: verification fixes"`.

| QA case | Task | Test (Vitest `budget.test.ts` / Playwright `M3-budget.spec.ts`) |
|---|---|---|
| TC-M3-P01 | 4, 6 | `TC-M3-P01 TC-M3-001`, `TC-M3-P01 TC-M3-002` / `TC-M3-P01 worked example` |
| TC-M3-P02 | 3 | `TC-M3-P02 TC-M3-007` |
| TC-M3-P03 | 3 | `TC-M3-P03 TC-M3-008` |
| TC-M3-P04 | 3 | `TC-M3-P04 TC-M3-009` |
| TC-M3-P05 | 3 | `TC-M3-P05 TC-M3-010/011` |
| TC-M3-N01 | 4 | `TC-M3-N01 TC-M3-004` |
| TC-M3-N02 | 4 | `TC-M3-N02 TC-M3-003` |
| TC-M3-P06 | 5, 6 | `TC-M3-P06 TC-M3-006` / `TC-M3-P06` |
| TC-M3-N03 | 5, 7 | `TC-M3-N03 TC-M3-005` / `TC-M3-N03` |
| TC-M3-N04 | 1, 7 | `TC-M3-N04 clampPct` / `TC-M3-N04` |
| TC-M3-N05 | 5, 6 | `TC-M3-N05 TC-M3-018` / `TC-M3-N05` |
| TC-M3-P07 | 4, 5, 6 | `TC-M3-017 (limit)`, `TC-M3-P07 TC-M3-017` / `TC-M3-P07` |
| TC-M3-P08 | 8 | `TC-M3-P08 TC-M3-101` |
| TC-M3-P09 | 8 | `TC-M3-P09 TC-M3-102` |
| TC-M3-P10 | 8 | `TC-M3-P10 TC-M3-103` |
| TC-M3-N06 | 7 | `TC-M3-N06` |
| TC-M3-N07 | 1, 7 | `TC-M3-N07 toSalary` / `TC-M3-N07` |
| TC-M3-P11 | 9 | `TC-M3-P11 TC-M3-106` |
| TC-M3-P12 | 5 | `TC-M3-P12 TC-M3-108`. The Settings S8 UI half is covered by M6 / E2E-04, because S8 does not exist until M6. |
| TC-M3-P13 | 1 | `TC-M3-P13 TC-M3-107` (M7 `mergeFile` on two `b-2026-12` records). Two real devices are covered by M7 / E2E-05. |
| TC-M3-P14 | 7 | `TC-M3-P14 debounce` (450 ms recalculation, cursor kept). **Manual** for "no lag > 300 ms on a mid-range phone" (TC-M3-201), because Playwright on desktop Chromium cannot measure phone performance. |

Test-Spec manual cases TC-M3-202…205 (360 px, languages, keyboard, dark mode contrast) stay manual, as in Test-Spec §3. The mobile Playwright project gives partial cover for TC-M3-202.

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

1. `calcBudget(salary, fixed, w, categories)`; update M3-LLD §3.5 (D-15).
2. Warning text "Flexible split adds up to {n}% — make it 100%" (D-16, awaiting sign-off).
3. Non-numeric or negative salary → `0`; decimals truncated (D-17).
4. Ready-card dismissal kept in memory until reload (D-18).

## Self-review

- **Spec coverage.** Every LLD §3 function and §4 row maps to a task. All 23 unit ids and integration ids 101–108 are covered; 105, 107 and 108 are partly delegated as described above. All 21 QA cases are mapped, and only the phone-lag part of P14 is manual.
- **Gaps found and fixed.**
  - `calcBudget` needed categories (Resolved Decision 1).
  - `pctOfSalary`, `daysInMonth`, `perDay`, `toSalary` and `clampPct` are exported and added to LLD §1.
  - Reset reuses `createInitialBudget(ym, 0, …)` for the default %, instead of a second defaults function.
  - The mockup's flexible card excludes fixed costs from both the amount and the spent figure. The LLD includes them (ADR-010), and the LLD wins.
- **Type consistency.** The same `Plan`, `BudgetInput`, `Meta`, `Category`, `Fixed` and `Entry` types are used in every task. `budgetFor`, `fixedFor` and `createInitialBudget` keep the §7 names and argument order exactly.
- **Not mappable to §7.** The shared record types and the E2E seeding helpers (`open`, `applyMerged`, `outboxFiles`) are listed only in M7-LLD, not in §7. The E2E harness also assumes M7's `guard` treats a meta with `profile.onboardedAt` set as onboarded before M1's `onboardingStep` exists.
