// M3 budget maths (pure). Fixed dates: today = 2026-12-13.
import { test, expect } from 'vitest';
import { budgetId, createInitialBudget, toSalary, clampPct, fixedFor, weightsFor, salaryFor,
  calcBudget, pctOfSalary, daysInMonth, perDay } from './budget.ts';
import { mergeFile, type MetaFile } from '../store/sync.ts';
import type { Budget, Category, Entry, Fixed, Meta } from '../store/local.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const cat = (id: string, kind: string, grp: string | undefined, pct: number) =>
  ({ id, name: id, typeId: 't-exp', kind, grp, pct, color: '#000', ...live }) as Category;
const cats = [cat('c-rent', 'expense', 'need', 0), cat('c-food', 'expense', 'need', 18),
  cat('c-shopping', 'expense', 'want', 42), cat('c-sip', 'saving', 'save', 40), cat('c-salary', 'income', undefined, 0)];
const rent = { id: 'f-1', name: 'Rent', catId: 'c-rent', amount: 15000, day: 5, from: '2026-01', until: null, active: true, ...live } as Fixed;
const meta = (o: Partial<Meta> = {}) => ({ profile: { monthlyIncome: 0 }, types: [], categories: cats, fixed: [rent], budgets: [], ...o }) as Meta;
const plan = (w: Record<string, number>, o: Partial<Budget> = {}) => ({ id: 'b-2026-12', ym: '2026-12', salary: 1, w, ...live, ...o }) as Budget;

test('TC-M3-020 budgetId', () => expect(budgetId('2026-12')).toBe('b-2026-12'));

test('TC-M3-021 createInitialBudget uses default % of expense/saving cats with pct > 0', () =>
  expect(createInitialBudget('2026-12', 50000, cats)).toEqual({ id: 'b-2026-12', ym: '2026-12', salary: 50000,
    w: { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 } }));

test('TC-M3-021 createInitialBudget skips deleted categories', () =>
  expect(createInitialBudget('2026-12', 0, [...cats.slice(0, 2), { ...cats[2], deleted: true }]).w).toEqual({ 'c-food': 18 }));

test('TC-M3-N07 toSalary: not a clean integer counts as 0, decimals truncated', () => {
  for (const [s, v] of [['abc', 0], ['-100', 0], ['', 0], ['50000.7', 50000], ['60000', 60000], ['1e5', 100000], ['Infinity', 0], ['1e400', 0]])
    expect(toSalary(s as string)).toBe(v);
});

test('TC-M3-N04 clampPct', () => {
  expect(clampPct(140)).toBe(100);
  expect(clampPct(-5)).toBe(0);
  expect(clampPct(NaN)).toBe(0);
  expect(clampPct(12.6)).toBe(12);
});

test('TC-M3-P13 TC-M3-107 same b-id from two devices: newer save wins', () => {
  const a = { ...createInitialBudget('2026-12', 50000, cats), updatedAt: 100, deviceId: 'd-A', deleted: false };
  const b = { ...a, salary: 55000, updatedAt: 200, deviceId: 'd-B' };
  const file = (x: typeof a): MetaFile => ({ schema: 1, types: [], categories: [], fixed: [], budgets: [x] });
  for (const [l, r] of [[a, b], [b, a]]) expect(mergeFile(file(l), file(r)).budgets).toEqual([b]);
});

test('TC-M3-012 fixed window: until and from are inclusive', () => {
  const m = meta({ fixed: [{ ...rent, from: '2026-10', until: '2026-12' }] });
  expect(fixedFor(m, '2027-01')).toEqual([]);
  expect(fixedFor(m, '2026-12')).toHaveLength(1);
  expect(fixedFor(m, '2026-10')).toHaveLength(1);
  expect(fixedFor(m, '2026-09')).toEqual([]);
});
test('TC-M3-013 inactive fixed excluded', () => expect(fixedFor(meta({ fixed: [{ ...rent, active: false }] }), '2026-12')).toEqual([]));
test('TC-M3-014 open-ended fixed applies years later', () => expect(fixedFor(meta(), '2030-05')).toHaveLength(1));
test('review: deleted fixed excluded', () => expect(fixedFor(meta({ fixed: [{ ...rent, deleted: true }] }), '2026-12')).toEqual([]));

test('TC-M3-015 weights: no fixed-only or income category', () => {
  const w = weightsFor(meta(), '2026-12');
  expect(w).toEqual({ 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 });
  expect('c-rent' in w || 'c-salary' in w).toBe(false);
});
test('TC-M3-016 saved weight overrides default, others keep default', () => {
  const w = weightsFor(meta({ budgets: [plan({ 'c-food': 25 })] }), '2026-12');
  expect(w['c-food']).toBe(25);
  expect(w['c-sip']).toBe(40);
});
test('review: saved 0 overrides non-zero default', () =>
  expect('c-food' in weightsFor(meta({ budgets: [plan({ 'c-food': 0 })] }), '2026-12')).toBe(false));
test('review: weight for a deleted or unknown category is skipped', () => {
  const w = weightsFor(meta({ budgets: [plan({ 'c-gone': 30 })], categories: cats.map((c) => (c.id === 'c-shopping' ? { ...c, deleted: true } : c)) }), '2026-12');
  expect('c-gone' in w).toBe(false);
  expect('c-shopping' in w).toBe(false);
});
test('TC-M3-023 (weights) deleted plan falls back to defaults', () =>
  expect(weightsFor(meta({ budgets: [plan({ 'c-food': 25 }, { deleted: true })] }), '2026-12')['c-food']).toBe(18));
test('review: another month\'s plan is not used for weights', () =>
  expect(weightsFor(meta({ budgets: [plan({ 'c-food': 25 }, { id: 'b-2026-11', ym: '2026-11' })] }), '2026-12')['c-food']).toBe(18));

const sal = (amount: number, date: string) => ({ id: date + amount, date, kind: 'income', catId: 'c-salary', amount, ...live }) as Entry;

test('TC-M3-P02 TC-M3-007 saved plan salary wins over entries', () =>
  expect(salaryFor(meta({ budgets: [plan({}, { salary: 40000 })] }), [sal(55000, '2026-12-01')], '2026-12')).toBe(40000));
test('TC-M3-P03 TC-M3-008 no plan: sum of this month\'s salary entries only', () =>
  expect(salaryFor(meta(), [sal(30000, '2026-12-01'), sal(25000, '2026-12-15'), sal(9999, '2026-11-30'), sal(7777, '2027-01-01')], '2026-12')).toBe(55000));
test('TC-M3-P04 TC-M3-009 latest earlier plan, in any list order', () => {
  const p9 = plan({}, { id: 'b-2026-09', ym: '2026-09', salary: 45000 }), p11 = plan({}, { id: 'b-2026-11', ym: '2026-11', salary: 48000 });
  expect(salaryFor(meta({ budgets: [p9, p11] }), [], '2026-12')).toBe(48000);
  expect(salaryFor(meta({ budgets: [p11, p9] }), [], '2026-12')).toBe(48000);
});
test('TC-M3-P05 TC-M3-010/011 profile income, else 0', () => {
  expect(salaryFor(meta({ profile: { monthlyIncome: 50000 } }), [], '2026-12')).toBe(50000);
  expect(salaryFor({ types: [], categories: [], fixed: [], budgets: [] }, [], '2026-12')).toBe(0);
});
test('TC-M3-023 (salary) deleted plan is ignored', () =>
  expect(salaryFor(meta({ profile: { monthlyIncome: 50000 }, budgets: [plan({}, { salary: 40000, deleted: true })] }), [], '2026-12')).toBe(50000));
test('review: a later month\'s plan is never used', () =>
  expect(salaryFor(meta({ profile: { monthlyIncome: 50000 }, budgets: [plan({}, { id: 'b-2027-02', ym: '2027-02', salary: 99000 })] }), [], '2026-12')).toBe(50000));
test('review: deleted or non-salary income entries do not count', () =>
  expect(salaryFor(meta({ profile: { monthlyIncome: 50000 } }), [{ ...sal(30000, '2026-12-01'), deleted: true }, { ...sal(1000, '2026-12-02'), catId: 'c-other' }], '2026-12')).toBe(50000));

const W = { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 };
const finite = (o: object) => Object.values(o).every((v) => typeof v !== 'number' || Number.isFinite(v));

test('TC-M3-P01 TC-M3-001 worked example: limits include the fixed cost', () => {
  const p = calcBudget(50000, [rent], W, cats);
  expect(p).toMatchObject({ flexible: 35000, fixedTotal: 15000, wsum: 100, saved: false });
  expect(p.limits).toEqual({ 'c-rent': 15000, 'c-food': 6300, 'c-shopping': 14700, 'c-sip': 14000 });
});
test('TC-M3-P01 TC-M3-002 per day floors; daysInMonth handles leap years', () => {
  expect(perDay(6300, '2026-12')).toBe(203);
  expect(daysInMonth('2028-02')).toBe(29);
  expect(daysInMonth('2026-02')).toBe(28);
  expect(daysInMonth('2026-11')).toBe(30);
});
test('TC-M3-N02 TC-M3-003 salary 0: no NaN, fixed category keeps its cost', () => {
  const p = calcBudget(0, [rent], W, cats);
  expect(p.flexible).toBe(0);
  expect(p.limits['c-food']).toBe(0);
  expect(p.limits['c-rent']).toBe(15000);
  expect(pctOfSalary(15000, 0)).toBe(0);
  expect(finite(p) && finite(p.limits)).toBe(true);
});
test('TC-M3-N01 TC-M3-004 fixed above salary: flexible 0, no negative limit', () => {
  const p = calcBudget(10000, [rent], W, cats);
  expect(p.flexible).toBe(0);
  expect(Object.values(p.limits).every((v) => v >= 0)).toBe(true);
});
test('TC-M3-017 (limit) fixed category without weight: limit = fixed cost', () =>
  expect(calcBudget(50000, [{ ...rent, amount: 12000 }], W, cats).limits['c-rent']).toBe(12000));
test('TC-M3-022 breakdown adds up to salary (needs exclude fixed categories)', () => {
  const p = calcBudget(50000, [rent], W, cats);
  expect(p).toMatchObject({ needs: 6300, wants: 14700, saveTotal: 14000, spendLimit: 36000 });
  expect(p.fixedTotal + p.needs + p.wants + p.saveTotal).toBe(50000);
  const q = calcBudget(50001, [rent], W, cats);
  expect(Math.abs(50001 - (q.fixedTotal + q.needs + q.wants + q.saveTotal))).toBeLessThanOrEqual(3);
});
test('review: fixed on a deleted category does not throw and counts toward no group', () => {
  const p = calcBudget(50000, [{ ...rent, catId: 'c-gone' }], W, cats);
  expect(p.limits['c-gone']).toBe(15000);
  expect(p.spendLimit).toBe(6300 + 14700);
});
test('review: pctOfSalary', () => expect(pctOfSalary(15000, 50000)).toBe(30));
