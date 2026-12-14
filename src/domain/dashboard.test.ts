// M2 S4 maths (M2-LLD §3, Test-Spec TC-M2-001…031). today = 2026-12-13.
import { describe, it, expect } from 'vitest';
import type { Entry, Meta } from '../store/local.ts';
import { seedMeta } from './settings.ts';
import { normFilter, periodOf, yearsOf, yearOptions, select, kpis, loans, loanState, byCategory, trend } from './dashboard.ts';

const TODAY = '2026-12-13';
const meta: Meta = { ...seedMeta(), fixed: [], budgets: [] };
let seq = 0;
const E = (date: string, kind: string, amount: number, catId: string | null = 'c-food', extra: Partial<Entry> = {}): Entry => ({
  id: 'e-' + ++seq, date, kind, amount, catId, typeId: meta.categories.find((c) => c.id === catId)?.typeId ?? 't-exp',
  updatedAt: 1, deviceId: 'd', deleted: false, ...extra,
});
const F = (patch: object = {}) => normFilter(patch, TODAY, meta);

describe('filters', () => {
  it('TC-M2-001 TC-M2-P01 TC-M2-N01 defaults and reversed range swapped', () => {
    expect(F()).toEqual({ mode: 'month', ym: '2026-12', from: '2026-12-01', to: TODAY, year: '2026', cats: [], type: 'all' });
    expect(F({ mode: 'range', from: '2026-12-20', to: '2026-12-05' })).toMatchObject({ from: '2026-12-05', to: '2026-12-20' });
    expect(F({ ym: '', from: '', to: '', year: '' })).toEqual(F());
  });
  it('TC-M2-002 periodOf', () => {
    expect(periodOf(F({ ym: '2026-02' }))).toEqual(['2026-02-01', '2026-02-28']);
    expect(periodOf(F({ ym: '2028-02' }))).toEqual(['2028-02-01', '2028-02-29']);
    expect(periodOf(F({ mode: 'year' }))).toEqual(['2026-01-01', '2026-12-31']);
    expect(yearsOf(['2025-12-20', '2026-01-10'])).toEqual(['2025', '2026']);
  });
  it('TC-M2-003 TC-M2-P04 year options', () => {
    const es = [E('2024-05-01', 'expense', 1), E('2026-05-01', 'expense', 1), E('2022-05-01', 'expense', 1, 'c-food', { deleted: true })];
    expect(yearOptions(es, [2025], TODAY)).toEqual(['2026', '2025', '2024']);
    expect(yearOptions([], [], TODAY)).toEqual(['2026']);
  });
  it('TC-M2-004 TC-M2-P03 category chips', () => {
    const es = [E(TODAY, 'expense', 1), E(TODAY, 'expense', 2, 'c-petrol'), E(TODAY, 'expense', 3, 'c-shopping')];
    expect(select(es, F())).toHaveLength(3);
    expect(select(es, F({ cats: ['c-food', 'c-petrol'] })).map((e) => e.amount)).toEqual([1, 2]);
  });
  it('TC-M2-005 type', () => {
    const es = [E(TODAY, 'expense', 1), E(TODAY, 'income', 2, 'c-salary')];
    expect(select(es, F({ type: 't-exp' })).map((e) => e.amount)).toEqual([1]);
    expect(select(es, F({ type: 'all' }))).toHaveLength(2);
  });
  it('TC-M2-006 deleted category and type drop out', () => {
    const m: Meta = { ...meta, categories: meta.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c)),
      types: meta.types.map((x) => (x.id === 't-sav' ? { ...x, deleted: true } : x)) };
    expect(normFilter({ cats: ['c-food', 'c-rent'], type: 't-sav' }, TODAY, m)).toMatchObject({ cats: ['c-rent'], type: 'all' });
  });
  it('TC-M2-007 month boundaries, tombstones excluded', () => {
    const es = ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'].map((d) => E(d, 'expense', 1));
    es.push(E('2026-12-10', 'expense', 1, 'c-food', { deleted: true }));
    expect(select(es, F()).map((e) => e.date)).toEqual(['2026-12-01', '2026-12-31']);
  });
});

describe('kpis', () => {
  const inc = (n: number) => E(TODAY, 'income', n, 'c-salary'), exp = (n: number) => E(TODAY, 'expense', n);
  it('TC-M2-008 TC-M2-P06 worked example', () =>
    expect(kpis([inc(50000), exp(7000), exp(2000), E(TODAY, 'expense', 15000, 'c-rent', { fixedId: 'f-1' })]))
      .toEqual({ income: 50000, spent: 24000, saved: 26000, rate: 52 }));
  it('TC-M2-009 TC-M2-N03 no income', () => expect(kpis([exp(3000)])).toEqual({ income: 0, spent: 3000, saved: -3000, rate: 0 }));
  it('TC-M2-010 negative rate with a −999 floor', () => {
    expect(kpis([inc(1000), exp(4000)]).rate).toBe(-300);
    expect(kpis([inc(10), exp(5000)]).rate).toBe(-999);
  });
  it('TC-M2-011 TC-M2-N04 loans and savings are not counted; empty is all zeros', () => {
    const zero = { income: 0, spent: 0, saved: 0, rate: 0 };
    expect(kpis(['receivable', 'payable', 'saving'].map((k) => E(TODAY, k, 500)))).toEqual(zero);
    expect(kpis([])).toEqual(zero);
  });
});

const loan = (date: string, amount: number, due: string | null, extra: Partial<Entry> = {}) =>
  E(date, 'receivable', amount, 'c-hand-loan-given', { due, status: 'open', person: 'P' + amount, ...extra });

describe('loans', () => {
  it('TC-M2-012 loan states', () => {
    const es = [loan(TODAY, 1, TODAY), loan(TODAY, 2, '2026-12-12'), loan(TODAY, 3, null), loan(TODAY, 4, null, { status: 'settled' })];
    expect(es.map((e) => loanState(e, TODAY))).toEqual(['pending', 'overdue', 'pending', 'settled']);
  });
  it('TC-M2-013 TC-M2-P07 all-time open loans ordered by due, then date', () => {
    const es = [loan('2026-01-01', 2000, null), loan('2025-03-01', 5000, '2026-12-15'), loan('2025-04-01', 3000, '2026-12-10'),
      loan('2026-02-01', 9000, '2026-01-01', { status: 'settled' }), loan('2026-02-01', 1, null, { deleted: true })];
    const r = loans(es, 'receivable', TODAY);
    expect([r.total, r.count, r.next]).toEqual([10000, 3, { due: '2026-12-10', overdue: true }]);
    expect(r.list.map((x) => [x.due, x.state])).toEqual([['2026-12-10', 'overdue'], ['2026-12-15', 'pending'], [null, 'pending']]);
    expect(loans([loan('2026-05-01', 1, null), loan('2026-04-01', 2, null)], 'receivable', TODAY).list.map((x) => x.amount)).toEqual([2, 1]);
  });
  it('TC-M2-014 nothing to pay', () => expect(loans([loan(TODAY, 1, null)], 'payable', TODAY)).toEqual({ total: 0, count: 0, next: null, list: [] }));
});

describe('category rows and trend', () => {
  it('TC-M2-015 TC-M2-P08 shares sorted by amount', () => {
    const rows = byCategory([E(TODAY, 'expense', 2000, 'c-petrol'), E(TODAY, 'expense', 15000, 'c-rent'), E(TODAY, 'expense', 7000),
      E(TODAY, 'income', 1, 'c-salary')], meta.categories);
    expect(rows.map((r) => [r.name, r.pct])).toEqual([['Rent', 63], ['Food', 29], ['Petrol', 8]]);
    expect(rows[0]).toMatchObject({ catId: 'c-rent', color: '#3B5BDB', amount: 15000 });
  });
  it('TC-M2-016 TC-M2-N05 deleted categories form one row', () => {
    const cats = meta.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c));
    expect(byCategory([E(TODAY, 'expense', 100), E(TODAY, 'expense', 50, 'c-gone')], cats))
      .toEqual([{ catId: null, name: 'Uncategorised', color: '--mute', amount: 150, pct: 100 }]);
    expect(byCategory([], cats)).toEqual([]);
  });
  it('TC-M2-017 day by day', () => {
    const s = trend([E('2026-12-01', 'income', 50000, 'c-salary'), E('2026-12-05', 'expense', 2000)], F());
    expect([s.unit, s.labels.length, s.income[0], s.spent[4], s.saved[4]]).toEqual(['day', 31, 50000, 2000, -2000]);
  });
  it('TC-M2-018 month by month, long ranges and New Year', () => {
    const y = trend([], F({ mode: 'year' }));
    expect([y.unit, y.labels[0], y.labels[11], y.labels.length]).toEqual(['month', '2026-01', '2026-12', 12]);
    const r = trend([E('2025-03-05', 'income', 10, 'c-salary'), E('2025-03-06', 'expense', 4)], F({ mode: 'range', from: '2025-01-01', to: TODAY }));
    expect([r.unit, r.labels.length]).toEqual(['month', 24]);
    expect(r.saved).toEqual(r.income.map((v, i) => v - r.spent[i]));
    expect(r.saved[2]).toBe(6);
    expect(trend([], F({ mode: 'range', from: '2025-12-30', to: '2026-01-02' })).labels)
      .toEqual(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02']);
  });
});
