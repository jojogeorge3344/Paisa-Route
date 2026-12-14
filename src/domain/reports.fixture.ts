// M5 test data (M5-LLD §8). Imported by tests only; today = 2026-12-13.
import type { Entry, Meta } from '../store/local.ts';
import { seedMeta } from './settings.ts';
import { entry } from './m4.fixture.ts';
import type { ReportParams } from './reports.ts';

export const T = '2026-12-13';
export const p = (o: Partial<ReportParams> = {}): ReportParams => ({ type: 'monthly', ym: '2026-12', wk: T, from: '2026-10-01', to: T,
  fromYm: '2026-10', toYm: '2026-12', year: 2026, catId: 'all', tx: true, ...o });
export const M = (ym: string, catId = 'all') => p({ ym, catId });
export const MM = (fromYm: string, toYm: string) => p({ type: 'multi', fromYm, toYm });
export const R = (from: string, to: string) => p({ type: 'range', from, to });
export const W = (wk: string) => p({ type: 'weekly', wk });
export const Y = (year: number) => p({ type: 'yearly', year });
export const L = p({ type: 'loans' });

let n = 0;
export const E = (date: string, kind: string, amount: number, catId: string, extra: Partial<Entry> = {}): Entry =>
  entry({ id: 'e-' + ++n, date, kind, amount, catId, typeId: seedMeta().categories.find((c) => c.id === catId)?.typeId ?? 't-exp', ...extra });
export const exp = (amount: number, date = '2026-12-02', catId = 'c-food', extra: Partial<Entry> = {}) => E(date, 'expense', amount, catId, extra);
export const sal = (amount: number, date = '2026-12-01') => E(date, 'income', amount, 'c-salary');
export const lent = (amount: number, extra: Partial<Entry> = {}) =>
  E('2026-12-04', 'receivable', amount, 'c-hand-loan-given', { person: 'Ravi', status: 'open', due: null, ...extra });
export const owed = (amount: number, extra: Partial<Entry> = {}) =>
  E('2026-12-04', 'payable', amount, 'c-borrowed', { person: 'Anu', status: 'open', due: null, ...extra });

export const meta = (patch: Partial<Meta> = {}): Meta => ({ ...seedMeta(), fixed: [], budgets: [],
  profile: { name: 'Asha' }, prefs: { lang: 'en', currency: '₹' }, ...patch });
export const plan = { id: 'b-2026-12', ym: '2026-12', salary: 50000, w: { 'c-food': 20, 'c-shopping': 10 }, updatedAt: 1, deviceId: 'd', deleted: false };

export const worked = () => [sal(50000), E('2026-12-02', 'income', 5000, 'c-bonus'), exp(15000, '2026-12-01', 'c-rent', { fixedId: 'f-1' }),
  exp(8000, '2026-12-05'), exp(3000, '2026-12-06', 'c-shopping'), lent(2000, { due: '2026-12-10' })];
export const octNovDec = () => [exp(20000, '2026-10-05', 'c-rent'), exp(10000, '2026-10-09'), exp(30000, '2026-11-05', 'c-rent'),
  exp(12000, '2026-11-09'), exp(25000, '2026-12-05', 'c-shopping'), exp(10000, '2026-12-09')];
export const salaries = () => [sal(50000, '2026-10-01'), sal(50000, '2026-11-01'), sal(55000), E('2026-12-02', 'income', 5000, 'c-bonus')];
export const loans4 = () => [lent(5000, { due: '2026-12-10' }), lent(3000, { status: 'settled', settledOn: '2026-12-02' }),
  owed(4000, { status: 'pending' }), owed(1000, { status: 'settled', settledOn: '2026-11-10' })];
