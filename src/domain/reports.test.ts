// M5 domain (M5-LLD §3, Test-Spec TC-M5-0xx). Pure: today = 2026-12-13.
import { describe, it, expect, afterEach } from 'vitest';
import { REPORT_TYPES, periodFor, yearsFor, type ReportParams, type Period } from './reports.ts';

const T = '2026-12-13';
const p = (o: Partial<ReportParams>): ReportParams => ({ type: 'monthly', ym: '2026-12', wk: T, from: '2026-10-01', to: T,
  fromYm: '2026-10', toYm: '2026-12', year: 2026, catId: 'all', tx: true, ...o });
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
