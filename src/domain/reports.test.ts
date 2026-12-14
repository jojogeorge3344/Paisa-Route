// M5 domain (M5-LLD §3, Test-Spec TC-M5-0xx). Pure: today = 2026-12-13.
import { describe, it, expect, afterEach } from 'vitest';
import { REPORT_TYPES, periodFor, yearsFor, buildReport, loanStatus, type Period, type ReportParams } from './reports.ts';
import type { Entry, Meta } from '../store/local.ts';
import { E, L, M, MM, R, T, W, exp, lent, loans4, meta, octNovDec, plan, sal, salaries, p, worked } from './reports.fixture.ts';

// A unique version per call, so the model cache never returns another test's model.
let v = 0;
const run = (params: ReportParams, entries: Entry[], m: Meta = meta()) => buildReport(params, { meta: m, entries, version: ++v, sub: 's1' }, T);
const tz = process.env.TZ;
afterEach(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });

describe('periods', () => {
  it('TC-M5-P02 TC-M5-001 monthly covers the whole month, leap year included', () => {
    expect(periodFor(p({ ym: '2026-02' }), T)).toEqual({ from: '2026-02-01', to: '2026-02-28', months: ['2026-02'], allTime: false });
    expect(periodFor(p({ ym: '2028-02' }), T).to).toBe('2028-02-29');
  });
  it('TC-M5-P03 TC-M5-002 week runs Monday to Sunday, across a year end', () => {
    for (const wk of ['2026-12-13', '2026-12-07']) expect(periodFor(p({ type: 'weekly', wk }), T)).toMatchObject({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodFor(p({ type: 'weekly', wk: '2026-12-31' }), T)).toMatchObject({ from: '2026-12-28', to: '2027-01-03', months: ['2026-12', '2027-01'] });
  });
  it('TC-M5-N01 TC-M5-003 reversed dates are swapped', () => {
    for (const type of ['range', 'category'] as const)
      expect(periodFor(p({ type, from: '2026-12-10', to: '2026-12-01' }), T)).toMatchObject({ from: '2026-12-01', to: '2026-12-10' });
  });
  it('TC-M5-N02 TC-M5-004 reversed months are swapped and cover whole months', () => {
    expect(periodFor(p({ type: 'multi', fromYm: '2026-12', toYm: '2026-10' }), T))
      .toMatchObject({ from: '2026-10-01', to: '2026-12-31', months: ['2026-10', '2026-11', '2026-12'] });
  });
  it('TC-M5-005 TC-M5-006 TC-M5-007 yearly, loans and the years a period needs', () => {
    expect(periodFor(p({ type: 'yearly' }), T)).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodFor(p({ type: 'yearly' }), T).months).toHaveLength(12);
    expect(periodFor(p({ type: 'loans' }), T)).toEqual({ from: '0000-01-01', to: '9999-12-31', months: [], allTime: true });
    expect(yearsFor({ from: '2024-11-01', to: '2026-01-31', months: [], allTime: false }, [])).toEqual([2024, 2025, 2026]);
    expect(yearsFor({ allTime: true } as Period, [2023, 2026])).toEqual([2023, 2026]);
    expect(periodFor(p({ type: 'range', from: '1990-01-01' }), T).months).toHaveLength(240);
  });
  it('TC-M5-002 the week does not move with the time zone', () => {
    process.env.TZ = 'America/Los_Angeles';
    expect(periodFor(p({ type: 'weekly', wk: '2026-11-02' }), T)).toMatchObject({ from: '2026-11-02', to: '2026-11-08' });
  });
  it('TC-M5-103 offers the seven report types in order', () => {
    expect(REPORT_TYPES.map((r) => r[1])).toEqual(['Monthly', 'Week-wise', 'Custom days', 'Multi-month comparison', 'Yearly', 'Category', 'Loans & dues']);
  });
});

describe('figures', () => {
  const food = () => [exp(800), exp(500, '2026-12-03', 'c-shopping'), sal(50000)];
  it('TC-M5-008 totals, needs and wants of the worked example', () => {
    expect(run(M('2026-12'), worked())).toMatchObject({ income: 55000, spent: 26000, fixedSp: 15000, wants: 3000, needs: 8000,
      saved: 29000, rate: 53, cats: [['c-rent', 15000], ['c-food', 8000], ['c-shopping', 3000]] });
  });
  it('TC-M5-008 no income gives a 0% rate', () => {
    expect(run(M('2026-12'), [exp(4000)])).toMatchObject({ rate: 0, saved: -4000 });
  });
  it('TC-M5-009 the average counts days up to today only', () => {
    expect(run(M('2026-12'), worked()).avgDay).toBe(2000);
    expect(run(M('2026-11'), [exp(30000, '2026-11-05')]).avgDay).toBe(1000);
  });
  it('TC-M5-P04 TC-M5-003 a range is inclusive at both ends and the list is sorted', () => {
    const es = ['2026-12-11', '2026-12-10', '2026-11-30', '2026-12-01'].map((d) => exp(1, d));
    expect(run(R('2026-12-01', '2026-12-10'), es).list.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-10']);
  });
  it('TC-M5-P07 TC-M5-010 a category filter keeps income', () => {
    expect(run(M('2026-12', 'c-food'), food())).toMatchObject({ spent: 800, income: 50000 });
  });
  it('TC-M5-011 the filter is ignored for multi-month and loans', () => {
    for (const type of ['multi', 'loans'] as const) expect(run(p({ type, catId: 'c-food' }), food()).spent).toBe(1300);
  });
  it('TC-M5-109 an empty period gives finite zeros', () => {
    const m = run(M('2026-12'), []);
    expect([m.income, m.spent, m.saved, m.rate, m.avgDay]).toEqual([0, 0, 0, 0, 0]);
  });
  it('TC-M5-109 an unknown category keeps its id on the model, with meta lists for the exporters', () => {
    const m = run(M('2026-12'), [exp(100, '2026-12-02', 'c-gone')]);
    expect(m.cats).toEqual([['c-gone', 100]]);
    expect(m.categories).toEqual(meta().categories);
    expect(m.types).toEqual(meta().types);
  });
  it('TC-M5-009 62 days across a DST change is still daily', () => {
    process.env.TZ = 'Europe/Berlin';
    expect(run(R('2026-03-01', '2026-05-01'), []).daily).toBe(true);
    expect(run(R('2026-03-01', '2026-05-02'), []).daily).toBe(false);
  });
});

describe('statement, loans and budget', () => {
  it('TC-M5-P05 TC-M5-012 months with spending rank from the highest, each with its top category', () => {
    const m = run(MM('2026-10', '2026-12'), octNovDec());
    expect(m.rank.map((x) => x.ym)).toEqual(['2026-11', '2026-12', '2026-10']);
    expect(m.per.map((x) => x.top?.[0])).toEqual(['c-rent', 'c-rent', 'c-shopping']);
    expect(m.per.map((x) => x.rank)).toEqual([3, 1, 2]);
    expect(m.multiMonth).toBe(true);
    expect(run(MM('2026-09', '2026-10'), octNovDec()).per[0]).toMatchObject({ rank: null, top: null, spent: 0 });
  });
  it('TC-M5-013 salary changes and extra income', () => {
    const m = run(MM('2026-10', '2026-12'), salaries());
    expect(m.salChanges).toEqual([{ ym: '2026-12', from: 50000, to: 55000 }]);
    expect(m.per[2]).toMatchObject({ salary: 55000, extra: 5000, income: 60000, saved: 60000, rate: 100 });
  });
  it('TC-M5-014 weekday totals and top 5 leave out fixed expenses', () => {
    const m = run(W('2026-12-13'), [exp(500, '2026-12-07'), exp(2000, '2026-12-12'), exp(15000, '2026-12-08', 'c-rent', { fixedId: 'f-1' })]);
    expect(m.dow).toEqual([500, 0, 0, 0, 0, 2000, 0]);
    const seven = [1, 2, 3, 4, 5, 6, 7].map((a) => exp(a * 10)).concat(exp(9999, '2026-12-02', 'c-rent', { fixedId: 'f-1' }));
    expect(run(M('2026-12'), seven).top5.map((e) => e.amount)).toEqual([70, 60, 50, 40, 30]);
  });
  it('TC-M5-P06 TC-M5-015 all-time loan totals; a stray pending status is open', () => {
    const m = run(L, loans4().concat(lent(700, { date: '2020-01-01', deleted: false, status: 'settled' })));
    expect(m.loan).toEqual({ lent: 8700, got: 3700, toGet: 5000, borrowed: 5000, repaid: 1000, toPay: 4000 });
    expect(m.loans[0].date).toBe('2020-01-01');
    expect(m.list).toEqual([]);
  });
  it('TC-M5-006 other reports show only the loans of the period', () => {
    expect(run(M('2026-11'), loans4()).loans).toEqual([]);
    expect(run(M('2026-12', 'c-food'), loans4()).loans).toHaveLength(4);
  });
  it('TC-M5-016 loan status text', () => {
    const es = [lent(1, { status: 'settled', settledOn: '2026-12-02' }), lent(1, { due: '2026-12-10' }), lent(1, { due: '2026-12-20' }), lent(1)];
    expect(es.map((e) => loanStatus(e, T))).toEqual(['Settled on 2 Dec 2026', 'Overdue · due 10 Dec 2026', 'Pending · due 20 Dec 2026', 'Pending']);
  });
  it('TC-M5-017 budget only for Monthly with a saved plan, from the unfiltered month', () => {
    const m = meta({ budgets: [plan] });
    expect(run(M('2026-12'), worked(), m).budget).toMatchObject({ saved: true });
    expect(run(M('2026-12', 'c-food'), worked(), m).budget?.limits['c-food']).toBeGreaterThan(0);
    expect(run(R('2026-12-01', '2026-12-13'), worked(), m).budget).toBeNull();
    expect(run(M('2026-12'), worked()).budget).toBeNull();
  });
});
