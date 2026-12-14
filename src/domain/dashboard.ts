// M2 S4 maths (M2-LLD §3, ADR-009). Pure (L2): data in, data out; `today` is always passed in.
import type { Entry, Meta } from '../store/local.ts';
import { daysInMonth, isLive } from './budget.ts';
import { pad } from './fixed.ts';
import { loanState } from './entries.ts';

export { isLive, loanState };

export type Filter = { mode: 'month' | 'range' | 'year'; ym: string; from: string; to: string; year: string; cats: string[]; type: string };

// §3.2: '' counts as missing (a cleared input takes its default).
export function normFilter(f: Partial<Filter>, today: string, meta: Meta | null): Filter {
  const ym = today.slice(0, 7);
  let from = f.from || ym + '-01', to = f.to || today;
  if (from > to) [from, to] = [to, from];
  const live = (list: { id: string; deleted?: boolean }[] | undefined, id: string) => !!list?.some((r) => r.id === id && isLive(r));
  return {
    mode: f.mode ?? 'month', ym: f.ym || ym, from, to, year: f.year || today.slice(0, 4),
    cats: (f.cats ?? []).filter((id) => live(meta?.categories, id)),
    type: f.type && live(meta?.types, f.type) ? f.type : 'all',
  };
}

export function periodOf(f: Filter): [string, string] {
  if (f.mode === 'month') return [f.ym + '-01', `${f.ym}-${pad(daysInMonth(f.ym))}`];
  if (f.mode === 'year') return [f.year + '-01-01', f.year + '-12-31'];
  return [f.from, f.to];
}

export function yearsOf([from, to]: [string, string]): string[] {
  const out: string[] = [];
  for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) out.push(String(y));
  return out;
}

export function yearOptions(entries: Entry[], knownYears: number[], today: string): string[] {
  const ys = new Set([today.slice(0, 4), ...knownYears.map(String), ...entries.filter(isLive).map((e) => e.date.slice(0, 4))]);
  return [...ys].sort().reverse();
}

export function select(entries: Entry[], f: Filter): Entry[] {
  const [a, b] = periodOf(f);
  return entries.filter((e) => isLive(e) && e.date >= a && e.date <= b
    && (!f.cats.length || f.cats.includes(e.catId ?? '')) && (f.type === 'all' || e.typeId === f.type));
}

const sum = (es: Entry[]) => es.reduce((s, e) => s + e.amount, 0);
const ofKind = (es: Entry[], kind: string) => es.filter((e) => isLive(e) && e.kind === kind);

// §3.7: the −999 floor keeps the tile readable when income is tiny.
export function kpis(sel: Entry[]): { income: number; spent: number; saved: number; rate: number } {
  const income = sum(ofKind(sel, 'income')), spent = sum(ofKind(sel, 'expense')), saved = income - spent;
  return { income, spent, saved, rate: income > 0 ? Math.max(-999, Math.round((saved / income) * 100)) : 0 };
}

export type LoanRow = { id: string; person: string; amount: number; due: string | null; state: 'pending' | 'overdue' };
export type LoanSummary = { total: number; count: number; next: { due: string; overdue: boolean } | null; list: LoanRow[] };

// §3.9: all time, whatever the filters (FRD "not period-bound").
export function loans(entries: Entry[], kind: 'receivable' | 'payable', today: string): LoanSummary {
  const open = ofKind(entries, kind).filter((e) => e.status === 'open')
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.date.localeCompare(b.date));
  const list = open.map((e) => ({ id: e.id, person: e.person ?? '', amount: e.amount, due: e.due || null,
    state: loanState(e, today) as LoanRow['state'] }));
  const first = list[0]?.due;
  return { total: sum(open), count: open.length, next: first ? { due: first, overdue: first < today } : null, list };
}
