// M5 report model (M5-LLD §3). Pure (L2): data in, data out; `today` is always passed in.
import type { Category, Entry, Meta, TypeRec } from '../store/local.ts';
import { isLive, type Plan } from './budget.ts';
import { pad } from './fixed.ts';

export type ReportType = 'monthly' | 'weekly' | 'range' | 'multi' | 'yearly' | 'category' | 'loans';
export interface ReportParams {
  type: ReportType; ym: string; wk: string; from: string; to: string; fromYm: string; toYm: string; year: number; catId: string; tx: boolean;
}
export interface Period { from: string; to: string; months: string[]; allTime: boolean }

export const REPORT_TYPES: ReadonlyArray<readonly [ReportType, string]> = [['monthly', 'Monthly'], ['weekly', 'Week-wise'],
  ['range', 'Custom days'], ['multi', 'Multi-month comparison'], ['yearly', 'Yearly'], ['category', 'Category'], ['loans', 'Loans & dues']];

export interface ReportData { meta: Meta; entries: Entry[]; version: number; sub: string }
export interface Per {
  ym: string; salary: number; extra: number; income: number; spent: number; fixed: number; wants: number; saved: number; rate: number;
  byCat: Record<string, number>; top: [string, number] | null; rank: number | null;
}
export interface Model {
  params: ReportParams; period: Period; today: string; categories: Category[]; types: TypeRec[];
  list: Entry[]; exp: Entry[]; income: number; spent: number; fixedSp: number; needs: number; wants: number; saved: number; rate: number;
  avgDay: number; cats: [string, number][]; per: Per[]; rank: Per[]; multiMonth: boolean; daily: boolean; dow: number[]; top5: Entry[];
  loans: Entry[]; loan: { lent: number; got: number; toGet: number; borrowed: number; repaid: number; toPay: number };
  salChanges: { ym: string; from: number; to: number }[]; budget: Plan | null;
}

// Day arithmetic on UTC so no time zone or DST shift can move a date.
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DAY = 864e5;
const monthStart = (ym: string) => ym + '-01';
const monthEnd = (ym: string) => `${ym}-${pad(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate())}`;
const sorted = (a: string, b: string): [string, string] => (a <= b ? [a, b] : [b, a]);

function monthsOf(from: string, to: string): string[] {
  const out: string[] = [];
  let y = +from.slice(0, 4), m = +from.slice(5, 7);
  for (let ym = from.slice(0, 7); ym <= to.slice(0, 7) && out.length < 240; ym = `${y}-${pad(m)}`) {
    out.push(ym);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

// LLD §3.2 (FRD §8.1).
export function periodFor(params: ReportParams, today: string): Period {
  const { type } = params;
  if (type === 'loans') return { from: '0000-01-01', to: '9999-12-31', months: [], allTime: true };
  let from: string, to: string;
  if (type === 'monthly') [from, to] = [monthStart(params.ym), monthEnd(params.ym)];
  else if (type === 'weekly') {
    const day = utc(params.wk || today), mon = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
    [from, to] = [iso(mon), iso(mon + 6 * DAY)];
  } else if (type === 'multi') {
    const [a, b] = sorted(params.fromYm, params.toYm);
    [from, to] = [monthStart(a), monthEnd(b)];
  } else if (type === 'yearly') [from, to] = [`${params.year}-01-01`, `${params.year}-12-31`];
  else [from, to] = sorted(params.from, params.to);
  return { from, to, months: monthsOf(from, to), allTime: false };
}

// LLD §3.3.
export function yearsFor(period: Period, knownYears: number[]): number[] {
  if (period.allTime) return knownYears;
  const first = +period.from.slice(0, 4), last = +period.to.slice(0, 4);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

const sum = (es: Entry[]) => es.reduce((n, e) => n + e.amount, 0);
const rateOf = (saved: number, income: number) => (income > 0 ? Math.round((saved / income) * 100) : 0);
const daysFrom = (a: string, b: string) => (utc(b) - utc(a)) / DAY + 1; // inclusive
function totalsBy(es: Entry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of es) out[e.catId ?? ''] = (out[e.catId ?? ''] ?? 0) + e.amount;
  return out;
}
const descending = (by: Record<string, number>): [string, number][] => Object.entries(by).sort((a, b) => b[1] - a[1]);

// LLD §3.4. `data.entries` are the live records of the period; the store is never read here.
export function buildReport(params: ReportParams, data: ReportData, today: string): Model {
  const period = periodFor(params, today), { type, catId } = params, loansType = type === 'loans';
  const categories = data.meta.categories, types = data.meta.types;
  const inScope = data.entries.filter((e) => period.allTime || (e.date >= period.from && e.date <= period.to))
    .sort((a, b) => a.date.localeCompare(b.date));
  let list = inScope.filter((e) => e.kind === 'income' || e.kind === 'expense' || e.kind === 'saving');
  if (catId !== 'all' && type !== 'multi' && !loansType) list = list.filter((e) => e.catId === catId || e.kind === 'income');
  const exp = list.filter((e) => e.kind === 'expense');
  const grp = new Map(categories.filter(isLive).map((c) => [c.id, c.grp]));
  const wantsOf = (es: Entry[]) => sum(es.filter((e) => grp.get(e.catId ?? '') === 'want'));
  const income = sum(list.filter((e) => e.kind === 'income')), spent = sum(exp), fixedSp = sum(exp.filter((e) => e.fixedId));
  const wants = wantsOf(exp), saved = income - spent;
  const span = loansType ? 0 : daysFrom(period.from, period.to);
  // Future days do not dilute the average.
  const effDays = loansType ? 1 : Math.max(1, daysFrom(period.from, period.to < today ? period.to : today));

  return {
    params, period, today, categories, types, list, exp, income, spent, fixedSp, wants, needs: spent - wants - fixedSp,
    saved, rate: rateOf(saved, income), avgDay: loansType ? 0 : spent / effDays, cats: descending(totalsBy(exp)),
    per: [], rank: [], multiMonth: false, daily: !loansType && span <= 62, dow: [0, 0, 0, 0, 0, 0, 0], top5: [],
    loans: [], loan: { lent: 0, got: 0, toGet: 0, borrowed: 0, repaid: 0, toPay: 0 }, salChanges: [], budget: null,
  };
}
