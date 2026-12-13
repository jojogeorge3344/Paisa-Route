// M3 budget maths (pure). Fixed dates: today = 2026-12-13.
import { test, expect } from 'vitest';
import { budgetId, createInitialBudget, toSalary, clampPct } from './budget.ts';
import { mergeFile, type MetaFile } from '../store/sync.ts';
import type { Category, Fixed, Meta } from '../store/local.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const cat = (id: string, kind: string, grp: string | undefined, pct: number) =>
  ({ id, name: id, typeId: 't-exp', kind, grp, pct, color: '#000', ...live }) as Category;
const cats = [cat('c-rent', 'expense', 'need', 0), cat('c-food', 'expense', 'need', 18),
  cat('c-shopping', 'expense', 'want', 42), cat('c-sip', 'saving', 'save', 40), cat('c-salary', 'income', undefined, 0)];
const rent = { id: 'f-1', name: 'Rent', catId: 'c-rent', amount: 15000, day: 5, from: '2026-01', until: null, active: true, ...live } as Fixed;
const meta = (o: Partial<Meta> = {}) => ({ profile: { monthlyIncome: 0 }, types: [], categories: cats, fixed: [rent], budgets: [], ...o }) as Meta;
void meta;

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
