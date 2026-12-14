// M5 report model (M5-LLD §3). Pure (L2): data in, data out; `today` is always passed in.
import { pad } from './fixed.ts';

export type ReportType = 'monthly' | 'weekly' | 'range' | 'multi' | 'yearly' | 'category' | 'loans';
export interface ReportParams {
  type: ReportType; ym: string; wk: string; from: string; to: string; fromYm: string; toYm: string; year: number; catId: string; tx: boolean;
}
export interface Period { from: string; to: string; months: string[]; allTime: boolean }

export const REPORT_TYPES: ReadonlyArray<readonly [ReportType, string]> = [['monthly', 'Monthly'], ['weekly', 'Week-wise'],
  ['range', 'Custom days'], ['multi', 'Multi-month comparison'], ['yearly', 'Yearly'], ['category', 'Category'], ['loans', 'Loans & dues']];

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
